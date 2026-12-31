// Interiors for HD: photo-textured walls and floors laid out in world space (so brick is brick-sized everywhere),
// soft shading into the corners, one real reflection per room (a polished floor or a mirror wall), light shafts, and
// skipping whatever is behind a closed door. Used by the warehouse, the gym, the aerobics studio and the office.
import * as THREE from 'three';
import { hdMap } from './hdassets.js';
import { glowTex } from './hdlook.js';
import { NOISE } from './river.js';
import { setParticleResolution } from './fx.js';

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Renders the scene mirrored in a plane into a small texture. */
export class Mirror {
  constructor(game, scene, normal, point) {
    this.game = game; this.scene = scene; this.n = normal.clone(); this.p = point.clone();
    this.rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera();
    this.uRefl = { value: this.rt.texture }; this.uReflM = { value: new THREE.Matrix4() }; this.uOn = { value: 0 };
    this.hidden = []; this.far = 120; this.lines = 256;
  }
  render(cam) {
    const r = this.game.renderer, H = this.game.H > 700 ? this.lines * 1.5 : this.lines, W = Math.round((H * cam.aspect) / 2) * 2, { n, p } = this;
    if (v.subVectors(cam.position, p).dot(n) < 0.02) { this.uOn.value = 0; return; }
    if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    cam.updateMatrixWorld();
    const m = this.cam, flip = (q) => q.addScaledVector(n, -2 * q.dot(n));
    const e = cam.position.clone().sub(p); flip(e); m.position.copy(e.add(p));
    const f = flip(cam.getWorldDirection(new THREE.Vector3())); m.up.copy(flip(v2.set(0, 1, 0).applyQuaternion(cam.quaternion)));
    m.lookAt(v.copy(m.position).add(f));
    m.near = 0.1; m.far = this.far; m.fov = 2 * Math.atan(1 / cam.projectionMatrix.elements[5]) * THREE.MathUtils.RAD2DEG; m.aspect = cam.aspect; m.updateProjectionMatrix(); m.updateMatrixWorld();
    this.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const was = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, vis = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => { o.visible = false; });
    r.shadowMap.autoUpdate = false; setParticleResolution(H);
    this.uOn.value = 0;
    r.setRenderTarget(this.rt); r.setScissorTest(false); r.render(this.scene, m);
    this.uOn.value = 1;
    setParticleResolution(this.game.H); r.setRenderTarget(was); r.shadowMap.autoUpdate = sh;
    this.hidden.forEach((o, i) => { o.visible = vis[i]; });
  }
  dispose() { this.rt.dispose(); }
}

