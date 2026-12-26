// The forest up close. Every tree on the mountain is drawn as a small picture of itself (terrain.js, pines.js);
// the ones within `radius` of the camera swap to full trees with boughs that sway. Re-picked whenever the
// camera moves 5 m.
import * as THREE from 'three';
import { PineArt } from './pines.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class TreeLOD {
  constructor(scene, terrain, renderer, { radius = 110, max = 900, low = false } = {}) {
    this.scene = scene; this.terrain = terrain; this.radius = radius; this.max = max; this.shown = new Set(); this.lastPos = null;
    const art = new PineArt({ low }), at = art.bakeAtlas(renderer), F = terrain.treeFarMat.userData.u;
    F.atlas.value = at.color; F.atlasN.value = at.normal;
    const mat = this.mat = art.nearMaterial(terrain.bakedUniforms);
    this.variants = art.geos.map((geo) => {
      const im = new THREE.InstancedMesh(geo, mat, this.max);
      im.count = 0; im.frustumCulled = false; im.receiveShadow = !low; im.castShadow = !low;
      this.scene.add(im); return [im];
    });
    this.ready = true;
  }

  setShadows(on) { this.casting = on; for (const [im] of this.variants) im.castShadow = on; }

  // call every frame with the camera position
  update(cam) {
    if (!this.ready) return;
    if (this.lastPos && (cam.x - this.lastPos.x) ** 2 + (cam.z - this.lastPos.z) ** 2 < 25) return;
    this.lastPos = { x: cam.x, z: cam.z };
    const R2 = this.radius * this.radius, near = new Set(), counts = this.variants.map(() => 0);
    for (const t of this.terrain.trees) {
      if (t.kind !== 'tree' || !t.near) continue;
      const dx = t.x - cam.x, dz = t.z - cam.z;
      if (dx * dx + dz * dz > R2 || counts[t.v] >= this.max) continue;
      for (const im of this.variants[t.v]) im.setMatrixAt(counts[t.v], t.near);
      counts[t.v]++; near.add(t);
    }
    this.variants.forEach((parts, v) => { for (const im of parts) { im.count = counts[v]; im.instanceMatrix.needsUpdate = true; } });
    // the pictures: hide the ones now drawn in full, bring back the ones that dropped out
    const touched = new Set();
    for (const t of near) if (!this.shown.has(t)) { t.mesh.setMatrixAt(t.i, ZERO); touched.add(t.mesh); }
    for (const t of this.shown) if (!near.has(t)) { t.mesh.setMatrixAt(t.i, t.far); touched.add(t.mesh); }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    this.shown = near;
  }
}
