// Every snowflake is six choices (middle, arms, side branches, their angle, tips, what sits between the arms).
// No two flakes share all six. A flake is symmetric, so only a 30 degree slice is described, as distances to simple parts.
import { rng, clamp } from './util.js?v=dbac4a6';
export const N = 2016, EXT = 1.04, RANGE = 0.32;     // number of different flakes; picture extent; distance range kept in the texture
const DIM = [8, 6, 7, 3, 9, 6], C30 = Math.cos(Math.PI / 6), S30 = 0.5;
const SEG = 0, RING = 1, HEX = 2, HEXR = 3, HEXC = 4;
const ANG = [60, 32, 90].map((a) => (a * Math.PI) / 180);
const BR = [[], [[.5, .32]], [[.42, .22], [.66, .27]], [[.36, .34], [.54, .26], [.7, .17]], [[.36, .12], [.54, .22], [.72, .28]], [[.3, .2], [.42, .24], [.54, .22], [.66, .17], [.78, .1]], [[.6, .38]]];

export const FLAKES = (() => {
  const r = rng(20261227), seen = new Set(), out = [];
  while (out.length < N) {
    const f = DIM.map((n) => Math.floor(r() * n));
    if (r() < .3) f[5] = 0; if (f[2] === 0) { f[3] = 0; if (r() < .6) continue; }        // no side branches: the angle means nothing
    const k = f.join(); if (seen.has(k)) continue; seen.add(k); out.push(f);
  } return out;
})();
export const differs = (a, b) => { let n = 0; for (let i = 0; i < 6; i++) if (a[i] !== b[i]) n++; return n; };

