import * as THREE from 'three';
import { tex, texR, faceTex, carSideTex } from './textures.js';
import { pick, rand } from './util.js';
import { HD_ASSETS } from './quality.js';
import { headMesh } from './heads.js';
import { figure, BONES } from './figures.js';
const _inv = new THREE.Matrix4(), _q2 = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0);

// ------------------------------------------------------------------ materials
const shared = new Map();
/** Cached Lambert material (do not mutate). */
export function M(color, extra = {}) {
  const key = color + '|' + JSON.stringify(extra, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (!shared.has(key)) {
    const m = new THREE.MeshLambertMaterial({ color, ...extra });
    m.userData.keep = true;
    shared.set(key, m);
  }
  return shared.get(key);
}
/** Fresh Lambert material (safe to mutate, e.g. hit flashes). */
export const L = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
export function B(color, extra = {}) {
  const key = 'B' + color + JSON.stringify(extra);
  if (!shared.has(key)) {
    const m = new THREE.MeshBasicMaterial({ color, ...extra });
    m.userData.keep = true;
    shared.set(key, m);
  }
  return shared.get(key);
}
export function texMat(name, rx = 1, ry = 1, extra = {}) {
  return new THREE.MeshLambertMaterial({ map: rx === 1 && ry === 1 ? tex(name) : texR(name, rx, ry), ...extra });
}

const geoCache = new Map();
function G(key, make) {
  if (!geoCache.has(key)) { const g = make(); g.userData.keep = true; geoCache.set(key, g); }
  return geoCache.get(key);
}
export const box = (w, h, d, mat) => new THREE.Mesh(G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat);
// HD doubles the sides of round parts (arms, legs, wheels, trunks) so they read as round instead of faceted.
const segs = (n) => (HD_ASSETS ? Math.min(28, Math.max(n * 2, 10)) : n);
export const cyl = (rt, rb, h, seg, mat) => { const n = segs(seg); return new THREE.Mesh(G(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n)), mat); };

export function blobShadow(w = 1, d = 1) {
  const m = new THREE.Mesh(
    G('shadowPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    B(0xffffff, { map: tex('shadow'), transparent: true, depthWrite: false, opacity: 1 }),
  );
  m.scale.set(w, 1, d);
  m.position.y = 0.03;
  m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------------------ characters
export const SPECS = {
  hammer: {
    hd: true, headModel: 'hammer', figure: 'hammer',
    scale: 1.07, shoulders: 1.15, skin: 0xd9a07a, hair: 0x4a2c1a, hairStyle: 'mullet',
    jacket: 0x8a6038, shirt: 0xefe6cf, pants: 0x3d3a35, shoes: 0x2a1a10, jacketTex: 'corduroy',
    face: { brow: 'heavy', mouth: 'smirk', stubble: true, eye: '#3a5a80' }, gun: 'magnum',
  },
  delgado: {
    hd: true, headModel: 'delgado', figure: 'delgado',
    scale: 0.96, skin: 0xf2c4a0, hair: 0xf0cf72, hairStyle: 'feathered',
    jacket: 0xd86fae, shirt: 0xffffff, pants: 0xf2eee4, shoes: 0xf2eee4, pads: true,
    face: { lipstick: true, mouth: 'flat', lashes: true, eye: '#2f7a4a', blush: true, shadowLid: true, hairline: 11 }, gun: 'pistol',
  },
  captain: {
    hd: true, headModel: 'captain', tuckNeck: 0.075, figure: 'captain',
    scale: 1.0, girth: 1.22, skin: 0xc98a64, hair: 0x9a9a9a, hairStyle: 'bald',
    jacket: 0xf0efe6, shirt: 0xf0efe6, tie: 0x8a2222, pants: 0x4a4a52, shoes: 0x111111, suspenders: 0x553322,
    face: { mustache: true, brow: 'angry', mouth: 'frown', hairline: false }, gun: null,
  },
  duke: {
    hd: true, headModel: 'duke', figure: 'duke',
    scale: 1.05, girth: 1.05, skin: 0xd2a07c, hair: 0x111111, hairStyle: 'pompadour',
    jacket: 0xf8f6ee, shirt: 0x161616, pants: 0xf8f6ee, shoes: 0xffffff, chain: true, collar: true,
    face: { shades: true, mouth: 'grin', mustache: 'thin' }, gun: 'gold',
  },
  // ---- Episode 2: "Death Wears Leg Warmers"
  vigor: {
    hd: true, headModel: 'vigor', tuckNeck: 0.03, figure: 'vigor',
    scale: 1.1, shoulders: 1.3, skin: 0xd08a5a, hair: 0xe8c860, hairStyle: 'feathered',
    jacket: 0xd08a5a, shirt: 0x1a1a1a, pants: 0x1c2a8a, shoes: 0xffffff, legWarmers: 0xff3fa4, oneLegWarmer: true, sweatband: 0xffffff, bandInHead: true, chain: true,
    face: { mouth: 'grin', brow: 'heavy', mustache: 'thin', eye: '#2a6ab0' }, gun: 'gold',
  },
  candi: {
    hd: true, headModel: 'candi', tuckNeck: 0.03, figure: 'candi',
    scale: 0.95, skin: 0xf0c0a0, hair: 0xd8502a, hairStyle: 'feathered',
    jacket: 0xf0c0a0, shirt: 0x14b8b0, pants: 0x14b8b0, shoes: 0xffffff, legWarmers: 0xffd23f, sweatband: 0xff3fa4, bandInHead: true,
    face: { lipstick: true, mouth: 'smirk', lashes: true, eye: '#2a6ab0', blush: true, shadowLid: true, hairline: 11 }, gun: null,
  },
  delgadoGym: {
    hd: true, headModel: 'delgado', figure: 'delgadoGym',
    scale: 0.96, skin: 0xf2c4a0, hair: 0xf0cf72, hairStyle: 'feathered',
    jacket: 0xf2c4a0, shirt: 0xd86fae, pants: 0x2a1a4a, shoes: 0xffffff, legWarmers: 0xd86fae, sweatband: 0xffffff,
    face: { lipstick: true, mouth: 'flat', lashes: true, eye: '#2f7a4a', blush: true, shadowLid: true, hairline: 11 }, gun: null,
  },
  hammerGym: {
    hd: true, headModel: 'hammer', figure: 'hammerGym',
    scale: 1.07, shoulders: 1.15, skin: 0xd9a07a, hair: 0x4a2c1a, hairStyle: 'mullet',
    jacket: 0x9a9aa2, shirt: 0x9a9aa2, pants: 0x9a9aa2, shoes: 0xffffff, sweatband: 0xff3fa4, stripes: true,
    face: { brow: 'heavy', mouth: 'flat', stubble: true, eye: '#3a5a80' }, gun: null,
  },
  worker: {
    scale: 1.0, skin: 0xc58b62, hair: 0x2a2a2a, hairStyle: 'cap', capColor: 0x2266aa,
    jacket: 0x6b8fb5, shirt: 0x6b8fb5, pants: 0x30353d, face: { mouth: 'frown' }, gun: null,
  },
};

const GOON_LOOKS = [
  { jacket: 0x161616, shirt: 0x7a1d1d, pants: 0x2a2a2e, hairStyle: 'slick', face: { shades: true, mouth: 'flat' } },
  { jacket: 0x1f8f86, shirt: 0xffffff, pants: 0x1f8f86, hairStyle: 'buzz', stripes: true, face: { mouth: 'frown', brow: 'angry' } },
  { jacket: 0x6b2fa3, shirt: 0xffd23f, pants: 0x222244, hairStyle: 'headband', face: { mouth: 'grin', stubble: true } },
  { jacket: 0x8a2424, shirt: 0x111111, pants: 0x3a3a3a, hairStyle: 'cap', capColor: 0x111111, face: { shades: true, mouth: 'smirk', stubble: true } },
  { jacket: 0x3b4a2a, shirt: 0xd9d0b0, pants: 0x55462f, hairStyle: 'buzz', face: { mouth: 'flat', scar: true, brow: 'heavy' } },
];
const GYM_LOOKS = [
  { jacket: 0x1a1a8a, shirt: 0xffffff, pants: 0x1a1a8a, hairStyle: 'buzz', stripes: true, face: { mouth: 'frown', brow: 'angry' } },
  { jacket: 0x8a1a5a, shirt: 0x111111, pants: 0x8a1a5a, hairStyle: 'slick', stripes: true, face: { shades: true, mouth: 'flat' } },
  { jacket: 0xd08a5a, shirt: 0xffd23f, pants: 0x222222, hairStyle: 'headband', face: { mouth: 'grin', stubble: true }, girth: 1.18, shoulders: 1.3 },
  { jacket: 0x0f6a5a, shirt: 0xffffff, pants: 0x0f6a5a, hairStyle: 'cap', capColor: 0xff3fa4, stripes: true, face: { shades: true, mouth: 'smirk' } },
  { jacket: 0xd08a5a, shirt: 0x14b8b0, pants: 0x14b8b0, hairStyle: 'buzz', sweatband: 0xffd23f, legWarmers: 0xff3fa4, face: { mouth: 'flat', brow: 'heavy' }, shoulders: 1.25 },
];
// HD henchmen: a few generated characters (figures.js), dealt out in turn so neighbours don't match
const deal = (names) => {
  let deck = [];
  return () => {
    const last = deck.last;
    if (!deck.length) { deck = names.filter((n) => n !== last).sort(() => Math.random() - 0.5); if (last) deck.unshift(last); }
    const n = deck.pop(); deck.last = n;
    return n;
  };
};
const nextGoon = deal(['goonLeather', 'goonBomber', 'goonDisco']);
const nextGymGoon = deal(['goonBlue', 'goonZebra', 'goonGreen']);
const nextDancer = deal(['dancerPurple', 'dancerCoral', 'dancerYellow']);
const hdGoon = (next) => { if (!HD_ASSETS) return {}; const f = next(); return figure(f) ? { hd: true, figure: f } : {}; };
/** The aerobics class: their HD figure, or {} to keep the classic look. */
export const dancerFigure = () => hdGoon(nextDancer);
/** Henchmen in tracksuits and tank tops for Rick Vigor's gym. */
export function gymGoonSpec() {
  const look = pick(GYM_LOOKS);
  const skin = pick([0xe0b090, 0xc58b62, 0x9a6a48, 0x7a4e34, 0xf0c8a8]);
  const hair = pick([0x111111, 0x2a1a10, 0x4a3020, 0xd8b860]);
  const sk = look.jacket === 0xd08a5a ? { jacket: skin } : {};
  return { scale: rand(0.98, 1.08), girth: rand(0.95, 1.1), skin, hair, shoes: 0xffffff, gun: 'pistol', ...look, ...sk, face: { ...look.face }, ...hdGoon(nextGymGoon) };
}

export function goonSpec() {
  const look = pick(GOON_LOOKS);
  const skin = pick([0xe0b090, 0xc58b62, 0x9a6a48, 0x7a4e34, 0xf0c8a8]);
  const hair = pick([0x111111, 0x2a1a10, 0x4a3020, 0x6a5040]);
  return { scale: rand(0.96, 1.06), girth: rand(0.95, 1.12), skin, hair, shoes: 0x111111, gun: 'pistol', ...look, face: { ...look.face }, ...hdGoon(nextGoon) };
}

const POSES = {
  idle: { swing: true, armL: [0, 0, 0.12], armR: [0, 0, -0.12], elL: -0.2, elR: -0.2 },
  aim: { armL: [-1.35, 0, -0.45], armR: [-1.52, 0, 0.04], elL: -0.3, elR: 0, torso: [0, 0.12, 0] },
  aim1: { armL: [0, 0, 0.12], armR: [-1.52, 0, 0.04], elL: -0.2, elR: 0, legSwing: true },
  gunUp: { armL: [0, 0, 0.12], armR: [-0.3, 0, -0.15], elL: -0.2, elR: -2.5 },
  cross: { armL: [-0.45, -1.1, 0.15], armR: [-0.45, 1.1, -0.15], elL: -1.7, elR: -1.7 },
  point: { armL: [0, 0, 0.12], armR: [-1.55, 0, 0], elL: -0.2, elR: 0 },
  slam: { armL: [-1.0, 0, 0.18], armR: [-1.0, 0, -0.18], elL: -0.3, elR: -0.3, torso: [0.35, 0, 0] },
  raise: { armL: [-0.25, -0.5, 2.4], armR: [-0.25, 0.5, -2.4], elL: -0.35, elR: -0.35 },
  shrug: { armL: [-0.15, 0, 0.45], armR: [-0.15, 0, -0.45], elL: -1.5, elR: -1.5 },
  hips: { armL: [0.1, -0.9, 0.5], armR: [0.1, 0.9, -0.5], elL: -1.6, elR: -1.6 },
  holdHostage: { armL: [-1.25, 0, -0.75], armR: [-1.1, 0, 0.35], elL: -1.1, elR: -1.2 },
  hostage: { armL: [-0.3, 0, 0.1], armR: [-0.3, 0, -0.1], elL: -0.6, elR: -0.6 },
  elbow: { armL: [-0.3, 0, 0.2], armR: [0.9, 0, -0.25], elL: -0.4, elR: -1.9, torso: [0, 0.7, 0] },
  cuff: { armL: [-1.1, 0, -0.25], armR: [-1.1, 0, 0.25], elL: -0.6, elR: -0.6, torso: [0.5, 0, 0] },
  kick: { armL: [-0.6, 0, 0.5], armR: [-0.3, 0, -0.6], elL: -0.3, elR: -0.3, legR: -1.55, torso: [-0.3, 0, 0] },
  carry: { armL: [-1.3, 0, 0.25], armR: [-1.3, 0, -0.25], elL: -0.5, elR: -0.5 },
  dive: { armL: [-2.9, 0, 0.15], armR: [-2.95, 0, -0.1], elL: 0, elR: 0, legL: 0.15, legR: -0.1 },
  diveAim: { armL: [-2.9, 0, 0.15], armR: [-2.4, 0, -0.1], elL: 0, elR: 0, legL: 0.15, legR: -0.1 },
  lie: { armL: [0, 0, 0.9], armR: [0, 0, -1.1], elL: -0.2, elR: -0.3, legL: 0.1, legR: -0.15 },
  lieFlat: { armL: [0, 0, 0.9], armR: [0, 0, -1.1], elL: -0.1, elR: -0.15, legL: 0, legR: -0.05 },   // on a floor: nothing dips below the back
  flail: { flail: true, armL: [-1.5, 0, 0.6], armR: [-1.5, 0, -0.6], elL: -0.5, elR: -0.5 },
  wave: { armL: [0, 0, 0.12], armR: [-0.2, 0, -2.5], elL: -0.2, elR: -0.8 },
  phone: { armL: [0, 0, 0.12], armR: [-0.6, 0.6, -0.35], elL: -0.2, elR: -2.4 },
  // aerobics moves (Episode 2)
  aeroUp: { armL: [-2.95, 0, 0.25], armR: [-2.95, 0, -0.25], elL: 0, elR: 0, torso: [-0.08, 0, 0] },
  aeroLeft: { armL: [0, 0, 2.4], armR: [0, 0, -0.9], elL: 0, elR: -0.2, torso: [0, 0, 0.28], legL: -0.25 },
  aeroRight: { armL: [0, 0, 0.9], armR: [0, 0, -2.4], elL: -0.2, elR: 0, torso: [0, 0, -0.28], legR: -0.25 },
  aeroDown: { armL: [-0.9, 0, 0.1], armR: [-0.9, 0, -0.1], elL: 0, elR: 0, torso: [0.85, 0, 0] },
  aeroClap: { armL: [-1.5, -0.5, 0], armR: [-1.5, 0.5, 0], elL: -0.6, elR: -0.6 },
  aeroFlex: { armL: [0, 0, 1.55], armR: [0, 0, -1.55], elL: -2.0, elR: -2.0 },
};

const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion();

/** Fit the base of a sculpted neck to the body's cut edge, so that it goes down inside the collar. */
function tuckNeck(head, R, headY, band) {
  const g = (head.geometry = head.geometry.clone()), P = g.attributes.position, k = head.scale.x, N = R.r.length;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * k, y = P.getY(i) * k + head.position.y + headY, z = P.getZ(i) * k + head.position.z - R.z;
    const n = Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 1) * N) % N, d = Math.hypot(x, z);
    const t = Math.min(1, Math.max(0, (R.y[n] + band - y) / (band * 0.8))), w = t * t * (3 - 2 * t);
    if (!w || d < 1e-4 || (band < 0.05 && d < R.r[n])) continue;
    const f = 1 + ((R.r[n] * 0.975) / d - 1) * w;
    P.setXYZ(i, (x * f) / k, P.getY(i) - (0.03 * w) / k, (z * f + R.z - head.position.z) / k);
  }
  g.computeVertexNormals(); g.userData.keep = true;
}

