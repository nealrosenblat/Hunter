// AI-generated full bodies for the heroes (HD only), auto-rigged at load time.
//
// Each body is a textured mesh generated with Runway (image model -> Tripo 3D) in an A-pose (arms angled down
// and away from the body). There is no skeleton in the file, so this module:
//   1. normalises the mesh (faces +z, feet at y = 0, scaled to the character's height),
//   2. finds the joints by measuring the mesh (neck, shoulders, elbows, wrists, hips, crotch, ankles),
//   3. cuts the generated head off at the neck (the approved sculpted head from heads.js goes on instead),
//   4. writes skin weights (which joint moves each vertex, blended at shoulders, elbows, hips and waist).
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
  delgadoGym: { url: 'assets/figures/delgadoGym.glb', height: 1.97 * 0.96 },
  captain: { url: 'assets/figures/captain.glb', height: 1.97 * 1.0 },
  duke: { url: 'assets/figures/duke.glb', height: 1.97 * 1.05 },
  vigor: { url: 'assets/figures/vigor.glb', height: 1.97 * 1.1 },
  candi: { url: 'assets/figures/candi.glb', height: 1.97 * 0.95 },
};
const loaded = {};

export const BONES = ['hips', 'torso', 'head', 'armL', 'elL', 'armR', 'elR', 'legL', 'legR'];

export function loadFigures() {
  if (!HD_ASSETS) return Promise.resolve();
  const loader = new GLTFLoader();
  const inline = (typeof window !== 'undefined' && window.__HD_FIGS) || {};
  return Promise.all(Object.entries(FIGS).map(([name, f]) => new Promise((resolve) => {
    loader.load(inline[name] || f.url, (gltf) => {
      try { loaded[name] = analyze(gltf.scene, f.height); } catch (e) { console.warn('figure', name, e); }
      resolve();
    }, undefined, () => resolve()); // a missing body just keeps the code-built one
  })));
}

export function figure(name) { return loaded[name] || null; }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function analyze(root, height) {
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
  const n = P.count;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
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
  const cutY = neckY - 0.012;
  const idx = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b2 = idx[t + 1], c = idx[t + 2];
    if (Math.max(Y[a], Y[b2], Y[c]) <= cutY) keep.push(a, b2, c);
  }
  geo.setIndex(keep);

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
    const r = d.addScaledVector(ax3, -t * La).length();
    const rMax = t > 0.8 ? 0.06 : 0.085;
    if (t > -0.06 && t < 1.12 && r < rMax && (t > 0.18 || Y[i] > shoulder.y - 0.06)) {
      const up = side === 'L' ? B.armL : B.armR, fo = side === 'L' ? B.elL : B.elR;
      const wTorso = 1 - smooth(-0.06, 0.2, t);
      const wFore = smooth(0.4, 0.54, t);
      w = [[B.torso, wTorso], [up, (1 - wTorso) * (1 - wFore)], [fo, (1 - wTorso) * wFore]];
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

  // scale everything to the character's height
  geo.scale(height, height, height);
  const S = (p) => p.clone().multiplyScalar(height);
  const joints = {
    hip: new THREE.Vector3(0, hipY * height, 0),
    legL: new THREE.Vector3(hipX * height, hipY * height, 0),
    legR: new THREE.Vector3(-hipX * height, hipY * height, 0),
    ankleL: new THREE.Vector3(ankleX * height, 0.05 * height, 0),
    ankleR: new THREE.Vector3(-ankleX * height, 0.05 * height, 0),
    neck: new THREE.Vector3(0, cutY * height, 0),
    shL: S(sh.L), shR: S(sh.R), elL: S(elbow.L), elR: S(elbow.R), wrL: S(wrist.L), wrR: S(wrist.R),
  };
  geo.computeBoundingSphere();
  geo.userData.keep = true;
  const src = mesh.material;
  const mat = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null });
  if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
  if (mat.map) mat.map.anisotropy = 4;
  for (const tx of [mat.map, mat.normalMap]) if (tx) tx.userData.keep = true;
  mat.userData.keep = true;
  return { geo, mat, joints, raw: J };
}
