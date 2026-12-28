// Sun, moon, sky and clouds through the day. The sky is also drawn into a small cube that the water mirrors.
import * as THREE from 'three';
import { G, GLSL, share } from './ocean.js?v=20b07e5';
import { clamp, lerp, ss } from './util.js?v=20b07e5';

const SKY = /* glsl */`
uniform vec3 uZen, uHor, uGlow; uniform float uStar; uniform vec3 uMoon;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 skyCol(vec3 d, bool disc) {
  float y = max(d.y, 0.0); vec3 c = mix(uHor, uZen, pow(y, 0.48)); float s = max(dot(d, uSun), 0.0), low = 1.0 - smoothstep(0.0, 0.5, uSun.y);
  c += uGlow * (pow(s, 6.0) * 0.38 * (0.4 + low) + pow(s, 48.0) * 0.55 + pow(s, 400.0) * 1.6) * (1.0 - y * 0.3);
  if (uStar > 0.01 && d.y > 0.0) { vec2 q = d.xz / (0.35 + d.y) * 90.0; vec2 i = floor(q), f = fract(q) - 0.5; float r = h21(i); if (r > 0.93) { vec2 o = vec2(h21(i + 3.1), h21(i + 7.7)) * 0.6 - 0.3; c += vec3(0.9, 0.95, 1.1) * smoothstep(0.11, 0.0, length(f - o)) * (r - 0.93) * 18.0 * uStar * (0.7 + 0.3 * sin(uT * 3.0 + r * 900.0)); }
    float band = exp(-pow(dot(d, normalize(vec3(0.6, 0.35, -0.7))) * 3.2, 2.0)); c += vec3(0.05, 0.06, 0.10) * band * texture2D(uNoise, d.xz / (0.4 + d.y) * 0.35).r * uStar; }
  float md = dot(d, uMoon); c += vec3(0.75, 0.85, 1.0) * uStar * (smoothstep(0.99935, 0.9996, md) * 1.8 + pow(max(md, 0.0), 220.0) * 0.16);
  if (d.y > 0.015) { vec2 q = d.xz / (d.y + 0.10) * 0.085 + uT * vec2(0.00055, 0.0002); float a = texture2D(uNoise, q).r, b = texture2D(uNoise, q * 2.7 + 0.3).r, e = texture2D(uNoise, q * 7.3 + uT * 0.0006).r; float n = a * 0.58 + b * 0.28 + e * 0.14;
    vec2 q2 = q + uSun.xz * 0.018; float n2 = texture2D(uNoise, q2).r * 0.58 + texture2D(uNoise, q2 * 2.7 + 0.3).r * 0.28 + e * 0.14; float cov = smoothstep(0.575, 0.76, n) * smoothstep(0.015, 0.16, d.y), light = clamp(0.62 + (n - n2) * 5.5, 0.18, 1.25);
    vec3 cl = mix(uHor * 0.72 + uZen * 0.28, uSunCol * 0.86 + uHor * 0.22, light) + uGlow * pow(s, 9.0) * 0.7 * (1.0 - cov * 0.6); c = mix(c, cl, cov * 0.92);
    float ci = smoothstep(0.42, 0.9, texture2D(uNoise, d.xz / (d.y + 0.25) * vec2(0.10, 0.03) + 0.6).r) * 0.28 * smoothstep(0.05, 0.4, d.y); c = mix(c, uSunCol * 0.7 + uHor * 0.3, ci); }
  if (disc) c += uSunCol * smoothstep(0.99985, 0.99994, dot(d, uSun)) * 38.0 * smoothstep(-0.02, 0.02, uSun.y);
  return c;
}`;
const c = (r, g, b) => new THREE.Color(r, g, b);
// hour: zenith, horizon, glow round the sun, sunlight, how bright the day is
const KEYS = [
  [0, c(.004, .008, .022), c(.010, .020, .042), c(0, 0, 0), c(.10, .15, .26), .085], [5, c(.006, .012, .034), c(.030, .036, .070), c(.10, .05, .02), c(.10, .15, .26), .09],
  [6.1, c(.045, .085, .20), c(.55, .29, .20), c(1.3, .52, .16), c(1.5, .62, .28), .32], [7.2, c(.09, .22, .50), c(.62, .52, .44), c(1.1, .62, .28), c(2.6, 1.75, 1.05), .72],
  [9.5, c(.055, .20, .58), c(.42, .60, .78), c(.55, .48, .36), c(3.3, 2.95, 2.45), .98], [13, c(.045, .18, .56), c(.40, .60, .80), c(.42, .40, .34), c(3.6, 3.35, 2.95), 1.05],
  [16.5, c(.06, .20, .55), c(.48, .58, .70), c(.7, .50, .30), c(3.2, 2.65, 1.95), .95], [18.3, c(.085, .16, .38), c(.95, .46, .24), c(1.8, .72, .20), c(2.3, 1.05, .45), .58],
  [19.3, c(.035, .055, .16), c(.42, .18, .16), c(.9, .28, .10), c(.55, .26, .20), .24], [20.3, c(.007, .014, .040), c(.022, .034, .068), c(.03, .01, .01), c(.10, .15, .26), .095], [24, c(.004, .008, .022), c(.010, .020, .042), c(0, 0, 0), c(.10, .15, .26), .085],
];
export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.hour = 10; this.u = { ...G, uZen: { value: c(0, 0, 0) }, uHor: { value: c(0, 0, 0) }, uGlow: { value: c(0, 0, 0) }, uStar: { value: 0 }, uMoon: { value: new THREE.Vector3(-0.35, 0.62, 0.7).normalize() }, uCubeCam: { value: 0 } };
    const vs = 'varying vec3 vD; void main() { vD = (modelMatrix * vec4(position, 0.0)).xyz; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(vD, 1.0); gl_Position = p.xyww; }';
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, vertexShader: vs, fragmentShader: `varying vec3 vD;\n${GLSL}${SKY}
void main() { vec3 d = normalize(vD); vec3 c; if (uUnder > 0.5) c = waterCol(d, max(-cameraPosition.y, 0.0)); else if (d.y < 0.0) c = mix(uHaze, waterCol(vec3(d.x, min(d.y, -0.3), d.z), 26.0) * 1.1, smoothstep(0.0, -0.05, d.y)); else c = skyCol(d, true); gl_FragColor = vec4(c, 1.0); }` }));
    dome.frustumCulled = false; dome.renderOrder = -10; this.dome = dome; scene.add(dome);
    this.cs = new THREE.Scene(); this.cs.add(new THREE.Mesh(dome.geometry, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: vs, fragmentShader: `varying vec3 vD;\n${GLSL}${SKY}
void main() { vec3 d = normalize(vD); vec3 c = d.y < 0.0 ? mix(uHor, vec3(0.03, 0.18, 0.24) * uTint, smoothstep(0.0, -0.25, d.y)) : skyCol(d, false); gl_FragColor = vec4(min(c, vec3(12.0)), 1.0); }` }))); this.cs.children[0].frustumCulled = false;
    this.rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cc = new THREE.CubeCamera(0.1, 10, this.rt); G.uSky.value = this.rt.texture;
    this.pm = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.near = 1; s.camera.far = 320; s.bias = -0.0004; s.normalBias = 0.06; this.size(46);
    scene.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 1); scene.add(this.hemi); scene.fog = new THREE.Fog(0, 1, 2); this.next = 0; this.last = -9; this.face = 0;
  }
  size(r) { if (this.rad === r) return; this.rad = r; const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
  set(hour) {
    this.hour = hour = ((hour % 24) + 24) % 24; let i = 0; while (KEYS[i + 1][0] < hour) i++; const a = KEYS[i], b = KEYS[i + 1], t = clamp((hour - a[0]) / (b[0] - a[0])), u = this.u;
    u.uZen.value.lerpColors(a[1], b[1], t); u.uHor.value.lerpColors(a[2], b[2], t); u.uGlow.value.lerpColors(a[3], b[3], t); const L = c(0, 0, 0).lerpColors(a[4], b[4], t); const day = lerp(a[5], b[5], t); G.uDay.value = day;
    const an = (hour - 6) / 13 * Math.PI, S = G.uSun.value.set(-Math.cos(an) * 0.86, Math.sin(an), 0.42).normalize(); const night = hour < 5.6 || hour > 19.4; u.uStar.value = night ? 1 : hour < 6.4 ? ss(6.4, 5.6, hour) : ss(18.8, 19.4, hour);
    this.dir = (this.dir || new THREE.Vector3()).copy(S); const hz = Math.min(ss(5.6, 6.0, hour), ss(19.4, 19.0, hour)); if (night) { this.dir.copy(u.uMoon.value); } this.dir.y = Math.max(this.dir.y, 0.13); this.dir.normalize();
    G.uSunCol.value.copy(L); const W = G.uSunW.value.set(this.dir.x / 1.33, 0, this.dir.z / 1.33); W.y = Math.sqrt(Math.max(0.05, 1 - W.x * W.x - W.z * W.z)); G.uHaze.value.copy(u.uHor.value).multiplyScalar(0.92);
    const g = L.r * 0.3 + L.g * 0.5 + L.b * 0.2; G.uTint.value.setRGB(lerp(1, L.r / g, 0.35), lerp(1, L.g / g, 0.3), lerp(1, L.b / g, 0.3)).multiplyScalar(day * (night ? 2.0 : 1)); if (night) G.uTint.value.multiply(c(0.5, 0.72, 1.1));
    this.sun.color.copy(L); this.sun.intensity = night ? 2.4 : Math.max(hz, 0.15); this.hemi.color.copy(u.uZen.value).lerp(u.uHor.value, 0.45).multiplyScalar(1.05); this.hemi.groundColor.setRGB(0.40, 0.36, 0.28).multiplyScalar(day * 1.35); this.hemi.intensity = 1.0; this.night = night;
  }
  update(dt, focus, force) {
    // down in the Great Blue Hole the walls shade everything: without this the shadow picture ends in a hard square
    this.sun.shadow.intensity = 1 - ss(-10, -24, focus.y) * ss(95, 70, Math.hypot(focus.x - 570, focus.z + 170));
    this.sun.target.position.copy(focus); const s = this.rad * 2 / 2048; this.sun.target.position.set(Math.round(focus.x / s) * s, Math.round(focus.y / 2) * 2, Math.round(focus.z / s) * s); this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 170); this.sun.target.updateMatrixWorld(); this.next -= dt;
    if (force || this.next <= 0) { this.next = 0.6; const e = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.cc.update(this.r, this.cs); this.r.shadowMap.autoUpdate = e;
      if (force || Math.abs(this.hour - this.last) > 0.25) { this.last = this.hour; const t = this.pm.fromCubemap(this.rt.texture, this.env); this.env = t; this.scene.environment = t.texture; this.scene.environmentIntensity = 0.45; } }
  }
}
