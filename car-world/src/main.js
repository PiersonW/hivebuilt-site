// Car World: drive around the city, the suburbs and the countryside, hop out and take a different
// vehicle, fly a helicopter and jump out in a wingsuit.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { SUN as SUN_DIR, uTime, makeSkyDome } from './atmos.js?v=569453b';       // (first: it changes how every material does haze)
import { Gfx } from './gfx.js?v=569453b';
import { enhance, bakeShadows, uSunUp, uFarC } from './surfaces.js?v=569453b';
import { buildCity } from './city.js?v=569453b';
import { groundHeight, nearestRoad, EDGE } from './layout.js?v=569453b';
import { Vehicle, SPECS, collideStatic, collideVehicles, impacts } from './vehicles.js?v=569453b';
import { Helicopter } from './heli.js?v=569453b';
import { Person } from './person.js?v=569453b';
import { Input } from './input.js?v=569453b';
import { Sfx } from './sfx.js?v=569453b';
import { Minimap } from './minimap.js?v=569453b';
import { fromPlaza, plazaHomeUrl, plazaPlayer, plazaParty, familyPartyCode, awayFromFamily, backWithFamily, isFamilyParty, lookModel } from './avatarworld.js?v=569453b';
import { Party } from './party.js?v=569453b';
import { DayNight } from './daynight.js?v=569453b';
import { Weather } from './weather.js?v=569453b';
import { Tornado } from './tornado.js?v=569453b';
import { Bunkers } from './bunkers.js?v=569453b';
import { Homes } from './homes.js?v=569453b';
import { Grass } from './grass.js?v=569453b';
import { Damage } from './damage.js?v=569453b';
import { Effects } from './effects.js?v=569453b';
import { spinBrushes } from './carcare.js?v=569453b';
import { Traffic } from './traffic.js?v=569453b';
import { Chase } from './chase.js?v=569453b';
import { Fires } from './fires.js?v=569453b';
import { Radio } from './radio.js?v=569453b';
import { Digging } from './dig.js?v=569453b';
import { Store } from './store.js?v=569453b';
import { Junkyard } from './junkyard.js?v=569453b';
import { Plane } from './planes.js?v=569453b';
import { Military } from './military.js?v=569453b';
import { onRoad } from './layout.js?v=569453b';
import { Racing } from './race.js?v=569453b';
import { GRID, DRAG, PADS, START } from './track.js?v=569453b';
import { ArenaGames } from './stunts.js?v=569453b';
import { Daily } from './daily.js?v=569453b';
import { A as ARENA, R as ARENA_R, DERBY_PAD, derbySpots, inArena, onFloor } from './arenamap.js?v=569453b';

const IS_XBOX = /Xbox/i.test(navigator.userAgent || '');
const IS_TOUCH = matchMedia('(pointer: coarse)').matches && !IS_XBOX;
const gfxQ = new URLSearchParams(location.search).get('gfx');
const LOW = gfxQ ? gfxQ === 'low' : IS_XBOX || IS_TOUCH || !!window.BOOT?.safe;      // (safe: the last try never got going, see index.html)
const LITE = IS_XBOX && !!window.BOOT?.safe;      // an Xbox that couldn't start last time: no sky photo, no far shadows
const MPH = 0.44704;

// ---------- renderer, sky, light
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);      // (gfx.js picks the sharpness)
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (window.BOOT) BOOT.lost(); else setTimeout(() => location.reload(), 1500); });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 9000);
const gfx = new Gfx(renderer, scene, camera, { low: LOW });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); gfx.resize(); });

const sky = makeSkyDome(scene);
scene.backgroundIntensity = 0.9;
scene.fog = new THREE.FogExp2(0xb4c8de, 0.00026);
// what shiny things reflect: the sky, over a dim ground with a town on the horizon
function reflections() {
  const e = new THREE.Scene(), rt = new THREE.PMREMGenerator(renderer);
  const dome = new THREE.Mesh(sky.dome.geometry, sky.dome.material); dome.renderOrder = 5; dome.frustumCulled = false; e.add(dome);
  const g = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 0.1, 40), new THREE.MeshBasicMaterial({ color: 0x3a3d33, fog: false })); g.position.y = -3; e.add(g);
  for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, h = 3 + 9 * Math.abs(Math.sin(i * 5.3) * Math.cos(i * 1.7)), b = new THREE.Mesh(new THREE.BoxGeometry(7, h, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.16, 0.16).multiplyScalar(0.6 + 0.8 * Math.abs(Math.sin(i * 2.1))), fog: false })); b.position.set(Math.cos(a) * 55, h / 2 - 3, Math.sin(a) * 55); b.rotation.y = -a; e.add(b); }
  const old = scene.environment, t = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  scene.environment = rt.fromScene(e, 0, 0.1, 200).texture; renderer.toneMapping = t; rt.dispose(); if (old) old.dispose();
}
reflections();
// the Snow Game's sky photo (atmos.js turns it so its sun lines up with our sunlight)
if (!LITE) new RGBELoader().load('assets/sky/kloofendal_48d_partly_cloudy_puresky_1k.hdr', (hdr) => {
  hdr.wrapS = THREE.RepeatWrapping; hdr.minFilter = hdr.magFilter = THREE.LinearFilter; hdr.generateMipmaps = false; hdr.needsUpdate = true;
  sky.u.photo.value = hdr; sky.u.hasPhoto.value = 1;
  const { day, dusk, grey } = sky.u, was = [day.value, dusk.value, grey.value]; day.value = 1; dusk.value = grey.value = 0;
  reflections(); [day.value, dusk.value, grey.value] = was;
});
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x6a6458, 0.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
sun.castShadow = !LOW;
sun.shadow.mapSize.set(4096, 4096);
const SHADOW = 80;       // metres each way: sharp shadows; past that, the baked ones (surfaces.js)
Object.assign(sun.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 900 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03;
if (LOW) uFarC.value.set(0, 0, -2, -1); else uFarC.value.set(0, 0, SHADOW * 0.78, SHADOW * 0.98);
scene.add(sun, sun.target);
/** Put the sharp shadows just ahead of the camera (in whole shadow pixels, so edges don't crawl). */
const sunR = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), sunU = SUN_DIR.clone().cross(sunR), sunAt = new THREE.Vector3(), camF = new THREE.Vector3();
let shadowTick = false;
function aimSun(focus) {
  camera.getWorldDirection(camF); camF.y = 0; camF.normalize();
  sunAt.copy(focus).addScaledVector(camF, SHADOW * 0.55);
  const px = SHADOW * 2 / 4096, a = sunAt.dot(sunR), b = sunAt.dot(sunU);
  sunAt.addScaledVector(sunR, Math.round(a / px) * px - a).addScaledVector(sunU, Math.round(b / px) * px - b);
  sun.target.position.copy(sunAt); sun.position.copy(sunAt).addScaledVector(SUN_DIR, 450);
  if (!LOW) { uFarC.value.x = sunAt.x; uFarC.value.y = sunAt.z; }
}

// ---------- the world
const city = buildCity(scene, { low: LOW });
// daily challenges (src/daily.js): the game's modules report what you did through hooks.event
const daily = new Daily();
const dEv = (e, n) => daily.event(e, n);
const vehicles = [];
const add = (type, spot, color) => { const v = new Vehicle(type, scene, { x: spot.x, z: spot.z, heading: spot.facing ?? 0, color }); v.home = { x: spot.x, z: spot.z, heading: spot.facing ?? 0 }; vehicles.push(v); return v; };
const kidsBefore = new Set(scene.children), extras = [];      // (things standing on the ground that aren't in the city group: grass.js must see them)
// the army base: tanks (with a firing range), jeeps, army trucks
const military = new Military(scene, city.armyCell, { flash: (t, d) => flash(t, d), boom: (k) => sfx.crash(k), get fx() { return fx; } });
// the hardware store (forklifts and pallets) and the junkyard (the car crusher)
const store = new Store(scene, { flash: (t, d) => flash(t, d), event: dEv });
const junkyard = new Junkyard(scene, city.junkCell, {
  flash: (t, d) => flash(t, d), event: dEv, crunch: () => { sfx.crash(14); setTimeout(() => sfx.crash(9), 120); },
  bits: (x, y, z) => fx.bits(x, y, z, 0x6b705c, 14), parked: (v) => party.parked(vehicles.indexOf(v), v),
});
extras.push(...scene.children.filter((o) => !kidsBefore.has(o) && !o.userData.mover && !o.isLight));
const L = city.lot.spaces;
[['sports', 0xffc300], ['police'], ['tow'], ['fire'], ['sports', 0xd62828], ['moto', 0x1f1f1f],
  ['suv', 0x2d6a4f], ['van'], ['ambulance'], ['moto', 0xc1121f], ['pickup', 0xf1f1f1], ['suv', 0x22252a]].forEach(([t, c], i) => add(t, L[i], c));
add('police', { x: city.police.x - 6, z: city.police.z, facing: 0 });
add('police', { x: city.police.x + 6, z: city.police.z, facing: 0 });
// the fire trucks wait inside their bays at Fire Station 1
for (const bay of city.fireBays) add('fire', { x: bay.x, z: bay.z + 0.3, facing: 0 });
add('ambulance', { x: city.hospital.x - 4, z: city.hospital.z, facing: 0 });
add('ambulance', { x: city.hospital.x + 4, z: city.hospital.z, facing: 0 });
for (const b of city.school.buses) add('bus', b);
for (const t of city.construction.trucks) add('dump', t);
for (const s of city.truckstop.semis) add('semi', s, s === city.truckstop.semis[0] ? 0x1d4e89 : 0xc1121f);
city.farms.forEach((f, i) => { add('tractor', f.tractor, i % 3 === 2 ? 0xc1121f : undefined); if (i % 2 === 0) add('pickup', f.pickup, [0x8c2f39, 0x5c6b73, 0xb08d57][i % 3]); });
const PARK_COLORS = [0x22252a, 0x8d99ae, 0x7f1d1d, 0x2d6a4f, 0xf4f5f7, 0x3a86ff, 0xe5383b, 0xffbe0b, 0x6c757d, 0x1d3557, 0xfb8500, 0x8338ec];
city.parked.forEach((p, k) => add(p.type, p, PARK_COLORS[(k * 7) % PARK_COLORS.length]));
// new rides from his wishlist: a tow truck and an ice cream truck at Car Care Corner, a cement mixer at the
// construction site, two open-wheel race cars in the Speedway paddock (garbage trucks and another ice cream
// truck are parked at curbs in the suburbs)
add('tow', { x: -242, z: 4, facing: Math.PI / 2 });
add('icecream', { x: -250, z: -10, facing: Math.PI / 2 });
add('mixer', city.construction.mixer);
add('excavator', city.construction.excavator);
for (const s of store.spots.forklifts) add('forklift', s);
military.spots.tanks.forEach((s) => add('tank', s)); military.spots.jeeps.forEach((s) => add('jeep', s)); military.spots.trucks.forEach((s) => add('armytruck', s));
add('race', { x: 606, z: 600, facing: 0 }, 0xe5383b); add('race', { x: 618, z: 600, facing: 0 }, 0x3a86ff);
// the Speedway's race cars, lined up on the pit apron (friends race in these)
const raceCars = [0xe5383b, 0x3a86ff, 0xffbe0b, 0x2ec4b6, 0x8338ec, 0xfb5607, 0x06d6a0, 0xff006e].map((c, k) => add('sports', { x: 772 + k * 19, z: 622.5, facing: Math.PI / 2 }, c));
// the Monster Arena's pits: monster trucks and derby cars
const monsters = [0x1d4ed8, 0x16a34a, 0xdc2626, 0x9333ea, 0xf59e0b, 0x111111].map((c, k) => add('monster', { x: ARENA.x - 64 + (k % 3) * 14 + (k >= 3 ? 86 : 0), z: 700, facing: 0 }, c));
const derbyCars = [0xe76f51, 0x2a9d8f, 0xe9c46a, 0x8d99ae, 0x6d597a, 0x588157].map((c, k) => { const v = new Vehicle('derby', scene, { x: ARENA.x - 62 + (k % 3) * 10 + (k >= 3 ? 90 : 0), z: 640, heading: 0, color: c, num: [7, 13, 21, 42, 69, 88][k] }); vehicles.push(v); return v; });
// another tow truck by the junkyard's gate, ready to haul things to the crusher (added last: friends' games count vehicles in order)
add('tow', { x: (junkyard.area.x0 + junkyard.area.x1) / 2 - 13, z: junkyard.area.z0 + 9, facing: Math.PI });
const helis = [new Helicopter(scene, city.hospital.pad, 0), new Helicopter(scene, city.heliport.pad, 0)];
// planes at the airport
const planes = city.airport.planes.map((s) => new Plane(scene, s.kind, s, s.color));
const helisAndPlanes = [...helis, ...planes];
const planeSound = { spec: { engine: null, max: 1, air: false, beeper: false }, speed: 0, throttle: 0, braking: false, slip: 0 };

