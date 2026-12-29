/* ============================================================
   Toddl audio — everything is synthesized with WebAudio so the
   app ships zero sound assets and every tone can be kept soft.
   Design rules:
     - quiet by default (master gain 0.35)
     - sine/triangle voices only, long gentle releases
     - pentatonic scale so overlapping tones never clash
   ============================================================ */

(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var unlocked = false;

  var settings = {
    sound: true,
    voice: true,
    music: true
  };

  // C-major pentatonic across two octaves — any random pair is consonant.
  var PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0,
                    523.25, 587.33, 659.25, 783.99, 880.0];

  function loadSettings() {
    try {
      var raw = localStorage.getItem('toddl-settings');
      if (raw) {
        var saved = JSON.parse(raw);
        if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
        if (typeof saved.voice === 'boolean') settings.voice = saved.voice;
        if (typeof saved.music === 'boolean') settings.music = saved.music;
      }
    } catch (e) { /* first run or private mode — defaults are fine */ }
  }

  function saveSettings() {
    try {
      localStorage.setItem('toddl-settings', JSON.stringify(settings));
    } catch (e) { /* private mode — settings just won't persist */ }
  }

  function ensureContext() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    // Never wake the speakers while the app is in the background.
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
    return true;
  }

  // Must be called from a user gesture once (iOS/Android autoplay policy).
  function unlock() {
    if (unlocked) return;
    if (ensureContext()) unlocked = true;
    preloadClips();
    startMusic();
  }

  /* ---------- Lullaby ----------
     A generative music box: single soft bell notes wander up and
     down a pentatonic scale every few seconds, occasionally joined
     by a low harmonic. Never a loop, never a beat — just a slow,
     consonant sparkle underneath the play. */

  var MELODY = [261.63, 293.66, 329.63, 392.0, 440.0,
                523.25, 587.33, 659.25, 783.99, 880.0];
  var musicTimer = null;
  var melodyIndex = 4;
  var notesSinceHarmony = 0;

  function bellNote(freq, vol, delay, ring) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    ring = ring || 2.6;
    var partials = [
      { ratio: 1,    amp: 1.0 },
      { ratio: 2,    amp: 0.28 },
      { ratio: 2.98, amp: 0.08 }     // slightly inharmonic = music-box shimmer
    ];
    for (var i = 0; i < partials.length; i++) {
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * partials[i].ratio, t0);
      var gain = ctx.createGain();
      var peak = vol * partials[i].amp;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ring);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + ring + 0.1);
    }
  }

  function scheduleNextNote() {
    if (!settings.music || nightMode) { musicTimer = null; return; }
    var wait = 2000 + Math.random() * 1600;
    musicTimer = window.setTimeout(function () {
      if (!settings.music || nightMode || !ctx) { musicTimer = null; return; }

      // Constrained random walk, gently pulled back toward the middle.
      var step = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
      if (melodyIndex < 3) step = Math.abs(step);
      if (melodyIndex > MELODY.length - 4) step = -Math.abs(step);
      melodyIndex = Math.max(0, Math.min(MELODY.length - 1, melodyIndex + step));

      bellNote(MELODY[melodyIndex], 0.10);

      // Every few notes, a low fifth hums along underneath.
      notesSinceHarmony++;
      if (notesSinceHarmony >= 3 + Math.floor(Math.random() * 3)) {
        notesSinceHarmony = 0;
        bellNote(MELODY[Math.max(0, melodyIndex - 3)] / 2, 0.05, 0.35);
      }

      scheduleNextNote();
    }, wait);
  }

  // A game that makes its own music (the piano) holds the score quiet
  // while it is open; the score picks up again when it lets go.
  var musicHeld = false;
  function holdMusic(on) {
    musicHeld = !!on;
    if (musicHeld) stopMusic();
    else if (unlocked && !document.hidden) startMusic();
  }

  function startMusic() {
    if (!settings.music || musicHeld) return;
    if (!ensureContext()) return;
    if (carolsOn && !(nightMode && carolsOn === 'birthday')) {
      if (!carolTimer) carolPump();
    } else if (nightMode) {
      if (!nightTimer) scheduleNightPad();
    } else {
      if (!musicTimer) scheduleNextNote();
    }
  }

  function stopMusic() {
    if (musicTimer) { window.clearTimeout(musicTimer); musicTimer = null; }
    if (nightTimer) { window.clearTimeout(nightTimer); nightTimer = null; }
    if (carolTimer) { window.clearTimeout(carolTimer); carolTimer = null; }
  }

  /* ---------- Christmas carols ----------
     With the Christmas theme on, the music box stops wandering and
     plays carols instead — the old ones everybody knows, all long in
     the public domain — one soft bell note at a time, with a long
     quiet breath between songs. Still lullaby volume, still no beat:
     just a tune you can hum along to.

     Notes are "pitch:beats"; R is a rest. */

  var carolsOn = false;        // false, 'christmas' or 'birthday'
  var carolTimer = null;
  var carol = null;            // the tune in progress
  var carolBag = [];
  var carolRestUntil = 0;

  var CAROLS = [
    { name: 'Jingle Bells', bpm: 112, notes:
      'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 ' +
      'F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2 ' +
      'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 ' +
      'F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4' },
    { name: 'Deck the Halls', bpm: 104, notes:
      'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2 ' +
      'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2 ' +
      'D4:1.5 E4:.5 F4:1 D4:1 E4:1.5 F4:.5 G4:1 D4:1 E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2 ' +
      'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:2' },
    { name: 'We Wish You a Merry Christmas', bpm: 116, notes:
      'D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1 ' +
      'B4:1 B4:.5 C5:.5 B4:.5 A4:.5 G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:2 ' +
      'D4:1 G4:1 G4:1 G4:1 F#4:2 F#4:1 G4:1 F#4:1 E4:1 D4:2 A4:1 B4:1 A4:1 G4:1 D5:1 D4:1 D4:.5 D4:.5 ' +
      'E4:1 A4:1 F#4:1 G4:3' },
    { name: 'O Christmas Tree', bpm: 92, notes:
      'C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:1 ' +
      'C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:1 R:.5 ' +
      'C5:.5 C5:.5 A4:.5 D5:1.5 C5:.5 C5:.5 Bb4:.5 Bb4:1.5 Bb4:.5 Bb4:.5 G4:.5 C5:1.5 Bb4:.5 Bb4:.5 A4:.5 A4:1 ' +
      'C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:2' },
    { name: 'Joy to the World', bpm: 126, notes:
      'C5:2 B4:1.5 A4:.5 G4:3 F4:1 E4:2 D4:2 C4:3 G4:1 A4:3 A4:1 B4:3 B4:1 C5:3 C5:1 ' +
      'C5:1 B4:1 A4:1 G4:1 G4:1.5 F4:.5 E4:1 C5:1 C5:1 B4:1 A4:1 G4:1 G4:1.5 F4:.5 E4:1 E4:1 ' +
      'E4:1 E4:1 E4:1 E4:.5 F4:.5 G4:3 F4:.5 E4:.5 D4:1 D4:1 D4:1 D4:.5 E4:.5 F4:3 E4:.5 D4:.5 ' +
      'C4:1 C5:2 A4:1 G4:1.5 F4:.5 E4:1 F4:1 E4:2 D4:2 C4:4' },
    { name: 'Away in a Manger', bpm: 92, notes:
      'C5:1 C5:1.5 Bb4:.5 A4:1 A4:1.5 G4:.5 F4:1 F4:1 E4:1 D4:1 C4:2 ' +
      'C4:1 C4:1.5 D4:.5 C4:1 C4:1 G4:1 E4:1 D4:1 C4:1 F4:1 A4:2 ' +
      'C5:1 C5:1.5 Bb4:.5 A4:1 A4:1.5 G4:.5 F4:1 F4:1 E4:1 D4:1 C4:2 ' +
      'C4:1 Bb4:1.5 A4:.5 G4:1 A4:1 G4:1 F4:1 G4:1 D4:1 E4:1 F4:3' },
    { name: 'Jolly Old Saint Nicholas', bpm: 112, notes:
      'A4:1 A4:1 A4:1 A4:1 G4:1 G4:1 G4:2 F4:1 F4:1 F4:1 F4:1 A4:4 ' +
      'D4:1 D4:1 D4:1 D4:1 C4:1 C4:1 F4:2 G4:1 F4:1 G4:1 A4:1 G4:4 ' +
      'A4:1 A4:1 A4:1 A4:1 G4:1 G4:1 G4:2 F4:1 F4:1 F4:1 F4:1 A4:4 ' +
      'D4:1 D4:1 D4:1 D4:1 C4:1 C4:1 F4:2 G4:1 F4:1 G4:1 A4:1 F4:4' },
    { name: 'The First Noel', bpm: 100, notes:
      'E4:.5 D4:.5 C4:1.5 D4:.5 E4:.5 F4:.5 G4:2 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2 ' +
      'A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:1 A4:1 B4:1 C5:1 G4:1 F4:1 E4:2 ' +
      'E4:.5 D4:.5 C4:1.5 D4:.5 E4:.5 F4:.5 G4:2 C5:.5 B4:.5 A4:2 A4:1 G4:3 ' +
      'C5:1 B4:1 A4:1 G4:1 A4:1 B4:1 C5:1 G4:1 F4:1 E4:3' }
  ];

  // The Birthday theme's songbook: party songs in the same soft bells.
  var PARTY_TUNES = [
    { name: 'Happy Birthday', bpm: 96, notes:
      'G4:.75 G4:.25 A4:1 G4:1 C5:1 B4:2 G4:.75 G4:.25 A4:1 G4:1 D5:1 C5:2 ' +
      'G4:.75 G4:.25 G5:1 E5:1 C5:1 B4:1 A4:2 F5:.75 F5:.25 E5:1 C5:1 D5:1 C5:3' },
    { name: "For He's a Jolly Good Fellow", bpm: 200, notes:
      'C4:1 E4:2 E4:1 E4:1 D4:1 E4:1 F4:3 E4:2 E4:1 D4:2 D4:1 D4:1 C4:1 D4:1 E4:3 C4:2 ' +
      'C4:1 E4:2 E4:1 E4:1 D4:1 E4:1 F4:3 A4:2 A4:1 G4:2 G4:1 G4:1 F4:1 D4:1 C4:5' },
    { name: 'The Wheels on the Bus', bpm: 116, notes:
      'C4:1 F4:1 F4:.5 F4:.5 F4:1 A4:1 C5:1 A4:1 F4:2 G4:1 E4:1 C4:2 C5:1 A4:1 F4:2 ' +
      'C4:1 F4:1 F4:.5 F4:.5 F4:1 A4:1 C5:1 A4:1 F4:2 G4:2 C4:2 F4:3' }
  ];

  // The North Pole's own tune: Silent Night, slower and deeper, over
  // soft swelling chords. Chords are [beat, name, beats].
  var SILENT_NIGHT = { name: 'Silent Night', bpm: 66, vol: 0.10, ring: 3.4, notes:
    'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 ' +
    'A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 ' +
    'A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 ' +
    'D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:6',
    chords: [[0, 'C', 6], [6, 'C', 6], [12, 'G', 6], [18, 'C', 6], [24, 'F', 6], [30, 'C', 6],
             [36, 'F', 6], [42, 'C', 6], [48, 'G', 6], [54, 'C', 6], [60, 'C', 3], [63, 'G', 3],
             [66, 'C', 6]] };

  var CHORD_VOICES = {
    C: [130.81, 196.00, 261.63],
    F: [87.31, 174.61, 220.00],
    G: [98.00, 146.83, 196.00]
  };

  var NOTE_SEMIS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function noteFreq(name) {
    var m = /^([A-G])([#b]?)(\d)$/.exec(name);
    if (!m) return 0;
    var midi = NOTE_SEMIS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) +
               (parseInt(m[3], 10) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function carolSeq(c) {
    if (!c.seq) {
      c.seq = c.notes.trim().split(/\s+/).map(function (tok) {
        var p = tok.split(':');
        return { f: p[0] === 'R' ? 0 : noteFreq(p[0]), b: parseFloat(p[1]) };
      });
    }
    return c.seq;
  }

  function pickCarol() {
    if (nightMode) return SILENT_NIGHT;
    if (!carolBag.length) {
      carolBag = (carolsOn === 'birthday' ? PARTY_TUNES : CAROLS).slice();
      for (var i = carolBag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = carolBag[i]; carolBag[i] = carolBag[j]; carolBag[j] = t;
      }
    }
    return carolBag.pop();
  }

  // Notes are scheduled on the audio clock about a second ahead, so
  // the rhythm stays true even when the page is busy.
  function carolPump() {
    carolTimer = null;
    if (!settings.music || !carolsOn || !ctx) return;
    var now = ctx.currentTime;

    if (!carol) {
      var c = pickCarol();
      carol = {
        song: c, seq: carolSeq(c), pos: 0, beat: 60 / c.bpm,
        vol: c.vol || 0.085, ring: c.ring || 2.0,
        startAt: Math.max(now + 0.4, carolRestUntil), chordPos: 0
      };
      carol.nextAt = carol.startAt;
    }
    // back from a pause (toggle, minimized app): pick the tune up from here
    if (carol.nextAt < now) {
      carol.startAt += (now + 0.2) - carol.nextAt;
      carol.nextAt = now + 0.2;
    }

    while (carol && carol.nextAt < now + 1.1) {
      var chords = carol.song.chords;
      while (chords && carol.chordPos < chords.length &&
             carol.startAt + chords[carol.chordPos][0] * carol.beat <= carol.nextAt + 0.001) {
        var ch = chords[carol.chordPos++];
        var voices = CHORD_VOICES[ch[1]];
        var at = Math.max(0, carol.startAt + ch[0] * carol.beat - now);
        var len = ch[2] * carol.beat;
        for (var v = 0; v < voices.length; v++) {
          padVoice(voices[v], at + v * 0.12, v === 0 ? 0.045 : 0.03, len * 0.3, len * 0.4, len * 0.7);
        }
      }
      var n = carol.seq[carol.pos++];
      var delay = Math.max(0, carol.nextAt - now);
      if (n.f) {
        bellNote(n.f, carol.vol, delay, carol.ring);
        // long notes get a soft octave underneath, for warmth
        if (n.b >= 2) bellNote(n.f / 2, carol.vol * 0.4, delay, carol.ring);
      }
      carol.nextAt += n.b * carol.beat;
      if (carol.pos >= carol.seq.length) {
        carolRestUntil = carol.nextAt + 5 + Math.random() * 4;
        carol = null;
      }
    }
    carolTimer = window.setTimeout(carolPump, 400);
  }

  // The Christmas theme switches the whole score over to carols, and
  // the Birthday theme to party songs (kind: 'christmas', 'birthday'
  // or false for the usual music box).
  function setCarols(kind) {
    var on = kind === true ? 'christmas' : (kind || false);
    if (carolsOn === on) return;
    carolsOn = on;
    stopMusic();
    carol = null;
    carolBag = [];
    carolRestUntil = 0;
    if (unlocked && settings.music && !document.hidden) startMusic();
  }

  /* ---------- Night score ----------
     When the galaxy opens, the music-box falls silent and something
     vast takes over: slow-swelling organ-like chords in open fifths
     and octaves — C, A minor, F, G — each voice detuned a hair and
     low-pass filtered, blooming over five seconds and dissolving
     over eight. Interstellar church-organ awe, at lullaby volume. */

  var nightMode = false;
  var nightTimer = null;
  var nightStep = 0;

  var NIGHT_CHORDS = [
    [130.81, 196.00, 261.63, 392.00],   // C:  C3  G3  C4  G4
    [110.00, 164.81, 220.00, 329.63],   // Am: A2  E3  A3  E4
    [87.31, 174.61, 261.63, 349.23],    // F:  F2  F3  C4  F4
    [98.00, 146.83, 196.00, 293.66]     // G:  G2  D3  G3  D4
  ];

  function padVoice(freq, delay, peak, attack, hold, release) {
    var t0 = ctx.currentTime + delay;
    var end = t0 + attack + hold + release;
    // two barely-detuned oscillators beat slowly against each other —
    // that shimmer is what makes a pad feel alive and enormous
    for (var i = 0; i < 2; i++) {
      var osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq * (i === 0 ? 1 : 1.0035);
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      var g = ctx.createGain();
      var v = peak * (i === 0 ? 1 : 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t0 + attack);
      g.gain.setValueAtTime(Math.max(v, 0.0002), t0 + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(lp); lp.connect(g); g.connect(master);
      osc.start(t0);
      osc.stop(end + 0.1);
    }
  }

  function scheduleNightPad() {
    if (!settings.music || !nightMode) { nightTimer = null; return; }
    var chord = NIGHT_CHORDS[nightStep++ % NIGHT_CHORDS.length];
    for (var i = 0; i < chord.length; i++) {
      // lower voices carry the weight; each enters a breath later
      var peak = i === 0 ? 0.055 : 0.05 / (i + 0.6);
      padVoice(chord[i], i * 0.6, peak, 5, 4, 8);
    }
    // a distant high shimmer every other chord, like starlight
    if (nightStep % 2 === 0) {
      padVoice(chord[1] * 4, 3.5, 0.012, 6, 2, 7);
    }
    // chords overlap: the next swell begins as this one holds
    nightTimer = window.setTimeout(scheduleNightPad, 11000);
  }

  function setNightMode(on) {
    if (nightMode === on) return;
    nightMode = on;
    stopMusic();
    nightStep = 0;
    carol = null;            // carols: Silent Night for the night, and back
    carolRestUntil = 0;
    if (settings.music) startMusic();
  }

  function tone(freq, opts) {
    if (!settings.sound || !ensureContext()) return;
    opts = opts || {};
    var t0 = ctx.currentTime + (opts.delay || 0);
    var dur = opts.dur || 0.6;
    var vol = opts.vol || 0.5;

    var osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.glideTo) {
      osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t0 + dur);
    }

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /* ---------- Named cues ---------- */

  /* ---------- Recorded sound effects (Blocks) ----------
     Real recordings (see audio/sfx/README.md for sources and
     licenses), decoded once and played through the same master
     gain as everything else, so they overlap cleanly and respect
     the Sound switch. Nothing plays until a clip has loaded. */

  var sfxBuffers = {};   // name -> AudioBuffer
  var sfxLoading = {};
  var sfxLast = {};      // name -> last time it played (throttle)

  function loadSfx(names) {
    if (!ensureContext() || !window.fetch) return;
    names.forEach(function (name) {
      if (sfxBuffers[name] || sfxLoading[name]) return;
      sfxLoading[name] = true;
      fetch('audio/sfx/' + name + '.mp3').then(function (r) {
        return r.arrayBuffer();
      }).then(function (data) {
        // callback form: older iOS has no promise from decodeAudioData
        ctx.decodeAudioData(data, function (buf) { sfxBuffers[name] = buf; },
          function () { sfxLoading[name] = false; });
      }).catch(function () { sfxLoading[name] = false; });
    });
  }

  // opts: vol (0..1), rate (playback speed, 1 = as recorded),
  // gap (seconds: ignore if this clip family played more recently).
  // Returns { stop(), playing() } for a clip that started, so a long
  // one can be faded out early; undefined if nothing played.
  function sfx(name, opts) {
    if (!settings.sound || !ensureContext()) return;
    var buf = sfxBuffers[name];
    if (!buf) return;
    opts = opts || {};
    var family = name.replace(/-\d+$/, '');
    var now = ctx.currentTime;
    if (opts.gap && now - (sfxLast[family] || -9) < opts.gap) return;
    sfxLast[family] = now;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate || 1;
    var g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, opts.vol == null ? 0.6 : opts.vol));
    src.connect(g); g.connect(master);
    src.start(now);
    var live = true;
    src.onended = function () { live = false; };
    return {
      playing: function () { return live; },
      stop: function () {
        if (!live) return;
        live = false;
        var t = ctx.currentTime;
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + 0.08);
        src.stop(t + 0.1);
      }
    };
  }

  // A real, satisfying POP: a burst of filtered noise (the skin
  // bursting) over a fast downward thump (the air), with a tiny
  // sparkle on top. Tactile but never harsh.
  function pop() {
    if (!settings.sound || !ensureContext()) return;
    var t0 = ctx.currentTime;

    // noise burst
    var len = Math.floor(ctx.sampleRate * 0.09);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    var noise = ctx.createBufferSource();
    noise.buffer = buf;
    var band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 850 + Math.random() * 700;
    band.Q.value = 1.1;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.55, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
    noise.connect(band); band.connect(ng); ng.connect(master);
    noise.start(t0);

    // air thump
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300 + Math.random() * 80, t0);
    osc.frequency.exponentialRampToValueAtTime(70, t0 + 0.12);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.5, t0);
    og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
    osc.connect(og); og.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.18);

    // sparkle
    var base = PENTATONIC[Math.floor(Math.random() * 4) + 5];
    tone(base, { type: 'sine', dur: 0.22, vol: 0.16, glideTo: base * 1.5, delay: 0.02 });
  }

  // Knock-knock on a wooden door, then a little twinkle as it opens:
  // each knock is a low thud with a short woody click on top.
  function knock() {
    if (!settings.sound || !ensureContext()) return;
    [0, 0.14].forEach(function (at, k) {
      var t0 = ctx.currentTime + at;
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(k ? 200 : 170, t0);
      osc.frequency.exponentialRampToValueAtTime(70, t0 + 0.09);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.7, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(og); og.connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.14);

      var click = ctx.createBufferSource();
      click.buffer = noise();
      var band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 2.5;
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.5, t0);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
      click.connect(band); band.connect(cg); cg.connect(master);
      click.start(t0, Math.random() * 0.5, 0.05);
    });
    tone(PENTATONIC[6], { dur: 0.3, vol: 0.18, glideTo: PENTATONIC[6] * 1.5, delay: 0.3 });
  }

  // A single calm note, e.g. picking up a piece.
  function tap() {
    tone(PENTATONIC[2], { type: 'triangle', dur: 0.25, vol: 0.3 });
  }

  // Two rising notes: something settled into its place.
  function place() {
    tone(392.0, { dur: 0.4, vol: 0.45 });
    tone(523.25, { dur: 0.55, vol: 0.4, delay: 0.12 });
  }

  // Gentle downward slide: not-quite, piece drifting home. Never harsh.
  function drift() {
    tone(329.63, { type: 'triangle', dur: 0.5, vol: 0.22, glideTo: 261.63 });
  }

  // Slow three-note arpeggio for finishing a round.
  function chime() {
    tone(523.25, { dur: 0.7, vol: 0.4 });
    tone(659.25, { dur: 0.7, vol: 0.38, delay: 0.22 });
    tone(783.99, { dur: 0.9, vol: 0.36, delay: 0.44 });
  }

  // Toddl opening: the same chime, as a hello. The app shells allow
  // sound straight away; a browser holds the speakers until the first
  // touch, so there the chime rings with that touch instead.
  function hello() {
    if (!settings.sound || !ensureContext()) return;
    if (ctx.state === 'running') { chime(); return; }
    ctx.addEventListener('statechange', function once() {
      if (ctx.state !== 'running') return;
      ctx.removeEventListener('statechange', once);
      chime();
    });
  }

  // Descending starlit sparkle for slipping into the galaxy night.
  function nightChime() {
    tone(1046.5, { dur: 1.0, vol: 0.30 });
    tone(783.99, { dur: 1.1, vol: 0.30, delay: 0.28 });
    tone(659.25, { dur: 1.2, vol: 0.28, delay: 0.56 });
    tone(523.25, { dur: 1.6, vol: 0.26, delay: 0.84 });
    tone(392.0,  { dur: 2.0, vol: 0.22, delay: 1.15 });
  }

  // Sleigh bells for arriving at the North Pole: a few bright little
  // jingles, each a cluster of high shimmering partials.
  function sleighBells() {
    if (!settings.sound || !ensureContext()) return;
    var partials = [2637, 3136, 3951, 4699];
    for (var shake = 0; shake < 5; shake++) {
      var t0 = ctx.currentTime + shake * 0.19;
      for (var i = 0; i < partials.length; i++) {
        var o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = partials[i] * (1 + (Math.random() - 0.5) * 0.02);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.05 / (i + 1), t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16 + Math.random() * 0.08);
        o.connect(g); g.connect(master);
        o.start(t0);
        o.stop(t0 + 0.3);
      }
    }
    tone(1046.5, { dur: 1.2, vol: 0.2, delay: 0.95 });
    tone(1318.5, { dur: 1.4, vol: 0.18, delay: 1.15 });
  }

  /* ---------- Piano ---------- */

  // A warm piano-ish voice: stacked harmonics with a quick attack and
  // a long natural decay, soft-limited through a gentle lowpass.
  function pianoNote(freq) {
    if (!settings.sound || !ensureContext()) return;
    var t0 = ctx.currentTime;
    var partials = [
      { ratio: 1, amp: 0.55 },
      { ratio: 2, amp: 0.20 },
      { ratio: 3, amp: 0.09 },
      { ratio: 4, amp: 0.04 }
    ];
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 6, t0);
    lp.frequency.exponentialRampToValueAtTime(freq * 2.2, t0 + 1.1);
    lp.connect(master);
    for (var i = 0; i < partials.length; i++) {
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      // a hair of stretch on upper partials reads as real strings
      osc.frequency.value = freq * partials[i].ratio * (1 + 0.0006 * i * i);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(partials[i].amp, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
      osc.connect(g); g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + 1.6);
    }
  }

  // One note per count, stepping up the pentatonic scale.
  function countNote(index) {
    var freq = PENTATONIC[Math.min(index, PENTATONIC.length - 1)];
    tone(freq, { dur: 0.55, vol: 0.45 });
  }

  // A garden flower's voice: a music-box bell, pitched by where the
  // flower stands (low on the left, high on the right).
  function flowerNote(index, soft) {
    if (!settings.sound || !ensureContext()) return;
    var i = Math.max(0, Math.min(PENTATONIC.length - 1, index));
    bellNote(PENTATONIC[i], soft ? 0.06 : 0.13);
  }

  // Water trickling from the watering can: a soft high hiss bed under
  // a stream of tiny droplet ticks and little rising plinks, like a
  // thin stream splashing into a puddle. One pour at a time.
  var pour = null;
  var noiseBuf = null;

  function noise() {
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 1.0);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function dropletTick() {
    if (!pour) return;
    var t0 = ctx.currentTime;
    // a tiny splash: a short burst of narrow-band noise
    var n = ctx.createBufferSource();
    n.buffer = noise();
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400 + Math.random() * 3600;
    bp.Q.value = 2.4;
    var g = ctx.createGain();
    var v = 0.05 + Math.random() * 0.06;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03 + Math.random() * 0.05);
    n.connect(bp); bp.connect(g); g.connect(master);
    n.start(t0);
    n.stop(t0 + 0.1);
    // now and then a droplet plinks, pitch rising as it lands
    if (Math.random() < 0.32) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      var f = 1300 + Math.random() * 2600;
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 1.3, t0 + 0.05);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t0);
      og.gain.exponentialRampToValueAtTime(0.025 + Math.random() * 0.03, t0 + 0.003);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.connect(og); og.connect(master);
      o.start(t0);
      o.stop(t0 + 0.1);
    }
    pour.timer = window.setTimeout(dropletTick, 30 + Math.random() * 60);
  }

  function pourStart() {
    if (!settings.sound || !ensureContext() || pour) return;
    var t0 = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noise();
    src.loop = true;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.2);
    src.connect(hp); hp.connect(g); g.connect(master);
    src.start(t0);
    pour = { src: src, g: g, timer: null };
    dropletTick();
  }

  function pourStop() {
    if (!pour || !ctx) return;
    var p = pour;
    pour = null;
    if (p.timer) window.clearTimeout(p.timer);
    var t = ctx.currentTime;
    try {
      p.g.gain.cancelScheduledValues(t);
      p.g.gain.setValueAtTime(Math.max(p.g.gain.value, 0.0001), t);
      p.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      p.src.stop(t + 0.3);
    } catch (e) { /* already stopped */ }
  }

  // Water drops pattering onto soil.
  function drip() {
    tone(1046.5, { dur: 0.16, vol: 0.12, glideTo: 698.5 });
    tone(880, { dur: 0.16, vol: 0.10, glideTo: 587.3, delay: 0.13 });
    tone(987.8, { dur: 0.14, vol: 0.08, glideTo: 659.3, delay: 0.27 });
  }

  /* ---------- Spoken words ----------
     Every word in the app ships as a pre-recorded natural voice
     clip (audio/words/*.mp3) — calm, warm, and consistent on
     every device. Other languages play the same lines from their
     downloaded voice pack (packs.js). System speech synthesis is
     only a fallback for words that have no clip. */

  // Every line Toddl can say, grouped the way the grown-ups'
  // voice recorder lists them. The first groups are warmed at first
  // touch; the rest load on demand.
  var GROUPS = [
    { group: 'Things and animals', eager: true, words: [
      'dog', 'cat', 'bird', 'fish', 'turtle', 'apple', 'banana',
      'strawberry', 'flower', 'tree', 'star', 'moon', 'car', 'boat',
      'teddy-bear', 'ball'] },
    { group: 'Shapes', eager: true, words: ['circle', 'square', 'triangle', 'heart'] },
    { group: 'Colors', eager: true, words: ['red', 'blue', 'yellow', 'green'] },
    { group: 'Numbers', eager: true, words: ['one', 'two', 'three', 'four', 'five'] },
    // the seasonal garden's crops and seasons
    { group: 'Garden', eager: true, words: [
      'spring', 'summer', 'autumn', 'winter',
      'pea', 'lettuce', 'carrot', 'tomato', 'blueberry', 'pumpkin',
      'broccoli', 'cabbage', 'orange'] },
    // the Christmas theme's vocabulary
    { group: 'Christmas', words: [
      'christmas-tree', 'santa', 'snowman', 'present', 'reindeer', 'bell',
      'snowflake', 'cookie', 'sled', 'mittens', 'candle', 'stocking',
      'penguin', 'elf', 'ornament', 'north-pole',
      'happy-birthday'] },   // the snowman, once his hat lands
    // the Birthday theme's vocabulary
    { group: 'Birthday', words: ['cake', 'cupcake', 'balloon', 'party-hat', 'ice-cream', 'lollipop'] }
  ];

  // The groups plus the alphabet, by letter name, of one language
  // (the current one unless a code is given).
  function linesFor(code) {
    return GROUPS.concat([{ group: 'Letters',
      words: ToddlLang.alphabet(code).map(function (l) { return l.slug; }) }]);
  }
  var LINES = linesFor();

  var WORD_CLIPS = [];
  var EAGER_CLIPS = 0;
  LINES.forEach(function (g) {
    WORD_CLIPS = WORD_CLIPS.concat(g.words);
    if (g.eager) EAGER_CLIPS = WORD_CLIPS.length;
  });

  // Lines with no built-in clip of their own borrow another's
  // (the parent's birthday message falls back to "Happy birthday").
  var BORROWS = { 'birthday-message': 'happy-birthday' };

  var clipCache = {};
  var currentClip = null;
  var speaking = false;

  var slugFor = ToddlLang.slugFor;
  var ENGLISH = ToddlLang.code() === 'en';

  // Where a line's built-in clip lives: bundled with the app in
  // English, inside the downloaded voice pack in any other language
  // (null until that pack is on the device).
  function clipSrc(slug) {
    if (WORD_CLIPS.indexOf(slug) === -1) return null;
    if (ENGLISH) return 'audio/words/' + slug + '.mp3';
    return window.ToddlPacks ? ToddlPacks.url(slug) : null;
  }

  function clipFor(word) {
    var slug = slugFor(word);
    var src = clipSrc(slug);
    if (!src) return null;
    if (!clipCache[slug] || clipCache[slug].toddlSrc !== src) {
      var audio = new Audio(src);
      audio.toddlSrc = src;
      audio.preload = 'auto';
      clipCache[slug] = audio;
    }
    return clipCache[slug];
  }

  // Warm the cache so first taps don't wait on disk/network.
  function preloadClips() {
    for (var i = 0; i < EAGER_CLIPS; i++) clipFor(WORD_CLIPS[i]);
  }

  // A game warms the words it is about to need.
  function warm(words) {
    for (var i = 0; i < words.length; i++) clipFor(words[i]);
  }

  // A grown-up's own recording of this line, if they made one
  // (ToddlVoices picks one of their takes at random).
  function ownTake(slug) {
    return window.ToddlVoices ? ToddlVoices.pick(slug) : null;
  }

  // Says a line: the grown-up's own voice first, then the built-in
  // clip, then system speech. opts.interrupt cuts off whatever is
  // being said; opts.always speaks even with Spoken words off.
  // Resolves true once sound is playing, false if it could not start
  // (e.g. the browser wants a tap first).
  function say(word, opts) {
    opts = opts || {};
    if (!settings.voice && !opts.always) return Promise.resolve(false);
    // Don't queue up a backlog when a toddler taps rapidly.
    if (speaking && !opts.interrupt) return Promise.resolve(false);

    var slug = slugFor(word);
    var own = ownTake(slug);
    if (!own && BORROWS[slug]) {
      slug = BORROWS[slug];
      word = slug.replace(/-/g, ' ');
      own = ownTake(slug);
    }
    var clip = own ? new Audio(own) : clipFor(slug);
    if (!clip) return sayWithTts(word, opts);
    try {
      if (currentClip && !currentClip.paused) {
        currentClip.pause();
        currentClip.currentTime = 0;
      }
      currentClip = clip;
      clip.currentTime = 0;
      clip.volume = 0.9;
      speaking = true;
      clip.onended = function () { speaking = false; };
      clip.onerror = function () { speaking = false; };
      var p = clip.play();
      if (p && p.then) {
        return p.then(function () { return true; }, function (err) {
          speaking = false;
          // The browser wants a tap first: speech would be blocked too.
          if (err && err.name === 'NotAllowedError') return false;
          // A decode hiccup: fall back to TTS.
          return sayWithTts(word, opts);
        });
      }
      return Promise.resolve(true);
    } catch (e) {
      speaking = false;
      return sayWithTts(word, opts);
    }
  }

  /* System speech-synthesis fallback: pick the most natural voice
     available, and avoid the settings that make TTS sound robotic
     (over-slow rate, raised pitch, default low-quality voice). */

  var pickedVoice;   // undefined = not looked up yet, null = none found

  function pickVoice() {
    if (pickedVoice !== undefined) return pickedVoice;
    var voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;   // not loaded yet — retry next call

    var best = null;
    var bestScore = -1;
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      if (v.lang && v.lang.toLowerCase().indexOf(ToddlLang.code()) !== 0) continue;
      var name = (v.name || '').toLowerCase();
      var score = 0;
      // Neural/premium voices advertise themselves in the name.
      if (name.indexOf('natural') !== -1) score += 8;
      if (name.indexOf('neural') !== -1) score += 8;
      if (name.indexOf('premium') !== -1) score += 6;
      if (name.indexOf('enhanced') !== -1) score += 6;
      // Known-good defaults per platform.
      if (name.indexOf('samantha') !== -1) score += 5;   // iOS/macOS
      if (name.indexOf('google') !== -1) score += 4;     // Android/Chrome
      if (name.indexOf('serena') !== -1 || name.indexOf('karen') !== -1) score += 3;
      if (v.localService) score += 2;                    // no network lag
      if (v.default) score += 1;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    pickedVoice = best;
    return best;
  }

  if ('speechSynthesis' in window) {
    // Voice lists load asynchronously; re-pick when they arrive.
    window.speechSynthesis.onvoiceschanged = function () {
      pickedVoice = undefined;
    };
  }

  function sayWithTts(word, opts) {
    if (!('speechSynthesis' in window)) return Promise.resolve(false);
    opts = opts || {};
    if (speaking && !opts.interrupt) return Promise.resolve(false);
    try {
      window.speechSynthesis.cancel();
      // other languages: the word itself, in a voice of that language
      // (never an English voice reading it)
      var u = new SpeechSynthesisUtterance(ENGLISH ? word : ToddlLang.speak(word));
      var voice = pickVoice();
      if (voice) u.voice = voice;
      else if (!ENGLISH) return Promise.resolve(false);
      u.lang = voice ? voice.lang : ToddlLang.locale();
      u.rate = 0.9;    // near-natural pace; over-slowing sounds robotic
      u.pitch = 1.0;
      u.volume = 0.9;
      u.onstart = function () { speaking = true; };
      u.onend = function () { speaking = false; };
      u.onerror = function () { speaking = false; };
      window.speechSynthesis.speak(u);
      return Promise.resolve(true);
    } catch (e) {
      speaking = false;
      return Promise.resolve(false);
    }
  }

  /* ---------- Background hush ----------
     Minimized means quiet. Phones happily keep an audible page
     playing in the background like a music app — exactly wrong for
     a toddler game. When the app is hidden: stop scheduling music,
     suspend the AudioContext (silences every synthesized voice,
     including notes already scheduled), and cut any word mid-say.
     Coming back resumes the context and the lullaby. */

  function hush() {
    stopMusic();
    pourStop();
    if (ctx && ctx.state === 'running') {
      try { ctx.suspend(); } catch (e) { /* ok */ }
    }
    try {
      if (currentClip && !currentClip.paused) {
        currentClip.pause();
        currentClip.currentTime = 0;
      }
    } catch (e) { /* ok */ }
    speaking = false;
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* ok */ }
    }
  }

  function wake() {
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ok */ }
    }
    if (unlocked) startMusic();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) hush(); else wake();
  });
  // iOS sometimes skips visibilitychange when the app is swapped away.
  window.addEventListener('pagehide', hush);
  window.addEventListener('pageshow', function () {
    if (!document.hidden) wake();
  });

  loadSettings();

  window.ToddlAudio = {
    unlock: unlock,
    pop: pop,
    loadSfx: loadSfx,
    sfx: sfx,
    tap: tap,
    knock: knock,
    place: place,
    drift: drift,
    chime: chime,
    hello: hello,
    nightChime: nightChime,
    sleighBells: sleighBells,
    setNightMode: setNightMode,
    setCarols: setCarols,
    holdMusic: holdMusic,
    pianoNote: pianoNote,
    countNote: countNote,
    flowerNote: flowerNote,
    drip: drip,
    pourStart: pourStart,
    pourStop: pourStop,
    say: say,
    warm: warm,
    LINES: LINES,
    linesFor: linesFor,
    // the built-in clip for a line, to compare with a grown-up's take
    builtIn: function (slug) {
      return clipSrc(BORROWS[slug] || slug);
    },
    getSetting: function (key) { return settings[key]; },
    setSetting: function (key, value) {
      settings[key] = value;
      saveSettings();
      if (key === 'music') {
        if (value) startMusic(); else stopMusic();
      }
    }
  };
})();
