// The vehicle models, built in code from rounded boxes (no downloads). Each faces +z with its origin on
// the ground between the axles; `parts` gives main.js / vehicles.js what moves: wheels (spin, front ones
// steer), the body (leans), brake lights, the light bar, and extras (dump bed, ladder, stop arm, trailer).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- models
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...o });
const paintMat = (color) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }); m.userData.paint = true; return m; };
const GLASS = new THREE.MeshPhysicalMaterial({ color: 0x1b2633, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
const BLACK = mat(0x17191c, { roughness: 0.7, metalness: 0.1 });
const CHROME = mat(0xd9dde2, { roughness: 0.15, metalness: 0.95 });
const TIRE = mat(0x161616, { roughness: 0.9, metalness: 0 });
const RIM = mat(0xb9bec4, { roughness: 0.25, metalness: 0.9 });

function rbox(w, h, d, r, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function bx(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function textPanel(text, w, h, fg, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = fg; g.font = `900 ${Math.round(c.height * 0.72)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4 }));
}
/** Put a text panel on both sides of a vehicle at (z, y). */
function sideText(group, text, halfW, y, z, w, h, fg, bg) {
  const l = textPanel(text, w, h, fg, bg); l.position.set(halfW + 0.01, y, z); l.rotation.y = Math.PI / 2; group.add(l);
  const r = textPanel(text, w, h, fg, bg); r.position.set(-halfW - 0.01, y, z); r.rotation.y = -Math.PI / 2; group.add(r);
}

function wheel(R, W, x, z, front) {
  const pivot = new THREE.Group(); pivot.position.set(x, R, z);
  const spin = new THREE.Group(); pivot.add(spin);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(R, R, W, 18), TIRE); tire.rotation.z = Math.PI / 2; tire.castShadow = true; spin.add(tire);
  // the hub, with a spoke bar across it so you can see it turning (one mesh)
  const hub = new THREE.CylinderGeometry(R * 0.62, R * 0.62, W + 0.02, 10).rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(mergeGeometries([hub, new THREE.BoxGeometry(W + 0.04, R * 1.1, R * 0.18)].map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; })), RIM);
  spin.add(rim);
  return { pivot, spin, R, front };
}

let lastHead = null;      // the headlights' material of the model being built (parts.head)
function lightsFront(group, halfW, y, z, size = 0.32) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.2 });
  lastHead = m;
  for (const s of [1, -1]) group.add(bx(size, size * 0.55, 0.08, m, s * (halfW - size * 0.9), y, z));
  return m;
}
function lightsRear(group, halfW, y, z, size = 0.36) {
  const m = new THREE.MeshStandardMaterial({ color: 0x7a0b0b, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
  for (const s of [1, -1]) group.add(bx(size, size * 0.5, 0.08, m, s * (halfW - size * 0.8), y, z));
  return m;
}
/** Red/blue light bar on a roof; returns the two light materials for flashing. */
function lightBar(group, w, y, z, colors = [0xff2020, 0x2050ff]) {
  group.add(bx(w, 0.1, 0.36, BLACK, 0, y, z));
  const a = new THREE.MeshStandardMaterial({ color: colors[0], emissive: colors[0], emissiveIntensity: 0.15, roughness: 0.2 });
  const b = new THREE.MeshStandardMaterial({ color: colors[1], emissive: colors[1], emissiveIntensity: 0.15, roughness: 0.2 });
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, a, w / 4, y + 0.13, z));
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, b, -w / 4, y + 0.13, z));
  return [a, b];
}

export function buildModel(type, color, num) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const wheels = [];
  const parts = { root, body, wheels, bar: null, brake: null };
  lastHead = null;

  if (type === 'sports') {
    const p = paintMat(color ?? 0xffc300);
    body.add(rbox(1.95, 0.5, 4.4, 0.2, p, 0, 0.6, 0));
    body.add(rbox(1.9, 0.18, 1.5, 0.08, p, 0, 0.88, 1.3));                  // hood bulge
    body.add(rbox(1.55, 0.42, 1.9, 0.22, GLASS, 0, 1.05, -0.35));           // cabin glass
    body.add(rbox(1.5, 0.08, 1.4, 0.04, p, 0, 1.27, -0.45));                // roof
    body.add(bx(1.7, 0.06, 0.3, BLACK, 0, 1.12, -2.1));                     // spoiler wing
    for (const s of [0.7, -0.7]) body.add(bx(0.06, 0.28, 0.12, BLACK, s, 0.95, -2.05));
    body.add(bx(1.4, 0.18, 0.08, BLACK, 0, 0.5, 2.2));                      // grille
    for (const s of [1, -1]) body.add(bx(0.06, 0.18, 0.9, BLACK, s * 0.98, 0.6, 0.9)); // side vents
    lightsFront(body, 0.98, 0.72, 2.2, 0.36);
    parts.brake = lightsRear(body, 0.98, 0.72, -2.2, 0.42);
    for (const s of [0.42, -0.42]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.15, 10).rotateX(Math.PI / 2), CHROME); ex.position.set(s, 0.42, -2.22); body.add(ex); }
    for (const [x, z] of [[0.92, 1.38], [-0.92, 1.38], [0.92, -1.3], [-0.92, -1.3]]) wheels.push(wheel(0.36, 0.3, x, z, z > 0));
  } else if (type === 'pickup') {
    const p = paintMat(color ?? 0x2f6db5);
    body.add(rbox(2.05, 0.75, 5.7, 0.14, p, 0, 1.05, 0));                   // lower body
    body.add(rbox(1.98, 0.85, 2.1, 0.16, p, 0, 1.85, 0.55));                // cab
    body.add(rbox(2.0, 0.6, 1.9, 0.12, GLASS, 0, 1.92, 0.58));              // windows band
    body.add(rbox(1.9, 0.08, 1.9, 0.05, p, 0, 2.29, 0.55));                 // roof
    body.add(bx(2.06, 0.5, 0.1, CHROME, 0, 1.0, 2.86));                     // grille / bumper
    body.add(bx(2.1, 0.22, 0.25, CHROME, 0, 0.65, 2.9));
    body.add(bx(2.1, 0.22, 0.25, CHROME, 0, 0.65, -2.9));
    // bed: floor and side walls
    for (const s of [1, -1]) body.add(bx(0.1, 0.5, 2.6, p, s * 0.98, 1.65, -1.55));
    body.add(bx(2.0, 0.5, 0.1, p, 0, 1.65, -2.82));
    body.add(bx(1.86, 0.06, 2.6, BLACK, 0, 1.43, -1.55));
    lightsFront(body, 1.0, 1.25, 2.87, 0.36);
    parts.brake = lightsRear(body, 1.0, 1.55, -2.88, 0.26);
    for (const [x, z] of [[1.0, 1.85], [-1.0, 1.85], [1.0, -1.75], [-1.0, -1.75]]) wheels.push(wheel(0.48, 0.38, x, z, z > 0));
  } else if (type === 'police') {
    const white = paintMat(0xf4f5f7), black = paintMat(0x121417);
    body.add(rbox(1.98, 0.62, 4.95, 0.18, black, 0, 0.72, 0));
    body.add(rbox(2.0, 0.5, 2.1, 0.1, white, 0, 0.78, -0.15));               // white doors
    body.add(rbox(1.76, 0.55, 2.4, 0.2, GLASS, 0, 1.26, -0.25));
    body.add(rbox(1.7, 0.08, 1.9, 0.04, white, 0, 1.53, -0.3));              // roof
    parts.bar = lightBar(body, 1.3, 1.6, -0.2);
    body.add(bx(1.6, 0.42, 0.14, BLACK, 0, 0.62, 2.55));                     // push bumper
    for (const s of [0.55, -0.55]) body.add(bx(0.1, 0.55, 0.12, BLACK, s, 0.75, 2.5));
    sideText(body, 'POLICE', 1.01, 0.8, -0.15, 1.7, 0.36, '#14213d', null);
    lightsFront(body, 0.99, 0.82, 2.48, 0.34);
    parts.brake = lightsRear(body, 0.99, 0.85, -2.48, 0.4);
    for (const [x, z] of [[0.93, 1.5], [-0.93, 1.5], [0.93, -1.4], [-0.93, -1.4]]) wheels.push(wheel(0.37, 0.3, x, z, z > 0));
  } else if (type === 'fire') {
    const red = paintMat(0xc1121f), white = paintMat(0xf2f2f2);
    // cab
    body.add(rbox(2.5, 2.1, 2.5, 0.2, red, 0, 1.95, 3.45));
    body.add(rbox(2.52, 0.9, 1.6, 0.12, GLASS, 0, 2.35, 3.7));
    body.add(bx(2.3, 0.9, 0.08, GLASS, 0, 2.4, 4.72));                       // windshield
    body.add(bx(2.52, 0.18, 2.52, white, 0, 3.05, 3.45));                    // white cab roof
    body.add(bx(2.4, 0.7, 0.12, CHROME, 0, 1.2, 4.72));                      // grille
    body.add(bx(2.6, 0.3, 0.3, CHROME, 0, 0.75, 4.8));                       // bumper
    parts.bar = lightBar(body, 2.0, 3.16, 3.5);
    // body with equipment lockers
    body.add(rbox(2.5, 1.9, 6.4, 0.12, red, 0, 1.9, -1.0));
    for (const s of [1, -1]) {
      for (let k = 0; k < 4; k++) body.add(bx(0.04, 1.3, 1.35, CHROME, s * 1.26, 1.95, 1.25 - k * 1.5));
      body.add(bx(0.03, 0.14, 6.4, white, s * 1.27, 1.05, -1.0));          // white stripe
    }
    // ladder on top
    // the ladder raises from its back end (action button)
    const lp = new THREE.Group(); lp.position.set(0, 3.0, -4.3); body.add(lp); parts.ladder = lp;
    const ladder = new THREE.Group(); ladder.position.z = 3.3; lp.add(ladder);
    for (const s of [0.45, -0.45]) ladder.add(bx(0.08, 0.14, 7.2, CHROME, s, 0, 0.4));
    for (let k = 0; k < 17; k++) ladder.add(bx(0.9, 0.05, 0.06, CHROME, 0, 0, -3.0 + k * 0.42));
    ladder.add(bx(0.4, 0.4, 0.4, CHROME, 0, -0.1, -3.6));
    // hose reel at the back
    { const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 16).rotateZ(Math.PI / 2), mat(0xf1c40f)); reel.position.set(0, 2.2, -4.25); body.add(reel); }
    sideText(body, 'FIRE DEPT', 1.28, 2.35, -1.0, 3.2, 0.5, '#f1c40f', null);
    lightsFront(body, 1.15, 1.6, 4.73, 0.36);
    parts.brake = lightsRear(body, 1.15, 1.25, -4.21, 0.36);
    for (const [x, z] of [[1.08, 3.2], [-1.08, 3.2], [1.08, -1.6], [-1.08, -1.6], [1.08, -2.75], [-1.08, -2.75]]) wheels.push(wheel(0.56, 0.48, x, z, z > 0));
  } else if (type === 'ambulance') {
    const white = paintMat(0xf6f6f4), red = paintMat(0xd62828);
    body.add(rbox(2.2, 1.5, 2.0, 0.18, white, 0, 1.35, 2.25));                 // cab
    body.add(rbox(2.22, 0.75, 1.3, 0.1, GLASS, 0, 1.75, 2.5));
    body.add(bx(2.0, 0.7, 0.08, GLASS, 0, 1.8, 3.26));                         // windshield
    body.add(rbox(2.35, 2.5, 4.3, 0.12, white, 0, 1.85, -0.95));               // patient box
    for (const s of [1, -1]) body.add(bx(0.03, 0.32, 6.2, red, s * 1.18, 1.2, 0.05));
    sideText(body, 'AMBULANCE', 1.19, 2.15, -0.9, 3.4, 0.5, '#d62828', null);
    // a red cross on the back doors and the roof
    const crossMat = mat(0xd62828, { emissive: 0xd62828, emissiveIntensity: 0.2 });
    body.add(bx(0.9, 0.28, 0.04, crossMat, 0, 2.1, -3.12)); body.add(bx(0.28, 0.9, 0.04, crossMat, 0, 2.1, -3.12));
    parts.bar = lightBar(body, 1.8, 2.15, 2.3, [0xff2020, 0xffffff]);
    // corner flashers on the box
    const fl = [mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.15 }), mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.15 })];
    for (const s of [1, -1]) { body.add(bx(0.25, 0.2, 0.2, fl[0], s * 1.05, 3.05, 1.1)); body.add(bx(0.25, 0.2, 0.2, fl[1], s * 1.05, 3.05, -3.05)); }
    parts.bar.push(...fl);
    body.add(bx(2.3, 0.3, 0.25, CHROME, 0, 0.75, 3.3));
    lightsFront(body, 1.05, 1.15, 3.28, 0.34);
    parts.brake = lightsRear(body, 1.1, 1.0, -3.12, 0.3);
    for (const [x, z] of [[1.02, 2.0], [-1.02, 2.0], [1.02, -1.9], [-1.02, -1.9]]) wheels.push(wheel(0.45, 0.36, x, z, z > 0));
  } else if (type === 'semi') {
    const p = paintMat(color ?? 0x1d4e89);
    body.add(bx(1.2, 0.5, 6.6, BLACK, 0, 0.85, 0));                            // frame rails
    body.add(rbox(2.3, 1.4, 2.3, 0.2, p, 0, 1.65, 2.25));                      // long hood
    body.add(bx(1.6, 1.15, 0.12, CHROME, 0, 1.6, 3.42));                       // grille
    body.add(bx(2.5, 0.35, 0.35, CHROME, 0, 0.8, 3.45));                       // bumper
    body.add(rbox(2.5, 2.8, 2.4, 0.2, p, 0, 2.35, 0.0));                       // cab + sleeper
    body.add(rbox(2.52, 0.9, 1.2, 0.1, GLASS, 0, 2.8, 0.7));
    body.add(bx(2.2, 0.85, 0.08, GLASS, 0, 2.85, 1.22));                       // windshield
    for (const s of [1, -1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.4, 10), CHROME); stack.position.set(s * 1.1, 3.0, -1.35); stack.castShadow = true; body.add(stack);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 14).rotateX(Math.PI / 2), CHROME); tank.position.set(s * 1.05, 0.85, 0.2); body.add(tank);
    }
    body.add(bx(1.4, 0.15, 1.4, BLACK, 0, 1.15, -2.0));                        // fifth wheel
    lightsFront(body, 1.1, 1.3, 3.43, 0.34);
    parts.brake = lightsRear(body, 0.6, 0.9, -3.3, 0.2);
    for (const [x, z] of [[1.05, 2.3], [-1.05, 2.3]]) wheels.push(wheel(0.55, 0.4, x, z, true));
    for (const [x, z] of [[0.98, -1.5], [-0.98, -1.5], [0.98, -2.75], [-0.98, -2.75]]) wheels.push(wheel(0.55, 0.62, x, z, false));
    // the trailer: its own group (vehicles.js moves it), origin between its back wheels
    const tr = new THREE.Group(); const tWheels = [];
    const box = new THREE.Mesh(new RoundedBoxGeometry(2.55, 2.9, 14.6, 2, 0.08), mat(0xf2f2f2, { roughness: 0.5 })); box.position.set(0, 2.75, 5.3); box.castShadow = box.receiveShadow = true; tr.add(box);
    tr.add(bx(2.4, 0.3, 14.4, BLACK, 0, 1.2, 5.3));
    sideText(tr, 'HIVEBUILT FREIGHT', 1.29, 2.9, 5.3, 9, 1.1, '#e5383b', null);
    tr.add(bx(0.1, 1.0, 0.1, BLACK, 0.9, 0.55, 9.5)); tr.add(bx(0.1, 1.0, 0.1, BLACK, -0.9, 0.55, 9.5));   // landing legs
    const tb = mat(0x7a0b0b, { emissive: 0xff1a1a, emissiveIntensity: 0.35 });
    for (const s of [1, -1]) tr.add(bx(0.3, 0.18, 0.06, tb, s * 1.0, 1.25, -2.02));
    for (const [x, z] of [[0.98, 0], [-0.98, 0], [0.98, -1.3], [-0.98, -1.3]]) { const w = wheel(0.55, 0.62, x, z, false); tWheels.push(w); tr.add(w.pivot); }
    tr.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    parts.trailer = { group: tr, wheels: tWheels, brake: tb, hitch: 10.95 };
  } else if (type === 'dump') {
    const p = paintMat(color ?? 0xf39c12);
    body.add(bx(1.2, 0.5, 7.4, BLACK, 0, 0.95, -0.3));
    body.add(rbox(2.4, 2.0, 2.0, 0.18, p, 0, 2.05, 2.7));                      // cab
    body.add(rbox(2.42, 0.8, 1.1, 0.1, GLASS, 0, 2.45, 2.9));
    body.add(bx(2.1, 0.75, 0.08, GLASS, 0, 2.45, 3.72));
    body.add(bx(2.3, 0.8, 0.12, CHROME, 0, 1.3, 3.72));
    body.add(bx(2.6, 0.35, 0.4, BLACK, 0, 0.8, 3.85));
    // the bed tips up from its back edge (action button)
    const bed = new THREE.Group(); bed.position.set(0, 1.35, -4.0); body.add(bed); parts.bed = bed;
    const bm = mat(0x6f7378, { roughness: 0.6, metalness: 0.5 });
    bed.add(bx(2.5, 0.15, 5.6, bm, 0, 0, 2.8));
    for (const s of [1, -1]) bed.add(bx(0.12, 1.4, 5.6, p, s * 1.2, 0.7, 2.8));
    bed.add(bx(2.5, 1.7, 0.12, p, 0, 0.85, 5.6));
    bed.add(bx(2.5, 0.12, 1.0, p, 0, 1.7, 5.9));                               // cab shield
    bed.add(bx(2.4, 1.2, 0.1, bm, 0, 0.7, 0.05));                              // tailgate
    // a load of gravel
    // the load (empty to start: the excavator fills it; dig.js shows how much)
    const load = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 5.0).translate(0, 0.5, 0), mat(0x8d8f91, { roughness: 1, flatShading: true })); load.position.set(0, 0.08, 2.8); load.visible = false; bed.add(load); parts.load = load;
    lightsFront(body, 1.05, 1.6, 3.74, 0.3);
    parts.brake = lightsRear(body, 1.1, 0.95, -4.05, 0.25);
    for (const [x, z] of [[1.08, 2.6], [-1.08, 2.6]]) wheels.push(wheel(0.58, 0.42, x, z, true));
    for (const [x, z] of [[1.02, -1.7], [-1.02, -1.7], [1.02, -3.0], [-1.02, -3.0]]) wheels.push(wheel(0.58, 0.6, x, z, false));
  } else if (type === 'van') {
    const p = paintMat(color ?? 0xf4f5f7);
    body.add(rbox(2.0, 2.05, 4.3, 0.2, p, 0, 1.45, -0.45));                    // cargo box
    body.add(rbox(1.95, 1.1, 1.3, 0.25, p, 0, 1.0, 2.2));                      // nose
    body.add(rbox(1.96, 0.75, 1.1, 0.15, GLASS, 0, 1.85, 1.55));               // windshield + front windows
    body.add(bx(1.9, 0.25, 0.1, BLACK, 0, 0.6, 2.86));
    if (color === undefined) sideText(body, 'DELIVERY', 1.01, 1.6, -0.9, 2.6, 0.5, '#2f6db5', null);
    lightsFront(body, 0.95, 1.05, 2.86, 0.3);
    parts.brake = lightsRear(body, 0.95, 1.2, -2.6, 0.26);
    for (const [x, z] of [[0.95, 1.8], [-0.95, 1.8], [0.95, -1.6], [-0.95, -1.6]]) wheels.push(wheel(0.4, 0.3, x, z, z > 0));
  } else if (type === 'suv') {
    const p = paintMat(color ?? 0x2d6a4f);
    body.add(rbox(2.0, 0.85, 4.9, 0.18, p, 0, 0.95, 0));
    body.add(rbox(1.9, 0.75, 3.2, 0.2, GLASS, 0, 1.7, -0.35));
    body.add(rbox(1.86, 0.08, 3.0, 0.04, p, 0, 2.08, -0.4));
    for (const s of [0.7, -0.7]) body.add(bx(0.08, 0.08, 2.6, CHROME, s, 2.17, -0.4));   // roof rack
    body.add(bx(1.95, 0.32, 0.18, BLACK, 0, 0.7, 2.47));
    body.add(bx(1.95, 0.32, 0.18, BLACK, 0, 0.7, -2.47));
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 16).rotateX(Math.PI / 2), TIRE); spare.position.set(0, 1.2, -2.6); body.add(spare);
    lightsFront(body, 0.98, 1.05, 2.46, 0.32);
    parts.brake = lightsRear(body, 0.98, 1.15, -2.46, 0.28);
    for (const [x, z] of [[0.96, 1.55], [-0.96, 1.55], [0.96, -1.45], [-0.96, -1.45]]) wheels.push(wheel(0.45, 0.32, x, z, z > 0));
  } else if (type === 'moto') {
    const p = paintMat(color ?? 0x1f1f1f);
    body.add(rbox(0.42, 0.32, 0.8, 0.12, p, 0, 0.98, 0.15));                  // tank
    body.add(rbox(0.32, 0.12, 0.75, 0.05, BLACK, 0, 0.92, -0.45));             // seat
    body.add(rbox(0.36, 0.38, 0.55, 0.08, mat(0x50555b, { metalness: 0.7, roughness: 0.3 }), 0, 0.6, 0.05));   // engine
    body.add(rbox(0.5, 0.36, 0.42, 0.12, p, 0, 1.08, 0.62));                  // fairing
    body.add(bx(0.4, 0.2, 0.04, GLASS, 0, 1.3, 0.75));
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), CHROME); fork.position.set(0, 0.68, 0.62); fork.rotation.x = 0.35; body.add(fork);
    body.add(bx(0.62, 0.04, 0.04, BLACK, 0, 1.12, 0.48));                     // handlebar
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 8).rotateX(Math.PI / 2), CHROME); pipe.position.set(0.18, 0.4, -0.5); body.add(pipe);
    lightsFront(body, 0.08, 1.05, 0.86, 0.16);
    parts.brake = lightsRear(body, 0.06, 0.95, -0.85, 0.14);
    for (const [x, z] of [[0, 0.75], [0, -0.72]]) wheels.push(wheel(0.33, 0.14, x, z, z > 0));
    parts.seat = { x: 0, y: 0.16, z: -0.45, pose: 'moto' };
  } else if (type === 'bus') {
    const yel = paintMat(0xf6b40e);
    body.add(rbox(2.5, 2.3, 9.4, 0.15, yel, 0, 1.95, -0.8));                   // body
    body.add(rbox(2.3, 1.1, 1.5, 0.2, yel, 0, 1.25, 4.6));                     // hood
    body.add(bx(2.52, 0.9, 8.6, GLASS, 0, 2.45, -0.9));                        // window band
    for (let z = -4.8; z <= 3.0; z += 1.1) body.add(bx(2.56, 0.9, 0.16, yel, 0, 2.45, z));   // window pillars
    body.add(bx(2.3, 0.9, 0.08, GLASS, 0, 2.5, 3.86));                         // windshield
    for (const y of [1.4, 1.85]) body.add(bx(2.56, 0.08, 9.2, BLACK, 0, y, -0.8));   // black rub rails
    body.add(bx(2.6, 0.35, 0.3, BLACK, 0, 0.7, 5.35)); body.add(bx(2.6, 0.35, 0.3, BLACK, 0, 0.7, -5.55));
    const sb = textPanel('SCHOOL BUS', 2.0, 0.4, '#111111', '#f6b40e'); sb.position.set(0, 3.25, 3.9); body.add(sb);
    const sb2 = textPanel('SCHOOL BUS', 2.0, 0.4, '#111111', '#f6b40e'); sb2.position.set(0, 3.25, -5.52); sb2.rotation.y = Math.PI; body.add(sb2);
    // red flashers (front and back) and the stop arm on the driver's side (action button)
    const fl = [mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.1 }), mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.1 })];
    for (const s of [1, -1]) { body.add(bx(0.26, 0.26, 0.08, fl[s > 0 ? 0 : 1], s * 0.9, 3.25, 3.92)); body.add(bx(0.26, 0.26, 0.08, fl[s > 0 ? 1 : 0], s * 0.9, 3.25, -5.54)); }
    parts.flashers = fl;
    const arm = new THREE.Group(); arm.position.set(1.28, 2.0, 2.4); body.add(arm); parts.stopArm = arm;
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 8).rotateZ(Math.PI / 2).rotateX(Math.PI / 8), mat(0xd62828, { emissive: 0xd62828, emissiveIntensity: 0.15 })); oct.position.set(0.05, 0, -0.45); arm.add(oct);
    const stop = textPanel('STOP', 0.6, 0.22, '#ffffff', null); stop.position.set(0.08, 0, -0.45); stop.rotation.y = Math.PI / 2; arm.add(stop);
    lightsFront(body, 1.0, 1.3, 5.36, 0.3);
    parts.brake = lightsRear(body, 1.05, 1.3, -5.52, 0.3);
    for (const [x, z] of [[1.05, 3.8], [-1.05, 3.8]]) wheels.push(wheel(0.52, 0.38, x, z, true));
    for (const [x, z] of [[1.0, -2.6], [-1.0, -2.6]]) wheels.push(wheel(0.52, 0.6, x, z, false));
  } else if (type === 'tractor') {
    const green = paintMat(color ?? 0x2e7d32), yel = mat(0xf1c40f);
    body.add(rbox(1.0, 1.0, 2.2, 0.15, green, 0, 1.45, 0.95));                // hood
    body.add(bx(0.9, 0.6, 0.08, mat(0x222222), 0, 1.4, 2.07));                  // grille
    body.add(rbox(1.3, 0.5, 1.4, 0.1, green, 0, 1.2, -0.5));                  // body under the seat
    for (const s of [1, -1]) body.add(rbox(0.6, 0.12, 1.6, 0.05, green, s * 0.95, 1.95, -0.9));   // fenders
    body.add(bx(0.55, 0.12, 0.5, BLACK, 0, 1.55, -0.75));                     // seat
    body.add(bx(0.5, 0.55, 0.08, BLACK, 0, 1.85, -1.0));
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), BLACK); sw.position.set(0, 1.95, -0.1); sw.rotation.x = -0.9; body.add(sw);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), mat(0x333333)); stack.position.set(0.35, 2.4, 1.6); body.add(stack);
    lightsFront(body, 0.45, 1.75, 2.06, 0.2);
    parts.brake = lightsRear(body, 0.6, 1.4, -1.25, 0.16);
    const rw = (x, z) => { const w = wheel(0.85, 0.5, x, z, false); w.spin.children.forEach((c) => { if (c.material === RIM) c.material = yel; }); return w; };
    wheels.push(rw(0.98, -0.9), rw(-0.98, -0.9));
    for (const s of [1, -1]) { const w = wheel(0.45, 0.3, s * 0.78, 1.45, true); w.spin.children.forEach((c) => { if (c.material === RIM) c.material = yel; }); wheels.push(w); }
    parts.seat = { x: 0, y: 0.78, z: -0.75, pose: 'sit' };
  } else if (type === 'monster') {
    // a pickup body way up high on a tube frame, four giant tires, big shocks, flames down the sides
    const p = paintMat(color ?? 0x1d4ed8), cage = mat(0x2b2d31, { metalness: 0.6, roughness: 0.4 });
    const flame = canvasFlames(color ?? 0x1d4ed8);
    body.add(bx(1.4, 0.35, 4.6, cage, 0, 1.25, 0));                          // frame rails
    body.add(bx(2.4, 0.25, 0.3, cage, 0, 1.3, 1.75)); body.add(bx(2.4, 0.25, 0.3, cage, 0, 1.3, -1.75));   // axle mounts
    body.add(rbox(2.6, 0.9, 5.4, 0.2, p, 0, 2.35, 0));                        // lower body
    body.add(rbox(2.4, 0.95, 2.1, 0.22, p, 0, 3.25, 0.15));                   // cab
    body.add(rbox(2.42, 0.6, 1.9, 0.18, GLASS, 0, 3.3, 0.2));                 // windows
    body.add(rbox(2.3, 0.1, 1.8, 0.05, p, 0, 3.75, 0.15));                    // roof
    body.add(bx(2.0, 0.12, 0.3, cage, 0, 3.95, 0.1));                         // light bar
    for (const s of [1, -1]) {
      body.add(bx(0.14, 1.1, 0.14, CHROME, s * 1.2, 1.9, 1.75)); body.add(bx(0.14, 1.1, 0.14, CHROME, s * 1.2, 1.9, -1.75));   // shocks
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.4, 10), CHROME); st.position.set(s * 0.75, 3.4, -1.4); body.add(st);   // exhaust stacks
      const side = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.8), new THREE.MeshStandardMaterial({ map: flame, transparent: true, roughness: 0.4 }));
      side.position.set(s * 1.31, 2.35, 0); side.rotation.y = s * Math.PI / 2; body.add(side);
    }
    body.add(bx(2.7, 0.3, 0.3, CHROME, 0, 2.0, 2.75)); body.add(bx(2.7, 0.3, 0.3, CHROME, 0, 2.0, -2.75));   // bumpers
    const amber = new THREE.MeshStandardMaterial({ color: 0xffb000, emissive: 0xffb000, emissiveIntensity: 1 });
    for (let k = -2; k <= 2; k++) body.add(bx(0.22, 0.16, 0.1, amber, k * 0.4, 3.96, 0.27));
    lightsFront(body, 1.25, 2.5, 2.71, 0.4);
    parts.brake = lightsRear(body, 1.25, 2.5, -2.71, 0.4);
    for (const [x, z] of [[1.35, 1.75], [-1.35, 1.75], [1.35, -1.75], [-1.35, -1.75]]) wheels.push(wheel(0.98, 0.95, x, z, z > 0));
  } else if (type === 'derby') {
    // an old station wagon, dented, with a big number on the doors and roof
    const p = paintMat(color ?? 0x8d99ae), dull = mat(color ?? 0x8d99ae, { roughness: 0.8, metalness: 0.1 });
    body.add(rbox(2.0, 0.7, 5.0, 0.12, p, 0, 0.78, 0));
    body.add(rbox(1.85, 0.6, 2.9, 0.14, dull, 0, 1.4, -0.45));
    body.add(rbox(1.87, 0.42, 2.7, 0.12, GLASS, 0, 1.42, -0.42));
    body.add(bx(1.95, 0.3, 0.3, BLACK, 0, 0.6, 2.5)); body.add(bx(1.95, 0.3, 0.3, BLACK, 0, 0.6, -2.5));   // bumpers
    body.add(bx(0.5, 0.06, 0.5, BLACK, 0.5, 1.15, 1.6)); body.add(bx(0.3, 0.06, 0.7, BLACK, -0.4, 1.15, 1.2));   // dents / patches
    const n = String(num ?? Math.floor(Math.random() * 90) + 10);
    sideText(body, n, 1.01, 0.85, 0.1, 1.2, 0.6, '#ffffff', '#111111');
    const roof = textPanel(n, 1.2, 0.9, '#111', '#fff'); roof.rotation.x = -Math.PI / 2; roof.position.set(0, 1.71, -0.45); body.add(roof);
    lightsFront(body, 0.99, 0.85, 2.51, 0.34);
    parts.brake = lightsRear(body, 0.99, 0.85, -2.51, 0.38);
    for (const [x, z] of [[0.92, 1.5], [-0.92, 1.5], [0.92, -1.5], [-0.92, -1.5]]) wheels.push(wheel(0.4, 0.3, x, z, z > 0));
  } else if (type === 'tank') {
    // a tank: wide hull on two tracks, a turret on top that turns, a long gun
    const ol = mat(color ?? 0x4b5320, { roughness: 0.8, metalness: 0.2 }), dark = mat(0x22251c, { roughness: 0.9 });
    for (const s of [1, -1]) body.add(rbox(0.85, 1.0, 7.2, 0.3, dark, s * 1.35, 0.55, 0));          // tracks
    body.add(rbox(2.9, 0.9, 6.8, 0.15, ol, 0, 1.35, 0));                                           // hull
    body.add(bx(2.6, 0.3, 1.4, ol, 0, 1.35, 3.2));                                                  // sloped front
    const turret = new THREE.Group(); turret.position.set(0, 1.8, -0.3); body.add(turret); parts.turret = turret;
    turret.add(rbox(2.3, 0.8, 3.0, 0.25, ol, 0, 0.4, 0));
    turret.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 12), dark).translateY(0.9).translateZ(-0.6));   // hatch
    const barrel = new THREE.Group(); barrel.position.set(0, 0.45, 1.4); turret.add(barrel); parts.barrel = barrel;
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.4, 10), dark); gun.rotation.x = Math.PI / 2; gun.position.z = 2.2; gun.castShadow = true; barrel.add(gun);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 10), dark); tip.rotation.x = Math.PI / 2; tip.position.z = 4.3; barrel.add(tip);
    const star = textPanel('★', 0.8, 0.8, '#ffffff', null); star.position.set(1.16, 0.4, 0); star.rotation.y = Math.PI / 2; turret.add(star);
    const star2 = textPanel('★', 0.8, 0.8, '#ffffff', null); star2.position.set(-1.16, 0.4, 0); star2.rotation.y = -Math.PI / 2; turret.add(star2);
    lightsFront(body, 1.15, 1.5, 3.42, 0.2);
    parts.brake = lightsRear(body, 1.2, 1.4, -3.42, 0.2);
    for (const s of [1, -1]) for (let k = 0; k < 5; k++) wheels.push(wheel(0.42, 0.5, s * 1.35, -2.6 + k * 1.3, false));
  } else if (type === 'jeep') {
    // army jeep: boxy, open top with a roll bar, spare tyre on the back, a star on the hood
    const ol = paintMat(color ?? 0x556b2f), dark = mat(0x2b2d31);
    body.add(rbox(2.1, 0.8, 4.6, 0.1, ol, 0, 1.1, 0));
    body.add(rbox(2.0, 0.35, 1.6, 0.08, ol, 0, 1.6, 1.4));                                          // hood
    body.add(bx(1.9, 0.6, 0.08, GLASS, 0, 1.85, 0.55));                                             // windscreen
    for (const s of [1, -1]) body.add(bx(0.08, 1.0, 0.08, dark, s * 0.9, 2.0, -0.6));
    body.add(bx(1.9, 0.08, 0.08, dark, 0, 2.5, -0.6));                                               // roll bar
    for (const s of [1, -1]) body.add(bx(0.5, 0.15, 1.0, dark, s * 0.45, 1.55, -0.4));               // seats
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), TIRE); spare.rotation.x = Math.PI / 2; spare.position.set(0, 1.3, -2.45); body.add(spare);
    const star = textPanel('★', 0.7, 0.7, '#ffffff', null); star.rotation.x = -Math.PI / 2 + 0.1; star.position.set(0, 1.79, 1.4); body.add(star);
    lightsFront(body, 0.95, 1.25, 2.31, 0.26);
    parts.brake = lightsRear(body, 0.95, 1.15, -2.31, 0.24);
    for (const [x, z] of [[1.0, 1.5], [-1.0, 1.5], [1.0, -1.45], [-1.0, -1.45]]) wheels.push(wheel(0.5, 0.42, x, z, z > 0));
  } else if (type === 'armytruck') {
    // army truck: green cab, canvas-covered bed, six wheels
    const ol = paintMat(color ?? 0x4b5320), canvas = mat(0x6b6b47, { roughness: 1 }), dark = mat(0x2b2d31);
    body.add(rbox(2.5, 0.7, 8.4, 0.12, dark, 0, 1.05, 0));
    body.add(rbox(2.4, 1.9, 2.1, 0.18, ol, 0, 2.15, 3.0));
    body.add(rbox(2.42, 0.75, 1.9, 0.14, GLASS, 0, 2.5, 3.1));
    body.add(bx(2.5, 0.8, 5.6, ol, 0, 1.75, -1.3));
    body.add(rbox(2.45, 2.1, 5.5, 0.6, canvas, 0, 3.05, -1.3));                                      // canvas cover
    const star = textPanel('★', 0.9, 0.9, '#ffffff', null); star.position.set(1.22, 2.2, 3.0); star.rotation.y = Math.PI / 2; body.add(star);
    lightsFront(body, 1.05, 1.6, 4.07, 0.3);
    parts.brake = lightsRear(body, 1.1, 1.3, -4.21, 0.3);
    for (const [x, z] of [[1.08, 3.0], [-1.08, 3.0], [1.05, -1.9], [-1.05, -1.9], [1.05, -3.2], [-1.05, -3.2]]) wheels.push(wheel(0.58, 0.48, x, z, z > 2));
  } else if (type === 'excavator') {
    // tracks, a cab that turns on top, and the arm: boom, stick, bucket (all move: dig.js)
    const y = mat(color ?? 0xf6b40e, { roughness: 0.5, metalness: 0.3 }), dark = mat(0x2b2d31, { roughness: 0.8 });
    for (const s of [1, -1]) { body.add(rbox(0.8, 0.9, 4.4, 0.35, dark, s * 1.25, 0.45, 0)); }
    body.add(bx(1.8, 0.4, 3.2, dark, 0, 0.95, 0));
    const cab = new THREE.Group(); cab.position.set(0, 1.15, 0); body.add(cab); parts.cab = cab;
    cab.add(rbox(2.6, 1.0, 3.2, 0.12, y, 0, 0.5, -0.3));                        // house
    cab.add(rbox(1.1, 1.5, 1.3, 0.12, y, 0.65, 1.75, 0.55));                    // operator's cab
    cab.add(rbox(1.12, 1.0, 1.2, 0.1, GLASS, 0.65, 1.85, 0.6));
    cab.add(rbox(2.6, 0.9, 0.9, 0.15, dark, 0, 0.75, -1.8));                     // counterweight
    const boom = new THREE.Group(); boom.position.set(-0.35, 1.1, 0.9); cab.add(boom); parts.boom = boom;
    boom.add(bx(0.45, 0.5, 4.2, y, 0, 0, 2.0));
    const stick = new THREE.Group(); stick.position.set(0, 0, 4.0); boom.add(stick); parts.stick = stick;
    stick.add(bx(0.35, 0.4, 2.8, y, 0, 0, 1.3));
    const bucket = new THREE.Group(); bucket.position.set(0, 0, 2.7); stick.add(bucket); parts.bucket = bucket;
    bucket.add(bx(1.1, 0.7, 0.12, dark, 0, -0.1, 0.45)); bucket.add(bx(1.1, 0.12, 0.8, dark, 0, -0.45, 0.1));
    for (const s of [1, -1]) bucket.add(bx(0.1, 0.7, 0.8, dark, s * 0.55, -0.1, 0.1));
    const load = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), mat(0x7b5638, { roughness: 1, flatShading: true })); load.scale.set(1, 0.6, 0.9); load.position.set(0, -0.15, 0.15); load.visible = false; bucket.add(load); parts.bucketLoad = load;
    parts.seat = null;
  } else if (type === 'forklift') {
    // forklift: small body, big counterweight at the back, a mast with forks that go up and down
    const y = mat(color ?? 0xf6b40e, { roughness: 0.5 }), dark = mat(0x2b2d31, { roughness: 0.6, metalness: 0.4 });
    body.add(rbox(1.3, 0.8, 2.0, 0.12, y, 0, 0.75, -0.2));
    body.add(rbox(1.3, 0.9, 0.6, 0.15, dark, 0, 0.9, -1.05));                    // counterweight
    body.add(bx(0.55, 0.12, 0.5, dark, 0, 1.2, -0.45));                           // seat
    for (const [sx, sz] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.9], [-0.6, -0.9]]) body.add(bx(0.07, 1.25, 0.07, dark, sx, 1.75, sz));   // overhead guard
    body.add(bx(1.3, 0.06, 1.6, dark, 0, 2.38, -0.15));
    for (const s of [1, -1]) body.add(bx(0.1, 2.6, 0.12, dark, s * 0.45, 1.4, 0.95));   // mast
    const forks = new THREE.Group(); forks.position.set(0, 0.12, 1.05); body.add(forks); parts.forks = forks;
    forks.add(bx(1.0, 0.5, 0.06, dark, 0, 0.25, 0));
    for (const s of [1, -1]) forks.add(bx(0.12, 0.05, 1.1, mat(0x777777, { metalness: 0.7, roughness: 0.3 }), s * 0.3, 0.03, 0.58));
    lightsFront(body, 0.45, 2.3, 0.62, 0.14);
    parts.brake = lightsRear(body, 0.5, 1.1, -1.36, 0.16);
    for (const [x, z, R] of [[0.6, 0.55, 0.3], [-0.6, 0.55, 0.3], [0.58, -0.85, 0.25], [-0.58, -0.85, 0.25]]) wheels.push(wheel(R, 0.25, x, z, z < 0));
    parts.seat = { x: 0, y: 0.75, z: -0.45, pose: 'sit' };
  } else if (type === 'tow') {
    // a wrecker: cab up front, a flatbed with a boom and hook out the back, amber lights on the roof
    const p = paintMat(color ?? 0xf77f00), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 });
    body.add(rbox(2.15, 0.8, 6.6, 0.12, dark, 0, 0.95, 0));                         // chassis
    body.add(rbox(2.1, 1.0, 2.0, 0.18, p, 0, 1.55, 2.2));                         // hood
    body.add(rbox(2.1, 1.3, 1.9, 0.18, p, 0, 2.0, 0.6));                          // cab
    body.add(rbox(2.12, 0.65, 1.7, 0.14, GLASS, 0, 2.2, 0.65));
    body.add(bx(2.2, 0.15, 3.0, dark, 0, 1.45, -1.8));                            // bed
    for (const s of [1, -1]) body.add(bx(0.12, 0.5, 3.0, p, s * 1.05, 1.75, -1.8));
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 3.2), p); boom.position.set(0, 2.6, -2.2); boom.rotation.x = -0.45; body.add(boom);
    body.add(bx(0.06, 1.3, 0.06, dark, 0, 2.6, -3.55));                           // chain
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12, Math.PI * 1.3), CHROME); hook.position.set(0, 1.85, -3.55); body.add(hook);
    parts.bar = lightBar(body, 1.6, 2.72, 0.5, [0xffa000, 0xffa000]);
    sideText(body, 'TOW', 1.06, 1.15, 0.6, 1.0, 0.45, '#111', null);
    lightsFront(body, 1.05, 1.4, 3.21, 0.34);
    parts.brake = lightsRear(body, 1.05, 1.2, -3.31, 0.34);
    for (const [x, z] of [[1.0, 2.2], [-1.0, 2.2], [1.0, -1.7], [-1.0, -1.7]]) wheels.push(wheel(0.5, 0.42, x, z, z > 0));
  } else if (type === 'garbage') {
    // a green garbage truck with a big box and a side arm that grabs the cans
    const p = paintMat(color ?? 0x2d6a4f), white = mat(0xeeeeee), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 });
    body.add(rbox(2.5, 0.7, 8.6, 0.12, dark, 0, 1.0, 0));
    body.add(rbox(2.45, 1.9, 2.1, 0.2, white, 0, 2.2, 3.1));                       // cab
    body.add(rbox(2.47, 0.8, 1.9, 0.15, GLASS, 0, 2.5, 3.2));
    body.add(rbox(2.5, 2.8, 5.6, 0.2, p, 0, 2.75, -1.25));                         // the box
    body.add(rbox(2.4, 2.2, 1.0, 0.25, p, 0, 2.3, -4.3));                          // rear hopper
    sideText(body, '♻ CITY TRASH', 1.27, 3.0, -1.2, 3.6, 0.6, '#ffffff', null);
    const arm = new THREE.Group(); arm.position.set(-1.35, 1.4, 0.9); body.add(arm); parts.arm = arm;
    arm.add(bx(0.18, 0.18, 1.4, dark, -0.3, 0, 0)); arm.add(bx(0.5, 0.9, 0.12, dark, -0.6, 0.4, 0));
    lightsFront(body, 1.1, 1.6, 4.17, 0.32);
    parts.brake = lightsRear(body, 1.15, 1.4, -4.81, 0.3);
    for (const [x, z] of [[1.08, 3.0], [-1.08, 3.0], [1.05, -2.4], [-1.05, -2.4]]) wheels.push(wheel(0.55, 0.5, x, z, z > 0));
  } else if (type === 'mixer') {
    // cement mixer: a turning drum with stripes, a chute out the back
    const p = paintMat(color ?? 0xf1f1f1), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 }), red = mat(0xd62828);
    body.add(rbox(2.4, 0.7, 8.4, 0.12, dark, 0, 1.0, 0));
    body.add(rbox(2.4, 1.9, 2.0, 0.2, red, 0, 2.15, 3.1));
    body.add(rbox(2.42, 0.8, 1.8, 0.15, GLASS, 0, 2.45, 3.2));
    const drum = new THREE.Group(); drum.position.set(0, 2.9, -1.2); drum.rotation.x = -0.25; body.add(drum); parts.drum = drum;
    const stripes = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#d62828' : '#f1f1f1'; g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + 16, 0); g.lineTo(k * 16 + 32, 32); g.lineTo(k * 16 + 16, 32); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; })();
    const dm = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5, metalness: 0.2 });
    const d1 = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.6, 2.6, 18), dm); d1.rotation.x = Math.PI / 2; d1.position.z = -1.3; d1.castShadow = true; drum.add(d1);
    const d2 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.25, 1.8, 18), dm); d2.rotation.x = Math.PI / 2; d2.position.z = 0.9; d2.castShadow = true; drum.add(d2);
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 1.6), dark); chute.position.set(0, 1.9, -4.5); chute.rotation.x = 0.5; body.add(chute);
    parts.chute = { x: 0, y: 1.6, z: -5.2 };
    lightsFront(body, 1.1, 1.6, 4.12, 0.32);
    parts.brake = lightsRear(body, 1.1, 1.3, -4.21, 0.3);
    for (const [x, z] of [[1.05, 3.0], [-1.05, 3.0], [1.05, -2.2], [-1.05, -2.2], [1.05, -3.3], [-1.05, -3.3]]) wheels.push(wheel(0.55, 0.45, x, z, z > 2));
  } else if (type === 'race') {
    // an open-wheel race car: needle nose, wings front and back, the driver's helmet in the cockpit
    const p = paintMat(color ?? 0xe5383b), dark = mat(0x1b1d21, { roughness: 0.5 }), white = mat(0xf4f4f4);
    body.add(rbox(0.7, 0.45, 3.4, 0.15, p, 0, 0.45, 0.6));                         // nose and tub
    body.add(rbox(1.3, 0.55, 1.9, 0.2, p, 0, 0.5, -0.9));                          // sidepods
    body.add(rbox(0.8, 0.7, 1.3, 0.25, p, 0, 0.75, -1.4));                         // engine cover
    body.add(bx(1.9, 0.06, 0.45, dark, 0, 0.22, 2.3));                             // front wing
    body.add(bx(1.5, 0.08, 0.5, dark, 0, 1.15, -2.2));                             // rear wing
    for (const s of [1, -1]) { body.add(bx(0.06, 0.7, 0.55, dark, s * 0.72, 0.85, -2.2)); body.add(bx(0.06, 0.25, 0.5, dark, s * 0.94, 0.3, 2.3)); }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), white); helmet.position.set(0, 0.95, -0.25); body.add(helmet);
    body.add(bx(0.42, 0.1, 0.06, GLASS, 0, 0.98, -0.02));
    sideText(body, '7', 0.66, 0.55, -0.9, 0.5, 0.4, '#fff', null);
    lightsFront(body, 0.2, 0.42, 2.31, 0.12);
    parts.brake = lightsRear(body, 0.2, 0.5, -1.95, 0.16);
    for (const [x, z, R, W] of [[0.92, 1.55, 0.34, 0.32], [-0.92, 1.55, 0.34, 0.32], [0.95, -1.35, 0.4, 0.45], [-0.95, -1.35, 0.4, 0.45]]) wheels.push(wheel(R, W, x, z, z > 0));
  } else if (type === 'icecream') {
    // ice cream truck: pastel box, a big cone on the roof, a serving window
    const p = paintMat(color ?? 0xffffff), pink = mat(0xff8fab), dark = mat(0x2b2d31);
    body.add(rbox(2.3, 0.8, 6.2, 0.12, dark, 0, 0.95, 0));
    body.add(rbox(2.25, 2.4, 6.0, 0.2, p, 0, 2.2, -0.1));
    body.add(bx(2.3, 0.5, 6.05, pink, 0, 1.25, -0.1));                             // pink band
    body.add(rbox(2.27, 0.75, 1.3, 0.15, GLASS, 0, 2.6, 2.3));                    // windshield / side windows
    body.add(bx(0.06, 1.0, 2.2, GLASS, -1.15, 2.5, -0.8));                         // serving window
    body.add(bx(0.4, 0.06, 2.4, pink, -1.32, 3.06, -0.8));                         // awning
    sideText(body, 'ICE CREAM', 1.14, 3.05, -0.9, 3.0, 0.55, '#ff5d8f', null);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 14), mat(0xd9a066)); cone.rotation.x = Math.PI; cone.position.set(0, 4.15, -0.4); body.add(cone);
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), mat(0xffb3c6)); scoop.position.set(0, 4.95, -0.4); body.add(scoop);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xd62828)); cherry.position.set(0, 5.5, -0.4); body.add(cherry);
    lightsFront(body, 1.0, 1.3, 3.11, 0.3);
    parts.brake = lightsRear(body, 1.0, 1.3, -3.11, 0.3);
    for (const [x, z] of [[1.0, 2.0], [-1.0, 2.0], [1.0, -1.9], [-1.0, -1.9]]) wheels.push(wheel(0.46, 0.36, x, z, z > 0));
  }
  for (const w of wheels) root.add(w.pivot);
  parts.head = lastHead;
  mergeStatic(body);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return parts;
}

/** Flames for the monster truck's sides (on clear, so the paint shows through). */
function canvasFlames(color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 80;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 512, 0); grad.addColorStop(0, '#ffe14d'); grad.addColorStop(0.5, '#ff7b00'); grad.addColorStop(1, '#d00000');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(0, 10); g.lineTo(0, 70);
  for (let k = 0; k < 7; k++) { const x = 70 + k * 62; g.quadraticCurveTo(x - 20, 74, x + 26, 46 + (k % 2) * 14); g.quadraticCurveTo(x - 6, 40, x + 30, 10 + (k % 3) * 8); g.quadraticCurveTo(x - 10, 20, x - 30, 10); }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fewer draw calls: merge the body's fixed pieces (direct children only) that share a material. */
function mergeStatic(group) {
  const byMat = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || o.isLineSegments) continue;
    const g = o.geometry;
    if (!g.index || !g.attributes.uv || !g.attributes.normal) continue;
    o.updateMatrix();
    const geo = g.clone().applyMatrix4(o.matrix);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.morphAttributes = {};
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push({ o, geo });
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((l) => l.geo), false);
    if (!merged) continue;
    for (const l of list) group.remove(l.o);
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
}