// day and night (24-minute days, starting at 8 AM) and rain
const dayNight = new DayNight(scene, renderer, { sun, hemi, sunDir: SUN_DIR, low: LOW, sky });
const weather = new Weather(scene, { low: LOW, roadMats: city.roadMats });
const clockBtn = document.getElementById('clock-btn'), wxBtn = document.getElementById('wx-btn');
clockBtn.addEventListener('click', () => { dayNight.skip(3); clockBtn.textContent = dayNight.label(); });
wxBtn.addEventListener('click', () => cycleWeather());
// the weather button: dry → rain → tornado → EF5 → dry
function cycleWeather() {
  if (tornado.active && tornado.upgrade()) { flash('🌪️ It\'s growing into an EF5!! TORNADO EMERGENCY! Get to a 🛡️ bunker!', 3.5); sfx.crash(8); }
  else if (tornado.active) { tornado.stop(); weather.storm = false; weather.manualRain = false; flash('☀️ The tornado is leaving. All clear soon!', 2.5); }
  else if (weather.raining) { weather.manualRain = false; tornado.start(lastMe, true); }   // (the rain stops for the tornado)
  else { weather.manualRain = true; flash('🌧️ Here comes a rain shower!', 2); }
  wxBtn.textContent = tornado.label() || weather.label();
}

const person = new Person(scene);
person.place(city.lot.start.x, city.lot.start.z, city.lot.start.facing);

const input = new Input();
if (IS_TOUCH) input.enableTouch();
const sfx = new Sfx();
const radio = new Radio(sfx);

// places on the map
const kidsThen = new Set(scene.children); const bunkers = new Bunkers(scene); extras.push(...scene.children.filter((o) => !kidsThen.has(o) && !o.isLight));
const places = [
  ...bunkers.places,
  { x: city.lot.start.x, z: city.lot.start.z, color: '#e5383b', icon: '🚗', label: 'Car Lot' },
  ...(city.plazaDoor ? [{ x: city.plazaDoor.x, z: city.plazaDoor.z, color: '#6d4bd8', icon: '🏠', label: 'Plaza' }] : []),
  { x: city.police.x, z: city.police.z, color: '#1d3557', icon: 'P', label: 'Police' },
  { x: city.fire.x, z: city.fire.z, color: '#c1121f', icon: 'F', label: 'Fire Station' },
  { x: city.hospital.pad.x, z: city.hospital.pad.z, color: '#d62828', icon: 'H', label: 'Hospital' },
  { x: city.school.x, z: city.school.z, color: '#f6b40e', icon: 'S', label: 'School' },
  { x: city.construction.x, z: city.construction.z, color: '#ff7f11', icon: 'C', label: 'Construction' },
  { x: city.truckstop.x, z: city.truckstop.z, color: '#1d4e89', icon: 'T', label: 'Truck Stop' },
  { x: city.heliport.pad.x, z: city.heliport.pad.z, color: '#ff8a1f', icon: 'H', label: 'Heliport' },
  { x: START.x, z: START.z + 30, color: '#111111', icon: '🏁', label: 'Speedway' },
  { x: DRAG.lanes[0] + 7, z: DRAG.start + 100, color: '#ffbe0b', icon: 'D', label: 'Drag Strip' },
  { x: ARENA.x, z: ARENA.z, color: '#ff7b00', icon: '🔥', label: 'Monster Arena' },
  ...city.carcare.places, store.place, junkyard.place, military.place,
  ...city.farms.map((f) => ({ x: f.x, z: f.z, color: '#a8322a', icon: '', label: '' })),
];
const map = new Minimap(places);
// ---- the map pin: a beam of light shines up from it so you can see where to go from far away
const pinBeam = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const fade = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 128); return c; })());
  // (drawn through buildings, so you can always see which way it is)
  const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, map: fade, transparent: true, opacity, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide });
  const H = 420;
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, H, 20, 1, true).translate(0, H / 2, 0), mat(0xffb703, 0.5));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, H, 12, 1, true).translate(0, H / 2, 0), mat(0xfff6c8, 0.9));
  const ring = new THREE.Mesh(new THREE.RingGeometry(4, 5.2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  ring.position.y = 0.25;
  for (const m of [outer, core, ring]) { m.renderOrder = 5; m.frustumCulled = false; g.add(m); }
  return { g, outer, core, ring, t: 0 };
})();
let lastMe = { x: 0, z: 0 };
map.onPin = (p) => {
  if (!p) { pinBeam.g.visible = false; flash('📍 Pin taken away', 1.5); return; }
  pinBeam.g.position.set(p.x, groundHeight(p.x, p.z), p.z); pinBeam.g.visible = true;
  const m = Math.hypot(p.x - lastMe.x, p.z - lastMe.z);
  flash(`📍 Pin dropped ${m > 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'} away. Close the map and follow the light!`, 2.2);
  sfx.beep(880, 0.12);
};
function updatePin(dt, me) {
  if (!map.pin) return;
  const d = Math.hypot(map.pin.x - me.x, map.pin.z - me.z);
  if (d < 14 && !map.open) { map.setPin(null); flash('📍 You made it!', 2.5); sfx.beep(660, 0.12); setTimeout(() => sfx.beep(990, 0.18), 140); return; }
  pinBeam.t += dt;
  const near = Math.min(1, Math.max(0.12, (d - 12) / 80));      // fades out as you get close, so it doesn't block your view
  pinBeam.outer.material.opacity = 0.5 * near; pinBeam.core.material.opacity = 0.9 * near;
  const k = 1 + (pinBeam.t % 1.2) / 1.2 * 0.8; pinBeam.ring.scale.set(k, 1, k); pinBeam.ring.material.opacity = 0.85 * (1 - (k - 1) / 0.8);
  // far away it gets wider, so it's still easy to spot
  const w = Math.max(1, d / 160); pinBeam.outer.scale.set(w, 1, w); pinBeam.core.scale.set(w, 1, w);
}
const racing = new Racing({ scene, sw: city.speedway, hooks: {
  flash: (t, d) => flash(t, d), event: dEv,
  beep: (f, d) => sfx.beep(f, d),
  board: (lines) => city.speedway.board(lines),
} });
const fx = new Effects(scene, { low: LOW });
const tornado = new Tornado(scene, fx, { low: LOW, sirens: bunkers.list.map((b) => b.siren) });
let inBunker = null, twWas = null, rebuildT = 0, wreckTold = false;
const damage = new Damage(scene, city.houses);
// everything gets its real surface, and the whole town's shadows get drawn once
enhance(scene);
const shadows = () => { if (LITE) return; city.trees.baking(true); bakeShadows(renderer, city.group, { low: LOW }); city.trees.baking(false); };
shadows();
const grass = LOW ? null : new Grass(scene, renderer, city.group, { extras });
const homes = new Homes(scene, city.houses, { sfx, low: LOW, flash: (t, d) => flash(t, d) });
/** The tornado swirls and throws whatever's near it (not inside a bunker). */
let heliGrabbed = 0;
function tornadoPush(dt) {
  if (!tornado.pos) return;
  const now = performance.now() / 1000;
  for (const v of all) {
    if (v.remote || v.crushed) continue;
    const p = tornado.pull(v.pos.x, v.pos.z, v.pos.y);
    if (!p || bunkers.at(v.pos.x, v.pos.z)) continue;
    const ef = p.ef, pow = ef === 5 ? 1.9 : 0.75 + ef * 0.1;      // (EF1 0.85 … EF4 1.15, EF5 1.9)
    const m = Math.min(1.5, Math.max(ef === 5 ? 1 : 0.3, 6000 / v.spec.mass));   // (an EF5 throws even the heavy trucks)
    v.wake();
    if (!v.air) {
      // dragged round and in (straight onto the position too, so the tyres' grip can't just cancel it)
      const k2 = p.k * p.k * m * pow;
      v.vx += (p.tx * 40 + p.ix * 14) * k2 * dt; v.vz += (p.tz * 40 + p.iz * 14) * k2 * dt;
      v.pos.x += (p.tx * 9 + p.ix * 4) * k2 * dt; v.pos.z += (p.tz * 9 + p.iz * 4) * k2 * dt;
      v.heading += 1.8 * k2 * dt;
    }
    if (p.core && !v.air && now > (v.twT || 0)) {
      // up it goes, spinning, and flung out the side
      v.twT = now + 3; v.air = true; v.lip = false; v.airT = 0; v.airTop = v.pos.y; v.flipX = 0; v.spun = 0;
      v.vy = ef === 5 ? 20 + Math.random() * 6 : Math.min(14, Math.max(7, (10 + Math.random() * 4) * m * pow));     // (about 10 m up; an EF5 about 25 m)
      v.vx = (p.tx * 14 * m - p.ix * 5) * pow; v.vz = (p.tz * 14 * m - p.iz * 5) * pow;
      v.yaw = (Math.random() < 0.5 ? -1 : 1) * 5;
      v.pos.y += 0.1;
      if (v === P.vehicle) { flash(ef === 5 ? '🌪️ WHOAAAAAAA!!! The EF5 threw you sky high!' : '🌪️ WHOAAAA! The tornado picked you up!', 2.5); sfx.crash(ef === 5 ? 10 : 6); }
    }
  }
  if ((P.mode === 'foot' || P.mode === 'fly') && !bunkers.at(person.pos.x, person.pos.z)) {
    const p = tornado.pull(person.pos.x, person.pos.z, person.pos.y);
    if (p) {
      const sp = P.mode === 'fly' ? 18 : 9;
      person.pos.x += (p.tx * sp + p.ix * 3) * p.k * dt; person.pos.z += (p.tz * sp + p.iz * 3) * p.k * dt;
      if (p.core && P.mode === 'foot') {
        person.startFlying(new THREE.Vector3(person.pos.x, person.pos.y + (p.ef === 5 ? 75 : 38), person.pos.z), Math.random() * Math.PI * 2, p.ef === 5 ? 26 : 18);
        P.mode = 'fly'; P.pullReady = false; P.camYaw = person.flyYaw;
        flash('🌪️ The tornado threw you into the sky! Glide away · E opens the parachute', 3.5);
      }
    }
  }
  // helicopters and planes: spun round and round, thrown about, bounced up and down
  let grabbed = false;
  for (const a of [P.mode === 'heli' ? P.heli : null, P.mode === 'plane' ? P.plane : null]) {
    if (!a || a.landed) continue;
    const p = tornado.pull(a.pos.x, a.pos.z, a.pos.y);
    if (!p) continue;
    const k = Math.min(1, p.k * 1.6) * (p.ef === 5 ? 1.8 : 1);
    a.pos.x += (p.tx * 34 + p.ix * 8) * k * dt; a.pos.z += (p.tz * 34 + p.iz * 8) * k * dt;
    a.pos.y += Math.sin(now * 2.7) * 9 * k * dt + (p.core ? 6 * dt : 0);
    a.heading += (p.core ? 3.2 : 1.6) * k * dt;
    if (a.bank !== undefined) a.bank = Math.sin(now * 4) * 0.35 * k;
    if (p.core) grabbed = true;
  }
  if (grabbed && now > heliGrabbed) { heliGrabbed = now + 6; flash(P.mode === 'heli' ? '🌪️ The tornado has the helicopter! Fly out of it!' : '🌪️ The tornado has the plane! Fly out of it!', 2.5); sfx.crash(4); }
}
// crunch: crashes dent the bodywork (and throw bits about when they're big)
impacts.hooks.push((a, b, hit, oa, ob, cx, cz) => {
  if (hit < 5) return;
  const amt = Math.min(0.3, (hit - 4) * 0.025);
  a.dent(cx, cz, amt); b.dent(cx, cz, amt);
  if (hit > 8 && Math.hypot(cx - camera.position.x, cz - camera.position.z) < 120) fx.bits(cx, (a.pos.y + b.pos.y) / 2 + 0.8, cz, a.paints()[0]?.color.getHex() ?? 0x555555, Math.min(14, Math.round(hit)));
});
impacts.wall.push((v, x, z, hit) => {
  v.dent(x, z, Math.min(0.3, (hit - 4) * 0.025));
  if (hit > 8 && Math.hypot(x - camera.position.x, z - camera.position.z) < 120) fx.bits(x, v.pos.y + 0.8, z, v.paints()[0]?.color.getHex() ?? 0x555555, Math.min(12, Math.round(hit)));
});
// digging: the construction site's piles, the excavator and the dump trucks
const digging = new Digging(scene, fx, { flash: (t, d) => flash(t, d), clunk: () => sfx.crash(4), pour: () => sfx.crash(3) });
for (const p of city.construction.piles) digging.addPile(p.x, p.z, p.amount, p.kind);
// traffic in the city, police chases, house fires
const traffic = new Traffic(scene, { low: LOW });
const chase = new Chase(scene, { flash: (t, d) => flash(t, d), event: dEv, beep: (f, d) => sfx.beep(f, d) });
const fires = new Fires(scene, fx, { flash: (t, d) => flash(t, d), event: dEv, alarm: () => { for (let k = 0; k < 6; k++) setTimeout(() => sfx.beep(k % 2 ? 620 : 880, 0.22), k * 260); } });
const games = new ArenaGames({ scene, arena: city.arena, fx, hooks: {
  flash: (t, d) => flash(t, d), event: dEv,
  beep: (f, d) => sfx.beep(f, d),
  crunch: (k) => sfx.crash(k),
} });
games.party = () => party;
games.onOut = () => { if (party.game?.kind === 'derby') party.report('out', { id: party.id }); };
racing.onFinish = (t) => { if (party.game?.kind === 'race') party.report('fin', { id: party.id, t }); };
racing.onDrag = (r) => { if (party.game?.kind === 'drag') party.report('drag', { id: party.id, ...r }); };
let all = vehicles;          // the shared vehicles and any computer racers / derby cars
let lastAiKey = '';
const party = new Party({ scene, vehicles, helis, hooks: {
  flash: (t) => flash(t, 3.5),
  lookModel: (look) => lookModel(look),
  onGameStart: (g, role, idx) => gameStart(g, role, idx),
  onCaught: () => caught(),
  onKicked: () => { if (P.mode === 'drive') { forceOut(); flash('Your friend got in first!'); } },
  onGame: (g) => partyRace(g),
  score: () => games.score,
  dayClock: (off) => { if (Math.abs(off - dayNight.offset) > 5) dayNight.setOffset(off); },
  hp: () => (P.vehicle && P.vehicle.derby ? P.vehicle.hp : 0),
} });

