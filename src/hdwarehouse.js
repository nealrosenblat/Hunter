// The Duke's warehouse in HD. Every wall, crate, shelf and barrel stands exactly where the classic one does
// (same addCollider calls, same numbers), so the shootout plays the same.
import * as THREE from 'three';
import { Room } from './hdroom.js';
import { hdMap, hdProp } from './hdassets.js';
import { Batch } from './batch.js';
import { hdDrum, hdBoxes, roundBox } from './hdprops.js';
import { makeSign } from './env.js';
import { blobShadow } from './models.js';
import { tex } from './textures.js';
import { rand, pick } from './util.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MAT = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), typeof s === 'number' ? V(s, s, s) : s);
export const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** A picture drawn on a canvas, as a texture. */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Swinging double-door leaf, frame and lamp-lit sign, shared by the warehouse and the gym. */
export function hdDoor(S, room, z, label, sign, tint) {
  const s = S.scene, pivot = new THREE.Group(); pivot.position.set(-1.5, 0, z);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.25, 0.14), std(tint, 0.45, 0.35, { map: hdMap('door') }));
  panel.position.set(1.5, 1.625, 0); pivot.add(panel); s.add(pivot);
  const f = new Batch(), c = C(0x3a3c3e); for (const d of [-0.3, 0.3]) { f.box(-1.66, 0, z + d, 0, 0.16, 3.42, 0.1, c); f.box(1.66, 0, z + d, 0, 0.16, 3.42, 0.1, c); f.box(0, 3.28, z + d, 0, 3.48, 0.16, 0.1, c); }
  room.mesh(f, std(0xffffff, 0.45, 0.5, { vertexColors: true }));
  sign.position.set(0, 3.85, z - 0.33); sign.rotation.y = Math.PI; s.add(sign);
  return { pivot, panel };
}

