// What the game remembers, on this device only. Nothing is sent anywhere.
const KEY = 'sumstorm1';
let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* start fresh */ }
export const S = { kids: [], sound: 1, music: 1, last: null, ...s };
for (const k of S.kids) k.gear = { ship: 0, ...k.gear }; // pilots from before there were more ships
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ } };

const NEW = { name: '', pilot: 'fox', pin: null, levels: {}, bolts: 0, own: {}, gear: { ship: 0, wings: 0, blaster: 0, trail: 0, paint: 0 }, speed: 1, read: 0, facts: {}, days: {} };
export const newKid = (o) => ({ ...structuredClone(NEW), id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), ...o });
export const addKid = (o) => { const k = newKid(o); S.kids.push(k); save(); return k; };
export const dropKid = (k) => { S.kids = S.kids.filter((x) => x !== k); save(); };

const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const today = (kid) => (kid.days[day()] ||= { n: 0, right: 0, help: 0, plays: 0 });

// One first try at a problem. ms is null when Help was open or the clouds were waiting, so the times stay honest.
export function logTry(kid, key, right, ms) {
  const d = today(kid), f = (kid.facts[key] ||= { n: 0, miss: 0, t: [] });
  d.n++; f.n++;
  if (right) { d.right++; f.miss = Math.max(0, f.miss - 1); } else f.miss = Math.min(4, f.miss + 2);
  if (right && ms && ms < 60000) { f.t.push(Math.round(ms)); if (f.t.length > 9) f.t.splice(3, 1); } // keeps the first 3 and the last 6
}

// For grown-ups: is this kid faster now than at first, on the very same problems?
export function progress(kid) {
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, first = [], now = [];
  for (const f of Object.values(kid.facts)) if (f.t.length >= 4) { const k = Math.min(3, f.t.length >> 1); first.push(avg(f.t.slice(0, k))); now.push(avg(f.t.slice(-k))); }
  const hard = Object.entries(kid.facts).filter(([, f]) => f.miss > 0).sort((a, b) => b[1].miss - a[1].miss).slice(0, 6).map(([k]) => k);
  return { facts: first.length, first: first.length ? avg(first) / 1000 : 0, now: now.length ? avg(now) / 1000 : 0, hard };
}
