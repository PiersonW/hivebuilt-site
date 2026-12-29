// What everything is made of. Every ordinary material in the world gets passed through here once (enhance):
// grass, asphalt, concrete, dirt, brick, siding, shingles and wood are drawn by the graphics card from where
// they are in the world (so nothing repeats and nothing needs downloading), and windows have real-looking rooms
// behind them. It also adds the far-off shadows: the sun never moves, so the whole town's shadows are drawn
// once at the start (bakeShadows) and used wherever the sharp shadows round you run out.
import * as THREE from 'three';
import { noiseTex } from './noisetex.js?v=569453b';
import { SUN } from './atmos.js?v=569453b';

export const uNight = { value: 0 };        // 0 day .. 1 night (daynight.js)
export const uWet = { value: 0 };          // wet roads (weather.js)
export const uMapMode = { value: 0 };      // 1 while grass.js takes its picture from above
export const uSunUp = { value: 1 };        // how strong the sun is, 0..1
const uNz = { value: null };
const uFarMap = { value: null }, uFarM = { value: new THREE.Matrix4().makeScale(0, 0, 0).setPosition(9, 9, 9) };
export const uFarC = { value: new THREE.Vector4(0, 0, 60, 80) };   // x, z of the sharp shadows; they fade out from .z to .w

const HEAD = `
varying vec3 vWp; varying vec3 vWn; varying vec2 vSu;
uniform sampler2D uNz; uniform float uNight, uWet, uSunUp, uMapMode;
uniform sampler2D uFarMap; uniform mat4 uFarM; uniform vec4 uFarC;
vec3 sGrad; float sRough, sMetal; vec3 sGlow;
vec4 nz(vec2 p) { return texture2D(uNz, p); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 h23(vec2 p) { return vec3(h21(p), h21(p + 17.3), h21(p + 41.7)); }
// a repeating stripe (from a to b in every 1), smoothed so it never shimmers far away
float pF(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float stripe(float x, float a, float b) { float w = max(fwidth(x), 1e-4); return (pF(x + w * 0.5, a, b) - pF(x - w * 0.5, a, b)) / w; }
vec2 planeUv() { vec3 a = abs(vWn); return a.y > 0.5 ? vWp.xz : a.x > a.z ? vWp.zy : vWp.xy; }
vec3 bump(vec2 s, float k) { vec3 a = abs(vWn); return a.y > 0.5 ? vec3(-s.x, 0.0, -s.y) * k : a.x > a.z ? vec3(0.0, -s.y, -s.x) * k : vec3(-s.x, -s.y, 0.0) * k; }
float farShadow() {
  vec4 q = uFarM * vec4(vWp + vWn * 0.35, 1.0); vec3 c = q.xyz * 0.5 + 0.5;
  if (c.x < 0.002 || c.y < 0.002 || c.x > 0.998 || c.y > 0.998) return 1.0;
  float z = c.z - 0.0007, s = 0.0; vec2 px = vec2(1.0) / vec2(textureSize(uFarMap, 0)), f = fract(c.xy / px - 0.5), b = (floor(c.xy / px - 0.5) + 0.5) * px;
  float a0 = step(z, texture2D(uFarMap, b).r), a1 = step(z, texture2D(uFarMap, b + vec2(px.x, 0.0)).r), a2 = step(z, texture2D(uFarMap, b + vec2(0.0, px.y)).r), a3 = step(z, texture2D(uFarMap, b + px).r);
  return mix(mix(a0, a1, f.x), mix(a2, a3, f.x), f.y);
}
// a room seen through a window. f: where on the window (0..1), id: which window, s: its size in metres,
// v: the way you're looking (across, up, in). Rays really go in and hit the walls, floor and ceiling.
vec3 room(vec2 f, vec2 id, vec2 s, float dep, vec3 v, float lit) {
  vec3 h = h23(id); v.z = max(v.z, 0.03);
  vec3 p = vec3(f * s, 0.0);
  float tx = ((v.x > 0.0 ? s.x : 0.0) - p.x) / (abs(v.x) < 1e-4 ? 1e-4 : v.x), ty = ((v.y > 0.0 ? s.y : 0.0) - p.y) / (abs(v.y) < 1e-4 ? 1e-4 : v.y), tz = dep / v.z;
  float t = min(tx, min(ty, tz)); vec3 q = p + v * t, c;
  vec3 wall = mix(vec3(0.62, 0.56, 0.46), vec3(0.42, 0.50, 0.55), h.x); wall = mix(wall, vec3(0.58, 0.42, 0.36), step(0.8, h.y));
  if (t == tz) { vec2 w = q.xy / s; c = wall;
    float a = 0.15 + 0.4 * h.y; c = mix(c, h.zxy * 0.7 + 0.05, step(a, w.x) * step(w.x, a + 0.28) * step(0.45, w.y) * step(w.y, 0.78)); }
  else if (t == ty) c = v.y > 0.0 ? vec3(0.75) + vec3(3.0, 2.6, 1.9) * lit * smoothstep(0.5, 0.2, length(vec2(q.x - s.x * 0.5, q.z - dep * 0.45))) : vec3(0.30, 0.20, 0.13);
  else c = wall * 0.8;
  // something standing in the room
  float tf = dep * (0.45 + 0.3 * h.z) / v.z; vec3 r = p + v * tf; float a = h.x * 0.5;
  if (tf < t && r.y < s.y * (0.22 + 0.25 * h.y) && r.x > s.x * a && r.x < s.x * (a + 0.45)) { c = mix(h.yzx * 0.4, vec3(0.25, 0.17, 0.1), h.z); q.z = r.z; }
  float deep = q.z / dep;
  vec3 day = c * (0.34 - 0.24 * deep) * (0.25 + 0.75 * uSunUp) * (1.0 - uNight);
  return day + c * lit * vec3(1.35, 1.0, 0.62) * (1.0 - 0.45 * deep);
}
// how the eye's direction runs across, up and into a wall
vec3 intoWall() { vec3 v = normalize(vWp - cameraPosition), t = normalize(cross(vec3(0.0, 1.0, 0.0), vWn)); return vec3(dot(v, t), v.y, -dot(v, vWn)); }
`;

