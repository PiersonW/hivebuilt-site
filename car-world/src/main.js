// Car World: drive around the city, the suburbs and the countryside, hop out and take a different
// vehicle, fly a helicopter and jump out in a wingsuit.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { buildCity } from './city.js';
import { groundHeight, nearestRoad, EDGE } from './layout.js';
import { Vehicle, SPECS, collideStatic, collideVehicles } from './vehicles.js';
import { Helicopter } from './heli.js';
import { Person } from './person.js';
import { Input } from './input.js';
import { Sfx } from './sfx.js';
import { Minimap } from './minimap.js';
import { fromPlaza, plazaHomeUrl, plazaPlayer } from './avatarworld.js';
import { Party } from './party.js';
import { Racing } from './race.js';
import { GRID, DRAG, PADS, START } from './track.js';
import { ArenaGames } from './stunts.js';
import { A as ARENA, R as ARENA_R, DERBY_PAD, derbySpots, inArena, onFloor } from './arenamap.js';

const IS_XBOX = /Xbox/i.test(navigator.userAgent || '');
const IS_TOUCH = matchMedia('(pointer: coarse)').matches && !IS_XBOX;
const gfx = new URLSearchParams(location.search).get('gfx');
const LOW = gfx ? gfx === 'low' : IS_XBOX || IS_TOUCH;
const MPH = 0.44704;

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
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 9000);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));
{
  const sky = new Sky(); sky.scale.setScalar(8000);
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
scene.fog = new THREE.FogExp2(0xb4c8de, 0.00038);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6a6458, 0.45));
const sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
sun.castShadow = !LOW;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 700 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// ---------- the world
const city = buildCity(scene, { low: LOW });
const vehicles = [];
const add = (type, spot, color) => { const v = new Vehicle(type, scene, { x: spot.x, z: spot.z, heading: spot.facing ?? 0, color }); vehicles.push(v); return v; };
const L = city.lot.spaces;
[['sports', 0xffc300], ['police'], ['pickup', 0x2f6db5], ['fire'], ['sports', 0xd62828], ['moto', 0x1f1f1f],
  ['suv', 0x2d6a4f], ['van'], ['ambulance'], ['moto', 0xc1121f], ['pickup', 0xf1f1f1], ['suv', 0x22252a]].forEach(([t, c], i) => add(t, L[i], c));
add('police', { x: city.police.x - 6, z: city.police.z, facing: 0 });
add('police', { x: city.police.x + 6, z: city.police.z, facing: 0 });
add('fire', { x: city.fire.x - 8, z: city.fire.z - 2, facing: 0 });
add('fire', { x: city.fire.x + 8, z: city.fire.z - 2, facing: 0 });
add('ambulance', { x: city.hospital.x - 4, z: city.hospital.z, facing: 0 });
add('ambulance', { x: city.hospital.x + 4, z: city.hospital.z, facing: 0 });
for (const b of city.school.buses) add('bus', b);
for (const t of city.construction.trucks) add('dump', t);
for (const s of city.truckstop.semis) add('semi', s, s === city.truckstop.semis[0] ? 0x1d4e89 : 0xc1121f);
city.farms.forEach((f, i) => { add('tractor', f.tractor, i % 3 === 2 ? 0xc1121f : undefined); if (i % 2 === 0) add('pickup', f.pickup, [0x8c2f39, 0x5c6b73, 0xb08d57][i % 3]); });
for (const p of city.parked) add(p.type, p, p.type === 'van' ? [0xf4f5f7, 0x3a86ff, 0x6c757d][Math.floor(Math.abs(p.x) % 3)] : [0x22252a, 0x8d99ae, 0x7f1d1d, 0x2d6a4f][Math.floor(Math.abs(p.z) % 4)]);
// the Speedway's race cars, lined up on the pit apron (friends race in these)
const raceCars = [0xe5383b, 0x3a86ff, 0xffbe0b, 0x2ec4b6, 0x8338ec, 0xfb5607, 0x06d6a0, 0xff006e].map((c, k) => add('sports', { x: 772 + k * 19, z: 622.5, facing: Math.PI / 2 }, c));
// the Monster Arena's pits: monster trucks and derby cars
const monsters = [0x1d4ed8, 0x16a34a, 0xdc2626, 0x9333ea, 0xf59e0b, 0x111111].map((c, k) => add('monster', { x: ARENA.x - 64 + (k % 3) * 14 + (k >= 3 ? 86 : 0), z: 700, facing: 0 }, c));
const derbyCars = [0xe76f51, 0x2a9d8f, 0xe9c46a, 0x8d99ae, 0x6d597a, 0x588157].map((c, k) => { const v = new Vehicle('derby', scene, { x: ARENA.x - 62 + (k % 3) * 10 + (k >= 3 ? 90 : 0), z: 640, heading: 0, color: c, num: [7, 13, 21, 42, 69, 88][k] }); vehicles.push(v); return v; });
const helis = [new Helicopter(scene, city.hospital.pad, 0), new Helicopter(scene, city.heliport.pad, 0)];

