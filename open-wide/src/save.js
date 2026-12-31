// What the game remembers between visits (this browser only): each patient's fillings, pulled teeth and next visit.
const KEY = 'openwide1'; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { sound: 1, p: {}, ...s };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