const G = {};
G.plain = `{ vec2 p = planeUv(); float a = nz(p * 0.07).b, b = nz(p * 0.6).b; diffuseColor.rgb *= 0.86 + 0.2 * a + 0.08 * b; sRough = clamp(sRough * (0.86 + 0.3 * b), 0.02, 1.0); }`;
G.none = '';
G.grass = `{ vec2 p = vWp.xz; float dist = length(vWp - cameraPosition);
  float a = nz(p * 0.0021).b, b = nz(p * 0.017 + 0.31).b, c = nz(p * 0.13).b; vec4 d = nz(p * 0.9), e = nz(p * 3.7 + 0.5);
  vec3 g = mix(vec3(0.040, 0.082, 0.014), vec3(0.092, 0.142, 0.026), smoothstep(0.28, 0.72, b * 0.55 + c * 0.45));
  g = mix(g, vec3(0.17, 0.155, 0.052), smoothstep(0.52, 0.78, a * 0.7 + c * 0.3) * 0.55);
  float near = smoothstep(60.0, 5.0, dist);
  g *= mix(1.0, 0.45 + 1.1 * mix(d.b, e.a, 0.35), 0.35 + 0.55 * near);
  g = mix(g, g * vec3(1.35, 1.25, 0.8), smoothstep(0.62, 0.8, d.b) * 0.5);
  diffuseColor.rgb = g * mix(vec3(1.0), clamp(diffuse / vec3(0.17, 0.35, 0.09), 0.6, 1.5), 0.25);
  sRough = 0.95; sGrad = bump(d.rg - 0.5, 0.9) + bump(e.rg - 0.5, 0.7 * near); }`;
G.asphalt = `{ vec2 p = vWp.xz; float dist = length(vWp - cameraPosition), near = smoothstep(45.0, 4.0, dist);
  float a = nz(p * 0.011).b, b = nz(p * 0.09).b; vec4 d = nz(p * 1.1), e = nz(p * 5.3);
  vec3 g = diffuse * (0.62 + 0.5 * a + 0.28 * b);
  g *= 1.0 + (e.a - 0.5) * 0.75 * near + (d.b - 0.5) * 0.25;                              // the stones in it
  // patches where the road was mended, and tar-filled cracks
  vec2 cell = floor(p / 14.0); vec3 h = h23(cell); vec2 q = fract(p / 14.0) - h.xy * 0.6; float patch_ = step(0.0, q.x) * step(q.x, 0.18 + 0.25 * h.z) * step(0.0, q.y) * step(q.y, 0.2) * step(0.62, h.z);
  g *= 1.0 - 0.22 * patch_;
  float k = abs(nz(p * 0.0085 + 0.012 * nz(p * 0.12).rg).b - 0.5); float wd = 0.0011 + 0.3 * fwidth(k); float crack = (1.0 - smoothstep(wd * 0.5, wd * 1.6, k)) * smoothstep(0.42, 0.6, nz(p * 0.013 + 0.6).b) * smoothstep(120.0, 30.0, dist);

  g = mix(g, vec3(0.012), smoothstep(0.76, 0.92, nz(p * 0.21 + 0.2).b) * 0.16);              // oil spots
  float pud = smoothstep(0.52, 0.6, nz(p * 0.023 + 0.4).b * 0.75 + b * 0.25) * uWet;
  diffuseColor.rgb = g * (1.0 - 0.45 * uWet - 0.25 * pud);
  sRough = mix(mix(0.93, 0.32, uWet), 0.03, pud); sGrad = bump(e.rg - 0.5, 0.55 * near * (1.0 - pud) * (1.0 - 0.6 * uWet)) + bump(d.rg - 0.5, 0.05 * (1.0 - pud)); }`;
