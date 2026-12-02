// Car World: drive around the city, hop out, and take a different vehicle.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { buildCity, roadAt, N, HALF, groundHeight } from './city.js';
import { Vehicle, SPECS, collideStatic, collideVehicles } from './vehicles.js';
import { Person } from './person.js';
import { Input } from './input.js';
import { Sfx } from './sfx.js';
import { fromPlaza, plazaHomeUrl } from './avatarworld.js';

const IS_XBOX = /Xbox/i.test(navigator.userAgent || '');
const IS_TOUCH = matchMedia('(pointer: coarse)').matches && !IS_XBOX;
const gfx = new URLSearchParams(location.search).get('gfx');
const LOW = gfx ? gfx === 'low' : IS_XBOX || IS_TOUCH;

// ---------- renderer, sky, light
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW });
renderer.setPixelRatio(LOW ? 1 : Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 1500); });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 6000);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));
{
  const sky = new Sky(); sky.scale.setScalar(5000);
  const u = sky.material.uniforms;
  u.turbidity.value = 3; u.rayleigh.value = 1.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(SUN_DIR);
  scene.add(sky);
  // the Snow Game's sky photo, turned so its sun lines up with our sunlight
  new RGBELoader().load('assets/sky/kloofendal_48d_partly_cloudy_puresky_1k.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const rot = 0.595 - Math.atan2(SUN_DIR.z, SUN_DIR.x);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
    scene.environmentIntensity = 1.0;
    scene.background = hdr; scene.backgroundIntensity = 0.9;
    scene.backgroundRotation.set(0, rot, 0); scene.environmentRotation.set(0, rot, 0);
    sky.visible = false;
  });
}
scene.fog = new THREE.FogExp2(0xb4c8de, 0.00055);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6a6458, 0.45));
const sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
sun.castShadow = !LOW;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 600 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// ---------- the world
const city = buildCity(scene, { low: LOW });
const vehicles = [];
const add = (type, spot, color) => { const v = new Vehicle(type, scene, { x: spot.x, z: spot.z, heading: spot.facing, color }); vehicles.push(v); return v; };
const L = city.lot.spaces;
add('sports', L[0], 0xffc300);
add('police', L[1]);
add('pickup', L[2], 0x2f6db5);
add('fire', L[3]);
add('sports', L[4], 0xd62828);
add('pickup', L[5], 0xf1f1f1);
add('police', { x: city.stations.police.x - 6, z: city.stations.police.z, facing: 0 });
add('police', { x: city.stations.police.x + 6, z: city.stations.police.z, facing: 0 });
add('fire', { x: city.stations.fire.x - 8, z: city.stations.fire.z - 2, facing: 0 });

const person = new Person(scene);
person.place(city.lot.start.x, city.lot.start.z, city.lot.start.facing);

const input = new Input();
if (IS_TOUCH) input.enableTouch();
const sfx = new Sfx();

// ---------- player state
const P = { vehicle: null, camYaw: city.lot.start.facing, camPitch: 0.18, lookYaw: 0, lookT: 0, far: false };
const $ = (id) => document.getElementById(id);
const ui = { tag: $('veh-tag'), prompt: $('prompt'), speedo: $('speedo'), spd: $('spd'), gear: $('gear'), help: $('help'), start: $('start'), home: $('home'), siren: $('t-siren') };
let lastDevice = IS_TOUCH ? 'touch' : 'keys';
addEventListener('keydown', () => { if (!IS_TOUCH) lastDevice = 'keys'; });
const key = (k, pad, touch) => (lastDevice === 'pad' ? pad : lastDevice === 'touch' ? touch : k);

if (fromPlaza()) { ui.home.classList.remove('hidden'); ui.home.href = plazaHomeUrl(); }

let started = false;
function begin() {
  if (started) return;
  started = true;
  ui.start.classList.add('hidden');
  sfx.start();
}
$('go').addEventListener('click', begin);
$('go').focus();

function nearestVehicle() {
  let best = null, bd = Infinity;
  for (const v of vehicles) {
    const d = Math.hypot(v.pos.x - person.pos.x, v.pos.z - person.pos.z) - v.spec.length / 2;
    if (d < bd) { bd = d; best = v; }
  }
  return bd < 2.6 ? best : null;
}

