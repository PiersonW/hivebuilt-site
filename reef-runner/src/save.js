// What the game remembers between visits (this browser only).
const KEY = 'reefRunner1', NEW = { coins: 0, best: {}, medals: {}, ghosts: {}, places: [], chests: [], idols: [], log: [], name: '', up: { tank: 0, bat: 0, motor: 0, gun: 0, bag: 0, calm: 0, deep: 0 }, suit: 0, paint: 0, lady: false, skin: 1, surf: 0, air: 0, fish: 0, sound: 1, music: 1, sens: 1, inv: false, seen: {} };
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
export const S = { ...structuredClone(NEW), ...s, up: { ...NEW.up, ...(s.up || {}) } };
let t = 0; export const save = () => { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, 250); };
export const wipe = () => { clearTimeout(t); try { localStorage.removeItem(KEY); } catch {} location.reload(); };
