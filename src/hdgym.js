// The Vigor Body Temple in HD: same footprint, cover and colliders as the classic gym, dressed with photo surfaces,
// real machines, mirrors that work and an after-hours neon glow.
import * as THREE from 'three';
import { Room } from './hdroom.js';
import { hdMap, hdProp } from './hdassets.js';
import { Batch } from './batch.js';
import { roundBox } from './hdprops.js';
import { makeSign } from './env.js';
import { tex } from './textures.js';
import { std, canvasTex, hdDoor, shadowAt } from './hdwarehouse.js';
import { rand } from './util.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MAT = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

export function buildGym(S) {
  const s = S.scene, W = 40, D = 90, H = 6;
  s.background = new THREE.Color(0x0a0712);
  s.fog = new THREE.Fog(0x1c1428, 26, 100);
  s.add(new THREE.HemisphereLight(0xe8e0ff, 0x5a4860, 0.72));
  const dl = new THREE.DirectionalLight(0xfff0f6, 0.95); dl.position.set(-6, 18, -9); s.add(dl);
  const room = (S.room = new Room(S.game, s, { x0: -W / 2, x1: W / 2, z0: 0, z1: D, h: H, cuts: [30, 60] }));
  room.environment({ wall: 0x8a8088, floor: 0x4a4048, ceil: 0x9a929a, h: 6, lamps: [-10, 0, 10].flatMap((x) => [-10, -2, 6].map((z) => [x, 5.8, z, 3, 1, 0xfff4ec, 9])).concat([[0, 4.6, -14.6, 9, 0.6, 0xff3fa4, 14]]), power: 0.75 });
  room.mirror();

  // ---- floors
  const lobby = room.floor(-W / 2, W / 2, 0, 30, room.photo('terrazzo', { scale: 2.4, rough: 0.14, tone: 1.6, color: 0xa8949c, grime: 0.2, refl: 0.75, gloss: 1 }));
  const rubber = room.floor(-W / 2, W / 2, 30, 60, room.photo('asphalt', { scale: 2.2, rough: 0.6, tone: 1.6, color: 0x6e6a78, grime: 0.25, refl: 0.3 }));
  const wood = room.floor(-W / 2, W / 2, 60, D, room.photo('maple', { scale: 3.6, rough: 0.2, tone: 1.35, color: 0xd8b898, grime: 0.15, refl: 0.6, gloss: 1 }));
  room.mir.hidden.push(lobby, rubber, wood);
  const seams = new Batch(), dk = C(0x15141a); for (let x = -18; x <= 18; x += 2) seams.box(x, 0, 45, 0, 0.018, 0.004, 29.5, dk); for (let z = 32; z < 60; z += 2) seams.box(0, 0, z, 0, 40, 0.004, 0.018, dk);
  const fl = C(0x14b8b0), pk = C(0xd8307f);                                                                                   // painted lanes
  for (const x of [-3.2, 3.2]) seams.box(x, 0, 45, 0, 0.16, 0.006, 29.4, pk);
  seams.box(0, 0, 75, 0, 0.1, 0.005, 29, fl); for (const z of [68, 82]) seams.box(0, 0, z, 0, 38, 0.005, 0.1, fl);
  room.mir.hidden.push(room.mesh(seams, std(0xffffff, 0.5, 0, { vertexColors: true })));

  // ---- shell
  const wall = room.photo('gymwall', { scale: [3, H], rough: 0.6, tone: 1.35, color: 0xd8d0dc, grime: 0.3 });
  room.wall(W, H, 0, 0, 0, wall); room.wall(W, H, 0, D, Math.PI, wall); room.wall(D, H, -W / 2, D / 2, Math.PI / 2, wall); room.wall(D, H, W / 2, D / 2, -Math.PI / 2, wall);
  S.addCollider(-W / 2 - 2, W / 2 + 2, -2, 0, H); S.addCollider(-W / 2 - 2, W / 2 + 2, D, D + 2, H);
  S.addCollider(-W / 2 - 2, -W / 2, 0, D, H); S.addCollider(W / 2, W / 2 + 2, 0, D, H);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), room.photo('ceiling', { scale: 2.4, normal: 'ceiling_n', bump: 1.2, rough: 0.95, tone: 1.8, color: 0x8c8692, grime: 0.2, emissive: 0.22 })); ceil.position.set(0, H, D / 2); s.add(ceil);
  // recessed light panels, with a frame
  const pan = new Batch(), lit = new Batch(), white = C(0xffffff), gl = [];
  for (let z = 6; z < D; z += 8) for (const x of [-10, 0, 10]) { pan.box(x, H - 0.05, z, 0, 2.5, 0.05, 1.3, C(0xb8b8bc)); lit.quad(V(x - 1.15, H - 0.055, z - 0.55), V(x + 1.15, H - 0.055, z - 0.55), V(x + 1.15, H - 0.055, z + 0.55), V(x - 1.15, H - 0.055, z + 0.55), V(0, -1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]], white); gl.push([x, H - 0.3, z]); }
  room.mesh(pan, std(0xffffff, 0.5, 0.2, { vertexColors: true }));
  const louv = canvasTex(256, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#d8d4d8'); g.addColorStop(0.3, '#fff'); g.addColorStop(0.7, '#fff'); g.addColorStop(1, '#d8d4d8'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); x.strokeStyle = 'rgba(70,66,80,.5)'; x.lineWidth = 3; for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(i * 21.3, 0); x.lineTo(i * 21.3, 128); x.stroke(); } for (const y of [2, 64, 126]) { x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); } });
  room.mesh(lit, new THREE.MeshBasicMaterial({ map: louv, vertexColors: true, color: C(0xfff4ec, 1.5), side: THREE.DoubleSide }));
  room.glows(gl, 0xfff0e8, 4.2, 0.10);
  // skirting and a chrome bumper rail
  const trim = new Batch(), sk = C(0x2a2430), ch = C(0xc0c4cc);
  for (const sx of [-1, 1]) for (const [a, b] of [[0, 29.7], [30.3, 59.7], [60.3, 90]]) { trim.box(sx * 19.96, 0, (a + b) / 2, 0, 0.06, 0.16, b - a, sk); }
  for (const z of [0.04, 89.96]) trim.box(0, 0, z, 0, 40, 0.16, 0.06, sk);
  room.mesh(trim, std(0xffffff, 0.35, 0.3, { vertexColors: true }));

  // ---- the front: glass doors onto Wilshire at night
  const street = canvasTex(1024, 512, (x) => { x.drawImage(hdMap('boulevard').image, 700, 0, 1700, 860, 0, -20, 1024, 520); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#28305e'; x.fillRect(0, 0, 1024, 512); x.globalCompositeOperation = 'lighter'; x.filter = 'blur(6px)'; for (let i = 0; i < 26; i++) { x.fillStyle = ['rgba(255,170,80,.6)', 'rgba(255,60,120,.5)', 'rgba(90,210,255,.45)', 'rgba(255,40,30,.6)'][i % 4]; x.beginPath(); x.arc(Math.random() * 1024, 330 + Math.random() * 130, 4 + Math.random() * 12, 0, 7); x.fill(); } x.filter = 'none'; });
  room.wall(6.3, 3.2, 0, 0.04, 0, new THREE.MeshBasicMaterial({ map: street, color: C(0xffffff, 0.8) }));
  const fr = new Batch(); for (const x of [-3.2, -0.05, 0.05, 3.2]) fr.box(x, 0, 0.09, 0, 0.1, 3.3, 0.12, ch); for (const y of [0, 3.22]) fr.box(0, y, 0.09, 0, 6.5, 0.1, 0.12, ch); for (const x of [-1.6, 1.6]) { fr.beam(V(x - 1.2, 1.1, 0.2), V(x + 1.2, 1.1, 0.2), 0.03, ch); for (const k of [-1.1, 1.1]) fr.beam(V(x + k, 1.1, 0.08), V(x + k, 1.1, 0.2), 0.02, ch); }
  room.mesh(fr, std(0xffffff, 0.2, 0.95, { vertexColors: true }));
  const sign = (t, o, x, y, z, ry = 0, k = 1.9) => { const m = makeSign(t, o); if (o.glow) m.material.color.setScalar(k); return room.add(m, x, y, z, ry); };
  sign('VIGOR BODY TEMPLE', { w: 9, h: 1.1, bg: '#12082e', fg: '#ff3fa4', font: 'bold 34px sans-serif', glow: '#ff3fa4' }, 0, 4.6, 0.08);
  sign('FEEL THE VIGOR!', { w: 4.5, h: 0.6, bg: '#12082e', fg: '#3ef2ff', font: 'italic bold 30px sans-serif', glow: '#3ef2ff' }, 10, 4.5, 0.08);
  room.glows([[-3, 4.6, 0.6], [3, 4.6, 0.6]], 0xff3fa4, 5, 0.3);

  // ---- inner walls, doors
  S.doors = [];
  for (const [z, id, needs, unlocks, label, bg] of [[30, 'A', 'A', 'B', 'MEMBERS ONLY', '#14b8b0'], [60, 'B', 'B', 'C', 'STAFF ONLY', '#ff3fa4']]) {
    for (const sx of [-1, 1]) { room.add(new THREE.Mesh(new THREE.BoxGeometry(18.4, H, 0.5), wall), sx * 10.8, H / 2, z); S.addCollider(sx > 0 ? 1.6 : -20, sx > 0 ? 20 : -1.6, z - 0.25, z + 0.25, H); }
    room.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, H - 3.3, 0.5), wall), 0, 3.3 + (H - 3.3) / 2, z);
    const { pivot, panel } = hdDoor(S, room, z, label, makeSign(label, { w: 3, h: 0.5, bg, fg: '#fff', font: 'bold 40px sans-serif' }), 0xf0c8dc);
    S.doors.push({ id, z, needs, unlocks, pivot, panel, col: S.addCollider(-1.6, 1.6, z - 0.25, z + 0.25, H, { door: true }), open: false });
  }

  const put = (name, x, z, ry = 0, sc = 1) => { const p = hdProp(name); if (typeof sc === 'number') p.scale.setScalar(sc); else p.scale.set(...sc); return room.add(p, x, 0, z, ry); };
  const shade = (x, z, w, d) => s.add(shadowAt(x, z, w, d));
  const block = (x, z, w, d, h) => S.addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h);
  /** Stacked gym mats: soft slabs in club colours. */
  const matG = new Map(), matM = [0x2458b8, 0xd8307f, 0x14a8a0].map((c) => std(c, 0.55));
  const mats = (x, z, w, d, h) => { const n = Math.round(h / 0.2), k = `${w},${d}`; if (!matG.has(k)) matG.set(k, roundBox(w, 0.19, d, 0.045)); const base = Math.floor(rand(0, 3)); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(matG.get(k), matM[(base + (i >> 1)) % 3]); room.add(m, x + rand(-0.03, 0.03), 0.1 + i * 0.2, z + rand(-0.03, 0.03), rand(-0.02, 0.02)); } shade(x, z, w + 0.7, d + 0.7); block(x, z, w, d, h); };
  /** Counter with a gloss front, chrome lines and a stone top. */
  const counter = (x, z, w, d, h, col) => { const b = new Batch(), c = C(col), t = C(0xf0ece6); b.box(x, 0.1, z, 0, w, h - 0.1, d, c); b.box(x, 0, z, 0, w - 0.12, 0.1, d - 0.12, C(0x15131a)); for (const y of [0.32, 0.62, 0.92]) if (y < h - 0.1) b.box(x, y, z, 0, w + 0.02, 0.025, d + 0.02, ch); b.box(x, h, z, 0, w + 0.24, 0.07, d + 0.24, t); const m = room.mesh(b, std(0xffffff, 0.18, 0.1, { vertexColors: true })); m.userData.shCast = undefined; shade(x, z, w + 1, d + 1); block(x, z, w, d, h); };

  // ================================================================ lobby
  counter(-10, 12, 6, 1.3, 1.15, 0xd8307f);
  const crt = new Batch(); crt.box(-11.5, 1.22, 12.1, 0, 0.5, 0.06, 0.4, C(0xd8d0b8)); crt.box(-11.5, 1.28, 12.15, 0, 0.56, 0.44, 0.44, C(0xd8d0b8)); crt.box(-11.5, 1.22, 12.55, 0, 0.6, 0.035, 0.22, C(0xcac2aa)); room.mesh(crt, std(0xffffff, 0.5, 0, { vertexColors: true }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.32), new THREE.MeshBasicMaterial({ color: C(0x2aff7a, 1.1) })); room.add(scr, -11.5, 1.5, 12.375, 0); const ph = hdProp('phone'); room.add(ph, -8.2, 1.22, 12, 0.4);
  const deskSign = makeSign('MEMBERSHIPS\nTODAY ONLY $9,999', { w: 2.2, h: 0.7, bg: '#14b8b0', fg: '#fff', font: 'bold 26px sans-serif' }); room.add(deskSign, -9, 0.66, 11.32, Math.PI);
  // turnstile
  const tn = new Batch(); for (const x of [3.2, 5.4]) { tn.box(x, 0, 8, 0, 0.28, 1.0, 0.5, ch); tn.box(x, 1.0, 8, 0, 0.32, 0.05, 0.56, C(0x24222a)); S.addCollider(x - 0.15, x + 0.15, 7.85, 8.15, 1.0); } for (const [y, z] of [[0.85, 8], [0.55, 8.12]]) tn.beam(V(3.3, y, z), V(5.3, y, z), 0.025, ch); room.mesh(tn, std(0xffffff, 0.22, 0.9, { vertexColors: true }));
  // juice bar
  counter(14.6, 20, 1.4, 9, 1.15, 0x109890);
  const jarG = new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.13, 0.4], [0.135, 0.42], [0.09, 0.45], [0, 0.46]].map(([a, b]) => new THREE.Vector2(a, b)), 20), jb = new Batch();
  [0x7aff6a, 0xff7a2a, 0xff3fa4, 0xb07aff].forEach((c, i) => { const z = 16.6 + i * 2.2; jb.box(14.6, 1.22, z, 0, 0.28, 0.2, 0.28, C(0xb8bcc4)); room.add(new THREE.Mesh(jarG, std(c, 0.12, 0, { emissive: c, emissiveIntensity: 0.25 })), 14.6, 1.42, z); });
  for (let i = 0; i < 4; i++) { const z = 16.8 + i * 2.2; room.add(new THREE.Mesh(S.stoolG ||= new THREE.CylinderGeometry(0.22, 0.24, 0.1, 24), std(0xd8307f, 0.35)), 13.2, 0.8, z); jb.beam(V(13.2, 0, z), V(13.2, 0.78, z), 0.03, ch); jb.box(13.2, 0, z, 0, 0.4, 0.03, 0.4, ch); }
  room.mesh(jb, std(0xffffff, 0.25, 0.85, { vertexColors: true }));
  sign('JUICE BAR\nWHEATGRASS · CAROB\nPROTEIN BLAST', { w: 3.6, h: 1.4, bg: '#1a1030', fg: '#ffd23f', font: 'bold 26px sans-serif', glow: '#ffb020' }, 19.95, 3.9, 20, -Math.PI / 2, 1.3);
  for (const [x, z] of [[-17.5, 3], [-4.5, 18], [7, 25.5], [-15.5, 27.5], [17.5, 27.5]]) { put('fern', x, z, rand(0, 6), 1.12); shade(x, z, 1.5, 1.5); block(x, z, 0.9, 0.9, 1.6); }
  put('couch', -16.5, 18.5, Math.PI / 2, [1.38, 0.95, 0.98]); shade(-16.5, 18.5, 2.1, 4.4); block(-16.5, 18.5, 1.3, 3.6, 0.9);
  for (const [x, z] of [[2.5, 17.5], [-6, 26], [11, 11]]) mats(x, z, 2.2, 1.3, 1.2);
  const poster = (k, x, z, ry) => { const t = hdMap('posters').clone(); t.repeat.set(0.235, 0.97); t.offset.set(0.008 + k * 0.25, 0.015); const f = new Batch(); const g = new THREE.Group(); f.box(0, -1.12, 0.0, 0, 1.34, 2.24, 0.05, C(0x1a1a20)); g.add(new THREE.Mesh(f.geo(), std(0xffffff, 0.3, 0.5, { vertexColors: true })), Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(1.24, 2.14), std(0xf0f0f0, 0.25, 0, { map: t })))); g.children[1].position.z = 0.03; room.add(g, x, 2.6, z, ry); };
  poster(1, -19.94, 8, Math.PI / 2); poster(2, -19.94, 22, Math.PI / 2); poster(3, 19.94, 10, -Math.PI / 2);

  // ================================================================ weight room
  for (const x of [-13, -10, -7]) { put('treadmill', x, 37.5, Math.PI, [0.98, 1.05, 1.27]); shade(x, 37.5, 1.7, 2.9); block(x, 37.5, 1.0, 2.2, 1.6); }
  for (const x of [7, 9.5, 12]) { put('bike', x, 37.5, Math.PI); shade(x, 37.5, 1.1, 1.9); block(x, 37.5, 0.7, 1.4, 1.3); }
  for (const x of [-13.5, 13.5]) { put('squatrack', x, 48, Math.PI, [1.06, 1.02, 0.72]); shade(x, 48, 2.8, 2.2); block(x, 48, 2, 1.4, 2.4); }
  for (const x of [-4.5, 4.5]) { put('bench', x, 51.5, 0, [1.3, 1, 1]); shade(x, 51.6, 2.6, 2.4); S.addCollider(x - 1.1, x + 1.1, 50.7, 52.5, 1.25); }
  for (const sx of [-1, 1]) { for (const k of [-5.6, -2.8, 0, 2.8, 5.6]) put('dumbbells', sx * 18.95, 47 + k, -sx * Math.PI / 2, [1.06, 0.72, 0.95]); shade(sx * 18.9, 47, 1.8, 15); block(sx * 18.9, 47, 1.1, 14, 1.1); }
  mats(0, 42.5, 2.4, 1.2, 1.2);
  const glass = room.still(V(0, 1.7, 45.5), 30.25, 59.75);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 2.5), glass); room.add(m, sx * 19.94, 2.75, 45, -sx * Math.PI / 2);
    const j = new Batch(); for (let z = 32; z <= 58; z += 2.6) j.box(sx * 19.93, 1.5, z, 0, 0.03, 2.5, 0.02, C(0x30343c)); j.box(sx * 19.92, 1.46, 45, 0, 0.05, 0.05, 26, ch); j.box(sx * 19.92, 4.0, 45, 0, 0.05, 0.05, 26, ch); room.mesh(j, std(0xffffff, 0.25, 0.9, { vertexColors: true }));
  }
  sign('NO PAIN · NO GAIN', { w: 8, h: 0.9, bg: '#1a1030', fg: '#ffd23f', font: 'bold 34px sans-serif', glow: '#ffd23f' }, 0, 4.8, 59.68, Math.PI);
  const ballG = new THREE.SphereGeometry(1, 32, 22);
  const ball = (x, z, r, c) => { const m = new THREE.Mesh(ballG, std(c, 0.3)); m.scale.setScalar(r); room.add(m, x, r, z); shade(x, z, r * 2.4, r * 2.4); };
  for (const [x, z, c] of [[-2, 34, 0xd8307f], [3, 56, 0x14a8a0], [-9, 56, 0xe8b020], [15, 33, 0x9a5ae0]]) ball(x, z, 0.3, c);

  // ================================================================ Vigor's studio
  // the back wall is one big mirror
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(36, 3.2), room.still(V(0, 1.7, 76), 60.25, 90)); room.add(gm, 0, 2.0, 89.93, Math.PI);
  const bj = new Batch(); for (let x = -18; x <= 18; x += 3) bj.box(x, 0.4, 89.9, 0, 0.025, 3.2, 0.03, C(0x30343c)); bj.box(0, 3.58, 89.9, 0, 36, 0.06, 0.06, ch); bj.beam(V(-18, 1.1, 89.6), V(18, 1.1, 89.6), 0.035, C(0xa87848)); room.mesh(bj, std(0xffffff, 0.25, 0.7, { vertexColors: true }));
  sign('FEEL THE VIGOR!', { w: 10, h: 1.4, bg: '#12082e', fg: '#ff3fa4', font: 'italic bold 36px sans-serif', glow: '#ff3fa4' }, 0, 4.7, 89.9, Math.PI);
  room.glows([[-3, 4.7, 89.4], [3, 4.7, 89.4]], 0xff3fa4, 6, 0.3);
  const st = new Batch(); st.box(0, 0, 86.5, 0, 10, 0.18, 4, C(0x5a2a90)); room.mesh(st, std(0xffffff, 0.25, 0, { vertexColors: true }));
  const nb = new Batch(), n1 = C(0x3ef2ff, 3), n2 = C(0xff2f90, 3); nb.box(0, 0.17, 84.48, 0, 10, 0.04, 0.05, n1);
  for (const sx of [-1, 1]) { nb.box(sx * 19.9, 5.5, 75.2, 0, 0.05, 0.05, 29, n2); nb.box(sx * 19.9, 5.3, 75.2, 0, 0.05, 0.05, 29, n1); }
  for (const sx of [-1, 1]) { nb.box(sx * 19.9, 5.6, 15, 0, 0.05, 0.05, 29, n2); nb.box(sx * 19.9, 5.4, 15, 0, 0.05, 0.05, 29, n1); }
  room.mesh(nb, new THREE.MeshBasicMaterial({ vertexColors: true }));
  const boom = hdProp('boombox'); boom.scale.setScalar(1.35); room.add(boom, 3.8, 0.18, 88, Math.PI);
  // hot tub
  put('hottub', -13.5, 80, Math.PI * 0.75, [1.06, 0.86, 1.06]); shade(-13.5, 80, 5, 5);
  S.tubWater = new THREE.Mesh(new THREE.CircleGeometry(1.42, 32).rotateX(-Math.PI / 2), std(0x58d8f0, 0.06, 0, { transparent: true, opacity: 0.72, emissive: 0x1a8aa8, emissiveIntensity: 0.7, envMapIntensity: 1.6 })); room.add(S.tubWater, -13.5, 1.06, 80);
  S.addCollider(-15.3, -11.7, 78.2, 81.8, 0.9);
  // Vigor's desk: the cooked books and the cash
  counter(13.5, 83.5, 3.2, 1.4, 1.05, 0xe8e2da);
  const cash = std(0xffffff, 0.8, 0, { map: tex('cash') });
  for (let i = 0; i < 7; i++) { const h = 0.14 + Math.random() * 0.2; room.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.22), cash), 12.4 + (i % 4) * 0.5, 1.12 + h / 2 + (i > 3 ? 0.02 : 0), 83.2 + (i > 3 ? 0.35 : 0), rand(-0.1, 0.1)); }
  room.add(new THREE.Mesh(roundBox(0.5, 0.08, 0.36, 0.015), std(0x8a1414, 0.55)), 15, 1.16, 83.6, 0.3);
  const lp = hdProp('lamp'); room.add(lp, 14.4, 1.12, 83.9, Math.PI);
  const sf = new Batch(); sf.box(17.8, 0, 88.8, 0, 1.6, 1.8, 0.8, C(0x2c2e36)); sf.box(17.8, 0.12, 88.4, 0, 1.36, 1.56, 0.06, C(0x3c3f49)); for (let i = 0; i < 4; i++) sf.beam(V(17.45, 0.85, 88.3), V(17.45 + Math.cos(i * 1.571 + 0.5) * 0.2, 0.85 + Math.sin(i * 1.571 + 0.5) * 0.2, 88.3), 0.02, ch); room.mesh(sf, std(0xffffff, 0.35, 0.6, { vertexColors: true }));
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 28).rotateX(Math.PI / 2), std(0xd0d4dc, 0.2, 1)); room.add(dial, 17.95, 1.1, 88.33); shade(17.8, 88.6, 2.4, 1.6);
  S.addCollider(17.0, 18.6, 88.4, 89.2, 1.8);
  for (const [x, z] of [[-15, 68], [15, 68], [-8, 74], [8, 74]]) mats(x, z, 1.8, 0.8, 1.0);
  for (const [x, z, c] of [[-17.5, 86, 0xd8307f], [-16, 87.5, 0x14a8a0], [9, 88.5, 0xe8b020]]) ball(x, z, 0.55, c);
  S.pumpOn = false;
  S.discoLights = [new THREE.PointLight(0xff3fa4, 0, 24, 1.4), new THREE.PointLight(0x3ef2ff, 0, 24, 1.4)];
  S.idleLights = [[-14, 4.6, 70, 30], [14, 4.6, 80, 30]];
  for (const L of S.discoLights) { L.position.set(0, 4, 77); s.add(L); }

  for (const [x, z] of [[-8.6, 22.6], [-7.7, 23.3], [9.2, 19.6], [6.2, 46], [7.0, 46.7], [-6.5, 41.5], [-11.5, 66], [11.5, 66]]) S.addBarrel(x, z);
  for (const [x, z] of [[17.5, 6], [-17.5, 35], [17, 57], [-17, 63], [17, 63], [0, 64.5]]) S.addDonut(x, z);
  for (const [x, z, c, i] of [[0, 13, 0xffe6d8, 38], [0, 45, 0xdcecff, 38], [0, 75, 0xffc0dc, 24]]) { const L = new THREE.PointLight(c, i, 30, 1.6); L.position.set(x, 3.9, z); s.add(L); }
  S.updateLair(0); room.snap();
  room.bucket(S.doors);
}
