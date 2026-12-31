/* ============================================================
   Voice review results — for Toddl's developer, on the website only.

   Shows what every tester has marked so far, half-finished reviews
   included, and refreshes by itself. Reading needs the results key:
   open the page once as review.results.html#key=... and the key is
   kept in this browser (and taken out of the address bar).
   ============================================================ */

(function () {
  'use strict';

  var KEY = 'toddl-review-key';
  var EVERY = 10000;            // ms between refreshes
  var OK = ToddlReview.OK, NO = ToddlReview.NO;
  var el = ToddlReview.el;

  function $(id) { return document.getElementById(id); }
  var out = $('results');
  var updated = $('results-updated');
  var form = $('results-key-form');
  var keyBox = $('results-key');

  var key = '';
  try { key = localStorage.getItem(KEY) || ''; } catch (e) { /* private mode */ }
  // the key arrives once in the link, then leaves the address bar
  function takeKeyFromLink() {
    var k = (/[#&]key=([^&]+)/.exec(location.hash) || [])[1];
    if (!k) return false;
    setKey(decodeURIComponent(k));
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* file: pages */ }
    return true;
  }

  function setKey(k) {
    key = k;
    try {
      if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY);
    } catch (e) { /* private mode */ }
  }

  function ago(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 90) return 'just now';
    if (s < 5400) return Math.round(s / 60) + ' min ago';
    if (s < 129600) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' days ago';
  }

  function lineText(l) {
    return (l.said ? l.shown + ' \u201C' + l.said + '\u201D' : l.shown) +
      (l.english && l.english !== l.shown ? ' (' + l.english + ')' : '');
  }

  // A folded list of plain line names.
  function folded(title, lines) {
    var d = el('details', 'results-more');
    d.appendChild(el('summary', '', title + ' (' + lines.length + ')'));
    d.appendChild(el('p', '', lines.map(function (l) { return l.shown; }).join(', ')));
    return d;
  }

  var open = {};                // which folded lists are open, kept across refreshes

  function tester(code, id, rows, lines) {
    var by = {};
    rows.forEach(function (r) { by[r.slug] = r; });
    var last = rows.reduce(function (a, r) { return r.updated_at > a ? r.updated_at : a; }, '');
    function redo(l) { return ToddlReview.redoneFor(code, l.slug); }
    var groups = { again: [], no: [], noted: [], ok: [], todo: [] };
    lines.forEach(function (l) {
      var r = by[l.slug];
      if (!r || (!r.mark && !r.note)) groups.todo.push(l);
      // marked before the line was recorded again: not reviewed, as far as the new clip goes
      else if (redo(l) && new Date(r.updated_at) < new Date(redo(l).at)) groups.again.push(l);
      else if (r.mark === NO) groups.no.push(l);
      // an approved new recording is listed too, so a fix is seen to have worked
      else if (r.note || redo(l)) groups.noted.push(l);
      else groups.ok.push(l);
    });
    var done = lines.length - groups.todo.length - groups.again.length;
    var okCount = groups.noted.concat(groups.ok).filter(function (l) { return by[l.slug].mark === OK; }).length;

    var box = el('section', 'results-tester');
    box.appendChild(el('h3', '', rows[0].name || 'No name given'));
    box.appendChild(el('p', 'results-meta',
      done + ' of ' + lines.length + ' reviewed' + (done < lines.length ? ' (not finished)' : '') +
      ': ' + okCount + ' approved, ' + groups.no.length + ' rejected' +
      (groups.again.length ? ', ' + groups.again.length + ' recorded again and waiting for a recheck' : '') +
      ' \u00B7 last mark ' + ago(last) +
      (rows[0].pack ? ' \u00B7 pack ' + rows[0].pack : '') + ' \u00B7 tester ' + id.slice(0, 8)));

    function noted(list, cls, glyph) {
      if (!list.length) return;
      var ul = el('ul', 'results-list');
      list.forEach(function (l) {
        var r = by[l.slug];
        var li = el('li');
        li.appendChild(el('span', r.mark ? cls : 'mark-note', (r.mark ? glyph : '?') + ' '));
        li.appendChild(el('strong', '', lineText(l)));
        if (r.note) li.appendChild(document.createTextNode(': ' + r.note));
        // a fresh mark on a line that was recorded again: what it was recorded again for
        if (list !== groups.again && redo(l)) {
          li.appendChild(el('span', 'review-hint', 'new recording; the old one got \u201C' + redo(l).note + '\u201D'));
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    noted(groups.no, 'mark-no', '\u2717');
    noted(groups.noted, 'mark-ok', '\u2713');
    if (groups.again.length) {
      box.appendChild(el('p', 'results-meta', 'Recorded again, waiting for a recheck (marks are for the old recording):'));
      noted(groups.again, 'mark-no', '\u2717');
    }

    [['Approved with no note', groups.ok], ['Not reviewed yet', groups.todo]].forEach(function (g) {
      if (!g[1].length) return;
      var d = folded(g[0], g[1]);
      var name = code + '/' + id + '/' + g[0];
      d.open = !!open[name];
      d.addEventListener('toggle', function () { open[name] = d.open; });
      box.appendChild(d);
    });
    return box;
  }

  function render(rows) {
    out.textContent = '';
    if (!rows.length) { out.appendChild(el('p', '', 'No tester has marked anything yet.')); return; }
    var langs = {};
    rows.forEach(function (r) {
      var t = langs[r.lang] || (langs[r.lang] = {});
      (t[r.tester] || (t[r.tester] = [])).push(r);
    });
    Object.keys(langs).sort().forEach(function (code) {
      var lang = ToddlLang.get(code);
      var ids = Object.keys(langs[code]);
      out.appendChild(el('h2', '', (lang ? lang.name : code) + ': ' + ids.length +
        (ids.length === 1 ? ' tester' : ' testers')));
      var lines = lang ? ToddlReview.lines(code) : [];
      ids.forEach(function (id) { out.appendChild(tester(code, id, langs[code][id], lines)); });
    });
  }

  var timer = null;

  function askKey(text) {
    clearTimeout(timer);
    out.textContent = '';
    updated.textContent = text;
    form.hidden = false;
  }

  function refresh() {
    clearTimeout(timer);
    if (!key) { askKey('Enter the results key to see the reviews.'); return; }
    ToddlReview.rpc('voice_review_results', { p_key: key }).then(function (rows) {
      form.hidden = true;
      render(rows || []);
      updated.textContent = 'Updated ' + new Date().toLocaleTimeString() +
        '. Refreshes every ' + (EVERY / 1000) + ' seconds while this page is open.';
      timer = setTimeout(refresh, EVERY);
    }, function (err) {
      // the storage answers a wrong key with a client error
      if (err && err.status >= 400 && err.status < 500) {
        setKey('');
        askKey('That key was not accepted. Enter the results key.');
        return;
      }
      updated.textContent = 'Could not reach the review storage. Trying again shortly.';
      timer = setTimeout(refresh, EVERY);
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    setKey(keyBox.value.trim());
    keyBox.value = '';
    refresh();
  });

  // no need to keep asking while the page is in the background
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(timer); else refresh();
  });

  window.addEventListener('hashchange', function () { if (takeKeyFromLink()) refresh(); });

  takeKeyFromLink();
  refresh();
})();
