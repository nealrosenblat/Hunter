// Street props for the HD river chase. Same shapes and return values as their classic twins in models.js, so the
// smashing code flings the same pieces.
import * as THREE from 'three';
import { chaseMap } from './chaseassets.js';
import { S } from './hdlook.js';
import { hdProp } from './hdassets.js';
import { Batch } from './batch.js';
import { blobShadow } from './models.js';
import { rand, pick } from './util.js';

const geo = new Map();
const G = (k, f) => { if (!geo.has(k)) { const g = f(); g.userData.keep = true; geo.set(k, g); } return geo.get(k); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

/** Box with softly rounded edges. */
export function roundBox(w, h, d, r = 0.03) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, a = V(w / 2 - r, h / 2 - r, d / 2 - r), c = V(0, 0, 0), q = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    for (const k of ['x', 'y', 'z']) { const half = a[k] + r; if (Math.abs(q[k]) < half - 1e-4) q[k] = Math.sign(q[k]) * a[k]; }
    c.copy(q).clamp(a.clone().negate(), a);
    const dir = q.clone().sub(c);
    if (dir.lengthSq() > 1e-9) { dir.normalize(); q.copy(c).addScaledVector(dir, r); n.setXYZ(i, dir.x, dir.y, dir.z); }
    p.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}

export function hdBoxes() {
  const g = new THREE.Group(), m = S(0xffffff, 0.88, 0, { map: chaseMap('box') });
  for (const [k, w, h, d, x, y, z] of [[0, 1.0, 0.8, 0.9, -0.3, 0.4, 0.1], [1, 0.9, 0.7, 0.8, 0.02, 1.15, 0.05], [2, 0.7, 0.55, 0.6, -0.05, 1.77, 0], [3, 0.72, 0.6, 0.7, 0.62, 0.3, -0.2], [4, 0.5, 0.42, 0.5, 0.66, 0.81, -0.15]]) {
    const b = mesh(G('box' + k, () => roundBox(w, h, d, 0.018)), m, x, y, z); b.rotation.y = rand(-0.35, 0.35); g.add(b);
  }
  g.add(blobShadow(2.6, 1.9));
  return g;
}

export function hdDrum() {
  const g = new THREE.Group();
  const side = G('drum', () => {
    const pts = [[0.4, 0], [0.42, 0.015], [0.42, 0.04], [0.4, 0.06]];
    for (let i = 0; i <= 36; i++) { const y = 0.08 + (i / 36) * 0.99, rib = Math.exp(-(((y - 0.4) / 0.022) ** 2)) + Math.exp(-(((y - 0.75) / 0.022) ** 2)); pts.push([0.4 + rib * 0.022, y]); }
    pts.push([0.4, 1.09], [0.42, 1.11], [0.42, 1.14], [0.405, 1.15]);
    return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 30);
  });
  const b = mesh(side, S(0xffffff, 0.42, 0.35, { map: chaseMap('drum') }));
  b.rotation.y = rand(0, 6.28);
  const lid = mesh(G('lid', () => new THREE.CircleGeometry(0.4, 30).rotateX(-Math.PI / 2)), S(0x6d2018, 0.45, 0.5), 0, 1.125, 0);
  const bung = mesh(G('bung', () => new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12)), S(0x9a9a94, 0.4, 0.9), 0.24, 1.14, 0);
  b.add(lid, bung);
  g.add(b, blobShadow(1.25, 1.25));
  return g;
}

export function hdTires() {
  const g = new THREE.Group();
  const tg = G('tire', () => {
    const p = [[0.21, 0.05], [0.24, 0.0], [0.38, -0.02], [0.44, 0.02], [0.46, 0.05], [0.46, 0.2], [0.44, 0.23], [0.38, 0.27], [0.24, 0.25], [0.21, 0.2], [0.21, 0.05]];
    const t = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 48), a = t.attributes.position;
    // tread blocks
    for (let i = 0; i < a.count; i++) { const r = Math.hypot(a.getX(i), a.getZ(i)); if (r > 0.45 && Math.floor(i / p.length) % 2) { a.setX(i, a.getX(i) * 0.965); a.setZ(i, a.getZ(i) * 0.965); } }
    t.computeVertexNormals(); return t;
  });
  for (let i = 0; i < 5; i++) { const t = mesh(tg, S(0x1b1b1d, 0.78), rand(-0.06, 0.06), 0.02 + i * 0.26, rand(-0.06, 0.06)); t.rotation.y = rand(0, 6); g.add(t); }
  const l = mesh(tg, S(0x1b1b1d, 0.78), 0.72, 0.45, 0.1); l.rotation.z = 1.25; g.add(l);
  g.add(blobShadow(2.2, 1.5));
  return g;
}

