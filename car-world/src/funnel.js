// The tornado's cloud, drawn as real smoke: the picture card walks along every line of sight and adds up how
// thick the swirling dust is (tornado.js moves it about). Buildings in front of it hide it properly.
import * as THREE from 'three';
import { noiseTex } from './noisetex.js?v=20261226b';
import { uTime, SUN_GLSL } from './atmos.js?v=20261226b';
import { uNight } from './surfaces.js?v=20261226b';

export function funnel(H) {
  const T = 205, g = new THREE.CylinderGeometry(285, 285, T, 40, 1).translate(0, T / 2, 0);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uNz: { value: noiseTex() }, uTime, uNight, uG: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0 } },
    vertexShader: 'varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vL; uniform sampler2D uNz; uniform float uTime, uNight, uG, uFogD; uniform mat4 uInv, uPV, modelMatrix; uniform vec3 uFogC;
#define H ${H.toFixed(1)}
vec2 axis(float y) { float f = y / H; return vec2(sin(uTime * 0.6 + f * 2.2) * f * 14.0, cos(uTime * 0.45 + f * 1.7) * f * 10.0); }
float R(float y) { float c = smoothstep(92.0, 162.0, y); return 4.5 + 60.0 * pow(y / H, 2.1) + 215.0 * c * c * c; }
float dens(vec3 p, out float lump) {
  vec2 q = p.xz - axis(p.y); float r = length(q), Ry = R(p.y), a = atan(q.y, q.x) / 6.2831853, sp = uTime * mix(0.42, 0.05, smoothstep(60.0, 170.0, p.y));
  float n1 = texture2D(uNz, vec2(a * 2.0 + sp + p.y * 0.006, p.y * 0.0075 - uTime * 0.05 + r * 0.004)).b, n2 = texture2D(uNz, vec2(a * 6.0 + sp * 2.4 + p.y * 0.021, p.y * 0.030 - uTime * 0.16 + r * 0.013)).b;
  lump = n1 * 0.62 + n2 * 0.38; float k = r / (Ry * (0.72 + 0.75 * lump));
  float d = smoothstep(1.0, 0.72, k) * 0.9 + 0.045 * smoothstep(2.3, 0.9, k) * (0.4 + lump);
  d *= smoothstep(H * (1.0 - uG) - 4.0, H * (1.0 - uG) + 26.0 * (1.0 - uG) + 1.0, p.y + 4.0 * uG);
  float dr = r / (15.0 + 0.9 * p.y), dust = smoothstep(1.7, 0.4, dr + 0.9 * (n2 - 0.4)) * smoothstep(17.0, 0.0, p.y + 12.0 * (n1 - 0.5)) * smoothstep(0.75, 1.0, uG);      // dirt thrown up at the foot
  return max(d, dust * 0.24) * smoothstep(${T.toFixed(1)}, 175.0, p.y);
}
void main() {
  vec3 ro = (uInv * vec4(cameraPosition, 1.0)).xyz, rd = vL - ro; float tm = length(rd); rd /= tm;
  float t0 = 0.0, A = dot(rd.xz, rd.xz), B = dot(ro.xz, rd.xz), C = dot(ro.xz, ro.xz) - 285.0 * 285.0, D = B * B - A * C;
  if (C > 0.0 && D > 0.0) t0 = max(t0, (-B - sqrt(D)) / A); if (ro.y > ${T.toFixed(1)}) t0 = max(t0, (${T.toFixed(1)} - ro.y) / rd.y); if (rd.y < 0.0) tm = min(tm, -ro.y / rd.y);
  float t = t0, al = 0.0, hit = -1.0; vec3 col = vec3(0.0); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); t += j * 3.0;
  for (int i = 0; i < 64; i++) {
    if (t > tm || al > 0.985) break; vec3 p = ro + rd * t; float lump, d = dens(p, lump); vec2 q = p.xz - axis(p.y); float r = length(q), Ry = R(p.y), st = clamp((r - Ry * 1.5) * 0.45, max(1.4, Ry * 0.085), 34.0);
    if (d > 0.004) { float a = 1.0 - exp(-d * st * 0.36); vec3 n = normalize(vec3(q.x, 0.0, q.y) / max(r, 0.01) + vec3(0.0, -0.25, 0.0));
      float li = 0.30 + 0.45 * max(dot(n, ${SUN_GLSL}), 0.0) + 0.9 * (lump - 0.35); li *= 0.55 + 0.45 * smoothstep(0.35, 1.15, r / Ry); vec3 c = mix(vec3(0.21, 0.175, 0.135), vec3(0.20, 0.21, 0.225), smoothstep(6.0, 75.0, p.y)) * li * 1.05;
      col += (1.0 - al) * a * c; al += (1.0 - al) * a; if (hit < 0.0 && al > 0.25) hit = t; }
    t += st * (0.85 + 0.3 * j);
  }
  if (al < 0.012) discard; col /= al; if (hit < 0.0) hit = min(t, tm);
  vec3 wp = (modelMatrix * vec4(ro + rd * hit, 1.0)).xyz; vec4 cp = uPV * vec4(wp, 1.0); gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0);
  float fk = distance(wp, cameraPosition) * uFogD * 0.75; col = mix(col, uFogC, 1.0 - exp(-fk * fk - fk * 0.22)); col *= mix(1.0, 0.16, uNight);
  gl_FragColor = vec4(col, al);
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4;
  o.onBeforeRender = (r, scene, cam) => { const u = m.uniforms; u.uInv.value.copy(o.matrixWorld).invert(); u.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (scene.fog) { u.uFogC.value.copy(scene.fog.color); u.uFogD.value = scene.fog.density; } m.uniformsNeedUpdate = true; };
  return o;
}
