// AI-generated full bodies for the heroes (HD only), auto-rigged at load time.
//
// Each body is a textured mesh generated with Runway (image model -> Tripo 3D) in an A-pose (arms angled down
// and away from the body). There is no skeleton in the file, so this module:
//   1. normalises the mesh (faces +z, feet at y = 0, scaled to the character's height),
//   2. finds the joints by measuring the mesh (neck, shoulders, elbows, wrists, hips, crotch, ankles),
//   3. cuts the generated head off at the neck (the approved sculpted head from heads.js goes on instead),
//   4. finds the thumb, index finger and other fingers of each hand, so hands can grip, point and make fists,
//   5. writes skin weights (which joint moves each vertex, blended at shoulders, elbows, hips, waist and knuckles).
// Henchmen and the aerobics class (whole: true) keep their generated head, which turns with the neck.
// models.js then builds the Rig's joints at the measured positions and drives a SkinnedMesh from them, so every
// existing pose and animation works unchanged. If a body fails to load, the rig falls back to the code-built body.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HD_ASSETS } from './quality.js';

// height = top of the generated head, in rig units (the classic rig stands ~1.97 x scale tall)
const FIGS = {
  hammer: { url: 'assets/figures/hammer.glb', height: 1.97 * 1.07 },
  delgado: { url: 'assets/figures/delgado.glb', height: 1.97 * 0.96 },
  hammerGym: { url: 'assets/figures/hammerGym.glb', height: 1.97 * 1.07 },
  delgadoGym: { url: 'assets/figures/delgadoGym.glb', height: 1.97 * 0.96, bare: true },
  captain: { url: 'assets/figures/captain.glb', height: 1.97 * 1.0 },
  duke: { url: 'assets/figures/duke.glb', height: 1.97 * 1.05 },
  vigor: { url: 'assets/figures/vigor.glb', height: 1.97 * 1.1, bare: true },
  candi: { url: 'assets/figures/candi.glb', height: 1.97 * 0.95, bare: true },
  goonLeather: { url: 'assets/figures/goonLeather.glb', height: 1.97 * 1.0, whole: true },
  goonBomber: { url: 'assets/figures/goonBomber.glb', height: 1.97 * 0.98, whole: true },
  goonDisco: { url: 'assets/figures/goonDisco.glb', height: 1.97 * 1.03, whole: true },
  goonBlue: { url: 'assets/figures/goonBlue.glb', height: 1.97 * 1.02, whole: true },
  goonZebra: { url: 'assets/figures/goonZebra.glb', height: 1.97 * 1.07, whole: true },
  dancerPurple: { url: 'assets/figures/dancerPurple.glb', height: 1.97 * 0.95, whole: true },
  dancerCoral: { url: 'assets/figures/dancerCoral.glb', height: 1.97 * 0.93, whole: true },
  dancerYellow: { url: 'assets/figures/dancerYellow.glb', height: 1.97 * 0.92, whole: true },
  worker: { url: 'assets/figures/worker.glb', height: 1.97 * 1.0, whole: true, beltX: 0.175 },
  goonGreen: { url: 'assets/figures/goonGreen.glb', height: 1.97 * 0.99, whole: true },
};
const loaded = {};

export const BONES = ['hips', 'torso', 'head', 'armL', 'elL', 'armR', 'elR', 'legL', 'legR',
  // hands: three joints for the middle, ring and little fingers together, three for the index finger, one for the thumb
  'fL1', 'fL2', 'fL3', 'iL1', 'iL2', 'iL3', 'thL', 'fR1', 'fR2', 'fR3', 'iR1', 'iR2', 'iR3', 'thR',
  // the shoulders: half of the arm's swing, all of its swing, then two steps of its twist (see Rig.syncSkin)
  'aL1', 'aL2', 'aL3', 'aL4', 'aR1', 'aR2', 'aR3', 'aR4'];

export function loadFigures() {
  if (!HD_ASSETS) return Promise.resolve();
  const loader = new GLTFLoader();
  const inline = (typeof window !== 'undefined' && window.__HD_FIGS) || {};
  return Promise.all(Object.entries(FIGS).map(([name, f]) => new Promise((resolve) => {
    loader.load(inline[name] || f.url, (gltf) => {
      try { loaded[name] = analyze(gltf.scene, f.height, f); } catch (e) { console.warn('figure', name, e); }
      resolve();
    }, undefined, () => resolve()); // a missing body just keeps the code-built one
  })));
}

