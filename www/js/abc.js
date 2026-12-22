/* ============================================================
   ABC — one big letter at a time, built from a few chunky lines.

   Every line of the letter waits pale and empty, glowing softly
   to say "touch me". Touch a line — or just drag a finger across
   it, no lifting needed — and it fills with color. Fill them all
   and the letter bursts into stars, Toddl says its name, and the
   next letter of the alphabet arrives. A small chip in the top
   left shows the letter just finished; one in the top right shows
   the letter coming next.

   Down the right edge turns a wheel of the whole alphabet. Drag it
   and the letters roll past with a soft note each; let go and the
   game goes to the letter in its window. A tap does nothing, so a
   stray touch can't skip about, but A is always one drag away.

   Montessori notes:
     - letter shapes are learned through the hand: each stroke is
       something the child touches, like sandpaper letters
     - one letter on screen, nothing else to decide
     - no order to the lines, no wrong touch, no timer
     - alphabet order carries on from visit to visit
   ============================================================ */

(function () {
  'use strict';

  /* Each letter sits in a box 100 tall and w wide; strokes are SVG
     paths drawn with a thick round pen. */
  var LETTERS = {
    A: { w: 80,  s: ['M8 100 L40 0', 'M40 0 L72 100', 'M21 64 L59 64'] },
    B: { w: 70,  s: ['M12 0 V100', 'M12 0 H36 A25 25 0 0 1 36 50 H12', 'M12 50 H40 A25 25 0 0 1 40 100 H12'] },
    C: { w: 78,  s: ['M70 22 C56 -7 6 0 6 50', 'M6 50 C6 100 56 107 70 78'] },
    D: { w: 76,  s: ['M12 0 V100', 'M12 0 H24 A48 50 0 0 1 24 100 H12'] },
    E: { w: 66,  s: ['M12 0 V100', 'M12 0 H60', 'M12 50 H52', 'M12 100 H60'] },
    F: { w: 64,  s: ['M12 0 V100', 'M12 0 H60', 'M12 50 H50'] },
    G: { w: 82,  s: ['M70 22 C56 -7 6 0 6 50', 'M6 50 C6 100 54 106 74 82', 'M74 82 V54 H46'] },
    H: { w: 74,  s: ['M12 0 V100', 'M62 0 V100', 'M12 50 H62'] },
    I: { w: 52,  s: ['M6 0 H46', 'M26 0 V100', 'M6 100 H46'] },
    J: { w: 62,  s: ['M18 0 H58', 'M46 0 V66', 'M46 66 C46 110 4 108 6 72'] },
    K: { w: 72,  s: ['M12 0 V100', 'M64 0 L12 58', 'M32 38 L66 100'] },
    L: { w: 62,  s: ['M12 0 V100', 'M12 100 H58'] },
    M: { w: 98,  s: ['M10 100 V0', 'M10 0 L49 70', 'M49 70 L88 0', 'M88 0 V100'] },
    N: { w: 80,  s: ['M12 100 V0', 'M12 0 L68 100', 'M68 100 V0'] },
    O: { w: 84,  s: ['M42 0 C-6 0 -6 100 42 100', 'M42 0 C90 0 90 100 42 100'] },
    P: { w: 68,  s: ['M12 0 V100', 'M12 0 H36 A26 26 0 0 1 36 52 H12'] },
    Q: { w: 86,  s: ['M42 0 C-6 0 -6 100 42 100', 'M42 0 C90 0 90 100 42 100', 'M52 70 L80 104'] },
    R: { w: 72,  s: ['M12 0 V100', 'M12 0 H36 A26 26 0 0 1 36 52 H12', 'M34 52 L64 100'] },
    S: { w: 70,  s: ['M60 20 C52 -7 8 -6 10 26 C11 40 24 46 35 50', 'M35 50 C46 54 60 60 61 75 C62 107 14 106 8 80'] },
    T: { w: 76,  s: ['M6 0 H70', 'M38 0 V100'] },
    U: { w: 76,  s: ['M12 0 V62', 'M12 62 C12 113 64 113 64 62', 'M64 62 V0'] },
    V: { w: 80,  s: ['M8 0 L40 100', 'M40 100 L72 0'] },
    W: { w: 104, s: ['M6 0 L28 100', 'M28 100 L52 24', 'M52 24 L76 100', 'M76 100 L98 0'] },
    X: { w: 76,  s: ['M8 0 L68 100', 'M68 0 L8 100'] },
    Y: { w: 76,  s: ['M6 0 L38 52', 'M70 0 L38 52', 'M38 52 V100'] },
    Z: { w: 74,  s: ['M8 0 H66', 'M66 0 L8 100', 'M8 100 H66'] },
    // letters other alphabets add (Spanish \u00d1: an N under a wave)
    '\u00d1': { w: 80, s: ['M12 100 V0', 'M12 0 L68 100', 'M68 100 V0', 'M22 -17 C31 -29 49 -9 58 -21'] }
  };
  // The alphabet of the grown-up's chosen language, and what to call
  // each letter's voice line.
  var ALPHABET = ToddlLang.alphabet().filter(function (l) { return LETTERS[l.ch]; });
  var ORDER = ALPHABET.map(function (l) { return l.ch; });
  function lineFor(i) { return ALPHABET[((i % ORDER.length) + ORDER.length) % ORDER.length].slug; }
  function warmLetters() { ToddlAudio.warm([lineFor(index), lineFor(index + 1)]); }

  var PEN = 14;              // stroke width, in letter units
  var PAD = 30;              // room around the letter for glow and the hat
  var LETTERS_PER_VISIT = 3; // Shuffle Play moves on after this many

  // Toddl's pastels, a touch deeper so they read as "filled"
  var PALETTE = [
    { fill: '#e2a49c', deep: '#c9857c' },   // blush
    { fill: '#93aec9', deep: '#7492ad' },   // blue
    { fill: '#e3c57e', deep: '#c9a756' },   // butter
    { fill: '#a3bd8e', deep: '#87a371' },   // sage
    { fill: '#b9a6cf', deep: '#9c88b6' }    // lilac
  ];
  var XMAS_PALETTE = [
    { fill: '#d98078', deep: '#b9605a' },   // holly red
    { fill: '#8fb588', deep: '#6f9669' },   // pine green
    { fill: '#e6c573', deep: '#c9a44e' },   // gold
    { fill: '#93b6d6', deep: '#7397b8' }    // frost blue
  ];

  var SVG_NS = 'http://www.w3.org/2000/svg';

  // The alphabet carries on where the child left off.
  var index = 0;
  var everDone = false;
  try {
    var saved = JSON.parse(localStorage.getItem('toddl-abc'));
    if (saved && typeof saved.i === 'number') {
      index = ((Math.floor(saved.i) % ORDER.length) + ORDER.length) % ORDER.length;
      everDone = !!saved.done;
    }
  } catch (e) { /* start at A */ }

  function saveProgress() {
    try { localStorage.setItem('toddl-abc', JSON.stringify({ i: index, done: everDone })); }
    catch (e) { /* private mode */ }
  }

  var stage = null;
  var layer = null;
  var holder = null;         // the current letter's wrapper
  var strokes = [];          // { g, fill, pts:[{x,y}], len, filled }
  var hitR = 0;
  var filledCount = 0;
  var complete = false;
  var lettersDone = 0;
  var pointers = {};         // pointerId -> last {x, y}
  var chipPrev = null;
  var chipNext = null;
  var wheel = null;          // the alphabet drum down the right edge
  var wheelItems = [];
  var wheelPos = 0;          // which letter sits in the window (fractional mid-turn)
  var wheelId = null;        // the finger turning the wheel, if any
  var wheelStartY = 0;
  var wheelStartPos = 0;
  var wheelShown = 0;
  var timers = [];
  var paletteShift = 0;

  function later(fn, ms) { timers.push(window.setTimeout(fn, ms)); }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }

  function christmas() { return !!(window.ToddlTheme && ToddlTheme.isChristmas()); }
  function birthday() { return !!(window.ToddlTheme && ToddlTheme.birthdayActive()); }
  // a birthday fills the letters in the party colors
  function palette() {
    if (christmas()) return XMAS_PALETTE;
    if (birthday()) return ToddlTheme.PARTY.map(function (c) { return { fill: c[0], deep: c[1] }; });
    return PALETTE;
  }

  /* ---------- building a letter ---------- */

  function buildLetter(letter, entering) {
    var def = LETTERS[letter];
    var rect = stage.getBoundingClientRect();
    var W = rect.width, H = rect.height;

    // as tall as the stage comfortably allows, never so wide it
    // reaches the alphabet wheel on the right
    var unit = Math.min(H * 0.54 / 100, W * 0.5 / def.w);
    var boxW = (def.w + PAD * 2) * unit;
    var boxH = (100 + PAD * 2) * unit;
    var left = (W - boxW) / 2;
    var top = H * 0.5 - boxH / 2;

    holder = document.createElement('div');
    holder.className = 'abc-holder' + (entering ? ' is-entering' : '');
    holder.style.left = left + 'px';
    holder.style.top = top + 'px';
    holder.style.width = boxW + 'px';
    holder.style.height = boxH + 'px';
    holder.setAttribute('data-letter', letter);

    var svg = svgEl('svg', {
      'class': 'abc-letter',
      viewBox: (-PAD) + ' ' + (-PAD) + ' ' + (def.w + PAD * 2) + ' ' + (100 + PAD * 2),
      width: boxW, height: boxH
    });

    var colors = palette();
    strokes = [];
    filledCount = 0;
    complete = false;

    // two passes so no stroke's glow paints over a neighbor's body
    var glowLayer = svgEl('g', { 'class': 'abc-glows' });
    var bodyLayer = svgEl('g', {});
    svg.appendChild(glowLayer);
    svg.appendChild(bodyLayer);

    def.s.forEach(function (d, i) {
      var color = colors[(i + paletteShift) % colors.length];
      var glow = svgEl('path', { d: d, 'class': 'abc-glow' });
      glow.style.animationDelay = (-i * 0.18) + 's';
      glowLayer.appendChild(glow);

      var g = svgEl('g', { 'class': 'abc-stroke' });
      g.appendChild(svgEl('path', { d: d, 'class': 'abc-edge' }));
      g.appendChild(svgEl('path', { d: d, 'class': 'abc-track' }));
      g.appendChild(svgEl('path', { d: d, 'class': 'abc-guide' }));
      var fillEdge = svgEl('path', { d: d, 'class': 'abc-fill-edge', pathLength: 1, stroke: color.deep });
      var fill = svgEl('path', { d: d, 'class': 'abc-fill', pathLength: 1, stroke: color.fill });
      g.appendChild(fillEdge);
      g.appendChild(fill);
      bodyLayer.appendChild(g);
      strokes.push({ g: g, glow: glow, fill: fill, fillEdge: fillEdge, d: d, pts: [], filled: false, color: color });
    });

    // Christmas or a birthday: the letter wears a hat on its top corner
    if (ToddlTheme.wearsHats()) {
      var hatG = svgEl('g', { 'class': 'abc-hat' });
      svg.appendChild(hatG);
      holder._hatG = hatG;
    }

    holder.appendChild(svg);
    layer.appendChild(holder);

    // sample every stroke in stage pixels, for touch testing
    var topPts = [];
    strokes.forEach(function (st) {
      var path = st.fill;
      var len = path.getTotalLength();
      var n = Math.max(2, Math.ceil(len / 4));
      for (var k = 0; k <= n; k++) {
        var p = path.getPointAtLength(len * k / n);
        st.pts.push({ x: left + (p.x + PAD) * unit, y: top + (p.y + PAD) * unit, t: k / n });
        topPts.push(p);
      }
    });
    // a fat finger's worth of forgiveness around each line
    hitR = PEN * unit * 0.5 + Math.max(14, unit * 5);

    if (holder._hatG) placeHat(holder._hatG, topPts);

    if (entering) {
      void holder.offsetWidth;
      holder.classList.remove('is-entering');
    }
  }

  // The hat sits on the letter's highest point (the leftmost one, when
  // a letter has two tops, like H or V).
  function placeHat(hatG, pts) {
    var minY = Infinity;
    pts.forEach(function (p) { if (p.y < minY) minY = p.y; });
    var tops = pts.filter(function (p) { return p.y <= minY + 3; })
                  .map(function (p) { return p.x; })
                  .sort(function (a, b) { return a - b; });
    var end = 0;
    while (end + 1 < tops.length && tops[end + 1] - tops[end] < 8) end++;
    var cx = (tops[0] + tops[end]) / 2;
    var w = 38, h = w * 100 / 120;
    var color = window.ToddlTheme.nextHatColor();
    // the band's bottom-center rests just into the top of the stroke
    var x = cx - w * 0.42, y = minY - PEN / 2 - h * 0.86;
    hatG.setAttribute('transform', 'rotate(-13 ' + cx + ' ' + (minY - PEN / 2) + ')');
    hatG.innerHTML = '<svg x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w +
      '" height="' + h.toFixed(1) + '" viewBox="0 0 120 100">' + window.ToddlTheme.hatMarkup(color) + '</svg>';
    hatG.setAttribute('data-color', color);
  }

  /* ---------- touching ---------- */

  function stageXY(e) {
    var r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // Which unfilled stroke (if any) does this point touch, and where
  // along it?
  function strokeAt(x, y) {
    var best = null, bestD = hitR * hitR;
    for (var i = 0; i < strokes.length; i++) {
      var st = strokes[i];
      if (st.filled) continue;
      for (var k = 0; k < st.pts.length; k++) {
        var dx = st.pts[k].x - x, dy = st.pts[k].y - y;
        var d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = { st: st, t: st.pts[k].t }; }
      }
    }
    return best;
  }

  function touchAt(x, y) {
    if (complete || !holder) return;
    var hit = strokeAt(x, y);
    if (hit) fillStroke(hit.st, hit.t, x, y);
  }

  // A fast swipe can jump clean over a line between two move events,
  // so walk the gap in small steps.
  function sweep(from, to) {
    var dx = to.x - from.x, dy = to.y - from.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var steps = Math.max(1, Math.ceil(dist / 10));
    for (var s = 1; s <= steps; s++) {
      touchAt(from.x + dx * s / steps, from.y + dy * s / steps);
    }
  }

  function fillStroke(st, t, x, y) {
    st.filled = true;
    filledCount++;
    // the color runs along the line from whichever end was touched
    var from = t > 0.5 ? -1 : 1;
    st.fill.style.strokeDashoffset = from;
    st.fillEdge.style.strokeDashoffset = from;
    void st.fill.getBoundingClientRect();
    st.g.classList.add('is-filled');
    st.glow.classList.add('is-off');
    st.fill.style.strokeDashoffset = 0;
    st.fillEdge.style.strokeDashoffset = 0;

    ToddlAudio.flowerNote(1 + filledCount * 2);
    spark(x, y, st.color.fill);
    if (window.ToddlFlow) ToddlFlow.extend();

    if (filledCount === strokes.length) letterDone();
  }

  function spark(x, y, color) {
    for (var i = 0; i < 4; i++) {
      var sp = document.createElement('span');
      sp.className = 'g-spark';
      sp.style.left = (x + (Math.random() - 0.5) * 46) + 'px';
      sp.style.top = (y + (Math.random() - 0.5) * 46) + 'px';
      sp.style.background = i % 2 ? color : '#ffd98a';
      sp.style.animationDelay = (i * 0.05) + 's';
      layer.appendChild(sp);
      later(remover(sp), 1300);
    }
  }

  function remover(node) {
    return function () { if (node.parentNode) node.parentNode.removeChild(node); };
  }

  function onDown(e) {
    e.preventDefault();
    // touch pointers capture the element they land on; let go so the
    // stage hears the whole drag
    try { e.target.releasePointerCapture(e.pointerId); } catch (err) { /* ok */ }
    var p = stageXY(e);
    pointers[e.pointerId] = p;
    touchAt(p.x, p.y);
  }

  function onMove(e) {
    var last = pointers[e.pointerId];
    if (!last) return;                 // a mouse just passing over
    var p = stageXY(e);
    sweep(last, p);
    pointers[e.pointerId] = p;
  }

  function onUp(e) { delete pointers[e.pointerId]; }

  /* ---------- a finished letter ---------- */

  function starBurst() {
    var r = holder.getBoundingClientRect();
    var s = stage.getBoundingClientRect();
    var cx = r.left - s.left + r.width / 2;
    var cy = r.top - s.top + r.height / 2;
    var reach = Math.min(s.width, s.height) * 0.42;
    var colors = palette();
    var count = 16;
    for (var i = 0; i < count; i++) {
      var star = document.createElement('div');
      star.className = 'abc-star';
      var a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      var dist = reach * (0.7 + Math.random() * 0.5);
      var size = 18 + Math.random() * 20;
      star.style.left = cx + 'px';
      star.style.top = cy + 'px';
      star.style.width = size + 'px';
      star.style.height = size + 'px';
      star.style.setProperty('--dx', (Math.cos(a) * dist) + 'px');
      star.style.setProperty('--dy', (Math.sin(a) * dist * 0.8) + 'px');
      star.style.setProperty('--spin', (Math.random() * 240 - 120) + 'deg');
      star.style.background = i % 3 === 0 ? colors[i % colors.length].fill : '#f6cf6b';
      star.style.animationDelay = (Math.random() * 0.12) + 's';
      layer.appendChild(star);
      later(remover(star), 1700);
    }
    var ring = document.createElement('div');
    ring.className = 'abc-ring';
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    ring.style.width = ring.style.height = (reach * 1.1) + 'px';
    layer.appendChild(ring);
    later(remover(ring), 1000);
  }

  function letterDone() {
    complete = true;
    var letter = ORDER[index];
    holder.classList.add('is-done');
    ToddlAudio.chime();
    if (window.ToddlTheme) ToddlTheme.twinkle();
    ToddlAudio.say(lineFor(index), { interrupt: true });
    starBurst();

    index = (index + 1) % ORDER.length;
    everDone = true;
    saveProgress();
    lettersDone++;

    later(function () {
      if (!stage) return;
      // Shuffle Play wanders on after a few letters; a single game of
      // ABC just keeps walking the alphabet.
      var shuffle = window.ToddlFlow && ToddlFlow.mode && ToddlFlow.mode() === 'shuffle';
      if (shuffle && lettersDone >= LETTERS_PER_VISIT) {
        ToddlFlow.next();
        return;
      }
      nextLetter();
    }, 1900);
  }

  function nextLetter() {
    var old = holder;
    if (old) {
      old.classList.add('is-leaving');
      later(remover(old), 650);
    }
    paletteShift++;
    later(function () {
      if (!stage) return;
      updateChips(true);
      updateWheel();
      buildLetter(ORDER[index], true);
      warmLetters();
    }, 380);
  }

  /* ---------- the previous / next chips ---------- */

  function updateChips(pop) {
    var prev = ORDER[(index + ORDER.length - 1) % ORDER.length];
    var next = ORDER[(index + 1) % ORDER.length];
    chipPrev.textContent = prev;
    chipNext.textContent = next;
    // nothing comes before the very first A
    chipPrev.classList.toggle('is-hidden', !everDone);
    if (pop) {
      [chipPrev, chipNext].forEach(function (c) {
        c.classList.remove('is-pop');
        void c.offsetWidth;
        c.classList.add('is-pop');
      });
    }
  }

  /* ---------- the alphabet wheel ----------
     All 26 letters on a drum down the right edge, the current one
     sitting in the window in the middle. Only a drag turns it: the
     letters follow the finger, each one rolling into the window rings
     a soft note (low at A, high at Z), and letting go settles on the
     letter in the window and goes to it. A tap — or a palm resting on
     it — changes nothing, so stray touches can't skip the alphabet.
     Touches that begin on the wheel never reach the big letter. */

  var VISIBLE = 5;           // letters showing on the drum at once

  function buildWheel() {
    wheel = document.createElement('div');
    wheel.className = 'abc-wheel';
    var win = document.createElement('div');
    win.className = 'abc-wheel-window';
    wheel.appendChild(win);
    wheelItems = ORDER.map(function (letter) {
      var p = document.createElement('span');
      p.className = 'abc-wheel-item';
      p.textContent = letter;
      wheel.appendChild(p);
      return p;
    });
    wheel.addEventListener('pointerdown', wheelDown);
    wheel.addEventListener('pointermove', wheelMove);
    wheel.addEventListener('pointerup', wheelUp);
    wheel.addEventListener('pointercancel', wheelUp);
    stage.appendChild(wheel);
    wheelPos = index;
    drawWheel();
  }

  function slot() { return wheel.clientHeight / VISIBLE; }

  // Lay the letters out around the window: the one nearest the middle
  // is full size, the rest shrink and fade as they roll away.
  function drawWheel() {
    var h = slot(), mid = wheel.clientHeight / 2;
    var shown = Math.round(wheelPos);
    for (var i = 0; i < wheelItems.length; i++) {
      var off = i - wheelPos;
      var far = Math.min(1, Math.abs(off) / (VISIBLE / 2 + 0.5));
      var item = wheelItems[i];
      item.style.height = h + 'px';
      item.style.transform = 'translateY(' + (mid - h / 2 + off * h) + 'px) scale(' + (1 - far * 0.45) + ')';
      item.style.opacity = Math.abs(off) > VISIBLE / 2 + 0.5 ? 0 : 1 - far * 0.75;
      item.classList.toggle('is-current', i === shown);
    }
  }

  function clampPos(v) { return Math.max(0, Math.min(ORDER.length - 1, v)); }

  function wheelDown(e) {
    e.preventDefault();
    e.stopPropagation();               // this touch is for the wheel, not the letter
    if (wheelId !== null) return;
    wheelId = e.pointerId;
    try { wheel.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    wheelStartY = e.clientY;
    wheelStartPos = wheelPos;
    wheelShown = Math.round(wheelPos);
    wheel.classList.add('is-turning');
  }

  function wheelMove(e) {
    if (e.pointerId !== wheelId) return;
    e.stopPropagation();
    // drag down to go back toward A, up to go on toward Z
    wheelPos = clampPos(wheelStartPos - (e.clientY - wheelStartY) / slot());
    var shown = Math.round(wheelPos);
    if (shown !== wheelShown) {
      wheelShown = shown;
      ToddlAudio.flowerNote(Math.round(shown / (ORDER.length - 1) * 9), true);
      if (window.ToddlHaptics) ToddlHaptics.impact('LIGHT');
    }
    drawWheel();
  }

  function wheelUp(e) {
    if (e.pointerId !== wheelId) return;
    e.stopPropagation();
    wheelId = null;
    wheel.classList.remove('is-turning');
    var chosen = Math.round(wheelPos);
    wheelPos = chosen;
    drawWheel();
    if (chosen !== index) jumpTo(chosen);
  }

  // The drum follows the game when a letter is finished or picked.
  function updateWheel() {
    if (!wheel || wheelId !== null) return;
    wheelPos = index;
    drawWheel();
  }

  // Straight to any letter, fresh — whatever was half done is put away.
  function jumpTo(i) {
    if (!stage) return;
    timers.forEach(function (id) { window.clearTimeout(id); });
    timers = [];
    layer.innerHTML = '';
    holder = null;
    strokes = [];
    pointers = {};
    index = i;
    saveProgress();
    paletteShift++;
    updateChips(true);
    updateWheel();
    buildLetter(ORDER[index], true);
    warmLetters();
    if (window.ToddlFlow) ToddlFlow.extend();
  }

  /* ---------- lifecycle ---------- */

  function start(stageEl) {
    stage = stageEl;
    stage.innerHTML = '';
    lettersDone = 0;
    pointers = {};
    ToddlScenery.build(stage, {
      sun: { x: '50%', y: '10%', size: '26vmin',
             color: 'rgba(236, 217, 160, 0.5)', halo: 'rgba(236, 217, 160, 0.2)' },
      clouds: 2,
      cloudTint: 0.6,
      hills: { front: 'rgba(197, 182, 212, 0.26)', back: 'rgba(168, 191, 212, 0.20)',
               height: '14%' },
      xmas: { trees: [[4, 15, 0.5], [95, 19, 0.42]] }
    });
    layer = document.createElement('div');
    layer.className = 'abc-layer';
    stage.appendChild(layer);

    chipPrev = document.createElement('div');
    chipPrev.className = 'abc-chip abc-prev';
    chipNext = document.createElement('div');
    chipNext.className = 'abc-chip abc-next';
    stage.appendChild(chipPrev);
    stage.appendChild(chipNext);
    updateChips(false);
    buildWheel();

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);

    warmLetters();
    // wait a frame so the stage has real dimensions
    window.requestAnimationFrame(function () {
      if (!stage) return;
      drawWheel();
      buildLetter(ORDER[index], false);
    });
  }

  function stop() {
    timers.forEach(function (id) { window.clearTimeout(id); });
    timers = [];
    if (stage) {
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      stage.innerHTML = '';
    }
    stage = null;
    layer = null;
    holder = null;
    strokes = [];
    pointers = {};
    chipPrev = null;
    chipNext = null;
    wheel = null;
    wheelItems = [];
    wheelId = null;
  }

  window.ToddlAbc = { start: start, stop: stop };
})();
