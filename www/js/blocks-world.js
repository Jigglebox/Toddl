/* ============================================================
   Blocks — the 3D world (loaded on demand by blocks.js).

   A soft rug in a calm room. Shape buttons on the left drop a
   block in; dragging empty space turns the camera around the
   pile; dragging a block lifts it and carries it, riding up
   onto whatever is under the finger so a 2D touch can stack.

   The blocks are wooden ABC blocks, and magnetic:
     - while a block is carried, a pulsing patch the size of its own
       face shows exactly where it will cling, and a ghost shows
       where it will land; point at the side of a block and it
       sticks there, even in mid-air
     - let go and it pulls in flush and aligned, then welds to
       the blocks it touches
     - a block in the hand is a ghost to the rest: it can never
       shove or topple a tower
     - grab a welded block with a firm, fast drag and the whole
       tower comes along; pull it slowly and it stretches like
       jelly, with a soft stretching sound, until it POPs free and wobbles back

   Gravity is gentler than real life so everything moves slowly
   enough for a toddler to follow (DESIGN.md: slow, trackable
   motion; no fail states — a fallen tower is just more blocks).
   ============================================================ */

import * as T from '../vendor/toddl-3d.js';

const C = T.CANNON;

/* ---------- Tuning ---------- */

const GRAVITY = 7;            // ~70% of real, in block units
const MAX_BLOCKS = 40;        // keeps phones smooth; oldest fades out
const HOVER = 0.35;           // carried blocks float this far up
const SNAP_REACH = 1.0;       // how far a face reaches for a magnet
const ALIGN_REACH = 0.5;      // centre/edge alignment pull
const MAGNET_FORCE = 300;     // weld strength (a block weighs ~7)
const WELD_SLIP = 0.3;        // welds break once they're pulled this far apart
const FIRM_SPEED = 240;       // finger speed (CSS px/sec) that counts as a firm tug: the tower comes along
const POP_STRETCH = 1.3;      // a slow pull stretches the block this far, then it pops free
const PLAY_RADIUS = 11;       // carried blocks stay on the rug
const HALF_PI = Math.PI / 2;

// Paint colors for the wooden blocks: the app's pastels, a shade deeper
// so they read as paint on wood.
const PALETTE = ['#7f9db8', '#8fa97b', '#cf8d84', '#d6b458', '#a08fb8', '#d99a5b'];
// The Christmas theme repaints the same wooden blocks in reds, greens
// and gold, stands them on a red rug in the snow, and swaps every
// other letter for a little picture.
const XMAS_PALETTE = ['#c2554d', '#4e8f62', '#d6a93a', '#a9403d', '#3f8072', '#c9872f'];
const XMAS_MARKS = [':star', ':tree', ':flake', ':gift'];
// The Birthday theme paints them in party colors, every other letter
// a little party picture, on a pink rug ringed with balloons.
const BDAY_PALETTE = ['#d9837a', '#6f9bc6', '#d9b04a', '#9a7fc0', '#6fa463', '#e08a4c'];
const BDAY_MARKS = [':balloon', ':cake', ':star', ':gift'];
const LOOKS = {
  plain: { palette: PALETTE, sky: '#faf6ef', floor: '#f1e9db', rug: '#e7ecdc',
    icons: { cube: ['#a8bfd4', '#7f9db8'], brick: ['#e6b8b0', '#cf9188'],
      cylinder: ['#b7c9a8', '#93aa81'], roof: ['#ecd9a0', '#d4b96a'] } },
  xmas: { palette: XMAS_PALETTE, sky: '#dde9f4', floor: '#f8fbfe', rug: '#c9655d',
    icons: { cube: ['#e3a59e', '#c2554d'], brick: ['#a9cdb0', '#4e8f62'],
      cylinder: ['#f6efe0', '#c2554d'], roof: ['#a9cdb0', '#4e8f62'] } },
  party: { palette: BDAY_PALETTE, sky: '#fbf3ee', floor: '#f6eee4', rug: '#ecc3cc',
    icons: { cube: ['#f2c4c0', '#d9837a'], brick: ['#b9cfe6', '#6f9bc6'],
      cylinder: ['#f6efe0', '#9a7fc0'], roof: ['#f3dc9c', '#d9b04a'] } }
};
let look = LOOKS.plain;
const WOOD = '#ead3a8';
const WOOD_GRAIN = '#c9a875';

// ext = half extents (x, y, z) in the block's own frame.
const SHAPES = {
  // anyWay: every face is flat, so it has magnets however it lies
  cube:     { name: 'square',    ext: [0.5, 0.5, 0.5], flatTop: true, anyWay: true },
  brick:    { name: 'rectangle', ext: [1.0, 0.5, 0.5], flatTop: true, anyWay: true },
  cylinder: { name: 'circle',    ext: [0.5, 0.5, 0.5], flatTop: true },
  roof:     { name: 'triangle',  ext: [0.5, 0.25, 0.5], flatTop: false }
};
const SHAPE_ORDER = ['cube', 'brick', 'cylinder', 'roof'];

/* ---------- Shared, built once ---------- */

let renderer = null;
let scene, camera, sun, geometries, ghostMat, ghostEdgeMat, glowMesh;
let floor, rug, winter = null;   // winter: the snowy trees, built on first use

function makeRoofGeometry() {
  const s = new T.Shape(ROOF_PROFILE.map(([x, y]) => new T.Vector2(x, y)));
  const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
}

// The roof's end is a 45-45-90 triangle: a 1-wide base with the right angle
// at the top, so it stands half a block tall.
const ROOF_PROFILE = [[-0.5, -0.25], [0.5, -0.25], [0, 0.25]];

function makeRoofShape() {
  const v = [-0.5, 0.5].flatMap((z) => ROOF_PROFILE.map(([x, y]) => [x, y, z]));
  return new C.ConvexPolyhedron({
    vertices: v.map((p) => new C.Vec3(p[0], p[1], p[2])),
    faces: [[0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [0, 3, 5, 2], [1, 2, 5, 4]]
  });
}

function physicsShape(kind) {
  switch (kind) {
    case 'brick': return new C.Box(new C.Vec3(1, 0.5, 0.5));
    case 'cylinder': return new C.Cylinder(0.5, 0.5, 1, 16);
    case 'roof': return makeRoofShape();
    default: return new C.Box(new C.Vec3(0.5, 0.5, 0.5));
  }
}

/* ---------- Wooden ABC-block look ----------
   Everything is painted onto small canvases once and cached, so the
   look costs no downloads and very little memory. */

const textureCache = {};

function woodCanvas(w, h, seed) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = WOOD;
  g.fillRect(0, 0, w, h);
  // grain: long, slightly wavy lines of uneven weight
  let r = seed * 9301 + 49297;
  const rnd = () => { r = (r * 233280 + 12345) % 2147483647; return (r % 10000) / 10000; };
  for (let i = 0; i < h / 3; i++) {
    const y0 = rnd() * h, amp = 1 + rnd() * 3, ph = rnd() * 6, wl = 0.5 + rnd();
    g.strokeStyle = WOOD_GRAIN;
    g.globalAlpha = 0.12 + rnd() * 0.3;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = y0 + Math.sin(ph + (x / w) * Math.PI * 2 * wl) * amp;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  return cv;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Paint that looks pressed into the wood: a dark lip below-right,
// a light lip above-left, then the color.
function embossed(g, color, draw) {
  g.save(); g.translate(1.6, 1.6); g.globalAlpha = 0.28; draw('#5b4630'); g.restore();
  g.save(); g.translate(-1.4, -1.4); g.globalAlpha = 0.55; draw('#fff6e0'); g.restore();
  draw(color);
}

// The Christmas pictures, drawn as simple filled shapes about `s`
// across, centred on (cx, cy).
const MARKS = {
  star(g, cx, cy, s) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 ? 0.22 : 0.5) * s, a = -HALF_PI + i * Math.PI / 5;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  },
  tree(g, cx, cy, s) {
    [[-0.5, -0.1, 0.24], [-0.26, 0.16, 0.34], [0, 0.4, 0.44]].forEach(([top, bottom, half]) => {
      g.beginPath();
      g.moveTo(cx, cy + top * s);
      g.lineTo(cx + half * s, cy + bottom * s);
      g.lineTo(cx - half * s, cy + bottom * s);
      g.closePath(); g.fill();
    });
    g.fillRect(cx - 0.07 * s, cy + 0.4 * s, 0.14 * s, 0.1 * s);
  },
  flake(g, cx, cy, s) {
    g.lineWidth = s * 0.09; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, c = Math.cos(a), n = Math.sin(a);
      g.moveTo(cx, cy); g.lineTo(cx + c * s * 0.48, cy + n * s * 0.48);
      [-1, 1].forEach((side) => {
        const b = a + side * 0.7;
        g.moveTo(cx + c * s * 0.3, cy + n * s * 0.3);
        g.lineTo(cx + c * s * 0.3 + Math.cos(b) * s * 0.14, cy + n * s * 0.3 + Math.sin(b) * s * 0.14);
      });
    }
    g.stroke();
  },
  balloon(g, cx, cy, s) {
    g.beginPath();
    g.ellipse(cx, cy - 0.1 * s, 0.3 * s, 0.36 * s, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(cx, cy + 0.22 * s); g.lineTo(cx + 0.08 * s, cy + 0.32 * s); g.lineTo(cx - 0.08 * s, cy + 0.32 * s);
    g.closePath(); g.fill();
    g.lineWidth = s * 0.05; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, cy + 0.32 * s);
    g.quadraticCurveTo(cx + 0.12 * s, cy + 0.42 * s, cx, cy + 0.52 * s);
    g.stroke();
  },
  cake(g, cx, cy, s) {
    // two tiers and a candle with its flame
    g.fillRect(cx - 0.42 * s, cy + 0.08 * s, 0.84 * s, 0.36 * s);
    g.fillRect(cx - 0.28 * s, cy - 0.2 * s, 0.56 * s, 0.24 * s);
    g.fillRect(cx - 0.04 * s, cy - 0.42 * s, 0.08 * s, 0.18 * s);
    g.beginPath();
    g.ellipse(cx, cy - 0.5 * s, 0.06 * s, 0.09 * s, 0, 0, Math.PI * 2);
    g.fill();
  },
  gift(g, cx, cy, s) {
    // a box with gaps where the ribbon runs, and a bow on top
    const h = 0.4 * s, gap = 0.06 * s;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
      g.fillRect(cx + (sx < 0 ? -h : gap), cy + 0.08 * s + (sy < 0 ? -h + gap : gap), h - gap, h - 2 * gap);
    });
    [-1, 1].forEach((sx) => {
      g.beginPath();
      g.ellipse(cx + sx * 0.14 * s, cy - 0.4 * s, 0.14 * s, 0.09 * s, sx * 0.5, 0, Math.PI * 2);
      g.fill();
    });
  }
};

