// The people in the chair: real 3D heads with photo skin (see ../people/CREDITS.txt). Loads one, and answers questions about the
// face: how far forward the skin is at x,y, and where the lips, lids and brows are. y goes down, z comes towards you.
const I = { I16: Int16Array, U16: Uint16Array, U8: Uint8Array, I8: Int8Array }, cl = (v, a, b) => v < a ? a : v > b ? b : v;
const pic = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture ' + u)); i.src = u; });
const cache = new Map();
export async function load(c, V = '') {
  if (cache.has(c.id)) return Object.assign(c, { M: cache.get(c.id) });
  const d = new URL(`../people/${c.id}/`, import.meta.url).href, [b, skin, nrm, map] = await Promise.all([fetch(d + 'data.bin' + V).then((r) => { if (!r.ok) throw new Error('head ' + r.status); return r.arrayBuffer(); }), pic(d + 'skin.jpg' + V), pic(d + 'nrm.jpg' + V), pic(d + 'map.png' + V)]);
  const n = new DataView(b).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in M.parts) { const [o, len, t] = M.parts[k]; M[k] = new I[t](b.slice(4 + n + o, 4 + n + o + len * I[t].BYTES_PER_ELEMENT)); }
  M.skin = skin; M.nrm = nrm; M.map = map; const q = document.createElement('canvas'); q.width = q.height = 512; const x = q.getContext('2d', { willReadFrequently: true }); x.drawImage(map, 0, 0); M.px = x.getImageData(0, 0, 512, 512).data;
  // the lowest point of each ear, for earrings
  M.lobe = [-1, 1].map((s) => { let best = null; for (let i = 0; i < M.pos.length; i += 3) { const X = M.pos[i] / 8000, Y = M.pos[i + 1] / 8000, Z = M.pos[i + 2] / 8000; if (X * s > Math.abs(M.ear[0]) * .84 && Y < .45 && Math.abs(Z - M.ear[2]) < .3 && (!best || Y > best[1])) best = [X, Y, Z]; } return best || [s * .8, .2, 0]; });
  if (cache.size > 1) cache.delete(cache.keys().next().value); cache.set(c.id, M); c.M = M; return c; }
const at = (c, x, y, k) => { const i = Math.floor((x + 1) * 256), j = Math.floor((y + 1) * 256); return i < 0 || j < 0 || i > 511 || j > 511 ? 0 : c.M.px[(j * 512 + i) * 4 + k]; };
export const open = (c, x, y) => at(c, x, y, 1) > 127;                          // where foam and the mask can go
export const room = (c, x, y) => at(c, x, y, 1) < 90 ? 0 : at(c, x, y, 2) / 1500; // how far the nearest eye, lip, brow or edge is
export function zAt(c, x, y) { const n = c.M.zn, z = c.M.z, u = cl((x + 1) / 2 * n - .5, 0, n - 1.001), v = cl((y + 1) / 2 * n - .5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return ((z[o] * (1 - a) + z[o + 1] * a) * (1 - b) + (z[o + n] * (1 - a) + z[o + n + 1] * a) * b) / 8000; }
export const browY = (c, x) => { const b = c.M.brow, t = cl((Math.abs(x) - .13) / .02, 0, b.length - 1.001), i = t | 0; return b[i] + (b[i + 1] - b[i]) * (t - i); };
const path = (ls, f) => { const p = new Path2D(); for (const l of ls) { l.forEach((q, i) => { const [x, y] = f(q, l); i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
export const lipPath = (c) => path(c.M.lips, (q) => q);
export const lidPath = (c) => path(c.M.lids, (q, l) => { if (!l.m) { const X = l.map((v) => v[0]), Y = l.map((v) => v[1]); l.m = [(Math.min(...X) + Math.max(...X)) / 2, Math.max(...Y)]; } return [l.m[0] + (q[0] - l.m[0]) * 1.16, l.m[1] + (q[1] - l.m[1]) * 1.32 + .012]; });
// turning the head: yaw then nod, around the middle of the skull
export const OY = -.1; export function turn(a, b) { const s = Math.sin(a), k = Math.cos(a), t = Math.sin(b), q = Math.cos(b); return (x, y, z) => { const X = x * k + z * s, Z = z * k - x * s, Y = y - OY; return [X, Y * q + Z * t + OY, Z * q - Y * t]; }; }
// the whole body as a distance field, so hair can lie on it
const NX = 49, NY = 57, NZ = 43, G = .07;
export function sdf(c, x, y, z) { const S = c.M.sdf, a = (x + 1.68) / G, b = (y + 1.75) / G, d = (z + 1.72) / G, A = cl(a, 0, NX - 1.001), B = cl(b, 0, NY - 1.001), D = cl(d, 0, NZ - 1.001), i = A | 0, j = B | 0, k = D | 0, u = A - i, v = B - j, w = D - k, o = (k * NY + j) * NX + i, p = o + NX, q = o + NX * NY, r = q + NX; return (((S[o] * (1 - u) + S[o + 1] * u) * (1 - v) + (S[p] * (1 - u) + S[p + 1] * u) * v) * (1 - w) + ((S[q] * (1 - u) + S[q + 1] * u) * (1 - v) + (S[r] * (1 - u) + S[r + 1] * u) * v) * w) / 200 + (Math.abs(a - A) + Math.abs(b - B) + Math.abs(d - D)) * G; }
export function slope(c, x, y, z) { const e = .05, a = sdf(c, x + e, y, z) - sdf(c, x - e, y, z), b = sdf(c, x, y + e, z) - sdf(c, x, y - e, z), d = sdf(c, x, y, z + e) - sdf(c, x, y, z - e), l = Math.hypot(a, b, d) || 1; return [a / l, b / l, d / l]; }
