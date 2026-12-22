/* ============================================================
   Bubbles — large iridescent soap bubbles drift up a soft
   morning sky, each carrying a familiar object. Tap one: it
   pops with a ripple and a few tiny droplets, and the object
   springs free with its written + spoken name.

   Montessori notes:
     - one action (tap), immediate visible cause-and-effect
     - real-world vocabulary, one word at a time
     - at most 4 bubbles on screen, moving on slow compound
       sway paths the child's eyes can track and predict
   ============================================================ */

(function () {
  'use strict';

  var THEMES = [
    { emoji: '\u{1F436}', word: 'dog' },
    { emoji: '\u{1F431}', word: 'cat' },
    { emoji: '\u{1F425}', word: 'bird' },
    { emoji: '\u{1F41F}', word: 'fish' },
    { emoji: '\u{1F422}', word: 'turtle' },
    { emoji: '\u{1F34E}', word: 'apple' },
    { emoji: '\u{1F34C}', word: 'banana' },
    { emoji: '\u{1F353}', word: 'strawberry' },
    { emoji: '\u{1F33C}', word: 'flower' },
    { emoji: '\u{1F333}', word: 'tree' },
    { emoji: '\u{2B50}',  word: 'star' },
    { emoji: '\u{1F319}', word: 'moon' },
    { emoji: '\u{1F697}', word: 'car' },
    { emoji: '\u{1F6A2}', word: 'boat' },
    { emoji: '\u{1F9F8}', word: 'teddy bear' },
    { emoji: '\u{26BD}',  word: 'ball' }
  ];

  /* The Christmas theme's bubbles carry Christmas things. One of them
     is a Christmas tree: pop it and the day turns into a night at the
     North Pole, just as the moon opens the galaxy the rest of the year. */
  var XMAS_THEMES = [
    { emoji: '\u{1F384}', word: 'Christmas tree', special: 'northpole' },
    { emoji: '\u{1F385}', word: 'Santa' },
    { emoji: '\u{26C4}',  word: 'snowman' },
    { emoji: '\u{1F381}', word: 'present' },
    { emoji: '\u{1F98C}', word: 'reindeer' },
    { emoji: '\u{1F514}', word: 'bell' },
    { emoji: '\u{2744}\u{FE0F}', word: 'snowflake' },
    { emoji: '\u{2B50}',  word: 'star' },
    { emoji: '\u{1F36A}', word: 'cookie' },
    { emoji: '\u{1F6F7}', word: 'sled' },
    { emoji: '\u{1F9E4}', word: 'mittens' },
    { emoji: '\u{1F56F}\u{FE0F}', word: 'candle' },
    { emoji: '\u{1F9E6}', word: 'stocking' },
    { emoji: '\u{1F427}', word: 'penguin' },
    { emoji: '\u{1F9F8}', word: 'teddy bear' }
  ];

  /* The Birthday theme's balloons carry party things. The moon still
     floats among them, so the galaxy night is still there to find. */
  var BDAY_THEMES = [
    { emoji: '\u{1F382}', word: 'cake' },
    { emoji: '\u{1F9C1}', word: 'cupcake' },
    { emoji: '\u{1F388}', word: 'balloon' },
    { emoji: '\u{1F381}', word: 'present' },
    { emoji: '\u{1F366}', word: 'ice cream' },
    { emoji: '\u{1F36D}', word: 'lollipop' },
    { emoji: '\u{1F56F}\u{FE0F}', word: 'candle' },
    { emoji: '\u{1F9F8}', word: 'teddy bear' },
    { emoji: '\u{2B50}',  word: 'star' },
    { emoji: '\u{1F319}', word: 'moon' }
  ];

  function christmas() {
    return !!(window.ToddlTheme && ToddlTheme.isChristmas());
  }

  // Birthday theme: the bubbles are party balloons, and they burst
  // into confetti instead of tiny bubbles.
  function birthday() {
    return !!(window.ToddlTheme && ToddlTheme.birthdayActive());
  }

  var BALLOONS = [
    ['#e8a59c', '#c9776d'], ['#ecc96f', '#c9a443'], ['#9cc48f', '#6f9a62'],
    ['#93b6d6', '#6589ad'], ['#b9a2d6', '#8c74ad'], ['#f0b48a', '#cc8a5c']
  ];

  var MAX_BUBBLES = 7;
  var SPAWN_EVERY_MS = 1500;
  var POPS_PER_VISIT = 8;    // after this many pops, celebrate and flow on
  var NIGHT_POPS = 6;        // a night scene earns this many more pops, not a fresh count
  var FINALE_MS = 2000;      // chime and twinkle, let the last word be heard, then move on

  var stage = null;
  var layer = null;      // bubbles render above the scenery
  var bubbles = [];
  var rafId = null;
  var spawnTimer = null;
  var flowTimer = null;
  var lastTime = 0;
  var themeBag = [];
  var popCount = 0;
  var galaxyOn = false;        // a night scene (galaxy or North Pole) is up
  var nightKind = '';
  var galaxyEl = null;
  var cometTimer = null;

  // Deal themes from a shuffled bag so vocabulary rotates evenly.
  function nextTheme() {
    if (themeBag.length === 0) {
      themeBag = (christmas() ? XMAS_THEMES : birthday() ? BDAY_THEMES : THEMES).slice();
      for (var i = themeBag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = themeBag[i]; themeBag[i] = themeBag[j]; themeBag[j] = tmp;
      }
    }
    return themeBag.pop();
  }

  // yFactor (0..1) places a bubble mid-screen; omitted = below the bottom
  // edge. The first few bubbles seed on-screen so play can start instantly.
  // Soft pastel tints wash over the soap film so every bubble is its
  // own color. rgba strings keep the glassy highlights underneath.
  var BUBBLE_TINTS = [
    'rgba(230, 140, 170, 0.45)',   // rose
    'rgba(120, 170, 235, 0.45)',   // sky blue
    'rgba(140, 210, 160, 0.42)',   // mint
    'rgba(240, 200, 110, 0.45)',   // gold
    'rgba(190, 150, 240, 0.45)',   // violet
    'rgba(130, 210, 220, 0.42)',   // aqua
    'rgba(255, 255, 255, 0.0)'     // classic clear
  ];

  function spawnBubble(yFactor) {
    if (!stage || bubbles.length >= MAX_BUBBLES) return;

    var rect = stage.getBoundingClientRect();
    // A real mix of sizes: little ones, big slow ones.
    var size = Math.round(Math.min(rect.width, rect.height) * (0.18 + Math.random() * 0.20));
    size = Math.max(size, 84);   // never smaller than a comfortable toddler target

    var theme = nextTheme();
    var el = document.createElement('div');
    el.className = 'bubble';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    if (galaxyOn && nightKind === 'galaxy') el.classList.add('is-space');

    var party = birthday() && !galaxyOn;
    var balloon = null;
    if (party) {
      balloon = BALLOONS[Math.floor(Math.random() * BALLOONS.length)];
      el.classList.add('is-balloon');
      el.style.setProperty('--bal', balloon[0]);
      el.style.setProperty('--bal-deep', balloon[1]);
    } else {
      var tint = BUBBLE_TINTS[Math.floor(Math.random() * BUBBLE_TINTS.length)];
      var tintEl = document.createElement('div');
      tintEl.className = 'bubble-tint';
      tintEl.style.background =
        'radial-gradient(circle at 62% 68%, transparent 30%, ' + tint + ' 90%)';
      el.appendChild(tintEl);
    }

    var content = document.createElement('div');
    content.className = 'bubble-content';
    content.style.fontSize = Math.round(size * 0.46) + 'px';
    content.textContent = theme.emoji;
    el.appendChild(content);

    // Christmas: every bubble wears a Santa hat
    var hatEl = null;
    if (christmas()) {
      hatEl = ToddlTheme.hat();
      hatEl.classList.add('bubble-hat');
      el.appendChild(hatEl);
    }

    var bubble = {
      balloon: balloon,
      hat: hatEl,
      el: el,
      theme: theme,
      size: size,
      x: 20 + Math.random() * (rect.width - size - 40),
      y: typeof yFactor === 'number'
        ? (rect.height - size) * yFactor
        : rect.height + size,
      speed: 16 + Math.random() * 9,           // px per second — very slow
      // Two stacked sine sways at different frequencies read as a
      // natural wander instead of a metronome wiggle.
      swayPhase1: Math.random() * Math.PI * 2,
      swayPhase2: Math.random() * Math.PI * 2,
      swayAmp1: 10 + Math.random() * 10,
      swayAmp2: 4 + Math.random() * 5,
      breathePhase: Math.random() * Math.PI * 2,
      popped: false
    };

    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      popBubble(bubble);
    });

    layer.appendChild(el);
    render(bubble, 0);
    bubbles.push(bubble);
  }

  function render(bubble, t) {
    var sway = Math.sin(bubble.swayPhase1 + t * 0.00042) * bubble.swayAmp1 +
               Math.sin(bubble.swayPhase2 + t * 0.00113) * bubble.swayAmp2;
    bubble.el.style.transform =
      'translate(' + (bubble.x + sway) + 'px,' + bubble.y + 'px)';
    if (!bubble.popped) {
      // Films breathe: a barely-there pulse in size keeps them alive.
      bubble.el.style.scale = String(1 + Math.sin(bubble.breathePhase + t * 0.0011) * 0.018);
    }
  }

  function popBubble(bubble) {
    if (bubble.popped) return;
    bubble.popped = true;

    ToddlAudio.pop();
    ToddlAudio.say(bubble.theme.word, { interrupt: true });

    bubble.el.style.scale = '';
    bubble.el.classList.add('is-popping');

    var cx = bubble.x + bubble.size / 2;
    var cy = bubble.y + bubble.size / 2;

    // The hat outlives its bubble: it drifts down to the snow, rocking
    // as it goes. It keeps its exact size and spot so nothing jumps, and
    // the drop is timed to its height so a hat from a low bubble doesn't
    // streak past the bottom as an unreadable red blur.
    if (bubble.hat) {
      var falling = bubble.hat;
      var hr = falling.getBoundingClientRect();     // includes the tilt
      var sr = stage.getBoundingClientRect();
      var hw = falling.offsetWidth, hh = falling.offsetHeight;
      var hatTop = hr.top - sr.top + (hr.height - hh) / 2;
      var hatFall = sr.height - hatTop + 20;
      var hatDur = Math.max(1.6, hatFall / 130);   // ~130 px/s, never rushed
      falling.classList.remove('bubble-hat');
      falling.classList.add('hat-fall');
      falling.style.left = (hr.left - sr.left + (hr.width - hw) / 2) + 'px';
      falling.style.top = hatTop + 'px';
      falling.style.width = hw + 'px';
      falling.style.animationDuration = hatDur + 's';
      falling.style.setProperty('--fall', hatFall + 'px');
      falling.style.setProperty('--dx', ((Math.random() - 0.5) * 70) + 'px');
      falling.style.setProperty('--rot', (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 22) + 'deg');
      layer.appendChild(falling);
      window.setTimeout(function () { remove(falling); }, hatDur * 1000 + 100);
    }

    // Ripple ring where the film burst
    var ring = document.createElement('div');
    ring.className = 'pop-ring';
    ring.style.width = bubble.size + 'px';
    ring.style.height = bubble.size + 'px';
    ring.style.left = bubble.x + 'px';
    ring.style.top = bubble.y + 'px';
    layer.appendChild(ring);
    window.setTimeout(function () { remove(ring); }, 950);

    // The bubble bursts into a handful of tiny bubbles that scatter
    // and tumble all the way down to the ground.
    var rect = stage.getBoundingClientRect();
    var minis = 9 + Math.floor(Math.random() * 5);
    for (var i = 0; i < minis; i++) {
      var m = document.createElement('div');
      m.className = 'mini-bubble';
      if (bubble.balloon) {
        m.classList.add('is-confetti');
        m.style.background = BALLOONS[Math.floor(Math.random() * BALLOONS.length)][i % 2];
      }
      var ms = 8 + Math.random() * Math.max(10, bubble.size * 0.16);
      m.style.width = ms + 'px';
      m.style.height = ms + 'px';
      m.style.left = (cx - ms / 2 + (Math.random() - 0.5) * bubble.size * 0.5) + 'px';
      m.style.top = (cy - ms / 2 + (Math.random() - 0.5) * bubble.size * 0.3) + 'px';
      var fall = rect.height - cy + 20;
      m.style.setProperty('--dx', ((Math.random() - 0.5) * bubble.size * 1.6) + 'px');
      m.style.setProperty('--fall', fall + 'px');
      m.style.setProperty('--rot', (Math.random() * 240 - 120) + 'deg');
      var dur = 1.1 + Math.random() * 0.9;
      m.style.animationDuration = dur + 's';
      m.style.animationDelay = (Math.random() * 0.12) + 's';
      layer.appendChild(m);
      window.setTimeout(remove.bind(null, m), (dur + 0.3) * 1000);
    }

    // The object springs free with its name
    var reveal = document.createElement('div');
    reveal.className = 'pop-reveal';
    var emoji = document.createElement('div');
    emoji.className = 'pop-reveal-emoji';
    emoji.style.fontSize = Math.round(bubble.size * 0.5) + 'px';
    emoji.textContent = bubble.theme.emoji;
    var word = document.createElement('div');
    word.className = 'pop-reveal-word';
    word.style.fontSize = Math.max(18, Math.round(bubble.size * 0.16)) + 'px';
    word.textContent = ToddlLang.word(bubble.theme.word);
    reveal.appendChild(emoji);
    reveal.appendChild(word);
    reveal.style.left = (bubble.x + bubble.size * 0.12) + 'px';
    reveal.style.top = (bubble.y + bubble.size * 0.15) + 'px';
    layer.appendChild(reveal);

    window.setTimeout(function () { remove(bubble.el); }, 550);
    window.setTimeout(function () { remove(reveal); }, 2500);

    var idx = bubbles.indexOf(bubble);
    if (idx !== -1) bubbles.splice(idx, 1);

    // A fresh bubble drifts in almost immediately — the sky never empties.
    window.setTimeout(function () { spawnBubble(); }, 500);

    // Popping the moon turns the whole sky into a swirling galaxy night;
    // at Christmas, popping the tree opens the North Pole.
    if (bubble.theme.word === 'moon') enterGalaxy();
    if (bubble.theme.special === 'northpole') enterNorthPole();

    // Enough popping for one visit — let the reveal finish, then
    // drift on to the next activity.
    popCount++;
    if (popCount >= POPS_PER_VISIT && !flowTimer) finale();
  }

  /* Enough pops: the lights twinkle, then the next game (shuffle) or,
     after the usual linger, a fresh sky (single game), like Shapes and
     Garden. Fixed timing, so popping more bubbles can't hold it open. */
  function finale() {
    ToddlAudio.chime();
    if (window.ToddlTheme) ToddlTheme.twinkle();
    flowTimer = window.setTimeout(function () {
      if (stage && window.ToddlFlow) ToddlFlow.next();
    }, FINALE_MS);
  }

  // A night scene is a special moment: give it some more popping, but
  // never a fresh count, so the visit always ends.
  function extendForNight() {
    popCount = Math.min(popCount, POPS_PER_VISIT - NIGHT_POPS);
    if (window.ToddlFlow && ToddlFlow.extend) ToddlFlow.extend();
  }

  function remove(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  /* ---------- Galaxy night: a 360° window into space ----------
     Popping the moon bubble opens a spherical night sky built from
     real JWST photography, split across four depth layers that pan
     at different rates as the view moves — far stars crawl, the
     nebula band glides, near wisps sweep past — so the sky pops out
     in real parallax 3D. The gyroscope (via ToddlMotion) drives the
     view: turn the phone to look anywhere — full 360° around and
     ~±60° up and down into more nebula above and below. */

  var pano = {
    dispW: 0,                 // one full 360° in display px
    dispH: 0,                 // full vertical field (~2.6 screens)
    extraY: 0,
    pxPerRad: 0,
    pxPerRadY: 0,
    layers: [],               // { el, f } — f is the parallax rate
    midLayer: null,
    // smoothed / target master pan
    x: 0, y: 0, targetX: 0, targetY: 0,
    azBase: null,             // gyro azimuth when the galaxy opened
    manualAz: 0, manualEl: 0, // drag-to-look offset, added to the gyro
    dragging: false,
    pointerId: null,
    downX: 0, downY: 0, downAt: 0, moved: false, onBubble: false,
    dragLastX: 0, dragLastY: 0,
    lastInputAt: 0,
    sensorLive: false
  };

  /* ----- building the layered sky ----- */

  function makeLayer(f, period) {
    var el = document.createElement('div');
    el.className = 'gx-depth';
    pano.layers.push({ el: el, f: f, period: period });
    return el;
  }

  // A tileable field of glowing dust motes, drawn once and tiled.
  // Dots near the tile's left edge are duplicated a tile-width to the
  // right so the wrap is perfectly seamless. The nearest fields get a
  // CSS blur — out-of-focus bokeh dust floating right by the glass.
  function makeDustLayer(f, count, minR, maxR, blurPx, H, screenW) {
    var tile = document.createElement('canvas');
    tile.width = 1024;
    tile.height = 1024;
    var ctx = tile.getContext('2d');
    for (var i = 0; i < count; i++) {
      var x = Math.random() * 1024;
      var y = Math.random() * 1024;
      var r = minR + Math.pow(Math.random(), 1.6) * (maxR - minR);
      var pick = Math.random();
      var col = pick < 0.55 ? '255, 255, 255'
              : pick < 0.75 ? '190, 216, 255'
              : pick < 0.92 ? '255, 220, 180'
              : '235, 180, 255';
      var alpha = 0.35 + Math.random() * 0.5;
      var positions = [[x, y]];
      if (x < maxR * 2) positions.push([x + 1024, y]);   // seamless wrap
      for (var p = 0; p < positions.length; p++) {
        var g = ctx.createRadialGradient(
          positions[p][0], positions[p][1], 0,
          positions[p][0], positions[p][1], r);
        g.addColorStop(0, 'rgba(' + col + ',' + alpha + ')');
        g.addColorStop(0.6, 'rgba(' + col + ',' + (alpha * 0.35) + ')');
        g.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(positions[p][0], positions[p][1], r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    var tileCss = Math.round(H);          // square tile at full height
    var layerEl = makeLayer(f, tileCss);
    if (blurPx) layerEl.style.filter = 'blur(' + blurPx + 'px)';
    var url = tile.toDataURL('image/png');
    var n = Math.ceil((tileCss + screenW) / tileCss) + 1;
    for (var ti = -1; ti < n; ti++) {
      var img = document.createElement('img');
      img.src = url;
      img.style.cssText = 'position:absolute;top:0;left:' + (ti * tileCss) +
        'px;width:' + tileCss + 'px;height:' + tileCss + 'px;';
      layerEl.appendChild(img);
    }
    return layerEl;
  }

  function addImg(parent, file, x, y, w, opts) {
    opts = opts || {};
    var img = document.createElement('img');
    img.className = 'gx-photo';
    img.src = 'img/galaxy/' + file;
    img.decoding = 'async';
    img.style.left = x + 'px';
    img.style.top = y + 'px';
    img.style.width = w + 'px';
    var t = '';
    if (opts.flip) t += ' scaleX(-1)';
    if (opts.rot) t += ' rotate(' + opts.rot + 'deg)';
    if (t) img.style.transform = t;
    if (img.complete) img.classList.add('is-ready');
    else img.onload = function () { img.classList.add('is-ready'); };
    parent.appendChild(img);
    return img;
  }

  function enterGalaxy() {
    if (galaxyOn || !stage) return;
    galaxyOn = true;
    nightKind = 'galaxy';

    ToddlAudio.nightChime();

    var rect = stage.getBoundingClientRect();
    pano.dispW = Math.round(rect.width * 4);        // 4 screens = 360°
    pano.dispH = Math.round(rect.height * 2.6);     // tall: look up & down
    pano.extraY = pano.dispH - rect.height;
    pano.pxPerRad = pano.dispW / (Math.PI * 2);
    pano.pxPerRadY = (pano.extraY / 2) / 1.05;      // ±60° of tilt
    pano.layers = [];
    pano.viewW = rect.width;
    pano.viewH = rect.height;
    pano.breathe = true;

    galaxyEl = document.createElement('div');
    galaxyEl.className = 'galaxy';

    var W = pano.dispW, H = pano.dispH;

    // --- The sky is ONE continuous scene (North America Nebula,
    // real astrophotography), mirror-tiled for a seamless 360°.
    // It fills every pixel — no gaps, no collage.
    // Every layer's pan wraps at its period (lx in [0, period)), and
    // the breathing scale can expose a sliver LEFT of lx — so each
    // layer gets one period-correct tile at negative X too, or the
    // whole backdrop visibly pops at the wrap seam. ---
    var sceneW = Math.round(H * (2671 / 2000));
    var sceneLayer = makeLayer(0.85, sceneW * 2);
    var sceneTiles = Math.ceil((sceneW * 2 + rect.width) / sceneW) + 1;
    for (var si = -1; si < sceneTiles; si++) {
      var sImg = addImg(sceneLayer, 'scene.webp', si * sceneW, 0, sceneW,
        { flip: ((si % 2) + 2) % 2 === 1 });
      sImg.style.height = H + 'px';
    }

    // moon + twinkling stars ride the scene — the moon, like the
    // twinkles, needs its period twin so it doesn't pop at the seam
    for (var mi = 0; mi < 2; mi++) {
      var moon = addOverlay(sceneLayer, 'gx-moon',
        sceneW * 0.5 + mi * sceneW * 2, H * 0.22);
      moon.textContent = '\u{1F319}';
    }
    for (var i = 0; i < 30; i++) {
      var tx = Math.random() * sceneW * 2;
      var ty = Math.random() * H;
      makeTwinkle(sceneLayer, tx, ty);
      makeTwinkle(sceneLayer, tx + sceneW * 2, ty);
    }

    // --- The same scene's brightest gas floats in front at its own
    // parallax rate: bigger, translucent, half-a-sky offset so its
    // clouds drift over different parts of the backdrop. Identical
    // material at two depths — cohesive, dimensional. ---
    var glowH = Math.round(H * 1.35);
    var glowW = Math.round(glowH * (1736 / 1300));
    var glowLayer = makeLayer(1.12, glowW * 2);
    var glowTiles = Math.ceil((glowW * 2 + rect.width) / glowW) + 1;
    // The half-tile offset used to leave [0, glowW/2) BARE — a whole
    // screen of missing glow right after every wrap, which read as
    // the sky flicking to a different image. Tile from gi = -2 so the
    // glow covers the seam with margin on both sides.
    for (var gi = -2; gi < glowTiles; gi++) {
      var gImg = addImg(glowLayer, 'sceneglow.webp',
        gi * glowW + glowW * 0.5, Math.round((H - glowH) / 2), glowW,
        { flip: ((gi % 2) + 2) % 2 === 1 });
      gImg.style.height = glowH + 'px';
    }
    // Orion: a single magenta heart hidden in the sky — find it by
    // turning around. One landmark, placed once per wrap.
    var orionH = Math.round(H * 0.52);
    for (var oi = 0; oi < 2; oi++) {
      var oImg = addImg(glowLayer, 'orion.webp',
        glowW * 2 * 0.31 + oi * glowW * 2, H * 0.16, Math.round(orionH * (1098 / 1100)),
        {});
      oImg.style.height = orionH + 'px';
    }

    // --- Dust fields: star motes closer than everything, at three
    // depths; the closest is soft bokeh drifting right by the window ---
    makeDustLayer(1.45, 70, 0.8, 2.2, 0, H, rect.width);
    makeDustLayer(1.7, 50, 1.2, 3.2, 1, H, rect.width);
    makeDustLayer(2.0, 32, 2.2, 5.5, 2.5, H, rect.width);

    for (var li = 0; li < pano.layers.length; li++) {
      galaxyEl.appendChild(pano.layers[li].el);
    }

    // The galaxy sits above the day scenery, below the bubbles.
    stage.insertBefore(galaxyEl, layer);

    // Start the view centered on the Carina vista.
    var motionNow = window.ToddlMotion ? ToddlMotion.get() : { azimuth: 0 };
    pano.azBase = motionNow.azimuth;
    pano.manualAz = 0;
    pano.manualEl = 0;
    pano.targetX = W * 0.125 - rect.width / 2 + W;   // keep positive
    pano.targetY = pano.extraY / 2;
    pano.x = pano.targetX;
    pano.y = pano.targetY;
    pano.lastInputAt = 0;
    pano.sensorLive = false;

    // Every bubble suits up: tiny astronaut helmets for the void.
    for (var bl = 0; bl < bubbles.length; bl++) {
      bubbles[bl].el.classList.add('is-space');
    }

    // The music-box gives way to something vast and slow.
    ToddlAudio.setNightMode(true);

    // A special moment deserves a stretch of night play.
    extendForNight();

    cometTimer = window.setInterval(spawnComet, 6500);
    window.setTimeout(spawnComet, 2200);

    startParallax();
  }

  /* ---------- The North Pole: Christmas's own night ----------
     Popping the Christmas tree bubble swaps the snowy day for a polar
     night: aurora overhead, mountains far off, and Santa's workshop
     glowing in the snow with the elves hard at work (the drawing lives
     in northpole.js). It pans exactly as the galaxy does — turn the
     phone, or drag, and the whole village goes by in parallax. Tap
     the workshop or stables door and an elf pops out to wave. */

  function enterNorthPole() {
    if (galaxyOn || !stage || !window.ToddlNorthPole) return;
    galaxyOn = true;
    nightKind = 'northpole';
    var NP = window.ToddlNorthPole;

    ToddlAudio.sleighBells();

    var rect = stage.getBoundingClientRect();
    var unit = rect.height * NP.SCALE / 100;        // screen px per unit of the drawing
    pano.dispW = Math.round(rect.width * 4);        // 4 screens = 360°
    pano.dispH = Math.round(rect.height * 1.5);     // a little room to look up and down
    pano.extraY = pano.dispH - rect.height;
    pano.pxPerRad = pano.dispW / (Math.PI * 2);
    pano.pxPerRadY = (pano.extraY / 2) / 0.6;       // ±35° of tilt
    pano.layers = [];
    pano.viewW = rect.width;
    pano.viewH = rect.height;
    pano.breathe = false;                           // solid ground doesn't dolly

    galaxyEl = document.createElement('div');
    galaxyEl.className = 'galaxy northpole';

    // Each layer is one drawn tile, laid twice so it wraps cleanly.
    function addTiled(f, units, draw, homeUnits) {
      var tileW = Math.round(units * unit);
      var el = makeLayer(f, tileW);
      for (var k = 0; k < 2; k++) {
        var tile = document.createElement('div');
        tile.className = 'np-tile';
        tile.style.left = (k * tileW) + 'px';
        tile.style.width = (tileW + 1) + 'px';      // a hair of overlap hides the seam
        tile.style.height = pano.dispH + 'px';
        tile.innerHTML = draw(units);
        el.appendChild(tile);
      }
      var L = pano.layers[pano.layers.length - 1];
      // start with this layer's "home" spot in the middle of the screen
      L.phase = (typeof homeUnits === 'number')
        ? homeUnits * unit - rect.width / 2 - pano.dispW * f
        : 0;
      return el;
    }

    addTiled(0.12, 320, NP.sky);
    addTiled(0.3, 280, NP.mountains);
    addTiled(0.5, 250, NP.treeline);
    addTiled(0.8, NP.VILLAGE.width, NP.village, NP.VILLAGE.home + 22);
    addTiled(0.8, NP.VILLAGE.width, NP.villageLife, NP.VILLAGE.home + 22);   // its doors and walking elves
    addTiled(1.15, 290, NP.drifts);

    for (var li = 0; li < pano.layers.length; li++) {
      galaxyEl.appendChild(pano.layers[li].el);
    }
    galaxyEl.appendChild(ToddlTheme.snow(22));

    stage.insertBefore(galaxyEl, layer);
    for (var si = 0; si < pano.layers.length; si++) liftAnimations(pano.layers[si].el);

    var motionNow = window.ToddlMotion ? ToddlMotion.get() : { azimuth: 0 };
    pano.azBase = motionNow.azimuth;
    pano.manualAz = 0;
    pano.manualEl = 0;
    pano.targetX = pano.dispW;
    pano.targetY = pano.extraY / 2;
    pano.x = pano.targetX;
    pano.y = pano.targetY;
    pano.lastInputAt = 0;
    pano.sensorLive = false;

    // A quiet word for the grown-ups, and for the child
    var title = document.createElement('div');
    title.className = 'song-title';
    title.textContent = ToddlLang.t('The North Pole');
    stage.appendChild(title);
    window.setTimeout(function () { remove(title); }, 3200);
    window.setTimeout(function () {
      if (galaxyOn && stage) ToddlAudio.say('north pole');
    }, 1700);

    // Silent Night, slow and soft, for the polar night.
    ToddlAudio.setNightMode(true);

    extendForNight();

    startParallax();
  }

  /* ----- keeping the North Pole's little lives off the big layers -----
     Each North Pole layer is a long SVG strip, several screens wide.
     Anything inside it with a CSS animation (bulbs, smoke, glowing
     windows, elves at work) repaints the strip around it on every
     frame, and a strip repainting while it slides is what flickered.
     So once the scene is in the page, each strip is split in two:
       - a still SVG holding everything that never changes. It is
         drawn once and then only moves, which is free;
       - a sparse "live" SVG on its own compositor layer holding the
         animated pieces plus whatever is drawn over them, so the
         stacking reads exactly as before.
     Nothing is paused; it just repaints a few small spots on a nearly
     empty layer instead of the whole street. */

  var SVG_SHAPES = 'path,rect,circle,ellipse,line,polyline,polygon,text,image,use';
  var SVG_RESOURCES = 'defs,clipPath,mask,pattern,linearGradient,radialGradient,symbol,marker,filter';

  function boxOf(el) {
    var r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  }

  function growBox(a, b) {
    a.l = Math.min(a.l, b.l); a.t = Math.min(a.t, b.t);
    a.r = Math.max(a.r, b.r); a.b = Math.max(a.b, b.b);
  }

  function boxesMeet(a, b) {
    return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  }

  // Topmost animated elements, in document order.
  function animatedRoots(svg) {
    var roots = [];
    var all = svg.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var n = all[i];
      if (window.getComputedStyle(n).animationName === 'none') continue;
      if (roots.length && roots[roots.length - 1].contains(n)) continue;
      roots.push(n);
    }
    return roots;
  }

  // The area each root covers over one full cycle of its animations,
  // seeking through the cycle and back (this doesn't pause anything).
  function sweptBoxes(roots) {
    var boxes = roots.map(boxOf);
    var anims = [];
    roots.forEach(function (r) {
      if (r.getAnimations) anims = anims.concat(r.getAnimations({ subtree: true }));
    });
    var start = anims.map(function (a) { return a.currentTime; });
    var STEPS = 8;
    for (var s = 1; s <= STEPS; s++) {
      anims.forEach(function (a, i) {
        a.currentTime = start[i] + a.effect.getComputedTiming().duration * s / STEPS;
      });
      roots.forEach(function (r, i) { growBox(boxes[i], boxOf(r)); });
    }
    anims.forEach(function (a, i) { a.currentTime = start[i]; });
    return boxes;
  }

  function liftAnimations(layerEl) {
    var tiles = layerEl.children;
    var svg = tiles[0] && tiles[0].querySelector('svg');
    if (!svg) return;
    var roots = animatedRoots(svg);
    if (!roots.length) return;
    var boxes = sweptBoxes(roots);

    // Walk the drawing in paint order. Animated pieces lift, and so
    // does any later shape that overlaps something already lifted.
    var lifted = [];
    var shapes = svg.querySelectorAll(SVG_SHAPES);
    var seen = [];
    for (var i = 0; i < shapes.length; i++) {
      var el = shapes[i];
      if (el.closest(SVG_RESOURCES)) continue;
      var root = null;
      for (var k = 0; k < roots.length; k++) {
        if (roots[k].contains(el)) { root = k; break; }
      }
      if (root !== null) {
        if (seen[root]) continue;
        seen[root] = true;
        roots[root].setAttribute('data-live', '');
        lifted.push(boxes[root]);
        continue;
      }
      var box = boxOf(el);
      for (var j = 0; j < lifted.length; j++) {
        if (boxesMeet(box, lifted[j])) {
          el.setAttribute('data-live', '');
          lifted.push(box);
          break;
        }
      }
    }

    // The live copy keeps only what lifted; the still one keeps the rest.
    var live = svg.cloneNode(true);
    live.classList.add('np-live');
    var drop = live.querySelectorAll(SVG_SHAPES);
    for (var d = 0; d < drop.length; d++) {
      var n = drop[d];
      if (!n.closest('[data-live]') && !n.closest(SVG_RESOURCES)) n.parentNode.removeChild(n);
    }
    var gone = svg.querySelectorAll('[data-live]');
    for (var g = 0; g < gone.length; g++) gone[g].parentNode.removeChild(gone[g]);
    svg.parentNode.appendChild(live);

    // Every tile of a layer is the same drawing.
    for (var t = 1; t < tiles.length; t++) tiles[t].innerHTML = tiles[0].innerHTML;
  }

  function addOverlay(parent, className, x, y) {
    var el = document.createElement('div');
    el.className = className;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    parent.appendChild(el);
    return el;
  }

  function makeTwinkle(parent, x, y) {
    var star = document.createElement('div');
    star.className = 'gx-star';
    var s = 2 + Math.random() * 3;
    star.style.width = s + 'px';
    star.style.height = s + 'px';
    star.style.left = x + 'px';
    star.style.top = y + 'px';
    star.style.setProperty('--tw', (2 + Math.random() * 4) + 's');
    star.style.animationDelay = (-Math.random() * 6) + 's';
    var kind = Math.random();
    if (kind < 0.25) star.classList.add('gx-star-bright');
    else if (kind < 0.5) star.classList.add('gx-star-warm');
    else if (kind < 0.75) star.classList.add('gx-star-cool');
    parent.appendChild(star);
  }

  function spawnComet() {
    if (!galaxyEl) return;
    var comet = document.createElement('div');
    comet.className = 'gx-comet';
    comet.style.left = (30 + Math.random() * 60) + '%';
    comet.style.top = (5 + Math.random() * 35) + '%';
    galaxyEl.appendChild(comet);
    window.setTimeout(function () { remove(comet); }, 1800);
  }

  /* ----- drag to look, and tap ----- */
  /* A finger dragged across the sky turns the view, gyroscope or not:
     the drag is an offset added on top of wherever the phone points.
     A touch that barely moves is a tap instead, which the North Pole
     uses for its doors. Only the first finger down counts. */

  var TAP_SLOP = 12;          // px a finger may wander and still be a tap
  var TAP_MS = 600;

  function panoPointerDown(e) {
    if (pano.dragging) return;
    pano.dragging = true;
    pano.pointerId = e.pointerId;
    pano.dragLastX = pano.downX = e.clientX;
    pano.dragLastY = pano.downY = e.clientY;
    pano.downAt = Date.now();
    pano.moved = false;
    // a bubble popped under this finger takes the tap
    pano.onBubble = !!(e.target.closest && e.target.closest('.bubble'));
  }

  function panoPointerMove(e) {
    if (!pano.dragging || e.pointerId !== pano.pointerId) return;
    if (Math.abs(e.clientX - pano.downX) + Math.abs(e.clientY - pano.downY) > TAP_SLOP) pano.moved = true;
    pano.manualAz += (e.clientX - pano.dragLastX) * -1.4 / pano.pxPerRad;
    pano.manualEl += (e.clientY - pano.dragLastY) * 1.2 / pano.pxPerRadY;
    pano.manualEl = Math.max(-1.05, Math.min(1.05, pano.manualEl));
    pano.dragLastX = e.clientX;
    pano.dragLastY = e.clientY;
    pano.lastInputAt = Date.now();
  }

  function panoPointerUp(e) {
    if (!pano.dragging || e.pointerId !== pano.pointerId) return;
    pano.dragging = false;
    if (e.type === 'pointerup' && !pano.moved && !pano.onBubble &&
        Date.now() - pano.downAt < TAP_MS && nightKind === 'northpole') {
      tapDoor(e.clientX, e.clientY);
    }
  }

  /* ----- North Pole doors: tap one and an elf pops out to wave -----
     The elf is drawn into the door's own group on the sparse "live"
     layer (see liftAnimations), and both the door and the elf move by
     the Web Animations API, so the big still strip never repaints. The
     door's open has no closing keyframe: it eases back into whatever
     its walking-elf beat is doing by then, so that beat never skips. */

  var DOOR_SHOW_MS = 5600;
  var doorElfCount = 0;

  function tapDoor(x, y) {
    var hits = galaxyEl ? galaxyEl.querySelectorAll('.np-door-hit') : [];
    for (var i = 0; i < hits.length; i++) {
      var r = hits[i].getBoundingClientRect();
      // a generous margin round the doorway, for small fingers
      var pad = Math.max(24, r.width * 0.3);
      if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad * 0.5) continue;
      var spot = hits[i].closest('[data-door]');
      var tile = spot.closest('.np-tile');
      var live = tile && tile.querySelector('.np-live [data-door="' + spot.getAttribute('data-door') + '"]');
      if (!live) return;
      // every tap is felt, heard and seen at once, even on an open door
      doorBump(live, x, y);
      openDoor(live);
      return;
    }
  }

  /* The "you did that!" part of a door tap: a knock and a buzz, the
     door squashing down on its step and springing back, and a ring of
     stars flying out from the fingertip. */
  var TAP_STARS = 10;
  var TAP_RING = 110;     // px
  var TAP_STAR_COLORS = ['#ffd98a', '#ffffff', '#ff8a7a', '#9fe0a8'];

  function doorBump(group, x, y) {
    ToddlAudio.knock();
    if (window.ToddlHaptics) ToddlHaptics.impact('MEDIUM');

    var bump = group.querySelector('.np-door-bump');
    if (bump && bump.animate) {
      bump.animate([
        { transform: 'scale(1, 1)' },
        { transform: 'scale(1.16, 0.82)', offset: 0.2 },
        { transform: 'scale(0.92, 1.1)', offset: 0.5 },
        { transform: 'scale(1.03, 0.97)', offset: 0.75 },
        { transform: 'scale(1, 1)' }
      ], { duration: 420, easing: 'ease-out' });
    }

    var rect = stage.getBoundingClientRect();
    var lx = x - rect.left, ly = y - rect.top;
    var ring = document.createElement('div');
    ring.className = 'pop-ring';
    ring.style.width = ring.style.height = TAP_RING + 'px';
    ring.style.left = (lx - TAP_RING / 2) + 'px';
    ring.style.top = (ly - TAP_RING / 2) + 'px';
    layer.appendChild(ring);
    window.setTimeout(function () { remove(ring); }, 950);

    for (var i = 0; i < TAP_STARS; i++) {
      var a = (i + Math.random() * 0.5) / TAP_STARS * Math.PI * 2;
      var dist = 60 + Math.random() * 40;
      var st = document.createElement('div');
      st.className = 'tap-star';
      st.style.left = lx + 'px';
      st.style.top = ly + 'px';
      st.style.background = TAP_STAR_COLORS[i % TAP_STAR_COLORS.length];
      st.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px');
      st.style.setProperty('--dy', (Math.sin(a) * dist).toFixed(1) + 'px');
      layer.appendChild(st);
      window.setTimeout(remove.bind(null, st), 800);
    }
  }

  function openDoor(group) {
    var door = group.querySelector('.np-door');
    if (!door || group.hasAttribute('data-busy') || !door.animate) return;
    group.setAttribute('data-busy', '');
    var NP = window.ToddlNorthPole;
    var T = DOOR_SHOW_MS;
    function at(ms) { return ms / T; }

    door.animate([
      { transform: NP.DOOR_OPEN, offset: at(450) },
      { transform: NP.DOOR_OPEN, offset: at(5000) }
    ], { duration: T, easing: 'ease-in-out' });

    var holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    holder.innerHTML = '<g opacity="0">' + NP.doorElf(doorElfCount++) + '</g>';
    var elfEl = holder.firstChild;
    group.appendChild(elfEl);
    var anim = elfEl.animate([
      { opacity: 0, transform: 'translate(0px,0px)', offset: 0 },
      { opacity: 0, transform: 'translate(0px,0px)', offset: at(300) },
      { opacity: 1, transform: 'translate(0px,0px)', offset: at(800) },
      { opacity: 1, transform: 'translate(0px,7px)', offset: at(1600) },
      { opacity: 1, transform: 'translate(0px,7px)', offset: at(4200) },
      { opacity: 1, transform: 'translate(0px,0px)', offset: at(4900) },
      { opacity: 0, transform: 'translate(0px,0px)', offset: 1 }
    ], { duration: T, easing: 'ease-in-out' });
    window.setTimeout(function () {
      if (galaxyOn) ToddlAudio.say('elf', { interrupt: true });
    }, 1000);
    anim.onfinish = function () {
      remove(elfEl);
      group.removeAttribute('data-busy');
    };
  }

  function startParallax() {
    // Ask again from this gesture in case the first request was missed.
    if (window.ToddlMotion) ToddlMotion.request();
    stage.addEventListener('pointerdown', panoPointerDown);
    stage.addEventListener('pointermove', panoPointerMove);
    stage.addEventListener('pointerup', panoPointerUp);
    stage.addEventListener('pointercancel', panoPointerUp);
  }

  function stopParallax() {
    if (stage) {
      stage.removeEventListener('pointerdown', panoPointerDown);
      stage.removeEventListener('pointermove', panoPointerMove);
      stage.removeEventListener('pointerup', panoPointerUp);
      stage.removeEventListener('pointercancel', panoPointerUp);
    }
    pano.layers = [];
    pano.midLayer = null;
    pano.dragging = false;
  }

  // Called every frame while the galaxy is up.
  function renderPano(t, dt) {
    if (!pano.layers.length) return;

    var az, el;
    var m = window.ToddlMotion ? ToddlMotion.get() : { active: false };
    if (m.active) {
      // The phone is the window: turn it, the sky answers. A drag
      // nudges the view on top of that.
      pano.sensorLive = true;
      az = m.azimuth - pano.azBase + pano.manualAz;
      el = Math.max(-1.05, Math.min(1.05, m.elevation + pano.manualEl));
    } else {
      // No gyroscope: finger-look, and a slow self-turn when idle.
      if (!pano.dragging && Date.now() - pano.lastInputAt > 4000) {
        pano.manualAz += dt * (Math.PI * 2) / 240;
      }
      az = pano.manualAz;
      el = pano.manualEl;
    }

    // Home vista center minus half a screen lands at 0; keep positive
    // with a +dispW bias, then add the live view angle.
    pano.targetX = pano.dispW + az * pano.pxPerRad;
    pano.targetY = Math.max(0, Math.min(pano.extraY,
      pano.extraY / 2 - el * pano.pxPerRadY));

    pano.x += (pano.targetX - pano.x) * 0.09;
    pano.y += (pano.targetY - pano.y) * 0.09;

    // Per-layer parallax: each depth pans at its own rate; every
    // layer's content repeats with period dispW, so wrap per layer.
    // Slow travel: each depth breathes in and out on a 46-second
    // cycle, near layers more than far — a gentle dolly through the
    // dust rather than a picture on a wall.
    var travel = pano.breathe === false ? 0 : Math.sin(t * 0.000137);
    var vw = pano.viewW;                     // one screen width
    for (var i = 0; i < pano.layers.length; i++) {
      var L = pano.layers[i];
      var period = L.period || pano.dispW;
      var lx = (pano.x * L.f + (L.phase || 0)) % period;
      if (lx < 0) lx += period;
      var ly = pano.y * L.f + (pano.extraY * (1 - L.f)) / 2;
      var s = 1 + travel * 0.05 * Math.max(0, L.f - 0.6);
      // Whole device pixels: a layer parked between pixels resamples its
      // fine lines (planks, sign lettering) and they shimmer as it creeps.
      var tf = 'translate3d(' + (-snapPx(lx)) + 'px,' + (-snapPx(ly)) + 'px,0)';
      if (s !== 1) {
        L.el.style.transformOrigin =
          (lx + vw / 2) + 'px ' + (ly + pano.viewH / 2) + 'px';
        tf += ' scale(' + s + ')';
      }
      if (tf !== L.tf) { L.el.style.transform = tf; L.tf = tf; }
    }
  }

  function snapPx(v) {
    var dpr = window.devicePixelRatio || 1;
    return Math.round(v * dpr) / dpr;
  }

  function tick(t) {
    if (!lastTime) lastTime = t;
    var dt = Math.min((t - lastTime) / 1000, 0.1);
    lastTime = t;

    for (var i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i];
      b.y -= b.speed * dt;
      if (b.y < -b.size * 1.5) {
        // Drifted off the top unpopped — quietly recycle it.
        remove(b.el);
        bubbles.splice(i, 1);
      } else {
        render(b, t);
      }
    }
    if (galaxyOn) renderPano(t, dt);
    rafId = window.requestAnimationFrame(tick);
  }

  function start(stageEl) {
    stage = stageEl;
    stage.innerHTML = '';
    ToddlScenery.build(stage, {
      sun: { x: '80%', y: '14%', size: '30vmin',
             color: 'rgba(250, 246, 239, 0.95)', halo: 'rgba(236, 217, 160, 0.30)' },
      clouds: 3,
      cloudTint: 0.65,
      shimmer: true
    });
    layer = document.createElement('div');
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    stage.appendChild(layer);

    bubbles = [];
    themeBag = [];           // the theme may have changed since last time
    lastTime = 0;
    popCount = 0;
    if (christmas()) {
      ToddlAudio.warm(XMAS_THEMES.map(function (t) { return t.word; }).concat(['north pole']));
    } else {
      if (birthday()) ToddlAudio.warm(BDAY_THEMES.map(function (t) { return t.word; }));
      ['scene.webp', 'sceneglow.webp', 'orion.webp'].forEach(function (name) {
        new Image().src = 'img/galaxy/' + name;
      });
    }
    spawnBubble(0.12);
    spawnBubble(0.32);
    spawnBubble(0.52);
    spawnBubble(0.72);
    spawnBubble(0.92);
    spawnTimer = window.setInterval(function () { spawnBubble(); }, SPAWN_EVERY_MS);
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    if (spawnTimer) { window.clearInterval(spawnTimer); spawnTimer = null; }
    if (flowTimer) { window.clearTimeout(flowTimer); flowTimer = null; }
    if (cometTimer) { window.clearInterval(cometTimer); cometTimer = null; }
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = null; }
    ToddlAudio.setNightMode(false);
    stopParallax();
    if (stage) stage.innerHTML = '';
    bubbles = [];
    stage = null;
    layer = null;
    galaxyEl = null;
    galaxyOn = false;
  }

  window.ToddlBubbles = { start: start, stop: stop };
})();
