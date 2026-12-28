// Small shared helpers. rng(seed) gives the same numbers on every device, which is what keeps friends in the same garden.
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
export const dAng = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const newSeed = () => (Math.random() * 2 ** 31) | 0;
// height of the untouched snow: about waist deep on a one-unit-tall fairy
export const surf = (x, z) => 0.5 + 0.035 * Math.sin(x * 1.3 + 0.7) * Math.cos(z * 1.1) + 0.02 * Math.sin(x * 3.1 + z * 2.3);
