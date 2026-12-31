// Graphics quality and the post-processing chain.
//
// HD (default): renders at the screen's real resolution (device pixel ratio capped at 2, with a pixel budget and
// automatic resolution scaling if the frame rate drops), 4x MSAA in a half-float target, a subtle bloom so neon,
// headlights and muzzle flashes glow, then a film pass: soft highlight roll-off, gentle warm-highlights / cool-shadows
// grade, a light S-curve, vignette and fine grain.
// The chain follows the post-chain approach in Michael Heina's MIT-licensed "threejs-cinematic-skill-for-agents"
// (github.com/michaelheina/threejs-cinematic-skill-for-agents), scaled down to run on phones.
//
// RETRO: the original look: 240 lines, upscaled by the browser, no post.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { setParticleResolution } from './fx.js';
import { START_MODE, saveMode } from './quality.js';

export const GFX_MODES = { hd: 'HD', retro: 'RETRO (N64)' };
const _f = new THREE.Vector3(), _focus = new THREE.Vector3(), _box = new THREE.Box3();

/** First pass: lets the current scene draw itself (all its split-screen viewports) into the composer's buffer. */
class ScenePass extends Pass {
  constructor(draw) { super(); this.draw = draw; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(readBuffer);
    renderer.setScissorTest(false);
    renderer.clear();
    this.draw();
    renderer.setScissorTest(false);
  }
}

