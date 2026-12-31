// Everything you see is drawn here with canvas paths: sky, clouds, ships, pilots, sparks.
export const TAU = Math.PI * 2;
export const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',')})`; };
export const seeded = (n) => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const oval = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); c.fill(); };
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
export const INK = '#17324a', FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Trebuchet MS", system-ui, sans-serif';

export function starPath(c, x, y, r, n = 5, inner = .48, a = -Math.PI / 2) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const q = a + i * Math.PI / n, d = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } c.closePath(); }
export function boltPath(c, x, y, s) { c.beginPath(); [[.15, -1], [-.6, .12], [-.08, .12], [-.2, 1], [.62, -.22], [.08, -.22], [.42, -1]].forEach(([a, b], i) => (i ? c.lineTo(x + a * s, y + b * s) : c.moveTo(x + a * s, y + b * s))); c.closePath(); }

// Writes a number, '25%', or a stacked fraction like '3/4' or '1 1/4', centred on x, y. Returns its width.
export function label(c, v, x, y, size, align = 'center', draw = true) {
  const m = String(v).match(/^(?:(\d+) )?(\d+)\/(\d+)$/), font = (z) => { c.font = `900 ${z}px ${FONT}`; }; c.textBaseline = 'middle'; c.textAlign = 'center';
  if (!m) { font(size); const w = c.measureText(v).width; if (draw) c.fillText(v, align === 'left' ? x + w / 2 : x, y); return w; }
  const z = size * .72; font(size); const w0 = m[1] ? c.measureText(m[1]).width + size * .12 : 0; font(z); const w1 = Math.max(c.measureText(m[2]).width, c.measureText(m[3]).width) + size * .12, w = w0 + w1; if (!draw) return w;
  const l = align === 'left' ? x : x - w / 2, u = l + w0 + w1 / 2; c.fillText(m[2], u, y - z * .5); c.fillText(m[3], u, y + z * .58); c.fillRect(u - w1 / 2, y - size * .035, w1, size * .08); if (m[1]) { font(size); c.fillText(m[1], l + (w0 - size * .12) / 2, y); } return w;
}

/* ---------- places under the storm ---------- */
// top, middle and bottom of the clear sky, then far, middle and near land
const DAY = [
  { sky: ['#4cb8e8', '#a5e0ee', '#fdf3cf'], land: ['#8ccfb5', '#5db57c', '#2f8f5f'], kind: 'hills' },
  { sky: ['#2fa9dc', '#8adbe8', '#fff0c2'], land: ['#58b9d6', '#2f93bf', '#1c6f9f'], kind: 'sea' },
  { sky: ['#5a9fe6', '#b7dcf5', '#ffe9d6'], land: ['#a9c4e6', '#6f93c9', '#3f659f'], kind: 'peaks' },
  { sky: ['#38a5cf', '#ffd99a', '#ffb77a'], land: ['#f0a26b', '#d6744a', '#a84a3a'], kind: 'mesas' },
  { sky: ['#53b4e8', '#c8ebea', '#fff2c9'], land: ['#a4d3cc', '#e98f6b', '#3d8a86'], kind: 'town' },
  { sky: ['#ff8f70', '#ffc27a', '#fff0b8'], land: ['#d98a80', '#a55f7a', '#5f3f6b'], kind: 'peaks' },
];
const NIGHT = [
  { sky: ['#1d2f6f', '#4a6fb5', '#f2b8a0'], land: ['#4f6fa3', '#2f5a86', '#1a3f63'], kind: 'hills' },
  { sky: ['#16285f', '#2f6a9f', '#8fd6cf'], land: ['#2f7f9f', '#1d5f86', '#123f63'], kind: 'sea' },
  { sky: ['#1a2a63', '#3f8f9f', '#b8f0c2'], land: ['#4f8f9f', '#2d6480', '#173c5c'], kind: 'peaks' },
  { sky: ['#2a2a66', '#a0578c', '#ffb48a'], land: ['#a05a7f', '#6f3b66', '#40264f'], kind: 'mesas' },
  { sky: ['#182a63', '#3a5fa3', '#f0c08f'], land: ['#4a659c', '#2c4678', '#172d54'], kind: 'town' },
  { sky: ['#141f55', '#2a8f8f', '#9ff0b0'], land: ['#3a7f8f', '#235a75', '#112f4f'], kind: 'peaks' },
];
export const place = (lv) => (lv.world.night ? NIGHT : DAY)[lv.i % 6];
const W = 1600, H = 420;
const bands = new Map();
function band(pl, li, night) {
  const key = pl.sky[0] + li; if (bands.has(key)) return bands.get(key);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), rnd = seeded(77 + li * 991 + pl.kind.length * 13), col = pl.land[li];
  // ridges are sums of whole waves, so the strip repeats without a seam
  const wave = (n) => { const w = Array.from({ length: n }, (_, i) => [i + 1 + Math.floor(rnd() * 2), rnd() * TAU, 1 / (i + 1.4)]); return (x) => w.reduce((s, [f, p, a]) => s + Math.sin(x / W * TAU * f + p) * a, 0); };
  const ridge = (base, amp, n) => { const f = wave(n); return (x) => base - f(x) * amp; };
  const fill = (f, step = 8) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += step) c.lineTo(x, f(x)); c.lineTo(W, H); c.fill(); };
  const g = c.createLinearGradient(0, 60, 0, H); g.addColorStop(0, mix(col, '#ffffff', night ? .06 : .16)); g.addColorStop(1, col); c.fillStyle = g;
  const lit = night ? '#ffe08a' : '#fff6dc';
  if (pl.kind === 'hills') { const f = ridge([190, 250, 320][li], [46, 40, 26][li], 4); fill(f); c.fillStyle = mix(col, INK, .16); for (let i = 0; i < [16, 22, 20][li]; i++) { const x = 30 + rnd() * (W - 60), s = [9, 14, 24][li] * (.7 + rnd() * .7), y = f(x) + 3; if (rnd() < .5) { c.fillRect(x - s * .1, y - s, s * .2, s); circle(c, x, y - s * 1.5, s * .8); circle(c, x + s * .55, y - s * 1.1, s * .55); circle(c, x - s * .55, y - s * 1.1, s * .55); } else poly(c, [[x, y - s * 3], [x - s * .75, y], [x + s * .75, y]]); } }
  if (pl.kind === 'sea') { const y = [240, 290, 350][li]; if (!li) { c.fillStyle = mix(col, INK, .25); oval(c, 420, y + 6, 190, 42); oval(c, 1230, y + 6, 130, 60); c.fillStyle = '#f7efe0'; poly(c, [[405, 86], [435, 86], [444, 206], [396, 206]]); c.fillStyle = '#e4573f'; c.fillRect(401, 116, 38, 20); c.fillRect(398, 158, 44, 20); c.fillRect(402, 66, 36, 22); poly(c, [[398, 66], [442, 66], [420, 42]]); c.fillStyle = '#ffe28a'; c.fillRect(409, 70, 22, 14); c.fillStyle = g; }
    fill((x) => y + Math.sin(x / W * TAU * (22 - li * 5)) * (3 + li * 3)); c.strokeStyle = mix(col, '#ffffff', .4); c.lineWidth = 3; c.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = 20 + rnd() * (W - 100), q = y + 18 + rnd() * (H - y - 20); c.globalAlpha = .55; c.beginPath(); c.moveTo(x, q); c.quadraticCurveTo(x + 14, q - 7, x + 30 + rnd() * 24, q); c.stroke(); } c.globalAlpha = 1;
    if (li === 1) for (const [x, s] of [[260, 1], [870, .8], [1330, 1.2]]) { c.fillStyle = '#fff4dc'; poly(c, [[x, y - 78 * s], [x, y - 10], [x + 46 * s, y - 10]]); c.fillStyle = '#ff9d6b'; poly(c, [[x - 6, y - 62 * s], [x - 6, y - 10], [x - 34 * s, y - 10]]); c.fillStyle = '#7a3b3f'; poly(c, [[x - 42 * s, y - 6], [x + 52 * s, y - 6], [x + 34 * s, y + 12], [x - 28 * s, y + 12]]); } }
  if (pl.kind === 'peaks') { if (li < 2) { const n = [7, 9][li], base = [300, 350][li], step = W / n; for (let i = 0; i < n; i++) { const x = (i + .5) * step, h = [200, 150][li] * (.62 + rnd() * .5), w = step * .78, k = rnd() * .3 - .15; for (const X of [x - W, x, x + W]) { c.fillStyle = g; poly(c, [[X - w, base + 40], [X + k * w, base - h], [X + w, base + 40]]); c.fillStyle = mix(col, INK, .13); poly(c, [[X + k * w, base - h], [X + w, base + 40], [X + w * .15, base + 40], [X + w * .12, base - h * .35]]); c.fillStyle = mix(col, '#ffffff', .72); const q = .3, l = lerp(k * w, -w, q), r = lerp(k * w, w, q), yy = lerp(base - h, base + 40, q); poly(c, [[X + k * w, base - h], [X + l, yy], [X + lerp(l, r, .3), yy - 14], [X + lerp(l, r, .5), yy + 8], [X + lerp(l, r, .72), yy - 12], [X + r, yy]]); } } c.fillStyle = g; c.fillRect(0, base + 38, W, H); } else { const f = ridge(340, 20, 3); fill(f); c.fillStyle = mix(col, INK, .2); for (let i = 0; i < 46; i++) { const x = 20 + rnd() * (W - 40), s = 14 + rnd() * 16, y = f(x) + 6; poly(c, [[x, y - s * 2.6], [x - s * .7, y], [x + s * .7, y]]); } } }
  if (pl.kind === 'mesas') { const base = [250, 300, 350][li], n = [5, 4, 0][li]; fill(ridge(base, 12, 3)); for (let i = 0; i < n; i++) { const x = (i + .5) * W / n + (rnd() - .5) * 60, w = 70 + rnd() * 70, h = [120, 160][li] * (.6 + rnd() * .5); c.fillStyle = g; poly(c, [[x - w, base + 20], [x - w * .8, base - h], [x + w * .8, base - h], [x + w, base + 20]]); c.fillStyle = mix(col, INK, .12); c.fillRect(x - w * .84, base - h * .72, w * 1.68, 10); c.fillRect(x - w * .9, base - h * .42, w * 1.8, 8); } if (li === 2) { c.fillStyle = mix(col, INK, .3); c.strokeStyle = c.fillStyle; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = 70 + i * 172 + rnd() * 50, s = .7 + rnd() * .5; c.lineWidth = 17 * s; c.beginPath(); c.moveTo(x, 366); c.lineTo(x, 366 - 84 * s); c.stroke(); c.lineWidth = 11 * s; c.beginPath(); c.moveTo(x, 366 - 30 * s); c.lineTo(x + 24 * s, 366 - 34 * s); c.lineTo(x + 24 * s, 366 - 60 * s); c.moveTo(x, 366 - 42 * s); c.lineTo(x - 23 * s, 366 - 46 * s); c.lineTo(x - 23 * s, 366 - 68 * s); c.stroke(); } } }
  if (pl.kind === 'town') { if (li === 1) { let x = 0; const roofs = night ? ['#4b3f78', '#3a5a8a', '#6a4274'] : ['#d9604f', '#3f7fa8', '#e0a13f'], walls = night ? ['#33508a', '#2b4478', '#3d4f8f'] : ['#ffe7c2', '#f9cdb0', '#fff4de']; while (x < W - 40) { const w = Math.min(W - x, 58 + rnd() * 50), h = 70 + rnd() * 90, y = 340 - h, k = Math.floor(rnd() * 3); c.fillStyle = walls[k]; c.fillRect(x, y, w, h + 90); c.fillStyle = roofs[Math.floor(rnd() * 3)]; if (rnd() < .7) poly(c, [[x - 5, y + 2], [x + w / 2, y - 36], [x + w + 5, y + 2]]); else c.fillRect(x - 3, y - 10, w + 6, 13); for (let a = x + 12; a < x + w - 16; a += 24) for (let b = y + 16; b < 330; b += 32) { c.fillStyle = rnd() < (night ? .7 : .35) ? lit : night ? '#1c3160' : '#8fb9c4'; c.fillRect(a, b, 12, 16); } x += w; } c.fillStyle = mix(pl.land[2], '#ffffff', .1); c.fillRect(0, 338, W, H); } else if (!li) fill(ridge(230, 34, 4)); else { const f = ridge(362, 12, 3); fill(f); c.fillStyle = mix(col, INK, .18); for (let i = 0; i < 24; i++) { const x = 20 + rnd() * (W - 40), s = 14 + rnd() * 12; circle(c, x, f(x) - s * .3, s); circle(c, x + s, f(x), s * .7); } } }
  bands.set(key, cv); return cv;
}
const cloudShape = (c, x, y, s) => { c.beginPath(); for (const [a, b, r] of [[-1.5, .1, .55], [-.8, -.3, .75], [.1, -.55, .95], [1, -.2, .7], [1.6, .12, .5]]) { c.moveTo(x + a * s + r * s, y + b * s); c.arc(x + a * s, y + b * s, r * s, 0, TAU); } c.rect(x - 1.6 * s, y - .1 * s, 3.3 * s, .72 * s); c.fill(); };
const farStars = Array.from({ length: 90 }, ((r) => () => [r(), r() * .62, .6 + r() * 1.5, r() * TAU])(seeded(5)));
const clouds = Array.from({ length: 9 }, ((r) => (_, i) => ({ x: (i + r() * .6) / 9, y: r(), s: .6 + r() * .8, v: .5 + r() }))(seeded(21)));

// clear goes from 0 (full storm) to 1 (blue sky, or stars on the night side)
export function sky(c, w, h, t, lv, clear, o = {}) {
  const pl = place(lv), night = lv.world.night, g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pl.sky[0]); g.addColorStop(.55, pl.sky[1]); g.addColorStop(.9, pl.sky[2]); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const sx = w * .76, sy = lerp(h * .72, h * (night ? .2 : .23), clear), sr = Math.min(w, h) * .085, up = clamp(clear * 1.4 - .25);
  if (night) { c.fillStyle = '#fff'; for (const [x, y, r, p] of farStars) { c.globalAlpha = clear * (.55 + .45 * Math.sin(t * 1.6 + p)); circle(c, x * w, y * h, r); } if (clear > .5) { c.globalCompositeOperation = 'screen'; for (let i = 0; i < 3; i++) { c.globalAlpha = (clear - .5) * .55; c.fillStyle = ['#2fd6a0', '#4aa8e0', '#b07be0'][i]; c.beginPath(); for (let x = 0; x <= w; x += 24) c.lineTo(x, h * (.16 + i * .07) + Math.sin(x / w * 5 + t * .3 + i * 2) * h * .07); for (let x = w; x >= 0; x -= 24) c.lineTo(x, h * (.24 + i * .07) + Math.sin(x / w * 5 + t * .3 + i * 2 + .5) * h * .09); c.fill(); } c.globalCompositeOperation = 'source-over'; } }
  c.globalAlpha = up; if (!night) { c.save(); c.translate(sx, sy); c.rotate(t * .06); c.fillStyle = 'rgba(255,248,205,.3)'; for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [[-sr * .25, 0], [sr * .25, 0], [sr * .7, sr * 4.4], [-sr * .7, sr * 4.4]]); } c.restore(); c.fillStyle = 'rgba(255,244,190,.55)'; circle(c, sx, sy, sr * 1.35); c.fillStyle = '#ffd84d'; circle(c, sx, sy, sr); } else { c.fillStyle = 'rgba(255,248,214,.16)'; circle(c, sx, sy, sr * 1.6); c.fillStyle = '#fff3cf'; circle(c, sx, sy, sr); c.fillStyle = 'rgba(214,190,140,.4)'; circle(c, sx - sr * .3, sy - sr * .2, sr * .2); circle(c, sx + sr * .25, sy + sr * .3, sr * .27); circle(c, sx + sr * .35, sy - sr * .35, sr * .12); }
  if (!night && clear > .85) { c.globalAlpha = (clear - .85) / .15 * .6; const R = Math.max(w * .42, h * .6); c.lineWidth = R * .035; ['#ff6b5a', '#ffa64d', '#ffe066', '#6fd08c', '#4fb3e8', '#9a7be0'].forEach((k, i) => { c.strokeStyle = k; c.beginPath(); c.arc(w * .36, h * .98, R - i * R * .035, Math.PI, TAU); c.stroke(); }); }
  c.globalAlpha = 1; const go = o.scroll ?? t * 40, sc = clamp(h / 900, .55, 1.25), bh = H * sc, bw = W * sc;
  for (let i = 0; i < 3; i++) { const im = band(pl, i, night), off = -((go * [.18, .42, .9][i] * sc) % bw); for (let x = off; x < w; x += bw) c.drawImage(im, x, h - bh + 14, bw + 1, bh); if (!i) for (const k of clouds) { c.fillStyle = mix(night ? '#9fb4dc' : '#ffffff', '#5f7288', (1 - clear) * .8); c.globalAlpha = night ? .35 : .8; const s = h * .05 * k.s, x = ((k.x * (w + s * 8) - go * .22 * k.v) % (w + s * 8) + w + s * 8) % (w + s * 8) - s * 4; cloudShape(c, x, h * (.1 + k.y * .4), s); c.globalAlpha = 1; } }
  const storm = 1 - clear; if (storm > .01) { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgba(24,42,66,${storm * .93})`); q.addColorStop(.6, `rgba(46,78,104,${storm * .8})`); q.addColorStop(1, `rgba(26,50,72,${storm * .72})`); c.fillStyle = q; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 2; r++) { c.fillStyle = r ? '#2c4660' : '#3c5a75'; const s = h * (.13 - r * .02), n = Math.ceil(w / (s * 1.5)) + 3, ds = (go * (.3 + r * .25)) % (s * 1.5); for (let i = -1; i < n; i++) { const k = i + Math.floor(go * (.3 + r * .25) / (s * 1.5)), x = i * s * 1.5 - ds, y = lerp(-s * 2.6, -s * r * .45, storm) + Math.sin(k * 2.3 + r) * s * .14; c.beginPath(); c.arc(x, y, s * (.92 + .16 * Math.sin(k * 1.7)), 0, TAU); c.arc(x + s * .72, y - s * .12, s * .7, 0, TAU); c.fill(); } }
    c.strokeStyle = `rgba(190,222,240,${storm * .34})`; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); const n = Math.floor(w / 13 * storm); for (let i = 0; i < n; i++) { const x = ((i * 137.5 - t * 260) % (w + 120) + w + 120) % (w + 120) - 20, y = ((i * 91.7 + t * (760 + (i % 5) * 60)) % (h + 80)) - 40; c.moveTo(x, y); c.lineTo(x - 7, y + 24); } c.stroke(); }
}