G.concrete = `{ vec2 p = planeUv(); float up = step(0.5, abs(vWn.y)), dist = length(vWp - cameraPosition), near = smoothstep(40.0, 4.0, dist);
  float a = nz(p * 0.021).b, b = nz(p * 0.17).b; vec4 d = nz(p * 1.3), e = nz(p * 5.0);
  vec3 g = diffuse * (0.60 + 0.35 * a + 0.22 * b) * vec3(0.98, 0.96, 0.92);
  g *= 1.0 + (e.a - 0.5) * 0.24 * near + (d.b - 0.5) * 0.16;
  float j = max(stripe(p.x / 1.5, 0.0, 0.013), stripe(p.y / 1.5, 0.0, 0.013)) * up; vec2 id = floor(p / 1.5);
  g *= 1.0 + (h21(id) - 0.5) * 0.13 * up * near; g *= 1.0 - 0.55 * j;
  g *= 1.0 - (1.0 - up) * 0.30 * smoothstep(0.45, 0.75, nz(vec2(p.x * 0.35, p.y * 0.03)).b);          // rain streaks down walls
  g *= 1.0 - 0.35 * smoothstep(0.70, 1.0, nz(p * 0.31 + 0.1).b) * 0.45;                                   // stains
  diffuseColor.rgb = g * (1.0 - 0.35 * uWet * up); sRough = mix(0.88, 0.38, uWet * up); sGrad = bump(e.rg - 0.5, 0.35 * near) + bump(d.rg - 0.5, 0.12); }`;
G.boards = `{ vec2 p = planeUv(); float r = p.x / 0.24, fade = 1.0 - smoothstep(0.3, 0.9, fwidth(r)), h = h21(vec2(floor(r), 3.0)); float w = nz(vec2(p.y * 0.06 + h, p.x * 2.3)).b, g = nz(vec2(p.y * 0.4 + h * 3.0, p.x * 9.0)).b, a = nz(p * 0.05).b;
  vec3 c = diffuseColor.rgb * (0.62 + 0.4 * a + 0.25 * w * fade) * mix(1.0, 0.82 + 0.34 * h, fade); c = mix(c, vec3(0.20, 0.165, 0.14), smoothstep(0.60, 0.82, w * 0.55 + g * 0.45 + 0.22 * smoothstep(1.6, 0.0, vWp.y)) * 0.55); c *= 1.0 - 0.65 * stripe(r, 0.0, 0.06) * fade; diffuseColor.rgb = c; sRough = 0.9; sGrad = vec3(0.0); }`;
G.siding = `{ vec2 p = planeUv(); float r = p.y / 0.17, f = fract(r), fade = 1.0 - smoothstep(0.3, 0.9, fwidth(r)); vec4 d = nz(p * 0.6); vec3 c = diffuseColor.rgb * (0.86 + 0.16 * d.b); c *= 1.0 - 0.42 * stripe(r, 0.90, 1.0) * fade; c *= 1.0 - 0.22 * smoothstep(1.2, 0.0, vWp.y) * d.b; c *= 1.0 - 0.18 * smoothstep(0.45, 0.8, nz(vec2(p.x * 0.4, p.y * 0.04)).b); diffuseColor.rgb = c; sRough = 0.7; }`;
G.dirt = `{ vec2 p = planeUv(); float dist = length(vWp - cameraPosition), near = smoothstep(50.0, 4.0, dist);
  float a = nz(p * 0.013).b, b = nz(p * 0.11).b; vec4 d = nz(p * 0.8), e = nz(p * 4.1);
  vec3 g = diffuse * (0.50 + 0.5 * a + 0.35 * b); g *= 0.72 + 0.56 * mix(d.b, e.b, 0.45);
  float peb = smoothstep(0.66, 0.74, e.b) * near; g = mix(g, vec3(0.30, 0.27, 0.23) * (0.6 + 0.6 * d.a), peb * 0.55);
  diffuseColor.rgb = g * (1.0 - 0.4 * uWet); sRough = 0.96; sGrad = bump(d.rg - 0.5, 0.9) + bump(e.rg - 0.5, 0.9 * near); }`;