export function buildWarehouse(S) {
  const s = S.scene, W = 40, D = 90, H = 8;
  s.background = new THREE.Color(0x07080c);
  s.fog = new THREE.Fog(0x14131a, 16, 86);
  s.add(new THREE.HemisphereLight(0xaab4d8, 0x5a4634, 1.5));
  const moon = new THREE.DirectionalLight(0xccd6ff, 1.35); moon.position.set(6, 17, -10); s.add(moon);
  const room = (S.room = new Room(S.game, s, { x0: -W / 2, x1: W / 2, z0: 0, z1: D, h: H, cuts: [30, 60] }));
  room.environment({ wall: 0x2c221c, floor: 0x1c1a18, ceil: 0x101014, lamps: [[0, 6, 4, 1.4, 1.4, 0xffc070, 60], [-10, 6, -6, 1.4, 1.4, 0xffc070, 50], [10, 6, 10, 1.4, 1.4, 0xffc070, 50], [6, 7.6, -10, 4, 1.4, 0x90b0ff, 6], [-6, 7.6, 10, 4, 1.4, 0x90b0ff, 6]], power: 1.0 });
  room.mirror();

  // ---- shell
  const floor = room.floor(-W / 2, W / 2, 0, D, room.photo('concrete', { scale: 5, normal: 'concrete_n', bump: 0.8, rough: 0.42, tone: 1.25, color: 0x98948e, grime: 0.55, refl: 0.42, pools: true, lines: 4.2 }));
  room.mir.hidden.push(floor);
  const brick = room.photo('oldbrick', { scale: 2.6, normal: 'oldbrick_n', bump: 1.1, rough: 0.9, tone: 1.15, grime: 0.55, paint: { y: 1.45, color: 0x24463f } });
  room.wall(W, H, 0, 0, 0, brick); room.wall(W, H, 0, D, Math.PI, brick); room.wall(D, H, -W / 2, D / 2, Math.PI / 2, brick); room.wall(D, H, W / 2, D / 2, -Math.PI / 2, brick);
  S.addCollider(-W / 2 - 2, W / 2 + 2, -2, 0, H); S.addCollider(-W / 2 - 2, W / 2 + 2, D, D + 2, H);
  S.addCollider(-W / 2 - 2, -W / 2, 0, D, H); S.addCollider(W / 2, W / 2 + 2, 0, D, H);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), room.photo('rollup', { scale: 3.4, rough: 0.7, color: 0x6a6a70, grime: 0.6, tone: 1.3 })); roof.position.set(0, H, D / 2); s.add(roof);

  // steel trusses, purlins, pipes and conduit
  const steel = new Batch(), g = C(0x4c5258), rust = C(0x5a3a2a), pipe = C(0x6a4034);
  for (let z = 3; z < D; z += 6) {
    if (Math.abs(z - 30) < 1 || Math.abs(z - 60) < 1) continue;
    steel.box(0, H - 0.22, z, 0, W, 0.16, 0.22, g); steel.box(0, H - 1.15, z, 0, W, 0.14, 0.22, g);
    for (let x = -20; x < 20; x += 2.5) { steel.beam(V(x, H - 1.05, z), V(x + 1.25, H - 0.18, z), 0.04, g); steel.beam(V(x + 1.25, H - 0.18, z), V(x + 2.5, H - 1.05, z), 0.04, g); }
  }
  for (const x of [-13, -6.5, 0, 6.5, 13]) steel.box(x, H - 0.12, D / 2, 0, 0.12, 0.12, D, g);
  for (const [x, y, r, c] of [[-19.7, 5.0, 0.11, pipe], [-19.75, 4.65, 0.06, g], [19.7, 4.9, 0.13, C(0x7a7468)], [19.76, 4.5, 0.05, rust]]) for (const [z0, z1] of [[0, 30], [30, 60], [60, 90]]) steel.beam(V(x, y, z0), V(x, y, z1), r, c);
  for (const sx of [-1, 1]) for (let z = 4; z < D; z += 8) { steel.box(sx * 19.86, 0, z + 3.9, 0, 0.28, H, 0.34, g); }     // columns
  for (const [x, z] of [[-19.8, 13], [19.8, 26], [-19.8, 53], [19.8, 44]]) { steel.box(x, 1.2, z, 0, 0.24, 0.9, 0.6, C(0x5a6a70)); steel.beam(V(x, 2.1, z), V(x, 4.6, z), 0.03, g); }
  room.mesh(steel, std(0xffffff, 0.55, 0.45, { vertexColors: true }));

  // high windows with the city's glow behind them
  const winT = canvasTex(1024, 512, (x) => {
    for (let k = 0; k < 2; k++) { const gr = x.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#2a4a8a'); gr.addColorStop(0.6, '#5a6aa0'); gr.addColorStop(1, '#c08a60'); x.fillStyle = gr; x.fillRect(k * 512, 0, 512, 512); }
    for (let i = 0; i < 48; i++) { const cx = (i % 12) * 85.3, cy = Math.floor(i / 12) * 128, r = Math.random(); x.fillStyle = r < 0.12 ? 'rgba(6,8,14,.85)' : r < 0.3 ? 'rgba(180,160,120,.25)' : `rgba(10,14,26,${Math.random() * 0.4})`; x.fillRect(cx, cy, 85.3, 128); }
    x.strokeStyle = '#0a0b0e'; x.lineWidth = 9; for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(i * 85.3, 0); x.lineTo(i * 85.3, 512); x.stroke(); } for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 128); x.lineTo(1024, i * 128); x.stroke(); }
  });
  const win = new Batch(), one = C(0xffffff), glowW = [];
  for (const sx of [-1, 1]) for (let z = 7.9; z < D; z += 8) {
    const z0 = z - 2.6, z1 = z + 2.6, x = sx * 19.93, q = [V(x, 5.6, z0), V(x, 5.6, z1), V(x, 7.3, z1), V(x, 7.3, z0)]; if ((z0 < 30 && z1 > 30) || (z0 < 60 && z1 > 60)) continue;
    win.quad(q[0], q[1], q[2], q[3], V(-sx, 0, 0), [[0, 0], [1, 0], [1, 1], [0, 1]], one); glowW.push([sx * 19.2, 6.4, z]);
  }
  room.mesh(win, new THREE.MeshBasicMaterial({ map: winT, vertexColors: true, color: C(0xffffff, 1.25), side: THREE.DoubleSide }));
  room.glows(glowW, 0x5a78c8, 7, 0.16);
  // skylights and the moonlight falling through them
  const sk = new Batch(), sp = [[-6, 14], [6, 22], [6, 38], [-6, 50], [-9, 70], [9, 82]];
  for (const [x, z] of sp) sk.quad(V(x - 2, H - 0.02, z - 1.2), V(x + 2, H - 0.02, z - 1.2), V(x + 2, H - 0.02, z + 1.2), V(x - 2, H - 0.02, z + 1.2), V(0, -1, 0), [[0, 0], [0.7, 0], [0.7, 0.5], [0, 0.5]], one);
  room.mesh(sk, new THREE.MeshBasicMaterial({ map: winT, vertexColors: true, color: C(0x9ab8ff, 1.5), side: THREE.DoubleSide }));
  room.shafts(sp.map(([x, z]) => [x, H, z]), { r0: 1.5, r1: 2.7, len: 8, color: 0x7a9cff, power: 0.07 });

  // dock door
  const roll = room.wall(7, 5, 0, 0.06, 0, room.photo('rollup', { local: true, scale: [2, 1.4], rough: 0.5, metal: 0.4, grime: 0.6 }));
  const fr = new Batch(), hz = C(0xffffff); for (const x of [-3.7, 3.7]) fr.box(x, 0, 0.12, 0, 0.42, 5.2, 0.24, hz, (w, h) => [0, 0, w / 0.9, h / 0.9]); fr.box(0, 5.0, 0.12, 0, 7.8, 0.42, 0.24, hz, (w, h) => [0, 0, w / 0.9, h / 0.9]);
  const stripe = canvasTex(128, 128, (x) => { x.fillStyle = '#b08418'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#17161a'; for (const o of [-128, 0, 128]) { x.beginPath(); x.moveTo(o, 128); x.lineTo(o + 64, 128); x.lineTo(o + 192, 0); x.lineTo(o + 128, 0); x.fill(); } }); stripe.wrapS = stripe.wrapT = THREE.RepeatWrapping;
  room.mesh(fr, std(0xffffff, 0.6, 0.1, { map: stripe, vertexColors: true }));
  const dock = makeSign('LOADING DOCK', { w: 4, h: 0.7, bg: '#c9a020', fg: '#111', font: 'bold 44px sans-serif' }); room.add(dock, 0, 6.05, 0.1);

  // ---- inner walls and doors
  S.doors = [];
  for (const [z, id, needs, unlocks, label] of [[30, 'A', 'A', 'B', 'STOCKROOM'], [60, 'B', 'B', 'C', 'EMPLOYEES ONLY']]) {
    for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(18.4, H, 0.5), brick); room.add(m, sx * 10.8, H / 2, z); S.addCollider(sx > 0 ? 1.6 : -20, sx > 0 ? 20 : -1.6, z - 0.25, z + 0.25, H); }
    room.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, H - 3.3, 0.5), brick), 0, 3.3 + (H - 3.3) / 2, z);
    const { pivot, panel } = hdDoor(S, room, z, label, makeSign(label, { w: 3, h: 0.5, bg: '#7a1010', fg: '#fff', font: 'bold 40px sans-serif' }), 0xb8c4c0);
    const col = S.addCollider(-1.6, 1.6, z - 0.25, z + 0.25, H, { door: true });
    S.doors.push({ id, z, needs, unlocks, pivot, panel, col, open: false });
    room.glows([[0, 4.4, z - 0.5]], 0xff5030, 1.6, 0.5);
  }

  // ---- crates: stacks of 1.2 m boxes with stencils
  const boxes = [], sten = [], SZ = 1.2;
  const crateAt = (x, z, w, d, h) => {
    for (let i = 0; i < Math.round(w / SZ); i++) for (let k = 0; k < Math.round(d / SZ); k++) for (let j = 0; j < Math.round(h / SZ); j++) {
      const X = x - w / 2 + SZ * (i + 0.5) + rand(-0.02, 0.02), Z = z - d / 2 + SZ * (k + 0.5) + rand(-0.02, 0.02), ry = rand(-0.025, 0.025) + Math.floor(rand(0, 4)) * (Math.PI / 2);
      boxes.push(MAT(X, SZ * (j + 0.5), Z, ry));
      if (Math.random() < 0.45) sten.push(MAT(X, SZ * (j + 0.5), Z, Math.round(ry / (Math.PI / 2)) * (Math.PI / 2)));
    }
    s.add(shadowAt(x, z, w + 0.9, d + 0.9));
    S.addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h);
  };
  for (const c of [[-12, 9, 2.4, 2.4, 2.4], [-9.5, 9, 2.4, 2.4, 1.2], [8, 11, 2.4, 2.4, 2.4], [10.5, 11, 2.4, 2.4, 2.4], [10.5, 13.5, 2.4, 2.4, 1.2], [-4, 17, 2.4, 1.2, 1.2], [3.5, 18, 2.4, 2.4, 1.2], [-14, 20, 2.4, 2.4, 2.4], [14, 22, 2.4, 2.4, 1.2], [-6, 25, 2.4, 2.4, 2.4], [6, 26, 2.4, 2.4, 2.4], [16.5, 4, 2.4, 2.4, 2.4], [-16.5, 27, 2.4, 2.4, 1.2]]) crateAt(...c);
  // forklift
  const fl = hdProp('forklift'); room.add(fl, -3, 0, 10.55); s.add(shadowAt(-3, 10.4, 2, 3.6)); S.addCollider(-3.75, -2.25, 8.95, 12.3, 2.2);
  const cut = boxes.length, scut = sten.length;
  // stockroom
  for (const x of [-14, -8.5, 8.5, 14]) shelf(S, room, x, 45, 22);
  for (const c of [[-3, 38, 2.4, 2.4, 1.2], [4, 42, 2.4, 2.4, 2.4], [-4, 48, 2.4, 2.4, 2.4], [2.5, 53, 2.4, 1.2, 1.2], [-5.5, 56.5, 2.4, 2.4, 1.2], [17.5, 33, 2.4, 2.4, 1.2]]) crateAt(...c);
  const bg = roundBox(1.17, 1.19, 1.17, 0.018), bm = std(0xffffff, 0.85, 0, { map: hdMap('crate'), normalMap: hdMap('crate_n') });
  const st = canvasTex(512, 512, (x) => { x.fillStyle = 'rgba(24,18,12,.82)'; x.textAlign = 'center'; x.font = 'bold 78px Impact, "Arial Black", sans-serif'; x.fillText('DUKE', 256, 210); x.fillText('IMPORTS', 256, 290); x.font = 'bold 36px Impact, sans-serif'; x.fillText('DESIGNER DENIM', 256, 350); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${Math.random()})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 10, 1 + Math.random() * 3); } });
  const sg = new THREE.PlaneGeometry(1.0, 1.0).translate(0, 0, 0.592), sm = std(0xffffff, 0.9, 0, { map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [a, b, L, G, m, cast] of [[0, cut, boxes, bg, bm, true], [cut, boxes.length, boxes, bg, bm, true], [0, scut, sten, sg, sm, false], [scut, sten.length, sten, sg, sm, false]]) if (b > a) room.instances(G, m, L.slice(a, b), cast);

  lair(S, room);
  for (const [x, z] of [[-8.6, 22.6], [-7.7, 23.3], [9.2, 19.6], [6.2, 47], [7.0, 47.7], [-6.5, 40], [-11.5, 66], [11.5, 66]]) S.addBarrel(x, z);
  for (const [x, z] of [[17, 7], [-17.5, 35], [17.5, 57], [-17, 63], [17, 63], [0, 64.5]]) S.addDonut(x, z);

  // ---- hanging lamps
  const L = [[0, 10, true], [-10, 20, false], [10, 20, true], [0, 42, true], [-11, 40, false], [11, 52, false], [0, 52, false]], shade = new THREE.LatheGeometry([[0.06, 0.42], [0.1, 0.4], [0.13, 0.3], [0.2, 0.24], [0.5, 0.05], [0.62, -0.02], [0.63, -0.05]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  room.instances(shade, std(0x1f3a30, 0.35, 0.3, { side: THREE.DoubleSide }), L.map(([x, z]) => MAT(x, 6.25, z)), false);
  room.instances(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: C(0xffc070, 6) }), L.map(([x, z]) => MAT(x, 6.22, z)), false);
  room.instances(new THREE.CylinderGeometry(0.012, 0.012, 1.4, 5), std(0x111111), L.map(([x, z]) => MAT(x, 7.3, z)), false);
  room.shafts(L.map(([x, z]) => [x, 6.2, z]), { r0: 0.5, r1: 4.2, len: 6.2, color: 0xffb060, power: 0.10 });
  room.glows(L.map(([x, z]) => [x, 6.15, z]), 0xffb060, 3.2, 0.9);
  for (const [x, z, on] of L) if (on) { const p = new THREE.PointLight(0xffc27a, 95, 26, 1.75); p.position.set(x, 5.8, z); s.add(p); }
  // posters by the time clock
  for (let z = 8; z < 58; z += 14) { const t = hdMap('posters').clone(); t.repeat.set(0.235, 0.97); t.offset.set(0.008, 0.015); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.0), std(0xd8d0c8, 0.6, 0, { map: t })); room.add(p, -19.97, 2.5, z, Math.PI / 2); }
  // loose stock along the walls
  for (const [x, z, r] of [[-18.6, 14, 0.3], [18.7, 13, 2], [18.6, 28, 1]]) { const b = hdBoxes(); room.add(b, x, 0, z, r); }
  room.bucket(S.doors);
}
export function shadowAt(x, z, w, d) { const b = blobShadow(w, d); b.position.set(x, 0.02, z); return b; }

