// Tracks in the snow. Every rider on the snow (you, friends, the skiers on the mountain) leaves a groove
// behind them that stays for the rest of the session, so you can see where you rode on earlier runs:
// deep, wide trenches through the powder and faint lines on the groomed runs. A snowboard leaves one
// track, skis leave two; a skid or braking smears a wider one. The mountain starts fresh on every load.
//
// The tracks are thin strips laid on the visible snow surface (the terrain grid is 3 m, far too coarse to
// carve into), shaded by darkening the snow under them like a groove in shadow, with the edge of the groove
// left bright. One draw call per layer; when a layer is full the oldest track is reused.
//
//   const tracks = new SnowTracks(scene, terrain, { max: 16000 });
//   tracks.mark('me', rider, ski?)   // every frame for each rider (stops by itself when they leave the snow)
import * as THREE from 'three';
import { noiseTex } from './noisetex.js';
import { SUN_GLSL } from './atmos.js';

const STEP = 0.45;          // m between track points
const GAP = 4;              // a bigger jump than this (respawn, teleport) starts a new track
const LIFT = 0.025;         // m above the snow surface

const VERT = `
attribute float strength;
varying vec2 vUv; varying float vS; varying float vDist; varying vec3 vP;
void main() {
  vUv = uv; vS = strength;
  vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz;
  vDist = length(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
// multiply blending: 1 = leave the snow as it is, lower = shade it, higher = light it. A carved trench: a flat
// blue-shadowed floor, a wall that catches the sun and one that doesn't, and a crumbly berm thrown up each side
const FRAG = `
uniform vec3 shade; uniform sampler2D noiseT; uniform float lit;
varying vec2 vUv; varying float vS; varying float vDist; varying vec3 vP;
void main() {
  vec4 n = texture2D(noiseT, vP.xz * 0.9), n2 = texture2D(noiseT, vP.xz * 3.7);
  float x = (vUv.x - 0.5) * 2.0 + (n2.b - 0.5) * 0.22, d = abs(x);
  float s = vS * smoothstep(260.0, 90.0, vDist);
  // which way is across the track, on the ground
  vec3 px = dFdx(vP), py = dFdy(vP); vec2 ux = dFdx(vUv), uy = dFdy(vUv); float det = ux.x * uy.y - uy.x * ux.y;
  vec3 ac = normalize((px * uy.y - py * ux.y) * sign(det) + 1e-5);
  float floorK = smoothstep(0.66, 0.5, d), wall = smoothstep(0.4, 0.56, d) * smoothstep(0.8, 0.64, d), berm = smoothstep(0.62, 0.78, d) * smoothstep(1.0, 0.84, d);
  float slope = (wall * -sign(x) + berm * smoothstep(0.86, 0.8, d) * -sign(x) * 0.4 + berm * smoothstep(0.82, 0.9, d) * sign(x) * 0.8);     // outward normal of that bit of the profile
  float sun = dot(ac, ${SUN_GLSL}) * slope * lit;
  float grain = 0.86 + 0.28 * n.b + 0.14 * (n2.b - 0.5);
  vec3 c = mix(vec3(1.0), shade * grain, clamp(floorK * 0.72 * s, 0.0, 1.0));
  c *= 1.0 + sun * s * vec3(0.62, 0.56, 0.48);
  c *= 1.0 - wall * 0.16 * s;
  gl_FragColor = vec4(clamp(c, 0.25, 1.6), 1.0);
}`;

export class SnowTracks {
  constructor(scene, terrain, { max = 16000, strength = 1 } = {}) {
    this.T = terrain; this.max = max; this.k = strength;
    this.pos = new Float32Array(max * 4 * 3);
    this.uv = new Float32Array(max * 4 * 2);
    this.str = new Float32Array(max * 4);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) { const v = i * 4; idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6); }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('strength', new THREE.BufferAttribute(this.str, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { shade: { value: new THREE.Color(0.66, 0.74, 0.9) }, noiseT: { value: noiseTex() }, lit: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.next = 0; this.count = 0;
    this.lo = Infinity; this.hi = -1;           // quads changed this frame (for a partial upload)
    this.strands = new Map();                   // rider id -> where their track left off
    this._d = new THREE.Vector3();
  }

  // the visible snow height (the powder pillows sit above the base you ride on), or the ridden surface
  // where that's higher (jumps, the halfpipe, the cross course)
  _y(x, z) {
    const T = this.T;
    return Math.max(T.heightAt(x, z), T.meshHeight(x, z) + T.powderDepth(x, z)) + LIFT;
  }

  // one rider, every frame
  mark(id, r) {
    let on = r.state === 'ride' && !r.climbing && r.root.visible !== false;
    const p = r.root.position;
    let s = this.strands.get(id);
    if (on && this.T.mine && this.T.mine.locate(p)) on = false;     // (no snow in the mine)
    if (!on) { if (s) s.has = false; return; }
    if (!s) { s = { has: false, x: 0, z: 0, px: 0, pz: 0, w: 0, k: 0, v: 0 }; this.strands.set(id, s); }
    if (!s.has) { s.x = p.x; s.z = p.z; s.has = true; s.w = 0; return; }
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
    if (d < STEP) return;
    if (d > GAP) { s.x = p.x; s.z = p.z; s.w = 0; return; }
    // across the direction of travel
    const px = -dz / d, pz = dx / d;
    // powder: deep and wide; groomed: a faint line
    const groom = this.T.groomAt(p.x, p.z), powder = 1 - groom;
    const ski = r.sport === 'ski', skid = Math.min(1, (r.brakeAmt || 0) + Math.abs(r.boardslide || 0));
    const w = (ski ? 0.11 + 0.1 * powder + 0.12 * skid : 0.3 + 0.22 * powder + 0.7 * skid) * 1.45;     // (with the berms)
    const k = (0.28 + 0.62 * powder) * (1 - 0.35 * skid) * this.k;
    if (s.w > 0) {
      const lanes = ski && skid < 0.6 ? [-0.13, 0.13] : [0];
      for (const o of lanes) this._quad(s, p.x, p.z, px, pz, o, w, k, d);
    }
    s.v += d;
    s.x = p.x; s.z = p.z; s.px = px; s.pz = pz; s.w = w; s.k = k;
  }

  // a quad from where the track left off to here, offset `o` m to the side (a ski), `w` wide
  _quad(s, x, z, px, pz, o, w, k, d) {
    const i = this.next, v = i * 4;
    this.next = (this.next + 1) % this.max; this.count = Math.min(this.max, this.count + 1);
    const P = this.pos, U = this.uv, S = this.str;
    const ax = s.x + s.px * o, az = s.z + s.pz * o, bx = x + px * o, bz = z + pz * o;
    const pts = [
      [ax - s.px * s.w / 2, az - s.pz * s.w / 2], [ax + s.px * s.w / 2, az + s.pz * s.w / 2],
      [bx - px * w / 2, bz - pz * w / 2], [bx + px * w / 2, bz + pz * w / 2],
    ];
    pts.forEach(([X, Z], j) => { P[(v + j) * 3] = X; P[(v + j) * 3 + 1] = this._y(X, Z); P[(v + j) * 3 + 2] = Z; });
    const v0 = s.v, v1 = s.v + d;
    U.set([0, v0, 1, v0, 0, v1, 1, v1], v * 2);
    S.set([s.k, s.k, k, k], v);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }

  // upload what changed this frame (call once per frame, after marking everyone)
  flush() {
    if (this.hi < 0) return;
    const g = this.geo, a = this.lo, n = this.hi - this.lo + 1;
    for (const [name, size] of [['position', 3], ['uv', 2], ['strength', 1]]) {
      const at = g.attributes[name];
      at.clearUpdateRanges(); at.addUpdateRange(a * 4 * size, n * 4 * size); at.needsUpdate = true;
    }
    g.setDrawRange(0, this.count * 6);
    this.lo = Infinity; this.hi = -1;
  }

  clear() { this.strands.clear(); this.count = 0; this.next = 0; this.geo.setDrawRange(0, 0); }
}
