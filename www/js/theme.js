/* ============================================================
   Themes — a seasonal coat of paint over every game.

   Right now there is one: Christmas. It is free and complete —
   snowy scenes, Christmas lights, carols for the music and the
   piano, the North Pole hiding in the Bubbles game, and Santa
   hats on the bubbles and characters.

   Paid extras (ToddlStore): a thank-you pack that adds green Santa
   hats alongside the red ones, and the Birthday theme, which turns
   the home title into "Happy Birthday <name>" and plays a grown-up's
   recorded birthday message (birthday.js).

   This file owns the theme's state and the little shared pieces
   of decoration every game borrows: the hat, the string of
   lights, the snow, the Christmas tree.
   ============================================================ */

(function () {
  'use strict';

  var KEY = 'toddl-theme';
  // christmas: null = follow the calendar (on through December)
  //            until a grown-up makes a choice of their own
  var state = { christmas: null, owned: { green: false, birthday: false, voice: false },
    greenOn: true, birthdayOn: true, childName: '' };
  var listeners = [];

  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) {
      if (typeof saved.christmas === 'boolean') state.christmas = saved.christmas;
      if (saved.owned) {
        for (var k in state.owned) state.owned[k] = saved.owned[k] === true;
      }
      if (saved.greenOwned === true) state.owned.green = true;     // before the birthday pack
      if (typeof saved.greenOn === 'boolean') state.greenOn = saved.greenOn;
      if (typeof saved.birthdayOn === 'boolean') state.birthdayOn = saved.birthdayOn;
      if (typeof saved.childName === 'string') state.childName = saved.childName;
    }
  } catch (e) { /* defaults are fine */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  function seasonal() { return new Date().getMonth() === 11; }   // December

  // One theme at a time: the Birthday theme, while on, sets Christmas
  // aside (even the automatic December one), and switching Christmas on
  // switches Birthday off.
  function isChristmas() {
    if (birthdayActive()) return false;
    return state.christmas === null ? seasonal() : state.christmas;
  }

  function greenActive() {
    return isChristmas() && state.owned.green && state.greenOn;
  }

  function birthdayActive() {
    return state.owned.birthday && state.birthdayOn;
  }

  function apply() {
    var root = document.documentElement;
    if (isChristmas()) root.setAttribute('data-theme', 'christmas');
    else root.removeAttribute('data-theme');
    root.classList.toggle('is-birthday', birthdayActive());
    if (window.ToddlAudio && ToddlAudio.setCarols) ToddlAudio.setCarols(isChristmas() ? 'christmas' : birthdayActive() ? 'birthday' : false);
    if (isChristmas()) ensureGlows();
    dressHome();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](); } catch (e) { /* a listener must not break the rest */ }
    }
  }

  /* ---------- the Santa hat ----------
     Flat, soft, a little floppy — drawn to sit with the pastel
     kawaii characters. Red is the classic; green comes with the
     thank-you pack and simply takes turns with red. */

  var HAT = {
    red:   { fill: '#d4635a', deep: '#b04a43' },
    green: { fill: '#7fa878', deep: '#5d8759' }
  };
  var hatTurn = 0;

  function hatMarkup(color) {
    if (color === 'party') return partyHatMarkup();
    var c = HAT[color] || HAT.red;
    return '' +
      '<path d="M14 80 C15 46 36 13 62 10 C85 8 101 26 105 50 C97 41 88 37 80 39 C85 52 87 66 86 80 Z" fill="' + c.fill + '"/>' +
      '<path d="M80 39 C73 32 64 28 55 29" fill="none" stroke="' + c.deep + '" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>' +
      '<path d="M25 68 C28 46 40 28 57 19 C45 32 38 50 36 70 Z" fill="#ffffff" opacity="0.18"/>' +
      '<path d="M70 80 C72 66 70 52 64 40 C74 50 80 64 80 80 Z" fill="' + c.deep + '" opacity="0.28"/>' +
      '<rect x="5" y="68" width="90" height="25" rx="12.5" fill="#fdf8ee"/>' +
      '<path d="M9 84 Q50 97 91 84 Q89 93 79 93 H21 Q11 93 9 84 Z" fill="#e6dac6" opacity="0.75"/>' +
      '<circle cx="104" cy="56" r="12.5" fill="#fdf8ee"/>' +
      '<path d="M94 62 Q104 72 114 62 Q111 68.5 104 68.5 Q97 68.5 94 62 Z" fill="#e6dac6" opacity="0.75"/>';
  }

  /* ---------- the party hat ----------
     The Birthday theme's hat: a spotty cone with a frilly brim and a
     pom-pom, drawn in the Santa hat's box so it sits wherever a Santa
     hat would. Each new one takes the next party color. */

  var PARTY = [['#e8a59c', '#c9776d'], ['#93b6d6', '#6589ad'], ['#ecc96f', '#c9a443'],
               ['#b9a2d6', '#8c74ad'], ['#9cc48f', '#6f9a62'], ['#f0b48a', '#cc8a5c']];
  var partyTurn = 0;

  function partyHatMarkup() {
    var c = PARTY[partyTurn++ % PARTY.length];
    var spot = PARTY[partyTurn % PARTY.length][0];
    return '' +
      '<path d="M16 86 L57 9 L88 86 Q52 96 16 86 Z" fill="' + c[0] + '"/>' +
      '<path d="M57 9 L88 86 Q80 89 71 90 Z" fill="' + c[1] + '" opacity="0.35"/>' +
      '<path d="M50 30 L27 76" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.22"/>' +
      '<circle cx="55" cy="36" r="5" fill="' + spot + '"/>' +
      '<circle cx="43" cy="60" r="5.5" fill="#fdf8ee"/>' +
      '<circle cx="66" cy="58" r="5.5" fill="' + spot + '"/>' +
      '<circle cx="32" cy="79" r="5" fill="' + spot + '"/>' +
      '<circle cx="56" cy="80" r="5.5" fill="#fdf8ee"/>' +
      '<circle cx="77" cy="78" r="5" fill="' + spot + '"/>' +
      '<path d="M10 86 Q16 80 22 86 Q28 80 34 86 Q40 80 46 86 Q52 80 58 86 Q64 80 70 86 Q76 80 82 86 Q88 80 94 86 ' +
        'Q92 96 82 96 Q52 102 22 96 Q12 96 10 86 Z" fill="#fdf8ee"/>' +
      '<circle cx="57" cy="9" r="10" fill="#fdf8ee"/>' +
      '<circle cx="54" cy="6" r="3" fill="#ffffff"/>';
  }

  // Which hat next? A party hat on a birthday; else red, unless the
  // green pack is on — then they alternate.
  function nextHatColor() {
    if (birthdayActive()) return 'party';
    if (!greenActive()) return 'red';
    return (hatTurn++ % 2 === 0) ? 'red' : 'green';
  }

  // A hat as an HTML element; the caller places it with CSS.
  function hat(color) {
    var el = document.createElement('div');
    color = color || nextHatColor();
    el.className = color === 'party' ? 'santa-hat party-hat' : 'santa-hat';
    el.setAttribute('data-color', color);
    el.innerHTML = '<svg viewBox="0 0 120 100" aria-hidden="true">' + hatMarkup(color) + '</svg>';
    return el;
  }

  /* ---------- a single Christmas light ----------
     Every bulb in the theme (the garland, the trees, the North Pole
     eaves) is drawn here so they all glow the same way: a soft
     halo of its own colour behind the glass, and a warm white-hot
     core in front that only shows when the lights twinkle.
       k     which colour in BULBS
       r     radius of the glass (the halo scales from it)
       glass optional markup for a shaped bulb (default: a dot) */

  var BULBS = ['#e07a70', '#f0c96a', '#8fbf86', '#8ab4dc'];

  // One radial glow per colour, shared by every SVG on the page.
  // objectBoundingBox units, so it fits a halo of any size.
  function ensureGlows() {
    if (document.getElementById('xmas-glow-0') || !document.body) return;
    var stops = '';
    var defs = '';
    for (var i = 0; i < BULBS.length; i++) {
      stops =
        '<stop offset="0" stop-color="' + BULBS[i] + '" stop-opacity="0.95"/>' +
        '<stop offset="0.35" stop-color="' + BULBS[i] + '" stop-opacity="0.55"/>' +
        '<stop offset="1" stop-color="' + BULBS[i] + '" stop-opacity="0"/>';
      defs += '<radialGradient id="xmas-glow-' + i + '">' + stops + '</radialGradient>';
    }
    var holder = document.createElement('div');
    holder.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + defs + '</defs></svg>';
    document.body.appendChild(holder.firstChild);
  }

  function bulb(cx, cy, r, k, delay, glass) {
    k = k % BULBS.length;
    var x = cx.toFixed(1), y = cy.toFixed(1);
    return '<g class="xmas-bulb" style="--d:' + delay + 's">' +
      '<circle class="xmas-halo" cx="' + x + '" cy="' + y + '" r="' + (r * 3).toFixed(2) + '" fill="url(#xmas-glow-' + k + ')"/>' +
      (glass || '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + BULBS[k] + '"/>') +
      '<circle class="xmas-core" cx="' + x + '" cy="' + y + '" r="' + (r * 0.55).toFixed(2) + '" fill="#fffbea"/>' +
    '</g>';
  }

  /* ---------- a string of Christmas lights ----------
     A drooping wire of small bulbs, each breathing to its own
     slow beat. Built to a pixel width so the bulbs stay round. */

  function garland(width, opts) {
    opts = opts || {};
    var swag = opts.swag || 150;
    var n = Math.max(2, Math.round(width / swag));
    var step = width / n;
    var drop = opts.drop || 20;
    var top = 6;
    var h = top + drop + 26;
    var wire = 'M0 ' + top;
    var bulbs = '';
    var k = 0;
    for (var i = 0; i < n; i++) {
      var x0 = i * step, x1 = x0 + step, cx = x0 + step / 2;
      wire += ' Q' + cx.toFixed(1) + ' ' + (top + drop * 2) + ' ' + x1.toFixed(1) + ' ' + top;
      var per = 4;
      for (var j = 0; j < per; j++) {
        var t = (j + 0.5) / per;
        var bx = x0 + step * t;
        // quadratic bezier y at t (control point twice the drop)
        var by = (1 - t) * (1 - t) * top + 2 * (1 - t) * t * (top + drop * 2) + t * t * top;
        var col = BULBS[k % BULBS.length];
        bulbs += bulb(bx, by + 10, 5.5, k, (-(k * 0.83) % 3.7).toFixed(2),
          '<rect x="' + (bx - 2.5).toFixed(1) + '" y="' + (by - 1).toFixed(1) + '" width="5" height="5" rx="1.5" fill="#8a8177"/>' +
          '<ellipse cx="' + bx.toFixed(1) + '" cy="' + (by + 10).toFixed(1) + '" rx="5.5" ry="7.5" fill="' + col + '"/>' +
          '<ellipse cx="' + (bx - 1.8).toFixed(1) + '" cy="' + (by + 7.5).toFixed(1) + '" rx="1.6" ry="2.6" fill="#ffffff" opacity="0.65"/>');
        k++;
      }
    }
    var el = document.createElement('div');
    el.className = 'xmas-garland';
    el.innerHTML =
      '<svg width="' + Math.round(width) + '" height="' + h + '" viewBox="0 0 ' + Math.round(width) + ' ' + h + '" aria-hidden="true">' +
        '<path d="' + wire + '" fill="none" stroke="#8a8177" stroke-width="2" stroke-linecap="round" opacity="0.8"/>' +
        bulbs +
      '</svg>';
    return el;
  }

  /* ---------- the lights twinkle to cheer ----------
     Every game calls this the moment it is completed. It flips
     a class on <html> so every bulb on screen (the garland and the
     tree) sparkles quickly for a couple of seconds, then settles
     back to its slow breathing. Short enough to finish inside the
     quickest end pause. Outside Christmas there are no bulbs, so
     it quietly does nothing. */

  var TWINKLE_MS = 2200;
  var twinkleTimer = null;

  function twinkle() {
    if (birthdayActive()) { confettiBurst(); return; }
    var root = document.documentElement;
    if (twinkleTimer) window.clearTimeout(twinkleTimer);
    root.classList.remove('xmas-twinkle');
    void root.offsetWidth;            // restart if already twinkling
    root.classList.add('xmas-twinkle');
    twinkleTimer = window.setTimeout(function () {
      twinkleTimer = null;
      root.classList.remove('xmas-twinkle');
    }, TWINKLE_MS);
  }

  /* ---------- Birthday: bunting and confetti ----------
     The Birthday theme's dressing, shared by every game the way the
     garland and snow are at Christmas: a string of little flags
     across the top, confetti drifting down, and a confetti shower
     (instead of twinkling lights) when a game is finished. */

  function bunting(width, opts) {
    opts = opts || {};
    var swag = opts.swag || 220;
    var n = Math.max(2, Math.round(width / swag));
    var step = width / n, top = 4, drop = opts.drop || 16;
    var per = Math.max(4, Math.round(step / 34));
    var flags = '', k = 0;
    var cord = 'M0 ' + top;
    for (var i = 0; i < n; i++) {
      var x0 = i * step, x1 = x0 + step;
      cord += ' Q' + (x0 + step / 2).toFixed(1) + ' ' + (top + drop * 2) + ' ' + x1.toFixed(1) + ' ' + top;
      for (var j = 0; j < per; j++) {
        var t = (j + 0.5) / per;
        var x = x0 + step * t;
        var y = (1 - t) * (1 - t) * top + 2 * (1 - t) * t * (top + drop * 2) + t * t * top;
        var c = PARTY[k++ % PARTY.length][0];
        flags += '<path class="party-flag" style="--d:' + (-(k * 0.37) % 2.9).toFixed(2) + 's;transform-origin:' +
          x.toFixed(1) + 'px ' + y.toFixed(1) + 'px" d="M' + (x - 11).toFixed(1) + ' ' + y.toFixed(1) +
          ' L' + (x + 11).toFixed(1) + ' ' + y.toFixed(1) + ' L' + x.toFixed(1) + ' ' + (y + 24).toFixed(1) + ' Z" fill="' + c + '"/>';
      }
    }
    var h = top + drop + 34;
    var el = document.createElement('div');
    el.className = 'party-bunting';
    el.innerHTML =
      '<svg width="' + Math.round(width) + '" height="' + h + '" viewBox="0 0 ' + Math.round(width) + ' ' + h + '" aria-hidden="true">' +
        '<path d="' + cord + '" fill="none" stroke="#a69a8c" stroke-width="2" stroke-linecap="round"/>' +
        flags +
      '</svg>';
    return el;
  }

  // Slowly falling confetti: the birthday's answer to snow.
  function confetti(count) {
    var fl = document.createElement('div');
    fl.className = 'g-flakes party-confetti';
    for (var i = 0; i < (count || 12); i++) {
      var f = document.createElement('span');
      f.className = 'g-flake g-flake-confetti' + (i % 3 === 0 ? ' is-dot' : '');
      f.style.left = (Math.random() * 100) + '%';
      f.style.background = PARTY[i % PARTY.length][0];
      var dur = 11 + Math.random() * 9;
      f.style.animationDuration = dur + 's, ' + (2.5 + Math.random() * 2) + 's';
      f.style.animationDelay = (-Math.random() * dur) + 's, ' + (-Math.random() * 3) + 's';
      f.style.setProperty('--size', (6 + Math.random() * 5) + 'px');
      fl.appendChild(f);
    }
    return fl;
  }

  // A game is done: confetti bursts up from the bottom of the screen.
  function confettiBurst() {
    if (!document.body) return;
    var box = document.createElement('div');
    box.className = 'party-burst';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 36; i++) {
      var p = document.createElement('span');
      p.className = i % 3 === 0 ? 'is-dot' : '';
      p.style.left = (5 + Math.random() * 90) + '%';
      p.style.background = PARTY[i % PARTY.length][0];
      p.style.setProperty('--rise', (35 + Math.random() * 45).toFixed(0) + 'vh');
      p.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px');
      p.style.setProperty('--r', (Math.random() * 720 - 360).toFixed(0) + 'deg');
      p.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    window.setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, TWINKLE_MS + 400);
  }

  /* ---------- falling snow ---------- */

  function snow(count) {
    var fl = document.createElement('div');
    fl.className = 'g-flakes xmas-snow';
    for (var i = 0; i < (count || 12); i++) {
      var f = document.createElement('span');
      f.className = 'g-flake g-flake-snow';
      f.style.left = (Math.random() * 100) + '%';
      var dur = 10 + Math.random() * 9;
      f.style.animationDuration = dur + 's, ' + (2.5 + Math.random() * 2) + 's';
      f.style.animationDelay = (-Math.random() * dur) + 's, ' + (-Math.random() * 3) + 's';
      f.style.setProperty('--size', (5 + Math.random() * 7) + 'px');
      fl.appendChild(f);
    }
    return fl;
  }

  /* ---------- a little Christmas tree ---------- */

  function treeMarkup(lit) {
    var dots = '';
    if (lit !== false) {
      var spots = [[38, 52, 0], [58, 46, 1], [30, 78, 2], [50, 72, 3], [70, 80, 0],
                   [24, 104, 1], [44, 98, 2], [62, 104, 3], [80, 106, 1]];
      for (var i = 0; i < spots.length; i++) {
        dots += bulb(spots[i][0], spots[i][1], 3.4, spots[i][2], (-(i * 0.7) % 3.7).toFixed(2));
      }
    }
    return '' +
      '<rect x="44" y="108" width="12" height="18" rx="3" fill="#b89a7c"/>' +
      '<path d="M50 62 L92 112 Q50 122 8 112 Z" fill="#7d9f79"/>' +
      '<path d="M50 36 L82 84 Q50 94 18 84 Z" fill="#8bae85"/>' +
      '<path d="M50 12 L72 54 Q50 62 28 54 Z" fill="#99ba90"/>' +
      // snow resting on each tier
      '<path d="M50 12 L60 31 Q55 27 50 31 Q45 27 40 31 Z" fill="#ffffff"/>' +
      '<path d="M36 48 Q43 44 50 49 Q57 44 64 48 L67 55 Q58 51 50 56 Q42 51 33 55 Z" fill="#ffffff" opacity="0.9"/>' +
      '<path d="M26 76 Q38 71 50 77 Q62 71 74 76 L77 83 Q62 78 50 84 Q38 78 23 83 Z" fill="#ffffff" opacity="0.9"/>' +
      dots +
      '<path d="M50 0 L53.4 8.2 L62 9 L55.4 14.6 L57.6 23 L50 18.4 L42.4 23 L44.6 14.6 L38 9 L46.6 8.2 Z" fill="#f0c96a"/>';
  }

  function tree(sizePx, lit) {
    var el = document.createElement('div');
    el.className = 'xmas-tree';
    el.style.width = sizePx + 'px';
    el.innerHTML = '<svg viewBox="0 0 100 128" aria-hidden="true">' + treeMarkup(lit) + '</svg>';
    return el;
  }

  /* ---------- the home screen's own dressing ---------- */

  var homeDress = null;

  function dressHome() {
    var home = document.getElementById('screen-home');
    if (!home) return;
    if (homeDress) {
      if (homeDress.parentNode) homeDress.parentNode.removeChild(homeDress);
      homeDress = null;
    }
    var title = home.querySelector('.home-title');
    var oldHat = title && title.querySelector('.santa-hat');
    if (oldHat) oldHat.parentNode.removeChild(oldHat);
    if (!isChristmas()) return;

    homeDress = document.createElement('div');
    homeDress.className = 'home-xmas';
    var w = window.innerWidth || 800;
    homeDress.appendChild(garland(w, { swag: 140 }));
    homeDress.appendChild(snow(14));
    home.insertBefore(homeDress, home.firstChild);
    if (title) title.appendChild(hat('red'));
  }

  window.addEventListener('resize', function () {
    if (isChristmas()) dressHome();
  });

  /* ---------- testing aids ----------
     On the web address, ?hats=green previews the green-hat pack on this
     device without a store (?hats=red puts it back), ?birthday=on the
     Birthday theme and ?voice=on Your voice (=off takes them away). */
  try {
    var m = /[?&]hats=(green|red)/.exec(window.location.search);
    if (m) {
      state.owned.green = m[1] === 'green';
      state.greenOn = true;
      save();
    }
    ['birthday', 'voice'].forEach(function (pack) {
      var b = new RegExp('[?&]' + pack + '=(on|off)').exec(window.location.search);
      if (!b) return;
      state.owned[pack] = b[1] === 'on';
      if (pack === 'birthday') state.birthdayOn = true;
      save();
    });
  } catch (e) { /* ok */ }

  window.ToddlTheme = {
    isChristmas: isChristmas,
    greenActive: greenActive,
    birthdayActive: birthdayActive,
    // games put a hat on things in either theme (a Santa or party hat)
    wearsHats: function () { return isChristmas() || birthdayActive(); },
    bunting: bunting,
    confetti: confetti,
    PARTY: PARTY,
    get: function () {
      return { christmas: isChristmas(), greenOn: state.greenOn,
        birthdayOn: state.birthdayOn, childName: state.childName };
    },
    owns: function (pack) { return !!state.owned[pack]; },
    // Ownership is only ever added by a purchase or a restore.
    setOwned: function (pack, on) {
      if (!(pack in state.owned)) return;
      state.owned[pack] = !!on;
      if (on && pack === 'green') state.greenOn = true;
      if (on && pack === 'birthday') { state.birthdayOn = true; state.christmas = false; }
      save(); apply();
    },
    setChristmas: function (on) {
      state.christmas = !!on;
      if (on) state.birthdayOn = false;
      save(); apply();
    },
    setGreenOn: function (on) { state.greenOn = !!on; save(); apply(); },
    setBirthdayOn: function (on) {
      state.birthdayOn = !!on;
      if (on) state.christmas = false;
      save(); apply();
    },
    setChildName: function (name) {
      state.childName = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      save(); apply();
    },
    onChange: function (fn) { listeners.push(fn); },
    hat: hat,
    hatMarkup: hatMarkup,
    nextHatColor: nextHatColor,
    garland: garland,
    bulb: bulb,
    twinkle: twinkle,
    snow: snow,
    tree: tree,
    treeMarkup: treeMarkup,
    BULBS: BULBS
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