// ---------- you: on foot, driving, flying the helicopter, or in the wingsuit
const P = { mode: 'foot', vehicle: null, heli: null, camYaw: city.lot.start.facing, camPitch: 0.18, lookYaw: 0, lookT: 0, far: false };
const $ = (id) => document.getElementById(id);
const ui = { tag: $('veh-tag'), prompt: $('prompt'), speedo: $('speedo'), spd: $('spd'), gear: $('gear'), help: $('help'), start: $('start'), home: $('home'), siren: $('t-siren'), act: $('t-act') };
const key = (k, pad, touch) => (input.usedPad && !IS_TOUCH ? pad : IS_TOUCH ? touch : k);
if (fromPlaza()) { ui.home.classList.remove('hidden'); ui.home.href = plazaHomeUrl(); }

let started = false;
// the challenge card on the start screen, and the 📅 button / panel while you play
const dailyCard = $('daily-card'), dailyBtn = $('daily-btn'), dailyPanel = $('daily-panel'), dailyBody = $('daily-body');
function renderDaily() {
  if (dailyCard) daily.render(dailyCard);
  if (dailyBtn) dailyBtn.innerHTML = `📅<span class="lbl"> ${daily.doneCount}/3</span>`;
  if (dailyPanel && !dailyPanel.classList.contains('hidden')) daily.render(dailyBody, true);
}
daily.onChange = renderDaily;
renderDaily();
setInterval(renderDaily, 30000);
if (dailyBtn) dailyBtn.onclick = () => { dailyPanel.classList.toggle('hidden'); renderDaily(); dailyBtn.blur(); };
if ($('daily-close')) $('daily-close').onclick = () => dailyPanel.classList.add('hidden');
function begin() { if (started) return; started = true; ui.start.classList.add('hidden'); sfx.start(); setTimeout(() => daily.remind(), 1500); setTimeout(showcar, 2500); }
// the yellow sports car by the parking lot gets its detailed body once the game is running (?car=simple keeps the old one)
async function showcar() {
  const v = vehicles[0]; if (LOW || v.detailed || new URLSearchParams(location.search).get('car') === 'simple') return;
  try {
    const { dress } = await import('./showcar.js?v=569453b');
    const swap = await dress(v, (g) => { scene.add(g); return renderer.compileAsync(g, camera, scene).finally(() => scene.remove(g)); });
    const go = () => { if (v.remote) { setTimeout(go, 1000); return; } swap(); if (P.mode === 'drive' && P.vehicle === v) person.sitOn(v); };
    go();
  } catch (e) { console.warn('Detailed car: keeping the simple one', e); }
}
$('go').addEventListener('click', begin);
$('go').focus();
function toggleMap() {
  map.toggle();
  if (map.open) $('maphint').textContent = key('Click a spot to drop a 📍 pin (click it again to take it away) · scroll to zoom · drag to move · M to close',
    'Stick moves the cross · A drops a 📍 pin · RT / LT zoom · View or B to close', 'Tap a spot to drop a 📍 pin (tap it again to take it away) · pinch to zoom · drag to move');
}

let flashT = 0;
function flash(msg, t = 1.8) { ui.prompt.textContent = msg; ui.prompt.classList.remove('hidden'); flashT = t; }

/** What's close enough to climb into: a vehicle or a landed helicopter. */
function nearest() {
  let best = null, bd = Infinity;
  for (const v of vehicles) {
    const d = Math.hypot(v.pos.x - person.pos.x, v.pos.z - person.pos.z) - v.spec.length / 2;
    if (d < bd && !v.remote && Math.abs(v.pos.y - person.pos.y) < 2) { bd = d; best = v; }
  }
  if (bd > 2.6) best = null;
  for (const p of planes) {
    if (p.state !== 'parked' || p.remote) continue;
    const d = Math.hypot(p.pos.x - person.pos.x, p.pos.z - person.pos.z) - p.spec.span / 2 + 1;
    if (d < 3 && d < bd) { best = p; bd = d; }
  }
  for (const h of helis) {
    if (!h.landed || h.state === 'auto' || h.remote) continue;
    const d = Math.hypot(h.pos.x - person.pos.x, h.pos.z - person.pos.z);
    if (d < 6.5 && Math.abs(h.pos.y - 1.81 - person.pos.y) < 2 && d - 4 < bd) { best = h; bd = d - 4; }
  }
  return best;
}

function enter(v) {
  if (v instanceof Plane) {
    P.mode = 'plane'; P.plane = v; v.board(); person.show(false); daily.event('plane'); daily.event('vehicle', 'plane');
    sfx.door(); planeSound.spec.engine = v.spec.engine; planeSound.spec.max = v.spec.max; sfx.setEngine(planeSound.spec); sfx.starter(planeSound.spec);
    P.camYaw = v.heading; P.lookYaw = 0;
    flash('✈️ Hold ↑ to roll down the runway. Fast enough and it takes off!', 3.5);
    return;
  }
  if (v instanceof Helicopter) {
    P.mode = 'heli'; P.heli = v; v.board(); person.show(false); daily.event('heli'); daily.event('vehicle', 'heli');
    sfx.door(); P.camYaw = v.heading; P.lookYaw = 0;
    flash('🚁 Space / RT to take off');
    return;
  }
  P.mode = 'drive'; P.vehicle = v; v.driven = true; v.wake();
  daily.event('vehicle', v.type);
  if (v.parts.seat) person.sitOn(v); else person.show(false);
  sfx.door(); sfx.setEngine(v.spec); sfx.starter(v.spec);
  P.camYaw = v.heading; P.lookYaw = 0;
}

function exitVehicle() {
  const v = P.vehicle;
  if (Math.abs(v.speed) > 4) { flash('Slow down to hop out'); return; }
  let spot = v.doorPoint(1);
  const blocked = (p) => vehicles.some((o) => o !== v && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < o.spec.length / 2 + 0.3) || Math.abs(groundHeight(p.x, p.z) - groundHeight(v.pos.x, v.pos.z)) > 1;
  if (blocked(spot)) spot = v.doorPoint(-1);
  if (v.parts.seat) person.unseat();
  person.place(spot.x, spot.z, v.heading + Math.PI / 2);
  person.show(true);
  v.driven = false; v.throttle = 0; v.braking = false; if (v.signal !== 3) v.signal = 0;
  party.parked(vehicles.indexOf(v), v);
  P.vehicle = null; P.mode = 'foot';
  sfx.door(); sfx.horn(false); sfx.hydraulic(false);
  // the camera stays behind the vehicle (looking the way it faces), so you're beside it, not behind it
  P.camYaw = v.heading; P.lookYaw = 0;
}

function leavePlane() {
  const p = P.plane;
  if (p.landed) {
    if (p.speed > 3) { flash('Slow down to get out (↓ brakes)'); return; }
    const d = p.doorPoint(); person.place(d.x, d.z, p.heading + Math.PI / 2); person.show(true);
    p.release(); P.plane = null; P.mode = 'foot'; sfx.door();
    return;
  }
  // jump out: the wingsuit; the plane flies home by itself
  const d = p.pos.clone(); d.y -= 2;
  person.show(true);
  person.startFlying(d, p.heading + 0.3, Math.min(35, p.speed));
  p.release(); P.plane = null; P.mode = 'fly'; P.pullReady = false;
  P.camYaw = person.flyYaw;
  flash('🪂 ↓ dive · ↑ flare · ← → turn · ' + key('E', 'Y', 'IN / OUT') + ' opens the parachute');
}

function leaveHeli() {
  const h = P.heli;
  if (h.landed) {
    const d = h.doorPoint();
    person.place(d.x, d.z, h.heading + Math.PI / 2, d.y);
    person.show(true);
    P.mode = 'foot'; h.state = 'parked'; P.heli = null;
    P.camYaw = h.heading; P.lookYaw = 0;
    sfx.door();
  } else {
    // jump out of the door: glide off in the wingsuit; the helicopter flies itself home
    const d = h.doorPoint(); d.y = h.pos.y - 0.5;
    person.show(true);
    person.startFlying(d, h.heading + 0.4, Math.max(14, h.speed));
    h.release(); P.heli = null; P.mode = 'fly'; P.pullReady = false;
    P.camYaw = person.flyYaw;
    flash('🪂 ↓ dive · ↑ flare · ← → turn · ' + key('E', 'Y', 'IN / OUT') + ' opens the parachute');
  }
}

/** R: back on the nearest road (driving), or down on the street (on foot, e.g. stuck on a roof). */
function reset() {
  if (P.mode === 'plane') { if (P.plane.landed) { P.plane._reset(); P.plane.board(); P.camYaw = P.plane.heading; } return; }
  if (homes.rc) { homes.rcHome(); flash('🏠 Back at the house', 1.5); return; }
  if (P.mode === 'drive' && racing.reset(P.vehicle)) { P.camYaw = P.vehicle.heading; return; }
  if (P.mode === 'drive' && inArena(P.vehicle.pos.x, P.vehicle.pos.z) && onFloor(P.vehicle.pos.x - ARENA.x, P.vehicle.pos.z - ARENA.z, -2)) {
    // stuck in the arena: back on your wheels at the nearest spot round the floor
    const v = P.vehicle, s = derbySpots(10).sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z))[0];
    v.resetTo(s.x, s.z, s.heading); P.camYaw = s.heading; return;
  }
  if (P.mode === 'drive') { const r = nearestRoad(P.vehicle.pos.x, P.vehicle.pos.z, P.vehicle.heading); P.vehicle.resetTo(r.x, r.z, r.heading); P.camYaw = r.heading; }
  else if (P.mode === 'foot') {
    homes._leave(person);
    const r = nearestRoad(person.pos.x, person.pos.z, person.facing);
    // the sidewalk beside the road
    const lx = Math.cos(r.heading), lz = -Math.sin(r.heading);
    let x = r.x - lx * 6, z = r.z - lz * 6;
    if (groundHeight(x, z) === 0 && Math.abs(x) < 580 && Math.abs(z) < 580) { x = r.x; z = r.z; }
    person.place(x, z, r.heading); P.camYaw = r.heading;
  }
}

