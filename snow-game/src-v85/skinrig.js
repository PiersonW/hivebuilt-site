// Riders made from a real 3D model (a .glb with a humanoid skeleton) instead of the built-in shapes.
// The rider's pose code (rider.js) still works out where every joint goes and places its simple shapes;
// SkinRig then reads those joints back and turns the model's bones to match, re-solving the arms and legs
// for the model's own limb lengths, so feet stay on the bindings and hands still reach grabs and poles.
// The built-in shapes are hidden while a model is on, and come back if the model can't load (the fallback).
//
//   useModel(rider, 'assets/characters/teal_rider.glb');   // or null to go back to the built-in shapes
//
// Skeletons it understands (facing +z, y up, any bind pose: T-pose, A-pose or with rest rotations):
//   Hips > Spine > Chest > Neck > Head; Chest > {Left,Right}Shoulder > Arm > ForeArm > Hand;
//   Hips > {Left,Right}UpLeg > Leg > Foot > ToeBase
// either with exactly those names, or Mixamo's (mixamorig:Hips ..., Spine > Spine1 > Spine2 as the chest,
// plus fingers and end bones, which just follow along). Each model is scaled to the same height.
import * as THREE from 'three';
import { lightenModel } from './art.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const HEIGHT = 1.79;         // every model is scaled to this height in metres, top of the helmet
const RIDER_LEG = 0.92;      // rider.js thigh + shin
const GLOW = 0.8;            // fill light on the riders' outfits (the scene is exposed for bright snow, which
                             // left jackets nearly black in the shade); the sun still shades the facets
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), NZ = new THREE.Vector3(0, 0, -1);

const loader = new GLTFLoader();
const cache = new Map();
const _fq = new THREE.Quaternion();
const clipsOf = new WeakMap();   // a model's own animation clips (plaza characters bring Idle, Walk, Run)
// low graphics: smaller textures and no detail maps on the models (see art.js)
let lowModels = false;
export function setLowModels(on) { lowModels = !!on; }
function lighten(scene) { return lowModels ? lightenModel(scene) : scene; }
function load(url) {
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, (g) => { const sc = lighten(g.scene); clipsOf.set(sc, g.animations || []); res(sc); }, undefined, rej)));
  return cache.get(url);
}
export const preloadModel = (url) => load(url).catch(() => {});

// the rider's built-in body shapes (hidden while a model is shown)
const parts = (r) => [...r.thighs, ...r.shins, ...r.boots, r.torso, r.pelvis, ...r.upperArms, ...r.foreArms, ...r.hands, r.head, r.helmet, r.goggles];

export function useModel(r, url) {
  r._modelWant = url || null;
  if (!url) { if (r.rig) r.rig.remove(); return; }
  if (r.rig && r.rig.url === url) return;
  load(url).then((scene) => {
    if (r._modelWant !== url) return;            // changed character while it was loading
    if (r.rig) r.rig.remove();
    r.rig = new SkinRig(r, scene, url);
    if (r.onRig) r.onRig(r.rig);
  }).catch((e) => { console.warn('Character model failed to load, using the built-in rider', url, e); });
}

// ---- small helpers (scratch objects, so posing allocates nothing per frame) ----
const _m = new THREE.Matrix4(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
// the rotation taking x to `a` (unit) and y to `ref` made perpendicular to `a`
function frame(a, ref, out) {
  _c1.copy(ref).addScaledVector(a, -ref.dot(a));
  if (_c1.lengthSq() < 1e-8) { _c1.set(-a.y, a.x, 0); if (_c1.lengthSq() < 1e-8) _c1.set(0, -a.z, a.y); }
  _c1.normalize(); _c2.crossVectors(a, _c1);
  _m.makeBasis(a, _c1, _c2);
  return out.setFromRotationMatrix(_m);
}
// the rotation that turns (restAxis, restRef) into (axis, ref)
function aim(axis, ref, restInv, out) { return frame(axis, ref, out).multiply(restInv); }
const restInvOf = (axis, ref) => frame(axis.clone().normalize(), ref, new THREE.Quaternion()).invert();

// both ends of a limb shape placed by rider.js placeLimb (unit tall along y, centred)
function ends(mesh, a, b) {
  const h = mesh.scale.y * 0.5;
  _c1.set(0, 1, 0).applyQuaternion(mesh.quaternion);
  a.copy(mesh.position).addScaledVector(_c1, -h);
  b.copy(mesh.position).addScaledVector(_c1, h);
}
// two-bone IK, no stretching: middle joint for a chain from `a` reaching toward `c`, bending toward `pole`
const _d = new THREE.Vector3(), _p = new THREE.Vector3();
function ik(a, c, l1, l2, pole, out) {
  _d.subVectors(c, a);
  let d = _d.length();
  const reach = (l1 + l2) * 0.999;
  d = Math.min(Math.max(d, 1e-4), reach);
  _d.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-8) _p.set(0, 0, 1);
  _p.normalize();
  return out.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
}
// sideways direction a joint sticks out of the line between the chain's ends (knee forward, elbow back)
function bendDir(a, mid, c, fallback, out) {
  _p.subVectors(c, a); const L = _p.lengthSq();
  if (L < 1e-8) return out.copy(fallback);
  out.subVectors(mid, a);
  out.addScaledVector(_p, -out.dot(_p) / L);
  if (out.lengthSq() < 1e-6) return out.copy(fallback);
  return out.normalize();
}

