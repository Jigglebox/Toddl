/* ============================================================
   Voice studio — the grown-ups' recording tool (behind the
   grown-ups gate, like everything in that menu).

   Built to be obvious for any grown-up, grandparents included:
   one step per screen, and while recording nothing on screen but
   what to say and one big Stop button.

     1. Ready     what to say, in big letters; one big red button
     2. Get ready a 3-2-1 countdown (the mic is already open)
     3. Recording "Recording" + the words + a big Stop button
     4. Saved     the take is ALREADY saved; it plays back, and the
                  grown-up can go on, play it again, or record it again
                  (which replaces it). Closing never loses anything.

   Several versions of a line can be kept; the game picks one at
   random. The Birthday theme's message uses the same screens
   (line 'birthday-message'), opened from the Themes tab.
   ============================================================ */

(function () {
  'use strict';

  var WORD_SECONDS = 5;
  var MESSAGE_SECONDS = 15;
  var COUNTDOWN = 3;

  var NAMES = { 'north-pole': 'North Pole', 'teddy-bear': 'Teddy bear',
    'christmas-tree': 'Christmas tree', 'happy-birthday': 'Happy birthday',
    'birthday-message': 'Birthday message' };

  // Every word line, in list order, with its group.
  var LINES = [];
  ToddlAudio.LINES.forEach(function (g) {
    g.words.forEach(function (w) { LINES.push({ slug: w, group: g.group }); });
  });

  function label(slug) {
    if (NAMES[slug]) return NAMES[slug];
    if (slug.length === 1) return slug.toUpperCase();
    var t = slug.replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function childName() {
    var n = window.ToddlTheme ? ToddlTheme.get().childName : '';
    return n || 'buddy';
  }

  // What the grown-up should say, in big letters.
  function sayText(slug) {
    if (slug === 'birthday-message') return 'Your whole birthday message';
    return '\u201c' + label(slug) + '\u201d';
  }

  function hintFor(slug, group) {
    if (slug === 'birthday-message') {
      return 'Say the entire message in one recording, for example: \u201cHappy birthday, ' +
        childName() + '! Daddy loves you so much!\u201d Up to ' + MESSAGE_SECONDS + ' seconds.';
    }
    if (group === 'Letters') return 'Say the letter\u2019s name, the way you would sing it in the ABC song.';
    if (slug === 'happy-birthday') return 'The snowman says this when his hat lands.';
    return 'Say it once, bright and happy, the way you would say it to your child.';
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function tap(node, fn) {
    var last = 0;
    function fire(e) {
      var now = Date.now();
      if (now - last < 400) return;
      last = now;
      fn(e);
    }
    node.addEventListener('pointerup', function (e) { if (e.isPrimary) fire(e); });
    node.addEventListener('click', fire);
  }

  // A delete needs a second tap within 3 s, so a slip never loses a take.
  function confirmTap(node, idle, ask, fn) {
    var armed = null;
    tap(node, function () {
      if (armed) {
        window.clearTimeout(armed); armed = null;
        node.textContent = idle; node.classList.remove('is-armed');
        fn();
        return;
      }
      node.textContent = ask; node.classList.add('is-armed');
      armed = window.setTimeout(function () {
        armed = null; node.textContent = idle; node.classList.remove('is-armed');
      }, 3000);
    });
  }

  /* ---------- playback for previews ---------- */

  var player = new Audio();
  player.preload = 'auto';
  function play(url) {
    try {
      player.pause();
      player.src = url;
      var p = player.play();
      if (p && p.catch) p.catch(function (err) { playFailed(err); });
    } catch (e) { playFailed(e); }
  }
  player.addEventListener('error', function () { playFailed(player.error); });

  // Say so on screen rather than staying silent.
  function playFailed(err) {
    if (err && err.name === 'AbortError') return;     // replaced by a newer play
    var text = 'The recording could not be played on this device' +
      (err && (err.name || err.code) ? ' (' + (err.name || 'code ' + err.code) + ')' : '') + '.';
    if (typeof say === 'function') say(text);
    if (savedNote) savedNote.textContent = text;
  }
  function hushPlayer() { try { player.pause(); } catch (e) { /* ok */ } }

  /* ---------- the studio card ---------- */

  // inside the panel, the one place the app lets a finger scroll
  var screen = document.querySelector('#screen-parents .parents-panel');
  var studio = el('div', 'studio');
  studio.hidden = true;
  studio.setAttribute('role', 'dialog');
  studio.setAttribute('aria-modal', 'true');
  studio.setAttribute('aria-label', 'Record your voice');
  studio.innerHTML =
    '<div class="studio-card">' +
      '<div class="studio-top">' +
        '<button class="studio-back">\u2039 Back to the list</button>' +
        '<p class="studio-step"></p>' +
      '</div>' +

      // 1. ready
      '<div class="st-pane st-ready">' +
        '<div class="studio-line">' +
          '<p class="studio-say">Say</p>' +
          '<p class="studio-word"></p>' +
          '<p class="studio-hint"></p>' +
          '<button class="studio-builtin"><span class="studio-play-icon" aria-hidden="true"></span>Hear how Toddl says it</button>' +
          '<div class="studio-takes"></div>' +
        '</div>' +
        '<div class="studio-deck">' +
          '<button class="studio-rec" aria-label="Start recording"><span class="studio-rec-dot"></span></button>' +
          '<p class="st-rec-label">Tap to record</p>' +
          '<p class="studio-status" role="status"></p>' +
        '</div>' +
      '</div>' +

      // 2. countdown
      '<div class="st-pane st-count">' +
        '<p class="st-small">Get ready to say</p>' +
        '<p class="st-big st-count-word"></p>' +
        '<p class="st-count-num" aria-live="assertive"></p>' +
      '</div>' +

      // 3. recording
      '<div class="st-pane st-rec">' +
        '<p class="st-live"><span class="st-live-dot"></span>Recording now</p>' +
        '<p class="st-big st-rec-word"></p>' +
        '<p class="st-small st-rec-example"></p>' +
        '<div class="st-meter"><span></span></div>' +
        '<button class="st-stop"><span class="st-stop-icon"></span>Stop</button>' +
        '<p class="st-small st-rec-time"></p>' +
      '</div>' +

      // 4. saved
      '<div class="st-pane st-saved">' +
        '<p class="st-saved-title"><span class="st-check">\u2713</span> Saved</p>' +
        '<p class="st-saved-note" role="status"></p>' +
        '<button class="st-primary st-next"></button>' +
        '<div class="st-row">' +
          '<button class="studio-btn st-again"><span class="studio-play-icon" aria-hidden="true"></span>Play it again</button>' +
          '<button class="studio-btn st-redo">Record it again</button>' +
        '</div>' +
      '</div>' +

      '<div class="studio-nav">' +
        '<button class="studio-btn is-prev">\u2039 Previous</button>' +
        '<button class="studio-btn is-next">Skip to next \u203a</button>' +
      '</div>' +
    '</div>';
  screen.appendChild(studio);

  function q(sel) { return studio.querySelector(sel); }
  var stepEl = q('.studio-step'), wordEl = q('.studio-word'), hintEl = q('.studio-hint');
  var takesEl = q('.studio-takes'), statusEl = q('.studio-status'), recBtn = q('.studio-rec');
  var builtinBtn = q('.studio-builtin'), backBtn = q('.studio-back');
  var prevBtn = q('.is-prev'), nextBtn = q('.is-next'), navEl = q('.studio-nav');
  var countNum = q('.st-count-num'), meter = q('.st-meter span'), recTime = q('.st-rec-time');
  var savedNote = q('.st-saved-note'), nextPrimary = q('.st-next');

  var current = null;      // { slug, group, at (index in LINES or -1) }
  var phase = 'ready';     // ready | count | rec | saving | saved
  var session = null;
  var savedId = null;      // the take just saved, for "Record it again"
  var startedAt = 0;
  var timers = [];

  function later(fn, ms) { timers.push(window.setTimeout(fn, ms)); }
  function clearTimers() {
    timers.forEach(function (t) { window.clearTimeout(t); window.clearInterval(t); });
    timers = [];
  }

  function say(text) { statusEl.textContent = text || ''; }

  function setPhase(p) {
    phase = p;
    studio.setAttribute('data-phase', p);
    // only the ready and saved screens offer a way out
    backBtn.hidden = !(p === 'ready' || p === 'saved');
    navEl.hidden = p !== 'ready' || current.at < 0;
  }

  function isMessage() { return current.slug === 'birthday-message'; }

  function full() { return ToddlVoices.count(current.slug) >= ToddlVoices.MAX_TAKES; }

  function readyText() {
    var n = ToddlVoices.count(current.slug);
    if (full()) return 'You have ' + n + ' versions, the most for one line. Delete one to record another.';
    return '';
  }

  function renderTakes() {
    var ids = ToddlVoices.takes(current.slug);
    takesEl.innerHTML = '';
    if (!ids.length) {
      takesEl.appendChild(el('p', 'studio-takes-empty', isMessage()
        ? 'Nothing recorded yet. Until you record it, Toddl says \u201cHappy birthday\u201d.'
        : 'Nothing recorded yet. Toddl uses its own voice for this word.'));
      return;
    }
    takesEl.appendChild(el('p', 'studio-takes-title', ids.length === 1
      ? 'Saved: 1 recording. Record again to add another version.'
      : 'Saved: ' + ids.length + ' versions. The game picks one at random.'));
    ids.forEach(function (id, i) {
      var row = el('div', 'studio-take');
      var playBtn = el('button', 'studio-take-play',
        '<span class="studio-play-icon" aria-hidden="true"></span>' + (ids.length > 1 ? 'Version ' + (i + 1) : 'Play'));
      tap(playBtn, function () {
        ToddlVoices.url(current.slug, id).then(play).catch(function () { say('That recording could not be played.'); });
      });
      var del = el('button', 'studio-take-delete', 'Delete');
      confirmTap(del, 'Delete', 'Tap again to delete', function () {
        hushPlayer();
        ToddlVoices.remove(current.slug, id).then(function () { renderTakes(); say(readyText()); syncRec(); });
      });
      row.appendChild(playBtn);
      row.appendChild(del);
      takesEl.appendChild(row);
    });
  }

  function syncRec() {
    recBtn.disabled = full();
    q('.st-rec-label').textContent = full() ? 'Full' : 'Tap to record';
  }

  function show(line) {
    cancelRecording();
    current = line;
    savedId = null;
    stepEl.textContent = isMessage() ? 'Birthday message'
      : line.group + ' \u00b7 word ' + (line.at + 1) + ' of ' + LINES.length;
    wordEl.textContent = sayText(line.slug);
    q('.st-count-word').textContent = sayText(line.slug);
    q('.st-rec-word').textContent = sayText(line.slug);
    q('.st-rec-example').textContent = line.slug === 'birthday-message'
      ? 'For example: \u201cHappy birthday, ' + childName() + '! Daddy loves you so much!\u201d' : '';
    studio.classList.toggle('is-message', isMessage());
    backBtn.textContent = line.at < 0 ? 'Close' : '\u2039 Back to the list';
    q('.studio-say').hidden = isMessage();
    hintEl.textContent = hintFor(line.slug, line.group);
    builtinBtn.hidden = !ToddlAudio.builtIn(line.slug);
    prevBtn.disabled = line.at <= 0;
    nextBtn.disabled = line.at >= LINES.length - 1;
    renderTakes();
    syncRec();
    setPhase('ready');
    say(readyText());
  }

  function open(slug) {
    var at = -1;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].slug === slug) at = i;
    show(at >= 0 ? { slug: slug, group: LINES[at].group, at: at } : { slug: slug, group: '', at: -1 });
    studio.hidden = false;
    ToddlAudio.holdMusic(true);
  }

  function close() {
    cancelRecording();
    hushPlayer();
    studio.hidden = true;
    ToddlAudio.holdMusic(false);
  }

  /* ---------- recording ---------- */

  function cancelRecording() {
    clearTimers();
    if (session) { session.cancel(); session = null; }
    meter.style.transform = '';
  }

  // Opens the mic first (so a permission prompt never interrupts the
  // countdown), counts 3-2-1, then records.
  function startRecording() {
    if (full()) { say(readyText()); return; }
    if (!ToddlRecorder.supported()) { say('Recording isn\u2019t available on this device.'); return; }
    hushPlayer();
    say('Opening the microphone\u2026');
    recBtn.disabled = true;
    ToddlRecorder.start({
      waiting: true,
      maxSeconds: isMessage() ? MESSAGE_SECONDS : WORD_SECONDS,
      onLevel: function (v) { meter.style.transform = 'scaleX(' + Math.max(0.04, v).toFixed(3) + ')'; },
      onAutoStop: function () { if (phase === 'rec') stopRecording(); }
    }).then(function (s) {
      recBtn.disabled = false;
      if (studio.hidden || phase !== 'ready') { s.cancel(); return; }
      session = s;
      say('');
      setPhase('count');
      var n = COUNTDOWN;
      countNum.textContent = n;
      var tick = window.setInterval(function () {
        n--;
        if (n > 0) { countNum.textContent = n; return; }
        window.clearInterval(tick);
        if (!session) return;
        session.begin();
        startedAt = Date.now();
        setPhase('rec');
        showTime();
        timers.push(window.setInterval(showTime, 250));
      }, 1000);
      timers.push(tick);
    }).catch(function (err) {
      recBtn.disabled = false;
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      var missing = err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError');
      say(denied
        ? 'Toddl needs the microphone to record. Allow it in your device\u2019s Settings, under Toddl, then try again.'
        : missing
          ? 'This device has no microphone, so it can\u2019t record. Toddl keeps using its own voice.'
          : 'The microphone could not be opened. Please try again.');
    });
  }

  function showTime() {
    var left = (isMessage() ? MESSAGE_SECONDS : WORD_SECONDS) - Math.floor((Date.now() - startedAt) / 1000);
    recTime.textContent = 'Tap Stop when you\u2019re finished \u00b7 stops by itself in ' + Math.max(0, left) + ' s';
  }

  // Stopping saves straight away: there is no separate Keep step to miss.
  function stopRecording() {
    if (!session || phase !== 'rec') return;
    clearTimers();
    var s = session;
    session = null;
    meter.style.transform = '';
    savedNote.textContent = 'Saving\u2026';
    setPhase('saving');
    s.stop().then(function (take) {
      return ToddlVoices.add(current.slug, take.blob).then(function (id) {
        savedId = id;
        renderTakes();
        syncRec();
        showSaved(take);
        ToddlVoices.url(current.slug, id).then(play).catch(function () { /* ok */ });
      });
    }).catch(function (err) {
      setPhase('ready');
      say('That recording could not be saved' + (err && err.message ? ' (' + err.message + ')' : '') +
        '. Please try again.');
    });
  }

  function showSaved(take) {
    var note;
    if (take.seconds < 0.3 || take.quiet) {
      note = 'We could barely hear you. Listen, and if it\u2019s too quiet, tap Record it again and hold the phone a little closer.';
    } else if (take.loud) {
      note = 'It may be a bit loud. Listen, and if it sounds rough, record it again with the phone a little farther away.';
    } else {
      note = 'Listen to how it sounds. If you\u2019re happy, you\u2019re all done with this one.';
    }
    savedNote.textContent = note;
    var hasNext = current.at >= 0 && current.at < LINES.length - 1;
    nextPrimary.textContent = hasNext ? 'Next word: ' + label(LINES[current.at + 1].slug) + ' \u203a'
      : (isMessage() ? 'All done' : 'Back to the list');
    setPhase('saved');
  }

  tap(recBtn, function () { if (phase === 'ready' && !recBtn.disabled) startRecording(); });
  tap(q('.st-stop'), stopRecording);
  tap(q('.st-again'), function () {
    if (savedId) ToddlVoices.url(current.slug, savedId).then(play).catch(function () { /* ok */ });
  });
  // Replaces the take just saved with a new one.
  tap(q('.st-redo'), function () {
    if (phase !== 'saved') return;
    hushPlayer();
    var id = savedId;
    savedId = null;
    (id ? ToddlVoices.remove(current.slug, id) : Promise.resolve()).then(function () {
      renderTakes();
      syncRec();
      setPhase('ready');
      startRecording();
    });
  });
  tap(nextPrimary, function () {
    if (phase !== 'saved') return;
    hushPlayer();
    if (current.at >= 0 && current.at < LINES.length - 1) step(1);
    else close();
  });

  tap(builtinBtn, function () {
    var u = ToddlAudio.builtIn(current.slug);
    if (u) play(u);
  });
  tap(prevBtn, function () { if (phase === 'ready' && current.at > 0) step(-1); });
  tap(nextBtn, function () { if (phase === 'ready' && current.at < LINES.length - 1) step(1); });
  tap(backBtn, close);

  function step(d) {
    var at = current.at + d;
    show({ slug: LINES[at].slug, group: LINES[at].group, at: at });
  }

  /* ---------- the "Your voice" tab ---------- */

  var list = document.getElementById('voice-lines');
  var progress = document.getElementById('voice-progress');
  var btnStart = document.getElementById('btn-voice-start');
  var btnClear = document.getElementById('btn-voice-clear');

  function renderList() {
    if (!list) return;
    list.innerHTML = '';
    ToddlAudio.LINES.forEach(function (g) {
      list.appendChild(el('h4', 'voice-group', g.group));
      var chips = el('div', 'voice-chips');
      g.words.forEach(function (slug) {
        var n = ToddlVoices.count(slug);
        var chip = el('button', 'voice-chip' + (n ? ' is-done' : ''),
          label(slug) + (n ? '<span class="voice-count" aria-label="' + n + ' takes">' + n + '</span>' : ''));
        tap(chip, function () { open(slug); });
        chips.appendChild(chip);
      });
      list.appendChild(chips);
    });
    var done = LINES.filter(function (l) { return ToddlVoices.count(l.slug); }).length;
    progress.textContent = done + ' of ' + LINES.length + ' lines recorded';
    btnStart.textContent = done ? 'Continue recording' : 'Start recording';
    btnClear.hidden = !ToddlVoices.recordedLines().length;
  }

  if (btnStart) {
    tap(btnStart, function () {
      var next = LINES.filter(function (l) { return !ToddlVoices.count(l.slug); })[0] || LINES[0];
      open(next.slug);
    });
  }
  if (btnClear) {
    confirmTap(btnClear, btnClear.textContent, 'Tap again to delete every recording', function () {
      ToddlVoices.removeAll();
    });
  }
  if (!ToddlRecorder.supported()) {
    var warn = document.getElementById('voice-unsupported');
    if (warn) warn.hidden = false;
  }

  ToddlVoices.onChange(renderList);
  renderList();

  window.ToddlStudio = { open: open, close: close, label: label };
})();
