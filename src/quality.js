// Graphics mode chosen at start-up: 'hd' (default) or 'retro' (the original 240-line N64 look).
// Textures and geometry are built for this mode; switching in the menu takes full effect after a reload.
const KEY = 'hammer-delgado-gfx';
let saved = 'hd';
try { if (localStorage.getItem(KEY) === 'retro') saved = 'retro'; } catch (_) { /* storage unavailable */ }
export const START_MODE = saved;
/** True when textures should be drawn at high resolution and round shapes get more segments. */
export const HD_ASSETS = saved === 'hd';
export function saveMode(m) { try { localStorage.setItem(KEY, m); } catch (_) { /* storage unavailable */ } }
