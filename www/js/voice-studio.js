/* ============================================================
   Voice studio — the grown-ups' recording tool (behind the
   grown-ups gate, like everything in that menu).

   "Your voice" lists every line Toddl says. Tapping one opens the
   studio card: the line in big letters, Toddl's own take to listen
   to, one big record button, and the takes kept so far. After each
   take the grown-up hears it back and chooses Keep or Try again;
   nothing is saved until they choose Keep. Up to five takes per
   line; the game picks one at random each time.

   The Birthday theme's message uses the same card (line
   'birthday-message'), opened from the Themes tab.
   ============================================================ */

(function () {
  'use strict';

  var WORD_SECONDS = 4;
  var MESSAGE_SECONDS = 12;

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

  function hintFor(slug, group) {
    if (slug === 'birthday-message') {
      return 'Say anything you like, up to ' + MESSAGE_SECONDS + ' seconds. For example: ' +
        '\u201cHappy birthday, buddy! Daddy loves you!\u201d';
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
  function play(url) {
    try {
      player.pause();
      player.src = url;
      player.currentTime = 0;
      var p = player.play();
      if (p && p.catch) p.catch(function () { /* nothing to do */ });
    } catch (e) { /* ok */ }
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
        '<p class="studio-step"></p>' +
        '<button class="studio-close" aria-label="Close">Done</button>' +
      '</div>' +
      '<div class="studio-main">' +
        '<div class="studio-line">' +
          '<p class="studio-say">Say</p>' +
          '<p class="studio-word"></p>' +
          '<p class="studio-hint"></p>' +
          '<button class="studio-builtin"><span class="studio-play-icon" aria-hidden="true"></span>Hear Toddl\u2019s voice</button>' +
          '<div class="studio-takes"></div>' +
        '</div>' +
        '<div class="studio-deck">' +
          '<button class="studio-rec" aria-label="Record"><span class="studio-rec-ring"></span><span class="studio-rec-dot"></span></button>' +
          '<p class="studio-status" role="status"></p>' +
          '<div class="studio-review" hidden>' +
            '<button class="studio-btn is-again">Play again</button>' +
            '<button class="studio-btn is-retry">Try again</button>' +
            '<button class="studio-btn is-keep">Keep this take</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="studio-nav">' +
        '<button class="studio-btn is-prev">\u2039 Previous</button>' +
        '<button class="studio-btn is-next">Next \u203a</button>' +
      '</div>' +
    '</div>';
  screen.appendChild(studio);

  function q(sel) { return studio.querySelector(sel); }
  var stepEl = q('.studio-step'), wordEl = q('.studio-word'), hintEl = q('.studio-hint');
  var takesEl = q('.studio-takes'), statusEl = q('.studio-status'), recBtn = q('.studio-rec');
  var ring = q('.studio-rec-ring'), review = q('.studio-review'), builtinBtn = q('.studio-builtin');
  var prevBtn = q('.is-prev'), nextBtn = q('.is-next'), navEl = q('.studio-nav');

  var current = null;      // { slug, group, at (index in LINES or -1) }
  var phase = 'idle';      // idle | starting | recording | review | saving
  var session = null;
  var pending = null;      // { blob, url, quiet, loud }
  var startedAt = 0;
  var clock = null;

  function say(text) { statusEl.textContent = text || ''; }

  function setPhase(p) {
    phase = p;
    studio.setAttribute('data-phase', p);
    recBtn.setAttribute('aria-label', p === 'recording' ? 'Stop recording' : 'Record');
    review.hidden = p !== 'review';
    recBtn.hidden = p === 'review' || p === 'saving';
    navEl.classList.toggle('is-busy', p !== 'idle');
  }

  function idleText() {
    var n = ToddlVoices.count(current.slug);
    if (n >= ToddlVoices.MAX_TAKES) return 'That\u2019s ' + n + ' takes, the most for one line. Delete one to record another.';
    return n ? 'Tap the red button to add another take.' : 'Tap the red button, then speak.';
  }

  function renderTakes() {
    var ids = ToddlVoices.takes(current.slug);
    takesEl.innerHTML = '';
    if (!ids.length) {
      takesEl.appendChild(el('p', 'studio-takes-empty',
        current.slug === 'birthday-message'
          ? 'No message yet. Until you record one, Toddl says \u201cHappy birthday\u201d.'
          : 'No takes yet. Toddl uses its own voice for this line.'));
      return;
    }
    takesEl.appendChild(el('p', 'studio-takes-title',
      'Your takes' + (ids.length > 1 ? ' \u00b7 the game picks one at random' : '')));
    ids.forEach(function (id, i) {
      var row = el('div', 'studio-take');
      var playBtn = el('button', 'studio-take-play',
        '<span class="studio-play-icon" aria-hidden="true"></span>Take ' + (i + 1));
      tap(playBtn, function () {
        ToddlVoices.url(current.slug, id).then(play).catch(function () { say('That take could not be played.'); });
      });
      var del = el('button', 'studio-take-delete', 'Delete');
      confirmTap(del, 'Delete', 'Tap to delete', function () {
        hushPlayer();
        ToddlVoices.remove(current.slug, id).then(function () { renderTakes(); say(idleText()); });
      });
      row.appendChild(playBtn);
      row.appendChild(del);
      takesEl.appendChild(row);
    });
  }

  function show(line) {
    stopRecording(true);
    discardPending();
    current = line;
    var isMessage = line.slug === 'birthday-message';
    stepEl.textContent = isMessage ? 'Birthday theme'
      : line.group + ' \u00b7 line ' + (line.at + 1) + ' of ' + LINES.length;
    wordEl.textContent = isMessage ? 'Your birthday message' : '\u201c' + label(line.slug) + '\u201d';
    wordEl.classList.toggle('is-long', isMessage);
    q('.studio-say').hidden = isMessage;
    hintEl.textContent = hintFor(line.slug, line.group);
    builtinBtn.hidden = !ToddlAudio.builtIn(line.slug);
    navEl.hidden = line.at < 0;
    prevBtn.disabled = line.at <= 0;
    nextBtn.disabled = line.at >= LINES.length - 1;
    renderTakes();
    setPhase('idle');
    say(idleText());
  }

  function open(slug) {
    var at = -1;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].slug === slug) at = i;
    show(at >= 0 ? { slug: slug, group: LINES[at].group, at: at } : { slug: slug, group: '', at: -1 });
    studio.hidden = false;
    ToddlAudio.holdMusic(true);
  }

  function close() {
    stopRecording(true);
    discardPending();
    hushPlayer();
    studio.hidden = true;
    ToddlAudio.holdMusic(false);
  }

  function discardPending() {
    if (pending && pending.url) URL.revokeObjectURL(pending.url);
    pending = null;
  }

  /* ---------- recording ---------- */

  function tick() {
    var s = Math.floor((Date.now() - startedAt) / 1000);
    say('Recording\u2026 0:' + (s < 10 ? '0' : '') + s + '  \u00b7  tap to stop');
  }

  function startRecording() {
    if (ToddlVoices.count(current.slug) >= ToddlVoices.MAX_TAKES) { say(idleText()); return; }
    if (!ToddlRecorder.supported()) { say('Recording isn\u2019t available on this device.'); return; }
    hushPlayer();
    setPhase('starting');
    say('Opening the microphone\u2026');
    var max = current.slug === 'birthday-message' ? MESSAGE_SECONDS : WORD_SECONDS;
    ToddlRecorder.start({
      maxSeconds: max,
      onLevel: function (v) { ring.style.transform = 'scale(' + (1 + v * 0.6).toFixed(3) + ')'; },
      onAutoStop: function () { if (phase === 'recording') stopRecording(false); }
    }).then(function (s) {
      if (phase !== 'starting' || studio.hidden) { s.cancel(); return; }
      session = s;
      startedAt = Date.now();
      setPhase('recording');
      tick();
      clock = window.setInterval(tick, 250);
    }).catch(function (err) {
      setPhase('idle');
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      say(denied
        ? 'Toddl needs the microphone to record. Allow it in your device\u2019s Settings, under Toddl.'
        : 'The microphone could not be opened. Please try again.');
    });
  }

  // cancel: true throws the take away (closing, switching lines)
  function stopRecording(cancel) {
    if (clock) { window.clearInterval(clock); clock = null; }
    ring.style.transform = '';
    if (phase === 'starting') { setPhase('idle'); return; }
    if (!session) return;
    var s = session;
    session = null;
    if (cancel) { s.cancel(); setPhase('idle'); return; }
    s.stop().then(function (take) {
      discardPending();
      take.url = URL.createObjectURL(take.blob);
      pending = take;
      setPhase('review');
      if (take.seconds < 0.25 || take.quiet) {
        say('We could barely hear that. Move a little closer and try again.');
      } else if (take.loud) {
        say('That was a bit loud. Hold the phone a little farther away, or keep it if it sounds good.');
      } else {
        say('Here\u2019s how it sounds. Keep it, or try again.');
      }
      play(take.url);
    });
  }

  tap(recBtn, function () {
    if (phase === 'idle') startRecording();
    else if (phase === 'recording') stopRecording(false);
  });

  tap(q('.is-again'), function () { if (pending) play(pending.url); });
  tap(q('.is-retry'), function () {
    hushPlayer();
    discardPending();
    setPhase('idle');
    startRecording();
  });
  tap(q('.is-keep'), function () {
    if (!pending || phase !== 'review') return;
    hushPlayer();
    setPhase('saving');
    say('Saving on this device\u2026');
    ToddlVoices.add(current.slug, pending.blob).then(function () {
      discardPending();
      renderTakes();
      setPhase('idle');
      var n = ToddlVoices.count(current.slug);
      say(current.at >= 0 && current.at < LINES.length - 1
        ? 'Saved! Record another take, or tap Next for the next line.'
        : (n > 1 ? 'Saved! Toddl will pick one of your ' + n + ' takes at random.' : 'Saved!'));
    }).catch(function () {
      setPhase('review');
      say('That take could not be saved. Please try again.');
    });
  });

  tap(builtinBtn, function () {
    var u = ToddlAudio.builtIn(current.slug);
    if (u) play(u);
  });
  tap(prevBtn, function () { if (phase === 'idle' && current.at > 0) step(-1); });
  tap(nextBtn, function () { if (phase === 'idle' && current.at < LINES.length - 1) step(1); });
  tap(q('.studio-close'), close);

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