const person = new Person(scene);
person.place(city.lot.start.x, city.lot.start.z, city.lot.start.facing);

const input = new Input();
if (IS_TOUCH) input.enableTouch();
const sfx = new Sfx();

// places on the map
const places = [
  { x: city.lot.start.x, z: city.lot.start.z, color: '#e5383b', icon: '🚗', label: 'Car Lot' },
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
  ...city.farms.map((f) => ({ x: f.x, z: f.z, color: '#a8322a', icon: '', label: '' })),
];
const map = new Minimap(places);
const racing = new Racing({ scene, sw: city.speedway, hooks: {
  flash: (t, d) => flash(t, d),
  beep: (f, d) => sfx.beep(f, d),
  board: (lines) => city.speedway.board(lines),
} });
const games = new ArenaGames({ scene, arena: city.arena, hooks: {
  flash: (t, d) => flash(t, d),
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
  onGameStart: (g, role, idx) => gameStart(g, role, idx),
  onCaught: () => caught(),
  onKicked: () => { if (P.mode === 'drive') { forceOut(); flash('Your friend got in first!'); } },
  onGame: (g) => partyRace(g),
  score: () => games.score,
  hp: () => (P.vehicle && P.vehicle.derby ? P.vehicle.hp : 0),
} });

// ---------- you: on foot, driving, flying the helicopter, or in the wingsuit
const P = { mode: 'foot', vehicle: null, heli: null, camYaw: city.lot.start.facing, camPitch: 0.18, lookYaw: 0, lookT: 0, far: false };
const $ = (id) => document.getElementById(id);
const ui = { tag: $('veh-tag'), prompt: $('prompt'), speedo: $('speedo'), spd: $('spd'), gear: $('gear'), help: $('help'), start: $('start'), home: $('home'), siren: $('t-siren'), act: $('t-act') };
const key = (k, pad, touch) => (input.usedPad && !IS_TOUCH ? pad : IS_TOUCH ? touch : k);
if (fromPlaza()) { ui.home.classList.remove('hidden'); ui.home.href = plazaHomeUrl(); }

let started = false;
function begin() { if (started) return; started = true; ui.start.classList.add('hidden'); sfx.start(); }
$('go').addEventListener('click', begin);
$('go').focus();
$('mapwrap').addEventListener('pointerdown', () => map.toggle());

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
  for (const h of helis) {
    if (!h.landed || h.state === 'auto' || h.remote) continue;
    const d = Math.hypot(h.pos.x - person.pos.x, h.pos.z - person.pos.z);
    if (d < 6.5 && Math.abs(h.pos.y - 1.81 - person.pos.y) < 2 && d - 4 < bd) { best = h; bd = d - 4; }
  }
  return best;
}

function enter(v) {
  if (v instanceof Helicopter) {
    P.mode = 'heli'; P.heli = v; v.board(); person.show(false);
    sfx.door(); P.camYaw = v.heading; P.lookYaw = 0;
    flash('🚁 Space / RT to take off');
    return;
  }
  P.mode = 'drive'; P.vehicle = v; v.driven = true; v.wake();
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
  v.driven = false; v.throttle = 0; v.braking = false;
  party.parked(vehicles.indexOf(v), v);
  P.vehicle = null; P.mode = 'foot';
  sfx.door(); sfx.horn(false); sfx.hydraulic(false);
  P.camYaw = Math.atan2(person.pos.x - v.pos.x, person.pos.z - v.pos.z) + Math.PI;
}