// ---------- games with friends
/** Out of whatever you're in, straight away (games start, getting caught). */
function forceOut() {
  if (P.mode === 'drive') { const v = P.vehicle; v.vx = v.vz = 0; v.speed = 0; exitVehicle(); }
  else if (P.mode === 'heli') { P.heli.release(); P.heli = null; P.mode = 'foot'; person.show(true); }
  else if (P.mode === 'plane') { const p = P.plane; p.release(); P.plane = null; P.mode = 'foot'; const d = p.doorPoint(); person.place(d.x, d.z, 0); person.show(true); }
  else if (P.mode === 'fly') { person.mode = 'walk'; person.chute = false; person.setPose('walk'); P.mode = 'foot'; }
}
function gameStart(g, role, idx) {
  const order = party.players.findIndex((p) => p.id === party.id);
  if (g.kind === 'race' || g.kind === 'drag' || g.kind === 'derby' || g.kind === 'stunts') { racing.end(true); games.end(true); partyRace(g); return; }
  forceOut();
  if (g.kind === 'cops' && role === 'cop') {
    // into a police car at the station
    const cars = vehicles.filter((v) => v.type === 'police' && !v.remote);
    const car = cars[idx % cars.length];
    car.resetTo(city.police.x - 9 + (idx % 4) * 6, city.police.z + 4, 0); car.wake();
    enter(car); car.siren = 2;
  } else {
    const L = city.lot.start;
    person.place(L.x + (order - 3) * 2.5, L.z, L.facing);
    P.camYaw = L.facing;
  }
}
/** Party races: put me on the grid / in my drag lane, and keep the countdown in step with the host's. */
let myHeat = null, myRace = null;
function partyRace(g) {
  if (!g || g.none || g.over) { if (racing.run?.party) racing.end(true); if (games.derby?.party) games.end(true); return; }
  const order = Math.max(0, party.players.findIndex((p) => p.id === party.id));
  const car = raceCars[order % raceCars.length];
  if (g.kind === 'race') {
    if (myRace === g.gid) { if (racing.run?.gid === g.gid) racing.syncCountdown(g.hold || 0); return; }
    myRace = g.gid;
    forceOut(); car.wake(); enter(car);
    racing.startCircuit(car, { party: true, slot: order % GRID.length, others: () => [...party.remotes.values()].filter((r) => r.cur && typeof r.cur.rp === 'number').map((r) => ({ prog: r.cur.rp, fin: party.game?.fin?.[r.id] ?? null })) });
    racing.run.gid = g.gid;
    racing.syncCountdown(g.hold || 0);
    P.camYaw = car.heading;
  } else if (g.kind === 'derby' || g.kind === 'stunts') {
    if (myRace === g.gid) { if (g.kind === 'derby' && games.derby) games.syncCountdown(g.hold || 0); return; }
    myRace = g.gid;
    forceOut();
    const n = party.players.length;
    if (g.kind === 'derby') {
      const c = derbyCars[order % derbyCars.length]; c.wake(); enter(c);
      games.startDerby(c, { party: true, slot: order, n, goIn: g.hold || 0 });
      P.camYaw = c.heading;
    } else {
      const c = monsters[order % monsters.length], s = derbySpots(Math.max(2, n))[order % Math.max(2, n)];
      c.wake(); enter(c); c.resetTo(s.x, s.z, s.heading); P.camYaw = s.heading;
      games.score = 0; games.bestAir = 0; games.resetJunk();
    }
  } else if (g.kind === 'drag') {
    const heat = g.heats[g.heat], key = g.gid + ':' + g.heat;
    if (!heat) return;
    const lane = heat.indexOf(party.id);
    if (myHeat === key) { if (lane >= 0 && racing.run?.kind === 'drag') racing.syncGreen(g.hold || 0); return; }
    myHeat = key;
    if (lane >= 0) {
      forceOut(); car.wake(); enter(car);
      racing.startDrag(car, { party: true, lane, greenIn: g.hold || 0, vsAI: !heat[1 - lane] });
      P.camYaw = 0;
    } else {
      // not racing this time: watch from the grandstand
      racing.end(true); forceOut();
      person.place(DRAG.x1 + 4, DRAG.start + 60 + order * 3, -Math.PI / 2); P.camYaw = Math.PI * 0.75;
    }
  }
}
function caught() {
  forceOut();
  person.place(city.police.x + (Math.random() - 0.5) * 10, city.police.z - 3, Math.PI);
  P.camYaw = Math.PI;
}

// ---------- the party screen
const partyEl = $('party'), partyBody = $('party-body'), partyMsg = $('party-msg');
let myName = '';
try { myName = localStorage.getItem('carworld:name') || ''; } catch {}
let myLook = null;
const familyCode = plazaParty();
let friendsForm = false;   // in your family party, but looking at the start/join form for a friends party
plazaPlayer().then((p) => {
  if (!p) return;
  if (p.name && !myName) myName = p.name;
  myLook = p.look || null;
  if (party.active) party.net.update({ look: myLook });
  if (p.model) person.useModel(p.model);     // walk around as your plaza character
}).catch(() => {}).then(() => { if (familyCode) joinFamilyParty(familyCode); });
// Walked in from the family plaza: you're in your family's party straight away (no code to type).
async function joinFamilyParty(code, back = false) {
  if (party.active) return;
  try {
    backWithFamily();
    if (back) flash('🏡 Back in your family party', 3);
    await party.join(code, myName || 'Player', myLook);
    await new Promise((r) => setTimeout(r, 700));
    const others = party.players.filter((p) => p.id !== party.id).map((p) => p.name);
    if (others.length) flash(`🏡 Driving with your family: ${others.join(', ')}`, 4);
  } catch (e) { console.warn('Family party: could not connect', e); }
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function partyOpen() { return !partyEl.classList.contains('hidden'); }
function openParty() { partyMsg.textContent = ''; renderParty(); partyEl.classList.remove('hidden'); setTimeout(() => partyEl.querySelector('button, input')?.focus(), 30); }
function closeParty() { friendsForm = false; partyEl.classList.add('hidden'); document.activeElement?.blur?.(); }
function renderParty() {
  const fam = familyPartyCode();
  if (!party.active || friendsForm) {
    const inFamily = party.active && isFamilyParty(party.code);
    partyBody.innerHTML = `${fam ? '<div>Playing with friends this time? You get a party code to share. When you leave that party, you go back to your family party.</div>' : ''}
      <label for="p-name">Your name</label><input id="p-name" maxlength="14" autocomplete="off" value="${esc(myName)}" placeholder="Your name">
      <button id="p-create" class="primary">Start a party</button>
      <div class="or">or join a friend's party</div>
      <label for="p-code">Party code</label><input id="p-code" maxlength="4" autocomplete="off" placeholder="ABCD">
      <button id="p-join">Join</button>${fam && !inFamily ? '<button id="p-family">🏡 Back to my family party</button>' : ''}${inFamily ? '<button id="p-back">Back</button>' : '<button id="p-close">Close</button>'}`;
  } else {
    const host = party.isHost, g = party.game;
    partyBody.innerHTML = `${isFamilyParty(party.code) ? '<div>🏡 Your family party: everyone in your family joins it when they open Car World. This device remembers it.</div>' : `<div>Party code (tell your friends):</div><div class="room-code">${party.code.split('').map((c) => `<span>${c}</span>`).join('')}</div>`}
      <div class="plist">${party.players.map((p, i) => `<div><span class="dot" style="background:${party.colorOf(p.id)}"></span>${i === 0 ? '⭐ ' : ''}${esc(p.name)}${p.id === party.id ? ' (you)' : ''}</div>`).join('')}</div>
      ${host ? `<button id="p-tag" class="game">🏷️ Play Tag</button><button id="p-cops" class="game">🚓 Play Cops &amp; Robbers</button><button id="p-race" class="game">🏁 Race (3 laps)</button><button id="p-drag" class="game">🚦 Drag race</button><button id="p-derby" class="game">💥 Demolition derby</button><button id="p-stunts" class="game">🔥 Monster truck stunts</button>${g ? '<button id="p-free">🚗 Stop the game (free drive)</button>' : ''}`
        : `<div class="or">${g ? 'Game on!' : `Waiting for ${esc(party.players[0]?.name || 'the host')} to pick a game…`}</div>`}
      ${isFamilyParty(party.code) ? '<button id="p-friends">👥 Play with friends instead</button>' : ''}<button id="p-leave">${isFamilyParty(party.code) ? 'Leave family party' : 'Leave party'}</button><button id="p-close">Close</button>`;
  }
  const on = (id, f) => { const el = partyBody.querySelector('#' + id); if (el) el.onclick = f; };
  const nameNow = () => { const n = (partyBody.querySelector('#p-name')?.value || '').trim().slice(0, 14) || 'Player'; myName = n; try { localStorage.setItem('carworld:name', n); } catch {} return n; };
  const busy = async (f) => { partyMsg.textContent = 'Connecting…'; try { await f(); partyMsg.textContent = ''; renderParty(); partyEl.querySelector('button')?.focus(); } catch (e) { partyMsg.textContent = e.message || 'Could not connect'; } };
  // a friends party replaces the family one (one party at a time)
  const switchTo = async (f) => { if (party.active) { if (isFamilyParty(party.code)) awayFromFamily(); await party.leave(); } friendsForm = false; await f(); };
  on('p-create', () => busy(() => switchTo(() => party.create(nameNow(), myLook))));
  on('p-join', () => { const c = (partyBody.querySelector('#p-code').value || '').trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { partyMsg.textContent = 'The code is 4 letters'; return; } busy(() => switchTo(() => party.join(c, nameNow(), myLook))); });
  on('p-family', () => busy(() => switchTo(async () => { backWithFamily(); await party.join(fam, myName || 'Player', myLook); })));
  on('p-friends', () => { friendsForm = true; renderParty(); partyEl.querySelector('button, input')?.focus(); });
  on('p-back', () => { friendsForm = false; renderParty(); partyEl.querySelector('button')?.focus(); });
  on('p-tag', () => { party.startGame('tag'); closeParty(); });
  on('p-cops', () => { if (party.players.length < 2) { partyMsg.textContent = 'You need at least 2 players'; return; } party.startGame('cops'); closeParty(); });
  on('p-race', () => { party.startGame('race'); closeParty(); });
  on('p-drag', () => { party.startGame('drag'); closeParty(); });
  on('p-derby', () => { if (party.players.length < 2) { partyMsg.textContent = 'You need at least 2 players (or try the DERBY pad on your own)'; return; } party.startGame('derby'); closeParty(); });
  on('p-stunts', () => { party.startGame('stunts'); closeParty(); });
  on('p-free', () => { party.startGame(null); racing.end(true); games.end(true); renderParty(); });
  on('p-leave', () => {
    const wasFamily = isFamilyParty(party.code);
    if (wasFamily) awayFromFamily();
    busy(async () => {
      await party.leave();
      // a friends party is a one-off: leaving it puts you back with your family
      if (!wasFamily && fam) { await joinFamilyParty(fam, true); }
    });
  });
  on('p-close', closeParty);
}
party.planes = planes;
party.onChange = () => { if (partyOpen() && document.activeElement?.tagName !== 'INPUT') { const f = document.activeElement?.id; renderParty(); if (f) partyBody.querySelector('#' + f)?.focus(); } };
$('party-btn').addEventListener('click', () => { begin(); openParty(); });
$('go-friends').addEventListener('click', () => { begin(); openParty(); });
function partyNav(s) {
  const els = [...partyEl.querySelectorAll('button, input')];
  const i = els.indexOf(document.activeElement);
  if (s.navDown) els[(i + 1) % els.length]?.focus();
  if (s.navUp) els[(i - 1 + els.length) % els.length]?.focus();
  if (s.ok && document.activeElement?.tagName === 'BUTTON') document.activeElement.click();
  if (s.back || s.party) closeParty();
}

/** What friends see of me. */
function snapshot() {
  const m = P.mode;
  const me = { m, v: P.vehicle ? vehicles.indexOf(P.vehicle) : -1, h: P.heli ? helis.indexOf(P.heli) : -1 };
  if (m === 'drive') { const v = P.vehicle; Object.assign(me, { x: v.pos.x, y: v.pos.y, z: v.pos.z, hd: v.heading, sp: v.speed, si: v.siren, a: v.action ? 1 : 0, br: v.braking ? 1 : 0, rl: v.type === 'moto' ? +v.roll.toFixed(2) : undefined, th: v.trailer ? +v.trailer.heading.toFixed(3) : undefined }); }
  else if (m === 'plane') { const p = P.plane; Object.assign(me, { pl: planes.indexOf(p), x: p.pos.x, y: p.pos.y, z: p.pos.z, hd: p.heading, sp: p.speed, pt: +p.pitch.toFixed(3), b: +p.bank.toFixed(3), ld: p.landed ? 1 : 0 }); }
  else if (m === 'heli') { const h = P.heli; Object.assign(me, { x: h.pos.x, y: h.pos.y, z: h.pos.z, hd: h.heading, sp: h.speed, rpm: +h.rpm.toFixed(2), ld: h.landed ? 1 : 0, b: +h.bank.toFixed(2) }); }
  else if (m === 'fly') Object.assign(me, { x: person.pos.x, y: person.pos.y, z: person.pos.z, hd: person.flyYaw, sp: Math.hypot(person.vel.x, person.vel.z), ch: person.chute ? 1 : 0, g: +person.flyGamma.toFixed(2), b: +person.flyBank.toFixed(2) });
  else Object.assign(me, { x: person.pos.x, y: person.pos.y, z: person.pos.z, hd: person.facing, sp: person.speed });
  for (const k of ['x', 'y', 'z']) me[k] = +me[k].toFixed(2);
  me.hd = +me.hd.toFixed(3); me.sp = +(me.sp || 0).toFixed(2);
  if (racing.progress != null) me.rp = +racing.progress.toFixed(1);
  if (party.isHost) me.dn = Math.round(dayNight.offset);        // (everyone follows the host's time of day)
  if (P.vehicle && P.vehicle.derby) me.hp = Math.round(P.vehicle.hp);
  if (P.vehicle && P.vehicle.paintHex !== undefined) me.pc = P.vehicle.paintHex;
  if (P.vehicle && P.vehicle.boosting) me.bs = 1;
  if (P.vehicle && P.vehicle.signal) me.sg = P.vehicle.signal;
  if (P.vehicle && P.vehicle.towing) { me.tw = vehicles.indexOf(P.vehicle.towing); me.tr = P.vehicle.towing.towRear ? 1 : 0; }      // (friends see your paint job)
  if (party.game?.kind === 'stunts') me.fs = games.score;
  return me;
}

// ---------- loop
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
camera.position.set(person.pos.x, 3, person.pos.z + 6);
let hornOn = false, actMoving = false, clockT = 0, lastHornT = 0;
let fps = 60;

// ---------- the tow truck's hook, the garbage truck's cans, the cement mixer
function towHook(v) {
  if (v.towing) {
    const t = v.towing; v.towing = null; t.towedBy = null; t.vx = t.vz = 0; t.speed = 0; t.asleep = true;
    if (!t.traffic) party.parked(vehicles.indexOf(t), t);
    flash(`🪝 Let go of the ${t.spec.name}`, 1.5); return;
  }
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading), hx = v.pos.x - fx * (v.spec.length / 2 + 0.5), hz = v.pos.z - fz * (v.spec.length / 2 + 0.5);
  let best = null, bd = 4.5, rear = false;
  for (const o of all) {       // (parked ones, and cars out on the road too)
    if (o === v || o.driven || o.remote || o.towedBy || o.ai && !o.traffic || o.type === 'semi' || o.spec.mass > 9000) continue;
    const ox = Math.sin(o.heading), oz = Math.cos(o.heading), L = o.spec.length / 2;
    const dF = Math.hypot(o.pos.x + ox * L - hx, o.pos.z + oz * L - hz), dB = Math.hypot(o.pos.x - ox * L - hx, o.pos.z - oz * L - hz);
    if (Math.min(dF, dB) < bd) { bd = Math.min(dF, dB); best = o; rear = dB < dF; }
  }
  if (!best) { flash('🪝 Back up close to a car, then press F', 2); return; }
  if (best.traffic) traffic.hooked(best);
  v.towing = best; best.towedBy = v; best.towRear = rear; best.wake();
  sfx.hydraulic(true); setTimeout(() => sfx.hydraulic(false), 500);
  flash(`🪝 Hooked the ${best.spec.name}! F lets it go`, 2);
}
/** Your turn signals: on with a press, off by themselves once you've made the turn. */
function turnSignals(dt, v, s) {
  if (s.stickSteer !== undefined && P.mode === 'drive') s.steer = s.stickSteer;
  if (s.sigL) v.setSignal(1); if (s.sigR) v.setSignal(2); if (s.hazard) v.setSignal(3);
  if (v.signal === 1 || v.signal === 2) {
    v.sigTurn = Math.max(0, v.sigTurn + v.yaw * dt * (v.signal === 1 ? 1 : -1));
    if (v.sigTurn > 0.9 && Math.abs(v.steer) < 0.08) v.signal = 0;
  }
  if (v.sigLit !== sigWas) { sigWas = v.sigLit; sfx.tick(sigWas); }
}
let sigWas = false;
let cansGot = 0;
function grabCan(v) {
  const C = city.cans; if (!C || v.action) return;
  const can = C.list.find((c) => !c.gone && Math.hypot(c.x - v.pos.x, c.z - v.pos.z) < 5.5);
  if (!can) { flash('🗑️ Stop right beside a green trash can', 2); return; }
  v.action = true; sfx.hydraulic(true);
  setTimeout(() => {
    can.gone = 120; const k = C.list.indexOf(can), m4 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of C.meshes) { im.setMatrixAt(k, m4); im.instanceMatrix.needsUpdate = true; }
    cansGot++; flash(`🗑️ Got it! ${cansGot} can${cansGot === 1 ? '' : 's'} picked up`, 1.8);
    fx.bits(can.x, 2.5, can.z, 0x6b705c, 6);
  }, 600);
  setTimeout(() => { v.action = false; sfx.hydraulic(false); }, 1300);
}
function cansBack(dt) {
  const C = city.cans; if (!C) return;
  C.list.forEach((c, k) => {
    if (!c.gone) return;
    c.gone -= dt;
    if (c.gone <= 0) { c.gone = 0; const m4 = new THREE.Matrix4().makeTranslation(c.x, 0.15, c.z); for (const im of C.meshes) { im.setMatrixAt(k, m4); im.instanceMatrix.needsUpdate = true; } }
  });
}

