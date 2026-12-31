// The ten biggest drops, kept in this browser.
const K = 'bigdrop.scores', N = 'bigdrop.name';
export const list = () => { try { const a = JSON.parse(localStorage.getItem(K)); return Array.isArray(a) ? a.filter((s) => s && isFinite(s.r)).slice(0, 10) : []; } catch { return []; } };
const put = (a) => { try { localStorage.setItem(K, JSON.stringify(a)); } catch { /* private window: scores last until it closes */ } };
export const lastName = () => localStorage.getItem(N) || '';
// returns the place (0 = first), or -1 when it is not in the top ten
export function add(r, got) { const a = list(), s = { r, got, name: lastName() || 'Drop', on: Date.now() }; a.push(s); a.sort((x, y) => y.r - x.r); const i = a.indexOf(s); put(a.slice(0, 10)); return i < 10 ? i : -1; }
export function rename(i, name) { const a = list(), n = name.trim().slice(0, 12); if (!a[i]) return; a[i].name = n || 'Drop'; put(a); if (n) localStorage.setItem(N, n); }