G.crop = `{ vec2 p = vWp.xz; float a = nz(p * 0.006).b, b = nz(p * 0.05).b; vec4 d = nz(p * 0.9), e = nz(p * 3.3); float near = smoothstep(70.0, 6.0, length(vWp - cameraPosition));
  diffuseColor.rgb *= (0.5 + 0.55 * a + 0.35 * b) * (0.55 + 0.85 * mix(d.b, e.a, 0.4 * near)); sRough = 0.97; sGrad = bump(d.rg - 0.5, 1.1) + bump(e.rg - 0.5, 0.8 * near); }`;
const BRICK = `
vec3 brick(vec2 p, vec3 c, out vec2 gr, out float mort) {
  vec2 q = vec2(p.x / 0.225, p.y / 0.076); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 id = floor(q);
  mort = 1.0 - (1.0 - stripe(q.x, 0.0, 0.055)) * (1.0 - stripe(q.y, 0.0, 0.15)); float fade = 1.0 - smoothstep(0.25, 0.8, fwidth(q.y));
  vec3 k = c * mix(1.0, 0.68 + 0.62 * h21(id), fade * 0.9); k = mix(k, c * vec3(0.55, 0.5, 0.55), step(0.9, h21(id + 3.0)) * fade);
  gr = vec2(0.0, (stripe(q.y, 0.85, 1.0) - stripe(q.y, 0.15, 0.3)) * 0.3 * fade);
  return mix(k, vec3(0.36, 0.34, 0.31), mort * 0.8);
}`;
// the outside walls of houses: uv in metres; uv.x's thousands say what they're clad in
G.house = `{ float kind = floor(vSu.x / 1000.0 + 0.0005); vec2 p = vec2(mod(vSu.x, 1000.0), vSu.y); float dist = length(vWp - cameraPosition), near = smoothstep(40.0, 5.0, dist); vec4 d = nz(p * 0.6), e = nz(p * 3.1); vec3 c = diffuseColor.rgb;
  if (kind < 0.5) { float r = p.y / 0.19, f = fract(r), w = fwidth(r), fade = 1.0 - smoothstep(0.3, 0.9, w);          // lapped boards
    c *= 1.0 - 0.42 * stripe(r, 0.90, 1.0) * fade; c *= 0.93 + 0.1 * h21(vec2(floor(r), floor(p.x / 3.6 + 0.37 * floor(r)))) * fade; c *= 1.0 - 0.35 * stripe(p.x / 3.6 + 0.37 * floor(r), 0.0, 0.0025) * near;
    sGrad = bump(vec2(0.0, 0.16 * fade), 1.0) + bump(vec2(e.r - 0.5, 0.0), 0.12 * near); sRough = 0.62; }
  else if (kind < 1.5) { vec2 g; float m; c = brick(p, c, g, m); c *= 0.85 + 0.3 * d.b; sGrad = bump(g, 1.0) + bump(e.rg - 0.5, 0.35 * near); sRough = 0.9; }
  else if (kind < 2.5) { c *= 0.9 + 0.18 * d.b; sGrad = bump(e.rg - 0.5, 0.55 * near) + bump(d.rg - 0.5, 0.1); sRough = 0.93; }          // stucco
  else { vec2 q = p / vec2(0.46, 0.24); q.x += 0.37 * floor(q.y); vec2 id = floor(q); float m = 1.0 - (1.0 - stripe(q.x, 0.0, 0.05)) * (1.0 - stripe(q.y, 0.0, 0.09));          // stone
    c = mix(vec3(0.24, 0.225, 0.20), vec3(0.42, 0.37, 0.30), h21(id)) * (0.65 + 0.7 * d.b); c *= 1.0 - 0.6 * m; sGrad = bump(d.rg - 0.5, 0.7) + bump(e.rg - 0.5, 0.4 * near); sRough = 0.92; }
  c *= 1.0 - 0.24 * smoothstep(0.5, 0.0, vWp.y - 0.15) * (0.5 + d.b);                                    // splashed dirt low down
  diffuseColor.rgb = c; }`;
