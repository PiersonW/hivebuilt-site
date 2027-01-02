// Skinned people: motion capture underneath, with limbs aimed by hand on top (reaching, flailing, holding).
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { A, patch, grp, lerp, clamp, V3 } from './world.js?v=2';

const DOWN = V3(0, -1, 0), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), e1 = new T.Euler(), v1 = V3(), v2 = V3();
const SIDES = ['R', 'L']; // index 0 is the limb at -x, which is the person's right
const rigs = {};
let clips = null;
function makeClips() {
  clips = {}; const F = 1 / 32767;
  for (const [n, c] of Object.entries(A.cj)) {
    const tr = []; for (const [k, o, cnt] of c.tracks) {
      const [b, t] = k.split('|'), name = b.replace(/ /g, '_'), w = t === 't' ? 3 : 4, times = new Float32Array(cnt), vals = new Float32Array(cnt * w);
      for (let i = 0; i < cnt; i++) times[i] = cnt > 1 ? i / (cnt - 1) * c.dur : 0; for (let i = 0; i < cnt * w; i++) vals[i] = A.cb[o + i] * (w === 3 ? 1 / 8192 : F);
      tr.push(w === 3 ? new T.VectorKeyframeTrack(name + '.position', times, vals) : new T.QuaternionKeyframeTrack(name + '.quaternion', times, vals));
    } clips[n] = { clip: new T.AnimationClip(n, c.dur, tr), speed: c.speed, loop: c.loop };
  }
}
/** World-space (really character-space) rotation of a bone, walking up to `root`. */
function charQ(o, root, out) { out.identity(); while (o && o !== root) { out.premultiply(o.quaternion); o = o.parent; } return out; }
function rig(key) { // measure the rest pose once per model
  if (rigs[key]) return rigs[key]; const s = A.m[key], r = rigs[key] = { calib: {}, rest: {} }; s.updateMatrixWorld(true);
  const bone = n => s.getObjectByName(n), P = n => bone(n).getWorldPosition(V3());
  const cal = (n, child) => { const d = P(child).sub(P(n)).normalize(); r.calib[n] = new T.Quaternion().setFromUnitVectors(d, DOWN).multiply(bone(n).getWorldQuaternion(new T.Quaternion())); };
  if (bone('Bip01_Head')) for (const S of SIDES) { cal(`Bip01_${S}_UpperArm`, `Bip01_${S}_Forearm`); cal(`Bip01_${S}_Forearm`, `Bip01_${S}_Hand`); cal(`Bip01_${S}_Thigh`, `Bip01_${S}_Calf`); cal(`Bip01_${S}_Calf`, `Bip01_${S}_Foot`); }
  s.traverse(o => { if (o.isBone || o.name.includes('_')) r.rest[o.name] = o.getWorldQuaternion(new T.Quaternion()); });
  const head = s.getObjectByName('Bip01_Head'); r.headY = head ? head.getWorldPosition(V3()).y : 0; r.max = 0; r.front = 0; r.hipY = s.getObjectByName('Bip01').position.y;
  s.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += 2) { o.getVertexPosition(i, v1).applyMatrix4(o.matrixWorld); r.max = Math.max(r.max, v1.y); if (head && v1.y > r.headY + .03) r.front = Math.max(r.front, v1.z); } } });
  return r;
}
const SETS = { m: { idle: 'm_idle_neutral_01', walk: 'm_walk_neutral_01', run: 'm_run_neutral_01', sit: 'm_sit_chair_idle_neutral_01', drunk: 'm_walk_drunk', laugh: 'm_gestic_laugh_loud', look: 'm_idle_look_around_01', fast: 'm_walk_fast_01' }, f: { idle: 'f_idle_neutral_01', walk: 'f_walk_neutral_01', run: 'f_run_neutral_01', sit: 'f_sit_chair_idle_neutral_01', drunk: 'm_walk_drunk', laugh: 'm_gestic_laugh_loud', look: 'm_idle_look_around_01', fast: 'f_walk_neutral_01' } };

