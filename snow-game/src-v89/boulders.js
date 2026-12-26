// Weathered granite boulders with snow lying on top.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridged } from './noise.js';
import { noiseTex } from './noisetex.js';

// a unit boulder: a ball cut by random flat planes (like broken rock), then roughened
export function boulderGeometry(seed = 1, detail = 5) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3(), cuts = [];
  let s = seed * 9301 + 49297; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 13; i++) cuts.push([new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.66 + r() * 0.22]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1.06; for (const [n, d] of cuts) { const c = v.dot(n); if (c > 0.05) k = Math.min(k, d / c); }
    k += 0.07 * fbm(v.x * 2.4 + v.y * 1.7 + seed, v.z * 2.4 - v.y * 1.3, 4) - 0.05 * ridged(v.x * 1.8 + v.y, v.z * 1.8 + v.y * 1.5 + seed, 3);
    v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

export function boulderMaterial(rock) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { rockMap: { value: rock }, noiseT: { value: noiseTex() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW, vRN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
mat4 rm = modelMatrix;
#ifdef USE_INSTANCING
rm = modelMatrix * instanceMatrix;
#endif
vRW = (rm * vec4(position, 1.0)).xyz; mat3 r3 = mat3(rm); vRN = normalize(r3 * (objectNormal / vec3(dot(r3[0], r3[0]), dot(r3[1], r3[1]), dot(r3[2], r3[2]))));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW, vRN; uniform sampler2D rockMap, noiseT; float rSnow;')
      .replace('#include <color_fragment>', `vec3 bn = normalize(vRN), bw = pow(abs(bn), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 P = vRW / 3.4;
vec3 rc = texture2D(rockMap, P.zy).rgb * bw.x + texture2D(rockMap, P.xz).rgb * bw.y + texture2D(rockMap, P.xy).rgb * bw.z; float rl = dot(rc, vec3(0.4, 0.4, 0.2));
vec4 n1 = texture2D(noiseT, (vRW.xz + vRW.y * 0.6) / 3.0);
rSnow = smoothstep(0.42, 0.62, bn.y + (n1.b - 0.5) * 0.7);
diffuseColor.rgb = mix(mix(vec3(rl), rc, 0.2) * vec3(0.92, 0.98, 1.08) * (0.55 + 0.7 * n1.b), vec3(0.87, 0.89, 0.92), rSnow);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (mat3(viewMatrix) * vec3(n1.r - 0.5, 0.0, n1.g - 0.5)) * mix(1.5, 0.4, rSnow));');
  };
  m.customProgramCacheKey = () => 'boulder-1';
  return m;
}
