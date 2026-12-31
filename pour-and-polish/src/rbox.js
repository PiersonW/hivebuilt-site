// box with rounded edges, so corners catch the light like real wood and steel
import * as T from 'three';
export class RoundedBoxGeometry extends T.BoxGeometry {
  constructor(w, h, d, seg, r) { const n = seg * 2 + 1, e = .5 / n; super(1, 1, 1, n, n, n); const p = this.attributes.position, q = this.attributes.normal, v = new T.Vector3(), k = new T.Vector3(), s = Math.sign; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); k.set(v.x - s(v.x) * e, v.y - s(v.y) * e, v.z - s(v.z) * e).normalize(); p.setXYZ(i, s(v.x) * (w / 2 - r) + k.x * r, s(v.y) * (h / 2 - r) + k.y * r, s(v.z) * (d / 2 - r) + k.z * r); q.setXYZ(i, k.x, k.y, k.z); } }
}
