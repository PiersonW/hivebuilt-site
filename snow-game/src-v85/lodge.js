// Inside the Grand Lodge: a timber hall you walk around in. The gear shop is on the left under the
// mezzanine (helmets and goggles on the wall shelves, jackets on the rack, boards in the board rack, and
// mannequins in full outfits); try anything on, but the alarm at the door stops you leaving with gear you
// haven't paid for. Pay at the counter, where you also sign up for competitions. The lounge and the stone
// fireplace are on the right; the big glass gable at the back looks up the mountain.
// Built in code from Pierson's concept art until the Meshy models of the props arrive.
import * as THREE from 'three';
import { tex, lightenModel } from './art.js';
import { Rider } from './rider.js';
import { applyLook } from './characters.js';
import { buildBoard } from './ridermodel.js';
import { ITEMS, ITEM, SLOTS, helmetMesh, gogglesMesh, gearModel, gearModelsReady } from './gear.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Fire } from './lodgetv.js';

// Meshy models of the lodge and its furniture (assets/lodge, made from Pierson's concept art). Each one
// replaces a code-built stand-in once it has loaded; if a file can't load, the stand-in stays.
const gltf = new GLTFLoader(), modelCache = new Map();
export function lodgeModel(name) {
  if (!modelCache.has(name)) modelCache.set(name, gltf.loadAsync(`assets/lodge/${name}.glb`).then((g) => {
    lightenModel(g.scene);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m && m.map && !m.userData.lit) { m.userData.lit = true; m.emissiveMap = m.map; m.emissive.setScalar(0.42); m.needsUpdate = true; }   // (self-lit a little, like the hall)
    });
    return g.scene;
  }));
  return modelCache.get(name);
}
// a copy of model `name` sized in metres (w across x, h tall, d deep; give one for uniform scale, or several
// to stretch), bottom at y (or top at `top`), at x, z, turned ry (the model's front is +z)
export function placeModel(name, parent, { x = 0, y = 0, z = 0, ry = 0, w, h, d, top, standIn } = {}) {
  return lodgeModel(name).then((src) => {
    const m = src.clone(true), box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3());
    const k = [w && w / size.x, h && h / size.y, d && d / size.z].filter(Boolean), u = k[0] || 1;
    const sx = w ? w / size.x : u, sy = h ? h / size.y : u, sz = d ? d / size.z : u;
    m.scale.set(sx, sy, sz);
    const wrap = new THREE.Group(); wrap.add(m);
    m.position.set(-(box.min.x + box.max.x) / 2 * sx, -box.min.y * sy, -(box.min.z + box.max.z) / 2 * sz);
    wrap.position.set(x, top !== undefined ? top - size.y * sy : y, z); wrap.rotation.y = ry;
    parent.add(wrap);
    if (standIn) standIn.visible = false;
    return wrap;
  }).catch((e) => { console.warn('Lodge model failed to load, keeping the built-in one:', name, e); });
}