G.shingle = `{ vec2 p = vSu; float dist = length(vWp - cameraPosition); vec4 d = nz(p * 0.35), e = nz(p * 2.7); float r = p.y / 0.17, fade = 1.0 - smoothstep(0.3, 0.9, fwidth(r)); vec2 id = vec2(floor(p.x / 0.3 + 0.5 * mod(floor(r), 2.0) + 0.21 * h21(vec2(floor(r), 2.0))), floor(r));
  vec3 c = diffuseColor.rgb * (0.80 + 0.35 * d.b); c *= mix(1.0, 0.66 + 0.68 * h21(id), fade); c *= 1.0 - 0.5 * stripe(r, 0.0, 0.13) * fade; c *= 1.0 - 0.45 * stripe(p.x / 0.3 + 0.5 * mod(floor(r), 2.0) + 0.21 * h21(vec2(floor(r), 2.0)), 0.0, 0.05) * fade; c *= 0.85 + 0.3 * e.a * smoothstep(30.0, 4.0, dist);
  c *= 1.0 - 0.25 * smoothstep(0.5, 0.75, nz(vec2(p.x * 0.4, p.y * 0.05)).b);
  diffuseColor.rgb = c; sRough = 0.93; sGrad = vec3(0.0, 0.0, 0.0) + (e.r - 0.5) * vec3(0.2) * fade; }`;
G.bark = `{ vec2 p = vec2(vSu.x * 1.3, vSu.y * 0.35); float a = nz(vec2(p.x * 1.0, p.y * 0.55)).b, b = nz(vec2(p.x * 3.0, p.y * 1.6)).b; float k = smoothstep(0.35, 0.65, a * 0.6 + b * 0.4); diffuseColor.rgb *= 0.38 + 0.95 * k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.12, 0.04), smoothstep(0.55, 0.8, nz(p * 0.4).b) * 0.45); sGrad = vec3(a - 0.5, 0.0, b - 0.5) * 0.9; sRough = 0.95; }`;
G.wood = `{ vec2 p = vSu; float w = nz(vec2(p.x * 0.09, p.y * 1.7)).b, g = nz(vec2(p.x * 0.5, p.y * 9.0)).b; diffuseColor.rgb *= 0.62 + 0.45 * w + 0.32 * g; sRough *= 0.8 + 0.4 * g; }`;
G.floorwood = `{ vec2 p = vSu; float r = floor(p.y / 0.13); float x = p.x / 1.4 + 0.41 * h21(vec2(r, 5.0)) * 7.0; float k = h21(vec2(r, floor(x)));
  float w = nz(vec2(p.x * 0.11 + k, p.y * 1.9 + k * 7.0)).b, g = nz(vec2(p.x * 0.7, p.y * 11.0)).b;
  diffuseColor.rgb *= (0.62 + 0.4 * k) * (0.66 + 0.45 * w + 0.22 * g); diffuseColor.rgb *= 1.0 - 0.6 * max(stripe(p.y / 0.13, 0.0, 0.025), stripe(x, 0.0, 0.0025)); sRough = 0.30 + 0.25 * g; }`;
G.tile = `{ vec2 p = vSu / 0.33; vec2 id = floor(p); float m = max(stripe(p.x, 0.0, 0.02), stripe(p.y, 0.0, 0.02)); diffuseColor.rgb *= 0.86 + 0.14 * mod(id.x + id.y, 2.0) + 0.1 * nz(vSu * 0.4).b; diffuseColor.rgb *= 1.0 - 0.4 * m; sRough = mix(0.16, 0.7, m); }`;
// one window per whole number of uv; the frame is separate (houses.js)
G.window = `{ vec2 id = floor(vSu), f = fract(vSu); vec3 h = h23(id), v = intoWall(); float lit = step(0.42, h21(id * 1.7 + 5.0)) * uNight * 0.85;
  vec3 r = room(f, id, vec2(1.7, 1.3), 3.4, v, lit);
  float cur = max(step(f.x, 0.17), step(0.83, f.x)); vec3 cc = mix(vec3(0.62, 0.60, 0.54), h * 0.5 + 0.12, step(0.5, h.x)) * (0.75 + 0.25 * sin(f.x * 110.0));
  r = mix(r, cc * (0.22 * (1.0 - uNight) * (0.3 + 0.7 * uSunUp) + 0.7 * lit), cur * step(0.25, h.y));
  float bl = step(1.0 - 0.6 * step(0.6, h.z) * h.x, f.y); diffuseColor.rgb = mix(vec3(0.012, 0.015, 0.017), vec3(0.42, 0.41, 0.38) * (0.85 + 0.15 * sin(f.y * 160.0)), bl * 0.75);
  sGlow = r * (1.0 - bl * 0.85) * (1.0 - 0.7 * pow(1.0 - clamp(v.z, 0.0, 1.0), 3.0)); sRough = 0.045; sMetal = 0.25; }`;
