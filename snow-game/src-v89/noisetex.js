// One small tiling noise texture, made at start-up and shared by the snow, the mountains, the rocks and the sky.
//   r, g = slope of a soft fractal bump field (0.5 = flat)   b = its height 0..1   a = fine grain 0..1
import * as THREE from 'three';

let made = null;
export function noiseTex() {
  if (made) return made;
  const N = 256, H = new Float32Array(N * N);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // gradient noise that wraps round, five octaves from 4 cells across
  let amp = 1;
  for (let o = 0, P = 4; o < 5; o++, P *= 2, amp *= 0.5) {
    const gx = new Float32Array(P * P), gy = new Float32Array(P * P);
    for (let i = 0; i < P * P; i++) { const a = rnd() * 6.2832; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * P, v = y / N * P, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
      const d = (a, b) => { const q = ((j + b) % P) * P + (i + a) % P; return gx[q] * (fx - a) + gy[q] * (fy - b); };
      const su = fade(fx), sv = fade(fy), t = d(0, 0) + (d(1, 0) - d(0, 0)) * su, b = d(0, 1) + (d(1, 1) - d(0, 1)) * su;
      H[y * N + x] += (t + (b - t) * sv) * amp;
    }
  }
  let lo = 1e9, hi = -1e9;
  for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const data = new Uint8Array(N * N * 4), at = (x, y) => (H[((y + N) % N) * N + (x + N) % N] - lo) / (hi - lo);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = (y * N + x) * 4;
    data[q] = Math.max(0, Math.min(255, 127.5 + (at(x + 1, y) - at(x - 1, y)) * 1400));
    data[q + 1] = Math.max(0, Math.min(255, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 1400));
    data[q + 2] = at(x, y) * 255;
    data[q + 3] = rnd() * 255;
  }
  const t = made = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