/** The neck between body and sculpted head: starts just inside the body's cut edge, in the body's own skin colours, and narrows up into the head. */
function neckMesh(fig, spec, S, J) {
  const R = fig.collar, r1 = Math.min(fig.neckR, 0.075 * S) * 0.84, base = new THREE.Color(fig.neckColor || spec.skin);
  if (!R) { const c = cyl(r1, r1, 0.12 * S, 16, L(base.getHex())); c.position.set(0, J.neck.y - J.hip.y + 0.01 * S, -0.02 * S); return c; }
  const N = R.r.length, pos = [], col = [], idx = [], c = new THREE.Color();
  const top = J.neck.y + 0.07 * S, tucked = spec.tuckNeck > 0.05, rows = [[-0.03, 0.9], [0, tucked ? 0.88 : 0.985], [0.25, tucked ? 0.8 : 0.96], [0.55, 0], [1, 0]];
  rows.forEach(([f, k], j) => {
    for (let i = 0; i <= N; i++) {
      const n = i % N, a = ((n + 0.5) / N) * Math.PI * 2, y0 = R.y[n];
      const y = f < 0 ? y0 + f * S : y0 + (top - y0) * f, m = j < 3 ? 0 : 1;
      const r = m ? r1 + (Math.min(R.r[n], r1 * 1.2) - r1) * (1 - f) : R.r[n] * k, z = m ? R.z + (-0.02 * S - R.z) * f : R.z;
      pos.push(Math.sin(a) * r, y - J.hip.y, z + Math.cos(a) * r);
      if (R.col) c.setRGB(R.col[n][0] / 255, R.col[n][1] / 255, R.col[n][2] / 255, THREE.SRGBColorSpace).lerp(base, Math.max(0, f) * 0.8); else c.copy(base);
      col.push(c.r, c.g, c.b);
    }
  });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function limb(mat, rTop, rBot, len, seg = 6) {
  const g = new THREE.Group();
  const m = cyl(rTop, rBot, len, seg, mat);
  m.position.y = -len / 2;
  g.add(m);
  return g;
}

// ------------------------------------------------------------------ HD figure helpers
/** Tapered capsule hanging from its pivot: y = 0 at the top joint down to y = -len, rounded at both ends. */
function taperGeo(rt, rb, len, seg = 16) {
  return G(`tp${rt},${rb},${len},${seg}`, () => {
    const pts = [], n = 5;
    for (let i = 0; i <= n; i++) { const a = (Math.PI / 2) * (i / n); pts.push(new THREE.Vector2(rt * Math.sin(a), rt * 0.45 * Math.cos(a))); }
    for (let i = 1; i <= n; i++) { const a = (Math.PI / 2) * (i / n); pts.push(new THREE.Vector2(rb * Math.cos(a), -len - rb * 0.45 * Math.sin(a))); }
    return new THREE.LatheGeometry(pts, seg);
  });
}
const taper = (rt, rb, len, mat, seg) => new THREE.Mesh(taperGeo(rt, rb, len, seg), mat);
/** Unit sphere with a gentle jaw: the lower front narrows toward the chin and juts forward a little. */
function jawDeform(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) { const k = -y; x *= 1 - 0.28 * k; if (z > 0) z += 0.07 * k * z; y *= 1 + 0.06 * k; }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
const ell = (rx, ry, rz, mat, wseg = 20, hseg = 14) => {
  const m = new THREE.Mesh(G(`sph${wseg},${hseg}`, () => new THREE.SphereGeometry(1, wseg, hseg)), mat);
  m.scale.set(rx, ry, rz);
  return m;
};
/** Torso profile (radius, height) from waist to shoulders, revolved and then squashed to an ellipse. */
/** A sweatband that follows a sculpted head: measures the head all the way round at height y (0..1). */
function bandGeo(head, y, half = 0.034) {
  const N = 48, P = head.attributes.position, tilt = 0.12;
  const bins = Array.from({ length: N }, () => []);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    if (Math.abs(P.getY(i) - (y + z * tilt)) > half) continue;
    bins[Math.floor(((Math.atan2(z, x) / (Math.PI * 2)) + 1) * N) % N].push(Math.hypot(x, z));
  }
  let r = bins.map((b) => (b.sort((p, q) => p - q), b.length ? b[Math.floor((b.length - 1) * 0.85)] : 0));
  r = r.map((v, i) => { for (let k = 1; !v && k < N; k++) v = r[(i + k) % N]; return v; });
  for (let pass = 0; pass < 3; pass++) r = r.map((v, i) => (r[(i + N - 1) % N] + v * 2 + r[(i + 1) % N]) / 4);
  const ring = [[-1, -0.012], [-0.92, 0.006], [-0.4, 0.013], [0.4, 0.013], [0.92, 0.006], [1, -0.012]];
  const pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = ((i % N) + 0.5) / N * Math.PI * 2;
    for (const [v, out] of ring) { const q = r[i % N] + out, z = Math.sin(a) * q; pos.push(Math.cos(a) * q, y + z * tilt + v * half, z); }
  }
  const W = ring.length;
  for (let i = 0; i < N; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function torsoGeo(key, prof) {
  return G('torso' + key, () => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24));
}
const shade = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return c.getHex(); };

