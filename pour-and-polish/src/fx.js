// Falling grains, smoke, steam, water, sparks, and the stream of metal
import * as T from 'three';
import { cl, rnd, glowAt } from './util.js?v=214bb69';
const P = (n, frag, add) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('c', new T.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('s', new T.BufferAttribute(new Float32Array(n * 2), 2)); const m = new T.ShaderMaterial({ uniforms: { k: { value: 900 } }, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, vertexShader: 'attribute vec4 c; attribute vec2 s; uniform float k; varying vec4 vC; varying float vR; void main(){ vC=c; vR=s.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(s.x*k/-p.z,1.5,900.); }', fragmentShader: 'varying vec4 vC; varying float vR; void main(){ vec2 u=gl_PointCoord*2.-1.; float r=dot(u,u); if(r>1.) discard;' + frag + '}' }); const p = new T.Points(g, m); p.frustumCulled = false; return p; };
class Pool {
  constructor(n, frag, add) { this.n = n; this.pts = P(n, frag, add); this.a = []; }
  add(o) { if (this.a.length < this.n) this.a.push(o); else this.a[Math.random() * this.n | 0] = o; }
  draw(f) { const g = this.pts.geometry.attributes, p = g.position.array, c = g.c.array, s = g.s.array; this.a.forEach((q, i) => { p[i * 3] = q.x; p[i * 3 + 1] = q.y; p[i * 3 + 2] = q.z; f(q, c, i * 4, s, i * 2); }); this.pts.geometry.setDrawRange(0, this.a.length); g.position.needsUpdate = g.c.needsUpdate = g.s.needsUpdate = true; }
}
export class FX {
  constructor(scene) {
    this.g = new Pool(2600, 'gl_FragColor=vec4(vC.rgb*(1.1-.5*r+.3*(-u.y)),vC.a);'); this.p = new Pool(260, 'float a=exp(-r*2.6)*(1.-r); vec2 q=mat2(cos(vR),-sin(vR),sin(vR),cos(vR))*u; a*=.75+.25*sin(q.x*5.+vR*3.)*sin(q.y*4.+vR); gl_FragColor=vec4(vC.rgb,vC.a*a);'); this.h = new Pool(300, 'gl_FragColor=vec4(vC.rgb*(1.-r*.6),vC.a);', true); for (const q of [this.g, this.p, this.h]) scene.add(q.pts); this.p.pts.renderOrder = 5; this.k = 1;
    this.S = []; const g = new T.BufferGeometry(); this.SN = 48; this.SR = 12; g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.SN * this.SR * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.SN * this.SR * 3), 3)); const I = []; for (let i = 0; i < this.SN - 1; i++) for (let j = 0; j < this.SR; j++) { const a = i * this.SR + j, b = i * this.SR + (j + 1) % this.SR; I.push(a, a + this.SR, b, b, a + this.SR, b + this.SR); } g.setIndex(I); this.stream = new T.Mesh(g); this.stream.frustumCulled = false; this.stream.visible = false; scene.add(this.stream);
  }
  // grain: floor(x, z) is the height it lands on
  grain(x, y, z, v, c, size, floor, life = 2, g = 60, a = 1) { this.g.add({ x, y, z, vx: v[0], vy: v[1], vz: v[2], c, s: size, floor, l: life, g, a }); }
  puff(x, y, z, o = {}) { this.p.add({ x, y, z, vx: rnd(-.3, .3), vy: rnd(.4, 1), vz: rnd(-.3, .3), s: .6, gr: 1.1, l: 1.4, L: 1.4, c: [.32, .27, .22], a: .22, r: rnd(6), ...o, ...(o.l ? { L: o.l } : {}) }); }
  spark(x, y, z, v, c, s = .05, life = .6) { this.h.add({ x, y, z, vx: v[0], vy: v[1], vz: v[2], c, s, l: life, L: life }); }
  pour(x, y, z, vx, r, land) { this.S.push({ x, y, z, vx, vy: 0, r: r * rnd(.92, 1.08), land }); if (this.S.length > this.SN) this.S.shift(); }
  gap() { if (this.S.length && this.S[this.S.length - 1].r > .004) this.S.push({ ...this.S[this.S.length - 1], r: .001 }); }
  update(dt, scale) {
    for (const q of [this.g, this.p, this.h]) q.pts.material.uniforms.k.value = scale;
    this.g.a = this.g.a.filter(q => { q.l -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.floor !== undefined) { const f = typeof q.floor === 'function' ? q.floor(q.x, q.z) : q.floor; if (q.y < f) return false; } return q.l > 0; });
    this.g.draw((q, c, i, s, j) => { c[i] = q.c[0]; c[i + 1] = q.c[1]; c[i + 2] = q.c[2]; c[i + 3] = q.a * cl(q.l * 5); s[j] = q.s; });
    this.p.a = this.p.a.filter(q => { q.l -= dt; const d = Math.exp(-1.2 * dt); q.vx *= d; q.vz *= d; q.vy *= Math.exp(-.35 * dt); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.gr * dt; q.r += dt * .25; return q.l > 0; });
    this.p.draw((q, c, i, s, j) => { const t = q.l / q.L; c[i] = q.c[0]; c[i + 1] = q.c[1]; c[i + 2] = q.c[2]; c[i + 3] = q.a * t * cl((1 - t) * 6); s[j] = q.s; s[j + 1] = q.r; });
    this.h.a = this.h.a.filter(q => { q.l -= dt; q.vy -= 26 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; return q.l > 0; });
    this.h.draw((q, c, i, s, j) => { const t = q.l / q.L; c[i] = q.c[0] * 3; c[i + 1] = q.c[1] * 3 * t; c[i + 2] = q.c[2] * 3 * t * t; c[i + 3] = cl(t * 2); s[j] = q.s; });
    // the stream is a chain of falling drops with a tube drawn through them
    let hit = null; const S = this.S; for (const q of S) { q.vy -= 34 * dt; q.x += q.vx * dt; q.y += q.vy * dt; } while (S.length && S[0].y < S[0].land) { const q = S.shift(); if (q.r > .01) hit = q; } this.stream.visible = S.length > 1; if (S.length > 1) { const p = this.stream.geometry.attributes.position, n = this.stream.geometry.attributes.normal; for (let i = 0; i < this.SN; i++) { const q = S[Math.min(i, S.length - 1)], thin = q.r / (1 + Math.min(.55, -q.vy * .03)); for (let j = 0; j < this.SR; j++) { const a = j / this.SR * 6.283, k = i * this.SR + j, c = Math.cos(a), s = Math.sin(a); p.setXYZ(k, q.x + c * thin, i === 0 ? Math.max(q.y - .1, q.land) : q.y, q.z + s * thin); n.setXYZ(k, c, 0, s); } } p.needsUpdate = n.needsUpdate = true; } return hit;
  }
}
