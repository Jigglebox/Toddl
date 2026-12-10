/* ============================================================
   Blocks — the 3D world (loaded on demand by blocks.js).

   A soft rug in a calm room. Shape buttons on the left drop a
   block in; dragging empty space turns the camera around the
   pile; dragging a block lifts it and carries it, riding up
   onto whatever is under the finger so a 2D touch can stack.

   The blocks are magnetic:
     - while a block is carried, the face it will snap to glows
       and a ghost shows exactly where it will land
     - let go and it pulls in flush and aligned, then welds to
       the blocks it touches
     - welds are strong enough that a stray bump only nudges a
       tower, but a block deliberately dragged out from under
       one lets it go, and the tower can fall over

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
const SNAP_REACH = 0.6;       // how far a face reaches for a magnet
const ALIGN_REACH = 0.35;     // centre/edge alignment pull
const MAGNET_FORCE = 40;      // weld strength (a block weighs ~7)
const WELD_SLIP = 0.18;       // welds break once they're pulled this far apart
const PLAY_RADIUS = 11;       // carried blocks stay on the rug
const HALF_PI = Math.PI / 2;

const PALETTE = ['#a8bfd4', '#b7c9a8', '#e6b8b0', '#ecd9a0', '#c5b6d4', '#e8c193'];

// ext = half extents (x, y, z) in the block's own frame.
const SHAPES = {
  cube:     { say: 'square',    ext: [0.5, 0.5, 0.5], flatTop: true },
  brick:    { say: 'rectangle', ext: [1.0, 0.5, 0.5], flatTop: true },
  cylinder: { say: 'circle',    ext: [0.5, 0.5, 0.5], flatTop: true },
  roof:     { say: 'triangle',  ext: [0.5, 0.5, 0.5], flatTop: false }
};
const SHAPE_ORDER = ['cube', 'brick', 'cylinder', 'roof'];

/* ---------- Shared, built once ---------- */

let renderer = null;
let scene, camera, sun, geometries, ghostMat, ghostEdgeMat, glowMesh;

function makeRoofGeometry() {
  const s = new T.Shape();
  s.moveTo(-0.5, -0.5);
  s.lineTo(0.5, -0.5);
  s.lineTo(0, 0.5);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
}

function makeRoofShape() {
  const v = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0, 0.5, -0.5],
    [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0, 0.5, 0.5]];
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

  const floor = new T.Mesh(new T.CircleGeometry(80, 48),
    new T.MeshLambertMaterial({ color: '#f1e9db' }));
  floor.rotation.x = -HALF_PI;
  floor.receiveShadow = true;
  scene.add(floor);

  const rug = new T.Mesh(new T.CircleGeometry(PLAY_RADIUS + 1, 64),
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

  // …and the face it will snap to, glowing.
  const plane = new T.PlaneGeometry(1, 1);
  glowMesh = new T.Mesh(plane,
    new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.7,
      depthWrite: false, side: T.DoubleSide }));
  glowMesh.add(new T.LineSegments(new T.EdgesGeometry(plane), ghostEdgeMat));
  glowMesh.renderOrder = 3;
  glowMesh.visible = false;
  scene.add(glowMesh);
}

/* ---------- Per-visit state ---------- */

let stage = null, tray = null, raf = 0, lastT = 0, resizeObs = null;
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
  gripDy: 0,
  riders: [],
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