G.shop = `{ vec2 id = floor(vSu), f = fract(vSu); vec3 v = intoWall(); float lit = uNight * 0.9; vec2 s = vec2(4.7, 2.95); vec3 r = room(f, id * 0.37, s, 7.0, v, lit) * 1.5;
  float dz = 1.1 / max(v.z, 0.05); vec2 q = f * s + v.xy * dz; float k = floor(q.x / 0.42); vec3 g = h23(vec2(k, id.x + id.y * 3.0)), g2 = h23(vec2(k + 0.5, id.x));     // things on show in the window
  float top = 0.75 + g.x * 0.55; if (q.x > 0.2 && q.x < s.x - 0.2 && q.y > 0.0 && (q.y < 0.62 || (q.y < top && fract(q.x / 0.42) > 0.14 && fract(q.x / 0.42) < 0.86))) r = (q.y < 0.62 ? vec3(0.42, 0.31, 0.21) : pow(g2, vec3(1.6))) * (0.16 * (1.0 - uNight) * (0.3 + 0.7 * uSunUp) + 0.9 * lit) * (0.6 + 0.4 * q.y);
  diffuseColor.rgb = vec3(0.012, 0.014, 0.015); sGlow = r * (1.0 - 0.7 * pow(1.0 - clamp(v.z, 0.0, 1.0), 3.0)); sRough = 0.04; sMetal = 0.2; }`;
G.facade = `{ vec2 g = vSu * uGrid, id = floor(g), f = fract(g); vec2 m = vSu * uGrid * uCell; float dist = length(vWp - cameraPosition), near = smoothstep(70.0, 8.0, dist); vec4 d = nz(m * 0.09), e = nz(m * 1.3);
  vec2 lo = (1.0 - uWin) * 0.5, hi = 1.0 - lo; vec2 fr = vec2(0.10) / uCell;
  float win = stripe(g.x, lo.x, hi.x) * stripe(g.y, lo.y, hi.y), rim = stripe(g.x, max(lo.x - fr.x, 0.0), min(hi.x + fr.x, 1.0)) * stripe(g.y, max(lo.y - fr.y, 0.0), min(hi.y + fr.y, 1.0)) - win;
  vec2 w = (f - lo) / uWin; float mul = uMull > 0.5 ? stripe(g.x * 2.0, 0.985, 1.0) + stripe(g.x * 2.0, 0.0, 0.015) : stripe(g.x + 0.5 , 0.492, 0.508) * step(0.5, 1.0 - uGlassy);
  vec3 c = uWall; vec2 bg = vec2(0.0); float mo = 0.0;
  if (uBrick > 0.5) c = brick(m, c, bg, mo);
  c *= 0.72 + 0.34 * d.b + 0.16 * e.b; c *= 1.0 - 0.32 * smoothstep(0.42, 0.72, nz(vec2(m.x * 0.27, m.y * 0.016)).b);                    // weather and rain streaks
  c *= 1.0 - 0.35 * stripe(g.y, lo.y * 0.4, lo.y) * stripe(g.x, lo.x, hi.x) * (1.0 - uGlassy);                                              // the wet mark under each sill
  float fade = smoothstep(0.75, 0.25, max(fwidth(g.x), fwidth(g.y)));
  vec3 h = h23(id), v = intoWall(); float lit = step(mix(0.45, 0.35, uGlassy), h21(id * 1.31 + 2.0)) * uNight * 0.8;
  vec3 r = room(clamp(w, 0.0, 1.0), id, uCell * uWin, 4.5, v, lit); r = mix(vec3(0.42, 0.38, 0.31) * (0.13 * (1.0 - uNight) * (0.3 + 0.7 * uSunUp)) + vec3(0.55, 0.40, 0.24) * lit * 0.9, r, fade);
  float bl = step(1.0 - 0.75 * step(0.55, h.z) * h.x, w.y) * fade * (1.0 - 0.7 * uGlassy);
  vec3 gl = mix(vec3(0.015, 0.018, 0.02), uGlass * 0.55, uGlassy); gl = mix(gl, vec3(0.40, 0.39, 0.36), bl * 0.7);
  float shade = 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.1, 1.0 - w.y)) * (1.0 - uGlassy);                                                           // the wall's shade at the top of the glass
  win *= 1.0 - clamp(mul, 0.0, 1.0) * 0.9;
  c = mix(c, uFrame * (0.85 + 0.2 * d.b), clamp(rim + mul * step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y), 0.0, 1.0));
  diffuseColor.rgb = mix(c, gl, win); sGlow = r * win * shade * (1.0 - bl * 0.8) * mix(0.5 + 0.5 * uNight, 0.5, uGlassy) * (1.0 - 0.6 * pow(1.0 - clamp(v.z, 0.0, 1.0), 3.0));
  sRough = mix(mix(0.85, 0.4, uGlassy), 0.05, win); sMetal = mix(uGlassy * 0.4, mix(0.25, 0.85, uGlassy), win);
  sGrad = bump(bg, 1.0 - win) + bump(e.rg - 0.5, 0.25 * near * (1.0 - win)) + bump((h.xy - 0.5) * 0.02 + (nz(m * 0.05).rg - 0.5) * 0.012, win); }`;
