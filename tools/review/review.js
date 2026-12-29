/* ============================================================
   Voice line review — a tool for testers, on the website only.

   Lists every line Toddl says in each language, straight from the
   same line list (ToddlAudio.linesFor), language files (ToddlLang)
   and voice packs (ToddlPacks.fetch) the app uses, so the tester
   hears exactly what ships. Each line gets a play button, an
   approve / reject mark and a note.

   Marks stay in this browser (localStorage) until the tester sends
   them: by email, the device's share sheet, or copy and paste.
   Nothing is uploaded by the page itself.
   ============================================================ */

(function () {
  'use strict';

  var SEND_TO = 'instinctengineer@gmail.com';
  var KEY = 'toddl-review';     // { name, marks: { code: { slug: { mark: 'ok'|'no', note } } } }
  var OK = 'ok', NO = 'no';

  var state = { name: '', marks: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved.marks === 'object') state = saved;
  } catch (e) { /* nothing saved yet */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var langSel = $('review-lang');
  var nameBox = $('review-name');
  var list = $('review-lines');
  var status = $('review-status');
  var progress = $('review-progress');
  var sent = $('review-sent');

  var code = 'en';
  var lines = [];               // [{ slug, group, shown, said, english }]
  var pack = null;              // the open voice pack ({ v, clips }), null for English
  var urls = {};                // slug -> playable URL
  var player = new Audio();
  var playingRow = null;

  function marks() { return state.marks[code] || (state.marks[code] = {}); }
  function entry(slug) { return marks()[slug] || {}; }

  // Keep only entries that say something, so a cleared line is unreviewed again.
  function setEntry(slug, change) {
    var e = entry(slug);
    Object.keys(change).forEach(function (k) { e[k] = change[k]; });
    if (!e.mark && !e.note) delete marks()[slug]; else marks()[slug] = e;
    save();
    showProgress();
  }

  function count(mark) {
    return lines.filter(function (l) { return entry(l.slug).mark === mark; }).length;
  }

  function showProgress() {
    var ok = count(OK), no = count(NO);
    progress.textContent = (ok + no) + ' of ' + lines.length + ' reviewed: ' +
      ok + ' approved, ' + no + ' rejected';
  }

  /* ---------- the lines of one language ---------- */

  function buildLines() {
    lines = [];
    ToddlAudio.linesFor(code).forEach(function (g) {
      g.words.forEach(function (slug) {
        var shown = ToddlLang.label(slug, code);
        var said = ToddlLang.speak(slug, code);
        lines.push({
          slug: slug, group: g.group, shown: shown,
          // only where the voice says something other than what is shown (letter names)
          said: said.toLowerCase() === shown.toLowerCase() ? '' : said,
          english: code === 'en' ? '' : ToddlLang.label(slug, 'en')
        });
      });
    });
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
    sent.hidden = true;
    try { history.replaceState(null, '', '?lang=' + c); } catch (e) { /* file: pages */ }
    if (c === 'en') { say(''); render(); return; }
    list.textContent = '';
    progress.textContent = '';
    say('Loading the voices\u2026');
    ToddlPacks.fetch(c).then(function (p) {
      if (code !== c) return;       // the tester moved on meanwhile
      pack = p;
      say('');
      render();
    }, function () {
      if (code !== c) return;
      say('The voices did not load. Check the internet connection, then pick the language again.');
      render();                     // marks and notes still show; play is off
    });
  }

  /* ---------- sending ---------- */

  function report() {
    var lang = ToddlLang.get(code);
    var by = { ok: [], no: [], noted: [], todo: [] };
    lines.forEach(function (l) {
      var e = entry(l.slug);
      var text = l.slug + ' \u201C' + (l.said || l.shown) + '\u201D' + (e.note ? ': ' + e.note : '');
      if (e.mark === NO) by.no.push('\u2717 ' + text);
      else if (e.mark === OK && e.note) by.noted.push('\u2713 ' + text);
      else if (e.mark === OK) by.ok.push(l.slug);
      else if (e.note) by.noted.push('? ' + text);
      else by.todo.push(l.slug);
    });
    var out = [
      'Toddl voice review: ' + lang.name + ' (' + code + ')' + (pack ? ', pack ' + pack.v : ''),
      'Tester: ' + (state.name || 'not given'),
      (lines.length - by.todo.length) + ' of ' + lines.length + ' reviewed: ' +
        count(OK) + ' approved, ' + count(NO) + ' rejected'
    ];
    function section(title, items, sep) {
      if (items.length) out.push('', title, items.join(sep));
    }
    section('REJECTED', by.no, '\n');
    section('NOTES', by.noted, '\n');
    section('APPROVED', by.ok, ', ');
    section('NOT REVIEWED', by.todo, ', ');
    return out.join('\n');
  }

  function subject() { return 'Toddl voice review: ' + ToddlLang.get(code).name; }

  function told(text) {
    sent.textContent = text;
    sent.hidden = false;
  }

  $('review-email').addEventListener('click', function () {
    window.location.href = 'mailto:' + SEND_TO + '?subject=' + encodeURIComponent(subject()) +
      '&body=' + encodeURIComponent(report());
    told('Opening your email app. If nothing opens, use Copy it and send the text to ' + SEND_TO + '.');
  });

  if (navigator.share) {
    $('review-share').hidden = false;
    $('review-share').addEventListener('click', function () {
      navigator.share({ title: subject(), text: report() }).catch(function () { /* closed */ });
    });
  }

  $('review-copy').addEventListener('click', function () {
    var text = report();
    function fallback() {
      var box = el('textarea');
      box.value = text;
      document.body.appendChild(box);
      box.select();
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) { /* not allowed */ }
      document.body.removeChild(box);
      told(done ? 'Copied. Paste it into a message to ' + SEND_TO + '.' : 'Copying is not allowed here. Use Email it.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        told('Copied. Paste it into a message to ' + SEND_TO + '.');
      }, fallback);
    } else fallback();
  });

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
    delete state.marks[code];
    save();
    render();
  });

  /* ---------- start ---------- */

  ToddlLang.list().forEach(function (p) {
    var o = el('option', '', p.name);
    o.value = p.code;
    langSel.appendChild(o);
  });
  langSel.addEventListener('change', function () { show(langSel.value); });

  nameBox.value = state.name || '';
  nameBox.addEventListener('input', function () { state.name = nameBox.value.trim(); save(); });

  // ?lang=es opens straight on a language, so each tester gets their own link
  var asked = (/[?&]lang=([a-z-]+)/.exec(location.search) || [])[1];
  langSel.value = ToddlLang.get(asked) ? asked : ToddlLang.code();
  show(langSel.value);
})();