export class Room {
  /** x0..x1, z0..z1, h: the room's box; cuts: z of inner walls. */
  constructor(game, scene, { x0, x1, z0, z1, h, cuts = [] }) {
    this.game = game; this.scene = scene; this.h = h; this.cuts = cuts;
    this.u = {
      uRoom: { value: new THREE.Vector4(x0, x1, z0, z1) }, uH: { value: h },
      uCut: { value: new THREE.Vector2(cuts[0] ?? -999, cuts[1] ?? -999) },
      uBall: { value: new THREE.Vector3(0, -99, 0) }, uDisco: { value: 0 }, uSpin: { value: 0 },
    };
    this.zones = null;
  }
  /** What shiny things reflect. lamps: [x, y, z, width, depth, color, power] */
  environment({ wall = 0x3a3330, floor = 0x2a2826, ceil = 0x1a1816, w = 30, h = 8, d = 30, lamps = [], power = 0.6 }) {
    const e = new THREE.Scene(), face = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }), t = [];
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wall, wall, ceil, floor, wall, wall].map(face)); b.position.y = h / 2 - 1.6; e.add(b);
    for (const [x, y, z, lw, ld, c, p] of lamps) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(p) }), o = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.15, ld), m); o.position.set(x, y - 1.6, z); e.add(o); t.push(m, o.geometry); }
    const pm = new THREE.PMREMGenerator(this.game.renderer);
    this.envRT = pm.fromScene(e, 0.03, 0.1, 100); pm.dispose(); b.geometry.dispose(); b.material.forEach((m) => m.dispose()); t.forEach((o) => o.dispose());
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = power;
  }
  /** Polished floor (y = 0) or mirror: gives photo() materials with `refl` something to show. */
  mirror(normal = UP, point = new THREE.Vector3()) { this.mir = new Mirror(this.game, this.scene, normal, point); return this.mir; }

  /**
   * A photo on a surface. scale: metres per picture (number or [across, up]); local: use the mesh's own uv instead.
   * normal/bump, rough, metal, color, tone (contrast); grime 0..1; paint {y, color}: a flaking painted band;
   * refl 0..1: how much it mirrors; pools: puddles; lines: x of worn yellow floor lines.
   */
  photo(name, o = {}) {
    const { scale = 3, local = false, normal = null, bump = 1, rough = 0.85, metal = 0, color = 0xffffff, tone = 1.2, grime = 0.5, paint = null, refl = 0, pools = false, lines = 0, ao = 1, emissive = 0, env = 1, side = THREE.FrontSide, gloss = 0 } = o;
    const m = new THREE.MeshStandardMaterial({ map: hdMap(name), roughness: rough, metalness: metal, color, envMapIntensity: env, side });
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale], f = (n) => Number(n).toFixed(4), R = refl > 0 && this.mir;
    const pc = paint && new THREE.Color(paint.color);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u, { uBump: { value: normal ? hdMap(normal) : null } }, R ? { uRefl: R.uRefl, uReflM: R.uReflM, uOn: R.uOn } : {});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN; varying vec4 vR; uniform mat4 uReflM;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 mw = modelMatrix;
        #ifdef USE_INSTANCING
          mw = modelMatrix * instanceMatrix;
        #endif
        vW = (mw * vec4(position, 1.0)).xyz; vWN = normalize(mat3(mw) * normal); ${R ? 'vR = uReflM * vec4(vW, 1.0);' : 'vR = vec4(0.0);'}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW, vWN; varying vec4 vR; uniform vec4 uRoom; uniform float uH, uDisco, uSpin; uniform vec2 uCut; uniform vec3 uBall;
        uniform sampler2D uBump${R ? ', uRefl; uniform float uOn' : ''};
        ${NOISE}
        vec2 gUv; float gRough, gPool, gAO; vec2 gB;`)
        .replace('#include <map_fragment>', `
        vec3 an = abs(vWN);
        gUv = ${local ? `vMapUv * vec2(${f(sx)}, ${f(sy)})` : `an.y > 0.6 ? vW.xz / ${f(sx)} : an.x > an.z ? vec2(vW.z / ${f(sx)}, vW.y / ${f(sy)}) : vec2(vW.x / ${f(sx)}, vW.y / ${f(sy)})`};
        vec3 alb = pow(texture2D(map, gUv).rgb, vec3(${f(tone)})) * ${f(1 + (tone - 1) * 0.6)};
        gRough = ${f(rough)}; gPool = 0.0;
        vec2 wq = an.y > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y);
        float big = fbm(wq / 5.0 + 3.0), mid = fbm(wq / 1.4 + 20.0);
        ${paint ? `
        float edge = vW.y - ${f(paint.y)} + (vn(vec2(wq.x * 1.7, 4.0)) - 0.5) * 0.015;
        float chip = smoothstep(0.56, 0.62, fbm(wq * vec2(1.5, 1.9) + 60.0) + 0.10 * smoothstep(0.35, 0.0, vW.y));
        float pk = (1.0 - smoothstep(-0.006, 0.006, edge)) * (1.0 - chip);
        float lum = dot(alb, vec3(0.33));
        alb = mix(alb, vec3(${f(pc.r)}, ${f(pc.g)}, ${f(pc.b)}) * (0.6 + 1.5 * lum), pk * 0.93);
        alb = mix(alb, vec3(0.75, 0.72, 0.62) * 0.6, (1.0 - smoothstep(0.03, 0.036, abs(edge - 0.05))) * (1.0 - chip) * 0.8);
        gRough = mix(gRough, 0.45, pk);` : ''}
        ${lines ? `
        float ln = (1.0 - smoothstep(0.07, 0.07 + fwidth(vW.x), abs(abs(vW.x) - ${f(lines)}))) * smoothstep(0.62, 0.45, fbm(vW.xz * 2.3 + 9.0));
        alb = mix(alb, vec3(0.62, 0.40, 0.03), ln * 0.85);` : ''}
        ${grime ? `alb *= 1.0 - ${f(grime)} * (0.75 * smoothstep(0.42, 0.78, big) + 0.35 * smoothstep(0.45, 0.8, mid));` : ''}
        // light doesn't reach into corners
        float dz = min(min(vW.z - uRoom.z, uRoom.w - vW.z), min(abs(vW.z - uCut.x), abs(vW.z - uCut.y)) - 0.25), dx = min(vW.x - uRoom.x, uRoom.y - vW.x);
        gAO = 1.0;
        if (an.y < 0.6) gAO *= (1.0 - 0.5 * exp(-max(vW.y, 0.0) / 0.35)) * (1.0 - 0.35 * exp(-max(uH - vW.y, 0.0) / 0.7)); else gAO *= (1.0 - 0.45 * exp(-max(dz, 0.0) / 0.5)) * (1.0 - 0.45 * exp(-max(dx, 0.0) / 0.5));
        if (an.x > 0.6) gAO *= 1.0 - 0.35 * exp(-max(dz, 0.0) / 0.5); if (an.z > 0.6) gAO *= 1.0 - 0.35 * exp(-max(dx, 0.0) / 0.5);
        gAO = mix(1.0, gAO, ${f(ao)}); alb *= gAO;
        ${pools ? 'float pn = fbm(vW.xz / 4.6 + 31.0); gPool = smoothstep(0.55, 0.64, pn); float damp0 = smoothstep(0.42, 0.6, pn); alb *= mix(1.0, 0.42, max(gPool, damp0 * 0.6)); gRough = mix(gRough, 0.12, max(gPool, damp0 * 0.5));' : ''}
        diffuseColor.rgb *= alb;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(gRough + (mid - 0.5) * ${f(gloss ? 0.15 : 0.25)}, 0.05, 1.0);`)
        .replace('#include <normal_fragment_maps>', normal ? `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(gUv), st1 = dFdy(gUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), Tn = q1p * st0.x + q0p * st1.x, Bn = q1p * st0.y + q0p * st1.y;
          float dt = max(dot(Tn, Tn), dot(Bn, Bn)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
          gB = (texture2D(uBump, gUv).xy * 2.0 - 1.0) * ${f(bump)} * (1.0 - 0.9 * gPool);
          normal = normalize(normal + (Tn * gB.x + Bn * gB.y) * sc);
        }` : 'gB = vec2(0.0);')
        .replace('#include <emissivemap_fragment>', `
        ${emissive ? `totalEmissiveRadiance += diffuseColor.rgb * ${f(emissive)};` : ''}
        if (uDisco > 0.001 && vW.z > uCut.y) {
          // spots thrown by the mirror ball
          vec3 bd = vW - uBall; float br = length(bd); bd /= br;
          float az = atan(bd.x, bd.z) * 3.8197 + uSpin * 3.8197, el = asin(bd.y) * 7.0; vec2 cell = vec2(floor(az), floor(el)), fp = vec2(fract(az), fract(el)) - 0.5;
          float hh = h21(vec2(mod(cell.x, 24.0), cell.y) + 3.0), sp = 1.0 - smoothstep(0.16, 0.30, length(fp * vec2(max(cos(el / 7.0), 0.3), 1.0)));
          vec3 sc3 = hh < 0.33 ? vec3(1.0, 0.18, 0.55) : hh < 0.66 ? vec3(0.18, 0.85, 1.0) : vec3(1.0, 0.78, 0.25);
          totalEmissiveRadiance += (diffuseColor.rgb + 0.03) * sc3 * sp * step(0.25, hh) * uDisco * max(dot(-bd, normalize(vWN)), 0.0) * 90.0 / (br * br + 12.0);
        }`)
        .replace('#include <opaque_fragment>', `${R ? `
        if (uOn > 0.5) {
          float nv = clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), rgh = mix(${f(rough)}, 0.02, gPool);
          vec2 uvR = vR.xy / vR.w + gB * 0.025 / (1.0 + vR.w * 0.05);
          float lod = clamp(rgh * 5.5, 0.0, 4.5);
          vec3 rc = vec3(0.0);
          for (int i = 0; i < 5; i++) { float k = float(i) - 2.0; rc += min(textureLod(uRefl, uvR + vec2(0.0, k * 0.0045 * (0.4 + lod)), lod).rgb, vec3(5.0)); }
          float fr = (0.05 + 0.95 * pow(1.0 - nv, 4.0)) * mix(${f(refl)}, 1.0, gPool);
          outgoingLight = mix(outgoingLight, rc * 0.2, clamp(fr, 0.0, 0.88));
        }` : ''}
        #include <opaque_fragment>`);
    };
    const key = JSON.stringify([name, scale, local, !!normal, bump, rough, tone, grime, paint, R ? refl : 0, pools, lines, ao, emissive, gloss]);
    m.customProgramCacheKey = () => 'photo' + key;
    return m;
  }
  /** A real mirror: silvered glass showing the room (needs mirror() on its plane). */
  glass(tint = 0xd8e8f0) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uRefl: this.mir.uRefl, uReflM: this.mir.uReflM, uOn: this.mir.uOn, tint: { value: new THREE.Color(tint) } },
      vertexShader: 'varying vec4 vR; varying vec2 u; uniform mat4 uReflM; void main() { u = uv; vec4 w = modelMatrix * vec4(position, 1.0); vR = uReflM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform sampler2D uRefl; uniform float uOn; uniform vec3 tint; varying vec4 vR; varying vec2 u; void main() { vec3 c = uOn > 0.5 ? texture2D(uRefl, vR.xy / vR.w).rgb : vec3(0.10, 0.11, 0.14); gl_FragColor = vec4(c * tint * 0.88 + 0.008, 1.0); }',
    });
    return m;
  }

  /**
   * Mirrors along a side wall: a picture of the empty room taken once from `at`, lined up with the room's walls, so it
   * costs nothing per frame. Call snap() when the room is finished.
   */
  still(at, z0, z1) {
    const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    const m = new THREE.ShaderMaterial({
      uniforms: { cube: { value: rt.texture }, at: { value: at.clone() }, lo: { value: new THREE.Vector3(this.u.uRoom.value.x, 0, z0) }, hi: { value: new THREE.Vector3(this.u.uRoom.value.y, this.h, z1) } },
      vertexShader: 'varying vec3 w, n; void main() { vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; n = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `uniform samplerCube cube; uniform vec3 at, lo, hi; varying vec3 w, n;
        void main() { vec3 r = reflect(normalize(w - cameraPosition), normalize(n)); r += vec3(equal(r, vec3(0.0))) * 1e-5;
          vec3 k = max((hi - w) / r, (lo - w) / r); vec3 d = w + r * min(min(k.x, k.y), k.z) - at;
          gl_FragColor = vec4(min(textureCube(cube, d).rgb, vec3(4.0)) * vec3(0.74, 0.80, 0.84) + 0.006, 1.0); }`,
    });
    (this.stills ||= []).push({ rt, m, at });
    return m;
  }
  snap() {
    const r = this.game.renderer, was = r.getRenderTarget();
    for (const { rt, m, at } of this.stills || []) { const c = new THREE.CubeCamera(0.1, 120, rt); c.position.copy(at); m.visible = false; c.update(r, this.scene); m.visible = true; }
    r.setRenderTarget(was);
  }

  add(m, x = 0, y = 0, z = 0, ry = 0) { m.position.set(x, y, z); m.rotation.y = ry; this.scene.add(m); return m; }
  floor(x0, x1, z0, z1, mat, y = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), mat); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); this.scene.add(m); return m; }
  wall(w, h, x, z, ry, mat, y = 0) { return this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), x, y + h / 2, z, ry); }
  mesh(batch, mat) { const m = new THREE.Mesh(batch.geo(), mat); m.userData.shCast = false; m.receiveShadow = true; this.scene.add(m); return m; }
  instances(geo, mat, list, cast = true) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.userData.shCast = cast; m.castShadow = cast; m.receiveShadow = true; this.scene.add(m); return m; }

  /** Cones of light hanging in the dusty air. list: [x, y, z]; r0/r1 radii, len height. */
  shafts(list, { r0 = 0.45, r1 = 3.2, len = 6, color = 0xffc070, power = 0.12 }) {
    const g = new THREE.CylinderGeometry(r0, r1, len, 24, 1, true).translate(0, -len / 2, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: { col: { value: new THREE.Color(color).multiplyScalar(power) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float h; varying vec3 n, p; void main() { h = uv.y; vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.0); n = normalMatrix * mat3(instanceMatrix) * normal; p = q.xyz; gl_Position = projectionMatrix * q; }',
      fragmentShader: 'uniform vec3 col; varying float h; varying vec3 n, p; void main() { float e = abs(dot(normalize(n), normalize(p))); gl_FragColor = vec4(col * e * e * h * h * smoothstep(0.6, 4.0, length(p)), 1.0); }',
    });
    const o = this.instances(g, m, list.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z)), false);
    o.renderOrder = 3; o.receiveShadow = false; if (this.mir) this.mir.hidden.push(o);
    return o;
  }
  glows(list, color, size, power = 1) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
    const m = new THREE.PointsMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(power), size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const p = new THREE.Points(g, m); p.renderOrder = 4; this.scene.add(p); if (this.mir) this.mir.hidden.push(p); return p;
  }

  /** Sort everything built so far into the rooms between the inner walls, so closed-off rooms can be skipped. */
  bucket(doors) {
    this.doors = doors; this.zones = [[], [], []];
    const [a, b] = this.cuts, box = new THREE.Box3();
    this.scene.updateMatrixWorld(true);
    for (const o of this.scene.children) {
      if (o.isLight || o === this.scene.environment) continue;
      box.setFromObject(o);
      const i = box.max.z <= a - 0.3 ? 0 : box.min.z >= a + 0.3 && box.max.z <= b - 0.3 ? 1 : box.min.z >= b + 0.3 ? 2 : -1;
      if (i >= 0) this.zones[i].push(o);
    }
  }
  /** Before drawing a view: hide rooms the camera can't see into, then draw the reflection. actors: [{x, z, rig}] */
  begin(cam, actors = [], reflect = true) {
    this.end();
    if (this.zones) {
      const [a, b] = this.cuts, z = cam.position.z, at = (q) => (q < a ? 0 : q < b ? 1 : 2), me = at(z), open = [this.doors[0].open, this.doors[1].open];
      const see = (i) => { for (let k = Math.min(i, me); k < Math.max(i, me); k++) if (!open[k]) return false; return true; };
      const hide = (o) => { if (o.visible) { o.visible = false; this.off.push(o); } };
      this.zones.forEach((L, i) => { if (!see(i)) L.forEach(hide); });
      for (const c of actors) if (!see(at(c.z))) hide(c.rig.root);
    }
    if (this.mir) { if (reflect) this.mir.render(cam); else this.mir.uOn.value = 0; }
  }
  end() { for (const o of this.off || []) o.visible = true; this.off = []; }
  dispose() { this.mir?.dispose(); this.stills?.forEach((s) => s.rt.dispose()); this.envRT?.dispose(); this.scene.environment = null; }
}