// How closed each hand is in a pose, [left, right]: 0 flat, 1 a fist. 'point' puts the index finger out.
// A hand holding a gun always grips it.
const RELAXED = 0.22;
const HANDS = {
  aim: [0.6, 0.9], aim1: [RELAXED, 0.9], cross: [0.35, 0.35], point: [RELAXED, 'point'], slam: [1, 1], shrug: [0, 0], hips: [0.4, 0.4],
  raise: [0, 0], wave: [RELAXED, 0], holdHostage: [0.7, 0.9], elbow: [1, 1], cuff: [0.7, 0.7], kick: [1, 1], carry: [0.5, 0.5], phone: [RELAXED, 0.85],
  flail: [0.1, 0.1], dive: [0.1, 0.1], diveAim: [0.1, 0.9], aeroUp: [0, 0], aeroLeft: [0, 0], aeroRight: [0, 0], aeroDown: [0, 0], aeroClap: [0.05, 0.05], aeroFlex: [1, 1],
};
const FIST = [1.25, 1.6, 0.9];      // knuckle, middle joint, fingertip joint (radians) when fully closed

export class Rig {
  constructor(spec) {
    this.spec = spec;
    this.t = Math.random() * 10;
    this.phase = 0;
    this.flashT = 0;
    const S = spec.scale ?? 1, W = spec.girth ?? 1, SH = spec.shoulders ?? 1;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const m = (this.mats = {
      skin: L(spec.skin), jacket: L(spec.jacket), shirt: L(spec.shirt), pants: L(spec.pants),
      shoes: L(spec.shoes ?? 0x1e1a18), hair: L(spec.hair ?? 0x222222),
    });
    if (HD_ASSETS && spec.hd) {
      const fig = spec.figure ? figure(spec.figure) : null;
      if (fig) this.buildSkinned(spec, fig, fig.whole ? 1 : S);
      else this.buildHD(spec, S, W, SH);
      this.finishRig(spec, S);
      if (this.skin) this.syncSkin();
      return;
    }
    const legLen = 0.9 * S;
    this.hips = new THREE.Group();
    this.hips.position.y = legLen;
    this.body.add(this.hips);

    const hipW = 0.12 * S * W;
    this.legL = limb(m.pants, 0.105 * S * W, 0.08 * S, legLen - 0.05 * S);
    this.legR = limb(m.pants, 0.105 * S * W, 0.08 * S, legLen - 0.05 * S);
    this.legL.position.x = hipW; this.legR.position.x = -hipW;
    for (const leg of [this.legL, this.legR]) {
      const shoe = box(0.14 * S, 0.09 * S, 0.27 * S, m.shoes);
      shoe.position.set(0, -(legLen - 0.06 * S), 0.05 * S);
      leg.add(shoe);
      if (spec.legWarmers && !(spec.oneLegWarmer && leg === this.legR)) {
        // the clue: big fuzzy leg warmers bunched over the shins
        const lw = cyl(0.1 * S * W, 0.11 * S, 0.36 * S, 7, L(spec.legWarmers));
        lw.position.y = -(legLen - 0.27 * S);
        leg.add(lw);
        for (const yy of [0.12, 0.24]) {
          const ring = cyl(0.112 * S * W, 0.112 * S * W, 0.025 * S, 7, L(spec.legWarmersStripe ?? 0xffffff));
          ring.position.y = -(legLen - yy * S - 0.1 * S);
          leg.add(ring);
        }
      }
      this.hips.add(leg);
    }
    const pantsTop = box(0.42 * S * W, 0.16 * S, 0.25 * S * W, m.pants);
    pantsTop.position.y = 0.02 * S;
    this.hips.add(pantsTop);

    // torso
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const tw = 0.46 * S * W * SH, th = 0.6 * S, td = 0.27 * S * W;
    const chest = box(tw, th, td, m.jacket);
    chest.position.y = th / 2 + 0.06 * S;
    this.torso.add(chest);
    const front = td / 2 + 0.004;
    const shirt = box(0.15 * S, th * 0.82, 0.02, m.shirt);
    shirt.position.set(0, th * 0.58 + 0.06 * S, front);
    this.torso.add(shirt);
    if (spec.tie) {
      const tie = box(0.06 * S, th * 0.62, 0.02, L(spec.tie));
      tie.position.set(0, th * 0.52 + 0.06 * S, front + 0.012);
      this.torso.add(tie);
    }
    if (spec.suspenders) {
      for (const sx of [-1, 1]) {
        const s = box(0.04 * S, th, 0.02, L(spec.suspenders));
        s.position.set(sx * tw * 0.27, th / 2 + 0.06 * S, front + 0.006);
        this.torso.add(s);
      }
    }
    if (spec.stripes) {
      for (const sx of [-1, 1]) {
        const s = box(0.03, th * 0.9, td + 0.01, L(0xffffff));
        s.position.set(sx * (tw / 2 - 0.01), th / 2 + 0.06 * S, 0);
        this.torso.add(s);
      }
    }
    if (spec.chain) {
      const chain = new THREE.Mesh(G('chain', () => new THREE.TorusGeometry(0.09, 0.012, 4, 10)), M(0xffcc33, { emissive: 0x553300 }));
      chain.position.set(0, th * 0.78 + 0.06 * S, front + 0.012);
      this.torso.add(chain);
    }
    if (spec.collar) {
      for (const sx of [-1, 1]) {
        const c = box(0.12 * S, 0.03, 0.16 * S, m.jacket);
        c.position.set(sx * 0.1 * S, th + 0.05 * S, td * 0.25);
        c.rotation.z = sx * 0.5;
        this.torso.add(c);
      }
    }
    if (spec.pads) {
      for (const sx of [-1, 1]) {
        const p = box(0.17 * S, 0.08 * S, td * 1.05, m.jacket);
        p.position.set(sx * (tw / 2 + 0.03), th + 0.03 * S, 0);
        this.torso.add(p);
      }
    }
    const neck = cyl(0.055 * S, 0.06 * S, 0.1 * S, 6, m.skin);
    neck.position.y = th + 0.1 * S;
    this.torso.add(neck);

    // head
    this.head = new THREE.Group();
    this.head.position.y = th + 0.12 * S;
    this.torso.add(this.head);
    const hw = 0.25 * S, hh = 0.29 * S, hd = 0.27 * S;
    const faceMat = new THREE.MeshLambertMaterial({ map: faceTex({ skin: spec.skin, hair: spec.hair, ...spec.face }) });
    const topMat = spec.hairStyle === 'bald' ? m.skin : m.hair;
    const backMat = spec.hairStyle === 'bald' ? m.skin : m.hair;
    const headMesh = new THREE.Mesh(G(`head${hw},${hh},${hd}`, () => new THREE.BoxGeometry(hw, hh, hd)), [m.skin, m.skin, topMat, m.skin, faceMat, backMat]);
    headMesh.position.y = hh / 2;
    this.head.add(headMesh);
    this.mats.face = faceMat;
    this.buildHair(spec, hw, hh, hd, S);
    if (spec.sweatband) {
      const band = box(hw + 0.035, 0.05 * S, hd + 0.035, L(spec.sweatband));
      band.position.y = hh * 0.82;
      this.head.add(band);
    }

    // arms
    const armLen = 0.31 * S, foreLen = 0.28 * S;
    const shX = tw / 2 + 0.055 * S, shY = th + 0.0 * S;
    const mkArm = (side) => {
      const sh = limb(m.jacket, 0.07 * S * (spec.girth ? W * 0.95 : 1), 0.062 * S, armLen);
      sh.position.set(side * shX, shY, 0);
      const el = limb(m.jacket, 0.06 * S, 0.052 * S, foreLen);
      el.position.y = -armLen;
      sh.add(el);
      const hand = box(0.075 * S, 0.1 * S, 0.085 * S, m.skin);
      hand.position.y = -foreLen - 0.04 * S;
      el.add(hand);
      const handPivot = new THREE.Group();
      handPivot.position.y = -foreLen - 0.04 * S;
      el.add(handPivot);
      this.torso.add(sh);
      return { sh, el, hand: handPivot };
    };
    const aL = mkArm(1), aR = mkArm(-1);
    this.armL = aL.sh; this.elL = aL.el; this.armR = aR.sh; this.elR = aR.el;
    this.handR = aR.hand; this.handL = aL.hand;

    this.finishRig(spec, S);
  }

  finishRig(spec, S) {
    // gun (barrel points along -Y of the forearm so it follows the arm)
    this.gun = new THREE.Group();
    this.muzzle = new THREE.Object3D();
    if (spec.gun) this.buildGun(spec.gun, S);
    this.handR.add(this.gun);

    this.shadow = blobShadow(0.9 * S, 0.9 * S);
    this.root.add(this.shadow);

    this.cur = { armL: [0, 0, 0.12], armR: [0, 0, -0.12], elL: -0.2, elR: -0.2, legL: 0, legR: 0, torso: [0, 0, 0] };
  }

