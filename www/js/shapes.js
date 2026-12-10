/* ============================================================
   Shapes — a classic Montessori form puzzle. Three chunky
   pastel shapes sit at the bottom; matching dashed outlines
   wait above. The child drags each shape home.

   Montessori notes:
     - self-correcting: a shape only settles into its own
       outline; a miss just drifts gently back, no error sound
     - isolated difficulty: only 3 pieces per round
     - shape names are spoken on pickup and on placement
   ============================================================ */

(function () {
  'use strict';

  var SHAPES = [
    { name: 'circle',   fill: '#a8bfd4', edge: '#7f9db8' },
    { name: 'square',   fill: '#b7c9a8', edge: '#93aa81' },
    { name: 'triangle', fill: '#e6b8b0', edge: '#cf9188' },
    { name: 'star',     fill: '#ecd9a0', edge: '#d4b96a' },
    { name: 'heart',    fill: '#c5b6d4', edge: '#a08fb8' }
  ];

  // The Christmas theme swaps in a festive set: the same puzzle,
  // the same soft colors, shapes from under the tree.
  var XMAS_SHAPES = [
    { name: 'tree',     say: 'christmas tree', fill: '#a3bd8e', edge: '#87a371' },
    { name: 'star',     fill: '#ecd9a0', edge: '#d4b96a' },
    { name: 'bell',     fill: '#e8c193', edge: '#cda265' },
    { name: 'ornament', fill: '#c5b6d4', edge: '#a08fb8' },
    { name: 'present',  fill: '#a8bfd4', edge: '#7f9db8' },
    { name: 'stocking', fill: '#d98278', edge: '#bc6359' },
    { name: 'snowman',  fill: '#f7fafc', edge: '#b4c5d6' }
  ];

  function shapeSet() {
    return (window.ToddlTheme && ToddlTheme.isChristmas()) ? XMAS_SHAPES : SHAPES;
  }

  var PIECES_PER_ROUND = 3;
  var ROUNDS_PER_VISIT = 2;   // after this many puzzles, flow to the next game
  var ROUND_END_MS = 2000;    // stars + chime + last piece's details reveal
  var TOPPER_LINE_MS = 1000;  // extra wait if the last piece speaks after its topper lands
  var FINAL_LINGER_MS = 800;  // single-game mode: extra beat before reset (~2.8s total)

  var stage = null;
  var board = null;
  var round = [];        // { shape, slotEl, pieceEl, homeX, homeY, slotX, slotY, placed }
  var roundTimer = null;
  var roundsDone = 0;

  /* ---------- SVG geometry ---------- */

  function shapePath(name) {
    switch (name) {
      case 'circle':
        return 'M50 6 A44 44 0 1 1 49.9 6 Z';
      case 'square':
        return 'M12 12 H88 V88 H12 Z';
      case 'triangle':
        return 'M50 10 L92 86 L8 86 Z';
      case 'star':
        return 'M50 6 L61 38 L95 38 L68 58 L78 92 L50 71 L22 92 L32 58 L5 38 L39 38 Z';
      case 'heart':
        return 'M50 88 C20 64 8 46 8 32 C8 18 19 10 30 10 C40 10 47 16 50 24 ' +
               'C53 16 60 10 70 10 C81 10 92 18 92 32 C92 46 80 64 50 88 Z';
      case 'tree':
        return 'M50 5 L71 34 H62 L81 60 H70 L91 86 H58 V96 H42 V86 H9 L30 60 H19 L38 34 H29 Z';
      case 'bell':
        return 'M50 6 C56 6 60 10 60 16 C75 22 82 38 82 56 C82 66 86 72 93 78 V82 H61 ' +
               'A11 11 0 0 1 39 82 H7 V78 C14 72 18 66 18 56 C18 38 25 22 40 16 C40 10 44 6 50 6 Z';
      case 'ornament':
        return 'M41 6 H59 V17 C78 21 92 38 92 56 A42 42 0 0 1 8 56 C8 38 22 21 41 17 Z';
      case 'present':
        return 'M10 38 H42 C28 36 18 30 22 19 C26 8 44 14 50 31 C56 14 74 8 78 19 ' +
               'C82 30 72 36 58 38 H90 V92 H10 Z';
      case 'stocking':
        // wide fluffy cuff on top, then the leg and a curled-up toe
        return 'M24 6 H74 V24 H68 V48 C84 54 94 66 92 78 C90 90 78 95 66 93 L44 89 C35 87 30 80 30 71 V24 H24 Z';
      case 'snowman':
        return 'M34.3 38.4 A20 20 0 1 1 65.7 38.4 A30 30 0 1 1 34.3 38.4 Z';
    }
    return '';
  }

  // Painted-on details drawn over a piece's fill (not its slot outline).
  // Hidden while the child drags the plain silhouette; they fade in once
  // the piece lands home (see .piece-details in style.css).
  var DETAIL_INK = '#2f2a26';
  var CREAM = '#fff7e0';
  var PINK = '#e6b8b0', GOLD = '#ecd9a0', BLUE = '#a8bfd4', LILAC = '#c5b6d4', BERRY = '#d9675e';

  function dot(cx, cy, r, fill) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '"/>';
  }

  function line(d, stroke, width, extra) {
    return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + width +
           '" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '/>';
  }

  // A friendly face: glinting eyes, rosy cheeks, a smile. s scales it.
  function face(cx, cy, s) {
    var ex = 7 * s, r = 3 * s;
    return dot(cx - ex, cy, r, DETAIL_INK) + dot(cx + ex, cy, r, DETAIL_INK) +
      dot(cx - ex + r * 0.35, cy - r * 0.35, r * 0.32, '#ffffff') +
      dot(cx + ex + r * 0.35, cy - r * 0.35, r * 0.32, '#ffffff') +
      '<circle cx="' + (cx - 12 * s) + '" cy="' + (cy + 6 * s) + '" r="' + (3.6 * s) + '" fill="#e88f86" opacity="0.45"/>' +
      '<circle cx="' + (cx + 12 * s) + '" cy="' + (cy + 6 * s) + '" r="' + (3.6 * s) + '" fill="#e88f86" opacity="0.45"/>' +
      line('M' + (cx - 5 * s) + ' ' + (cy + 6 * s) + ' Q' + cx + ' ' + (cy + 11 * s) + ' ' +
           (cx + 5 * s) + ' ' + (cy + 6 * s), DETAIL_INK, 2.2 * s);
  }

  // A soft white highlight so each finished piece looks a little glossy.
  function shine(d) { return line(d, '#ffffff', 4, ' opacity="0.55"'); }

  var SHAPE_DETAILS = {
    circle:   face(50, 48, 1.3) + shine('M24 38 Q26 28 34 22'),
    square:   face(50, 48, 1.3) + shine('M20 30 V22 H28'),
    triangle: face(50, 64, 0.95) + shine('M40 34 L32 48'),
    star:     face(50, 54, 0.9),
    heart:    face(50, 42, 1.05) + shine('M20 30 Q20 20 30 18'),
    tree:
      line('M36 40 Q50 47 64 39', CREAM, 2.2) +
      line('M26 66 Q50 76 76 65', CREAM, 2.2) +
      dot(44, 28, 3.4, BERRY) + dot(58, 46, 3.4, GOLD) + dot(37, 53, 3.4, BLUE) +
      dot(63, 63, 3.4, PINK) + dot(30, 78, 3.4, GOLD) + dot(51, 80, 3.4, BERRY) + dot(71, 79, 3.4, LILAC),
    bell:
      line('M19 66 Q50 74 81 66', '#cda265', 3) +
      '<ellipse cx="42" cy="27" rx="9" ry="4.2" fill="#87a371" transform="rotate(-20 42 27)"/>' +
      '<ellipse cx="58" cy="27" rx="9" ry="4.2" fill="#87a371" transform="rotate(20 58 27)"/>' +
      dot(46.5, 29, 3.2, BERRY) + dot(53.5, 29, 3.2, BERRY) + dot(50, 24.5, 3.2, BERRY) +
      shine('M30 42 Q27 50 28 58'),
    ornament:
      '<rect x="41" y="6" width="18" height="11" rx="2" fill="#d4b96a"/>' +
      line('M45 8 V15 M50 8 V15 M55 8 V15', '#b89a4c', 1.4) +
      line('M8 50 L18 42 L28 50 L38 42 L50 50 L62 42 L72 50 L82 42 L92 50', CREAM, 3) +
      dot(24, 68, 2.8, GOLD) + dot(37, 70, 2.8, GOLD) + dot(50, 71, 2.8, GOLD) +
      dot(63, 70, 2.8, GOLD) + dot(76, 68, 2.8, GOLD) +
      shine('M24 36 Q30 28 38 26'),
    present:
      '<rect x="44" y="38" width="12" height="54" fill="' + PINK + '"/>' +
      '<rect x="10" y="57" width="80" height="11" fill="' + PINK + '"/>' +
      '<path d="M42 38 C28 36 18 30 22 19 C26 8 44 14 50 31 C56 14 74 8 78 19 C82 30 72 36 58 38 Z" fill="' + PINK + '"/>' +
      line('M10 48 H90', '#7f9db8', 2.5) +
      dot(50, 35, 5, '#cf9188'),
    stocking:
      // fluffy white cuff with a holly sprig, a snowflake, white heel and toe
      '<rect x="20" y="2" width="58" height="22" fill="#ffffff"/>' +
      line('M30 10 h0.1 M40 16 h0.1 M58 9 h0.1 M66 17 h0.1 M34 19 h0.1', '#dfe6ee', 3) +
      '<ellipse cx="44" cy="13" rx="7" ry="3.4" fill="#87a371" transform="rotate(-20 44 13)"/>' +
      '<ellipse cx="56" cy="13" rx="7" ry="3.4" fill="#87a371" transform="rotate(20 56 13)"/>' +
      dot(47.5, 15, 2.6, BERRY) + dot(52.5, 15, 2.6, BERRY) + dot(50, 11, 2.6, BERRY) +
      line('M24 24 H74', '#dfe6ee', 2) +
      line('M49 36 V54 M41 40 L57 50 M41 50 L57 40', '#ffffff', 2.6) +
      '<ellipse cx="83" cy="83" rx="12" ry="11" fill="#ffffff"/>' +
      '<ellipse cx="37" cy="83" rx="10" ry="9" fill="#ffffff"/>',
    snowman:
      // coal eyes with a glint, carrot nose, gentle smile
      dot(43, 21, 2.8, DETAIL_INK) + dot(57, 21, 2.8, DETAIL_INK) +
      dot(44, 20, 0.9, '#ffffff') + dot(58, 20, 0.9, '#ffffff') +
      '<path d="M49 25.5 L63 28.5 L49 30.5 Z" fill="#ec9a52" stroke="#d27f3a" stroke-width="1" stroke-linejoin="round"/>' +
      line('M42 33 Q50 39.5 58 33', DETAIL_INK, 2.4) +
      // three coal buttons down the body
      dot(50, 51, 3.2, DETAIL_INK) + dot(50, 63, 3.2, DETAIL_INK) + dot(50, 75, 3.2, DETAIL_INK)
  };

  // Extras drawn outside the silhouette (not clipped), each with its
  // own entrance once the piece is placed (see .piece-topper in style.css).
  var SHAPE_TOPPERS = {
    // a top hat that drops from the sky onto the snowman's head
    snowman:
      '<g transform="translate(0 3) rotate(-8 50 6)">' +
      '<rect x="39" y="-17" width="22" height="22" rx="2" fill="#3b3540"/>' +
      '<rect x="39" y="-2" width="22" height="5" fill="' + BERRY + '"/>' +
      dot(57, 0.5, 2, '#87a371') +
      '<rect x="32" y="3" width="36" height="5" rx="2.5" fill="#3b3540"/>' +
      '</g>'
  };

  // What a piece says once its topper has landed (audio clip slug),
  // and the speech bubble shown while it plays.
  var TOPPER_LINES = { snowman: 'happy birthday' };
  var TOPPER_BUBBLES = { snowman: 'Happy birthday!' };

  var clipSeq = 0;

  function makeShapeSvg(name, size, className, fill, edge) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', shapePath(name));
    path.setAttribute('class', className);
    if (fill) path.setAttribute('fill', fill);
    if (edge) {
      path.setAttribute('stroke', edge);
      path.setAttribute('stroke-width', '4');
    }
    svg.appendChild(path);
    if (fill && SHAPE_DETAILS[name]) {
      // Clip details to the silhouette so nothing spills past the edge.
      var clipId = 'shape-clip-' + (++clipSeq);
      var detail = document.createElementNS(NS, 'g');
      detail.setAttribute('class', 'piece-details');
      detail.innerHTML =
        '<clipPath id="' + clipId + '"><path d="' + shapePath(name) + '"/></clipPath>' +
        '<g clip-path="url(#' + clipId + ')">' + SHAPE_DETAILS[name] + '</g>';
      svg.appendChild(detail);
      // Redraw the edge on top so details tuck neatly under it.
      if (edge) {
        var rim = path.cloneNode();
        rim.setAttribute('fill', 'none');
        svg.appendChild(rim);
      }
      if (SHAPE_TOPPERS[name]) {
        var topper = document.createElementNS(NS, 'g');
        topper.setAttribute('class', 'piece-topper');
        topper.innerHTML = SHAPE_TOPPERS[name];
        svg.appendChild(topper);
      }
    }
    return svg;
  }

  /* ---------- Round setup ---------- */

  function pickShapes() {
    var pool = shapeSet().slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    return pool.slice(0, PIECES_PER_ROUND);
  }

  function layoutRound() {
    var rect = board.getBoundingClientRect();
    var size = Math.round(Math.min(rect.width / 3.6, rect.height / 4.2));
    size = Math.max(size, 84);

    var picked = pickShapes();

    // Slots evenly spaced across the upper third; pieces across the
    // bottom in a different (shuffled) order so it isn't a 1:1 copy.
    var order = picked.slice();
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }

    round = picked.map(function (shape, idx) {
      var col = (idx + 1) / (PIECES_PER_ROUND + 1);
      var slotX = rect.width * col;
      var slotY = rect.height * 0.28;

      var homeIdx = order.indexOf(shape);
      var homeX = rect.width * ((homeIdx + 1) / (PIECES_PER_ROUND + 1));
      var homeY = rect.height * 0.78;

      var slotEl = document.createElement('div');
      slotEl.className = 'shape-slot';
      slotEl.style.left = slotX + 'px';
      slotEl.style.top = slotY + 'px';
      slotEl.appendChild(makeShapeSvg(shape.name, size, 'slot-outline'));
      board.appendChild(slotEl);

      var pieceEl = document.createElement('div');
      pieceEl.className = 'shape-piece';
      pieceEl.style.left = homeX + 'px';
      pieceEl.style.top = homeY + 'px';
      var pieceInner = document.createElement('div');
      pieceInner.className = 'piece-inner';
      pieceInner.appendChild(makeShapeSvg(shape.name, size, 'piece-fill', shape.fill, shape.edge));
      pieceEl.appendChild(pieceInner);
      board.appendChild(pieceEl);

      var entry = {
        shape: shape, slotEl: slotEl, pieceEl: pieceEl,
        homeX: homeX, homeY: homeY, slotX: slotX, slotY: slotY,
        size: size, placed: false
      };
      attachDrag(entry);
      return entry;
    });
  }

  /* ---------- Dragging ---------- */

  // A shape settling home: snap in, bright golden flash, chime.
  function placeEntry(entry) {
    var el = entry.pieceEl;
    entry.placed = true;
    el.classList.remove('is-dragging');
    el.classList.add('is-snapping', 'is-placed');
    el.style.left = entry.slotX + 'px';
    el.style.top = entry.slotY + 'px';
    entry.slotEl.classList.remove('is-near');
    entry.slotEl.classList.add('is-filled');

    // A bright, unmissable "you did it" flash at the slot.
    var flash = document.createElement('div');
    flash.className = 'place-flash';
    flash.style.width = (entry.size * 1.6) + 'px';
    flash.style.height = (entry.size * 1.6) + 'px';
    flash.style.left = entry.slotX + 'px';
    flash.style.top = entry.slotY + 'px';
    board.appendChild(flash);
    window.setTimeout(function () {
      if (flash.parentNode) flash.parentNode.removeChild(flash);
    }, 800);

    ToddlAudio.place();
    var topperLine = TOPPER_LINES[entry.shape.name];
    var topper = topperLine && el.querySelector('.piece-topper');
    if (topper) {
      // Speak the moment the topper lands (end of its drop animation).
      topper.addEventListener('animationend', function onLand(e) {
        if (e.animationName !== 'topper-drop') return;
        topper.removeEventListener('animationend', onLand);
        if (!board) return;
        ToddlAudio.say(topperLine, { interrupt: true });
        showBubble(el, TOPPER_BUBBLES[entry.shape.name]);
      });
    }
    checkRound(topperLine ? TOPPER_LINE_MS : 0);
  }

  // A little speech bubble beside a piece; removes itself once faded.
  function showBubble(el, text) {
    if (!text) return;
    var bubble = document.createElement('div');
    bubble.className = 'speech-bubble';
    bubble.textContent = text;
    bubble.addEventListener('animationend', function () {
      if (bubble.parentNode) bubble.parentNode.removeChild(bubble);
    });
    el.appendChild(bubble);
  }

  function attachDrag(entry) {
    var el = entry.pieceEl;
    var dragging = false;
    var offsetX = 0, offsetY = 0;

    el.addEventListener('pointerdown', function (e) {
      if (entry.placed || !e.isPrimary) return;
      e.preventDefault();
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      el.classList.remove('is-returning', 'is-snapping');
      el.classList.add('is-dragging');
      var rect = board.getBoundingClientRect();
      offsetX = (e.clientX - rect.left) - parseFloat(el.style.left);
      offsetY = (e.clientY - rect.top) - parseFloat(el.style.top);
      ToddlAudio.tap();
      ToddlAudio.say(entry.shape.say || entry.shape.name);
    });

    el.addEventListener('pointermove', function (e) {
      if (!dragging || !e.isPrimary || entry.placed) return;
      var rect = board.getBoundingClientRect();
      var x = (e.clientX - rect.left) - offsetX;
      var y = (e.clientY - rect.top) - offsetY;
      el.style.left = x + 'px';
      el.style.top = y + 'px';

      var dx = x - entry.slotX;
      var dy = y - entry.slotY;
      var dist = Math.sqrt(dx * dx + dy * dy);

      // Magnet: close enough is done — the outline sucks the shape in
      // mid-drag, no precise drop required.
      if (dist < entry.size * 0.7) {
        dragging = false;
        try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ok */ }
        placeEntry(entry);
        return;
      }

      // The matching outline beckons brightly as the shape gets close.
      entry.slotEl.classList.toggle('is-near', dist < entry.size * 1.2);
    });

    function release() {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('is-dragging');
      entry.slotEl.classList.remove('is-near');
      if (entry.placed) return;

      var x = parseFloat(el.style.left);
      var y = parseFloat(el.style.top);
      var dx = x - entry.slotX;
      var dy = y - entry.slotY;
      var snapRadius = entry.size * 0.9;   // very generous for small hands

      if (Math.sqrt(dx * dx + dy * dy) < snapRadius) {
        placeEntry(entry);
      } else {
        // Not home yet: drift gently back. No penalty, no harsh sound.
        el.classList.add('is-returning');
        el.style.left = entry.homeX + 'px';
        el.style.top = entry.homeY + 'px';
        ToddlAudio.drift();
      }
    }

    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  /* ---------- Round completion ---------- */

  // extraMs: more time when the last piece placed still has something to say.
  function checkRound(extraMs) {
    var allPlaced = round.every(function (r) { return r.placed; });
    if (!allPlaced) return;

    ToddlAudio.chime();
    if (window.ToddlTheme) ToddlTheme.twinkle();
    scatterStars();
    roundsDone++;

    roundTimer = window.setTimeout(function () {
      if (!board) return;
      if (roundsDone >= ROUNDS_PER_VISIT && window.ToddlFlow) {
        ToddlFlow.next(FINAL_LINGER_MS);
        return;
      }
      board.innerHTML = '';
      layoutRound();
    }, ROUND_END_MS + (extraMs || 0));
  }

  function scatterStars() {
    var rect = board.getBoundingClientRect();
    for (var i = 0; i < 5; i++) {
      var star = document.createElement('div');
      star.className = 'calm-star';
      star.style.left = (rect.width * (0.2 + Math.random() * 0.6)) + 'px';
      star.style.top = (rect.height * (0.35 + Math.random() * 0.3)) + 'px';
      star.style.animationDelay = (i * 0.18) + 's';
      star.appendChild(makeShapeSvg('star', 26 + Math.round(Math.random() * 14)));
      board.appendChild(star);
    }
  }

  /* ---------- Lifecycle ---------- */

  function start(stageEl) {
    stage = stageEl;
    stage.innerHTML = '';
    roundsDone = 0;
    if (shapeSet() === XMAS_SHAPES) {
      ToddlAudio.warm(XMAS_SHAPES.map(function (s) { return s.say || s.name; })
        .concat(Object.keys(TOPPER_LINES).map(function (k) { return TOPPER_LINES[k]; })));
    }
    ToddlScenery.build(stage, {
      sun: { x: '16%', y: '12%', size: '24vmin',
             color: 'rgba(236, 217, 160, 0.55)', halo: 'rgba(236, 217, 160, 0.22)' },
      clouds: 2,
      cloudTint: 0.55,
      hills: { front: 'rgba(183, 201, 168, 0.35)', back: 'rgba(183, 201, 168, 0.20)',
               height: '16%' }
    });
    board = document.createElement('div');
    board.className = 'shape-board';
    stage.appendChild(board);
    // Wait a frame so the board has real dimensions.
    window.requestAnimationFrame(layoutRound);
  }

  function stop() {
    if (roundTimer) { window.clearTimeout(roundTimer); roundTimer = null; }
    if (stage) stage.innerHTML = '';
    stage = null;
    board = null;
    round = [];
  }

  window.ToddlShapes = { start: start, stop: stop };
})();
