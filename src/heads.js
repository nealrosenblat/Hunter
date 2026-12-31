// AI-sculpted heads for the two heroes (HD only). Generated with Runway (image -> Tripo 3D), optimised to ~0.8 MB
// each by tools in the repo history, and mounted on the code-built animated bodies in models.js. If anything fails
// to load, the rigs keep their code-built heads.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HD_ASSETS } from './quality.js';

const NAMES = ['hammer', 'delgado', 'captain', 'duke', 'vigor', 'candi'];
const URLS = Object.fromEntries(NAMES.map((n) => [n, `assets/heads/${n}.glb`]));
const loaded = {};

/** Load every head; resolves even on failure (missing heads just fall back). */
export function loadHeads() {
  if (!HD_ASSETS) return Promise.resolve();
  const loader = new GLTFLoader();
  const inline = (typeof window !== 'undefined' && window.__HD_HEADS) || {};
  return Promise.all(Object.entries(URLS).map(([name, url]) => new Promise((resolve) => {
    loader.load(inline[name] || url, (gltf) => {
      try { loaded[name] = prepare(gltf.scene); } catch (e) { console.warn('head', name, e); }
      resolve();
    }, undefined, (e) => { console.warn('head failed to load:', name, e && e.message); resolve(); });
  })));
}

/** One mesh with a lit-like-everything-else material, centred with the neck's base at y = 0 and 1 unit tall. */
function prepare(root) {
  let mesh = null;
  root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error('no mesh');
  const geo = mesh.geometry.clone();
  root.updateMatrixWorld(true);
  geo.applyMatrix4(mesh.matrixWorld);
  geo.rotateY(-Math.PI / 2);   // Tripo exports the face looking down +x; the game's characters face +z
  geo.computeBoundingBox();
  const b = geo.boundingBox, h = b.max.y - b.min.y;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(1 / h, 1 / h, 1 / h);
  geo.computeBoundingSphere();
  const src = mesh.material;
  const mat = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null });
  if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
  if (mat.map) mat.map.anisotropy = 4;
  geo.userData.keep = true; mat.userData.keep = true;
  for (const t of [mat.map, mat.normalMap]) if (t) t.userData.keep = true;
  return { geo, mat };
}

/** A new mesh for the named head, or null if it isn't available. */
export function headMesh(name) {
  const h = loaded[name];
  if (!h) return null;
  const m = new THREE.Mesh(h.geo, h.mat);
  m.userData.keep = true;
  return m;
}