  /**
   * AI-generated, auto-rigged body (figures.js): the Rig's joints go where the body's joints were measured, and a
   * SkinnedMesh follows them, so all poses work as before. The sculpted head sits on the neck.
   */
  buildSkinned(spec, fig, S) {
    const J = fig.joints;
    this.hips = new THREE.Group(); this.hips.position.copy(J.hip); this.body.add(this.hips);
    const rel = (p) => p.clone().sub(J.hip);
    this.legL = new THREE.Group(); this.legL.position.copy(rel(J.legL));
    this.legR = new THREE.Group(); this.legR.position.copy(rel(J.legR));
    this.hips.add(this.legL, this.legR);
    this.torso = new THREE.Group(); this.hips.add(this.torso);
    this.head = new THREE.Group();
    // the sculpted head's short neck stub tucks into the body's neck (its chin lands where the generated chin was)
    const headY = fig.whole ? J.neck.y : J.neck.y + 0.075 * S - (spec.headDrop ?? 0.055) * S;
    this.head.position.set(0, headY - J.hip.y, 0);
    this.torso.add(this.head);
    if (fig.whole) this.body.scale.setScalar(spec.bodyScale ?? rand(0.97, 1.03));
    else {
      this.buildHDHead(spec, S);
      this.torso.add(neckMesh(fig, spec, S, J));
      if (spec.tuckNeck && this.sculpt && fig.collar) tuckNeck(this.sculpt, fig.collar, headY, spec.tuckNeck);
    }
    const mkArm = (shP, elP, wrP) => {
      const sh = new THREE.Group(); sh.position.copy(rel(shP));
      const el = new THREE.Group(); el.position.set(0, -shP.distanceTo(elP), 0); sh.add(el);
      const hand = new THREE.Group(); hand.position.set(0, -elP.distanceTo(wrP) - 0.035 * S, 0); el.add(hand);
      this.torso.add(sh);
      return { sh, el, hand };
    };
    const aL = mkArm(J.shL, J.elL, J.wrL), aR = mkArm(J.shR, J.elR, J.wrR);
    this.armL = aL.sh; this.elL = aL.el; this.armR = aR.sh; this.elR = aR.el;
    this.handL = aL.hand; this.handR = aR.hand;
    // finger joints; anything held sits in the palm, just behind the knuckles
    this.fingers = {};
    const fingerGroups = {};
    for (const s of ['L', 'R']) {
      const h = fig.hand[s], el = s === 'L' ? this.elL : this.elR, pivot = s === 'L' ? this.handL : this.handR;
      const chain = (k) => [0, 1, 2].reduce((par, j) => {
        const g = new THREE.Group();
        if (h) g.position.copy(h.joints[j]).sub(j ? h.joints[j - 1] : new THREE.Vector3());
        par.add(g); fingerGroups[`${k}${s}${j + 1}`] = g;
        return g;
      }, el);
      chain('f'); chain('i');
      const th = (fingerGroups[`th${s}`] = new THREE.Group());
      if (h) { th.position.copy(h.thumb); pivot.position.copy(h.palm); pivot.position.x += (s === 'L' ? -1 : 1) * 0.02 * S; }
      el.add(th);
      const g = fingerGroups;
      this.fingers[s] = { f: [g[`f${s}1`], g[`f${s}2`], g[`f${s}3`]], i: [g[`i${s}1`], g[`i${s}2`], g[`i${s}3`]], th, close: RELAXED, index: RELAXED };
    }

    // bind pose: each bone at its measured joint, limbs pointing the way they point in the A-pose
    const limb = (from, to) => new THREE.Matrix4().compose(from, _q2.setFromUnitVectors(_down, to.clone().sub(from).normalize()).clone(), new THREE.Vector3(1, 1, 1));
    const at = (p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z);
    const bind = {
      hips: at(J.hip), torso: at(J.hip), head: at(new THREE.Vector3(0, headY, 0)),
      armL: limb(J.shL, J.elL), elL: limb(J.elL, J.wrL), armR: limb(J.shR, J.elR), elR: limb(J.elR, J.wrR),
      legL: limb(J.legL, J.ankleL), legR: limb(J.legR, J.ankleR),
    };
    for (const s of ['L', 'R']) {
      const el = bind[`el${s}`], h = fig.hand[s];
      const joint = (v) => el.clone().multiply(at(v));
      for (let j = 0; j < 3; j++) bind[`f${s}${j + 1}`] = bind[`i${s}${j + 1}`] = h ? joint(h.joints[j]) : el;
      bind[`th${s}`] = h ? joint(h.thumb) : el;
    }
    for (const s of ['L', 'R']) for (let j = 1; j < 5; j++) bind[`a${s}${j}`] = bind[`arm${s}`];
    this.shoulders = ['L', 'R'].map((s) => ({ arm: this[`arm${s}`], at: this[`arm${s}`].position.clone(), q0: new THREE.Quaternion().setFromRotationMatrix(bind[`arm${s}`]), first: BONES.indexOf(`a${s}1`) }));
    const bones = BONES.map(() => new THREE.Bone());
    for (const b of bones) b.matrixWorldAutoUpdate = false;
    const inverses = BONES.map((k) => bind[k].clone().invert());
    const mat = fig.mat.clone();
    const sm = new THREE.SkinnedMesh(fig.geo, mat);
    sm.bindMode = 'detached';
    sm.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
    sm.frustumCulled = false;
    this.root.add(sm);
    const groups = { hips: this.hips, torso: this.torso, head: this.head, armL: this.armL, elL: this.elL, armR: this.armR, elR: this.elR, legL: this.legL, legR: this.legR, ...fingerGroups };
    this.skin = { sm, bones, groups: BONES.map((k) => groups[k]) };
    this.mats.jacket = mat; // hit flashes tint the body
  }

  /** Close or open the hands for the pose; a hand with something in it grips, index finger on the trigger. */
  poseHands(poseName, k) {
    const want = HANDS[poseName] || [RELAXED, RELAXED];
    for (const s of ['L', 'R']) {
      const F = this.fingers[s], w = want[s === 'L' ? 0 : 1];
      const armed = s === 'R' && this.gun.visible && this.gun.children.length > 0;
      const close = armed || this.holding === s ? 0.92 : w === 'point' ? 1 : w;
      const index = armed || this.holding === s ? 0.42 : w === 'point' ? 0 : w;
      F.close += (close - F.close) * k; F.index += (index - F.index) * k;
      const dir = s === 'L' ? -1 : 1;      // the palms face the body
      for (let j = 0; j < 3; j++) { F.f[j].rotation.z = dir * FIST[j] * F.close; F.i[j].rotation.z = dir * FIST[j] * F.index; }
      F.th.rotation.z = -dir * 0.25 * F.close;
    }
  }

  /** Copy the joint groups' transforms (relative to the root) into the skin's bones. */
  syncSkin() {
    const k = this.skin;
    this.root.updateMatrixWorld(true);
    _inv.copy(this.root.matrixWorld).invert();
    for (let i = 0; i < k.bones.length; i++) if (k.groups[i]) k.bones[i].matrixWorld.multiplyMatrices(_inv, k.groups[i].matrixWorld);
    // The shoulders: split the arm's turn into a swing (where it points) and a twist (about its own length). Half the
    // swing goes at the shoulder and the twist is spread down the upper arm, so a raised arm doesn't wring the sleeve.
    _inv.multiply(this.torso.matrixWorld);
    for (const { arm, q0, first } of this.shoulders) {
      const u = _s1.copy(_down).applyQuaternion(q0), v = _s2.copy(_down).applyQuaternion(arm.quaternion);
      const swing = _qa.setFromUnitVectors(u, v);
      const tw = _qb.copy(swing).invert().multiply(arm.quaternion).multiply(_qc.copy(q0).invert());
      let ang = 2 * Math.atan2(tw.x * u.x + tw.y * u.y + tw.z * u.z, tw.w);
      if (ang > Math.PI) ang -= Math.PI * 2; else if (ang < -Math.PI) ang += Math.PI * 2;
      for (let j = 0; j < 4; j++) {
        if (j === 0) _qc.identity().slerp(swing, 0.5);
        else _qc.copy(swing).multiply(_qd.setFromAxisAngle(u, (ang * (j - 1)) / 3));
        k.bones[first + j].matrixWorld.compose(arm.position, _qc.multiply(q0), _one).premultiply(_inv);
      }
    }
  }

