// Offline support. Network first (so you always get the newest version when online),
// falling back to the cached copy when there's no connection.
const CACHE = 'hammer-delgado-v14';
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'vendor/three.module.min.js',
  'vendor/addons/postprocessing/EffectComposer.js', 'vendor/addons/postprocessing/Pass.js', 'vendor/addons/postprocessing/ShaderPass.js',
  'vendor/addons/postprocessing/MaskPass.js', 'vendor/addons/postprocessing/UnrealBloomPass.js',
  'vendor/addons/shaders/CopyShader.js', 'vendor/addons/shaders/LuminosityHighPassShader.js',
  'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/BufferGeometryUtils.js',
  'assets/heads/hammer.glb', 'assets/heads/delgado.glb', 'assets/heads/captain.glb', 'assets/heads/duke.glb', 'assets/heads/vigor.glb', 'assets/heads/candi.glb',
  'assets/figures/hammer.glb', 'assets/figures/delgado.glb', 'assets/figures/hammerGym.glb', 'assets/figures/delgadoGym.glb',
  'assets/figures/captain.glb', 'assets/figures/duke.glb', 'assets/figures/vigor.glb', 'assets/figures/candi.glb',
  'assets/figures/goonLeather.glb', 'assets/figures/goonBomber.glb', 'assets/figures/goonDisco.glb', 'assets/figures/goonBlue.glb', 'assets/figures/goonZebra.glb', 'assets/figures/goonGreen.glb',
  'assets/figures/dancerPurple.glb', 'assets/figures/dancerCoral.glb', 'assets/figures/dancerYellow.glb', 'assets/figures/worker.glb',
  'assets/chase/brougham.glb', 'assets/chase/duke.glb', 'assets/chase/wagon.glb', 'assets/chase/concrete.jpg', 'assets/chase/concrete_n.jpg', 'assets/chase/tower.jpg', 'assets/chase/brick.jpg', 'assets/chase/ware.jpg',
  'assets/chase/sky.jpg', 'assets/chase/box.jpg', 'assets/chase/drum.jpg', 'assets/chase/planks.jpg', 'assets/chase/frond.webp', 'assets/chase/graffiti.webp',
  'assets/hd/asphalt.jpg', 'assets/hd/asphalt_n.jpg', 'assets/hd/beachsky.jpg', 'assets/hd/bench.glb', 'assets/hd/bike.glb', 'assets/hd/blinds.jpg',
  'assets/hd/board.jpg', 'assets/hd/boombox.glb', 'assets/hd/boulevard.jpg', 'assets/hd/boulevard_e.jpg', 'assets/hd/cabinet.glb', 'assets/hd/carpet.jpg',
  'assets/hd/ceiling.jpg', 'assets/hd/ceiling_n.jpg', 'assets/hd/chair.glb', 'assets/hd/cooler.glb', 'assets/hd/couch.glb', 'assets/hd/crate.jpg',
  'assets/hd/crate_n.jpg', 'assets/hd/desk.glb', 'assets/hd/djbooth.glb', 'assets/hd/door.jpg', 'assets/hd/dumbbells.glb', 'assets/hd/fern.glb',
  'assets/hd/forklift.glb', 'assets/hd/gymwall.jpg', 'assets/hd/hotdog.glb', 'assets/hd/hottub.glb', 'assets/hd/jeansrack.glb', 'assets/hd/lamp.glb',
  'assets/hd/lifeguard.glb', 'assets/hd/maple.jpg', 'assets/hd/oldbrick.jpg', 'assets/hd/oldbrick_n.jpg', 'assets/hd/panel.jpg', 'assets/hd/phone.glb',
  'assets/hd/posters.jpg', 'assets/hd/proteintub.glb', 'assets/hd/reception.glb', 'assets/hd/rollup.jpg', 'assets/hd/sand.jpg', 'assets/hd/sand_n.jpg',
  'assets/hd/shelf.jpg', 'assets/hd/shops.jpg', 'assets/hd/shops_e.jpg', 'assets/hd/speaker.glb', 'assets/hd/squatrack.glb', 'assets/hd/station.jpg',
  'assets/hd/station_e.jpg', 'assets/hd/sunset.jpg', 'assets/hd/surfboards.glb', 'assets/hd/terrazzo.jpg', 'assets/hd/treadmill.glb', 'assets/hd/umbrella.glb',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/bungee-latin-400-normal.woff2', 'fonts/courier-prime-latin-700-normal.woff2',
  'fonts/rubik-latin-500-normal.woff2', 'fonts/rubik-latin-700-normal.woff2', 'fonts/rubik-latin-900-normal.woff2',
  'src/main.js', 'src/input.js', 'src/audio.js', 'src/ui.js', 'src/touch.js', 'src/stats.js', 'src/scene.js',
  'src/util.js', 'src/textures.js', 'src/models.js', 'src/env.js', 'src/fx.js', 'src/save.js', 'src/nozoom.js', 'src/episodes.js', 'src/gfx.js', 'src/quality.js', 'src/heads.js', 'src/figures.js', 'src/chaseassets.js', 'src/hdassets.js', 'src/boardwalk.js', 'src/hdroom.js', 'src/hdwarehouse.js', 'src/hdgym.js', 'src/hdstudio.js', 'src/hdstreet.js', 'src/hdlook.js', 'src/hdcars.js', 'src/hdprops.js', 'src/batch.js', 'src/river.js',
  'src/scenes/title.js', 'src/scenes/credits.js', 'src/scenes/office.js', 'src/scenes/chase.js',
  'src/scenes/warehouse.js', 'src/scenes/ending.js', 'src/scenes/aerobics.js', 'src/scenes/gym.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
      ]);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      if (req.mode === 'navigate') return cache.match('index.html');
      throw err;
    }
  })());
});