// One face of a block: wood, a painted frame, and (optionally) a mark:
// a letter, or ':name' for one of the pictures above.
function faceTexture(w, h, color, letter, frame) {
  const key = [w, h, color, letter, frame].join('|');
  if (textureCache[key]) return textureCache[key];
  const cv = woodCanvas(w, h, key.length + (letter ? letter.charCodeAt(0) : 7));
  const g = cv.getContext('2d');
  const m = h * 0.1, lw = h * 0.07;
  if (frame === 'frame') {
    embossed(g, color, (c) => {
      g.strokeStyle = c; g.lineWidth = lw;
      roundRect(g, m, m, w - 2 * m, h - 2 * m, h * 0.1); g.stroke();
    });
  } else if (frame === 'bands') {
    embossed(g, color, (c) => {
      g.fillStyle = c;
      g.fillRect(0, h * 0.12, w, lw * 1.3);
      g.fillRect(0, h * 0.88 - lw * 1.3, w, lw * 1.3);
    });
  } else if (frame === 'candy') {
    // candy-cane stripes that meet up around the cylinder
    const p = w / 8;
    embossed(g, color, (c) => {
      g.fillStyle = c;
      for (let i = -2; i < 8; i++) {
        g.beginPath();
        g.moveTo(i * p, 0); g.lineTo(i * p + p / 2, 0);
        g.lineTo(i * p + p * 1.5, h); g.lineTo(i * p + p, h);
        g.closePath(); g.fill();
      }
    });
  } else if (frame === 'ring') {
    embossed(g, color, (c) => {
      g.strokeStyle = c; g.lineWidth = lw * 1.2;
      g.beginPath(); g.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2); g.stroke();
    });
  }
  if (letter && letter[0] === ':') {
    embossed(g, color, (c) => {
      g.fillStyle = g.strokeStyle = c;
      MARKS[letter.slice(1)](g, w / 2, h / 2, h * 0.52);
    });
  } else if (letter) {
    g.font = '800 ' + Math.round(h * 0.56) + 'px "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    embossed(g, color, (c) => { g.fillStyle = c; g.fillText(letter, w / 2, h * 0.53); });
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache[key] = tex;
  return tex;
}

function wood(map, tint) {
  return new T.MeshLambertMaterial({ map, color: tint || '#ffffff' });
}

// A hex color mixed `k` of the way to white.
function lighten(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * k);
  return 'rgb(' + [mix(n >> 16), mix((n >> 8) & 255), mix(n & 255)].join(',') + ')';
}

let letterIndex = 0;

// The materials for a new block of `kind`, painted in `color`.
function blockMaterials(kind, color) {
  if (kind === 'cylinder') {
    const cap = wood(faceTexture(128, 128, color, '', 'ring'));
    return [wood(faceTexture(256, 128, color, '', look === LOOKS.plain ? 'bands' : 'candy')), cap, cap];
  }
  if (kind === 'roof') {
    // a painted roof: the grain shows through the color
    const map = faceTexture(128, 128, color, '', 'plain');
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return wood(map, lighten(color, 0.45));
  }
  const n = letterIndex++;
  const marks = look === LOOKS.xmas ? XMAS_MARKS : look === LOOKS.party ? BDAY_MARKS : null;
  const letter = marks && n % 2
    ? marks[((n - 1) / 2) % marks.length]
    : String.fromCharCode(65 + (marks ? n / 2 : n) % 26);
  if (kind === 'brick') {
    const end = wood(faceTexture(128, 128, color, '', 'frame'));
    const long = wood(faceTexture(256, 128, color, letter, 'frame'));
    return [end, end, long, long, long, long];
  }
  return wood(faceTexture(128, 128, color, letter, 'frame'));
}

function eachMaterial(block, fn) {
  const m = block.mesh.material;
  if (Array.isArray(m)) m.forEach(fn); else fn(m);
}

function setGlow(block, r, g, b) {
  eachMaterial(block, (m) => m.emissive.setRGB(r, g, b));
}

function buildShared() {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.domElement.className = 'blocks-canvas';

  scene = new T.Scene();
  scene.background = new T.Color('#faf6ef');
  scene.fog = new T.Fog('#faf6ef', 30, 70);

  camera = new T.PerspectiveCamera(40, 1, 0.1, 200);

  scene.add(new T.HemisphereLight('#fffaf0', '#cbbfa8', 1.5));
  sun = new T.DirectionalLight('#fff6e8', 2.0);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 50;
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);

  floor = new T.Mesh(new T.CircleGeometry(80, 48),
    new T.MeshLambertMaterial({ color: '#f1e9db' }));
  floor.rotation.x = -HALF_PI;
  floor.receiveShadow = true;
  scene.add(floor);

  rug = new T.Mesh(new T.CircleGeometry(PLAY_RADIUS + 1, 64),
    new T.MeshLambertMaterial({ color: '#e7ecdc' }));
  rug.rotation.x = -HALF_PI;
  rug.position.y = 0.005;
  rug.receiveShadow = true;
  scene.add(rug);

  geometries = {
    cube: new T.RoundedBoxGeometry(1, 1, 1, 3, 0.07),
    brick: new T.RoundedBoxGeometry(2, 1, 1, 3, 0.07),
    cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 32),
    roof: makeRoofGeometry()
  };
  geometries.edges = {};
  SHAPE_ORDER.forEach((k) => {
    geometries.edges[k] = new T.EdgesGeometry(geometries[k], 30);
  });

  // Where a carried block will land: a pale ghost with glowing edges…
  ghostMat = new T.MeshBasicMaterial({ color: '#fff8e6', transparent: true,
    opacity: 0.35, depthWrite: false });
  ghostEdgeMat = new T.LineBasicMaterial({ color: '#e8a93a', transparent: true,
    opacity: 0.95, depthTest: false });

  // …and exactly where it will touch: a pulsing patch the size of the
  // carried block's own face, drawn on the block it will cling to.
  // It shows through anything in front, so it is never hidden.
  const plane = new T.PlaneGeometry(1, 1);
  const patchMat = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true,
    opacity, depthTest: false, depthWrite: false, side: T.DoubleSide });
  glowMesh = new T.Mesh(plane, patchMat('#f2a81d', 0.9));
  glowMesh.renderOrder = 10;
  const inner = new T.Mesh(plane, patchMat('#fff1b8', 0.85));
  inner.scale.set(0.8, 0.8, 1);
  inner.renderOrder = 11;
  glowMesh.add(inner);
  glowMesh.visible = false;
  scene.add(glowMesh);
}

/* ---------- Themes ---------- */

