// The helicopter that drops you at the start: hovers high over the mountain with the door open,
// then peels away once you jump.
import * as THREE from 'three';
import { useHeliModel } from './helimodel.js';
import { makeUfo } from './ufomodel.js';
import { WORLD } from './terrain.js';

const SKID = 1.81;      // cabin centre to the bottom of the skids
// UFO mode (rescue in the backcountry at night): the same flying, but it hovers UFO_HOVER m over the spot
// instead of landing, beams you up (RISE_T s), and you jump out of its belly instead of a door.
const UFO_HOVER = 14, RISE_T = 3.2;
// Flying it yourself (piloted): top speed forward / back, climb rate, turn rate, highest you can go over the snow
const PILOT = { fwd: 38, back: 10, climb: 10, turn: 1.15, ceiling: 420 };

export class Helicopter {
  constructor(scene) {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: 0xd8362b, roughness: 0.45, metalness: 0.2, flatShading: true });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5, flatShading: true });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d2b3a, roughness: 0.1, metalness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.6 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
    // cabin (nose toward -z), with an open door on the right (+x) side
    add(new THREE.BoxGeometry(2.4, 2.2, 4.6), paint, 0, 0, 0);
    add(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 10, 1, false, 0, Math.PI), paint, 0, 0, -2.3, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(2.3, 1.0, 1.6), glass, 0, 0.35, -2.7, -0.35);
    add(new THREE.BoxGeometry(0.05, 1.6, 1.8), dark, 1.21, 0, 0.2);            // open doorways, both sides
    add(new THREE.BoxGeometry(0.05, 1.6, 1.8), dark, -1.21, 0, 0.2);
    add(new THREE.BoxGeometry(2.42, 0.25, 4.62), white, 0, -0.6, 0);            // stripe
    // tail boom, fin and tail rotor
    add(new THREE.BoxGeometry(0.55, 0.6, 6.5), paint, 0, 0.45, 5.4);
    add(new THREE.BoxGeometry(0.15, 1.8, 1.1), paint, 0, 1.2, 8.4);
    this.tailRotor = add(new THREE.BoxGeometry(0.06, 1.6, 0.2), dark, 0.25, 1.2, 8.4);
    // skids
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.12, 0.12, 4.6), dark, s * 1.15, -1.75, 0.1);
      for (const z of [-1.2, 1.3]) add(new THREE.BoxGeometry(0.08, 0.7, 0.08), dark, s * 1.05, -1.4, z, 0, 0, s * 0.25);
    }
    // main rotor
    add(new THREE.CylinderGeometry(0.25, 0.3, 0.6, 8), dark, 0, 1.35, 0);
    this.rotor = new THREE.Group(); this.rotor.position.set(0, 1.7, 0); g.add(this.rotor);
    for (const a of [0, Math.PI / 2]) add(new THREE.BoxGeometry(11, 0.06, 0.4), dark, 0, 0, 0, 0, a, 0, this.rotor);
    this.group = g;
    g.visible = false;
    scene.add(g);
    this.t = 0;
    this.leaving = 0;
    this.vel = new THREE.Vector3();
    useHeliModel(this);       // the Meshy model replaces these blocks once it has loaded
    // the UFO: its own group (kept level, spinning slowly) that follows this one's position in UFO mode
    this.isUfo = false; this.rise = 1;
    this.piloted = false; this.ctl = { fwd: 0, turn: 0, lift: 0 }; this.vy = 0;     // flying it yourself (see _pilot)
    this.ufo = makeUfo(); this.ufo.group.visible = false; scene.add(this.ufo.group);
  }

  // Switch between the helicopter and the UFO (call before fetch / patrol).
  setUfo(on) {
    this.isUfo = !!on;
    this.ufo.group.visible = this.isUfo && this.group.visible;
    if (!on) this.ufo.setBeam(false);
  }

  // Hover at `pos`, nose pointing along `yaw` (0 = downhill, -z).
  hover(pos, yaw) {
    this.home = pos.clone(); this.yaw = yaw;
    this.group.position.copy(pos);
    this.group.rotation.set(0, -yaw, 0);
    this.group.visible = true;
    this.leaving = 0; this.vel.set(0, 0, 0);
  }

  // Fly back and forth across the top of the mountain on its own: between two points, turning round
  // gently at each end, holding a steady height over the ridge.
  patrol(terrain, a, b, pos) {
    this.setUfo(false);      // (the drop at the start is always the helicopter)
    this.terrain = terrain; this.route = [a, b]; this.leg = 1; this.speed = 17;
    this.altAbs = null; this.lift = null; this.landed = false; this.fetching = false;
    this.home = null; this.leaving = 0; this.vel.set(0, 0, 0);
    this.group.position.copy(pos);
    this.yaw = Math.atan2(b.x - pos.x, -(b.z - pos.z));
    this.group.rotation.set(0, -this.yaw, 0, 'YXZ');
    this.group.visible = true; this.bank = 0;
  }

  // The doorway on the downhill side (where you stand) and its outward direction.
  door() {
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const side = right.z < 0 ? 1 : -1;            // whichever side faces down the mountain
    if (this.isUfo) {
      // the UFO's belly: you hang just under it (floating up from the snow while it beams you up)
      const belly = this.group.position.clone(); belly.y -= 2.3;
      if (this.rise < 1 && this.riseFrom) {
        const k = this.rise * this.rise * (3 - 2 * this.rise);
        belly.lerpVectors(this.riseFrom, belly, k);
      }
      return { pos: belly, out: right.multiplyScalar(side), side };
    }
    this.group.updateMatrixWorld();
    return { pos: this.group.localToWorld(new THREE.Vector3(side * 1.35, -1.75, 0.2)), out: right.multiplyScalar(side), side };
  }

  doorPoint() { return this.door().pos; }

  leave() { this.leaving = 0.001; this.route = null; this.fetching = false; this.landed = false; this.lift = null; }

  hide() { this.piloted = false; this.group.visible = false; this.ufo.group.visible = false; this.ufo.setBeam(false); this.rise = 1; this.leaving = 0; this.route = null; this.fetching = false; this.landed = false; this.lift = null; this.altAbs = null; }

  // Called in to pick you up: comes in high from `from`, flies to the landing spot `target`, comes down and
  // lands on the snow there (skids on the ground, rotors turning). `landed` is true once it's down.
  fetch(terrain, from, target) {
    this.terrain = terrain; this.fetching = true; this.target = target.clone();
    this.route = null; this.home = null; this.leaving = 0; this.vel.set(0, 0, 0);
    this.landed = false; this.lift = null; this.altAbs = null;
    this.group.position.copy(from);
    this.yaw = Math.atan2(target.x - from.x, -(target.z - from.z)); this.bank = 0; this.speed = 0;
    this.group.visible = true; this.hovering = false;
  }

  // You're aboard: lift straight up off the snow, then fly to and back and forth between a and b,
  // climbing to `alt` (metres above sea level, and always at least 60 m over the snow).
  // (UFO: `from` is where you stand on the snow; it beams you up into its belly first, then flies off)
  takeOff(a, b, alt, from) {
    this.fetching = false; this.landed = false; this.hovering = false;
    this.route = [a, b]; this.speed = 0; this.altAbs = alt; this.bank = 0;
    const p = this.group.position;
    this.leg = Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? 0 : 1;
    this.lift = 0;
    if (this.isUfo) { this.rise = 0; this.riseFrom = from ? from.clone() : null; this.ufo.setBeam(true); }
  }

  update(dt) {
    if (!this.group.visible) { if (this.ufo.group.visible) this.ufo.group.visible = false; return; }
    this.t += dt;
    // UFO mode: the helicopter's parts stay hidden (the Meshy model may swap them in at any time)
    for (const c of this.group.children) c.visible = !this.isUfo;
    if (this.isUfo) this._ufoFollow(dt);
    // UFO beaming you up: hold still over the spot until you're inside, then lift off as usual
    if (this.isUfo && this.rise < 1) {
      this.rise = Math.min(1, this.rise + dt / RISE_T);
      if (this.rise >= 1) this.ufo.setBeam(false);
      this.vel.set(0, 0, 0);
      return;
    }
    this.rotor.rotation.y += dt * 28;
    this.tailRotor.rotation.x += dt * 40;
    if (this.piloted && !this.leaving) { this._pilot(dt); return; }
    if (this.leaving > 0) {
      // bank away and climb out
      this.leaving += dt;
      if (this.leaving > 1.5) this.yaw -= dt * 0.35;        // swing round to the left, away from you
      const f = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.vel.lerp(f.multiplyScalar(this.leaving > 1.5 ? 16 : 2).setY(this.leaving > 1.5 ? 6 : 1), 1 - Math.exp(-0.7 * dt));
      this.group.position.addScaledVector(this.vel, dt);
      this.group.rotation.set(-Math.min(0.2, this.leaving * 0.06), -this.yaw, Math.min(0.3, Math.max(0, this.leaving - 1.5) * 0.15), 'YXZ');
      if (this.leaving > 14) this.hide();
    } else if (this.fetching) {
      const T = this.terrain, p = this.group.position, t = this.target;
      // hover a few metres to the side of you, nose into the slope
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      const want = d > 8 ? Math.atan2(dx, -dz) : this.yaw;
      let dy = want - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      const turn = Math.max(-1.2, Math.min(1.2, dy * 2));
      this.yaw += turn * dt;
      this.bank += (turn * 0.35 - this.bank) * Math.min(1, dt * 2);
      const sp = Math.min(42, d * 0.7) * Math.max(0.2, Math.cos(Math.min(1.5, Math.abs(dy))));
      this.speed += (sp - this.speed) * Math.min(1, dt * 1.5);
      if (d > 0.5) { const k = Math.min(d, this.speed * dt) / d; p.x += dx * k; p.z += dz * k; }
      let ground = -Infinity;
      for (const [ox, oz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) ground = Math.max(ground, T.heightAt(p.x + ox, p.z + oz));
      // high on the way in, then down onto the snow at the spot (skids 1.81 m under the cabin)
      const gc = T.heightAt(p.x, p.z);
      const alt = this.isUfo ? (d > 90 ? ground + 45 : ground + UFO_HOVER + Math.max(0, d - 4) * 0.3)
        : d > 90 ? ground + 45 : d > 4 ? ground + 3 + (d - 4) * 0.5 : gc + SKID + Math.max(0, d - 1) * 0.6;
      if (this.isUfo && d < 30 && !this.ufo.beamOn) this.ufo.setBeam(true);     // beam on as it comes over you
      p.y += (alt - p.y) * Math.min(1, dt * (d > 90 ? 0.8 : 1.4)) + (d > 4 ? Math.sin(this.t * 1.3) * 0.004 : 0);
      this.vel.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(this.speed);
      this.group.rotation.set(Math.min(0.22, this.speed * 0.006), -this.yaw, -this.bank, 'YXZ');
      // UFO: no landing, it just stops and hovers over the spot with the beam on
      if (this.isUfo && d < 1.2 && Math.abs(p.y - alt) < 0.6) {
        this.fetching = false; this.landed = true; this.hovering = true; this.speed = 0; this.vel.set(0, 0, 0);
        p.x = t.x; p.z = t.z;
        this.groundQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.yaw, 0));
      }
      // touchdown: skids flat on the slope
      else if (!this.isUfo && d < 1.2 && p.y - gc < SKID + 0.25) {
        this.fetching = false; this.landed = true; this.hovering = true; this.speed = 0; this.vel.set(0, 0, 0);
        p.x = t.x; p.z = t.z; p.y = T.heightAt(p.x, p.z) + SKID;
        const n = T.normalAt(p.x, p.z, new THREE.Vector3());
        this.groundQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
          .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.yaw, 0)));
        this.group.quaternion.copy(this.groundQ);
      }
    } else if (this.landed) {
      // sitting on the snow, rotors turning, waiting for you (UFO: hovering over the spot, bobbing a little)
      this.group.quaternion.copy(this.groundQ);
      if (this.isUfo) { const p = this.group.position; p.y = this.terrain.heightAt(p.x, p.z) + UFO_HOVER + Math.sin(this.t * 1.4) * 0.25; }
    } else if (this.lift !== null && this.lift !== undefined && this.route) {
      // lifting off: straight up, levelling out
      this.lift += dt;
      const p = this.group.position;
      p.y += Math.min(9, this.lift * 4) * dt;
      const level = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.yaw, 0, 'YXZ'));
      this.group.quaternion.slerp(level, Math.min(1, dt * 1.5));
      this.vel.set(0, Math.min(9, this.lift * 4), 0);
      if (this.lift > 3.2) this.lift = null;
    } else if (this.route) {
      const T = this.terrain, p = this.group.position, tgt = this.route[this.leg];
      // (picked you up: hurry over to the route, then cruise along it)
      const far = this.altAbs ? Math.min(...this.route.map(q => Math.hypot(q.x - p.x, q.z - p.z))) > 150 : p.x > 340;
      this.speed += ((far ? 34 : 17) - this.speed) * Math.min(1, dt * 0.5);
      if (Math.hypot(tgt.x - p.x, tgt.z - p.z) < 40) this.leg = 1 - this.leg;
      const want = Math.atan2(tgt.x - p.x, -(tgt.z - p.z));
      let d = want - this.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const turn = Math.max(-0.45, Math.min(0.45, d * 1.2));
      this.yaw += turn * dt;
      this.bank += (turn * 0.5 - this.bank) * Math.min(1, dt * 2);
      const f = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      p.addScaledVector(f, this.speed * dt);
      // hold ~140 m over the highest snow just below and ahead (room for a long wingsuit flight)
      let ground = -Infinity;
      for (const k of [0, 25, 50, 80]) ground = Math.max(ground, T.heightAt(p.x + f.x * k, p.z + f.z * k));
      if (this.altAbs) {
        // climbing to a set height (no faster than ~22 m/s), never closer than 60 m to the snow
        const dy = (Math.max(this.altAbs, ground + 60) - p.y) * Math.min(1, dt * 0.6);
        p.y += Math.max(-22 * dt, Math.min(22 * dt, dy)) + Math.sin(this.t * 1.3) * 0.01;
      } else p.y += (ground + 140 - p.y) * Math.min(1, dt * 0.6) + Math.sin(this.t * 1.3) * 0.01;
      this.vel.copy(f).multiplyScalar(this.speed);
      this.group.rotation.set(0.06, -this.yaw, -this.bank, 'YXZ');      // nose a touch down, banking in turns
    } else if (this.home) {
      // gentle hover bob
      this.group.position.y = this.home.y + Math.sin(this.t * 1.3) * 0.25;
      this.group.rotation.z = Math.sin(this.t * 0.9) * 0.02;
    }
  }

  // You're flying it: ctl.fwd (-1..1) forward / back, ctl.turn (-1..1), ctl.lift (-1..1) climb / descend.
  // Come down slowly onto the snow and it lands (landed = true); climb to take off again. Trees just bump you.
  _pilot(dt) {
    const T = this.terrain, p = this.group.position, c = this.ctl;
    this.fetching = false; this.route = null; this.lift = null; this.hovering = false;
    if (this.landed) {
      this.speed = 0; this.vy = 0; this.vel.set(0, 0, 0);
      if (c.lift > 0.2) { this.landed = false; this.vy = 2; }
      else { if (this.groundQ) this.group.quaternion.copy(this.groundQ); return; }
    }
    this.yaw += (c.turn || 0) * PILOT.turn * dt;
    const wantV = (c.fwd || 0) >= 0 ? (c.fwd || 0) * PILOT.fwd : (c.fwd || 0) * PILOT.back;
    this.speed = (this.speed || 0) + (wantV - (this.speed || 0)) * Math.min(1, dt * 0.9);
    this.vy += ((c.lift || 0) * PILOT.climb - this.vy) * Math.min(1, dt * 2.2);
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    p.addScaledVector(f, this.speed * dt); p.y += this.vy * dt;
    // stay over the map
    const M = 15;
    p.x = Math.max(WORLD.x0 + M, Math.min(WORLD.x1 - M, p.x)); p.z = Math.max(WORLD.zBot + M, Math.min(WORLD.zTop - M, p.z));
    // the snow under the skids (and a bit around), and a ceiling
    let ground = -Infinity;
    for (const [ox, oz] of [[0, 0], [2, 0], [-2, 0], [0, 3], [0, -3]]) ground = Math.max(ground, T.heightAt(p.x + ox, p.z + oz));
    if (p.y > ground + PILOT.ceiling) { p.y = ground + PILOT.ceiling; this.vy = Math.min(this.vy, 0); }
    if (p.y < ground + SKID) {
      p.y = ground + SKID;
      // slow and coming down: touchdown, skids flat on the slope
      if (this.vy <= 0.5 && Math.abs(this.speed) < 7 && (c.lift || 0) <= 0) {
        this.landed = true; this.speed = 0; this.vy = 0;
        const n = T.normalAt(p.x, p.z, new THREE.Vector3());
        this.groundQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.yaw, 0)));
        this.group.quaternion.copy(this.groundQ); this.vel.set(0, 0, 0);
        return;
      }
      this.vy = Math.max(this.vy, 0);
    }
    // trees and towers: a bump back, no crash
    const t = T.treeNear(p.x, p.z);
    if (t && p.y - SKID < (t.y || ground) + (t.h || 6)) { p.addScaledVector(f, -this.speed * dt * 2); this.speed *= -0.3; }
    this.vel.copy(f).multiplyScalar(this.speed); this.vel.y = this.vy;
    this.bank += ((c.turn || 0) * 0.35 * Math.min(1, Math.abs(this.speed) / 20) - this.bank) * Math.min(1, dt * 2.5);
    this.group.rotation.set(Math.max(-0.12, Math.min(0.25, this.speed * 0.006)), -this.yaw, -this.bank, 'YXZ');
  }

  // A friend's helicopter (or UFO): just drawn where their game says it is, rotors turning.
  showRemote(pos, quat, ufo, dt, terrain) {
    this.terrain = terrain;
    if (ufo !== this.isUfo) this.setUfo(ufo);
    const g = this.group; g.visible = true;
    g.position.copy(pos); g.quaternion.copy(quat);
    for (const c of g.children) c.visible = !this.isUfo;
    this.rotor.rotation.y += dt * 28; this.tailRotor.rotation.x += dt * 40;
    if (this.isUfo) { this.vel.set(0, 0, 0); this._ufoFollow(dt); } else if (this.ufo.group.visible) this.ufo.group.visible = false;
  }
  hideRemote() { this.group.visible = false; this.ufo.group.visible = false; this.ufo.setBeam(false); }

  // The UFO sits on this group's position (its underside), kept level with a slight tilt into the way it flies.
  _ufoFollow(dt) {
    const u = this.ufo;
    u.group.visible = true;
    u.group.position.copy(this.group.position);
    const tiltX = Math.max(-0.25, Math.min(0.25, -this.vel.z * 0.008)), tiltZ = Math.max(-0.25, Math.min(0.25, this.vel.x * 0.008));
    u.group.rotation.x += (tiltX - u.group.rotation.x) * Math.min(1, dt * 2);
    u.group.rotation.z += (tiltZ - u.group.rotation.z) * Math.min(1, dt * 2);
    if (u.beamOn) u.setBeamLength(Math.max(2, this.group.position.y - this.terrain.heightAt(this.group.position.x, this.group.position.z) + 1));
    u.update(dt);
  }
}
