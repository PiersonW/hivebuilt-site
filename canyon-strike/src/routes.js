// The six missions. Each canyon is a list of pieces: [length m, turn degrees (+ right), half width m, rise m].
// trace() turns that into a smooth centre line. Every route ends the same way: climb the mountain, drop over the
// top, hit the target in the bowl, pull up over the far ridge and get out.
import { clamp } from './util.js?v=5b3b5c8';
export const DS = 6;
const strike = (o = {}) => { const { up = 430, w = 105, out = 280, tw = 0 } = o; return [
  ['climb'], [300, 0, w, 40], [720, tw, w, up], ['crest'], [280, 0, w, 0], [740, 0, 130, -up * .8], [420, 0, 220, 0], ['target'], [260, 0, 220, 0],
  ['out'], [640, 0, 130, out], [240, 0, 120, 0], [800, 40, 115, -out * .7], [700, -45, 110, -30], [900, 0, 120, 0], ['end'], [1500, 0, 130, 0]]; };
const col = (r, g, b) => [r, g, b];

export const ROUTES = [
  { id: 'redrock', name: 'Redrock Canyon', where: 'Desert, late morning', stars: 1, blurb: 'Wide sandstone bends. The place to learn.',
    depth: 185, ceil: 118, wallW: 62, step: .62, steps: 5, mtn: 'mesa', mAmp: 150, seed: 3, river: 0,
    segs: [[900, 0, 130, 0], [560, 38, 120, 4], [400, 0, 115, 0], [640, -58, 112, 0], [450, 0, 105, 6], [660, 60, 105, 0], [300, 0, 105, 0], [480, -42, 100, 0], [560, 0, 92, 8], [540, 48, 98, 0], [560, -62, 100, 0], [380, 0, 100, 0], [620, 52, 96, 6], [520, -50, 98, 0], [500, 24, 100, 0], [420, 0, 105, 0], [560, -18, 105, 0], ...strike({ up: 400, w: 115 })],
    haz: [['arch', .27, 108, 15], ['arch', .55, 96, 13], ['pillar', .43, 46, 24], ['pillar', .74, -40, 26], ['arch', .86, 104, 16]],
    look: { sun: [.55, .62, .35], sunCol: col(3.7, 3.2, 2.55), zen: col(.055, .19, .56), hor: col(.52, .60, .70), glow: col(.62, .46, .28), fog: .000085, fogH: 420, cloud: .42, amb: 1.0, exp: .86,
      rockA: col(.66, .27, .13), rockB: col(.86, .52, .31), rockC: col(.42, .15, .085), band: 1, covA: col(.70, .40, .22), covB: col(.52, .28, .15), cover: [.74, .90], tex: .85, rays: .75 }, plants: 'desert' },

  { id: 'frostfang', name: 'Frostfang Pass', where: 'High mountains, cold morning', stars: 2, blurb: 'Tight, icy turns, then a wall of a mountain.',
    depth: 215, ceil: 108, wallW: 85, step: .25, steps: 4, mtn: 'peaks', mAmp: 620, seed: 11, river: 16,
    segs: [[850, 0, 125, 0], [500, -44, 112, 6], [520, 62, 104, 0], [300, 0, 100, 6], [560, -66, 98, 0], [420, 30, 94, 0], [420, 40, 94, 6], [360, 0, 90, 0], [560, -70, 95, 0], [540, 66, 95, 8], [320, 0, 88, 0], [440, -45, 92, 0], [420, 52, 92, 0], [460, -54, 92, 8], [340, 0, 88, 0], [480, 58, 95, 0], [560, -60, 96, 8], [500, 26, 100, 0], [400, 0, 100, 0], ...strike({ up: 520, w: 105, out: 330 })],
    haz: [['bridge', .24, 74], ['pillar', .38, -38, 24], ['bridge', .60, 82], ['pillar', .68, 40, 24], ['wires', .82, 66]],
    look: { sun: [-.62, .42, .30], sunCol: col(3.5, 3.15, 2.75), zen: col(.06, .19, .52), hor: col(.56, .68, .82), glow: col(.62, .50, .36), fog: .000115, fogH: 520, cloud: .5, amb: 1.12, exp: .80,
      rockA: col(.30, .31, .34), rockB: col(.44, .44, .46), rockC: col(.17, .18, .21), band: .25, covA: col(.86, .90, .97), covB: col(.74, .81, .92), cover: [.50, .68], tex: 1, rays: .6, snow: 1 }, plants: 'pine' },

  { id: 'emerald', name: 'Emerald Gorge', where: 'Jungle river, morning mist', stars: 3, blurb: 'Stay on the river. Stone towers stand in the way.',
    depth: 190, ceil: 98, wallW: 60, step: .15, steps: 3, mtn: 'karst', mAmp: 230, seed: 23, river: 46,
    segs: [[850, 0, 125, 0], [520, 52, 108, 0], [480, -58, 102, 4], [520, -20, 102, 0], [520, 70, 100, 0], [360, 0, 95, 0], [500, -68, 96, 4], [440, 0, 104, 0], [480, 62, 96, 0], [420, -52, 94, 0], [460, -30, 96, 4], [500, 66, 94, 0], [320, 0, 90, 0], [520, -74, 95, 0], [440, 48, 95, 4], [440, 36, 96, 0], [540, -60, 98, 0], [500, 26, 100, 0], [400, 0, 100, 0], ...strike({ up: 450, w: 105 })],
    haz: [['pillar', .19, 36, 24], ['pillar', .30, -42, 26], ['wires', .36, 62], ['pillar', .47, 0, 22], ['pillar', .56, 44, 24], ['bridge', .66, 70], ['pillar', .73, -40, 26], ['arch', .84, 90, 14]],
    look: { sun: [.48, .50, -.60], sunCol: col(3.4, 2.9, 2.15), zen: col(.07, .20, .44), hor: col(.62, .68, .66), glow: col(.80, .62, .36), fog: .00021, fogH: 260, cloud: .5, amb: 1.05, exp: .86,
      rockA: col(.42, .40, .35), rockB: col(.60, .57, .49), rockC: col(.22, .23, .19), band: .2, covA: col(.075, .16, .035), covB: col(.14, .21, .05), cover: [.38, .62], tex: 1, rays: 1.1 }, plants: 'jungle' },

  { id: 'fjord', name: 'Midnight Fjord', where: 'Open water, full moon', stars: 3, blurb: 'Black water, bright moon. The water is closer than it looks.',
    depth: 260, ceil: 84, wallW: 80, step: .2, steps: 4, mtn: 'peaks', mAmp: 480, seed: 37, river: 999,
    segs: [[900, 0, 150, 0], [560, -50, 125, 0], [560, 64, 115, 0], [340, 0, 110, 0], [520, 34, 105, 0], [580, -78, 105, 0], [380, 0, 100, 0], [540, 72, 102, 0], [500, -64, 100, 0], [420, 0, 96, 0], [500, -40, 98, 0], [560, 76, 100, 0], [360, 0, 98, 0], [480, -60, 98, 0], [460, 58, 96, 0], [500, -62, 98, 0], [500, 40, 105, 0], [450, 0, 110, 0], ...strike({ up: 470, w: 110, out: 320 })],
    haz: [['pillar', .22, -44, 26], ['bridge', .33, 68], ['pillar', .45, 42, 26], ['wires', .55, 56], ['pillar', .62, 0, 24], ['bridge', .72, 66], ['pillar', .82, 40, 24]],
    look: { sun: [-.20, .40, -.86], sunCol: col(.80, .98, 1.40), zen: col(.006, .013, .036), hor: col(.028, .050, .090), glow: col(.07, .10, .16), fog: .00012, fogH: 330, cloud: .22, amb: 5.2, exp: 1.9, night: 1, aurora: 1,
      rockA: col(.27, .28, .30), rockB: col(.38, .39, .41), rockC: col(.14, .15, .17), band: .2, covA: col(.74, .80, .90), covB: col(.10, .13, .10), cover: [.60, .80], tex: 1, rays: .5, snow: .5 }, plants: 'pine' },

  { id: 'ember', name: 'Ember Rift', where: 'Volcano, last light', stars: 4, blurb: 'A river of lava, smoke and very little room.',
    depth: 200, ceil: 88, wallW: 52, step: .4, steps: 5, mtn: 'peaks', mAmp: 380, seed: 51, river: 26, lava: 1,
    segs: [[850, 0, 120, 0], [480, 60, 98, 4], [480, -66, 94, 0], [300, 0, 88, 4], [460, 64, 90, 0], [480, -74, 90, 0], [440, 40, 88, 4], [300, 0, 82, 0], [440, -58, 88, 0], [480, 76, 88, 0], [460, -68, 88, 4], [320, 0, 80, 0], [420, 54, 86, 0], [460, -72, 88, 0], [440, 62, 88, 4], [300, 0, 82, 0], [420, -50, 88, 0], [480, 68, 90, 0], [460, -56, 92, 4], [440, 0, 96, 0], ...strike({ up: 500, w: 98, out: 330 })],
    haz: [['arch', .20, 78, 13], ['pillar', .29, 36, 22], ['arch', .38, 70, 12], ['pillar', .49, -34, 22], ['arch', .58, 74, 13], ['pillar', .66, 0, 20], ['arch', .77, 68, 13], ['pillar', .86, 34, 22]],
    look: { sun: [-.72, .30, -.45], sunCol: col(3.0, 1.35, .60), zen: col(.075, .075, .15), hor: col(.52, .25, .15), glow: col(1.25, .46, .14), fog: .00020, fogH: 360, cloud: .62, amb: .95, exp: .95,
      rockA: col(.12, .105, .10), rockB: col(.21, .165, .145), rockC: col(.055, .05, .05), band: .5, covA: col(.105, .09, .085), covB: col(.16, .12, .10), cover: [.70, .90], tex: 1, rays: .9, lava: 1 }, plants: 'ember' },

  { id: 'needle', name: 'The Needle', where: 'Slot canyon, sunset', stars: 5, blurb: 'The one they say can\'t be done.',
    depth: 230, ceil: 76, wallW: 40, step: .7, steps: 7, mtn: 'mesa', mAmp: 170, seed: 77, river: 0,
    segs: [[850, 0, 110, 0], [460, -30, 84, 4], [460, 72, 78, 0], [440, -70, 76, 0], [280, 0, 70, 4], [440, 68, 74, 0], [420, -30, 72, 0], [430, -48, 74, 0], [460, 78, 76, 4], [260, 0, 66, 0], [440, -74, 74, 0], [440, 70, 74, 0], [420, -64, 74, 4], [300, 0, 62, 0], [420, 60, 72, 0], [440, -76, 76, 0], [440, 74, 76, 0], [280, 0, 66, 4], [420, -62, 74, 0], [440, 66, 76, 0], [420, -44, 80, 4], [460, 14, 84, 0], [400, 0, 90, 0], ...strike({ up: 560, w: 92, out: 360 })],
    haz: [['arch', .18, 66, 12], ['pillar', .26, 28, 18], ['arch', .33, 58, 11], ['arch', .41, 62, 12], ['pillar', .50, -28, 18], ['arch', .57, 56, 11], ['pillar', .64, 28, 18], ['arch', .71, 60, 12], ['wires', .78, 52], ['arch', .85, 58, 12]],
    look: { sun: [.80, .34, -.30], sunCol: col(3.9, 2.15, 1.05), zen: col(.075, .15, .37), hor: col(.86, .50, .30), glow: col(1.35, .62, .24), fog: .00012, fogH: 420, cloud: .55, amb: 1.05, exp: .88,
      rockA: col(.70, .30, .15), rockB: col(.90, .56, .36), rockC: col(.46, .15, .10), band: 1, covA: col(.66, .36, .21), covB: col(.46, .23, .13), cover: [.76, .92], tex: .8, rays: 1 }, plants: 'desert' },
];