/** Pallet racking full of jeans: a photo of the shelves set behind real uprights and beams. */
function shelf(S, room, x, z, len) {
  const pic = (S.shelfM ||= std(0xdde4ff, 0.8, 0, { map: hdMap('shelf'), emissive: 0x0a1020 })), hh = 4.4, wide = 5.5, n = Math.round(len / wide);
  const b = new Batch(), w = C(0xffffff);
  for (const sx of [-1, 1]) { const X = x + sx * 0.5; for (let i = 0; i < n; i++) { const z0 = z - len / 2 + i * wide, z1 = z0 + wide, q = sx > 0 ? [z1, z0] : [z0, z1]; b.quad(V(X, 0.05, q[0]), V(X, 0.05, q[1]), V(X, hh, q[1]), V(X, hh, q[0]), V(sx, 0, 0), [[0.012, 0.01], [0.988, 0.01], [0.988, 0.985], [0.012, 0.985]], w); } }
  room.mesh(b, pic);
  const f = new Batch(), blue = C(0x2c4a72), or = C(0xb0561c), cs = Math.PI / 2;
  for (let i = 0; i <= n * 2; i++) { const zz = z - len / 2 + (i * wide) / 2; for (const sx of [-0.68, 0.68]) f.box(x + sx, 0, zz, 0, 0.1, 4.55, 0.1, blue); for (let y = 0.2; y < 4; y += 1.05) f.beam(V(x - 0.68, y, zz), V(x + 0.68, y + 1.0, zz), 0.02, blue); }
  for (const y of [0.06, 1.44, 2.9, 4.32]) { for (const sx of [-0.68, 0.68]) f.box(x + sx, y, z, 0, 0.07, 0.13, len, or); f.box(x, y + 0.02, z, 0, 1.3, 0.05, len, C(0x5c5a54)); }
  room.mesh(f, std(0xffffff, 0.5, 0.35, { vertexColors: true }));
  const e = new Batch(); for (const k of [-1, 1]) e.box(x, 0, z + k * (len / 2 - 0.12), 0, 1.0, 4.3, 0.06, C(0x1a1c20)); room.mesh(e, std(0xffffff, 0.8, 0, { vertexColors: true }));
  for (let k = -len / 2 + 1.5; k < len / 2 - 1; k += rand(2.2, 4)) { const o = hdBoxes(); o.children.pop(); room.add(o, x, 4.42, z + k, rand(0, 6)); }
  S.scene.add(shadowAt(x, z, 2.4, len + 1));
  S.addCollider(x - 0.75, x + 0.75, z - len / 2, z + len / 2, 4.4);
}

