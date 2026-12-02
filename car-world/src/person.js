// You on foot: a simple low-poly person (built in code) who walks and runs around the city and hops
// into any vehicle. Faces +z; the origin is between the feet.
import * as THREE from 'three';
import { groundHeight } from './city.js';
import { collidePoint } from './vehicles.js';

export class Person {
  constructor(scene, { shirt = 0xe5383b, pants = 0x2b3a55, skin = 0xe0ac85, hair = 0x4a2f1b } = {}) {
    const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
    const g = this.group = new THREE.Group();
    const part = (geo, mat, x, y, z) => { const p = new THREE.Mesh(geo, mat); p.position.set(x, y, z); p.castShadow = true; return p; };
    // hips pivot the legs, shoulders pivot the arms
    this.legs = [];
    for (const s of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.13, 0.86, 0); g.add(hip);
      hip.add(part(new THREE.BoxGeometry(0.2, 0.8, 0.22), m(pants), 0, -0.4, 0));
      hip.add(part(new THREE.BoxGeometry(0.22, 0.12, 0.32), m(0x222222), 0, -0.82, 0.05));
      this.legs.push(hip);
    }
    g.add(part(new THREE.BoxGeometry(0.5, 0.62, 0.3), m(shirt), 0, 1.18, 0));
    this.arms = [];
    for (const s of [1, -1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.33, 1.44, 0); g.add(sh);
      sh.add(part(new THREE.BoxGeometry(0.15, 0.62, 0.17), m(shirt), 0, -0.28, 0));
      sh.add(part(new THREE.BoxGeometry(0.13, 0.14, 0.14), m(skin), 0, -0.64, 0));
      this.arms.push(sh);
    }
    g.add(part(new THREE.BoxGeometry(0.14, 0.1, 0.14), m(skin), 0, 1.53, 0));
    g.add(part(new THREE.BoxGeometry(0.34, 0.36, 0.32), m(skin), 0, 1.76, 0));
    g.add(part(new THREE.BoxGeometry(0.36, 0.12, 0.34), m(hair), 0, 1.96, -0.01));
    g.add(part(new THREE.BoxGeometry(0.36, 0.22, 0.08), m(hair), 0, 1.86, -0.16));
    for (const s of [1, -1]) g.add(part(new THREE.BoxGeometry(0.05, 0.05, 0.02), m(0x111111), s * 0.08, 1.79, 0.165));
    scene.add(g);
    this.pos = new THREE.Vector3();
    this.facing = 0;
    this.speed = 0;
    this.phase = 0;
  }

  place(x, z, facing) { this.pos.set(x, groundHeight(x, z), z); this.facing = facing; this.speed = 0; this.sync(0); }
  show(on) { this.group.visible = on; }

  /** move: world direction (x, z) scaled 0..1; run: faster. camYaw turns the stick into a world direction. */
  update(dt, moveX, moveY, run, camYaw) {
    const len = Math.min(1, Math.hypot(moveX, moveY));
    const want = len > 0.05 ? (run ? 6.5 : 3.4) * len : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 8);
    if (len > 0.05) {
      // stick up = away from the camera
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      const dx = fx * moveY + rx * moveX, dz = fz * moveY + rz * moveX;
      const target = Math.atan2(dx, dz);
      let d = target - this.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    this.pos.x += Math.sin(this.facing) * this.speed * dt;
    this.pos.z += Math.cos(this.facing) * this.speed * dt;
    [this.pos.x, this.pos.z] = collidePoint(this.pos.x, this.pos.z, 0.35);
    this.sync(dt);
  }

  sync(dt) {
    const gy = groundHeight(this.pos.x, this.pos.z);
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 20 || 1);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;
    this.phase += dt * (2 + this.speed * 1.7);
    const swing = Math.min(0.9, this.speed * 0.17) * Math.sin(this.phase);
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.9; this.arms[1].rotation.x = swing * 0.9;
    this.group.position.y += Math.abs(Math.cos(this.phase)) * Math.min(0.08, this.speed * 0.012);
  }
}
