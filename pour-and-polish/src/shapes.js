// The things you can cast. Each is a distance function f(x, y, t): x and y are its picture, t its thickness.
// The mold parts at t = 0, so the widest outline sits there and the shape can be pulled out of the sand.
import * as T from 'three';
import { cl, mix } from './util.js?v=214bb69';
const { hypot, abs, min, max, sin, cos, sqrt, PI, atan2, floor } = Math;
const sU = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, sS = (a, b, k) => -sU(-a, b, k);
const cap = (x, y, t, ax, ay, at, bx, by, bt, r0, r1 = r0) => { const dx = bx - ax, dy = by - ay, dt = bt - at, h = cl(((x - ax) * dx + (y - ay) * dy + (t - at) * dt) / (dx * dx + dy * dy + dt * dt)); return hypot(x - ax - dx * h, y - ay - dy * h, t - at - dt * h) - mix(r0, r1, h); };
const ell = (x, y, t, cx, cy, ct, a, b, c) => { x -= cx; y -= cy; t -= ct; const k = hypot(x / a, y / b, t / c), g = hypot(x / a / a, y / b / b, t / c / c); return g < 1e-6 ? -min(a, b, c) : k * (k - 1) / g; };
const box2 = (x, y, a, b, r = 0) => { const u = abs(x) - a + r, v = abs(y) - b + r; return min(max(u, v), 0) + hypot(max(u, 0), max(v, 0)) - r; };
const ext = (d, t, h, r) => { const a = d + r, b = abs(t) - h + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };
const rot = (x, y, a) => [x * cos(a) + y * sin(a), -x * sin(a) + y * cos(a)];
const tri = (x, y, pts) => { let d = 1e9, s = 1; const n = pts.length; for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, h = cl((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2); const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * sqrt(d); };
const heart = (x, y) => { x = abs(x); if (y + x > 1) return hypot(x - .25, y - .75) - .35355; const m = .5 * max(x + y, 0); return sqrt(min(x * x + (y - 1) ** 2, (x - m) ** 2 + (y - m) ** 2)) * Math.sign(x - y); };
const starPts = [...Array(10)].map((_, i) => { const a = PI / 2 + i * PI / 5, r = i % 2 ? .53 : 1.28; return [cos(a) * r, sin(a) * r]; });
export const SHAPES = {
  heart: { name: 'Heart', size: 0, b: [-1.35, -1.25, -.62, 1.35, 1.35, .62], f(x, y, t) { const s = 1.9, d = heart(x / s, (y + 1.02) / s) * s, u = cl(-d / .8), h = .1 + .4 * sqrt(1 - (1 - u) ** 2); let f = d > 0 ? hypot(d, max(abs(t) - .1, 0)) : max(d, (abs(t) - h) * .6); f = max(f, d); return f; } },
  star: { name: 'Barn star', size: 0, b: [-1.35, -1.2, -.6, 1.35, 1.4, .6], f(x, y, t) { const d = tri(x, y, starPts); return max(d, (abs(t) - .09 - max(-d, 0) * .92) * .72); } },
  key: { name: 'Old key', size: 0, b: [-1.55, -.75, -.4, 1.5, .75, .4], f(x, y, t) {
    let f = 9; for (let i = 0; i < 3; i++) { const a = PI + (i - 1) * 1.75, cx = -.92 + cos(a) * .33, cy = sin(a) * .36; f = sU(f, hypot(hypot(x - cx, y - cy) - .22, t) - .09, .06); }
    f = sU(f, hypot(x + .84, y, t) - .15, .08); f = sU(f, cap(x, y, t, -.8, 0, 0, 1.3, 0, 0, .115), .06); for (const c of [-.42, -.27, 1.02]) f = sU(f, max(hypot(y, t) - .19, abs(x - c) - .045), .05);
    const e = min(box2(x - 1.0, y + .33, .22, .3, .03), 9), n = max(-box2(x - 1.0, y + .47, .05, .13), -box2(x - .82, y + .3, .07, .045), -box2(x - 1.18, y + .3, .07, .045)); return min(f, ext(max(e, n), t, .085, .03)); } },
  paw: { name: 'Paw medal', size: 0, b: [-1.2, -1.2, -.4, 1.2, 1.6, .4], f(x, y, t) {
    const r = hypot(x, y); let f = ext(r - 1.1, t, .13, .05); f = min(f, hypot(max(abs(r - 1.02) - .05, 0), max(abs(t) - .19, 0)) - .035); f = min(f, hypot(hypot(x, y - 1.28) - .19, t) - .085); const a = abs(t) - .1, q = (cx, cy, p, l, w) => { const [u, v] = rot(x - cx, y - cy, p); return ell(u, v, a, 0, 0, 0, w, l, .17); };
    f = sU(f, sU(q(0, -.24, 0, .27, .36), sU(q(-.22, -.38, .5, .2, .2), q(.22, -.38, -.5, .2, .2), .1), .12), .04); for (const [cx, cy, p] of [[-.55, .08, .5], [-.23, .42, .15], [.23, .42, -.15], [.55, .08, -.5]]) f = sU(f, q(cx, cy, p, .24, .165), .04); return f; } },
  horseshoe: { name: 'Horseshoe', size: 1, b: [-1.6, -1.75, -.4, 1.6, 1.6, .4], f(x, y, t) {
    const ax = abs(x), r = hypot(x, y), a = atan2(y, ax), w = .34 - .05 * cl(-y); let d = y > -.2 ? abs(r - 1.12) - w : 9; const px = 1.1 - .16 * cl((-y - .2) / 1.2) ** 1.5; d = min(d, y < 0 ? max(abs(ax - px) - w, -y - 1.5) : 9); let f = ext(d, t, .2, .07); f = min(f, ext(box2(ax - .98, y + 1.45, .3, .15, .06), t, .29, .06));
    const g = y > 0 ? abs(r - 1.16) : hypot(ax - px - .03, 0), len = y > 0 ? 1 : cl((y + 1.05) * 8); if (len > .5 && a < 1.25) f = sS(f, hypot(g, abs(t) - .235) - .1, .05); for (const q of [.95, .45, -.02]) { const hx = cos(q) * 1.16, hy = sin(q) * 1.16; f = sS(f, hypot(ax - hx, y - hy) - .06, .04); } f = sS(f, hypot(ax - 1.11, y + .52) - .06, .04); return f * .9; } },
  gear: { name: 'Gear', size: 1, b: [-1.62, -1.62, -.45, 1.62, 1.62, .45], f(x, y, t) {
    const r = hypot(x, y), a = atan2(y, x), n = 14, s = cos(a * n); const tooth = 1.25 + .24 * cl(s * 2.2 + .5 - (r - 1.25) * 2.2); let d = (r - tooth) * .72; let f = ext(d, t, .22, .04); const sec = PI / 3, q = ((a % sec) + sec * 1.5) % sec - sec / 2, sx = r * cos(q), sy = abs(r * sin(q)); const hole = max(r - .98, .47 - r, .13 + .06 * r - r * sin(PI / 6 - abs(q))); f = max(f, -(hole)); if (r < 1.02 && r > .4) f = max(f, abs(t) - .14);
    f = min(f, ext(r - .46, t, .33, .05)); return max(f, -max(r - .2, -9), -box2(x, y - .2, .055, .09)) * .95; } },
  skull: { name: 'Skull', size: 1, b: [-1.2, -1.5, -.75, 1.2, 1.35, .8], f(x, y, t) {
    const a = abs(x); let f = ell(a, y, t, 0, .35, -.02, 1.08, .92, .72); f = sU(f, ell(a, y, t, .52, -.22, .12, .38, .3, .42), .22); f = sU(f, ext(box2(a, y + .62, .46, .42, .16), t - .1, .4, .2), .22); f = sU(f, ext(box2(a, y + 1.12, .42, .2, .14), t - .1, .36, .16), .1); f = sU(f, ell(a, y, t, .43, .2, .52, .34, .09, .16), .12);
    f = sS(f, ell(a, y, t, .43, -.08, .66, .29, .25, .42), .09); const [u, v] = rot(a - .1, y + .45, -.35); f = sS(f, ell(u, v, t, 0, 0, .56, .1, .2, .26), .05); f = sS(f, ell(a, y, t, .98, -.1, .3, .16, .4, .4), .2);
    const tx = (a + .085) % .17 - .085; if (a < .46) { f = max(f, -max(abs(tx) < .001 ? -.0 : -(abs(abs(tx) - .085) - .012) * -1, abs(y + .92) - .19, .34 - t)); f = max(f, -max(abs(y + .93 + a * a * .12) - .018, .32 - t)); } return f * .85; } },
  duck: { name: 'Duck', size: 1, b: [-1.75, -1.15, -.8, 1.65, 1.6, .8], f(x, y, t) {
    const a = abs(t); let f = ell(x, y, t, .05, -.35, 0, 1.25, .72, .72); f = sU(f, ell(x, y, t, .95, .0, 0, .5, .3, .34), .3); f = sU(f, cap(x, y, t, 1.05, .05, 0, 1.38, .32, 0, .2, .07), .16); f = sU(f, hypot(x + .62, y - .72, t) - .6, .22); let b = ell(x, y, t, -1.28, .66, 0, .36, .085, .27); b = sU(b, ell(x, y, t, -1.22, .54, 0, .26, .07, .2), .03); f = sU(f, b, .06);
    let w = ell(x, y, a, .22, -.2, .66, .62, .36, .14); w = sU(w, ell(x, y, a, .62, -.05, .6, .4, .2, .12), .12); f = sU(f, w, .05); f = sS(f, abs(hypot(x + .86, y - .86) - .1) + max(.4 - a, 0) - .012, .03); f = sU(f, hypot(x + .86, y - .86, a - .52) - .075, .02); return max(f, -y - 1.02) * .92; } },
  dagger: { name: 'Dagger', size: 2, b: [-2.7, -.85, -.42, 2.75, .85, .42], f(x, y, t) {
    const bx = cl((x + .95) / 3.55), w = .36 * (1 - .28 * bx) * sqrt(cl((2.62 - x) / .95)), ay = abs(y); let f = max((ay * .5 + abs(t) * 1.0 - w * .5) * .8, x - 2.62, -x - 1.0); f = sS(f, cap(x, ay, abs(t), -1.2, 0, .2, 1.05, 0, .19, .085), .04); f = max(f, ay - w * .84);
    let g = cap(x, ay, t, -1.0, 0, 0, -.93, .62, 0, .15, .1); g = sU(g, hypot(x + .9, ay - .68, t) - .14, .05); f = min(f, g); f = min(f, cap(x, y, t, -2.05, 0, 0, -1.1, 0, 0, .145 + .035 * sin(x * 28 + atan2(t, y)) ** 2 + .03 * sin((x + 1.1) * 3.3 + 3.1))); f = sU(f, hypot(x + 2.3, y, t * 1.1) - .26, .06); f = min(f, hypot(x + 2.57, y, t) - .08); return f * .85; } },
  dino: { name: 'T. rex', size: 2, b: [-2.7, -1.65, -.75, 2.65, 1.65, .75], f(x, y, t) {
    const a = abs(t); let f = ell(...rot(x + .3, y - .1, -.28), t, 0, 0, 0, .95, .58, .48); const tail = [[.3, 0, .4], [1.0, -.12, .27], [1.7, -.02, .16], [2.45, .28, .05]]; for (let i = 0; i < 3; i++) f = sU(f, cap(x, y, t, tail[i][0], tail[i][1], 0, tail[i + 1][0], tail[i + 1][1], 0, tail[i][2], tail[i + 1][2]), .12);
    f = sU(f, cap(x, y, t, -.95, .35, 0, -1.4, .95, 0, .36, .27), .2); let hd = ell(...rot(x + 1.72, y - 1.12, .08), t, 0, 0, 0, .56, .3, .29); hd = sU(hd, ext(box2(x + 2.1, y - 1.05, .3, .19, .1), t, .22, .1), .14); hd = sU(hd, cap(x, y, t, -1.45, .87, 0, -2.2, .7, 0, .17, .09), .06); f = sU(f, hd, .14); f = sU(f, hypot(x + 1.72, y - 1.33, a - .2) - .1, .06); f = sS(f, hypot(x + 1.78, y - 1.3, a - .3) - .06, .02); f = sS(f, hypot(x + 2.3, y - 1.14, a - .19) - .035, .02);
    f = sU(f, ell(...rot(x - .05, y + .3, .25), a, 0, 0, .34, .36, .55, .2), .12); f = sU(f, cap(x, y, a, -.12, -.6, .36, .3, -1.0, .36, .2, .11), .1); f = sU(f, cap(x, y, a, .3, -1.0, .36, .02, -1.42, .36, .11, .1), .06); f = sU(f, cap(x, y, a, .08, -1.48, .36, -.45, -1.52, .36, .12, .075), .06);
    f = sU(f, cap(x, y, a, -1.0, .02, .32, -1.32, -.2, .36, .1, .06), .06); f = sU(f, cap(x, y, a, -1.32, -.2, .36, -1.52, -.06, .36, .055, .035), .03); for (let i = 0; i < 9; i++) { const u = i / 8, px = mix(-1.25, 1.75, u), py = u < .45 ? mix(1.1, .62, u / .45) : mix(.62, .1, (u - .45) / .55); f = sU(f, cap(x, y, t, px, py - .1, 0, px + .1, py + .13 - .05 * u, 0, .1, .02), .05); }
    f = max(f, -y - 1.58); for (let i = 0; i < 5; i++) { f = min(f, cap(x, y, a, -2.28 + i * .15, .93, .14, -2.28 + i * .15, .82, .14, .04, .012)); } return f * .88; } },
  anchor: { name: 'Anchor', size: 1, b: [-2.2, -1.75, -.45, 2.2, 1.75, .45], f(x, y, t) {
    const [u, v] = [y, x]; // lies on its side in the box
    const ax = abs(v), yy = -u; let f = hypot(hypot(ax, yy - 1.72) - .24, t) - .085; f = sU(f, cap(ax, yy, t, 0, 1.45, 0, 0, -1.4, 0, .14, .21), .06); f = sU(f, cap(ax, yy, t, 0, 1.02, 0, .82, 1.02, 0, .13, .085), .05); f = min(f, hypot(ax - .88, yy - 1.02, t) - .145); const r = hypot(ax, yy + .05), an = atan2(yy + .05, ax); let arc = an > -PI / 2 && an < -.12 ? hypot(r - 1.38, t) - (.19 - .07 * (an + PI / 2) / 1.4) : 9; arc = min(arc, hypot(ax - 1.37, yy + .21, t) - .12); f = sU(f, arc, .1);
    const [p, q] = rot(ax - 1.33, yy + .22, .12); f = min(f, ext(tri(p, q, [[-.42, -.08], [.02, .52], [.34, -.1], [-.02, -.0]]) - .03, t, .16, .05)); f = sU(f, ell(ax, yy, t, 0, -1.5, 0, .3, .2, .22), .08); return f * .9; } },
  car: { name: 'Old racer', size: 2, b: [-2.55, -.95, -.82, 2.55, 1.05, .82], f(x, y, t) {
    const a = abs(t), tp = x < 0 ? .34 + .1 * cl((x + 2.1) / 1.5) : .44 - .3 * cl((x - .7) / 1.6) ** 1.6; let f = ext(max(box2(x + .02, y, 2.15, tp, .16)), t, tp * .95, .24) * .85; f = max(f, -box2(x + 2.2, y, .09, .24, .05) * 1); f = sU(f, ell(x, y, t, .92, .4, 0, .75, .32, .2), .12); f = sS(f, ell(x, y, t, .22, .5, 0, .36, .26, .26), .05); f = sU(f, hypot(x - .3, y - .66, t) - .21, .03); f = min(f, cap(x, y, a, -.12, .46, 0, -.2, .64, .16, .03)); 
    for (const s of [-1.25, 1.2]) { const r = hypot(x - s, y + .36); f = min(f, hypot(max(abs(r - .43) - .02, 0), max(abs(a - .61) - .05, 0)) - .1); f = min(f, max(r - .4, abs(a - .6) - .045)); f = min(f, hypot(r, max(abs(a - .62) - .06, 0)) - .1); f = max(f, -max(abs(abs(r - .25)) - .04, .635 - a)); f = min(f, cap(x, y, a, s, -.36, 0, s, -.36, .6, .07)); f = sU(f, cap(x, y, a, s, -.36, 0, s, -.1, 0, .12), .1); }
    for (let i = 0; i < 5; i++) f = max(f, -max(abs(x + 1.55 - i * .16) - .022, abs(y - .03) - .15, .33 - a)); f = min(f, cap(x, y, a, -.75, -.08, .43, 1.6, -.14, .4, .06)); return f; } },
};
export const ORDER = ['heart', 'star', 'key', 'paw', 'horseshoe', 'gear', 'skull', 'duck', 'anchor', 'dagger', 'dino', 'car'];
// Turn a distance function into a smooth mesh (surface nets), lying flat: x stays, thickness is up, the picture's up is away from you.
export function net(f, b, h) {
  const nx = Math.ceil((b[3] - b[0]) / h) + 3, ny = Math.ceil((b[4] - b[1]) / h) + 3, nz = Math.ceil((b[5] - b[2]) / h) + 3, V = new Float32Array(nx * ny * nz), X = i => b[0] + (i - 1) * h, Y = j => b[1] + (j - 1) * h, Z = k => b[2] + (k - 1) * h, B = 6, hd = B * h * .5 * 1.733;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = f(X(i0 + B / 2 - .5), Y(j0 + B / 2 - .5), Z(k0 + B / 2 - .5)), far = abs(c) > hd * 1.7;
    for (let k = k0; k < min(nz, k0 + B); k++) for (let j = j0; j < min(ny, j0 + B); j++) for (let i = i0; i < min(nx, i0 + B); i++) V[i + nx * (j + ny * k)] = far ? c : f(X(i), Y(j), Z(k));
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], Nn = [], I = [], sx = 1, sy = nx, sz = nx * ny, C = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + sy * j + sz * k; let m = 0; for (let c = 0; c < 8; c++) if (V[o + C[c]] < 0) m |= 1 << c; if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [p, q] of E) { if (((m >> p) & 1) === ((m >> q) & 1)) continue; const u = V[o + C[p]], w = V[o + C[q]], s = u / (u - w); x += mix(p & 1, q & 1, s); y += mix(p >> 1 & 1, q >> 1 & 1, s); z += mix(p >> 2 & 1, q >> 2 & 1, s); n++; }
    x = X(i) + x / n * h; y = Y(j) + y / n * h; z = Z(k) + z / n * h; let gx, gy, gz, l; const e = h * .55;
    for (let r = 0; r < 2; r++) { gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); l = hypot(gx, gy, gz) || 1; if (!r) { const s = cl(f(x, y, z) / (l / (2 * e)), -h * .5, h * .5); x -= gx / l * s; y -= gy / l * s; z -= gz / l * s; } }
    id[o] = P.length / 3; P.push(x, z, -y); Nn.push(gx / l, gz / l, -gy / l);
  }
  const q4 = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = i + sy * j + sz * k, s = V[o] < 0; if (s !== V[o + sx] < 0) q4(id[o - sy - sz], id[o - sz], id[o], id[o - sy], s); if (s !== V[o + sy] < 0) q4(id[o - sx - sz], id[o - sx], id[o], id[o - sz], s); if (s !== V[o + sz] < 0) q4(id[o - sx - sy], id[o - sy], id[o], id[o - sx], s); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Nn, 3)); g.setIndex(I); return g;
}
const cache = {};
export function shapeGeo(key, h = .028) {
  const k = key + h; if (cache[k]) return cache[k]; const s = SHAPES[key], g = net((x, y, t) => s.f(x, y, t), s.b, h); g.computeBoundingBox(); const bb = g.boundingBox; g.translate(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2); g.computeBoundingBox(); g.computeBoundingSphere(); return cache[k] = g;
}
// The channels the metal runs through: a round well under the pour hole, a runner to the shape, and the tall sprue above it.
// ex, ez: where the shape's side is; px: where the hole is; top: how high the sprue goes (0 = only the part below the parting line)
export function gateGeo(ex, ez, px, top, r) {
  const s = Math.sign(px), a = ex - s * .14, b = [min(a, px) - .7, -.75, -.5, max(a, px) + .7, .75, top + .1];
  const g = net((x, y, t) => { let f = max(hypot(x - px, y) - r * 1.35, abs(t + .16) - .2) ; f = sU(f, max(box2(x - (a + px) / 2, y, abs(px - a) / 2, .15, .06), abs(t + .06) - .15), .06); if (top) { const k = cl(t / top); f = sU(f, max(hypot(x - px, y) - r * (.8 + .35 * k) - (s > 0 ? .28 * cl((t - top + .32) / .32) : 0), -t - .1, t - top), .05); } return f * .9; }, b, .045); g.translate(0, 0, ez); return g;
}
// which spot on each side sticks out furthest: the runner joins there
export function sides(g) { const p = g.attributes.position, L = [9, 0], R = [-9, 0]; for (let i = 0; i < p.count; i++) { if (abs(p.getY(i)) > .16) continue; const x = p.getX(i), z = p.getZ(i); if (x < L[0]) { L[0] = x; L[1] = z; } if (x > R[0]) { R[0] = x; R[1] = z; } } return { L, R }; }
