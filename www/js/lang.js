/* ============================================================
   Languages — what Toddl says and shows, in the grown-up's
   chosen language.

   English is built in. Every other language is one small file in
   www/lang/ (text only, a few KB) that registers itself with
   ToddlLang.add(), plus a voice pack that is downloaded only when
   a grown-up picks that language (see packs.js).

   How the rest of the app uses it:
     ToddlLang.t('English text', { n: 3 })   an interface string
     ToddlLang.word('teddy-bear')            a spoken word, as shown
     ToddlLang.label('teddy-bear')           the same, capitalized
     ToddlLang.speak('b')                    what the voice says
     ToddlLang.alphabet()                    [{ ch: 'A', slug: 'a' }, ...]
     ToddlLang.apply(root)                   translate static markup
   label, speak and alphabet take a language code as a last argument
   to answer for another language than the current one.

   The English text IS the key, so the markup and code stay
   readable and a missing translation simply shows English.
   Changing the language reloads the page, so nothing has to
   re-render itself.
   ============================================================ */

(function () {
  'use strict';

  var KEY = 'toddl-lang';
  var AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  var packs = {
    en: { code: 'en', name: 'English', locale: 'en-US', ui: {}, words: {}, speak: {} }
  };
  var order = ['en'];

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
  var code = 'en';

  // English display names that plain capitalizing gets wrong.
  var EN_NAMES = { 'north-pole': 'North Pole', 'teddy-bear': 'Teddy bear',
    'christmas-tree': 'Christmas tree', 'happy-birthday': 'Happy birthday',
    'birthday-message': 'Birthday message' };

  function add(pack) {
    packs[pack.code] = pack;
    if (order.indexOf(pack.code) === -1) order.push(pack.code);
    if (pack.code === saved) code = saved;
  }

  function cur() { return packs[code] || packs.en; }

  // The language asked for by code, or the current one.
  function pick(c) { return (c && packs[c]) || cur(); }

  function slugFor(word) {
    return String(word).toLowerCase().trim().replace(/\s+/g, '-');
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function fill(s, vars) {
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
  }

  // An interface string. Whitespace is collapsed before the lookup so
  // text wrapped over several lines in the markup still matches.
  function t(text, vars) {
    var key = String(text).replace(/\s+/g, ' ').trim();
    var hit = cur().ui[key];
    return fill(hit != null ? hit : String(text), vars);
  }

  // A word Toddl says, as it is shown on screen. English keeps the
  // game's own spelling (so nothing changes there).
  function word(w) {
    var hit = cur().words[slugFor(w)];
    return hit != null ? hit : String(w);
  }

  function label(w, c) {
    var slug = slugFor(w);
    var hit = pick(c).words[slug];
    if (hit != null) return cap(hit);
    if (EN_NAMES[slug]) return EN_NAMES[slug];
    if (slug.length === 1) return slug.toUpperCase();
    return cap(slug.replace(/-/g, ' '));
  }

  // What the voice says for a line (letters are said by name).
  function speak(w, c) {
    var slug = slugFor(w);
    var p = pick(c);
    return (p.speak && p.speak[slug]) || p.words[slug] || String(w).replace(/-/g, ' ');
  }

  function alphabet(c) {
    var p = pick(c);
    var slugs = p.letterSlugs || {};
    return (p.alphabet || AZ).split('').map(function (ch) {
      return { ch: ch, slug: slugs[ch] || ch.toLowerCase() };
    });
  }

  /* ---------- static markup ----------
     Walks the text and the labels under root and swaps in the
     translation where there is one. */

  var ATTRS = ['aria-label', 'placeholder', 'title'];

  function apply(root) {
    if (code === 'en' || !root) return;
    var ui = cur().ui;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node, nodes = [];
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(function (n) {
      var raw = n.nodeValue;
      var key = raw.replace(/\s+/g, ' ').trim();
      if (!key || ui[key] == null) return;
      // keep the spaces that separate this text from its neighbours
      n.nodeValue = (/^\s/.test(raw) ? ' ' : '') + ui[key] + (/\s$/.test(raw) ? ' ' : '');
    });
    var els = root.querySelectorAll('[aria-label], [placeholder], [title]');
    for (var i = 0; i < els.length; i++) {
      for (var a = 0; a < ATTRS.length; a++) {
        var v = els[i].getAttribute(ATTRS[a]);
        if (v && ui[v] != null) els[i].setAttribute(ATTRS[a], ui[v]);
      }
    }
    document.documentElement.lang = code;
  }

  // The language this device is set to, if Toddl has it.
  function deviceCode() {
    var want = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']);
    for (var i = 0; i < want.length; i++) {
      var c = String(want[i]).toLowerCase().split('-')[0];
      if (packs[c]) return c;
    }
    return 'en';
  }

  window.ToddlLang = {
    add: add,
    t: t,
    word: word,
    label: label,
    speak: speak,
    alphabet: alphabet,
    apply: apply,
    slugFor: slugFor,
    code: function () { return code; },
    locale: function () { return cur().locale || code; },
    current: cur,
    get: function (c) { return packs[c] || null; },
    list: function () { return order.map(function (c) { return packs[c]; }); },
    // false until a grown-up has answered the first-launch question
    chosen: function () { return !!saved; },
    deviceCode: deviceCode,
    // a string in another language than the current one (first launch)
    tIn: function (c, text, vars) {
      var p = packs[c];
      var hit = p && p.ui[text];
      return fill(hit != null ? hit : text, vars);
    },
    // Remember the choice; the caller reloads the page to apply it.
    set: function (c) {
      if (!packs[c]) return;
      saved = c;
      try { localStorage.setItem(KEY, c); } catch (e) { /* private mode */ }
    }
  };
})();