// ---------- Car Care Corner: gas, the car wash, the paint shop; mud from the dirt
const CC = city.carcare, PUMPS = [...CC.pumps, ...city.truckstop.pumps];
let fillMsgT = 0, washFlash = false, gasWarn = 1, padLock = false;
function carCare(dt, v) {
  const W = CC.wash;
  let busy = false;
  if (v) {
    // mud: the arena floor and the fields
    const offRoad = Math.abs(v.pos.x) > 580 || Math.abs(v.pos.z) > 580 ? !onRoad(v.pos.x, v.pos.z) : false;
    if ((offRoad || inArena(v.pos.x, v.pos.z)) && Math.abs(v.speed) > 2 && v.dirt < 1) { v.dirt = Math.min(1, v.dirt + dt * Math.min(1, Math.abs(v.speed) / 12) * 0.05); if (Math.abs(v.dirt - (v.shownDirt || 0)) > 0.03) { v.shownDirt = v.dirt; v.showDirt(); } }
    // gas: stop next to a pump
    const pump = Math.abs(v.speed) < 1 && PUMPS.find((p) => Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 4.5);
    if (pump && v.fuel < 1) {
      v.fuel = Math.min(1, v.fuel + dt * 0.3);
      fillMsgT -= dt; if (fillMsgT <= 0) { fillMsgT = 0.4; flash(v.fuel >= 1 ? '⛽ Full tank!' : `⛽ Filling up… ${Math.round(v.fuel * 100)}%`, v.fuel >= 1 ? 2 : 0.6); }
    }
    if (v.fuel < 0.15 && gasWarn >= 0.15) flash('⛽ Low on gas! Find a gas station (⛽ on the map)', 3.5);
    if (v.fuel <= 0 && gasWarn > 0) flash('⛽ Out of gas! You can only crawl now. Find a gas station', 4);
    gasWarn = v.fuel;
    // the car wash
    if (v.pos.x > W.x0 && v.pos.x < W.x1 && v.pos.z > W.z0 && v.pos.z < W.z1) {
      busy = true;
      if (v.dirt > 0) { v.dirt = Math.max(0, v.dirt - dt * 0.5); v.showDirt(); v.shownDirt = v.dirt; }
      washFlash = true;
      if (Math.random() < dt * 30) fx.bubbles(v.pos.x, W.y + 1 + v.spec.length * 0.1, v.pos.z);
      if (Math.random() < dt * 30) { const s = Math.random() < 0.5 ? 1 : -1; fx.water(v.pos.x + (Math.random() - 0.5) * 3, W.y + 4.4, s * 3.6, 0, -2, -s * 3); }
    } else if (washFlash) { washFlash = false; flash('✨ Squeaky clean!', 2); daily.event('wash'); }
    // the paint shop
    const onPad = Math.hypot(v.pos.x - CC.pad.x, v.pos.z - CC.pad.z) < CC.pad.r;
    if (!onPad) padLock = false;
    else if (!padLock && !paintOpen() && Math.abs(v.speed) < 0.6) openPaint(v);
  }
  spinBrushes(CC, dt, busy);
}
const PAINTS = [0xe5383b, 0xfb5607, 0xffbe0b, 0x8ac926, 0x2ec4b6, 0x3a86ff, 0x1d3557, 0x8338ec, 0xff006e, 0xf4f4f4, 0x6c757d, 0x111111];
const paintEl = $('paint'), swEl = $('paint-swatches');
function paintOpen() { return !paintEl.classList.contains('hidden'); }
function openPaint(v) {
  swEl.innerHTML = [...PAINTS, ...daily.paints().map((p) => p.hex)].map((c) => `<button data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="colour"></button>`).join('');
  swEl.querySelectorAll('button').forEach((b) => { b.onclick = () => { const c = +b.dataset.c; v.setPaint(c); v.repair(); sfx.hydraulic(true); setTimeout(() => sfx.hydraulic(false), 400); for (let k = 0; k < 40; k++) setTimeout(() => fx.smoke(v.pos.x + (Math.random() - 0.5) * 3, v.pos.y + 1, v.pos.z + (Math.random() - 0.5) * 3, false, 0.6), k * 15); flash('🎨 Looking sharp!', 1.5); daily.event('paint'); }; });
  $('paint-fix').onclick = () => { v.repair(); flash('🔧 Good as new!', 1.5); };
  $('paint-done').onclick = closePaint;
  paintEl.classList.remove('hidden');
  setTimeout(() => swEl.querySelector('button')?.focus(), 30);
}
function closePaint() { paintEl.classList.add('hidden'); padLock = true; document.activeElement?.blur?.(); }
let lastSteer = 0;
function paintNav(s) {
  const els = [...paintEl.querySelectorAll('button')];
  let i = els.indexOf(document.activeElement); if (i < 0) i = 0;
  const st = s.steer || 0, tapL = st > 0.5 && lastSteer <= 0.5, tapR = st < -0.5 && lastSteer >= -0.5; lastSteer = st;
  const n = swEl.querySelectorAll('button').length;
  if (tapR) i = Math.min(els.length - 1, i + 1);
  if (tapL) i = Math.max(0, i - 1);
  if (s.navDown) i = i < n - 6 ? i + 6 : i < n ? n : Math.min(els.length - 1, i + 1);
  if (s.navUp) i = i >= n ? (i === n ? n - 6 : i - 1) : Math.max(0, i - 6);
  if (tapL || tapR || s.navUp || s.navDown) els[i]?.focus();
  if (s.ok && document.activeElement?.tagName === 'BUTTON') document.activeElement.click();
  if (s.back) closePaint();
}

/** No walking through cars, trucks, helicopters or planes: push the person back out of them. */
const _circ = [];
function bumpPerson() {
  const p = person.pos, R = 0.35;
  const out = (cx, cz, r, top) => {
    if (p.y > top) return;                       // (standing on top of it)
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), m = r + R;
    if (d < m) { const k = d > 1e-4 ? (m - d) / d : 0; p.x += dx * k; p.z += dz * k; if (d <= 1e-4) p.x += m; }
  };
  for (const v of all) {
    if (Math.abs(v.pos.x - p.x) > 16 || Math.abs(v.pos.z - p.z) > 16) continue;
    const top = v.pos.y + (v.type === 'moto' ? 1.0 : v.spec.length > 7 ? 3.4 : 1.8);
    for (const c of v.circles(_circ)) out(c.x, c.z, c.r, top);
  }
  for (const h of helis) if (Math.abs(h.pos.x - p.x) < 12 && Math.abs(h.pos.z - p.z) < 12) { out(h.pos.x, h.pos.z, 1.8, h.pos.y + 1); const fx = Math.sin(h.heading), fz = Math.cos(h.heading); out(h.pos.x - fx * 4, h.pos.z - fz * 4, 0.6, h.pos.y + 1); }
  for (const q of planes) if (Math.abs(q.pos.x - p.x) < 16 && Math.abs(q.pos.z - p.z) < 16) { const fx = Math.sin(q.heading), fz = Math.cos(q.heading); for (let k = -2; k <= 2; k++) out(q.pos.x + fx * k * q.spec.len * 0.2, q.pos.z + fz * k * q.spec.len * 0.2, q.kind === 'jet' ? 1.1 : 0.8, q.pos.y + 3); }
  person.group.position.x = p.x; person.group.position.z = p.z;
}