/* ---------- number clouds ---------- */
const TINT = [['#fff7ec', '#ffc9a8'], ['#f0fbff', '#a8d8f0'], ['#f4fff0', '#b0e0b8'], ['#fff3fb', '#eab8dc']];
const puffPath = (c, r, t) => { c.beginPath(); const n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU + .2, d = r * (.76 + .025 * Math.sin(t * 3 + i * 2)), q = r * (.4 + .06 * Math.sin(i * 5)); c.moveTo(Math.cos(a) * d * 1.06 + q, Math.sin(a) * d * .82); c.arc(Math.cos(a) * d * 1.06, Math.sin(a) * d * .82, q, 0, TAU); } c.moveTo(r * .9, 0); c.ellipse(0, 0, r * .9, r * .72, 0, 0, TAU); };
export function puff(c, x, y, r, n, o = {}) {
  const t = o.t || 0; c.save(); c.translate(x, y + Math.sin(t * 2.2) * r * .06); c.scale(o.sx || 1, o.sy || 1); if (o.rot) c.rotate(o.rot); c.globalAlpha = o.alpha ?? 1;
  if (o.glow) { c.fillStyle = `rgba(255,226,102,${.34 + .16 * Math.sin(t * 7)})`; circle(c, 0, 0, r * 1.62); c.fillStyle = 'rgba(255,240,170,.5)'; circle(c, 0, 0, r * 1.36); }
  if (o.aim) { c.strokeStyle = '#fff'; c.lineWidth = Math.max(3, r * .07); c.setLineDash([r * .42, r * .25]); c.lineDashOffset = -t * r * .6; c.beginPath(); c.ellipse(0, 0, r * 1.36, r * 1.17, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
  const [a, b] = o.sad ? ['#b9c6d2', '#7f94a8'] : TINT[(o.tint || 0) % 4], g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(.25, a); g.addColorStop(1, b);
  c.save(); c.translate(0, r * .09); c.fillStyle = 'rgba(18,40,62,.24)'; puffPath(c, r, t); c.fill(); c.restore(); c.fillStyle = g; puffPath(c, r, t); c.fill();
  const ey = -r * .52, bl = (t * .35 + (o.tint || 0) * .3) % 1 > .95; c.fillStyle = INK; for (const s of [-1, 1]) { oval(c, s * r * .27, ey, r * .085, bl ? r * .02 : r * .12); if (!bl) { c.fillStyle = '#fff'; circle(c, s * r * .27 - r * .03, ey - r * .045, r * .035); c.fillStyle = INK; } }
  c.strokeStyle = INK; c.lineWidth = Math.max(1.6, r * .05); c.lineCap = 'round'; c.beginPath(); if (o.sad) c.arc(0, ey + r * .24, r * .09, Math.PI * 1.15, Math.PI * 1.85); else c.arc(0, ey + r * .05, r * .1, Math.PI * .15, Math.PI * .85); c.stroke(); c.fillStyle = 'rgba(255,120,110,.35)'; for (const s of [-1, 1]) oval(c, s * r * .48, ey + r * .13, r * .1, r * .065);
  c.fillStyle = INK; const fr = String(n).includes('/'), z = r * (fr ? .84 : .92), q = label(c, n, 0, 0, z, 'center', false); label(c, n, 0, r * (fr ? .22 : .3), z * Math.min(1, r * 1.5 / q)); c.restore();
}
export function boltCloud(c, x, y, r, t) { c.save(); c.translate(x, y); c.rotate(Math.sin(t * 5) * .15); c.fillStyle = 'rgba(255,214,77,.35)'; circle(c, 0, 0, r * 1.45); c.fillStyle = '#fffaf0'; puffPath(c, r, t); c.fill(); c.fillStyle = '#ffb21a'; boltPath(c, 0, 0, r * .72); c.fill(); c.restore(); }

// The storm cloud at the end of each side of the map
export function boss(c, x, y, r, t, hurt, left) {
  c.save(); c.translate(x + (hurt ? Math.sin(t * 60) * r * .06 : 0), y + Math.sin(t * 1.3) * r * .07); const g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, hurt ? '#9fb4c6' : '#6b829a'); g.addColorStop(1, '#2d4259'); c.fillStyle = 'rgba(14,26,42,.3)'; puffPath(c, r * 1.13, t * .5); c.fill(); c.fillStyle = g; puffPath(c, r, t * .5); c.fill();
  c.fillStyle = '#ffd84d'; for (const [a, b, s] of [[-.5, .95, .24], [.05, 1.06, .3], [.55, .93, .22]]) { boltPath(c, a * r, b * r + Math.sin(t * 6 + a * 9) * r * .04, s * r); c.fill(); }
  for (const s of [-1, 1]) { c.fillStyle = '#fff8e6'; oval(c, s * r * .33 - r * .08, -r * .12, r * .19, r * (left < .35 ? .2 : .16)); c.fillStyle = INK; circle(c, s * r * .33 - r * .15, -r * .1, r * .075); c.strokeStyle = INK; c.lineWidth = r * .075; c.lineCap = 'round'; c.beginPath(); const k = left < .35 ? -.1 : .12; c.moveTo(s * r * .5 - r * .08, -r * (.34 + k)); c.lineTo(s * r * .14 - r * .08, -r * (.34 - k)); c.stroke(); }
  c.lineWidth = r * .06; c.beginPath(); if (left < .35) c.ellipse(-r * .08, r * .32, r * .13, r * .1, 0, 0, TAU); else c.arc(-r * .08, r * .52, r * .24, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); c.restore();
}

/* ---------- pilots ---------- */
export const PILOTS = [['fox', 'Fox'], ['frog', 'Frog'], ['owl', 'Owl'], ['cat', 'Cat'], ['bunny', 'Bunny'], ['panda', 'Panda'], ['axo', 'Axolotl'], ['robot', 'Robot']];
const eyes = (c, x, y, r, col = INK) => { for (const s of [-1, 1]) { c.fillStyle = col; oval(c, s * x, y, r, r * 1.18); c.fillStyle = '#fff'; circle(c, s * x - r * .3, y - r * .42, r * .36); } };
const smile = (c, y, r, w = 3.4) => { c.strokeStyle = INK; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(0, y, r, Math.PI * .15, Math.PI * .85); c.stroke(); };
// about 100 units wide, centred on the face
export function head(c, id, x, y, s, o = {}) {
  c.save(); c.translate(x, y); c.scale(s, s); if (o.tilt) c.rotate(o.tilt);
  if (id === 'fox') { for (const k of [-1, 1]) { c.fillStyle = '#e8702a'; poly(c, [[k * 46, -4], [k * 44, -62], [k * 8, -34]]); c.fillStyle = '#4a2a2a'; poly(c, [[k * 41, -26], [k * 40, -52], [k * 22, -36]]); } c.fillStyle = '#f0813a'; oval(c, 0, 0, 48, 41); c.fillStyle = '#fff3e2'; oval(c, -23, 17, 21, 19, .5); oval(c, 23, 17, 21, 19, -.5); oval(c, 0, 24, 15, 15); eyes(c, 19, 2, 6); c.fillStyle = INK; oval(c, 0, 17, 7, 5); smile(c, 21, 9); }
  if (id === 'frog') { c.fillStyle = '#5bb85a'; circle(c, -26, -32, 18); circle(c, 26, -32, 18); oval(c, 0, 4, 50, 38); c.fillStyle = '#c9efa5'; oval(c, 0, 20, 38, 20); c.fillStyle = '#fff'; circle(c, -26, -33, 12.5); circle(c, 26, -33, 12.5); c.fillStyle = INK; circle(c, -24, -32, 7); circle(c, 24, -32, 7); c.strokeStyle = INK; c.lineWidth = 3.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-30, 10); c.quadraticCurveTo(0, 32, 30, 10); c.stroke(); c.fillStyle = 'rgba(255,120,110,.4)'; oval(c, -36, 6, 7, 5); oval(c, 36, 6, 7, 5); }
  if (id === 'owl') { c.fillStyle = '#7a5a9e'; poly(c, [[-46, -10], [-42, -58], [-6, -34]]); poly(c, [[46, -10], [42, -58], [6, -34]]); oval(c, 0, 0, 48, 44); c.fillStyle = '#e9d9f5'; circle(c, -19, -1, 21); circle(c, 19, -1, 21); c.fillStyle = '#ffd35c'; circle(c, -19, -1, 13.5); circle(c, 19, -1, 13.5); c.fillStyle = INK; circle(c, -19, -1, 7.5); circle(c, 19, -1, 7.5); c.fillStyle = '#fff'; circle(c, -21.5, -4, 2.8); circle(c, 16.5, -4, 2.8); c.fillStyle = '#ff9d3f'; poly(c, [[-8, 10], [8, 10], [0, 25]]); }
  if (id === 'cat') { for (const k of [-1, 1]) { c.fillStyle = '#56657d'; poly(c, [[k * 46, 0], [k * 42, -56], [k * 8, -34]]); c.fillStyle = '#f5a8b0'; poly(c, [[k * 38, -24], [k * 37, -44], [k * 21, -34]]); } c.fillStyle = '#66778f'; oval(c, 0, 0, 48, 40); c.fillStyle = '#edf2f7'; oval(c, 0, 20, 22, 15); eyes(c, 20, -1, 7, '#1b3a2a'); c.fillStyle = '#f07f8c'; poly(c, [[-5, 11], [5, 11], [0, 17]]); c.strokeStyle = INK; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.arc(-6, 18, 6, 0, Math.PI * .9); c.moveTo(12, 18); c.arc(6, 18, 6, 0, Math.PI * .9); c.stroke(); c.strokeStyle = '#edf2f7'; c.lineWidth = 2; for (const k of [-1, 1]) for (const d of [-4, 5]) { c.beginPath(); c.moveTo(k * 28, 18 + d * .4); c.lineTo(k * 54, 15 + d * 1.6); c.stroke(); } }
  if (id === 'bunny') { for (const k of [-1, 1]) { c.fillStyle = '#f7ead9'; oval(c, k * 19, -56, 12, 34, k * .16); c.fillStyle = '#f7b3b3'; oval(c, k * 19, -54, 5.5, 23, k * .16); } c.fillStyle = '#fbf1e4'; oval(c, 0, 0, 45, 40); c.fillStyle = '#fff'; circle(c, -10, 19, 13); circle(c, 10, 19, 13); eyes(c, 20, -3, 6.5); c.fillStyle = '#f0808c'; oval(c, 0, 11, 5.5, 4); c.fillStyle = '#fff'; c.strokeStyle = '#d8c6b0'; c.lineWidth = 1.5; c.beginPath(); c.rect(-6, 24, 6, 9); c.rect(0, 24, 6, 9); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,120,110,.35)'; oval(c, -34, 11, 7, 5); oval(c, 34, 11, 7, 5); }
  if (id === 'panda') { c.fillStyle = '#26323f'; circle(c, -36, -31, 16); circle(c, 36, -31, 16); c.fillStyle = '#fff'; oval(c, 0, 0, 49, 42); c.fillStyle = '#26323f'; oval(c, -20, 0, 13, 16, .45); oval(c, 20, 0, 13, 16, -.45); eyes(c, 18.5, -1, 5.5, '#0d151d'); oval(c, 0, 14, 6.5, 4.6); c.fillStyle = '#26323f'; oval(c, 0, 14, 6.5, 4.6); smile(c, 17, 9); }
  if (id === 'axo') { c.strokeStyle = '#e4568a'; c.lineCap = 'round'; for (const k of [-1, 1]) for (const [a, l] of [[-.75, 34], [-.25, 38], [.25, 32]]) { c.lineWidth = 9; c.beginPath(); c.moveTo(k * 38, a * 20); c.quadraticCurveTo(k * (44 + l * .5), a * 40 - 6, k * (38 + l), a * 52 - 12); c.stroke(); } c.fillStyle = '#ffb3cb'; oval(c, 0, 0, 48, 38); c.fillStyle = '#ffd3df'; oval(c, 0, 17, 30, 15); eyes(c, 27, -2, 5.5); smile(c, 6, 15, 3.6); c.fillStyle = 'rgba(240,80,120,.32)'; oval(c, -34, 11, 7, 5); oval(c, 34, 11, 7, 5); }
  if (id === 'robot') { c.strokeStyle = '#6f8494'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -36); c.lineTo(0, -56); c.stroke(); c.fillStyle = '#ff6b5a'; circle(c, 0, -60, 8); c.fillStyle = '#6f8494'; c.beginPath(); c.roundRect(-55, -13, 14, 26, 5); c.roundRect(41, -13, 14, 26, 5); c.fill(); c.fillStyle = '#b9ccd8'; c.beginPath(); c.roundRect(-46, -38, 92, 76, 20); c.fill(); c.fillStyle = '#16384c'; c.beginPath(); c.roundRect(-36, -22, 72, 44, 14); c.fill(); c.fillStyle = '#7df0d0'; c.beginPath(); c.roundRect(-23, -13, 12, 17, 6); c.roundRect(11, -13, 12, 17, 6); c.fill(); c.strokeStyle = '#7df0d0'; c.lineWidth = 3.6; c.lineCap = 'round'; c.beginPath(); c.arc(0, 6, 9, Math.PI * .15, Math.PI * .85); c.stroke(); }
  if (o.goggles !== false) { const y = id === 'frog' ? -14 : id === 'robot' ? -33 : -26, k = id === 'frog' ? .8 : 1; c.strokeStyle = '#7a4a2f'; c.lineWidth = 7; c.beginPath(); c.moveTo(-41, y + 5); c.quadraticCurveTo(0, y - 9, 41, y + 5); c.stroke(); for (const q of [-1, 1]) { c.fillStyle = '#f2c14e'; circle(c, q * 13.5 * k, y - 2, 12.5 * k); c.fillStyle = '#8fdcf0'; circle(c, q * 13.5 * k, y - 2, 8.6 * k); c.fillStyle = 'rgba(255,255,255,.75)'; oval(c, q * 13.5 * k - 3, y - 5, 3.4, 2, -.6); } }
  c.restore();
}

