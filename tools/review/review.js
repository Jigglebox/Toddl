/* ============================================================
   Voice line review — a tool for testers, on the website only.

   Lists every line Toddl says in each language, straight from the
   same line list (ToddlAudio.linesFor), language files (ToddlLang)
   and voice packs (ToddlPacks.fetch) the app uses, so the tester
   hears exactly what ships. Each line gets a play button, an
   approve / reject mark and a note.

   Every mark and note is kept in this browser (localStorage) and
   saved to Toddl's review storage as the tester goes, so a review
   that stops halfway is still seen (review.results.html). A save
   that fails, say offline, is tried again until it gets through.

   Lines recorded again since the tester marked them (review.redone.js)
   come first and ask for a fresh mark; the old one stays stored until
   the tester gives it.
   ============================================================ */

(function () {
  'use strict';

  // { id, name, marks: { code: { slug: { mark: 'ok'|'no', note, redo } } },
  //   (redo: which new recording the mark is for, see review.redone.js)
  //   unsent: { code: { slug: true } }, nameUnsent }
  var KEY = 'toddl-review';
  var OK = ToddlReview.OK, NO = ToddlReview.NO;
  var el = ToddlReview.el;

  var state = { name: '', marks: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved.marks === 'object') state = saved;
  } catch (e) { /* nothing saved yet */ }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () {
      return Math.floor(Math.random() * 16).toString(16);
    });
  }

  // First visit, or marks made before saving existed: send everything.
  if (!state.id) {
    state.id = uuid();
    state.unsent = {};
    Object.keys(state.marks).forEach(function (c) {
      state.unsent[c] = {};
      Object.keys(state.marks[c]).forEach(function (slug) { state.unsent[c][slug] = true; });
    });
  }
  state.unsent = state.unsent || {};

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  function $(id) { return document.getElementById(id); }

  var langSel = $('review-lang');
  var nameBox = $('review-name');
  var list = $('review-lines');
  var status = $('review-status');
  var progress = $('review-progress');
  var savedNote = $('review-saved');

  var code = 'en';
  var lines = [];               // [{ slug, group, shown, said, english }]
  var pack = null;              // the open voice pack ({ v, clips }), null for English
  var urls = {};                // slug -> playable URL
  var player = new Audio();
  var playingRow = null;

  function marks() { return state.marks[code] || (state.marks[code] = {}); }
  // True if the line was recorded again since the tester marked it.
  function stale(slug) {
    var e = marks()[slug];
    var r = ToddlReview.redoneFor(code, slug);
    return !!(e && r && e.redo !== r.at);
  }
  // A mark for an old recording does not count for the new one.
  function entry(slug) { return stale(slug) ? {} : marks()[slug] || {}; }

  // Keep only entries that say something, so a cleared line is unreviewed again.
  function setEntry(slug, change) {
    var old = stale(slug);
    var e = entry(slug);
    Object.keys(change).forEach(function (k) { e[k] = change[k]; });
    var r = ToddlReview.redoneFor(code, slug);
    if (r) e.redo = r.at;
    if (!e.mark && !e.note) {
      if (old) return;            // nothing new said: the mark for the old recording stays
      delete marks()[slug];
    } else marks()[slug] = e;
    unsent(code)[slug] = true;
    save();
    showProgress();
    syncSoon();
  }

  /* ---------- saving to the review storage ---------- */

  function unsent(c) { return state.unsent[c] || (state.unsent[c] = {}); }

  var packs = {};               // code -> pack version heard in this visit
  var syncing = false;
  var syncTimer = null;

  function pending() {
    return !!state.nameUnsent || Object.keys(state.unsent).some(function (c) {
      return Object.keys(state.unsent[c]).length;
    });
  }

  function showSaved(failed) {
    savedNote.textContent = failed ? 'Not saved yet. Check the internet connection; this page keeps trying.'
      : pending() ? 'Saving\u2026' : 'All your marks are saved.';
    savedNote.classList.toggle('is-failed', !!failed);
  }

  function syncSoon(ms) {
    showSaved();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, ms == null ? 800 : ms);
  }

  // One call per language with unsent lines. What was sent is only
  // ticked off if the tester has not changed it again meanwhile.
  function sync() {
    clearTimeout(syncTimer);
    if (syncing || !pending()) { showSaved(); return; }
    syncing = true;
    var name = state.name || '';
    var codes = Object.keys(state.unsent).filter(function (c) { return Object.keys(state.unsent[c]).length; });
    if (!codes.length) codes = [code];          // only the name changed
    var calls = codes.map(function (c) {
      var sentNow = {};
      var list = Object.keys(unsent(c)).map(function (slug) {
        var e = (state.marks[c] || {})[slug] || {};
        sentNow[slug] = JSON.stringify(e);
        return { slug: slug, mark: e.mark || '', note: e.note || '' };
      });
      return ToddlReview.rpc('save_voice_review', {
        p_tester: state.id, p_name: name, p_lang: c, p_pack: packs[c] || '', p_marks: list
      }).then(function () {
        Object.keys(sentNow).forEach(function (slug) {
          if (JSON.stringify((state.marks[c] || {})[slug] || {}) === sentNow[slug]) delete unsent(c)[slug];
        });
      });
    });
    Promise.all(calls).then(function () {
      if ((state.name || '') === name) delete state.nameUnsent;
      syncing = false;
      save();
      if (pending()) syncSoon(); else showSaved();
    }, function () {
      syncing = false;
      save();
      showSaved(true);
      syncTimer = setTimeout(sync, 15000);
    });
  }

  window.addEventListener('online', function () { syncSoon(0); });
  window.addEventListener('pagehide', function () { if (pending()) sync(); });

  function count(mark) {
    return lines.filter(function (l) { return entry(l.slug).mark === mark; }).length;
  }

  function showProgress() {
    var ok = count(OK), no = count(NO);
    var again = lines.filter(function (l) { return l.again && !entry(l.slug).mark; }).length;
    progress.textContent = (ok + no) + ' of ' + lines.length + ' reviewed: ' +
      ok + ' approved, ' + no + ' rejected' +
      (again ? ' \u00B7 ' + again + (again === 1 ? ' new recording' : ' new recordings') + ' to check' : '');
  }

  /* ---------- the lines of one language ---------- */

  var AGAIN = 'New recordings: please listen again';

  // For a tester who has already been through this language, the lines
  // recorded again since go first, in a group of their own.
  function buildLines() {
    lines = ToddlReview.lines(code);
    var been = Object.keys(marks()).length > 0;
    var first = lines.filter(function (l) { return been && ToddlReview.redoneFor(code, l.slug); });
    first.forEach(function (l) { l.group = AGAIN; l.again = ToddlReview.redoneFor(code, l.slug).note; });
    lines = first.concat(lines.filter(function (l) { return !l.again; }));
  }

  function src(slug) {
    if (code === 'en') return 'audio/words/' + slug + '.mp3';
    if (!pack || !pack.clips[slug]) return null;
    return urls[slug] || (urls[slug] = URL.createObjectURL(pack.clips[slug]));
  }

  function stop() {
    player.pause();
    if (playingRow) playingRow.classList.remove('is-playing');
    playingRow = null;
  }
  player.addEventListener('ended', stop);
  player.addEventListener('error', stop);

  function play(line, row) {
    stop();
    player.src = src(line.slug);
    playingRow = row;
    row.classList.add('is-playing');
    var p = player.play();
    if (p && p.catch) p.catch(stop);
  }

  function row(line) {
    var r = el('div', 'review-line');
    var e = entry(line.slug);

    var playBtn = el('button', 'review-play', '\u25B6');
    playBtn.type = 'button';
    playBtn.setAttribute('aria-label', 'Play ' + line.shown);
    playBtn.disabled = !src(line.slug);
    playBtn.addEventListener('click', function () { play(line, r); });

    var word = el('div', 'review-word', line.shown);
    var hint = [];
    if (line.said) hint.push('says \u201C' + line.said + '\u201D');
    if (line.english && line.english !== line.shown) hint.push('English: ' + line.english);
    if (line.again) hint.push('recorded again after the note \u201C' + line.again + '\u201D');
    if (playBtn.disabled) hint.push('no clip in this pack');
    if (hint.length) word.appendChild(el('span', 'review-hint', hint.join(' \u00B7 ')));

    function markBtn(mark, cls, glyph, name) {
      var b = el('button', cls, glyph);
      b.type = 'button';
      b.setAttribute('aria-label', name + ' ' + line.shown);
      b.addEventListener('click', function () {
        // pressing the active mark again clears it
        setEntry(line.slug, { mark: entry(line.slug).mark === mark ? '' : mark });
        paint();
      });
      return b;
    }
    var okBtn = markBtn(OK, 'review-ok', '\u2713', 'Approve');
    var noBtn = markBtn(NO, 'review-no', '\u2717', 'Reject');

    var note = el('input', 'review-note');
    note.type = 'text';
    note.placeholder = 'Note';
    note.setAttribute('aria-label', 'Note for ' + line.shown);
    note.value = e.note || '';
    note.addEventListener('input', function () { setEntry(line.slug, { note: note.value.trim() }); });

    function paint() {
      var m = entry(line.slug).mark;
      okBtn.setAttribute('aria-pressed', String(m === OK));
      noBtn.setAttribute('aria-pressed', String(m === NO));
      r.classList.toggle('is-ok', m === OK);
      r.classList.toggle('is-no', m === NO);
    }
    paint();

    [playBtn, word, okBtn, noBtn, note].forEach(function (n) { r.appendChild(n); });
    return r;
  }

  function render() {
    list.textContent = '';
    var group = null;
    lines.forEach(function (line) {
      if (line.group !== group) {
        group = line.group;
        list.appendChild(el('h2', '', group));
      }
      list.appendChild(row(line));
    });
    showProgress();
  }

  function say(text) {
    status.textContent = text || '';
    status.hidden = !text;
  }

  function show(c) {
    stop();
    Object.keys(urls).forEach(function (s) { URL.revokeObjectURL(urls[s]); });
    urls = {};
    pack = null;
    code = c;
    list.lang = ToddlLang.get(c).locale || c;
    buildLines();
    try { history.replaceState(null, '', '?lang=' + c); } catch (e) { /* file: pages */ }
    if (c === 'en') { say(''); render(); return; }
    list.textContent = '';
    progress.textContent = '';
    say('Loading the voices\u2026');
    ToddlPacks.fetch(c).then(function (p) {
      if (code !== c) return;       // the tester moved on meanwhile
      pack = p;
      packs[c] = p.v;
      say('');
      render();
    }, function () {
      if (code !== c) return;
      say('The voices did not load. Check the internet connection, then pick the language again.');
      render();                     // marks and notes still show; play is off
    });
  }

  var clearBtn = $('review-clear');
  var clearArmed = false;
  clearBtn.addEventListener('click', function () {
    if (!clearArmed) {
      clearArmed = true;
      clearBtn.textContent = 'Tap again to clear every mark and note for this language';
      return;
    }
    clearArmed = false;
    clearBtn.textContent = 'Clear my marks for this language';
    Object.keys(marks()).forEach(function (slug) { unsent(code)[slug] = true; });
    delete state.marks[code];
    save();
    render();
    syncSoon(0);
  });

  /* ---------- start ---------- */

  ToddlLang.list().forEach(function (p) {
    var o = el('option', '', p.name);
    o.value = p.code;
    langSel.appendChild(o);
  });
  langSel.addEventListener('change', function () { show(langSel.value); });

  nameBox.value = state.name || '';
  nameBox.addEventListener('input', function () {
    state.name = nameBox.value.trim();
    state.nameUnsent = true;
    save();
    syncSoon(1500);
  });

  // ?lang=es opens straight on a language, so each tester gets their own link
  var asked = (/[?&]lang=([a-z-]+)/.exec(location.search) || [])[1];
  langSel.value = ToddlLang.get(asked) ? asked : ToddlLang.code();
  show(langSel.value);
  save();
  syncSoon(0);
})();