function enter(v) {
  P.vehicle = v; v.driven = true;
  person.show(false);
  sfx.door(); sfx.setEngine(v.spec); sfx.starter(v.spec);
  P.camYaw = v.heading; P.lookYaw = 0;
}

function exit() {
  const v = P.vehicle;
  if (Math.abs(v.speed) > 4) { flash('Slow down to hop out'); return; }
  // out the driver's door, or the other side if that's blocked
  let spot = v.doorPoint(1);
  const blocked = (p) => vehicles.some((o) => o !== v && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < o.spec.length / 2 + 0.3) || Math.abs(groundHeight(p.x, p.z) - groundHeight(v.pos.x, v.pos.z)) > 1;
  if (blocked(spot)) spot = v.doorPoint(-1);
  person.place(spot.x, spot.z, v.heading + Math.PI / 2);
  person.show(true);
  v.driven = false; v.throttle = 0; v.braking = false;
  P.vehicle = null;
  sfx.door(); sfx.horn(false);
  P.camYaw = Math.atan2(person.pos.x - v.pos.x, person.pos.z - v.pos.z) + Math.PI;
}

let flashT = 0;
function flash(msg) { ui.prompt.textContent = msg; ui.prompt.classList.remove('hidden'); flashT = 1.6; }

/** Put the car back on the nearest road, facing along it (R). */
function backOnRoad(v) {
  let best = null;
  for (let k = 0; k <= N; k++) {
    const c = roadAt(k);
    const along = (p) => Math.max(-HALF + 8, Math.min(HALF - 8, p));
    for (const [x, z, h] of [[c - 4, along(v.pos.z), Math.round(v.heading / Math.PI) * Math.PI], [along(v.pos.x), c - 4, Math.PI / 2 + Math.round((v.heading - Math.PI / 2) / Math.PI) * Math.PI]]) {
      const d = Math.hypot(x - v.pos.x, z - v.pos.z);
      if (!best || d < best.d) best = { x, z, h, d };
    }
  }
  v.resetTo(best.x, best.z, best.h);
  P.camYaw = best.h;
}