/* ---------- ships ---------- */
export const PAINT = [['#f2653f', '#b83c2c', '#ffe7b8'], ['#2f9fb8', '#1c6a86', '#fff0c9'], ['#f5b52e', '#c4811a', '#fffbe8'], ['#6fae4c', '#447a34', '#fff3c4'], ['#8a63c0', '#5a3d8c', '#ffd9e8'], ['#22405e', '#132941', '#ffcf5c']];
export const GEAR = {
  blaster: { name: 'Blaster', items: ['Pulse cannon', 'Star thrower', 'Thunder coil', 'Rainbow prism'], cost: [0, 30, 70, 130] },
  wings: { name: 'Wings', items: ['Swept wings', 'Double wings', 'Falcon wings', 'Dragonfly wings'], cost: [0, 30, 70, 130] },
  trail: { name: 'Trail', items: ['Vapor', 'Stars', 'Fire', 'Rainbow'], cost: [0, 20, 50, 90] },
  paint: { name: 'Paint', items: ['Ember', 'Lagoon', 'Honey', 'Meadow', 'Plum', 'Midnight'], cost: [0, 15, 15, 15, 15, 15] },
};
const RB = ['#ff6b5a', '#ffa64d', '#ffe066', '#6fd08c', '#4fb3e8', '#9a7be0'];
export function ship(c, x, y, s, kid, t, o = {}) {
  const [body, dark, cream] = PAINT[kid.gear.paint], w = kid.gear.wings, b = kid.gear.blaster, flap = Math.sin(t * (w === 3 ? 38 : w === 2 ? 7 : 3)), kick = (o.kick || 0) * 9;
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(o.rot || 0); c.lineCap = 'round';
  c.fillStyle = 'rgba(255,255,255,.55)'; oval(c, -101, 2, 5, 34 * Math.abs(Math.sin(t * 31)) + 5); c.fillStyle = '#8a5a3a'; c.beginPath(); c.roundRect(-106, -5, 14, 14, 5); c.fill(); // propeller
  const wing = (back) => { c.save(); c.translate(back ? 6 : -4, back ? -10 : 12); if (back) c.globalAlpha = .75; const m = back ? -1 : 1;
    if (w === 0) { c.fillStyle = back ? dark : cream; c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-34, m * 34, -14, m * (36 + flap * 2)); c.quadraticCurveTo(14, m * 34, 22, 0); c.fill(); c.strokeStyle = dark; c.lineWidth = 3.5; c.stroke(); }
    if (w === 1) for (const d of [0, 1]) { c.fillStyle = d ? body : cream; c.strokeStyle = dark; c.lineWidth = 4; if (d) { c.beginPath(); c.moveTo(-14, m * 12); c.lineTo(-18, m * 40); c.moveTo(14, m * 12); c.lineTo(10, m * 40); c.stroke(); } c.beginPath(); c.roundRect(-34 - d * 4, m * (d ? 36 : 6) - 7, 66, 14, 7); c.fill(); c.stroke(); }
    if (w === 2) for (let i = 4; i >= 0; i--) { c.fillStyle = i % 2 ? cream : mix(cream, body, .55); c.save(); c.rotate(-m * (.5 + i * .23 + flap * .16)); oval(c, -34 - i * 1.5, 0, 36, 10); c.restore(); }
    if (w === 3) for (const d of [0, 1]) { c.save(); c.rotate(-m * (.95 + d * .6 + flap * .12)); const g = c.createLinearGradient(-76, 0, 0, 0); g.addColorStop(0, 'rgba(150,240,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,.55)'); c.fillStyle = g; oval(c, -40, 0, 42, 12); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, 0); c.lineTo(-76, 0); c.stroke(); c.restore(); }
    c.restore(); };
  wing(true);
  c.fillStyle = dark; c.beginPath(); c.moveTo(-60, -10); c.quadraticCurveTo(-94, -34, -96, -58); c.quadraticCurveTo(-70, -56, -44, -20); c.fill(); // tail
  c.save(); c.translate(72 - kick, 2); // blaster
  if (b === 0) { c.fillStyle = '#f2c14e'; poly(c, [[-14, -9], [18, -10], [34, -21], [34, 21], [18, 10], [-14, 9]]); c.fillStyle = '#a8741c'; oval(c, 34, 0, 6, 21); }
  if (b === 1) { c.fillStyle = '#4a5f78'; c.beginPath(); c.roundRect(-12, -19, 46, 15, 6); c.roundRect(-12, 4, 46, 15, 6); c.fill(); c.fillStyle = '#ffd84d'; starPath(c, 36, -11, 12); c.fill(); starPath(c, 36, 12, 12); c.fill(); }
  if (b === 2) { c.fillStyle = '#33475f'; c.beginPath(); c.roundRect(-12, -9, 36, 18, 6); c.fill(); c.strokeStyle = '#ff9d3f'; c.lineWidth = 6; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(-1 + i * 11, 0, 4, 15, 0, 0, TAU); c.stroke(); } c.fillStyle = '#fff2a8'; circle(c, 32, 0, 11 + Math.sin(t * 20) * 1.6); }
  if (b === 3) { c.fillStyle = '#dfe9f2'; c.beginPath(); c.roundRect(-12, -10, 24, 20, 5); c.fill(); RB.forEach((k, i) => { c.fillStyle = k; const y0 = -20 + i * 6.7; poly(c, [[10, y0 * .5], [40, y0], [40, y0 + 6.7], [10, (y0 + 6.7) * .5]]); }); }
  c.restore();
  c.fillStyle = '#4a2f2a'; oval(c, 4, -25, 34, 13); head(c, kid.pilot, 4, -48, .56, { tilt: (o.rot || 0) * -.4 + Math.sin(t * 2.4) * .03 });
  const g = c.createLinearGradient(0, -34, 0, 40); g.addColorStop(0, mix(body, '#ffffff', .18)); g.addColorStop(.55, body); g.addColorStop(1, dark); c.fillStyle = g; c.beginPath(); c.moveTo(-92, -6); c.bezierCurveTo(-70, -26, -44, -27, -30, -26); c.quadraticCurveTo(4, -10, 38, -27); c.bezierCurveTo(66, -26, 84, -14, 84, 2); c.bezierCurveTo(84, 26, 40, 42, -4, 40); c.bezierCurveTo(-44, 38, -76, 20, -92, 10); c.fill();
  c.fillStyle = cream; c.beginPath(); c.moveTo(-72, 14); c.bezierCurveTo(-30, 26, 36, 26, 80, 13); c.bezierCurveTo(64, 35, 32, 41, -4, 40); c.bezierCurveTo(-34, 39, -58, 28, -72, 14); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 5; c.beginPath(); c.moveTo(48, -17); c.quadraticCurveTo(67, -14, 73, -3); c.stroke(); wing(false); c.restore();
}
export function shot(c, s, t) { const k = s.kind; c.save(); c.translate(s.x, s.y); if (k === 0) { c.fillStyle = 'rgba(180,240,255,.75)'; circle(c, 0, 0, 13); c.fillStyle = 'rgba(180,240,255,.5)'; circle(c, -24, 3, 8); circle(c, -42, -4, 5); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.stroke(); c.fillStyle = '#fff'; circle(c, -4, -5, 3); } if (k === 1) { c.rotate(t * 14); c.fillStyle = '#ffe066'; starPath(c, 0, 0, 19); c.fill(); c.fillStyle = '#fffbe0'; starPath(c, 0, 0, 9); c.fill(); } if (k === 2) { c.strokeStyle = '#ffd84d'; c.lineJoin = 'round'; for (const [w, q] of [[12, 'rgba(255,190,60,.55)'], [5, '#fffbe0']]) { c.lineWidth = w; c.strokeStyle = q; c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(-i * 18, (i % 2 ? 1 : -1) * (i ? 10 : 0)); c.stroke(); } } if (k === 3) RB.forEach((q, i) => { c.fillStyle = q; c.beginPath(); c.roundRect(-90 + Math.abs(i - 2.5) * 9, -15 + i * 5, 96 - Math.abs(i - 2.5) * 12, 5.4, 2); c.fill(); }); c.restore(); }