function leaveHeli() {
  const h = P.heli;
  if (h.landed) {
    const d = h.doorPoint();
    person.place(d.x, d.z, h.heading + Math.PI / 2, d.y);
    person.show(true);
    P.mode = 'foot'; h.state = 'parked'; P.heli = null;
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
  if (P.mode === 'drive' && racing.reset(P.vehicle)) { P.camYaw = P.vehicle.heading; return; }
  if (P.mode === 'drive' && inArena(P.vehicle.pos.x, P.vehicle.pos.z) && onFloor(P.vehicle.pos.x - ARENA.x, P.vehicle.pos.z - ARENA.z, -2)) {
    // stuck in the arena: back on your wheels at the nearest spot round the floor
    const v = P.vehicle, s = derbySpots(10).sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z))[0];
    v.resetTo(s.x, s.z, s.heading); P.camYaw = s.heading; return;
  }
  if (P.mode === 'drive') { const r = nearestRoad(P.vehicle.pos.x, P.vehicle.pos.z, P.vehicle.heading); P.vehicle.resetTo(r.x, r.z, r.heading); P.camYaw = r.heading; }
  else if (P.mode === 'foot') {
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
plazaPlayer().then((p) => { if (p && p.name && !myName) myName = p.name; }).catch(() => {});
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function partyOpen() { return !partyEl.classList.contains('hidden'); }
function openParty() { partyMsg.textContent = ''; renderParty(); partyEl.classList.remove('hidden'); setTimeout(() => partyEl.querySelector('button, input')?.focus(), 30); }
function closeParty() { partyEl.classList.add('hidden'); document.activeElement?.blur?.(); }
function renderParty() {
  if (!party.active) {
    partyBody.innerHTML = `<label for="p-name">Your name</label><input id="p-name" maxlength="14" autocomplete="off" value="${esc(myName)}" placeholder="Your name">
      <button id="p-create" class="primary">Start a party</button>
      <div class="or">or join a friend's party</div>
      <label for="p-code">Party code</label><input id="p-code" maxlength="4" autocomplete="off" placeholder="ABCD">
      <button id="p-join">Join</button><button id="p-close">Close</button>`;
  } else {
    const host = party.isHost, g = party.game;
    partyBody.innerHTML = `<div>Party code (tell your friends):</div><div class="room-code">${party.code.split('').map((c) => `<span>${c}</span>`).join('')}</div>
      <div class="plist">${party.players.map((p, i) => `<div><span class="dot" style="background:${party.colorOf(p.id)}"></span>${i === 0 ? '⭐ ' : ''}${esc(p.name)}${p.id === party.id ? ' (you)' : ''}</div>`).join('')}</div>
      ${host ? `<button id="p-tag" class="game">🏷️ Play Tag</button><button id="p-cops" class="game">🚓 Play Cops &amp; Robbers</button><button id="p-race" class="game">🏁 Race (3 laps)</button><button id="p-drag" class="game">🚦 Drag race</button><button id="p-derby" class="game">💥 Demolition derby</button><button id="p-stunts" class="game">🔥 Monster truck stunts</button>${g ? '<button id="p-free">🚗 Stop the game (free drive)</button>' : ''}`
        : `<div class="or">${g ? 'Game on!' : `Waiting for ${esc(party.players[0]?.name || 'the host')} to pick a game…`}</div>`}
      <button id="p-leave">Leave party</button><button id="p-close">Close</button>`;
  }
  const on = (id, f) => { const el = partyBody.querySelector('#' + id); if (el) el.onclick = f; };
  const nameNow = () => { const n = (partyBody.querySelector('#p-name')?.value || '').trim().slice(0, 14) || 'Player'; myName = n; try { localStorage.setItem('carworld:name', n); } catch {} return n; };
  const busy = async (f) => { partyMsg.textContent = 'Connecting…'; try { await f(); partyMsg.textContent = ''; renderParty(); partyEl.querySelector('button')?.focus(); } catch (e) { partyMsg.textContent = e.message || 'Could not connect'; } };
  on('p-create', () => busy(() => party.create(nameNow())));
  on('p-join', () => { const c = (partyBody.querySelector('#p-code').value || '').trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { partyMsg.textContent = 'The code is 4 letters'; return; } busy(() => party.join(c, nameNow())); });
  on('p-tag', () => { party.startGame('tag'); closeParty(); });
  on('p-cops', () => { if (party.players.length < 2) { partyMsg.textContent = 'You need at least 2 players'; return; } party.startGame('cops'); closeParty(); });
  on('p-race', () => { party.startGame('race'); closeParty(); });
  on('p-drag', () => { party.startGame('drag'); closeParty(); });
  on('p-derby', () => { if (party.players.length < 2) { partyMsg.textContent = 'You need at least 2 players (or try the DERBY pad on your own)'; return; } party.startGame('derby'); closeParty(); });
  on('p-stunts', () => { party.startGame('stunts'); closeParty(); });
  on('p-free', () => { party.startGame(null); racing.end(true); games.end(true); renderParty(); });
  on('p-leave', () => busy(() => party.leave()));
  on('p-close', closeParty);
}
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
  else if (m === 'heli') { const h = P.heli; Object.assign(me, { x: h.pos.x, y: h.pos.y, z: h.pos.z, hd: h.heading, sp: h.speed, rpm: +h.rpm.toFixed(2), ld: h.landed ? 1 : 0, b: +h.bank.toFixed(2) }); }
  else if (m === 'fly') Object.assign(me, { x: person.pos.x, y: person.pos.y, z: person.pos.z, hd: person.flyYaw, sp: Math.hypot(person.vel.x, person.vel.z), ch: person.chute ? 1 : 0, g: +person.flyGamma.toFixed(2), b: +person.flyBank.toFixed(2) });
  else Object.assign(me, { x: person.pos.x, y: person.pos.y, z: person.pos.z, hd: person.facing, sp: person.speed });
  for (const k of ['x', 'y', 'z']) me[k] = +me[k].toFixed(2);
  me.hd = +me.hd.toFixed(3); me.sp = +(me.sp || 0).toFixed(2);
  if (racing.progress != null) me.rp = +racing.progress.toFixed(1);
  if (P.vehicle && P.vehicle.derby) me.hp = Math.round(P.vehicle.hp);
  if (party.game?.kind === 'stunts') me.fs = games.score;
  return me;
}