const W2 = 15, D2 = 10, WALL = 6, RIDGE = 11, MEZZ = 3.6;
// the door back to the Avatar World plaza (only there when you came in from the plaza): on the front wall, right of the windows
const PLAZA_DOOR_X = 9.5;
// the fireplace: height, width, depth (the Meshy model's own proportions), and its fire: how far in from the front,
// how high the hearth is, how wide and tall the flames are
const FP = { h: 11.4, w: 5.7, d: 3.2, fireIn: 0.9, fireY: 0.3, fireW: 2.4, fireH: 2.0 };
const COUCH_X = 10.2;     // the TV couches (facing the TVs on the fireplace wall, about 4.7 m back)      // half width (x), half depth (z), wall and ridge height
const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// self-lit materials: the scene is exposed for bright snow, so the inside glows a little on its own
function glowMat({ glow, ...o }) {
  const m = new THREE.MeshStandardMaterial(o);
  if (m.map) { m.emissiveMap = m.map; m.emissive.setScalar(glow ?? 0.55); } else m.emissive.copy(m.color).multiplyScalar(glow ?? 0.3);
  return m;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// the mountain emblem from the concept art
function drawEmblem(g, x, y, s, col = '#fff') {
  g.fillStyle = col; g.beginPath();
  g.moveTo(x - s, y + s * 0.45); g.lineTo(x - s * 0.3, y - s * 0.5); g.lineTo(x, y - s * 0.1); g.lineTo(x + s * 0.35, y - s * 0.65); g.lineTo(x + s, y + s * 0.45); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(x + s * 0.35, y - s * 0.65); g.lineTo(x + s * 0.5, y + s * 0.45); g.lineTo(x + s, y + s * 0.45); g.closePath(); g.fill();
}

export class Lodge {
  // exterior: the outside model (hidden while you're inside)
  constructor(scene, terrain, at, exterior, wardrobe) {
    this.scene = scene; this.T = terrain; this.exterior = exterior; this.ward = wardrobe;
    this.at = at;
    this.floorY = terrain.terrainHeight(at.x, at.z) + 0.32;   // (the snow is drawn a little above the ground height)
    this.g = new THREE.Group(); this.g.position.set(at.x, this.floorY, at.z); this.g.rotation.y = at.yaw || 0; this.g.visible = false;
    scene.add(this.g);
    this.boxes = []; this.circles = [];        // walk collision (lodge space)
    this.displays = [];                         // { pos (lodge space, where you stand), items: [ids], label }
    this.fires = [];
    this._build();
    // the outside: the Meshy lodge (32 m across) in place of the code-built one
    if (exterior) lodgeModel('lodge').then(() => {
      const keep = [...exterior.children];
      return placeModel('lodge', exterior, { w: 32 }).then((m) => { if (m) for (const c of keep) c.visible = false; });
    });
    this.g.updateMatrixWorld(true);
    this.inside = false;
    this.pos = V(0, 0, 8.6); this.yaw = 0; this.v = 0; this.phase = 0;
    this.camPos = V(); this.camLook = V(); this.camYaw = 0; this.snapCam = true;
    this.alarmT = 0; this.msgT = 0;
  }

  // ---------------- the building ----------------
  _build() {
    const g = this.g;
    const planks = (rx, ry, color = 0xffffff, glow = 0.55) => glowMat({ color, roughness: 0.85, glow, map: tex('weathered_brown_planks_diff_1k.jpg', { srgb: true, repeat: [rx, ry] }), normalMap: tex('weathered_brown_planks_nor_gl_1k.jpg', { repeat: [rx, ry] }) });
    const stoneM = (rx, ry) => glowMat({ color: 0xc9c4bd, roughness: 0.9, glow: 0.42, map: tex('rock_face_03_diff_1k.jpg', { srgb: true, repeat: [rx, ry] }), normalMap: tex('rock_face_03_nor_gl_1k.jpg', { repeat: [rx, ry] }) });
    const beamM = glowMat({ color: 0xa8652c, roughness: 0.7, glow: 0.32 });
    const darkM = glowMat({ color: 0x3a2618, roughness: 0.8, glow: 0.15 });
    const ironM = new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.5, metalness: 0.5 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const lampM = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc56b, emissiveIntensity: 2.2 });
    const add = (geo, m, x, y, z, o = {}) => {
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z);
      if (o.ry) mesh.rotation.y = o.ry; if (o.rz) mesh.rotation.z = o.rz; if (o.rx) mesh.rotation.x = o.rx;
      mesh.receiveShadow = true; mesh.castShadow = !!o.cast; (o.to || g).add(mesh); return mesh;
    };
    const box = (w, h, d, m, x, y, z, o) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, o);
    const solid = (x0, x1, z0, z1) => this.boxes.push({ x0, x1, z0, z1 });

    // floor, walls, roof
    box(W2 * 2, 0.2, D2 * 2, planks(10, 7, 0xd9b48a, 0.5), 0, -0.1, 0);
    const wallM = planks(6, 2, 0xe3c39c, 0.5);
    for (const s of [-1, 1]) box(0.4, WALL, D2 * 2, wallM, s * (W2 + 0.2), WALL / 2, 0, { cast: true });
    // front wall: a door gap in the middle and windows each side; back wall: glass from the sill up
    const fw = (x0, x1, y0, y1, z) => box(x1 - x0, y1 - y0, 0.4, wallM, (x0 + x1) / 2, (y0 + y1) / 2, z, { cast: true });
    fw(-W2, -6.5, 0, WALL, D2 + 0.2); fw(6.5, W2, 0, WALL, D2 + 0.2);
    fw(-6.5, -2, 0, 0.7, D2 + 0.2); fw(2, 6.5, 0, 0.7, D2 + 0.2); fw(-2, 2, 3.5, WALL, D2 + 0.2);
    fw(-6.5, -6, 0.7, WALL, D2 + 0.2); fw(6, 6.5, 0.7, WALL, D2 + 0.2);
    fw(-W2, -7.5, 0, WALL, -D2 - 0.2); fw(7.5, W2, 0, WALL, -D2 - 0.2); fw(-7.5, 7.5, 0, 0.6, -D2 - 0.2);
    // glass panes with iron mullions
    const pane = (x0, x1, y0, y1, z, cols, rows) => {
      box(x1 - x0, y1 - y0, 0.05, glassM, (x0 + x1) / 2, (y0 + y1) / 2, z);
      for (let i = 0; i <= cols; i++) box(0.1, y1 - y0, 0.14, ironM, x0 + (x1 - x0) * i / cols, (y0 + y1) / 2, z);
      for (let j = 0; j <= rows; j++) box(x1 - x0, 0.1, 0.14, ironM, (x0 + x1) / 2, y0 + (y1 - y0) * j / rows, z);
    };
    pane(-6, -2, 0.7, WALL, D2 + 0.2, 3, 3); pane(2, 6, 0.7, WALL, D2 + 0.2, 3, 3);
    pane(-7.5, 7.5, 0.6, WALL, -D2 - 0.2, 6, 3);
    // the doors (glass, standing open a crack) and a doormat
    for (const s of [-1, 1]) { const d = box(1.9, 3.4, 0.08, glassM, s * 1.0, 1.7, D2 + 0.25); box(0.08, 3.4, 0.12, ironM, s * 1.95, 1.7, D2 + 0.25); box(0.06, 0.6, 0.1, ironM, s * 0.2, 1.3, D2 + 0.2); d.renderOrder = 1; }
    box(3.4, 0.03, 1.6, glowMat({ color: 0x5a3a28, roughness: 1, glow: 0.2 }), 0, 0.015, D2 - 0.9);
    // the plaza door: a glowing doorway with a sign, hidden until setPlazaDoor(true)
    {
      const pd = new THREE.Group(); pd.visible = false; this.plazaDoor = pd; g.add(pd);
      box(2.4, 3.6, 0.3, beamM, PLAZA_DOOR_X, 1.8, D2 - 0.05, { to: pd });
      // a pair of wooden doors, the plaza's sunshine through their little windows
      const doorTex = canvasTex(256, 432, (c, w, h) => {
        c.fillStyle = '#4a2c16'; c.fillRect(0, 0, w, h);
        for (const dx of [0, w / 2]) {
          const x = dx + 6, lw = w / 2 - 12;
          // planks
          for (let i = 0; i < 4; i++) { c.fillStyle = ['#8a5a32', '#7e5029', '#92603a', '#86552d'][i]; c.fillRect(x + i * lw / 4, 6, lw / 4, h - 12); }
          c.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 4; i++) c.fillRect(x + i * lw / 4 - 1, 6, 2, h - 12);
          // window
          const sky = c.createLinearGradient(0, 40, 0, 150); sky.addColorStop(0, '#9fd0ff'); sky.addColorStop(1, '#e8f4ff');
          c.fillStyle = sky; c.fillRect(x + 18, 36, lw - 36, 110);
          c.fillStyle = '#6fb35a'; c.fillRect(x + 18, 124, lw - 36, 22);
          c.strokeStyle = '#3c2412'; c.lineWidth = 7; c.strokeRect(x + 18, 36, lw - 36, 110);
          c.beginPath(); c.moveTo(x + lw / 2, 36); c.lineTo(x + lw / 2, 146); c.stroke();
          // cross braces and iron straps
          c.fillStyle = '#5c3a1e'; c.fillRect(x, 190, lw, 16); c.fillRect(x, h - 60, lw, 16);
          c.strokeStyle = '#5c3a1e'; c.lineWidth = 14; c.beginPath(); c.moveTo(x + 6, h - 60); c.lineTo(x + lw - 6, 206); c.stroke();
          c.fillStyle = '#2b2b2b'; for (const y of [60, 200, h - 52]) c.fillRect(dx === 0 ? x : x + lw - 34, y, 34, 10);
        }
        // handles
        c.fillStyle = '#d7a640'; c.fillRect(w / 2 - 18, 230, 8, 46); c.fillRect(w / 2 + 10, 230, 8, 46);
      });
      box(1.9, 3.2, 0.32, new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.8 }), PLAZA_DOOR_X, 1.6, D2 - 0.08, { to: pd });
      box(2.0, 0.04, 1.4, glowMat({ color: 0x5a3a28, roughness: 1, glow: 0.2 }), PLAZA_DOOR_X, 0.02, D2 - 0.9, { to: pd });
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const cg = c.getContext('2d'); cg.fillStyle = '#3d2414'; cg.fillRect(0, 0, 512, 128); cg.fillStyle = '#6b3f20'; cg.fillRect(8, 8, 496, 112);
      cg.fillStyle = '#fff1d6'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.font = 'bold 56px system-ui, sans-serif'; cg.fillText('TO THE PLAZA', 256, 66);
      const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: st }));
      sign.position.set(PLAZA_DOOR_X, 3.95, D2 - 0.22); sign.rotation.y = Math.PI; pd.add(sign);
    }
    // gable ends: glass triangles over both ends, framed
    const tri = new THREE.Shape(); tri.moveTo(-W2, 0); tri.lineTo(W2, 0); tri.lineTo(0, RIDGE - WALL); tri.closePath();
    for (const z of [D2 + 0.2, -D2 - 0.2]) {
      add(new THREE.ShapeGeometry(tri), glassM, 0, WALL, z);
      for (let i = -4; i <= 4; i++) { const x = i * 3, h = (RIDGE - WALL) * (1 - Math.abs(x) / W2); box(0.12, h, 0.16, ironM, x, WALL + h / 2, z); }
      for (const y of [7.6, 9.2]) { const half = W2 * (1 - (y - WALL) / (RIDGE - WALL)); box(half * 2, 0.12, 0.16, ironM, 0, y, z); }
      box(W2 * 2, 0.5, 0.5, beamM, 0, WALL, z, { cast: true });
    }
    // roof: two sloping slabs, planked underneath
    const slope = Math.atan2(RIDGE - WALL, W2), sl = Math.hypot(W2, RIDGE - WALL);
    const roofIn = planks(8, 7, 0xc99a6a, 0.42);
    for (const s of [-1, 1]) box(sl + 0.8, 0.3, D2 * 2 + 1.2, roofIn, s * W2 / 2, (WALL + RIDGE) / 2 + 0.15, 0, { rz: -s * slope, cast: true });
    // timber trusses (rafters, collar ties, king posts and braces) and the ridge beam
    box(0.5, 0.6, D2 * 2, beamM, 0, RIDGE - 0.35, 0);
    for (const z of [-7.5, -2.5, 2.5, 7.5]) {
      for (const s of [-1, 1]) box(sl, 0.45, 0.4, beamM, s * W2 / 2, (WALL + RIDGE) / 2 - 0.25, z, { rz: -s * slope });
      box(14, 0.45, 0.4, beamM, 0, 8.35, z);
      box(0.4, RIDGE - 8.35, 0.4, beamM, 0, (RIDGE + 8.35) / 2 - 0.2, z);
      for (const s of [-1, 1]) box(4.2, 0.32, 0.3, beamM, s * 1.8, 9.3, z, { rz: s * 0.55 });
      // posts down the side walls with knee braces
      for (const s of [-1, 1]) { box(0.45, WALL, 0.45, beamM, s * (W2 - 0.25), WALL / 2, z); box(2.2, 0.3, 0.3, beamM, s * (W2 - 1.0), WALL - 0.6, z, { rz: -s * 0.7 }); }
    }
    // windows high up the side walls
    const skyM = new THREE.MeshStandardMaterial({ color: 0xbfe0ff, emissive: 0x9fcfff, emissiveIntensity: 0.9 });
    for (const s of [-1, 1]) for (const z of [-5, 0, 5]) { box(0.06, 1.3, 2.4, skyM, s * (W2 - 0.02), 4.9, z); box(0.1, 1.5, 0.1, ironM, s * (W2 - 0.05), 4.9, z); box(0.1, 0.1, 2.6, ironM, s * (W2 - 0.05), 4.9, z); }

    // ---- mezzanine over the shop (left), stone pillars, railing, stairs up the front ----
    const mz0 = -W2, mz1 = -9.5;
    box(mz1 - mz0, 0.35, D2 * 2, planks(3, 7, 0xd2a878, 0.5), (mz0 + mz1) / 2, MEZZ, 0, { cast: true });
    box(0.35, 0.5, D2 * 2, beamM, mz1, MEZZ - 0.3, 0);
    for (const z of [-7, -1, 5]) { box(1.0, MEZZ, 1.0, stoneM(1, 3), mz1, MEZZ / 2, z, { cast: true }); solid(mz1 - 0.55, mz1 + 0.55, z - 0.55, z + 0.55); }
    for (let z = -D2 + 0.3; z <= D2 - 0.2; z += 0.5) box(0.08, 1.0, 0.08, beamM, mz1, MEZZ + 0.65, z);
    box(0.16, 0.12, D2 * 2, beamM, mz1, MEZZ + 1.2, 0);
    // stairs up the front-left, from beside the door to the mezzanine
    const sx0 = -3.8, sx1 = -9.5, steps = 12;
    for (let i = 0; i < steps; i++) { const x = sx0 + (sx1 - sx0) * (i + 0.5) / steps, h = MEZZ * (i + 1) / steps; box(Math.abs(sx1 - sx0) / steps + 0.02, 0.12, 1.4, planks(1, 1, 0xc08850, 0.5), x, h - 0.06, D2 - 0.9); box(Math.abs(sx1 - sx0) / steps, h - 0.12, 1.4, darkM, x, (h - 0.12) / 2, D2 - 0.9); }
    { const len = Math.hypot(sx1 - sx0, MEZZ), a = Math.atan2(MEZZ, sx0 - sx1); box(len, 0.12, 0.12, beamM, (sx0 + sx1) / 2, MEZZ / 2 + 1.0, D2 - 1.6, { rz: -a }); }
    for (let i = 0; i <= 6; i++) { const x = sx0 + (sx1 - sx0) * i / 6; box(0.08, 1.0, 0.08, beamM, x, MEZZ * i / 6 + 0.5, D2 - 1.6); }
    solid(sx1, sx0 + 0.2, D2 - 1.7, D2);
    // banners hanging off the mezzanine rail
    const banner = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#8f1f2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#b8323d'; c.fillRect(6, 6, w - 12, h - 12); drawEmblem(c, w / 2, h * 0.42, 40); c.fillStyle = '#8f1f2a'; c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, h - 34); c.lineTo(w, h); c.fill(); });
    const banM = glowMat({ map: banner, roughness: 0.9, glow: 0.6, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
    for (const z of [-4, 2]) add(new THREE.PlaneGeometry(1.1, 2.2), banM, mz1 + 0.12, MEZZ + 0.1, z, { ry: Math.PI / 2 });
    // lamps under the mezzanine and on the posts
    for (const z of [-8, -4, 0, 4, 8]) box(0.5, 0.12, 0.5, lampM, -12.3, MEZZ - 0.2, z);
    // (on the fireplace wall the lanterns sit outside the TVs, see tvSpots)
    for (const s of [-1, 1]) for (const z of s < 0 ? [-5, 0, 5] : [-8.3, 8.3]) { box(0.26, 0.4, 0.26, lampM, s * (W2 - 0.4), 3.2, z); box(0.3, 0.06, 0.3, ironM, s * (W2 - 0.4), 3.43, z); }

    // ---- the gear shop: shelves along the left wall ----
    const shelfM = planks(1, 0.3, 0xb07a48, 0.5);
    box(0.5, 3.2, 17.6, planks(1, 4, 0xe8cfae, 0.75), -W2 + 0.3, 1.6, -0.6);
    for (let z = -8.8; z <= 7.8; z += 2.2) box(0.12, 0.08, 1.2, lampM, -W2 + 0.62, 3.05, z);   // shelf lights
    for (const y of [0.9, 1.6, 2.3]) box(0.75, 0.06, 17.6, shelfM, -W2 + 0.55, y, -0.6);
    solid(-W2, -W2 + 1.0, -9.4, 8.2);
    const headM = glowMat({ color: 0xf1ede6, roughness: 0.6, glow: 0.35 });
    const wallItem = (id, z, y) => {
      const it = ITEM[id];
      let m;
      for (const dz of [-0.32, 0.32]) {
        const spot = new THREE.Group(); spot.position.set(-W2 + 0.7, y, z + dz); spot.rotation.y = Math.PI / 2; g.add(spot);
        if (it.slot === 'helmet') { m = helmetMesh(it); m.scale.setScalar(0.2); m.position.y = 0.03; spot.add(m); }
        else {
          // goggles on a white display head
          const hd = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), headM); hd.position.y = 0.15; spot.add(hd);
          m = gogglesMesh(it); m.scale.set(0.162, 0.12, 0.162); m.position.y = 0.17; spot.add(m);
        }
        // the Meshy model in its place once it has loaded
        const code = m;
        gearModelsReady.then(() => {
          const mm = gearModel(it.slot, it.slot === 'helmet' ? it.color : it.lens, it.slot === 'helmet' ? 1.15 : 0.92);
          if (!mm) return;
          mm.position.y = it.slot === 'helmet' ? 0.23 : 0.17; if (it.slot === 'helmet') mm.rotation.y = -0.9; spot.add(mm); code.visible = false;
        });
      }
    };
    const helmets = ITEMS.filter(i => i.slot === 'helmet'), goggles = ITEMS.filter(i => i.slot === 'goggles');
    helmets.forEach((it, k) => {
      const z = -8.4 + k * 1.45;
      for (const y of [1.6, 2.3]) wallItem(it.id, z, y);
      this._tag(it, -W2 + 0.95, 1.33, z);
      this.displays.push({ pos: V(-W2 + 1.9, 0, z), items: [it.id], face: -Math.PI / 2 });
    });
    goggles.forEach((it, k) => {
      const z = -2.4 + k * 1.45;
      for (const y of [0.9, 1.6]) wallItem(it.id, z, y);
      this._tag(it, -W2 + 0.95, 0.63, z);
      this.displays.push({ pos: V(-W2 + 1.9, 0, z), items: [it.id], face: -Math.PI / 2 });
    });
    // shop sign over the shelves
    const shopSign = canvasTex(512, 128, (c, w, h) => { c.fillStyle = '#2a1a10'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9a35c'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#f4e3c3'; c.font = 'bold 54px Trebuchet MS, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GEAR SHOP', w / 2 + 30, h / 2 + 2); drawEmblem(c, 70, h / 2 + 8, 34, '#d9a35c'); });
    add(new THREE.PlaneGeometry(4, 1), glowMat({ map: shopSign, glow: 0.8 }), mz1 + 0.2, MEZZ - 0.8, -6.5, { ry: Math.PI / 2 });
    add(new THREE.PlaneGeometry(4, 1), glowMat({ map: shopSign, glow: 0.8 }), mz1 + 0.2, MEZZ - 0.8, 3.5, { ry: Math.PI / 2 });

    // jacket rack: jackets on hangers along a rail
    const jackets = ITEMS.filter(i => i.slot === 'jacket');
    box(0.08, 0.08, 6.2, ironM, -12.6, 2.05, 4.9);
    for (const z of [1.9, 7.9]) { box(0.08, 2.05, 0.08, ironM, -12.6, 1.02, z); box(0.9, 0.06, 0.06, ironM, -12.6, 0.03, z); }
    jackets.forEach((it, k) => {
      const z = 2.6 + k * 1.5;
      for (let n = 0; n < 3; n++) this._jacketOnHanger(it.color, -12.6, 2.0, z - 0.3 + n * 0.3, g);
      this.displays.push({ pos: V(-11.0, 0, z), items: [it.id], face: -Math.PI / 2 });
    });
    solid(-13.1, -12.1, 1.8, 8.0);
    // board rack under the stairs end: boards standing up
    const boards = ITEMS.filter(i => i.slot === 'board');
    box(4.2, 0.25, 0.6, darkM, -12.3, 0.12, D2 - 0.55); box(4.2, 0.1, 0.1, ironM, -12.3, 1.35, D2 - 0.4);
    boards.forEach((it, k) => {
      const x = -13.6 + k * 1.35;
      const bm = { board: new THREE.MeshStandardMaterial({ color: it.base, roughness: 0.5 }), boardTop: new THREE.MeshStandardMaterial({ color: 0xffffff }) };
      const b = buildBoard(bm); bm.boardTop.color.setHex(it.top).lerp(new THREE.Color(1, 1, 1), 0.45);
      b.rotation.x = Math.PI / 2 - 0.12; b.rotation.z = Math.PI; b.position.set(x, 0.85, D2 - 0.62); g.add(b);
      this.displays.push({ pos: V(x, 0, D2 - 2.2), items: [it.id], face: 0 });
    });
    solid(-14.5, -10.1, D2 - 1.0, D2);

    // mannequins in full outfits along the front of the shop
    const outfits = [['h-orange', 'g-gold', 'j-purple'], ['h-white', 'g-ice', 'j-red'], ['h-teal', 'g-rose', 'j-mint'], ['h-black', 'g-smoke', 'j-yellow']];
    this.mannequins = [];
    outfits.forEach((ids, k) => {
      const z = 7.2 - k * 3.4, x = -7.2;
      const mq = this._mannequin(ids, x, z, Math.PI / 2 + (k % 2 ? 0.25 : -0.25));
      this.mannequins.push(mq);
      this.circles.push({ x, z, r: 0.6 });
      this.displays.push({ pos: V(x + 1.5, 0, z), items: ids, face: Math.PI / 2, outfit: true });
    });

    // ---- the counter: sign up for competitions and pay for gear ----
    const cx = -5.4, cz = -6.4;
    const logo = canvasTex(512, 160, (c, w, h) => { c.fillStyle = '#6b4325'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#734a2a' : '#663f22'; c.fillRect(i * w / 9, 0, w / 9, h); } drawEmblem(c, w / 2, h / 2, 52, '#f4ecdf'); });
    const counterFront = glowMat({ map: logo, roughness: 0.8, glow: 0.6 });
    const cw = 4, cd = 1.0, ch = 1.15, cph = new THREE.Group(); g.add(cph);
    box(cw, ch, cd, [beamM, beamM, beamM, beamM, counterFront, beamM], cx, ch / 2, cz, { to: cph });
    box(cw + 0.2, 0.08, cd + 0.2, glowMat({ color: 0x3d2a1c, roughness: 0.4, glow: 0.2 }), cx, ch + 0.04, cz, { to: cph });
    for (const dx of [-1.2, 1.0]) {        // registers
      box(0.55, 0.36, 0.05, new THREE.MeshStandardMaterial({ color: 0x2f9bff, emissive: 0x2f8bff, emissiveIntensity: 0.9 }), cx + dx, ch + 0.38, cz - 0.05, { rx: -0.2, to: cph });
      box(0.08, 0.2, 0.08, ironM, cx + dx, ch + 0.15, cz - 0.1, { to: cph });
    }
    placeModel('counter', g, { x: cx, z: cz, w: cw, h: ch + 0.3, d: cd + 0.2, standIn: cph });
    box(0.4, 0.05, 0.3, glowMat({ color: 0xf2f2f2, glow: 0.4 }), cx + 0.2, ch + 0.1, cz + 0.25);    // sign-up sheet
    solid(cx - cw / 2 - 0.1, cx + cw / 2 + 0.1, cz - D2, cz + cd / 2 + 0.05);
    this.counterSpot = V(cx, 0, cz + 1.35);
    const hang = canvasTex(1024, 192, (c, w, h) => { c.fillStyle = '#1f4fa8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd23a'; c.lineWidth = 10; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#fff'; c.font = 'bold 64px Trebuchet MS, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('COMPETITIONS · CHECKOUT', w / 2, h / 2 + 4); });
    add(new THREE.PlaneGeometry(5, 0.94), glowMat({ map: hang, glow: 0.85 }), cx, 3.15, cz - 0.2);
    for (const s of [-1, 1]) box(0.03, 0.8, 0.03, ironM, cx + s * 2.2, 3.95, cz - 0.2);
    // the clerk behind the counter
    this.clerk = new Rider(this.scene, this.T); this.clerk.isPlayer = false;
    g.add(this.clerk.root);
    applyLook(this.clerk, 'timber');
    this.clerkAt = V(cx + 0.3, 0, cz - 1.1);

    // ---- the fireplace (right wall) and the lounge ----
    const fx = W2 - 0.7, fph = new THREE.Group(); g.add(fph);
    box(1.4, RIDGE - 1.6, 4.8, stoneM(2, 4), fx, (RIDGE - 1.6) / 2, 0, { cast: true, to: fph });
    box(1.8, 0.5, 5.4, stoneM(2, 0.5), fx - 0.2, 0.25, 0, { to: fph });                     // hearth
    box(0.6, 1.5, 2.6, new THREE.MeshStandardMaterial({ color: 0x120b08, roughness: 1 }), fx - 0.45, 1.25, 0, { to: fph });
    box(0.6, 0.35, 5.2, beamM, fx - 0.75, 2.45, 0, { cast: true, to: fph });          // mantel
    for (const dz of [-0.4, 0.3]) box(0.25, 0.25, 1.6, darkM, fx - 0.55, 0.65, dz, { rx: 0.2, to: fph });   // logs
    const fireM = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a1a, emissiveIntensity: 3, transparent: true, opacity: 0.9 });
    for (const [dz, h] of [[-0.5, 0.75], [0.05, 1.0], [0.55, 0.7]]) { const f = add(new THREE.ConeGeometry(0.28, h, 6), fireM, fx - 0.6, 0.75 + h / 2, dz, { to: fph }); this.fires.push(f); }
    const plaque = canvasTex(256, 192, (c, w, h) => { c.fillStyle = '#3b3f47'; c.fillRect(0, 0, w, h); drawEmblem(c, w / 2, h / 2 + 10, 92, '#f4f4f4'); });
    add(new THREE.PlaneGeometry(2.0, 1.5), glowMat({ map: plaque, glow: 0.5 }), fx - 0.71, 4.1, 0, { ry: -Math.PI / 2, to: fph });
    // twice the size it was (the kids asked): 11.4 m tall, so the chimney goes on up through the sloping roof
    placeModel('fireplace', g, { x: W2 - FP.d / 2 - 0.05, z: 0, ry: -Math.PI / 2, h: FP.h, standIn: fph });
    solid(W2 - FP.d - 0.3, W2, -FP.w / 2, FP.w / 2);
    // a real fire in the firebox (the Meshy model has no flames of its own)
    this.fire = new Fire(g, { x: W2 - FP.d + FP.fireIn, y: FP.fireY, z: 0, w: FP.fireW, h: FP.fireH });
    // where the two TVs hang, either side of the fireplace (see lodgetv.js)
    this.tvSpots = [-1, 1].map(s => ({ x: W2 - 0.12, y: 3.3, z: s * (FP.w / 2 + 2.3), ry: -Math.PI / 2 }));
    // skis and a board leaning by the fireplace
    // rug, sofas, armchairs and a coffee table
    const rug = canvasTex(512, 384, (c, w, h) => {
      c.fillStyle = '#8a2f24'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e9d2a6'; c.lineWidth = 14; c.strokeRect(18, 18, w - 36, h - 36);
      c.fillStyle = '#2f5d6b'; for (let i = 0; i < 5; i++) { const x = w / 2, y = h / 2, s = 150 - i * 28; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = i % 2 ? '#e9d2a6' : '#2f5d6b'; c.fillRect(-s / 2, -s / 2, s, s); c.restore(); }
      c.fillStyle = '#e9d2a6'; for (let i = 0; i < 10; i++) { c.beginPath(); c.moveTo(40 + i * 48, 50); c.lineTo(64 + i * 48, 74); c.lineTo(40 + i * 48, 98); c.lineTo(16 + i * 48, 74); c.fill(); c.beginPath(); c.moveTo(40 + i * 48, h - 50); c.lineTo(64 + i * 48, h - 74); c.lineTo(40 + i * 48, h - 98); c.lineTo(16 + i * 48, h - 74); c.fill(); }
    });
    add(new THREE.PlaneGeometry(6.5, 5), glowMat({ map: rug, roughness: 1, glow: 0.45 }), 8.6, 0.02, 0, { rx: -Math.PI / 2 });
    const leather = glowMat({ color: 0x8a3e22, roughness: 0.55, glow: 0.25 });
    const cushion = glowMat({ color: 0xf1e6d2, roughness: 0.9, glow: 0.35 });
    const sofa = (x, z, ry, len) => {
      const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
      box(len, 0.45, 0.95, leather, 0, 0.32, 0, { to: s }); box(len, 0.6, 0.25, leather, 0, 0.75, -0.38, { to: s });
      for (const sx of [-1, 1]) box(0.25, 0.65, 0.95, leather, sx * (len / 2 - 0.12), 0.45, 0, { to: s });
      for (let i = 0; i < Math.round(len / 1.1); i++) box(0.45, 0.4, 0.14, cushion, -len / 2 + 0.6 + i * 1.0, 0.72, -0.22, { to: s, rx: -0.2 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.1, 0.1, 0.1, darkM, sx * (len / 2 - 0.15), 0.05, sz * 0.38, { to: s });
      const c = Math.cos(ry), sn = Math.sin(ry), hx = Math.abs(c) * len / 2 + Math.abs(sn) * 0.5, hz = Math.abs(sn) * len / 2 + Math.abs(c) * 0.5;
      solid(x - hx, x + hx, z - hz, z + hz);
      return s;
    };
    placeModel('sofa', g, { x: 5.6, z: 0, ry: Math.PI / 2, w: 2.8, standIn: sofa(5.6, 0, Math.PI / 2, 2.8) });
    for (const sz of [-1, 1]) placeModel('armchair', g, { x: 8.6, z: sz * 2.3, ry: sz < 0 ? 0 : Math.PI, w: 1.15, standIn: sofa(8.6, sz * 2.3, sz < 0 ? 0 : Math.PI, 1.3) });
    box(1.8, 0.42, 1.0, planks(1, 0.4, 0xb07a48, 0.5), 8.6, 0.21, 0); solid(7.7, 9.5, -0.5, 0.5);
    // a couch in front of each TV, three seats on each (walk up and sit down to watch, see sit())
    this.seats = [];
    for (const s of [-1, 1]) {
      const cz = s * (FP.w / 2 + 2.3);
      placeModel('sofa', g, { x: COUCH_X, z: cz, ry: Math.PI / 2, w: 2.8, standIn: sofa(COUCH_X, cz, Math.PI / 2, 2.8) });
      for (const dz of [-0.85, 0, 0.85]) this.seats.push({ pos: V(COUCH_X + 0.08, 0, cz + dz), yaw: Math.PI / 2, front: V(COUCH_X + 1.05, 0, cz + dz), tv: V(W2 - 0.2, 3.2, cz) });
    }
    box(0.3, 0.3, 0.3, glowMat({ color: 0x2f7d3a, glow: 0.3 }), 8.6, 0.58, 0);
    // side tables with lamps
    for (const z of [-2.4, 2.4]) { box(0.6, 0.6, 0.6, darkM, 5.6, 0.3, z * 0.9 + Math.sign(z) * 0.4); box(0.36, 0.42, 0.36, lampM, 5.6, 0.85, z * 0.9 + Math.sign(z) * 0.4); }
    // little Christmas trees in planters by the pillars and the glass
    const treeM = glowMat({ color: 0x2e6b36, roughness: 0.9, glow: 0.22 }), potM = planks(1, 0.3, 0xb07a48, 0.5);
    for (const [x, z, s] of [[-8.4, -8.8, 1], [6.8, -9.2, 1.2], [-6.9, -9.2, 1.0], [12.6, 8.4, 1.1], [12.6, -8.4, 1.1], [2.8, 8.9, 0.8], [-2.9, 7.4, 0.7]]) {
      box(0.7 * s, 0.6 * s, 0.7 * s, potM, x, 0.3 * s, z);
      for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry((0.7 - i * 0.18) * s, 0.9 * s, 8), treeM, x, (0.95 + i * 0.5) * s, z);
      this.circles.push({ x, z, r: 0.55 * s });
    }
    // the chandelier: an iron ring of candles on chains from the ridge
    const ch1 = new THREE.Group(), ch2 = new THREE.Group(); g.add(ch1, ch2);
    add(new THREE.TorusGeometry(1.6, 0.07, 6, 32), ironM, 0, 7.0, 0, { rx: Math.PI / 2, to: ch1 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; box(0.18, 0.3, 0.18, lampM, Math.cos(a) * 1.6, 7.22, Math.sin(a) * 1.6, { to: ch1 }); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; box(0.03, RIDGE - 7.7, 0.03, ironM, Math.cos(a) * 1.6, (RIDGE + 6.3) / 2, Math.sin(a) * 1.6, { to: ch1 }); }
    placeModel('chandelier', g, { x: 0, z: 0, w: 3.4, top: RIDGE - 0.6, standIn: ch1 });
    // a second, smaller chandelier over the shop entrance
    add(new THREE.TorusGeometry(0.9, 0.05, 6, 24), ironM, -3, 6.0, -1, { rx: Math.PI / 2, to: ch2 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; box(0.14, 0.24, 0.14, lampM, -3 + Math.cos(a) * 0.9, 6.15, -1 + Math.sin(a) * 0.9, { to: ch2 }); }
    placeModel('chandelier', g, { x: -3, z: -1, ry: 0.4, w: 1.9, top: 7.6, standIn: ch2 });
  }

  // a little price card on the shelf edge
  _tag(it, x, y, z) {
    const t = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a1a10'; c.font = 'bold 40px Trebuchet MS, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$' + it.price, w / 2, h / 2 + 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135), glowMat({ map: t, glow: 0.7 }));
    m.position.set(x, y, z); m.rotation.y = Math.PI / 2; this.g.add(m);
  }

  _jacketOnHanger(color, x, y, z, parent) {
    const m = glowMat({ color, roughness: 0.7, glow: 0.28 });
    const j = new THREE.Group(); j.position.set(x, y, z); j.rotation.y = Math.PI / 2; parent.add(j);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.16), m); body.position.y = -0.5; j.add(body);
    for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), m); a.position.set(s * 0.32, -0.52, 0); a.rotation.z = s * 0.12; j.add(a); }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.7, roughness: 0.3 })); hook.position.y = 0.02; j.add(hook);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.72, 0.17), glowMat({ color: 0x22252b, glow: 0.1 })); zip.position.y = -0.5; j.add(zip);
  }

  // a faceless shop mannequin wearing an outfit (the built-in rider shapes in mannequin white)
  _mannequin(ids, x, z, ry) {
    const r = new Rider(this.scene, this.T); r.isPlayer = false;
    this.g.add(r.root);
    const M = r.mats, it = (s) => ids.map(id => ITEM[id]).find(i => i.slot === s);
    M.skin.color.setHex(0xe9e3da); M.pants.color.setHex(0x2c2f36); M.glove.color.setHex(0x2c2f36); M.accent.color.setHex(0x22252b);
    const H = it('helmet'), G = it('goggles'), J = it('jacket');
    if (H) M.helmet.color.setHex(H.color);
    if (G) { M.lens.color.setHex(G.lens); M.lens.emissive.setHex(G.lens).multiplyScalar(0.25); }
    if (J) M.jacket.color.setHex(J.color);
    for (const m of Object.values(M)) if (m.emissive && m !== M.lens) m.emissive.copy(m.color).multiplyScalar(0.25);
    // plinth
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.25, 20), glowMat({ color: 0x3a2618, roughness: 0.6, glow: 0.2 }));
    pl.position.set(x, 0.125, z); pl.receiveShadow = true; this.g.add(pl);
    r.root.position.set(x, 0.25, z);
    r.root.quaternion.setFromAxisAngle(UP, -ry);
    r.sledPose(standPose(0, 0));
    return r;
  }

  // ---------------- walking around ----------------
  // where to put you: 'door' (just inside the front doors) or 'counter'
  enter(rider, where = 'door') {
    this.inside = true; this.rider = rider; this.sitting = null;
    this.g.visible = true; if (this.exterior) this.exterior.visible = false;
    if (where === 'counter') { this.pos.copy(this.counterSpot); this.yaw = 0; }
    else if (where === 'plaza') { this.pos.set(PLAZA_DOOR_X, 0, D2 - 1.7); this.yaw = 0; }
    else { this.pos.set(0, 0, D2 - 1.6); this.yaw = 0; }
    this.v = 0; this.snapCam = true; this.camYaw = 0; this.alarmT = 0;
    rider.state = 'walk'; rider.vel.set(0, 0, 0);
    this._place(0);
  }
  leave() {
    if (!this.inside) return;
    this.inside = false;
    this.g.visible = false; if (this.exterior) this.exterior.visible = true;
    if (this.rider) { this.rider.endSled(); if (this.rider.state === 'walk') this.rider.state = 'ride'; }
  }
  /** Show the door back to the Avatar World plaza (you came in from there). */
  setPlazaDoor(on) { if (this.plazaDoor) this.plazaDoor.visible = !!on; this.plazaDoorOn = !!on; }
  /** Standing right at the plaza door. */
  atPlazaDoor() { return !!this.plazaDoorOn && this.inside && Math.abs(this.pos.x - PLAZA_DOOR_X) < 1.2 && this.pos.z > D2 - 2.2; }
  get worldDoor() { this.g.updateMatrixWorld(); return this.g.localToWorld(V(0, 0, D2 + 3)); }

  _blocked(x, z, r = 0.35) {
    const doorway = Math.abs(x) < 1.6;
    if (x < -W2 + r || x > W2 - r || z < -D2 + r || (z > D2 - r && !doorway)) return true;
    for (const b of this.boxes) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
    return false;
  }

  // the display you're standing at (close, roughly facing it), or the counter
  nearby() {
    const F = V(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    let best = null, bd = 1.8;
    for (const d of this.displays) {
      const dx = d.pos.x - this.pos.x, dz = d.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (dist < bd) { bd = dist; best = d; }
    }
    const c = this.counterSpot, dc = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
    if (dc < 1.7 && F.z < 0.2) return { counter: true };
    if (this.sitting) return { seat: this.sitting, sitting: true };
    // a couch seat right in front of you
    if (!best) for (const s of this.seats || []) if (Math.hypot(s.front.x - this.pos.x, s.front.z - this.pos.z) < 1.0) return { seat: s };
    return best;
  }

  // sit down on a couch seat (facing the TV), or get up again (you step off in front of it)
  sit(seat) { this.sitting = seat; this.v = 0; this.pos.copy(seat.pos); this.yaw = seat.yaw; this.snapCam = false; }
  stand() { const s = this.sitting; if (!s) return; this.sitting = null; this.pos.copy(s.front); this.v = 0; }

  // inp: { turn (-1..1, + = right), move (-1..1, + = forward), run (sprint, plaza characters) }. Returns 'exit' when you walk out the door,
  // 'alarm' the moment the door alarm goes off.
  update(dt, inp) {
    const t = performance.now() / 1000;
    if (this.fire && this.g.visible) this.fire.update(t);
    for (let i = 0; i < this.fires.length; i++) { const f = this.fires[i]; f.scale.y = 0.85 + 0.25 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i); }
    if (this.clerk) this._clerk(t);
    if (!this.inside) return null;
    this.alarmT = Math.max(0, this.alarmT - dt);
    const turn = inp.turn || 0, move = inp.move || 0;
    // on a couch: sit and watch; walking forward or back gets you up
    if (this.sitting) {
      if (Math.abs(move) > 0.3) this.stand();
      else { this._place(dt); return null; }
    }
    this.yaw += turn * 2.4 * dt * (move < -0.1 ? -1 : 1) * (Math.abs(move) > 0.1 ? 0.85 : 1);
    // your plaza character moves as in the plaza: a jog, and Shift (LT, or the stick pushed all the way) to sprint
    const plaza = this.rider && this.rider.rig && this.rider.rig.hasPlazaMoves();
    const want = plaza ? (move > 0 ? move * (inp.run ? PLAZA_RUN : PLAZA_JOG) : move * 0.5 * PLAZA_JOG)
      : move > 0 ? move * WALK_SPEED : move * 1.4;
    this.v += (want - this.v) * Math.min(1, dt * (plaza ? 12 : 8));
    let out = null;
    if (Math.abs(this.v) > 0.01) {
      const F = V(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const nx = this.pos.x + F.x * this.v * dt, nz = this.pos.z + F.z * this.v * dt;
      // slide along walls: try both axes, then each one
      if (!this._blocked(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      else if (!this._blocked(nx, this.pos.z)) this.pos.x = nx;
      else if (!this._blocked(this.pos.x, nz)) this.pos.z = nz;
      else this.v *= 0.5;
    }
    // the plaza door: walk into it (the same alarm as the front doors for unpaid gear)
    if (this.plazaDoorOn && this.pos.z > D2 - 0.6 && Math.abs(this.pos.x - PLAZA_DOOR_X) < 0.95 && this.v > 0) {
      if (this.ward.unpaid().length) {
        this.pos.z = D2 - 1.3; this.v = 0;
        if (this.alarmT <= 0) out = 'alarm';
        this.alarmT = 3;
      } else out = 'plaza';
    }
    // the door: alarm if you're wearing gear you haven't paid for, else out you go
    if (this.pos.z > D2 - 0.7 && Math.abs(this.pos.x) < 1.6) {
      if (this.ward.unpaid().length) {
        this.pos.z = D2 - 1.3; this.v = 0;
        if (this.alarmT <= 0) out = 'alarm';
        this.alarmT = 3;
      } else if (this.pos.z > D2 + 0.25) out = 'exit';
    }
    this._place(dt);
    return out;
  }

  _place(dt) {
    const r = this.rider;
    const sp = Math.abs(this.v);
    // one full stride (left + right step) every STRIDE metres: about three steps a second at walking pace
    this.phase += (this.v >= 0 ? 1 : -1) * sp * dt * Math.PI * 2 / STRIDE;
    const w = this.g.localToWorld(this.pos.clone());
    r.root.position.copy(w);
    const wy = this.yaw - this.g.rotation.y;   // your heading in the world (the lodge may be turned)
    r.root.quaternion.setFromAxisAngle(UP, -wy);
    r.pos.copy(w); r.yaw = wy;
    r.sledPose(this.sitting ? sitPose() : standPose(this.phase, Math.min(1, sp / WALK_SPEED)));
    // a model with its own walk (your plaza character) uses that instead of the posed steps
    if (!this.sitting && r.rig) r.rig.walkClip(dt, sp);
  }

  _clerk(t) {
    const r = this.clerk, p = this.clerkAt;
    r.root.position.set(p.x, p.y, p.z);
    // looks toward you when you're near the counter
    let face = Math.PI;                 // (a heading like yours: PI = facing the front doors)
    if (this.inside) { const dx = this.pos.x - p.x, dz = this.pos.z - p.z; if (Math.hypot(dx, dz) < 7) face = Math.atan2(dx, -dz); }
    this.clerkFace = this.clerkFace ?? Math.PI;
    this.clerkFace += Math.atan2(Math.sin(face - this.clerkFace), Math.cos(face - this.clerkFace)) * 0.05;
    r.root.quaternion.setFromAxisAngle(UP, -this.clerkFace);
    const J = standPose(0, 0); J.hip.y += 0.006 * Math.sin(t * 1.7); J.hands[0].set(0.2, 1.06, 0.36); J.hands[1].set(-0.2, 1.06, 0.36);
    r.sledPose(J);
  }

  // third-person camera inside: behind and above you, kept inside the walls and under the mezzanine
  cameraTo(cam, dt, look = 0) {
    this.camYaw += (look - this.camYaw) * Math.min(1, dt * 6);
    const yaw = this.yaw + this.camYaw;
    const F = V(Math.sin(yaw), 0, -Math.cos(yaw));
    const head = this.pos.clone().setY(1.55);
    const want = head.clone().addScaledVector(F, -3.6); want.y = 2.6;
    // pull in to stay inside the room
    for (let k = 0; k < 12 && (Math.abs(want.x) > W2 - 0.4 || Math.abs(want.z) > D2 - 0.4); k++) want.lerp(head, 0.2);
    want.x = THREE.MathUtils.clamp(want.x, -W2 + 0.4, W2 - 0.4); want.z = THREE.MathUtils.clamp(want.z, -D2 + 0.4, D2 - 0.4);
    if (want.x < -9.3 && this.pos.x < -9.3) want.y = Math.min(want.y, MEZZ - 0.4);
    let at = head.clone().addScaledVector(F, 2.5); at.y = 1.3;
    // on a couch: just over your shoulder, looking at the middle of the TV
    if (this.sitting) { want.copy(head).addScaledVector(F, -1.9); want.y = 2.15; at = this.sitting.tv.clone(); }
    const wW = this.g.localToWorld(want), aW = this.g.localToWorld(at);
    if (this.snapCam) { this.camPos.copy(wW); this.camLook.copy(aW); this.snapCam = false; }
    this.camPos.lerp(wW, 1 - Math.exp(-6 * dt)); this.camLook.lerp(aW, 1 - Math.exp(-8 * dt));
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    if (Math.abs(cam.fov - 64) > 0.05) { cam.fov = 64; cam.updateProjectionMatrix(); }
  }
}

// sitting on a couch: hips on the seat, leaning back a little, feet on the floor, hands in the lap
function sitPose() {
  return { hip: V(0, 0.55, -0.06), neck: V(0, 1.1, -0.2), feet: [V(0.15, 0.06, 0.5), V(-0.15, 0.06, 0.5)],
    hands: [V(0.22, 0.62, 0.24), V(-0.22, 0.62, 0.24)], kneePole: V(0, 0.6, 1) };
}
// standing (phase / amount 0) or walking: joints in the body's own frame (+z forward, +x = the body's left)
// Walking pace in the lodge (m/s) and the length of one full stride (two steps): long, easy steps.
const WALK_SPEED = 2.0, STRIDE = 1.5;
// Your plaza character's jog and sprint, the same as in the plaza (avatar-world main.ts WALK / RUN)
const PLAZA_JOG = 5.3, PLAZA_RUN = 8.2;
function standPose(ph, a) {
  // each foot swings forward lifted, then plants and slides back under you (about the step length)
  const feet = [0, 1].map(i => { const s = ph + i * Math.PI; return V(i ? -0.11 : 0.11, 0.06 + 0.13 * a * Math.max(0, Math.cos(s)), 0.38 * a * Math.sin(s)); });
  const hands = [0, 1].map(i => { const s = ph + i * Math.PI; return V(i ? -0.25 : 0.25, 0.86 + 0.04 * a * Math.cos(s), 0.04 - 0.26 * a * Math.sin(s)); });
  return { hip: V(0, 0.95 - 0.04 * a + 0.012 * a * Math.cos(2 * ph), 0.02 * a), neck: V(0, 1.52 - 0.04 * a, 0.05 * a), feet, hands, kneePole: V(0, 0, 1) };
}

export { SLOTS };