export function figure(name) { return loaded[name] || null; }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Measure one hand. Coordinates: t runs along the arm (0 = shoulder, ~1 = fingertips), z is forward (thumb and
 * index side) and m is the distance towards the body (the way the palm faces). The thumb and fingers are found as
 * the separate pieces left when the hand is sliced off at increasing t.
 */
function analyzeHand(pts, tris) {
  const ids = [...new Set(tris)].filter((i) => pts[i].t > 0.8);
  if (ids.length < 40) return null;
  const pieces = (tc) => {
    const up = new Map();
    const find = (a) => { while (up.get(a) !== a) { up.set(a, up.get(up.get(a))); a = up.get(a); } return a; };
    for (const i of ids) if (pts[i].t > tc) up.set(i, i);
    for (let k = 0; k < tris.length; k += 3) {
      const v = [tris[k], tris[k + 1], tris[k + 2]].filter((i) => up.has(i));
      for (let j = 1; j < v.length; j++) up.set(find(v[j]), find(v[0]));
    }
    const out = new Map();
    for (const i of up.keys()) { const r = find(i); if (!out.has(r)) out.set(r, []); out.get(r).push(i); }
    return [...out.values()].filter((c) => c.length > 5);
  };
  const top = (c) => c.reduce((a, i) => Math.max(a, pts[i].t), 0);
  const mean = (c, k) => c.reduce((a, i) => a + pts[i][k], 0) / c.length;
  const end = top(ids);
  let thumb = null, thumbT = 0, fingers = null, webT = 0;
  for (let tc = 0.84; tc < end - 0.03; tc += 0.004) {
    let ps = pieces(tc);
    if (!thumb && ps.length === 2) {
      const c = ps.sort((a, b) => top(a) - top(b))[0];
      if (top(c) < end - 0.04) { thumb = new Set(c); thumbT = tc; }
    }
    if (thumb) ps = ps.filter((c) => !thumb.has(c[0]));
    if (ps.length >= 3) { fingers = ps.sort((a, b) => mean(b, 'z') - mean(a, 'z')); webT = tc; break; }
  }
  if (!fingers) {
    // some hands have fingers that touch, so they never come apart: place the knuckles by proportion instead
    if (!thumb) return null;
    webT = end - 0.108;
  }
  // the index finger may still be joined to its neighbour at the first slice where the others part
  for (let tc = webT; fingers && tc < webT + 0.05 && fingers.length < 4; tc += 0.004) {
    const ps = pieces(tc).filter((c) => !thumb || !thumb.has(c[0]));
    if (ps.length >= 4) fingers = ps.sort((a, b) => mean(b, 'z') - mean(a, 'z'));
  }
  const zs = (c, f) => c.reduce((a, i) => f(a, pts[i].z), f === Math.max ? -9 : 9);
  const knuckle = webT - 0.022;
  const fingerIds = ids.filter((i) => !thumb || !thumb.has(i));
  const mid = (t) => { const c = fingerIds.filter((i) => Math.abs(pts[i].t - t) < 0.014); return c.length ? mean(c, 'm') : 0; };
  const len = end - knuckle;
  const joints = [0, 0.42, 0.7].map((f) => { const t = knuckle + len * f; return { t, m: mid(t), z: 0 }; });
  const palm = ids.filter((i) => Math.abs(pts[i].t - (knuckle - 0.015)) < 0.02 && !(thumb && thumb.has(i)));
  const z0 = zs(palm, Math.min), z1 = zs(palm, Math.max);
  const zSplit = fingers ? (zs(fingers[0], Math.min) + zs(fingers[1], Math.max)) / 2 : z1 - (z1 - z0) * 0.27;
  for (const j of joints) j.z = (z0 + z1) / 2;
  const inner = palm.filter((i) => Math.abs(pts[i].z - (z0 + z1) / 2) < (z1 - z0) * 0.3).reduce((a, i) => Math.max(a, pts[i].m), -9);
  const tb = thumb ? [...thumb].filter((i) => pts[i].t < thumbT + 0.02) : [];
  return { knuckle, joints, zSplit, thumb, thumbT, end, palm: { t: knuckle - 0.01, m: inner, z: (z0 + z1) / 2 },
    thumbAt: tb.length ? { t: thumbT, m: mean(tb, 'm'), z: mean(tb, 'z') } : null };
}

