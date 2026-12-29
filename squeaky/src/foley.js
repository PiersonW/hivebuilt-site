// Recorded-style sounds, worked out sample by sample from what really makes the noise: air bursting out of a bubble, grains
// letting go of each other, something soft and sticky folding, wax breaking. Each function fills a buffer once; audio.js plays it.
const R = Math.random, rr = (a, b) => a + (b - a) * R(), lg = (a, b) => a * (b / a) ** R(), TAU = Math.PI * 2;
// one small thing ringing and dying away: f in Hz, tau in seconds, bend = how far the pitch slides
function ring(d, sr, at, f, tau, a, bend = 0, wrap = false) { const n = Math.min(Math.ceil(tau * 7 * sr), wrap ? d.length : d.length - at), up = Math.max(1, sr * .00025); let p = R() * TAU; for (let i = 0; i < n; i++) { const e = Math.exp(-i / sr / tau); p += TAU * f * (1 + bend * (1 - e)) / sr; d[(at + i) % d.length] += a * e * Math.min(1, i / up) * Math.sin(p); } }
// a puff of air, darker or brighter by lp (0 to 1)
function puff(d, sr, at, tau, a, lp) { const n = Math.min(Math.ceil(tau * 7 * sr), d.length - at), up = Math.max(1, sr * .0002); let y = 0; for (let i = 0; i < n; i++) { y += ((R() * 2 - 1) - y) * lp; d[at + i] += a * y * Math.exp(-i / sr / tau) * Math.min(1, i / up); } }
function level(d, peak) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; }
function rms(d, to, top = .95) { let e = 0; for (const v of d) e += v * v; const k = to / Math.sqrt(e / d.length || 1); for (let i = 0; i < d.length; i++) { const v = d[i] * k; d[i] = Math.tanh(v / top) * top; } return d; }
// slow uneven swell between 0 and 1 that repeats cleanly, for clumping. hz = how often it changes
function swell(n, sr, hz, pow) { const k = Math.max(4, Math.round(n / sr * hz)), p = Array.from({ length: k }, () => R() ** pow), o = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * k, a = Math.floor(x), f = x - a, s = f * f * (3 - 2 * f); o[i] = p[a % k] * (1 - s) + p[(a + 1) % k] * s; } return o; }
export const FOLEY = {
  // bubble wrap: the film gives way, a pinch of air escapes, and the little hollow rings "pock"
  bubble: { n: 7, s: .22, f(d, sr) { const f = lg(760, 1250); puff(d, sr, 0, .0011, .9, .75); puff(d, sr, 20, .004, .55, .28); ring(d, sr, 0, f, .0062, 1, -.16); ring(d, sr, 0, f * rr(1.75, 2.1), .0032, .42, -.10); ring(d, sr, 0, f * .36, .011, .62, -.2); for (let i = 0, k = 2 + R() * 4; i < k; i++) ring(d, sr, Math.floor(rr(.014, .10) * sr), lg(1800, 4200), rr(.0006, .0016), rr(.03, .10)); level(d, .9); } },
  // pressing film that has already popped: soft crackles, nothing sharp
  film: { n: 5, s: .2, f(d, sr) { for (let i = 0; i < 16; i++) ring(d, sr, Math.floor(R() ** 1.4 * .13 * sr), lg(1300, 4200), rr(.0005, .002), R() ** 2 * .8); level(d, .8); } },
  // kinetic sand under a knife. fine = the steady soft crunch, coarse = the clumps parting
  fine: { n: 1, s: 3.2, loop: true, f(d, sr) { const n = d.length, w = swell(n, sr, 21, 1.3); let y = 0, z = 0; for (let i = 0; i < n; i++) { y += ((R() * 2 - 1) - y) * .20; z += (y - z) * .5; d[i] = z * .55 * (.25 + .75 * w[i]); } for (let i = 0; i < 8200; i++) { const at = Math.floor(R() * n); if (R() > .12 + w[at]) continue; ring(d, sr, at, lg(480, 2900), rr(.0006, .0022), .10 + R() ** 4 * 1.1, 0, true); } rms(d, .17); } },
  coarse: { n: 1, s: 3.7, loop: true, f(d, sr) { const n = d.length, w = swell(n, sr, 13, 2); for (let i = 0; i < 1500; i++) { const at = Math.floor(R() * n); if (R() > .05 + w[at]) continue; const f = lg(260, 1050); ring(d, sr, at, f, rr(.002, .006), .15 + R() ** 3, -.1, true); if (R() < .5) ring(d, sr, at, f * rr(2.2, 3.1), rr(.0008, .002), .1 + R() ** 3 * .6, 0, true); } rms(d, .14); } },
  // a slice flopping over: a soft pat, then crumbs
  flop: { n: 4, s: .4, f(d, sr) { puff(d, sr, 0, .022, 1.5, .10); puff(d, sr, 0, .010, .6, .30); ring(d, sr, 0, 185, .024, .5, -.3); ring(d, sr, 0, 430, .010, .28, -.2); for (let i = 0; i < 90; i++) ring(d, sr, Math.floor(R() ** 2 * .26 * sr), lg(500, 2800), rr(.0006, .002), R() ** 3 * .30); level(d, .9); } },
  // squishy: breathy noise pushed through two soft moving throats, in uneven gulps. That is what makes a squelch
  squelch: { n: 6, s: .42, f(d, sr) { squelch(d, sr, .34, rr(7, 11), 1); level(d, .85); } },
  goo: { n: 1, s: 3.4, loop: true, f(d, sr) { squelch(d, sr, 0, 13, 0); const k = Math.floor(sr * .05), n = d.length; for (let i = 0; i < k; i++) { const e = i / k; d[i] *= e; d[n - 1 - i] *= e; } rms(d, .15); } },
  // the squishy filling back up
  refill: { n: 2, s: .9, f(d, sr) { let y = 0, z = 0, w = 0; const n = d.length; for (let i = 0; i < n; i++) { const t = i / n, c = .05 + .22 * t; y += ((R() * 2 - 1) - y) * c; z += (y - z) * c; w += (z - w) * .012; d[i] = (z - w) * Math.sin(Math.PI * t ** .7) ** 1.5 * 2; } ring(d, sr, Math.floor(n * .80), 340, .035, .10, .5); level(d, .75); } },
  // wax: one clean break, then the pieces grinding
  crack: { n: 8, s: .26, f(d, sr) { const f = lg(1100, 1900); puff(d, sr, 0, .0007, .8, .85); ring(d, sr, 0, f, .0034, .9, -.05); ring(d, sr, 0, f * rr(2.1, 2.7), .0018, .6); ring(d, sr, 0, f * .42, .006, .45); for (let i = 0, k = 9 + R() * 16; i < k; i++) { const at = Math.floor(R() ** 1.7 * .15 * sr), a = R() ** 2 * .55 * Math.exp(-at / sr / .07); ring(d, sr, at, lg(1400, 5200), rr(.0006, .0022), a); if (R() < .35) ring(d, sr, at, lg(500, 1000), .003, a * .8); } level(d, .9); } },
  grind: { n: 1, s: 3.1, loop: true, f(d, sr) { const n = d.length, w = swell(n, sr, 17, 2.4); for (let i = 0; i < 1300; i++) { const at = Math.floor(R() * n); if (R() > .04 + w[at]) continue; const f = lg(900, 4300); ring(d, sr, at, f, rr(.0007, .0028), .1 + R() ** 4 * 1.3, 0, true); if (R() < .3) ring(d, sr, at, f * .4, .004, .2 + R() ** 3 * .5, 0, true); } rms(d, .11); } },
  // spinner against the edge: hollow plastic
  bonk: { n: 4, s: .25, f(d, sr) { const f = rr(360, 430); puff(d, sr, 0, .0012, .7, .5); ring(d, sr, 0, f, .026, .8, -.06); ring(d, sr, 0, f * 2.13, .014, .5, -.03); ring(d, sr, 0, f * 3.6, .007, .32); level(d, .9); } },
};
function squelch(d, sr, end, hz, fade) {
  const n = d.length, e = new Float32Array(n), N = end ? Math.floor(end * sr) : n; let at = 0; while (at < N) { const len = Math.floor(sr / hz * rr(.35, 1.1)), a = rr(.35, 1) * (fade ? (1 - at / N) ** .6 : 1); for (let i = 0; i < len && at + i < n; i++) { const t = i / len; e[at + i] = a * Math.sin(Math.PI * t ** .55) ** 2; } at += Math.floor(len * rr(.75, 1.3)); }
  const F = [[rr(300, 420), rr(620, 900), 5, 1], [rr(900, 1200), rr(1500, 2100), 6, .55]], st = F.map(() => [0, 0]); let ph = R() * 9, y = 0, slow = 0; for (let i = 0; i < n; i++) { ph += TAU * hz * .55 / sr; slow += (e[i] - slow) * .004; y += ((R() * 2 - 1) - y) * .45; const x = y * e[i]; let o = 0; F.forEach(([lo, hi, q, g], k) => { const f = lo + (hi - lo) * (.5 + .5 * Math.sin(ph + k * .7)) * (.35 + .65 * Math.min(1, slow * 1.6)), c = 2 * Math.sin(Math.PI * f / sr), s = st[k]; s[0] += c * s[1]; const h = x - s[0] - s[1] / q; s[1] += c * h; o += s[1] * g; }); d[i] = o + x * .06; }
}
