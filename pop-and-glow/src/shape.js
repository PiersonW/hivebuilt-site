// Who can sit in the chair. Units: the face is about 1.4 wide and 2 tall, 0,0 is between the eyes and the nose, y goes down.
export const CLIENTS = [
  { id: 'rosie', name: 'Rosie', hair: '#a4552c', eye: '#4b8f6a', brow: '#7a4327', style: 'long', seed: 3 },
  { id: 'amara', name: 'Amara', hair: '#2a1c18', eye: '#5b3418', brow: '#1f1410', style: 'buns', seed: 11 },
  { id: 'mei', name: 'Mei', hair: '#1d1a20', eye: '#4a2c1a', brow: '#2b2222', style: 'bob', seed: 23 },
  { id: 'sofia', name: 'Sofia', hair: '#4a2a1a', eye: '#7a4b22', brow: '#3a2116', style: 'tails', seed: 37 },
  { id: 'theo', name: 'Theo', hair: '#5a3d28', eye: '#5a7fa0', brow: '#3b281c', style: 'short', seed: 41, asleep: 1 },
  { id: 'marcus', name: 'Marcus', hair: '#17120f', eye: '#3f2413', brow: '#120d0b', style: 'short', seed: 43 },
  { id: 'nana', name: 'Nana Jo', hair: '#dcd8d4', eye: '#5b86a8', brow: '#8d8580', style: 'curls', seed: 47 },
  { id: 'walt', name: 'Grandpa Walt', hair: '#cfcac4', eye: '#6d8a78', brow: '#a39b93', style: 'short', seed: 53 },
  { id: 'grub', name: 'Grub the troll', hair: '#c9486f', eye: '#d98a1c', brow: '#7c2743', style: 'long', seed: 51, uni: 1 },
]; for (const c of CLIENTS) c.nose = c.uni ? 1.4 : 1;
const pw = Math.pow, ab = Math.abs;
// 0 in the middle of the face, 1 at its edge
export function dist(c, x, y) { const u = x / .70; if (y < -.1) return Math.hypot(u, (y + .1) / .9); const t = (y + .1) / 1.03; return pw(pw(ab(u) / (1 - .18 * t * t), 2.35) + pw(t, 2.35), 1 / 2.35); }
export function rng(seed) { let s = seed * 7919 + 17; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