// Each canyon has a second half: the first half's bends turned the other way round, a little tighter.
const TIGHT = { redrock: .92, frostfang: .84, emerald: .80, fjord: .80, ember: .76, needle: .74 }; // seconds to the target for a near-perfect run (measured with the autopilot); time limits are built on it
export const PAR = { redrock: 67.3, frostfang: 64.7, emerald: 66.3, fjord: 64.6, ember: 63.7, needle: 70 };
for (const R of ROUTES) { const e = R.segs.findIndex((g) => g[0] === 'climb'), A = R.segs.slice(0, e), t = TIGHT[R.id], sq = (g, k) => (g[1] ? [g[0] * t * k, g[1], g[2], g[3]] : [g[0] * .85, 0, g[2], g[3]]); const B = A.slice(2, -3).map((g) => sq([g[0], -g[1], g[2] * .97, g[3]], .96)); R.segs = [A[0], ...A.slice(1, -2).map((g) => sq(g, 1)), ...B, ...A.slice(-2), ...R.segs.slice(e)];
  R.haz = [...R.haz.map(([a, f, ...r]) => [a, f * .55, ...r]), ...R.haz.map(([a, f, y, r], i) => [i % 3 === 2 && a === 'pillar' ? 'arch' : a, .50 + f * .48, a === 'pillar' ? (i % 3 === 2 ? R.ceil * .88 : -y) : y, a === 'pillar' && i % 3 === 2 ? 13 : r]).filter((h) => h[1] < .95)]; }
