// Draws the land in square pieces that get simpler with distance, plus a ring of far mountains.
import * as THREE from 'three';
import { CELL } from './world.js?v=5b3b5c8';
import { patch } from './shade.js?v=5b3b5c8';
const CH = 48, SZ = CH * CELL;
export function groundMaterial(tex, L) {
  const c = (a) => ({ value: new THREE.Color().setRGB(...a) }), u = { rockD: { value: tex.rockD }, rockN: { value: tex.rockN }, rA: c(L.rockA), rB: c(L.rockB), rC: c(L.rockC), cA: c(L.covA), cB: c(L.covB), uB: { value: new THREE.Vector4(L.band, L.cover[0], L.cover[1], L.tex) }, uX: { value: new THREE.Vector4(L.lava || 0, L.snow || 0, L.river || 0, 0) } };
  return patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .35 }), 'ground', { u, head: 'varying vec3 vWN; uniform sampler2D rockD, rockN; uniform vec3 rA, rB, rC, cA, cB; uniform vec4 uB, uX; vec3 gN; float gR = 0.95; vec3 gE = vec3(0.0);\n', vhead: 'varying vec3 vWN;\n',
    v: [['#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = normal;\n#ifdef USE_INSTANCING\nvWN = mat3(instanceMatrix) * normal;\n#endif']], f: [
      ['#include <color_fragment>', /* glsl */`
  vec3 P = vWPos, N = normalize(vWN), aN = pow(abs(N), vec3(5.0)); aN /= aN.x + aN.y + aN.z; float dist = length(P - cameraPosition);
  vec4 fd = field(P.xz); float inF = inField(P.xz), above = mix(300.0, P.y - fd.a, inF); gAo = mix(1.0, fd.b, inF);
  vec4 n0 = texture2D(uNoise, P.xz * 0.0011), n1 = texture2D(uNoise, P.xz * 0.0075); float n2 = texture2D(uNoise, P.zy * 0.021).r * aN.x + texture2D(uNoise, P.xz * 0.021).r * aN.y + texture2D(uNoise, P.xy * 0.021).r * aN.z;
  // rock from all three sides, big and small scale
  vec3 a = P * vec3(0.019, 0.013, 0.019), b = P * 0.083; float nk = 1.0 - smoothstep(180.0, 700.0, dist);
  vec3 tx = texture2D(rockD, a.zy).rgb * aN.x + texture2D(rockD, a.xz).rgb * aN.y + texture2D(rockD, a.xy).rgb * aN.z; vec3 ty = texture2D(rockD, b.zy).rgb * aN.x + texture2D(rockD, b.xz).rgb * aN.y + texture2D(rockD, b.xy).rgb * aN.z;
  float g1 = dot(tx, vec3(0.333)) / 0.30, g2 = mix(1.0, dot(ty, vec3(0.333)) / 0.30, nk); float tone = mix(1.0, g1 * 0.62 + g2 * 0.42, uB.w);
  vec3 rn = ((texture2D(rockN, a.zy).xyz * 2.0 - 1.0).zyx * vec3(0.0, 1.0, 1.0) * aN.x + (texture2D(rockN, a.xz).xyz * 2.0 - 1.0).xzy * vec3(1.0, 0.0, 1.0) * aN.y + (texture2D(rockN, a.xy).xyz * 2.0 - 1.0) * vec3(1.0, 1.0, 0.0) * aN.z) * 1.15;
  rn += ((texture2D(rockN, b.zy).xyz * 2.0 - 1.0).zyx * vec3(0.0, 1.0, 1.0) * aN.x + (texture2D(rockN, b.xz).xyz * 2.0 - 1.0).xzy * vec3(1.0, 0.0, 1.0) * aN.y + (texture2D(rockN, b.xy).xyz * 2.0 - 1.0) * vec3(1.0, 1.0, 0.0) * aN.z) * 0.6 * nk;
  // layers laid down over time
  float hb = P.y + (n1.r - 0.5) * 42.0 + (n2 - 0.5) * 2.5; float s1 = texture2D(uNoise, vec2(hb * 0.0042, 0.37)).r, s2 = texture2D(uNoise, vec2(hb * 0.019, 0.71)).r, s3 = texture2D(uNoise, vec2(hb * 0.075, 0.13)).r;
  vec3 rock = mix(rA, rB, smoothstep(0.42, 0.62, s1 * 0.6 + s2 * 0.4 + (n1.g - 0.4) * (1.0 - uB.x) * 0.5)); rock = mix(rock, rC, smoothstep(0.54, 0.68, s2) * (0.25 + 0.55 * uB.x)); rock *= 1.0 + (s3 - 0.5) * (0.35 + 0.55 * uB.x);
  float streak = texture2D(uNoise, vec2((P.x + P.z) * 0.013, P.y * 0.0016)).r; rock *= mix(1.0, 0.62 + 0.62 * streak, 0.75 * (1.0 - aN.y)); rock *= tone * (0.86 + 0.3 * n1.r);
  float flatK = smoothstep(uB.y, uB.z, N.y + (n2 - 0.5) * 0.30 + (n1.r - 0.5) * 0.16 + rn.y * 0.03);
  vec3 cov = mix(cA, cB, smoothstep(0.35, 0.65, n1.r * 0.6 + n2 * 0.4)) * (0.78 + 0.44 * n2) * mix(1.0, 0.55 + 0.45 * g2, 0.55 * (1.0 - uX.y));
  if (uX.y > 0.0 && uX.y < 0.9) { float hi = smoothstep(150.0, 330.0, above + (n1.r - 0.5) * 140.0); cov = mix(cB * (0.7 + 0.6 * n2), cA, hi); flatK *= mix(0.8, 1.0, hi); }
  vec3 col = mix(rock, cov, flatK); gN = rn * mix(1.0, uX.y > 0.9 ? 0.18 : 0.42, flatK); gR = mix(0.93, uX.y > 0.5 ? 0.62 : 0.97, flatK);
  if (uX.z > 0.0 && inF > 0.5) { float wet = smoothstep(7.0, 0.5, above + 1.5 + (n2 - 0.5) * 5.0); col *= mix(1.0, 0.46, wet); gR = mix(gR, 0.34, wet); if (uX.z > 1.5 && uX.x < 0.5) col = mix(col, vec3(0.30, 0.27, 0.21) * (0.6 + 0.7 * n2), wet * 0.4 * aN.y); }
  if (uX.x > 0.5) { float gl = exp(-max(above, 0.0) / 15.0) * inF; gE = vec3(1.0, 0.24, 0.035) * gl * 0.20 * (col * 4.0 + 0.05) * step(0.5, uX.z); float cr = texture2D(uNoise, P.xz * 0.012 + (n2 - 0.5) * 0.05).b; float ck = smoothstep(0.80, 0.93, cr) * smoothstep(0.55, 0.75, n1.r) * aN.y; gE += vec3(2.6, 0.55, 0.06) * ck * inF * smoothstep(60.0, 8.0, above); }
  gAo *= 0.80 + 0.20 * clamp(g1, 0.4, 1.3); diffuseColor.rgb = col;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = gR;'], ['#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz);'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;']] });
}
export class Terrain {
  constructor(scene, W, tex, L) {
    this.W = W; this.mat = groundMaterial(tex, L); this.group = new THREE.Group(); scene.add(this.group); this.idx = []; this.ch = []; const nx = this.cx = (W.nx - 1) / CH, nz = (W.nz - 1) / CH;
    for (const s of [1, 2, 4, 8]) { const n = CH / s + 3, a = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const p = j * n + i, q = p + 1, r = p + n, t = r + 1; (i + j) & 1 ? a.push(p, r, q, q, r, t) : a.push(p, r, t, p, t, q); } this.idx.push(new THREE.BufferAttribute(new Uint16Array(a), 1)); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.ch.push({ i, j, x: W.x0 + (i + .5) * SZ, z: W.z0 + (j + .5) * SZ, m: [], on: null });
    this.ring();
  }
  mesh(c, l) {
    if (c.m[l]) return c.m[l]; const W = this.W, H = W.H, s = 1 << l, n = CH / s + 3, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), at = (i, j) => H[Math.max(0, Math.min(W.nz - 1, j)) * W.nx + Math.max(0, Math.min(W.nx - 1, i))]; let o = 0; const e = l > 1 ? 2 : 1;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const u = Math.min(Math.max(a - 1, 0), n - 3), v = Math.min(Math.max(b - 1, 0), n - 3), edge = a !== u + 1 || b !== v + 1, i = c.i * CH + u * s, j = c.j * CH + v * s;
      pos[o] = W.x0 + i * CELL; pos[o + 1] = at(i, j) - (edge ? 7 * s : 0); pos[o + 2] = W.z0 + j * CELL; const nx = at(i - e, j) - at(i + e, j), nz = at(i, j - e) - at(i, j + e), y = 2 * e * CELL, L = Math.hypot(nx, y, nz); nor[o] = nx / L; nor[o + 1] = y / L; nor[o + 2] = nz / L; o += 3; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(this.idx[l]); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; this.group.add(m); return (c.m[l] = m);
  }
  ring() { // coarse land out to the horizon, tucked just under the detailed part
    const W = this.W, S = 96, P = 5200, x0 = W.x0 - P, z0 = W.z0 - P, nx = Math.ceil((W.nx * CELL + P * 2) / S) + 1, nz = Math.ceil((W.nz * CELL + P * 2) / S) + 1, X1 = W.x0 + (W.nx - 1) * CELL, Z1 = W.z0 + (W.nz - 1) * CELL, h = new Float32Array(nx * nz), pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * S, z = z0 + j * S; h[j * nx + i] = W.far(x, z); const o = (j * nx + i) * 3, inn = Math.min(x - W.x0, X1 - x, z - W.z0, Z1 - z); pos[o] = x; pos[o + 1] = h[j * nx + i] - (inn > 0 ? 40 : 0); pos[o + 2] = z; if (inn > 110) pos[o + 1] = -900; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = (j * nx + i) * 3, a = h[j * nx + Math.max(0, i - 1)] - h[j * nx + Math.min(nx - 1, i + 1)], b = h[Math.max(0, j - 1) * nx + i] - h[Math.min(nz - 1, j + 1) * nx + i], L = Math.hypot(a, 2 * S, b); nor[o] = a / L; nor[o + 1] = 2 * S / L; nor[o + 2] = b / L; if (i < nx - 1 && j < nz - 1) { const p = j * nx + i; if (pos[o + 1] < -800 && pos[o + 4] < -800 && pos[o + nx * 3 + 1] < -800 && pos[o + nx * 3 + 4] < -800) continue; idx.push(p, p + nx, p + nx + 1, p, p + nx + 1, p + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
  }
  update(p, all, far = 1) {
    let made = 0; for (const c of this.ch) { const d = Math.max(0, Math.hypot(c.x - p.x, c.z - p.z) - SZ * .7); let l = d < 520 * far ? 0 : d < 1300 * far ? 1 : d < 2900 * far ? 2 : 3;
      if (!c.m[l]) { if (all || made < 3) { made++; this.mesh(c, l); } else if (c.on) l = c.on.l; else { l = 3; this.mesh(c, 3); } }
      const m = c.m[l]; if (c.on && c.on.m !== m) { c.on.m.visible = false; c.on = null; } if (!c.on) { m.visible = true; c.on = { m, l }; } }
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((m) => m.geometry?.dispose()); this.mat.dispose(); }
}
