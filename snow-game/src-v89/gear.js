// Gear from the shop in the Grand Lodge: helmets, goggles, jackets and boards. What you own and what you're
// wearing are saved in this browser. Wearing gear works on the 3D character models (a helmet and goggles
// over the model's own, the jacket recoloured) and on the built-in rider (its own helmet, lens, jacket and
// board colours). Until Meshy models of each item exist, the helmets and goggles are built here in code.
import * as THREE from 'three';
import { applyLook } from './characters.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lightenModel } from './art.js';

// Meshy models of a helmet and goggles (white, so each item tints them its own colour). Until they load
// (or if they can't), the shapes built below stand in.
export const GEAR_MODELS = {};
const gearFixes = { helmet: { ry: 0.6, h: 0.4 }, goggles: { ry: 0, w: 0.36, d: 0.36, h: 0.1 } };
export const gearModelsReady = Promise.all(['helmet', 'goggles'].map((n) => new GLTFLoader().loadAsync(`assets/lodge/${n}.glb`)
  .then((g) => { GEAR_MODELS[n] = lightenModel(g.scene, 256); }).catch((e) => console.warn('Gear model failed to load', n, e))));
// a tinted copy of a gear model, sized in metres around its centre (front = +z); null if not loaded
export function gearModel(kind, color, size = 1) {
  const src = GEAR_MODELS[kind];
  if (!src) return null;
  const f = gearFixes[kind], m = src.clone(true), box = new THREE.Box3().setFromObject(src), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = (f.h / sz.y) * size, sx = f.w ? f.w / sz.x * size : k, sz2 = f.d ? f.d / sz.z * size : k;
  m.scale.set(sx, k, sz2); m.position.set(-c.x * sx, -c.y * k, -c.z * sz2);
  m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setHex(color); if (o.material.map) { o.material.emissiveMap = o.material.map; o.material.emissive.setHex(color).multiplyScalar(0.3); } o.castShadow = true; } });
  const g = new THREE.Group(); g.add(m); g.rotation.y = f.ry;
  const outer = new THREE.Group(); outer.add(g);
  return outer;
}

export const SLOTS = ['helmet', 'goggles', 'jacket', 'board'];
export const SLOT_NAMES = { helmet: 'Helmet', goggles: 'Goggles', jacket: 'Jacket', board: 'Board / skis' };

// price in the game's prize money; colours are hex
export const ITEMS = [
  { id: 'h-black',  slot: 'helmet',  name: 'Midnight Helmet',      price: 120, color: 0x1d1f24, rough: 0.7 },
  { id: 'h-white',  slot: 'helmet',  name: 'Glacier White Helmet', price: 140, color: 0xf2f4f7, rough: 0.35 },
  { id: 'h-orange', slot: 'helmet',  name: 'Hazard Orange Helmet', price: 160, color: 0xf26a1b, rough: 0.3 },
  { id: 'h-teal',   slot: 'helmet',  name: 'Alpine Teal Helmet',   price: 180, color: 0x1f7f86, rough: 0.3 },
  { id: 'g-gold',   slot: 'goggles', name: 'Gold Mirror Goggles',  price: 90,  lens: 0xffb52e, frame: 0x1a1c22 },
  { id: 'g-ice',    slot: 'goggles', name: 'Ice Blue Goggles',     price: 80,  lens: 0x46b4ff, frame: 0xf2f4f7 },
  { id: 'g-rose',   slot: 'goggles', name: 'Rose Goggles',         price: 70,  lens: 0xff5f9e, frame: 0x2b2230 },
  { id: 'g-smoke',  slot: 'goggles', name: 'Smoke Goggles',        price: 60,  lens: 0x3c4450, frame: 0x8a1f1f },
  { id: 'j-red',    slot: 'jacket',  name: 'Summit Red Jacket',    price: 220, color: 0xc8231e },
  { id: 'j-yellow', slot: 'jacket',  name: 'Sunburst Jacket',      price: 200, color: 0xf2b21b },
  { id: 'j-purple', slot: 'jacket',  name: 'Twilight Jacket',      price: 240, color: 0x6a3fb0 },
  { id: 'j-mint',   slot: 'jacket',  name: 'Mint Jacket',          price: 180, color: 0x6fd3b0 },
  { id: 'b-fire',   slot: 'board',   name: 'Fireline Board',       price: 300, base: 0x8a1410, top: 0xff7a2e },
  { id: 'b-ice',    slot: 'board',   name: 'Icebreaker Board',     price: 340, base: 0x123a6b, top: 0x9fe0ff },
  { id: 'b-jungle', slot: 'board',   name: 'Treeline Board',       price: 260, base: 0x1f4a24, top: 0xd7f27a },
];
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));

