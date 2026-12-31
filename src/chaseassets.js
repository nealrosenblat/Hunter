// Models and textures for the HD river chase (made with Runway: image model for textures, image -> Tripo 3D for the
// cars; the cars were then cut into parts so doors, hood, bumpers and hubcaps can still fall off).
// Loaded once at start-up. If anything is missing, ready() is false and the chase keeps its classic look.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HD_ASSETS } from './quality.js';

const CARS = ['brougham', 'duke', 'wagon'];
const COLOR = { concrete: 'jpg', tower: 'jpg', brick: 'jpg', ware: 'jpg', sky: 'jpg', box: 'jpg', drum: 'jpg', planks: 'jpg', frond: 'webp', graffiti: 'webp' };
const DATA = { concrete_n: 'jpg' };
const cars = {}, maps = {};
let ok = false;

const url = (f) => ((typeof window !== 'undefined' && window.__HD_CHASE) || {})[f] || `assets/chase/${f}`;

export function loadChaseAssets(maxAniso = 4) {
  if (!HD_ASSETS) return Promise.resolve();
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const jobs = CARS.map((n) => gl.loadAsync(url(`${n}.glb`)).then((g) => { cars[n] = g.scene; }));
  for (const [set, srgb] of [[COLOR, true], [DATA, false]]) {
    for (const [n, ext] of Object.entries(set)) {
      jobs.push(tl.loadAsync(url(`${n}.${ext}`)).then((t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = n === 'sky' || n === 'graffiti' || n === 'frond' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.anisotropy = Math.min(8, maxAniso);
        t.userData.keep = true;
        maps[n] = t;
      }));
    }
  }
  return Promise.all(jobs).then(() => { ok = true; }, (e) => { console.warn('HD chase assets failed to load, using the classic chase:', e && e.message); });
}
export const chaseAssetsReady = () => ok;
export const chaseMap = (n) => maps[n];
export const releaseChaseMaps = () => { for (const t of Object.values(maps)) t.dispose(); };
export const carModel = (n) => cars[n];
