// HD versions of the two small sets: the aerobics studio (Episode 2) and Captain Brannigan's office.
import * as THREE from 'three';
import { Room } from './hdroom.js';
import { hdMap, hdProp } from './hdassets.js';
import { Batch } from './batch.js';
import { roundBox } from './hdprops.js';
import { makeSign } from './env.js';
import { std, canvasTex, shadowAt } from './hdwarehouse.js';
import { pick } from './util.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** One wall is a real mirror, so the whole class is in it. */
export function buildStudio(S) {
  const s = S.scene, W = 12, D = 18, H = 4.4, Z0 = -5, Z1 = Z0 + D, ZC = Z0 + D / 2;
  s.background = new THREE.Color(0x0c0714); s.fog = new THREE.Fog(0x1a0f28, 16, 44);
  s.add(new THREE.HemisphereLight(0xffeaf4, 0x7a4a48, 1.0));
  const key = new THREE.DirectionalLight(0xffeedc, 1.35); key.position.set(-3, 8, -6); s.add(key);
  const pink = new THREE.PointLight(0xff3fa4, 26, 16, 1.5); pink.position.set(-4, 3.4, 4); s.add(pink);
  const teal = new THREE.PointLight(0x3ef2ff, 20, 16, 1.5); teal.position.set(4, 3.4, 7); s.add(teal);
  S.discoLights = [pink, teal];
  const room = (S.room = new Room(S.game, s, { x0: -W / 2, x1: W / 2, z0: Z0, z1: Z1, h: H }));
  room.environment({ wall: 0x6a5060, floor: 0x6a4028, ceil: 0x2a2430, w: 14, d: 20, h: 5, lamps: [-6, -2, 2, 6].map((z) => [0, 4.4, z, 6, 0.5, 0xfff0e4, 12]).concat([[-5.9, 3.7, 0, 0.1, 18, 0xff3fa4, 8], [5.9, 3.7, 0, 0.1, 18, 0x3ef2ff, 8]]), power: 0.7 });
  room.mirror(V(-1, 0, 0), V(W / 2, 0, 0)); room.mir.far = 40;

  room.floor(-W / 2, W / 2, Z0, Z1, room.photo('maple', { scale: 2.6, rough: 0.2, tone: 1.35, color: 0xe0c0a0, grime: 0.15, gloss: 1, env: 1.3 }));
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), room.photo('ceiling', { scale: 2.4, normal: 'ceiling_n', bump: 1, rough: 0.95, tone: 1.6, color: 0x7a7082, grime: 0.2, emissive: 0.1 })); ceil.position.set(0, H, ZC); s.add(ceil);
  const wall = room.photo('gymwall', { scale: [2.2, H], rough: 0.6, tone: 1.35, color: 0xd8c8dc, grime: 0.25 });
  room.wall(D, H, -W / 2, ZC, Math.PI / 2, wall); room.wall(W, H, 0, Z1, Math.PI, wall); room.wall(W, H, 0, Z0, 0, wall);
  const last = room.wall(D, 0.5, W / 2, ZC, -Math.PI / 2, wall, H - 0.5), low = room.wall(D, 0.25, W / 2, ZC, -Math.PI / 2, std(0x2a2430, 0.4)); void last; void low;
  room.mir.hidden.push(room.wall(D, H - 0.75, W / 2, ZC, -Math.PI / 2, room.glass(), 0.25));

  const b = new Batch(), lit = new Batch(), ch = C(0xc8ccd4), n1 = C(0xff2f90, 3), n2 = C(0x3ef2ff, 3);
  for (let z = Z0; z <= Z1; z += 3) b.box(W / 2 - 0.004, 0.25, z, 0, 0.008, H - 0.75, 0.02, C(0x30343c));
  for (const sx of [-1, 1]) {
    b.beam(V(sx * 5.75, 1.05, Z0 + 0.5), V(sx * 5.75, 1.05, sx > 0 ? 9.6 : Z1 - 0.5), 0.032, C(0xb07c4a));
    for (let z = Z0 + 1; z < (sx > 0 ? 9.6 : Z1); z += 2.4) b.beam(V(sx * 5.98, 1.05, z), V(sx * 5.75, 1.05, z), 0.018, ch);
    lit.box(sx * 5.96, 4.0, ZC, 0, 0.04, 0.05, D, n1); lit.box(sx * 5.96, 4.2, ZC, 0, 0.04, 0.05, D, n2);
  }
  for (let z = -2; z < 12; z += 4) { b.box(0, H - 0.05, z, 0, 6.2, 0.05, 0.56, C(0x9a9aa2)); lit.box(0, H - 0.08, z, 0, 6, 0.05, 0.42, C(0xfff0e4, 1.5)); }
  // Vigor's platform
  b.box(0, 0, 10.6, 0, 5.2, 0.9, 2.4, C(0x241c30)); b.box(0, 0.86, 10.6, 0, 5.3, 0.05, 2.5, C(0x5a3a28)); lit.box(0, 0.8, 9.38, 0, 5.2, 0.05, 0.05, n1); lit.box(0, 0.08, 9.38, 0, 5.2, 0.04, 0.05, n2);
  for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) b.beam(V(x, 0.9, 9.5), V(x, 1.8, 9.5), 0.024, ch);
  for (const y of [1.35, 1.8]) b.beam(V(-2.55, y, 9.5), V(2.55, y, 9.5), y > 1.5 ? 0.032 : 0.016, ch);
  for (let i = 0; i < 4; i++) b.box(3.2, 0, 9.6 + i * 0.3, 0, 1.0, 0.22 * (i + 1), 0.3, C(0x241c30));
  // Candi's riser
  b.box(0, 0, -1.3, 0, 2.4, 0.19, 1.6, C(0x0e8a84)); b.box(0, 0.17, -1.3, 0, 2.44, 0.05, 1.64, C(0x1a1a20)); lit.box(0, 0.09, -0.48, 0, 2.4, 0.03, 0.03, n2); lit.box(0, 0.09, -2.12, 0, 2.4, 0.03, 0.03, n1);
  const bm = room.mesh(b, std(0xffffff, 0.32, 0.25, { vertexColors: true })); bm.userData.shCast = undefined;
  room.mesh(lit, new THREE.MeshBasicMaterial({ vertexColors: true }));
  s.add(shadowAt(0, -1.3, 3.2, 2.4)); s.add(shadowAt(0, 10.4, 6.4, 3.6));

  const win = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.37), new THREE.MeshBasicMaterial({ map: hdMap('blinds'), color: C(0xffe0d0, 0.8) })); room.add(win, 0, 2.55, Z1 - 0.03, Math.PI);
  const sign = (t, o, x, y, z, ry, k = 1.9) => { const m = makeSign(t, o); if (o.glow) m.material.color.setScalar(k); return room.add(m, x, y, z, ry); };
  sign('FEEL THE VIGOR', { w: 5, h: 0.8, bg: '#14062a', fg: '#ff3fa4', glow: '#ff3fa4', font: 'bold 34px sans-serif' }, 0, 3.75, Z1 - 0.04, Math.PI);
  sign('VIGOR BODY TEMPLE', { w: 3.4, h: 0.5, bg: '#082a2a', fg: '#3ef2ff', glow: '#3ef2ff', font: 'bold 30px sans-serif' }, -W / 2 + 0.05, 3.35, 8, Math.PI / 2);
  room.glows([[-1.6, 3.75, Z1 - 0.4], [1.6, 3.75, Z1 - 0.4]], 0xff3fa4, 3.6, 0.3);
  const poster = (k, z) => { const t = hdMap('posters').clone(); t.repeat.set(0.235, 0.97); t.offset.set(0.008 + k * 0.25, 0.015); const g = new THREE.Group(), f = new THREE.Mesh(roundBox(1.16, 1.96, 0.05, 0.01), std(0x17171c, 0.3, 0.5)), p = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.87), std(0xf0f0f0, 0.22, 0, { map: t })); p.position.z = 0.03; g.add(f, p); room.add(g, -W / 2 + 0.04, 2.05, z, Math.PI / 2); };
  poster(2, 1.5); poster(1, 4.2); poster(3, 11);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.08), std(0xf0c8dc, 0.45, 0.3, { map: hdMap('door') })); room.add(door, W / 2 - 0.05, 1.1, 11.6, -Math.PI / 2);
  sign('EXIT', { w: 0.6, h: 0.22, bg: '#7a0000', fg: '#fff', glow: '#ff8080' }, W / 2 - 0.07, 2.5, 11.6, -Math.PI / 2, 1.5);

  const bb = hdProp('boombox'); bb.scale.setScalar(1.25); room.add(bb, -1.65, 0, -1.1, 0.4); s.add(shadowAt(-1.65, -1.1, 1.3, 0.8));
  for (const [x, z] of [[-5.2, -4.2], [5.2, -4.2], [-5.2, 12.2]]) { room.add(hdProp('fern'), x, 0, z, x); s.add(shadowAt(x, z, 1.4, 1.4)); }
  const mg = roundBox(0.72, 0.03, 1.7, 0.012);
  for (let i = 0; i < 6; i++) room.add(new THREE.Mesh(mg, std([0x14a8a0, 0xd8307f, 0x6b2fa3, 0xe0b030, 0xd8307f, 0x14a8a0][i], 0.65)), -4.6 + (i % 2) * 0.9, 0.016, 1 + Math.floor(i / 2) * 2.2);
  const bo = new THREE.LatheGeometry([[0, 0], [0.045, 0.004], [0.047, 0.17], [0.02, 0.21], [0.02, 0.235], [0, 0.236]].map(([x, y]) => new THREE.Vector2(x, y)), 18), bw = std(0xd8f0ff, 0.08, 0, { envMapIntensity: 1.6, transparent: true, opacity: 0.75 });
  for (const [x, z] of [[4.8, 1.2], [5.0, 1.5], [4.7, 4.2]]) room.add(new THREE.Mesh(bo, bw), x, 0, z);
}

