// Bundles the game into a single self-contained HTML file: dist/hammer-and-delgado.html
// Usage: npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
// inline the bundled fonts so the single file needs nothing else
const css = readFileSync('style.css', 'utf8').replace(/url\('(fonts\/[^']+\.woff2)'\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(f).toString('base64')})`);
// the heroes' sculpted heads ride along inside the file as data URIs (src/heads.js picks them up)
const heads = Object.fromEntries(['hammer', 'delgado', 'captain', 'duke', 'vigor', 'candi']
  .filter((n) => existsSync(`assets/heads/${n}.glb`))
  .map((n) => [n, `data:model/gltf-binary;base64,${readFileSync(`assets/heads/${n}.glb`).toString('base64')}`]));
const figs = Object.fromEntries(readdirSync('assets/figures').filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4))
  .map((n) => [n, `data:model/gltf-binary;base64,${readFileSync(`assets/figures/${n}.glb`).toString('base64')}`]));
// the HD scenes: cars, props and textures
const MIME = { glb: 'model/gltf-binary', jpg: 'image/jpeg', webp: 'image/webp' };
const chaseFiles = readdirSync('assets/chase').filter((f) => MIME[f.split('.').pop()]);
const inline = (dir, files) => Object.fromEntries(files.map((f) => [f, `data:${MIME[f.split('.').pop()]};base64,${readFileSync(`${dir}/${f}`).toString('base64')}`]));
const setFiles = readdirSync('assets/hd').filter((f) => MIME[f.split('.').pop()]);
const chase = inline('assets/chase', chaseFiles), set = inline('assets/hd', setFiles);
const headsScript = `<script>window.__HD_HEADS=${JSON.stringify(heads)};window.__HD_FIGS=${JSON.stringify(figs)};window.__HD_CHASE=${JSON.stringify(chase)};window.__HD_SET=${JSON.stringify(set)};</script>\n`;
const html = readFileSync('index.html', 'utf8')
  .replace(/<link rel="stylesheet" href="style.css">/, () => `<style>\n${css}\n</style>`)
  .replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\n?/g, '')
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  .replace(/<script type="module" src="src\/main.js"><\/script>/, () => `${headsScript}<script type="module">\n${js}\n</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/hammer-and-delgado.html', html);
console.log(`dist/hammer-and-delgado.html  ${(html.length / 1024).toFixed(0)} KB`);

// Same game as a page fragment (no doctype/html/head/body) for hosts that supply their own skeleton.
const fragment = html
  .replace(/<!doctype html>\s*/i, '')
  .replace(/<\/?html[^>]*>\s*/gi, '')
  .replace(/<\/?head>\s*/gi, '')
  .replace(/<\/?body>\s*/gi, '')
  .replace(/<meta charset="utf-8">\s*/i, '')
  .replace(/<meta name="viewport"[^>]*>\s*/i, '');
writeFileSync('dist/fragment.html', fragment);
console.log(`dist/fragment.html  ${(fragment.length / 1024).toFixed(0)} KB`);

// The iPhone/iPad app (Capacitor) ships the page as www/index.html with the 3D characters as separate files
// beside it (loading a 20 MB page with the models inlined would slow the app's start-up).
mkdirSync('www', { recursive: true });
writeFileSync('www/index.html', html.replace(headsScript, ''));
for (const dir of ['assets/heads', 'assets/figures']) {
  mkdirSync(`www/${dir}`, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith('.glb')) copyFileSync(`${dir}/${f}`, `www/${dir}/${f}`);
}
mkdirSync('www/assets/chase', { recursive: true });
for (const f of chaseFiles) copyFileSync(`assets/chase/${f}`, `www/assets/chase/${f}`);
mkdirSync('www/assets/hd', { recursive: true });
for (const f of setFiles) copyFileSync(`assets/hd/${f}`, `www/assets/hd/${f}`);
console.log(`www/  (app build: index.html + ${readdirSync('www/assets/heads').length + readdirSync('www/assets/figures').length} character models)`);
