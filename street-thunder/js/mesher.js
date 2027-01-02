// Merges many small coloured shapes into single buffers so a whole city block is a few draw calls.
const Mesh3 = (() => {
  const lin = new Map();
  const C = c => { if (c.isColor) return c; let v = lin.get(c); if (!v) { v = new THREE.Color(c).convertSRGBToLinear(); lin.set(c, v); } return v; };
  const mix = (a, b, t) => C(a).clone().lerp(C(b), t);
  const flat = new WeakMap();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const arr = g => { let f = flat.get(g); if (!f) { const n = g.index ? g.toNonIndexed() : g; f = { p: n.attributes.position.array, n: n.attributes.normal.array, c: n.attributes.color && n.attributes.color.array }; flat.set(g, f); } return f; };
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const M = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));

  class Buf {
    constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
    add(g, m, col, base) {
      const f = arr(g), e = m.elements, P = f.p, N = f.n, c = C(col), L = P.length;
      // normals through the inverse-transpose, good enough with per-axis scale
      const nm = new THREE.Matrix3().getNormalMatrix(m).elements;
      for (let i = 0; i < L; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2]; this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const a = N[i], b = N[i + 1], d = N[i + 2]; let X = nm[0] * a + nm[3] * b + nm[6] * d, Y = nm[1] * a + nm[4] * b + nm[7] * d, Z = nm[2] * a + nm[5] * b + nm[8] * d; const l = Math.hypot(X, Y, Z) || 1; this.n.push(X / l, Y / l, Z / l);
        if (f.c) this.c.push(f.c[i] * c.r, f.c[i + 1] * c.g, f.c[i + 2] * c.b); else this.c.push(c.r, c.g, c.b);
      }
      return this;
    }
    box(x, y, z, sx, sy, sz, col, ry = 0, rx = 0, rz = 0) { return this.add(BOX, M(x, y, z, ry, sx, sy, sz, rx, rz), col); }
    // quad a b c d counter-clockwise as seen from its front
    quad(a, b, c, d, col, uv) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; const l = Math.hypot(X, Y, Z) || 1; X /= l; Y /= l; Z /= l;
      const k = C(col); for (const q of [a, b, c, a, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(X, Y, Z); this.c.push(k.r, k.g, k.b); }
      if (uv) { const [A, B, D, E] = uv; for (const q of [A, B, D, A, D, E]) this.u.push(q[0], q[1]); }
      return this;
    }
    geo() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      if (this.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeBoundingSphere(); return g;
    }
    get empty() { return !this.p.length; }
  }
  // Side silhouette: points are [forward, up]; extruded across the bike or car. -z is forward.
  function profile(pts, width, { smooth = true, bevel = .04, seg = 2, div = 5 } = {}) {
    const sh = new THREE.Shape(), q = smooth ? new THREE.SplineCurve(pts.concat([pts[0]]).map(p => new THREE.Vector2(...p))).getPoints(pts.length * div) : pts.map(p => new THREE.Vector2(...p));
    sh.setFromPoints(q); const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(.001, width - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: seg, steps: 1, curveSegments: 4 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(Math.PI / 2); return g;
  }
  const CYL = {}; const cyl = (n = 10) => CYL[n] || (CYL[n] = new THREE.CylinderGeometry(1, 1, 1, n));
  // tapered rod between two points
  function rod(buf, a, b, r0, r1, col, n = 8) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, n, 1);
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)); buf.add(g, m, col);
  }
  const SPH = new THREE.SphereGeometry(1, 12, 9); const ball = (buf, p, r, col, s = [1, 1, 1]) => buf.add(SPH, M(p[0], p[1], p[2], 0, r * s[0], r * s[1], r * s[2]), col);
  return { Buf, C, mix, M, V, profile, cyl, rod, ball, BOX, SPH };
})();