/** Remove loose bits of chin and beard left floating after the head is cut off: pieces that lie wholly above yMin. */
function dropScraps(keep, X, Y, Z, yMin) {
  const at = new Map(), up = [];
  const id = (i) => { const k = `${Math.round(X[i] * 2e4)},${Math.round(Y[i] * 2e4)},${Math.round(Z[i] * 2e4)}`; let v = at.get(k); if (v === undefined) { v = up.length; up.push(v); at.set(k, v); } return v; };
  const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const v = keep.map(id);
  for (let t = 0; t < v.length; t += 3) { up[find(v[t + 1])] = find(v[t]); up[find(v[t + 2])] = find(v[t]); }
  const low = new Map();
  keep.forEach((i, k) => { const r = find(v[k]); low.set(r, Math.min(low.get(r) ?? 9, Y[i])); });
  let n = 0;
  for (let t = 0; t < v.length; t += 3) if (low.get(find(v[t])) < yMin) { keep[n++] = keep[t]; keep[n++] = keep[t + 1]; keep[n++] = keep[t + 2]; }
  keep.length = n;
}

/** Average colour of the body's texture around the base of the neck. */
function skinTone(geo, map, neckY, height) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(map.image, 0, 0, 256, 256);
    const px = g.getImageData(0, 0, 256, 256).data, P = geo.attributes.position, U = geo.attributes.uv;
    const found = [];
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i);
      if (y > neckY + 0.005 * height || y < neckY - 0.03 * height || Math.abs(P.getX(i)) > 0.035 * height || P.getZ(i) < 0) continue;
      const u = Math.min(255, Math.floor((U.getX(i) % 1) * 256)), v = Math.min(255, Math.floor((U.getY(i) % 1) * 256)), k = (v * 256 + u) * 4;
      const r = px[k], gr = px[k + 1], b = px[k + 2];
      if (r > 90 && r > gr * 1.12 && gr > b) found.push([r, gr, b]);       // skin, not shirt, tie or shadow
    }
    if (found.length < 5) return null;
    const m = [0, 1, 2].map((j) => found.map((f) => f[j]).sort((a, b) => a - b)[found.length >> 1]);
    return (m[0] << 16) | (m[1] << 8) | m[2];
  } catch (_) { return null; }
}

/** The edge of the cut neck, all the way round: radius, height and the body's own skin colour at each angle. */
function neckRing(geo, map, X, Y, Z, rim, neckHalf, cutAt, height) {
  const N = 40, U = geo.attributes.uv;
  const zc = rim.reduce((a, i) => a + Z[i], 0) / (rim.length || 1);
  let px = null;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(map.image, 0, 0, 512, 512);
    px = g.getImageData(0, 0, 512, 512).data;
  } catch (_) { /* no picture: the plain skin colour is used */ }
  const bins = Array.from({ length: N }, () => []);
  for (const i of rim) bins[Math.floor((Math.atan2(X[i], Z[i] - zc) / (Math.PI * 2) + 1) * N) % N].push(i);
  const rad = (i) => Math.hypot(X[i], Z[i] - zc);
  let r = bins.map((b) => (b.length ? Math.min(...b.map(rad)) : 0));
  let col = bins.map((b) => {
    if (!px) return null;
    const f = b.map((i) => { const u = Math.min(511, Math.floor((U.getX(i) % 1) * 512)), v = Math.min(511, Math.floor((U.getY(i) % 1) * 512)), k = (v * 512 + u) * 4; return [px[k], px[k + 1], px[k + 2]]; })
      .filter((c) => c[0] > 50 && c[0] > c[1] * 1.12 && c[1] >= c[2]);
    return f.length ? [0, 1, 2].map((j) => f.reduce((a, c) => a + c[j], 0) / f.length) : null;
  });
  if (!r.some((v) => v)) return null;
  const fill = (A) => A.map((v, i) => { for (let k = 1; !v && k < N; k++) v = A[(i + k) % N] || A[(i + N - k) % N]; return v; });
  r = fill(r).map((v) => Math.min(v, neckHalf * 1.35));
  if (col.some((c) => c)) col = fill(col); else col = null;
  for (let p = 0; p < 3; p++) {
    r = r.map((v, i) => (r[(i + N - 1) % N] + 2 * v + r[(i + 1) % N]) / 4);
    if (col) col = col.map((v, i) => v.map((x, j) => (col[(i + N - 1) % N][j] + 2 * x + col[(i + 1) % N][j]) / 4));
  }
  return { z: zc * height, r: r.map((v) => v * height), y: r.map((v, i) => cutAt(zc + v * Math.cos(((i + 0.5) / N) * Math.PI * 2)) * height), col };
}