/* ---------- sparks ---------- */
export class Sparks {
  constructor() { this.p = []; }
  add(o) { if (this.p.length < 420) this.p.push({ vx: 0, vy: 0, g: 0, life: 1, t: 0, r: 6, rot: Math.random() * TAU, spin: (Math.random() - .5) * 8, kind: 'dot', ...o }); }
  burst(x, y, n, o, v = 320) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = v * (.25 + Math.random() * .75); this.add({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, ...o(i) }); } }
  step(dt) { for (const p of this.p) { p.t += dt; p.vy += p.g * dt; const f = Math.exp(-(p.drag || 0) * dt); p.vx *= f; p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt; } this.p = this.p.filter((p) => p.t < p.life); }
  draw(c, only) { for (const p of this.p) { if (only && !only(p)) continue; const k = p.t / p.life; c.globalAlpha = Math.min(1, (1 - k) * 1.8) * (p.a ?? 1); c.fillStyle = p.col; if (p.kind === 'dot') circle(c, p.x, p.y, p.r * (p.grow ? 1 + k * p.grow : 1 - k * .6)); else if (p.kind === 'ring') { c.strokeStyle = p.col; c.lineWidth = p.r * .16 * (1 - k); c.beginPath(); c.arc(p.x, p.y, p.r * (1 + k * 2.2), 0, TAU); c.stroke(); } else if (p.kind === 'text') { const s = Math.min(1, k * 7) * p.r; c.font = `900 ${s}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = s * .2; c.strokeStyle = INK; c.strokeText(p.s, p.x, p.y); c.fillText(p.s, p.x, p.y); } else { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); if (p.kind === 'star') { starPath(c, 0, 0, p.r); c.fill(); } else if (p.kind === 'bolt') { boltPath(c, 0, 0, p.r); c.fill(); } else c.fillRect(-p.r, -p.r * .45 * Math.cos(p.t * 9), p.r * 2, p.r * .9 * Math.cos(p.t * 9)); c.restore(); } } c.globalAlpha = 1; }
}
export const PARTY = RB;
