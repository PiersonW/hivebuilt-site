// What the game remembers between visits (this browser only).
const KEY = 'jitterbug1', NEW = { venue: 'barn', bug: 'ladybug', crowd: 0, view: 0, sound: 1, music: 1, sens: 1, inv: 0, marks: 1, calm: 0, stars: {}, best: {}, seen: 0, name: '' };
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { ...structuredClone(NEW), ...s };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
export const wipe = () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); };