function parts([mid, arm, br, ang, tip, bet]) {
  const P = [], K = [];                                       // P: ice, K: carved lines
  const seg = (ax, ay, bx, by, ra, rb = ra) => P.push([SEG, ax, ay, bx, by, ra, rb]), dot = (x, y, r) => P.push([SEG, x, y, x, y, r, r]);
  const cut = (ax, ay, bx, by) => K.push([SEG, ax, ay, bx, by, 0, 0]);
  if (arm === 0) seg(0, 0, .88, 0, .034); if (arm === 1) { seg(0, 0, .86, 0, .078); cut(.1, 0, .84, 0); }
  if (arm === 2) { seg(0, 0, .88, 0, .125, .028); cut(.1, 0, .6, 0); } if (arm === 3) { seg(0, 0, .84, 0, .024, .1); cut(.5, 0, .84, 0); }
  if (arm === 4) { seg(.1, .062, .86, .062, .023); for (const t of [.3, .48, .66, .86]) seg(t, 0, t, .062, .02); }
  if (arm === 5) { seg(0, 0, .88, 0, .02); for (const t of [.3, .44, .58, .72]) dot(t, 0, .055); }
  const w = br === 5 ? .02 : br === 6 ? .046 : .031, a = ANG[ang];
  for (const [t, L] of BR[br]) seg(t, 0, t + L * Math.cos(a), L * Math.sin(a), w, w * .8);
  if (tip === 0) seg(.8, 0, 1, 0, .036, .002); if (tip === 1) dot(.9, 0, .088); if (tip === 2) { seg(.77, 0, .885, 0, .005, .088); seg(.885, 0, 1, 0, .088, .002); }
  if (tip === 3) { dot(.935, .048, .052); seg(.79, 0, .925, .035, .008, .055); } if (tip === 4) { P.push([HEXC, .895, 0, .085]); }
  if (tip === 5) seg(.76, 0, .97, .15, .03); if (tip === 6) seg(.975, 0, .8, .16, .034); if (tip === 7) P.push([RING, .9, 0, .07, .024]); if (tip === 8) seg(.93, 0, .93, .19, .034);
  if (mid === 0) dot(0, 0, .075); if (mid === 1) P.push([HEX, .2]); if (mid === 2) { P.push([HEX, .36]); K.push([HEXR, .2, 0]); cut(0, 0, .4, 0); }
  if (mid === 3) P.push([HEXR, .27, .034]); if (mid === 4) seg(0, 0, .36 * C30, .36 * S30, .12, .012); if (mid === 5) P.push([RING, 0, 0, .27, .034]);
  if (mid === 6) dot(.2 * C30, .2 * S30, .1); if (mid === 7) { P.push([HEXR, .16, .026]); P.push([HEXR, .33, .026]); }
  const B = (t) => [t * C30, t * S30];
  if (bet === 1) seg(0, 0, ...B(.55), .052, .006); if (bet === 2) { seg(0, 0, ...B(.5), .022); dot(...B(.52), .072); }
  if (bet === 3) { seg(...B(.05), ...B(.33), .02, .095); seg(...B(.33), ...B(.58), .095, .004); } if (bet === 4) P.push([HEXR, .53, .026]);
  if (bet === 5) seg(.64, 0, ...B(.36), .027);
  return [P, K];
}
function dist(L, x, y) {
  let m = 9; for (let i = 0; i < L.length; i++) {
    const p = L[i]; let d; switch (p[0]) {
      case SEG: { const ux = p[3] - p[1], uy = p[4] - p[2], q = ux * ux + uy * uy, vx = x - p[1], vy = y - p[2]; let t = q > 0 ? (vx * ux + vy * uy) / q : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = vx - ux * t, ey = vy - uy * t; d = Math.sqrt(ex * ex + ey * ey) - (p[5] + (p[6] - p[5]) * t); break; }
      case RING: d = Math.abs(Math.sqrt((x - p[1]) ** 2 + (y - p[2]) ** 2) - p[3]) - p[4]; break;
      case HEX: d = x * C30 + y * S30 - p[1]; break;
      case HEXR: d = Math.abs(x * C30 + y * S30 - p[1]) - p[2]; break;
      default: { const ax = Math.abs(x - p[1]), ay = Math.abs(y - p[2]); d = Math.max(ax * C30 + ay * S30, ay) - p[3]; }
    } if (d < m) m = d;
  } return m;
}
// the quarter picture: which slice point each pixel folds to (the same for every flake)
function fold(S) {
  const X = new Float32Array(S * S), Y = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = ((i + .5) / S) * EXT, y = ((j + .5) / S) * EXT, r = Math.hypot(x, y); let a = Math.atan2(y, x) % (Math.PI / 3); if (a > Math.PI / 6) a = Math.PI / 3 - a; X[j * S + i] = r * Math.cos(a); Y[j * S + i] = r * Math.sin(a); }
  return { S, X, Y };
}
const folds = {};
export function bake(id, S, out, at) {
  const F = (folds[S] ||= fold(S)), [P, K] = parts(FLAKES[id]);
  for (let i = 0, n = S * S; i < n; i++) {
    const x = F.X[i], y = F.Y[i]; if (x > 1.08) { out[at + i * 2] = 0; continue; }
    const d = dist(P, x, y); out[at + i * 2] = clamp(.5 - d / RANGE, 0, 1) * 255;
    out[at + i * 2 + 1] = K.length && d < 0 ? clamp(1 - Math.max(0, dist(K, x, y) - .006) / .022, 0, 1) * 255 : 0;
  }
}
// a big still picture of one flake, lit like the ones in the garden (used for the card)
export function draw(cv, id) {
  const W = cv.width, H = W / 2, S = H | 0, q = new Uint8Array(S * S * 2), c = cv.getContext('2d'), im = c.createImageData(W, W), D = im.data;
  bake(id, S, q, 0);
  const at = (x, y, k) => { x = x < 0 ? -x - 1 : x; y = y < 0 ? -y - 1 : y; return q[(Math.min(S - 1, y) * S + Math.min(S - 1, x)) * 2 + k] / 255; };
  const hgt = (x, y) => { const d = (at(x, y, 0) - .5) * RANGE; return Math.sqrt(clamp(d / .045, 0, 1)) - at(x, y, 1) * .45; };
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const x = px - S, y = py - S, d = (at(x, y, 0) - .5) * RANGE, a = clamp(d * S / EXT + .5, 0, 1), i = (py * W + px) * 4; if (!a) continue;
    const gx = hgt(x + 1, y) - hgt(x - 1, y), gy = hgt(x, y + 1) - hgt(x, y - 1), l = clamp(.8 + (gx + gy) * S * .014, .42, 1.12), h = hgt(x, y);
    D[i] = clamp(l * (190 + 62 * h), 0, 255); D[i + 1] = clamp(l * (218 + 34 * h), 0, 255); D[i + 2] = clamp(l * 262, 0, 255); D[i + 3] = a * 255;
  } c.putImageData(im, 0, 0);
}