// A ring of little fir trees around the rug, out of the blocks' reach,
// each strung with lights and wearing a Santa hat. Plain cones: no
// physics, no shadows. The bulbs share one unlit material per colour,
// which twinkleWinter() breathes brighter and dimmer.
const HAT_PAINT = { red: '#d4635a', green: '#7fa878' };   // the theme's hat colours
let bulbMats = [];
function twinkleWinter(now) {
  bulbMats.forEach((m, i) => {
    m.color.set(m.userData.base).multiplyScalar(0.72 + 0.28 * Math.sin(now / 520 + i * 1.7));
  });
}

function buildWinter() {
  const group = new T.Mesh();
  const mat = (color) => new T.MeshLambertMaterial({ color });
  const fir = mat('#5d9469'), snowy = mat('#fdf8ee'), trunk = mat('#9a7b5c');
  const theme = window.ToddlTheme;
  const hats = { red: mat(HAT_PAINT.red), green: mat(HAT_PAINT.green) };
  bulbMats = theme.BULBS.map((base) => {
    const m = new T.MeshBasicMaterial({ color: base });
    m.userData.base = base;
    return m;
  });
  const cone = new T.CylinderGeometry(0, 1, 1, 14), post = new T.CylinderGeometry(0.16, 0.2, 1, 8);
  const add = (geo, m, x, y, z, sx, sy) => {
    const mesh = new T.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sx);
    group.add(mesh);
    return mesh;
  };
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.3, r = PLAY_RADIUS + 4 + (i % 3) * 2.2, k = 0.8 + (i % 4) * 0.22;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    add(post, trunk, x, 0.4 * k, z, k, 0.8 * k);
    [[1.5, 1.6, 2.0], [2.5, 1.25, 1.8], [3.4, 0.9, 1.5]].forEach(([y, w, h], tier) => {
      add(cone, fir, x, y * k, z, w * k, h * k);
      // a ring of bulbs sitting on the cone, three quarters of the way down
      const n = 7 - tier, ring = w * 0.78, by = y + h * (0.5 - 0.75);
      for (let j = 0; j < n; j++) {
        const b = (j / n) * Math.PI * 2 + tier * 0.9 + i;
        add(geometries.cylinder, bulbMats[(j + tier + i) % bulbMats.length],
          x + Math.cos(b) * ring * k, by * k, z + Math.sin(b) * ring * k, 0.2 * k, 0.2 * k);
      }
    });
    // the hat: a white brim, a red cone leaning over, a bobble on its tip
    const hat = hats[theme.nextHatColor()], lean = 0.45, hh = 1.5 * k;
    add(geometries.cylinder, snowy, x, 4.0 * k, z, 1.3 * k, 0.3 * k);
    const top = add(cone, hat, x + Math.sin(lean) * hh / 2, 4.1 * k + Math.cos(lean) * hh / 2, z, 0.56 * k, hh);
    top.rotation.z = -lean;
    add(geometries.cylinder, snowy, x + Math.sin(lean) * hh, 4.1 * k + Math.cos(lean) * hh, z, 0.44 * k, 0.4 * k);
  }
  return group;
}

// Party balloons around the rug, out of the blocks' reach, each on a
// string down to a little weight, bobbing gently (bobParty()).
let party = null;
function buildParty() {
  const group = new T.Mesh();
  // (the 3D bundle carries no sphere: a fully rounded box is one)
  const ball = new T.RoundedBoxGeometry(2, 2, 2, 6, 1), cord = new T.CylinderGeometry(0.025, 0.025, 1, 5);
  const stringMat = new T.MeshLambertMaterial({ color: '#a69a8c' });
  const weight = new T.MeshLambertMaterial({ color: '#d9b04a' });
  // just past the rug's edge, so they float up into view from any side
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + 0.2, r = PLAY_RADIUS + 1.6 + (i % 2) * 1.4, k = 0.8 + (i % 4) * 0.12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = (1.8 + (i % 3) * 0.7) * k;
    const one = new T.Mesh();
    one.position.set(x, 0, z);
    const paint = BDAY_PALETTE[i % BDAY_PALETTE.length];
    const shell = new T.MeshLambertMaterial({ color: paint });
    shell.emissive.set(paint).multiplyScalar(0.35);    // a glossy party glow, not a shadowed lump
    const skin = new T.Mesh(ball, shell);
    skin.scale.set(0.9 * k, 1.08 * k, 0.9 * k);
    skin.position.y = h + 1.08 * k;
    const line = new T.Mesh(cord, stringMat);
    line.scale.y = h;
    line.position.y = h / 2;
    const foot = new T.Mesh(geometries.cylinder, weight);
    foot.scale.set(0.4, 0.25, 0.4);
    foot.position.y = 0.12;
    one.add(skin, line, foot);
    one.userData.phase = i * 1.3;
    group.add(one);
  }
  return group;
}
function bobParty(now) {
  party.children.forEach((one) => {
    const p = one.userData.phase;
    one.rotation.z = Math.sin(now / 1400 + p) * 0.06;
    one.rotation.x = Math.cos(now / 1700 + p) * 0.05;
  });
}

// Paint the shared scene for this visit's theme.
function dressScene() {
  const theme = window.ToddlTheme;
  look = theme && theme.isChristmas() ? LOOKS.xmas
    : theme && theme.birthdayActive() ? LOOKS.party : LOOKS.plain;
  scene.background.set(look.sky);
  scene.fog.color.set(look.sky);
  floor.material.color.set(look.floor);
  rug.material.color.set(look.rug);
  if (look === LOOKS.xmas && !winter) scene.add(winter = buildWinter());
  if (winter) winter.visible = look === LOOKS.xmas;
  if (look === LOOKS.party && !party) scene.add(party = buildParty());
  if (party) party.visible = look === LOOKS.party;
}

/* ---------- Per-visit state ---------- */

let stage = null, tray = null, undoBtn = null, raf = 0, lastT = 0, resizeObs = null;
let trimmings = [];      // the Christmas theme's snow and lights over the stage
let world = null;
let blocks = [];         // { kind, ext, mesh, body, born, removing }
let welds = [];          // { c, a, b, d0, q0 }
let colorIndex = 0;
let ghost = null;        // { mesh, edges, kind }

const cam = {
  az: 0.6, el: 0.55, dist: 11, target: new T.Vector3(0, 0.5, 0),
  wantDist: 11, wantTarget: new T.Vector3(0, 0.5, 0)
};

const drag = {
  mode: null,            // 'block' | 'orbit'
  pointerId: null,
  block: null,
  offset: new T.Vector2(),
  target: new C.Vec3(),
  yaw: 0,
  planeY: 0,
  top: 0,
  ignore: [],            // blocks that don't count as obstacles for this carry
  group: null,           // a welded block in hand: { members, carrying, offs }
  anchor: new C.Vec3(),  // where a carried tower has got to
  baseY: 0,
  pin: null,             // a second finger holding the tower still
  pull: new C.Vec3(),    // how far the finger has pulled a welded block
  speed: 0,              // finger speed on screen, CSS px/sec
  trail: [],             // recent finger positions, for that speed
  stretchStep: 0,
  snap: null,
  lastX: 0, lastY: 0
};

// A block pulling into its magnet spot, then let go to gravity.
let settling = [];       // { block, target: Vec3, yaw, until }

const raycaster = new T.Raycaster();
const ndc = new T.Vector2();
const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
const tmpV = new T.Vector3();

/* ---------- Helpers ---------- */

function yawOf(body) {
  const q = body.quaternion;
  // the block's local x axis in the world, flattened
  const ax = 1 - 2 * (q.y * q.y + q.z * q.z);
  const az = 2 * (q.x * q.z - q.w * q.y);
  return Math.atan2(-az, ax);
}

const UPRIGHT = 0.97;   // cos of the tilt that still counts as level
function isUpright(body) {
  const q = body.quaternion;
  const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
  return upY > UPRIGHT;
}

// How a block lies, as if it were an upright block: which way it faces
// (yaw), its half extents along that frame, and whether its top is flat.
// A block knocked onto its side or end still has magnets, so a fallen
// tower keeps taking new blocks. Null when it is tilted at an angle,
// or lies so that a curved or sloping face would be a side or top.
const AXES = [new C.Vec3(1, 0, 0), new C.Vec3(0, 1, 0), new C.Vec3(0, 0, 1)];
const UP = new C.Vec3(0, 1, 0);
const tmpQ = new C.Quaternion();
const tmpC = new C.Vec3();
function frameOf(block) {
  const q = block.body.quaternion;
  q.conjugate(tmpQ).vmult(UP, tmpC);       // world up, in the block's frame
  const u = [tmpC.x, tmpC.y, tmpC.z];
  const k = [0, 1, 2].reduce((a, b) => (Math.abs(u[b]) > Math.abs(u[a]) ? b : a));
  if (Math.abs(u[k]) < UPRIGHT) return null;
  const shape = SHAPES[block.kind];
  if (k !== 1 && !shape.anyWay) return null;            // a lying cylinder or roof
  if (k === 1 && u[1] < 0 && block.kind === 'roof') return null;  // roof on its peak
  const [i, j] = [0, 1, 2].filter((a) => a !== k);
  q.vmult(AXES[i], tmpC);                  // the frame's x axis, in the world
  const e = block.ext;
  return {
    yaw: Math.atan2(-tmpC.z, tmpC.x),
    ext: [e[i], e[k], e[j]],
    flatTop: k === 1 ? shape.flatTop : true
  };
}