G.water = `{ vec2 p = vWp.xz; vec2 n = nz(p * 0.09 + uTime * vec2(0.012, 0.007)).rg + nz(p * 0.31 - uTime * vec2(0.017, 0.022)).rg + nz(p * 1.1 + uTime * 0.03).rg * 0.6 - 1.3; diffuseColor.rgb = vec3(0.010, 0.032, 0.036); sRough = 0.035; sMetal = 0.0; sGrad = vec3(-n.x, 0.0, -n.y) * 0.22; }`;
G.mountain = `{ vec2 p = vWp.xz; vec3 a = abs(vWn); float y = vWp.y, sl = vWn.y; float b = nz(p * 0.0006).b, c = nz(p * 0.004).b; vec4 d = nz(vec2(p.x + p.y, y * 1.6) * 0.006), e = nz(p * 0.021);
  vec3 rock = mix(vec3(0.20, 0.175, 0.15), vec3(0.34, 0.30, 0.26), d.b) * (0.7 + 0.5 * e.b), wood = mix(vec3(0.028, 0.055, 0.022), vec3(0.075, 0.10, 0.035), c) * (0.6 + 0.8 * e.b), grs = mix(vec3(0.10, 0.12, 0.035), vec3(0.19, 0.165, 0.07), b);
  vec3 g = mix(grs, wood, smoothstep(0.42, 0.55, c + 0.25 * e.b - 0.1) * smoothstep(8.0, 60.0, y)); g = mix(g, rock, max(smoothstep(0.80, 0.62, sl + 0.1 * (e.b - 0.5)), smoothstep(300.0, 420.0, y + 160.0 * (c - 0.5))));
  g = mix(g, vec3(0.78, 0.82, 0.88), smoothstep(330.0, 470.0, y + 260.0 * (c - 0.5) + 90.0 * (e.b - 0.5)) * smoothstep(0.42, 0.66, sl + 0.12 * (d.b - 0.5)));
  diffuseColor.rgb = g; sRough = 0.95; sGrad = vec3(-(d.r - 0.5), -(d.g - 0.5), -(e.g - 0.5)) * 0.7; }`;
export const KINDS = Object.keys(G);

const lightsWithFar = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= farSh;');

import { uTime } from './atmos.js?v=569453b';
const done = new WeakSet();
/** Give one material a surface (see the names above). opts.uniforms, opts.head, opts.light: extra shader code (the insides of houses). */
export function surface(m, kind = 'plain', { uniforms = {}, head = '', light = '', after = '' } = {}) {
  if (done.has(m)) return m;
  done.add(m); uNz.value = uNz.value || noiseTex();
  m.userData.surf = kind;
  const code = G[kind] ?? '';
  const f = m.userData.facade;
  if (f) uniforms = { ...uniforms, uWall: { value: new THREE.Color(f.wall) }, uGlass: { value: new THREE.Color(f.glass) }, uFrame: { value: new THREE.Color(f.frame || f.wall) }, uGrid: { value: new THREE.Vector2(f.cols, f.rows) }, uWin: { value: new THREE.Vector2(f.winW, f.winH) }, uCell: { value: new THREE.Vector2(...(f.cell || [3.5, 3.5])) }, uMull: { value: f.mullion ? 1 : 0 }, uBrick: { value: f.brick ? 1 : 0 }, uGlassy: { value: f.winW > 0.85 ? 1 : 0 } };
  const H = HEAD + (kind === 'house' || kind === 'facade' ? BRICK : '') + (f ? 'uniform vec3 uWall, uGlass, uFrame; uniform vec2 uGrid, uWin, uCell; uniform float uMull, uBrick, uGlassy;\n' : '') + (kind === 'water' ? 'uniform float uTime;\n' : '') + head;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNz, uNight, uWet, uSunUp, uMapMode, uFarMap, uFarM, uFarC, uTime }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; varying vec2 vSu;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 w_ = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    w_ = instanceMatrix * w_;
  #endif
  vWp = (modelMatrix * w_).xyz; vWn = inverseTransformDirection(transformedNormal, viewMatrix); vSu = uv; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + H)
      .replace('#include <color_fragment>', `#include <color_fragment>
  sGrad = vec3(0.0); sRough = roughness; sMetal = metalness; sGlow = vec3(0.0);
  ${code}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= sRough / max(roughness, 1e-3);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4(sGrad, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += sGlow;')
      .replace('#include <lights_fragment_begin>', `float farSh = 1.0; { float k_ = smoothstep(uFarC.z, uFarC.w, length(vWp.xz - uFarC.xy)); if (k_ > 0.0) farSh = mix(1.0, farShadow(), k_); }\n` + lightsWithFar)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + light);
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n  if (uMapMode > 0.5) gl_FragColor = vec4(${kind === 'grass' ? '1.0' : '0.0'}, vWp.y, 0.0, 1.0);${kind === 'grass' ? ' else gl_FragColor.a = 0.4;' : ''}`);
    if (after) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', after + '\n#include <opaque_fragment>');
  };
  const id = kind + (f ? 'F' : '') + (light ? 'L' : '') + (after ? 'A' : '');
  m.customProgramCacheKey = () => id;
  m.needsUpdate = true;
  return m;
}

