// What the game remembers between visits (this browser only).
const KEY = 'shrinkExplorer1';
const NEW = { zones: ['outside', 'mouth'], finds: [], best: 0, medal: 0, trips: 0, germs: 0, meals: 0, paint: 0, sound: 1, music: 1, voice: 0, sens: 1, inv: false };
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { ...structuredClone(NEW), ...s };
let t = 0;
export const save = () => { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, 200); };
export const wipe = () => { clearTimeout(t); try { localStorage.removeItem(KEY); } catch {} location.reload(); };