// ---------- loop
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
camera.position.set(person.pos.x, 3, person.pos.z + 6);
let hornOn = false, actMoving = false;
let fps = 60;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const s = input.poll();
  if (!started && s.any && !partyOpen()) begin();
  if (partyOpen()) { partyNav(s); for (const k of ['use', 'siren', 'action', 'reset', 'camera', 'map', 'horn', 'party']) s[k] = false; s.throttle = s.brake = s.steer = s.moveX = s.moveY = s.climb = s.sink = 0; s.handbrake = false; }
  else if (s.party && started) openParty();
  // games: the cops (or whoever is IT) wait while the others get a head start
  const G = party.game;
  if (G && !G.over && (G.hold || 0) > 0 && (G.kind === 'cops' ? G.roles[party.id] === 'cop' : G.it === party.id)) { s.throttle = s.climb = 0; s.moveX = s.moveY = 0; s.use = false; }
  if (racing.hold || games.hold || (G && G.kind === 'stunts' && (G.hold || 0) > 0)) { s.throttle = 0; s.use = false; }
  if (P.vehicle && P.vehicle.dead) { s.throttle = s.brake = s.steer = 0; }
  let v = P.vehicle;

  if (started) {
    if (s.map) map.toggle();
    if (s.use) {
      if (P.mode === 'drive') exitVehicle();
      else if (P.mode === 'heli') leaveHeli();
      else if (P.mode === 'foot') { const n = nearest(); if (n) enter(n); }
    }
    if (v && s.siren && v.spec.siren) { v.siren = [2, 0, 3, 1][v.siren]; sfx.click(); }
    if (v && s.action && v.type === 'monster') v.hop();
    else if (v && s.action && v.spec.action) { v.action = !v.action; }
    if (s.reset) reset();
    if (s.camera) P.far = !P.far;
    v = P.vehicle;      // (may have just got in or out)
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
  const aiKey = racing.ais.length + ':' + (racing.ais[0]?.group.id || 0) + ':' + games.aiVer;
  if (aiKey !== lastAiKey) { lastAiKey = aiKey; all = racing.ais.length || games.ais.length ? vehicles.concat(racing.ais, games.ais) : vehicles; }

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
    veh.group.visible = d < (LOW ? 220 : 340) || !!veh.remote;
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

  // ---- you
  if (P.mode === 'foot') person.update(dt, started ? s.moveX : 0, started ? s.moveY : 0, s.run, P.camYaw);
  else if (P.mode === 'fly') {
    // (the button press that got you out of the helicopter doesn't count: let go first)
    const pressing = s.use || s.climb > 0.5;
    if (!pressing) P.pullReady = true;
    const ev = person.fly(dt, { pitch: -s.moveY, steer: s.steer, pull: P.pullReady && pressing });
    if (ev === 'chute') sfx.chute();
    if (ev === 'land') { P.mode = 'foot'; flash(`Landed! Flew ${Math.round(person.flyDist * 3.28084)} ft`); }
  }

  // ---- friends
  if (party.active) {
    party.tick(dt, snapshot());
    const meC = P.mode === 'drive' ? { m: 'drive', circles: P.vehicle.circles([]) } : { m: P.mode, x: person.pos.x, z: person.pos.z };
    party.checkTouches(dt, meC);
  }

  // ---- camera: behind whatever you're in; drag / right stick looks around, then it springs back
  let focus, followYaw, C, moving;
  if (P.mode === 'drive') { focus = v.pos; followYaw = v.heading; C = v.spec.cam; moving = Math.abs(v.speed) > 1; }
  else if (P.mode === 'heli') { focus = P.heli.pos; followYaw = P.heli.heading; C = { dist: 20, height: 7 }; moving = !P.heli.landed; }
  else if (P.mode === 'fly') { focus = person.pos; followYaw = person.flyYaw; C = person.chute ? { dist: 12, height: 5 } : { dist: 8, height: 3 }; moving = true; }
  else { focus = person.pos; followYaw = person.facing; C = { dist: 5.2, height: 2 }; moving = person.speed > 0.3; }
  if (s.lookX || s.lookY) { P.lookYaw -= s.lookX; P.camPitch = THREE.MathUtils.clamp(P.camPitch + s.lookY, -0.1, 1.1); P.lookT = 1.5; }
  P.lookT -= dt;
  if (P.lookT < 0 && moving) { P.lookYaw *= Math.exp(-dt * 2.5); P.camPitch += ((P.mode === 'foot' ? 0.2 : 0.16) - P.camPitch) * Math.min(1, dt * 2); }
  let dy = followYaw - P.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (moving || P.mode === 'foot') P.camYaw += dy * Math.min(1, dt * (P.mode === 'foot' ? 2.2 : 4));
  const yaw = P.camYaw + P.lookYaw;
  const portrait = camera.aspect < 1 ? 1.35 : 1;
  const spd = P.mode === 'drive' ? Math.abs(v.speed) : P.mode === 'heli' ? Math.abs(P.heli.speed) : 0;
  const dist = C.dist * portrait * (P.far ? 1.6 : 1) + Math.min(3, spd * 0.04);
  camTarget.set(focus.x, focus.y + (P.mode === 'foot' ? 1.5 : C.height * 0.45), focus.z);
  camPos.set(focus.x - Math.sin(yaw) * dist * Math.cos(P.camPitch), focus.y + C.height * 0.5 + Math.sin(P.camPitch) * dist, focus.z - Math.cos(yaw) * dist * Math.cos(P.camPitch));
  // in the arena, keep the camera inside the wall (not up in the stands)
  if (inArena(focus.x, focus.z) && onFloor(focus.x - ARENA.x, focus.z - ARENA.z, 1) && !onFloor(camPos.x - ARENA.x, camPos.z - ARENA.z, 1.5)) {
    let lo = 0, hi = 1;
    for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2, x = focus.x + (camPos.x - focus.x) * m, z = focus.z + (camPos.z - focus.z) * m; if (onFloor(x - ARENA.x, z - ARENA.z, 1.5)) lo = m; else hi = m; }
    camPos.x = focus.x + (camPos.x - focus.x) * lo; camPos.z = focus.z + (camPos.z - focus.z) * lo; camPos.y += (1 - lo) * 4;
  }
  camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z) + 0.6);
  camera.position.lerp(camPos, Math.min(1, dt * 10));
  camera.lookAt(camTarget);
  if (window.CW && CW.view) { camera.position.copy(CW.view.pos); camera.lookAt(CW.view.look); }   // (testing: a fixed view)
  const fov = (camera.aspect < 1 ? 72 : 62) + Math.min(14, spd * 0.22) + (P.mode === 'fly' && !person.chute ? Math.min(12, person.flySpeed * 0.25) : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }

  // sun follows you so shadows stay sharp nearby
  sun.position.copy(focus).addScaledVector(SUN_DIR, 300);
  sun.target.position.copy(focus);

  // ---- sound
  let sirenFrom = null, sd = Infinity;
  for (const veh of vehicles) if (veh.siren >= 2) { const d = veh === v ? 0 : veh.pos.distanceTo(camera.position); if (d < sd) { sd = d; sirenFrom = veh; } }
  let loudHeli = null, hd = Infinity;
  for (const hh of helis) if (hh.on) { const d = hh === P.heli ? 0 : hh.pos.distanceTo(camera.position); if (d < hd) { hd = d; loudHeli = hh; } }
  const wind = P.mode === 'fly' ? (person.chute ? 0.12 : Math.min(0.5, person.flySpeed / 70)) : 0;
  sfx.update(dt, started && P.mode === 'drive' ? v : null, { walk: P.mode === 'foot' ? person.speed / 6.5 : 0, sirenFrom, sirenDist: sd, heli: loudHeli, heliDist: hd, wind });

  // ---- map
  const me = P.mode === 'drive' ? { x: v.pos.x, z: v.pos.z, heading: v.heading } : P.mode === 'heli' ? { x: P.heli.pos.x, z: P.heli.pos.z, heading: P.heli.heading } : { x: person.pos.x, z: person.pos.z, heading: P.mode === 'fly' ? person.flyYaw : person.facing };
  me.heading = yaw;   // the map turns with the camera
  const friends = [...party.remotes.values()].filter((r) => r.cur).map((r) => ({ x: r.pos.x, z: r.pos.z, color: party.colorOf(r.id), it: party.game?.kind === 'tag' && party.game.it === r.id }));
  map.draw(me, P.mode === 'heli' || P.mode === 'fly' ? 900 : spd > 25 ? 600 : 380, all, helis, friends);

  hud(dt, s);
  renderer.render(scene, camera);
}

