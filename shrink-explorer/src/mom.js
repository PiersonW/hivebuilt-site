// The mom outside: "Sophia Animated 003" by Renderpeople (sketchfab.com/renderpeople), CC BY 4.0. Changed: one pose, smoother, new eyes and smile.
// A 3D scan of a real person, on bones. tools/pack-mom.mjs makes assets/mom.bin from the download.
// Her own space is centimeters, y up, facing +z. Her mouth stays closed: opening it looked unnatural (Pierson, 2026-12-27).
import * as THREE from 'three';
const K = { Int8Array, Uint8Array, Uint16Array, Uint32Array, Float32Array }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let data = null;
export async function loadMom(low, base = './assets/') {
  const [b, map] = await Promise.all([fetch(base + 'mom.bin').then((r) => { if (!r.ok) throw new Error('mom.bin ' + r.status); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(base + (low ? 'mom-small.webp' : 'mom.webp'))]);
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.keep = true;
  data = { h, map, part: (k) => { const [t, o, l] = h.parts[k]; return new K[t](b, 4 + n + o, l); } };
}
// spots in her picture (4096 wide): the middle of each iris, the rip in the jeans, the nostrils
const PIC = { eyeR: [2051.2, 3510], eyeL: [2053.4, 3773.8], rip: [2705, 352] };
export function makeMom() {
  const { h, map, part } = data, g = new THREE.Group(), geo = new THREE.BufferGeometry(), A = (k, n, norm) => new THREE.BufferAttribute(part(k), n, norm), B = {};
  geo.setAttribute('position', A('pos', 3)); geo.setAttribute('normal', A('nor', 3, true)); geo.setAttribute('uv', A('uv', 2)); geo.setAttribute('skinIndex', A('joint', 4)); geo.setAttribute('skinWeight', A('weight', 4, true)); geo.setIndex(A('index', 1));
  const nodes = h.nodes.map((x) => { const o = new THREE.Bone(); if (x.m) new THREE.Matrix4().fromArray(x.m).decompose(o.position, o.quaternion, o.scale); else { o.position.fromArray(x.t); o.quaternion.fromArray(x.q); o.scale.fromArray(x.s); } B[o.name = x.name] = o; return o; }); h.nodes.forEach((x, i) => (x.up < 0 ? g : nodes[x.up]).add(nodes[i]));
  // the scan's irises are flat black, so they are drawn here instead: hazel, sharp from any distance. And a fresh scrape in the rip at her knee
  const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.6, side: THREE.DoubleSide, sheen: 0.25, sheenRoughness: 0.5, sheenColor: 0xffc8a0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 }), shut = { value: 0 }; mat.onBeforeCompile = (q) => { q.uniforms.uShut = shut;
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + 1.0), f.x), f.y); } float momEye; uniform float uShut;`).replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 px = vMapUv * 4096.0, a = px - vec2(${PIC.eyeR}), b = px - vec2(${PIC.eyeL}), e = dot(a, a) < dot(b, b) ? a : b; float r = length(e) / 12.6, w = fwidth(r) + 0.02; momEye = 1.0 - smoothstep(3.6, 3.9, r);
        if (r < 3.2) { diffuseColor.rgb = mix(vec3(0.56, 0.53, 0.51), diffuseColor.rgb, smoothstep(1.0, 3.0, r) * 0.75);
          float an = atan(e.y, e.x), f = mn(vec2(an * 14.0, r * 3.0)) * 0.6 + mn(vec2(an * 34.0, r * 5.0)) * 0.4; vec3 ir = mix(vec3(0.085, 0.036, 0.012), vec3(0.20, 0.105, 0.035), f); ir = mix(ir, vec3(0.075, 0.065, 0.025), smoothstep(0.55, 0.95, r) * 0.6); ir *= 1.0 - 0.8 * smoothstep(0.80, 1.02, r); ir = mix(vec3(0.006), ir, smoothstep(0.40 - w, 0.40 + w, r)); diffuseColor.rgb = mix(ir, diffuseColor.rgb, smoothstep(1.0 - w, 1.0 + w + 0.06, r)); }
        // her shut lids are nearly black in the scan's picture: lighten them as they close
        vec2 l1 = (px - vec2(3580.0, 3852.0)) / vec2(48.0, 34.0), l2 = (px - vec2(3801.0, 3858.0)) / vec2(44.0, 32.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.20, 0.085), uShut * 0.95 * smoothstep(1.0, 0.6, min(length(l1), length(l2))) * smoothstep(0.42, 0.20, diffuseColor.r));
        vec2 k = px - vec2(${PIC.rip}); if (dot(k, k) < 4900.0) { vec3 c = diffuseColor.rgb; float skin = smoothstep(0.06, 0.16, c.r - c.b), s = mn(px * 0.35) * 0.6 + mn(px * 1.1) * 0.4; diffuseColor.rgb = mix(c, mix(vec3(0.42, 0.018, 0.014), vec3(0.62, 0.12, 0.08), s), skin * smoothstep(0.25, 0.45, s + 0.12)); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, momEye);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); };
  const inv = part('inv'), mesh = new THREE.SkinnedMesh(geo, mat); mesh.frustumCulled = false; g.add(mesh); g.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(h.joints.map((i) => nodes[i]), h.joints.map((_, i) => new THREE.Matrix4().fromArray(inv, i * 16))), new THREE.Matrix4());
  // turn or move a bone in her space, starting from how she stands
  const rest = {}; for (const k in B) { const b = B[k], q = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), s = b.parent.getWorldScale(V()).x; rest[k] = { q: b.quaternion.clone(), p: b.position.clone(), up: q, s }; }
  const Q = new THREE.Quaternion(), T = V(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const turn = (k, x = 0, y = 0, z = 0) => { const b = B[k], r = rest[k]; b.quaternion.copy(r.q); if (x) b.quaternion.premultiply(Q.setFromAxisAngle(T.copy(X).applyQuaternion(r.up), x)); if (y) b.quaternion.premultiply(Q.setFromAxisAngle(T.copy(Y).applyQuaternion(r.up), y)); if (z) b.quaternion.premultiply(Q.setFromAxisAngle(T.copy(Z).applyQuaternion(r.up), z)); };
  const move = (k, x, y, z) => { B[k].position.copy(rest[k].p).addScaledVector(T.set(x, y, z).applyQuaternion(rest[k].up), 1 / rest[k].s); };
  const at = (k) => B[k].getWorldPosition(V());
  // where every point of her skin is, in her space (call before g is placed)
  const skin = () => { g.updateMatrixWorld(true); mesh.skeleton.update(); const n = geo.attributes.position.count, P = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) mesh.getVertexPosition(i, v).toArray(P, i * 3); return P; };
  return { g, mesh, geo, shut, turn, move, at, skin, PIC };
}
// how far a point is from her skin (positive outside), from the points and the way each one faces
export class Skin {
  constructor(P, N, cell = 14) {
    this.P = P; this.N = N; const m = new Map(); for (let i = 0; i < P.length / 3; i++) { const k = [0, 1, 2].map((e) => Math.floor(P[i * 3 + e] / cell)).join(); let c = m.get(k); if (!c) m.set(k, c = { i: [], x: 0, y: 0, z: 0, r: 0 }); c.i.push(i); }
    this.c = [...m.values()]; for (const c of this.c) { for (const i of c.i) { c.x += P[i * 3]; c.y += P[i * 3 + 1]; c.z += P[i * 3 + 2]; } const n = c.i.length; c.x /= n; c.y /= n; c.z /= n; for (const i of c.i) c.r = Math.max(c.r, Math.hypot(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z)); } this.q = new Float32Array(this.c.length);
  }
  d(x, y, z) {
    const { P, N, c, q } = this; let hi = 1e9; for (let i = 0; i < c.length; i++) { const e = c[i], d = Math.hypot(x - e.x, y - e.y, z - e.z); q[i] = d - e.r; if (d + e.r < hi) hi = d + e.r; } if (hi > 160) return hi - 30;
    let b = hi * hi, k = -1; for (let i = 0; i < c.length; i++) if (q[i] < 0 || q[i] * q[i] <= b) for (const v of c[i].i) { const X = x - P[v * 3], Y = y - P[v * 3 + 1], Z = z - P[v * 3 + 2], d = X * X + Y * Y + Z * Z; if (d < b) { b = d; k = v; } } if (k < 0) return hi;
    // average over the nearest few points, so the wall is smooth to slide along
    const s = Math.sqrt(b), R = s + 2.5; let w = 0, t = 0; for (let i = 0; i < c.length; i++) if (q[i] < R) for (const v of c[i].i) { const X = x - P[v * 3], Y = y - P[v * 3 + 1], Z = z - P[v * 3 + 2], d = Math.sqrt(X * X + Y * Y + Z * Z); if (d < R) { const a = (R - d) ** 2; w += a; t += a * (X * N[v * 3] + Y * N[v * 3 + 1] + Z * N[v * 3 + 2]); } } t /= w || 1;
    return t < 0 ? (s > 26 ? s : t) : Math.max(t, s - 4);
  }
}
