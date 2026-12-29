// What the game remembers between visits (this browser only).
const KEY = 'popglow1'; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { sound: 1, done: {}, gold: 0, out: 0, ...s };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
