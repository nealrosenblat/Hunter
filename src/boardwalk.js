// The HD Venice boardwalk (Episode 2 chase): wet planks that mirror the neon, a night beach with surf, a row of lit
// shops, palms, lifeguard towers and strings of bulbs. Built on the River's machinery (track strips, street lamps,
// reflection), with its own ground, sea and buildings.
import * as THREE from 'three';
import { chaseMap } from './chaseassets.js';
import { hdMap, hdProp } from './hdassets.js';
import { LAMP, lampUniforms, S, glowTex } from './hdlook.js';
import { River, NOISE, LAMPS, C } from './river.js';
import { Batch } from './batch.js';
import { rand, pick } from './util.js';

const HAZE = 0x1c1230, TOP = 5.6, FACE = 27.5;
// the beach, from the low sea wall down to the water
const SAND = [[-74, -2.2], [-58, -0.4], [-50, 0.35], [-38, 1.05], [-28, 1.6], [-21, 1.62], [-20, 1.6], [-12, 0]];
const sandY = (d) => { for (let i = 0; i < SAND.length - 1; i++) { const [a, h] = SAND[i], [b, k] = SAND[i + 1]; if (d <= b) return h + (k - h) * Math.max(0, (d - a) / (b - a)); } return 0; };
const v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Dusk over the bay: a half-turn picture with the pier ahead and the ocean to the right, mirrored behind the shops. */
const SKY = /* glsl */ `
vec3 skyAt(vec3 n, float blur) {
  float az = atan(n.x, n.z) / 3.14159265 - 0.075;
  float u = abs(mod(az + 1.0, 2.0) - 1.0), el = asin(clamp(n.y, -1.0, 1.0));
  vec3 c = textureLod(uSky, vec2(clamp(u, 0.002, 0.998), clamp(0.182 + max(el, 0.0) / 0.80, 0.004, 0.99)), blur).rgb;
  c = pow(c, vec3(1.18)) * (0.62 + 1.25 * exp(-max(el, 0.0) * 9.0));
  c = mix(c, vec3(0.010, 0.010, 0.045), smoothstep(0.42, 0.64, el));
  return c;
}`;

/** Which shop picture shows what, and the neon that suits it. */
const SHOPS = [['T-SHIRTS 3/$10'], ['TACOS', 'HOT DOGS', 'FROZEN YOGURT'], ['SKATE RENTAL', 'SURF SHOP'], ['PSYCHIC', 'PALM READER'], ['SUNGLASSES'], ['ARCADE', 'MUSCLE BEACH', 'VIGOR BODY TEMPLE']];
const SIGNS = SHOPS.flat();
const NEON = ['#ffd23f', '#ff8a3d', '#ff3fa4', '#3ef2ff', '#9dff5a', '#3ef2ff', '#c07bff', '#ff3fa4', '#ffd23f', '#3ef2ff', '#ff8a3d', '#ff3fa4'];
const SW = 7.3, SH = 8.75;   // one shop front, metres

export class Boardwalk extends River {
  get bank() { return TOP; }
  baseAt(side) { return side < 0 ? 1.6 : TOP; }

  build() {
    const { scene, track } = this;
    scene.fog = new THREE.Fog(HAZE, 70, 620);
    this.bridges = [];
    // colour of the shop light along the walk, one step every 4 m; filled in by shops()
    this.nn = Math.ceil(track.length / 4) + 1;
    this.neon = new Float32Array(this.nn * 4);
    this.uNeon = { value: new THREE.DataTexture(this.neon, this.nn, 1, THREE.RGBAFormat, THREE.FloatType) };
    this.uSky = { value: hdMap('beachsky') };
    this.sky();
    this.lights();
    this.shops();
    this.ground();
    this.sea();
    this.rail();
    this.lamps();
    this.bulbs();
    const spots = [], T = track;
    for (let s = 8; s < T.length; s += rand(11, 20)) {
      if (Math.random() < 0.8) { const d = -rand(22.5, 34); T.world(s, d, v); spots.push([v.x, sandY(d) - 0.05, v.z]); }
      if (Math.random() < 0.55) { T.world(s + rand(-4, 4), 23.4, v); spots.push([v.x, TOP, v.z]); }
      if (Math.random() < 0.5) { T.world(s + rand(-4, 4), rand(41, 47), v); spots.push([v.x, TOP, v.z]); }
    }
    this.plantPalms(spots);
    this.beach();
  }

