// small math helpers and noise used everywhere
export const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); n = Math.imul(n ^ n >>> 13, 1103515245); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  return mix(mix(mix(h3(i, j, k), h3(i + 1, j, k), u), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
}
// what color something glows at a temperature in °C (nothing below about 480)
export const GLOW = `vec3 glowAt(float T){ float x=max(0.,(T-480.)/1000.); vec3 c=vec3(1.,clamp(.02+.38*pow(max(x-.08,0.),1.15),.02,.92),clamp((x-.72)*.55,.0,.8)); return c*(4.*pow(x,2.2)+.25*x); }`;
export function glowAt(T) { const x = Math.max(0, (T - 480) / 1000), k = 4. * x ** 2.2 + .25 * x; return [k, k * cl(.02 + .38 * Math.max(x - .08, 0) ** 1.15, .02, .92), k * cl((x - .72) * .55, 0, .8)]; }