function yawQuat(yaw) {
  const q = new C.Quaternion();
  q.setFromAxisAngle(new C.Vec3(0, 1, 0), yaw);
  return q;
}

// Half extents of block `b` seen in a frame turned by `rel` quarter turns.
function extIn(ext, rel) {
  return (Math.abs(rel) % 2 === 1) ? [ext[2], ext[1], ext[0]] : ext;
}

function nearest(value, options, reach) {
  let best = null, bestD = reach;
  options.forEach((o) => {
    const d = Math.abs(o - value);
    if (d <= bestD) { bestD = d; best = o; }
  });
  return best;
}

function liveBlocks(except) {
  return blocks.filter((b) => b !== except && !b.removing);
}

/* ---------- Sound: real recordings only (audio/sfx) ---------- */

const SFX = ['wood-light-1', 'wood-light-2', 'wood-light-3', 'wood-light-4', 'wood-light-5',
  'wood-heavy-1', 'wood-heavy-2', 'wood-heavy-3', 'stretch-1', 'pop-1', 'pop-2'];

function play(name, opts) {
  return window.ToddlAudio && window.ToddlAudio.sfx(name, opts);
}

function pick(family, count) {
  return family + '-' + (1 + Math.floor(Math.random() * count));
}

// Wood landing on wood or the floor. strength 0..1 is how hard it hit;
// bricks and hard hits get the heavier knock. Throttled so a falling
// tower clatters instead of roaring.
function knock(strength, big) {
  const s = Math.max(0.15, Math.min(1, strength));
  const heavy = big || s > 0.8;
  play(heavy ? pick('wood-heavy', 3) : pick('wood-light', 5),
    { vol: 0.15 + 0.55 * s, rate: 0.92 + Math.random() * 0.16, gap: 0.07 });
}

function keepVisit() {
  // A sandbox has no "round": in single-game mode, playing keeps
  // the build from being reset under the child.
  const f = window.ToddlFlow;
  if (f && f.mode() === 'single') f.extend();
}

/* ---------- Blocks ---------- */

function addBlock(kind, x, y, z) {
  const shape = SHAPES[kind];
  const color = look.palette[colorIndex++ % look.palette.length];
  const mesh = new T.Mesh(geometries[kind], blockMaterials(kind, color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const body = new C.Body({
    mass: 1,
    shape: physicsShape(kind),
    position: new C.Vec3(x, y, z),
    linearDamping: 0.15,
    angularDamping: 0.45,
    allowSleep: true,
    sleepSpeedLimit: 0.15,
    sleepTimeLimit: 0.6
  });
  world.addBody(body);
  // Wood on wood (or on the floor): knock, harder hits louder.
  body.addEventListener('collide', (ev) => {
    if (body.type !== C.Body.DYNAMIC || ev.body.type === C.Body.KINEMATIC) return;
    const hit = Math.abs(ev.contact.getImpactVelocityAlongNormal());
    if (hit > 0.7) knock(hit / 9, kind === 'brick');
  });

  const block = { kind, ext: shape.ext, mesh, body, born: performance.now(), removing: 0 };
  body.userData = block;
  mesh.userData = block;
  blocks.push(block);
  mesh.scale.setScalar(0.01);
  return block;
}

function removeBlock(block) {
  unweld(block);
  world.removeBody(block.body);
  scene.remove(block.mesh);
  eachMaterial(block, (m) => m.dispose());
  blocks = blocks.filter((b) => b !== block);
}

function freeSpotNear(cx, cz) {
  const live = liveBlocks();
  for (let ring = 0; ring < 8; ring++) {
    const r = ring * 1.2;
    const steps = ring === 0 ? 1 : 6 + ring * 3;
    const start = Math.random() * Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const a = start + (i / steps) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.hypot(x, z) > PLAY_RADIUS - 1) continue;
      const clear = live.every((b) =>
        Math.hypot(b.body.position.x - x, b.body.position.z - z) > 1.9);
      if (clear) return [x, z];
    }
  }
  return [cx + (Math.random() - 0.5), cz + (Math.random() - 0.5)];
}

function spawn(kind) {
  const live = liveBlocks(drag.block);
  if (live.length >= MAX_BLOCKS) {
    const oldest = live.reduce((a, b) => (a.born < b.born ? a : b));
    unweld(oldest);
    oldest.removing = performance.now();
  }
  // Land in view: near where the camera is looking, on clear rug.
  const [x, z] = freeSpotNear(cam.wantTarget.x, cam.wantTarget.z);
  addBlock(kind, x, 5.5, z);
  play('pop-2', { vol: 0.35, rate: 0.9 + Math.random() * 0.15 });
  keepVisit();
  syncUndo();
}

// The take-away button: the newest block (not one in the hand) shrinks
// away. Anything standing on it falls, as with any block pulled out.
function removeLast() {
  const live = liveBlocks(drag.block);
  if (!live.length) return;
  const newest = live.reduce((a, b) => (a.born > b.born ? a : b));
  unweld(newest);
  newest.removing = performance.now();
  wakeAll();
  play('pop-1', { vol: 0.4, rate: 0.75 });
  keepVisit();
  syncUndo();
}

function syncUndo() {
  if (undoBtn) undoBtn.classList.toggle('is-empty', !liveBlocks(drag.block).length);
}

function wakeAll() {
  blocks.forEach((b) => b.body.wakeUp());
}

/* ---------- Magnets ---------- */

// Every block joined to `block` through welds, itself included.
function connected(block) {
  const seen = [block];
  for (let i = 0; i < seen.length; i++) {
    welds.forEach((w) => {
      const other = w.a === seen[i] ? w.b : (w.b === seen[i] ? w.a : null);
      if (other && !other.removing && !seen.includes(other)) seen.push(other);
    });
  }
  return seen;
}

// A stretching magnet: the block in hand and the blocks it is welded
// to glow hotter the further it is pulled.
let stretched = [];
function showStretch(level) {
  stretched.forEach((b) => setGlow(b, 0, 0, 0));
  stretched = [];
  if (level <= 0 || !drag.block) { quietStretch(); return; }
  stretched = [drag.block];
  welds.forEach((w) => {
    if (w.a === drag.block) stretched.push(w.b);
    else if (w.b === drag.block) stretched.push(w.a);
  });
  const g = 0.1 + 0.5 * level;
  stretched.forEach((b) => setGlow(b, g, g * 0.75, g * 0.25));
}

function unweld(block) {
  welds = welds.filter((w) => {
    if (w.a === block || w.b === block) {
      world.removeConstraint(w.c);
      return false;
    }
    return true;
  });
}

// Local offset of point (x,y,z) in an upright block's frame.
function toLocal(n, x, y, z, yawN) {
  const dx = x - n.body.position.x, dz = z - n.body.position.z;
  const c = Math.cos(yawN), s = Math.sin(yawN);
  return [dx * c - dz * s, y - n.body.position.y, dx * s + dz * c];
}

function toWorld(n, l, yawN) {
  const c = Math.cos(yawN), s = Math.sin(yawN);
  const p = n.body.position;
  return new C.Vec3(p.x + l[0] * c + l[2] * s, p.y + l[1], p.z - l[0] * s + l[2] * c);
}

// Heights `block` can cling to the side of n at: level with it, or
// beside a tall block (a brick stood on its end) flush with its top or
// bottom. Null when `ly` is out of reach of them all.
function levelSlot(en, e, ly, reach) {
  const d = en[1] - e[1];
  return nearest(ly, d > 0.3 ? [0, d, -d] : [0], reach);
}

// `block` (half extents e, in n's frame) clinging to the `side` face
// of n on axis `ax` at height `ly`, slid along it to the nearest slot:
// centred, or flush with either end. `face` is the patch of n it covers.
function sideOption(en, e, ax, side, along, reach, ly) {
  const other = 2 - ax;
  const d = en[other] - e[other];
  const slot = nearest(along, [0, d, -d], reach);
  const nl = [0, 0, 0];
  nl[ax] = side * (en[ax] + e[ax]);
  nl[1] = ly;
  nl[other] = slot === null ? along : slot;
  const normal = [0, 0, 0];
  normal[ax] = side;
  const local = [0, 0, 0];
  local[ax] = side * en[ax];
  local[1] = ly;
  local[other] = nl[other];
  return { nl, face: { axis: ax, normal, local, w: 2 * e[other], h: 2 * e[1] } };
}

