// What the game remembers between visits. It is saved in this browser after every race and every purchase. Several pilots
// can share a device, and a save code carries a pilot to another one.
import { BASIC, cleanLook } from './pod.js?v=21a5f73';
const KEY = 'thunderPods2', WHO = 'thunderPodsWho', A = ['Dusty', 'Rusty', 'Turbo', 'Lucky', 'Wild', 'Iron', 'Copper', 'Midnight', 'Rapid', 'Desert', 'Redwood', 'Thunder', 'Sunny', 'Cosmic'], B = ['Falcon', 'Coyote', 'Badger', 'Comet', 'Raven', 'Cougar', 'Hornet', 'Marmot', 'Condor', 'Jackrabbit', 'Bison', 'Lizard'], pick = (l) => l[Math.floor(Math.random() * l.length)];
export const callsign = () => pick(A) + ' ' + pick(B);
const NEW = { track: 'redrock', cls: 0, view: 0, laps: 3, sound: 1, music: 1, help: 1, gas: 0, name: '', call: '', credits: 0, look: structuredClone(BASIC), own: { e: [0, 1], c: [0, 1], f: [0, 1] }, step: 0, high: 0, again: 0, tries: 0, wins: 0, races: 0, best: {}, news: 1 };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, key = (n) => (n > 1 ? `${KEY}_${n}` : KEY), int = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.floor(+v))) : a);
export let slot = 1; try { slot = int(localStorage.getItem(WHO) || 1, 1, 99); } catch {}
const now = read(key(slot)); export const S = { ...structuredClone(NEW), ...(now || {}) };
// Everyone started over when the tournaments came in. Saves from before that (thunderPods1) are left alone, but only the
// name, paint and settings are used. news tells those players once what changed
const old = !now && slot === 1 ? read('thunderPods1') : null; if (old) { for (const k of ['name', 'call', 'view', 'sound', 'music', 'help', 'gas']) if (old[k] !== undefined) S[k] = old[k]; const l = old.look || {}; S.look = { ...S.look, c1: l.c1, c2: l.c2, c3: l.c3, fl: l.fl, pt: l.pt, n: l.n }; S.news = old.races > 0 ? 0 : 1; } S.look = cleanLook(S.look); S.step = int(S.step, 0, 12); S.high = Math.max(S.step, int(S.high, 0, 12)); S.credits = int(S.credits, 0, 999999); if (!S.call) S.call = callsign();
export let kept = true; export const save = () => { kept = write(key(slot), JSON.stringify(S)); };
// ask the browser not to clear the save when it tidies up (Firefox would show a question, so not there)
export const guard = () => { if (!/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); };
export const pilots = () => { const l = []; for (let n = 1; n < 30; n++) { const s = n === slot ? S : read(key(n)); if (s) l.push({ n, name: s.name || s.call || 'Pilot', step: int(s.step, 0, 12), me: n === slot, c1: s.look?.c1 | 0 }); } return l; };
const free = () => { let n = 1; while (n < 99 && (n === slot || read(key(n)))) n++; return n; };
// changing pilot loads the page again. The note tells the new page that somebody has just been picked, so it doesn't ask twice
const PICK = 'thunderPodsPicked', picked = () => { try { sessionStorage.setItem(PICK, '1'); } catch {} }; export const justPicked = () => { try { const v = sessionStorage.getItem(PICK); sessionStorage.removeItem(PICK); return !!v; } catch { return false; } };
export const fly = (n) => { save(); write(WHO, String(n)); picked(); location.reload(); };
export const recruit = (s = {}, here = false) => { const n = here ? slot : free(), q = { ...structuredClone(NEW), sound: S.sound, music: S.music, ...s }; q.call ||= callsign(); if (!here) save(); if (write(key(n), JSON.stringify(q))) { write(WHO, String(n)); picked(); location.reload(); return true; } return false; };
export const wipe = () => { try { localStorage.removeItem(key(slot)); } catch {} const o = pilots().find((p) => !p.me); write(WHO, String(o ? o.n : 1)); location.reload(); };
// ---- save codes: the whole pilot packed into letters and numbers that are hard to mix up (no 0 O 1 I)
const AB = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', LAPS = ['redrock', 'sequoia', 'island', 'ice'], sum = (b) => { let h = 7; for (const x of b) h = (h * 31 + x + 1) % 1021; return h; };
const F = (s) => { const L = s.look, has = (k) => s.own[k].reduce((a, i) => a | 1 << i, 0); return [[1, 3], [s.step, 4], [s.credits, 20], ...L.lv.map((v) => [v, 3]), [has('e'), 4], [has('c'), 4], [has('f'), 4], [L.e, 2], [L.c, 2], [L.f, 2], [L.c1, 4], [L.c2, 4], [L.c3, 4], [L.fl, 3], [L.pt, 3], [L.n, 7], ...LAPS.map((t) => [Math.min(16383, Math.round((s.best[t] || 0) * 100)), 14])]; };
export function code(s = S) { const b = []; for (const [v, n] of F(s)) for (let i = n - 1; i >= 0; i--) b.push(v >> i & 1); while (b.length % 5) b.push(0); const c = sum(b); for (let i = 9; i >= 0; i--) b.push(c >> i & 1); let o = ''; for (let i = 0; i < b.length; i += 5) o += AB[b.slice(i, i + 5).reduce((a, x) => a * 2 + x, 0)]; return o.match(/.{1,4}/g).join('-'); }
export function decode(t) {
  const c = String(t).toUpperCase().replace(/[^0-9A-Z]/g, ''), b = [], N = F(NEW).reduce((a, q) => a + q[1], 0), M = Math.ceil(N / 5) * 5; for (const x of c) { const v = AB.indexOf(x); if (v < 0) return null; for (let i = 4; i >= 0; i--) b.push(v >> i & 1); } if (b.length !== M + 10) return null; const get = (a, n) => b.slice(a, a + n).reduce((p, x) => p * 2 + x, 0); if (get(M, 10) !== sum(b.slice(0, M))) return null;
  let p = 0; const g = (n) => { const v = get(p, n); p += n; return v; }; if (g(3) !== 1) return null; const s = { step: int(g(4), 0, 12), credits: Math.min(999999, g(20)) }, lv = [0, 0, 0, 0, 0, 0].map(() => g(3)), set = (m) => [0, 1, 2, 3].filter((i) => m >> i & 1 || i < 2); s.own = { e: set(g(4)), c: set(g(4)), f: set(g(4)) }; s.look = cleanLook({ e: g(2), c: g(2), f: g(2), c1: g(4), c2: g(4), c3: g(4), fl: g(3), pt: g(3), n: g(7), lv }); s.best = {}; for (const t of LAPS) { const v = g(14); if (v) s.best[t] = v / 100; } return s;
}