function isUpright(body) {
  const q = body.quaternion;
  const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
  return upY > 0.97;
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

function sayIt(word) {
  if (window.ToddlAudio) window.ToddlAudio.say(word);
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
  const color = PALETTE[colorIndex++ % PALETTE.length];
  const mesh = new T.Mesh(geometries[kind], new T.MeshLambertMaterial({ color }));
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
  block.mesh.material.dispose();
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
  if (window.ToddlAudio) window.ToddlAudio.pop();
  sayIt(SHAPES[kind].say);
  keepVisit();
}

/* ---------- Magnets ---------- */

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

// Find the best magnet for `block` dropped with its centre at (x,y,z).
// Returns { pos, yaw, n, face: { local, normal, w, h } } or null.
function findSnap(block, x, y, z, yaw) {
  let best = null;
  liveBlocks(block).forEach((n) => {
    if (!isUpright(n.body)) return;
    const pn = n.body.position;
    if (Math.hypot(pn.x - x, pn.z - z) > 3.2 || Math.abs(pn.y - y) > 1.6) return;
    const yawN = yawOf(n.body);
    const rel = Math.round((yaw - yawN) / HALF_PI);
    const e = extIn(block.ext, rel);
    const en = n.ext;
    const l = toLocal(n, x, y, z, yawN);
    const options = [];

    // Side by side (same level), on each axis.
    if (Math.abs(l[1]) < 0.4) {
      [0, 2].forEach((ax) => {
        const other = 2 - ax;
        const reach = en[ax] + e[ax];
        const gap = Math.abs(l[ax]) - reach;
        if (gap < -0.7 || gap > SNAP_REACH) return;
        if (Math.abs(l[other]) > en[other] + e[other] - 0.2) return;
        const side = l[ax] >= 0 ? 1 : -1;
        const d = en[other] - e[other];
        const aligned = nearest(l[other], [0, d, -d], ALIGN_REACH);
        const nl = [0, 0, 0];
        nl[ax] = side * reach;
        nl[other] = aligned === null ? l[other] : aligned;
        const normal = [0, 0, 0];
        normal[ax] = side;
        const fl = [0, 0, 0];
        fl[ax] = side * en[ax];
        options.push({ nl, face: { local: fl, normal,
          w: 2 * en[other], h: 2 * en[1], axis: ax } });
      });
    }

    // On top of it.
    if (SHAPES[n.kind].flatTop && Math.abs(l[1] - (en[1] + e[1])) < 0.35 &&
        Math.abs(l[0]) < en[0] + e[0] - 0.15 && Math.abs(l[2]) < en[2] + e[2] - 0.15) {
      const dx = en[0] - e[0], dz = en[2] - e[2];
      const ax = nearest(l[0], [0, dx, -dx], ALIGN_REACH);
      const az = nearest(l[2], [0, dz, -dz], ALIGN_REACH);
      if (ax !== null || az !== null) {
        options.push({
          nl: [ax === null ? l[0] : ax, en[1] + e[1], az === null ? l[2] : az],
          face: { local: [0, en[1], 0], normal: [0, 1, 0], w: 2 * en[0], h: 2 * en[2], axis: 1 }
        });
      }
    }

    options.forEach((o) => {
      const cost = Math.hypot(o.nl[0] - l[0], o.nl[2] - l[2]) +
        (o.face.axis === 1 ? 0 : 0.05);
      if (best && cost >= best.cost) return;
      const pos = toWorld(n, [o.nl[0], o.face.axis === 1 ? o.nl[1] : 0, o.nl[2]], yawN);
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
  if (!blocks.includes(block) || block.removing || !isUpright(block.body)) return;
  const yaw = yawOf(block.body);
  const p = block.body.position;
  let welded = 0;
  liveBlocks(block).forEach((n) => {
    if (!isUpright(n.body)) return;
    if (welds.some((w) => (w.a === block && w.b === n) || (w.a === n && w.b === block))) return;
    const yawN = yawOf(n.body);
    const relF = (yaw - yawN) / HALF_PI;
    const rel = Math.round(relF);
    if (Math.abs(relF - rel) > 0.06) return;
    const e = extIn(block.ext, rel);
    const en = n.ext;
    const l = toLocal(n, p.x, p.y, p.z, yawN);
    const tol = 0.09;
    let touching = false;
    if (Math.abs(l[1]) < 0.15) {
      touching =
        (Math.abs(Math.abs(l[0]) - (en[0] + e[0])) < tol && Math.abs(l[2]) < en[2] + e[2] - 0.1) ||
        (Math.abs(Math.abs(l[2]) - (en[2] + e[2])) < tol && Math.abs(l[0]) < en[0] + e[0] - 0.1);
    } else if (Math.abs(Math.abs(l[1]) - (en[1] + e[1])) < tol &&
        Math.abs(l[0]) < en[0] + e[0] - 0.1 && Math.abs(l[2]) < en[2] + e[2] - 0.1) {
      const lower = l[1] > 0 ? n : block;
      touching = SHAPES[lower.kind].flatTop;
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

  // Light up the face of the neighbour it will cling to.
  const f = snap.face;
  const n = snap.n;
  const out = f.local.map((v, i) => v + f.normal[i] * 0.02);
  const c = toWorld(n, out, snap.yawN);
  glowMesh.position.set(c.x, c.y, c.z);
  glowMesh.scale.set(f.w * 0.96, f.h * 0.96, 1);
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
  glowing.forEach((b) => b.mesh.material.emissive.setRGB(0, 0, 0));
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

// Where the finger points: on top of another block, or else on a
// level plane at the height the carried block was gripped.
function fingerPoint(except, planeY) {
  const hit = raycaster.intersectObjects(meshesExcept(except), false)[0];
  if (hit) return new T.Vector2(hit.point.x, hit.point.z);
  groundPlane.constant = -planeY;
  if (raycaster.ray.intersectPlane(groundPlane, tmpV)) return new T.Vector2(tmpV.x, tmpV.z);
  return null;
}

// Highest surface under a block's footprint centred at (x, z).
const downRay = new T.Raycaster();
// Blocks riding on the carried one (it lifts them with it) don't count.
// `margin` grows (+) or shrinks (-) the footprint that is sampled.
function supportUnder(block, x, z, yaw, margin = -0.12) {
  const meshes = liveBlocks(block).filter((b) => !drag.riders.includes(b)).map((b) => b.mesh);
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
  settling = settling.filter((s) => s.block !== block);
  drag.mode = 'block';
  drag.block = block;
  drag.yaw = yawOf(block.body);
  // Whatever sits on top of it comes along for the ride (or tumbles).
  const bp = block.body.position;
  drag.riders = liveBlocks(block).filter((b) => b.body.position.y > bp.y + 0.3 &&
    Math.abs(b.body.position.x - bp.x) < block.ext[0] + b.ext[0] + 0.5 &&
    Math.abs(b.body.position.z - bp.z) < block.ext[2] + b.ext[2] + 0.5);
  // Magnets let go of the block in hand; what rested on it may fall.
  unweld(block);
  block.body.type = C.Body.KINEMATIC;
  block.body.wakeUp();
  drag.gripDy = hit.point.y - block.body.position.y;
  const fp = new T.Vector2(hit.point.x, hit.point.z);
  drag.offset.set(block.body.position.x - fp.x, block.body.position.z - fp.y);
  drag.target.copy(block.body.position);
  drag.target.y += HOVER;
  drag.snap = null;
  if (window.ToddlAudio) window.ToddlAudio.tap();
  sayIt(SHAPES[block.kind].say);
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
  const fp = fingerPoint(block, Math.max(0, drag.target.y - HOVER + drag.gripDy));
  if (!fp) return;
  let x = fp.x + drag.offset.x, z = fp.y + drag.offset.y;
  const r = Math.hypot(x, z);
  if (r > PLAY_RADIUS) { x *= PLAY_RADIUS / r; z *= PLAY_RADIUS / r; }
  const top = supportUnder(block, x, z, drag.yaw);
  drag.target.set(x, top + block.ext[1] + HOVER, z);
  drag.snap = findSnap(block, x, top + block.ext[1], z, drag.yaw);
  showPreview(block, drag.snap);
}

function onUp(e) {
  if (e.pointerId !== drag.pointerId) return;
  const block = drag.block;
  if (drag.mode === 'block' && block) {
    const snap = drag.snap;
    setHeldGlow(block, false);
    if (snap) {
      settling.push({ block, target: snap.pos.clone(), yaw: snap.yaw,
        until: performance.now() + 600, snapped: true });
      if (window.ToddlAudio) window.ToddlAudio.place();
    } else {
      release(block, false);
    }
  }
  hidePreview();
  drag.mode = null; drag.block = null; drag.snap = null; drag.pointerId = null;
  drag.riders = [];
}

function release(block, snapped) {
  const b = block.body;
  b.type = C.Body.DYNAMIC;
  b.velocity.set(0, 0, 0);
  b.angularVelocity.set(0, 0, 0);
  b.wakeUp();
  // Once it has landed, cling to whatever it touches.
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

  if (drag.mode === 'block' && drag.block) steer(drag.block, drag.target, drag.yaw, dt, false);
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
    } else if (b.mesh.scale.x < 1) {
      b.mesh.scale.setScalar(Math.min(1, b.mesh.scale.x + dt * 4));
    }
  });

  if (glowMesh.visible) {
    glowMesh.material.opacity = 0.6 + 0.25 * Math.sin(now / 180);
    const g = 0.16 + 0.08 * Math.sin(now / 180);
    glowing.forEach((b) => b.mesh.material.emissive.setRGB(g * 1.1, g * 0.85, g * 0.35));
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

const ICONS = {
  cube: '<rect x="18" y="18" width="64" height="64" rx="9" fill="#a8bfd4" stroke="#7f9db8" stroke-width="5"/>',
  brick: '<rect x="8" y="32" width="84" height="40" rx="8" fill="#e6b8b0" stroke="#cf9188" stroke-width="5"/>',
  cylinder: '<circle cx="50" cy="50" r="33" fill="#b7c9a8" stroke="#93aa81" stroke-width="5"/>',
  roof: '<path d="M50 16 L86 80 H14 Z" fill="#ecd9a0" stroke="#d4b96a" stroke-width="5" stroke-linejoin="round"/>'
};

function buildTray() {
  tray = document.createElement('div');
  tray.className = 'blocks-tray';
  SHAPE_ORDER.forEach((kind) => {
    const btn = document.createElement('button');
    btn.className = 'blocks-shape';
    btn.setAttribute('aria-label', 'Add a ' + SHAPES[kind].say + ' block');
    btn.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + ICONS[kind] + '</svg>';
    let last = 0;
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const now = Date.now();
      if (now - last < 350) return;   // a mashing toddler, not a flood
      last = now;
      btn.classList.remove('is-pressed');
      void btn.offsetWidth;
      btn.classList.add('is-pressed');
      spawn(kind);
    });
    tray.appendChild(btn);
  });
  stage.appendChild(tray);
}

/* ---------- Lifecycle ---------- */

export function start(stageEl) {
  if (!renderer) buildShared();
  stop();
  stage = stageEl;

  world = new C.World({ gravity: new C.Vec3(0, -GRAVITY, 0) });
  world.allowSleep = true;
  world.broadphase = new C.SAPBroadphase(world);
  world.solver.iterations = 20;
  world.defaultContactMaterial.friction = 0.6;
  world.defaultContactMaterial.restitution = 0.02;
  const ground = new C.Body({ mass: 0, shape: new C.Plane() });
  ground.quaternion.setFromEuler(-HALF_PI, 0, 0);
  world.addBody(ground);

  blocks = []; welds = []; settling = []; colorIndex = 0;
  cam.az = 0.6; cam.el = 0.55; cam.dist = 8;
  cam.target.set(0, 0.4, 0); cam.wantTarget.set(0, 0.4, 0);

  stage.appendChild(renderer.domElement);
  buildTray();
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
  if (el.parentNode) el.parentNode.removeChild(el);
  if (tray && tray.parentNode) tray.parentNode.removeChild(tray);
  tray = null;
  world = null;
  stage = null;
}

// Test hook for automated checks (harmless in the app).
window.__toddlBlocks = { blocks: () => blocks, welds: () => welds, cam, get camera() { return camera; }, spawn };