// The finger is on a side face of another block: stick to that face,
// at that block's level, even with nothing underneath. Magnets hold.
function pointedSnap(block, hit, yaw) {
  const n = hit.object.userData;
  const fn = hit.face && frameOf(n);
  if (!fn) return null;
  tmpV.copy(hit.face.normal).applyQuaternion(hit.object.quaternion);
  if (Math.abs(tmpV.y) > 0.5) return null;
  const yawN = fn.yaw;
  const c = Math.cos(yawN), sn = Math.sin(yawN);
  const nx = tmpV.x * c - tmpV.z * sn, nz = tmpV.x * sn + tmpV.z * c;
  const ax = Math.abs(nx) > Math.abs(nz) ? 0 : 2;
  const side = (ax === 0 ? nx : nz) >= 0 ? 1 : -1;
  const rel = Math.round((yaw - yawN) / HALF_PI);
  const e = extIn(block.ext, rel);
  const l = toLocal(n, hit.point.x, hit.point.y, hit.point.z, yawN);
  const ly = levelSlot(fn.ext, e, l[1], Infinity);
  const o = sideOption(fn.ext, e, ax, side, l[2 - ax], Infinity, ly);
  const pos = toWorld(n, o.nl, yawN);
  if (pos.y - block.ext[1] < -0.05 || !fitsAt(block, pos, n)) return null;
  const out = toWorld(n, [o.nl[0] + o.face.normal[0] * 0.3, ly + 0.1, o.nl[2] + o.face.normal[2] * 0.3], yawN);
  return { cost: -1, pos, yaw: yawN + rel * HALF_PI, n, yawN, face: o.face, hover: out };
}

// Find the best magnet for `block` dropped with its centre at (x,y,z).
// Returns { pos, yaw, n, face: { local, normal, w, h } } or null.
function findSnap(block, x, y, z, yaw) {
  let best = null;
  liveBlocks(block).forEach((n) => {
    const fn = frameOf(n);
    if (!fn) return;
    const pn = n.body.position;
    if (Math.hypot(pn.x - x, pn.z - z) > 3.2 || Math.abs(pn.y - y) > 1.6) return;
    const yawN = fn.yaw;
    const rel = Math.round((yaw - yawN) / HALF_PI);
    const e = extIn(block.ext, rel);
    const en = fn.ext;
    const l = toLocal(n, x, y, z, yawN);
    const options = [];

    // Side by side, on each axis.
    const ly = levelSlot(en, e, l[1], 0.4);
    if (ly !== null) {
      [0, 2].forEach((ax) => {
        const other = 2 - ax;
        const gap = Math.abs(l[ax]) - (en[ax] + e[ax]);
        if (gap < -0.7 || gap > SNAP_REACH) return;
        if (Math.abs(l[other]) > en[other] + e[other] - 0.2) return;
        options.push(sideOption(en, e, ax, l[ax] >= 0 ? 1 : -1, l[other], ALIGN_REACH, ly));
      });
    }

    // On top of it.
    if (fn.flatTop && Math.abs(l[1] - (en[1] + e[1])) < 0.35 &&
        Math.abs(l[0]) < en[0] + e[0] - 0.15 && Math.abs(l[2]) < en[2] + e[2] - 0.15) {
      const dx = en[0] - e[0], dz = en[2] - e[2];
      const ax = nearest(l[0], [0, dx, -dx], ALIGN_REACH);
      const az = nearest(l[2], [0, dz, -dz], ALIGN_REACH);
      if (ax !== null || az !== null) {
        const nl = [ax === null ? l[0] : ax, en[1] + e[1], az === null ? l[2] : az];
        options.push({ nl, face: { axis: 1, normal: [0, 1, 0],
          local: [nl[0], en[1], nl[2]], w: 2 * e[0], h: 2 * e[2] } });
      }
    }

    options.forEach((o) => {
      const cost = Math.hypot(o.nl[0] - l[0], o.nl[2] - l[2]) +
        (o.face.axis === 1 ? 0 : 0.05);
      if (best && cost >= best.cost) return;
      const pos = toWorld(n, o.nl, yawN);
      if (!fitsAt(block, pos, n)) return;
      best = { cost, pos, yaw: yawN + rel * HALF_PI, n, yawN, face: o.face };
    });
  });
  return best;
}

// Rough check that a snapped block won't sit inside a third block.
function fitsAt(block, pos, n) {
  return liveBlocks(block).every((o) => {
    if (o === n) return true;
    const p = o.body.position;
    const minHalf = Math.min(o.ext[0], o.ext[2], block.ext[0], block.ext[2]);
    return Math.hypot(p.x - pos.x, p.z - pos.z) > minHalf * 1.7 ||
      Math.abs(p.y - pos.y) > 0.85;
  });
}

function weldTouching(block) {
  const fb = blocks.includes(block) && !block.removing && frameOf(block);
  if (!fb) return;
  const yaw = fb.yaw;
  const p = block.body.position;
  let welded = 0;
  liveBlocks(block).forEach((n) => {
    const fn = frameOf(n);
    if (!fn) return;
    if (welds.some((w) => (w.a === block && w.b === n) || (w.a === n && w.b === block))) return;
    const yawN = fn.yaw;
    const relF = (yaw - yawN) / HALF_PI;
    const rel = Math.round(relF);
    if (Math.abs(relF - rel) > 0.06) return;
    const e = extIn(fb.ext, rel);
    const en = fn.ext;
    const l = toLocal(n, p.x, p.y, p.z, yawN);
    const tol = 0.09;
    let touching = false;
    if (levelSlot(en, e, l[1], 0.15) !== null) {
      touching =
        (Math.abs(Math.abs(l[0]) - (en[0] + e[0])) < tol && Math.abs(l[2]) < en[2] + e[2] - 0.1) ||
        (Math.abs(Math.abs(l[2]) - (en[2] + e[2])) < tol && Math.abs(l[0]) < en[0] + e[0] - 0.1);
    } else if (Math.abs(Math.abs(l[1]) - (en[1] + e[1])) < tol &&
        Math.abs(l[0]) < en[0] + e[0] - 0.1 && Math.abs(l[2]) < en[2] + e[2] - 0.1) {
      touching = (l[1] > 0 ? fn : fb).flatTop;
    }
    if (!touching) return;
    const c = new C.LockConstraint(block.body, n.body, { maxForce: MAGNET_FORCE });
    world.addConstraint(c);
    welds.push({ c, a: block, b: n, d0: p.distanceTo(n.body.position) });
    welded++;
  });
  return welded;
}

// A weld that has been pulled apart (a hard knock, a tug) lets go.
function checkWelds() {
  welds = welds.filter((w) => {
    // welds inside a tower in the hand are carried, not tested
    if (w.a.body.type === C.Body.KINEMATIC || w.b.body.type === C.Body.KINEMATIC) return true;
    const d = w.a.body.position.distanceTo(w.b.body.position);
    if (Math.abs(d - w.d0) > WELD_SLIP) {
      world.removeConstraint(w.c);
      return false;
    }
    return true;
  });
}

/* ---------- Snap preview ---------- */

function showPreview(block, snap) {
  setHeldGlow(block, !!snap, snap && snap.n);
  if (!snap) { hidePreview(); return; }
  if (!ghost || ghost.kind !== block.kind) {
    hidePreview();
    const mesh = new T.Mesh(geometries[block.kind], ghostMat);
    const edges = new T.LineSegments(geometries.edges[block.kind], ghostEdgeMat);
    mesh.add(edges);
    mesh.renderOrder = 2;
    scene.add(mesh);
    ghost = { mesh, kind: block.kind };
  }
  ghost.mesh.position.set(snap.pos.x, snap.pos.y, snap.pos.z);
  ghost.mesh.rotation.set(0, snap.yaw, 0);
  ghost.mesh.visible = true;

  // Mark the patch of the neighbour it will cover.
  const f = snap.face;
  const n = snap.n;
  const out = f.local.map((v, i) => v + f.normal[i] * 0.02);
  const c = toWorld(n, out, snap.yawN);
  glowMesh.position.set(c.x, c.y, c.z);
  glowMesh.userData = { w: f.w, h: f.h };
  glowMesh.rotation.set(0, 0, 0);
  if (f.axis === 1) glowMesh.rotation.set(-HALF_PI, snap.yawN, 0, 'YXZ');
  else if (f.axis === 0) glowMesh.rotation.set(0, snap.yawN + HALF_PI, 0);
  else glowMesh.rotation.set(0, snap.yawN, 0);
  glowMesh.visible = true;
}