export function hdCart() {
  const g = new THREE.Group(), chrome = S(0xffffff, 0.28, 0.95, { vertexColors: true });
  const basket = G('basket', () => {
    const b = new Batch(), c = C(0xc4c8cc);
    // tapered wire basket: narrower at the bottom and the front
    const P = (u, y, w) => { const t = (y - 0.48) / 0.55, z = -0.5 + w * (0.86 + 0.16 * t), hw = (0.23 + 0.09 * t) * (1 - 0.18 * w); return V(u * hw, y, z); };
    for (const y of [0.48, 0.6, 0.72, 0.84, 1.03]) { const r = y > 1 ? 0.014 : 0.006, q = [P(-1, y, 0), P(1, y, 0), P(1, y, 1), P(-1, y, 1)]; q.forEach((a, i) => b.beam(a, q[(i + 1) % 4], r, c)); }
    for (let i = 0; i <= 12; i++) { const w = i / 12; for (const u of [-1, 1]) b.beam(P(u, 0.48, w), P(u, 1.03, w), 0.0045, c); b.beam(P(-1, 0.48, w), P(1, 0.48, w), 0.0045, c); }
    for (let i = 0; i <= 7; i++) { const u = i / 3.5 - 1; for (const w of [0, 1]) b.beam(P(u, 0.48, w), P(u, 1.03, w), 0.0045, c); b.beam(P(u, 0.48, 0), P(u, 0.48, 1), 0.0045, c); }
    return b.geo();
  });
  const frame = G('cframe', () => {
    const b = new Batch(), c = C(0xb4b8bc);
    for (const s of [-1, 1]) { b.beam(V(s * 0.27, 0.14, -0.46), V(s * 0.3, 1.06, -0.62), 0.014, c); b.beam(V(s * 0.27, 0.14, -0.46), V(s * 0.19, 0.17, 0.42), 0.014, c); b.beam(V(s * 0.19, 0.17, 0.42), V(s * 0.2, 0.48, 0.2), 0.014, c); }
    b.beam(V(-0.19, 0.17, 0.42), V(0.19, 0.17, 0.42), 0.012, c);
    for (let i = -2; i <= 2; i++) b.beam(V(i * 0.09, 0.15, -0.45), V(i * 0.07, 0.17, 0.42), 0.005, c);
    return b.geo();
  });
  const handle = mesh(G('chandle', () => new THREE.CylinderGeometry(0.02, 0.02, 0.62, 12).rotateZ(Math.PI / 2)), S(0xb01818, 0.35), 0, 1.07, -0.63);
  g.add(mesh(basket, chrome), mesh(frame, chrome), handle);
  const wh = G('cwheel', () => new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateZ(Math.PI / 2));
  for (const [x, z] of [[0.27, -0.46], [-0.27, -0.46], [0.19, 0.42], [-0.19, 0.42]]) g.add(mesh(wh, S(0x202022, 0.6), x, 0.06, z));
  // whatever was in it
  const bag = mesh(G('bag', () => roundBox(0.32, 0.36, 0.26, 0.07)), S(pick([0x8a5a34, 0x3c4048, 0xa89a80]), 0.9), 0.02, 0.69, 0.05); bag.rotation.y = rand(-1, 1); g.add(bag);
  g.add(blobShadow(1.1, 1.5));
  g.rotation.y = rand(-1, 1);
  return g;
}