const bannerEl = $('banner'), rosterEl = $('roster'), lightsEl = $('lights');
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
function hud(dt) {
  const v = P.vehicle;
  const own = racing.status(v) || games.status(v), ps = party.status();
  const st = ps && !(party.game && !party.game.over && (racing.active || games.active)) ? ps : own || ps;
  bannerEl.classList.toggle('hidden', !st);
  if (st) {
    $('banner-title').textContent = st.title; $('banner-sub').textContent = st.sub || '';
    bannerEl.className = st.over ? 'over' : st.me || st.role === 'it' ? 'it' : st.role === 'cop' ? 'cop' : st.role === 'robber' ? 'robber' : '';
  }
  rosterEl.classList.toggle('hidden', !party.active);
  if (party.active) {
    const g = party.game;
    rosterEl.innerHTML = `<div style="opacity:.7;font-size:11px">PARTY ${party.code}</div>` + party.players.map((p) => {
      let extra = '';
      if (g && g.kind === 'tag') extra = (g.it === p.id ? ' 🏷️' : '') + ` <span style="opacity:.7">${Math.round(g.itTime?.[p.id] || 0)}s</span>`;
      if (g && g.kind === 'cops') extra = g.roles[p.id] === 'cop' ? ' 🚓' : g.caught[p.id] ? ' 🔒' : ' 💰';
      return `<div><span class="dot" style="background:${party.colorOf(p.id)}"></span>${esc(p.name)}${extra}</div>`;
    }).join('');
  }
  lightsHud();
  ui.siren.classList.toggle('hidden', !(v && v.spec.siren));
  ui.act.classList.toggle('hidden', !(v && v.spec.action));
  const alt = (y) => Math.max(0, Math.round(y * 3.28084));
  if (P.mode === 'drive') {
    ui.tag.innerHTML = `${v.spec.name}<small>${v.spec.note}</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.abs(v.speed) / MPH);
    ui.gear.textContent = v.speed < -0.3 ? 'R' : Math.abs(v.speed) < 0.3 ? 'N' : 'D' + Math.max(1, sfx.gear);
    ui.help.innerHTML = key('↑ gas · ↓ brake/reverse · ← → steer · Space skid<br>E hop out · ' + (v.spec.siren ? 'Q siren · ' : '') + (v.spec.action ? `F ${v.spec.action.toLowerCase()} · ` : '') + 'H horn · M map · R back on the road',
      'RT gas · LT brake · stick steers · B skid<br>Y hop out · ' + (v.spec.siren ? 'X siren · ' : '') + (v.spec.action ? `RB ${v.spec.action.toLowerCase()} · ` : '') + 'LB horn · View map · Menu back on the road', '');
  } else if (P.mode === 'heli') {
    const hh = P.heli;
    ui.tag.innerHTML = `Helicopter<small>${hh.landed ? 'Landed' : 'Flying'} · ${alt(hh.pos.y - hh.floor() - 1.81)} ft up</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.abs(hh.speed) / MPH); ui.gear.textContent = '🚁';
    ui.help.innerHTML = key('↑ ↓ fly forward / back · ← → turn · Space up · Shift down<br>E ' + (hh.landed ? 'step out' : 'jump out in the wingsuit') + ' · M map',
      'Stick flies · RT up · LT down<br>Y ' + (hh.landed ? 'step out' : 'jump out') + ' · View map', '');
  } else if (P.mode === 'fly') {
    ui.tag.innerHTML = `${person.chute ? 'Parachute' : 'Wingsuit'}<small>${alt(person.pos.y - groundHeight(person.pos.x, person.pos.z))} ft up</small>`;
    ui.speedo.classList.remove('hidden');
    ui.spd.textContent = Math.round(Math.hypot(person.vel.x, person.vel.z) / MPH); ui.gear.textContent = person.chute ? '🪂' : '🦅';
    ui.help.innerHTML = key(person.chute ? '← → steer the parachute' : '↓ dive · ↑ flare · ← → turn · E opens the parachute', person.chute ? 'Stick steers' : 'Stick: down dives, up flares · Y parachute', '');
  } else {
    ui.tag.innerHTML = 'On foot<small>Walk up to any vehicle or helicopter</small>';
    ui.speedo.classList.add('hidden');
    ui.help.innerHTML = key('Arrows / WASD walk · Shift runs · M map · R back to the street', 'Left stick walks · View map · Menu back to the street', '');
  }
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) ui.prompt.classList.add('hidden'); }
  else if (P.mode === 'foot' && started) {
    const n = nearest();
    if (n) { ui.prompt.innerHTML = `<kbd>${key('E', 'Y', 'IN / OUT')}</kbd>${n instanceof Helicopter ? 'Fly the Helicopter' : (n.parts.seat ? 'Ride the ' : 'Drive the ') + n.spec.name}`; ui.prompt.classList.remove('hidden'); }
    else ui.prompt.classList.add('hidden');
  } else ui.prompt.classList.add('hidden');
}
frame();

// for testing from the console
window.CW = { games, monsters, derbyCars, input, racing, raceCars, all: () => all, vehicles, helis, person, P, SPECS, enter, exitVehicle, leaveHeli, scene, camera, sfx, city, map, renderer, party, fps: () => fps };
