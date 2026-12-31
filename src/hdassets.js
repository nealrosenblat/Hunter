// Photo textures and 3D props for every HD scene after the river chase (made with Runway: image model for textures and
// skies, Tripo for the props; the props are resized to real metres, stand on y = 0 and face +z).
// Loaded once at start-up. If anything is missing, hdReady() is false and the scenes keep their classic look.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HD_ASSETS } from './quality.js';
import { chaseAssetsReady, chaseMap, releaseChaseMaps } from './chaseassets.js';
import { lampLit } from './hdlook.js';

const PROPS = ['hotdog', 'lifeguard', 'umbrella', 'surfboards', 'forklift', 'djbooth', 'speaker', 'couch', 'jeansrack', 'treadmill', 'bike', 'squatrack', 'bench', 'dumbbells', 'fern', 'reception', 'hottub', 'proteintub', 'boombox', 'desk', 'cabinet', 'chair', 'phone', 'lamp', 'cooler'];
const COLOR = ['beachsky', 'sunset', 'shops', 'shops_e', 'boulevard', 'boulevard_e', 'station', 'station_e', 'sand', 'oldbrick', 'asphalt', 'carpet', 'maple', 'terrazzo', 'ceiling', 'gymwall', 'panel', 'rollup', 'crate', 'door', 'shelf', 'board', 'blinds', 'posters'];
const DATA = ['sand_n', 'oldbrick_n', 'asphalt_n', 'ceiling_n', 'crate_n'];
const CLAMP = new Set(['beachsky', 'sunset', 'board', 'blinds', 'door']);
const maps = {}, props = {};
let ok = false;

const url = (f) => ((typeof window !== 'undefined' && window.__HD_SET) || {})[f] || `assets/hd/${f}`;

export function loadHdAssets(maxAniso = 4) {
  if (!HD_ASSETS) return Promise.resolve();
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const jobs = PROPS.map((n) => gl.loadAsync(url(`${n}.glb`)).then((g) => {
    // one mesh per prop (or one per piece, for props that break apart); its size is baked into the node's scale
    g.scene.traverse((o) => { if (o.isMesh) { o.geometry.userData.keep = true; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (o.material[k]) { o.material[k].userData.keep = true; o.material[k].anisotropy = 2; } } });
    props[n] = g.scene;
  }));
  for (const [set, srgb] of [[COLOR, true], [DATA, false]]) {
    for (const n of set) {
      jobs.push(tl.loadAsync(url(`${n}.jpg`)).then((t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = CLAMP.has(n) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.anisotropy = Math.min(8, maxAniso);
        maps[n] = t;   // not marked keep: each scene frees the graphics memory of what it used when it ends
      }));
    }
  }
  return Promise.all(jobs).then(() => { ok = true; }, (e) => { console.warn('HD scene assets failed to load, using the classic scenes:', e && e.message); });
}
/** True when every HD picture and model is in memory, including the river's (some are shared). */
export const hdReady = () => ok && chaseAssetsReady();
export const hdMap = (n) => maps[n] || chaseMap(n);

/** Free the graphics memory of every scene picture (they stay loaded and are uploaded again when next used). */
export function releaseHdMaps() { for (const t of Object.values(maps)) t.dispose(); releaseChaseMaps(); }

const mats = new Map();
/** A copy of a prop as a group. lamp: light it with the street lamps (outdoor chase). opts go on the material. */
export function hdProp(name, { lamp = false, key = '', ...opts } = {}) {
  const g = props[name].clone(true), k = name + (lamp ? '|lamp' : '') + key;
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!mats.has(k)) { const m = o.material.clone(); Object.assign(m, opts); if (lamp) lampLit(m); m.userData.keep = true; mats.set(k, m); }
    o.material = mats.get(k); o.castShadow = true;
  });
  return g;
}
