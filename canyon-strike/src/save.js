// What the game remembers between visits (this browser only).
const KEY = 'canyonStrike1', NEW = { best: {}, ghost: {}, medal: {}, route: 'redrock', diff: 1, paint: 0, sound: 1, music: 1, voice: 1, sens: 1, inv: false, real: false, blur: 1, ghosts: 1, view: 0, runs: 0 };
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { ...structuredClone(NEW), ...s };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
export const wipe = () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); };