  /**
   * HD figure: the same joints, pivots and proportions as the classic rig (so every pose and animation still
   * fits), with sculpted parts: a rounded head with a jaw, nose, ears and painted face, styled hair, a shaped
   * torso with a real jacket and lapels, tapered limbs, hands with thumbs, belt and shoes.
   */
  buildHD(spec, S, W, SH) {
    const m = this.mats;
    const cloth = (mat, name, r = 3) => { if (mat !== m.skin) { mat.map = texR(name, r, r); mat.needsUpdate = true; } };
    if (spec.jacket !== spec.skin) cloth(m.jacket, spec.jacketTex || 'fabric', spec.jacketTex === 'corduroy' ? 2 : 3);
    cloth(m.pants, 'fabric', 3); cloth(m.shirt, 'fabric', 4);
    const bare = spec.jacket === spec.skin;       // sleeveless (leotard / tank top)
    const track = spec.jacket === spec.shirt;     // track suit: no lapels, a zip
    const legLen = 0.9 * S;
    this.hips = new THREE.Group();
    this.hips.position.y = legLen;
    this.body.add(this.hips);

    // pelvis and belt
    const hipW = 0.12 * S * W;
    const pelvis = ell(0.2 * S * W, 0.11 * S, 0.13 * S * W, m.pants);
    pelvis.position.y = 0.0;
    this.hips.add(pelvis);
    if (!bare && !track) {
      const belt = new THREE.Mesh(G('beltRing', () => new THREE.CylinderGeometry(1, 1, 1, 28, 1, true)), M(0x3a2414, { side: THREE.DoubleSide }));
      belt.scale.set(0.205 * S * W, 0.035 * S, 0.135 * S * W); belt.position.y = 0.07 * S;
      this.hips.add(belt);
      const buckle = box(0.05 * S, 0.035 * S, 0.012 * S, M(0xd8b048, { emissive: 0x2a2000 }));
      buckle.position.set(0, 0.07 * S, 0.136 * S * W);
      this.hips.add(buckle);
    }

    // legs
    this.legL = new THREE.Group(); this.legR = new THREE.Group();
    this.legL.position.x = hipW; this.legR.position.x = -hipW;
    for (const leg of [this.legL, this.legR]) {
      const thigh = taper(0.1 * S * W, 0.072 * S, legLen - 0.12 * S, m.pants);
      leg.add(thigh);
      const cuff = cyl(0.074 * S, 0.08 * S, 0.06 * S, 12, m.pants);
      cuff.position.y = -(legLen - 0.12 * S);
      leg.add(cuff);
      const shoe = new THREE.Group();
      const sole = box(0.115 * S, 0.06 * S, 0.22 * S, m.shoes); sole.position.set(0, 0, 0.0);
      const toe = ell(0.06 * S, 0.042 * S, 0.075 * S, m.shoes); toe.position.set(0, 0.005 * S, 0.1 * S);
      const heel = box(0.105 * S, 0.035 * S, 0.06 * S, M(shade(spec.shoes ?? 0x1e1a18, 0.6))); heel.position.set(0, -0.03 * S, -0.08 * S);
      shoe.add(sole, toe, heel);
      shoe.position.set(0, -(legLen - 0.045 * S), 0.045 * S);
      leg.add(shoe);
      if (spec.legWarmers && !(spec.oneLegWarmer && leg === this.legR)) {
        const lw = taper(0.092 * S * W, 0.098 * S, 0.3 * S, L(spec.legWarmers), 14);
        lw.position.y = -(legLen - 0.42 * S);
        leg.add(lw);
        for (const yy of [0.14, 0.26]) {
          const ring = cyl(0.1 * S * W, 0.1 * S * W, 0.025 * S, 14, L(spec.legWarmersStripe ?? 0xffffff));
          ring.position.y = -(legLen - yy * S - 0.08 * S);
          leg.add(ring);
        }
      }
      this.hips.add(leg);
    }

    // torso: shaped body in the jacket (or top), shirt and lapels on the front
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const tw = 0.46 * S * W * SH, th = 0.6 * S, td = 0.27 * S * W;
    const prof = [[0, 0.02], [0.84, 0.03], [0.82, 0.22], [0.9, 0.55], [0.98, 0.76], [1.0, 0.88], [0.95, 0.95], [0.7, 1.01], [0.28, 1.04], [0, 1.05]];
    const torsoMat = bare ? m.shirt : m.jacket;
    const body = new THREE.Mesh(torsoGeo('hd', prof), torsoMat);
    body.scale.set(tw / 2, th, td / 2);
    body.position.y = 0.06 * S;
    this.torso.add(body);
    const front = td / 2;
    const yAt = (f) => 0.06 * S + th * f;
    if (bare) {
      // leotard / tank top: the body shape already carries it
    } else if (track) {
      const zip = box(0.012 * S, th * 0.82, 0.01, M(0xd8d8e0)); zip.position.set(0, yAt(0.5), front * 0.97 + 0.004); this.torso.add(zip);
      const col = cyl(0.075 * S, 0.085 * S, 0.06 * S, 16, m.jacket); col.position.y = yAt(1.0); this.torso.add(col);
    } else {
      // shirt V between the lapels
      const v = new THREE.Shape();
      v.moveTo(-0.085 * S, 0); v.lineTo(0.085 * S, 0); v.lineTo(0, -0.27 * S); v.closePath();
      const bib = new THREE.Mesh(G('bibV' + S, () => new THREE.ShapeGeometry(v)), m.shirt);
      bib.position.set(0, yAt(1.0) - 0.005 * S, front * 0.9 + 0.012 * S);
      bib.rotation.x = -0.12;
      this.torso.add(bib);
      const lapelMat = M(shade(spec.jacket, 0.82));
      for (const sx of [-1, 1]) {
        const lp = box(0.05 * S, 0.3 * S, 0.016 * S, lapelMat);
        lp.position.set(sx * 0.052 * S, yAt(0.84), front * 0.92 + 0.016 * S);
        lp.rotation.z = sx * 0.3; lp.rotation.x = -0.1;
        this.torso.add(lp);
        const btn = cyl(0.012 * S, 0.012 * S, 0.008 * S, 10, M(0x2a1a10)); btn.rotation.x = Math.PI / 2;
        if (sx > 0) { btn.position.set(0.005 * S, yAt(0.38), front * 0.95 + 0.006 * S); this.torso.add(btn); }
      }
      if (spec.tie) { const tie = box(0.05 * S, th * 0.5, 0.012 * S, L(spec.tie)); tie.position.set(0, yAt(0.72), front * 0.95 + 0.02 * S); this.torso.add(tie); }
      // open collar points
      for (const sx of [-1, 1]) {
        const cp = box(0.07 * S, 0.012 * S, 0.06 * S, m.shirt);
        cp.position.set(sx * 0.05 * S, yAt(1.0) + 0.012 * S, front * 0.75);
        cp.rotation.set(-0.5, sx * 0.4, sx * -0.5);
        this.torso.add(cp);
      }
    }
    if (spec.pads) for (const sx of [-1, 1]) { const pd = ell(0.075 * S, 0.026 * S, td * 0.42, m.jacket); pd.position.set(sx * (tw / 2 - 0.03 * S), th + 0.02 * S, 0); this.torso.add(pd); }
    if (spec.chain) { const chain = new THREE.Mesh(G('chainHD', () => new THREE.TorusGeometry(0.085, 0.01, 6, 20)), M(0xffcc33, { emissive: 0x553300 })); chain.position.set(0, yAt(0.86), front * 0.9 + 0.01); chain.rotation.x = -0.2; this.torso.add(chain); }
    const neck = taper(0.052 * S, 0.058 * S, 0.12 * S, m.skin, 14);
    neck.position.y = th + 0.17 * S;
    this.torso.add(neck);

    // head
    this.head = new THREE.Group();
    this.head.position.y = th + 0.12 * S;
    this.torso.add(this.head);
    this.buildHDHead(spec, S);

    // arms: shoulder ball, tapered sleeves, shirt cuff, hand with a thumb
    const armLen = 0.31 * S, foreLen = 0.28 * S;
    const shX = tw / 2 + 0.045 * S, shY = th;
    const sleeve = m.jacket;
    const mkArm = (side) => {
      const sh = new THREE.Group();
      sh.position.set(side * shX, shY, 0);
      const delt = ell(0.06 * S * W, 0.056 * S, 0.062 * S * W, sleeve); delt.position.set(-side * 0.018 * S, -0.03 * S, 0); sh.add(delt);
      sh.add(taper(0.064 * S * W, 0.055 * S, armLen + 0.012 * S, sleeve));
      const el = new THREE.Group();
      el.position.y = -armLen;
      sh.add(el);
      el.add(taper(0.058 * S, 0.046 * S, foreLen - 0.035 * S, sleeve));
      if (spec.stripes) {
        // track-suit stripes down the outside of each sleeve
        const white = M(0xffffff);
        const s1 = box(0.012 * S, armLen, 0.018 * S, white); s1.position.set(side * 0.061 * S * W, -armLen / 2, 0); sh.add(s1);
        const s2 = box(0.012 * S, foreLen - 0.04 * S, 0.016 * S, white); s2.position.set(side * 0.051 * S, -(foreLen - 0.04 * S) / 2, 0); el.add(s2);
      }
      if (!bare) { const cf = cyl(0.046 * S, 0.046 * S, 0.03 * S, 12, track ? m.jacket : m.shirt); cf.position.y = -foreLen + 0.025 * S; el.add(cf); }
      const palm = ell(0.036 * S, 0.05 * S, 0.024 * S, m.skin, 14, 10); palm.position.y = -foreLen - 0.025 * S; el.add(palm);
      const fingers = ell(0.034 * S, 0.035 * S, 0.02 * S, m.skin, 12, 8); fingers.position.set(0, -foreLen - 0.072 * S, 0.004 * S); el.add(fingers);
      const thumb = taper(0.013 * S, 0.011 * S, 0.035 * S, m.skin, 8);
      thumb.position.set(-side * 0.026 * S, -foreLen - 0.01 * S, 0.012 * S); thumb.rotation.set(0.5, 0, -side * 0.5); el.add(thumb);
      const handPivot = new THREE.Group();
      handPivot.position.y = -foreLen - 0.04 * S;
      el.add(handPivot);
      this.torso.add(sh);
      return { sh, el, hand: handPivot };
    };
    const aL = mkArm(1), aR = mkArm(-1);
    this.armL = aL.sh; this.elL = aL.el; this.armR = aR.sh; this.elR = aR.el;
    this.handR = aR.hand; this.handL = aL.hand;
  }

