import * as THREE from 'three';
import { rand } from './util.js';

const PVERT = `
attribute float size;
attribute vec4 pcolor;
varying vec4 vColor;
uniform float scale;
uniform float cap;
void main() {
  vColor = pcolor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(cap, size * scale / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const PFRAG = `
varying vec4 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5 || vColor.a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(0.5, 0.18, d));
}`;

// High-quality particles (the HD chase): big ones become churning puffs of smoke or fire that break up as they fade,
// small ones stay clean sparks.
const HVERT = `
attribute float size;
attribute float seed;
attribute vec4 pcolor;
varying vec4 vColor;
varying vec2 vS;
uniform float scale;
uniform float cap;
void main() {
  vColor = pcolor;
  vS = vec2(seed, smoothstep(0.25, 0.6, size));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(cap * 3.5, size * (1.0 + vS.y * 0.6) * scale / max(0.1, -mv.z));
  vColor.a *= smoothstep(0.4, 3.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const HFRAG = `
varying vec4 vColor;
varying vec2 vS;
float h21(vec2 p) { p = fract(p * vec2(0.1231, 0.4567)); p += dot(p, p + 45.32); return fract(p.x * p.y * 7.13); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5 || vColor.a < 0.004) discard;
  float a = smoothstep(0.5, 0.18, d);
  vec3 col = vColor.rgb;
  if (vS.y > 0.0) {
    float an = vS.x * 6.28, cs = cos(an), sn = sin(an);
    vec2 q = mat2(cs, -sn, sn, cs) * c * 5.0 + vS.x * 91.0;
    float n = vn(q) * 0.5 + vn(q * 2.1 + 3.0) * 0.3 + vn(q * 4.3 + 7.0) * 0.2;
    float puff = smoothstep(0.0, 0.42, (1.0 - d * 2.0) * 0.9 + (n - 0.5) * 1.1 - 0.12);
    a = mix(a, puff, vS.y);
    col *= mix(1.0, 0.45 + 1.1 * n + 0.35 * -c.y, vS.y);
  }
  gl_FragColor = vec4(col, vColor.a * a);
}`;

class Particles {
  constructor(scene, cap, additive, hq = false) {
    this.cap = cap;
    this.n = 0;
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 4);
    this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.grow = new Float32Array(cap);
    this.base = new Float32Array(cap * 4);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('pcolor', this.aCol);
    g.setAttribute('size', this.aSize);
    this.seed = new Float32Array(cap);
    if (hq) { this.aSeed = new THREE.BufferAttribute(this.seed, 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('seed', this.aSeed); }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.ShaderMaterial({
      uniforms: PU,
      vertexShader: hq ? HVERT : PVERT, fragmentShader: hq ? HFRAG : PFRAG,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, life, size, r, g, b, a = 1, grav = 0, grow = 0) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap);
    else this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    if (this.aSeed) this.seed[i] = Math.random();
    this.size[i] = size; this.grav[i] = grav; this.grow[i] = grow;
    if (this.dim && size < 1.1) { r *= this.dim; g *= this.dim; b *= this.dim; }
    this.base[i * 4] = r; this.base[i * 4 + 1] = g; this.base[i * 4 + 2] = b; this.base[i * 4 + 3] = a;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const j = --this.n;
        if (i !== j) this.copy(j, i);
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.02 && this.grav[i] > 0) { this.pos[i * 3 + 1] = 0.02; this.vel[i * 3 + 1] *= -0.3; this.vel[i * 3] *= 0.6; this.vel[i * 3 + 2] *= 0.6; }
      this.size[i] += this.grow[i] * dt;
      this.col[i * 4] = this.base[i * 4];
      this.col[i * 4 + 1] = this.base[i * 4 + 1];
      this.col[i * 4 + 2] = this.base[i * 4 + 2];
      this.col[i * 4 + 3] = this.base[i * 4 + 3] * Math.min(1, t * 2);
      i++;
    }
    for (let k = this.n; k < Math.min(this.cap, this.n + 64); k++) this.col[k * 4 + 3] = 0;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
    if (this.aSeed) this.aSeed.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.n);
  }
  copy(from, to) {
    for (let k = 0; k < 3; k++) { this.pos[to * 3 + k] = this.pos[from * 3 + k]; this.vel[to * 3 + k] = this.vel[from * 3 + k]; }
    for (let k = 0; k < 4; k++) this.base[to * 4 + k] = this.base[from * 4 + k];
    this.seed[to] = this.seed[from];
    this.life[to] = this.life[from]; this.maxLife[to] = this.maxLife[from];
    this.size[to] = this.size[from]; this.grav[to] = this.grav[from]; this.grow[to] = this.grow[from];
  }
}

const _v = new THREE.Vector3();

// Particle sizes follow the drawing buffer's height (set by gfx.js on every resize).
const PU = { scale: { value: 204 }, cap: { value: 48 } };
export function setParticleResolution(h) { PU.scale.value = h * 0.85; PU.cap.value = 48 * Math.max(1, h / 240); }

