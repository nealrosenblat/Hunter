// Shared lighting for the HD river chase: the street lamps light everything (road, cars, props) without using real
// lights, which would be too slow on a phone. The road and banks work the lamps out from their position along the
// track, which is as cheap as a baked light map; moving things use the six lamps nearest the player.
import * as THREE from 'three';

export const LAMP = { period: 80, off: { '-1': 30, 1: 70 }, d: 20.4, y: 13.0, color: new THREE.Color(1.0, 0.56, 0.22) };
export const lampUniforms = { uLP: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -999, 0)) }, uLC: { value: LAMP.color.clone().multiplyScalar(420) } };

/** Light a standard material with the nearest street lamps. `extra(shader)` can add more. */
export function lampLit(mat, extra = null, key = '') {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lampUniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLP[6];\nuniform vec3 uLC;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      for (int i = 0; i < 6; i++) {
        vec3 lv = (viewMatrix * vec4(uLP[i], 1.0)).xyz + vViewPosition;
        float r2 = dot(lv, lv);
        if (r2 > 2500.0) continue;
        IncidentLight lamp;
        lamp.direction = lv / sqrt(r2);
        lamp.color = uLC / (r2 + 20.0);
        lamp.visible = true;
        RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }`);
    if (extra) extra(sh);
  };
  mat.customProgramCacheKey = () => 'lampLit' + key;
  return mat;
}

const cache = new Map();
/** Cached, lamp-lit standard material. */
export function S(color, rough = 0.7, metal = 0, extra = {}) {
  const key = [color, rough, metal, JSON.stringify(extra, (k, v) => (v && v.isTexture ? v.uuid : v))].join('|');
  if (!cache.has(key)) {
    const m = lampLit(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
    m.userData.keep = true;
    cache.set(key, m);
  }
  return cache.get(key);
}

let glowT = null;
/** Soft round glow used for lamp halos, headlights and light pools. */
export function glowTex() {
  if (glowT) return glowT;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.08, 0.72], [0.2, 0.32], [0.45, 0.09], [0.75, 0.018], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glowT = new THREE.CanvasTexture(c); glowT.userData.keep = true;
  return glowT;
}
export function glowSprite(color, size, power = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  m.color.multiplyScalar(power);
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.renderOrder = 4;
  return s;
}
/** Pool of light on the road (follows the car it is attached to). */
export function lightPool(color, w, l, power = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  m.material.color.multiplyScalar(power);
  m.position.y = 0.06; m.renderOrder = 2;
  m.userData.noShadow = true;
  return m;
}