function analyze(root, height, { whole = false, bare = false, beltX = 0 } = {}) {
  let mesh = null;
  root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error('no mesh');
  root.updateMatrixWorld(true);
  let geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  geo.rotateY(-Math.PI / 2); // Tripo exports facing +x
  geo.computeBoundingBox();
  let b = geo.boundingBox;
  const h0 = b.max.y - b.min.y;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(1 / h0, 1 / h0, 1 / h0); // measure at unit height
  const P = geo.attributes.position;
  let n = P.count;
  let X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = P.getX(i); Y[i] = P.getY(i); Z[i] = P.getZ(i); }

  // Measure on a filled front silhouette (every triangle rasterised onto an x/y grid): these meshes use large,
  // sparse triangles, so sampling vertices in thin slices finds false gaps.
  const G = 400, cell = 1 / G;                              // grid covers x in [-0.5, 0.5], y in [0, 1]
  const sil = new Uint8Array(G * G);
  const gi = geo.index ? geo.index.array : null;
  const tri = gi ? gi.length / 3 : n / 3;
  for (let t = 0; t < tri; t++) {
    const a = gi ? gi[t * 3] : t * 3, b2 = gi ? gi[t * 3 + 1] : t * 3 + 1, c = gi ? gi[t * 3 + 2] : t * 3 + 2;
    const ax = (X[a] + 0.5) * G, ay = Y[a] * G, bx = (X[b2] + 0.5) * G, by = Y[b2] * G, cx = (X[c] + 0.5) * G, cy = Y[c] * G;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(G - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(G - 1, Math.ceil(Math.max(ay, by, cy)));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) { sil[Math.round(ay) * G + Math.round(ax)] = 1; continue; }
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const px = xx + 0.5, py = yy + 0.5;
      const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den;
      const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den;
      if (l1 >= -0.02 && l2 >= -0.02 && 1 - l1 - l2 >= -0.02) sil[yy * G + xx] = 1;
    }
  }
  const on = (x, y) => { const xi = Math.floor((x + 0.5) * G), yi = Math.floor(y * G); return xi >= 0 && xi < G && yi >= 0 && yi < G && sil[yi * G + xi] === 1; };
  const C = G / 2;
  /** distance from the centre line to the first empty cell, on one side (+1 = character's left) */
  const reach = (y, side) => { const yi = Math.floor(y * G); let k = 0; while (k < C - 1 && sil[yi * G + C + side * k]) k++; return k * cell; };
  const width = (y) => (reach(y, 1) + reach(y, -1)) / 2;

  // neck: the narrowest row between the shoulders and the head
  let neckY = 0.85, neckHalf = 1;
  for (let y = 0.76; y <= 0.93; y += cell) { const w = width(y); if (w > 0.005 && w < neckHalf) { neckHalf = w; neckY = y; } }
  // armpit: highest row below the neck where torso and arm are separated by a gap
  let armpitY = neckY - 0.12, torsoEdge = 0.1;
  for (let y = neckY - 0.03; y > neckY - 0.3; y -= cell) {
    const e = reach(y, 1);
    let k = Math.round(e * G) + 1, gap = false;
    while (k < C - 1) { if (sil[Math.floor(y * G) * G + C + k]) { gap = true; break; } k++; }
    if (gap) { armpitY = y; torsoEdge = (e + reach(y, -1)) / 2; break; }
  }
  const shoulder = { y: Math.max(armpitY + 0.05, neckY - 0.055), x: torsoEdge + 0.008 };
  const torsoHalf = width(armpitY - 0.04);
  /** where the body ends and the arm begins on a row below the armpit (the gap between them) */
  const divider = (y, side) => {
    const yi = Math.max(0, Math.floor(y * G)), at = (k) => k < C - 1 && sil[yi * G + C + side * k];
    let k = Math.round((y < crotchY + 0.02 ? hipX : 0) * G);   // below the crotch, start from the middle of the leg
    while (at(k)) k++;
    let gap = k; while (gap < C - 1 && !at(gap)) gap++;
    const e = (k + Math.min(3, (gap - k) / 2)) * cell, guess = torsoEdge + (armpitY - y) * 0.3;
    return y > crotchY && e > guess + 0.06 ? guess : e;
  };

  // hand tips: the outermost points of each arm, below the shoulders
  const tip = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  let bestL = -1, bestR = 1;
  for (let i = 0; i < n; i++) {
    if (Y[i] < 0.28 || Y[i] > shoulder.y) continue;
    if (X[i] > bestL) { bestL = X[i]; tip.L.set(X[i], Y[i], Z[i]); }
    if (X[i] < bestR) { bestR = X[i]; tip.R.set(X[i], Y[i], Z[i]); }
  }
  // crotch: highest point of the gap between the legs (centre column empty)
  let crotchY = 0.45;
  for (let y = 0.6; y > 0.25; y -= cell) { if (!on(0, y) && !on(-cell, y) && !on(cell, y)) { crotchY = y; break; } }
  const hipY = crotchY + 0.045;
  // leg centre just below the crotch, and foot centre at the ankles
  const rowCentre = (y, lim) => { const yi = Math.floor(y * G); let sum = 0, c2 = 0; for (let k = 1; k < lim * G; k++) if (sil[yi * G + C + k]) { sum += k; c2++; } return c2 ? (sum / c2) * cell : 0.08; };
  const hipX = rowCentre(crotchY - 0.04, torsoHalf);
  const ankleX = rowCentre(0.05, 0.2);
  const waistY = hipY + 0.07;
  const J = { neckY, shoulder, tip, crotchY, hipY, hipX, ankleX, waistY, torsoHalf };
  const sh = { L: new THREE.Vector3(shoulder.x, shoulder.y, 0), R: new THREE.Vector3(-shoulder.x, shoulder.y, 0) };
  const elbow = {}, wrist = {};
  for (const s of ['L', 'R']) {
    elbow[s] = sh[s].clone().lerp(tip[s], 0.47);
    wrist[s] = sh[s].clone().lerp(tip[s], 0.86);
  }

  // cut the generated head off at the neck (the sculpted head goes on top)
  // (lower towards the front, to leave no chin behind; higher at the back and sides for clothes with a collar)
  const cutY = whole ? 2 : neckY - 0.012;
  const cutAt = (z) => cutY + 0.022 * (1 - smooth(-0.015, 0.02, z)) * (bare ? smooth(-0.055, -0.035, z) : 1) - 0.9 * Math.max(0, z - 0.03);
  const idx = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
  const keep = [], rim = [];
  if (whole) keep.push(...idx);
  else {
    // triangles that cross the cut are split along it, so the edge is clean instead of saw-toothed
    const names = Object.keys(geo.attributes), extra = Object.fromEntries(names.map((k) => [k, []]));
    const nx = [], ny = [], nz = [], made = new Map();
    const over = (i) => Y[i] - cutAt(Z[i]);
    const split = (i, j) => {
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      let v = made.get(key);
      if (v !== undefined) return v;
      const t = over(i) / (over(i) - over(j)), mix = (A) => A[i] + (A[j] - A[i]) * t;
      v = n + nx.length; made.set(key, v); rim.push(v);
      nx.push(mix(X)); ny.push(mix(Y)); nz.push(mix(Z));
      for (const k of names) { const A = geo.attributes[k]; for (let c = 0; c < A.itemSize; c++) { const p = A.getComponent(i, c); extra[k].push(p + (A.getComponent(j, c) - p) * t); } }
      return v;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const poly = [];
      for (let k = 0; k < 3; k++) {
        const i = idx[t + k], j = idx[t + (k + 1) % 3], oi = over(i) > 0, oj = over(j) > 0;
        if (!oi) poly.push(i);
        if (oi !== oj) poly.push(split(i, j));
      }
      for (let k = 2; k < poly.length; k++) keep.push(poly[0], poly[k - 1], poly[k]);
    }
    const join = (A, B) => { const o = new Float32Array(A.length + B.length); o.set(A); o.set(B, A.length); return o; };
    for (const k of names) {
      const A = geo.attributes[k], all = new Float32Array((n + nx.length) * A.itemSize);
      for (let i = 0; i < n; i++) for (let c = 0; c < A.itemSize; c++) all[i * A.itemSize + c] = A.getComponent(i, c);
      all.set(extra[k], n * A.itemSize);
      geo.setAttribute(k, new THREE.BufferAttribute(all, A.itemSize));
    }
    X = join(X, nx); Y = join(Y, ny); Z = join(Z, nz); n += nx.length;
    dropScraps(keep, X, Y, Z, neckY - 0.05);
  }
  geo.setIndex(keep);

  // hands: measured in arm coordinates, with vertices at the same spot welded so the mesh's texture seams don't split it
  const hands = {};
  for (const s of ['L', 'R']) {
    const axis = tip[s].clone().sub(sh[s]), La = axis.length(); axis.divideScalar(La);
    const med = new THREE.Vector3(axis.y, -axis.x, 0).multiplyScalar(s === 'L' ? 1 : -1);
    const pts = {}, weld = new Map(), same = {};
    const q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if ((s === 'L') !== (X[i] >= 0) || Math.abs(X[i]) < torsoHalf) continue;
      q.set(X[i], Y[i], Z[i]).sub(sh[s]);
      const t = q.dot(axis) / La;
      if (t < 0.7 || t > 1.25) continue;
      const p = { t, z: Z[i], m: q.dot(med) };
      if (Math.abs(p.m) > 0.09 || Math.abs(p.z) > 0.13) continue;
      const key = `${Math.round(X[i] * 2e4)},${Math.round(Y[i] * 2e4)},${Math.round(Z[i] * 2e4)}`;
      if (!weld.has(key)) weld.set(key, i);
      pts[i] = p; same[i] = weld.get(key);
    }
    const tris = [];
    for (let k = 0; k < keep.length; k += 3) if (pts[keep[k]] && pts[keep[k + 1]] && pts[keep[k + 2]]) tris.push(same[keep[k]], same[keep[k + 1]], same[keep[k + 2]]);
    const h = analyzeHand(pts, tris);
    if (!h) console.warn('hand not found', s);
    hands[s] = h && { ...h, pts, same, La, axis, med };
  }

  // How much each vertex follows its arm (0 torso .. 1 arm), then smoothed over the surface so that nothing next to
  // each other moves apart when the arm is raised.
  let armW = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const side = X[i] >= 0 ? 'L' : 'R', dir = tip[side].clone().sub(sh[side]).normalize();
    if (Y[i] >= neckY) continue;
    const ax1 = Math.abs(X[i]);
    // Below the armpit the gap in the silhouette tells arm from body. Above it the shoulder blends across a line
    // through the armpit, square to the arm, so wide sleeves and big shoulders move as one piece.
    const along = (ax1 - torsoEdge) * Math.abs(dir.x) + (Y[i] - armpitY) * dir.y;
    let wArm = smooth(-0.045, 0.045, along);
    if (Y[i] < armpitY && ax1 < divider(Y[i], X[i] >= 0 ? 1 : -1)) wArm = Math.min(wArm, 0.3) * (1 - smooth(0, 0.035, armpitY - Y[i])) * smooth(torsoEdge - 0.03, torsoEdge + 0.01, ax1);
    else wArm = Math.max(wArm, smooth(0.06, 0.2, ((ax1 - shoulder.x) * Math.abs(dir.x) + (Y[i] - shoulder.y) * dir.y) / sh[side].distanceTo(tip[side])) * smooth(torsoEdge - 0.01, torsoEdge + 0.02, ax1));
    if (Y[i] >= armpitY) wArm *= smooth(torsoEdge - 0.035, torsoEdge + 0.01, ax1);
    if (beltX && Y[i] < 0.6 && ax1 < beltX) wArm = 0;   // a tool belt that sticks out past the hips is not an arm
    // nothing far from the arm's own line belongs to it (a trouser leg low down, say)
    const px = ax1 - shoulder.x, py = Y[i] - shoulder.y, pt = px * Math.abs(dir.x) + py * dir.y;
    if (Y[i] < armpitY) wArm *= 1 - smooth(0.1, 0.13, Math.hypot(px - pt * Math.abs(dir.x), py - pt * dir.y));
    armW[i] = wArm;
  }
  {
    const at = new Map(), id = new Int32Array(n);
    for (let i = 0; i < n; i++) { const k = `${Math.round(X[i] * 2e4)},${Math.round(Y[i] * 2e4)},${Math.round(Z[i] * 2e4)}`; if (!at.has(k)) at.set(k, at.size); id[i] = at.get(k); }
    let W = new Float32Array(at.size);
    for (let i = 0; i < n; i++) W[id[i]] = armW[i];
    for (let pass = 0; pass < 6; pass++) {
      const sum = new Float32Array(W.length), cnt = new Float32Array(W.length);
      for (let k = 0; k < keep.length; k += 3) for (let e = 0; e < 3; e++) {
        const a = id[keep[k + e]], b2 = id[keep[k + (e + 1) % 3]];
        sum[a] += W[b2]; cnt[a]++; sum[b2] += W[a]; cnt[b2]++;
      }
      W = W.map((v, i) => (cnt[i] ? (v + sum[i] / cnt[i]) / 2 : v));
    }
    armW = armW.map((v, i) => W[id[i]]);
  }

  // skin weights
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const v = new THREE.Vector3(), ax3 = new THREE.Vector3(), d = new THREE.Vector3();
  const B = Object.fromEntries(BONES.map((k, i) => [k, i]));
  for (let i = 0; i < n; i++) {
    v.set(X[i], Y[i], Z[i]);
    const side = X[i] >= 0 ? 'L' : 'R';
    let w = null;
    // arm?
    ax3.subVectors(tip[side], sh[side]);
    const La = ax3.length(); ax3.multiplyScalar(1 / La);
    d.subVectors(v, sh[side]);
    const t = d.dot(ax3) / La;
    const H = hands[side], hp = H && H.pts[i];
    if (hp && t > 0.8) {
      // hand: palm on the forearm, fingers and thumb on their own joints
      const fo = side === 'L' ? B.elL : B.elR;
      const J3 = H.joints;
      if (H.thumb && H.thumb.has(H.same[i])) {
        const wt = smooth(H.thumbT, H.thumbT + 0.02, t);
        w = [[fo, 1 - wt], [B['th' + side], wt]];
      } else {
        const k1 = smooth(J3[0].t - 0.018, J3[0].t + 0.018, t), k2 = smooth(J3[1].t - 0.013, J3[1].t + 0.013, t), k3 = smooth(J3[2].t - 0.01, J3[2].t + 0.01, t);
        const chain = [k1 * (1 - k2), k1 * k2 * (1 - k3), k1 * k2 * k3];
        const wi = smooth(H.zSplit - 0.002, H.zSplit + 0.002, Z[i]);
        w = [[fo, 1 - k1]];
        chain.forEach((c, k) => w.push([B[`i${side}${k + 1}`], c * wi], [B[`f${side}${k + 1}`], c * (1 - wi)]));
      }
      w = w.filter((e) => e[1] > 1e-3).sort((p, q) => q[1] - p[1]).slice(0, 4);
      const sum = w.reduce((a, e) => a + e[1], 0) || 1;
      w.forEach((e, k) => { si[i * 4 + k] = e[0]; sw[i * 4 + k] = e[1] / sum; });
      continue;
    }
    const wArm = armW[i];
    if (wArm > 1e-3 && t < 1.25) {
      const up = side === 'L' ? B.armL : B.armR, fo = side === 'L' ? B.elL : B.elR;
      const wFore = smooth(0.4, 0.54, t);
      // torso, half the swing, all of the swing; then the twist comes in steps down the upper arm
      const full = Math.max(0, 2 * wArm - 1), u = Math.min(2.999, 3 * Math.min(1, Math.max(0, (t - 0.08) / 0.36))), u0 = Math.floor(u);
      const steps = [B[`a${side}2`], B[`a${side}3`], B[`a${side}4`], up];
      w = [[B.torso, Math.max(0, 1 - 2 * wArm)], [B[`a${side}1`], 1 - Math.abs(2 * wArm - 1)],
        [steps[u0], full * (1 - wFore) * (1 - u + u0)], [steps[u0 + 1], full * (1 - wFore) * (u - u0)], [fo, full * wFore]];
    } else if (Y[i] < hipY + 0.035 && (Y[i] < crotchY + 0.01 || Math.abs(X[i]) > 0.04)) {
      const leg = side === 'L' ? B.legL : B.legR;
      const wLeg = 1 - smooth(crotchY - 0.05, hipY + 0.035, Y[i]);
      w = [[leg, wLeg], [B.hips, 1 - wLeg]];
    } else {
      const wT = smooth(waistY - 0.035, waistY + 0.04, Y[i]);
      const wH = smooth(neckY - 0.03, neckY + 0.01, Y[i]);
      w = [[B.hips, 1 - wT], [B.torso, wT * (1 - wH)], [B.head, wT * wH]];
    }
    w = w.filter((e) => e[1] > 1e-3).sort((p, q) => q[1] - p[1]).slice(0, 4);
    const sum = w.reduce((a, e) => a + e[1], 0) || 1;
    w.forEach((e, k) => { si[i * 4 + k] = e[0]; sw[i * 4 + k] = e[1] / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));

  const collar = whole ? null : neckRing(geo, mesh.material.map, X, Y, Z, rim, neckHalf, cutAt, height);

  // scale everything to the character's height
  geo.scale(height, height, height);
  const S = (p) => p.clone().multiplyScalar(height);
  const joints = {
    hip: new THREE.Vector3(0, hipY * height, 0),
    legL: new THREE.Vector3(hipX * height, hipY * height, 0),
    legR: new THREE.Vector3(-hipX * height, hipY * height, 0),
    ankleL: new THREE.Vector3(ankleX * height, 0.05 * height, 0),
    ankleR: new THREE.Vector3(-ankleX * height, 0.05 * height, 0),
    neck: new THREE.Vector3(0, (neckY - 0.012) * height, 0),
    shL: S(sh.L), shR: S(sh.R), elL: S(elbow.L), elR: S(elbow.R), wrL: S(wrist.L), wrR: S(wrist.R),
  };
  // hand joints in the forearm's own space (x across the palm, -y along the forearm, z towards the thumb side)
  const hand = {};
  for (const s of ['L', 'R']) {
    const h = hands[s];
    if (!h) continue;
    const el = joints[`el${s}`], dir = joints[`wr${s}`].clone().sub(el).normalize();
    const toLocal = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir).invert();
    const at = (p) => {
      const q = sh[s].clone().addScaledVector(h.axis, p.t * h.La).addScaledVector(h.med, p.m);
      q.z = p.z;
      return q.multiplyScalar(height).sub(el).applyQuaternion(toLocal);
    };
    hand[s] = { joints: h.joints.map(at), thumb: at(h.thumbAt || h.palm), palm: at(h.palm) };
  }
  geo.computeBoundingSphere();
  geo.userData.keep = true;
  const src = mesh.material;
  const mat = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null });
  if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
  if (mat.map) mat.map.anisotropy = 4;
  for (const tx of [mat.map, mat.normalMap]) if (tx) tx.userData.keep = true;
  mat.userData.keep = true;
  return { geo, mat, joints, hand, whole, neckR: neckHalf * height, collar, neckColor: whole ? null : skinTone(geo, src.map, neckY * height, height), raw: J };
}