  sky() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSky: this.uSky, haze: { value: new THREE.Color(HAZE) } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
      fragmentShader: `uniform sampler2D uSky; uniform vec3 haze; varying vec3 d; ${SKY}
        void main() { vec3 n = normalize(d); vec3 c = skyAt(n, 0.0); if (n.y < 0.0) c = mix(c, haze, 0.5);
          float m = dot(n, normalize(vec3(-0.62, 0.40, 0.62)));
          c += vec3(1.0, 0.93, 0.85) * (smoothstep(0.99955, 0.99972, m) * 2.0 + pow(max(m, 0.0), 900.0) * 0.18 + pow(max(m, 0.0), 60.0) * 0.03);
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.dome(mat, 0x4a2038, 0.9);
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight(0x8a7ad8, 0x3a2430, 0.55));
    const moon = new THREE.DirectionalLight(0xc4b4ff, 0.75);
    moon.position.set(-34, 40, 26);
    this.scene.add(moon);
    // glow of the shops on whatever is passing them; follows the player and takes their colour
    this.wash = new THREE.PointLight(0xff60b0, 110, 60, 1.6);
    this.scene.add(this.wash);
  }

  // ---------------------------------------------------------------- shops
  shops() {
    const T = this.track, CH = 170, chunks = new Map();
    const at = (s) => { const k = Math.floor(s / CH); if (!chunks.has(k)) chunks.set(k, { shop: new Batch(), back: new Batch(), plain: new Batch(), sign: new Batch() }); return chunks.get(k); };
    const W = C(0xffffff), col = new THREE.Color();
    const glow = (s, c, k) => { for (let i = -2; i <= 2; i++) { const j = Math.round(s / 4) + i; if (j >= 0 && j < this.nn) { const f = k * (1 - Math.abs(i) * 0.28); this.neon[j * 4] += c.r * f; this.neon[j * 4 + 1] += c.g * f; this.neon[j * 4 + 2] += c.b * f; } } };
    /** A front wall facing the walk (towards -d), then roof edge and side walls. */
    const front = (b, P, s, face, w, h, u0, u1, dep, tint, wall) => {
      const yaw = T.world(s, face, v), cs = Math.cos(yaw), sn = Math.sin(yaw), o = v.clone();
      const L = (lz, y, ld) => new THREE.Vector3(o.x + cs * ld + sn * lz, TOP + y, o.z - sn * ld + cs * lz), n = new THREE.Vector3(-cs, 0, sn);
      // seen from the walk, forward (+s) is on the viewer's right on this side
      b.quad(L(-w / 2, 0, 0), L(w / 2, 0, 0), L(w / 2, h, 0), L(-w / 2, h, 0), n, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], tint);
      const c = o.clone().addScaledVector(n, -dep / 2);
      P.box(c.x, TOP, c.z, yaw, dep - 0.1, h - 0.05, w - 0.02, wall);
      P.box(o.x - n.x * 0.1, TOP + h - 0.1, o.z - n.z * 0.1, yaw, 0.55, 0.42, w + 0.05, wall);
      return { L, n, yaw };
    };
    let last = -1, k = 0;
    for (let s = -10; s < T.length + 40;) {
      const run = 3 + Math.floor(rand(0, 4));
      for (let i = 0; i < run; i++) {
        let id = Math.floor(rand(0, 6)); if (id === last) id = (id + 1 + Math.floor(rand(0, 4))) % 6; last = id;
        const c = at(s), h = SH * rand(0.97, 1.06), wall = C(pick([0x8f7f74, 0x7d8a86, 0x9a8a70, 0x8a7484]), 0.55), u0 = id / 6 + 0.0015, u1 = (id + 1) / 6 - 0.0015;
        const { L, n } = front(c.shop, c.plain, s, FACE, SW, h, u0, u1, 9, W, wall);
        const uvY = (p) => 1 - ((p - 681) / 339.5 - 0.092) / 0.803, X = (p) => (p / 1362 - id / 6) * 6 * SW - SW / 2;
        if (id === 1 || id === 4) {                                                       // a real awning over the painted one
          const [x0, x1, y0, y1] = id === 1 ? [246, 438, 862, 886] : [914, 1130, 862, 889], a0 = uvY(y0) * h, a1 = uvY(y1) * h, z0 = X(x0), z1 = X(x1), U = [[x0 / 1362, uvY(y1)], [x1 / 1362, uvY(y1)], [x1 / 1362, uvY(y0)], [x0 / 1362, uvY(y0)]];
          c.shop.quad(L(z0, a1, -1.5), L(z1, a1, -1.5), L(z1, a0 + 0.1, -0.02), L(z0, a0 + 0.1, -0.02), n.clone().setY(0.9).normalize(), U, W);
          c.shop.quad(L(z0, a1 - 0.28, -1.5), L(z1, a1 - 0.28, -1.5), L(z1, a1, -1.5), L(z0, a1, -1.5), n, [[U[0][0], uvY(y1)], [U[1][0], uvY(y1)], [U[1][0], uvY(y1) + 0.015], [U[0][0], uvY(y1) + 0.015]], W);
        }
        // the sign
        const list = SHOPS[id], q = SIGNS.indexOf(list[k++ % list.length]), sy = h * 0.545, sw = 5.9, shh = 1.12, cu = (q % 2) / 2, cv = 1 - (Math.floor(q / 2) + 1) / 8;
        c.sign.quad(L(-sw / 2, sy - shh / 2, -0.3), L(sw / 2, sy - shh / 2, -0.3), L(sw / 2, sy + shh / 2, -0.3), L(-sw / 2, sy + shh / 2, -0.3), n, [[cu, cv], [cu + 0.5, cv], [cu + 0.5, cv + 0.125], [cu, cv + 0.125]], W);
        const bk = L(0, sy - shh / 2 - 0.06, -0.13); c.plain.box(bk.x, bk.y, bk.z, Math.atan2(-n.x, -n.z) + Math.PI / 2 - Math.PI / 2, sw + 0.12, shh + 0.12, 0.3, C(0x15121c));
        glow(s, col.set(NEON[q]), 0.55); glow(s, col.set(0xffd9a0), id === 3 ? 0.1 : 0.42);
        s += SW;
      }
      s += rand(1.5, 5);
    }
    // three-storey apartments behind
    for (let s = -20; s < T.length + 60;) {
      const id = Math.floor(rand(0, 6)), w = rand(10.5, 12), c = at(s), h = rand(13.5, 16.5);
      front(c.back, c.plain, s + w / 2, rand(42, 46), w, h, id / 6 + 0.002, (id + 1) / 6 - 0.002, 12, C(0xffffff, 0.8), C(0x6a6070, 0.6));
      s += w + (Math.random() < 0.4 ? rand(2, 10) : 0);
    }
    // hotels and apartment blocks further back, over the shop roofs
    for (let s = -30; s < T.length + 120; s += rand(24, 52)) {
      const fl = Math.floor(rand(5, 10)), bays = Math.floor(rand(4, 8)), w = bays * 3.83, h = fl * 3.67, d = rand(56, 88), c = at(s), yaw = T.world(s, d, v), ox = Math.floor(rand(0, 6)) / 6;
      c.tall ||= new Batch();
      c.tall.box(v.x, TOP, v.z, yaw, 15.3, h, w, C(pick([0xffffff, 0xf0d8d8, 0xd8e4f0]), rand(0.6, 0.9)), (len) => [ox, 0, ox + Math.round(len / 3.83) / 6, fl / 6], false);
      c.plain.box(v.x, TOP + h - 0.1, v.z, yaw, 15.9, 0.6, w + 0.6, C(0x6a6070, 0.6)); c.plain.box(v.x, TOP + h + 0.4, v.z, yaw, 5, 2.2, 4, C(0x5a5060, 0.6));
    }
    const M = { tall: this.facade('brick'), shop: this.lit('shops', 1.45, 0.24), back: this.lit('boulevard', 1.3, 0.22), plain: S(0xffffff, 0.85, 0, { vertexColors: true }), sign: new THREE.MeshBasicMaterial({ map: this.signTex(), color: new THREE.Color(1, 1, 1).multiplyScalar(2.3) }) };
    for (const c of chunks.values()) for (const key of Object.keys(M)) if (c[key] && !c[key].empty) this.scene.add(new THREE.Mesh(c[key].geo(), M[key]));
    this.uNeon.value.magFilter = this.uNeon.value.minFilter = THREE.LinearFilter; this.uNeon.value.needsUpdate = true;
  }
  /** Building front: its picture dimmed to night, its own lights, and street light washing up the wall. */
  lit(name, glow, day) {
    const m = new THREE.MeshStandardMaterial({ map: hdMap(name), emissiveMap: hdMap(name + '_e'), emissive: new THREE.Color(1, 0.93, 0.85).multiplyScalar(glow), vertexColors: true, roughness: 0.8, envMapIntensity: 0.4, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.42) * ${day.toFixed(2)} * (0.16 + 0.75 * exp(-abs(vY - ${(TOP + 4.5).toFixed(1)}) / 4.0));`);
    };
    m.customProgramCacheKey = () => 'lit' + name;
    return m;
  }
  /** All the neon signs in one picture. */
  signTex() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1536; const x = c.getContext('2d');
    x.fillStyle = '#0c0a12'; x.fillRect(0, 0, 2048, 1536); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const F = ['italic 900 104px Georgia, serif', '900 104px "Arial Black", Impact, sans-serif', 'italic bold 112px "Brush Script MT", "Snell Roundhand", cursive', 'bold 104px "Trebuchet MS", sans-serif'];
    SIGNS.forEach((t, i) => {
      const cx = (i % 2) * 1024 + 512, cy = Math.floor(i / 2) * 192 + 96, col = NEON[i], other = NEON[(i + 5) % 12];
      const tube = (draw, w, k) => { x.save(); x.strokeStyle = k; x.shadowColor = k; x.shadowBlur = 26; x.lineWidth = w; draw(); x.shadowBlur = 10; draw(); x.strokeStyle = 'rgba(255,255,255,.85)'; x.shadowBlur = 0; x.lineWidth = w * 0.32; draw(); x.restore(); };
      tube(() => { x.beginPath(); x.roundRect(cx - 490, cy - 78, 980, 156, 40); x.stroke(); }, 7, other);
      x.font = F[i % 4]; tube(() => x.strokeText(t, cx, cy + 6, 880), 8, col);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  // ---------------------------------------------------------------- ground
  /** kind: 'walk' (wet planks), 'sand', 'steps' or 'plaza'. */
  soil(kind) {
    const WALL = kind === 'wall', WALK = kind === 'walk', SAND = kind === 'sand', STEPS = kind === 'steps' || WALL;
    const m = new THREE.MeshStandardMaterial({ map: SAND ? hdMap('sand') : WALK ? chaseMap('planks') : kind === 'plaza' ? hdMap('terrazzo') : chaseMap('concrete'), normalMap: SAND ? hdMap('sand_n') : chaseMap('concrete_n'), roughness: 0.9, envMapIntensity: WALK ? 0.4 : 0.6 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uLC: lampUniforms.uLC, uBr: this.uBr, uTime: this.uTime, uRipple: { value: this.ripple }, uRefl: this.uRefl, uReflM: this.uReflM, uNeon: this.uNeon });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aT; varying vec3 vT; varying vec3 vNT; varying vec4 vR; uniform mat4 uReflM;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vT = aT; vR = uReflM * vec4(position, 1.0);
        vNT = vec3(length(normal.xz) * (aT.y > -20.05 && aT.y < 0.0 ? 1.0 : -1.0), normal.y, 0.0);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vT; varying vec3 vNT; varying vec4 vR;
        uniform float uTime; uniform sampler2D uRipple, uRefl, uNeon;
        ${NOISE}${LAMPS}
        float gWet, gRough; vec2 gRip, gBump;`)
        .replace('#include <map_fragment>', `
        vec3 alb; gWet = 0.0; gRip = vec2(0.0); gRough = 0.9; gBump = vec2(0.0);
        float big = fbm(vT.xy / 8.0);
        ${WALK ? `
        // boards laid across the walk, 19 cm wide, with staggered ends every few metres
        float bx = vT.x / 0.19, bi = floor(bx), bf = fract(bx), r0 = h21(vec2(bi, 3.0)), fw = fwidth(bx);
        float jd = vT.y / 3.6 + r0 * 3.0, ji = floor(jd), jf = fract(jd), r1 = h21(vec2(bi, ji + 11.0));
        vec2 puv = vec2(vT.y / 1.5 + r1 * 7.0, (floor(r1 * 4.0) + 0.06 + bf * 0.88) / 4.0);
        vec3 tx = textureGrad(map, puv, dFdx(vT.xy).yx / vec2(1.5, 0.76), dFdy(vT.xy).yx / vec2(1.5, 0.76)).rgb;
        float g = dot(tx, vec3(0.3, 0.55, 0.15));
        alb = mix(vec3(0.21, 0.125, 0.075), vec3(0.50, 0.36, 0.25), smoothstep(0.02, 0.55, g)) * (0.62 + 0.62 * r1);
        float near = clamp(1.0 - fw * 1.4, 0.0, 1.0);
        float gap = max(1.0 - smoothstep(0.02, 0.07 + fw, min(bf, 1.0 - bf)), (1.0 - smoothstep(0.0, 0.006 + fwidth(jd), min(jf, 1.0 - jf)))) * near;
        alb *= 1.0 - 0.85 * gap; alb = mix(vec3(dot(alb, vec3(0.33))), alb, 0.8);
        gBump.y = (smoothstep(0.0, 0.16, bf) - smoothstep(0.84, 1.0, bf) - 0.5 + (r1 - 0.5) * 0.25) * 0.10 * near;
        // painted lines of the bike path, worn
        float ln = max(smoothstep(0.02, 0.0, abs(vT.y + 6.85) - 0.09), smoothstep(0.02, 0.0, abs(vT.y + 0.85) - 0.09));
        float dash = step(0.5, fract(vT.x / 6.0)); ln = max(ln * (vT.y > -3.0 ? dash : 1.0), 0.0) * smoothstep(0.25, 0.5, fbm(vT.xy * 1.7) + 0.12);
        alb = mix(alb, vec3(0.62, 0.42, 0.07), ln * 0.85);
        alb *= 0.6 + 0.7 * big;
        // drifted sand at the beach edge
        float sd = smoothstep(-7.5, -12.0, vT.y + (fbm(vT.xy / vec2(5.0, 1.6)) - 0.5) * 6.0);
        alb = mix(alb, vec3(0.50, 0.42, 0.33) * (0.75 + 0.4 * vn(vT.xy * 9.0)), sd * 0.9);
        float pud = fbm(vec2(vT.y / 4.2, vT.x / 7.0) + 3.0);
        float pool = smoothstep(0.53, 0.60, pud) * (1.0 - sd);
        gWet = max(smoothstep(0.24, 0.5, pud) * 0.66, pool) * (1.0 - sd);
        gRip = (texture2D(uRipple, vT.yx / vec2(3.0, 4.0) + vec2(0.01, 0.03) * uTime).xy - 0.5) * 0.035 * pool;
        gBump.y *= 1.0 - 0.85 * pool; gBump.y += (g - 0.4) * 0.05 * near * (1.0 - pool);
        alb *= mix(vec3(1.0), vec3(0.50, 0.48, 0.48), gWet);
        gRough = mix(0.85, 0.16, gWet);
        ` : SAND ? `
        vec2 q = vT.xy / 4.5;
        alb = mix(texture2D(map, q).rgb, texture2D(map, q.yx * 0.37 + 0.3).rgb, 0.4);
        alb = pow(alb, vec3(1.7)) * vec3(0.62, 0.52, 0.44) * (0.7 + 0.6 * big);
        vec3 sn1 = texture2D(normalMap, q).xyz * 2.0 - 1.0; gBump = sn1.xy * 0.9;
        float lap = -56.0 + sin(uTime * 0.55 + vT.x * 0.02) * 2.0 + (fbm(vec2(vT.x / 9.0, uTime * 0.06)) - 0.5) * 7.0;
        float wetS = smoothstep(5.0, 0.0, vT.y - lap);
        alb *= mix(1.0, 0.36, wetS); gRough = mix(0.95, 0.22, wetS); gBump *= 1.0 - wetS * 0.9;
        ` : STEPS ? `
        alb = mix(texture2D(map, vT.xy / 3.0).rgb, texture2D(map, vT.yx / 9.0 + 0.37).rgb, 0.4); alb = pow(alb, vec3(1.3)) * vec3(1.02, 0.94, 0.92);
        float ri = vNT.y < 0.5 ? 1.0 : 0.0;
        if (ri > 0.5) alb = pow(texture2D(map, vT.xz / 3.0).rgb, vec3(1.3)) * vec3(1.02, 0.94, 0.92);
        ${WALL ? '' : `
        // painted risers, faded, and a pale nosing on every step
        float row = floor(vT.z / 0.4 + 0.02), tone = fract(row * 0.2857);
        vec3 pal = tone < 0.25 ? vec3(0.80, 0.30, 0.42) : tone < 0.5 ? vec3(0.85, 0.52, 0.24) : tone < 0.75 ? vec3(0.22, 0.56, 0.58) : vec3(0.46, 0.34, 0.66);
        alb = mix(alb, pal * (0.4 + alb), ri * 0.75 * smoothstep(0.25, 0.55, fbm(vT.xz * vec2(1.1, 3.0) + 8.0)));
        alb = mix(alb, vec3(0.85, 0.8, 0.72), ri * smoothstep(0.86, 0.90, fract(vT.z / 0.4 - 0.0005)) * 0.7);`}
        alb *= 0.6 + 0.6 * big;
        float js = abs(mod(vT.x, 3.0) - 1.5); alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.012, 0.03 + fwidth(vT.x), 1.5 - js));
        gRough = 0.75;
        ` : `
        alb = texture2D(map, vT.xy / 2.4).rgb * vec3(0.78, 0.72, 0.74) * (0.55 + 0.7 * big); gRough = 0.45; gWet = 0.0;
        `}
        diffuseColor.rgb *= alb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vT.yx), st1 = dFdy(vT.yx);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), Tn = q1p * st0.x + q0p * st1.x, Bn = q1p * st0.y + q0p * st1.y;
          float dt = max(dot(Tn, Tn), dot(Bn, Bn)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
          vec2 b = gBump + gRip;
          normal = normalize(normal + (Tn * b.x + Bn * b.y) * sc);
        }`)
        .replace('#include <emissivemap_fragment>', `
        vec3 lampL = lampsAt(vT, normalize(vNT));
        vec3 nl = texture2D(uNeon, vec2(vT.x / ${(this.nn * 4).toFixed(1)}, 0.5)).rgb;
        float nd = max(${FACE.toFixed(1)} - vT.y, 0.0);
        float nk = ${STEPS || kind === 'plaza' ? '(vNT.y < 0.5 ? 0.25 : 1.0)' : '1.0'} / (1.0 + nd * nd / 130.0);
        totalEmissiveRadiance += diffuseColor.rgb * (lampL * 0.5 + nl * nk * 0.45);`)
        .replace('#include <opaque_fragment>', `
        ${WALK ? `
        {
          vec3 V = normalize(vViewPosition);
          float nv = clamp(dot(V, normalize(vNormal)), 0.0, 1.0);
          vec2 uvR = vR.xy / vR.w + (gRip * 2.0 + vec2(0.0, gBump.y * 0.25)) * vec2(0.10, 0.16) / (1.0 + vR.w * 0.02);
          float lod = mix(3.4, 0.4, smoothstep(0.6, 1.0, gWet));
          vec3 rc = vec3(0.0);
          for (int i = 0; i < 5; i++) { float k = float(i) - 2.0; rc += min(textureLod(uRefl, uvR + vec2(0.0, k * (0.004 + 0.008 * lod)), lod).rgb, vec3(4.0)); }
          rc *= 0.2;
          float fr = 0.05 + 0.95 * pow(1.0 - nv, 3.8);
          outgoingLight = mix(outgoingLight, rc, clamp(fr * 1.1, 0.0, 0.85) * mix(0.42 * gWet, 1.0, smoothstep(0.62, 0.95, gWet)));
        }` : ''}
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'walk-' + kind;
    return m;
  }

  ground() {
    const L = this.track.length;
    this.floor = this.strip([[-12, 0], [0, 0], [12, 0]], this.soil('walk')); this.hidden.push(this.floor);
    const sand = this.soil('sand');
    this.strip(SAND, sand);
    // low sea wall between the walk and the beach
    this.strip([[-20.75, 1.5], [-20.72, 2.12], [-20.68, 2.16], [-20.2, 2.16], [-20.16, 2.12], [-20.12, 1.5]], this.soil('wall'), 0, L, 4);
    // broad steps up to the shops, just under the slope the cars drive on
    const n = 14, prof = [[12, 0]];
    for (let i = 0; i < n; i++) { const d = 12 + (8 * (i + 1)) / n, h = (TOP * i) / n; prof.push([d, h], [d + 0.001, h + TOP / n]); }
    this.strip(prof, this.soil('steps'), 0, L, 5);
    const plaza = this.soil('plaza');
    this.strip([[20, TOP], [FACE + 1, TOP]], plaza, 0, L, 4);
    this.strip([[FACE + 1, TOP], [150, TOP - 0.2]], S(0x2c2a30, 0.95), 0, L, 8);
  }

  sea() {
    // open water: a flat sheet that travels with the player; waves come from its position in the world
    const m = new THREE.ShaderMaterial({
      uniforms: { uSky: this.uSky, uRipple: { value: this.ripple }, uTime: this.uTime, haze: { value: new THREE.Color(HAZE) } },
      vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D uSky, uRipple; uniform float uTime; uniform vec3 haze; varying vec3 w; ${SKY}
        void main() {
          vec3 V = w - cameraPosition; float r = length(V); V /= r;
          vec2 a = texture2D(uRipple, w.xz / 46.0 + vec2(0.012, 0.006) * uTime).xy - 0.5, b = texture2D(uRipple, w.zx / 13.0 + vec2(-0.02, 0.025) * uTime).xy - 0.5, c = texture2D(uRipple, w.xz / 170.0 - 0.004 * uTime).xy - 0.5;
          vec3 n = normalize(vec3((a + b * 0.8 + c) * mix(0.55, 0.22, smoothstep(40.0, 400.0, r)), 1.0).xzy);
          vec3 R = reflect(V, n); R.y = abs(R.y) + 0.02;
          float f = 0.03 + 0.97 * pow(1.0 - max(dot(-V, n), 0.0), 4.0);
          vec3 col = mix(vec3(0.010, 0.016, 0.050), skyAt(normalize(R), 3.0) * 1.15, clamp(f, 0.0, 0.9));
          // moon glitter
          col += vec3(1.0, 0.9, 0.85) * pow(max(dot(normalize(R), normalize(vec3(-0.62, 0.40, 0.62))), 0.0), 260.0) * 1.6;
          vec3 hz = skyAt(normalize(vec3(V.x, 0.004, V.z)), 2.0) * 0.55;
          col = mix(col, hz, smoothstep(260.0, 760.0, r));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1560, 1560, 1, 1).rotateX(-Math.PI / 2), m);
    this.water.position.y = -0.4; this.water.frustumCulled = false; this.scene.add(this.water);
    // breakers rolling in along the shore
    const f = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 aT; varying vec3 vT; varying float r; void main() { vT = aT; vec4 p = modelViewMatrix * vec4(position, 1.0); r = length(p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float uTime; varying vec3 vT; varying float r; ${NOISE}
        void main() {
          float d = -vT.y, wob = (fbm(vec2(vT.x / 14.0, uTime * 0.05)) - 0.5) * 9.0;
          float lap = 56.0 - sin(uTime * 0.55 + vT.x * 0.02) * 2.0 - (fbm(vec2(vT.x / 9.0, uTime * 0.06)) - 0.5) * 7.0;
          float a = 0.0;
          for (int i = 0; i < 3; i++) {
            float ph = fract(uTime * 0.055 + float(i) / 3.0), c = mix(104.0, 59.0, ph) + wob;    // crest, moving in
            float x = d - c;
            a += smoothstep(-0.9, 0.0, x) * exp(-max(x, 0.0) / mix(1.2, 6.0, ph)) * smoothstep(0.05, 0.5, ph) * smoothstep(1.0, 0.9, ph);
          }
          a *= 0.35 + 0.9 * fbm(vT.xy * vec2(0.55, 0.9) + vec2(0.0, uTime * 0.4));
          a += exp(-abs(d - lap) * 1.6) * 0.55 * smoothstep(0.3, 0.6, fbm(vT.xy * 1.6));
          a *= smoothstep(lap - 0.4, lap + 0.4, d);
          gl_FragColor = vec4(vec3(0.40, 0.36, 0.58), clamp(a, 0.0, 0.9) * exp(-r / 260.0));
        }`,
    });
    const s = this.strip([[-116, -0.33], [-60, -0.3], [-57, -0.22], [-50, 0.42]], f, 0, this.track.length, 6); s.renderOrder = 1; s.receiveShadow = false;
    this.hidden.push(s, this.water);
  }

  rail() {
    const T = this.track, m = S(0x9a5a80, 0.4, 0.5), y = TOP;
    for (const h of [0.45, 0.85, 1.2]) this.strip([[21.15, y + h], [21.18, y + h + 0.05], [21.24, y + h + 0.05], [21.27, y + h]], m, 0, T.length, 4);
    const post = new THREE.CylinderGeometry(0.035, 0.035, 1.22, 6).translate(0, 0.61, 0), M4 = [];
    for (let s = 0; s < T.length; s += 3) { T.world(s, 21.2, v); M4.push(new THREE.Matrix4().makeTranslation(v.x, y, v.z)); }
    this.hidden.push(...this.instances(post, m, M4, 200));
  }

  /** Strings of bulbs swagged between poles along the top of the steps. */
  bulbs() {
    const T = this.track, P = [], K = [], b = new Batch(), wire = C(0x18161c), cols = [0xffc070, 0xffc070, 0xff6ab8, 0xffc070, 0x6ae8ff].map((c) => C(c));
    const poles = [], pole = new Batch(); pole.beam(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 4.9, 0), 0.05, C(0x3a3440));
    let i = 0;
    for (let s = 0; s + 14 < T.length; s += 14) {
      T.world(s, 20.7, v); poles.push(new THREE.Matrix4().makeTranslation(v.x, TOP, v.z));
      let prev = null;
      for (let k = 0; k <= 12; k++) {
        const f = k / 12, y = TOP + 4.85 - 1.0 * 4 * f * (1 - f); T.world(s + f * 14, 20.7, v);
        const p = new THREE.Vector3(v.x, y, v.z);
        if (prev && k % 2 === 0) { b.beam(prev, p, 0.012, wire); prev = p; } else if (!prev) prev = p;
        if (k < 12) { P.push(p.x, p.y - 0.12, p.z); const c = cols[i++ % cols.length]; K.push(c.r, c.g, c.b); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    const m = new THREE.PointsMaterial({ map: glowTex(), vertexColors: true, color: new THREE.Color(3.2, 3.2, 3.2), size: 1.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4; this.scene.add(pts); this.sprites.push(m);
    const w = new THREE.Mesh(b.geo(), S(0xffffff, 0.8, 0, { vertexColors: true })); this.scene.add(w); this.hidden.push(w);
    this.instances(pole.geo(), S(0xffffff, 0.5, 0.4, { vertexColors: true }), poles, 30);
  }

  beach() {
    const T = this.track; this.far = [];
    const put = (name, s, d, y, turn) => { const o = hdProp(name, { lamp: true }), yaw = T.world(s, d, v); o.position.set(v.x, y ?? sandY(d) - 0.03, v.z); o.rotation.y = yaw + turn; o.visible = false; this.scene.add(o); this.far.push({ o, s, r: name === 'lifeguard' ? 330 : 150 }); };
    for (let s = 70; s < T.length; s += rand(140, 220)) put('lifeguard', s, -40, 0.9, -Math.PI / 2 + rand(-0.2, 0.2));
    for (let s = 40; s < T.length; s += rand(38, 80)) put(Math.random() < 0.7 ? 'umbrella' : 'surfboards', s, -rand(23.5, 44), null, rand(0, 6.28));
  }

  /** Planter with a palm in the middle of the walk (solid). */
  planter(s, d) {
    const g = new THREE.Group(), yaw = this.track.world(s, d, v), p = this.pg ||= [0, 1].map(() => this.palmGeo(rand(8.5, 10.5)));
    this.potG ||= new THREE.LatheGeometry([[0, 0], [0.98, 0], [1.02, 0.06], [1.1, 0.8], [1.2, 0.84], [1.22, 0.98], [1.06, 1.02], [1.02, 0.9], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
    this.potM ||= S(0xc4a894, 0.85, 0, { map: this.rep('concrete', 1) });
    this.bandG ||= new THREE.CylinderGeometry(1.085, 1.06, 0.26, 28, 1, true); this.bandM ||= S(0xffffff, 0.5, 0, { map: this.stripes() });
    const pot = new THREE.Mesh(this.potG, this.potM), band = new THREE.Mesh(this.bandG, this.bandM); band.position.y = 0.5;
    const k = p[Math.floor(rand(0, 2))], { trunk, leaf } = this.palmMats(), t = new THREE.Mesh(k.trunk, trunk), l = new THREE.Mesh(k.leaf, leaf); t.position.y = l.position.y = 0.85; t.rotation.y = l.rotation.y = rand(0, 6.28);
    g.add(pot, band, t, l); g.position.copy(v); g.rotation.y = yaw; this.scene.add(g);
    return g;
  }

  update(dt, s) {
    super.update(dt, s);
    const T = this.track; T.world(s, 0, v); this.water.position.x = v.x; this.water.position.z = v.z;
    for (const f of this.far) f.o.visible = f.s > s - 40 && f.s < s + f.r;
    const j = Math.max(0, Math.min(this.nn - 1, Math.round((s + 6) / 4))) * 4, N = this.neon, c = this.wash.color, k = 1 - Math.exp(-dt * 5);
    c.r += (N[j] * 0.6 + 0.12 - c.r) * k; c.g += (N[j + 1] * 0.6 + 0.08 - c.g) * k; c.b += (N[j + 2] * 0.6 + 0.12 - c.b) * k;
    T.world(s + 7, 22, v); this.wash.position.set(v.x, TOP + 3.5, v.z);
  }
  dispose() { super.dispose(); this.uNeon.value.dispose(); }
}
