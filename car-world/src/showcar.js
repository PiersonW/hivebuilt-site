// The detailed sports car: an artist's model that takes the place of the simple body on one car, after the game
// has started (0.75 MB, never on phones or Xbox). If it can't load, the simple car just stays. It keeps everything
// the game does to a car: paint, mud, dents, repairs, spinning and steering wheels, brake lights and headlights.
// You can see in, so whoever drives sits at the wheel (in the middle).
// Model: "Car Concept" by Eric Chadwick, Darmstadt Graphics Group GmbH, CC BY 4.0
// https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept
// Changed: logos removed, simplified, packed (tools/make-sportscar.mjs).
import * as THREE from 'three';
import { addSignals } from './models.js?v=569453b';

const BACK = -0.238;              // the model's middle is a little in front of its axles' middle
const S = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
let loading = null;
function load() {
  return loading ??= (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
    const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/cars/sportscar.glb');
    g.scene.updateMatrixWorld(true);
    const parts = { body: [] }, tex = {}, at = {};
    for (const node of g.scene.children) at[node.name] = null;
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      let top = o; while (top.parent && top.parent !== g.scene) top = top.parent;
      // plain metres again (the file packs them small), so the game can push the metal in
      const geo = new THREE.BufferGeometry(), P = o.geometry.attributes, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
      const p = new Float32Array(P.position.count * 3), n = new Float32Array(P.position.count * 3);
      for (let i = 0; i < P.position.count; i++) { v.fromBufferAttribute(P.position, i).applyMatrix4(o.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(P.normal, i).applyMatrix3(nm).normalize().toArray(n, i * 3); }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
      if (P.uv) { const u = new Float32Array(P.uv.count * 2); for (let i = 0; i < P.uv.count; i++) { u[i * 2] = P.uv.getX(i); u[i * 2 + 1] = P.uv.getY(i); } geo.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(o.geometry.index.array), 1));
      const m = o.material; if (m.normalMap) tex[m.name] = m.normalMap; if (m.emissiveMap) tex[m.name] = m.emissiveMap;
      (parts[top.name] ??= []).push({ name: m.name, geo });
    });
    // each wheel round its own middle
    for (const k of ['WheelFrontL', 'WheelRearL']) { const b = new THREE.Box3(); for (const q of parts[k]) if (q.name === 'tread' || q.name === 'tire') { q.geo.computeBoundingBox(); b.union(q.geo.boundingBox); } const c = b.getCenter(new THREE.Vector3()); at[k] = { x: c.x, z: c.z, R: (b.max.y - b.min.y) / 2 }; for (const q of parts[k]) q.geo.translate(-c.x, -c.y, -c.z); }
    for (const q of parts.body) q.geo.translate(0, 0, BACK);
    return { parts, tex, at };
  })();
}

function materials(tex, color) {
  const rep = (t, x, y) => { t = t.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); t.needsUpdate = true; return t; };
  const flakes = rep(tex.paint, 30, 30); flakes.anisotropy = 8;
  const phys = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide, ...o });
  const paint = phys(color, { metalness: 0.3, roughness: 0.36, normalMap: flakes, normalScale: new THREE.Vector2(0.22, 0.22) }); paint.userData.paint = true;
  const dark = S(0x0d0e10, 0.6, 0.2, { side: THREE.DoubleSide });
  return {
    paint, dark, accent: phys(0x0b0c0e, { metalness: 0.4, roughness: 0.25 }), cabin: S(0x17181b, 0.75, 0), seat: S(0x8f1410, 0.55, 0, { side: THREE.DoubleSide }), metal: S(0x9a9da1, 0.35, 0.9), mirror: S(0xffffff, 0.03, 1),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0f12, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.01 }),
    dash: S(0x020202, 0.4, 0, { emissive: 0xff8a20, emissiveMap: tex.dash, emissiveIntensity: 1.6 }), signal: S(0x2a1200, 0.4, 0, { emissive: 0xff8a00, emissiveIntensity: 0.5 }),
    brake: S(0x5a0606, 0.2, 0, { emissive: 0xff1a1a, emissiveIntensity: 0.35 }), head: S(0xffffff, 0.1, 0, { emissive: 0xeaf3ff, emissiveIntensity: 1.2 }),
    rim: S(0xc9ccd1, 0.16, 1), caliper: S(0xb01010, 0.35, 0.3), tire: S(0x131314, 0.85, 0), tread: S(0x111112, 0.92, 0, { normalMap: rep(tex.tread, 1, 4) }),
  };
}

/** Give this car the detailed body. warm(group): gets the pictures and shaders ready first, so nothing stutters. */
export async function dress(v, warm) {
  const { parts, tex, at } = await load(), P = v.parts, M = materials(tex, v.paints()[0].userData.base);
  const mesh = (q, mine) => { const m = new THREE.Mesh(mine ? q.geo.clone() : q.geo, M[q.name] || M.dark); m.castShadow = /paint|accent|tire|tread|dark/.test(q.name); m.receiveShadow = true; if (q.name === 'glass') m.renderOrder = 2; return m; };
  const body = new THREE.Group(); for (const q of parts.body) body.add(mesh(q, true));
  const wheels = P.wheels.map((w) => {       // the same order as the simple car: left, right, left, right
    const k = w.front ? 'WheelFrontL' : 'WheelRearL', a = at[k], right = w.pivot.position.x < 0, spin = new THREE.Group(), still = new THREE.Group();
    for (const q of parts[k]) (q.name === 'caliper' ? still : spin).add(mesh(q));
    const side = new THREE.Group(), pivot = new THREE.Group(); pivot.position.set(right ? -a.x : a.x, a.R, a.z + BACK);
    // a right wheel is a left one turned to face the other way, inside the part that spins
    if (right) { const inner = new THREE.Group(); inner.rotation.y = Math.PI; inner.add(...spin.children); spin.add(inner); still.scale.x = -1; }
    side.add(spin, still); pivot.add(side); return { pivot, spin, R: a.R, front: w.front };
  });
  const all = new THREE.Group(); all.add(body, ...wheels.map((w) => w.pivot)); all.position.set(0, -50, 0); if (warm) await warm(all);
  return () => {        // the swap itself, in one go
    const riders = P.body.children.filter((o) => !o.isMesh && !o.isGroup); P.body.clear(); P.body.add(...body.children, ...riders);
    for (const w of P.wheels) P.root.remove(w.pivot); P.wheels.splice(0, 9, ...wheels); for (const w of wheels) P.root.add(w.pivot);
    P.brake = M.brake; P.head = M.head; P.seat = { x: 0, y: -0.38, z: 0.52, pose: 'drive', scale: 0.8, lean: -0.36 };
    addSignals(P); v._paints = null; v.paints(); v.showDirt(); v.dented = false; v.detailed = true;
  };
}