const blur = (a, r) => { let b = a; for (let p = 0; p < 2; p++) { const o = new Float32Array(a.length), n = a.length; let s = 0; const at = (i) => b[i < 0 ? 0 : i >= n ? n - 1 : i]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } b = o; } return b; };
export function trace(R) {
  const K = [], W = [], G = [], mark = {}; for (const g of R.segs) { if (typeof g[0] === 'string') { mark[g[0]] = K.length; continue; } const [len, deg, w, rise] = g, n = Math.round(len / DS); for (let i = 0; i < n; i++) { K.push(deg * Math.PI / 180 / (n * DS)); W.push(w); G.push(rise / (n * DS)); } }
  const k = blur(K, 11), w = blur(W, 14), g = blur(G, 15), n = k.length, T = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), a: new Float32Array(n), w, g, k, mark, c: new Float32Array(n), hw: 0 };
  // keep the canyon heading roughly the same way overall, however many bends it has
  const hd = new Float32Array(n); { let q = 0; for (let i = 0; i < n; i++) { hd[i] = q; q += k[i] * DS; } const m = blur(hd, 230); for (let i = 0; i < n; i++) hd[i] -= m[i]; const h0 = hd[0]; for (let i = 0; i < n; i++) { hd[i] -= h0 * Math.max(0, 1 - i / 200); if (i) k[i - 1] = (hd[i] - hd[i - 1]) / DS; } }
  let a = 0, x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { a = hd[i]; T.x[i] = x; T.y[i] = y; T.z[i] = z; T.a[i] = a; x += Math.sin(a) * DS; z -= Math.cos(a) * DS; y += g[i] * DS; T.hw = Math.max(T.hw, Math.abs(a)); }
  // how high you may fly above the canyon floor before radar sees you
  const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = i < mark.climb ? R.ceil : i < mark.crest ? R.ceil + 25 : R.ceil + 60; T.c = blur(c, 25);
  mark.start = Math.round(420 / DS); T.len = (mark.target - mark.start) * DS; return T;
}
export const frac = (T, f) => Math.round(T.mark.start + (T.mark.climb - T.mark.start) * clamp(f));