// the Plaza door at the car lot: walk through it to go back to the family plaza
let leaving = false;
function goToPlaza() {
  if (leaving) return;
  leaving = true;
  const f = document.createElement('div');
  f.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:9999';
  document.body.appendChild(f); requestAnimationFrame(() => { f.style.opacity = '1'; });
  if (party.active) party.leave();
  setTimeout(() => { location.href = plazaHomeUrl(); }, 500);
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  daily.update(dt);
  if (started && P.mode === 'drive' && P.vehicle) { const sp = Math.abs(P.vehicle.speed); if (sp > 0.5) daily.event('dist', sp * dt); }
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const s = input.poll();
  if (!started && s.any && !partyOpen()) begin();
  if (paintOpen()) { paintNav(s); for (const k of ['use', 'siren', 'action', 'reset', 'camera', 'map', 'horn', 'party', 'time', 'weather', 'sigL', 'sigR', 'hazard']) s[k] = false; s.throttle = s.brake = s.steer = s.moveX = s.moveY = 0; s.handbrake = true; }
  else if (partyOpen()) { partyNav(s); for (const k of ['use', 'siren', 'action', 'reset', 'camera', 'map', 'horn', 'party', 'time', 'weather', 'sigL', 'sigR', 'hazard']) s[k] = false; s.throttle = s.brake = s.steer = s.moveX = s.moveY = s.climb = s.sink = 0; s.handbrake = false; }
  else if (s.party && started) openParty();
  // games: the cops (or whoever is IT) wait while the others get a head start
  const G = party.game;
  if (G && !G.over && (G.hold || 0) > 0 && (G.kind === 'cops' ? G.roles[party.id] === 'cop' : G.it === party.id)) { s.throttle = s.climb = 0; s.moveX = s.moveY = 0; s.use = false; }
  if (racing.hold || games.hold || (G && G.kind === 'stunts' && (G.hold || 0) > 0)) { s.throttle = 0; s.use = false; }
  if (P.vehicle && P.vehicle.dead) { s.throttle = s.brake = s.steer = 0; }
  let v = P.vehicle;

  if (started) {
    if (s.map || (map.open && s.back)) toggleMap();
    // the big map is open: the Xbox stick moves its cross; you stop (flying keeps going)
    if (map.open) {
      if (input.usedPad && !IS_TOUCH) map.pad(s, dt);
      if (P.mode === 'drive' || P.mode === 'foot') { s.throttle = s.steer = s.moveX = s.moveY = 0; s.brake = 0; s.handbrake = true; s.boost = false; }
      s.use = s.action = s.siren = false;
    }
    // Space boosts: the booster comes with full gas
    if (P.mode === 'drive' && s.boost) s.throttle = 1;
    if (s.use) {
      if (P.mode === 'drive') exitVehicle();
      else if (P.mode === 'heli') leaveHeli();
      else if (P.mode === 'plane') leavePlane();
      else if (P.mode === 'foot') { if (homes.near) { homes.use(person); s.use = false; } else if (!homes.inside && !homes.rc && !homes.hold) { const n = nearest(); if (n) enter(n); } }
    }
    if (v && s.siren && v.spec.siren === 'lights') { v.siren = v.siren ? 0 : 1; sfx.click(); }      // (the school bus: flashing lights, no siren)
    else if (v && s.siren && !v.spec.siren) v.setSignal(3);      // (no siren: the hazard lights)
    else if (v && s.siren && v.spec.siren) { v.siren = [2, 0, 3, 1][v.siren]; sfx.click(); }
    if (v && s.action && v.type === 'monster') v.hop();
    else if (v && s.action && v.type === 'tow') towHook(v);
    else if (v && s.action && v.type === 'excavator') digging.action(v, all);
    else if (v && s.action && v.type === 'tank') military.fire(v);
    else if (v && s.action && v.type === 'garbage') grabCan(v);
    else if (v && s.action && v.type === 'icecream') { v.action = !v.action; radio.iceCream(v.action); flash(v.action ? '🍦 Ding-a-ling! Ice cream!' : '🍦 Music off', 1.5); }
    else if (v && s.action && v.spec.action) { v.action = !v.action; }
    if (v) turnSignals(dt, v, s);
    if (s.reset) reset();
    if (s.camera) P.far = !P.far;
    if (s.time) { dayNight.skip(3); flash(dayNight.label(), 1.5); }
    if (s.weather) cycleWeather();
    v = P.vehicle;      // (may have just got in or out)
    if (s.radio) { const n = radio.next(); flash(n ? '📻 ' + n : '📻 Radio off', 1.5); }
    if (v && s.horn && !hornOn) { const now = performance.now(); if (now - lastHornT < 350) flash('🎺 ' + radio.hornSong(v.spec.horn), 2); lastHornT = now; }
    const wantHorn = !!(v && s.horn);
    if (wantHorn !== hornOn) { hornOn = wantHorn; sfx.horn(hornOn, v ? v.spec.horn : 'car'); }
    const moving = v && Math.abs(v.actionT - (v.action ? 1 : 0)) > 0.03 && v.spec.action && v.type !== 'bus';
    if (moving !== actMoving) { actMoving = moving; sfx.hydraulic(moving); }
  }

  // ---- the Speedway: pads, races, lap timing
  if (P.mode === 'drive' && started) {
    const pad = racing.padAt(v);
    if (pad && party.game) { flash('Not during a party game'); racing.padCool = 3; }
    else if (pad === 'race') { racing.startCircuit(v); P.camYaw = v.heading; }
    else if (pad === 'drag') { racing.startDrag(v); P.camYaw = 0; }
    else if (games.padAt(v)) {
      if (party.game) { flash('Not during a party game'); games.padCool = 3; }
      else { games.startDerby(v); P.camYaw = v.heading; }
    }
  }
  games.update(dt, P.mode === 'drive' ? P.vehicle : null, all);
  racing.update(dt, P.mode === 'drive' ? P.vehicle : null);
  // traffic, the getaway car, fires
  const here = homes.rc ? homes.rc.pos : P.mode === 'drive' ? P.vehicle.pos : P.mode === 'heli' ? P.heli.pos : P.mode === 'plane' ? P.plane.pos : person.pos;
  traffic.on = !(party.game && !party.game.over && (racing.active || games.active));
  traffic.update(dt, here, all, homes.rc || (P.mode === 'foot' ? person : null));
  chase.update(dt, P.mode === 'drive' ? P.vehicle : null, all);
  fires.update(dt, here, all, started);
  const aiKey = racing.ais.length + ':' + (racing.ais[0]?.group.id || 0) + ':' + games.aiVer + ':' + traffic.ver + ':' + chase.ver;
  if (aiKey !== lastAiKey) { lastAiKey = aiKey; const extra = [...racing.ais, ...games.ais, ...traffic.vehicles, ...chase.ais]; all = extra.length ? vehicles.concat(extra) : vehicles; }

  // ---- the tornado pushes things about
  if (started) tornadoPush(dt);

  // ---- vehicles: physics in small steps so fast ones don't pass through poles
  const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
  for (let k = 0; k < steps; k++) {
    for (const veh of all) {
      if (!veh.remote) veh.update(h, veh === P.vehicle && started ? s : veh.ai ? veh.ai.ctl : null);
      collideStatic(veh);
    }
    collideVehicles(all);
  }
  for (const veh of all) {
    // far away and parked: skip drawing it
    const d = Math.hypot(veh.pos.x - camera.position.x, veh.pos.z - camera.position.z);
    veh.group.visible = d < (veh.asleep ? (LOW ? 170 : 270) : (LOW ? 220 : 340)) || !!veh.remote;
    if (veh.trailer) veh.trailer.group.visible = veh.group.visible;
    if (!veh.asleep || veh.group.visible) veh.sync(dt);
    if (veh.lastHit > 3.5 && (veh === P.vehicle || d < 60)) sfx.crash(veh.lastHit / (1 + d / 30));
    veh.lastHit = 0;
  }

  // ---- helicopters
  if (P.mode === 'heli') {
    const hc = P.heli.ctl;
    hc.fwd = started ? s.moveY : 0; hc.turn = started ? s.steer : 0; hc.lift = started ? s.climb - s.sink : 0;
  }
  for (const hh of helis) { if (hh.remote) hh.sync(dt); else hh.update(dt); }

  // ---- planes
  if (P.mode === 'plane') { const c = P.plane.ctl; c.pitch = started ? s.moveY : 0; c.turn = started ? s.steer : 0; c.up = started ? s.climb : 0; c.down = started ? s.sink : 0; }
  for (const pl of planes) {
    if (pl.remote) continue;
    const ev = pl.update(dt);
    if (pl !== P.plane) continue;
    if (ev === 'crash') { const at = pl.crashedAt; fx.bits(at.x, at.y + 1, at.z, 0x555555, 16); for (let k = 0; k < 10; k++) fx.smoke(at.x, at.y + 1, at.z, true, 2); sfx.crash(16); flash('💥 Crash! The plane was towed back to the airport', 3); P.camYaw = pl.heading; }
    else if (ev === 'landed') flash('🛬 Nice landing!', 2);
  }

  // ---- you
  homes.update(dt, person, P.mode === 'foot', s);
  homes.rcBump(all);
  person.indoors = homes.inside;
  if (P.mode === 'foot') { const still = !started || homes.rc; if (!homes.hold) { person.update(dt, still ? 0 : s.moveX, still ? 0 : s.moveY, s.run, P.camYaw + (homes.inside ? P.lookYaw : 0)); if (!homes.inside) bumpPerson(); } }
  else if (P.mode === 'fly') {
    // (the button press that got you out of the helicopter doesn't count: let go first)
    const pressing = s.use || s.climb > 0.5;
    if (!pressing) P.pullReady = true;
    const ev = person.fly(dt, { pitch: -s.moveY, steer: s.steer, pull: P.pullReady && pressing });
    if (ev === 'chute') sfx.chute();
    if (ev === 'land') { P.mode = 'foot'; flash(`Landed! Flew ${Math.round(person.flyDist * 3.28084)} ft`); }
  }

  // booster flames out the back (yours and friends')
  for (const veh of all) {
    if (!(veh.boosting || (veh.remote && party.remotes.get(veh.remote)?.cur?.bs)) || !veh.group.visible) continue;
    const fxx = Math.sin(veh.heading), fzz = Math.cos(veh.heading), L = veh.spec.length / 2 + 0.3;
    for (let k = 0; k < 2; k++) fx.fire(veh.pos.x - fxx * L + (Math.random() - 0.5) * 0.3, veh.pos.y + 0.6, veh.pos.z - fzz * L + (Math.random() - 0.5) * 0.3, 0.45);
  }
  sfx.booster(P.mode === 'drive' && P.vehicle.boosting ? 1 : 0);
  carCare(dt, P.mode === 'drive' ? P.vehicle : null);
  cansBack(dt);
  digging.update(dt, all, P.mode === 'drive' ? P.vehicle : null);
  store.update(dt, all, P.mode === 'drive' ? P.vehicle : null);
  military.update(dt, all, P.mode === 'drive' ? P.vehicle : null, P.mode === 'drive' ? P.camYaw + P.lookYaw : null);
  junkyard.update(dt, vehicles, P.mode === 'drive' ? P.vehicle : null);
  // the cement mixer pouring
  for (const veh of all) if (veh.type === 'mixer' && veh.action && veh.group.visible && Math.random() < dt * 25) {
    const fx_ = Math.sin(veh.heading), fz_ = Math.cos(veh.heading), c = veh.parts.chute;
    fx.bits(veh.pos.x + fx_ * c.z, veh.pos.y + c.y, veh.pos.z + fz_ * c.z, 0x9a9a9a, 2);
  }
  // leaving a vehicle: the ice cream song and the radio stop
  if (P.mode !== 'drive') { if (radio.ice) radio.iceCream(false); if (radio.station >= 0) radio.off(); }
  fx.update(dt);

  // the fire station's roll-up doors: up when anything drives near, down again when it's gone
  for (const bay of city.fireBays) {
    const near = vehicles.some((o) => Math.abs(o.pos.x - bay.door.x) < 6 && o.pos.z > bay.door.z - 15 && o.pos.z < bay.door.z + 16 && (o.driven || o.remote || Math.abs(o.speed) > 0.5));
    const walker = P.mode === 'foot' && Math.abs(person.pos.x - bay.door.x) < 6 && person.pos.z > bay.door.z - 15 && person.pos.z < bay.door.z + 8;
    const want = near || walker ? 1 : 0;
    bay.open += Math.sign(want - bay.open) * Math.min(Math.abs(want - bay.open), dt * 0.8);
    // (it rolls up into a strip at the top of the opening)
    const sc = 1 - bay.open * 0.9;
    bay.mesh.scale.y = sc; bay.mesh.position.y = bay.y0 + bay.h - (bay.h * sc) / 2;
    bay.box.top = bay.open > 0.85 ? 0 : bay.y0 + bay.h;
    const moving = bay.open !== want;
    if (moving !== !!bay.moving) { bay.moving = moving; if (Math.hypot(bay.x - camera.position.x, bay.z - camera.position.z) < 60) sfx.hydraulic(moving); }
  }

  // the Plaza door (glows and gently pulses)
  if (city.plazaDoor) {
    const D = city.plazaDoor;
    D.mat.emissiveIntensity = 1.1 + Math.sin(performance.now() / 400) * 0.4;
    if (P.mode === 'foot' && started && Math.hypot(person.pos.x - D.x, person.pos.z - D.z) < 1.3) goToPlaza();
  }

  // ---- friends
  if (party.active) {
    party.tick(dt, snapshot());
    const meC = P.mode === 'drive' ? { m: 'drive', circles: P.vehicle.circles([]) } : { m: P.mode, x: person.pos.x, z: person.pos.z };
    party.checkTouches(dt, meC);
  }

  // ---- camera: behind whatever you're in; drag / right stick looks around, then it springs back
  let focus, followYaw, C, moving;
  if (P.mode === 'drive') { focus = v.pos; followYaw = v.heading; C = v.towing ? { dist: v.spec.cam.dist + v.towing.spec.length + 3, height: v.spec.cam.height + 2 } : v.spec.cam; moving = Math.abs(v.speed) > 1; }
  else if (P.mode === 'heli') { focus = P.heli.pos; followYaw = P.heli.heading; C = { dist: 20, height: 7 }; moving = !P.heli.landed; }
  else if (P.mode === 'plane') { focus = P.plane.pos; followYaw = P.plane.heading; C = P.plane.spec.cam; moving = P.plane.speed > 1; }
  else if (P.mode === 'fly') { focus = person.pos; followYaw = person.flyYaw; C = person.chute ? { dist: 12, height: 5 } : { dist: 8, height: 3 }; moving = true; }
  else if (homes.rc) { focus = homes.rc.pos; followYaw = homes.rc.hd; C = { dist: 1.25 + homes.rc.out * 1.1, height: 0.5 + homes.rc.out * 0.35 }; moving = Math.abs(homes.rc.v) > 0.2; }
  else { focus = person.pos; followYaw = person.facing; C = homes.inside ? { dist: 2.5, height: 2.2 } : { dist: 5.2, height: 2 }; moving = person.speed > 0.3; }
  if (s.lookX || s.lookY) { P.lookYaw -= s.lookX; P.camPitch = THREE.MathUtils.clamp(P.camPitch + s.lookY, -0.1, 1.1); P.lookT = 1.5; }
  P.lookT -= dt;
  if (P.lookT < 0 && moving) { P.lookYaw *= Math.exp(-dt * 2.5); P.camPitch += ((P.mode === 'foot' ? 0.2 : 0.16) - P.camPitch) * Math.min(1, dt * 2); }
  let dy = followYaw - P.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (moving || P.mode === 'foot') P.camYaw += dy * Math.min(1, dt * (P.mode === 'foot' ? 2.2 : 4));
  const yaw = P.camYaw + P.lookYaw;
  const portrait = camera.aspect < 1 ? 1.35 : 1;
  const spd = homes.rc ? Math.abs(homes.rc.v) : P.mode === 'drive' ? Math.abs(v.speed) : P.mode === 'heli' ? Math.abs(P.heli.speed) : P.mode === 'plane' ? Math.min(40, P.plane.speed) : 0;
  const dist = C.dist * portrait * (P.far ? 1.6 : 1) + Math.min(3, spd * 0.04);
  camTarget.set(focus.x, focus.y + (homes.rc ? 0.15 : P.mode === 'foot' ? 1.5 : C.height * 0.45), focus.z);
  camPos.set(focus.x - Math.sin(yaw) * dist * Math.cos(P.camPitch), focus.y + C.height * 0.5 + Math.sin(P.camPitch) * dist, focus.z - Math.cos(yaw) * dist * Math.cos(P.camPitch));
  // in the arena, keep the camera inside the wall (not up in the stands)
  if (inArena(focus.x, focus.z) && onFloor(focus.x - ARENA.x, focus.z - ARENA.z, 1) && !onFloor(camPos.x - ARENA.x, camPos.z - ARENA.z, 1.5)) {
    let lo = 0, hi = 1;
    for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2, x = focus.x + (camPos.x - focus.x) * m, z = focus.z + (camPos.z - focus.z) * m; if (onFloor(x - ARENA.x, z - ARENA.z, 1.5)) lo = m; else hi = m; }
    camPos.x = focus.x + (camPos.x - focus.x) * lo; camPos.z = focus.z + (camPos.z - focus.z) * lo; camPos.y += (1 - lo) * 4;
  }
  camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z) + 0.6);
  // in a tornado bunker: the camera stays inside, under the roof
  if (bunkers.clampCam(focus, camPos) && (camera.position.y > camPos.y + 0.5 || !bunkers.at(camera.position.x, camera.position.z))) camera.position.copy(camPos);
  // in a house: never through a wall, and hide yourself when it's right behind your head
  if (homes.cur) homes.clampCam(camTarget, camPos);
  if (camera.position.distanceTo(camPos) > 60) camera.position.copy(camPos);      // (somewhere else altogether: don't fly there)
  camera.position.lerp(camPos, Math.min(1, dt * 10));
  if (homes.inside || homes.rc) homes.clampCam(camTarget, camera.position);
  if (P.mode === 'foot') person.show(homes.rc ? true : !homes.inside || camera.position.distanceTo(camTarget) > 0.62);
  camera.lookAt(camTarget);
  if (window.CW && CW.view) { camera.position.copy(CW.view.pos); camera.lookAt(CW.view.look); }   // (testing: a fixed view)
  // up in the air: a farther near plane keeps the ground layers from fighting (flickering) far away
  const nearWant = P.mode === 'heli' || P.mode === 'fly' || P.mode === 'plane' ? Math.min(2, Math.max(0.1, (focus.y - groundHeight(focus.x, focus.z)) * 0.03)) : 0.1;
  if (Math.abs(camera.near - nearWant) > 0.02) { camera.near = nearWant; camera.updateProjectionMatrix(); }
  const fov = (P.mode === 'drive' && v.boosting ? 10 : 0) + (camera.aspect < 1 ? 72 : 62) + Math.min(14, spd * 0.22) + (P.mode === 'fly' && !person.chute ? Math.min(12, person.flySpeed * 0.25) : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }

  // sun follows you so shadows stay sharp nearby
  aimSun(window.CW && CW.view ? camera.position : focus);
  // on slower computers the nearby shadows are redrawn every other frame
  if (!LOW) { const slowPc = (gfx.tier ?? 0) >= 3; renderer.shadowMap.autoUpdate = !slowPc; if (slowPc) renderer.shadowMap.needsUpdate = (shadowTick = !shadowTick); }

  // ---- day, night and rain
  dayNight.update(dt, camera, P.mode === 'drive' ? P.vehicle : null, all);
  const thunder = weather.update(dt, camera, all, dayNight);
  if (bunkers.at(camera.position.x, camera.position.z) || homes.k > 0.5) weather.rain.visible = false;   // (no rain inside a bunker)
  city.airport.lights.emissiveIntensity = 0.3 + dayNight.n * 4;
  renderer.toneMappingExposure = dayNight.exposure * (1 + 0.45 * homes.k) + weather.flash * 1.4;
  sfx.weather(weather.k, thunder);
  // ---- tornadoes and bunkers
  // it chases you; hiding in a bunker, it circles round outside
  const chaseAt = inBunker ? { x: inBunker.x + Math.cos(performance.now() / 6000) * 90, z: inBunker.z + Math.sin(performance.now() / 6000) * 90 } : lastMe;
  const tev = tornado.update(dt, lastMe, camera, started, chaseAt);
  // it wrecks things on the ground
  const reach = tornado.groundReach();
  if (reach) {
    const wrecked = damage.hit(tornado.pos.x, tornado.pos.z, reach, tornado.ef);
    for (const h of wrecked) {
      fx.bits(h.x, 3, h.z, tornado.ef >= 3 ? 0x8d6e4a : 0x555555, 14); fx.smoke(h.x, 2, h.z, true, 2.5);
      if (Math.hypot(h.x - lastMe.x, h.z - lastMe.z) < 160) sfx.crash(tornado.ef >= 3 ? 9 : 5);
    }
    if (wrecked.length && !wreckTold) { wreckTold = true; flash(tornado.ef >= 3 ? '💥 The tornado is smashing houses!' : '💥 The tornado is ripping roofs off!', 2.5); }
    rebuildT = 0;
  }
  if (!tornado.active && damage.broken.length && (rebuildT += dt) > 45) { damage.rebuild(); rebuildT = 0; shadows(); if (grass) grass.dirty = true; flash('🔨 The builders fixed up the town!', 3); }
  weather.storm = tornado.active && tornado.state.phase !== 'lift';
  if (tornado.state && !twWas) wreckTold = false;
  if (tornado.state && !twWas) flash(tornado.ef === 5 ? '🌪️ EF5 TORNADO EMERGENCY!! Hear the sirens? Get to a 🛡️ bunker NOW!' : `🌪️ EF${tornado.ef} TORNADO WARNING! Hear the sirens? Get to a 🛡️ bunker!`, 4);
  twWas = tornado.state;
  if (tev === 'down') flash(tornado.ef === 5 ? '🌪️ The EF5 touched down and it\'s coming for you!! DRIVE!' : `🌪️ The EF${tornado.ef} touched down and it's chasing you! Drive!`, 3);
  if (tev === 'clear') { if (damage.broken.length) shadows(); flash('✅ All clear! The tornado is gone', 3); wxBtn.textContent = weather.label(); }
  const wasIn = inBunker;
  inBunker = bunkers.update(dt, lastMe);
  if (inBunker && tornado.active && tornado.pos) daily.event('bunker');
  if (inBunker && !wasIn) flash(tornado.active ? '🛡️ Safe in the bunker! Wait here till the all clear' : '🛡️ Tornado bunker: come here when the sirens go off', 3);
  sfx.tornado(tornado.siren, tornado.sirenNear(lastMe), tornado.roar * (inBunker ? 0.3 : 1), tornado.sirenT);
  if ((clockT -= dt) <= 0) { clockT = 1; clockBtn.textContent = dayNight.label(); wxBtn.textContent = tornado.label() || weather.label(); }

  // ---- sound
  let sirenFrom = null, sd = Infinity;
  for (const veh of vehicles) if (veh.siren >= 2) { const d = veh === v ? 0 : veh.pos.distanceTo(camera.position); if (d < sd) { sd = d; sirenFrom = veh; } }
  let loudHeli = null, hd = Infinity;
  for (const hh of helis) if (hh.on) { const d = hh === P.heli ? 0 : hh.pos.distanceTo(camera.position); if (d < hd) { hd = d; loudHeli = hh; } }
  const wind = P.mode === 'fly' ? (person.chute ? 0.12 : Math.min(0.5, person.flySpeed / 70)) : 0;
  if (P.mode === 'plane') { const pl = P.plane; planeSound.throttle = pl.throttle; planeSound.speed = (0.25 + pl.throttle * 0.75) * pl.spec.max * 0.9; }
  sfx.update(dt, started && P.mode === 'drive' ? v : started && P.mode === 'plane' ? planeSound : null, { walk: P.mode === 'foot' ? person.speed / 6.5 : 0, sirenFrom, sirenDist: sd, heli: loudHeli, heliDist: hd, wind });

  // ---- map
  const me = homes.rc ? { x: homes.rc.pos.x, z: homes.rc.pos.z, heading: homes.rc.hd } : P.mode === 'drive' ? { x: v.pos.x, z: v.pos.z, heading: v.heading } : P.mode === 'heli' ? { x: P.heli.pos.x, z: P.heli.pos.z, heading: P.heli.heading } : P.mode === 'plane' ? { x: P.plane.pos.x, z: P.plane.pos.z, heading: P.plane.heading } : { x: person.pos.x, z: person.pos.z, heading: P.mode === 'fly' ? person.flyYaw : person.facing };
  me.heading = yaw;   // the map turns with the camera
  const friends = [...party.remotes.values()].filter((r) => r.cur).map((r) => ({ x: r.pos.x, z: r.pos.z, color: party.colorOf(r.id), it: party.game?.kind === 'tag' && party.game.it === r.id }));
  for (const f of fires.markers()) friends.push({ x: f.x, z: f.z, color: '#ff4500', it: true });
  if (chase.target) friends.push({ x: chase.target.pos.x, z: chase.target.pos.z, color: '#ff0000', it: true });
  if (tornado.pos) friends.push({ x: tornado.pos.x, z: tornado.pos.z, color: '#2b2b2b', it: true });
  lastMe = me; updatePin(dt, me); tornadoBanner(me);
  map.draw(me, P.mode === 'plane' ? 1400 : P.mode === 'heli' || P.mode === 'fly' ? 900 : spd > 25 ? 600 : 380, all, helisAndPlanes, friends);

  hud(dt, s);
  uTime.value += dt; uSunUp.value = dayNight.L * (1 - 0.8 * dayNight.grey);
  gfx.rays = uSunUp.value;
  city.trees.update(camera.position);
  if (grass) grass.update(camera.position, homes.k > 0.9 ? 0 : [1, 0.8, 0.55, 0.35, 0, 0][gfx.tier] ?? 0);
  gfx.render(dt);
  if (window.BOOT) BOOT.frame();
}

