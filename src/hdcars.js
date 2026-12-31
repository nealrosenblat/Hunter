// The HD cars of the river chase. Each function returns the same parts as its code-built twin in models.js
// (root, body, wheels, hood, door...), so the driving, damage and break-apart code in chase.js works unchanged.
import * as THREE from 'three';
import { carModel } from './chaseassets.js';
import { lampLit, S, glowSprite, lightPool } from './hdlook.js';
import { blobShadow } from './models.js';

/** Paint: the generated texture plus glowing tail lights (found by their red colour at the back of the car). */
function paint(src, { tailZ, tailY, rough = 1, color = 0xffffff }) {
  const m = src.clone();
  m.color.set(color);
  m.roughness = rough;
  m.envMapIntensity = 1.0;
  m.normalScale.set(0.7, 0.7);
  const u = { uBrake: { value: 1 }, uTail: { value: new THREE.Vector3(tailZ, tailY[0], tailY[1]) } };
  lampLit(m, (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBrake;\nuniform vec3 uTail;\nvarying vec3 vCar;')
      .replace('#include <emissivemap_fragment>', `
        float red = smoothstep(0.10, 0.24, diffuseColor.r - 1.15 * max(diffuseColor.g, diffuseColor.b));
        red *= step(vCar.z, uTail.x) * step(uTail.y, vCar.y) * step(vCar.y, uTail.z);
        totalEmissiveRadiance += vec3(1.0, 0.035, 0.015) * red * uBrake * (0.5 + 2.2 * diffuseColor.r);`);
  }, 'car');
  m.userData.uBrake = u.uBrake;
  return m;
}

/** One part of a car file as a mesh whose vertices are in metres around its own pivot. */
const geos = new Map();
function part(file, name, mat) {
  const src = carModel(file).getObjectByName(name);
  const key = file + name;
  if (!geos.has(key)) {
    const a = src.geometry.attributes, k = src.scale.x, g = new THREE.BufferGeometry();
    const p = new Float32Array(a.position.count * 3);
    for (let i = 0; i < a.position.count; i++) { p[i * 3] = a.position.getX(i) * k; p[i * 3 + 1] = a.position.getY(i) * k; p[i * 3 + 2] = a.position.getZ(i) * k; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', a.normal); g.setAttribute('uv', a.uv); g.setIndex(src.geometry.index);
    g.computeBoundingSphere(); g.userData.keep = true;
    geos.set(key, g);
  }
  const m = new THREE.Mesh(geos.get(key), mat);
  m.position.copy(src.position);
  return m;
}
const srcMat = (file) => { let m; carModel(file).traverse((o) => { if (o.isMesh) m = o.material; }); return m; };
const DISC = new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20).rotateZ(Math.PI / 2); DISC.userData.keep = true;

function wheelsFor(file, body, mat, caps) {
  return [0, 1, 2, 3].map((i) => {
    const w = part(file, `wheel${i}`, mat);
    const g = new THREE.Group(), spin = new THREE.Group();
    g.position.copy(w.position); w.position.set(0, 0, 0);
    spin.add(w); g.add(spin); body.add(g);
    let hub = new THREE.Group();
    if (caps) {
      hub = part(file, `hub${i}`, mat); hub.position.set(0, 0, 0);
      const disc = new THREE.Mesh(DISC, S(0x2a2624, 0.6, 0.6)); disc.position.x = Math.sign(g.position.x) * 0.05;
      spin.add(disc);
    }
    spin.add(hub);
    return { g, spin, hub };
  });
}
function base(file, mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(part(file, 'shell', mat));
  const sh = blobShadow(2.9, 6.2); root.add(sh);
  return { root, body };
}

