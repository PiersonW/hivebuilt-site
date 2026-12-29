// The face's shape, shared by the shader (face.js) and the drawing code. Units: the face is about 1.4 wide and 2 tall, 0,0 is
// between the eyes and the nose, y goes down.
export const CLIENTS = [
  { id: 'rosie', name: 'Rosie', skin: [.93, .73, .62], lip: [.80, .42, .42], hair: '#a4552c', eye: '#4b8f6a', brow: '#7a4327', freckles: 1, wide: 1, jaw: .3, nose: 1, noseL: 0, lips: 1, ear: 1, robe: '#fff4ee', style: 'long', seed: 3 },
  { id: 'amara', name: 'Amara', skin: [.50, .31, .22], lip: [.50, .23, .22], hair: '#2a1c18', eye: '#5b3418', brow: '#1f1410', freckles: 0, wide: 1, jaw: .27, nose: 1.14, noseL: 0, lips: 1.25, ear: 1, robe: '#fff4ee', style: 'buns', seed: 11 },
  { id: 'mei', name: 'Mei', skin: [.95, .79, .66], lip: [.82, .45, .44], hair: '#1d1a20', eye: '#4a2c1a', brow: '#2b2222', freckles: 0, wide: 1.02, jaw: .34, nose: .95, noseL: 0, lips: .95, ear: 1, robe: '#fff4ee', style: 'bob', seed: 23 },
  { id: 'sofia', name: 'Sofia', skin: [.78, .56, .42], lip: [.70, .35, .34], hair: '#4a2a1a', eye: '#7a4b22', brow: '#3a2116', freckles: 0, wide: .98, jaw: .3, nose: 1.05, noseL: .01, lips: 1.1, ear: 1, robe: '#fff4ee', style: 'tails', seed: 37 },
  { id: 'grub', name: 'Grub the troll', skin: [.52, .68, .38], lip: [.36, .46, .26], hair: '#c9486f', eye: '#d98a1c', brow: '#7c2743', freckles: 1, wide: 1.08, jaw: .16, nose: 1.6, noseL: .02, lips: 1.15, ear: 1.7, robe: '#fff4ee', style: 'long', seed: 51, uni: 1 },
];
export const EYE = { x: .30, y: -.13, w: .155, h: .088 };
const pw = Math.pow, ab = Math.abs;
// 0 in the middle of the face, 1 at its edge
export function dist(c, x, y) { const u = x / (.70 * c.wide); if (y < -.1) return Math.hypot(u, (y + .1) / .97); const t = (y + .1) / 1.03; return pw(pw(ab(u) / (1 - c.jaw * .72 * t * t), 2.35) + pw(t, 2.35), 1 / 2.35); }
export const MOUTH = { w: .205, y: .485 };
export function lipEdges(c, t, smile) { // t from -1 to 1 across the mouth: [top, middle, bottom]
  const k = Math.max(0, 1 - t * t), m = MOUTH.y + .012 - (.012 + .035 * smile) * t * t, bow = 1 - .26 * Math.exp(-pw(t / .13, 2)) + .1 * Math.exp(-pw((ab(t) - .26) / .16, 2));
  return [m - .056 * c.lips * pw(k, .8) * bow, m, m + .074 * c.lips * pw(k, .62)]; }
export const mouthW = (smile) => MOUTH.w * (1 + .12 * smile);
export const inLips = (c, x, y, smile = 0, grow = 0) => { const t = x / (mouthW(smile) + grow); if (ab(t) >= 1) return false; const e = lipEdges(c, t, smile); return y > e[0] - grow && y < e[2] + grow; };
export const browY = (x) => { const u = (ab(x) - .13) / .36; return -.315 - .075 * Math.sin(Math.min(1, Math.max(0, u)) * 2.35) + .02 * u; };
export const inBrow = (x, y, g = 0) => ab(x) > .12 - g && ab(x) < .5 + g && ab(y - browY(x)) < .035 + g;
export const inEye = (x, y, g = 0) => pw((ab(x) - EYE.x) / (EYE.w + g), 2) + pw((y - EYE.y) / (EYE.h + g), 2) < 1;
// where foam and the face mask can go
export const open = (c, x, y) => dist(c, x, y) < .955 && y > -.70 + .5 * x * x && !inEye(x, y, .03) && !inLips(c, x, y, 0, .025) && !inBrow(x, y, .012) && !(ab(ab(x) - .052 * c.nose) < .035 * c.nose && ab(y - .295 - c.noseL) < .02);
export function rng(seed) { let s = seed * 7919 + 17; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
