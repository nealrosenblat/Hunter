// The HD Los Angeles River (Episode 1 chase): wet concrete with real reflections, a flowing channel, sodium street
// lamps, arched bridges, a lit city, palms and a night sky. The driving code only knows track distance and offset, so
// this file is scenery: it takes a Track and fills the scene. Everything static is merged into a few hundred metres
// at a time, which keeps the draw calls far below the classic version's.
import * as THREE from 'three';
import { chaseMap } from './chaseassets.js';
import { LAMP, lampUniforms, lampLit, S, glowTex } from './hdlook.js';
import { tex } from './textures.js';
import { Batch } from './batch.js';
import { setParticleResolution } from './fx.js';
import { rand, pick } from './util.js';

const HAZE = 0x1d1a24;
const BANK = 6.4;
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const NOISE = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(0.1231, 0.4567)); p += dot(p, p + 45.32); return fract(p.x * p.y * 7.13); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.13 + 17.0) * 0.28 + vn(p * 4.41 + 5.0) * 0.17; }`;

/** Light from the street lamps, from the position along the track (t = distance along, offset across, height). */
export const LAMPS = /* glsl */ `
uniform vec3 uLC;
uniform float uBr[12];
vec3 lampsAt(vec3 t, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0, off = i == 0 ? ${LAMP.off['-1']}.0 : ${LAMP.off[1]}.0;
    float ds = mod(t.x - off + 40.0, 80.0) - 40.0;
    vec3 L = vec3(side * ${LAMP.d.toFixed(1)} - t.y, ${LAMP.y.toFixed(1)} - t.z, -ds);
    float r2 = dot(L, L), r = sqrt(r2);
    float cone = smoothstep(0.12, 0.75, L.y / r);
    sum += max(dot(n, L) / r, 0.0) * cone / (r2 + 20.0);
  }
  return uLC * sum;
}
/** Shade under the bridges. */
float under(float s) { float a = 1.0; for (int i = 0; i < 12; i++) a = min(a, smoothstep(3.0, 9.5, abs(s - uBr[i]))); return mix(0.22, 1.0, a); }`;

/** Tileable water normal map, from a sum of waves. */
function rippleTex() {
  const N = 256, h = new Float32Array(N * N), W = [];
  for (let i = 0; i < 34; i++) { const f = 2 + Math.floor(Math.pow(Math.random(), 1.5) * 20), a = rand(0, 6.283); W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rand(0, 6.283), 1 / Math.pow(f, 1.05)]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [a, b, p, k] of W) s += Math.sin(((a * x + b * y) / N) * 6.2832 + p) * k; h[y * N + x] = s; }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * 2.4, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 2.4, l = Math.hypot(dx, dy, 1), k = (y * N + x) * 4;
    d[k] = 127.5 - (dx / l) * 127.5; d[k + 1] = 127.5 - (dy / l) * 127.5; d[k + 2] = 127.5 + 127.5 / l; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

export class River {
  constructor(game, scene, track) {
    this.game = game; this.scene = scene; this.track = track;
    this.t = 0; this.s = 0;
    this.sprites = [];   // point sprites, sized in screen pixels
    this.hidden = [];    // things left out of the reflection
    this.uTime = { value: 0 };
    this.uBr = { value: new Array(12).fill(-9999) };
    this.uRefl = { value: null };
    this.uReflM = { value: new THREE.Matrix4() };
    this.ripple = rippleTex();
    this.build();
    this.reflection();
  }
  get bank() { return BANK; }   // height of the ground the lamps and palms stand on
  baseAt(side) { return this.bank; }

  build() {
    const { scene, track } = this;
    scene.fog = new THREE.Fog(HAZE, 60, 640);
    this.bridges = [];
    for (let s = 330; s < track.length - 250; s += rand(380, 480)) this.bridges.push(s);
    this.bridges.slice(0, 12).forEach((s, i) => { this.uBr.value[i] = s; });
    this.sky();
    this.lights();
    this.channel();
    this.graffiti();
    this.fences();
    this.lamps();
    this.city();
    this.palms();
    this.pylons();
  }

  // ---------------------------------------------------------------- sky and light
  sky() {
    // a half-turn night panorama, mirrored to close the circle, with downtown straight ahead
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: chaseMap('sky') }, haze: { value: new THREE.Color(HAZE) } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
      fragmentShader: `
        uniform sampler2D map; uniform vec3 haze; varying vec3 d;
        void main() {
          vec3 n = normalize(d);
          float az = atan(n.x, n.z) / 3.14159265 + 0.36;              // half turns; 0.36 = downtown in the picture
          float u = abs(mod(az + 1.0, 2.0) - 1.0);
          float el = asin(clamp(n.y, -1.0, 1.0)) / 0.80;
          vec3 c = texture2D(map, vec2(clamp(u, 0.002, 0.998), clamp(el, 0.004, 0.99))).rgb;
          c = pow(c, vec3(1.25)) * (0.62 + 1.7 * exp(-max(el, 0.0) * 8.0));
          c += vec3(0.010, 0.016, 0.036);
          c = mix(c, vec3(0.012, 0.018, 0.042), smoothstep(0.75, 1.0, el));
          c = mix(c, haze, 0.55 * exp(-max(el, 0.0) * 34.0));
          if (el < 0.0) c = haze;
          vec3 md = normalize(vec3(-0.42, 0.46, 0.85));
          float m = dot(n, md);
          c += vec3(0.75, 0.82, 1.0) * (smoothstep(0.99960, 0.99975, m) * 2.2 + pow(max(m, 0.0), 900.0) * 0.35 + pow(max(m, 0.0), 60.0) * 0.05);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.dome(mat, 0x2a2018, 0.8);
  }
  /** Sky dome from a material, and what shiny things reflect: that sky, dark ground, and rows of warm lamps. */
  dome(mat, wallCol, power) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), mat);
    m.renderOrder = -10; m.frustumCulled = false;
    this.skyMesh = m;
    this.scene.add(m);   // must stay the scene's first child: chase.js keeps it centred on the camera
    const e = new THREE.Scene(), sk = new THREE.Mesh(m.geometry, mat); sk.scale.setScalar(0.1); e.add(sk);
    const g = new THREE.Mesh(new THREE.CircleGeometry(79, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15120f })); g.position.y = -2; e.add(g);
    const lamp = new THREE.MeshBasicMaterial({ color: LAMP.color.clone().multiplyScalar(26) });
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 2.4), lamp); b.position.set(sx * 20, 13, -50 + i * 20 + sx * 5); e.add(b); }
    const wall = new THREE.MeshBasicMaterial({ color: wallCol });
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 150), wall); b.position.set(sx * 24, 1, 0); e.add(b); }
    const pm = new THREE.PMREMGenerator(this.game.renderer);
    this.envRT = pm.fromScene(e, 0.02, 0.1, 200);
    pm.dispose(); lamp.dispose(); wall.dispose(); g.material.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = power;
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight(0x6c84bc, 0x33261c, 0.42));
    const moon = new THREE.DirectionalLight(0xa9c0f2, 0.7);
    moon.position.set(-26, 44, 22);
    this.scene.add(moon);
  }

  // ---------------------------------------------------------------- ground
  /** Strip following the track. prof: [offset, height] points; each segment is flat-shaded. */
  strip(prof, mat, s0 = 0, s1 = this.track.length, step = 2) {
    const T = this.track, pos = [], nor = [], uv = [], aT = [], idx = [], n = Math.max(1, Math.ceil((s1 - s0) / step));
    for (let j = 0; j < prof.length - 1; j++) {
      const [d0, h0] = prof[j], [d1, h1] = prof[j + 1], l = Math.hypot(d1 - d0, h1 - h0), nx = -(h1 - h0) / l, ny = (d1 - d0) / l, o = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n, p = T.sample(s), c = Math.cos(p.yaw), k = Math.sin(p.yaw);
        for (const [d, h, a] of [[d0, h0, 0], [d1, h1, l]]) { pos.push(p.x + c * d, h, p.z - k * d); nor.push(c * nx, ny, -k * nx); uv.push(a, s); aT.push(s, d, h); }
        if (i < n) { const a = o + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  /** Concrete lit by the lamps. kind: 'floor' (wet, reflective), 'bank' (stained slope) or 'top' (dry). */
  concrete(kind, opts = {}) {
    const m = new THREE.MeshStandardMaterial({ map: chaseMap('concrete'), normalMap: chaseMap('concrete_n'), roughness: 0.9, metalness: 0, envMapIntensity: kind === 'floor' ? 0.35 : 0.6, ...opts });
    const FLOOR = kind === 'floor', BANKS = kind === 'bank';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uLC: lampUniforms.uLC, uBr: this.uBr, uTime: this.uTime, uRipple: { value: this.ripple }, uRefl: this.uRefl, uReflM: this.uReflM });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aT; varying vec3 vT; varying vec3 vNT; varying vec4 vR; uniform mat4 uReflM;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vT = aT; vR = uReflM * vec4(position, 1.0);
        vNT = vec3(${BANKS ? '-sign(aT.y) * 0.573, 0.819' : '0.0, 1.0'}, 0.0);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vT; varying vec3 vNT; varying vec4 vR;
        uniform float uTime; uniform sampler2D uRipple, uRefl;
        ${NOISE}${LAMPS}
        float gWet, gWater, gRough; vec2 gRip;
        float joint(float x, float w, float raw) { float f = fwidth(raw); return (1.0 - smoothstep(w, w + f * 1.5, abs(x))) * min(1.0, 0.25 + w * 2.0 / f); }`)
        .replace('#include <map_fragment>', `
        vec2 tp = vec2(vMapUv.x, vMapUv.y);
        vec3 alb = texture2D(map, tp / 4.0).rgb;
        alb = mix(alb, texture2D(map, tp.yx / 11.0 + 0.37).rgb, 0.45);
        float big = fbm(tp / 9.0), mid = fbm(tp / 2.6 + 40.0);
        alb = pow(alb, vec3(1.35)) * 1.35; alb *= 0.45 + 0.9 * big;
        alb *= 1.0 - 0.45 * smoothstep(0.55, 0.75, fbm(tp / 1.3 + 70.0)) * smoothstep(0.4, 0.6, big);
        float ad = abs(vT.y);
        gWet = 0.0; gWater = 0.0; gRip = vec2(0.0); gRough = 0.92;
        ${FLOOR ? `
        // expansion joints, tyre-dark lanes, puddles and the low-flow channel
        float js = mod(vT.x + 3.75, 7.5) - 3.75, jd = mod(ad - 3.6 + 2.1, 4.2) - 2.1;
        float j = max(joint(js, 0.022, vT.x), joint(jd, 0.02, vT.y) * step(3.4, ad));
        alb *= 1.0 - 0.5 * j;
        alb *= 1.0 - 0.18 * smoothstep(0.35, 0.7, fbm(vec2(vT.y * 1.7, vT.x / 26.0)));
        gWater = 1.0 - smoothstep(-0.25, 0.25, ad - 3.0 - (fbm(vec2(vT.x / 3.0, sign(vT.y) * 9.0)) - 0.5) * 1.3);
        float pud = fbm(vec2(vT.y / 3.6, vT.x / 9.0) + 3.0) + 0.16 * (1.0 - smoothstep(3.0, 8.0, ad)) - 0.12 * j;
        gWet = smoothstep(0.30, 0.52, pud);
        float pool = smoothstep(0.545, 0.60, pud);
        gWet = max(gWet * 0.62, pool);
        gWater = max(gWater, 0.0);
        vec2 rp = vec2(vT.y, vT.x);
        vec2 r1 = texture2D(uRipple, rp / vec2(5.0, 9.0) + vec2(0.01, 0.16) * uTime).xy - 0.5, r2 = texture2D(uRipple, rp / vec2(2.3, 3.7) + vec2(-0.03, 0.31) * uTime).xy - 0.5;
        gRip = (r1 + r2 * 0.7) * mix(0.05, 0.34, gWater) * max(pool, gWater);
        float foam = smoothstep(0.62, 0.85, fbm(vec2(vT.y * 2.2, vT.x / 2.6 + uTime * 2.2)) + 0.30 * smoothstep(1.4, 3.0, ad)) * gWater;
        alb = mix(alb, alb * vec3(0.44, 0.45, 0.47), gWet);
        alb = mix(alb, vec3(0.020, 0.032, 0.034) + foam * 0.16, gWater);
        gRough = mix(mix(0.9, 0.42, gWet), 0.10, max(pool, gWater));
        gWet = max(gWet, gWater);
        ` : ''}
        ${BANKS ? `
        float up = clamp((vT.z) / 6.4, 0.0, 1.0);
        float js = mod(vT.x + 3.75, 7.5) - 3.75, jh = vT.z - 2.9;
        float j = max(joint(js, 0.025, vT.x), joint(jh, 0.018, vT.z));
        alb *= 1.0 - 0.48 * j;
        // drips from the top, grime and a tide line at the bottom
        float drip = fbm(vec2(vT.x * 1.6, vT.z * 0.12)) ;
        alb *= mix(1.0, 0.42, smoothstep(0.42, 0.74, drip) * (0.35 + 0.65 * up));
        float tide = 1.0 - smoothstep(0.1, 1.5, vT.z + (big - 0.5) * 1.6);
        alb = mix(alb, alb * vec3(0.40, 0.41, 0.36), tide);
        gWet = tide * 0.6; gRough = mix(0.92, 0.5, max(tide, smoothstep(0.62, 0.8, drip) * 0.6));
        ` : ''}
        alb *= 0.85 + 0.3 * mid;
        diffuseColor.rgb *= alb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vMapUv), st1 = dFdy(vMapUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), Tn = q1p * st0.x + q0p * st1.x, Bn = q1p * st0.y + q0p * st1.y;
          float dt = max(dot(Tn, Tn), dot(Bn, Bn)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
          vec3 mn = texture2D(normalMap, vMapUv / 2.2).xyz * 2.0 - 1.0; mn.xy *= 0.95 * (1.0 - 0.9 * max(gWater, gWet * 0.7));
          mn.xy += gRip;
          normal = normalize(Tn * sc * mn.x + Bn * sc * mn.y + normal * mn.z);
        }`)
        .replace('#include <emissivemap_fragment>', `
        vec3 lampL = lampsAt(vT, normalize(vNT));
        float shade = under(vT.x);
        totalEmissiveRadiance += diffuseColor.rgb * lampL * mix(shade, 1.0, 0.25) * 0.55;
        ${kind === 'top' ? '' : 'diffuseColor.rgb *= shade;'}`)
        .replace('#include <opaque_fragment>', `
        ${FLOOR ? `
        {
          // planar reflection: sharp in water, smeared on damp concrete, stretched towards the viewer like a real wet road
          vec3 V = normalize(vViewPosition);
          float nv = clamp(dot(V, normalize(vNormal)), 0.0, 1.0);
          vec2 uvR = vR.xy / vR.w;
          uvR += gRip * vec2(0.10, 0.16) / (1.0 + vR.w * 0.02);
          float lod = mix(3.6, 0.0, smoothstep(0.55, 1.0, max(gWet, gWater)));
          vec3 rc = vec3(0.0);
          for (int i = 0; i < 5; i++) { float k = float(i) - 2.0; rc += min(textureLod(uRefl, uvR + vec2(0.0, k * (0.004 + 0.007 * lod)), lod).rgb, vec3(4.0)); }
          rc *= 0.2;
          float fr = 0.05 + 0.95 * pow(1.0 - nv, 4.2);
          outgoingLight = mix(outgoingLight, rc, clamp(fr * 1.15, 0.0, 0.92) * smoothstep(0.02, 0.9, gWet));
        }` : ''}
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'river-' + kind;
    return m;
  }

  channel() {
    this.floor = this.strip([[-12, 0], [0, 0], [12, 0]], this.concrete('floor'));
    this.hidden.push(this.floor);
    const bank = this.concrete('bank');
    this.strip([[-20.6, BANK], [-20, 5.6], [-12, 0]], bank);
    this.strip([[12, 0], [20, 5.6], [20.6, BANK]], bank);
    // parapet, service road and the ground the city stands on
    const top = this.concrete('top');
    for (const s of [-1, 1]) {
      const w = [[20.6, BANK], [20.75, BANK + 0.75], [21.15, BANK + 0.75], [21.2, BANK]];
      this.strip(s > 0 ? w : w.map(([d, h]) => [-d, h]).reverse(), top);
    }
    const road = this.concrete('top', { color: 0x4a4a50 });
    this.strip([[-130, BANK], [-21.2, BANK]], road, 0, this.track.length, 6);
    this.strip([[21.2, BANK], [130, BANK]], road, 0, this.track.length, 6);
  }

  /** Graffiti pieces painted on the banks: a strip of the wall, just above the concrete. */
  graffiti() {
    const m = this.concrete('bank', { map: chaseMap('graffiti'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      base(sh);
      const f = sh.fragmentShader, a = f.indexOf('vec2 tp = vec2'), b = f.indexOf('diffuseColor.rgb *= alb;');
      sh.fragmentShader = f.slice(0, a) + `
        gWet = 0.0; gWater = 0.0; gRip = vec2(0.0); gRough = 0.6;
        vec4 gt = texture2D(map, vMapUv);
        float wear = fbm(vT.xz * vec2(1.3, 2.1) + 9.0);
        diffuseColor = vec4(gt.rgb * 1.1, gt.a * smoothstep(0.12, 0.34, wear) * 0.96);
        ` + f.slice(b + 'diffuseColor.rgb *= alb;'.length);
    };
    m.customProgramCacheKey = () => 'river-graffiti';
    const T = this.track, b = new Batch();
    let k = Math.floor(rand(0, 4));
    for (let s = 95; s < T.length - 20; s += rand(11, 30)) {
      if (this.bridges.some((x) => Math.abs(x - s) < 14)) continue;
      const side = Math.random() < 0.5 ? -1 : 1, len = rand(8, 14), up0 = rand(0.5, 1.7), hgt = len * 0.27, row = k++ % 4;
      const N = 6;
      for (let i = 0; i < N; i++) {
        const P = (f, u) => { const h = up0 + u * hgt * 0.573, d = side * (12 + h / 0.7), ss = s + (f - 0.5) * len; T.world(ss, 0, v); const y = T.sample(ss).yaw; return [new THREE.Vector3(v.x + Math.cos(y) * d, h + 0.03, v.z - Math.sin(y) * d), [ss, d, h]]; };
        const f0 = i / N, f1 = (i + 1) / N, q = [P(f0, 0), P(f1, 0), P(f1, 1), P(f0, 1)];
        const uv = (f, u) => [side > 0 ? f : 1 - f, 1 - (row + 1 - u) / 4];
        const y = T.sample(s).yaw, n = new THREE.Vector3(-side * 0.573 * Math.cos(y), 0.819, side * 0.573 * Math.sin(y));
        const o = side > 0 ? [1, 0, 3, 2] : [0, 1, 2, 3], U = [uv(f0, 0), uv(f1, 0), uv(f1, 1), uv(f0, 1)];
        b.quad(...o.map((j) => q[j][0]), n, o.map((j) => U[j]), C(0xffffff), o.map((j) => q[j][1]));
      }
    }
    // seen from the river, so letters must read left to right from inside the channel
    const mesh = new THREE.Mesh(b.geo(), m);
    m.side = THREE.DoubleSide;
    mesh.renderOrder = 1; mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  fences() {
    const T = this.track;
    const wire = tex('fence').clone(); wire.needsUpdate = true; wire.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x8d929c, roughness: 0.5, metalness: 0.4 });
    for (const s of [-1, 1]) {
      const f = this.strip([[s * 21, BANK + 0.75], [s * 21.001, BANK + 2.7]], m);
      const u = f.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 1.1, u.getY(i) / 1.1);
      f.renderOrder = 2; f.receiveShadow = false;
      this.hidden.push(f);
    }
    const post = new THREE.CylinderGeometry(0.035, 0.035, 2, 6).translate(0, 1, 0), M4 = [];
    for (let s = 0; s < T.length; s += 4) for (const d of [-21, 21]) { T.world(s, d, v); M4.push(new THREE.Matrix4().makeTranslation(v.x, BANK + 0.72, v.z)); }
    this.hidden.push(...this.instances(post, S(0x6b7078, 0.45, 0.7), M4, 320));
  }

  /** Instanced copies, split into groups of nearby ones so off-screen groups are skipped. */
  instances(geo, mat, list, per = 60) {
    const out = [];
    for (let i = 0; i < list.length; i += per) {
      const part = list.slice(i, i + per), m = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach((x, k) => m.setMatrixAt(k, x));
      m.computeBoundingSphere();
      this.scene.add(m); out.push(m);
    }
    return out;
  }

  // ---------------------------------------------------------------- lamps and bridges
  lamps() {
    const T = this.track, b = new Batch(), dark = C(0x4b5058), V = (x, y, z) => new THREE.Vector3(x, y, z);
    // cobra-head street lamp, arm towards +x
    b.beam(V(0, 0, 0), V(0, 6.1, 0), 0.085, dark); b.beam(V(0, 6.1, 0), V(0.55, 6.6, 0), 0.06, dark); b.beam(V(0.55, 6.6, 0), V(1.5, 6.75, 0), 0.055, dark);
    b.box(0, 0, 0, 0, 0.34, 0.5, 0.34, dark); b.box(1.8, 6.68, 0, 0, 0.8, 0.16, 0.3, dark);
    const list = [], heads = [], cones = [], P = []; this.lampPos = [];
    for (const side of [-1, 1]) for (let s = LAMP.off[side]; s < T.length; s += LAMP.period) {
      const yaw = T.world(s, side * 22.2, v);
      list.push([s, new THREE.Matrix4().compose(V(v.x, this.baseAt(side), v.z), new THREE.Quaternion().setFromAxisAngle(UP, yaw + (side > 0 ? Math.PI : 0)), V(1, (LAMP.y - this.baseAt(side)) / (LAMP.y - BANK), 1))]);
      T.world(s, side * LAMP.d, v2);
      const p = V(v2.x, LAMP.y, v2.z); this.lampPos.push({ s, p }); P.push(p.x, p.y, p.z);
    }
    list.sort((a, c) => a[0] - c[0]); this.lampPos.sort((a, c) => a.s - c.s);
    this.instances(b.geo(), S(0xffffff, 0.5, 0.6, { vertexColors: true }), list.map((l) => l[1]), 16);
    const head = new THREE.BoxGeometry(0.5, 0.05, 0.22).translate(1.8, 6.65, 0);
    this.instances(head, new THREE.MeshBasicMaterial({ color: LAMP.color.clone().multiplyScalar(9), fog: false }), list.map((l) => l[1]), 16);
    // soft beams of light in the haze
    const cone = new THREE.CylinderGeometry(0.25, 5.2, 11.5, 20, 1, true).translate(1.8, 0.9, 0);
    const cm = new THREE.ShaderMaterial({
      uniforms: { col: { value: LAMP.color.clone().multiplyScalar(0.16) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float h; varying vec3 n, p; void main() { h = uv.y; vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.0); n = normalMatrix * mat3(instanceMatrix) * normal; p = q.xyz; gl_Position = projectionMatrix * q; }',
      fragmentShader: 'uniform vec3 col; varying float h; varying vec3 n, p; void main() { float e = abs(dot(normalize(n), normalize(p))); float a = pow(e, 2.0) * h * h * h * smoothstep(3.0, 14.0, length(p)) * exp(-length(p) / 170.0); gl_FragColor = vec4(col * a, 1.0); }',
    });
    const cs = this.instances(cone, cm, list.map((l) => l[1]), 16); cs.forEach((c) => { c.renderOrder = 3; }); this.hidden.push(...cs);
    // halos
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.halo = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: LAMP.color.clone().multiplyScalar(1.5), size: 6.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.halo.renderOrder = 4; this.halo.frustumCulled = false; this.scene.add(this.halo); this.sprites.push(this.halo.material);
  }

  /** Arched viaduct over the river. layout: offsets of its piers. Returns the pier meshes. */
  bridge(s, layout) {
    const T = this.track, yaw = T.world(s, 0, v), g = new THREE.Group();
    g.position.set(v.x, 0, v.z); g.rotation.y = yaw; this.scene.add(g);
    this.concB ||= lampLit(new THREE.MeshStandardMaterial({ map: this.rep('concrete', 0.2), normalMap: this.rep('concrete_n', 0.4), color: 0xa79c8e, roughness: 0.9 }), (sh) => {
      // warm light bounced up from the lamps on the deck and the bank
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.20, 0.105, 0.045);');
    }, 'bridge');
    const spring = 5.6, crown = 8.7, deck = 10.1, sh = new THREE.Shape();
    const e = [-21.4, ...[...layout].sort((a, b) => a - b), 21.4];
    sh.moveTo(-40, 6.3); sh.lineTo(-21.4, 6.3);
    for (let i = 0; i < e.length - 1; i++) {
      const a = e[i] + (i ? 0.9 : 0), b = e[i + 1] - (i < e.length - 2 ? 0.9 : 0), sp = Math.min(crown - 1.2, spring + (i && i < e.length - 2 ? 0.4 : 0));
      sh.lineTo(a, sp);
      for (let k = 1; k < 16; k++) { const t = (k / 16) * Math.PI; sh.lineTo((a + b) / 2 - Math.cos(t) * ((b - a) / 2), sp + Math.sin(t) * (crown - sp)); }
      sh.lineTo(b, sp);
    }
    sh.lineTo(21.4, 6.3); sh.lineTo(40, 6.3); sh.lineTo(40, deck); sh.lineTo(-40, deck);
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 9.4, bevelEnabled: false }).translate(0, 0, -4.7);
    const deckM = new THREE.Mesh(eg, this.concB); g.add(deckM);
    const b = new Batch(), c = C(0xffffff);
    for (const z of [-4.9, 4.9]) {
      b.box(0, deck - 0.15, z, 0, 80, 0.35, 0.75, c); b.box(0, deck + 0.95, z, 0, 80, 0.2, 0.42, c);
      for (let x = -39; x < 39; x += 0.62) if (Math.abs((x + 200) % 9) > 0.7) b.box(x, deck + 0.2, z, 0, 0.2, 0.75, 0.2, c, null, false);
      for (let x = -36; x <= 36; x += 9) b.box(x, deck + 0.1, z, 0, 0.8, 1.35, 0.6, c);
      for (let x = -40; x < 40; x += 2.2) b.box(x, deck - 0.5, z * 0.985, 0, 0.45, 0.35, 0.5, c, null, false);
    }
    g.add(new THREE.Mesh(b.geo(), this.concB));
    // globe lamps along the railing
    const P = [], gl = [];
    for (const z of [-4.9, 4.9]) for (const x of [-27, -9, 9, 27]) { P.push(x, deck + 4.15, z); const p = new Batch(); p.beam(new THREE.Vector3(x, deck + 1.3, z), new THREE.Vector3(x, deck + 4, z), 0.07, C(0x30343a)); gl.push(p); }
    for (const p of gl) g.add(new THREE.Mesh(p.geo(), S(0xffffff, 0.5, 0.6, { vertexColors: true })));
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const pts = new THREE.Points(pg, this.globeM ||= new THREE.PointsMaterial({ map: glowTex(), color: new THREE.Color(1, 0.72, 0.4).multiplyScalar(4), size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.renderOrder = 4; g.add(pts); if (!this.sprites.includes(this.globeM)) this.sprites.push(this.globeM);
    return layout.map((d) => {
      const y = T.world(s, d, v), p = new Batch();
      p.box(0, 0, 0, 0, 2.3, 0.5, 2.3, c); p.box(0, 0.5, 0, 0, 1.8, 5.9, 1.8, c); p.box(0, 5.5, 0, 0, 2.3, 0.35, 9.2, c);
      // hazard stripes at bumper height, so it reads at speed
      const m = new THREE.Mesh(p.geo(), this.concB); m.position.set(v.x, 0, v.z); m.rotation.y = y;
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.1, 1.84), this.stripeM ||= lampLit(new THREE.MeshStandardMaterial({ map: this.stripes(), roughness: 0.6 }))); st.position.y = 1.25; m.add(st);
      this.scene.add(m);
      return m;
    });
  }
  rep(name, k) { const t = chaseMap(name).clone(); t.repeat.set(k, k); t.needsUpdate = true; t.userData.keep = false; return t; }
  stripes() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#b98a1c'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#17161a';
    for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * 64, 256); x.lineTo(i * 64 + 32, 256); x.lineTo(i * 64 + 160, 0); x.lineTo(i * 64 + 128, 0); x.fill(); }
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${pick(['90,84,76', '20,18,16', '150,140,125'])},${rand(0.1, 0.5)})`; x.fillRect(rand(0, 256), rand(0, 256), rand(1, 7), rand(1, 4)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  // ---------------------------------------------------------------- city
  facade(name) {
    const m = new THREE.MeshStandardMaterial({ map: chaseMap(name), vertexColors: true, roughness: 0.75, envMapIntensity: 0.4 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;')
        .replace('#include <emissivemap_fragment>', `
          // lit windows glow; street light washes up the lower floors
          vec3 fc = texture2D(map, vMapUv).rgb;
          float lit = smoothstep(0.16, 0.42, max(fc.r, fc.g)) * smoothstep(0.02, 0.10, fc.r - fc.b);
          totalEmissiveRadiance += fc * lit * 2.1 + diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * (0.10 + 1.0 * exp(-(vY - 6.4) / 5.5));`);
    };
    m.customProgramCacheKey = () => 'facade';
    return m;
  }

  city() {
    const T = this.track, CH = 260, chunks = new Map();
    const at = (s) => { const k = Math.floor(s / CH); if (!chunks.has(k)) chunks.set(k, { tower: new Batch(), brick: new Batch(), ware: new Batch(), plain: new Batch(), red: [] }); return chunks.get(k); };
    // real sizes of one texture tile, and how many bays and floors it shows, so windows never get cut in half
    const F = { tower: { w: 27, h: 29, bx: 8, by: 8 }, brick: { w: 23, h: 22, bx: 6, by: 6 }, ware: { w: 30, h: 15.5, bx: 6, by: 3 } };
    const put = (s, d, kind, w, floors, dep, yaw0 = 0) => {
      const c = at(s), f = F[kind], bay = f.w / f.bx, fl = f.h / f.by, h = floors * fl;
      const yaw = T.world(s, d, v) + yaw0, x = v.x, z = v.z, tint = C(pick([0xffffff, 0xe8dcd0, 0xd0d8e6, 0xf0e0c8, 0xc8c0c0]), rand(0.55, 0.95));
      const ox = Math.floor(rand(0, f.bx)) / f.bx, oy = kind === 'tower' ? Math.floor(rand(0, f.by)) / f.by : (kind === 'ware' ? 0 : 0);
      const uv = (len) => { const n = Math.max(1, Math.round(len / bay)); return [ox, oy, ox + n / f.bx, oy + floors / f.by]; };
      c[kind].box(x, BANK, z, yaw, w, h, dep, tint, uv, false);
      const P = c.plain, g = C(0x77716a, 0.8), y = BANK + h, cs = Math.cos(yaw), sn = Math.sin(yaw), L = (lx, lz) => [x + cs * lx + sn * lz, z - sn * lx + cs * lz];
      P.box(x, y - 0.1, z, yaw, w + 0.7, 0.55, dep + 0.7, g);                                   // cornice
      P.box(x, y + 0.45, z, yaw, w + 0.1, 0.5, dep + 0.1, C(0x5a554f, 0.8));                    // roof
      for (let i = 0, n = 1 + Math.floor(rand(0, 3)); i < n; i++) { const [a, b] = L(rand(-0.32, 0.32) * w, rand(-0.32, 0.32) * dep); P.box(a, y + 0.9, b, yaw, rand(1.5, 4), rand(1, 2.6), rand(1.5, 3.4), C(0x6c6f74, 0.7)); }
      if (kind === 'brick' && Math.random() < 0.5) {                                             // wooden water tank
        const [a, b] = L(rand(-0.25, 0.25) * w, rand(-0.25, 0.25) * dep), wd = C(0x5c4431, 0.8);
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.beam(new THREE.Vector3(a + i * 1.1, y + 0.9, b + j * 1.1), new THREE.Vector3(a + i, y + 4, b + j), 0.09, C(0x3a3c40));
        for (let r = 0; r < 4; r++) P.box(a, y + 4, b, (r * Math.PI) / 8, 2.7, 3, 2.7, wd);
        for (let r = 0; r < 3; r++) P.box(a, y + 7 + r * 0.35, b, (r * Math.PI) / 8, 2.5 - r * 0.8, 0.35, 2.5 - r * 0.8, C(0x3a3330));
      }
      if (floors > 14) { P.beam(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 9, z), 0.12, C(0x808890)); c.red.push(x, y + 9.3, z); }
      return h;
    };
    // front rows: warehouses and brick lofts along the river; office towers step up behind them
    for (const side of [-1, 1]) {
      for (let s = -40; s < T.length + 60;) {
        const kind = Math.random() < 0.5 ? 'ware' : 'brick', f = F[kind], bay = f.w / f.bx, w = bay * Math.floor(rand(4, 8)), dep = bay * Math.floor(rand(3, 5));
        s += w / 2;
        if (!this.bridges.some((b) => Math.abs(b - s) < w / 2 + 7) && Math.random() < 0.82) put(s, side * (34 + dep / 2 + rand(0, 5)), kind, dep, kind === 'ware' ? pick([2, 3, 3]) : pick([3, 4, 5, 6]), w);
        s += w / 2 + rand(2.5, 11);
      }
      for (let s = -60; s < T.length + 160; s += rand(38, 62)) {
        const kind = Math.random() < 0.72 ? 'tower' : 'brick', f = F[kind], bay = f.w / f.bx, w = bay * Math.floor(rand(5, 9)), dep = bay * Math.floor(rand(5, 9));
        put(s, side * rand(74, 118), kind, dep, kind === 'tower' ? Math.floor(rand(8, 24)) : Math.floor(rand(6, 11)), w, rand(-0.1, 0.1));
      }
    }
    const M = { tower: this.facade('tower'), brick: this.facade('brick'), ware: this.facade('ware'), plain: S(0xffffff, 0.85, 0, { vertexColors: true }) }, red = [];
    for (const c of chunks.values()) {
      for (const k of ['tower', 'brick', 'ware', 'plain']) if (!c[k].empty) { const m = new THREE.Mesh(c[k].geo(), M[k]); m.receiveShadow = false; m.userData.shCast = false; this.scene.add(m); }
      red.push(...c.red);
    }
    // blinking aircraft beacons
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(red, 3));
    this.beacons = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xff2a18, size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.beacons.frustumCulled = false; this.beacons.renderOrder = 4; this.scene.add(this.beacons); this.sprites.push(this.beacons.material);
  }

  palms() {
    const T = this.track, spots = [];
    for (let s = 6; s < T.length; s += rand(10, 24)) for (const side of [-1, 1]) {
      if (Math.random() < 0.3 || this.bridges.some((b) => Math.abs(b - s) < 8)) continue;
      T.world(s + rand(-4, 4), side * rand(23.2, 28), v);
      spots.push([v.x, BANK, v.z]);
    }
    this.plantPalms(spots);
  }
  /** Palms at the given spots: three shapes, instanced. */
  plantPalms(spots, per = 12) {
    const kinds = [0, 1, 2].map(() => this.palmGeo(rand(10, 15))), lists = [[], [], []];
    for (const [x, y, z] of spots) {
      const k = Math.floor(rand(0, 3)), sc = rand(0.85, 1.2);
      lists[k].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, rand(0, 6.28)), new THREE.Vector3(sc, sc, sc)));
    }
    const { trunk, leaf } = this.palmMats();
    kinds.forEach((k, i) => { this.instances(k.trunk, trunk, lists[i], per); this.instances(k.leaf, leaf, lists[i], per); });
  }
  palmMats() {
    const warm = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.17, 0.07);'); };
    return this.palmM ||= {
      trunk: lampLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), warm, 'palm'),
      leaf: lampLit(new THREE.MeshStandardMaterial({ map: chaseMap('frond'), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.6 }), warm, 'palm'),
    };
  }
  palmGeo(h) {
    const lean = rand(0.3, 1.1), la = rand(0, 6.28), at = (t) => new THREE.Vector3(Math.cos(la) * lean * t * t, h * t, Math.sin(la) * lean * t * t);
    const p = [], n = [], c = [], idx = [], R = 9, K = 26, col = new THREE.Color();
    for (let i = 0; i <= K; i++) {
      const t = i / K, o = at(t), r = (0.17 + 0.16 * Math.exp(-t * 16)) * (i % 2 ? 1.0 : 1.13);
      col.set(i % 2 ? 0x4b3f33 : 0x7d6b57);
      for (let j = 0; j <= R; j++) { const a = (j / R) * 6.2832; p.push(o.x + Math.cos(a) * r, o.y, o.z + Math.sin(a) * r); n.push(Math.cos(a), i % 2 ? 0.35 : -0.35, Math.sin(a)); c.push(col.r, col.g, col.b); if (i < K && j < R) { const q = i * (R + 1) + j; idx.push(q, q + R + 1, q + 1, q + 1, q + R + 1, q + R + 2); } }
    }
    const trunk = new THREE.BufferGeometry();
    trunk.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); trunk.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); trunk.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); trunk.setIndex(idx);
    // crown: bent fronds, plus a skirt of dry ones hanging below
    const lp = [], ln = [], lu = [], lc = [], li = [], top = at(1);
    const frond = (az, el, len, wid, droop, tint) => {
      const cs = Math.cos(az), sn = Math.sin(az), SEG = 6, o = lp.length / 3; let x = 0, y = 0, e = el;
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG;
        for (const s of [-1, 0, 1]) {
          const w = s * wid * 0.5, dy = Math.abs(s) * wid * 0.16;
          lp.push(top.x + cs * x - sn * w, top.y + y - dy, top.z + sn * x + cs * w);
          v.set(-Math.sin(e) * cs + sn * s * -0.35, Math.cos(e), -Math.sin(e) * sn - cs * s * -0.35).normalize(); ln.push(v.x, v.y, v.z);
          lu.push(t, 0.5 + s * 0.5); lc.push(tint.r, tint.g, tint.b);
        }
        if (i < SEG) for (const k of [0, 1]) { const a = o + i * 3 + k; li.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
        x += (Math.cos(e) * len) / SEG; y += (Math.sin(e) * len) / SEG; e -= droop / SEG;
      }
    };
    for (let i = 0; i < 30; i++) { const k = i / 30; frond(i * 2.399, 1.35 - k * 1.55 + rand(-0.1, 0.1), rand(2.9, 3.8), rand(0.9, 1.15), rand(1.0, 1.7), C(0xffffff, rand(0.75, 1.15))); }
    for (let i = 0; i < 12; i++) frond(i * 0.524 + rand(-0.2, 0.2), -1.15 + rand(-0.2, 0.15), rand(1.5, 2.2), 0.8, 0.45, C(0xc08a50, rand(0.7, 1)));
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); leaf.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); leaf.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); leaf.setIndex(li);
    return { trunk, leaf };
  }

  /** The transmission towers and power lines that follow the real river. */
  pylons() {
    const T = this.track, V = (x, y, z) => new THREE.Vector3(x, y, z), b = new Batch(), st = C(0x737a84), H = 27, w = (y) => 2.4 * (1 - (y / H) * 0.82);
    const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]], lev = [0, 6, 11, 15.5, 19, 22, 24.5, 27];
    for (let i = 0; i < lev.length - 1; i++) for (let k = 0; k < 4; k++) {
      const [a, c] = [K[k], K[(k + 1) % 4]], y0 = lev[i], y1 = lev[i + 1], p = (q, y) => V(q[0] * w(y), y, q[1] * w(y));
      b.beam(p(a, y0), p(a, y1), 0.09, st); b.beam(p(a, y0), p(c, y1), 0.045, st); b.beam(p(c, y0), p(a, y1), 0.045, st); b.beam(p(a, y1), p(c, y1), 0.045, st);
    }
    const arms = [[18.5, 5.2], [22.5, 4.4], [26.2, 3.4]];
    for (const [y, l] of arms) for (const s of [-1, 1]) { b.beam(V(0, y + 1, 0), V(s * l, y, 0), 0.07, st); b.beam(V(0, y - 0.3, 0), V(s * l, y, 0), 0.07, st); }
    const list = [], wires = [], ends = [];
    for (let s = 60; s < T.length; s += 150) { const yaw = T.world(s, 31.5, v); list.push(new THREE.Matrix4().compose(V(v.x, BANK, v.z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), V(1, 1, 1))); ends.push(arms.flatMap(([y, l]) => [-l, l].filter((x) => x > 0 || y > 20).map((x) => V(x, y - 0.8, 0).applyMatrix4(list[list.length - 1])))); }
    this.instances(b.geo(), S(0xffffff, 0.5, 0.5, { vertexColors: true }), list, 2);
    for (let i = 0; i < ends.length - 1; i++) ends[i].forEach((a, k) => { const c = ends[i + 1][k]; for (let j = 0; j < 10; j++) for (const t of [j / 10, (j + 1) / 10]) wires.push(a.x + (c.x - a.x) * t, a.y - 5 * 4 * t * (1 - t) * 0.8, a.z + (c.z - a.z) * t); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1a1c24, transparent: true, opacity: 0.8 })); this.scene.add(lines); this.hidden.push(lines);
  }

  // ---------------------------------------------------------------- reflection
  reflection() {
    this.rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.uRefl.value = this.rt.texture;
    this.cam = new THREE.PerspectiveCamera();
  }
  /** Draw the scene mirrored in the river floor (y = 0). Called just before the main view. */
  renderReflection(cam) {
    const r = this.game.renderer, H = this.game.H > 700 ? 384 : 256, W = Math.round((H * cam.aspect) / 2) * 2;
    if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    cam.updateMatrixWorld();
    const m = this.cam, e = cam.position, f = cam.getWorldDirection(v), up = v2.set(0, 1, 0).applyQuaternion(cam.quaternion);
    m.position.set(e.x, -e.y, e.z);
    m.up.set(up.x, -up.y, up.z);
    m.lookAt(e.x + f.x, -e.y - f.y, e.z + f.z);
    m.near = 0.3; m.far = 280;
    m.fov = cam.fov; m.aspect = cam.aspect; m.updateProjectionMatrix(); m.updateMatrixWorld();
    this.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const was = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, vis = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => { o.visible = false; });
    r.shadowMap.autoUpdate = false;
    // point sprites are sized in screen pixels, so shrink them to match the smaller picture
    const pts = this.sprites, k = H / this.game.H;
    pts.forEach((p) => { p.size *= k; }); setParticleResolution(H);
    r.setRenderTarget(this.rt); r.setScissorTest(false);
    r.render(this.scene, m);
    pts.forEach((p) => { p.size /= k; }); setParticleResolution(this.game.H);
    r.setRenderTarget(was);
    r.shadowMap.autoUpdate = sh;
    this.hidden.forEach((o, i) => { o.visible = vis[i]; });
  }

  /** Ground height under a world position near the last update, so debris lands on the banks instead of inside them. */
  groundAt(p) {
    const T = this.track;
    let best = this.s, bd = 1e9;
    for (let s = this.s - 40; s < this.s + 100; s += 7) { const o = T.sample(Math.max(0, s)), k = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (k < bd) { bd = k; best = s; } }
    const o = T.sample(Math.max(0, best)), q = (p.x - o.x) * Math.cos(o.yaw) - (p.z - o.z) * Math.sin(o.yaw), d = Math.abs(q);
    return d <= 12 ? 0 : (Math.min(d, 20) - 12) * (q < 0 ? T.left : 0.7);
  }

  update(dt, s) {
    this.s = s;
    this.t += dt;
    this.uTime.value = this.t;
    if (this.beacons) this.beacons.material.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(this.t * 2.6)), 3);
    // hand the six lamps nearest the action to the cars and props
    const near = this.lampPos.filter((l) => Math.abs(l.s - s - 28) < 124).sort((a, b) => Math.abs(a.s - s - 28) - Math.abs(b.s - s - 28));
    this.near = near;
    lampUniforms.uLP.value.forEach((u, i) => (near[i] ? u.copy(near[i].p) : u.set(0, -999, 0)));
  }

  dispose() { lampUniforms.uLP.value.forEach((u) => u.set(0, -999, 0)); this.rt.dispose(); this.envRT.dispose(); this.ripple.dispose(); this.scene.environment = null; }
}
