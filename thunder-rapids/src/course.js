// What stands in each river: rocks, long islands, natural bridges, fallen trees, ruins and hippos.
// L is the land (land.js), W is the wood and water (river.js). Every river is laid out by hand.
export function features(T, L, W) {
  const s = (u) => T.sAt(u), rocks = (l, o) => { for (const [u, d, r, h] of l) L.rock(s(u), d, r, h ?? r * 1.5, o); }, id = T.D.id; solids.posts(T);
  if (id === 'canyon') {
    rocks([[2.75, -13, 5, 8], [3.05, 14, 6, 11], [3.45, -4, 5.5, 8], [3.66, 17, 5], [3.80, -17, 6, 12]]);
    L.bridge(4.35, 44, 30, 8); L.fin(s(4.62), 90, 2, 5, 17);
    rocks([[5.15, -13, 5.5, 10], [5.32, 11, 5], [5.52, -4, 6, 9], [5.70, 15, 5.5, 13]]);
    L.pillar(s(6.55), -8, 6, 60); L.pillar(s(6.86), 10, 5.5, 46);
    rocks([[7.10, -14, 5], [7.28, 4, 6, 10], [7.46, 15, 5], [7.52, -13, 5.5, 9]]); L.tunnel(8.15, 250, 26);
    rocks([[8.62, 13, 5.5, 9], [8.80, -9, 5]]); W.fallen(9.15, -1, 27); W.fallen(9.42, 1, 30); L.bridge(9.8, 50, 32, 9);
    rocks([[10.30, -15, 6, 12], [10.46, 6, 5.5, 8], [10.60, -4, 5], [10.72, 18, 6, 10]]); W.leap(11.3, 1);
    L.pillar(s(11.85), 0, 6.5, 70); rocks([[12.25, 12, 5], [12.40, -11, 5.5, 10], [12.56, 4, 5.5, 8], [12.74, -10, 5], [12.88, 13, 6, 12]]);
    L.bridge(13.35, 46, 30, 8); L.fin(s(13.62), 110, -3, 5, 20); W.fallen(14.2, 1, 34); rocks([[14.5, -15, 6, 9], [14.68, 9, 6, 10], [14.85, -5, 5]]);
    L.tunnel(15.55, 210, 26); rocks([[16.14, -12, 5.5, 10], [16.30, 8, 5.5], [16.46, -3, 6, 9]]); L.pillar(s(16.8), 11, 5.5, 64); L.pillar(s(17.05), -10, 5.5, 58);
    rocks([[17.62, 2, 6, 9], [17.80, -15, 5.5, 10], [17.84, 16, 5.5], [18.02, 5, 5]]); W.fallen(18.95, -1, 31); rocks([[19.25, 14, 6, 9], [19.5, -14, 6, 11], [19.75, 3, 5.5]]);
  } else if (id === 'rockies') {
    rocks([[2.7, 12, 5.5, 8], [3.0, -12, 6, 9]]); W.fallen(3.3, 1, 38); rocks([[3.55, -14, 5.5, 8], [3.70, 6, 6, 8], [3.86, -4, 5]]); W.fallen(4.25, -1, 30);
    rocks([[4.72, 11, 5.5, 9], [4.90, -10, 5.5, 8], [5.06, 5, 6, 8], [5.24, -13, 5], [5.30, 15, 5]]); W.leap(5.55, -1); L.fin(s(6.02), 80, 0, 5, 13); W.over(6.32, 19, 3.4); rocks([[6.55, -16, 6, 10], [6.8, 10, 6, 8]]);
    W.fallen(7.35, 1, 36); W.fallen(7.62, -1, 38); W.fallen(7.9, 1, 34); rocks([[8.45, -11, 5.5, 9], [8.64, 9, 6, 10], [8.82, -3, 5.5, 7], [8.98, 14, 5]]); L.tunnel(9.5, 180, 26);
    rocks([[10.05, 9, 5.5, 8], [10.20, -10, 5.5, 9], [10.36, 1, 5.5, 7]]); W.leap(10.8, 1); W.over(11.2, 18, 3.6); rocks([[11.45, -12, 5.5], [11.62, 7, 6, 9], [11.8, -6, 5]]);
    L.fin(s(12.2), 100, 4, 5.5, 15); W.fallen(12.72, -1, 40); W.fallen(13.05, 1, 38); rocks([[13.55, -13, 6, 9], [13.76, 8, 5.5, 8], [13.94, -5, 5.5]]);
    rocks([[14.95, 8, 5.5, 8], [15.12, -9, 5.5, 10], [15.28, 3, 5.5, 7], [15.44, -11, 5]]); L.bridge(15.7, 40, 30, 8); W.over(16.65, 18, 3.4); rocks([[16.85, 13, 6, 9], [17.1, -12, 6, 9]]); W.fallen(17.5, 1, 36); W.fallen(17.8, -1, 34);
    rocks([[18.4, -9, 5.5, 8], [18.58, 10, 5.5, 9], [18.76, -2, 5.5, 7]]); W.fallen(19.2, 1, 33); rocks([[19.55, -15, 6, 9], [19.72, 7, 6, 8], [19.95, -5, 5]]);
  } else if (id === 'amazon') {
    W.fallen(2.75, 1, 44); W.fallen(3.1, -1, 40); rocks([[3.6, 12, 5.5, 7], [3.8, -11, 6, 8], [3.98, 3, 5]]); W.over(4.3, 19, 4); W.fallen(4.6, 1, 32);
    rocks([[5.02, -11, 5.5, 7], [5.2, 9, 5.5, 8], [5.36, -3, 5]]); W.roots(5.85, 25, 27, 4); W.snag(6.18, -11); W.snag(6.32, 10); W.roots(6.75, 23, 26, 4); W.fallen(7.15, -1, 38); W.fallen(7.45, 1, 38);
    rocks([[7.8, 13, 5.5, 8], [7.96, -9, 6, 8], [8.12, 5, 5.5, 7]]); W.leap(8.55, 1); W.over(9.0, 18, 4.2); rocks([[9.26, -10, 5.5, 8], [9.42, 9, 5.5, 7], [9.6, -1, 5]]); W.fallen(9.95, 1, 31); L.fin(s(10.35), 90, -2, 5, 9);
    W.fallen(10.85, -1, 42); W.snag(11.1, 12); W.snag(11.22, -14); W.fallen(11.5, 1, 42); W.roots(12.1, 27, 28, 4.4); W.fallen(12.5, -1, 33); rocks([[13.0, 9, 5.5, 8], [13.16, -9, 5.5, 7], [13.32, 2, 5.5, 8], [13.48, 12, 5]]); W.leap(14.0, -1);
    rocks([[14.45, -10, 5.5, 8], [14.6, 9, 6, 8]]); W.over(14.9, 18, 4.2); W.roots(15.3, 24, 26, 4); W.snag(15.9, 8); W.snag(16.02, -10); W.fallen(16.35, 1, 38); W.fallen(16.7, -1, 34); rocks([[17.05, 10, 5.5, 8], [17.2, -8, 5.5, 7], [17.36, 3, 5]]);
    rocks([[18.3, -9, 5.5, 8], [18.45, 8, 5.5, 7], [18.6, -2, 5.5, 8]]); W.fallen(19.05, 1, 34); W.over(19.4, 19, 4.2); W.fallen(19.75, -1, 42);
  } else {
    for (const [u, d] of [[2.7, -14], [2.85, 13], [3.05, -3]]) W.hippo(s(u), d); W.gate(3.55, 24, 40); rocks([[4.45, 12, 6, 8], [4.62, -11, 5.5, 8], [4.8, 3, 5.5, 7]]); W.fallen(5.12, -1, 30, 1);
    W.columns(5.5, 4); rocks([[6.15, -9, 5.5, 9], [6.32, 9, 5.5, 8], [6.48, -1, 5.5, 8], [6.64, 11, 5]]); W.leap(7.1, 1); rocks([[7.58, -10, 5.5, 8], [7.74, 8, 6, 9], [7.92, -4, 5]]);
    for (const [u, d] of [[8.4, 14], [8.55, -12], [8.7, 2], [8.92, -16], [9.02, 17]]) W.hippo(s(u), d); W.gate(9.4, 25, 42); rocks([[9.7, -13, 6, 8], [9.9, 9, 6, 8]]); W.fallen(10.35, 1, 38, 1); W.columns(10.8, 4);
    rocks([[11.35, 10, 5.5, 9], [11.5, -9, 5.5, 8], [11.66, 2, 5.5, 8], [11.82, -11, 5]]); W.leap(12.3, -1); rocks([[12.85, 9, 5.5, 8], [13.0, -9, 5.5, 9], [13.16, 3, 5]]); L.bridge(13.45, 40, 30, 8);
    for (const [u, d] of [[14.0, -13], [14.18, 12], [14.35, -2]]) W.hippo(s(u), d); W.fallen(14.8, -1, 38, 1); W.gate(15.25, 24, 42); rocks([[15.5, 10, 5.5, 8], [15.68, -9, 5.5, 8]]); W.columns(16.05, 3);
    rocks([[16.6, -8, 5.5, 9], [16.75, 9, 5.5, 8], [16.92, -1, 5.5, 8]]); W.leap(17.4, 1); rocks([[18.0, 9, 5.5, 8], [18.16, -9, 5.5, 8], [18.32, 2, 5.5]]); W.leap(18.7, -1); W.columns(19.25, 4); rocks([[19.55, -13, 6, 8], [19.7, 10, 6, 8]]); for (const [u, d] of [[20.1, -14], [20.22, 13]]) W.hippo(s(u), d);
  }
}
// what is solid, without any pictures: used by the real builders and by the tests in tools/
export const BARGES = (T) => [[T.s0 + 40, 1], [T.s0 + 40, -1], [T.s0 - 60, 1], [T.s1 - 60, 1], [T.s1 - 60, -1], [T.s1 + 50, -1]];
export const solids = {
  rock: (T, s, d, r, h) => T.add({ s, d, r: r * 1.05, hi: h + 1 }),
  // a fallen tree: from the left (-1) or right (1) bank, reaching `len` across. out points to the open side
  fallen: (T, u, side, len) => { const s = T.sAt(u), w = T.get('w', s), l = [], tip = side * (w - len); for (let e = -2; e <= len; e += 3.4) l.push(T.add({ s: s - Math.max(0, e) * .16, d: side * (w - e), r: 2.5, hi: 4.4, out: -side, foam: .55 })); return { s, w, tip, l }; },
  // the log after a chute: only part way across, low enough to fly over
  leap: (T, u, side) => { const s = T.sAt(u) + 118, w = T.get('w', s), len = w * 1.15, l = []; for (let e = -2; e <= len; e += 3.4) l.push(T.add({ s, d: side * (w - e), r: 2, hi: 3.4, out: -side, jump: 1, foam: .5 })); return { s, w, len, l }; },
  snag: (T, s, d) => T.add({ s, d, r: 2.4, hi: 40 }), hippo: (T, s, d) => T.add({ s, d, r: 4.2, hi: 5, foam: .4 }), leg: (T, s, d, r) => (Math.abs(d) - r < T.get('w', s) ? T.add({ s, d, r }) : null), column: (T, s, d) => T.add({ s, d, r: 3.4, hi: 40 }),
  gate: (T, u, half) => { for (const e of [-1, 1]) for (const k of [0, 9, 18]) solids.leg(T, T.sAt(u), e * (half + k), 5.5); },
  // the posts of the start and finish arches
  posts: (T) => { for (const S of [T.s0, T.s1]) for (const e of [-1, 1]) T.add({ s: S, d: e * 38, r: 4, foam: .4 }); for (const [s, e] of BARGES(T)) T.add({ s: s - 24, s1: s + 24, d: e * 68, r: 15, foam: .15 }); },
  // two rows of temple columns with a clear way between and beside them
  columns: (T, u, n) => { const l = [], s0 = T.sAt(u); for (let i = 0; i < n; i++) for (const e of [-1, 1]) l.push([s0 + i * 46, e * Math.min(12, T.get('w', s0 + i * 46) * .42), i, e]); return l; },
};
// stand-ins for land.js and river.js
export const stub = (T) => { const q = solids, s = (u) => T.sAt(u); return [{ rock: (...a) => q.rock(T, ...a), pillar: (S, d, r) => T.add({ s: S, d, r: r * 1.12 }), fin: (S, l, d, r) => T.add({ s: S, s1: S + l, d, r: r * 1.12 }), bridge() {}, tunnel() {} }, { fallen: (...a) => q.fallen(T, ...a), leap: (...a) => q.leap(T, ...a), over() {}, snag: (u, d) => q.snag(T, s(u), d), hippo: (S, d) => q.hippo(T, S, d), roots: (u, half, h, r) => [-1, 1].forEach((e) => q.leg(T, s(u), e * half, r * 1.25)), gate: (u, half) => q.gate(T, u, half), columns: (u, n) => q.columns(T, u, n).forEach(([S, d]) => q.column(T, S, d)) }]; };