  /** Rounded head with jaw, nose, ears and the painted face on a matching curved patch; styled hair. */
  buildHDHead(spec, S) {
    const m = this.mats;
    const hh = 0.29 * S;
    const R = [0.124 * S, 0.15 * S, 0.135 * S];
    const cy = hh * 0.5;
    const proc = (this.procHead = new THREE.Group());
    this.head.add(proc);
    const skull = new THREE.Mesh(G('skullHD', () => jawDeform(new THREE.SphereGeometry(1, 28, 20))), m.skin);
    skull.scale.set(...R); skull.position.y = cy;
    proc.add(skull);
    const faceMat = new THREE.MeshLambertMaterial({ map: faceTex({ skin: spec.skin, hair: spec.hair, ...spec.face }), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mats.face = faceMat;
    const patch = new THREE.Mesh(G('facePatchHD', () => jawDeform(new THREE.SphereGeometry(1, 24, 18, Math.PI / 2 - 0.95, 1.9, 0.62, 1.55))), faceMat);
    patch.scale.set(R[0] * 1.004, R[1] * 1.004, R[2] * 1.004); patch.position.y = cy;
    proc.add(patch);
    const nose = new THREE.Mesh(G('noseHD', () => new THREE.ConeGeometry(1, 1, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4)), m.skin);
    nose.scale.set(0.017 * S, 0.026 * S, 0.042 * S);
    nose.position.set(0, cy - 0.012 * S, R[2] * 0.97);
    nose.rotation.x = 0.35;
    proc.add(nose);
    for (const sx of [-1, 1]) { const ear = ell(0.014 * S, 0.032 * S, 0.024 * S, m.skin, 10, 8); ear.position.set(sx * R[0] * 0.98, cy + 0.0, -0.01 * S); proc.add(ear); }
    this.buildHDHair(spec, S, R, cy, proc);
    // the AI-sculpted head, when it loaded, replaces the code-built one (same place on the neck)
    const sculpt = spec.headModel ? headMesh(spec.headModel) : null;
    if (sculpt) {
      const H = (spec.headHeight ?? (this.skin || spec.figure ? 0.39 : 0.42)) * S;
      sculpt.scale.setScalar(H);
      sculpt.position.set(0, -0.075 * S, spec.headZ ?? 0.0);
      this.head.add(sculpt);
      proc.visible = false;
      this.sculpt = sculpt;
    }
    if (spec.sweatband && !(sculpt && spec.bandInHead)) {
      const band = new THREE.Mesh(sculpt ? G(`band-${spec.headModel}`, () => bandGeo(sculpt.geometry, spec.bandAt ?? 0.72))
        : G('bandHD', () => new THREE.TorusGeometry(1, 0.15, 8, 28).rotateX(Math.PI / 2)), L(spec.sweatband));
      if (sculpt) { band.scale.copy(sculpt.scale); band.position.copy(sculpt.position); }
      else { band.scale.set(R[0] * 1.02, R[1] * 0.2, R[2] * 1.02 * 1.05); band.position.y = cy + R[1] * 0.52; }
      this.head.add(band);
    }
  }

  buildHDHair(spec, S, R, cy, parent) {
    const hm = this.mats.hair;
    const cap = (sx, sy, sz, tilt, thetaLen = 1.25) => {
      const c = new THREE.Mesh(G('hairCap' + thetaLen, () => new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, thetaLen)), hm);
      c.scale.set(R[0] * sx, R[1] * sy, R[2] * sz); c.position.y = cy; c.rotation.x = tilt;
      parent.add(c); return c;
    };
    const blob = (rx, ry, rz, x, y, z, rot = 0) => { const b = ell(rx, ry, rz, hm, 16, 12); b.position.set(x, y, z); b.rotation.x = rot; parent.add(b); return b; };
    switch (spec.hairStyle) {
      case 'mullet':
        cap(1.07, 1.06, 1.09, -0.32);                                   // neat on top, hairline back off the forehead
        blob(R[0] * 0.92, R[1] * 0.7, R[2] * 0.55, 0, cy - R[1] * 0.38, -R[2] * 0.62, 0.15);   // the party in the back
        blob(R[0] * 0.75, R[1] * 0.45, R[2] * 0.4, 0, cy - R[1] * 0.85, -R[2] * 0.55, 0.3);
        for (const sx of [-1, 1]) blob(R[0] * 0.12, R[1] * 0.3, R[2] * 0.22, sx * R[0] * 0.96, cy + R[1] * 0.1, R[2] * 0.15); // sideburns
        break;
      case 'feathered':
        cap(1.2, 1.18, 1.18, -0.22, 1.35);                              // big 80s volume
        blob(R[0] * 1.08, R[1] * 0.95, R[2] * 0.65, 0, cy - R[1] * 0.3, -R[2] * 0.55, 0.1);   // back
        for (const sx of [-1, 1]) blob(R[0] * 0.38, R[1] * 0.72, R[2] * 0.75, sx * R[0] * 0.92, cy - R[1] * 0.15, -R[2] * 0.05, 0); // wings past the jaw
        blob(R[0] * 1.0, R[1] * 0.3, R[2] * 0.5, 0, cy + R[1] * 0.7, R[2] * 0.42, -0.55);   // feathered bangs swept across
        break;
      default: {
        // other styles keep the classic hair pieces, sized for the same head
        const hw = 0.25 * S, hh = 0.29 * S, hd = 0.27 * S;
        const before = this.head.children.length;
        this.buildHair(spec, hw, hh, hd, S);
        for (const c of this.head.children.slice(before)) parent.add(c);
      }
    }
  }

  buildHair(spec, hw, hh, hd, S) {
    const hm = this.mats.hair;
    const add = (w, h, d, x, y, z, mat = hm) => { const b = box(w, h, d, mat); b.position.set(x, y, z); this.head.add(b); return b; };
    switch (spec.hairStyle) {
      case 'mullet':
        add(hw + 0.03, 0.07 * S, hd + 0.02, 0, hh + 0.02 * S, -0.005);
        add(hw + 0.02, 0.38 * S, 0.07 * S, 0, hh * 0.35, -hd / 2 - 0.025 * S);
        add(0.03, 0.14 * S, hd * 0.7, hw / 2 + 0.012, hh * 0.72, -0.03 * S);
        add(0.03, 0.14 * S, hd * 0.7, -hw / 2 - 0.012, hh * 0.72, -0.03 * S);
        break;
      case 'feathered':
        add(hw + 0.12 * S, 0.13 * S, hd + 0.08 * S, 0, hh + 0.04 * S, -0.02 * S);
        add(hw + 0.14 * S, 0.44 * S, 0.14 * S, 0, hh * 0.45, -hd / 2 - 0.04 * S);
        add(0.07 * S, 0.36 * S, hd * 0.85, hw / 2 + 0.045 * S, hh * 0.5, -0.03 * S);
        add(0.07 * S, 0.36 * S, hd * 0.85, -hw / 2 - 0.045 * S, hh * 0.5, -0.03 * S);
        add(hw + 0.06 * S, 0.06 * S, 0.05 * S, 0, hh - 0.01 * S, hd / 2 + 0.01 * S);
        break;
      case 'bald':
        add(hw + 0.02, 0.08 * S, hd * 0.5, 0, hh * 0.5, -hd * 0.27);
        add(0.025, 0.08 * S, hd * 0.6, hw / 2 + 0.01, hh * 0.5, -0.02);
        add(0.025, 0.08 * S, hd * 0.6, -hw / 2 - 0.01, hh * 0.5, -0.02);
        break;
      case 'pompadour':
        add(hw + 0.02, 0.17 * S, hd + 0.04 * S, 0, hh + 0.07 * S, 0.03 * S);
        add(hw + 0.02, 0.24 * S, 0.05 * S, 0, hh * 0.62, -hd / 2 - 0.02);
        add(0.03, 0.12 * S, 0.05 * S, hw / 2 + 0.01, hh * 0.45, 0.06 * S);
        add(0.03, 0.12 * S, 0.05 * S, -hw / 2 - 0.01, hh * 0.45, 0.06 * S);
        break;
      case 'slick':
        add(hw + 0.02, 0.05 * S, hd + 0.02, 0, hh + 0.01, -0.01);
        add(hw + 0.02, 0.14 * S, 0.04 * S, 0, hh * 0.72, -hd / 2 - 0.015);
        break;
      case 'buzz':
        add(hw + 0.01, 0.03 * S, hd + 0.01, 0, hh + 0.005, 0);
        break;
      case 'headband': {
        add(hw + 0.04, 0.08 * S, hd + 0.04, 0, hh + 0.03 * S, -0.01);
        add(hw + 0.03, 0.04 * S, hd + 0.03, 0, hh * 0.86, 0, M(0xff3333));
        add(hw + 0.03, 0.25 * S, 0.05 * S, 0, hh * 0.55, -hd / 2 - 0.02);
        break;
      }
      case 'cap': {
        const cm = M(spec.capColor ?? 0x2255aa);
        add(hw + 0.03, 0.09 * S, hd + 0.03, 0, hh + 0.03 * S, 0, cm);
        add(hw + 0.02, 0.02, 0.13 * S, 0, hh + 0.0, hd / 2 + 0.06 * S, cm);
        break;
      }
    }
  }

  buildGun(kind, S) {
    const steel = kind === 'magnum' ? M(0xd6d9de, { emissive: 0x222428 }) : kind === 'gold' ? M(0xffc533, { emissive: 0x553a00 }) : M(0x1c1c20);
    const grip = M(kind === 'magnum' ? 0x5a3418 : 0x111111);
    const len = kind === 'magnum' ? 0.34 : 0.2;
    const g = this.gun;
    if (this.skin) { this.buildGunHD(kind, S, steel, grip, len); return; }
    const handle = box(0.035, 0.05, 0.1, grip); handle.position.set(0, 0.0, 0.0); g.add(handle);
    const frame = box(0.045, 0.1, 0.07, steel); frame.position.set(0, -0.06, 0.04); g.add(frame);
    const barrel = box(0.032, len, 0.035, steel); barrel.position.set(0, -0.08 - len / 2, 0.055); g.add(barrel);
    if (kind === 'magnum') { const cyl6 = cyl(0.03, 0.03, 0.06, 6, steel); cyl6.position.set(0, -0.08, 0.055); g.add(cyl6); }
    this.muzzle.position.set(0, -0.1 - len, 0.055);
    g.add(this.muzzle);
    g.scale.setScalar(S);
  }

  /** A shaped side profile (y forward along -y, z up) with rounded edges, for the characters with real hands. */
  buildGunHD(kind, S, steel, grip, len) {
    const g = this.gun;
    const slab = (key, pts, w, mat, hole) => {
      const geo = G(`gun${kind}${key}`, () => {
        const sh = new THREE.Shape(pts.map(([f, u]) => new THREE.Vector2(f, u)));
        if (hole) sh.holes.push(new THREE.Path(hole.map(([f, u]) => new THREE.Vector2(f, u))));
        const b = 0.004;
        const e = new THREE.ExtrudeGeometry(sh, { depth: w - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 2 });
        e.translate(0, 0, -(w - b * 2) / 2);
        // shape x -> forward (-y), shape y -> up (+z), depth -> across (x)
        e.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
        return e;
      });
      const m = new THREE.Mesh(geo, mat); g.add(m); return m;
    };
    const rod = (r, l, f, u, mat, seg = 12) => { const c = cyl(r, r, l, seg, mat); c.position.set(0, -f, u); g.add(c); return c; };
    const top = kind === 'magnum' ? 0.1 + len : 0.245;
    slab('grip', [[-0.028, 0.045], [0.018, 0.045], [0.006, -0.062], [-0.046, -0.058]], 0.03, grip);
    slab('guard', [[0.012, 0.045], [0.078, 0.045], [0.07, 0.008], [0.014, 0.004]], 0.014, steel, [[0.02, 0.038], [0.068, 0.038], [0.062, 0.015], [0.021, 0.012]]);
    if (kind === 'magnum') {
      slab('frame', [[-0.035, 0.05], [-0.02, 0.085], [0.115, 0.085], [0.115, 0.04], [-0.02, 0.04]], 0.026, steel);
      slab('hammer', [[-0.05, 0.095], [-0.036, 0.1], [-0.018, 0.075], [-0.03, 0.07]], 0.01, steel);
      rod(0.026, 0.055, 0.07, 0.062, steel, 14);
      rod(0.0125, top - 0.11, 0.11 + (top - 0.11) / 2, 0.072, steel);
      slab('rib', [[0.11, 0.056], [0.11, 0.092], [top - 0.012, 0.09], [top - 0.012, 0.106], [top - 0.004, 0.106], [top - 0.002, 0.08], [top - 0.05, 0.052]], 0.013, steel);
    } else {
      slab('frame', [[-0.04, 0.042], [-0.04, 0.056], [top - 0.02, 0.056], [top - 0.02, 0.042]], 0.026, steel);
      slab('slide', [[-0.046, 0.056], [-0.042, 0.092], [top - 0.004, 0.092], [top, 0.058]], 0.03, steel);
      slab('sights', [[-0.036, 0.09], [-0.036, 0.1], [-0.026, 0.1], [-0.02, 0.09]], 0.018, steel);
      slab('bead', [[top - 0.03, 0.09], [top - 0.024, 0.099], [top - 0.016, 0.099], [top - 0.014, 0.09]], 0.006, steel);
      rod(0.009, 0.012, top + 0.002, 0.072, M(0x0a0a0a));
    }
    this.muzzle.position.set(0, -top, 0.072);
    g.add(this.muzzle);
    g.scale.setScalar(S);
  }

  flash() { this.flashT = 0.16; }

  /**
   * st: { speed 0..1, pose, aim, talk, lookYaw }
   */
  update(dt, st = {}) {
    this.t += dt;
    const poseName = st.pose || (st.aim ? 'aim' : 'idle');
    const P = POSES[poseName] || POSES.idle;
    const sp = st.speed ?? 0;
    if (sp > 0.02) this.phase += dt * (6 + sp * 5);
    const swingAmt = Math.min(1, sp * 1.4);
    const sw = Math.sin(this.phase) * 0.7 * swingAmt;
    const k = 1 - Math.exp(-16 * dt);
    const c = this.cur;
    const tgt = (arr, add = [0, 0, 0]) => [arr[0] + add[0], arr[1] + add[1], arr[2] + add[2]];
    let aL = P.armL, aR = P.armR;
    if (P.swing) { aL = tgt(P.armL, [-sw * 0.8, 0, 0]); aR = tgt(P.armR, [sw * 0.8, 0, 0]); }
    if (poseName === 'aim1') aL = tgt(P.armL, [-sw * 0.8, 0, 0]);
    if (P.flail) {
      const f = Math.sin(this.t * 22);
      aL = tgt(P.armL, [f * 0.8, 0, 0.3 * f]); aR = tgt(P.armR, [-f * 0.8, 0, -0.3 * f]);
    }
    for (let i = 0; i < 3; i++) {
      c.armL[i] += (aL[i] - c.armL[i]) * k;
      c.armR[i] += (aR[i] - c.armR[i]) * k;
      c.torso[i] += ((P.torso ? P.torso[i] : 0) - c.torso[i]) * k;
    }
    c.elL += (P.elL - c.elL) * k;
    c.elR += (P.elR - c.elR) * k;
    const legBase = P === POSES.dive || P === POSES.diveAim || P === POSES.lie || P === POSES.lieFlat;
    c.legL += ((P.legL ?? 0) + (legBase ? 0 : sw) - c.legL) * k;
    c.legR += ((P.legR ?? 0) - (legBase ? 0 : sw) - c.legR) * k;
    this.armL.rotation.set(c.armL[0], c.armL[1], c.armL[2]);
    this.armR.rotation.set(c.armR[0], c.armR[1], c.armR[2]);
    this.elL.rotation.x = c.elL;
    this.elR.rotation.x = c.elR;
    this.legL.rotation.x = c.legL;
    this.legR.rotation.x = c.legR;
    this.torso.rotation.set(c.torso[0], c.torso[1], c.torso[2]);
    if (!st.noBob) this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.05 * swingAmt;
    this.head.rotation.x = st.talk ? Math.sin(this.t * 10) * 0.07 : Math.sin(this.t * 1.3) * 0.015;
    this.head.rotation.y += ((st.lookYaw ?? 0) - this.head.rotation.y) * k;
    if (this.flashT > 0 || this._flashing) {
      this.flashT -= dt;
      const on = this.flashT > 0;
      const e = on ? 0x881111 : 0x000000;
      for (const key of ['jacket', 'pants', 'skin', 'shirt']) this.mats[key].emissive.setHex(e);
      this._flashing = on;
    }
    if (this.skin) {
      // shoulders rise and come in as the arms go up past level
      for (const h of this.shoulders) {
        const up = Math.max(0, _s1.copy(_down).applyQuaternion(h.arm.quaternion).y), e = up * up * (3 - 2 * up);
        h.arm.position.set(h.at.x * (1 - 0.14 * e), h.at.y + 0.05 * e, h.at.z);
      }
      this.poseHands(poseName, k); this.syncSkin();
    }
  }
}

// ------------------------------------------------------------------ cars
function extrudeProfile(pts, width, mats) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, steps: 1 });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2, 0, 0);
  return new THREE.Mesh(g, mats);
}
function profileTex(map, minX, maxX, minY, maxY) {
  const t = map.clone();
  t.repeat.set(1 / (maxX - minX), 1 / (maxY - minY));
  t.offset.set(-minX / (maxX - minX), -minY / (maxY - minY));
  t.needsUpdate = true;
  return t;
}
function windowTex(key, pts, minX, maxX, minY, maxY, paint, glassColor = '#1d2b40', pillars = [0.5]) {
  return carSideTex(key, (x, w, h) => {
    x.fillStyle = paint; x.fillRect(0, 0, w, h);
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    x.fillStyle = glassColor;
    x.beginPath();
    pts.forEach((p, i) => {
      const px = ((cx + (p[0] - cx) * 0.86 - minX) / (maxX - minX)) * w;
      const py = h - ((cy + (p[1] - cy) * 0.78 - minY) / (maxY - minY)) * h;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    });
    x.fill();
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(w * 0.15, h * 0.3, w * 0.2, 2);
    x.fillStyle = paint;
    for (const p of pillars) x.fillRect(w * p - 4, 0, 8, h);
  });
}
function wheel(r = 0.36, w = 0.26, hubcapColor = 0xd8d8d8) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  const tire = new THREE.Mesh(G(`tire${r},${w}`, () => new THREE.CylinderGeometry(r, r, w, 10).rotateZ(Math.PI / 2)), M(0x141414));
  spin.add(tire);
  const hub = new THREE.Mesh(G(`hub${r}`, () => new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.04, 8).rotateZ(Math.PI / 2)), M(hubcapColor, { emissive: 0x202020 }));
  spin.add(hub);
  const spoke = box(0.045, r * 1.2, 0.08, M(0x777777));
  spin.add(spoke);
  return { g, spin, hub, spoke, w };
}