/** The Duke's private disco. */
function lair(S, room) {
  const s = S.scene, nx = 8, nz = 7, m4 = new THREE.Matrix4();
  const tm = new THREE.MeshBasicMaterial({ color: 0xffffff });
  tm.defines = { USE_UV: '' };
  tm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRefl: room.mir.uRefl, uReflM: room.mir.uReflM, uOn: room.mir.uOn });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec4 vR; varying vec3 vP, vN2; uniform mat4 uReflM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv - 0.5; vec4 wq = modelMatrix * instanceMatrix * vec4(position, 1.0); vR = uReflM * vec4(wq.x, 0.0, wq.z, 1.0); vP = wq.xyz; vN2 = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec4 vR; varying vec3 vP, vN2; uniform sampler2D uRefl; uniform float uOn;')
      .replace('#include <opaque_fragment>', `
      float e = max(abs(vQ.x), abs(vQ.y));
      outgoingLight *= vN2.y > 0.5 ? (0.45 + 1.5 * exp(-dot(vQ, vQ) * 9.0)) * (1.0 - smoothstep(0.465, 0.48, e)) : 0.1;
      if (uOn > 0.5 && vN2.y > 0.5) { float nv = clamp(normalize(cameraPosition - vP).y, 0.0, 1.0); outgoingLight = mix(outgoingLight, textureLod(uRefl, vR.xy / vR.w, 1.2).rgb, (0.05 + 0.95 * pow(1.0 - nv, 4.0)) * 0.85); }
      #include <opaque_fragment>`);
  };
  S.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.96, 0.06, 1.96), tm, nx * nz);
  let i = 0; for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { m4.makeTranslation(-7 + a * 2, 0.03, 71 + b * 2); S.tiles.setMatrixAt(i, m4); S.tiles.setColorAt(i, C(0x221a2a)); i++; }
  s.add(S.tiles); room.mir.hidden.push(S.tiles); S.tileGrid = { nx, nz }; S.tileT = 0;
  // booth: turntables in the middle, road cases either side
  const booth = hdProp('djbooth'); booth.scale.set(1, 1, 1); room.add(booth, 0, 0, 87.6, Math.PI); S.addCollider(-3, 3, 86.8, 88.4, 1.3);
  const cs = new Batch(), al = C(0xa8acb2), bk = C(0x16161a);
  for (const x of [-2.42, 2.42]) { cs.box(x, 0.02, 87.6, 0, 1.14, 1.24, 1.3, bk); for (const y of [0.02, 0.62, 1.2]) cs.box(x, y, 87.6, 0, 1.18, 0.05, 1.34, al); for (const a of [-0.57, 0.57]) for (const b of [-0.65, 0.65]) cs.box(x + a, 0, 87.6 + b, 0, 0.05, 1.27, 0.05, al); }
  room.mesh(cs, std(0xffffff, 0.35, 0.55, { vertexColors: true }));
  for (const x of [-8.5, 8.5]) { const p = hdProp('speaker'); p.scale.setScalar(1.42); room.add(p, x, 0, 88, Math.PI); S.addCollider(x - 0.8, x + 0.8, 87.2, 88.8, 3.2); s.add(shadowAt(x, 88, 2.4, 2.2)); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: tex('neon'), color: C(0xffffff, 1.7) })); room.add(sign, 0, 5.2, 89.93, Math.PI);
  room.glows([[-3, 5.2, 89.4], [3, 5.2, 89.4]], 0xff2f90, 6, 0.35);
  // neon tube running round the room
  const n = new Batch(), a = C(0xff2f90, 3.2), c = C(0x28d8ff, 3.2);
  for (const sx of [-1, 1]) { n.box(sx * 19.6, 3.4, 75.2, 0, 0.05, 0.05, 29, a); n.box(sx * 19.6, 3.62, 75.2, 0, 0.05, 0.05, 29, c); }
  for (const [x, w] of [[-13, 12], [13, 12]]) { n.box(x, 3.4, 89.8, 0, w, 0.05, 0.05, a); n.box(x, 3.62, 89.8, 0, w, 0.05, 0.05, c); }
  room.mesh(n, new THREE.MeshBasicMaterial({ vertexColors: true }));
  // jeans, couches
  for (const [x, z] of [[-15, 68], [15, 68], [-15, 82], [15, 82]]) { for (const k of [-1.65, 0, 1.65]) { const r = hdProp('jeansrack'); room.add(r, x, 0, z + k, Math.PI / 2 * Math.sign(-x)); } s.add(shadowAt(x, z, 2, 5.6)); S.addCollider(x - 0.6, x + 0.6, z - 2.5, z + 2.5, 1.7); }
  for (const x of [-12.5, 12.5]) { const o = hdProp('couch'); o.scale.set(1.3, 0.92, 0.95); room.add(o, x, 0, 75, x < 0 ? Math.PI / 2 : -Math.PI / 2); s.add(shadowAt(x, 75, 2.1, 4.2)); S.addCollider(x - 0.6, x + 0.6, 73.3, 76.7, 0.9); }
  // mirror ball
  S.ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 40, 24), std(0xf4f6ff, 0.13, 1, { flatShading: true, envMapIntensity: 3 })); S.ball.position.set(0, 6.3, 77); s.add(S.ball);
  room.u.uBall.value.set(0, 6.3, 77);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 5), std(0x111111)); room.add(cord, 0, 7.4, 77);
  // idle: the room's own pink and blue; the boss fight sets them moving (updateLair)
  S.discoLights = [new THREE.PointLight(0xff3fa4, 0, 26, 1.5), new THREE.PointLight(0x3ef2ff, 0, 26, 1.5), new THREE.PointLight(0xffd23f, 0, 22, 1.5)];
  S.idleLights = [[-13, 4.6, 73, 85], [13, 4.6, 73, 85], [0, 4.4, 84, 34]];
  for (const L of S.discoLights) { L.position.set(0, 4, 77); s.add(L); }
}
