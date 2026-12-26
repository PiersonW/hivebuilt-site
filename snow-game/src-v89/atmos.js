// Air and sky: haze that every material in the game shares (thicker down in the valley, thin and clear up high,
// glowing toward the sun), and the sky dome that melts into it at the horizon.
import * as THREE from 'three';
import { noiseTex } from './noisetex.js';

export const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(60), THREE.MathUtils.degToRad(205));
const f = (x) => x.toFixed(5);
const SUN_GLSL = `vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)})`;
export { SUN_GLSL };
// shared by every shader that moves (branches swaying, clouds)
export const uTime = { value: 0 };

// ---------- the haze: replaces three.js's fog everywhere (scene.fog still sets its colour and thickness) ----------
const C = THREE.ShaderChunk;
C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\nvarying vec3 vFogDir;');
C.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogDir = mvPosition.xyz * mat3(viewMatrix);
#endif`;
C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\nvarying vec3 vFogDir;');
C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogD = length(vFogDir); vec3 fogV = vFogDir / max(fogD, 1e-3);
    // the air is thicker in the valley and clearer up high: go by how high the line of sight runs
    float fogH = mix(1.25, 0.5, smoothstep(600.0, 1150.0, cameraPosition.y + vFogDir.y * 0.5));
    float fogK = fogDensity * fogH * fogD;
    float fogFactor = 1.0 - exp(-fogK * fogK - fogK * 0.22);
    float fogSun = max(dot(fogV, ${SUN_GLSL}), 0.0);
    vec3 fogC = fogColor * (vec3(1.0) + vec3(1.0, 0.78, 0.5) * (0.35 * pow(fogSun, 4.0) + 0.7 * pow(fogSun, 24.0)));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    vec3 fogC = fogColor;
  #endif
  #ifdef TONE_MAPPING
    // drawn straight to the screen (phones, Xbox): the haze comes ready for the screen, so give it the same exposure as everything else
    fogC = linearToOutputTexel(vec4(toneMapping(mix(fogC / 12.92, pow((fogC + 0.055) / 1.055, vec3(2.4)), step(0.04045, fogC))), 1.0)).rgb;
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
#endif`;

// ---------- the sky: the sky photo, with its sun moved to where our light comes from ----------
const PHOTO_AZ = 0.595, PHOTO_EL = 48.2 / 180 * Math.PI, SUN_EL = Math.asin(SUN.y);
export function makeSkyDome(scene) {
  const black = new THREE.DataTexture(new Uint8Array([90, 130, 190, 255]), 1, 1); black.needsUpdate = true;
  const u = {
    photo: { value: black }, hasPhoto: { value: 0 }, noiseT: { value: noiseTex() }, uTime,
    haze: { value: new THREE.Color(0xa9c3e0) }, day: { value: 1 }, dusk: { value: 0 }, grey: { value: 0 },
    greyC: { value: new THREE.Color(0xb7bfca) }, dim: { value: 1 }, gain: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD;
void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD;
uniform sampler2D photo, noiseT; uniform float hasPhoto, day, dusk, grey, dim, gain, uTime; uniform vec3 haze, greyC;
const vec3 S = ${SUN_GLSL};
void main() {
  vec3 d = normalize(vD);
  float el = asin(clamp(d.y, -1.0, 1.0)), up = max(el, 0.0);
  float s = max(dot(d, S), 0.0);
  // squeeze the photo so its sun (48 degrees up) lands on ours (30 degrees up)
  float k = ${f(PHOTO_EL)} / ${f(SUN_EL)}, w = up < ${f(SUN_EL)} ? up * k : mix(${f(PHOTO_EL)}, 1.5708, (up - ${f(SUN_EL)}) / ${f(Math.PI / 2 - SUN_EL)});
  float az = atan(d.z, d.x) - ${f(Math.atan2(SUN.z, SUN.x))} + ${PHOTO_AZ};
  vec3 blue = mix(vec3(0.30, 0.52, 0.92), vec3(0.07, 0.20, 0.55), pow(clamp(up / 1.2, 0.0, 1.0), 0.6));
  vec3 c = min(texture2D(photo, vec2(az * 0.15915494 + 0.5, w * 0.31830989 + 0.5)).rgb, vec3(40.0)) * gain;
  // lift the photo's inky blue to a bright alpine blue and its grey cloud bellies to soft white
  float l = dot(c, vec3(0.3, 0.55, 0.15)), cloud = 1.0 - smoothstep(0.12, 0.55, (c.b - c.r) / max(c.b, 1e-3));
  c = mix(c * vec3(0.95, 1.12, 1.18) + blue * 0.22, mix(vec3(l), c, 0.45) * 1.25 + vec3(0.10, 0.12, 0.15), cloud);
  c = mix(blue, c, hasPhoto);
  // sunset: warm low down on the sun's side, violet above
  vec3 warm = mix(vec3(1.7, 0.62, 0.24), vec3(0.62, 0.34, 0.62), smoothstep(0.0, 0.55, up));
  c = mix(c, warm * (0.35 + 0.5 * l + 0.8 * s * s), dusk * 0.72);
  // glow round the sun
  c += vec3(1.0, 0.86, 0.66) * (0.22 * pow(s, 10.0) + 0.9 * pow(s, 180.0) + 26.0 * smoothstep(0.99955, 0.9998, s)) * (1.0 - dusk * 0.4);
  c *= day;
  c += vec3(0.010, 0.020, 0.052) * (1.0 - day) * (1.3 - 0.7 * clamp(up, 0.0, 1.0));
  // low cloud
  if (grey > 0.01) {
    vec2 q = d.xz / (d.y + 0.25);
    float n = texture2D(noiseT, q * 0.11 + uTime * 0.0006).b * 0.65 + texture2D(noiseT, q * 0.31 - uTime * 0.0009).b * 0.35;
    c = mix(c, greyC * (0.72 + 0.6 * n), smoothstep(0.15, 0.95, grey + (n - 0.5) * 0.5));
  }
  // and down into the haze at the horizon
  vec3 h = haze * (vec3(1.0) + vec3(1.0, 0.78, 0.5) * (0.35 * pow(s, 4.0) + 0.7 * pow(s, 24.0)) * day);
  c = mix(c, h, exp(-max(d.y, 0.0) * mix(11.0, 4.0, grey)) * 0.92);
  gl_FragColor = vec4(c * dim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), mat);
  dome.frustumCulled = false; dome.renderOrder = 1000;       // (after the solid things: only the pixels still empty)
  dome.onBeforeRender = () => { u.dim.value = scene.backgroundIntensity; if (scene.fog) u.haze.value.copy(scene.fog.color); };
  scene.add(dome);
  return { dome, u };
}