/** What a plain-coloured ground is, going by its colour. */
export function groundKind(hex) {
  const c = new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace);
  if (c.h > 0.17 && c.h < 0.42 && c.s > 0.17) return 'grass';
  if (c.s < 0.13) return c.l < 0.42 ? 'asphalt' : 'concrete';
  return 'dirt';
}

/** Every standard material under root gets its surface. Returns the ground meshes (grass.js needs to know what's where). */
export function enhance(root) {
  const ground = [], all = [];
  // (cars and people have their own paint, made in models.js: these patterns would slide over them as they move)
  const walk = (o) => { if (o.userData.mover) return; if (o.isMesh) all.push(o); o.children.forEach(walk); };
  walk(root);
  all.forEach((o) => {
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.isMeshStandardMaterial) continue;
      const u = m.map && m.map.userData;
      if (!done.has(m)) {
        if (m.userData.surf) surface(m, m.userData.surf);
        else if (u && u.facade) { m.userData.facade = u.facade; m.map = null; m.color.set(0xffffff); m.metalness = 0; surface(m, 'facade'); }
        else if (u && u.noise) { m.map = null; m.color.set(u.noise); surface(m, groundKind(u.noise)); }
        else if (u && u.crop !== undefined) { surface(m, 'crop'); m.userData.crop = u.crop; }
        else surface(m, m.map || m.transparent ? 'none' : 'plain');
      }
      if (['grass', 'asphalt', 'concrete', 'dirt', 'crop'].includes(m.userData.surf)) ground.push(o);
    }
  });
  return ground;
}

/** Draw the whole town's shadows once, from the sun (it never moves). show(true / false): swap simple trees in and out. */
export function bakeShadows(renderer, group, { low = false, half = 1190, show = () => {} } = {}) {
  const N = Math.min(low ? 2048 : 4096, renderer.capabilities.maxTextureSize);
  const old = uFarMap.value && uFarMap.value.userData.rt;
  const rt = old || new THREE.WebGLRenderTarget(N, N, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  if (!old) { rt.depthTexture = new THREE.DepthTexture(N, N, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter; rt.depthTexture.userData = { rt }; }
  const cam = new THREE.OrthographicCamera(-half * 1.42, half * 1.42, half * 0.95, -half * 0.95, 1, 5200);
  cam.position.copy(SUN).multiplyScalar(2600); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  uFarMap.value = null;                      // (never read the map while drawing it)
  const over = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false });
  const s = new THREE.Scene(), parent = group.parent; s.overrideMaterial = over; s.matrixWorldAutoUpdate = true; s.add(group);
  const hid = []; group.traverse((o) => { if (o.visible && ((o.isMesh && !o.castShadow) || o.isPoints || o.isLine || o.isSprite)) { o.visible = false; hid.push(o); } });
  show(true);
  const sh = renderer.shadowMap.enabled, tgt = renderer.getRenderTarget(); renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(tgt); renderer.shadowMap.enabled = sh;
  show(false); hid.forEach((o) => { o.visible = true; });
  parent.add(group); over.dispose();
  uFarMap.value = rt.depthTexture; uFarM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}
