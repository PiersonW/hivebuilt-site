// The ground, above and below the water, in square pieces that get simpler with distance.
import * as THREE from 'three';
import { hAt, HALF, N, H, CELL } from './world.js?v=8a46a8f';
import { patch, G } from './ocean.js?v=8a46a8f';

const CH = 48, NC = N / CH, SZ = CH * CELL;
const TEX = /* glsl */`
float nz(vec2 p) { return texture2D(uNoise, p).r; }
`;
export function groundMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); const u = { rockD: { value: tex.rockD }, rockN: { value: tex.rockN } };
  return patch(m, 'ground', { u, v: [['#include <common>', '#include <common>\nvarying vec3 vWN;'], ['#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = normal;']],
    f: [['#include <common>', '#include <common>\nvarying vec3 vWN; uniform sampler2D rockD, rockN;'],
      ['#include <map_pars_fragment>', '#include <map_pars_fragment>\nvec3 gBump = vec3(0.0); float gRough = 0.95;'],
      ['#include <color_fragment>', TEX.replace(/float nz[^]*?}\n/, '') + `
  vec3 P = vWPos, WN = normalize(vWN); vec2 q = P.xz; float reef = texture2D(uHt, q / ${(HALF * 2).toFixed(1)} + 0.5).g, dist = length(P - cameraPosition), nearK = 1.0 - smoothstep(18.0, 55.0, dist);
  vec3 bw = pow(abs(WN), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec4 n0 = texture2D(uNoise, q * 0.011), n1 = texture2D(uNoise, q * 0.057), n2 = texture2D(uNoise, q * 0.27) * bw.y + texture2D(uNoise, P.zy * 0.27) * bw.x + texture2D(uNoise, P.xy * 0.27) * bw.z, n3 = texture2D(uNoise, q * 1.1);
  float steep = 1.0 - WN.y;
  // sand, with ripples
  vec3 sand = mix(vec3(0.66, 0.55, 0.37), vec3(0.83, 0.75, 0.58), n1.r) * (0.86 + 0.28 * n3.a); float under = smoothstep(0.35, -0.9, P.y), wet = smoothstep(0.9, 0.15, P.y);
  sand = mix(sand, sand * vec3(0.60, 0.55, 0.50), wet * (1.0 - under) * 0.8); sand = mix(sand, mix(vec3(0.50, 0.45, 0.35), vec3(0.62, 0.57, 0.45), n1.r) * (0.80 + 0.32 * n3.a) * (0.88 + 0.2 * n2.r), under);
  vec2 rq = q * 0.17 + (n1.rg - 0.5) * 0.05; float e = 0.006; float r0 = texture2D(uNoise, rq).b, rx = texture2D(uNoise, rq + vec2(e, 0.0)).b, ry = texture2D(uNoise, rq + vec2(0.0, e)).b; float rip = under * (1.0 - smoothstep(9.0, 34.0, dist)) * smoothstep(-34.0, -20.0, P.y) * (0.35 + 0.65 * n0.r);
  vec3 bump = vec3(r0 - rx, 0.0, r0 - ry) * 0.75 * rip; sand *= 1.0 - rip * 0.13 * (1.0 - r0);
  // reef crust: old coral rock covered in pinks, ochres and greens
  float cell = n2.g; vec3 crust = mix(vec3(0.21, 0.17, 0.13), vec3(0.40, 0.33, 0.24), n1.g); crust *= 1.25; crust = mix(crust, vec3(0.58, 0.22, 0.27), smoothstep(0.52, 0.66, n1.r)); crust = mix(crust, vec3(0.26, 0.33, 0.17), smoothstep(0.55, 0.72, n2.r) * 0.75); crust = mix(crust, vec3(0.55, 0.36, 0.13), smoothstep(0.62, 0.78, n0.g + n2.r * 0.3) * 0.6); crust *= 0.62 + 0.35 * smoothstep(0.0, 0.45, cell + (n3.r - 0.5) * 0.7) + 0.7 * (n3.r - 0.5) + 0.5 * (n2.r - 0.5);
  // rock on steep faces, from all three sides
  vec3 rp = P * 0.11; vec3 rk = texture2D(rockD, rp.zy).rgb * bw.x + texture2D(rockD, rp.xz).rgb * bw.y + texture2D(rockD, rp.xy).rgb * bw.z; vec3 rn = (texture2D(rockN, rp.zy).xyz * 2.0 - 1.0) * bw.x + (texture2D(rockN, rp.xz).xyz * 2.0 - 1.0) * bw.y + (texture2D(rockN, rp.xy).xyz * 2.0 - 1.0) * bw.z;
  vec3 rockU = mix(rk * vec3(0.62, 0.60, 0.55), crust * 1.15, 0.45 + 0.3 * n1.r), rockA = rk * vec3(0.50, 0.44, 0.38);
  // land plants
  vec3 grass = mix(vec3(0.045, 0.095, 0.016), vec3(0.11, 0.17, 0.035), n1.r * 0.7 + n3.r * 0.4); grass = mix(grass, vec3(0.045, 0.105, 0.025), smoothstep(8.0, 26.0, P.y) * 0.7) * (0.65 + 0.55 * n2.r);
  float rkK = smoothstep(0.24, 0.46, steep + (n2.r - 0.5) * 0.25), gK = smoothstep(2.0, 3.1, P.y + (n1.r - 0.5) * 2.4), rfK = smoothstep(0.30, 0.55, reef + (n2.r - 0.5) * 0.55);
  vec3 col; if (P.y > 0.0) { col = mix(sand, grass, gK); float rk2 = smoothstep(0.36, 0.56, steep + (n2.r - 0.5) * 0.2) * smoothstep(1.5, 4.0, P.y); col = mix(col, rockA, rk2); bump += rn * vec3(1.0, 0.0, 1.0) * rk2 * 0.7 + vec3(n2.r - 0.5, 0.0, n1.r - 0.5) * gK * 0.7; }
  else { rfK = max(rfK, rkK * 0.7); col = mix(sand, crust, rfK); col = mix(col, rockU, rkK); bump = mix(bump, vec3(0.0), rfK); float h0 = n2.g, hx = texture2D(uNoise, q * 0.27 + vec2(0.006, 0.0)).g, hz = texture2D(uNoise, q * 0.27 + vec2(0.0, 0.006)).g; bump += vec3(h0 - hx, 0.0, h0 - hz) * 0.8 * rfK * nearK + rn * vec3(1.0, 0.4, 1.0) * rkK * 0.75; }
  diffuseColor.rgb = col; gBump = bump; gRough = mix(0.95, 0.45, wet * (1.0 - under));`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;'],
      ['#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);']] });
}
export class Terrain {
  constructor(scene, tex) {
    this.scene = scene; this.mat = groundMaterial(tex); this.group = new THREE.Group(); scene.add(this.group); this.idx = []; this.ch = [];
    for (const s of [1, 2, 4, 8]) { const n = CH / s + 3, a = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const p = j * n + i, q = p + 1, r = p + n, t = r + 1; (i + j) & 1 ? a.push(p, r, q, q, r, t) : a.push(p, r, t, p, t, q); } this.idx.push(new THREE.BufferAttribute(new Uint16Array(a), 1)); }
    for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const c = { i, j, x: (i + 0.5) * SZ - HALF, z: (j + 0.5) * SZ - HALF, m: [], on: null, lo: 1e9, hi: -1e9 }; for (let b = 0; b <= CH; b += 4) for (let a = 0; a <= CH; a += 4) { const h = H[(j * CH + b) * (N + 1) + i * CH + a]; c.lo = Math.min(c.lo, h); c.hi = Math.max(c.hi, h); } this.ch.push(c); }
  }
  mesh(c, l) {
    if (c.m[l]) return c.m[l]; const s = 1 << l, n = CH / s + 3, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3); let o = 0;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const u = Math.min(Math.max(a - 1, 0), n - 3), v = Math.min(Math.max(b - 1, 0), n - 3), edge = a !== u + 1 || b !== v + 1, x = (c.i * CH + u * s) * CELL - HALF, z = (c.j * CH + v * s) * CELL - HALF, e = CELL * (l > 1 ? 2 : 1);
      pos[o] = x; pos[o + 1] = hAt(x, z) - (edge ? 1.5 * s : 0); pos[o + 2] = z; const nx = hAt(x - e, z) - hAt(x + e, z), nz = hAt(x, z - e) - hAt(x, z + e), L = Math.hypot(nx, 2 * e, nz); nor[o] = nx / L; nor[o + 1] = 2 * e / L; nor[o + 2] = nz / L; o += 3; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(this.idx[l]); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = l === 0; m.matrixAutoUpdate = false; m.visible = false; this.group.add(m); return (c.m[l] = m);
  }
  update(cam, all) {
    const u = G.uUnder.value > 0.5; let made = 0;
    for (const c of this.ch) {
      const d = Math.max(0, Math.hypot(c.x - cam.x, c.z - cam.z) - SZ * 0.6); let l = d < 60 ? 0 : d < 150 ? 1 : d < 380 ? 2 : 3; const show = u ? d < 125 : (c.hi > -26 || d < 200);
      if (show && !c.m[l]) { if (all || made < 3) { made++; this.mesh(c, l); } else if (c.on) l = c.on.l; else { l = 3; this.mesh(c, 3); } }
      const m = show ? c.m[l] : null; if (c.on && c.on.m !== m) { c.on.m.visible = false; c.on = null; } if (m && !c.on) { m.visible = true; c.on = { m, l }; }
    }
  }
}
