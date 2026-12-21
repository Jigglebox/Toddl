/* ============================================================
   Colors — a sorting tray. Two glazed bowls, each a different
   muted color, and a small scatter of matching balls that bob
   gently in place. The child drags each ball into the bowl of
   the same color; the bowl gives a happy little wobble.

   Montessori notes:
     - two categories only (classic first sorting work)
     - color is the single isolated property (all items are
       the same simple ball shape)
     - self-correcting: the wrong bowl just lets the ball
       drift back out — nothing buzzes or flashes
   ============================================================ */

(function () {
  'use strict';

  var COLORS = [
    { name: 'red',    fill: '#d99a90', edge: '#c07d72', deep: '#b06a60' },
    { name: 'blue',   fill: '#93aec9', edge: '#7492ad', deep: '#64829d' },
    { name: 'yellow', fill: '#e3cd8c', edge: '#c9ad5e', deep: '#b99d4e' },
    { name: 'green',  fill: '#a3bd8e', edge: '#87a371', deep: '#779361' }
  ];

  var ITEMS_PER_COLOR = 2;
  var ROUNDS_PER_VISIT = 2;   // after this many sorts, flow to the next game
  var uid = 0;

  var stage = null;
  var layer = null;
  var bowls = [];
  var items = [];
  var roundTimer = null;
  var roundsDone = 0;

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }

  // A glazed ceramic bowl: back rim, body with vertical shading,
  // bright front rim, and a soft inner shadow that gives it depth.
  function makeBowlSvg(color, width) {
    var id = 'bowl' + (uid++);
    var svg = svgEl('svg', { viewBox: '0 0 100 62', width: width });
    svg.style.overflow = 'visible';

    var defs = svgEl('defs', {});
    var grad = svgEl('linearGradient', { id: id + 'g', x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': color.fill }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': color.deep }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Inside of the bowl, visible above the front lip
    svg.appendChild(svgEl('ellipse', {
      cx: 50, cy: 10, rx: 46, ry: 9, fill: color.deep, opacity: 0.85
    }));
    // Body
    svg.appendChild(svgEl('path', {
      d: 'M4 10 L96 10 A46 46 0 0 1 50 58 A46 46 0 0 1 4 10 Z',
      fill: 'url(#' + id + 'g)',
      stroke: color.edge, 'stroke-width': 2.5, 'stroke-linejoin': 'round'
    }));
    // Front lip highlight
    svg.appendChild(svgEl('path', {
      d: 'M4 10 A46 9 0 0 0 96 10 A46 12 0 0 1 4 10 Z',
      fill: 'rgba(255,255,255,0.30)'
    }));
    // Soft sheen on the belly
    svg.appendChild(svgEl('ellipse', {
      cx: 32, cy: 30, rx: 12, ry: 16, fill: 'rgba(255,255,255,0.18)',
      transform: 'rotate(-24 32 30)'
    }));
    if (christmas()) {
      // snow resting along the rim, and a sprig of holly on the belly
      svg.appendChild(svgEl('path', {
        d: 'M3 10 Q3 3 12 4 Q30 0 50 3 Q72 0 88 4 Q97 3 97 10 Q93 16 86 12 Q78 8 70 13 ' +
           'Q62 18 54 12 Q46 7 38 13 Q30 18 22 12 Q14 8 9 13 Q4 15 3 10 Z',
        fill: '#ffffff'
      }));
      var holly = svgEl('g', { transform: 'translate(50 36)' });
      holly.appendChild(svgEl('path', {
        d: 'M-2 2 C-8 -6 -18 -6 -22 0 C-17 0 -17 5 -21 8 C-13 12 -5 9 -2 2 Z', fill: '#6f9669'
      }));
      holly.appendChild(svgEl('path', {
        d: 'M2 2 C8 -6 18 -6 22 0 C17 0 17 5 21 8 C13 12 5 9 2 2 Z', fill: '#7fa878'
      }));
      holly.appendChild(svgEl('circle', { cx: -3.2, cy: 2, r: 3.6, fill: '#d4635a' }));
      holly.appendChild(svgEl('circle', { cx: 3.2, cy: 2.4, r: 3.6, fill: '#cf5a52' }));
      holly.appendChild(svgEl('circle', { cx: 0, cy: -2.6, r: 3.6, fill: '#dc6f66' }));
      svg.appendChild(holly);
    } else if (birthday()) {
      // a birthday: icing dripping over the rim, and sprinkles
      svg.appendChild(svgEl('path', {
        d: 'M3 10 Q3 3 12 4 Q30 0 50 3 Q72 0 88 4 Q97 3 97 10 L95 14 Q92 22 88 14 Q83 11 78 15 ' +
           'Q74 26 69 16 Q62 12 56 15 Q52 21 48 15 Q40 11 33 16 Q29 27 24 16 Q17 12 12 15 Q8 21 5 14 Z',
        fill: '#fdf3ee', stroke: 'rgba(0,0,0,0.06)', 'stroke-width': 1
      }));
      sprinkles(svg, [[30, 32], [44, 40], [58, 34], [70, 42], [38, 50], [52, 52], [64, 50]], 0);
    }
    return svg;
  }

  function christmas() {
    return !!(window.ToddlTheme && ToddlTheme.isChristmas());
  }

  function birthday() {
    return !!(window.ToddlTheme && ToddlTheme.birthdayActive());
  }

  // Little party sprinkles at the given spots, each a tilted capsule.
  var SPRINKLES = ['#ffffff', '#f6d77c', '#f2a5a0', '#a9cdeb', '#c7b3e6'];
  function sprinkles(svg, spots, shift) {
    spots.forEach(function (p, i) {
      svg.appendChild(svgEl('rect', {
        x: p[0] - 4, y: p[1] - 1.5, width: 8, height: 3, rx: 1.5,
        fill: SPRINKLES[(i + shift) % SPRINKLES.length],
        transform: 'rotate(' + ((i * 67) % 180 - 90) + ' ' + p[0] + ' ' + p[1] + ')'
      }));
    });
  }

  function makeBallSvg(color, size) {
    var id = 'ball' + (uid++);
    var svg = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size });
    var defs = svgEl('defs', {});
    var grad = svgEl('radialGradient', { id: id + 'g', cx: '36%', cy: '30%', r: '75%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0.9 }));
    grad.appendChild(svgEl('stop', { offset: '28%', 'stop-color': color.fill }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': color.deep }));
    defs.appendChild(grad);
    svg.appendChild(defs);
    if (birthday()) return cupcake(svg, color, id);
    svg.appendChild(svgEl('circle', {
      cx: 50, cy: 50, r: 44, fill: 'url(#' + id + 'g)',
      stroke: color.edge, 'stroke-width': 3
    }));
    if (christmas()) {
      // a Christmas bauble: the same ball, with a little gold cap and
      // loop to hang it by
      svg.style.overflow = 'visible';
      svg.appendChild(svgEl('circle', {
        cx: 50, cy: -5, r: 5.5, fill: 'none', stroke: '#c9a44e', 'stroke-width': 2.6
      }));
      svg.appendChild(svgEl('rect', {
        x: 39, y: -1, width: 22, height: 11, rx: 3.5, fill: '#e6c573', stroke: '#c9a44e', 'stroke-width': 2
      }));
      svg.appendChild(svgEl('path', {
        d: 'M22 60 Q50 76 78 60', fill: 'none', stroke: 'rgba(255,255,255,0.45)',
        'stroke-width': 4, 'stroke-linecap': 'round'
      }));
    }
    return svg;
  }

  // A birthday: the ball is a cupcake, frosted in its color (the color
  // to match is the big swirl on top), with a matching striped wrapper.
  function cupcake(svg, color, id) {
    svg.appendChild(svgEl('path', {
      d: 'M16 56 H84 L75 95 H25 Z', fill: color.deep, stroke: color.edge, 'stroke-width': 2.5,
      'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgEl('path', {
      d: 'M30 58 L34 93 M44 58 L45 93 M56 58 L55 93 M70 58 L66 93',
      stroke: 'rgba(255,255,255,0.4)', 'stroke-width': 4, 'stroke-linecap': 'round'
    }));
    svg.appendChild(svgEl('path', {
      d: 'M10 56 C4 46 12 36 22 38 C20 26 32 20 40 24 C42 12 58 12 60 24 C68 20 80 26 78 38 ' +
         'C88 36 96 46 90 56 C80 64 20 64 10 56 Z',
      fill: 'url(#' + id + 'g)', stroke: color.edge, 'stroke-width': 3, 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgEl('path', {
      d: 'M22 46 Q36 52 50 44 Q64 52 78 46', fill: 'none', stroke: 'rgba(255,255,255,0.45)',
      'stroke-width': 3.5, 'stroke-linecap': 'round'
    }));
    sprinkles(svg, [[30, 34], [52, 30], [70, 38], [40, 46], [62, 48]], 1);
    svg.appendChild(svgEl('circle', { cx: 50, cy: 15, r: 7, fill: '#d9574e' }));
    svg.appendChild(svgEl('circle', { cx: 47.5, cy: 12.5, r: 2, fill: '#ffffff', opacity: 0.8 }));
    svg.appendChild(svgEl('path', {
      d: 'M51 9 Q53 3 58 2', fill: 'none', stroke: '#7a9a5c', 'stroke-width': 2, 'stroke-linecap': 'round'
    }));
    return svg;
  }

  function layoutRound() {
    var rect = stage.getBoundingClientRect();
    layer.innerHTML = '';
    bowls = [];
    items = [];

    var pair = shuffle(COLORS.slice()).slice(0, 2);
    // Cap by height too so bowls never spill off short landscape screens.
    var bowlWidth = Math.min(rect.width * 0.34, 220, rect.height * 0.42);
    var bowlY = rect.height * 0.72;

    pair.forEach(function (color, idx) {
      var x = rect.width * (idx === 0 ? 0.28 : 0.72);
      var el = document.createElement('div');
      el.className = 'color-bowl';
      el.dataset.color = color.name;
      el.style.left = x + 'px';
      el.style.top = bowlY + 'px';
      el.style.width = bowlWidth + 'px';
      el.appendChild(makeBowlSvg(color, bowlWidth));
      layer.appendChild(el);
      bowls.push({ color: color, el: el, x: x, y: bowlY + bowlWidth * 0.18, width: bowlWidth });
    });

    // Big, grabbable balls: toddler fingers need real estate.
    var ballSize = Math.max(96, Math.min(rect.width, rect.height) * 0.26);
    var spots = [];
    pair.forEach(function (color) {
      for (var i = 0; i < ITEMS_PER_COLOR; i++) spots.push(color);
    });
    shuffle(spots);

    spots.forEach(function (color, idx) {
      var cols = spots.length;
      var x = rect.width * ((idx + 1) / (cols + 1));
      var y = rect.height * (0.22 + (idx % 2) * 0.14);
      var el = document.createElement('div');
      el.className = 'color-item';
      el.dataset.color = color.name;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      var inner = document.createElement('div');
      inner.className = 'ball-inner';
      inner.appendChild(makeBallSvg(color, ballSize));
      el.appendChild(inner);
      layer.appendChild(el);
      var item = { color: color, el: el, homeX: x, homeY: y, size: ballSize, sorted: false };
      attachDrag(item);
      items.push(item);
    });
  }

  function bowlAt(x, y) {
    for (var i = 0; i < bowls.length; i++) {
      var b = bowls[i];
      var dx = x - b.x;
      var dy = y - b.y;
      if (Math.abs(dx) < b.width * 0.55 && Math.abs(dy) < b.width * 0.45) return b;
    }
    return null;
  }

  function matchingBowl(item) {
    for (var i = 0; i < bowls.length; i++) {
      if (bowls[i].color.name === item.color.name) return bowls[i];
    }
    return null;
  }

  // A ball settling into its bowl: sink in, happy wobble,
  // bright golden flash — same celebration as the shape puzzle.
  function sinkItem(item, bowl) {
    var el = item.el;
    item.sorted = true;
    el.classList.remove('is-dragging');
    el.classList.add('is-sinking');
    el.style.left = bowl.x + 'px';
    el.style.top = (bowl.y + item.size * 0.1) + 'px';
    bowl.el.classList.remove('is-near', 'is-catching');
    void bowl.el.offsetWidth;         // restart the animation
    bowl.el.classList.add('is-catching');

    var flash = document.createElement('div');
    flash.className = 'place-flash';
    flash.style.width = bowl.width + 'px';
    flash.style.height = bowl.width + 'px';
    flash.style.left = bowl.x + 'px';
    flash.style.top = bowl.y + 'px';
    layer.appendChild(flash);
    window.setTimeout(function () {
      if (flash.parentNode) flash.parentNode.removeChild(flash);
    }, 800);

    ToddlAudio.place();
    ToddlAudio.say(item.color.name);
    checkRound();
  }

  function attachDrag(item) {
    var el = item.el;
    var dragging = false;
    var offsetX = 0, offsetY = 0;

    el.addEventListener('pointerdown', function (e) {
      if (item.sorted || !e.isPrimary) return;
      e.preventDefault();
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      el.classList.remove('is-returning');
      el.classList.add('is-dragging');
      var rect = stage.getBoundingClientRect();
      offsetX = (e.clientX - rect.left) - parseFloat(el.style.left);
      offsetY = (e.clientY - rect.top) - parseFloat(el.style.top);
      ToddlAudio.tap();
    });

    el.addEventListener('pointermove', function (e) {
      if (!dragging || !e.isPrimary || item.sorted) return;
      var rect = stage.getBoundingClientRect();
      var x = (e.clientX - rect.left) - offsetX;
      var y = (e.clientY - rect.top) - offsetY;
      el.style.left = x + 'px';
      el.style.top = y + 'px';

      var bowl = matchingBowl(item);
      if (!bowl) return;
      var dx = x - bowl.x;
      var dy = y - bowl.y;
      var dist = Math.sqrt(dx * dx + dy * dy);

      // Magnet: close enough is done — the right bowl sucks the
      // ball in mid-drag, no precise drop required.
      if (dist < bowl.width * 0.45) {
        dragging = false;
        try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ok */ }
        sinkItem(item, bowl);
        return;
      }

      // The matching bowl beckons brightly as the ball gets close.
      bowl.el.classList.toggle('is-near', dist < bowl.width * 0.8);
    });

    function release() {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('is-dragging');
      var match = matchingBowl(item);
      if (match) match.el.classList.remove('is-near');
      if (item.sorted) return;

      var x = parseFloat(el.style.left);
      var y = parseFloat(el.style.top);
      var bowl = bowlAt(x, y);

      if (bowl && bowl.color.name === item.color.name) {
        sinkItem(item, bowl);
      } else {
        el.classList.add('is-returning');
        el.style.left = item.homeX + 'px';
        el.style.top = item.homeY + 'px';
        if (bowl) ToddlAudio.drift();   // wrong bowl: just a soft slide home
      }
    }

    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  function checkRound() {
    var done = items.every(function (i) { return i.sorted; });
    if (!done) return;
    ToddlAudio.chime();
    if (window.ToddlTheme) ToddlTheme.twinkle();
    roundsDone++;
    roundTimer = window.setTimeout(function () {
      if (!stage) return;
      if (roundsDone >= ROUNDS_PER_VISIT && window.ToddlFlow) {
        ToddlFlow.next();
        return;
      }
      layoutRound();
    }, 1600);
  }

  function start(stageEl) {
    stage = stageEl;
    stage.innerHTML = '';
    roundsDone = 0;
    ToddlScenery.build(stage, {
      sun: { x: '84%', y: '10%', size: '22vmin',
             color: 'rgba(236, 217, 160, 0.5)', halo: 'rgba(236, 217, 160, 0.2)' },
      clouds: 2,
      cloudTint: 0.5,
      hills: { front: 'rgba(230, 184, 176, 0.22)', back: 'rgba(236, 217, 160, 0.20)',
               height: '14%' }
    });
    layer = document.createElement('div');
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    stage.appendChild(layer);
    window.requestAnimationFrame(layoutRound);
  }

  function stop() {
    if (roundTimer) { window.clearTimeout(roundTimer); roundTimer = null; }
    if (stage) stage.innerHTML = '';
    stage = null;
    layer = null;
    bowls = [];
    items = [];
  }

  window.ToddlColors = { start: start, stop: stop };
})();