function hidePreview() {
  if (ghost) ghost.mesh.visible = false;
  glowMesh.visible = false;
}

// While a magnet has it, the carried block and the block it will
// cling to both glow warmly, and the carried block's edges light up.
let glowing = [];
function setHeldGlow(block, on, partner) {
  if (!block.glow) {
    block.glow = new T.LineSegments(geometries.edges[block.kind], ghostEdgeMat);
    block.mesh.add(block.glow);
  }
  block.glow.visible = on;
  glowing.forEach((b) => setGlow(b, 0, 0, 0));
  glowing = on ? [block, partner].filter(Boolean) : [];
}

/* ---------- Picking ---------- */

function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

function meshesExcept(block) {
  return liveBlocks(block).map((b) => b.mesh);
}

// Where the finger points: on another block if it touches one, else
// on a level plane at the height the block was gripped. Neither
// depends on where the carried block is now, so the block can't
// chase its own tail.
function fingerHit(except) {
  return raycaster.intersectObjects(meshesExcept(except), false)[0] || null;
}

function fingerOnPlane(planeY) {
  groundPlane.constant = -planeY;
  return raycaster.ray.intersectPlane(groundPlane, tmpV) ? new T.Vector2(tmpV.x, tmpV.z) : null;
}

// Highest surface under a block's footprint centred at (x, z).
const downRay = new T.Raycaster();
// Blocks in `drag.ignore` (the rest of a carried tower) don't count.
// `margin` grows (+) or shrinks (-) the footprint that is sampled.
function supportUnder(block, x, z, yaw, margin = -0.12) {
  const meshes = liveBlocks(block).filter((b) => !drag.ignore.includes(b)).map((b) => b.mesh);
  const e = block.ext;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let top = 0;
  // A grid of downward rays no more than 0.45 apart, so even a cube
  // can't slip between them under a long brick.
  const hx = e[0] + margin, hz = e[2] + margin;
  const nx = Math.ceil((2 * hx) / 0.45), nz = Math.ceil((2 * hz) / 0.45);
  const down = new T.Vector3(0, -1, 0);
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const lx = -hx + (2 * hx * i) / nx, lz = -hz + (2 * hz * j) / nz;
      tmpV.set(x + lx * c + lz * s, 40, z - lx * s + lz * c);
      downRay.set(tmpV, down);
      const hit = downRay.intersectObjects(meshes, false)[0];
      if (hit && hit.point.y > top) top = hit.point.y;
    }
  }
  return top;
}

/* ---------- Touch ---------- */

function onDown(e) {
  // A second finger on a carried tower holds it still, so the first
  // finger can pull its block off: two hands pulling apart.
  if (drag.mode === 'block' && drag.group && !drag.group.carrying && drag.pin === null && e.pointerId !== drag.pointerId) {
    setRay(e);
    const held = raycaster.intersectObjects(drag.group.members.map((m) => m.mesh), false)[0];
    if (held && held.object.userData !== drag.block) {
      e.preventDefault();
      drag.pin = e.pointerId;
    }
    return;
  }
  if (!e.isPrimary || drag.mode) return;
  e.preventDefault();
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
  drag.pointerId = e.pointerId;
  drag.lastX = e.clientX; drag.lastY = e.clientY;
  setRay(e);
  const hit = raycaster.intersectObjects(meshesExcept(null), false)[0];
  keepVisit();
  if (!hit) { drag.mode = 'orbit'; return; }

  const block = hit.object.userData;
  const members = connected(block);
  settling = settling.filter((s) => !members.includes(s.block));
  drag.mode = 'block';
  drag.block = block;
  drag.yaw = yawOf(block.body);
  drag.pin = null;
  drag.stretchStep = 0;
  drag.planeY = hit.point.y;
  drag.top = Math.max(0, block.body.position.y - block.ext[1]);
  const fp = new T.Vector2(hit.point.x, hit.point.z);
  drag.offset.set(block.body.position.x - fp.x, block.body.position.z - fp.y);
  drag.target.copy(block.body.position);
  drag.snap = null;
  wakeAll();
  if (members.length > 1) {
    // Welded to others. Nothing moves yet: a firm tug will take the
    // whole tower along, a slow pull will stretch this block off it.
    drag.group = { members, carrying: false, offs: null };
    drag.ignore = members;
    drag.baseY = block.body.position.y;
    drag.pull.set(0, 0, 0);
    drag.speed = 0;
    drag.trail = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  } else {
    drag.group = null;
    drag.ignore = [];
    takeInHand(block);
    drag.target.y += HOVER;
  }
  play(pick('wood-light', 5), { vol: 0.22, rate: 1.35 });
}

// In the hand a block is a ghost to the others: however fast it is
// dragged in, it can't shove or topple anything.
function takeInHand(block) {
  const b = block.body;
  b.type = C.Body.KINEMATIC;
  b.collisionResponse = false;
  b.velocity.set(0, 0, 0);
  b.angularVelocity.set(0, 0, 0);
  b.wakeUp();
}

function onMove(e) {
  if (e.pointerId !== drag.pointerId || !drag.mode) return;
  if (drag.mode === 'orbit') {
    cam.az -= (e.clientX - drag.lastX) * 0.008;
    cam.el = Math.min(1.25, Math.max(0.22, cam.el + (e.clientY - drag.lastY) * 0.006));
    drag.lastX = e.clientX; drag.lastY = e.clientY;
    return;
  }
  const block = drag.block;
  setRay(e);
  if (drag.group) { aimGroup(e); return; }
  const hit = fingerHit(block);

  // Finger on the side of a block: hover just off that face, ready to cling.
  const pointed = hit && pointedSnap(block, hit, drag.yaw);
  if (pointed) {
    drag.target.copy(pointed.hover);
    drag.top = 0;
    drag.snap = pointed;
    showPreview(block, pointed);
    return;
  }

  const fp = hit ? new T.Vector2(hit.point.x, hit.point.z) : fingerOnPlane(drag.planeY);
  if (!fp) return;
  let x = fp.x + (hit ? 0 : drag.offset.x), z = fp.y + (hit ? 0 : drag.offset.y);
  const r = Math.hypot(x, z);
  if (r > PLAY_RADIUS) { x *= PLAY_RADIUS / r; z *= PLAY_RADIUS / r; }
  // Hold the current height until the footprint is clearly off (or
  // on) a block, so an edge under the finger can't make it flicker.
  let top = supportUnder(block, x, z, drag.yaw);
  if (drag.top > top && supportUnder(block, x, z, drag.yaw, 0.08) >= drag.top) top = drag.top;
  drag.top = top;
  drag.target.set(x, top + block.ext[1] + HOVER, z);
  drag.snap = findSnap(block, x, top + block.ext[1], z, drag.yaw);
  showPreview(block, drag.snap);
}

// The finger on a welded block. How fast it moves decides what happens:
//   firm and fast -> the whole tower comes along
//   slow          -> the tower stays and the block stretches like jelly,
//                    the pitch climbing, until it POPs free
function aimGroup(e) {
  const fp = fingerOnPlane(drag.planeY);
  if (!fp) return;
  let x = fp.x + drag.offset.x, z = fp.y + drag.offset.y;
  const r = Math.hypot(x, z);
  if (r > PLAY_RADIUS) { x *= PLAY_RADIUS / r; z *= PLAY_RADIUS / r; }
  const g = drag.group;

  // Speed is measured on the glass (so it means the same to a hand
  // however far out the camera is), over the last tenth of a second.
  const trail = drag.trail;
  trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  while (trail.length > 2 && e.timeStamp - trail[1].t > 110) trail.shift();
  const from = trail[0];
  drag.speed = Math.hypot(e.clientX - from.x, e.clientY - from.y) /
    Math.max(0.016, (e.timeStamp - from.t) / 1000);

  if (!g.carrying) {
    const p = drag.block.body.position;
    drag.pull.set(x - p.x, 0, z - p.z);
    const pulled = drag.pull.length();
    if (drag.pin === null && drag.speed > FIRM_SPEED && pulled > 0.2) startCarry();
    else if (pulled >= POP_STRETCH) { popFree(); return; }
    else return;
  }

  // Carrying: level with where it stood, lifted just enough for
  // every block in the tower to clear what is below.
  let lift = 0.12;
  g.members.forEach((b, i) => {
    const off = g.offs[i];
    const under = supportUnder(b, x + off.x, z + off.z, yawOf(b.body));
    lift = Math.max(lift, under + 0.05 - (drag.baseY + off.y - b.ext[1]));
  });
  drag.target.set(x, drag.baseY + lift, z);
}