// ---------- loop
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), tmp = new THREE.Vector3();
camera.position.set(person.pos.x, 3, person.pos.z + 6);
let hornOn = false;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const s = input.poll();
  if (s.padLook || (input._pad && input._pad() && input.prevPad.some(Boolean))) lastDevice = 'pad';
  if (!started) { if (s.any) begin(); }

  const v = P.vehicle;
  if (started) {
    if (s.use) { if (v) exit(); else { const n = nearestVehicle(); if (n) enter(n); } }
    if (v && s.siren && v.spec.siren) { v.siren = [2, 0, 3, 1][v.siren]; sfx.click(); }   // off → wail → yelp → lights only → off
    if (v && s.reset) backOnRoad(v);
    if (s.camera) P.far = !P.far;
    const wantHorn = !!(v && s.horn);
    if (wantHorn !== hornOn) { hornOn = wantHorn; sfx.horn(hornOn, v ? v.spec.horn : 'car'); }
  }

  // physics in small steps so fast cars don't pass through poles
  const steps = Math.ceil(dt / (1 / 120));
  const h = dt / steps;
  for (let k = 0; k < steps; k++) {
    for (const veh of vehicles) {
      veh.update(h, veh === P.vehicle && started ? s : null);
      collideStatic(veh);
    }
    collideVehicles(vehicles);
  }
  for (const veh of vehicles) {
    veh.sync(dt);
    if (veh.lastHit > 3.5) {
      const d = Math.hypot(veh.pos.x - camera.position.x, veh.pos.z - camera.position.z);
      if (veh === P.vehicle || d < 60) sfx.crash(veh.lastHit / (1 + d / 30));
    }
    veh.lastHit = 0;
  }

  if (!P.vehicle) person.update(dt, started ? s.moveX : 0, started ? s.moveY : 0, s.run, P.camYaw);

  // ---- camera: behind the vehicle (or you), drag / right stick to look around, springs back
  const cur = P.vehicle;
  const focus = cur ? cur.pos : person.pos;
  const followYaw = cur ? (cur.speed < -1 ? cur.heading : cur.heading) : person.facing;
  if (s.lookX || s.lookY) { P.lookYaw -= s.lookX; P.camPitch = THREE.MathUtils.clamp(P.camPitch + s.lookY, -0.1, 1.1); P.lookT = 1.5; }
  P.lookT -= dt;
  const moving = cur ? Math.abs(cur.speed) > 1 : person.speed > 0.3;
  if (P.lookT < 0 && moving) { P.lookYaw *= Math.exp(-dt * 2.5); P.camPitch += ((cur ? 0.16 : 0.2) - P.camPitch) * Math.min(1, dt * 2); }
  let dy = followYaw - P.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (moving || !cur) P.camYaw += dy * Math.min(1, dt * (cur ? 4 : 2.2));
  const yaw = P.camYaw + P.lookYaw;
  const C = cur ? cur.spec.cam : { dist: 5.2, height: 2 };
  const portrait = camera.aspect < 1 ? 1.35 : 1;   // phones held upright: pull back to see the road
  const dist = C.dist * portrait * (P.far ? 1.6 : 1) + (cur ? Math.min(3, Math.abs(cur.speed) * 0.04) : 0);
  camTarget.set(focus.x, focus.y + (cur ? C.height * 0.45 : 1.5), focus.z);
  camPos.set(focus.x - Math.sin(yaw) * dist * Math.cos(P.camPitch), focus.y + C.height * 0.5 + Math.sin(P.camPitch) * dist, focus.z - Math.cos(yaw) * dist * Math.cos(P.camPitch));
  camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z) + 0.6);
  camera.position.lerp(camPos, Math.min(1, dt * 10));
  camera.lookAt(camTarget);
  if (window.CW && CW.view) { camera.position.copy(CW.view.pos); camera.lookAt(CW.view.look); }   // (testing: a fixed view)
  const fov = (camera.aspect < 1 ? 72 : 62) + (cur ? Math.min(14, Math.abs(cur.speed) * 0.22) : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }

  // sun follows you so shadows stay sharp nearby
  sun.position.copy(focus).addScaledVector(SUN_DIR, 250);
  sun.target.position.copy(focus);

  // ---- sound
  let sirenFrom = null, sd = Infinity;
  for (const veh of vehicles) if (veh.siren >= 2) { const d = veh === cur ? 0 : veh.pos.distanceTo(camera.position); if (d < sd) { sd = d; sirenFrom = veh; } }
  sfx.update(dt, started ? cur : null, { walk: cur ? 0 : person.speed / 6.5, sirenFrom, sirenDist: sd });

  // ---- HUD
  ui.siren.classList.toggle('hidden', !(cur && cur.spec.siren));
  if (cur) {
    ui.tag.innerHTML = `${cur.spec.name}<small>${cur.spec.note}</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.abs(cur.speed) / 0.44704);
    ui.gear.textContent = cur.speed < -0.3 ? 'R' : Math.abs(cur.speed) < 0.3 ? 'N' : 'D' + Math.max(1, sfx.gear);
    ui.help.innerHTML = key('↑ gas · ↓ brake/reverse · ← → steer · Space skid<br>E hop out · ' + (cur.spec.siren ? 'Q siren · ' : '') + 'H horn · C camera · R back on the road', 'RT gas · LT brake · stick steers · B skid<br>Y hop out · ' + (cur.spec.siren ? 'X siren · ' : '') + 'LB horn · View camera · Menu back on the road', '');
  } else {
    ui.tag.innerHTML = 'On foot<small>Walk up to any vehicle to drive it</small>';
    ui.speedo.classList.add('hidden');
    ui.help.innerHTML = key('Arrows / WASD walk · Shift runs · drag to look around', 'Left stick walks · right stick looks', '');
  }
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) ui.prompt.classList.add('hidden'); }
  else if (!cur && started) {
    const n = nearestVehicle();
    if (n) { ui.prompt.innerHTML = `<kbd>${key('E', 'Y', 'IN / OUT')}</kbd>Drive the ${n.spec.name}`; ui.prompt.classList.remove('hidden'); }
    else ui.prompt.classList.add('hidden');
  } else ui.prompt.classList.add('hidden');

  renderer.render(scene, camera);
}
frame();

// for testing from the console
window.CW = { vehicles, person, P, SPECS, enter, exit, scene, camera, sfx };
