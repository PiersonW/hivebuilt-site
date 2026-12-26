// The helicopter's 3D model (made in Meshy from Pierson's concept art, 2026-11-28): swaps the built-in block
// helicopter for it once it has loaded. The model is one mesh, so its main rotor and tail rotor are cut out
// here (by position) into their own pieces that spin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lightenModel } from './art.js';

// Model units -> metres, turned nose toward -z, skids at the same height as the block helicopter's (-1.81)
// and the cabin centred on the doorway, so door() and the pickup hover still line up.
const S = 6.6, DY = 0.394, DZ = 1.9;
const toGame = new THREE.Matrix4().makeTranslation(0, DY, DZ)
  .multiply(new THREE.Matrix4().makeScale(S, S, S))
  .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));     // model nose is -x; game nose is -z

let loading = null;
function loadModel() {
  if (!loading) loading = new GLTFLoader().loadAsync('assets/heli/helicopter.glb').then((gltf) => {
    lightenModel(gltf.scene);
    let mesh = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(toGame);
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    const pos = geo.attributes.position, idx = geo.index.array;

    // main rotor hub: the top of the mast
    const hub = new THREE.Vector3(); let n = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 2.37) { hub.x += pos.getX(i); hub.z += pos.getZ(i); n++; }
    hub.divideScalar(Math.max(1, n)); hub.y = 2.2;
    const isBlade = (i) => pos.getY(i) > 2.0 && pos.getZ(i) < 7.0 && Math.hypot(pos.getX(i) - hub.x, pos.getZ(i) - hub.z) > 0.4;
    // tail rotor: the blades standing off the left side of the fin
    const isTail = (i) => pos.getX(i) < -0.28 && pos.getZ(i) > 6.2 && pos.getZ(i) < 8.4 && pos.getY(i) > -0.7 && pos.getY(i) < 1.5;

    const body = [], blades = [], tail = [];
    const tb = new THREE.Box3();
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (isBlade(a) && isBlade(b) && isBlade(c)) blades.push(a, b, c);
      else if (isTail(a) && isTail(b) && isTail(c)) {
        tail.push(a, b, c);
        for (const v of [a, b, c]) tb.expandByPoint(new THREE.Vector3(pos.getX(v), pos.getY(v), pos.getZ(v)));
      } else body.push(a, b, c);
    }
    const tailHub = tb.getCenter(new THREE.Vector3());
    const part = (list, pivot) => {
      const g = geo.clone(); g.setIndex(list);
      if (pivot) g.translate(-pivot.x, -pivot.y, -pivot.z);
      g.computeBoundingSphere();
      return g;
    };
    return {
      material: mesh.material,
      body: part(body), rotor: part(blades, hub), tail: part(tail, tailHub),
      hub, tailHub,
    };
  });
  return loading;
}

// Replace the block helicopter's parts with the model (keeps heli.group, so position, flight and door() are unchanged).
export function useHeliModel(heli) {
  loadModel().then((m) => {
    const g = heli.group;
    for (const c of [...g.children]) g.remove(c);
    const mk = (geo) => { const o = new THREE.Mesh(geo, m.material); o.castShadow = true; return o; };
    g.add(mk(m.body));
    const rotor = new THREE.Group(); rotor.position.copy(m.hub); rotor.add(mk(m.rotor)); g.add(rotor);
    const tail = new THREE.Group(); tail.position.copy(m.tailHub); tail.add(mk(m.tail)); g.add(tail);
    rotor.rotation.y = heli.rotor.rotation.y;
    heli.rotor = rotor; heli.tailRotor = tail;
  }).catch((e) => console.warn('helicopter model not loaded, keeping the block one', e));
}