function startCarry() {
  const g = drag.group;
  const bp = drag.block.body.position;
  g.carrying = true;
  g.offs = g.members.map((m) => m.body.position.vsub(bp));
  g.members.forEach(takeInHand);
  drag.anchor.copy(bp);
  drag.pull.set(0, 0, 0);
  springBack(drag.block);
  showStretch(0);
}

// A carried tower follows the finger closely and rigidly.
function carryGroup(dt) {
  const g = drag.group;
  const A = drag.anchor;
  A.vadd(drag.target.vsub(A).scale(1 - Math.exp(-dt * 14)), A);
  g.members.forEach((m, i) => {
    m.body.position.copy(A.vadd(g.offs[i]));
    m.body.aabbNeedsUpdate = true;
    m.body.wakeUp();
  });
}

// The slow pull: glow, and a soft stretching sound that runs while the
// stretch grows. It starts once the pull is under way, starts over if
// the clip runs out while the block is still being pulled further, and
// is faded out the moment the stretch ends (showStretch(0)).
let stretchSound = null;
function quietStretch() {
  if (stretchSound) stretchSound.stop();
  stretchSound = null;
}
function stretchGroup() {
  const level = Math.min(1, drag.pull.length() / POP_STRETCH);
  showStretch(level);
  const step = Math.floor(level * 7);
  if (step > drag.stretchStep && !(stretchSound && stretchSound.playing())) {
    stretchSound = play('stretch-1', { vol: 0.8 }) || null;
  }
  drag.stretchStep = step;
}

// POP: the magnet lets go. The block comes away in the hand and
// wobbles back into shape; the tower it left stays where it was
// (or falls, if it was standing on this block).
function popFree() {
  const block = drag.block;
  unweld(block);
  drag.group = null;
  drag.pin = null;
  drag.ignore = [];
  showStretch(0);
  springBack(block);
  takeInHand(block);
  wakeAll();
  drag.target.copy(block.body.position);
  drag.target.y += HOVER;
  drag.top = 0;
  play('pop-1', { vol: 0.7 });
}

/* ---------- Jelly ---------- */

// Which of the block's own axes the pull runs along, and which way.
function pullAxis(block) {
  tmpV.set(drag.pull.x, drag.pull.y, drag.pull.z)
    .applyQuaternion(block.mesh.quaternion.clone().invert());
  const a = [Math.abs(tmpV.x), Math.abs(tmpV.y), Math.abs(tmpV.z)];
  const axis = a.indexOf(Math.max(a[0], a[1], a[2]));
  return { axis, sign: tmpV.getComponent(axis) >= 0 ? 1 : -1 };
}

// Stretch the block in hand toward the finger: one end stays stuck to
// the tower, the other follows the pull, and it thins as it goes.
function stretchMesh(block) {
  const len = Math.min(drag.pull.length(), POP_STRETCH) * 0.85;
  if (len < 0.02) { block.mesh.scale.set(1, 1, 1); return; }
  const { axis, sign } = pullAxis(block);
  const k = 1 + len / (2 * block.ext[axis]);
  const thin = 1 / Math.sqrt(k);
  block.mesh.scale.set(thin, thin, thin).setComponent(axis, k);
  tmpV.set(0, 0, 0).setComponent(axis, sign * len / 2).applyQuaternion(block.mesh.quaternion);
  block.mesh.position.add(tmpV);
  block.jellyAxis = axis;
  block.jellyAmount = k - 1;
}

// Let go of the stretch: wobble back to shape like gelatin.
function springBack(block) {
  if (!block.jellyAmount) return;
  block.wobble = { axis: block.jellyAxis, amount: Math.min(0.5, block.jellyAmount), t0: performance.now() };
  block.jellyAmount = 0;
}

function wobbleMesh(block, now) {
  const t = (now - block.wobble.t0) / 1000;
  if (t > 0.9) { block.wobble = null; block.mesh.scale.set(1, 1, 1); return; }
  const k = 1 + block.wobble.amount * Math.exp(-5 * t) * Math.cos(24 * t);
  const thin = 1 / Math.sqrt(Math.max(0.3, k));
  block.mesh.scale.set(thin, thin, thin).setComponent(block.wobble.axis, k);
}

function onUp(e) {
  if (e.pointerId === drag.pin) { drag.pin = null; return; }
  if (e.pointerId !== drag.pointerId) return;
  const block = drag.block;
  if (drag.mode === 'block' && drag.group) {
    showStretch(0);
    springBack(block);
    if (drag.group.carrying) drag.group.members.forEach((m) => release(m, false));
  } else if (drag.mode === 'block' && block) {
    const snap = drag.snap;
    setHeldGlow(block, false);
    if (snap) {
      settling.push({ block, target: snap.pos.clone(), yaw: snap.yaw,
        until: performance.now() + 600, snapped: true });
      play(pick('wood-heavy', 3), { vol: 0.5, rate: 1.1 });
    } else {
      release(block, false);
    }
  }
  hidePreview();
  drag.mode = null; drag.block = null; drag.snap = null; drag.pointerId = null;
  drag.ignore = []; drag.group = null; drag.pin = null;
}

function release(block, snapped) {
  const b = block.body;
  b.type = C.Body.DYNAMIC;
  b.collisionResponse = true;
  b.velocity.set(0, 0, 0);
  b.angularVelocity.set(0, 0, 0);
  b.wakeUp();
  // Cling to whatever it touches: at once for a magnet pull (it may
  // be hanging in mid-air), and again once everything has settled.
  if (snapped) weldTouching(block);
  (snapped ? [120, 500, 1000] : [500, 1000, 1600]).forEach((ms) => {
    window.setTimeout(() => { if (world) weldTouching(block); }, ms);
  });
}

/* ---------- Driving a carried block ---------- */

// The lowest the carried block may be, here and a step ahead on its
// way to `target`, so it never sinks onto or slides into a block.
function clearance(block, target, yaw) {
  const p = block.body.position;
  const dx = target.x - p.x, dz = target.z - p.z;
  const d = Math.hypot(dx, dz);
  const k = d > 0.01 ? Math.min(d, 0.35) / d : 0;
  const here = supportUnder(block, p.x, p.z, yaw, 0.04);
  const ahead = supportUnder(block, p.x + dx * k, p.z + dz * k, yaw, 0.04);
  return Math.max(here, ahead) + block.ext[1] + 0.02;
}

const qErr = new C.Quaternion();
const qInv = new C.Quaternion();

function steer(block, target, yaw, dt, gentle) {
  const b = block.body;
  const p = b.position;
  // A magnet pull (gentle) goes to a spot already checked to be free.
  const ty = gentle ? target.y : Math.max(target.y, clearance(block, target, yaw));
  const v = new C.Vec3((target.x - p.x) * 10, (ty - p.y) * 16, (target.z - p.z) * 10);
  // Lift first, then travel, so a block rides up over a tower
  // instead of ploughing through its side.
  if (p.y < ty - 0.08 - (gentle ? 0 : HOVER)) { v.x = 0; v.z = 0; }
  const max = 9;
  const len = v.length();
  if (len > max) v.scale(max / len, v);
  b.velocity.copy(v);
  b.wakeUp();   // a block held still mustn't doze off in the hand

  // Turn upright, facing `yaw`.
  b.quaternion.conjugate(qInv);
  yawQuat(yaw).mult(qInv, qErr);
  if (qErr.w < 0) { qErr.x = -qErr.x; qErr.y = -qErr.y; qErr.z = -qErr.z; qErr.w = -qErr.w; }
  const angle = 2 * Math.acos(Math.min(1, qErr.w));
  const s = Math.sqrt(Math.max(1e-9, 1 - qErr.w * qErr.w));
  const k = Math.min(angle * 8, 10) / s;
  b.angularVelocity.set(qErr.x * k, qErr.y * k, qErr.z * k);
  if (angle < 1e-3) b.angularVelocity.set(0, 0, 0);
}

/* ---------- Camera ---------- */

function frameThePile(dt) {
  const live = liveBlocks();
  if (live.length) {
    let cx = 0, cz = 0, top = 0;
    live.forEach((b) => { cx += b.body.position.x; cz += b.body.position.z;
      top = Math.max(top, b.body.position.y + 0.5); });
    cx /= live.length; cz /= live.length;
    let spread = 0;
    live.forEach((b) => {
      spread = Math.max(spread, Math.hypot(b.body.position.x - cx, b.body.position.z - cz) + 1);
    });
    // Further out as the build grows — within reason.
    cam.wantDist = Math.min(24, Math.max(7, 5 + spread * 1.6 + top * 1.0));
    cam.wantTarget.set(cx, Math.min(top * 0.45, 4) + 0.4, cz);
  } else {
    cam.wantDist = 7;
    cam.wantTarget.set(0, 0.4, 0);
  }
  // Hold the view still while a block is carried: a camera that
  // drifts under the finger would drag the block away with it.
  const k = drag.mode === 'block' ? 0 : 1 - Math.exp(-dt * 1.2);
  cam.dist += (cam.wantDist - cam.dist) * k;
  cam.target.lerp(cam.wantTarget, k);
  const ce = Math.cos(cam.el);
  camera.position.set(
    cam.target.x + cam.dist * ce * Math.sin(cam.az),
    cam.target.y + cam.dist * Math.sin(cam.el),
    cam.target.z + cam.dist * ce * Math.cos(cam.az));
  camera.lookAt(cam.target);
  sun.position.set(cam.target.x + 6, 14, cam.target.z + 8);
  sun.target.position.set(cam.target.x, 0, cam.target.z);
}

