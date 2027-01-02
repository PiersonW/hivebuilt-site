// Flat drawings: the room behind, stickers, and the list of brow hairs.
import { rng } from './shape.js?v=37951fb'; import { browY, lipPath, lidPath } from './people.js?v=37951fb'; export { lipPath, lidPath }; 
const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const tint = (h, k) => { const c = rgb(h).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))); return `rgb(${c})`; };
// ---- behind the chair
let bg;
export function room(x, cam, L, W, H) {
  x.setTransform(1, 0, 0, 1, 0, 0); if (!bg || bg.w !== W || bg.h !== H) { bg = document.createElement('canvas'); bg.w = W; bg.h = H; const w = bg.width = Math.ceil(W / 2), h = bg.height = Math.ceil(H / 2), y = bg.getContext('2d'), g = y.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#cfeee6'); g.addColorStop(.7, '#f3f8ec'); g.addColorStop(1, '#fbe6d8'); y.fillStyle = g; y.fillRect(0, 0, w, h);
    const R = rng(4), m = Math.min(w, h * 1.2); for (let i = 0; i < 16; i++) { const X = R() * w, Y = R() * .75 * h, r = m * (.03 + R() * .07), q = y.createRadialGradient(X, Y, 0, X, Y, r), c = ['255,255,255', '255,214,196', '188,232,220', '255,240,196'][i % 4]; q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(.82, `rgba(${c},.42)`); q.addColorStop(1, `rgba(${c},0)`); y.fillStyle = q; y.fillRect(X - r, Y - r, r * 2, r * 2); } }
  x.drawImage(bg, 0, 0, W, H);
}
// brow hairs: kept ones make the shape, stray ones are for the tweezers
export function brows(c) { const R = rng(c.seed + 90), a = []; for (const s of [-1, 1]) { for (let i = 0; i < 430; i++) { const t = R(), X = .135 + t * .355, th = .030 * (t < .15 ? .75 + t * 1.6 : 1 - Math.pow((t - .15) / .85, 2) * .82), v = (R() - .5) * 2, Y = browY(c, s * X) + v * th * .8, an = mix(-1.05, .35, Math.min(1, t * 1.15)) + v * .3; a.push({ x: s * X, y: Y, dx: s * Math.cos(an) * .046, dy: Math.sin(an) * .046, w: .0030 + R() * .0018, keep: 1 }); }
    for (let i = 0; i < (c.uni ? 15 : 9); i++) { const t = R(), up = R() > .62 ? -1 : 1, X = .13 + t * .37, Y = browY(c, s * X) + up * (.052 + R() * .032); a.push({ x: s * X, y: Y, dx: s * (.018 + R() * .024), dy: (R() - .5) * .04, w: .0048, keep: 0 }); } } for (let i = 0; i < (c.uni ? 34 : 5); i++) a.push({ x: (R() - .5) * .19, y: browY(c, .13) + .017 + (R() - .5) * (c.uni ? .055 : .07), dx: (R() - .5) * .03, dy: -.012 - R() * .028, w: .0050, keep: 0 }); return a; }
export const TOPS = ['#ff8fa3', '#3aa99f', '#f2b134', '#4f7fd9', '#2f3440'];
const star = (x, X, Y, r, n = 5, k = .48, a0 = -Math.PI / 2) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i % 2 ? r * k : r; x.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); } x.closePath(); }, heart = (x, X, Y, r) => { x.beginPath(); x.moveTo(X, Y + r); x.bezierCurveTo(X - r * 1.7, Y - r * .1, X - r * .9, Y - r * 1.25, X, Y - r * .4); x.bezierCurveTo(X + r * .9, Y - r * 1.25, X + r * 1.7, Y - r * .1, X, Y + r); x.closePath(); };
export const STICKERS = ['heart', 'star', 'gem', 'flower', 'pearl', 'butterfly'];
export function sticker(x, k, X, Y, r, a = 0) {
  x.save(); x.translate(X, Y); x.rotate(a); x.lineJoin = 'round'; const sh = (c) => { x.save(); x.shadowColor = 'rgba(50,20,30,.45)'; x.shadowBlur = 5; x.shadowOffsetY = 2; x.fillStyle = c; x.fill(); x.restore(); }, gr = (a, b) => { const g = x.createLinearGradient(-r, -r, r, r); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  if (k === 'heart') { heart(x, 0, 0, r); sh(gr('#ff8da6', '#e0315d')); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(-r * .45, -r * .4, r * .22, r * .13, -.7, 0, TAU); x.fill(); }
  else if (k === 'star') { star(x, 0, 0, r * 1.1); sh(gr('#fff0a0', '#f0a51e')); }
  else if (k === 'gem') { star(x, 0, 0, r, 4, .72, 0); sh(gr('#dffcff', '#3bb4d8')); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = r * .07; x.beginPath(); x.rect(-r * .35, -r * .35, r * .7, r * .7); for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.moveTo(p * r * .35, q * r * .35); x.lineTo(p * r * .5, q * r * .5); } x.stroke(); }
  else if (k === 'flower') { x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.moveTo(Math.cos(a) * r * .6 + r * .42, Math.sin(a) * r * .6); x.arc(Math.cos(a) * r * .6, Math.sin(a) * r * .6, r * .42, 0, TAU); } sh('#fff'); x.beginPath(); x.arc(0, 0, r * .34, 0, TAU); x.fillStyle = '#f5b92e'; x.fill(); }
  else if (k === 'pearl') { x.beginPath(); x.arc(0, 0, r * .55, 0, TAU); const g = x.createRadialGradient(-r * .2, -r * .22, 0, 0, 0, r * .6); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#f4e9e6'); g.addColorStop(1, '#b8a7b4'); sh(g); }
  else { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * r * .5, -r * 1.3, s * r * 1.5, -r * .9, s * r * .9, 0); x.bezierCurveTo(s * r * 1.2, r * .7, s * r * .4, r * .9, 0, 0); sh(gr('#8be0d2', '#2f8fd0')); } x.fillStyle = '#26354a'; x.beginPath(); x.ellipse(0, 0, r * .09, r * .5, 0, 0, TAU); x.fill(); } x.restore(); }
// what is stuck to the face. P gives the place on screen, s is the size of one unit
export function features(x, D, L, W, H, P, s) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); if (L.under) L.under(x); x.setTransform(D, 0, 0, D, 0, 0); for (const k of L.stickers) { const [X, Y, v] = P(k.x, k.y); if (v > .1) { x.save(); x.translate(X, Y); x.scale(Math.min(1, .25 + v * .8), 1); sticker(x, k.k, 0, 0, k.r * s, k.a); x.restore(); } } x.setTransform(1, 0, 0, 1, 0, 0); }