export function hdBrougham() {
  const mat = paint(srcMat('brougham'), { tailZ: -2.25, tailY: [0.6, 0.88], rough: 0.85 });
  const { root, body } = base('brougham', mat);
  body.add(part('brougham', 'lining', S(0x0c0b0a, 0.95)));
  const wheels = wheelsFor('brougham', body, mat, true);
  const hinge = (name) => { const g = new THREE.Group(), p = part('brougham', name, mat); g.position.copy(p.position); p.position.set(0, 0, 0); g.add(p); body.add(g); return g; };
  const hood = hinge('hood'), trunk = hinge('trunk'), bumperF = hinge('bumperF'), bumperR = hinge('bumperR'), mirror = hinge('mirror');
  // the passenger door: mismatched primer, held on with duct tape
  const door = new THREE.Group();
  const primer = paint(srcMat('brougham'), { tailZ: -9, tailY: [0, 0] });
  primer.map = null; primer.color.set(0x7d827c); primer.metalness = 0; primer.roughness = 0.9;
  const dp = part('brougham', 'door', primer); door.position.copy(dp.position); dp.position.set(0, 0, 0); door.add(dp);
  for (const [y, z] of [[0.12, 0], [-0.1, 0.03], [0.1, -1.1]]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.36), S(0xb4b6b4, 0.38, 0.35));
    t.position.set(0.018, y, z); t.rotation.x = (y - z) * 0.4; door.add(t);
  }
  body.add(door);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.85, 5), S(0xc8c8c8, 0.25, 1));
  antenna.position.set(0.82, 1.32, 1.15); antenna.rotation.x = -0.25; body.add(antenna);
  // lamps: lit lenses with a halo, and one real spotlight for both beams
  for (const sx of [-1, 1]) {
    const h = glowSprite(0xffe2b0, 0.9, 1.6); h.position.set(sx * 0.74, 0.7, 2.66); body.add(h);
    const t = glowSprite(0xff2010, 0.7, 0.55); t.position.set(sx * 0.7, 0.74, -2.5); body.add(t);
  }
  const beam = new THREE.SpotLight(0xffe6c0, 95, 95, 0.5, 0.85, 1.0);
  beam.position.set(0, 0.95, 2.5); beam.target.position.set(0, -0.2, 26);
  body.add(beam, beam.target);
  return { root, body, wheels, hood, trunk, door, bumperF, bumperR, mirror, antenna, beam, brake: mat.userData.uBrake };
}

/** The villains' sports car: the Duke's cream one, or Rick Vigor's white one with pink neon underneath. */
export function hdSportsCar(vigor = false) {
  const mat = paint(srcMat('duke'), { tailZ: -2.0, tailY: [0.62, 0.86], rough: 0.7, color: vigor ? 0xffffff : 0xe4e2de });
  const { root, body } = base('duke', mat);
  const wheels = wheelsFor('duke', body, mat, false);
  for (const sx of [-1, 1]) {
    const h = glowSprite(0xfff0d0, 0.8, 1.6); h.position.set(sx * 0.62, 0.44, 2.34); body.add(h);
    const t = glowSprite(0xff2010, 1.0, 0.7); t.position.set(sx * 0.6, 0.74, -2.34); body.add(t);
  }
  const pool = lightPool(0xffe6c0, 9, 26, 0.35); pool.position.z = 13; root.add(pool);
  if (vigor) { const u = lightPool(0xff2fa0, 5.4, 8.4, 1.5); u.position.y = 0.05; root.add(u); }
  return { root, body, wheels, brake: mat.userData.uBrake };
}

const wagonPaint = new Map();
export function hdWagon(tint = 0xffffff) {
  if (!wagonPaint.has(tint)) { const m = paint(srcMat('wagon'), { tailZ: -2.35, tailY: [0.5, 0.95], rough: 0.85, color: tint }); m.userData.keep = true; m.userData.uBrake.value = 1.3; wagonPaint.set(tint, m); }
  const mat = wagonPaint.get(tint);
  const { root, body } = base('wagon', mat);
  const wheels = wheelsFor('wagon', body, mat, false);
  for (const sx of [-1, 1]) { const t = glowSprite(0xff2010, 0.6, 0.5); t.position.set(sx * 0.86, 0.75, -2.64); body.add(t); }
  const pool = lightPool(0xffe6c0, 7, 18, 0.22); pool.position.z = 10; root.add(pool);
  return { root, body, wheels };
}