/* ---------- Loop ---------- */

// Nothing flies: a hard shove still topples a tower, but no block
// is ever flung across the room.
const MAX_SPEED = 5;
const MAX_SPIN = 6;
function calm() {
  blocks.forEach((b) => {
    if (b.body.type !== C.Body.DYNAMIC) return;
    const v = b.body.velocity;
    const sp = v.length();
    if (sp > MAX_SPEED) v.scale(MAX_SPEED / sp, v);
    const w = b.body.angularVelocity;
    const sw = w.length();
    if (sw > MAX_SPIN) w.scale(MAX_SPIN / sw, w);
  });
}

function frame(t) {
  raf = window.requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
  lastT = t;
  const now = performance.now();
  if (winter && winter.visible) twinkleWinter(now);
  if (party && party.visible) bobParty(now);

  if (drag.mode === 'block' && drag.group) {
    if (drag.group.carrying) carryGroup(dt); else stretchGroup();
  } else if (drag.mode === 'block' && drag.block) steer(drag.block, drag.target, drag.yaw, dt, false);
  settling = settling.filter((s) => {
    if (!blocks.includes(s.block)) return false;
    const arrived = s.block.body.position.distanceTo(s.target) < 0.03;
    if (arrived || now >= s.until) { release(s.block, s.snapped); return false; }
    steer(s.block, s.target, s.yaw, dt, true);
    return true;
  });

  world.step(1 / 60, dt, 4);
  calm();
  checkWelds();

  blocks.slice().forEach((b) => {
    b.mesh.position.copy(b.body.position);
    b.mesh.quaternion.copy(b.body.quaternion);
    if (b.removing) {
      const k = 1 - (now - b.removing) / 450;
      if (k <= 0) { removeBlock(b); return; }
      b.mesh.scale.setScalar(k);
    } else if (!b.grown) {
      const sc = Math.min(1, b.mesh.scale.x + dt * 4);
      b.mesh.scale.setScalar(sc);
      b.grown = sc >= 1;
    } else if (b === drag.block && drag.group && !drag.group.carrying) {
      stretchMesh(b);
    } else if (b.wobble) {
      wobbleMesh(b, now);
    }
  });

  if (glowMesh.visible) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 170);
    glowMesh.material.opacity = 0.65 + 0.3 * pulse;
    glowMesh.children[0].material.opacity = 0.45 + 0.5 * pulse;
    const grow = 0.94 + 0.08 * pulse;
    glowMesh.scale.set(glowMesh.userData.w * grow, glowMesh.userData.h * grow, 1);
    const g = 0.16 + 0.08 * Math.sin(now / 180);
    glowing.forEach((b) => setGlow(b, g * 1.1, g * 0.85, g * 0.35));
    ghostEdgeMat.opacity = 0.75 + 0.25 * Math.sin(now / 180);
  }

  frameThePile(dt);
  renderer.render(scene, camera);
}

function resize() {
  if (!stage) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Keep the view from feeling cramped on tall-ish screens.
  camera.fov = w / h < 1.4 ? 46 : 40;
  camera.updateProjectionMatrix();
}

/* ---------- Tray of shape buttons ---------- */

// [fill, edge] per shape comes from the look, so the tray matches the theme.
const ICONS = {
  cube: (f, e) => `<rect x="18" y="18" width="64" height="64" rx="9" fill="${f}" stroke="${e}" stroke-width="5"/>`,
  brick: (f, e) => `<rect x="8" y="32" width="84" height="40" rx="8" fill="${f}" stroke="${e}" stroke-width="5"/>`,
  cylinder: (f, e) => `<circle cx="50" cy="50" r="33" fill="${f}" stroke="${e}" stroke-width="5"/>`,
  roof: (f, e) => `<path d="M50 32 L86 68 H14 Z" fill="${f}" stroke="${e}" stroke-width="5" stroke-linejoin="round"/>`,
  minus: () => '<circle cx="50" cy="50" r="40" fill="#e9b3ab" stroke="#cf8d84" stroke-width="5"/>' +
    '<rect x="26" y="42" width="48" height="16" rx="8" fill="#fffaf3"/>'
};

// A big press-me button that can't be mashed into a flood.
function trayButton(className, label, icon, onPress) {
  const btn = document.createElement('button');
  btn.className = className;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + icon + '</svg>';
  let last = 0;
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - last < 350) return;
    last = now;
    btn.classList.remove('is-pressed');
    void btn.offsetWidth;
    btn.classList.add('is-pressed');
    onPress();
  });
  return btn;
}

function buildTray() {
  tray = document.createElement('div');
  tray.className = 'blocks-tray';
  SHAPE_ORDER.forEach((kind) => {
    tray.appendChild(trayButton('blocks-shape', 'Add a ' + SHAPES[kind].name + ' block',
      ICONS[kind](...look.icons[kind]), () => spawn(kind)));
  });
  stage.appendChild(tray);
  // Taking away lives in the far corner, clear of the adding buttons.
  undoBtn = trayButton('blocks-shape blocks-undo', 'Take away the last block', ICONS.minus(), removeLast);
  stage.appendChild(undoBtn);
}

// Snow and a string of lights over the stage (or, on a birthday,
// confetti and party flags), from the shared theme.
function trim() {
  const theme = window.ToddlTheme;
  if (look === LOOKS.plain || !theme) return;
  const w = stage.getBoundingClientRect().width || window.innerWidth;
  trimmings = look === LOOKS.xmas ? [theme.snow(14), theme.garland(w)] : [theme.confetti(10), theme.bunting(w)];
  trimmings.forEach((el) => stage.appendChild(el));
}

/* ---------- Lifecycle ---------- */

export function start(stageEl) {
  if (!renderer) buildShared();
  stop();
  if (window.ToddlAudio) window.ToddlAudio.loadSfx(SFX);
  stage = stageEl;
  dressScene();

  world = new C.World({ gravity: new C.Vec3(0, -GRAVITY, 0) });
  world.allowSleep = true;
  world.broadphase = new C.SAPBroadphase(world);
  world.solver.iterations = 20;
  world.defaultContactMaterial.friction = 0.6;
  world.defaultContactMaterial.restitution = 0.02;
  const ground = new C.Body({ mass: 0, shape: new C.Plane() });
  ground.quaternion.setFromEuler(-HALF_PI, 0, 0);
  world.addBody(ground);

  blocks = []; welds = []; settling = []; colorIndex = 0; letterIndex = 0;
  cam.az = 0.6; cam.el = 0.55; cam.dist = 8;
  cam.target.set(0, 0.4, 0); cam.wantTarget.set(0, 0.4, 0);

  stage.appendChild(renderer.domElement);
  buildTray();
  trim();
  const el = renderer.domElement;
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  resizeObs = new ResizeObserver(resize);
  resizeObs.observe(stage);
  resize();

  // A friendly first block so the rug isn't empty.
  addBlock('cube', 0, 3, 0);
  syncUndo();

  lastT = 0;
  raf = window.requestAnimationFrame(frame);
}

export function stop() {
  if (!stage) return;
  window.cancelAnimationFrame(raf);
  raf = 0;
  const el = renderer.domElement;
  el.removeEventListener('pointerdown', onDown);
  el.removeEventListener('pointermove', onMove);
  el.removeEventListener('pointerup', onUp);
  el.removeEventListener('pointercancel', onUp);
  if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
  blocks.slice().forEach(removeBlock);
  hidePreview();
  drag.mode = null; drag.block = null; drag.pointerId = null;
  drag.group = null; drag.pin = null; drag.ignore = [];
  if (el.parentNode) el.parentNode.removeChild(el);
  [tray, undoBtn].concat(trimmings).forEach((n) => { if (n && n.parentNode) n.parentNode.removeChild(n); });
  tray = null; undoBtn = null; trimmings = [];
  world = null;
  stage = null;
}

// Test hook for automated checks (harmless in the app).
window.__toddlBlocks = { blocks: () => blocks, welds: () => welds, cam, get camera() { return camera; }, spawn, removeLast, findSnap, weldTouching };
