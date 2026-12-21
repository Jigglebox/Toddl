/* ============================================================
   Scenery — layered, slowly-moving backdrops shared by the
   games. Everything drifts on multi-minute timescales: alive
   enough to feel like a place, never busy enough to distract
   from the child's own actions.
   ============================================================ */

(function () {
  'use strict';

  function el(tag, className, styles) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (styles) {
      for (var key in styles) node.style[key] = styles[key];
    }
    return node;
  }

  function makeCloudSvg(opacity) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 200 90');
    var blobs = [
      [60, 58, 42, 26], [105, 46, 40, 28], [148, 60, 38, 22], [95, 66, 60, 20]
    ];
    for (var i = 0; i < blobs.length; i++) {
      var e = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      e.setAttribute('cx', blobs[i][0]);
      e.setAttribute('cy', blobs[i][1]);
      e.setAttribute('rx', blobs[i][2]);
      e.setAttribute('ry', blobs[i][3]);
      e.setAttribute('opacity', opacity);
      svg.appendChild(e);
    }
    return svg;
  }

  function makeHillsSvg(front, back) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 26');
    svg.setAttribute('preserveAspectRatio', 'none');

    var far = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    far.setAttribute('d', 'M0 26 L0 12 Q22 2 46 10 Q72 18 100 8 L100 26 Z');
    far.setAttribute('fill', back);
    svg.appendChild(far);

    var near = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    near.setAttribute('d', 'M0 26 L0 19 Q30 10 58 17 Q82 22 100 16 L100 26 Z');
    near.setAttribute('fill', front);
    svg.appendChild(near);

    return svg;
  }

  /* opts: {
       sun: {x: '78%', y: '12%', size: '26vmin', color: 'rgba(...)'},
       clouds: n,
       cloudTint: 0.5..0.9         (opacity of cloud white)
       hills: {front: '#..', back: '#..', height: '18%'},
       shimmer: true
     } */
  /* With the Christmas theme on, every backdrop turns to winter: a
     pale sun, snow-covered hills, a few little lit trees at the
     edges, falling snow, and a string of lights across the top.
     opts.xmas tunes it per game:
       { hills: false }        no snowy ground (the piano's keys are there)
       { trees: [[x%, vmin, lift%], ...] }   where the trees stand
       { lights: false }       no string of lights */
  function winterize(opts) {
    var x = opts.xmas || {};
    var o = {};
    for (var k in opts) o[k] = opts[k];
    if (o.sun) {
      o.sun = { x: o.sun.x, y: o.sun.y, size: o.sun.size,
                color: 'rgba(255, 255, 255, 0.95)', halo: 'rgba(222, 232, 246, 0.5)' };
    }
    o.cloudTint = 0.9;
    if (x.hills !== false) {
      o.hills = { front: 'rgba(255, 255, 255, 0.98)', back: 'rgba(222, 231, 242, 0.95)',
                  height: Math.max(18, parseFloat((opts.hills && opts.hills.height) || 0)) + '%' };
    } else {
      o.hills = null;
    }
    o.shimmer = false;
    return o;
  }

  function dressChristmas(scene, stage, opts, hillHeight) {
    var x = opts.xmas || {};
    var T = window.ToddlTheme;
    var rect = stage.getBoundingClientRect();
    var W = rect.width || window.innerWidth;
    var H = rect.height || window.innerHeight;
    var vmin = Math.min(W, H) / 100;

    if (x.hills !== false) {
      var trees = x.trees || [[5, 17, 0.5], [94, 21, 0.42], [84, 12, 0.72]];
      var hh = parseFloat(hillHeight) || 15;
      for (var i = 0; i < trees.length; i++) {
        var t = T.tree(Math.round(trees[i][1] * vmin));
        t.style.left = trees[i][0] + '%';
        t.style.bottom = (hh * trees[i][2]) + '%';
        scene.appendChild(t);
      }
    }
    scene.appendChild(T.snow(x.snow || 12));
    if (x.lights !== false) scene.appendChild(T.garland(W));
  }

  // The Birthday theme keeps each game's own sky and adds a string of
  // party flags across the top and a little confetti drifting down.
  function dressBirthday(scene, stage) {
    var T = window.ToddlTheme;
    var W = stage.getBoundingClientRect().width || window.innerWidth;
    scene.appendChild(T.confetti(10));
    scene.appendChild(T.bunting(W));
  }

  function build(stage, opts) {
    opts = opts || {};
    var christmas = !!(window.ToddlTheme && ToddlTheme.isChristmas());
    var asked = opts;
    if (christmas) opts = winterize(opts);
    var scene = el('div', christmas ? 'scene scene-xmas' : 'scene');

    if (opts.sun) {
      var s = opts.sun;
      scene.appendChild(el('div', 'scene-sun', {
        left: s.x, top: s.y,
        width: s.size, height: s.size,
        marginLeft: 'calc(' + s.size + ' / -2)',
        marginTop: 'calc(' + s.size + ' / -2)',
        background: 'radial-gradient(circle, ' + (s.color || 'rgba(236,217,160,0.9)') +
          ' 0%, ' + (s.halo || 'rgba(236,217,160,0.35)') + ' 45%, transparent 72%)'
      }));
    }

    var cloudCount = opts.clouds || 0;
    for (var i = 0; i < cloudCount; i++) {
      var width = 24 + Math.random() * 16;                  // vw
      var duration = 150 + Math.random() * 120;             // very slow: 2.5–4.5 min
      var cloud = el('div', 'scene-cloud', {
        top: (4 + Math.random() * 26) + '%',
        left: '0',
        width: width + 'vw',
        opacity: 0.6 + Math.random() * 0.3,
        animationDuration: duration + 's',
        animationDelay: (-Math.random() * duration) + 's'   // start mid-sky
      });
      cloud.appendChild(makeCloudSvg(opts.cloudTint || 0.7));
      scene.appendChild(cloud);
    }

    if (opts.hills) {
      var hills = el('div', 'scene-hills', { height: opts.hills.height || '18%' });
      hills.appendChild(makeHillsSvg(opts.hills.front, opts.hills.back));
      scene.appendChild(hills);
    }

    if (opts.shimmer) scene.appendChild(el('div', 'scene-shimmer'));

    if (christmas) dressChristmas(scene, stage, asked, opts.hills && opts.hills.height);
    else if (window.ToddlTheme && ToddlTheme.birthdayActive()) dressBirthday(scene, stage);

    stage.appendChild(scene);
    return scene;
  }

  window.ToddlScenery = { build: build };
})();