const bannerEl = $('banner'), rosterEl = $('roster'), lightsEl = $('lights'), fuelEl = $('fuel'), fuelBar = fuelEl.firstElementChild, boostEl = $('boost'), boostBar = boostEl.firstElementChild, tBoost = $('t-boost'), tSkid = $('t-skid'), tRadio = $('t-radio'), tReset = $('t-reset'), tHorn = $('t-horn'), tSigL = $('t-sigl'), tSigR = $('t-sigr'), hSigL = $('sig-l'), hSigR = $('sig-r');
let lightsKey = '';
/** The race start lights at the top of the screen (five reds, or the drag strip's tree). */
function lightsHud() {
  const L = racing.view;
  const R = racing.run;
  const k = (L ? JSON.stringify(L) : '') + (R && R.kind === 'drag' ? R.cars.map((c) => `${c.pre}${c.staged}${c.red}`).join() + R.ambers + R.green : '');
  if (k === lightsKey) return;
  lightsKey = k;
  lightsEl.classList.toggle('hidden', !L);
  if (!L && !R && lightsKey === '') { /* fall through once to switch the 3D lights off */ }
  // the 3D lights too
  const sw = city.speedway;
  sw.lights.forEach((m, i) => { m.emissiveIntensity = L && L.kind === 'f1' && i < L.on ? 4 : 0; });
  const run = racing.run;
  sw.tree.forEach((t, lane) => {
    const c = run && run.kind === 'drag' ? run.cars.find((x) => x.lane === lane) : null;
    const on = (m, b) => { m.emissiveIntensity = b ? 4 : 0; };
    on(t.pre, c && c.pre); on(t.stage, c && c.staged);
    t.amber.forEach((m, a) => on(m, run && run.kind === 'drag' && !run.green && a < run.ambers));
    on(t.green, c && run.green && !c.red); on(t.red, c && c.red);
  });
  if (!L) return;
  if (L.kind === 'f1') lightsEl.innerHTML = `<div class="row">${[0, 1, 2, 3, 4].map((i) => `<span class="lamp ${L.go ? 'go' : i < L.on ? 'red' : ''}"></span>`).join('')}</div>`;
  else lightsEl.innerHTML = `<div class="row tree"><span class="lamp small ${L.staged ? 'stage' : ''}"></span>${[0, 1, 2].map((i) => `<span class="lamp ${i < L.ambers ? 'amber' : ''}"></span>`).join('')}<span class="lamp ${L.green ? 'go' : ''}"></span><span class="lamp ${L.red ? 'red' : ''}"></span></div>`;
}
const twEl = $('twarn');
function tornadoBanner(me) {
  const S = tornado.state;
  if (!S || S.phase === 'lift') { twEl.classList.add('hidden'); return; }
  twEl.classList.remove('hidden');
  twEl.classList.toggle('safe', !!inBunker);
  if (inBunker) { twEl.textContent = '🛡️ Safe in the bunker · wait for the all clear'; return; }
  let bd = Infinity; for (const b of bunkers.list) bd = Math.min(bd, Math.hypot(b.x - me.x, b.z - me.z));
  const tp = tornado.pos, d = tp ? Math.round(Math.hypot(tp.x - me.x, tp.z - me.z)) : null;
  twEl.classList.toggle('ef5', S.ef === 5);
  twEl.textContent = `🌪️ EF${S.ef} ${S.ef === 5 ? 'TORNADO EMERGENCY' : 'TORNADO'}${S.phase === 'warn' ? (S.ef === 5 ? '' : ' WARNING') : ' · ' + d + ' m away'} · nearest 🛡️ bunker ${Math.round(bd)} m (🛡️ on the map)`;
}
function hud(dt) {
  const v = P.vehicle;
  const own = racing.status(v) || games.status(v) || chase.status(v) || fires.status(v), ps = party.status();
  const st = ps && !(party.game && !party.game.over && (racing.active || games.active)) ? ps : own || ps;
  bannerEl.classList.toggle('hidden', !st);
  if (st) {
    $('banner-title').textContent = st.title; $('banner-sub').textContent = st.sub || '';
    bannerEl.className = st.over ? 'over' : st.me || st.role === 'it' ? 'it' : st.role === 'cop' ? 'cop' : st.role === 'robber' ? 'robber' : '';
  }
  rosterEl.classList.toggle('hidden', !party.active);
  if (party.active) {
    const g = party.game;
    rosterEl.innerHTML = `<div style="opacity:.7;font-size:11px">${isFamilyParty(party.code) ? 'FAMILY PARTY' : `PARTY ${party.code}`}</div>` + party.players.map((p) => {
      let extra = '';
      if (g && g.kind === 'tag') extra = (g.it === p.id ? ' 🏷️' : '') + ` <span style="opacity:.7">${Math.round(g.itTime?.[p.id] || 0)}s</span>`;
      if (g && g.kind === 'cops') extra = g.roles[p.id] === 'cop' ? ' 🚓' : g.caught[p.id] ? ' 🔒' : ' 💰';
      return `<div><span class="dot" style="background:${party.colorOf(p.id)}"></span>${esc(p.name)}${extra}</div>`;
    }).join('');
  }
  lightsHud();
  ui.siren.classList.toggle('hidden', !v); if (v) { const t = v.spec.siren ? '🚨' : '⚠️'; if (ui.siren.textContent !== t) ui.siren.textContent = t; }
  tSigL.classList.toggle('hidden', !v); tSigR.classList.toggle('hidden', !v);
  { const on = v && v.sigLit ? v.signal : 0; hSigL.classList.toggle('on', !!(on & 1)); hSigR.classList.toggle('on', !!(on & 2)); }
  ui.act.classList.toggle('hidden', !(v && v.spec.action));
  tBoost.classList.toggle('hidden', !v && !homes.rc);
  tSkid.classList.toggle('hidden', !v); tRadio.classList.toggle('hidden', !v);
  tHorn.classList.toggle('hidden', !v);
  tReset.classList.toggle('hidden', P.mode === 'fly' || P.mode === 'heli');
  if (P.mode !== 'drive') boostEl.classList.add('hidden');
  const alt = (y) => Math.max(0, Math.round(y * 3.28084));
  if (P.mode === 'drive') {
    ui.tag.innerHTML = `${v.spec.name}<small>${v.spec.note}</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.abs(v.speed) / MPH); ui.spd.style.color = '';
    ui.gear.textContent = v.speed < -0.3 ? 'R' : Math.abs(v.speed) < 0.3 ? 'N' : 'D' + Math.max(1, sfx.gear);
    fuelEl.classList.remove('hidden'); fuelEl.classList.toggle('low', v.fuel < 0.15); fuelBar.style.width = Math.round(v.fuel * 100) + '%';
    boostEl.classList.remove('hidden'); boostEl.classList.toggle('on', v.boosting); boostBar.style.width = Math.round(v.boost * 100) + '%';
    ui.help.innerHTML = key('↑ gas · ↓ brake/reverse · ← → steer · Shift skid · Space 🚀 boost<br>E hop out · ' + (v.spec.siren ? (v.spec.siren === 'lights' ? 'Q lights · ' : 'Q siren · ') : '') + (v.spec.action ? `F ${v.spec.action.toLowerCase()} · ` : '') + 'Z ⬅ ➡ X turn signals · V hazards · H horn (twice: a song) · N radio · M map (click to drop a 📍 pin) · R back on the road',
      'RT gas · LT brake · stick steers · B skid · A 🚀 boost<br>Y hop out · ' + (v.spec.siren ? 'X siren · ' : 'X hazards · ') + 'd-pad ⬅ ➡ turn signals · ' + (v.spec.action ? `RB ${v.spec.action.toLowerCase()} · ` : '') + 'LB horn · LS radio · View map · Menu back on the road', '');
  } else if (P.mode === 'plane') {
    const pl = P.plane, S = pl.spec, fast = pl.speed > S.vrot;
    ui.tag.innerHTML = `${S.name}<small>${pl.landed ? (fast ? 'Fast enough: lift off!' : pl.speed > 1 ? 'Rolling…' : 'On the ground') : 'Flying'} · ${alt(pl.pos.y - groundHeight(pl.pos.x, pl.pos.z))} ft up</small>`;
    ui.speedo.classList.remove('hidden'); fuelEl.classList.add('hidden');
    ui.spd.textContent = Math.round(pl.speed / MPH); ui.spd.style.color = pl.landed && fast ? '#5cff8a' : '';
    ui.gear.textContent = `✈️ ${Math.round(pl.throttle * 100)}%`;
    ui.help.innerHTML = key(pl.landed ? 'Hold ↑ throttle (takes off when fast) · ↓ brake · ← → steer<br>E get out · M map · R back to the airport' : '↑ climb · ↓ dive · ← → turn · Space / Shift throttle<br>E jump out · M map',
      pl.landed ? 'Stick up: throttle (takes off when fast) · down: brake<br>Y get out · View map' : 'Stick flies · RT / LT throttle<br>Y jump out · View map', '');
  } else if (P.mode === 'heli') {
    const hh = P.heli;
    ui.tag.innerHTML = `Helicopter<small>${hh.landed ? 'Landed' : 'Flying'} · ${alt(hh.pos.y - hh.floor() - 1.81)} ft up</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.abs(hh.speed) / MPH); ui.gear.textContent = '🚁'; fuelEl.classList.add('hidden');
    ui.help.innerHTML = key('↑ ↓ fly forward / back · ← → turn · Space up · Shift down<br>E ' + (hh.landed ? 'step out' : 'jump out in the wingsuit') + ' · M map',
      'Stick flies · RT up · LT down<br>Y ' + (hh.landed ? 'step out' : 'jump out') + ' · View map', '');
  } else if (P.mode === 'fly') {
    ui.tag.innerHTML = `${person.chute ? 'Parachute' : 'Wingsuit'}<small>${alt(person.pos.y - groundHeight(person.pos.x, person.pos.z))} ft up</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.hypot(person.vel.x, person.vel.z) / MPH); ui.gear.textContent = person.chute ? '🪂' : '🦅'; fuelEl.classList.add('hidden');
    ui.help.innerHTML = key(person.chute ? '← → steer the parachute' : '↓ dive · ↑ flare · ← → turn · E opens the parachute', person.chute ? 'Stick steers' : 'Stick: down dives, up flares · Y parachute', '');
  } else {
    ui.tag.innerHTML = homes.rc ? 'Remote-control car<small>Drive it out of the front door and go anywhere!</small>' : homes.inside ? 'Inside a house<small>Look around! Every house is different</small>' : 'On foot<small>Walk up to any vehicle, helicopter or house</small>';
    ui.speedo.classList.toggle('hidden', !homes.rc);
    if (homes.rc) { ui.spd.textContent = Math.round(Math.abs(homes.rc.v) / MPH); ui.spd.style.color = ''; ui.gear.textContent = '🎮'; fuelEl.classList.add('hidden'); }
    ui.help.innerHTML = homes.rc ? key('↑ gas · ↓ brake/reverse · ← → steer · Space 🚀 faster<br>E stop · R brings it home · M map', 'RT gas · LT brake · stick steers · A 🚀 faster<br>Y stop · right stick click brings it home', '') : key('Arrows / WASD walk · Shift runs · M map (click to drop a 📍 pin) · R back to the street', 'Left stick walks · View map · Menu back to the street', '');
  }
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) ui.prompt.classList.add('hidden'); }
  else if (P.mode === 'foot' && started) {
    const n = homes.near || homes.inside || homes.rc || homes.hold ? null : nearest(), act = homes.near ? homes.near.label : homes.hold ? 'Get up' : homes.rc ? 'Stop driving' : null;
    if (act) { ui.prompt.innerHTML = `<kbd>${key('E', 'Y', 'IN / OUT')}</kbd>${act}`; ui.prompt.classList.remove('hidden'); }
    else if (n) { ui.prompt.innerHTML = `<kbd>${key('E', 'Y', 'IN / OUT')}</kbd>${n instanceof Plane ? 'Fly the ' + n.spec.name : n instanceof Helicopter ? 'Fly the Helicopter' : (n.parts.seat && n.parts.seat.pose !== 'drive' ? 'Ride the ' : 'Drive the ') + n.spec.name}`; ui.prompt.classList.remove('hidden'); }
    else ui.prompt.classList.add('hidden');
  } else ui.prompt.classList.add('hidden');
}
frame();

// for testing from the console
window.CW = { daily, homes, gfx, shadows, sky, tornado, bunkers, damage, military, planes, store, junkyard, digging, radio, traffic, chase, fires, fx, closePaint, dayNight, weather, games, monsters, derbyCars, input, racing, raceCars, all: () => all, vehicles, helis, person, P, SPECS, enter, exitVehicle, leaveHeli, scene, camera, sfx, city, map, renderer, party, fps: () => fps };