const KEY = 'snowGear';
export class Wardrobe {
  constructor() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
    this.owned = new Set((d.owned || []).filter(id => ITEM[id]));
    this.wear = {};                 // slot -> item id (saved: only items you own)
    for (const s of SLOTS) if (d.wear && ITEM[d.wear[s]] && this.owned.has(d.wear[s])) this.wear[s] = d.wear[s];
  }
  save() {
    const wear = {};
    for (const s of SLOTS) if (this.wear[s] && this.owned.has(this.wear[s])) wear[s] = this.wear[s];
    try { localStorage.setItem(KEY, JSON.stringify({ owned: [...this.owned], wear })); } catch {}
  }
  // items you're wearing that you haven't paid for (only possible inside the shop)
  unpaid() { return SLOTS.map(s => this.wear[s]).filter(id => id && !this.owned.has(id)).map(id => ITEM[id]); }
  // take off everything you haven't paid for
  dropUnpaid() { for (const s of SLOTS) if (this.wear[s] && !this.owned.has(this.wear[s])) delete this.wear[s]; }
}

// ---------------- putting it on a rider ----------------
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, ...o });

// a helmet shell and goggles (frame + mirrored lens), sized in metres around the head's centre
export function helmetMesh(item) {
  const g = new THREE.Group();
  const m = mat(item.color, { roughness: item.rough ?? 0.35, emissive: new THREE.Color(item.color).multiplyScalar(0.25) });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m);
  shell.scale.set(1, 1.02, 1.1); g.add(shell);
  // a vent ridge down the middle and a brim at the front
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.6), mat(0x22252b, { roughness: 0.6 }));
  ridge.position.y = 0.99; g.add(ridge);
  g.userData.mat = m;
  return g;
}
export function gogglesMesh(item) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.42, 24, 1, true, -1.05, 2.1), mat(item.frame, { roughness: 0.5, side: THREE.DoubleSide }));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.025, 1.025, 0.32, 24, 1, true, -0.92, 1.84),
    new THREE.MeshStandardMaterial({ color: item.lens, metalness: 0.9, roughness: 0.12, emissive: new THREE.Color(item.lens).multiplyScalar(0.35) }));
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.985, 0.985, 0.2, 24, 1, true, 1.05, Math.PI * 2 - 2.1), mat(0x1b1d22, { roughness: 0.8, side: THREE.DoubleSide }));
  g.add(frame, lens, strap);
  return g;
}

// the head's bind pose in the model's own space, so an add-on can ride on the head bone
function headMount(rig) {
  if (rig._headMount) return rig._headMount;
  let mesh = null;
  rig.obj.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  const sk = mesh.skeleton, head = rig.b.Head, i = sk.bones.indexOf(head);
  rig.obj.updateMatrixWorld(true);
  const objInv = rig.obj.matrixWorld.clone().invert();
  const bindHead = objInv.multiply(mesh.matrixWorld).multiply(sk.boneInverses[i].clone().invert());   // head at bind, model units
  const hp = new THREE.Vector3().setFromMatrixPosition(bindHead);
  // add-ons are built in metres around a point a little above the head joint, axes = the model's (y up, +z forward)
  const s = rig.s, crown = rig.crownY;                // metres from the head joint up to the top of the model's helmet
  const centre = hp.clone().add(new THREE.Vector3(0, (crown - 0.15) / s, 0.012 / s));
  const want = new THREE.Matrix4().compose(centre, new THREE.Quaternion(), new THREE.Vector3(1 / s, 1 / s, 1 / s));
  const local = bindHead.clone().invert().multiply(want);
  const node = new THREE.Group(); node.matrixAutoUpdate = false; node.matrix.copy(local);
  head.add(node);
  rig._headMount = node;
  return node;
}

