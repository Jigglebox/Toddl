/* ============================================================
   Recorder — the microphone side of the grown-ups' voice tool.

   Captures raw sound from the mic, then tidies the take so every
   recording sounds like it belongs in the game:
     - trims the silence before and after the words
     - evens out the loudness (quiet takes are lifted, loud ones
       brought down to the level of Toddl's own clips)
     - soft 10 ms fades so nothing clicks
   and hands back a small mono WAV. Nothing is sent anywhere: the
   caller passes the WAV to ToddlVoices, which saves it on the
   device.
   ============================================================ */

(function () {
  'use strict';

  var OUT_RATE = 24000;      // plenty for a voice, about 48 KB a second
  var TARGET_PEAK = 0.89;    // about -1 dBFS
  var MAX_GAIN = 10;

  function supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia &&
      (window.AudioContext || window.webkitAudioContext));
  }

  /* start(opts) -> Promise<session>
       opts.waiting     open the mic now (so any permission prompt comes
                        first) but keep nothing until session.begin()
       opts.maxSeconds  stops by itself after this long
       opts.onLevel(0..1) live loudness for the meter
       opts.onAutoStop()  the time limit was reached
     session.stop() -> Promise<{ blob, seconds, quiet, loud }>
     session.cancel() */
  function start(opts) {
    opts = opts || {};
    if (!supported()) return Promise.reject(new Error('unsupported'));
    return navigator.mediaDevices.getUserMedia({
      // No echo cancellation: nothing plays while recording, and on
      // Android it puts the phone in "call" mode, which can leave
      // playback on the quiet earpiece afterwards.
      audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true }
    }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      var src = ctx.createMediaStreamSource(stream);
      var proc = ctx.createScriptProcessor(4096, 1, 1);
      var mute = ctx.createGain();
      mute.gain.value = 0;
      var chunks = [];
      var done = false;
      var capturing = !opts.waiting;
      var limit = null;

      proc.onaudioprocess = function (e) {
        if (done) return;
        var data = e.inputBuffer.getChannelData(0);
        if (capturing) chunks.push(new Float32Array(data));
        if (opts.onLevel) {
          var sum = 0;
          for (var i = 0; i < data.length; i++) sum += data[i] * data[i];
          opts.onLevel(Math.min(1, Math.sqrt(sum / data.length) * 6));
        }
      };
      src.connect(proc);
      proc.connect(mute);
      mute.connect(ctx.destination);

      // Let go of the mic as soon as the take ends, so iPhones put the
      // sound back on the loudspeaker for playback.
      function release() {
        done = true;
        if (limit) window.clearTimeout(limit);
        try { src.disconnect(); proc.disconnect(); mute.disconnect(); } catch (e) { /* ok */ }
        stream.getTracks().forEach(function (t) { t.stop(); });
        var rate = ctx.sampleRate;
        try { ctx.close(); } catch (e) { /* ok */ }
        return rate;
      }

      var session = {
        stop: function () {
          if (done) return Promise.reject(new Error('stopped'));
          var rate = release();
          return Promise.resolve(finish(chunks, rate));
        },
        cancel: function () { if (!done) release(); },
        begin: function () {
          if (done || capturing) return;
          capturing = true;
          armLimit();
        }
      };

      function armLimit() {
        if (!opts.maxSeconds) return;
        limit = window.setTimeout(function () {
          if (opts.onAutoStop) opts.onAutoStop();
        }, opts.maxSeconds * 1000);
      }
      if (capturing) armLimit();
      return session;
    });
  }

  /* ---------- tidy the take ---------- */

  function finish(chunks, rate) {
    var n = 0, i, j;
    for (i = 0; i < chunks.length; i++) n += chunks[i].length;
    var pcm = new Float32Array(n);
    for (i = 0, j = 0; i < chunks.length; i++) { pcm.set(chunks[i], j); j += chunks[i].length; }

    // Skip the first 60 ms: some phones click as the mic opens.
    var skip = Math.min(n, Math.round(rate * 0.06));
    var peak = 0, loudCount = 0;
    for (i = skip; i < n; i++) {
      var a = Math.abs(pcm[i]);
      if (a > peak) peak = a;
      if (a > 0.98) loudCount++;
    }
    var quiet = peak < 0.03;
    var loud = loudCount > rate * 0.01;    // more than 10 ms pinned at full scale

    // Trim to the words: where loudness first and last rises well above
    // the room, with a breath of space either side.
    var thresh = Math.max(0.015, peak * 0.1);
    var win = Math.round(rate * 0.02);
    var first = -1, last = -1;
    for (i = skip; i + win <= n; i += win) {
      var s = 0;
      for (j = i; j < i + win; j++) s += Math.abs(pcm[j]);
      if (s / win > thresh * 0.5) { if (first < 0) first = i; last = i + win; }
    }
    if (first < 0) { first = skip; last = n; }
    first = Math.max(skip, first - Math.round(rate * 0.08));
    last = Math.min(n, last + Math.round(rate * 0.18));
    var cut = pcm.subarray(first, last);

    var gain = quiet ? 1 : Math.min(MAX_GAIN, TARGET_PEAK / peak);
    var out = resample(cut, rate, OUT_RATE);
    var fade = Math.round(OUT_RATE * 0.01);
    for (i = 0; i < out.length; i++) {
      var f = 1;
      if (i < fade) f = i / fade;
      else if (i > out.length - fade) f = (out.length - i) / fade;
      out[i] = Math.max(-1, Math.min(1, out[i] * gain * f));
    }
    return { blob: wav(out, OUT_RATE), seconds: out.length / OUT_RATE, quiet: quiet, loud: loud };
  }

  // Box-filtered resample: averages the input samples behind each
  // output sample, which is gentle enough for speech.
  function resample(x, from, to) {
    if (from === to) return new Float32Array(x);
    var ratio = from / to;
    var out = new Float32Array(Math.floor(x.length / ratio));
    for (var i = 0; i < out.length; i++) {
      var a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio));
      var s = 0;
      for (var k = a; k < b && k < x.length; k++) s += x[k];
      out[i] = s / (b - a);
    }
    return out;
  }

  function wav(samples, rate) {
    var buf = new ArrayBuffer(44 + samples.length * 2);
    var v = new DataView(buf);
    function str(at, t) { for (var i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (var i = 0; i < samples.length; i++) {
      v.setInt16(44 + i * 2, Math.round(samples[i] * 32767), true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  window.ToddlRecorder = { supported: supported, start: start };
})();
