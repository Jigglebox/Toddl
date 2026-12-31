/* Shared by the voice line review page and its results view:
   the line list of a language, and calls to Toddl's review storage
   (a Supabase project; tables and functions are in tools/review/schema.sql).
   The key below is the project's public one: it can only call the two
   functions that schema grants, never read the tables. */

(function () {
  'use strict';

  var API = 'https://knelnhqmjzwnhsaavikp.supabase.co/rest/v1/rpc/';
  var KEY = 'sb_publishable_1GKboE7Fz3NbREowXMygxg_EqFCvm9T';

  // Resolves with the function's answer; rejects with { status } otherwise.
  function rpc(name, args) {
    return fetch(API + name, {
      method: 'POST',
      keepalive: true,              // a save still goes out as the page closes
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json', apikey: KEY },
      body: JSON.stringify(args)
    }).then(function (r) {
      if (!r.ok) throw { status: r.status };
      return r.status === 204 ? null : r.json();
    });
  }

  // Every line of a language: [{ slug, group, shown, said, english }]
  function lines(code) {
    var out = [];
    ToddlAudio.linesFor(code).forEach(function (g) {
      g.words.forEach(function (slug) {
        var shown = ToddlLang.label(slug, code);
        var said = ToddlLang.speak(slug, code);
        out.push({
          slug: slug, group: g.group, shown: shown,
          // only where the voice says something other than what is shown (letter names)
          said: said.toLowerCase() === shown.toLowerCase() ? '' : said,
          english: code === 'en' ? '' : ToddlLang.label(slug, 'en')
        });
      });
    });
    return out;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // If the line was recorded again (review.redone.js): { at, note }, else null.
  function redone(code, slug) {
    var r = (ToddlReview.redone || {})[code];
    return r && slug in r.lines ? { at: r.at, note: r.lines[slug] } : null;
  }

  window.ToddlReview = { rpc: rpc, lines: lines, el: el, redoneFor: redone, OK: 'ok', NO: 'no' };
})();