// recolour the model's jacket: texels close to the character's own jacket colour take the new colour's hue
// and saturation (keeping their shading). The player's copy gets its own materials so other riders on the
// mountain wearing the same character aren't changed.
const recolorChunk = `
  vec3 _hsv(vec3 c) { vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
  vec3 _rgb(vec3 c) { vec4 K = vec4(1., 2./3., 1./3., 3.); vec3 p = abs(fract(c.xxx + K.xyz) * 6. - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0., 1.), c.y); }
  uniform vec3 jKey; uniform vec3 jNew; uniform float jOn;
  vec3 _recol(vec3 c) {
    if (jOn < 0.5) return c;
    vec3 h = _hsv(c), k = _hsv(jKey), n = _hsv(jNew);
    float dh = abs(h.x - k.x); dh = min(dh, 1. - dh);
    float m = (1. - smoothstep(0.04, 0.09, dh)) * smoothstep(0.18, 0.32, h.y) * (1. - smoothstep(0.35, 0.6, abs(h.y - k.y)));
    float v = clamp(h.z * (n.z / max(k.z, 0.05)), 0., 1.);
    return mix(c, _rgb(vec3(n.x, n.y, v)), m);
  }
`;
function jacketMaterials(rig) {
  if (rig._jacketMats) return rig._jacketMats;
  const list = [];
  rig.obj.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const mine = mats.map(m => {
      if (!m.map) return m;
      const c = m.clone();
      c.userData = { ...m.userData, jacket: { jKey: { value: new THREE.Color() }, jNew: { value: new THREE.Color() }, jOn: { value: 0 } } };
      c.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, c.userData.jacket);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + recolorChunk)
          .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = _recol(diffuseColor.rgb);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = _recol(totalEmissiveRadiance / max(emissive, vec3(1e-4))) * emissive;');
      };
      c.customProgramCacheKey = () => 'jacket-recolor';
      list.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? mine : mine[0];
  });
  rig._jacketMats = list;
  return list;
}

// Dress rider `r` (rider.js) in `wear` (slot -> item id) on top of character `charId`.
export function wearGear(r, charId, wear, charOfFn) {
  const c = charOfFn(charId);
  // built-in rider: back to the character's colours, then the gear's
  r.lookId = null; applyLook(r, charId);
  const it = (s) => wear[s] ? ITEM[wear[s]] : null;
  const H = it('helmet'), G = it('goggles'), J = it('jacket'), B = it('board');
  const M = r.mats;
  if (H) { M.helmet.color.setHex(H.color); M.helmet.roughness = H.rough ?? 0.35; }
  if (G) { M.lens.color.setHex(G.lens); M.lens.emissive.setHex(G.lens).multiplyScalar(0.18); }
  if (J) M.jacket.color.setHex(J.color);
  if (B) { M.board.color.setHex(B.base); M.ski.color.setHex(B.base); M.boardTop.color.setHex(B.top).lerp(new THREE.Color(1, 1, 1), 0.45); }
  // the 3D model (if it has loaded): add-ons on the head, jacket recolour
  const rig = r.rig;
  if (!rig) return;
  const mount = headMount(rig);
  mount.clear();
  if (H) {
    const m = gearModel('helmet', H.color);
    if (m) { m.position.set(0, -0.025, 0.0); mount.add(m); }          // (centre of the shell + strap)
    else { const h = helmetMesh(H); h.scale.setScalar(0.158); mount.add(h); }
  }
  if (G) {
    const m = gearModel('goggles', G.lens);
    if (m) { m.position.set(0, -0.058, 0.01); mount.add(m); }
    else { const g = gogglesMesh(G); g.scale.set(0.18, 0.22, 0.18); g.position.set(0, -0.058, 0.006); mount.add(g); }
  }
  if (J || rig._jacketMats) {
    for (const m of jacketMaterials(rig)) {
      const u = m.userData.jacket;
      u.jOn.value = J ? 1 : 0;
      if (J) { u.jKey.value.setHex(c.jacket); u.jNew.value.setHex(J.color); }
    }
  }
}
