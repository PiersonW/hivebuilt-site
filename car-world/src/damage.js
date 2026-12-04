// Tornado damage. As a tornado goes by it knocks over trees and street lamps, rips the roofs off houses
// (EF1 and EF2) or flattens them into a pile of rubble you can drive over (EF3 and up), with garages too.
// A while after it's gone the builders put everything back the way it was.
//
// Houses are drawn as a few big merged meshes (suburbs.js), so each house remembers which vertices are its
// own; wrecking one moves just those (and remembers where they were). Trees and lamps are instanced
// (kit.js): each one is tipped over by its instance matrix.
import * as THREE from 'three';
import { props } from './kit.js?v=e43dc6c';

const CELL = 40;

export class Damage {
  constructor(scene, houses, houseMeshes) {
    this.houses = houses || []; this.meshes = houseMeshes || {};
    this.trees = props.treeInfo || { items: [] }; this.lamps = props.lampInfo || { items: [] };
    this.grid = new Map();
    const put = (o, kind) => { const k = Math.floor(o.x / CELL) * 100003 + Math.floor(o.z / CELL); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push([kind, o]); };
    for (const h of this.houses) put(h, 'house');
    for (const t of this.trees.items) put(t, 'tree');
    for (const l of this.lamps.items) put(l, 'lamp');
    this.broken = [];          // everything wrecked since the last rebuild
    this.count = 0;            // houses wrecked by this tornado
    this._m4 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._ax = new THREE.Vector3();
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._r = new THREE.Quaternion();
    // heaps of broken boards, bricks and shingles on the wrecked houses (a ring of reusable pieces)
    this.N = 900; this.next = 0;
    this.rubble = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), this.N);
    this.rubble.castShadow = this.rubble.receiveShadow = true; this.rubble.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color();
    for (let k = 0; k < this.N; k++) { this.rubble.setMatrixAt(k, zero); this.rubble.setColorAt(k, c.set(0xffffff)); }
    scene.add(this.rubble);
  }

  /** The tornado's at (x, z) on the ground, wrecking things within r. Returns the houses it wrecked. */
  hit(x, z, r, ef) {
    const out = [];
    for (let ix = Math.floor((x - r - 12) / CELL); ix <= Math.floor((x + r + 12) / CELL); ix++)
      for (let iz = Math.floor((z - r - 12) / CELL); iz <= Math.floor((z + r + 12) / CELL); iz++) {
        const a = this.grid.get(ix * 100003 + iz); if (!a) continue;
        for (const [kind, o] of a) {
          const d = Math.hypot(o.x - x, o.z - z);
          if (kind === 'house') {
            if (d > r + o.r * 0.6) continue;
            const level = ef >= 3 ? 2 : 1;          // 1: the roof goes, 2: flattened
            if ((o.hurt || 0) >= level) continue;
            this._wreck(o, level); out.push(o);
          } else if (d < r * 1.25 && !o.down) {
            this._tip(kind, o, x, z);
          }
        }
      }
    return out;
  }

  /** Move a house's vertices in one merged mesh (saving where they were the first time). */
  _move(o, key, f) {
    const mesh = this.meshes[key], range = o[key];
    if (!mesh || !range || range[1] <= range[0]) return;
    const pos = mesh.geometry.attributes.position, A = pos.array;
    o.saved = o.saved || {};
    if (!o.saved[key]) o.saved[key] = A.slice(range[0] * 3, range[1] * 3);
    for (let v = range[0]; v < range[1]; v++) f(A, v * 3);
    pos.needsUpdate = true;
  }
  _wreck(o, level) {
    if (!o.hurt) this.broken.push(['house', o]);
    o.hurt = level;
    const gone = (A, i) => { A[i] = o.x; A[i + 1] = o.base - 1; A[i + 2] = o.z; };     // (squashed out of sight)
    this._move(o, 'rf', gone);
    if (level >= 2) {
      // walls down into a messy heap
      const b = o.base;
      this._move(o, 'w', (A, i) => { A[i] += (Math.random() - 0.5) * 2.2; A[i + 2] += (Math.random() - 0.5) * 2.2; A[i + 1] = b + (A[i + 1] - b) * 0.2 + Math.random() * 1.2; });
      this._move(o, 't', gone); this._move(o, 'gd', gone);
      this._heap(o);
      o.tops = o.tops || o.boxes.map((bx) => bx.top);
      for (const bx of o.boxes) bx.top = b + 0.3;          // (low enough to drive over)
    }
  }

  /** A heap of junk where a house was. */
  _heap(o) {
    const cols = [0x8d6e4a, 0x6b4f2a, 0xa1887f, 0x5d5d5d, 0x9c3d2b, 0xd7ccc8, 0x4e342e], c = new THREE.Color(), e = new THREE.Euler();
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * o.r * 0.8;
      const plank = Math.random() < 0.55;
      this._s.set(plank ? 2.5 + Math.random() * 2.5 : 0.8 + Math.random() * 1.4, plank ? 0.2 : 0.5 + Math.random() * 0.9, plank ? 0.35 : 0.8 + Math.random() * 1.2);
      this._p.set(o.x + Math.cos(a) * r, o.base + 0.2 + Math.random() * (1.6 - r / o.r), o.z + Math.sin(a) * r);
      this._q.setFromEuler(e.set((Math.random() - 0.5) * 1.2, Math.random() * 6.28, (Math.random() - 0.5) * 1.2));
      this._m4.compose(this._p, this._q, this._s);
      this.rubble.setMatrixAt(this.next, this._m4); this.rubble.setColorAt(this.next, c.set(cols[Math.floor(Math.random() * cols.length)]));
      this.next = (this.next + 1) % this.N;
    }
    this.rubble.instanceMatrix.needsUpdate = true; this.rubble.instanceColor.needsUpdate = true;
  }

  _tip(kind, o, x, z) {
    o.down = true; this.broken.push([kind, o]);
    // fall away from the tornado, a little sideways
    const a = Math.atan2(o.z - z, o.x - x) + (Math.random() - 0.5) * 0.8;
    this._ax.set(Math.sin(a), 0, -Math.cos(a));          // (axis across the fall)
    this._q.setFromAxisAngle(this._ax, 1.45 + Math.random() * 0.12);
    o.m.decompose(this._p, this._r, this._s);
    this._q2.copy(this._q).multiply(this._r);
    this._m4.compose(this._p, this._q2, this._s);
    if (kind === 'tree') {
      const T = this.trees;
      T.tm.setMatrixAt(o.i, this._m4); T.tm.instanceMatrix.needsUpdate = true;
      const im = o.pine ? T.pm : T.cm; im.setMatrixAt(o.j, this._m4); im.instanceMatrix.needsUpdate = true;
    } else for (const im of this.lamps.meshes) { im.setMatrixAt(o.i, this._m4); im.instanceMatrix.needsUpdate = true; }
    o.top0 = o.c.top; o.c.top = 0.2;                        // (lying down: drive over it)
  }

  /** Put everything back. */
  rebuild() {
    const dirty = new Set();
    for (const [kind, o] of this.broken) {
      if (kind === 'house') {
        for (const key of Object.keys(o.saved || {})) {
          const pos = this.meshes[key].geometry.attributes.position; pos.array.set(o.saved[key], o[key][0] * 3); dirty.add(pos);
        }
        if (o.tops) o.boxes.forEach((bx, k) => { bx.top = o.tops[k]; });
        o.saved = null; o.tops = null; o.hurt = 0;
      } else {
        if (kind === 'tree') {
          const T = this.trees;
          T.tm.setMatrixAt(o.i, o.m); dirty.add(T.tm.instanceMatrix);
          const im = o.pine ? T.pm : T.cm; im.setMatrixAt(o.j, o.m); dirty.add(im.instanceMatrix);
        } else for (const im of this.lamps.meshes) { im.setMatrixAt(o.i, o.m); dirty.add(im.instanceMatrix); }
        o.c.top = o.top0; o.down = false;
      }
    }
    for (const a of dirty) a.needsUpdate = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < this.N; k++) this.rubble.setMatrixAt(k, zero);
    this.rubble.instanceMatrix.needsUpdate = true; this.next = 0;
    const n = this.broken.length;
    this.broken = []; this.count = 0;
    return n;
  }
}