const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.035 },
    uVignette: { value: 0.22 },
    uFilm: { value: 0 },   // filmic tone curve for scenes with real light levels (0 = off)
    uBlur: { value: 0 },   // speed blur towards the edges of the screen (0 = off)
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uFilm, uBlur;
    uniform vec2 uRes;
    varying vec2 vUv;
    vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
      if (uBlur > 0.0) {
        vec2 dir = (vUv - vec2(0.5, 0.56)); dir *= uBlur * smoothstep(0.12, 0.7, length(dir));
        float j = hash(gl_FragCoord.xy) - 0.5;
        for (int i = 1; i < 7; i++) c += max(texture2D(tDiffuse, vUv - dir * (float(i) + j) / 6.0).rgb, 0.0);
        c /= 7.0;
      }
      if (uFilm > 0.0) { c *= uFilm; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
      // soft shoulder above 0.8 so bloom and bright highlights roll off instead of clipping
      vec3 k = vec3(0.8);
      c = mix(c, k + (1.0 - k) * (1.0 - exp(-(c - k) / (1.0 - k))), step(k, c));
      c = toSRGB(clamp(c, 0.0, 1.0));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.985, 1.0, 1.025), vec3(1.03, 1.0, 0.95), smoothstep(0.15, 0.75, l)); // warm highs, cool lows
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);                                              // gentle S-curve
      c = mix(vec3(l), c, 1.08);                                                                // +8% colour
      vec2 d = vUv - 0.5; d.x *= uRes.x / uRes.y;
      c *= 1.0 - uVignette * smoothstep(0.38, 1.05, length(d));
      float g = hash(floor(vUv * uRes / 1.4) + fract(uTime * 7.31) * 113.0) - 0.5;              // fine film grain
      c += g * uGrain * (1.0 - abs(l - 0.5) * 1.2);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Graphics {
  constructor(game) {
    this.game = game;
    this.renderer = game.renderer;
    this.mode = START_MODE;
    this.forcedLines = parseInt(game.params.get('res') || '0', 10) || 0;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.scale = 1;      // automatic resolution scale (HD), 0.6..1
    this.ft = 16;        // smoothed frame time, ms
    this.adaptT = 0;
    this.cw = 0; this.ch = 0;
    this.composer = null;
    // soft real-time shadows from each scene's main directional light (HD only, chosen at start-up)
    this.shadows = this.mode === 'hd' && !this.forcedLines;
    if (this.shadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.sh = null;   // { scene, light, dir }
    this.shScanT = 0;
  }

  get hd() { return this.mode === 'hd' && !this.forcedLines; }

  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    saveMode(m);
    this.scale = 1;
    this.resize(true);
  }

  buildComposer() {
    const r = this.renderer;
    const gl2 = r.capabilities.isWebGL2;
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: gl2 ? 4 : 0 });
    const c = new EffectComposer(r, rt);
    c.addPass(new ScenePass(() => this.game.scene && this.game.scene.render()));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.32, 0.55, 0.82);
    c.addPass(this.bloom);
    this.film = new ShaderPass(FilmShader);
    c.addPass(this.film);
    this.composer = c;
  }

  /** Size the drawing buffer from the canvas's real on-screen size. Called every frame; cheap when nothing changed. */
  resize(force = false) {
    const g = this.game, cv = g.canvas;
    const cw = Math.max(1, cv.clientWidth || innerWidth), ch = Math.max(1, cv.clientHeight || innerHeight);
    if (!force && cw === this.cw && ch === this.ch) return;
    this.cw = cw; this.ch = ch;
    g.aspect = cw / ch;
    let W, H;
    if (this.hd) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let w = cw * dpr, h = ch * dpr;
      const budget = this.coarse ? 1.7e6 : 2.6e6;
      const s = Math.min(1, Math.sqrt(budget / (w * h))) * this.scale;
      W = Math.max(2, Math.round(w * s)); H = Math.max(2, Math.round(h * s));
    } else {
      H = this.forcedLines || 240;
      W = Math.max(2, Math.round(H * g.aspect));
    }
    g.W = W; g.H = H;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    if (this.hd) {
      if (!this.composer) this.buildComposer();
      this.composer.setPixelRatio(1);
      this.composer.setSize(W, H);
      this.film.uniforms.uRes.value.set(W, H);
    }
    setParticleResolution(H);
  }

  /** Lower the resolution if frames are slow, raise it back when there's headroom (HD only). */
  adapt(rdt) {
    if (!this.hd || this.game.params.has('noadapt')) return;
    this.ft += (rdt * 1000 - this.ft) * 0.05;
    this.adaptT += rdt;
    if (this.adaptT < 2) return;
    this.adaptT = 0;
    let s = this.scale;
    // If the last step down didn't make frames faster, the picture size isn't what is holding them up (a phone in
    // Low Power Mode is capped at 30 a second, for example): put the sharpness back and leave it for a while.
    if (this.tried) {
      const { ft, scale } = this.tried;
      this.tried = null;
      if (this.ft > ft * 0.93) { this.holdT = this.holdFor = Math.min(300, (this.holdFor || 10) * 2); this.scale = scale; this.resize(true); return; }
    }
    if ((this.holdT = (this.holdT || 0) - 2) > 0) return;
    if (this.ft > 24 && s > 0.6) { this.tried = { ft: this.ft, scale: s }; s = Math.max(0.6, s - 0.12); }
    else if (this.ft < 15 && s < 1) s = Math.min(1, s + 0.06);
    if (s !== this.scale) { this.scale = s; this.resize(true); }
  }

  /** Find the scene's strongest directional light, make it cast shadows, and keep its shadow box around the camera. */
  updateShadows(rdt) {
    const gs = this.game.scene;
    if (!this.shadows || !gs) return;
    const scene = gs.scene;
    if (!this.sh || this.sh.scene !== scene) {
      let best = null;
      scene.traverse((o) => { if (o.isDirectionalLight && (!best || o.intensity > best.intensity)) best = o; });
      this.sh = { scene, light: best, dir: null };
      this.shScanT = 0;
      if (best) {
        const dir = best.position.clone().sub(best.target.position).normalize();
        this.sh.dir = dir;
        best.castShadow = true;
        const sc = best.shadow;
        sc.mapSize.set(this.coarse ? 1024 : 2048, this.coarse ? 1024 : 2048);
        const R = 22;
        Object.assign(sc.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 140 });
        sc.camera.updateProjectionMatrix();
        sc.bias = -0.0004;
        sc.normalBias = 0.03;
        sc.radius = 3;
        if (!best.target.parent) scene.add(best.target);
      }
    }
    const { light, dir } = this.sh;
    if (!light) return;
    // flag new meshes (spawned enemies, debris) every half second
    this.shScanT -= rdt;
    if (this.shScanT <= 0) {
      this.shScanT = 0.5;
      scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData.shCast === undefined) {
          // Only people, cars and props cast shadows. Ceilings, walls, floors, terrain and buildings only receive
          // them (otherwise an interior's ceiling or wall would put the whole room in shade).
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          let cast = !!m && !m.transparent && !m.isMeshBasicMaterial && !m.isShaderMaterial && !o.userData.noShadow;
          if (cast) {
            _box.setFromObject(o);
            const sx = _box.max.x - _box.min.x, sy = _box.max.y - _box.min.y, sz = _box.max.z - _box.min.z;
            if (_box.min.y > 3.2 || sy > 6 || Math.max(sx, sz) > 7 || sy < 0.02) cast = false;
          }
          o.userData.shCast = cast;
          o.castShadow = cast;
          o.receiveShadow = !!m && !m.isMeshBasicMaterial && !m.isShaderMaterial;
        }
      });
    }
    const cam = gs.cams ? (gs.cutscene ? gs.cutCam : gs.cams[0]) : gs.camera;
    if (!cam) return;
    const f = cam.getWorldDirection(_f).setY(0);
    if (f.lengthSq() < 1e-6) f.set(0, 0, 1);
    f.normalize();
    const focus = _focus.copy(cam.position).addScaledVector(f, 10);
    focus.y = 0;
    // snap to shadow texels so edges don't crawl as the camera moves
    const texel = 44 / light.shadow.mapSize.x;
    focus.x = Math.round(focus.x / texel) * texel; focus.z = Math.round(focus.z / texel) * texel;
    light.target.position.copy(focus);
    light.position.copy(focus).addScaledVector(dir, 60);
    light.target.updateMatrixWorld();
  }

  render(rdt) {
    const s = this.game.scene;
    if (!s) return;
    this.updateShadows(rdt);
    if (this.hd) {
      this.film.uniforms.uTime.value += rdt;
      const L = s.look || {};
      this.bloom.strength = L.bloom ?? 0.32; this.bloom.threshold = L.bloomFrom ?? 0.82; this.bloom.radius = L.bloomRadius ?? 0.55;
      this.film.uniforms.uFilm.value = L.film ?? 0;
      this.film.uniforms.uBlur.value = L.blur ?? 0;
      this.composer.render(rdt);
    } else {
      this.renderer.setRenderTarget(null);
      s.render();
    }
  }
}
