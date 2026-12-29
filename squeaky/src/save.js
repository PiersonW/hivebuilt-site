// What the game remembers between visits (this browser only).
const KEY = 'squeaky1'; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { sound: 1, window: {}, rug: {}, sand: {}, fidget: {}, ...s };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