export function makeBrougham() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paintHex = '#6e4a2a';
  const paint = M(0x6e4a2a);
  const chrome = M(0xd0d0d0, { emissive: 0x2a2a2a });
  const vinyl = M(0x3a2616);
  const glass = M(0x1d2b40, { emissive: 0x060c18 });
  const lower = [[-2.6, 0.32], [-2.6, 0.86], [-2.45, 0.98], [-1.35, 1.0], [1.2, 0.98], [2.5, 0.93], [2.62, 0.8], [2.62, 0.32]];
  const sideT = carSideTex('broughamSide', (x, w, h) => {
    x.fillStyle = paintHex; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    x.fillStyle = '#c9c9c9'; x.fillRect(0, h * 0.42, w, 2);
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(w * 0.39, h * 0.05, 1, h * 0.9); x.fillRect(w * 0.62, h * 0.05, 1, h * 0.9);
    x.fillStyle = '#7a4a22';
    for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(Math.random() * w, h * (0.6 + Math.random() * 0.35), 5 + Math.random() * 6, 3, 0, 0, 7); x.fill(); }
    x.fillStyle = '#111';
    for (const u of [0.19, 0.81]) { x.beginPath(); x.ellipse(u * w, h * 1.02, w * 0.085, h * 0.62, 0, Math.PI, 0); x.fill(); }
  });
  const sideMat = new THREE.MeshLambertMaterial({ map: profileTex(sideT, -2.62, 2.62, 0.3, 1.02) });
  const lowerMesh = extrudeProfile(lower, 2.0, [sideMat, paint]);
  body.add(lowerMesh);
  const cab = [[-1.45, 0.99], [-1.0, 1.48], [0.55, 1.5], [1.22, 0.99]];
  const cabT = windowTex('broughamCab', cab, -1.45, 1.22, 0.98, 1.5, paintHex, '#1d2b40', [0.56]);
  const cabMat = new THREE.MeshLambertMaterial({ map: profileTex(cabT, -1.45, 1.22, 0.98, 1.5) });
  const cabin = extrudeProfile(cab, 1.82, [cabMat, glass]);
  body.add(cabin);
  const roof = box(1.86, 0.05, 1.6, vinyl);
  roof.position.set(0, 1.51, -0.22);
  body.add(roof);
  const bumperF = box(2.1, 0.18, 0.18, chrome); bumperF.position.set(0, 0.46, 2.68); body.add(bumperF);
  const bumperR = box(2.1, 0.18, 0.18, chrome); bumperR.position.set(0, 0.46, -2.68); body.add(bumperR);
  const grille = box(1.2, 0.28, 0.05, M(0x2a2a2a)); grille.position.set(0, 0.68, 2.635); body.add(grille);
  for (const sx of [-1, 1]) {
    const hl = box(0.3, 0.2, 0.05, B(0xfff1c2)); hl.position.set(sx * 0.78, 0.7, 2.64); body.add(hl);
    const tl = box(0.4, 0.16, 0.05, B(0xb01010)); tl.position.set(sx * 0.72, 0.74, -2.63); body.add(tl);
  }
  // hood & trunk on hinges
  const hood = new THREE.Group(); hood.position.set(0, 0.985, 1.22);
  const hoodP = box(1.92, 0.04, 1.32, paint); hoodP.position.set(0, 0, 0.66); hood.add(hoodP);
  body.add(hood);
  const trunk = new THREE.Group(); trunk.position.set(0, 1.0, -1.36);
  const trunkP = box(1.92, 0.04, 1.12, paint); trunkP.position.set(0, 0, -0.56); trunk.add(trunkP);
  body.add(trunk);
  // the passenger door: mismatched primer, held on with duct tape
  const door = new THREE.Group(); door.position.set(-1.01, 0.66, 0.05);
  const doorP = box(0.04, 0.56, 1.18, M(0x8b9089)); door.add(doorP);
  const tape = box(0.05, 0.07, 0.34, M(0xb8b8b0)); tape.position.set(-0.005, 0.12, 0.55); door.add(tape);
  const tape2 = box(0.05, 0.07, 0.34, M(0xb8b8b0)); tape2.position.set(-0.005, -0.12, 0.58); door.add(tape2);
  body.add(door);
  const mirror = box(0.12, 0.1, 0.06, chrome); mirror.position.set(1.08, 1.08, 0.95); body.add(mirror);
  const antenna = box(0.015, 0.8, 0.015, chrome); antenna.position.set(0.85, 1.35, 2.0); antenna.rotation.x = -0.25; body.add(antenna);
  // wheels
  const wheels = [];
  for (const [x, z] of [[0.9, 1.62], [-0.9, 1.62], [0.9, -1.62], [-0.9, -1.62]]) {
    const w = wheel(0.36, 0.26);
    w.g.position.set(x, 0.36, z);
    w.hub.position.x = Math.sign(x) * 0.135;
    body.add(w.g);
    wheels.push(w);
  }
  const shadow = blobShadow(2.6, 6);
  root.add(shadow);
  return { root, body, wheels, hood, trunk, door, bumperF, bumperR, mirror, antenna };
}