export function human(key, sex = 'm') {
  if (!clips) makeClips(); const r = rig(key), g = new T.Group(), tilt = grp(0, 0, 0, g), s = clone(A.m[key]); tilt.add(s);
  s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (!o.material.userData.p) { patch(o.material); o.material.userData.p = 1; } } });
  const cut = []; s.traverse(o => { if (o.isSkinnedMesh && o.material.alphaTest > 0) cut.push(o); }); // hair: solid core plus a soft blended fringe
  for (const o of cut) { const m = o.material.userData.soft ||= patch(Object.assign(o.material.clone(), { transparent: true, alphaTest: .03, depthWrite: false })); const c = new T.SkinnedMesh(o.geometry, m); c.name = o.name + '_soft'; c.bind(o.skeleton, o.bindMatrix); c.frustumCulled = false; c.receiveShadow = true; c.renderOrder = 1; o.parent.add(c); c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); }
  const B = n => s.getObjectByName('Bip01_' + n), head = B('Head'), iq = r.rest.Bip01_Head.clone().invert();
  const at = (y, z) => { const t = new T.Group(); t.quaternion.copy(iq); t.position.copy(v1.set(0, y, z).applyQuaternion(iq)); head.add(t); return t; };
  const hands = SIDES.map(S => { const h = new T.Group(); h.position.set(.095, .03, 0); B(S + '_Hand').add(h); return h; });
  const b = { key, g, tilt, root: s, head, top: at(r.max - r.headY - .012, .012), face: at((r.max - r.headY) * .5, r.front - .015), hands, k: r.max / 1.82, r, act: {}, cur: 'idle', mixer: new T.AnimationMixer(s),
    lim: [0, 1, 2, 3].map(i => ({ x: 0, e: 0, z: 0, w: 0, tx: 0, te: 0, tz: 0, tw: 0, f: .3, up: B(SIDES[i % 2] + (i < 2 ? '_UpperArm' : '_Thigh')), lo: B(SIDES[i % 2] + (i < 2 ? '_Forearm' : '_Calf')) })), hx: 0, hy: 0, jaw: B('MJaw'), fing: SIDES.map(S => [1, 2, 3, 4].flatMap(n => [B(`${S}_Finger${n}`), B(`${S}_Finger${n}1`)])), grip: [0, 0] };
  for (const [k, n] of Object.entries(SETS[sex])) { const c = clips[n], a = b.mixer.clipAction(c.clip.clone()); if (!c.loop) a.setLoop(T.LoopPingPong, Infinity); const pt = a.getClip().tracks.find(t => t.name === 'Bip01.position'); if (pt) for (let i = 1; i < pt.values.length; i += 3) pt.values[i] *= r.hipY / .9; a.enabled = true; a.setEffectiveWeight(k === 'idle' ? 1 : 0); a.play(); a.time = Math.random() * c.clip.duration; b.act[k] = a; a.sp = c.speed; }
  b.over = [...b.lim.flatMap(l => [l.up, l.lo]), head, b.jaw, ...b.fing.flat()]; b.base = b.over.map(o => o.quaternion.clone()); return b;
}
/** Ask for a limb pose. i: 0,1 arms, 2,3 legs. x: swing (-PI/2 is forward), e: elbow or knee, z: out to the side, w: how much it overrides the motion capture. */
export function limb(b, i, x, e, z = 0, w = 1) { const l = b.lim[i]; l.tx = x; l.te = e; l.tz = z; l.tw = w; }
/** Advance the motion capture by k seconds and lay the asked-for limb poses on top. */
export function animate(b, k, clip, rate, { hx = 0, hy = 0, jaw = 0, hold = [0, 0], f = Math.min(1, k * 12) } = {}) {
  b.cur = clip; for (const n in b.act) { const a = b.act[n], w = lerp(a.getEffectiveWeight(), n === clip ? 1 : 0, f); a.enabled = true; a.setEffectiveWeight(w < .002 ? 0 : w); if (n === clip) a.timeScale = rate; }
  b.over.forEach((o, i) => o.quaternion.copy(b.base[i])); b.mixer.update(k); b.over.forEach((o, i) => b.base[i].copy(o.quaternion));
  for (const l of b.lim) {
    if (l.tw && l.w < .02) { l.x = l.tx; l.e = l.te; l.z = l.tz; } l.x = lerp(l.x, l.tx, f); l.e = lerp(l.e, l.te, f); l.z = lerp(l.z, l.tz, f); l.w = lerp(l.w, l.tw, f); l.tw = 0; if (l.w < .01) continue;
    const Q = q1.setFromEuler(e1.set(l.x, 0, l.z)); charQ(l.up.parent, b.tilt, q2).invert(); q3.copy(q2).multiply(Q).multiply(b.r.calib[l.up.name]); l.up.quaternion.slerp(q3, l.w);
    charQ(l.up, b.tilt, q2).invert(); q3.copy(q2).multiply(Q).multiply(q1.setFromEuler(e1.set(l.e, 0, 0))).multiply(b.r.calib[l.lo.name]); l.lo.quaternion.slerp(q3, l.w);
  }
  b.hx = lerp(b.hx, hx, f); b.hy = lerp(b.hy, hy, f); if (Math.abs(b.hx) + Math.abs(b.hy) > .01) { charQ(b.head.parent, b.tilt, q2); q3.copy(q2).invert(); q1.setFromEuler(e1.set(b.hx, b.hy, 0)); b.head.quaternion.premultiply(q2).premultiply(q1).premultiply(q3); }
  b.jawA = lerp(b.jawA || 0, jaw, f); if (b.jaw && b.jawA > .01) { const o = b.jaw; charQ(o.parent, b.tilt, q2); charQ(b.head, b.tilt, q3).multiply(q1.copy(b.r.rest.Bip01_Head).invert()); v1.set(1, 0, 0).applyQuaternion(q3).applyQuaternion(q2.invert()); o.quaternion.premultiply(q1.setFromAxisAngle(v1, b.jawA)); }
  for (const s of [0, 1]) { const w = b.grip[s] = lerp(b.grip[s], hold[s], f); if (w > .02) for (const o of b.fing[s]) o && o.quaternion.multiply(q1.setFromAxisAngle(v2.set(0, 0, 1), -w)); }
}
/** Translucent copies of a person, for afterimages. */
export function ghost(key, parent) {
  const s = clone(A.m[key]), list = [], m = new T.MeshBasicMaterial({ color: '#6fc8ff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }); s.traverse(o => { list.push(o); if (o.isMesh) { o.material = m; o.castShadow = false; o.frustumCulled = false; } }); const g = new T.Group(); g.add(s); g.visible = false; parent.add(g); return { g, list, m, a: 0 };
}

/* ---------- animals: no motion capture, so bones are swung about the character's own axes ---------- */
function swing(b, n, ax, a) { const o = b.b[n]; if (!o) return; charQ(o.parent, b.s, q2).invert(); o.quaternion.copy(q2).multiply(q1.setFromAxisAngle(ax, a)).multiply(b.r.rest[n]); }
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
function animal(key) { const r = rig(key), s = clone(A.m[key]), b = { s, r, b: {} }; s.traverse(o => { b.b[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (!o.material.userData.p) { patch(o.material); o.material.userData.p = 1; } } }); return b; }
export function dogRig() { const b = animal('dog'); return { g: b.s, pose(ph, amt, t, happy) { const s = i => Math.sin(ph + i) * .55 * amt; for (const [n, i] of [['L', 0], ['R', Math.PI]]) { swing(b, `beagle_${n}_UpperArm`, X, s(i)); swing(b, `beagle_${n}_Forearm`, X, s(i) + Math.max(0, Math.cos(ph + i)) * .5 * amt); swing(b, `beagle_${n}_Thigh`, X, s(i + Math.PI)); swing(b, `beagle_${n}_Calf`, X, s(i + Math.PI) + Math.max(0, Math.cos(ph + i + Math.PI)) * .5 * amt); } for (const n of ['beagle_Tail', 'beagle_Tail1', 'beagle_Tail2']) swing(b, n, Z, Math.sin(t * 11) * (happy ? .8 : .4)); swing(b, 'beagle_Neck', X, Math.sin(t * 1.3) * .08); } }; }
export function birdRig() { const b = animal('bird'); b.s.scale.setScalar(1.2); return { g: b.s, pose(mode, flap, peck) { for (const [n, s] of [['L', 1], ['R', -1]]) { if (mode === 'fly') { const c = b.b[`sparrow_${n}_UpperArm`]; if (!b.w) { b.w = {}; } const key = n, o = c; if (!b.w[key]) { const p = b.s.worldToLocal(b.b[`sparrow_${n}_Forearm`].getWorldPosition(V3())).sub(b.s.worldToLocal(o.getWorldPosition(V3()))).normalize(); b.w[key] = new T.Quaternion().setFromUnitVectors(p, V3(s, 0, 0)); } charQ(o.parent, b.s, q2).invert(); o.quaternion.copy(q2).multiply(q1.setFromAxisAngle(Z, s * flap)).multiply(b.w[key]).multiply(b.r.rest[o.name]); o.scale.setScalar(1.25); } else { swing(b, `sparrow_${n}_UpperArm`, X, 0); b.b[`sparrow_${n}_UpperArm`].scale.setScalar(1); } } swing(b, 'sparrow_Spine', X, peck * .9); swing(b, 'sparrow_Neck', X, peck * 1.5); } }; }
