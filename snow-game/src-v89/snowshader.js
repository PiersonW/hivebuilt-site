// How the snow looks (patched into three.js's standard material by terrain.js): wind-packed ripples and soft
// swells, combed corduroy on the groomed runs, crystals that flash in the sun, crisp rock where it's steep, and
// shadows that block the sun instead of painting the snow grey.
import * as THREE from 'three';
import { sunLit } from './pines.js';
import { noiseTex } from './noisetex.js';
import { tex } from './art.js';
import { uTime, SUN_GLSL } from './atmos.js';

export function patchSnow(sh, U, low) {
  Object.assign(sh.uniforms, U, { noiseT: { value: noiseTex() }, rockN: { value: U.rockN || (U.rockN = tex('rock_face_03_nor_gl_1k.jpg')) }, uTime });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform vec4 shadowArea; varying vec2 vBakedUv; attribute float groomed; varying float vGroom; varying vec3 vSnowW; attribute float rocky; varying float vRocky; varying vec3 vWN; attribute vec3 cord; varying vec3 vCord;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 bwp = modelMatrix * vec4(transformed, 1.0);
vBakedUv = vec2((bwp.x - shadowArea.x) / shadowArea.z, (shadowArea.y - bwp.z) / shadowArea.w);
vGroom = groomed; vSnowW = bwp.xyz; vRocky = rocky; vWN = normalize(mat3(modelMatrix) * objectNormal); vCord = cord;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 mcD[3]; uniform vec4 mcA[3]; uniform vec4 mcB[3]; uniform vec4 mcC[3];
uniform sampler2D shadowTex, lampTex, rockMap, rockN, noiseT; uniform float uNight, uTime; uniform vec3 uLive;
varying vec2 vBakedUv; varying float vGroom; varying vec3 vSnowW; varying float vRocky; varying vec3 vWN; varying vec3 vCord;
float sRock, sLit, sAo, sDist, sNear;
// height -> normal, for bumps we know only as a height (the corduroy)
vec3 bumpN(vec3 N, vec3 P, float dhx, float dhy) {
  vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
  return normalize(abs(det) * N - sign(det) * (dhx * r1 + dhy * r2));
}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
// The Mines: no snow over the cutting or across the mouth of the tunnel
for (int k = 0; k < 3; k++) {
  vec3 q = vSnowW - mcA[k].xyz;
  float u = q.x * mcB[k].x + q.z * mcB[k].y;
  if (u < 0.0 || u > mcA[k].w) continue;
  float v = -q.x * mcB[k].y + q.z * mcB[k].x, w = q.y + mcB[k].z * u, hw = mcB[k].w;
  if (w < (u < mcD[k].x ? mcD[k].y : mcD[k].z)) continue;     // (the snow you ride in on stays)
  float hlf;
  if (u >= mcC[k].z && u <= mcC[k].w) hlf = hw + 0.3;
  else { if (w > mcC[k].x) continue; float wh = mcC[k].y; hlf = w < wh ? hw : hw * sqrt(max(0.0, 1.0 - pow((w - wh) / (mcC[k].x - wh), 2.0))); }
  if (abs(v) < hlf) discard;
}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
sDist = length(cameraPosition - vSnowW); sNear = smoothstep(70.0, 8.0, sDist);
vec4 bk = texture2D(shadowTex, vBakedUv);
// (close by, real tree shadows are drawn: let the painted ones go)
float live = uLive.z > 0.0 ? smoothstep(uLive.z, uLive.z - 9.0, max(abs(vSnowW.x - uLive.x), abs(vSnowW.z - uLive.y))) : 0.0;
vec4 nA = texture2D(noiseT, vSnowW.xz / 47.0), nB = texture2D(noiseT, vSnowW.zx / 9.3 + 0.37);
float cloud = 1.0 - 0.26 * smoothstep(0.52, 0.72, texture2D(noiseT, vSnowW.xz / 2600.0 + uTime * vec2(0.0016, 0.0009)).b);
sLit = (1.0 - max(bk.r, bk.g * (1.0 - live))) * cloud; sAo = 1.0 - 0.5 * bk.b;
diffuseColor.rgb *= mix(vec3(0.86, 0.875, 0.90), vec3(0.925, 0.93, 0.94), nA.b) * (0.97 + 0.06 * nB.b);
// groomer passes: neighbouring strips are combed a little differently
float pass = fract(vCord.x / 10.4);
diffuseColor.rgb *= 1.0 - vCord.z * (0.028 + 0.022 * smoothstep(0.48, 0.5, pass) * smoothstep(1.0, 0.98, pass)) * smoothstep(500.0, 60.0, sDist);
// where the board and ski traffic has scraped it: faint streaks down the run
float scrape = texture2D(noiseT, vec2(vCord.x * 0.21, vCord.y * 0.006)).b * texture2D(noiseT, vec2(vCord.x * 0.045 + 0.5, vCord.y * 0.003)).b;
diffuseColor.rgb *= 1.0 - vCord.z * 0.16 * smoothstep(0.2, 0.42, scrape) * vec3(1.0, 0.82, 0.6);
// bare rock on the steep faces, projected from three sides so cliffs don't look stretched; snow keeps to the ledges
sRock = 0.0; vec3 bw = vec3(0.0);
if (vRocky > 0.01) {
  bw = pow(abs(normalize(vWN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  vec3 P = vSnowW / 8.5, Q = vSnowW / 31.0;
  float farR = smoothstep(25.0, 160.0, sDist);
  vec3 rc = texture2D(rockMap, P.zy).rgb * bw.x + texture2D(rockMap, P.xz).rgb * bw.y + texture2D(rockMap, P.xy).rgb * bw.z;
  vec3 q7 = vSnowW * mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) / 83.0;       // (turned, so the pattern never lines up with itself)
  vec3 re = texture2D(rockMap, q7.xy).rgb * 0.5 + texture2D(rockMap, q7.yz).rgb * 0.5; rc = mix(rc, re, 0.72 * farR);
  vec3 rd = texture2D(rockMap, Q.zy).rgb * bw.x + texture2D(rockMap, Q.xz).rgb * bw.y + texture2D(rockMap, Q.xy).rgb * bw.z;
  float rl = dot(rc, vec3(0.4, 0.4, 0.2)), rm = mix(dot(rd, vec3(0.4, 0.4, 0.2)), dot(re, vec3(0.4, 0.4, 0.2)), 0.6 * farR);
  float ledge = texture2D(noiseT, vec2(vSnowW.x + vSnowW.z, vSnowW.y * 2.6 + 6.0 * nA.b) / 34.0).b;
  sRock = smoothstep(0.36, 0.52, vRocky + (nB.b - 0.5) * 0.35 + (nA.b - 0.5) * 0.5 + (0.47 - ledge) * 1.35 + (rl - 0.3) * 0.35);
  vec3 stone = mix(vec3(rl), rc, 0.22) * vec3(0.90, 0.97, 1.08) * (0.35 + 2.1 * rm) * (0.55 + 0.9 * nA.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, stone, sRock);
}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.82 - 0.14 * vCord.z, 0.93, sRock);')
    .replace('#include <normal_fragment_maps>', `
{
  vec3 wn = normalize(vWN); float wild = 1.0 - vGroom, face = wn.y;
  vec2 g = (nA.rg - 0.5) * 0.36 * mix(0.45, 1.0, wild);                                             // swells
  g += (nB.rg - 0.5) * 0.52 * wild * smoothstep(420.0, 60.0, sDist);                                // wind drifts
  // sastrugi: ripples combed sideways by the wind
  vec4 nS = texture2D(noiseT, vec2(vSnowW.x * 0.9 + vSnowW.z * 0.4, vSnowW.z * 0.26 - vSnowW.x * 0.11) / 3.1);
  g += (nS.rg - 0.5) * vec2(0.42, 0.2) * wild * smoothstep(150.0, 20.0, sDist);
  vec3 t1 = texture2D(normalMap, vSnowW.xz * mat2(0.8, 0.6, -0.6, 0.8) / 4.3).xyz * 2.0 - 1.0;
  g -= t1.xy * mix(0.22, 0.42, wild) * smoothstep(110.0, 12.0, sDist);
  ${low ? '' : `vec4 fine = texture2D(noiseT, vSnowW.xz * 1.35); g += (fine.rg - 0.5) * 0.4 * smoothstep(26.0, 3.0, sDist);`}
  vec3 w2 = normalize(wn - vec3(g.x, 0.0, g.y) * smoothstep(0.2, 0.7, face));
  if (sRock > 0.01) {
    vec3 P = vSnowW / 8.5, a = texture2D(rockN, P.zy).xyz * 2.0 - 1.0, b = texture2D(rockN, P.xz).xyz * 2.0 - 1.0, c = texture2D(rockN, P.xy).xyz * 2.0 - 1.0;
    vec3 rn = vec3(0.0, a.y, a.x) * bw.x + vec3(b.x, 0.0, b.y) * bw.y + vec3(c.x, c.y, 0.0) * bw.z;
    w2 = normalize(mix(w2, normalize(wn + rn * 1.25), sRock));
  }
  normal = normalize(mat3(viewMatrix) * w2);
  // corduroy: fine ridges combed along the run, and a soft seam between the groomer's passes
  if (vCord.z > 0.02 && sDist < 60.0) {
    float ca = vCord.x * 6.2832 / 0.115, dx = dFdx(ca), dy = dFdy(ca), fade = smoothstep(2.6, 0.7, abs(dx) + abs(dy)) * vCord.z * (1.0 - 0.75 * smoothstep(0.2, 0.42, scrape)) * smoothstep(0.35, 0.6, nB.b + nA.b * 0.4);
    float seam = exp(-pow((fract(vCord.x / 5.2) - 0.5) * 34.0, 2.0)), h = 0.0058 * cos(ca) * fade;
    normal = bumpN(normal, -vViewPosition, h * dx + dFdx(seam) * 0.02 * vCord.z, h * dy + dFdy(seam) * 0.02 * vCord.z);
  }
}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// run lamps at night: warm light on the snow round each lamp (light of its own, not lit by the moon)
totalEmissiveRadiance += vec3(1.0, 0.8, 0.52) * texture2D(lampTex, vBakedUv).r * uNight * 0.6;`)
    .replace('#include <lights_fragment_begin>', sunLit('sLit'))
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  // light that soaks into the snow and comes back out: shaded sides glow a little, bluer than the sun
  vec3 sunC = directionalLights[0].color * sLit; float nl = dot(normal, directionalLights[0].direction);
  reflectedLight.directDiffuse += (1.0 - sRock) * sunC * vec3(0.55, 0.72, 1.0) * 0.035 * smoothstep(-0.5, 0.25, nl) * smoothstep(0.7, 0.0, nl);
  // crystals: each one a tiny mirror that flashes when it lines up between you and the sun
  ${low ? '' : `float gl = 0.0; vec3 hv = normalize(normalize(cameraPosition - vSnowW) + ${SUN_GLSL});
  float lod = max(0.0, log2(sDist / 5.0)), sc = 26.0 / exp2(floor(lod));
  vec2 gp = vSnowW.xz * sc, ce = floor(gp), fr = fract(gp) - 0.5; vec3 rr = fract(sin(vec3(dot(ce, vec2(127.1, 311.7)), dot(ce, vec2(269.5, 183.3)), dot(ce, vec2(419.2, 371.9)))) * 43758.5453);
  vec3 mn = normalize(vec3(rr.x - 0.5, 0.75, rr.y - 0.5));
  gl = smoothstep(0.9965, 0.9995, dot(mn, hv)) * step(0.62, rr.z) * smoothstep(0.32, 0.05, length(fr - (rr.xy - 0.5) * 0.4)) * smoothstep(75.0, 20.0, sDist);
  reflectedLight.directSpecular += sunC * gl * 2.6 * (1.0 - sRock) * (1.0 - 0.6 * vCord.z) * smoothstep(0.02, 0.2, nl);`}
}
#endif
reflectedLight.indirectDiffuse *= sAo * mix(vec3(1.0), vec3(0.78), sRock);`);
}