const SIDES = ['Left', 'Right'];      // index 0 = body +x side = the model's left
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const ROLES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'];
for (const s of SIDES) ROLES.push(s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand', s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase');
// each role's parent role (for the bind-pose offsets the posing uses)
const PARENT = { Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck' };
for (const s of SIDES) Object.assign(PARENT, { [s + 'Shoulder']: 'Chest', [s + 'Arm']: s + 'Shoulder', [s + 'ForeArm']: s + 'Arm', [s + 'Hand']: s + 'ForeArm',
  [s + 'UpLeg']: 'Hips', [s + 'Leg']: s + 'UpLeg', [s + 'Foot']: s + 'Leg', [s + 'ToeBase']: s + 'Foot' });
// bone name -> role ('mixamorig:Hips' arrives as 'mixamorigHips' after three.js tidies the names)
function roleOf(name) {
  const n = name.replace(/^mixamorig[:_]?/i, '');
  if (n === 'Spine2') return 'Chest';
  if (n === 'Spine1') return 'Spine1';          // between Spine and Chest: turns with the spine
  return ROLES.includes(n) ? n : null;
}

class SkinRig {
  constructor(r, scene, url) {
    this.r = r; this.url = url;
    this.clips = clipsOf.get(scene) || [];
    this.obj = SkeletonUtils.clone(scene);
    this.obj.updateMatrixWorld(true);
    // the bind pose (where every bone was when the mesh was skinned), in the model's own space
    let mesh = null;
    this.obj.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) throw new Error('model has no skinned mesh');
    const sk = mesh.skeleton, bindW = new Map();
    sk.bones.forEach((bone, i) => bindW.set(bone, mesh.matrixWorld.clone().multiply(sk.boneInverses[i].clone().invert())));
    const bones = [];
    this.obj.traverse((o) => { if (o.isBone) bones.push(o); });         // parents before children
    for (const bone of bones) if (!bindW.has(bone)) bindW.set(bone, (bindW.get(bone.parent) || bone.parent.matrixWorld).clone().multiply(bone.matrix));
    this.b = {}; this.bones = bones;
    const _p = V(), _q = Q(), _s = V();
    this.bind = new Map();        // bone -> { q: bind rotation (model space), lq: bind rotation relative to its parent, role }
    for (const bone of bones) {
      const role = roleOf(bone.name);
      if (role && !this.b[role]) this.b[role] = bone;
      const W = bindW.get(bone), PW = bone.parent && bone.parent.isBone ? bindW.get(bone.parent) : bone.parent.matrixWorld;
      W.decompose(_p, _q, _s);
      const local = PW.clone().invert().multiply(W), lp = V(), lq = Q(), ls = V();
      local.decompose(lp, lq, ls);
      bone.position.copy(lp); bone.quaternion.copy(lq);                 // start from the bind pose
      this.bind.set(bone, { q: _q.clone(), lq, lp: lp.clone(), pos: _p.clone(), role: role === 'Spine1' ? 'Spine' : role });
    }
    const b = this.b;
    const missing = ROLES.filter(n => !b[n]);
    if (missing.length) throw new Error('model is missing bones: ' + missing.join(', '));
    this.rootParentInv = this.b.Hips.parent.matrixWorld.clone().invert();    // model space -> the hips' parent
    this.rootParentQ = new THREE.Quaternion(); this.rootParentInv.clone().invert().decompose(_p, this.rootParentQ, _s);
    this._fixArmWeights();
    this._curlFingers();
    // size: scale to HEIGHT; ankles above the soles; how far the helmet top is above the head joint
    const box = new THREE.Box3();                  // (a model can arrive as several meshes, one per material)
    this.obj.traverse((o) => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    this.s = HEIGHT / (box.max.y - box.min.y);
    this.obj.scale.setScalar(this.s);
    const P = (role) => this.bind.get(b[role]).pos;
    this.ankle = Math.max(0.03, (P('LeftFoot').y + P('RightFoot').y) / 2 - box.min.y - 0.03);
    this.crownY = (box.max.y - P('Head').y) * this.s + 0.01;
    // bind-pose offset of each role from its parent role (model space)
    this.rest = Object.fromEntries(ROLES.filter(n => PARENT[n]).map(n => [n, P(n).clone().sub(P(PARENT[n]))]));
    // the posing treats "the hips" as the point between the hip joints (some rigs put the Hips bone off to a side)
    const C = P('LeftUpLeg').clone().add(P('RightUpLeg')).multiplyScalar(0.5);
    this.hipsOff = P('Hips').clone().sub(C);
    for (const n of ['Spine', 'LeftUpLeg', 'RightUpLeg']) this.rest[n].add(this.hipsOff);
    this.dq = Object.fromEntries(ROLES.map(n => [n, Q()]));                // this frame's turn for each role
    this.wq = new Map(bones.map(bn => [bn, Q()]));
    this.obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.frustumCulled = false;
        // brighter, truer colours (shared by every copy of this model, so only once)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.userData.brightened) continue;
          m.userData.brightened = true; m.envMapIntensity = 1.6;
          if (!m.emissive || m.name === 'lens') continue;
          if (m.map) { m.emissiveMap = m.map; m.emissive.setScalar(GLOW * 0.6); } else m.emissive.copy(m.color).multiplyScalar(GLOW);
          m.needsUpdate = true;
        }
      }
    });
    const R = this.rest, len = (n) => R[n].length();
    this.legL = [len('LeftLeg'), len('LeftFoot')];
    this.armL = [len('LeftForeArm'), len('LeftHand')];
    this.modelLeg = this.legL[0] + this.legL[1];
    // rest frames (axis + a reference direction) for each bone we aim
    this.inv = {
      body: restInvOf(UP, X),                          // hips / spine / chest: up, and left = +x
      upLeg: [restInvOf(R.LeftLeg, Z), restInvOf(R.RightLeg, Z)], leg: [restInvOf(R.LeftFoot, Z), restInvOf(R.RightFoot, Z)],   // knees bend forward
      foot: restInvOf(Z, UP),
      arm: [restInvOf(R.LeftForeArm, NZ), restInvOf(R.RightForeArm, NZ)],   // elbows bend back
      fore: [restInvOf(R.LeftHand, NZ), restInvOf(R.RightHand, NZ)],
    };
    // scratch
    this.t = {
      hip: [V(), V()], knee: [V(), V()], foot: [V(), V()], sh: [V(), V()], elbow: [V(), V()], hand: [V(), V()],
      hipC: V(), neck: V(), tmp: V(), tmp2: V(), up: V(), fwd: V(), left: V(), A: V(), H: V(), delta: V(),
      pole: V(), bend: V(), pChest: V(), pA: V(), pB: V(), K: V(), E: V(), ank: V(), tip: V(), grip: V(),
      qH: Q(), qS: Q(), qC: Q(), qN: Q(), qHead: Q(), q1: Q(), q2: Q(), q3: Q(), qi: Q(),
    };
    r.body.add(this.obj);
    for (const m of parts(r)) m.visible = false;
    this.update();
  }

  remove() {
    this.obj.removeFromParent();
    for (const m of parts(this.r)) m.visible = true;
    this.r.rig = null;
  }

  update() {
    const r = this.r, b = this.b, R = this.rest, t = this.t, s = this.s, I = this.inv, ANKLE = this.ankle;
    // 1. the rider's joints (body space, then model units)
    for (let i = 0; i < 2; i++) {
      ends(r.thighs[i], t.hip[i], t.knee[i]); ends(r.shins[i], t.tmp, t.foot[i]);
      ends(r.upperArms[i], t.sh[i], t.elbow[i]); ends(r.foreArms[i], t.tmp, t.hand[i]);
      for (const v of [t.hip[i], t.knee[i], t.foot[i], t.sh[i], t.elbow[i], t.hand[i]]) v.multiplyScalar(1 / s);
    }
    ends(r.torso, t.hipC, t.neck); t.hipC.multiplyScalar(1 / s); t.neck.multiplyScalar(1 / s);
    // feet sit flat on the board / skis (they tip with it)
    if (r.gear.visible && r.phantomT < 0 && r._bodyInv) t.up.set(0, 1, 0).transformDirection(r.gear.matrix).transformDirection(r._bodyInv);
    else t.up.copy(UP);

    // 3a. body directions: hips take half the forward lean, the chest the rest (chest turns with the shoulders)
    const torsoUp = t.tmp.subVectors(t.neck, t.hipC).normalize();
    t.left.subVectors(t.hip[0], t.hip[1]).normalize();
    t.tmp2.copy(UP).add(torsoUp).normalize();
    aim(t.tmp2, t.left, I.body, t.qH);

    // 2. hips over the feet. The rider's legs are a little bent even standing tall; the model stands
    // straighter (a tall, trim stance) and only really bends as the rider crouches: a leg that is
    // x short of straight on the rider is ~1.4 x^1.6 short on the model (5% -> 1%, 40% -> 33%).
    if (r.state === 'lift' || r.state === 'fly' || r.state === 'sled') t.H.copy(t.hipC);   // feet hang free: stay on the seat
    else {
      t.A.copy(t.foot[0]).add(t.foot[1]).multiplyScalar(0.5);
      let ext = 0;
      for (let i = 0; i < 2; i++) ext = Math.max(ext, t.hip[i].distanceTo(t.foot[i]) / (RIDER_LEG / s));
      const x = Math.max(0, 1 - ext), want = (1 - Math.min(x, 1.4 * Math.pow(x, 1.6))) * this.modelLeg * 0.995;
      t.fwd.subVectors(t.hipC, t.A).normalize();          // hips sit the same way over the feet as the rider's
      t.A.addScaledVector(t.up, ANKLE);
      let d = want;
      for (let it = 0; it < 3; it++) {                     // the longer leg ends up exactly `want` long
        t.H.copy(t.A).addScaledVector(t.fwd, d);
        let longest = 0;
        for (let i = 0; i < 2; i++) {
          t.E.copy(R[SIDES[i] + 'UpLeg']).applyQuaternion(t.qH).add(t.H);
          longest = Math.max(longest, t.E.distanceTo(t.ank.copy(t.foot[i]).addScaledVector(t.up, ANKLE)));
        }
        d *= want / Math.max(longest, 1e-3);
      }
      t.H.copy(t.A).addScaledVector(t.fwd, d);
    }
    t.delta.subVectors(t.H, t.hipC);                   // everything above the hips moves with them

    t.left.subVectors(t.sh[0], t.sh[1]).normalize();
    aim(torsoUp, t.left, I.body, t.qC);
    t.qS.slerpQuaternions(t.qH, t.qC, 0.5);
    t.qHead.copy(r.goggles.quaternion);
    t.qN.slerpQuaternions(t.qC, t.qHead, 0.5);
    this._hips(t.H);
    this._set('Hips', t.qH, null);
    this._set('Spine', t.qS, t.qH);
    this._set('Chest', t.qC, t.qS);
    this._set('Neck', t.qN, t.qC);
    this._set('Head', t.qHead, t.qN);
    // forward kinematics down to the chest
    const pChest = t.pChest.copy(R.Spine).applyQuaternion(t.qH).add(t.H).add(t.pB.copy(R.Chest).applyQuaternion(t.qS));
    // a grab the model's shorter arms can't reach: fold the body down toward it (up to 50 cm) until it can
    if (r.handAbs) {
      let over = 0;
      for (let i = 0; i < 2; i++) {
        const S = SIDES[i];
        const pArm = t.E.copy(R[S + 'Shoulder']).add(R[S + 'Arm']).applyQuaternion(t.qC).add(pChest);
        const d = t.tmp2.subVectors(t.hand[i], pArm), o = d.length() - (this.armL[0] + this.armL[1]) * 0.97;
        if (o > over) { over = o; t.fwd.copy(d).normalize(); }
      }
      if (over > 0) {
        over = Math.min(over, 0.5 / s);
        t.H.addScaledVector(t.fwd, over); pChest.addScaledVector(t.fwd, over);
        this._hips(t.H);
      }
    }

    // 4. arms: hands go where the rider's hands go (moved down with the body, except when grabbing the
    // board or pushing on the snow, where the hand has to land on that exact spot)
    const absHands = !!r.handAbs;
    for (let i = 0; i < 2; i++) {
      const S = SIDES[i];
      this._set(S + 'Shoulder', t.qC, t.qC);
      const pArm = t.E.copy(R[S + 'Shoulder']).add(R[S + 'Arm']).applyQuaternion(t.qC).add(pChest);
      const target = t.ank.copy(t.hand[i]); if (!absHands) target.add(t.delta);
      t.bend.copy(NZ).applyQuaternion(t.qC);
      bendDir(t.sh[i], t.elbow[i], t.hand[i], t.bend, t.pole);
      const elbow = ik(pArm, target, this.armL[0], this.armL[1], t.pole, t.K);
      bendDir(pArm, elbow, target, t.pole, t.bend);
      aim(t.tmp.subVectors(elbow, pArm).normalize(), t.bend, I.arm[i], t.q1);
      this._set(S + 'Arm', t.q1, t.qC);
      aim(t.tmp.subVectors(target, elbow).normalize(), t.bend, I.fore[i], t.q2);
      this._set(S + 'ForeArm', t.q2, t.q1);
      this._set(S + 'Hand', t.q2, t.q2);
      // ski poles: re-hang them from the model's hand
      const pole = r.poles[i];
      if (pole.visible) {
        const wrist = t.tip.copy(R[S + 'Hand']).applyQuaternion(t.q2).add(elbow);
        t.grip.copy(R[S + 'Hand']).normalize().applyQuaternion(t.q2).multiplyScalar(0.07).add(wrist).multiplyScalar(s);
        ends(pole, t.pA, t.pB);                         // (pA = rider's hand end, pB = tip)
        t.pB.x += t.grip.x - t.pA.x; t.pB.z += t.grip.z - t.pA.z;
        t.pA.copy(t.grip);
        const d = t.tmp.subVectors(t.pB, t.pA), L = d.length() || 1e-4;
        pole.position.copy(t.pA).addScaledVector(d, 0.5);
        pole.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L));
        pole.scale.y = L;
      }
    }

    // 5. legs: re-solve each leg for the model's own lengths, knee pointing where the rider's knee points
    for (let i = 0; i < 2; i++) {
      const S = SIDES[i];
      const pUp = t.E.copy(R[S + 'UpLeg']).applyQuaternion(t.qH).add(t.H);
      const ank = t.ank.copy(t.foot[i]).addScaledVector(t.up, ANKLE);
      t.bend.copy(Z).applyQuaternion(t.qH);
      bendDir(t.hip[i], t.knee[i], t.foot[i], t.bend, t.pole);
      const knee = ik(pUp, ank, this.legL[0], this.legL[1], t.pole, t.K);
      bendDir(pUp, knee, ank, t.pole, t.bend);
      aim(t.tmp.subVectors(knee, pUp).normalize(), t.bend, I.upLeg[i], t.q1);
      this._set(S + 'UpLeg', t.q1, t.qH);
      aim(t.tmp.subVectors(ank, knee).normalize(), t.bend, I.leg[i], t.q2);
      this._set(S + 'Leg', t.q2, t.q1);
      // foot flat on the board, toes the way the rider's boot points
      t.fwd.copy(Z).applyQuaternion(r.boots[i].quaternion);
      aim(t.fwd.addScaledVector(t.up, -t.fwd.dot(t.up)).normalize(), t.up, I.foot, t.q3);
      this._set(S + 'Foot', t.q3, t.q2);
      this._set(S + 'ToeBase', t.q3, t.q3);
    }
    this._hands(Math.min(0.1, Math.max(0, (performance.now() - (this._lastT || 0)) / 1000)));
    this._lastT = performance.now();
    this._apply();
  }

  // record a role's turn away from the bind pose (model space); _apply() sets the bones from these
  _set(role, q) { this.dq[role].copy(q); }
  // Auto-rigged models (Meshy) sometimes tie bits of the trousers (cargo pockets, the jacket hem) to the hands,
  // because the hands hang right beside them in the rest pose; when the arms move, those bits fly out. Give any
  // vertex that sits nearer a thigh than the arm it's tied to back to that thigh. (Once per model.)
  _fixArmWeights() {
    const pos = (role) => this.bind.get(this.b[role]).pos;
    const seg = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1))); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
    const arms = [], legs = [];
    for (const S of SIDES) {
      const A = pos(S + 'Arm'), F = pos(S + 'ForeArm'), H = pos(S + 'Hand');
      arms.push([A, F], [F, H], [H, H.clone().add(H.clone().sub(F).multiplyScalar(0.6))]);
      legs.push([pos(S + 'UpLeg'), pos(S + 'Leg')]);
    }
    const wristY = Math.max(pos('LeftHand').y, pos('RightHand').y);
    // which bones are arm bones (the arm, forearm, hand and fingers; not the shoulder)
    const armRoles = new Set(SIDES.flatMap(S => [S + 'Arm', S + 'ForeArm', S + 'Hand']));
    const isArm = (bone) => { for (let o = bone; o && o.isBone; o = o.parent) { const r = roleOf(o.name); if (r && armRoles.has(r)) return true; if (r) return false; } return false; };
    this.obj.traverse((m) => {
      if (!m.isSkinnedMesh || m.geometry.userData.armFixed) return;
      m.geometry.userData.armFixed = true;
      const sk = m.skeleton, armIdx = sk.bones.map(isArm), legIdx = SIDES.map(S => sk.bones.indexOf(this.b[S + 'UpLeg']));
      const P = m.geometry.attributes.position, I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, idx = m.geometry.index;
      const N = P.count, bp = [];
      for (let i = 0; i < N; i++) bp.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix));
      const armW = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (armIdx[I.getComponent(i, k)]) w += W.getComponent(i, k); return w; };
      const toThigh = (i) => {
        const v = bp[i], dL = legs.map(([a, b]) => seg(v, a, b)), side = dL[0] <= dL[1] ? 0 : 1, aw = armW(i);
        let slot = -1;
        for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === legIdx[side]) slot = k;
        for (let k = 0; k < 4; k++) if (armIdx[I.getComponent(i, k)]) { if (slot < 0) { slot = k; I.setComponent(i, k, legIdx[side]); W.setComponent(i, k, 0); } else if (k !== slot) W.setComponent(i, k, 0); }
        W.setComponent(i, slot, W.getComponent(i, slot) + aw);
      };
      let moved = 0;
      // 1. the surface as a graph (copies of a vertex at the same spot welded together)
      if (idx) {
        const key = new Map(), weld = new Int32Array(N);
        for (let i = 0; i < N; i++) { const v = bp[i], k = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`; if (!key.has(k)) key.set(k, i); weld[i] = key.get(k); }
        const nb = Array.from({ length: N }, () => []);
        for (let t = 0; t < idx.count; t += 3) {
          const a = weld[idx.getX(t)], b = weld[idx.getX(t + 1)], c = weld[idx.getX(t + 2)];
          nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b);
        }
        const members = new Map();      // welded id -> its copies
        for (let i = 0; i < N; i++) { const w = weld[i]; if (!members.has(w)) members.set(w, []); members.get(w).push(i); }
        // contested: vertices mostly on an arm bone, below the wrist. Grow outward along the surface from the
        // sleeve (arm vertices above the wrist) and from the trousers (vertices not on an arm); whichever
        // reaches a contested vertex first owns it. Pockets are reached from the trousers, gloves from the sleeve.
        const contested = new Uint8Array(N), dist = new Float64Array(N).fill(Infinity), label = new Int8Array(N);
        const heap = [];
        const push = (d, w, l) => { heap.push([d, w, l]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
        const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m2 = i; if (l < heap.length && heap[l][0] < heap[m2][0]) m2 = l; if (r < heap.length && heap[r][0] < heap[m2][0]) m2 = r; if (m2 === i) break; [heap[m2], heap[i]] = [heap[i], heap[m2]]; i = m2; } } return top; };
        for (const [w, list] of members) {
          const aw = Math.max(...list.map(armW)), y = bp[w].y;
          if (aw >= 0.5 && y <= wristY + 0.08) contested[w] = 1;
          else if (aw >= 0.5) { dist[w] = 0; label[w] = 1; push(0, w, 1); }          // sleeve
          else if (aw < 0.2 && y < wristY + 0.3) { dist[w] = 0; label[w] = 2; push(0, w, 2); }   // trousers
        }
        while (heap.length) {
          const [d, w, l] = pop();
          if (d > dist[w]) continue;
          for (const n of nb[w]) {
            if (!contested[n]) continue;
            const nd = d + bp[w].distanceTo(bp[n]);
            if (nd < dist[n]) { dist[n] = nd; label[n] = l; push(nd, n, l); }
          }
        }
        for (const [w, list] of members) if (contested[w] && label[w] === 2) for (const i of list) { toThigh(i); moved++; }
      }
      // 2. vertices only partly on an arm bone (blends at the edges): go with the thigh if they're nearer it
      for (let i = 0; i < N; i++) {
        const aw = armW(i);
        if (aw < 0.02 || aw >= 0.5) continue;
        const v = bp[i], dArm = Math.min(...arms.map(([a, b]) => seg(v, a, b))), dL = Math.min(...legs.map(([a, b]) => seg(v, a, b)));
        if (dL < dArm) { toThigh(i); moved++; }
      }
      if (moved) { I.needsUpdate = true; W.needsUpdate = true; }
      m.userData.armWeightsMoved = moved;
    });
  }

  // Models come with their fingers out straight (the pose they were modelled in), which looks stiff on a
  // rider. Find each finger joint's bend (toward the palm) once; every frame _hands() bends them by how
  // closed the hand should be: loose and relaxed most of the time, a fist on the poles, grabbing the
  // board, charging a jump or going fast.
  _curlFingers() {
    const FIST = [1.45, 1.6, 1.15, 0.4];      // radians at the 1st, 2nd, 3rd joint (and any after)
    const THUMB = [0.35, 0.75, 0.6];
    this.fingers = [[], []];                  // per hand: { bd, axis, angle }
    SIDES.forEach((S, h) => {
      const hand = this.b[S + 'Hand'];
      const H = this.bind.get(hand).pos;
      // the finger chains: bones under the hand that aren't a body role, first joint first
      const chains = hand.children.filter(c => c.isBone && !this.bind.get(c).role).map((first) => {
        const chain = [];
        for (let b = first; b; b = b.children.find(c => c.isBone)) chain.push(b);
        return chain;
      });
      const isThumb = (ch) => /thumb/i.test(ch[0].name);
      let fingers = chains.filter(ch => !isThumb(ch) && ch.length > 1);
      const thumb = chains.find(isThumb);
      if (fingers.length < 2) return;
      const pos = (b) => this.bind.get(b).pos;
      // Some rigs (your plaza character) start every finger at the same spot on the wrist, the first
      // bone running through the palm to the knuckle. That bone doesn't bend: the knuckles are where
      // the second bones start (bending the palm bone folds the whole finger at the wrist).
      const f0 = pos(fingers[0][0]);
      if (fingers.every(ch => pos(ch[0]).distanceTo(f0) < 0.004)) fingers = fingers.map(ch => ch.slice(1)).filter(ch => ch.length > 1);
      if (fingers.length < 2) return;
      // the palm's facing: across the knuckles × along the hand, turned toward the thumb's side
      const knuckles = fingers.map(ch => pos(ch[0]));
      let a = knuckles[0], b = knuckles[0];
      for (const k of knuckles) for (const m of knuckles) if (k.distanceTo(m) > a.distanceTo(b)) { a = k; b = m; }
      const across = V().subVectors(b, a).normalize();
      const along = knuckles.reduce((acc, k) => acc.add(k), V()).multiplyScalar(1 / knuckles.length).sub(H).normalize();
      const palm = V().crossVectors(across, along).normalize();
      if (thumb) {
        const tip = pos(thumb[thumb.length - 1]).clone().sub(H);
        if (palm.dot(tip) < 0) palm.negate();
      }
      const bend = (chain, angles) => chain.forEach((bone, i) => {
        const next = chain[i + 1];
        if (!next) return;                                   // the end bone: nothing to bend
        const bd = this.bind.get(bone);
        const dir = V().subVectors(pos(next), pos(bone)).normalize();
        // turning about dir × palm swings the finger toward the palm
        const axis = V().crossVectors(dir, palm);
        if (axis.lengthSq() < 1e-6) return;
        axis.normalize().applyQuaternion(bd.q.clone().invert());   // into the bone's own frame
        bd.lq0 = bd.lq.clone();
        this.fingers[h].push({ bd, axis, angle: angles[Math.min(i, angles.length - 1)] });
      });
      for (const ch of fingers) bend(ch, FIST);
      if (thumb) bend(thumb, THUMB);
    });
    this.grip = [0.3, 0.3];
    this._hands(0);
  }
  // How closed each hand is (0 open, 1 a fist), eased toward what the rider is doing.
  _hands(dt) {
    if (!this.fingers) return;
    const r = this.r;
    const onFoot = r.state === 'walk' || r.state === 'sled';
    const fist = !onFoot && (r.poles.some(p => p.visible) || !!r.grab || r.charge > 0.05 || r.speed > 13);
    const want = fist ? 1 : 0.3;                       // relaxed: a loose, natural curl
    for (let h = 0; h < 2; h++) {
      const g = this.grip[h] += (want - this.grip[h]) * Math.min(1, dt * 10);
      for (const f of this.fingers[h]) f.bd.lq.copy(f.bd.lq0).multiply(_fq.setFromAxisAngle(f.axis, f.angle * g));
    }
  }

  // Walking about on foot (the lodge): if the model brought its own Idle, Walk and Run animations (your
  // plaza character does), play those exactly as the plaza does (avatar-world character.ts animate()),
  // instead of the posed stepping. Call after the pose for the frame; returns false when the model has no such clips.
  hasPlazaMoves() { return ['Idle', 'Walk', 'Run'].every(n => this.clips.some(c => c.name === n)); }
  walkClip(dt, speed) {
    const find = (n) => this.clips.find(c => c.name === n);
    if (!this.mixer) {
      const walk = find('Walk'), idle = find('Idle'), run = find('Run');
      if (!walk || !idle) { this.mixer = false; return false; }
      this.mixer = new THREE.AnimationMixer(this.obj);
      this.acts = { idle: this.mixer.clipAction(idle), walk: this.mixer.clipAction(walk) };
      if (run) this.acts.run = this.mixer.clipAction(run);
      for (const a of Object.values(this.acts)) { a.play(); a.setEffectiveWeight(0); }
      this.w = { idle: 1, walk: 0, run: 0 };
    }
    if (this.mixer === false) return false;
    // back to the rest pose (the clips only turn bones; fingers keep their grip)
    for (const bone of this.bones) { const bd = this.bind.get(bone); bone.quaternion.copy(bd.lq); bone.position.copy(bd.lp); }
    // the plaza's numbers: idle under 0.25 m/s, walk under 2.6, else run; 0.2 s cross-fades
    const want = speed < 0.25 ? 'idle' : (speed < 2.6 || !this.acts.run) ? 'walk' : 'run';
    const step = dt / 0.2;
    for (const k of Object.keys(this.acts)) {
      this.w[k] = k === want ? Math.min(1, this.w[k] + step) : Math.max(0, this.w[k] - step);
      this.acts[k].setEffectiveWeight(this.w[k]);
    }
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    // each clip looks right at its own ground speed (walk 1.6, run 5.6 m/s); never slower than that (no moon-walking)
    this.acts.walk.timeScale = clamp(speed / 1.6, 0.8, 1.6);
    if (this.acts.run) this.acts.run.timeScale = clamp(speed / 5.6, 1, 1.5);
    this.mixer.update(dt);
    return true;
  }

  _hips(H) { this.b.Hips.position.copy(this.hipsOff).applyQuaternion(this.t.qH).add(H).applyMatrix4(this.rootParentInv); }
  _apply() {
    const qi = this.t.qi;
    for (const bone of this.bones) {
      const bd = this.bind.get(bone), w = this.wq.get(bone);
      const pw = bone.parent && bone.parent.isBone ? this.wq.get(bone.parent) : this.rootParentQ;
      if (bd.role) w.copy(this.dq[bd.role]).multiply(bd.q);            // turned with its role
      else w.copy(pw).multiply(bd.lq);                                 // fingers, end bones: follow the parent
      bone.quaternion.copy(qi.copy(pw).invert()).multiply(w);
    }
  }

}

