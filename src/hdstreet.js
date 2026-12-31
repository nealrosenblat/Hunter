// The L.A. boulevard in HD, for the title, the opening credits and the endings: a photographed sunset, shop fronts with
// lit windows, a damp road that reflects them, palms, street lamps and parked cars. Same layout as env.js buildStreet.
import * as THREE from 'three';
import { Room } from './hdroom.js';
import { hdMap } from './hdassets.js';
import { chaseMap } from './chaseassets.js';
import { Batch } from './batch.js';
import { River } from './river.js';
import { hdWagon } from './hdcars.js';
import { makeSign } from './env.js';
import { std, canvasTex, shadowAt } from './hdwarehouse.js';
import { rand, pick } from './util.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** S: the scene object. Sets S.room, whose begin/end draw the road's reflection. */
export function hdStreet(S, { time = 'sunset', zMin = -160, zMax = 360, station = false } = {}) {
  const s = S.scene, set = time === 'sunset', haze = set ? 0xa8604c : 0x3c2c4a;
  s.fog = new THREE.Fog(haze, 40, set ? 460 : 400);
  const room = (S.room = new Room(S.game, s, { x0: -900, x1: 900, z0: -900, z1: 900, h: 99 }));

  // ---- sky: half a turn of photograph, mirrored, with the sun at the end of the street
  const sky = new THREE.ShaderMaterial({
    uniforms: { map: { value: hdMap('sunset') }, haze: { value: new THREE.Color(haze) }, tint: { value: set ? new THREE.Color(1.15, 1.02, 1.0) : new THREE.Color(0.42, 0.36, 0.62) }, sun: { value: set ? 1 : 0.25 } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `uniform sampler2D map; uniform vec3 haze, tint; uniform float sun; varying vec3 d;
      void main() { vec3 n = normalize(d);
        float u = abs(mod(atan(n.x, n.z) / 3.14159265 + 0.476 + 1.0, 2.0) - 1.0), el = asin(clamp(n.y, -1.0, 1.0));
        vec3 c = texture2D(map, vec2(clamp(u, 0.002, 0.998), clamp(0.16 + el / 0.95, 0.01, 0.99))).rgb;
        c = pow(c, vec3(1.15)) * tint; c = mix(c, c * 0.72, smoothstep(0.75, 1.3, el));
        c = mix(c, haze, 0.6 * exp(-max(el, 0.0) * 26.0)); if (el < 0.0) c = haze;
        float m = max(dot(n, normalize(vec3(0.0, 0.055, 1.0))), 0.0);
        c += vec3(1.0, 0.62, 0.28) * sun * (pow(m, 2600.0) * 5.0 + pow(m, 160.0) * 0.55 + pow(m, 14.0) * 0.16);
        gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), sky); dome.renderOrder = -10; dome.frustumCulled = false; s.add(dome);
  {
    const e = new THREE.Scene(), d = new THREE.Mesh(dome.geometry, sky); d.scale.setScalar(0.1); e.add(d);
    const w = new THREE.MeshBasicMaterial({ color: set ? 0x4a2c26 : 0x1c1626 }), g = new THREE.Mesh(new THREE.CircleGeometry(80, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1518 })); g.position.y = -1.5; e.add(g);
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 13, 130), w); b.position.set(sx * 11, 5, 0); e.add(b); }
    const pm = new THREE.PMREMGenerator(S.game.renderer); room.envRT = pm.fromScene(e, 0.01, 0.1, 200); pm.dispose(); w.dispose(); g.material.dispose(); g.geometry.dispose();
    s.environment = room.envRT.texture; s.environmentIntensity = set ? 0.9 : 0.85;
  }
  s.add(new THREE.HemisphereLight(set ? 0xffc8b0 : 0x9a90d8, 0x4a3a40, set ? 1.15 : 0.95));
  const sun = new THREE.DirectionalLight(set ? 0xffa060 : 0xff9a90, set ? 3.4 : 1.5); sun.position.set(-20, 18, 60); s.add(sun);
  // the camera crew's fill light, so faces turned away from the sun can be read
  const fill = new THREE.PointLight(set ? 0xffd8b8 : 0xc8c0ff, set ? 11 : 7, 14, 1.3); fill.position.set(0.8, 0.7, 0.3); S.camera.add(fill); s.add(S.camera);

  // ---- ground
  room.mirror(); room.mir.far = 420;

  const road = room.floor(-6, 6, zMin, zMax, room.photo('asphalt', { scale: 4.2, normal: 'asphalt_n', bump: 0.9, rough: 0.55, tone: 1.3, color: 0x9a949a, grime: 0.4, refl: 0.42, pools: true, ao: 0 }));
  const side = room.photo('concrete', { scale: 3, normal: 'concrete_n', bump: 0.6, rough: 0.8, tone: 1.2, color: 0xc0b4a8, grime: 0.45, ao: 0 });
  room.floor(-150, -6, zMin, zMax, side, 0.16); room.floor(6, 150, zMin, zMax, side, 0.16);
  const m = new Batch(), yel = C(0xb87c10), wh = C(0xa8a49c), kerb = C(0x857c74), dark = C(0x2a2628);
  const paint = (x, z, w, l, c, yaw = 0) => m.box(x, 0, z, yaw, w, 0.006, l, c);
  for (let z = zMin; z < zMax; z += 40) for (const x of [-0.14, 0.14]) paint(x, z + 20, 0.11, 40, yel);
  for (let z = zMin; z < zMax; z += 9) for (const x of [-3.3, 3.3]) paint(x, z, 0.12, 2.8, wh);
  for (const sx of [-1, 1]) for (let z = zMin; z < zMax; z += 6) { m.box(sx * 6.08, 0, z + 3, 0, 0.17, 0.165, 5.98, kerb); m.box(sx * 5.8, 0, z + 3, 0, 0.4, 0.005, 5.98, C(0x5a5552)); }
  for (const sx of [-1, 1]) for (let z = zMin; z < zMax; z += 1.6) m.box(sx * 7.75, 0.16, z, 0, 3.2, 0.002, 0.018, dark, null);
  for (let z = zMin + 30; z < zMax; z += 58) { m.box(-1.8, 0, z, 0, 0.72, 0.008, 0.72, dark); }
  const marks = room.mesh(m, std(0xffffff, 0.6, 0, { vertexColors: true })); room.mir.hidden.push(road, marks);

  // ---- buildings
  const FW = 11.6, FH = 14.6, P = new Map(), at = (z) => { const k = Math.floor((z - zMin) / 90); if (!P.has(k)) P.set(k, { f: new Batch(), p: new Batch(), t: new Batch() }); return P.get(k); };
  /** A front facing the road, on side sx, from z0 to z1. */
  const face = (b, sx, x, z0, z1, h, u0, u1, col, y = 0.16) => { const a = V(sx * x, y, sx > 0 ? z0 : z1), c = V(sx * x, y, sx > 0 ? z1 : z0); b.quad(a, c, V(c.x, y + h, c.z), V(a.x, y + h, a.z), V(-sx, 0, 0), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], col); };
  const SIGNS = [['DONUTS', '#ffb84a'], ['PAWN · GUNS · BRIDAL', '#ff4a4a'], ['LIQUOR', '#ff3fa4'], ['MULLET BARN', '#3ef2ff'], ['CASH 4 SAXOPHONES', '#ffd23f'], ['TAN-O-RAMA', '#ff8a3d'], ['VIDEO SHACK', '#3ef2ff'], ['WAFFLES 24 HRS', '#ffd23f'], ['PAGERS PAGERS', '#7aff6a'], ['KARATE & TAXES', '#ff4a4a']];
  // where each front's blank sign board is: middle across and height (fractions)
  const BOARD = [[0.5, 0.30, 0.44], [0.55, 0.305, 0.5], [0.5, 0.315, 0.5], [0.5, 0.315, 0.62], [0.5, 0.335, 0.3], [0.62, 0.32, 0.36]];
  let last = -1, k = 0;
  for (const sx of [-1, 1]) for (let z = zMin; z < zMax;) {
    if (station && sx < 0 && z + FW > -1 && z < 28.5) { z = 28.5; last = -1; continue; }
    let id = Math.floor(rand(0, 6)); if (id === last) id = (id + 1 + Math.floor(rand(0, 4))) % 6; last = id;
    const c = at(z), h = FH * rand(0.95, 1.08), wall = C([0xc88a88, 0xcabfa4, 0x8aa888, 0x6a4030, 0xd08a60, 0x7aa8b8][id], 0.95);
    face(c.f, sx, 9.4, z, z + FW, h, id / 6 + 0.002, (id + 1) / 6 - 0.002, C(0xffffff, rand(0.88, 1.05)));
    c.p.box(sx * 14.5, 0.16, z + FW / 2, 0, 10, h - 0.05, FW - 0.02, wall); c.p.box(sx * 9.45, h - 0.05, z + FW / 2, 0, 0.5, 0.42, FW + 0.04, wall);
    c.p.box(sx * rand(12, 16), h, z + rand(3, 8), 0, rand(2, 4), rand(1.2, 2.6), rand(2, 4), C(0x5a5050)); if (Math.random() < 0.4) c.p.beam(V(sx * 12, h, z + 4), V(sx * 12, h + rand(2, 4), z + 4), 0.03, dark);
    if (k < 14 && Math.random() < 0.55) { const [bx, by] = BOARD[id], [t, col] = SIGNS[k++ % SIGNS.length], q = makeSign(t, { w: 4.4, h: 0.86, bg: '#140f1a', fg: col, glow: col, font: 'bold 30px sans-serif' }); q.material.color.setScalar(1.7); const zz = sx > 0 ? z + bx * FW : z + (1 - bx) * FW; room.add(q, sx * 9.12, 0.16 + by * h, zz, -sx * Math.PI / 2); c.p.box(sx * 9.28, 0.16 + by * h - 0.49, zz, 0, 0.26, 0.98, 4.52, C(0x141018)); }
    z += FW + (Math.random() < 0.22 ? rand(1.5, 4) : 0);
  }
  // office blocks behind, over the roofs
  for (const sx of [-1, 1]) for (let z = zMin; z < zMax + 60; z += rand(22, 46)) { const fl = Math.floor(rand(5, 11)), h = fl * 3.63, w = Math.floor(rand(4, 7)) * 3.38, c = at(Math.min(z, zMax - 1)), x = sx * rand(34, 62), o = Math.floor(rand(0, 8)) / 8; c.t.box(x, 0, z, 0, 16.9, h, w, C(pick([0xffffff, 0xf0d8c8, 0xd8d8f0]), 0.9), (l) => [o, 0, o + Math.round(l / 3.38) / 8, fl / 8], false); c.p.box(x, h - 0.05, z, 0, 17.4, 0.7, w + 0.5, C(0x6a5a58)); }
  const lit = (name, k2) => { const q = std(0xffffff, 0.82, 0, { map: hdMap(name), emissiveMap: hdMap(name + '_e'), emissive: C(0xffc890, k2), vertexColors: true, envMapIntensity: 0.5 }); return q; };
  const FM = lit('boulevard', set ? 1.3 : 1.9), PM = std(0xffffff, 0.9, 0, { map: hdMap('oldbrick'), vertexColors: true, envMapIntensity: 0.5 }), TM = River.prototype.facade.call({}, 'tower');
  for (const c of P.values()) for (const [b, mat] of [[c.f, FM], [c.p, PM], [c.t, TM]]) if (!b.empty) room.mesh(b, mat);

  // ---- palms and lamps
  const PG = [0, 1, 2].map(() => River.prototype.palmGeo.call({}, rand(9.5, 13))), list = [[], [], []], lamps = [], halo = [];
  for (const sx of [-1, 1]) {
    for (let z = zMin + 6; z < zMax; z += 24) list[Math.floor(rand(0, 3))].push(new THREE.Matrix4().makeRotationY(rand(0, 6.28)).setPosition(sx * 7.0, 0.16, z + (sx > 0 ? 17 : 0)));
    for (let z = zMin + 20; z < zMax; z += 46) { if (station && sx < 0 && Math.abs(z - 14) < 16) continue; const zz = z + (sx > 0 ? 23 : 0); lamps.push(new THREE.Matrix4().makeRotationY(sx > 0 ? Math.PI : 0).setPosition(sx * 6.6, 0.16, zz)); halo.push([sx * 4.8, 6.75, zz]); }
  }
  const trunk = std(0xffffff, 0.95, 0, { vertexColors: true }), leaf = std(0xffffff, 0.6, 0, { map: chaseMap('frond'), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, emissiveMap: chaseMap('frond'), emissive: set ? C(0xd8a058, 0.55) : C(0x7a68a0, 0.3) });   // light through the leaves
  PG.forEach((g, i) => { if (list[i].length) { room.instances(g.trunk, trunk, list[i]); room.instances(g.leaf, leaf, list[i]); } });
  const L = new Batch(), gr = C(0x4b5058); L.beam(V(0, 0, 0), V(0, 6.1, 0), 0.08, gr); L.beam(V(0, 6.1, 0), V(0.5, 6.6, 0), 0.055, gr); L.beam(V(0.5, 6.6, 0), V(1.4, 6.72, 0), 0.05, gr); L.box(0, 0, 0, 0, 0.32, 0.5, 0.32, gr); L.box(1.75, 6.65, 0, 0, 0.8, 0.16, 0.3, gr);
  room.instances(L.geo(), std(0xffffff, 0.45, 0.6, { vertexColors: true }), lamps);
  room.instances(new THREE.BoxGeometry(0.5, 0.05, 0.22).translate(1.78, 6.62, 0), new THREE.MeshBasicMaterial({ color: C(0xffa050, 7), fog: false }), lamps, false);
  room.glows(halo, 0xffa050, 5, set ? 0.55 : 1.0);

  // ---- parked cars
  for (let i = 0; i < 6; i++) { const c = hdWagon(pick([0xffffff, 0xb8c8d8, 0xe0b8a0, 0xb8c8a8])), sx = i % 2 ? 1 : -1; c.root.position.set(sx * 4.75, 0, zMin + 40 + i * 52); c.root.rotation.y = sx > 0 ? 0 : Math.PI; s.add(c.root); s.add(shadowAt(sx * 4.75, zMin + 40 + i * 52, 2.7, 5.8)); }

  if (station) {
    const b = new Batch(), f = new Batch(), st = C(0x8a8278); face(f, -1, 9.4, 0.7, 27.3, 13.1, 0, 1, C(0xffffff), 0.16);
    room.mesh(f, lit('station', 1.7)); b.box(-16, 0.16, 14, 0, 13, 13, 26.5, st); b.box(-9.5, 13.1, 14, 0, 0.8, 0.5, 27.2, st);
    for (let i = 0; i < 3; i++) b.box(-9.4 + 0.45 * (2 - i) / 1, 0.16, 14, 0, 0.9, 0.13 * (i + 1), 5.6, C(0xa09890));
    for (const z of [10.6, 17.4]) b.beam(V(-9.1, 6.4, z), V(-7.6, 7.4, z), 0.035, C(0x8a6a2a));
    room.mesh(b, std(0xffffff, 0.85, 0, { vertexColors: true }));
    const flag = canvasTex(256, 160, (x) => { x.fillStyle = '#16305e'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#d8b040'; x.fillRect(0, 12, 256, 8); x.fillRect(0, 140, 256, 8); x.font = 'bold 40px serif'; x.textAlign = 'center'; x.fillText('METRO', 128, 76); x.fillText('POLICE', 128, 120); });
    for (const z of [10.6, 17.4]) room.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), std(0xffffff, 0.8, 0, { map: flag, side: THREE.DoubleSide })), -8.3, 6.45, z + 0.04, 0);
    const sign = makeSign('METRO POLICE · DIVISION 7', { w: 8, h: 0.8, bg: '#1a1d26', fg: '#f4e2b0', font: 'bold 19px serif', glow: '#d8a040' }); sign.material.color.setScalar(1.5); room.add(sign, -9.3, 4.35, 14, Math.PI / 2);
    for (const z of [11.9, 16.1]) { const p = new THREE.PointLight(0xffc070, 16, 11, 1.6); p.position.set(-8, 3.2, z); s.add(p); }
    room.glows([[-9.1, 2.95, 11.05], [-9.1, 2.95, 16.95]], 0xffc070, 1.8, 0.8);
  }
  return { groundY: () => 0 };
}