let stripe = null;
function stripeTex() {
  if (stripe) return stripe;
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#efe6d2' : '#c2274f'; x.fillRect(i * 64, 0, 64, 64); }
  stripe = new THREE.CanvasTexture(c); stripe.colorSpace = THREE.SRGBColorSpace; stripe.anisotropy = 4; stripe.userData.keep = true;
  return stripe;
}
export function hdFruitCart() {
  const g = new THREE.Group(), wood = S(0xffffff, 0.8, 0, { map: chaseMap('planks') });
  const plank = (k, w, h, d, x, y, z, rx = 0) => { const m = mesh(G('fp' + k, () => new THREE.BoxGeometry(w, h, d)), wood, x, y, z); m.rotation.x = rx; g.add(m); };
  plank('bed', 2.1, 0.1, 1.15, 0, 0.82, 0); plank('front', 2.1, 0.34, 0.05, 0, 0.98, 0.56); plank('front', 2.1, 0.34, 0.05, 0, 0.98, -0.56);
  plank('side', 0.05, 0.34, 1.15, 1.03, 0.98, 0); plank('side', 0.05, 0.34, 1.15, -1.03, 0.98, 0); plank('mid', 0.03, 0.26, 1.1, 0.34, 1.0, 0); plank('mid', 0.03, 0.26, 1.1, -0.34, 1.0, 0);
  const fruits = [], fg = G('hfruit', () => new THREE.SphereGeometry(0.1, 14, 10)), kinds = [[0xe87414, 0.5], [0xb3121a, 0.22], [0x7fae26, 0.28]];
  for (let i = 0; i < 48; i++) {
    const bin = i % 3, [col, r] = kinds[bin], n = Math.floor(i / 3), f = mesh(fg, S(col, r), -0.7 + bin * 0.7 + ((n % 3) - 1) * 0.19 + rand(-0.02, 0.02), 1.0 + (n >= 12 ? 0.17 : 0) + rand(0, 0.05), -0.4 + (Math.floor(n / 3) % 4) * 0.26 + rand(-0.02, 0.02));
    f.scale.setScalar(rand(0.9, 1.08)); g.add(f); fruits.push(f);
  }
  g.add(mesh(G('pole', () => new THREE.CylinderGeometry(0.025, 0.025, 1.8, 10)), S(0xa09a90, 0.35, 0.8), 0, 1.75, 0));
  const umb = mesh(G('humb', () => { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8; p.push(new THREE.Vector2(0.01 + 1.4 * Math.sin(t * 1.25) / 0.949, 0.5 * Math.cos(t * 1.45))); } p.push(new THREE.Vector2(1.41, -0.12)); return new THREE.LatheGeometry(p.reverse(), 32); }), S(0xffffff, 0.8, 0, { map: stripeTex(), side: THREE.DoubleSide }), 0, 2.45, 0);
  g.add(umb);
  const wheel = G('fwheel', () => {
    const b = new Batch(), c = C(0x5b3a22);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, a1 = ((i + 1) / 24) * 6.2832; b.beam(V(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0), V(Math.cos(a1) * 0.36, Math.sin(a1) * 0.36, 0), 0.028, c); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; b.beam(V(0, 0, 0), V(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0), 0.014, c); }
    b.beam(V(0, 0, -0.06), V(0, 0, 0.06), 0.05, C(0x35302c)); return b.geo();
  });
  for (const z of [-0.63, 0.63]) for (const x of [-0.6, 0.6]) g.add(mesh(wheel, S(0xffffff, 0.7, 0, { vertexColors: true }), x, 0.39, z));
  g.add(blobShadow(3, 2));
  return { g, fruits, umb };
}

export function hdPane() {
  const p = mesh(G('hpane', () => new THREE.PlaneGeometry(3.0, 1.8)), new THREE.MeshStandardMaterial({ color: 0x4a6864, transparent: true, opacity: 0.32, roughness: 0.22, metalness: 0, envMapIntensity: 1.8, side: THREE.DoubleSide, depthWrite: false }));
  const e = G('hedge', () => { const b = new Batch(), c = C(0x9fd8c8), q = [V(-1.5, -0.9, 0), V(1.5, -0.9, 0), V(1.5, 0.9, 0), V(-1.5, 0.9, 0)]; q.forEach((a, i) => b.beam(a, q[(i + 1) % 4], 0.012, c)); return b.geo(); });
  p.add(mesh(e, S(0xffffff, 0.2, 0, { vertexColors: true, emissive: 0x24443c })));
  return p;
}

/** Boardwalk stand that breaks into its pieces: 'surfboards', 'umbrella' or 'hotdog'. */
export function hdStand(name) {
  const g = new THREE.Group();
  for (const m of [...hdProp(name, { lamp: true }).children]) g.add(m);
  if (name === 'umbrella') g.children.forEach((m) => { m.material.color.setRGB(1.0, 0.86, 0.92); });
  g.add(blobShadow(2.6, name === 'surfboards' ? 1.6 : 2.4));
  return g;
}