export function buildOffice(S) {
  const s = S.scene, W = 8, D = 7, H = 3;
  s.background = new THREE.Color(0x120c08);
  s.add(new THREE.HemisphereLight(0xffe2c4, 0x6a4a34, 1.15));
  const win = new THREE.DirectionalLight(0xffb070, 2.6); win.position.set(0.9, 3.6, -6); s.add(win);
  const lamp = new THREE.PointLight(0xfff0d8, 7, 9, 1.4); lamp.position.set(0, 1.95, 1.3); s.add(lamp);
  const dl = new THREE.PointLight(0xffc878, 1.6, 3.2, 1.6); dl.position.set(0.8, 1.15, -1.95); s.add(dl);
  const room = (S.room = new Room(S.game, s, { x0: -W / 2, x1: W / 2, z0: -D / 2, z1: D / 2, h: H }));
  room.environment({ wall: 0x5a3a24, floor: 0x3a3020, ceil: 0x7a7060, w: 8, d: 7, h: 3.2, lamps: [[0, 2.95, 0, 1.2, 0.6, 0xfff2dc, 16], [0, 1.7, -3.4, 3.2, 0.1, 0xffc890, 5]], power: 0.7 });

  room.floor(-W / 2, W / 2, -D / 2, D / 2, room.photo('carpet', { scale: 1.6, rough: 1, tone: 1.3, color: 0xe8c8a0, grime: 0.4 }));
  const wall = room.photo('panel', { scale: [2.4, H], rough: 0.42, tone: 1.25, color: 0xe0c8b0, grime: 0.25, env: 0.8 });
  for (const [w, x, z, ry] of [[W, 0, -D / 2, 0], [W, 0, D / 2, Math.PI], [D, -W / 2, 0, Math.PI / 2], [D, W / 2, 0, -Math.PI / 2]]) room.wall(w, H, x, z, ry, wall).userData.shCast = false;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), room.photo('ceiling', { scale: 1.8, normal: 'ceiling_n', bump: 1, rough: 0.95, tone: 1.5, color: 0x9a8c78, grime: 0.4, emissive: 0.12 })); ceil.position.y = H; ceil.userData.shCast = false; s.add(ceil);
  const b = new Batch(), lit = new Batch(); b.box(0, H - 0.05, 0, 0, 1.36, 0.06, 0.74, C(0xc8c4b8)); lit.box(0, H - 0.07, 0, 0, 1.22, 0.05, 0.6, C(0xfff0d8, 1.8));
  // cable of dusty light from the window
  room.mesh(b, std(0xffffff, 0.5, 0.2, { vertexColors: true })); room.mesh(lit, new THREE.MeshBasicMaterial({ vertexColors: true })); room.glows([[0, H - 0.25, 0]], 0xfff0d0, 2.6, 0.16);

  const bl = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 1.59), new THREE.MeshBasicMaterial({ map: hdMap('blinds'), color: C(0xffe4cc, 1.0) })); bl.userData.shCast = false; room.add(bl, 0, 1.72, -D / 2 + 0.03);
  room.glows([[-0.8, 1.8, -3.2], [0.8, 1.8, -3.2]], 0xffb070, 2.4, 0.22);
  // sun through the slats, across the carpet
  const st = canvasTex(256, 256, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.filter = 'blur(2.5px)'; for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(255,170,95,${0.75 - i * 0.03})`; x.fillRect(18 + i * 1.5, 12 + i * 20, 220 - i * 3, 9); } x.filter = 'none'; });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: st, color: C(0xffffff, 0.24), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); room.add(sun, -0.35, 0.012, 0.35, 0.12); sun.userData.shCast = false;

  const put = (n, x, y, z, ry = 0, sc = 1) => { const p = hdProp(n); if (typeof sc === 'number') p.scale.setScalar(sc); else p.scale.set(...sc); return room.add(p, x, y, z, ry); };
  put('desk', 0, 0, -2.05, Math.PI, [1.25, 0.79, 0.92]); s.add(shadowAt(0, -2.05, 3.2, 2));
  const plate = makeSign('CAPT. L. BRANNIGAN', { w: 0.7, h: 0.12, bg: '#2a1a0a', fg: '#e8c870', font: 'bold 26px serif' }); room.add(plate, 0, 0.66, -1.385);
  put('phone', -0.85, 0.86, -1.95, 0.3); put('lamp', 0.95, 0.86, -2.35, -0.3, 0.95);
  const pg = roundBox(0.3, 0.012, 0.21, 0.003), pm = [std(0xf2ecdc, 0.85), std(0xc89850, 0.8)];
  for (const [x, z, r, m] of [[0.2, -1.85, 0.2, 0], [0.22, -1.82, 0.34, 0], [-0.3, -1.78, -0.3, 1], [-0.28, -1.8, -0.1, 0]]) room.add(new THREE.Mesh(pg, pm[m]), x, 0.87 + (r > 0.3 || r === -0.1 ? 0.013 : 0), z, r);
  const mug = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.042, 0], [0.043, 0.1], [0.038, 0.1], [0.036, 0.02], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 24), std(0xf4f0e8, 0.2)); room.add(mug, 0.55, 0.86, -1.72);
  put('chair', 0, 0, -3.2, 0, 1.05);
  for (const sx of [-1, 1]) { put('cabinet', sx * 3.45, 0, -2.95, 0, sx > 0 ? 0.97 : 1); s.add(shadowAt(sx * 3.45, -2.9, 1.1, 1.2)); }
  put('fern', -3.4, 0, 2.95, 1, 0.95); s.add(shadowAt(-3.4, 2.95, 1.2, 1.2));
  put('cooler', 3.55, 0, 2.6, -Math.PI / 2); s.add(shadowAt(3.55, 2.6, 0.8, 0.8));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), std(0xffffff, 0.75, 0, { map: hdMap('board') })); board.userData.shCast = false; room.add(board, -W / 2 + 0.03, 1.72, -0.5, Math.PI / 2);
  const cert = canvasTex(512, 384, (x) => { x.fillStyle = '#2a170a'; x.fillRect(0, 0, 512, 384); x.fillStyle = '#c8a050'; x.fillRect(26, 26, 460, 332); x.fillStyle = '#efe6cf'; x.fillRect(34, 34, 444, 316); x.fillStyle = '#3a2a1a'; x.textAlign = 'center'; x.font = 'bold 34px serif'; x.fillText('Commendation', 256, 108); x.font = 'italic 21px serif'; x.fillText('awarded to', 256, 150); x.font = 'bold 30px serif'; x.fillText('Lester Brannigan', 256, 192); x.font = 'italic 19px serif'; x.fillText('for Not Shouting, one full day, 1974', 256, 230); x.fillStyle = '#a01818'; x.beginPath(); x.arc(256, 294, 28, 0, 7); x.fill(); });
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54), std(0xffffff, 0.25, 0, { map: cert })); fr.userData.shCast = false; room.add(fr, W / 2 - 0.03, 1.8, -1.2, -Math.PI / 2);
  return { put, room };
}
