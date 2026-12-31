// A bed of sand you can really pour, pack and press: a grid of heights, plus how dusted, packed and burnt each spot is.
import * as T from 'three';
import { cl, mix, noise3 } from './util.js?v=214bb69';
import { patch } from './mats.js?v=214bb69';
const NX = 232, NZ = 160, half = T.DataUtils.toHalfFloat;
export class Sand {
  // w, d: half the inside size of the box. The top of the box is height 0, the bottom is -deep.
  constructor(w, d, deep) {
    this.w = w; this.d = d; this.deep = deep; const n = NX * NZ; this.n = n; this.H = new Float32Array(n).fill(-deep); this.D = new Float32Array(n); this.P = new Float32Array(n); this.B = new Float32Array(n); this.R = new Float32Array(n); this.cx = 2 * w / NX; this.cz = 2 * d / NZ;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = this.X(i), z = this.Z(j); this.R[j * NX + i] = noise3(x * 5, 1, z * 5) * .5 + noise3(x * 11, 4, z * 11) * .32 + noise3(x * 23, 9, z * 23) * .2; }
    this.E = new Float32Array(n); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const e = Math.min(this.w - Math.abs(this.X(i)), this.d - Math.abs(this.Z(j))); this.E[j * NX + i] = .015 + e * .8 * (1 + this.R[j * NX + i] * .5); } this.buf = new Uint16Array(n * 4); this.tex = new T.DataTexture(this.buf, NX, NZ, T.RGBAFormat, T.HalfFloatType); this.tex.magFilter = T.LinearFilter; this.tex.minFilter = T.LinearMipmapLinearFilter; this.tex.generateMipmaps = true;
    const g = new T.PlaneGeometry(2 * w, 2 * d, NX - 1, NZ - 1); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); g.boundingSphere = new T.Sphere(new T.Vector3(), Math.hypot(w, d, deep) + 1);
    const u = { tF: { value: this.tex }, uSz: { value: new T.Vector2(2 * w, 2 * d) }, uTx: { value: new T.Vector2(1 / NX, 1 / NZ) } }, vert = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tF; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=uv; transformed.y+=textureLod(tF,uv,0.).r;'); };
    const mat = patch(new T.MeshStandardMaterial({ roughness: .95 }), u, s => { vert(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tF,tGrain; uniform vec2 uSz,uTx; uniform mat3 normalMatrix; varying vec2 vF;')
        .replace('#include <color_fragment>', `vec4 F=texture2D(tF,vF); vec2 q=vF*uSz; vec4 g1=texture2D(tGrain,q*.42),g2=texture2D(tGrain,q*.13+.3); float loose=1.-F.b; float cav=clamp((textureLod(tF,vF,3.).r-F.r)*1.4+(textureLod(tF,vF,5.).r-F.r)*1.1,0.,1.); float grit=g1.r*.8+g1.g*.2;
          vec3 c=mix(vec3(.078,.036,.019),vec3(.25,.127,.066),grit*mix(.8,1.,loose)); c*=.72+.55*g2.b; c=mix(c,vec3(.34,.24,.17),step(.93,g1.g)*.5); c*=mix(.86,1.12,loose); float du=clamp(F.g*(.45+1.0*g1.b)*(1.-.3*g1.g),0.,.74); c=mix(c,vec3(.62,.585,.53),du); c=mix(c,vec3(.012,.010,.009),clamp(F.a*(.6+.8*g2.b),0.,.96)); diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_maps>', `vec2 e=uTx; float hx=texture2D(tF,vF+vec2(e.x,0.)).r-texture2D(tF,vF-vec2(e.x,0.)).r, hz=texture2D(tF,vF+vec2(0.,e.y)).r-texture2D(tF,vF-vec2(0.,e.y)).r; vec2 sl=vec2(hx/(2.*e.x*uSz.x),hz/(2.*e.y*uSz.y)); float o=1./1024.; vec2 gu=q*.42; float g0=g1.r; vec2 gg=vec2(texture2D(tGrain,gu+vec2(o,0.)).r-g0,texture2D(tGrain,gu+vec2(0.,o)).r-g0)*mix(1.5,2.6,loose); vec3 ln=normalize(vec3(-sl.x-gg.x,1.,-sl.y-gg.y)); normal=normalize(normalMatrix*ln);`)
        .replace('#include <aomap_fragment>', 'float sao=1.-.72*cav; reflectedLight.indirectDiffuse*=sao; reflectedLight.indirectSpecular*=sao*.5; reflectedLight.directDiffuse*=mix(1.,.72,cav);'); });
    mat.customProgramCacheKey = () => 'sand'; this.mesh = new T.Mesh(g, mat); this.mesh.receiveShadow = this.mesh.castShadow = true;
    const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dm.onBeforeCompile = s => { s.uniforms.tF = u.tF; vert(s); }; this.mesh.customDepthMaterial = dm; this.dirty = true; this.sync();
  }
  X(i) { return -this.w + (i + .5) * this.cx; } Z(j) { return -this.d + (j + .5) * this.cz; }
  at(x, z) { const i = cl(Math.floor((x + this.w) / this.cx), 0, NX - 1), j = cl(Math.floor((z + this.d) / this.cz), 0, NZ - 1); return j * NX + i; }
  area(x, z, r, f) { const i0 = Math.max(0, Math.floor((x - r + this.w) / this.cx)), i1 = Math.min(NX - 1, Math.ceil((x + r + this.w) / this.cx)), j0 = Math.max(0, Math.floor((z - r + this.d) / this.cz)), j1 = Math.min(NZ - 1, Math.ceil((z + r + this.d) / this.cz)); for (let j = j0; j <= j1; j++) { const dz = this.Z(j) - z; for (let i = i0; i <= i1; i++) { const dx = this.X(i) - x, q = dx * dx + dz * dz; if (q < r * r) f(j * NX + i, Math.sqrt(q) / r, dx, dz); } } this.dirty = true; }
  // sand lands in a soft lumpy heap; the excess rolls away by itself in settle()
  pour(x, z, amt, r) { this.area(x, z, r, (k, q) => { const a = amt * (1 - q * q) ** 2 * Math.max(.35, 1 + this.R[k] * 1.3) * (this.H[k] > .35 ? .1 : 1); this.H[k] += a; this.P[k] = Math.max(0, this.P[k] - a * 6); }); this.wake = 40; }
  settle(it = 3) {
    if (!(this.wake > 0)) return; this.wake--; const H = this.H, P = this.P, lx = this.cx * .72, lz = this.cz * .72; for (let t = 0; t < it; t++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (P[k] > .5) continue; const jl = 1 + this.R[k] * .9; if (i < NX - 1) { let d = H[k] - H[k + 1], m = lx * jl; if (d > m) { d = (d - m) * .24; H[k] -= d; H[k + 1] += d; } else if (d < -m && P[k + 1] < .5) { d = (-d - m) * .24; H[k] += d; H[k + 1] -= d; } } if (j < NZ - 1) { let d = H[k] - H[k + NX], m = lz * jl; if (d > m) { d = (d - m) * .24; H[k] -= d; H[k + NX] += d; } else if (d < -m && P[k + NX] < .5) { d = (-d - m) * .24; H[k] += d; H[k + NX] -= d; } } } this.dirty = true;
  }
  full() { let s = 0; for (let k = 0; k < this.n; k += 3) s += cl((this.H[k] + this.deep) / (this.deep + .06)); return s / (this.n / 3); }
  // one hit of the rammer
  ram(x, z, r) { this.area(x, z, r * 1.25, (k, q) => { q *= 1.25; if (q < 1) { const e = q > .9 ? (1 - q) * 10 : 1; this.H[k] = mix(this.H[k], -.035 + this.R[k] * .012, .8 * e); this.P[k] = Math.max(this.P[k], cl(this.P[k] + .8 * e)); } else { this.H[k] = Math.min(this.H[k] + .012, .3); } }); }
  packed() { let s = 0; for (let k = 0; k < this.n; k += 3) s += this.P[k] > .5 ? 1 : 0; return s / (this.n / 3); }
  // the straight board scrapes everything left of x flat
  strike(x) { for (let i = 0; i < NX; i++) { if (this.X(i) > x) break; for (let j = 0; j < NZ; j++) { const k = j * NX + i; this.H[k] = this.R[k] * .006; this.P[k] = 1; } } this.dirty = true; }
  dust(x, z, a, r) { this.area(x, z, r, (k, q) => { this.D[k] = Math.min(1, this.D[k] + a * (1 - q * q) * (1 + this.R[k])); }); }
  dusted() { let s = 0; for (let k = 0; k < this.n; k += 3) s += cl(this.D[k] / .5); return s / (this.n / 3); }
  burn(x, z, a, r) { this.area(x, z, r, (k, q) => { this.B[k] = Math.min(1, this.B[k] + a * (1 - q) * (1 + this.R[k] * 2)); }); }
  // heights of a mesh (already in this box's space) from below (lo) and above (hi)
  map(geos) {
    const lo = new Float32Array(this.n).fill(9), hi = new Float32Array(this.n).fill(-9);
    for (const g of geos) { const p = g.attributes.position.array, I = g.index.array; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = p[a], az = p[a + 2], bx = p[b], bz = p[b + 2], cx = p[c], cz = p[c + 2], den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + this.w) / this.cx - .5)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx, cx) + this.w) / this.cx - .5)), j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) + this.d) / this.cz - .5)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz, cz) + this.d) / this.cz - .5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = this.X(i), z = this.Z(j), u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den; if (u < -.001 || v < -.001 || u + v > 1.001) continue; const y = u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1], k = j * NX + i; if (y < lo[k]) lo[k] = y; if (y > hi[k]) hi[k] = y; } } }
    // how close each spot is to the shape, for the sand that bulges up around it
    let m = new Float32Array(this.n), o = new Float32Array(this.n); for (let k = 0; k < this.n; k++) m[k] = lo[k] < 9 ? 1 : 0; for (let t = 0; t < 3; t++) { for (let j = 0; j < NZ; j++) { let s = 0; for (let i = -5; i < NX; i++) { s += i + 5 < NX ? m[j * NX + i + 5] : 0; s -= i - 6 >= 0 ? m[j * NX + i - 6] : 0; if (i >= 0) o[j * NX + i] = s / 11; } } for (let i = 0; i < NX; i++) { let s = 0; for (let j = -5; j < NZ; j++) { s += j + 5 < NZ ? o[(j + 5) * NX + i] : 0; s -= j - 6 >= 0 ? o[(j - 6) * NX + i] : 0; if (j >= 0) m[j * NX + i] = s / 11; } } }
    return { lo, hi, near: m };
  }
  // push the shape in: off is how far it still has to go down
  press(m, off, bulge) { if (!this.H0) this.H0 = this.H.slice(); for (let k = 0; k < this.n; k++) { const b = m.lo[k]; let h = this.H0[k]; if (b < 9) { h = Math.min(h, b + off); } else h += bulge * m.near[k] * (1 + this.R[k]) * .5; this.H[k] = h; } this.dirty = true; }
  hole(x, z, r, y) { this.area(x, z, r, k => { this.H[k] = Math.min(this.H[k], y); this.P[k] = 1; }); }
  cone(x, z, r, dep) { this.area(x, z, r, (k, q) => { this.H[k] = Math.min(this.H[k], -dep * (1 - q) ** .8); }); }
  sync() { if (!this.dirty) return; this.dirty = false; const { buf, H, D, P, B, n } = this; for (let k = 0, o = 0; k < n; k++, o += 4) { buf[o] = half(H[k] > this.E[k] ? (H[k] = this.E[k]) : H[k]); buf[o + 1] = half(D[k]); buf[o + 2] = half(P[k]); buf[o + 3] = half(B[k]); } this.tex.needsUpdate = true; }
  free() { this.tex.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