// Tracers are thin glowing rods (a 1-pixel line vanishes at HD resolution).
const TRACER_GEO = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0);
TRACER_GEO.userData.keep = true;
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export class FX {
  constructor(scene, { lights = 2, hq = false } = {}) {
    this.scene = scene;
    this.hq = hq;
    this.soft = new Particles(scene, 1400, false, hq);
    this.glow = new Particles(scene, 900, true, hq);
    if (hq) this.soft.dim = 0.5;   // dust and smoke are lit by street lamps here, not by daylight
    this.debris = [];
    this.balls = [];
    this.tracers = [];
    this.flashes = [];
    this.lights = [];
    for (let i = 0; i < lights; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, hq ? 60 : 18, 1.6);
      scene.add(l);
      this.lights.push({ l, t: 0 });
    }
    this.fireGeo = new THREE.IcosahedronGeometry(1, 1);
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xfff2a0, transparent: true });
    this.flashGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.flashMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0 });
    this.groundY = () => 0;
  }

  setScale() { /* particle scale now follows the drawing buffer (setParticleResolution) */ }

  sparks(p, n = 8, color = [1, 0.85, 0.4], speed = 6) {
    for (let i = 0; i < n; i++) {
      this.glow.spawn(p.x, p.y, p.z, rand(-1, 1) * speed, rand(0, 1.2) * speed, rand(-1, 1) * speed, rand(0.15, 0.4), rand(0.05, 0.12), ...color, 1, 18);
    }
  }
  dust(p, n = 6, color = [0.6, 0.55, 0.48]) {
    for (let i = 0; i < n; i++) this.soft.spawn(p.x, p.y, p.z, rand(-1.5, 1.5), rand(0.3, 2), rand(-1.5, 1.5), rand(0.4, 0.9), rand(0.2, 0.4), ...color, 0.7, 2, 0.8);
  }
  smoke(p, size = 0.5, color = [0.25, 0.25, 0.27], vel = null) {
    this.soft.spawn(p.x + rand(-0.2, 0.2), p.y, p.z + rand(-0.2, 0.2), (vel?.x ?? 0) + rand(-0.4, 0.4), (vel?.y ?? 0) + rand(1, 2.2), (vel?.z ?? 0) + rand(-0.4, 0.4), rand(0.8, 1.6), size, ...color, 0.55, -0.4, size * 1.2);
  }
  blood(p) { // TV-friendly: just a puff of fabric dust
    for (let i = 0; i < 5; i++) this.soft.spawn(p.x, p.y, p.z, rand(-1, 1), rand(0, 2), rand(-1, 1), 0.35, 0.12, 0.85, 0.85, 0.8, 0.8, 8);
  }
  confetti(p, n = 40) {
    for (let i = 0; i < n; i++) {
      const c = [[1, 0.25, 0.65], [0.25, 0.95, 1], [1, 0.85, 0.25], [0.5, 1, 0.4]][i % 4];
      this.soft.spawn(p.x, p.y, p.z, rand(-4, 4), rand(2, 7), rand(-4, 4), rand(1, 2), 0.12, ...c, 1, 9);
    }
  }

  /** Layered fireball: white-hot core, rolling fire, black smoke, embers. */
  explosionHQ(p, scale) {
    const R = (k) => rand(-k, k) * scale;
    for (let i = 0; i < 9; i++) this.glow.spawn(p.x + R(0.5), p.y + 0.7 + R(0.4), p.z + R(0.5), R(4), rand(1, 5), R(4), rand(0.14, 0.26), 1.3 * scale, 1.5, 0.9, 0.35, 0.8, 0, 9 * scale);
    for (let i = 0; i < 30; i++) this.glow.spawn(p.x + R(0.8), p.y + 0.6 + rand(0, 1) * scale, p.z + R(0.8), R(6), rand(1.5, 8), R(6), rand(0.35, 0.95), rand(0.9, 1.7) * scale, rand(0.6, 0.9), rand(0.16, 0.3), 0.025, 0.62, -2.5, 2.6 * scale);
    for (let i = 0; i < 26; i++) this.soft.spawn(p.x + R(1.2), p.y + rand(0.8, 2.6) * scale, p.z + R(1.2), R(3), rand(2, 6), R(3), rand(1.1, 2.6), rand(1.2, 2.2) * scale, 0.05, 0.042, 0.04, 0.85, -1, 2.2 * scale);
    for (let i = 0; i < 70 * scale; i++) this.glow.spawn(p.x, p.y + 0.6, p.z, R(11), rand(2, 14) * scale, R(11), rand(0.5, 1.4), rand(0.04, 0.11), 3, rand(1, 1.8), 0.35, 1, 14);
    const L = this.lights.reduce((a, b) => (a.t < b.t ? a : b));
    L.l.position.set(p.x, p.y + 2.5, p.z);
    L.t = 0.8;
    L.l.intensity = 240 * scale;
  }

  explosion(p, scale = 1) {
    if (this.hq) { this.explosionHQ(p, scale); return; }
    for (const [color, s0, s1, life] of [[0xffd040, 0.4, 2.6, 0.35], [0xff6a1a, 0.6, 3.4, 0.55], [0x552211, 0.8, 4.2, 0.9]]) {
      const m = new THREE.Mesh(this.fireGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
      m.position.copy(p); m.position.y += 0.6 * scale;
      this.scene.add(m);
      this.balls.push({ m, t: 0, life, s0: s0 * scale, s1: s1 * scale });
    }
    for (let i = 0; i < 40 * scale; i++) this.glow.spawn(p.x, p.y + 0.5, p.z, rand(-1, 1) * 9 * scale, rand(0.2, 1.5) * 8 * scale, rand(-1, 1) * 9 * scale, rand(0.3, 0.8), rand(0.12, 0.3), 1, rand(0.4, 0.8), 0.15, 1, 14);
    for (let i = 0; i < 18 * scale; i++) this.smoke(_v.set(p.x + rand(-1, 1) * scale, p.y + rand(0.5, 2) * scale, p.z + rand(-1, 1) * scale), rand(0.8, 1.6) * scale, [0.18, 0.16, 0.15]);
    const L = this.lights.reduce((a, b) => (a.t < b.t ? a : b));
    L.l.position.set(p.x, p.y + 2, p.z);
    L.t = 0.5;
    L.l.intensity = 40 * scale;
  }

  muzzle(p, color = 0xfff0a0) {
    const m = new THREE.Mesh(this.flashGeo, this.flashMat);
    m.position.copy(p);
    m.rotation.set(rand(0, 3), rand(0, 3), 0);
    m.scale.setScalar(rand(0.8, 1.4));
    this.scene.add(m);
    this.flashes.push({ m, t: 0.05 });
    this.glow.spawn(p.x, p.y, p.z, 0, 0.5, 0, 0.07, 0.3, 1, 0.9, 0.5, 0.8, 0);
  }

  tracer(a, b, color = 0xfff2a0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.color.multiplyScalar(1.6); // brighter than white so it blooms
    const line = new THREE.Mesh(TRACER_GEO, mat);
    _d.subVectors(b, a);
    const len = _d.length();
    line.position.copy(a);
    line.quaternion.copy(_q.setFromUnitVectors(_up, _d.multiplyScalar(1 / Math.max(1e-4, len))));
    line.scale.set(0.018, len, 0.018);
    line.renderOrder = 6;
    this.scene.add(line);
    this.tracers.push({ line, t: 0.07 });
  }

  /** Fling a mesh as debris. Mesh must already be in world space (use scene.attach). */
  fling(obj, vel, ang, { life = 6, bounce = 0.35, ground = null, spin = 1 } = {}) {
    if (obj.parent !== this.scene) this.scene.attach(obj);
    this.debris.push({ obj, vel: vel.clone(), ang: ang.clone().multiplyScalar(spin), life, bounce, ground });
  }

  update(dt) {
    this.soft.update(dt);
    this.glow.update(dt);
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vel.y -= 22 * dt;
      d.obj.position.addScaledVector(d.vel, dt);
      d.obj.rotation.x += d.ang.x * dt;
      d.obj.rotation.y += d.ang.y * dt;
      d.obj.rotation.z += d.ang.z * dt;
      const gy = d.ground ? d.ground(d.obj.position) : this.groundY(d.obj.position);
      if (d.obj.position.y < gy + 0.1) {
        d.obj.position.y = gy + 0.1;
        if (d.vel.y < 0) d.vel.y *= -d.bounce;
        d.vel.x *= 0.7; d.vel.z *= 0.7; d.ang.multiplyScalar(0.7);
      }
      if (d.life < 1) d.obj.visible = Math.floor(d.life * 12) % 2 === 0;
      if (d.life <= 0) { d.obj.removeFromParent(); this.debris.splice(i, 1); }
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      const k = b.t / b.life;
      b.m.scale.setScalar(b.s0 + (b.s1 - b.s0) * Math.sqrt(Math.min(1, k)));
      b.m.material.opacity = 0.95 * (1 - k);
      b.m.position.y += dt * 1.5;
      if (k >= 1) { b.m.removeFromParent(); b.m.material.dispose(); this.balls.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t -= dt;
      if (f.t <= 0) { f.m.removeFromParent(); this.flashes.splice(i, 1); }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.t -= dt;
      t.line.material.opacity = Math.max(0, t.t / 0.07);
      if (t.t <= 0) { t.line.removeFromParent(); t.line.material.dispose(); this.tracers.splice(i, 1); }
    }
    for (const L of this.lights) {
      if (L.t > 0) { L.t -= dt; L.l.intensity = Math.max(0, L.l.intensity * Math.pow(0.002, dt)); if (L.t <= 0) L.l.intensity = 0; }
    }
  }
}