export function makeSportsCar(color = 0xf4f2ea, stripe = '#d42020') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = M(color);
  const glass = M(0x111822, { emissive: 0x05080c });
  const lower = [[-2.25, 0.3], [-2.25, 0.84], [-1.2, 0.92], [1.0, 0.86], [2.3, 0.58], [2.36, 0.42], [2.3, 0.3]];
  const sideT = carSideTex('sportSide' + color, (x, w, h) => {
    x.fillStyle = '#' + color.toString(16).padStart(6, '0'); x.fillRect(0, 0, w, h);
    x.fillStyle = stripe; x.fillRect(0, h * 0.38, w, h * 0.1);
    x.fillStyle = '#ffd23f'; x.fillRect(0, h * 0.5, w, h * 0.04);
    x.fillStyle = '#111';
    for (const u of [0.2, 0.8]) { x.beginPath(); x.ellipse(u * w, h * 1.02, w * 0.08, h * 0.7, 0, Math.PI, 0); x.fill(); }
  });
  const sideMat = new THREE.MeshLambertMaterial({ map: profileTex(sideT, -2.36, 2.36, 0.28, 0.95) });
  body.add(extrudeProfile(lower, 1.96, [sideMat, paint]));
  const cab = [[-1.35, 0.9], [-0.6, 1.24], [0.15, 1.24], [1.05, 0.86]];
  const cabT = windowTex('sportCab' + color, cab, -1.35, 1.05, 0.86, 1.24, '#' + color.toString(16).padStart(6, '0'), '#111822', []);
  body.add(extrudeProfile(cab, 1.6, [new THREE.MeshLambertMaterial({ map: profileTex(cabT, -1.35, 1.05, 0.86, 1.24) }), glass]));
  const spoiler = box(1.9, 0.05, 0.35, paint); spoiler.position.set(0, 1.18, -2.05); body.add(spoiler);
  for (const sx of [-0.7, 0.7]) { const p = box(0.06, 0.28, 0.06, paint); p.position.set(sx, 1.0, -2.05); body.add(p); }
  for (const sx of [-1, 1]) {
    const tl = box(0.6, 0.12, 0.05, B(0xe01818)); tl.position.set(sx * 0.6, 0.7, -2.26); body.add(tl);
    const hl = box(0.4, 0.08, 0.05, B(0xfff6d0)); hl.position.set(sx * 0.62, 0.5, 2.34); body.add(hl);
  }
  const wheels = [];
  for (const [x, z] of [[0.9, 1.45], [-0.9, 1.45], [0.92, -1.45], [-0.92, -1.45]]) {
    const w = wheel(0.34, 0.3, 0xffcc33);
    w.g.position.set(x, 0.34, z);
    w.hub.position.x = Math.sign(x) * 0.155;
    body.add(w.g);
    wheels.push(w);
  }
  root.add(blobShadow(2.6, 5.4));
  return { root, body, wheels };
}

export function makeWagon(color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = M(color);
  const lowerB = box(1.9, 0.62, 5.0, paint); lowerB.position.y = 0.62; body.add(lowerB);
  for (const sx of [-1, 1]) {
    const wood = box(0.02, 0.36, 4.2, texMat('panel', 6, 1)); wood.position.set(sx * 0.96, 0.66, -0.1); body.add(wood);
  }
  const cab = box(1.78, 0.56, 3.2, M(0x1d2b40, { emissive: 0x060c18 })); cab.position.set(0, 1.2, -0.5); body.add(cab);
  const roof = box(1.82, 0.06, 3.3, paint); roof.position.set(0, 1.5, -0.5); body.add(roof);
  const rack = box(1.5, 0.05, 2.4, M(0x888888)); rack.position.set(0, 1.58, -0.6); body.add(rack);
  for (const sx of [-1, 1]) { const tl = box(0.3, 0.14, 0.04, B(0xb01010)); tl.position.set(sx * 0.7, 0.7, -2.52); body.add(tl); }
  const wheels = [];
  for (const [x, z] of [[0.88, 1.6], [-0.88, 1.6], [0.88, -1.6], [-0.88, -1.6]]) {
    const w = wheel(0.34, 0.24);
    w.g.position.set(x, 0.34, z);
    w.hub.position.x = Math.sign(x) * 0.125;
    body.add(w.g);
    wheels.push(w);
  }
  root.add(blobShadow(2.5, 5.6));
  return { root, body, wheels };
}

// ------------------------------------------------------------------ props
export function crate(w, h, d) {
  const t = Math.max(1, Math.round(w / 1.2)), u = Math.max(1, Math.round(h / 1.2));
  const m = box(w, h, d, texMat('crate', t, u));
  m.position.y = h / 2;
  return m;
}
export function barrel() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(G('barrel', () => new THREE.CylinderGeometry(0.42, 0.42, 1.15, 10)), [new THREE.MeshLambertMaterial({ map: tex('barrel') }), M(0x8a1a14), M(0x8a1a14)]);
  b.position.y = 0.575;
  g.add(b);
  g.add(blobShadow(1.1, 1.1));
  return g;
}
export function cardboardStack() {
  const g = new THREE.Group();
  const m = texMat('cardboard');
  const sizes = [[1.0, 0.8, 0.9, 0, 0.4, 0, 0.1], [0.9, 0.7, 0.8, 0.05, 1.15, 0.05, -0.2], [0.7, 0.55, 0.6, -0.05, 1.77, 0, 0.3]];
  for (const [w, h, d, x, y, z, r] of sizes) { const b = box(w, h, d, m); b.position.set(x, y, z); b.rotation.y = r; g.add(b); }
  return g;
}
export function shoppingCart() {
  const g = new THREE.Group();
  const wire = new THREE.MeshLambertMaterial({ map: tex('fence'), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, color: 0xcccccc });
  const basket = box(0.6, 0.5, 0.9, wire); basket.position.y = 0.75; g.add(basket);
  const frame = M(0x999999);
  const handle = box(0.62, 0.04, 0.04, M(0xc02020)); handle.position.set(0, 1.05, -0.5); g.add(handle);
  for (const [x, z] of [[0.25, 0.4], [-0.25, 0.4], [0.25, -0.4], [-0.25, -0.4]]) { const l = box(0.03, 0.5, 0.03, frame); l.position.set(x, 0.25, z); g.add(l); }
  g.rotation.y = rand(-1, 1);
  return g;
}
export function fruitCart() {
  const g = new THREE.Group();
  const base = box(2.0, 0.6, 1.1, texMat('wood')); base.position.y = 0.75; g.add(base);
  const fruits = [];
  const fg = G('fruit', () => new THREE.IcosahedronGeometry(0.13, 0));
  for (let i = 0; i < 26; i++) {
    const f = new THREE.Mesh(fg, M(pick([0xff8a1a, 0xd61f1f, 0xffe03a, 0x6acb2a])));
    f.position.set(rand(-0.85, 0.85), 1.12 + rand(0, 0.12), rand(-0.42, 0.42));
    g.add(f); fruits.push(f);
  }
  const pole = box(0.05, 1.6, 0.05, M(0x777777)); pole.position.y = 1.8; g.add(pole);
  const umb = new THREE.Mesh(G('umb', () => new THREE.ConeGeometry(1.3, 0.5, 8, 1, true)), M(0xff3fa4, { side: THREE.DoubleSide }));
  umb.position.y = 2.65; g.add(umb);
  for (const sx of [-0.8, 0.8]) { const w = cyl(0.25, 0.25, 0.08, 8, M(0x333333)); w.rotation.x = Math.PI / 2; w.rotation.z = Math.PI / 2; w.position.set(sx, 0.25, 0.58); g.add(w); }
  return { g, fruits, umb };
}
export function tireStack() {
  const g = new THREE.Group();
  const tg = G('tireT', () => new THREE.TorusGeometry(0.38, 0.15, 6, 10).rotateX(Math.PI / 2));
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(tg, M(0x161616)); t.position.y = 0.15 + i * 0.29; t.position.x = rand(-0.05, 0.05); g.add(t); }
  return g;
}
export function donut() {
  const g = new THREE.Group();
  const dough = new THREE.Mesh(G('dough', () => new THREE.TorusGeometry(0.2, 0.09, 6, 12).rotateX(Math.PI / 2)), M(0xd99a4a));
  const icing = new THREE.Mesh(G('icing', () => new THREE.TorusGeometry(0.2, 0.08, 6, 12).rotateX(Math.PI / 2)), M(0xff7ac0, { emissive: 0x331022 }));
  icing.position.y = 0.035; icing.scale.set(1.02, 0.7, 1.02);
  g.add(dough, icing);
  return g;
}
export function discoBall(r = 0.8) {
  return new THREE.Mesh(
    G('disco' + r, () => new THREE.IcosahedronGeometry(r, 1)),
    new THREE.MeshLambertMaterial({ color: 0xdddddd, emissive: 0x555555, flatShading: true }),
  );
}
export function glassPane() {
  return new THREE.Mesh(
    G('pane', () => new THREE.PlaneGeometry(3.0, 1.8)),
    new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
  );
}
