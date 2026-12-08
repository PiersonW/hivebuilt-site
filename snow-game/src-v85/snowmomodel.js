// The snowmobiles' 3D models (made in Meshy from Pierson's concept art, 2026-11-28): Avalanche (red), Glacier
// (blue), Solstice (yellow) and Timber (green). Each parked snowmobile swaps its built-in shapes for the model
// of its colour once it has loaded (the built-in parts stay, hidden, so the ride code can keep moving them).
// If a model can't load, the built-in snowmobile stays.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lightenModel } from './art.js';

const LEN = 3.1;     // nose to tail, metres (the built-in snowmobile's length)
const BY_COLOR = { 0xd22f27: 'avalanche_red', 0x1f6fd1: 'glacier_blue', 0xf2b705: 'solstice_yellow', 0x2a9d4b: 'timber_green' };
const NAMES = Object.values(BY_COLOR);

const cache = {};
function load(name) {
  if (!cache[name]) cache[name] = new GLTFLoader().loadAsync(`assets/snowmo/${name}.glb`).then((gltf) => {
    lightenModel(gltf.scene);
    let mesh = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    // Meshy's nose is -x; the game's is -z. Then scale to LEN, centred, skis on y = 0.
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).rotateY(-Math.PI / 2);
    geo.computeBoundingBox();
    const b = geo.boundingBox, s = LEN / (b.max.z - b.min.z);
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(s, s, s);
    geo.computeBoundingSphere();
    return { geo, material: mesh.material };
  });
  return cache[name];
}

// color: the snowmobile's paint (picks its model); i: used to pick one for any other colour
export function useSnowmoModel(group, color, i = 0) {
  const name = BY_COLOR[color] || NAMES[Math.abs(i) % NAMES.length];
  load(name).then((m) => {
    for (const c of group.children) c.visible = false;
    const o = new THREE.Mesh(m.geo, m.material);
    o.castShadow = true; o.receiveShadow = true;
    group.add(o);
  }).catch((e) => console.warn(`snowmobile model ${name} not loaded, keeping the built-in one`, e));
}
