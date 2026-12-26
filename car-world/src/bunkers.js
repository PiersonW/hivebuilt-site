// Tornado bunkers: concrete shelters under a grassy mound, with a wide doorway you can drive a fire truck
// through and blast doors that slide open when you come close. Inside one, the tornado can't touch you
// (main.js asks at()). Inside, the camera stays under the ceiling (clampCam).
//
// Where they are: the Town Square park (downtown, next to the car lot), and just outside the Beltway to the
// north, east and west (the pastures between the two main roads).
import * as THREE from 'three';
import { groundHeight } from './layout.js?v=20261226b';
import { addBox } from './collide.js?v=20261226b';
import { Geo, noiseTex, signMesh } from './kit.js?v=20261226b';

// x, z: the middle of the doorway; f: the way the doorway faces (0 = +z / south, PI/2 = +x / east ...)
export const BUNKER_SPOTS = [
  { x: 19.5, z: 31, f: 0 },
  { x: -20, z: -592, f: 0 },
  { x: 592, z: -20, f: -Math.PI / 2 },
  { x: -592, z: 20, f: Math.PI / 2 },
];
const IW = 7, ID = 24, IH = 6.5, BERM = 4, DOOR = 4.6, DOOR_H = 5.6;

/** Local (lx, lz) → world, for a bunker. Local +z is out of the doorway; the inside is negative z. */
const toWorld = (b, lx, lz) => {
  const c = Math.round(Math.cos(b.f)), s = Math.round(Math.sin(b.f));
  return [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
};
const rectWorld = (b, x0, z0, x1, z1) => {
  const a = toWorld(b, x0, z0), c = toWorld(b, x1, z1);
  return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
};
/** The ground a bunker takes up (so trees aren't planted there). */
export const bunkerClear = () => BUNKER_SPOTS.map((b) => rectWorld(b, -IW - BERM - 3, -ID - BERM - 3, IW + BERM + 3, 4));

export class Bunkers {
  constructor(scene) {
    this.list = [];
    const concrete = new THREE.MeshStandardMaterial({ map: noiseTex('#9a9c98', 0.12, 128, 611), roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x5b5f63, roughness: 0.9 });
    const grass = new THREE.MeshStandardMaterial({ map: noiseTex('#6e9a4b', 0.25, 128, 612), roughness: 1 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.45, metalness: 0.7 });
    const stripe = new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#111'; for (let x = -16; x < 64; x += 16) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 8, 16); g.lineTo(x + 16, 0); g.lineTo(x + 8, 0); g.closePath(); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1); return t; })(), roughness: 0.7 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x9a9c98, emissive: 0x3a3a38, roughness: 0.9 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe08a, emissiveIntensity: 1.2 });
    for (const b of BUNKER_SPOTS) {
      const y0 = groundHeight(b.x, b.z);
      const g = new THREE.Group(); g.position.set(b.x, y0, b.z); g.rotation.y = b.f; scene.add(g);
      const W = IW + 1, top = IH + 0.8;
      // walls (inside face) and floor
      const walls = new Geo();
      walls.box(-W, 0, -ID - 1, -IW, IH, 0, 4); walls.box(IW, 0, -ID - 1, W, IH, 0, 4); walls.box(-W, 0, -ID - 1, W, IH, -ID, 4);
      walls.box(-W, 0, -1.2, -DOOR, top, 0, 4); walls.box(DOOR, 0, -1.2, W, top, 0, 4);   // the front, either side of the door
      walls.box(-DOOR, DOOR_H, -1.2, DOOR, top, 0, 4);                                                           // over the door
      g.add(walls.mesh(concrete));
      const floor = new Geo(); floor.flat(-IW, -ID, IW, 0, 0.05, 4);
      g.add(floor.mesh(dark, { cast: false }));
      // the roof slab and the grassy mound over it
      const roof = new THREE.Group(); g.add(roof);
      const slab = new Geo(); slab.box(-W, IH, -ID - 1, W, top, -1.2, 4); roof.add(slab.mesh(concrete));
      // the ceiling (the box helper has no bottom faces) and the underside of the beam over the door
      const under = new Geo(), down = (x0, z0, x1, z1, y) => under.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], (x1 - x0) / 4, (z1 - z0) / 4);
      down(-W, -ID - 1, W, -1.2, IH); down(-DOOR, -1.2, DOOR, 0, DOOR_H);
      roof.add(under.mesh(ceilMat, { cast: false }));
      // (a half cylinder lying along z: the curved top of the mound)
      const hump = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, ID + 0.2, 24, 1, false, -Math.PI / 2, Math.PI), grass);
      hump.rotation.x = -Math.PI / 2; hump.scale.set(W, 1, 2.4); hump.position.set(0, top - 0.05, -1.2 - ID / 2); hump.castShadow = hump.receiveShadow = true;
      roof.add(hump);
      // sloping earth banks down each side and the back
      const wedge = (len) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(BERM, 0); sh.lineTo(0, top); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); };
      const bank = (len, x, z, ry) => { const m = new THREE.Mesh(wedge(len), grass); m.position.set(x, 0, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); };
      bank(ID + 1, W, -ID - 1, 0); bank(ID + 1, -W, 0, Math.PI); bank(2 * (W + BERM), -W - BERM, -ID - 1, Math.PI / 2);
      // yellow-and-black stripes round the doorway, the sign, lights inside
      const frame = new Geo(); frame.box(-DOOR - 0.6, 0, 0, -DOOR, DOOR_H, 0.25, 2); frame.box(DOOR, 0, 0, DOOR + 0.6, DOOR_H, 0.25, 2); frame.box(-DOOR - 0.6, DOOR_H, 0, DOOR + 0.6, DOOR_H + 0.6, 0.25, 2);
      g.add(frame.mesh(stripe));
      const sign = signMesh('🛡️ TORNADO BUNKER', { w: 9, h: 1.2, bg: '#9d0208', fg: '#ffffff' }); sign.position.set(0, DOOR_H + 0.95, 0.28); g.add(sign);
      const lights = new Geo();
      for (let z = -4; z > -ID + 1; z -= 5.5) { lights.box(-IW, IH - 1.6, z - 1.2, -IW + 0.15, IH - 1.3, z, 1); lights.box(IW - 0.15, IH - 1.6, z - 1.2, IW, IH - 1.3, z, 1); lights.box(-2.5, IH - 0.12, z - 1.6, 2.5, IH, z, 1); }   // (wall lamps and ceiling panels)
      g.add(lights.mesh(glow, { cast: false }));
      const safe = signMesh('✅ SAFE ZONE', { w: 6, h: 1.1, bg: '#2d6a4f', fg: '#ffffff' }); safe.position.set(0, IH - 2.6, -ID + 0.06); g.add(safe);
      // blast doors: two steel slabs that slide into the walls
      const doors = [-1, 1].map((s) => { const d = new THREE.Mesh(new THREE.BoxGeometry(DOOR, DOOR_H, 0.5), steel); d.position.set(s * DOOR / 2, DOOR_H / 2, -0.7); d.castShadow = true; g.add(d); return d; });
      for (const d of doors) { const bar = new THREE.Mesh(new THREE.BoxGeometry(DOOR * 0.9, 0.5, 0.06), stripe); bar.position.set(0, -0.6, 0.28); d.add(bar); }
      // what you bump into: the side walls and banks, the back, the front either side of the door
      const solid = (x0, z0, x1, z1, h) => addBox(...rectWorld(b, x0, z0, x1, z1), y0 + h, 'bunker');
      solid(-W - BERM, -ID - 1, -IW, 0, top + 2.4); solid(IW, -ID - 1, W + BERM, 0, top + 2.4);
      solid(-W - BERM, -ID - 1 - BERM, W + BERM, -ID, top + 2.4);
      solid(-W, -1.2, -DOOR, 0, top); solid(DOOR, -1.2, W, 0, top);
      this.list.push({ ...b, y0, g, roof, doors, open: 0, inside: rectWorld(b, -IW + 0.3, -ID + 0.3, IW - 0.3, 0.2), room: rectWorld(b, -IW + 0.6, -ID + 0.6, IW - 0.6, -0.4), ceil: y0 + IH - 0.5, siren: toWorld(b, W + BERM + 2, -3) });
    }
    this.places = this.list.map((b) => { const [x, z] = toWorld(b, 0, -ID / 2); return { x, z, color: '#9d0208', icon: '🛡️', label: 'Bunker' }; });
  }

  /** The bunker (x, z) is inside, or null. */
  at(x, z) { for (const b of this.list) { const [x0, z0, x1, z1] = b.inside; if (x > x0 && x < x1 && z > z0 && z < z1) return b; } return null; }

  /** Keep the camera (cam, a Vector3) inside the bunker that focus is in, under the ceiling. */
  clampCam(focus, cam) {
    const b = this.at(focus.x, focus.z);
    if (!b) return false;
    const [x0, z0, x1, z1] = b.room;
    cam.x = Math.min(x1, Math.max(x0, cam.x)); cam.z = Math.min(z1, Math.max(z0, cam.z));
    cam.y = Math.min(b.ceil, cam.y);
    return true;
  }

  /** me: where you are. Returns the bunker you're in, or null. */
  update(dt, me) {
    const mine = this.at(me.x, me.z);
    for (const b of this.list) {
      const near = Math.hypot(me.x - b.x, me.z - b.z) < 40 || mine === b;
      b.open += ((near ? 1 : 0) - b.open) * Math.min(1, dt * 1.6);
      b.doors[0].position.x = -DOOR / 2 - b.open * (DOOR - 0.3); b.doors[1].position.x = DOOR / 2 + b.open * (DOOR - 0.3);
    }
    return mine;
  }
}
