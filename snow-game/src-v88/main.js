// Game setup and main loop.
import * as THREE from 'three';
import { Terrain, BASE_Z, LODGE, lodgeToWorld, worldToLodge, RIDGE_TOP, EXPRESS_TOP, LIFT_BOTTOMS, BACKSIDE_TOP, WORLD, BACKCOUNTRY, SUMMIT } from './terrain.js';
import { SnowmoFleet, SnowmoRide, SLED_TRICKS, passengerPose } from './snowmo.js';
import { setupSky, buildRange, buildLodge } from './scenery.js';
import { Rider } from './rider.js';
import { TrickTracker } from './tricks.js';
import { Input } from './input.js';
import { ChaseCam } from './camera.js';
import { Hud, fmtTime } from './hud.js';
import { Chairlift } from './lift.js';
import { Recorder, Replayer } from './replay.js';
import { TrailMap } from './trailmap.js';
import { BTN, GRAB_NAMES } from './input.js';
import { Npcs } from './npcs.js';
import { Helicopter } from './heli.js';
import { Achievements } from './achievements.js';
import { Race, fmtRace } from './race.js';
import { LongJump } from './longjump.js';
import { Music } from './music.js';
import { LONG_JUMP } from './terrain.js';
import { YETI, PIPE } from './terrain.js';
import { SKI_GRABS } from './rider.js';
import { TreeLOD } from './trees.js';
import { SbxRace } from './sbx.js';
import { Net, newCode, LETTERS, MAX_PLAYERS, dayClock } from './net.js';
import { RideTogether } from './ride.js';
import { Sfx } from './sfx.js';
import { IS_TOUCH, TouchControls } from './touch.js';
import { CHARACTERS, CHAR_BY_ID, applyLook, freeCharacter, charOf, cssColor, addPlazaCharacter, addFamilyCharacter, isPlazaChar } from './characters.js';
import { Lodge } from './lodge.js';
import { Wardrobe, wearGear, SLOTS, ITEM as ITEM_BY_ID, gearModelsReady } from './gear.js';
import { preloadModel, setLowModels, useModel } from './skinrig.js';
import { plazaPlayer, fromPlaza, plazaChoices, plazaHomeUrl, plazaParty, familyPartyCode, awayFromFamily, backWithFamily, isFamilyParty, lookModel } from './avatarworld.js';
import { setLowTextures } from './art.js';
import { SnowTracks } from './tracks.js';
import { FriendMarkers } from './friendmarkers.js';
import { RELIC_COUNT } from './mine.js';
import { LetterHunt, LetterHud, WORD } from './letters.js';
import { SledRun, SLEDS, SLED_KINDS } from './sled.js';
import { Creatures } from './creatures.js';
import { DayNight } from './daynight.js';
import { Weather } from './weather.js';
import { Reel, LodgeTVs, packHighlight, unpackHighlight } from './lodgetv.js';
const friendMarks = new FriendMarkers(document.body);
import { Lobby } from './lobby.js';
import { MenuNav } from './menunav.js';
import { Comps, COMPS, COMP_BY_ID, PRIZES, FINISH_PRIZE, ACH_PRIZE, fmtValue, ordinal, money } from './comps.js';

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
// Xbox (Edge on the console): lighter graphics so it stays smooth. ?gfx=high / ?gfx=low override.
const IS_XBOX = /Xbox/i.test(navigator.userAgent || '');
const gfxParam = new URLSearchParams(location.search).get('gfx');
const LOW_GFX = gfxParam ? gfxParam === 'low' : IS_XBOX || IS_TOUCH;     // phones too
// low graphics: smaller textures and lighter rider models (must be set before anything loads)
setLowTextures(LOW_GFX); setLowModels(LOW_GFX);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_GFX });
renderer.setPixelRatio(LOW_GFX ? 1 : Math.min(2, window.devicePixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !LOW_GFX;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;

// if the graphics chip resets (Xbox when it runs short of memory), reload cleanly instead of coming back
// half-drawn (all-white materials); your records, money and settings are saved in the browser
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  const n = document.createElement('div'); n.className = 'gfx-reset'; n.textContent = 'Graphics reset, reloading…'; document.body.appendChild(n);
  setTimeout(() => location.reload(), 1500);
});
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 15000);

// sky, sunlight and haze
const { sun: SUN_DIR } = setupSky(scene, renderer, { elevation: 30, azimuth: 205, low: LOW_GFX });
scene.fog = new THREE.FogExp2(0xa9c3e0, 0.00038);
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x7a8aa8, 0.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 4.2);
sun.castShadow = !LOW_GFX;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const SUN_OFFSET = SUN_DIR.clone().multiplyScalar(150);

// lifts (defined first so the forest leaves their lines open)
const LIFTS = [
  { name: 'Summit Express', bottom: new THREE.Vector3(LIFT_BOTTOMS.express.x, 0, LIFT_BOTTOMS.express.z), top: new THREE.Vector3(EXPRESS_TOP.x, 0, EXPRESS_TOP.z), speed: 13 },
  { name: 'Ridge Lift', bottom: new THREE.Vector3(LIFT_BOTTOMS.ridge.x, 0, LIFT_BOTTOMS.ridge.z), top: new THREE.Vector3(RIDGE_TOP.x, 0, RIDGE_TOP.z + 6), speed: 10 },
  { name: 'Backside Lift', bottom: new THREE.Vector3(LIFT_BOTTOMS.backside.x, 0, LIFT_BOTTOMS.backside.z), top: new THREE.Vector3(BACKSIDE_TOP.x, 0, BACKSIDE_TOP.z), speed: 10 },
];
const terrain = new Terrain(scene, { sunDir: SUN_DIR, shadowRes: LOW_GFX ? 1.5 : 1.0, treeSpacing: LOW_GFX ? 12 : 9.5, liftLines: LIFTS.map(l => [l.bottom, l.top]) });
buildRange(scene, terrain);
// detailed pine models for the trees near the camera
const treeLod = new TreeLOD(scene, terrain, { radius: LOW_GFX ? 60 : 115, max: LOW_GFX ? 300 : 900 });
// day and night: a 24-minute day off the real clock (everyone in a party sees the same time), moon, stars, run lamps
const dayNight = new DayNight(scene, renderer, terrain, { sun, hemi, sunDir: SUN_DIR, low: LOW_GFX });
dayClock.get = () => dayNight.offset; dayClock.set = (off) => dayNight.setOffset(off);     // (parties follow the host's time of day)
// weather: sunny, cloudy, snow, blizzards (off the real clock too), falling snow, avalanches after storms
const weather = new Weather(scene, terrain, dayNight, { low: LOW_GFX });
const lodgeOutside = buildLodge(scene, terrain, LODGE.x, LODGE.z, LODGE.yaw);
for (const dx of [-12, -4, 4, 12]) for (const dz of [-5.5, 5]) { const o = lodgeToWorld(dx, dz); terrain.addObstacle(o.x, o.z, 6.2, 13, 'lodge'); }   // (32 x 24 m)
const lifts = LIFTS.map(l => new Chairlift(scene, terrain, l.bottom, l.top, { name: l.name, speed: l.speed }));
let curLift = lifts[0];
const trailMap = new TrailMap(terrain, lifts);
document.getElementById('map-wrap').appendChild(trailMap.canvas);
// tap the trail map on the lift to see it big (tap again to shrink it): phones' screens are small
document.getElementById('map-panel').addEventListener('click', () => document.getElementById('lift-ui').classList.toggle('map-big'));

const rider = new Rider(scene, terrain);
rider.isPlayer = true;      // (the mine takes over the ground for you while you're in it)
// gear from the lodge shop (saved in this browser), and the inside of the lodge
const wardrobe = new Wardrobe();
const lodge = new Lodge(scene, terrain, LODGE, lodgeOutside, wardrobe);
const dressUp = () => wearGear(rider, game.char, wardrobe.wear, charOf);
rider.onRig = () => dressUp();
gearModelsReady.then(() => dressUp());     // (Meshy helmet and goggles replace the built-in ones)
rider.lifts = lifts;        // chairs you can hit
const heli = new Helicopter(scene);
const race = new Race(scene, terrain);
const sbx = new SbxRace(scene, terrain);    // snowboard cross: you and 5 bots out of the start gate
const net = new Net();                      // online snowboard cross with friends (room codes)
const rideNet = new Net();                  // riding the mountain together (its own room)
const ride = new RideTogether(scene, terrain, rideNet);
// deer, elk, bears and (at night) the yeti in the backcountry; bats in the mines
const creatures = new Creatures(scene, terrain, { low: LOW_GFX });
try { if (localStorage.getItem('snowNames') === '0') ride.setShowNames(false); } catch {}
const longJump = new LongJump(terrain);
// background music (original pop-punk): starts on the first click / key / controller press (browser rule)
const music = new Music();
const musicBtns = [document.getElementById('btn-music'), document.getElementById('btn-music-lift')];
function showMusicState() { for (const b of musicBtns) b.classList.toggle('on', music.enabled); }
function toggleMusic() { music.toggle(); showMusicState(); }
for (const b of musicBtns) b.onclick = (e) => { e.stopPropagation(); toggleMusic(); };
showMusicState();
// sound effects (own on/off: 🔊 button or B)
const sfx = new Sfx();
const sfxBtns = [document.getElementById('btn-sfx'), document.getElementById('btn-sfx-lift')];
function showSfxState() { for (const b of sfxBtns) b.classList.toggle('on', sfx.enabled); }
function toggleSfx() { sfx.toggle(); showSfxState(); }
for (const b of sfxBtns) b.onclick = (e) => { e.stopPropagation(); toggleSfx(); };
showSfxState();
const kickMusic = () => { music.start(); sfx.start(); };
window.addEventListener('pointerdown', kickMusic);
window.addEventListener('keydown', (e) => { if (e.code !== 'KeyN' && e.code !== 'KeyB') kickMusic(); });
const ach = new Achievements(document.getElementById('ach-toast'));
// competitions at the lodge, and the money you win (saved in this browser)
const comps = new Comps();
const cashToastEl = document.getElementById('cash-toast');
let cashToastT = 0;
function showCash() { for (const el of document.querySelectorAll('.cash-amt')) el.textContent = money(comps.cash); }
comps.onCash = (n) => { showCash(); cashToastEl.innerHTML = `+${money(n)}<small>💰 ${money(comps.cash)}</small>`; cashToastEl.classList.remove('hidden'); cashToastT = 3; };
ach.onUnlock = () => comps.addCash(ACH_PRIZE);
showCash();
// other skiers and snowboarders, on the runs and on the chairs
const npcs = new Npcs(scene, terrain, {
  count: LOW_GFX ? 7 : 14, lifts, laneEntrance,
  playerChair: () => (game.mode === 'liftwait' || game.mode === 'lift') ? { lift: curLift, index: chairIdx } : null,
});
const ghost = new Rider(scene, terrain);        // model used for highlight replays
const recorder = new Recorder();
const replayer = new Replayer(ghost);
// the lodge TVs: the session's top 10 highlights, yours and your friends', each with the rider's name
const reel = new Reel();
const lodgeTVs = new LodgeTVs(lodge, scene, renderer, terrain, reel, { spots: lodge.tvSpots, makeGhost: () => new Rider(scene, terrain), low: LOW_GFX });
recorder.onHighlight = (h) => {
  if (!reel.wants(h.points)) return;
  reel.add(h, racerName() || 'You');
  if (ride.active) rideNet.send('hl', { ...packHighlight(h), who: racerName() || 'A friend' });
};
const tricks = new TrickTracker();
const smTricks = new TrickTracker();     // tricks on the snowmobile
const input = new Input();
const touch = IS_TOUCH ? new TouchControls(input) : null;
const chase = new ChaseCam(camera, terrain);
const hud = new Hud();

// soft dark spot under the rider when live shadows are off (Xbox / low graphics)
const blob = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(20,30,60,0.55)'); grd.addColorStop(1, 'rgba(20,30,60,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.visible = LOW_GFX;
  scene.add(m);
  return m;
})();

// ---------- tracks in the snow (yours and friends' last all session; the skiers' fade out sooner) ----------
// ---------- The Mines ----------
const mine = terrain.mine;
const MINE_RUN = { id: 'mines', name: 'The Mines', diff: 'black' };
const CAVE_RUN = { id: 'icecave', name: 'The Ice Cave', diff: 'black' };
const mineLight = new THREE.PointLight(0xffa04a, 0, 26, 1.7);      // torchlight on you underground
scene.add(mineLight);
const smoothstepK = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let mineBest = 0;
try { mineBest = +localStorage.getItem('snowMineBest') || 0; } catch {}
const mineClockEl = document.createElement('div'); mineClockEl.id = 'mine-clock'; mineClockEl.className = 'hidden'; document.body.appendChild(mineClockEl);
let relicsFound = new Set(), restrictedT = 0;
try { relicsFound = new Set(JSON.parse(localStorage.getItem('snowRelics') || '[]')); } catch {}
// ---------- the letter hunt: SNOW RUNNER spelled out in floating letters around the mountain ----------
const letterHud = new LetterHud();
const letters = new LetterHunt(scene, terrain, lifts, {
  onCollect: (i, isNew, n) => {
    if (!isNew) return;
    game.score += 1000;
    sfx.chime();
    ach.addToSet('letters', i);
    if (n >= WORD.length) {
      letterHud.show(letters.found, i, `You spelled <b>SNOW RUNNER</b>! <span class="prize">+${money(LETTERS_PRIZE)}</span>`, 5.5);
      comps.addCash(LETTERS_PRIZE);
    } else {
      letterHud.show(letters.found, i, `Letter <b>${WORD[i]}</b> found · ${n} of ${WORD.length}`);
    }
  },
});
const LETTERS_PRIZE = 1000;
let lettersIntroShown = false;
// underground: the sun and sky fade out and the torches take over. Runs after dayNight.update (and the weather):
// day/night re-sets these five times a second, and when the mine dimmed them before it, every re-set flashed
// full daylight for a frame (the sky at the end of a tunnel flickered). The levels come from dayNight's own values.
function applyMineLight(dt) {
  const k = mine.dark;
  sun.intensity = dayNight.sunI * (1 - 0.97 * k);
  hemi.intensity = dayNight.hemiI * (1 - 0.8 * k);
  scene.environmentIntensity = dayNight.envI * (1 - 0.86 * k);
  // deep inside, anything behind the rock (the sky) is black
  scene.backgroundIntensity = dayNight.bgI * (1 - 0.995 * smoothstepK(0.5, 0.9, k));
  const who = replayer.active ? replayer.pos : rider.pos;
  const t = k > 0.01 ? mine.nearestTorch(who) : null;
  if (t) { if (mineLight.intensity < 0.01) mineLight.position.set(t.x, t.y, t.z); else mineLight.position.lerp(new THREE.Vector3(t.x, t.y, t.z), 1 - Math.exp(-4 * dt)); }
  mineLight.intensity = 38 * k;
}

const _lgDir = new THREE.Vector3();
function updateLetters(dt) {
  const riding = (game.mode === 'run' || game.mode === 'snowmo' || game.mode === 'sled') && !replayer.active;
  letters.update(dt, camera.position, riding && !game.paused && rider.state !== 'crash' ? rider.pos : null,
    rider.state === 'grind' && !!rider.rail && rider.rail.kind === 'liftcable');
  // the compass: the nearest letter you haven't found, as an arrow relative to where the camera looks
  let guide = null, ang = 0;
  if (riding && !comp && !letters.done) {
    guide = letters.guide(rider.pos);
    if (guide) {
      camera.getWorldDirection(_lgDir);
      const fx = _lgDir.x, fz = _lgDir.z, fl = Math.hypot(fx, fz) || 1, dx = guide.x - rider.pos.x, dz = guide.z - rider.pos.z;
      ang = Math.atan2((dx * -fz + dz * fx) / fl, (dx * fx + dz * fz) / fl);
    }
  }
  letterHud.setMini(letters.found, riding && !comp, guide, ang);
  letterHud.update(dt);
  if (!riding && game.mode === 'menu') letterHud.hide();
}

function updateMine(dt) {
  const run = game.mode === 'run' && !replayer.active;
  const evs = mine.update(dt, camera, rider, run, game.paused);
  if (!run) return;
  for (const ev of evs) {
    if (ev.type === 'relic') {
      const r = ev.relic, isNew = !relicsFound.has(r.id);
      relicsFound.add(r.id);
      try { localStorage.setItem('snowRelics', JSON.stringify([...relicsFound])); } catch {}
      const pts = isNew ? 5000 : 2500;
      game.score += pts;
      hud.popup(`⛏ ${r.name}${isNew ? ' <small>new!</small>' : ''}<span class="pts">relics found: ${relicsFound.size} / ${RELIC_COUNT}</span>`, pts);
      sfx.click();
      ach.unlock('relic');
      ach.addToSet('relics', r.id);
    } else if (ev.type === 'gap') {
      game.score += ev.pts;
      hud.popup(ev.name, ev.pts);
    } else if (ev.type === 'respawn') {
      chase.snap(rider);
    } else if (ev.type === 'cave') {
      hud.popup('🧊 You fell into the Ice Cave! Follow the blue crystals out', 0);
      chase.shake = 0.5;
    } else if (ev.type === 'enter') {
      if (mineBest) hud.popup(`⛏ The Mines · record ${fmtTime(mineBest)}`, 0);
    } else if (ev.type === 'through') {
      const rec = !mineBest || ev.time < mineBest;
      if (rec) { mineBest = ev.time; try { localStorage.setItem('snowMineBest', String(ev.time)); } catch {} }
      hud.popup(`⛏ Through The Mines in ${fmtTime(ev.time)}${rec ? ' <small>new record!</small>' : `<span class="pts">record ${fmtTime(mineBest)}</span>`}`, 3000);
      game.score += 3000;
      ach.unlock('mines');
    }
  }
  // the clock while you're in the mine
  const showClock = run && mine.entered;
  mineClockEl.classList.toggle('hidden', !showClock);
  if (showClock) { const h = `⛏ ${fmtTime(mine.clock)}${mineBest ? `<small>record ${fmtTime(mineBest)}</small>` : ''}`; if (mineClockEl.innerHTML !== h) mineClockEl.innerHTML = h; }
  // riding into the restricted area
  const nearIn = mine.nearEntrance(rider.pos.x, rider.pos.z, 45) && !terrain.under;
  restrictedT = nearIn ? restrictedT + dt : 0;
  if (nearIn && restrictedT > 0 && restrictedT <= dt + 1e-6 && !game.saidRestricted) { game.saidRestricted = true; hud.popup('⚠ Restricted area', 0, true); }
}

// ---------- The Sliding Track (bobsled, skeleton, luge) ----------
const sledRun = new SledRun(scene, terrain.sled, rider);
const sledEl = document.createElement('div'); sledEl.id = 'sled-panel'; sledEl.className = 'hidden'; document.body.appendChild(sledEl);
const sledClockEl = document.createElement('div'); sledClockEl.id = 'sled-clock'; sledClockEl.className = 'hidden'; document.body.appendChild(sledClockEl);
const sledHintEl = document.createElement('div'); sledHintEl.id = 'sled-hint'; sledHintEl.className = 'hidden'; document.body.appendChild(sledHintEl);
let sledBest = {}, sledSel = 0, sledView = 'pick', sledResult = null, sledWallT = 0, sledDownWas = false;
try { sledBest = JSON.parse(localStorage.getItem('snowSledBest') || '{}') || {}; } catch {}
const sledBestAny = () => { const v = SLED_KINDS.map(k => sledBest[k]).filter(Boolean); return v.length ? Math.min(...v) : 0; };
function openSledPick() {
  comp = null; compHudEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden'); sledHintEl.classList.add('hidden');
  menuEl.classList.add('hidden'); lodgeEl.classList.add('hidden'); liftEl.classList.add('hidden'); replayer.stop(); heli.hide(); heliUi.classList.add('hidden');
  if (sledRun.active) { sledRun.stop(); rider.endSled(); }
  const hp = terrain.sled.housePoint(), f = terrain.sled.frame(0);
  rider.reset(hp.clone(), Math.atan2(f.tx, -f.tz)); rider.vel.set(0, 0, 0);
  game.mode = 'sledpick'; sledView = 'pick'; hud.show(false); sledClockEl.classList.add('hidden');
  renderSled();
}
function renderSled() {
  const usePad = !!input.padName || IS_XBOX;
  const cards = SLED_KINDS.map((k, i) => `<button class="comp-card ${i === sledSel ? 'sel' : ''}" data-i="${i}"><span class="comp-icon">${k === 'bob' ? '🛷' : k === 'skeleton' ? '🏃' : '🛌'}</span><b>${SLEDS[k].name}</b>` +
    `<span class="${sledBest[k] ? 'mine' : ''}">${sledBest[k] ? `Best: ${fmtTime(sledBest[k])}` : 'No time yet'}</span></button>`).join('');
  const k = SLED_KINDS[sledSel];
  let head, foot;
  if (sledView === 'result' && sledResult) {
    const r = sledResult;
    head = r.time ? `<div class="sled-time">${SLEDS[r.kind].name}: <b>${fmtTime(r.time)}</b>${r.rec ? ' <span class="mine">new record!</span>' : sledBest[r.kind] ? ` <span class="muted">best ${fmtTime(sledBest[r.kind])}</span>` : ''}</div>`
      : `<div class="sled-time">${SLEDS[r.kind].name}: <b>crashed</b> <span class="muted">${escapeHtml(r.reason || '')}</span></div>`;
    foot = usePad ? '🎮 D-pad pick a sled · <b>A</b> go again · <b>B</b> ride away' : '← → pick a sled · <b>Enter</b> go again · <b>Esc</b> ride away · or click';
  } else {
    head = `<div class="comp-desc">🛷 <b>Sliding Track</b> · pick a sled. ${SLEDS[k].tip}</div>`;
    foot = usePad ? '🎮 D-pad pick · <b>A</b> start · <b>B</b> back outside' : '← → pick · <b>Enter</b> start · <b>Esc</b> back outside · or click';
  }
  sledEl.innerHTML = `${head}<div id="sled-cards">${cards}</div><div class="lodge-foot"><span class="sled-help">${foot}</span>` +
    `<button id="sled-out" class="opt small">${sledView === 'result' ? 'Ride away' : 'Back outside'}</button><button id="sled-go" class="big">${sledView === 'result' ? 'Go again' : 'Start'}</button></div>`;
  sledEl.classList.remove('hidden');
  sledEl.querySelectorAll('.comp-card').forEach(el => el.onclick = () => { const i = +el.dataset.i; if (i === sledSel) startSled(SLED_KINDS[i]); else { sledSel = i; renderSled(); } });
  document.getElementById('sled-go').onclick = () => startSled(SLED_KINDS[sledSel]);
  document.getElementById('sled-out').onclick = () => leaveSled();
}
function startSled(kind) {
  sledEl.classList.add('hidden');
  const hp = terrain.sled.housePoint();
  startRun(hp.clone(), 0);
  game.mode = 'sled'; sledView = 'run'; sledResult = null;
  sledRun.start(kind);
  hud.show(true); hud.setRun({ id: 'sled', name: 'Sliding Track', diff: 'blue' });
  sledClockEl.classList.remove('hidden');
  sledHintEl.innerHTML = IS_TOUCH && !input.padName ? `Tap <b>PUSH</b> to ${kind === 'luge' ? 'pull off' : 'push'} · stick <b>down</b> to ${kind === 'bob' ? 'jump in' : kind === 'luge' ? 'lie back' : 'dive on'} · stick ← → steers · <b>BRAKE</b> in fast turns or you'll flip` : input.padName || IS_XBOX ? `Tap <b>A</b> to ${kind === 'luge' ? 'pull off' : 'push'} · <b>↓</b> to ${kind === 'bob' ? 'jump in' : kind === 'luge' ? 'lie back' : 'dive on'}` : `Tap <b>Space</b> to ${kind === 'luge' ? 'pull off' : 'push'} · <b>↓</b> to ${kind === 'bob' ? 'jump in' : kind === 'luge' ? 'lie back' : 'dive on'}`;
  sledHintEl.classList.remove('hidden');
  terrain.sled.showBoard(SLEDS[kind].name.toUpperCase(), 'On the track…');
}
// out of the sled and back on your board / skis: at the bottom after a run, or beside the start house
function leaveSled() {
  const done = sledView === 'result';
  sledEl.classList.add('hidden'); sledClockEl.classList.add('hidden'); sledHintEl.classList.add('hidden');
  sledRun.stop(); rider.endSled();
  if (done) { const ex = terrain.sled.exitPoint(); startRun(ex.pos, ex.yaw); }
  else { const hp = terrain.sled.housePoint(), f = terrain.sled.frame(0), side = new THREE.Vector3(f.rx, 0, f.rz); const p = hp.clone().addScaledVector(side, 9); p.y = terrain.heightAt(p.x, p.z); startRun(p, Math.atan2(f.tx, -f.tz)); }
  chase.snap(rider);
  game.holdJump = true;
}
function updateSledPick(dt, inp) {
  const pad = (...b) => b.some(i => inp.padTaps.has(i));
  if (inp.leftPressed || inp.upPressed) { sledSel = (sledSel + 2) % 3; renderSled(); }
  if (inp.rightPressed || inp.downPressed) { sledSel = (sledSel + 1) % 3; renderSled(); }
  if (inp.confirmPressed) { startSled(SLED_KINDS[sledSel]); return; }
  if (inp.menuPressed || pad(BTN.B)) { leaveSled(); return; }
  // camera: looking at the start house and down the track
  const f0 = terrain.sled.frame(0), f = terrain.sled.frame(40), t = performance.now() / 9000;
  camera.position.set(f0.x - f0.rx * 3 - f0.tx * 18 + Math.sin(t) * 1.5, f0.y + 13, f0.z - f0.rz * 3 - f0.tz * 18);
  camera.lookAt(f.x, f.y, f.z);
  if (Math.abs(camera.fov - 62) > 0.1) { camera.fov = 62; camera.updateProjectionMatrix(); }
}
function updateSled(dt, inp) {
  if (sledView === 'result') {
    // the result panel is up: pick and go again, or ride away
    const pad = (...b) => b.some(i => inp.padTaps.has(i));
    if (inp.leftPressed || inp.upPressed) { sledSel = (sledSel + 2) % 3; renderSled(); }
    if (inp.rightPressed || inp.downPressed) { sledSel = (sledSel + 1) % 3; renderSled(); }
    if (inp.confirmPressed) { startSled(SLED_KINDS[sledSel]); return; }
    if (inp.menuPressed || pad(BTN.B)) { leaveSled(); return; }
    sledRun.cameraTo(camera, dt);
    return;
  }
  if (inp.menuPressed || inp.restartPressed) { openSledPick(); return; }
  const push = inp.taps.has('Space') || inp.padTaps.has(BTN.A);
  // jump in / lie back: ↓ pressed (keyboard, pad), or the phone stick pushed down
  const load = !!inp.downPressed || (!!inp.down && !sledDownWas); sledDownWas = !!inp.down;
  const evs = sledRun.update(game.paused ? 0 : dt, { steer: inp.steer || 0, push, hold: !!inp.up, load, tuck: !!inp.down, brake: !!inp.brake });
  sledWallT = Math.max(0, sledWallT - dt);
  for (const ev of evs) {
    if (ev.type === 'stride') sfx.click();
    else if (ev.type === 'load') sledHintEl.classList.add('hidden');
    else if (ev.type === 'wall' && sledWallT <= 0) { sledWallT = 0.4; chase.shake = 0.4; sfx.hit(); }
    else if (ev.type === 'finish') {
      const k = ev.kind, rec = !sledBest[k] || ev.time < sledBest[k];
      if (rec) { sledBest[k] = ev.time; try { localStorage.setItem('snowSledBest', JSON.stringify(sledBest)); } catch {} }
      sledResult = { kind: k, time: ev.time, rec };
      hud.popup(`🛷 ${SLEDS[k].name}: ${fmtTime(ev.time)}${rec ? ' <small>new record!</small>' : ''}`, 0);
      terrain.sled.showBoard(fmtTime(ev.time), `${SLEDS[k].name}${rec ? ' · NEW RECORD' : ''}`);
      ach.unlock('sled'); ach.addToSet('sled3', k);
    } else if (ev.type === 'crash') {
      sledResult = { kind: sledRun.kind, time: null, reason: ev.reason };
      hud.popup(`💥 ${ev.reason}`, 0, true); sfx.crash(); chase.shake = 0.8;
      terrain.sled.showBoard('CRASH', SLEDS[sledRun.kind].name);
    } else if (ev.type === 'stopped' || ev.type === 'crashed') {
      sledView = 'result'; sledSel = SLED_KINDS.indexOf(sledRun.kind); sledHintEl.classList.add('hidden');
      renderSled();
    }
  }
  sledRun.cameraTo(camera, dt);
  if (chase.shake > 0) { chase.shake = Math.max(0, chase.shake - dt * 2.5); camera.position.x += (Math.random() - 0.5) * chase.shake * 0.2; camera.position.y += (Math.random() - 0.5) * chase.shake * 0.2; }
  hud.update({ score: game.score, time: sledRun.clock, speed: sledRun.v, live: '' });
  const k = sledRun.kind, h = `🛷 ${fmtTime(sledRun.clock)}${sledBest[k] ? `<small>best ${fmtTime(sledBest[k])}</small>` : ''}`;
  if (sledClockEl.innerHTML !== h) sledClockEl.innerHTML = h;
}
// riding up to the start house: in you go
function updateSledDoor() {
  if (comp) return;
  const hp = terrain.sled.housePoint(), d = Math.hypot(rider.pos.x - hp.x, rider.pos.z - hp.z);
  if (d < 6 && rider.state === 'ride') { openSledPick(); return; }
  if (d < 40) { sledHintEl.innerHTML = '🛷 Sliding Track: ride into the start house to take a bobsled, skeleton or luge'; sledHintEl.classList.remove('hidden'); }
  else if (game.mode === 'run') sledHintEl.classList.add('hidden');
}

// ---------- snowmobiles ----------
// Two parked beside the bottom of every lift (on the side away from the lift line). Hop on (G / Y), drive
// anywhere, hop off and you're back on your skis or board; it stays where you leave it.
const SNOWMO_COLORS = [0xd22f27, 0x1f6fd1, 0xf2b705, 0x2a9d4b, 0x7b3fc4, 0xf06a1d];
const snowmoSpots = [];
lifts.forEach((l, li) => {
  const f = l.f, pp = l.p, b = l.bottom, yaw = Math.atan2(f.x, -f.z);
  const free = (x, z) => {
    for (const [ox, oz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (terrain.treeNear(x + ox, z + oz)) return false;
    return terrain.slopeAt(x, z) < 0.4 && lifts.every(m => { const c = m.laneCoords(x, z); return !(c.d > -26 && c.d < 8 && Math.abs(c.l) < 7); });
  };
  let done = false;
  for (const d of [-12, -16, -8, -20]) for (const lo of [-10, -13, -16, 10, 13]) {
    if (done) break;
    const pts = [0, 3.2].map(k => [b.x + f.x * d + pp.x * (lo - Math.sign(lo) * k), b.z + f.z * d + pp.z * (lo - Math.sign(lo) * k)]);
    if (pts.every(([x, z]) => free(x, z))) { pts.forEach(([x, z], k) => snowmoSpots.push({ x, z, yaw, color: SNOWMO_COLORS[(li * 2 + k) % SNOWMO_COLORS.length] })); done = true; }
  }
});
const fleet = new SnowmoFleet(scene, terrain, snowmoSpots);
const smRide = new SnowmoRide(terrain, rider); smRide.fleet = fleet; smRide.world = WORLD;
ride.fleet = fleet; ride.mySled = () => smRide.sm; ride.myTrick = () => smRide.trickState();
// the vehicle we're driving (friends riding along sit on it)
ride.myVehicle = (kind) => kind === 'sm' ? (smRide.active && smRide.sm ? smRide.sm.mesh : null) : (game.mode === 'heli' && heli.group.visible ? heli.group : null);      // friends see (and can take) the snowmobiles we leave around
const smHintEl = document.createElement('div'); smHintEl.id = 'snowmo-hint'; smHintEl.className = 'hidden'; document.body.appendChild(smHintEl);
const smLook = { yaw: 0, pitch: 0 };
let smAcc = 0, smWasBC = false;
const inBackcountry = (p) => p.x > BACKCOUNTRY.crest + 6;
const padOrKey = (pad, key) => input.padName || IS_XBOX ? pad : key;
// the jump button, in the player's own controls
const jumpName = () => IS_TOUCH && !input.padName ? '<b>JUMP</b>' : input.padName || IS_XBOX ? '<b>A</b>' : '<b>Space</b>';
// act: the phone button that goes with this hint, e.g. ['HOP ON', 'KeyG'] (phones have no G or K key)
let smAct = null;
function setSmHint(html, act = null) { smAct = html ? act : null; if (html) { if (smHintEl.innerHTML !== html) smHintEl.innerHTML = html; smHintEl.classList.remove('hidden'); } else smHintEl.classList.add('hidden'); }
// what to press, in the player's own controls: "Press G" / "Press Y" / "Tap HOP ON" (the phone's on-screen button)
const pressTo = (padBtn, key, touchTxt, hold = false) => IS_TOUCH && !input.padName ? `Tap <b>${touchTxt}</b>` : input.padName || IS_XBOX ? `${hold ? 'Hold' : 'Press'} <b>${padBtn}</b>` : `Press <b>${key}</b>`;
function startSnowmo(sm) {
  cancelPickup();     // (riding off on a snowmobile instead of waiting for the helicopter)
  game.mode = 'snowmo';
  smRide.mount(sm);
  rider.state = 'sled'; rider.climbing = false;
  smLook.yaw = 0; smLook.pitch = 0; smAcc = 0;
  hud.show(true); hud.clearPopups();
  hud.popup(`🏍️ ${IS_TOUCH && !input.padName ? 'Stick up: gas · down: brake · HOP OFF to get off' : padOrKey('RT gas · LT brake / reverse · A hop · Y hop off', '↑ gas · ↓ brake / reverse · Space hop · G hop off')}`, 0);
  setTimeout(() => { if (smRide.active) hud.popup(`🤸 In the air: ${IS_TOUCH && !input.padName ? 'stick to flip and spin · TRICK' : padOrKey('stick down / up to flip, ← → to spin, X Superman · B Nac-Nac · LB Can-Can · Y No Hander', '↓ / ↑ to flip, ← → to spin, A Superman · S Nac-Nac · D Can-Can · F No Hander')}`, 0); }, 3500);
  ach.unlock('snowmo');
  sfx.click();
}
// off the snowmobile and back on your skis / board, carrying its speed (or thrown off it)
function leaveSnowmo(crash = null) {
  const out = smRide.dismount();
  game.mode = 'run';
  const v = out.vel, hs = Math.hypot(v.x, v.z);
  rider.reset(crash ? smRide.pos.clone() : out.pos, hs > 2 ? Math.atan2(v.x, -v.z) : out.yaw);
  rider.vel.copy(v); rider.vel.y = Math.min(rider.vel.y, 2);
  if (crash) { rider.vel.multiplyScalar(0.8); rider.doCrash(crash); }
  chase.snap(rider);
  game.holdJump = true;
  setSmHint(null);
}
// the snowmobile as the mines see it (mine.collide works on anything with a position, speed and a way to crash)
const smBody = {
  crash: null,
  get pos() { return smRide.pos; }, get vel() { return smRide.vel; },
  get state() { return smRide.air ? 'air' : 'ride'; },
  doCrash(why) { this.crash = why.replace('Slammed into', 'Slammed the snowmobile into').replace('Fell down', 'Drove down'); },
  reset(p, yaw) { smRide.pos.copy(p); smRide.yaw = yaw; smRide.vel.set(0, 0, 0); },
};
function updateSnowmo(dt, inp) {
  if (inp.menuPressed) { leaveSnowmo(); showMenu(); return; }
  if (inp.pausePressed) game.paused = !game.paused;
  const k = (c) => input.keys.has(c);
  if (!smRide.air && (inp.taps.has('KeyG') || inp.padTaps.has(BTN.Y))) { leaveSnowmo(); sfx.click(); return; }   // (in the air Y is a trick)
  const throttle = Math.max(k('ArrowUp') || k('KeyW') ? 1 : 0, inp.rt || 0, (inp.stickY || 0) < -0.4 ? Math.min(1, -(inp.stickY || 0)) : 0, IS_TOUCH && inp.up ? 1 : 0);
  const brake = Math.max(k('ArrowDown') || k('KeyS') ? 1 : 0, inp.lt || 0, (inp.stickY || 0) > 0.4 ? Math.min(1, inp.stickY) : 0, IS_TOUCH && inp.down ? 1 : 0);
  let hop = inp.taps.has('Space') || inp.padTaps.has(BTN.A);
  // in the air: arrows / left stick flip you (down = backflip), the grab buttons are body tricks
  const pitch = Math.max(-1, Math.min(1, (k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0) + (inp.stickY || 0) + (IS_TOUCH ? (inp.down ? 1 : 0) - (inp.up ? 1 : 0) : 0)));
  const trick = inp.grab ? GRAB_NAMES.indexOf(inp.grab) : -1;
  smAcc += game.paused ? 0 : dt;
  let crash = null, crashLost = null;
  while (smAcc >= STEP) {
    // in the mines: the snowmobile rides the tunnel floor (terrain.under), and the walls, roof and shafts apply to it
    terrain.under = mine.locate(smRide.pos);
    const evs = smRide.step(STEP, { steer: inp.steer || 0, throttle, brake, hop, pitch, trick });
    if (terrain.under) { terrain.under = mine.locate(smRide.pos); if (terrain.under) { smBody.crash = null; mine.collide(smBody); if (smBody.crash) evs.push({ type: 'crash', reason: smBody.crash }); } }
    hop = false;
    smAcc -= STEP;
    for (const ev of evs) {
      if (ev.type === 'crash') crash = ev.reason;
      else if (ev.type === 'bump') { chase.shake = 0.3; sfx.hit(); }
      else if (ev.type === 'takeoff') smTricks.begin();
      else if (ev.type === 'rot' || ev.type === 'grab') smTricks.handle(ev);
      else if (ev.type === 'land') {
        if (ev.impact > 5) { chase.shake = Math.min(0.8, ev.impact / 18); emitPowder(Math.min(40, 8 + Math.round(ev.impact * 2)), smRide.pos, smRide.vel, 2.5); }
        const clean = !ev.bad && !ev.sketchy, had = smTricks.active && smTricks.parts().length > 0;
        const res = smTricks.active ? smTricks.finish(clean, ev.airT) : null;
        if (ev.bad) { if (res) crashLost = res.name; }
        else if (had && res) {
          if (ev.sketchy) hud.popup(`😬 ${ev.sketchy}: no points<span class="pts">${res.name}</span>`, 0, true);
          else { game.score += res.points; hud.popup(`🏍️ ${res.mult > 1 ? `${res.name} <small>x${res.mult}</small>` : res.name}`, res.points); sledTrickAch(res); sfx.click(); }
        } else if (ev.airT > 0.9) { const pts = Math.round(ev.airT * 250 / 10) * 10; game.score += pts; hud.popup(`🏍️ Snowmobile air ${ev.airT.toFixed(1)} s`, pts); }
      }
    }
    if (crash) break;
  }
  if (!crash) snowmoHits();
  if (crash) { leaveSnowmo(`💥 ${crash}`); sfx.crash(); chase.shake = 0.8; hud.popup(`${crash}${crashLost ? `<span class="pts">lost: ${crashLost}</span>` : ''}`, 0, true); return; }
  if (game.started || smRide.speed > 0.5) { game.started = true; if (!game.paused) game.time += dt; }
  smRide.updateVisual(dt);
  // camera: the right stick / mouse swings it round, and it eases back behind you
  const lx = inp.lookX || 0, ly = inp.lookY || 0;
  if (Math.abs(lx) > 0.05 || Math.abs(ly) > 0.05) { smLook.yaw = Math.max(-Math.PI, Math.min(Math.PI, smLook.yaw - lx * 2.6 * dt)); smLook.pitch = Math.max(-0.2, Math.min(0.9, smLook.pitch - ly * 1.6 * dt)); }
  else { const e = 1 - Math.exp(-4 * dt); smLook.yaw -= smLook.yaw * e; smLook.pitch -= smLook.pitch * e; }
  smRide.cameraTo(camera, dt, smLook);
  if (terrain.under) mine.clampCamera(camera.position, smRide.pos);     // (keep the camera inside the tunnel)
  terrain.under = null;
  if (chase.shake > 0) { chase.shake = Math.max(0, chase.shake - dt * 2.5); camera.position.x += (Math.random() - 0.5) * chase.shake * 0.2; camera.position.y += (Math.random() - 0.5) * chase.shake * 0.2; }
  // snow thrown up behind the track
  const sp = Math.hypot(smRide.vel.x, smRide.vel.z);
  if (!smRide.air && (sp > 3 || throttle > 0.3)) {
    const back = new THREE.Vector3(-Math.sin(smRide.yaw), 0, Math.cos(smRide.yaw)), at = smRide.pos.clone().addScaledVector(back, 1.7);
    powderAcc += dt * (sp * 0.8 + throttle * 12) * (terrain.groomAt(at.x, at.z) < 0.4 ? 1 : 0.4);
    while (powderAcc >= 1) { powderAcc -= 1; emitPowder(1, at, smRide.vel.clone().multiplyScalar(0.3).addScaledVector(back, 3 + throttle * 4)); }
  }
  hud.update({ score: game.score, time: game.time, speed: sp, live: smRide.air && smTricks.active ? smTricks.liveName() : '' });
  const bc = inBackcountry(smRide.pos);
  if (bc && !smWasBC) { hud.popup('🏔️ The Backcountry: no runs, no patrol. Ride it out or call the 🚁', 0); ach.unlock('backcountry'); }
  smWasBC = bc;
  const ra = bc ? null : terrain.runAt(smRide.pos.x, smRide.pos.z);
  hud.setRun(bc ? BC_RUN : ra && ra.d < ra.run.hw + 4 ? ra.run : { id: 'snowmo', name: 'Snowmobile', diff: 'blue' });
  setSmHint(null);
}
// achievements for tricks landed on the snowmobile
function sledTrickAch(res) {
  const n = res.name;
  if (/Backflip/.test(n)) ach.unlock('sled_flip');
  if (/Double|Triple|\dx /.test(n) && /Flip|flip/.test(n)) ach.unlock('sled_double');
  for (const t of SLED_TRICKS) if (n.includes(t)) ach.addToSet('sled_tricks', t);
}
// (a stand-in for the snowmobile so it leaves a wide track in the snow)
const smTrack = { state: 'ride', climbing: false, root: { position: smRide.pos, visible: true }, sport: 'board', brakeAmt: 0, boardslide: 0.45 };
const BC_RUN = { id: 'bc', name: 'The Backcountry', diff: 'black' };

// ---------- calling in the helicopter ----------
// Stuck somewhere (out in the backcountry with no snowmobile, say)? K / hold Y: it flies in and lands on
// a clear spot near you. Walk (push) over to the door and climb in (G / Y), it lifts off and climbs high
// over the summit, high enough to wingsuit anywhere on the map; jump out whenever you like.
const PICKUP_ALT = SUMMIT_Y() + 500;
function SUMMIT_Y() { return terrain.heightAt(SUMMIT.x, SUMMIT.z); }
const pickup = { on: false, spot: new THREE.Vector3(), holdY: 0, t: 0 };
let tagResume = null;        // during tag: where you were when you opened the menu (see showMenu)
// a landing spot 14-24 m from you: no trees or rocks under the rotors, not too steep (toward the resort if it can)
function landingSpot(p) {
  const toward = Math.atan2(80 - p.x, -(-500 - p.z));
  let best = null;
  for (const r of [16, 20, 24, 14]) for (let k = 0; k < 16; k++) {
    const a = toward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
    const x = p.x + Math.sin(a) * r, z = p.z - Math.cos(a) * r;
    if (x < WORLD.x0 + 15 || x > WORLD.x1 - 15 || z > WORLD.zTop - 15 || z < WORLD.zBot + 15) continue;
    let clear = terrain.slopeAt(x, z) < 0.45;
    for (let i = 0; clear && i < 12; i++) { const b = i / 12 * Math.PI * 2; for (const rr of [0, 3.5, 7]) if (terrain.treeNear(x + Math.cos(b) * rr, z + Math.sin(b) * rr)) { clear = false; break; } }
    if (clear) { best = new THREE.Vector3(x, terrain.heightAt(x, z), z); break; }
  }
  if (best) return best;
  const a = toward; return new THREE.Vector3(p.x + Math.sin(a) * 16, 0, p.z - Math.cos(a) * 16).setY(terrain.heightAt(p.x + Math.sin(a) * 16, p.z - Math.cos(a) * 16));
}
function callHeli() {
  if (pickup.on) return;
  if (ride.tagOn) { hud.popup('🏷️ No helicopter during tag: ride it out!', 0, true); return; }
  pickup.on = true; pickup.t = 0;
  pickup.spot.copy(landingSpot(rider.pos));
  // it comes in from over the resort
  const toward = new THREE.Vector3(80 - pickup.spot.x, 0, -500 - pickup.spot.z); if (toward.lengthSq() < 1e4) toward.set(-1, 0, 0);
  toward.normalize();
  const from = pickup.spot.clone().addScaledVector(toward, 420); from.y = terrain.heightAt(from.x, from.z) + 60;
  // at night out in the backcountry, something else answers the call…
  heli.setUfo(UFO_TEST || (isNight() && inBackcountry(rider.pos)));
  heli.fetch(terrain, from, pickup.spot);
  hud.popup(heli.isUfo ? '🛸 Something answered your call…' : '🚁 Helicopter on its way! It will land near you', 0);
  ach.unlock('heli_call');
}
// testing: ?ufo=1 sends the UFO to every rescue call (day/night isn't built yet, so isNight() is always false)
const UFO_TEST = new URLSearchParams(location.search).get('ufo') === '1';
function cancelPickup() { if (!pickup.on) return; pickup.on = false; heli.hide(); }
function updatePickup(dt, inp) {
  if (!pickup.on) return;
  if (game.mode !== 'run') { if (game.mode !== 'heli') cancelPickup(); return; }
  const hp = heli.group.position;
  if (heli.isUfo) { updateUfoPickup(hp); return; }
  // rotor wash: snow blown about under it when it's down low
  if (hp.y - terrain.heightAt(hp.x, hp.z) < 14 && Math.random() < 0.8) {
    const a = Math.random() * 6.28, r = 3 + Math.random() * 6, q = new THREE.Vector3(hp.x + Math.cos(a) * r, terrain.heightAt(hp.x + Math.cos(a) * r, hp.z + Math.sin(a) * r), hp.z + Math.sin(a) * r);
    emitPowder(1, q, new THREE.Vector3(Math.cos(a) * 8, 1, Math.sin(a) * 8));
  }
  const pad = input.padName || IS_XBOX;
  if (!heli.landed) {
    const d = Math.hypot(hp.x - pickup.spot.x, hp.z - pickup.spot.z);
    setSmHint(d > 25 ? `🚁 Helicopter coming: ${Math.max(1, Math.round(d / 30))} s` : '🚁 Landing…');
    return;
  }
  // down: walk over to either door and climb in
  const doorD = Math.min(...[-1, 1].map(s => { heli.group.updateMatrixWorld(); const q = heli.group.localToWorld(new THREE.Vector3(s * 1.6, -1.6, 0.2)); return Math.hypot(q.x - rider.pos.x, q.z - rider.pos.z); }));
  const near = doorD < 3.2 && rider.state === 'ride' && rider.speed < 6;
  if (near) {
    setSmHint(`🚁 ${pressTo('Y', 'G', 'CLIMB IN')} to climb in`, ['CLIMB IN', 'KeyG']);
    if (inp.taps.has('KeyG') || inp.padTaps.has(BTN.Y)) boardPickup();
  } else {
    setSmHint(`🚁 The helicopter has landed! Ride over to its door to climb in · ${Math.round(doorD)} m`);
  }
}
// the UFO: it hovers over the spot with its beam on; ride into the beam and you float up into it
function updateUfoPickup(hp) {
  if (!heli.landed) {
    const d = Math.hypot(hp.x - pickup.spot.x, hp.z - pickup.spot.z);
    setSmHint(d > 25 ? `🛸 Something is coming: ${Math.max(1, Math.round(d / 30))} s` : '🛸 …');
    return;
  }
  // sparkles drifting up the beam
  if (Math.random() < 0.6) {
    const a = Math.random() * 6.28, r = Math.random() * 3, x = hp.x + Math.cos(a) * r, z = hp.z + Math.sin(a) * r;
    emitPowder(1, new THREE.Vector3(x, terrain.heightAt(x, z) + 0.2, z), new THREE.Vector3(0, 4 + Math.random() * 4, 0));
  }
  const d = Math.hypot(hp.x - rider.pos.x, hp.z - rider.pos.z);
  if (d < 3.2 && rider.state === 'ride' && rider.speed < 9) { boardPickup(); return; }
  setSmHint(`🛸 A UFO is hovering nearby! Ride into its beam · ${Math.round(d)} m`);
}
function boardPickup() {
  pickup.on = false; pickup.t = 0;
  setSmHint(null);
  fleet.recall();            // (the crew fetches any snowmobiles left out on the mountain)
  game.mode = 'heli';
  hud.show(false);
  heliUi.classList.remove('hidden');
  const jumpKey = input.padName || IS_XBOX ? '<b>A</b>' : '<b>Space</b>';
  heliUi.innerHTML = heli.isUfo
    ? `<div class="heli-title">🛸 Beamed up!</div>It's taking you up over the peaks. Jump out whenever you like: ${jumpKey}`
    : `<div class="heli-title">🚁 Up over the peaks</div>High enough to wingsuit anywhere on the map. Jump out whenever you like: ${jumpKey}`;
  // lift off, then climb back and forth over the summit (the UFO beams you up from where you stand first)
  const a = new THREE.Vector3(SUMMIT.x + 260, 0, SUMMIT.z - 60), b = new THREE.Vector3(SUMMIT.x - 260, 0, SUMMIT.z - 60);
  heli.takeOff(a, b, PICKUP_ALT, rider.pos);
  rider.state = 'heli';
  rider.flip = 0; rider.alignQ.identity();
  heliCam = { yaw: 0.35, pitch: 0.32, t: 0 };
  sfx.click();
}
// ---------- riding along with a friend (they drive: whoever got on first) ----------
let pass = null;            // { id, kind: 'sm' | 'h', seat, name, last: Vector3, vel: Vector3 }
function friendRideNear() {
  if (!ride.active) return null;
  let best = null, bd = 1e9;
  for (const f of ride.friends.values()) {
    if (f.off || !f.snaps.length || f.rd) continue;
    let p = null, kind = null, r = 0;
    if (f.onSm) { const v = ride.vehicleOf(f.id, 'sm'); if (v) { p = v.position; kind = 'sm'; r = 3.4; } }
    else if (f.st === 'heli' && f.heliLanded && f.heli && f.heli.group.visible) { p = f.heli.group.position; kind = 'h'; r = 6; }
    if (!p) continue;
    const d = Math.hypot(p.x - rider.pos.x, p.z - rider.pos.z);
    if (d < r && Math.abs(p.y - rider.pos.y) < 4 && d < bd) { bd = d; best = { f, kind, seat: ride.freeSeat(f.id, kind) }; }
  }
  return best;
}
function boardFriend(f, kind, seat) {
  cancelPickup(); setSmHint(null);
  pass = { id: f.id, kind, seat, name: f.name, last: rider.pos.clone(), vel: new THREE.Vector3(), t: 0 };
  game.mode = 'passenger';
  rider.state = kind === 'sm' ? 'sled' : 'heli'; rider.climbing = false; rider.vel.set(0, 0, 0);
  heliCam = { yaw: 0.35, pitch: 0.32, t: 0 };
  hud.popup(kind === 'sm' ? `🏍️ Riding with ${escapeHtml(f.name)} · ${pressTo('Y', 'G', 'HOP OFF')} to hop off` : `🚁 In ${escapeHtml(f.name)}'s helicopter · ${jumpName()} to jump out`, 0);
  sfx.click();
}
// off again: hop off the snowmobile beside it (carrying its speed), or dive out of the helicopter in the wingsuit
function leavePassenger(why = null, crash = false) {
  const p = pass; if (!p) return;
  pass = null;
  game.mode = 'run'; hud.show(true);
  const v = ride.vehicleOf(p.id, p.kind), here = rider.pos.clone(), vel = p.vel.clone();
  if (p.kind === 'h') {
    const st = v ? ride.seat('h', v, p.seat) : null, out = st ? st.out : new THREE.Vector3(1, 0, 0);
    const high = here.y - terrain.heightAt(here.x, here.z) > 8;
    if (high) {
      const dir = out.clone().multiplyScalar(14).add(vel.setY(0));
      sfx.jumpOut(); rider.startFlying(here, Math.atan2(dir.x, -dir.z), Math.min(22, dir.length()));
    } else { const q = here.clone().addScaledVector(out, 3); q.y = terrain.heightAt(q.x, q.z); rider.reset(q, Math.atan2(out.x, -out.z)); rider.vel.set(0, 0, 0); }
  } else {
    rider.endSled();
    const side = v ? new THREE.Vector3(1, 0, 0).applyQuaternion(v.quaternion).setY(0).normalize() : new THREE.Vector3(1, 0, 0);
    const q = here.clone().addScaledVector(side, crash ? 0 : 1.1); q.y = terrain.heightAt(q.x, q.z);
    const hs = Math.hypot(vel.x, vel.z);
    rider.reset(q, hs > 2 ? Math.atan2(vel.x, -vel.z) : rider.yaw);
    rider.vel.copy(vel).setY(Math.min(vel.y, 2));
    if (crash) rider.doCrash(why || 'Thrown off the snowmobile!');
  }
  chase.snap(rider); game.holdJump = true;
  if (why && !crash) hud.popup(why, 0);
}
function updatePassenger(dt, inp) {
  if (inp.menuPressed) { leavePassenger(); showMenu(); return; }
  const f = ride.friends.get(pass.id), v = ride.vehicleOf(pass.id, pass.kind);
  // the driver got off, crashed or jumped out: so do you
  if (!f || f.off || !v) { leavePassenger(pass.kind === 'sm' ? 'The driver got off' : 'The pilot jumped out!'); return; }
  if (pass.kind === 'sm' && f.st === 'crash') { leavePassenger(`💥 ${f.name} crashed: you're thrown off!`, true); return; }
  if (pass.kind === 'h' && f.st !== 'heli') { leavePassenger('The pilot jumped out!'); return; }
  const st = ride.seat(pass.kind, v, pass.seat);
  // how fast the vehicle is going (for when you get off)
  if (dt > 0) { const nv = st.pos.clone().sub(pass.last).divideScalar(dt); if (nv.length() < 80) pass.vel.lerp(nv, Math.min(1, dt * 6)); }
  pass.last.copy(st.pos);
  rider.pos.copy(st.pos); rider.root.position.copy(st.pos);
  if (pass.kind === 'sm') { rider.root.quaternion.copy(st.quat); rider.sledPose(passengerPose()); }
  else { rider.state = 'heli'; rider.yaw = st.yaw; rider.airYaw = st.yaw; rider.updateVisual(dt, {}); }
  // get off: G / Y / the phone's HOP OFF on a snowmobile; jump out of a helicopter
  if (pass.kind === 'sm' && (inp.taps.has('KeyG') || inp.padTaps.has(BTN.Y))) { leavePassenger(); sfx.click(); return; }
  if (pass.kind === 'h' && (inp.confirmPressed || inp.taps.has('Space') || inp.padTaps.has(BTN.A))) { leavePassenger(); return; }
  // camera: behind the snowmobile, or swung round the helicopter (look around as usual)
  if (pass.kind === 'sm') {
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quaternion).setY(0).normalize();
    const cp = v.position.clone().addScaledVector(fw, -7.5); cp.y += 3.2; cp.y = Math.max(cp.y, terrain.heightAt(cp.x, cp.z) + 1);
    camera.position.lerp(cp, 1 - Math.exp(-5 * dt));
    camera.lookAt(v.position.x + fw.x * 4, v.position.y + 1.2, v.position.z + fw.z * 4);
  } else {
    heliCam.yaw -= ((inp.lookX || 0) + (inp.steer || 0)) * 1.4 * dt + (inp.mouseX || 0) * 0.005;
    heliCam.pitch = Math.max(-0.25, Math.min(1.2, heliCam.pitch - (inp.lookY || 0) * 1.0 * dt + (inp.mouseY || 0) * 0.004));
    const c = v.position, D = 30;
    const cp = new THREE.Vector3(c.x + Math.sin(heliCam.yaw) * Math.cos(heliCam.pitch) * D, c.y + Math.sin(heliCam.pitch) * D, c.z + Math.cos(heliCam.yaw) * Math.cos(heliCam.pitch) * D);
    cp.y = Math.max(cp.y, terrain.heightAt(cp.x, cp.z) + 3);
    camera.position.lerp(cp, 1 - Math.exp(-6 * dt)); camera.lookAt(c.x, c.y - 4, c.z);
  }
  if (Math.abs(camera.fov - 62) > 0.1) { camera.fov = 62; camera.updateProjectionMatrix(); }
  hud.show(false);
}

// on foot by a parked snowmobile: hop on; anywhere on the snow: call the helicopter
function updateSnowmoDoor(inp, dt) {
  if (game.mode !== 'run' || comp || terrain.under) { if (!pickup.on) setSmHint(null); return; }
  const onSnow = rider.state === 'ride' && !rider.climbing;
  // hop on: any time you're on your feet near a free one, even climbing up to it or still sliding a little
  // (it used to refuse while you were climbing, over ~15 mph, or more than 3.6 m from its middle)
  const sm = rider.state === 'ride' && rider.speed < 10 ? fleet.nearest(rider.pos, 4.6) : null;
  const pad = input.padName || IS_XBOX;
  if (sm) {
    setSmHint(`🏍️ ${pressTo('Y', 'G', 'HOP ON')} to hop on the snowmobile`, ['HOP ON', 'KeyG']);
    if (inp.taps.has('KeyG') || inp.padTaps.has(BTN.Y)) startSnowmo(sm);
    pickup.holdY = 0;
    return;
  }
  // a friend on their snowmobile, or in their landed helicopter, right here: ride along
  const lift = rider.state === 'ride' && rider.speed < 10 ? friendRideNear() : null;
  if (lift) {
    const what = lift.kind === 'sm' ? `ride with ${escapeHtml(lift.f.name)}` : `climb into ${escapeHtml(lift.f.name)}'s ${lift.f.heli && lift.f.heli.isUfo ? 'UFO' : 'helicopter'}`;
    setSmHint(lift.seat < 0 ? `${lift.kind === 'sm' ? '🏍️' : '🚁'} ${escapeHtml(lift.f.name)}'s ${lift.kind === 'sm' ? 'snowmobile' : 'helicopter'} is full` : `${lift.kind === 'sm' ? '🏍️' : '🚁'} ${pressTo('Y', 'G', 'RIDE ALONG')} to ${what}`, lift.seat < 0 ? null : ['RIDE ALONG', 'KeyG']);
    if (lift.seat > 0 && (inp.taps.has('KeyG') || inp.padTaps.has(BTN.Y))) boardFriend(lift.f, lift.kind, lift.seat);
    pickup.holdY = 0;
    return;
  }
  if (pickup.on) return;
  // call the helicopter: K, or hold Y for a second (while stopped)
  const slow = onSnow && rider.speed < 3;
  pickup.holdY = slow && pad && inp.grab === 'Nose Grab' ? pickup.holdY + dt : 0;
  if (slow && (inp.taps.has('KeyK') || pickup.holdY > 1)) { pickup.holdY = 0; callHeli(); return; }
  // the offer shows straight away in the backcountry (no lifts out), anywhere else once you've been stopped for 4 s
  pickup.stillT = slow ? (pickup.stillT || 0) + dt : 0;
  if (slow && !ride.tagOn && (inBackcountry(rider.pos) || pickup.stillT > 4)) setSmHint(`🚁 Stuck? ${pressTo('Y', 'K', 'CALL HELI', true)} to call the helicopter`, ['CALL HELI', 'KeyK']);
  else setSmHint(null);
}
// the boundary rope: on skis or a board you can't get over the ridge into the backcountry
let ropeSaid = 0;
function boundaryRope(x0) {
  const L = BACKCOUNTRY.crest + 3;
  if (x0 <= L && rider.pos.x > L && (rider.state === 'ride' || rider.state === 'crash' || rider.state === 'grind')) {
    rider.pos.x = L - 0.05;
    if (rider.vel.x > 0) rider.vel.x *= -0.3;
    if (performance.now() - ropeSaid > 4000) { ropeSaid = performance.now(); hud.popup('🚫 Backcountry: snowmobiles only (two at the bottom of every lift)', 0, true); }
  }
}

const tracks = new SnowTracks(scene, terrain, { max: LOW_GFX ? 8000 : 16000 });
const npcTracks = new SnowTracks(scene, terrain, { max: LOW_GFX ? 1500 : 4000, strength: 0.75 });

// ---------- snow spray particles ----------
const MAXP = 600;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(MAXP * 3);
const pVel = new Float32Array(MAXP * 3);
const pLife = new Float32Array(MAXP);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const flake = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
const pMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: flake, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, fog: false });
const points = new THREE.Points(pGeo, pMat);
points.frustumCulled = false;
scene.add(points);
let pNext = 0;
let powderAcc = 0;
function emit(n, pos, vel, spread) {
  for (let i = 0; i < n; i++) {
    const k = pNext; pNext = (pNext + 1) % MAXP;
    pPos[k * 3] = pos.x + (Math.random() - 0.5) * 0.6; pPos[k * 3 + 1] = pos.y + 0.05; pPos[k * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.6;
    pVel[k * 3] = vel.x * 0.4 + (Math.random() - 0.5) * spread;
    pVel[k * 3 + 1] = 1.2 + Math.random() * spread * 0.8;
    pVel[k * 3 + 2] = vel.z * 0.4 + (Math.random() - 0.5) * spread;
    pLife[k] = 0.5 + Math.random() * 0.5;
  }
}
function updateParticles(dt) {
  for (let k = 0; k < MAXP; k++) {
    if (pLife[k] <= 0) { pPos[k * 3 + 1] = -9999; continue; }
    pLife[k] -= dt;
    pVel[k * 3 + 1] -= 6 * dt;
    pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
}

// ---------- powder clouds (riding off the groomed runs) ----------
const MAXD = LOW_GFX ? 160 : 360;
const dGeo = new THREE.BufferGeometry();
const dPos = new Float32Array(MAXD * 3), dVel = new Float32Array(MAXD * 3), dLife = new Float32Array(MAXD);
dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, map: flake, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
const dPoints = new THREE.Points(dGeo, dMat); dPoints.frustumCulled = false; scene.add(dPoints);
let dNext = 0;
function emitPowder(n, pos, vel, up = 1.5) {
  for (let i = 0; i < n; i++) {
    const k = dNext; dNext = (dNext + 1) % MAXD;
    dPos[k * 3] = pos.x + (Math.random() - 0.5) * 0.8; dPos[k * 3 + 1] = pos.y + 0.15; dPos[k * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.8;
    dVel[k * 3] = vel.x * 0.25 + (Math.random() - 0.5) * 2.2;
    dVel[k * 3 + 1] = up * (0.6 + Math.random());
    dVel[k * 3 + 2] = vel.z * 0.25 + (Math.random() - 0.5) * 2.2;
    dLife[k] = 0.9 + Math.random() * 0.8;
  }
}
function updatePowder(dt) {
  for (let k = 0; k < MAXD; k++) {
    if (dLife[k] <= 0) { dPos[k * 3 + 1] = -9999; continue; }
    dLife[k] -= dt;
    const drag = Math.exp(-1.6 * dt);
    dVel[k * 3] *= drag; dVel[k * 3 + 2] *= drag; dVel[k * 3 + 1] = dVel[k * 3 + 1] * drag - 1.2 * dt;   // hangs in the air
    dPos[k * 3] += dVel[k * 3] * dt; dPos[k * 3 + 1] += dVel[k * 3 + 1] * dt; dPos[k * 3 + 2] += dVel[k * 3 + 2] * dt;
  }
  dGeo.attributes.position.needsUpdate = true;
}

// ---------- game state ----------
const menuEl = document.getElementById('menu');
const game = {
  mode: 'menu',      // menu | run | liftwait | lift
  regular: true,
  score: 0, time: 0, crashes: 0, bestTrick: null, tricksLanded: 0, started: false,
};
window.__game = { hud, friendRideNear, boardFriend, passenger: () => pass, heli, lodgeTVs, reel, weather, dayNight, creatures, fleet, smRide, lodge, wardrobe, dressUp, tracks, npcTracks, ride, rideNet, net, sbx, sfx, treeLod, comps, enterComp: (id) => enterComp(id), openLodge: () => openLodge(), getComp: () => comp, music, longJump, race, ach, npcs, scene, renderer, IS_XBOX, LOW_GFX, game, rider, terrain, tricks, input, chase, camera, lifts, laneEntrance, recorder, replayer, startLift: (i) => startLift(lifts[i]), endRun: (i) => endRun(lifts[i]) }; // handy for debugging in the console
window.__game.letters = letters;
window.__game.sled = { run: sledRun, start: (k) => startSled(k), pick: () => openSledPick() };   // (debugging)
window.__game.snowmo = { fleet, ride: smRide, tricks: smTricks, start: (i) => startSnowmo(fleet.list[i]), leave: () => leaveSnowmo(), callHeli, pickup, heli, BACKCOUNTRY };

function setStance(regular) {
  game.regular = regular;
  document.getElementById('val-stance').innerHTML = regular ? 'Regular<small>left foot forward</small>' : 'Goofy<small>right foot forward</small>';
  rider.setStance(regular);
  for (const N of [rideNet, net]) if (N.code) N.update({ regular });
}
// ---------- characters ----------
// Everyone in a room (or race) wears a different one: whoever joined first keeps theirs.
const charValEl = document.getElementById('val-char'), charNoteEl = document.getElementById('char-note');
let charNote = '';
const othersIn = (N) => N.code ? N.players.filter(p => p.id !== N.id) : [];
function takenChars() {
  const m = new Map();
  // (plaza characters are each person's own, so they never clash)
  for (const N of [rideNet, net]) for (const p of othersIn(N)) if (p.char && !isPlazaChar(p.char)) m.set(p.char, p.name);
  return m;
}
function setChar(id, save = true) {
  game.char = charOf(id).id;
  applyLook(rider, game.char);
  dressUp();
  if (save) { try { localStorage.setItem('snowChar', game.char); } catch {} charNote = ''; }
  for (const N of [rideNet, net]) if (N.code) N.update({ char: game.char });
  renderCharPicks();
}
const charTag = (id) => { const c = charOf(id); return `<span class="char-dot" style="background:${cssColor(c.jacket)}"></span><b>${c.name}</b> · `; };
function renderCharPicks() {
  const c = charOf(game.char), i = CHARACTERS.indexOf(c), taken = takenChars();
  charValEl.innerHTML = `<span class="char-dot" style="background:${cssColor(c.jacket)}"></span>${c.name} <small>${i + 1} / ${CHARACTERS.length}${taken.size ? ` · ${taken.size} taken by friends` : ''}</small>`;
  charNoteEl.innerHTML = charNote;
}
// next / previous character nobody else in your room has
function cycleChar(dir = 1) {
  const taken = takenChars(), n = CHARACTERS.length, i = CHARACTERS.findIndex(c => c.id === game.char);
  for (let k = 1; k <= n; k++) { const c = CHARACTERS[((i + dir * k) % n + n) % n]; if (!taken.has(c.id)) { setChar(c.id); return; } }
}
// someone who joined the room before you already has your character: switch to a free one
function resolveChar(N) {
  if (!N.code) return;
  const list = N.players, me = list.findIndex(p => p.id === N.id);
  if (me < 0) return;
  const clash = isPlazaChar(game.char) ? null : list.slice(0, me).find(p => p.char === game.char);
  if (clash) {
    const nc = freeCharacter(game.char, new Set(list.filter(p => p.id !== N.id).map(p => p.char)));
    if (nc !== game.char) {
      charNote = `${escapeHtml(clash.name)} is already ${charOf(game.char).name}, so you're ${charOf(nc).name} in this room.`;
      setChar(nc, false);
      if (game.mode === 'run') hud.popup(`${escapeHtml(clash.name)} is ${charOf(clash.char).name}: you're ${charOf(nc).name}`, 0);
      return;
    }
  }
  renderCharPicks();
}
setChar((() => { try { return localStorage.getItem('snowChar') || CHARACTERS[0].id; } catch { return CHARACTERS[0].id; } })(), false);
// fetch the other riders' models in the background, so friends and race bots appear in theirs straight away
// (not on low graphics: there, only the riders actually on screen get loaded)
if (!LOW_GFX) setTimeout(() => { for (const c of CHARACTERS) if (c.model) preloadModel(c.model); }, 1500);

// snowboarder or skier
function setSport(sport) {
  game.sport = sport;
  document.getElementById('val-sport').textContent = sport === 'ski' ? '⛷️ Skis' : '🏂 Snowboard';
  document.getElementById('stance-row').classList.toggle('disabled', sport === 'ski');
  rider.setSport(sport);
  for (const N of [rideNet, net]) if (N.code) N.update({ sport });
  try { localStorage.setItem('snowSport', sport); } catch {}
}
setStance(true);
setSport((() => { try { return localStorage.getItem('snowSport') || 'board'; } catch { return 'board'; } })());
// ◀ ▶ option rows on the menu (controller / arrow keys send a 'change' event; mouse and touch tap the arrows)
const optRow = (id, fn) => {
  const row = document.getElementById(id);
  row.addEventListener('change', (e) => fn(e.detail));
  row.querySelectorAll('.arr').forEach(b => b.onclick = (e) => { e.stopPropagation(); fn(+b.dataset.d); });
};
optRow('opt-char', (d) => cycleChar(d));
optRow('opt-sport', () => setSport(game.sport === 'ski' ? 'board' : 'ski'));
optRow('stance-row', () => { if (game.sport !== 'ski') setStance(!game.regular); });

// Start a run at the top (or at `at`, e.g. the lift unload point).
function startRun(at = null, yaw = 0) {
  if (!at && ride.tagOn && tagResume) {
    at = tagResume.pos.clone(); at.y = terrain.heightAt(at.x, at.z); yaw = tagResume.yaw; tagResume = null;
    setTimeout(() => hud.popup('🏷️ Tag is on: back where you were', 0), 50);
  }
  if (smRide.active) { smRide.dismount(); setSmHint(null); }
  cancelPickup();
  document.getElementById('heli-ui').classList.add('hidden');
  game.mode = 'run';
  comp = null; compHudEl.classList.add('hidden'); sbx.stop();
  // drop keyboard focus from the menu (a focused button or the name box would eat the arrow keys)
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  race.reset(); raceHudEl.classList.add('hidden');
  game.paused = false; game.saidRestricted = false; game.runsVisited = []; game.score = 0; game.time = 0; game.crashes = 0; game.bestTrick = null; game.tricksLanded = 0; game.started = false;
  rider.topSpeed = 0;
  rider.reset(at || terrain.spawnPoint(), yaw);
  rider.events.length = 0;
  tricks.reset();
  terrain.mine.resetRun();
  recorder.reset();
  recorder.sport = game.sport; recorder.regular = game.regular; recorder.char = game.char;
  replayer.stop();
  chase.snap(rider);
  menuEl.classList.add('hidden');
  liftEl.classList.add('hidden');
  glide = null;
  hud.show(true);
  hud.clearPopups();
  runCamBlend = null;
  if (!lettersIntroShown && !letters.done) {
    lettersIntroShown = true;
    letterHud.show(letters.found, -1, letters.count ? `${letters.count} of ${WORD.length} found · keep hunting for the yellow letters`
      : `Find the 10 yellow letters hidden on the mountain.${at ? '' : ' The first one is just ahead!'}`, 5);
  }
}

// ---------- helicopter drop ----------
const heliUi = document.getElementById('heli-ui');
// the how-to for the drop shows only until you've jumped once (remembered in this browser)
let heliSeen = false;
try { heliSeen = localStorage.getItem('snowHeliSeen') === '1'; } catch {}
if (ach.has('heli')) heliSeen = true;      // you've done it before
let heliCam = 0;
function startHeli() {
  if (ride.tagOn && tagResume) { startRun(); return; }      // (no helicopter rides to the top during tag)
  startRun();
  game.mode = 'heli';
  hud.show(false);
  heliUi.classList.toggle('hidden', heliSeen);
  // the helicopter flies itself back and forth along the top ridge, from the right side to the left
  const z = -25, a = new THREE.Vector3(330, 0, z), b = new THREE.Vector3(-330, 0, z);
  const start = new THREE.Vector3(300, terrain.heightAt(300, z) + 140, z);
  heli.patrol(terrain, a, b, start);
  rider.state = 'heli';
  rider.flip = 0; rider.alignQ.identity();
  heliCam = { yaw: 0.35, pitch: 0.32, t: 0 };
}
// ---------- flying the helicopter yourself ----------
const heliText = () => {
  const pad = input.padName || IS_XBOX, touch = IS_TOUCH && !input.padName, jump = pad ? '<b>A</b>' : touch ? '<b>JUMP</b>' : '<b>Space</b>';
  if (heli.piloted) return `<div class="heli-title">🕹️ You're flying!</div>` + (pad ? '<b>Left stick</b> fly and turn · <b>RT</b> up · <b>LT</b> down · <b>Y</b> autopilot'
    : touch ? '<b>Stick</b> fly and turn · <b>UP</b> / <b>DOWN</b> · <b>AUTO</b> autopilot' : '<b>↑ ↓</b> forward / back · <b>← →</b> turn · <b>W</b> up · <b>S</b> down · <b>F</b> autopilot')
    + (heli.landed ? `<br>🛬 Landed · ${jump} step out · ${pad ? 'RT' : touch ? 'UP' : 'W'} take off` : ` · ${jump} jump out`);
  const take = pad ? '<b>Y</b>' : touch ? '<b>FLY</b>' : '<b>F</b>';
  return heli.isUfo ? `<div class="heli-title">🛸 Beamed up!</div>It's taking you up over the peaks. Jump out whenever you like: ${jump} · ${take} fly it yourself`
    : `<div class="heli-title">🚁 Up over the peaks</div>High enough to wingsuit anywhere on the map. Jump out whenever you like: ${jump} · ${take} fly it yourself`;
};
function toggleHeliPilot() {
  if (!heli.piloted) { heli.piloted = true; heli.terrain = terrain; heli.vy = 0; heli.speed = heli.speed || 0; hud.popup('🕹️ You have the controls', 0); }
  else {
    heli.piloted = false;
    const a = new THREE.Vector3(SUMMIT.x + 260, 0, SUMMIT.z - 60), b = new THREE.Vector3(SUMMIT.x - 260, 0, SUMMIT.z - 60);
    if (heli.landed) heli.takeOff(a, b, PICKUP_ALT);
    else { heli.route = [a, b]; heli.altAbs = PICKUP_ALT; heli.leg = 0; heli.lift = null; }
    hud.popup('🤖 Autopilot', 0);
  }
  heliUiText = '';
  sfx.click();
}
let heliUiText = '';
// landed and stepping out: you're on the snow beside it, and it waits there for you (climb back in as usual)
function stepOutOfHeli() {
  const d = heli.door(), out = d.out.clone().setY(0).normalize();
  const p = d.pos.clone().addScaledVector(out, 3.2); p.y = terrain.heightAt(p.x, p.z);
  heli.piloted = false;
  heliUi.classList.add('hidden');
  rider.reset(p, Math.atan2(out.x, -out.z)); rider.vel.set(0, 0, 0);
  game.mode = 'run'; hud.show(true); chase.snap(rider);
  pickup.on = true; pickup.t = 0; pickup.spot.copy(heli.group.position);
  game.holdJump = true;
}

function updateHeliMode(dt, inp) {
  if (inp.menuPressed) { showMenu(); return; }
  // take the controls (F / Y / the phone's FLY button), or hand back to the autopilot
  if ((inp.taps.has('KeyF') || inp.padTaps.has(BTN.Y)) && heli.rise >= 1) toggleHeliPilot();
  const kk = (c) => input.keys.has(c);
  if (heli.piloted) {
    const sy = inp.stickY || 0;
    heli.ctl.fwd = Math.abs(sy) > 0.15 ? -sy : (kk('ArrowUp') || (IS_TOUCH && inp.up) ? 1 : 0) - (kk('ArrowDown') || (IS_TOUCH && inp.down) ? 1 : 0);
    heli.ctl.turn = inp.steer || 0;
    heli.ctl.lift = Math.max(-1, Math.min(1, (kk('KeyW') ? 1 : 0) - (kk('KeyS') ? 1 : 0) + (inp.rt || 0) - (inp.lt || 0)));
  }
  const ht = heliText(); if (ht !== heliUiText) { heliUiText = ht; heliUi.innerHTML = ht; }
  const d = heli.door();
  rider.pos.copy(d.pos); rider.yaw = Math.atan2(d.out.x, -d.out.z); rider.airYaw = rider.yaw;
  rider.updateVisual(dt, {});
  // flying it: a chase camera behind and above it (the mouse / right stick still look around)
  if (heli.piloted) {
    heliCam.yaw -= (inp.lookX || 0) * 1.4 * dt + (inp.mouseX || 0) * 0.005;
    heliCam.yaw *= 1 - Math.min(1, dt * ((inp.lookX || inp.mouseX) ? 0 : 1.5));
    const c = heli.group.position, a = heli.yaw + Math.PI + heliCam.yaw;
    const cp = new THREE.Vector3(c.x + Math.sin(a) * 22, c.y + 8, c.z - Math.cos(a) * 22);
    cp.y = Math.max(cp.y, terrain.heightAt(cp.x, cp.z) + 3);
    camera.position.lerp(cp, 1 - Math.exp(-4 * dt));
    camera.lookAt(c.x + Math.sin(heli.yaw) * 14, c.y, c.z - Math.cos(heli.yaw) * 14);
    if (Math.abs(camera.fov - 62) > 0.1) { camera.fov = 62; camera.updateProjectionMatrix(); }
    if (inp.confirmPressed || inp.taps.has('Space') || inp.padTaps.has(BTN.A)) {
      if (heli.landed) { stepOutOfHeli(); return; }
    } else return;
  }
  // camera: well out from the helicopter so you see all of it and the mountain; arrows / right stick / mouse look around
  const k = (c) => input.keys.has(c);
  const lx = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0) + (inp.lookX || 0) + (inp.steer && !k('ArrowLeft') && !k('ArrowRight') ? inp.steer : 0);
  const ly = (k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0) - (inp.lookY || 0);
  heliCam.yaw -= lx * 1.4 * dt + (inp.mouseX || 0) * 0.005;
  heliCam.pitch = Math.max(-0.25, Math.min(1.2, heliCam.pitch + ly * 1.0 * dt + (inp.mouseY || 0) * 0.004));
  heliCam.t += dt;
  const c = heli.group.position, D = 32;
  // yaw 0 = looking down the mountain from behind the helicopter's uphill side
  const cp = new THREE.Vector3(c.x + Math.sin(heliCam.yaw) * Math.cos(heliCam.pitch) * D, c.y + Math.sin(heliCam.pitch) * D, c.z + Math.cos(heliCam.yaw) * Math.cos(heliCam.pitch) * D);
  cp.y = Math.max(cp.y, terrain.heightAt(cp.x, cp.z) + 3);
  camera.position.lerp(cp, heliCam.t < 0.05 ? 1 : 1 - Math.exp(-6 * dt));
  camera.lookAt(c.x, c.y - 6, c.z);
  if (Math.abs(camera.fov - 62) > 0.1) { camera.fov = 62; camera.updateProjectionMatrix(); }
  if ((inp.confirmPressed || inp.taps.has('Space') || inp.padTaps.has(BTN.A)) && heli.rise >= 1) {      // (not while the UFO is still beaming you up)
    heliUi.classList.add('hidden');
    if (!heliSeen) { heliSeen = true; try { localStorage.setItem('snowHeliSeen', '1'); } catch {} }
    // dive out the downhill door, carrying the helicopter's speed
    const f = new THREE.Vector3(Math.sin(heli.yaw), 0, -Math.cos(heli.yaw));
    const dir = d.out.clone().multiplyScalar(14).addScaledVector(f, heli.speed);
    heli.leave();
    sfx.jumpOut();
    rider.startFlying(d.pos, Math.atan2(dir.x, -dir.z), Math.min(22, dir.length()));
    game.mode = 'run'; hud.show(true);
    chase.snap(rider);
    ach.unlock('heli');
  }
}

// ---------- right stick: swing the camera round you; let go and it eases back behind you ----------
const stickLook = { yaw: 0, pitch: 0 };
const airborne = () => rider.state === 'fly' || rider.state === 'air';
function applyStickLook(dt, inp, skip) {
  const lx = inp.lookX || 0, ly = inp.lookY || 0;
  if (!skip && (Math.abs(lx) > 0.05 || Math.abs(ly) > 0.05)) {
    stickLook.yaw = Math.max(-Math.PI, Math.min(Math.PI, stickLook.yaw - lx * 2.6 * dt));
    stickLook.pitch = Math.max(-0.25, Math.min(airborne() ? 1.6 : 0.95, stickLook.pitch - ly * 1.6 * dt));
  } else {
    const k = 1 - Math.exp(-5 * dt);
    stickLook.yaw -= stickLook.yaw * k; stickLook.pitch -= stickLook.pitch * k;
  }
  if (Math.abs(stickLook.yaw) < 1e-3 && Math.abs(stickLook.pitch) < 1e-3) return;
  const t = rider.pos.clone(); t.y += 1;
  const off = camera.position.clone().sub(t);
  off.applyAxisAngle(new THREE.Vector3(0, 1, 0), stickLook.yaw);
  const hd = Math.hypot(off.x, off.z), d = off.length(), el = Math.atan2(off.y, hd) + stickLook.pitch;
  const e = Math.max(-0.2, Math.min(airborne() ? 1.52 : 1.3, el));     // (up in the air: right overhead, looking straight down)
  off.set(off.x / (hd || 1) * Math.cos(e) * d, Math.sin(e) * d, off.z / (hd || 1) * Math.cos(e) * d);
  camera.position.copy(t).add(off);
  camera.position.y = Math.max(camera.position.y, terrain.heightAt(camera.position.x, camera.position.z) + 0.8);
  if (terrain.under) terrain.mine.clampCamera(camera.position, rider.pos);
  // the chase camera aims a little ahead of and beside you; while looking around we aim at you.
  // Slide between the two as the view swings back, so handing back to the chase camera doesn't pop.
  const w = Math.min(1, (Math.abs(stickLook.yaw) + Math.abs(stickLook.pitch)) / 0.35);
  const ws = w * w * (3 - 2 * w);
  camera.lookAt(chase.look.clone().lerp(t, ws));
}

// ---------- look around (Shift + arrows when stopped or under the parachute) ----------
const freeLook = { on: false, blend: 0, yaw: 0, pitch: 0.3 };
let helpRideT = 0;
function updateFreeLook(dt, inp, looking) {
  if (looking && !freeLook.on) {
    // start from where the camera is now
    const d = camera.position.clone().sub(rider.pos);
    freeLook.yaw = Math.atan2(d.x, d.z);
    freeLook.pitch = Math.max(0.05, Math.min(1.2, Math.atan2(d.y, Math.hypot(d.x, d.z))));
  }
  freeLook.on = looking;
  freeLook.blend = Math.max(0, Math.min(1, freeLook.blend + (looking ? dt / 0.35 : -dt / 0.45)));
  if (!looking) return;
  const lx = (inp.steer || 0) + (inp.lookX || 0), ly = (inp.up ? 1 : 0) - (inp.down ? 1 : 0) - (inp.lookY || 0);
  freeLook.yaw -= lx * 1.7 * dt + (inp.mouseX || 0) * 0.005;
  freeLook.pitch = Math.max(-0.15, Math.min(rider.state === 'fly' ? 1.52 : 1.3, freeLook.pitch + ly * 1.2 * dt + (inp.mouseY || 0) * 0.004));
}
function applyFreeLook(dt) {
  if (freeLook.blend <= 0) return;
  const D = rider.state === 'fly' ? 11 : 7.5, t = rider.pos.clone(); t.y += 1;
  const cp = t.clone().add(new THREE.Vector3(Math.sin(freeLook.yaw) * Math.cos(freeLook.pitch), Math.sin(freeLook.pitch), Math.cos(freeLook.yaw) * Math.cos(freeLook.pitch)).multiplyScalar(D));
  cp.y = Math.max(cp.y, terrain.heightAt(cp.x, cp.z) + 1);
  if (terrain.under) terrain.mine.clampCamera(cp, rider.pos);
  const chasePos = camera.position.clone(), chaseQ = camera.quaternion.clone();
  camera.position.copy(cp); camera.lookAt(t);
  const e = freeLook.blend * freeLook.blend * (3 - 2 * freeLook.blend);
  camera.position.lerpVectors(chasePos, cp, e);
  camera.quaternion.slerpQuaternions(chaseQ, camera.quaternion.clone(), e);
}

// ---------- racing ----------
const raceHudEl = document.getElementById('race-hud'), raceResultEl = document.getElementById('race-result');
const nameEl = document.getElementById('racer-name');
try { nameEl.value = localStorage.getItem('snowRacerName') || ''; } catch {}
nameEl.addEventListener('change', () => { try { localStorage.setItem('snowRacerName', nameEl.value.trim()); } catch {} });
const racerName = () => nameEl.value.trim() || 'Player';
// came in from the plaza: ride as your plaza character, and use your plaza name if you haven't typed one
let raceResultT = 0, raceDelta = null;
function updateRace(dt) {
  for (const ev of race.update(dt, rider, racerName(), game.sport)) {
    if (ev.type === 'start') { hud.popup('GO!', 0); raceDelta = null; if (comp && comp.id === 'race') comp.state = 'live'; }
    else if (ev.type === 'gate') raceDelta = ev.delta;
    else if (ev.type === 'miss') { hud.popup('Missed gate <small>+2 s</small>', 0, true); raceDelta = ev.delta; }
    else if (ev.type === 'abort') { hud.popup(`Race over: ${ev.why}`, 0, true); if (comp && comp.id === 'race' && comp.state !== 'done') finishComp(null, ev.why); }
    else if (ev.type === 'finish') {
      const head = ev.pr ? (ev.prev === null ? 'First time on the board!' : `New personal best! (was ${fmtRace(ev.prev)})`) : `Your best: ${fmtRace(race.best)}`;
      raceResultEl.innerHTML = `<h2>🏁 ${fmtRace(ev.time)}</h2><div class="${ev.pr ? 'pr' : ''}">${head}</div>` +
        `<div class="muted">${ev.missed ? `${ev.missed} missed gate${ev.missed > 1 ? 's' : ''} (+${ev.missed * 2} s)` : 'Clean run, every gate'}</div>` +
        `<div class="panel-title" style="margin-top:10px">Fastest on this device</div>${race.leaderboardHtml(ev.time)}`;
      raceResultEl.classList.remove('hidden'); raceResultT = 8;
      ach.unlock('race_finish');
      if (!ev.missed) ach.unlock('race_clean');
      if (ev.pr && ev.prev !== null) ach.unlock('race_pr');
      if (!ev.missed && ev.time < 50) ach.unlock('race_fast');
      if (comp && comp.id === 'race' && comp.state !== 'done') finishComp(ev.time);
    }
  }
  if (race.state === 'running') {
    const pb = race.best !== null ? `<small>Best ${fmtRace(race.best)}</small>` : '';
    const d = raceDelta === null ? '' : `<small class="${raceDelta < 0 ? 'ahead' : 'behind'}">${raceDelta < 0 ? '−' : '+'}${Math.abs(raceDelta).toFixed(2)}</small>`;
    raceHudEl.innerHTML = `🏁 ${fmtRace(race.t + race.penalty)}<small>Gate ${Math.min(race.next + 1, race.gates.length)} / ${race.gates.length}</small>${d}${pb}`;
    raceHudEl.classList.remove('hidden');
  } else raceHudEl.classList.add('hidden');
  if (raceResultT > 0) { raceResultT -= dt; if (raceResultT <= 0) raceResultEl.classList.add('hidden'); }
}

// ---------- long jump ----------
function showJumpResult(r) {
  if (r.dist === null) { hud.popup('Long jump: landed off the hill, no distance', 0, true); return; }
  const head = r.record && r.prevHill !== null ? `🏆 New hill record! (was ${r.prevHill.toFixed(1)} m)`
    : r.pb ? (r.prevMine === null ? 'Your first mark on the board!' : `New personal best! (was ${r.prevMine.toFixed(1)} m)`)
    : `Your best: ${longJump.bestFor(racerName()).toFixed(1)} m`;
  raceResultEl.innerHTML = `<h2>🎿 ${r.dist.toFixed(1)} m</h2><div class="${r.pb ? 'pr' : ''}">${head}</div>` +
    `<div class="muted">K-point ${LONG_JUMP.K} m · takeoff ${Math.round(longJump.takeoffSpeed * 2.237)} mph</div>` +
    `<div class="panel-title" style="margin-top:10px">Longest jumps on this device</div>${longJump.boardHtml(r.dist)}`;
  raceResultEl.classList.remove('hidden'); raceResultT = 8;
  ach.unlock('jump_land');
  if (r.dist >= LONG_JUMP.K) ach.unlock('jump_k');
  if (r.dist >= 120) ach.unlock('jump_far');
  if (r.dist >= 140) ach.unlock('jump_fly');
}
// on the inrun: show the hill record and your best
function updateJumpHud() {
  if (race.state === 'running') return;
  const w = rider.state === 'ride' ? terrain.jumpWeight(rider.pos.x, rider.pos.z) : null;
  if (w && w.k > 0.5 && w.u < LONG_JUMP.edgeU) {
    const mine = longJump.bestFor(racerName()), rec = longJump.best;
    raceHudEl.innerHTML = `🎿 LONG JUMP · ${Math.round(rider.speed * 2.237)} mph<small>${rec !== null ? `Hill record ${rec.toFixed(1)} m` : 'No record yet'}${mine !== null ? ` · your best ${mine.toFixed(1)} m` : ''}</small><small>hold ↓ to tuck, jump at the blue lip, then hold ↑ in the air to fly</small>`;
    raceHudEl.classList.remove('hidden');
  } else if (race.state !== 'running') raceHudEl.classList.add('hidden');
}

function escapeHtml(t) { return String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
// ---------- competitions (sign up at the Grand Lodge) ----------
const compHudEl = document.getElementById('comp-hud');
const balanceEl = document.getElementById('balance'), balDot = document.getElementById('bal-dot');
const balLabel = balanceEl.querySelector('.bal-label');
const lodgeEl = document.getElementById('lodge-panel'), lodgeHintEl = document.getElementById('lodge-hint');
let comp = null;          // { id, state: 'ready' | 'live' | 'done', score, stillT, offT }
let lodgeSel = 0;
const parkRun = terrain.runById.park, parkIdx = terrain.runs.indexOf(parkRun);
const PARK_START_S = 28, PARK_FINISH_S = parkRun.sAtZ(-975);      // the entrance banner .. just above the halfpipe
const LODGE_FRONT = (() => { const f = lodgeToWorld(0, 19); return new THREE.Vector3(f.x, 0, f.z); })();
const LODGE_OUT_YAW = Math.PI - LODGE.yaw;   // facing out of the front doors
const yawAlong = (x, z) => Math.atan2(x, -z);

// where each competition starts
function compStart(id) {
  let x, z, yaw;
  if (id === 'pipe') { const P = terrain.pipe; x = P.ox - P.ax * 14; z = P.oz - P.az * 14; yaw = yawAlong(P.ax, P.az); }
  else if (id === 'park') { const a = parkRun.at(PARK_START_S - 14); x = a.x; z = a.z; yaw = yawAlong(a.tx, a.tz); }
  else if (id === 'sbx') { const p = terrain.sbx.point(2, 0); x = p.x; z = p.z; const d = terrain.sbx.dirAt(2); yaw = yawAlong(d.x, d.z); }
  else if (id === 'jump') { const J = terrain.jump; x = J.ox + J.ax * 3; z = J.oz + J.az * 3; yaw = yawAlong(J.ax, J.az); }
  else { const a = race.line(race.startS - 14); x = a.x; z = a.z; yaw = yawAlong(a.tx, a.tz); }
  return { pos: new THREE.Vector3(x, terrain.heightAt(x, z), z), yaw };
}

function enterComp(id, plan = null) {
  if (id === 'tag') { startTagRound(); return; }
  if (id === 'sled') { lodgeEl.classList.add('hidden'); openSledPick(); return; }
  const c = COMP_BY_ID[id], st = compStart(id);
  onlineEl.classList.add('hidden');
  lodgeEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden');
  startRun(st.pos, st.yaw);
  rider.vel.set(Math.sin(st.yaw), 0, -Math.cos(st.yaw)).multiplyScalar(1.5);
  game.holdJump = true;
  comp = { id, state: 'ready', score: 0, stillT: 0, offT: 0 };
  if (id === 'sbx') {
    const lane = sbx.start({ rider, name: racerName(), char: game.char }, 5, plan ? { net, plan, host: net.isHost } : null);
    comp.online = !!plan;
    rider.reset(lane.pos.clone(), lane.yaw); rider.vel.set(0, 0, 0); chase.snap(rider);
  }
  raceResultEl.classList.add('hidden'); raceResultT = 0;
  hud.popup(`${c.icon} ${c.name} competition`, 0);
}

function finishComp(value, why = null, livePlace = null) {
  const c = COMP_BY_ID[comp.id];
  comp.state = 'done';
  const r = comps.finish(comp.id, value, racerName(), game.sport, livePlace);
  if (comp.id === 'sbx' && value !== null) { ach.unlock('sbx_finish'); if (livePlace === 1) ach.unlock('sbx_win'); }
  const mine = value === null ? null : { value, name: racerName(), sport: game.sport };
  const medal = r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : c.icon;
  let html = value === null
    ? `<h2>${c.icon} Did not finish</h2><div class="muted">${why || ''}</div>`
    : `<h2>${medal} ${ordinal(r.place)} place · ${fmtValue(c, value)}</h2>` +
      `<div class="pr">+${money(r.prize)} prize money · wallet ${money(comps.cash)}</div>` +
      `<div class="${r.pb ? 'pr' : 'muted'}">${r.pb ? (r.prev === null ? 'Your first result in this event!' : `Personal best! (was ${fmtValue(c, r.prev)})`) : `Your best: ${fmtValue(c, comps.data.best[comp.id].value)}`}</div>`;
  if (comp.id === 'sbx') {
    // this race's finishing order (riders still on course get an estimated time)
    html += '<div class="panel-title" style="margin-top:10px">This race</div><table class="race-board">' + sbx.results().map((e, i) =>
      `<tr class="${e.kind === 'you' ? 'me' : ''}"><td>${i + 1}</td><td>${e.kind === 'you' ? `${escapeHtml(e.name)} (you)` : e.kind === 'friend' ? `🌐 ${escapeHtml(e.name)}` : escapeHtml(e.name)}</td><td>${e.dnf ? 'DNF' : fmtValue(c, e.time) + (e.est ? ' *' : '')}</td><td>${i < PRIZES.length ? money(PRIZES[i]) : ''}</td></tr>`).join('') + '</table><div class="muted">* still racing (estimated)</div>';
    html += `<div class="muted">${input.padName ? 'Menu button' : 'R'}: ${comp.online ? 'back to the room for another race' : 'race again'} · ${input.padName ? 'View' : 'Esc'}: menu</div>`;
  } else html += `<div class="panel-title" style="margin-top:10px">${c.name} standings</div>${comps.boardHtml(comp.id, mine)}` +
    `<div class="muted">${input.padName ? 'Menu button' : 'R'}: try again · ${input.padName ? 'View' : 'Esc'}: menu (pick another event at the lodge)</div>`;
  raceResultEl.innerHTML = html;
  raceResultEl.classList.remove('hidden'); raceResultT = 14;
  compHudEl.classList.add('hidden');
}
function cancelComp(why) { hud.popup(`${COMP_BY_ID[comp.id].name} comp cancelled: ${why}`, 0, true); comp = null; compHudEl.classList.add('hidden'); }

// every frame while riding in a competition: start, finish, and the score on screen
function updateComp(dt) {
  if (!comp || comp.state === 'done') return;
  const c = COMP_BY_ID[comp.id], p = rider.pos, onSnow = rider.state === 'ride';
  const busy = rider.state === 'air' || rider.state === 'grind' || rider.state === 'crash';
  let line = '';
  if (comp.id === 'pipe') {
    const P = terrain.pipe, pc = pipeCoords(p);
    if (comp.state === 'ready') {
      if (pc.u > 0 && Math.abs(pc.l) < PIPE.outer) comp.state = 'live';
      else if (pc.u < -60 || Math.abs(pc.l) > 60) { cancelComp('Left the halfpipe'); return; }
      line = 'Drop in! Ride down the pipe and land tricks off the walls';
    } else {
      comp.stillT = onSnow && rider.speed < 0.8 ? comp.stillT + dt : 0;
      const out = pc.u > P.L + 3 || Math.abs(pc.l) > PIPE.outer + 8;
      if ((out || comp.stillT > 4) && !busy) { finishComp(comp.score > 0 ? comp.score : null, 'No tricks landed'); return; }
      line = `${Math.max(0, Math.round(P.L - pc.u))} m of pipe left`;
    }
  } else if (comp.id === 'park') {
    const q = terrain._q(p.x, p.z), s = terrain.runS[parkIdx][q], d = terrain.runDist[parkIdx][q];
    comp.offT = d > parkRun.hw + 35 ? comp.offT + dt : 0;
    if (comp.offT > 3) { if (comp.state === 'live') finishComp(null, 'Left the course'); else cancelComp('Left the park'); return; }
    if (comp.state === 'ready') { if (s > PARK_START_S) comp.state = 'live'; line = 'Go through the orange banner to start'; }
    else {
      if (s > PARK_FINISH_S && !busy) { finishComp(comp.score > 0 ? comp.score : null, 'No tricks landed'); return; }
      line = `${Math.max(0, Math.round(PARK_FINISH_S - s))} m to the finish (above the halfpipe)`;
    }
  } else if (comp.id === 'jump') {
    const w = terrain.jumpWeight(p.x, p.z);
    if (comp.state === 'ready') {
      if (!terrain.nearJump(p.x, p.z, 20)) { cancelComp('Left the jump hill'); return; }
      if (w && w.u > LONG_JUMP.edgeU + 8 && onSnow) { finishComp(null, 'Rolled past the lip without jumping'); return; }
      line = 'Tuck (↓) down the inrun, jump at the blue lip, hold ↑ in the air';
    } else line = 'Fly! Hold ↑, then land it on the hill';
  } else if (comp.id === 'sbx') {
    for (const ev of sbx.update(dt)) {
      if (ev.type === 'count') { hud.popup(`<span class="count">${ev.n}</span>`, 0); sfx.click(); }
      else if (ev.type === 'go') { hud.popup('GO!', 0); comp.state = 'live'; sfx.takeoff(8); }
      else if (ev.type === 'finish' && ev.slot.kind === 'you') { finishComp(ev.slot.finish, null, ev.slot.place); return; }
      else if (ev.type === 'dnf') { finishComp(null, ev.why); return; }
      else if (ev.type === 'shove') {
        if (ev.from.kind === 'you') hud.popup(ev.down ? `💥 Shoved ${escapeHtml(ev.to.name)} over!` : `Shoved ${escapeHtml(ev.to.name)}`, 0);
        else if (ev.to.kind === 'you') { hud.popup(`${escapeHtml(ev.from.name)} shoved you!`, 0, true); chase.shake = 0.5; }
        if (ev.from.kind === 'you' || ev.to.kind === 'you') sfx.hit();
      }
    }
    const shoveKey = input.padName ? 'X' : 'A';
    if (sbx.state === 'gate') line = `Get ready… the gates drop on GO · ${shoveKey} shoves whoever's beside you`;
    else {
      const me = sbx.you, pos = sbx.position(me), ahead = sbx.order()[0];
      line = `Position ${pos} / ${sbx.slots.length} · ${(sbx.t).toFixed(1)} s${pos > 1 ? ` · leader ${ahead.name}` : ' · you lead!'}${me.offT > 0.5 ? ' · GET BACK ON COURSE!' : ` · ${shoveKey} to shove`}`;
    }
  } else if (comp.id === 'race') {
    if (comp.state === 'ready') {
      const a = race.startLine;
      if (Math.hypot(p.x - a.x, p.z - a.z) > 120) { cancelComp('Left the start area'); return; }
      line = 'Ride through the start gate, then every pair of flags';
    } else line = 'Every gate! Missed gates add 2 s';
  }
  const leader = fmtValue(c, comps.standings(comp.id, null)[0].value);
  const score = comp.id === 'pipe' || comp.id === 'park' ? ` · ${Math.round(comp.score).toLocaleString()} pts` : '';
  compHudEl.innerHTML = `${c.icon} ${c.name.toUpperCase()} COMP${score}<small>Leader ${leader} · ${line}</small>`;
  compHudEl.classList.remove('hidden');
}

// the lodge: ride up to the front door, stop, and press Enter / A
function updateLodgeDoor(inp) {
  const d = Math.hypot(rider.pos.x - LODGE_FRONT.x, rider.pos.z - LODGE_FRONT.z);
  const near = d < 22 && !comp;   // (close, so the hint stays off while you set off down the runs)
  const atDoor = d < 11 && rider.state === 'ride' && rider.speed < 2.5 && !comp;
  // ride right up to the front door (any speed) and you go straight in
  const { x: dx, z: dz } = worldToLodge(rider.pos.x, rider.pos.z);
  if (!comp && rider.state === 'ride' && Math.abs(dx) < 6 && dz > 11 && dz < 15.5) { enterShop('door'); return; }
  if (near) {
    lodgeHintEl.innerHTML = atDoor ? `🏠 Grand Lodge · <b>${input.padName ? 'A' : 'Enter'}</b> to go inside: gear shop and competitions`
      : '🏠 Grand Lodge: ride up to the front door to go in (gear shop, competition sign-up)';
    lodgeHintEl.classList.remove('hidden');
  } else lodgeHintEl.classList.add('hidden');
  if (atDoor && inp.confirmPressed) enterShop('door');
}

function openLodge() {
  game.mode = 'lodge';
  comp = null; compHudEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden');
  race.reset(); raceHudEl.classList.add('hidden'); raceResultEl.classList.add('hidden');
  heli.hide(); heliUi.classList.add('hidden'); replayer.stop(); liftEl.classList.add('hidden'); menuEl.classList.add('hidden');
  hud.show(false);
  // you're at the counter inside the lodge, signing up
  if (!lodge.inside) { const p = LODGE_FRONT.clone(); p.y = terrain.heightAt(p.x, p.z); rider.reset(p, LODGE_OUT_YAW); lodge.enter(rider, 'counter'); }
  shopUi(true); counterOpen = false; counterEl.classList.add('hidden');
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  renderLodge();
  lodgeEl.classList.remove('hidden');
}
// back to walking around the lodge (out the front door to ride again)
function closeLodge() {
  lodgeEl.classList.add('hidden');
  game.mode = 'shop';
}

// ---------- inside the Grand Lodge: walk around, try on gear, pay at the counter ----------
const shopHintEl = document.getElementById('shop-hint'), shopBagEl = document.getElementById('shop-bag'), counterEl = document.getElementById('counter-panel');
let shopAct = null;          // the phone button in the lodge (sit down / stand up)
let counterOpen = false, counterSel = 0, counterMsg = '', shopNear = null, shopAlarmT = 0, shopMsg = '', shopMsgT = 0;
function shopUi(on) { shopBagEl.classList.toggle('hidden', !on); if (!on) { const sp = document.getElementById('seat-prompt'); if (sp) { sp.classList.add('hidden'); sp.dataset.key = ''; } shopHintEl.classList.add('hidden'); counterEl.classList.add('hidden'); counterOpen = false; } renderBag(); }
function enterShop(where = 'door') {
  if (smRide.active) { smRide.dismount(); setSmHint(null); }
  comp = null; compHudEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden'); sledHintEl.classList.add('hidden');
  race.reset(); raceHudEl.classList.add('hidden'); raceResultEl.classList.add('hidden');
  heli.hide(); heliUi.classList.add('hidden'); replayer.stop(); liftEl.classList.add('hidden'); menuEl.classList.add('hidden'); lodgeEl.classList.add('hidden');
  hud.show(false);
  game.mode = 'shop';
  lodge.enter(rider, where);
  shopUi(true);
  shopMsg = where === 'door' ? 'Welcome to the Grand Lodge! Try on gear in the shop on the left; pay and sign up at the counter.' : ''; shopMsgT = shopMsg ? 5 : 0;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}
// left the lodge some other way (menu, competition, helicopter...): anything not paid for goes back on the shelf
function leaveShop() {
  lodge.leave();
  if (wardrobe.unpaid().length) { wardrobe.dropUnpaid(); dressUp(); }
  shopUi(false);
}
function walkOut() {
  leaveShop();
  const p = LODGE_FRONT.clone(); p.y = terrain.heightAt(p.x, p.z);
  startRun(p, LODGE_OUT_YAW);
  game.holdJump = true;
}
const itemLine = (it) => `${it.name} <b>${money(it.price)}</b>`;
function renderBag() {
  const worn = SLOTS.map(s => wardrobe.wear[s]).filter(Boolean).map(id => ITEM_BY_ID[id]);
  const unpaid = wardrobe.unpaid(), total = unpaid.reduce((a, i) => a + i.price, 0);
  shopBagEl.innerHTML = `<div class="bag-title">🛍️ Wearing</div>` +
    (worn.length ? worn.map(it => `<div class="${wardrobe.owned.has(it.id) ? 'own' : 'unpaid'}">${wardrobe.owned.has(it.id) ? '✓ ' + it.name : '🏷️ ' + itemLine(it)}</div>`).join('') : '<div class="muted">Your own gear</div>') +
    (unpaid.length ? `<div class="bag-total">To pay: <b>${money(total)}</b> at the counter</div>` : '') +
    `<div class="bag-wallet">💰 ${money(comps.cash)}</div>`;
}
// put on (or take off) what's on a display
function tryDisplay(d) {
  const ids = d.items, wearing = ids.every(id => wardrobe.wear[ITEM_BY_ID[id].slot] === id);
  for (const id of ids) { const sl = ITEM_BY_ID[id].slot; if (wearing) delete wardrobe.wear[sl]; else wardrobe.wear[sl] = id; }
  wardrobe.save(); dressUp(); renderBag(); sfx.click();
  shopMsg = wearing ? 'Put back.' : ids.every(id => wardrobe.owned.has(id)) ? 'Wearing it.' : 'Looking good! Pay at the counter before you head out.'; shopMsgT = 2.5;
}
function counterRows() {
  const unpaid = wardrobe.unpaid(), rows = [];
  if (unpaid.length > 1) rows.push({ kind: 'buy', items: unpaid, label: `💳 Pay for everything · <b>${money(unpaid.reduce((a, i) => a + i.price, 0))}</b>` });
  for (const it of unpaid) rows.push({ kind: 'buy', items: [it], label: `💳 Buy the ${itemLine(it)}` });
  rows.push({ kind: 'comps', label: '🏆 Sign up for competitions' });
  rows.push({ kind: 'back', label: '👋 Back to shopping' });
  return rows;
}
function renderCounter() {
  const rows = counterRows(); counterSel = Math.min(counterSel, rows.length - 1);
  const usePad = !!input.padName || IS_XBOX, unpaid = wardrobe.unpaid();
  counterEl.innerHTML = `<div class="lodge-head"><div class="panel-title">🛎️ Counter</div><div class="wallet big-wallet">💰 <span class="cash-amt">${money(comps.cash)}</span><small>Prize money from competitions</small></div></div>` +
    `<div class="counter-say">${unpaid.length ? '“Find everything you were looking for?”' : '“Hi there! Sign up for a competition, or try on some gear in the shop.”'}</div>` +
    rows.map((r, i) => `<button class="counter-row ${i === counterSel ? 'sel' : ''}" data-i="${i}">${r.label}</button>`).join('') +
    (counterMsg ? `<div class="counter-msg">${counterMsg}</div>` : '') +
    `<div class="lodge-foot"><span class="muted">${usePad ? '🎮 D-pad pick · <b>A</b> choose · <b>B</b> back' : '↑ ↓ pick · <b>Enter</b> choose · <b>Esc</b> back · or click'}</span></div>`;
  counterEl.querySelectorAll('.counter-row').forEach(el => el.onclick = () => { counterSel = +el.dataset.i; counterDo(); });
}
function openCounter() { counterOpen = true; counterSel = 0; counterMsg = ''; counterEl.classList.remove('hidden'); shopHintEl.classList.add('hidden'); renderCounter(); }
function closeCounter() { counterOpen = false; counterEl.classList.add('hidden'); }
function counterDo() {
  const r = counterRows()[counterSel];
  if (!r) return;
  if (r.kind === 'back') { closeCounter(); return; }
  if (r.kind === 'comps') { closeCounter(); openLodge(); return; }
  const cost = r.items.reduce((a, i) => a + i.price, 0);
  if (comps.cash < cost) { counterMsg = `Not enough yet: that's ${money(cost)} and you have ${money(comps.cash)}. Win competitions to earn prize money.`; sfx.click(); renderCounter(); return; }
  comps.spend(cost);
  for (const it of r.items) wardrobe.owned.add(it.id);
  wardrobe.save(); sfx.chime(); renderBag(); showCash();
  counterMsg = `Thanks! ${r.items.length > 1 ? "They're" : "It's"} yours: ${r.items.map(i => i.name).join(', ')}.`;
  counterSel = 0; renderCounter();
}
function updateShop(dt, inp) {
  const pad = (...b) => b.some(i => inp.padTaps.has(i));
  if (counterOpen) {
    const n = counterRows().length;
    if (inp.upPressed) { counterSel = (counterSel + n - 1) % n; renderCounter(); }
    if (inp.downPressed) { counterSel = (counterSel + 1) % n; renderCounter(); }
    if (inp.confirmPressed) counterDo();
    else if (inp.menuPressed || pad(BTN.B)) closeCounter();
    lodge.update(dt, {}); lodge.cameraTo(camera, dt);
    return;
  }
  if (inp.menuPressed) { showMenu(); return; }
  const move = inp.up ? 1 : inp.down ? -1 : Math.abs(inp.stickY || 0) > 0.25 ? -inp.stickY : 0;
  const res = lodge.update(dt, { turn: inp.steer || 0, move, run: inp.brake || Math.abs(inp.stickY || 0) > 0.95 });
  if (res === 'exit') { walkOut(); return; }
  if (res === 'plaza') { goToPlaza(); return; }
  if (res === 'alarm') {
    sfx.alarm(); shopAlarmT = 3.2;
    const names = wardrobe.unpaid().map(i => i.name).join(', ');
    shopMsg = `🚨 BEEP BEEP! You haven't paid for the ${names}. Pay at the counter, or put it back.`; shopMsgT = 3.2;
  }
  shopAlarmT = Math.max(0, shopAlarmT - dt); shopMsgT = Math.max(0, shopMsgT - dt);
  // what's in front of you
  const near = lodge.nearby(), key = input.padName || IS_XBOX ? 'A' : 'Enter';
  let hint = '';
  if (lodge.atPlazaDoor()) hint = `🏙️ Door to the plaza · walk through it to go back`;
  else if (near && near.counter) hint = `🛎️ Counter · <b>${key}</b> pay for gear / sign up for competitions`;
  else if (near && (near.sitting || near.seat)) hint = '';      // the couch: just the small key prompt (like the plaza)
  else if (near) {
    const its = near.items.map(id => ITEM_BY_ID[id]), wearing = near.items.every(id => wardrobe.wear[ITEM_BY_ID[id].slot] === id);
    const owned = its.every(i => wardrobe.owned.has(i.id));
    hint = (near.outfit ? '🧍 Outfit: ' : '') + its.map(i => `${i.name} <b>${wardrobe.owned.has(i.id) ? 'owned' : money(i.price)}</b>`).join(' · ') +
      ` · <b>${key}</b> ${wearing ? 'take ' + (its.length > 1 ? 'them' : 'it') + ' off' : owned ? 'wear ' + (its.length > 1 ? 'them' : 'it') : 'try ' + (its.length > 1 ? 'them' : 'it') + ' on'}`;
  }
  if (shopMsgT > 0) hint = shopMsg + (hint ? '<br>' + hint : '');
  else if (!hint && !(near && (near.sitting || near.seat))) hint = `↑ ↓ walk · ← → turn · walk up to gear to try it on · out the front doors to ride · <b>${input.padName || IS_XBOX ? 'View' : 'Esc'}</b> menu`;
  if (shopHintEl.innerHTML !== hint) shopHintEl.innerHTML = hint;
  shopHintEl.classList.toggle('hidden', !hint);
  seatPrompt(near && (near.sitting || near.seat) ? (near.sitting ? 'Stand up' : 'Sit') : null, input.padName || IS_XBOX ? 'A' : 'E');
  shopHintEl.classList.toggle('alarm', shopAlarmT > 0);
  shopNear = near;
  if (inp.taps.has('KeyE') && near && (near.sitting || near.seat)) { if (near.sitting) lodge.stand(); else lodge.sit(near.seat); }
  else if (inp.confirmPressed && near) { if (near.counter) openCounter(); else if (near.sitting) lodge.stand(); else if (near.seat) lodge.sit(near.seat); else tryDisplay(near); }
  // (phones tap the small prompt itself)
  shopAct = null;
  lodge.cameraTo(camera, dt, (inp.lookX || 0) * 1.3);
}
// The couch prompt: a key and a word that pops up, the same as sitting on a bench in the plaza.
const seatPromptEl = document.createElement('button');
seatPromptEl.id = 'seat-prompt'; seatPromptEl.type = 'button'; seatPromptEl.className = 'hidden';
document.body.appendChild(seatPromptEl);
seatPromptEl.onclick = () => { if (game.mode !== 'shop' || !shopNear) return; if (shopNear.sitting) lodge.stand(); else if (shopNear.seat) lodge.sit(shopNear.seat); };
function seatPrompt(verb, key) {
  const k = verb ? verb + key : '';
  if (k === (seatPromptEl.dataset.key || '')) return;
  seatPromptEl.dataset.key = k;
  seatPromptEl.classList.toggle('hidden', !verb);
  if (verb) seatPromptEl.innerHTML = `<kbd>${key}</kbd>${verb}`;
}
shopHintEl.onclick = () => { if (game.mode !== 'shop' || counterOpen || !shopNear) return; if (shopNear.counter) openCounter(); else tryDisplay(shopNear); };

function renderLodge() {
  showCash();
  const usePad = !!input.padName || IS_XBOX;
  document.getElementById('lodge-cards').innerHTML = COMPS.map((c, i) => {
    if (c.sled) return `<button class="comp-card ${i === lodgeSel ? 'sel' : ''}" data-i="${i}"><span class="comp-icon">${c.icon}</span><b>${c.name}</b>` +
      `<span>Bobsled · Skeleton · Luge</span><span class="${sledBestAny() ? 'mine' : ''}">${sledBestAny() ? `Your best: ${fmtTime(sledBestAny())}` : 'Not tried yet'}</span></button>`;
    if (c.party) return `<button class="comp-card ${i === lodgeSel ? 'sel' : ''}" data-i="${i}"><span class="comp-icon">${c.icon}</span><b>${c.name}</b>` +
      `<span>Party game · 2 to 6 riders</span><span class="${ride.tagOn ? 'mine' : ''}">${ride.tagOn ? `On now · ${escapeHtml(ride._nameOf(ride.tag.it))} is IT` : ride.active ? `${ride.count} in your party` : 'Needs a friends party'}</span></button>`;
    const b = comps.data.best[c.id];
    const lead = comps.standings(c.id, null)[0];
    return `<button class="comp-card ${i === lodgeSel ? 'sel' : ''}" data-i="${i}"><span class="comp-icon">${c.icon}</span><b>${c.name}</b>` +
      `<span>Leader: ${lead.me ? 'You' : lead.name} · ${fmtValue(c, lead.value)}</span>` +
      `<span class="${b ? 'mine' : ''}">${b ? `Your best: ${fmtValue(c, b.value)} (${ordinal(b.place)})` : 'Not entered yet'}</span></button>`;
  }).join('');
  document.querySelectorAll('.comp-card').forEach(el => el.onclick = () => { const i = +el.dataset.i; if (i === lodgeSel) enterComp(COMPS[i].id); else { lodgeSel = i; renderLodge(); } });
  const c = COMPS[lodgeSel];
  if (c.sled) {
    document.getElementById('lodge-detail').innerHTML = `<div class="comp-desc">${c.icon} <b>${c.name}</b> · ${c.desc}</div>` +
      `<div class="muted">${SLED_KINDS.map(k => `${SLEDS[k].name}: ${sledBest[k] ? fmtTime(sledBest[k]) : '—'}`).join(' · ')}</div>`;
    document.getElementById('lodge-enter').textContent = 'Go to the start house';
    document.getElementById('lodge-help').innerHTML = usePad ? '🎮 D-pad pick · <b>A</b> go · <b>B</b> back to the lodge' : '← → pick · <b>Enter</b> go · <b>Esc</b> back to the lodge · or click';
    return;
  }
  if (c.party) {
    document.getElementById('lodge-detail').innerHTML = `<div class="comp-desc">${c.icon} <b>${c.name}</b> · ${c.desc}</div>` +
      `<div class="muted">${ride.tagOn ? `A round is on: ${escapeHtml(ride._nameOf(ride.tag.it))} is IT · ${fmtSecs(ride.tag.left)} left. Head back out and join in.`
        : !ride.active ? 'Start a party (Ride with friends) and share the code, then come back here to start a round.'
        : ride.count < 2 ? 'Waiting for at least one more rider in your party.' : `Starts a round for all ${ride.count} riders in your party, wherever they are on the mountain.`}</div>`;
    document.getElementById('lodge-enter').textContent = ride.tagOn ? 'Back out to play' : !ride.active ? 'Start a party first' : 'Start a round of tag';
    document.getElementById('lodge-help').innerHTML = usePad ? '🎮 D-pad pick · <b>A</b> start · <b>B</b> back to the lodge' : '← → pick · <b>Enter</b> start · <b>Esc</b> back to the lodge · or click';
    return;
  }
  document.getElementById('lodge-detail').innerHTML = `<div class="comp-desc">${c.icon} <b>${c.name}</b> · ${c.desc}</div>` +
    `<div class="muted">Prizes: ${PRIZES.map((v, i) => `${ordinal(i + 1)} ${money(v)}`).join(' · ')} · finishing ${money(FINISH_PRIZE)} · each achievement ${money(ACH_PRIZE)}</div>` +
    comps.boardHtml(c.id, null) +
    (c.id === 'sbx' ? `<div class="online-btns"><button id="btn-host" class="opt">🌐 Host an online race ${usePad ? '(X)' : '(O)'}</button><button id="btn-join" class="opt">🔑 Join with a code ${usePad ? '(Y)' : '(J)'}</button></div>` : '');
  if (c.id === 'sbx') { document.getElementById('btn-host').onclick = () => hostOnline(); document.getElementById('btn-join').onclick = () => joinOnline(); }
  document.getElementById('lodge-enter').textContent = c.id === 'sbx' ? 'Race the bots' : `Sign up: ${c.name}`;
  document.getElementById('lodge-help').innerHTML = usePad ? '🎮 D-pad pick · <b>A</b> sign up · <b>B</b> back to the lodge' : '← → pick · <b>Enter</b> sign up · <b>Esc</b> back to the lodge · or click';
}

function updateLodge(dt, inp) {
  const pad = (...b) => b.some(i => inp.padTaps.has(i));
  const n = COMPS.length;
  if (inp.leftPressed || inp.upPressed) { lodgeSel = (lodgeSel + n - 1) % n; renderLodge(); }
  if (inp.rightPressed || inp.downPressed) { lodgeSel = (lodgeSel + 1) % n; renderLodge(); }
  if (inp.confirmPressed) { enterComp(COMPS[lodgeSel].id); return; }
  if (inp.menuPressed || pad(BTN.B)) { closeLodge(); return; }
  if (COMPS[lodgeSel].id === 'sbx' && (pad(BTN.X) || inp.taps.has('KeyO'))) { hostOnline(); return; }
  if (COMPS[lodgeSel].id === 'sbx' && (pad(BTN.Y) || inp.taps.has('KeyJ'))) { joinOnline(); return; }
  // camera: inside, behind you at the counter
  lodge.update(dt, {});
  lodge.cameraTo(camera, dt);
}
document.getElementById('lodge-enter').onclick = () => enterComp(COMPS[lodgeSel].id);
document.getElementById('lodge-close').onclick = () => closeLodge();

// ---------- online snowboard cross (room codes) ----------
const onlineEl = document.getElementById('online-panel'), onlineBody = document.getElementById('online-body');
const online = { view: 'off', code: ['A', 'A', 'A', 'A'], cur: 0, msg: '', kind: 'sbx' };
const rideBadge = document.getElementById('ride-badge');
const curNet = () => online.kind === 'ride' ? rideNet : net;
ride.onChange = (list) => { familyLooks(list || rideNet.players); resolveChar(rideNet); if (game.mode === 'online' && online.kind === 'ride') renderOnline(); updateFriendsBtn(); };
// your party's name: the family party (from the plaza) has no code to share
const roomLabel = () => isFamilyParty(rideNet.code) ? 'Family' : rideNet.code;
// family members from the plaza ride as their own plaza characters: built from the look each one shares
let myLook = null;
const lookPending = new Set();
function familyLooks(list) {
  for (const p of list) {
    if (p.id === rideNet.id || !isPlazaChar(p.char) || !p.look || CHAR_BY_ID[p.char] || lookPending.has(p.char)) continue;
    lookPending.add(p.char);
    lookModel(p.look).then((url) => {
      if (!url) return;
      addFamilyCharacter(p.char, p.name, url);
      const f = ride.friends.get(p.id);
      if (f) ride._dress(f, p.char, p.name);
      updateFriendsBtn();
    });
  }
}
function updateFriendsBtn() {
  document.getElementById('friends-label').textContent = ride.active ? (isFamilyParty(rideNet.code) ? 'Your family party' : `Your party · room ${rideNet.code}`) : 'Ride with friends';
  document.getElementById('friends-sub').textContent = ride.active ? `${ride.count} rider${ride.count === 1 ? '' : 's'} · invite or leave` : 'Start a party or join one with a code';
  renderParty();
}
function openFriends() { online.kind = 'ride'; openOnline(ride.active ? 'lobby' : 'choose'); }
net.on = (event, payload) => {
  if (event === 'start') { if (game.mode === 'online') startOnlineRace(payload); }
  else sbx.receive(event, payload);
};
net.onPlayers = (list) => { resolveChar(net); sbx.playersChanged(list); if (game.mode === 'online') renderOnline(); };

function openOnline(view) {
  game.mode = 'online'; online.view = view; online.msg = '';
  menuEl.classList.add('hidden'); lodgeEl.classList.add('hidden'); raceResultEl.classList.add('hidden'); compHudEl.classList.add('hidden'); hud.show(false);
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  onlineEl.classList.remove('hidden');
  renderOnline();
}
async function connectTo(code) {
  online.view = 'connecting'; online.code = code.split(''); renderOnline();
  try {
    const N = curNet();
    if (online.kind === 'ride' && rideNet.code && rideNet.code !== code) {
      if (isFamilyParty(rideNet.code)) awayFromFamily();
      rideNet.send('bye', { id: rideNet.id }); ride.clear();
    }
    if (online.kind === 'ride' && isFamilyParty(code)) backWithFamily();
    await N.join(code, { name: racerName(), char: game.char, look: myLook, sport: game.sport, regular: game.regular }, online.kind);
    // wait a moment for the room list, then make sure there's space
    await new Promise(r => setTimeout(r, 700));
    if (N.players.length > MAX_PLAYERS && !N.players.slice(0, MAX_PLAYERS).some(p => p.id === N.id)) { await N.leave(); online.view = 'code'; online.msg = `Room ${code} is full (6 riders).`; }
    else online.view = 'lobby';
    updateFriendsBtn();
  } catch (e) { online.view = 'code'; online.msg = `Couldn't connect: ${e.message}. Check the code and your internet, then try again.`; }
  if (game.mode === 'online') renderOnline();
}
function hostOnline(kind = 'sbx') { online.kind = kind; openOnline('connecting'); connectTo(newCode()); }
function joinOnline(kind = 'sbx') { online.kind = kind; online.code = ['A', 'A', 'A', 'A']; online.cur = 0; openOnline('code'); }
async function leaveOnline(toLodge = true) {
  if (online.kind === 'ride' && game.mode === 'online') {
    // leaving a ride-together room
    const wasFamily = isFamilyParty(rideNet.code);
    if (rideNet.code) rideNet.send('bye', { id: rideNet.id });
    if (wasFamily) awayFromFamily();
    await rideNet.leave(); ride.clear(); updateFriendsBtn(); onlineEl.classList.add('hidden'); online.view = 'off'; online.kind = 'sbx';
    showMenu();
    // a room with friends is a one-off: leaving it puts you back with your family
    if (!wasFamily && familyPartyCode()) { backWithFamily(); joinFamilyParty(familyPartyCode(), true); }
    return;
  }
  if (net.code) net.send('left', { id: net.id });
  await net.leave(); online.view = 'off'; onlineEl.classList.add('hidden');
  if (toLodge && game.mode === 'online') openLodge();
}
// leave the friends panel but stay in the room
function closeFriends(go = false) { onlineEl.classList.add('hidden'); online.view = 'off'; online.kind = 'sbx'; if (go) startHeliOrRun(); else showMenu(); }
function startHeliOrRun() { startRun(); }
// tag (a lodge competition): start a round for everyone in your party, then ride out of the lodge
function startTagRound() {
  if (!ride.active) { lodgeEl.classList.add('hidden'); openFriends(); return; }
  if (ride.count < 2) { hud.popup('🏷️ Tag needs at least 2 riders in your party', 0, true); return; }
  if (!ride.tagOn) ride.startTag();
  closeLodge();
}
// after an online race: back to the room for another
function backToRoom() {
  if (!net.code) { openLodge(); return; }
  sbx.stop(); comp = null; raceResultEl.classList.add('hidden');
  const p = LODGE_FRONT.clone(); p.y = terrain.heightAt(p.x, p.z); rider.reset(p, LODGE_OUT_YAW);
  openOnline('lobby');
}

function renderOnline() {
  const usePad = !!input.padName || IS_XBOX, go = document.getElementById('online-go'), help = document.getElementById('online-help');
  const N = curNet(), rideKind = online.kind === 'ride';
  onlineEl.querySelector('.panel-title').textContent = rideKind ? '👥 Ride with friends' : '🌐 Snowboard Cross · Online';
  onlineEl.querySelector('.lodge-head .muted').textContent = rideKind ? 'Up to 6 riders · see each other anywhere on the mountain' : 'Up to 6 riders · bots fill the empty gates';
  document.getElementById('online-leave').textContent = rideKind && (online.view === 'choose' || online.view === 'code') && ride.active ? 'Back' : rideKind && online.view === 'lobby' ? (isFamilyParty(N.code) ? 'Leave family party' : 'Leave room') : 'Leave';
  if (online.view === 'choose') {
    const fam = familyPartyCode() && !isFamilyParty(rideNet.code);
    onlineBody.innerHTML = `<div class="comp-desc">Playing with friends this time? Start a room and tell them the code, or join theirs. Everyone in the room sees each other riding, on the lifts and flying.${familyPartyCode() ? ' When you leave the room, you go back to your family party.' : ''}</div>` +
      `<div class="choose-btns"><button id="btn-ride-host" class="big">👥 Host a room ${usePad ? '(X)' : '(O)'}</button><button id="btn-ride-join" class="opt">🔑 Join with a code ${usePad ? '(Y)' : '(J)'}</button>` +
      (fam ? `<button id="btn-ride-family" class="opt">🏡 Back to my family party</button>` : '') + `</div>`;
    document.getElementById('btn-ride-host').onclick = () => hostOnline('ride');
    document.getElementById('btn-ride-join').onclick = () => joinOnline('ride');
    if (fam) document.getElementById('btn-ride-family').onclick = () => { online.kind = 'ride'; openOnline('connecting'); connectTo(familyPartyCode()); };
    go.classList.add('hidden'); help.innerHTML = usePad ? '🎮 <b>X</b> host · <b>Y</b> join · <b>B</b> back' : '<b>O</b> host · <b>J</b> join · <b>Esc</b> back';
    return;
  }
  if (online.view === 'lobby' && rideKind) {
    const list = N.players.slice(0, MAX_PLAYERS);
    onlineBody.innerHTML = (isFamilyParty(N.code) ? `<div class="comp-desc">🏡 Your family party: everyone in your family joins it when they open Snow Runner. This device remembers it.</div>` +
        `<div class="choose-btns"><button id="btn-ride-friends" class="opt">👥 Play with friends instead ${usePad ? '(Y)' : '(J)'}</button></div>`
      : `<div class="comp-desc">Room code (tell your friends):</div><div class="room-code">${N.code.split('').map(ch => `<span>${ch}</span>`).join('')}</div>`) +
      `<div class="panel-title">Riders in the room (${list.length} / ${MAX_PLAYERS})</div><div class="online-players">` +
      list.map(p => `<div class="${p.id === N.id ? 'me' : ''}">${charTag(p.id === N.id ? game.char : p.char)}${escapeHtml(p.name)}${p.id === N.id ? ' (you)' : ''}</div>`).join('') + '</div>' +
      `<div class="muted">Go ride: helicopter, summit, lifts or competitions. You'll see each other with name tags (and on the lift's trail map). You stay in the room until you leave it. ${usePad ? 'X' : 'A / S / D / F'} (a grab button) on the snow shoves whoever's beside you.</div>` +
      `<div class="tag-box"><b>👑 The crown</b> goes to whoever has the highest score right now, and moves to anyone who beats it.<br>` +
      `<b>🏷️ Tag</b> is a game you can start for the whole party from the Grand Lodge's competitions.` +
      (ride.tagOn ? `<br><span class="pr">A round is on: ${escapeHtml(ride._nameOf(ride.tag.it))} is IT · ${fmtSecs(ride.tag.left)} left</span>` : '') + '</div>';
    const fb = document.getElementById('btn-ride-friends');
    if (fb) fb.onclick = () => openOnline('choose');
    go.textContent = 'Go ride!'; go.classList.remove('hidden');
    help.innerHTML = usePad ? '🎮 <b>A</b> go ride · <b>B</b> back to the menu · <b>X</b> leave the room' : '<b>Enter</b> go ride · <b>Esc</b> back to the menu · <b>X</b> leave the room';
    return;
  }
  if (online.view === 'code') {
    onlineBody.innerHTML = `<div class="comp-desc">Type the 4-letter code from whoever is hosting${rideKind ? '' : ' the race'}.</div>` +
      (IS_TOUCH ? `<input id="code-input" class="code-input" maxlength="4" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" inputmode="text" value="${online.code.join('') === 'AAAA' ? '' : online.code.join('')}">`
        : `<div class="room-code">${online.code.map((ch, i) => `<span class="${i === online.cur ? 'cur' : ''}">${ch}</span>`).join('')}</div>`) +
      (online.msg ? `<div class="pr">${escapeHtml(online.msg)}</div>` : '');
    const ci = document.getElementById('code-input');
    if (ci) {
      ci.oninput = () => { const v = ci.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (ci.value !== v) ci.value = v; online.code = v.padEnd(4, 'A').split(''); };
      ci.onkeydown = (e) => { if (e.key === 'Enter' && ci.value.length === 4) { e.preventDefault(); connectTo(ci.value.toUpperCase()); } };
      setTimeout(() => ci.focus(), 50);
    }
    go.textContent = 'Join'; go.classList.remove('hidden');
    if (IS_TOUCH) { help.textContent = ''; return; }
    help.innerHTML = usePad ? '🎮 D-pad ↑ ↓ change letter · ← → move · <b>A</b> join · <b>B</b> back' : 'Type the letters · <b>Enter</b> join · <b>Esc</b> back';
  } else if (online.view === 'connecting') {
    onlineBody.innerHTML = '<div class="comp-desc">Connecting…</div>'; go.classList.add('hidden'); help.textContent = '';
  } else if (online.view === 'lobby') {
    const host = net.isHost, list = net.players.slice(0, MAX_PLAYERS);
    onlineBody.innerHTML = `<div class="comp-desc">Room code (tell your friends):</div><div class="room-code">${net.code.split('').map(ch => `<span>${ch}</span>`).join('')}</div>` +
      `<div class="panel-title">Riders in the room (${list.length} / ${MAX_PLAYERS})</div><div class="online-players">` +
      list.map((p, i) => `<div class="${p.id === net.id ? 'me' : ''}">${i === 0 ? '⭐ ' : ''}${charTag(p.id === net.id ? game.char : p.char)}${escapeHtml(p.name)}${p.id === net.id ? ' (you)' : ''}</div>`).join('') + '</div>' +
      `<div class="muted">${host ? `You're the host: start when everyone's in. ${MAX_PLAYERS - list.length} bot${MAX_PLAYERS - list.length === 1 ? '' : 's'} will fill the empty gates.` : 'Waiting for the host (⭐) to start the race…'}</div>`;
    go.textContent = 'Start race'; go.classList.toggle('hidden', !host);
    help.innerHTML = usePad ? `🎮 ${host ? '<b>A</b> start · ' : ''}<b>B</b> leave the room` : `${host ? '<b>Enter</b> start · ' : ''}<b>Esc</b> leave the room`;
  }
}

function startOnlineRace(plan) {
  if (!plan.players.some(p => p.id === net.id)) { online.msg = 'A race started without you. You can join the next one.'; renderOnline(); return; }
  enterComp('sbx', plan);
}
function hostStart() {
  if (!net.isHost) return;
  const list = net.players.slice(0, MAX_PLAYERS), lanes = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
  const plan = { players: list.map((p, i) => ({ id: p.id, name: p.name, lane: lanes[i], char: p.id === net.id ? game.char : p.char })), bots: SbxRace.botPlan(MAX_PLAYERS - list.length, lanes.slice(list.length), list.map(p => p.id === net.id ? game.char : p.char)) };
  net.send('start', plan);
  startOnlineRace(plan);
}
document.getElementById('online-go').onclick = () => { if (online.view === 'code') connectTo(online.code.join('')); else if (online.view === 'lobby') { if (online.kind === 'ride') closeFriends(true); else hostStart(); } };
document.getElementById('online-leave').onclick = () => { if (online.kind === 'ride' && (online.view === 'choose' || online.view === 'code') && ride.active) openOnline('lobby'); else leaveOnline(true); };

function updateOnline(dt, inp) {
  const pad = (...b) => b.some(i => inp.padTaps.has(i));
  const rideKind = online.kind === 'ride';
  if (inp.menuPressed || pad(BTN.B)) {
    if (rideKind) { if (online.view === 'lobby') closeFriends(false); else if (online.view === 'code' || online.view === 'choose') { if (online.view === 'code') { online.view = 'choose'; renderOnline(); } else if (ride.active) openOnline('lobby'); else closeFriends(false); } return; }
    if (online.view === 'code') { onlineEl.classList.add('hidden'); online.view = 'off'; openLodge(); } else leaveOnline(true); return;
  }
  if (rideKind && online.view === 'choose') { if (pad(BTN.X) || inp.taps.has('KeyO')) hostOnline('ride'); else if (pad(BTN.Y) || inp.taps.has('KeyJ')) joinOnline('ride'); }
  if (rideKind && online.view === 'lobby') { if (inp.confirmPressed) { closeFriends(true); return; } if (pad(BTN.X) || inp.taps.has('KeyX')) { leaveOnline(); return; } if (isFamilyParty(rideNet.code) && (pad(BTN.Y) || inp.taps.has('KeyJ'))) { openOnline('choose'); return; } }
  if (online.view === 'code') {
    let changed = false;
    for (const t of inp.taps) {
      const m = /^Key([A-Z])$/.exec(t);
      if (m && LETTERS.includes(m[1])) { online.code[online.cur] = m[1]; online.cur = Math.min(3, online.cur + 1); changed = true; }
      if (t === 'Backspace') { online.cur = Math.max(0, online.cur - (online.code[online.cur] === 'A' ? 1 : 0)); online.code[online.cur] = 'A'; changed = true; }
    }
    const L = LETTERS.length, idx = LETTERS.indexOf(online.code[online.cur]);
    if (pad(BTN.UP)) { online.code[online.cur] = LETTERS[(idx + 1) % L]; changed = true; }
    if (pad(BTN.DOWN)) { online.code[online.cur] = LETTERS[(idx + L - 1) % L]; changed = true; }
    if (pad(BTN.RIGHT) || inp.taps.has('ArrowRight')) { online.cur = Math.min(3, online.cur + 1); changed = true; }
    if (pad(BTN.LEFT) || inp.taps.has('ArrowLeft')) { online.cur = Math.max(0, online.cur - 1); changed = true; }
    if (inp.confirmPressed) { connectTo(online.code.join('')); return; }
    if (changed) renderOnline();
  } else if (!rideKind && online.view === 'lobby' && inp.confirmPressed && net.isHost) hostStart();
  // camera: same lodge view behind the panel
  const t = performance.now() / 9000;
  const cp = lodgeToWorld(14 + Math.sin(t) * 3, 32), cl = lodgeToWorld(0, 4);
  camera.position.set(cp.x, terrain.heightAt(cp.x, cp.z) + 6, cp.z);
  camera.lookAt(cl.x, terrain.heightAt(LODGE.x, LODGE.z) + 3.5, cl.z);
  rider.updateVisual(dt, {});
}

// ---------- achievements ----------
const achPanel = document.getElementById('ach-panel');
let achOpen = false;
function toggleAch(on) {
  achOpen = on;
  if (on) ach.render(document.getElementById('ach-body'));
  achPanel.classList.toggle('hidden', !on);
}
const BOARD_GRAB = { ...Object.fromEntries(Object.entries(SKI_GRABS).map(([b, s]) => [s, b])), Indy: 'Indy', Melon: 'Melon', Method: 'Method', 'Nose Grab': 'Nose Grab' };
let airCtx = null;
const chuteRun = terrain.runById.chute, chuteIdx = terrain.runs.indexOf(chuteRun);
function pipeCoords(p) { const P = terrain.pipe; const dx = p.x - P.ox, dz = p.z - P.oz; return { u: dx * P.ax + dz * P.az, l: dx * P.cx + dz * P.cz }; }
function placeCtx(p) {
  const q = terrain._q(p.x, p.z);
  return { pos: p.clone(), land: terrain.landformAt(p.x, p.z), rock: terrain.snowRockIndex(p.x, p.z), lifts: lifts.map(l => l.laneCoords(p.x, p.z)),
    chuteD: terrain.runDist[chuteIdx][q], chuteS: terrain.runS[chuteIdx][q], pipe: pipeCoords(p) };
}
function onTakeoffAch() { airCtx = placeCtx(rider.pos); airCtx.pipeAir = rider.pipeAir; airCtx.lipMax = 0; }
function onLandAch(res, parts, airTime) {
  if (airTime > 0.4) ach.unlock('first_air');
  for (const p of parts) {
    const n = p.name;
    const deg = parseInt(n, 10);
    if (deg >= 180) ach.unlock('spin180');
    if (deg >= 360) ach.unlock('spin360');
    if (deg >= 540) ach.unlock('spin540');
    if (deg >= 720) ach.unlock('spin720');
    if (deg >= 1080) ach.unlock('spin1080');
    if (n.includes('Backflip')) ach.unlock('backflip');
    if (n.includes('Front Flip')) ach.unlock('frontflip');
    if (/Double|Triple|\dx /.test(n) && n.includes('lip')) ach.unlock('double');
    if (n.includes('Phantom')) ach.unlock('phantom');
    if (BOARD_GRAB[n]) ach.addToSet('grabs', BOARD_GRAB[n]);
    if (/50-50|Slide|Boardslide|Log/.test(n)) ach.unlock('grind');
    if (/Slide|Boardslide/.test(n)) ach.unlock('slide');
    if (n.startsWith('Log')) ach.unlock('log');
  }
  if (res && res.mult >= 3) ach.unlock('combo3');
  if (airTime >= 2.5) ach.unlock('hang');
  if (!airCtx) return;
  const a = airCtx, b = placeCtx(rider.pos);
  if (a.pipeAir && airTime > 0.3) { ach.unlock('pipe'); if (a.lipMax >= 3) ach.unlock('pipe_big'); }
  if (a.rock >= 0 && airTime > 0.4) ach.addToSet('rocks', a.rock);
  if (a.land.ridge && a.land.ridge.v > -5 && a.land.ridge.v < 5 && airTime > 0.5) ach.unlock('ridge');
  if (a.land.cliff && a.land.cliff.v > -8 && a.land.cliff.v < 3 && b.land.cliff && b.land.cliff.i === a.land.cliff.i && b.land.cliff.v > 4) { ach.unlock('cliff'); ach.addToSet('cliffs', 'c' + a.land.cliff.i); }
  if (a.chuteD < chuteRun.hw + 8 && a.chuteS > chuteRun.cliffS - 14 && a.chuteS < chuteRun.cliffS + 1.5 && b.chuteS > chuteRun.cliffS + 3) {
    ach.unlock('cliff'); ach.addToSet('cliffs', 'chute');
    if (b.chuteS > chuteRun.cliffS + 25) ach.unlock('gap_chute');
  }
  lifts.forEach((l, i) => {
    const c0 = a.lifts[i], c1 = b.lifts[i];
    if (c0.d > 15 && c0.d < l.length - 15 && c1.d > 15 && c1.d < l.length - 15 && Math.sign(c0.l) !== Math.sign(c1.l) && Math.abs(c0.l) > 4 && Math.abs(c1.l) > 4) ach.unlock('gap_lift');
  });
  const g0 = a.land.gully, g1 = b.land.gully;
  if (g0 && g1 && g0.i === g1.i && g0.side !== g1.side && g0.d > g0.hw - 4 && g1.d > g1.hw - 4) ach.unlock('gap_gully');
  const P = terrain.pipe, lip = PIPE.fw + PIPE.wallW - 1;
  if (a.pipe.u > 0 && a.pipe.u < P.L && b.pipe.u > 0 && b.pipe.u < P.L && Math.abs(a.pipe.l) > lip && Math.abs(b.pipe.l) > lip && Math.sign(a.pipe.l) !== Math.sign(b.pipe.l)) ach.unlock('gap_pipe');
  if (a.pipe.u > 0 && a.pipe.u < P.L && Math.abs(a.pipe.l) > PIPE.fw + PIPE.wallW + 0.5 && Math.abs(a.pipe.l) < PIPE.outer && Math.abs(b.pipe.l) > PIPE.outer + 2) ach.unlock('cliffhanger');
}
// every frame while riding
const gullyTime = [0, 0, 0, 0, 0, 0];
function trackAch(dt) {
  const st = rider.state;
  if ((st === 'ride' || st === 'air') && rider.speed >= 64.5 / 2.237) ach.unlock('speed');
  if ((st === 'ride' || st === 'air') && rider.speed >= 99.5 / 2.237) ach.unlock('speed100');
  if (st === 'grind' && rider.rail && rider.rail.kind === 'liftcable') ach.unlock('cable');
  if (st === 'grind' && rider.rail && rider.rail.kind === 'srail' && !rider.rail.next) ach.unlock('srail');
  if (game.score >= 10000) ach.unlock('score10k');
  if (st === 'air' && airCtx && airCtx.pipeAir) airCtx.lipMax = Math.max(airCtx.lipMax, rider.pos.y - terrain.terrainHeight(rider.pos.x, rider.pos.z) - PIPE.H);
  if (st === 'ride') {
    if (terrain.groomAt(rider.pos.x, rider.pos.z) < 0.3) ach.addCount('powder', rider.speed * dt);
    const g = terrain.landformAt(rider.pos.x, rider.pos.z).gully;
    if (g && g.d < g.hw * 0.8) {
      gullyTime[g.i] += dt;
      if (g.i < 3 && gullyTime[g.i] > 2) ach.addToSet('gullies', 'g' + g.i);
      if (g.i >= 3 && gullyTime[g.i] > 1.5) { ach.unlock('bowl_chute'); ach.addToSet('bowl_chutes', 'c' + g.i); }    // backside chutes
    }
    if (rider.pos.z > 140) ach.unlock('bowl');
  }
  if (Math.hypot(rider.pos.x - YETI.x, rider.pos.z - YETI.z) < 14) ach.unlock('yeti');
  const last = game.runsVisited[game.runsVisited.length - 1];
  if (last && last.t > 3 && last.id !== 'mines') ach.addToSet('runs', last.id);
}

// ---------- chairlift ride ----------
const liftEl = document.getElementById('lift-ui');
const replayEl = document.getElementById('replay-ui');
const liftCam = { yaw: 0, pitch: -0.3 };
let chairIdx = 0, hlSel = 0;

// Get on lift `l`. With glide, the rider slides from where they are into the loading spot first.
let glide = null;
function startLift(l = lifts[0], doGlide = false) {
  curLift = l;
  if (race.state === 'running') race.abort();
  comp = null; compHudEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden');
  raceHudEl.classList.add('hidden');
  document.querySelector('#lift-ui .lift-name').textContent = '🚡 ' + l.name;
  game.mode = 'liftwait';
  hud.show(false);
  liftEl.classList.remove('hidden');
  replayEl.classList.add('hidden');
  const loadYaw = Math.atan2(curLift.f.x, -curLift.f.z);
  // you wait at the end of the ropes, just behind the bull wheel where no chair passes
  loading = { phase: 'wait', uP: WAIT_U, ahead: -1 };
  if (doGlide) {
    glide = { from: rider.pos.clone(), yaw0: rider.yaw, yaw1: loadYaw, t: 0 };
    rider.reset(rider.pos.clone(), rider.yaw);
  } else {
    glide = null;
    rider.reset(linePoint(curLift, WAIT_U), loadYaw);
    chase.snap(rider);
  }
  rider.vel.set(0, 0, 0);
  chairIdx = -1;
  hlSel = 0;
  renderHighlights();
  document.getElementById('lift-status').textContent = doGlide ? 'Getting in line…' : 'Wait for the chair…';
}

// Loading like a real detachable lift: chairs bunch up ~3 m apart through the station, so you step out
// right behind a chair as it passes, follow it to the load spot, and the next chair scoops you up.
const WAIT_U = -3.2;
let loading = null;
function linePoint(l, u) {
  const p = l.bottom.clone().addScaledVector(l.f, u).addScaledVector(l.p, 2.3);
  p.y = terrain.heightAt(p.x, p.z);
  return p;
}
// distance of chair i past the start of the up line (negative = still coming round the bull wheel)
function chairDu(l, i) { const u = l.chairU(i); return u > l.total / 2 ? u - l.total : u; }
function updateLoading(dt) {
  const l = curLift, L = loading, n = l.chairs.length;
  const FOLLOW_GAP = l.slowSpeed * (l.period / n) / 2;      // half the gap between chairs in the station
  if (L.phase === 'wait') {
    // a chair just coming round the wheel: step out behind it
    for (let i = 0; i < n; i++) { const du = chairDu(l, i); if (du > WAIT_U + FOLLOW_GAP && du < WAIT_U + FOLLOW_GAP + 0.8) { L.ahead = i; L.phase = 'follow'; break; } }
    if (L.phase === 'wait') { animatePush(dt, false); document.getElementById('lift-status').textContent = 'Wait for the chair in front to pass…'; return; }
    chairIdx = (L.ahead - 1 + n) % n;     // the chair behind it is yours
  }
  if (L.phase === 'follow') {
    const want = Math.min(l.loadU, chairDu(l, L.ahead) - FOLLOW_GAP);
    const prev = L.uP;
    L.uP = Math.max(L.uP, want);
    rider.pos.copy(linePoint(l, L.uP));
    rider.yaw = Math.atan2(l.f.x, -l.f.z);
    rider.vel.copy(l.f).multiplyScalar((L.uP - prev) / Math.max(dt, 1e-4));
    terrain.normalAt(rider.pos.x, rider.pos.z, rider.normal);
    document.getElementById('lift-status').textContent = L.uP >= l.loadU - 0.01 ? 'Sit back as the chair comes…' : 'Follow the chair to the blue line…';
    animatePush(dt, L.uP - prev > 0.0005);
    if (L.uP >= l.loadU - 0.01) { L.phase = 'ready'; rider.vel.set(0, 0, 0); }
  }
  if (L.phase === 'ready') animatePush(dt, false);
}

// shuffle along in the lift line with the same one-foot push (or poles) you use on flats
function animatePush(dt, moving) {
  rider.pushAmt += ((moving ? 1 : 0) - rider.pushAmt) * (1 - Math.exp(-6 * dt));
  if (rider.pushAmt > 0.02) rider.pushPhase = (rider.pushPhase + dt * 1.3) % 1; else rider.pushPhase = 0;
}

function updateGlide(dt) {
  animatePush(dt, true);
  glide.t = Math.min(1, glide.t + dt / 1.1);
  const e = glide.t * glide.t * (3 - 2 * glide.t);
  const p = glide.from.clone().lerp(linePoint(curLift, WAIT_U), e);
  p.y = terrain.heightAt(p.x, p.z);
  let dy = glide.yaw1 - glide.yaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  rider.pos.copy(p); rider.yaw = glide.yaw0 + dy * e;
  rider.vel.set(Math.sin(rider.yaw), 0, -Math.cos(rider.yaw)).multiplyScalar(1 * (1 - e) + 0.01);
  terrain.normalAt(p.x, p.z, rider.normal);
  rider.brakeAmt = 0;
  if (glide.t >= 1) {
    glide = null; rider.brakeAmt = 0; rider.vel.set(0, 0, 0);
  }
  return;
}

// ---------- today: every point scored and every foot skied or ridden down, all day (saved in this browser) ----------
const today = (() => {
  const key = new Date().toLocaleDateString('en-CA');
  let d = null;
  try { d = JSON.parse(localStorage.getItem('snowToday') || 'null'); } catch {}
  if (!d || d.date !== key) d = { date: key, points: 0, vert: 0, runs: 0 };
  return d;
})();
let todayLastScore = 0, todaySaveT = 0, todayY = null;
const dayEl = document.getElementById('hud-day'), vertEl = document.getElementById('hud-vert');
function saveToday() { try { localStorage.setItem('snowToday', JSON.stringify(today)); } catch {} }
function updateToday(dt) {
  // new day while playing (past midnight): start over
  const key = new Date().toLocaleDateString('en-CA');
  if (key !== today.date) { today.date = key; today.points = 0; today.vert = 0; today.runs = 0; }
  // points: whatever this run's score went up by (it starts over at 0 each run)
  if (game.score > todayLastScore) today.points += game.score - todayLastScore;
  todayLastScore = game.score;
  // vertical: going down the mountain on skis or a board (not snowmobiles, sleds or the wingsuit)
  const skiing = game.mode === 'run' && (rider.state === 'ride' || rider.state === 'air' || rider.state === 'grind') && !rider.climbing;
  const y = rider.pos.y;
  if (skiing && todayY !== null && todayY - y > 0 && todayY - y < 15) today.vert += todayY - y;
  todayY = skiing ? y : null;
  const pts = today.points.toLocaleString(), ft = `${Math.round(today.vert * 3.281).toLocaleString()} ft down`;
  if (dayEl.textContent !== pts) dayEl.textContent = pts;
  if (vertEl.textContent !== ft) vertEl.textContent = ft;
  todaySaveT += dt; if (todaySaveT > 5) { todaySaveT = 0; saveToday(); }
}
window.addEventListener('pagehide', saveToday);

// ---------- weather ----------
function updateWeather(dt) {
  const sm = game.mode === 'snowmo', P = sm ? smRide.pos : rider.pos;
  const out = game.mode === 'run' || sm;
  const evs = weather.update(dt, { camera, playerPos: out ? P : null, inBC: out && inBackcountry(P), under: game.mode === 'run' && !!rider.onIce, indoors: game.mode === 'shop' || game.mode === 'lodge' });
  for (const ev of evs) {
    if (ev.type === 'storm-start') { if (out) hud.popup(ev.kind === 'blizzard' ? '🌬️ Blizzard! Hard to see out there' : '🌨️ It\'s starting to snow', 0); }
    else if (ev.type === 'fresh-snow') { tracks.clear(); npcTracks.clear(); }      // (the storm fills in everyone's tracks)
    else if (ev.type === 'avalanche-far') { if (out) hud.popup('🏔️ Avalanche in the backcountry!', 0); sfx.rumble(0.35); }
    else if (ev.type === 'avalanche-warning') { if (out) { hud.popup('⚠️ AVALANCHE! Get out of its way!', 0, true); chase.shake = 0.6; } sfx.rumble(1); }
    else if (ev.type === 'avalanche-hit') {
      if (sm) leaveSnowmo('🏔️ Caught in an avalanche!'); else if (game.mode === 'run' && rider.state !== 'crash') rider.doCrash('🏔️ Caught in an avalanche!');
      chase.shake = 1;
    }
  }
}

// ---------- wildlife ----------
const isNight = () => dayNight.isNight();       // the yeti and the UFO only come out at night
let bearT = 0;
const clockEl = document.getElementById('hud-clock'); let clockT = 0;                      // after a bear gets you: seconds until you're back at the lodge
function updateCreatures(dt) {
  const sm = game.mode === 'snowmo', P = sm ? smRide.pos : rider.pos, V = sm ? smRide.vel : rider.vel;
  const active = (game.mode === 'run' || sm) && !game.paused;
  const evs = creatures.update(dt, { pos: P, vel: V, speed: Math.hypot(V.x, V.z), onSnowmo: sm, inMine: !sm && !!rider.onIce, camera, active, isNight });
  for (const ev of evs) {
    if (ev.type === 'bear-hit' && bearT <= 0) {
      if (sm) leaveSnowmo('🐻 A bear knocked you off your snowmobile!'); else if (rider.state !== 'crash') rider.doCrash('🐻 A bear knocked you down!');
      chase.shake = 0.9; bearT = 2.4;
    } else if (ev.type === 'bump') {
      if (sm) leaveSnowmo(`💥 Hit ${ev.name}!`); else if (rider.state === 'ride' || rider.state === 'air') rider.doCrash(`Ran into ${ev.name}!`);
    } else if (ev.type === 'yeti-seen') { hud.popup('👣 You spotted the Yeti!', 0); chase.shake = 0.3; }
    else if (ev.type === 'yeti-hid') hud.popup('The Yeti ran off into the trees and hid…', 0);
    else if (ev.type === 'bats') hud.popup('🦇 Bats!', 0);
  }
  // the bear got you: back to the lodge to warm up
  if (bearT > 0 && (bearT -= dt) <= 0 && game.mode === 'run') {
    const p = LODGE_FRONT.clone(); p.y = terrain.heightAt(p.x, p.z); rider.reset(p, LODGE_OUT_YAW);
    enterShop('door');
    shopMsg = '🐻 That bear got you! Warm up by the fire, then head back out the front doors.'; shopMsgT = 6;
  }
}

// Riding into a lift line ends the run.
function endRun(l) {
  recorder.finishRun();
  const rows = [
    ['Time', fmtTime(game.time)],
    ['Score', game.score.toLocaleString()],
    ['Runs', runsSummary() || '—'],
    ['Best trick', game.bestTrick ? `${game.bestTrick.name} (${game.bestTrick.points.toLocaleString()})` : '—'],
    ['Top speed', `${Math.round(rider.topSpeed * 2.237)} mph`],
    ['Crashes', game.crashes],
    ['Today', `${today.points.toLocaleString()} pts · ${Math.round(today.vert * 3.281).toLocaleString()} ft down · ${++today.runs} run${today.runs === 1 ? '' : 's'}`],
  ];
  saveToday();
  document.getElementById('run-summary').innerHTML = '<div class="panel-title">Last run</div><table>' + rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') + '</table>';
  startLift(l, true);
}

// Near the base: which lift is closest, how far, and which way (relative to the camera).
const liftGuideEl = document.getElementById('lift-guide');
const pushHintEl = document.getElementById('push-hint');
const pushHint = { t: 0 };
let inLane = null;
// where the lift line starts (between the ropes, at the back of the line)
function laneEntrance(l) { return l.bottom.clone().addScaledVector(l.f, l.lane.d0 - 3).addScaledVector(l.p, (l.lane.l0 + l.lane.l1) / 2); }
// flying tips only on your first couple of flights; after that just the height
let flightCount = 0;
try { flightCount = +(localStorage.getItem('snowFlights') || 0); } catch {}
let flightTips = flightCount < 2 && !ach.has('heli');
function updateLiftGuide() {
  if (rider.state !== 'fly') {
    let near = Infinity;
    for (const l of lifts) { const e = laneEntrance(l); near = Math.min(near, Math.hypot(e.x - rider.pos.x, e.z - rider.pos.z)); }
    if (near > 230 && !inLane) { liftGuideEl.classList.add('hidden'); return; }
  }
  if (rider.state === 'fly') {
    const above = Math.max(0, rider.pos.y - terrain.heightAt(rider.pos.x, rider.pos.z));
    const ft = Math.round(above * 3.281);
    liftGuideEl.innerHTML = rider.chute
      ? `🪂 ${ft} ft` + (above > 25 ? `<br><small>${jumpName()}: back to the wingsuit</small>` : '') + (flightTips ? `<br><small>← → steer · ${IS_TOUCH && !input.padName ? 'drag on the right' : 'hold Shift + arrows'} to look around · you'll touch down and ride away</small>` : '')
      : `🦅 ${ft} ft` + `<br><small>${jumpName()}: parachute</small>` + (flightTips ? `<br><small>↓ dive · ↑ flare · ← → turn · (the parachute opens by itself at 50 ft)</small>` : '');
    liftGuideEl.classList.remove('hidden');
    return;
  }

  if (inLane) {
    liftGuideEl.innerHTML = `🚡 ${inLane.name}<br><small>Ride to the end of the ropes, then follow the chair in front</small>`;
    liftGuideEl.classList.remove('hidden');
    return;
  }
  let best = null, bd = Infinity, target = null;
  for (const l of lifts) { const e = laneEntrance(l); const d = Math.hypot(e.x - rider.pos.x, e.z - rider.pos.z); if (d < bd) { bd = d; best = l; target = e; } }
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  const toL = new THREE.Vector3(target.x - rider.pos.x, 0, target.z - rider.pos.z);
  const ang = Math.atan2(fwd.x * toL.z - fwd.z * toL.x, fwd.x * toL.x + fwd.z * toL.z);   // + = to the right
  const arrows = ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'];
  const k = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
  liftGuideEl.innerHTML = `<span class="arrow">${arrows[k]}</span> 🚡 ${best.name} · ${Math.round(bd)} m<br><small>Ride into the lift line (between the orange ropes)</small>`;
  liftGuideEl.classList.remove('hidden');
}

let camBlend = null;   // eases the camera from the lift line over to the chair view
function boardChair() {
  game.mode = 'lift';
  ach.addToSet('lifts', curLift.name);
  rider.beginSit();
  camBlend = { t: 0, pos: camera.position.clone(), quat: camera.quaternion.clone() };
  // look up the mountain along the cable, with the chairs ahead in view
  const d = curLift.f.clone().addScaledVector(curLift.p, -0.12);
  liftCam.yaw = Math.atan2(d.x, d.z); liftCam.pitch = 0.04;
}

function skipLift() {
  if (game.mode === 'liftwait') { if (chairIdx < 0) chairIdx = curLift.nextChairToLoad().index; glide = null; boardChair(); }
  if (replayer.active) stopReplay();
  curLift.setChairU(chairIdx, curLift.unloadU);
}

// Bail out mid-ride: push off the chair and drop to the snow, carrying the chair's speed.
function bailLift() {
  if (game.mode !== 'lift' || chairIdx < 0) return;
  if (replayer.active) stopReplay();
  const st = curLift.chairState(chairIdx), seat = curLift.seatPoint(chairIdx, -1);
  const camPos = camera.position.clone(), camQ = camera.quaternion.clone();
  const sp = curLift.speedAt(st.u), dir = st.dir.clone().setY(0).normalize();
  const yaw = Math.atan2(dir.x, -dir.z);
  startRun(seat.clone(), yaw);
  rider.pos.copy(seat).y -= 0.4;
  rider.vel.copy(dir).multiplyScalar(sp + 1.5); rider.vel.y = 1.5;
  rider._takeoff(false);
  rider.events.length = 0;
  game.started = true;
  hud.popup('Bailed off the chair!', 0);
  rider.updateVisual(0, {});
  runCamBlend = { t: 0, pos: camPos, quat: camQ };
}

// ---------- running into people: bots and friends ----------
// On a snowmobile you knock them down and keep going; on skis or a board you both go down.
const hitCool = new Map();      // who -> seconds before they can be hit again
function peopleNear(p, r) {
  const out = [];
  for (const n of npcs.riders) {
    if (!n.active || n.rider.state === 'crash' || n.rider.state === 'lift') continue;
    const B = n.rider, d = Math.hypot(B.pos.x - p.x, B.pos.z - p.z);
    if (d < r && Math.abs(B.pos.y - p.y) < 1.8) out.push({ key: n, bot: B, pos: B.pos, d, name: 'a skier' });
  }
  for (const f of ride.friends.values()) {
    if (f.off || !f.snaps.length || !['ride', 'air', 'grind'].includes(f.rider.state)) continue;
    const q = f.rider.root.position, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < r + 0.3 && Math.abs(q.y - p.y) < 2) out.push({ key: f.id, friend: f, pos: q, d, name: f.name });   // (a little extra reach: they're drawn slightly in the past)
  }
  return out.filter(h => !(hitCool.get(h.key) > 0));
}
function coolHits(dt) { for (const [k, t] of hitCool) { if (t - dt <= 0) hitCool.delete(k); else hitCool.set(k, t - dt); } }
function knockDown(h, from, vel, kind) {
  hitCool.set(h.key, 2);
  const dx = h.pos.x - from.x, dz = h.pos.z - from.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  if (h.bot) {
    h.bot.vel.x += vel.x * 0.6 + nx * 4; h.bot.vel.z += vel.z * 0.6 + nz * 4; h.bot.vel.y += 2;
    h.bot.doCrash(kind === 'sm' ? 'Run over by a snowmobile!' : 'Knocked over!');
  } else ride.hitFriend(h.friend, nx, nz, racerName(), kind);
}
function snowmoHits() {
  const sp = Math.hypot(smRide.vel.x, smRide.vel.z);
  if (sp < 3) return;
  for (const h of peopleNear(smRide.pos, 1.9)) {
    knockDown(h, smRide.pos, smRide.vel, 'sm');
    chase.shake = Math.max(chase.shake, 0.35); sfx.hit();
    hud.popup(h.friend ? `💥 Ran over ${escapeHtml(h.name)}!` : '💥 Ran over a skier!', 0);
  }
}
function riderHits() {
  if (!['ride', 'air'].includes(rider.state) || rider.speed < 5 || (rider.shoveT || 0) > 0) return;
  const h = peopleNear(rider.pos, 0.95)[0];
  if (!h) return;
  knockDown(h, rider.pos, rider.vel, 'bump');
  rider.vel.multiplyScalar(0.5);
  rider.doCrash(`Crashed into ${h.name}!`);
}

// A shove (grab button on the snow) outside a race: push the nearest friend or skier beside you, maybe knock them over.
function freeShove() {
  const A = rider;
  A.wantShove = false;
  if (game.mode !== 'run' || A.state !== 'ride') return;
  A.shoveT = 0.35;
  let best = null, bd = 2.4;
  for (const n of npcs.riders) {
    if (!n.active || n.rider.state === 'crash') continue;
    const B = n.rider, d = Math.hypot(B.pos.x - A.pos.x, B.pos.z - A.pos.z);
    if (d < bd && Math.abs(B.pos.y - A.pos.y) < 1.5) { bd = d; best = { bot: B }; }
  }
  for (const f of ride.friends.values()) {
    if (f.off || !f.snaps.length || !['ride', 'air', 'grind'].includes(f.rider.state)) continue;
    const p = f.rider.root.position, d = Math.hypot(p.x - A.pos.x, p.z - A.pos.z);
    if (d < bd + 0.4 && Math.abs(p.y - A.pos.y) < 1.8) { bd = d; best = { friend: f }; }     // (a little extra reach: they're drawn slightly in the past)
  }
  if (!best) { A.shoveDir = new THREE.Vector3(Math.sin(A.yaw), 0, -Math.cos(A.yaw)); return; }
  const P = best.bot ? best.bot.pos : best.friend.rider.root.position;
  const dx = P.x - A.pos.x, dz = P.z - A.pos.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  A.shoveDir = new THREE.Vector3(nx, 0, nz);
  A.vel.x -= nx * 1.2; A.vel.z -= nz * 1.2;
  if (best.friend) { ride.shoveFriend(best.friend, nx, nz, racerName()); hud.popup(`Shoved ${escapeHtml(best.friend.name)}`, 0); return; }
  const B = best.bot;
  B.vel.x += nx * 5.5; B.vel.z += nz * 5.5;
  const down = Math.random() < 0.45 + (B.state === 'air' ? 0.35 : 0) + (B.speed < 6 ? 0.15 : 0);
  if (down) B.doCrash('Shoved over!');
  hud.popup(down ? '💥 Knocked a skier over!' : 'Shoved a skier', 0);
}

// news from your friends' room: shoves that hit you, and the game of tag
let tagNews = null;    // { html, t } shown under the room badge for a few seconds
let crownNews = null;
function rideEvents(dt) {
  if (tagNews && (tagNews.t -= dt) <= 0) tagNews = null;
  if (crownNews && (crownNews.t -= dt) <= 0) crownNews = null;
  const showPop = game.mode === 'run';
  for (const ev of ride.events.splice(0)) {
    if (ev.type === 'shoved') {
      if (game.mode !== 'run' || !['ride', 'air', 'grind'].includes(rider.state)) continue;
      rider.vel.x += ev.nx * 5.5; rider.vel.z += ev.nz * 5.5;
      chase.shake = 0.5;
      const down = !!ev.k || Math.random() < 0.3 + (rider.state === 'air' ? 0.35 : 0) + (rider.speed < 6 ? 0.15 : 0);
      if (ev.k) { rider.vel.x += ev.nx * 3; rider.vel.z += ev.nz * 3; }
      const why = ev.k === 'sm' ? `Run over by ${ev.name}'s snowmobile!` : ev.k === 'bump' ? `Crashed into ${ev.name}!` : `Shoved over by ${ev.name}!`;
      if (down) { if (rider.state === 'grind') rider.rail = null; rider.doCrash(why); }
      else hud.popup(`${escapeHtml(ev.name)} shoved you!`, 0, true);
    } else if (ev.type === 'highlight') {
      const h = unpackHighlight(ev.m); if (h) reel.add(h, String(ev.m.who || 'A friend').slice(0, 14));
    } else if (ev.type === 'tagstart') {
      const msg = ev.me ? "🏷️ Tag! You're IT. Catch someone!" : `🏷️ Tag! ${escapeHtml(ev.itName)} is IT. Stay away!`;
      tagNews = { html: msg, t: 5 }; if (showPop) hud.popup(msg, 0, ev.me);
    } else if (ev.type === 'tag') {
      const msg = ev.byMe ? `🏷️ You tagged ${escapeHtml(ev.itName)}!` : ev.me ? `🏷️ ${ev.fromName ? escapeHtml(ev.fromName) + ' tagged you! ' : ''}You're IT!` : `🏷️ ${escapeHtml(ev.itName)} is IT`;
      tagNews = { html: msg, t: 4 }; if (showPop) hud.popup(msg, 0, ev.me);
      if (ev.me) chase.shake = 0.4;
      sfx.click();
    } else if (ev.type === 'crown') {
      const msg = ev.me ? `👑 You took the crown${ev.from ? ` from ${escapeHtml(ev.from)}` : ''}!` : `👑 ${escapeHtml(ev.name)} took the crown${ev.lostMine ? ' from you' : ''}!`;
      crownNews = { html: msg, t: 4 }; if (showPop) hud.popup(msg, 0, ev.me);
    } else if (ev.type === 'tagend') {
      const w = ev.rows[0];
      tagNews = { html: `🏁 Tag's over! ${w.me ? 'You win' : escapeHtml(w.name) + ' wins'} (least time as IT)<br>` + ev.rows.map((r, i) => `${i + 1}. ${escapeHtml(r.me ? 'You' : r.name)} · ${fmtSecs(r.secs)}`).join('<br>'), t: 12 };
      if (showPop) hud.popup(w.me ? '🏁 Tag over: you win!' : `🏁 Tag over: ${escapeHtml(w.name)} wins`, 0);
    }
  }
}
const fmtSecs = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
function rideBadgeHtml() {
  let h = `👥 ${isFamilyParty(rideNet.code) ? 'Family' : `Room ${rideNet.code}`} · ${ride.count} rider${ride.count === 1 ? '' : 's'}`;
  if (ride.crownId) h += `<div class="crown-line">👑 ${ride.crownId === rideNet.id ? 'You have the crown' : `${escapeHtml(ride.crownName)} has the crown`} · ${ride.scoreOf(ride.crownId).toLocaleString()}</div>`;
  else if (ride.count > 1) h += `<div class="crown-line muted">👑 Score the most to wear the crown</div>`;
  if (crownNews) h += `<div class="tag-news">${crownNews.html}</div>`;
  if (ride.tagOn) {
    const t = ride.tag;
    if (ride.iAmIt) { const n = ride.nearest(rider.pos); h += `<div class="tag-line it">🏷️ YOU'RE IT · ${fmtSecs(t.left)}${n ? `<br>Nearest: ${escapeHtml(n.name)} ${Math.round(n.d)} m` : ''}</div>`; }
    else { const n = ride.nearest(rider.pos, t.it); h += `<div class="tag-line">🏷️ ${escapeHtml(ride._nameOf(t.it))} is IT · ${fmtSecs(t.left)}${n ? ` · ${Math.round(n.d)} m away` : ''}</div>`; }
  }
  if (tagNews) h += `<div class="tag-news">${tagNews.html}</div>`;
  return h;
}

// At the top: stand up and slide off the chair the way it was going, then turn wherever you like.
let runCamBlend = null;
function unload() {
  const p = curLift.unloadPoint.clone();
  const fromPos = rider.root.position.clone(), fromQ = rider.root.quaternion.clone();
  const camPos = camera.position.clone(), camQ = camera.quaternion.clone();
  const f = curLift.f;
  startRun(p, Math.atan2(f.x, -f.z));
  rider.vel.set(f.x, 0, f.z).multiplyScalar(2.5);
  rider.safeT = 2;          // (the chairs swinging round the top wheel only nudge you as you ride away)
  rider.beginStand(fromPos, fromQ);
  rider.updateVisual(0, {});
  runCamBlend = { t: 0, pos: camPos, quat: camQ };
}

function renderHighlights() {
  const list = document.getElementById('hl-list');
  const hs = recorder.highlights;
  if (!hs.length) { list.innerHTML = '<p class="muted">No landed tricks this run yet. Hit a kicker!</p>'; return; }
  const usePad = !!input.padName || IS_XBOX;
  list.innerHTML = hs.map((h, i) => `<button class="hl ${i === hlSel ? 'sel' : ''}" data-i="${i}"><b>${i + 1}</b> ${h.name}<span>${h.points.toLocaleString()}</span>${usePad && i === hlSel ? '<em class="pad-badge">Ⓐ play</em>' : ''}</button>`).join('');
  list.querySelectorAll('.hl').forEach(b => b.onclick = () => playHighlight(+b.dataset.i));
}

// lift screen help: controller buttons when a controller is in use, keys otherwise
let liftHelpPad = null;
function updateLiftHelp() {
  const usePad = !!input.padName || IS_XBOX;
  if (usePad === liftHelpPad) return;
  liftHelpPad = usePad;
  document.getElementById('lift-hint').innerHTML = usePad
    ? '🎮 <b>B</b> jump off the chair · <b>D-pad ↑ ↓</b> pick a highlight · <b>A</b> play it · <b>B</b> stop · <b>RB</b> show/hide highlights · <b>LB</b> map · <b>Y</b> achievements · <b>right stick</b> look around · <b>Menu</b> skip to the top'
    : '<b>Space</b> jump off the chair · Look around: arrow keys, drag the mouse, or right stick · M / LB map · H / RB highlights · 1 / 2 / 3 replay · T / Y achievements · Enter / Menu skip to the top';
  document.getElementById('hl-help').innerHTML = usePad ? '🎮 D-pad ↑ ↓ to pick, <b>A</b> to play · in the replay: X slow-mo, Y camera, B back' : '1 / 2 / 3 or click to replay';
  renderHighlights();
}

function playHighlight(i) {
  const h = recorder.highlights[i];
  if (!h) return;
  hlSel = i;
  replayer.start(h);
  replayEl.classList.remove('hidden');
  liftEl.classList.add('replaying');
  updateReplayBar();
}

function stopReplay() {
  replayer.stop();
  replayEl.classList.add('hidden');
  liftEl.classList.remove('replaying');
  renderHighlights();
}

function updateReplayBar() {
  const h = recorder.highlights[hlSel];
  document.getElementById('replay-title').textContent = `Replay: ${h.name} · ${h.points.toLocaleString()}`;
  document.getElementById('replay-speed').textContent = replayer.slow ? 'Slow-mo' : 'Normal speed';
  document.getElementById('replay-cam').textContent = replayer.camMode === 'orbit' ? 'Orbit camera' : 'Follow camera';
}

document.getElementById('btn-skip').onclick = () => skipLift();
// show / hide the trail map and the highlights panel (remembered between visits)
const panelPref = (() => { try { return JSON.parse(localStorage.getItem('snowPanels') || '{}'); } catch { return {}; } })();
// phones: map and highlights start closed (small screen); tap the buttons to open them
if (IS_TOUCH) { if (panelPref.map === undefined) panelPref.map = false; if (panelPref.hl === undefined) panelPref.hl = false; }
function applyPanels() {
  liftEl.classList.toggle('hide-map', panelPref.map === false);
  liftEl.classList.toggle('hide-hl', panelPref.hl === false);
  document.getElementById('btn-map').classList.toggle('on', panelPref.map !== false);
  document.getElementById('btn-hl').classList.toggle('on', panelPref.hl !== false);
}
function togglePanel(which) {
  panelPref[which] = panelPref[which] === false;
  try { localStorage.setItem('snowPanels', JSON.stringify(panelPref)); } catch {}
  applyPanels();
}
document.getElementById('btn-map').onclick = () => togglePanel('map');
document.getElementById('btn-hl').onclick = () => togglePanel('hl');
applyPanels();
document.getElementById('replay-back').onclick = () => stopReplay();
document.getElementById('replay-slow').onclick = () => { replayer.slow = !replayer.slow; updateReplayBar(); };
document.getElementById('replay-camtoggle').onclick = () => { replayer.camMode = replayer.camMode === 'orbit' ? 'follow' : 'orbit'; updateReplayBar(); };

function liftInput(inp, dt) {
  const tap = (...codes) => codes.some(c => inp.taps.has(c));
  const pad = (...b) => b.some(i => inp.padTaps.has(i));
  if (replayer.active) {
    if (tap('Escape', 'Backspace') || pad(BTN.B)) { stopReplay(); return; }
    if (tap('KeyS') || pad(BTN.X)) { replayer.slow = !replayer.slow; updateReplayBar(); }
    if (tap('KeyC') || pad(BTN.Y)) { replayer.camMode = replayer.camMode === 'orbit' ? 'follow' : 'orbit'; updateReplayBar(); }
    return;
  }
  if (tap('Enter', 'NumpadEnter') || pad(BTN.MENU)) { skipLift(); return; }
  if (game.mode === 'lift' && (tap('Space') || pad(BTN.B))) { bailLift(); return; }
  if (tap('Escape') || pad(BTN.VIEW)) { liftEl.classList.add('hidden'); showMenu(); return; }
  if (tap('KeyM') || pad(BTN.LB)) togglePanel('map');
  if (tap('KeyH') || pad(BTN.RB)) togglePanel('hl');
  const n = recorder.highlights.length;
  for (let i = 0; i < n; i++) if (tap(`Digit${i + 1}`)) playHighlight(i);
  // controller: D-pad picks a highlight (and opens the list if it's hidden), A plays it
  if (pad(BTN.DOWN, BTN.UP) && panelPref.hl === false) togglePanel('hl');
  if (n && pad(BTN.DOWN)) { hlSel = (hlSel + 1) % n; renderHighlights(); }
  if (n && pad(BTN.UP)) { hlSel = (hlSel + n - 1) % n; renderHighlights(); }
  if (n && pad(BTN.A)) playHighlight(hlSel);
  // look around: mouse drag, right stick, arrow keys
  const k = (c) => input.keys.has(c);
  const keyX = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0);
  const keyY = (k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0);
  liftCam.yaw -= inp.mouseX * 0.005 + (inp.lookX + keyX) * 1.8 * dt;
  liftCam.pitch = Math.max(-1.2, Math.min(0.6, liftCam.pitch - inp.mouseY * 0.004 - (inp.lookY + keyY) * 1.4 * dt));
}

function updateLiftCamera() {
  // sit just outside the chair on the run side, a little behind and above the seat
  const eye = curLift.chairToWorld(chairIdx, new THREE.Vector3(1.25, -1.0, 1.3));
  const d = new THREE.Vector3(Math.sin(liftCam.yaw) * Math.cos(liftCam.pitch), Math.sin(liftCam.pitch), Math.cos(liftCam.yaw) * Math.cos(liftCam.pitch));
  camera.position.copy(eye);
  camera.lookAt(eye.add(d));
  if (camBlend) {
    camBlend.t = Math.min(1, camBlend.t + dtLast / 1.8);
    const e = camBlend.t * camBlend.t * (3 - 2 * camBlend.t);
    camera.position.lerpVectors(camBlend.pos, camera.position.clone(), e);
    camera.quaternion.slerpQuaternions(camBlend.quat, camera.quaternion.clone(), e);
    if (camBlend.t >= 1) camBlend = null;
  }
  if (Math.abs(camera.fov - 70) > 0.1) { camera.fov += (70 - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
}

// ---------- the lobby (menu) ----------
const lobby = new Lobby(scene, terrain, camera);
const lobbyNavEl = document.getElementById('lb-nav'), partyEl = document.getElementById('lb-party'), hintsEl = document.getElementById('lb-hints');
const howtoEl = document.getElementById('howto');
const menuNav = new MenuNav(lobbyNavEl);
let howtoOpen = false, partyT = 0;
function toggleHowto(on) { howtoOpen = on; howtoEl.classList.toggle('hidden', !on); }
function openLobby() { lobby.show(); menuNav.reset(); renderParty(); renderHints(); }
const STATUS = { ride: 'Riding', air: 'In the air', crash: 'Wiped out', grind: 'Grinding', lift: 'On a chairlift', fly: 'Flying', heli: 'In the helicopter', sled: 'Riding a sled' };
// everyone else in your friends room, in the order they joined
function partyList() {
  if (!ride.active) return [];
  return rideNet.players.filter(p => p.id !== rideNet.id).map(p => {
    const f = ride.friends.get(p.id);
    const status = !f || f.off || !f.snaps.length ? 'In the lobby' : (STATUS[f.rider.state] || 'Riding');
    return { id: p.id, name: p.name, char: p.char, sport: p.sport, regular: p.regular, status };
  });
}
const slotHtml = (ch, name, st, me) => { const c = charOf(ch); return `<div class="lb-slot ${me ? 'me' : ''}"><span class="char-dot" style="background:${cssColor(c.jacket)}"></span><b>${escapeHtml(name)}</b>&nbsp;<small>${c.name}</small><em>${st}</em></div>`; };
function renderParty() {
  if (!partyEl) return;
  let h;
  if (!ride.active) {
    h = `<div class="lb-party-title">Party</div>${slotHtml(game.char, nameEl.value.trim() || 'You', 'you', true)}` +
      [1, 2, 3].map(() => `<div class="lb-slot empty">+ Empty</div>`).join('') +
      `<button class="lb-party-btn" id="party-go">👥 Start or join a party</button><div class="lb-party-note">Friends join from their own computer, phone or Xbox with a 4-letter code. Up to 6.</div>`;
  } else {
    const list = rideNet.players.slice(0, MAX_PLAYERS);
    h = `<div class="lb-party-title">${isFamilyParty(rideNet.code) ? 'Family party' : `Party <span class="lb-code">${rideNet.code}</span>`}</div>` +
      list.map(p => {
        const me = p.id === rideNet.id, f = !me && ride.friends.get(p.id);
        const st = me ? 'you' : !f || f.off || !f.snaps.length ? 'in the lobby' : (STATUS[f.rider.state] || 'riding').toLowerCase();
        return slotHtml(me ? game.char : p.char, p.name, st, me);
      }).join('') +
      (list.length < MAX_PLAYERS ? (isFamilyParty(rideNet.code) ? `<div class="lb-slot empty">+ Family who come in from the plaza</div>` : `<div class="lb-slot empty">+ Invite friends with code <b>&nbsp;${rideNet.code}</b></div>`) : '') +
      (ride.tagOn ? `<div class="lb-party-note">🏷️ Tag is on · ${escapeHtml(ride._nameOf(ride.tag.it))} is IT</div>` : '') +
      `<button class="lb-party-btn" id="party-go">Party options (invite, leave)</button>`;
  }
  if (partyEl._h !== h) { partyEl.innerHTML = h; partyEl._h = h; const b = document.getElementById('party-go'); if (b) b.onclick = () => openFriends(); }
}
// what the buttons do, for whatever you're holding
function renderHints() {
  const pad = !!input.padName || IS_XBOX;
  const h = IS_TOUCH ? '' : pad
    ? '<span><b>Ⓐ</b> Select</span><span><b>✚ / Left stick</b> Move</span><span><b>◀ ▶</b> Change</span><span><b>LB RB</b> Character</span><span><b>Ⓧ</b> Competitions</span><span><b>Ⓨ</b> Achievements</span>'
    : '<span><b>↑ ↓</b> Move</span><span><b>Enter</b> Select</span><span><b>← →</b> Change</span><span><b>C</b> Character</span><span><b>F</b> Friends</span><span><b>L</b> Competitions</span><span><b>T</b> Achievements</span>';
  if (hintsEl._h !== h) { hintsEl.innerHTML = h; hintsEl._h = h; }
}

// During a round of tag you can't respawn at the top: the menu remembers where you were, and starting
// again (summit or helicopter) puts you back there (tagResume).
function showMenu() {
  if (ride.tagOn && (game.mode === 'run' || game.mode === 'snowmo')) {
    const p = (game.mode === 'snowmo' ? smRide.pos : rider.pos).clone();
    tagResume = { pos: p, yaw: game.mode === 'snowmo' ? smRide.yaw : rider.yaw };
  } else if (!ride.tagOn) tagResume = null;
  if (net.code) leaveOnline(false);
  if (smRide.active) smRide.dismount();
  cancelPickup(); setSmHint(null);
  game.mode = 'menu';
  comp = null; compHudEl.classList.add('hidden'); lodgeEl.classList.add('hidden'); lodgeHintEl.classList.add('hidden');
  showCash();
  race.reset(); raceHudEl.classList.add('hidden'); raceResultEl.classList.add('hidden');
  heli.hide(); heliUi.classList.add('hidden');
  camBlend = null;
  glide = null;
  replayer.stop();
  liftEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
  hud.show(false);
  rider.reset(terrain.spawnPoint(), 0);
  chase.snap(rider);
  openLobby();
}

// "Main Street → Crossover → Long Haul" (ignores quick crossings under 2 s)
function runsSummary() {
  const out = [];
  for (const r of game.runsVisited) if (r.t > 2 && out[out.length - 1] !== r.name) out.push(r.name);
  return out.join(' → ');
}

// full screen (needs a real click; on Xbox use the cursor, or the View button's full screen option)
// iPhone Safari has no full screen for pages: the only way to hide the address bar and tabs is
// Share → Add to Home Screen, which opens the game full screen (manifest.json). The button says so.
const fsBtn = document.getElementById('btn-fullscreen');
const fsTip = document.getElementById('fs-tip');
const isStandalone = navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const canFullscreen = !!document.documentElement.requestFullscreen;
if (isStandalone) fsBtn.classList.add('hidden');
fsBtn.onclick = () => {
  if (canFullscreen) { try { document.documentElement.requestFullscreen(); } catch {} return; }
  fsTip.classList.toggle('hidden');
};
document.addEventListener('fullscreenchange', () => fsBtn.classList.toggle('hidden', !!document.fullscreenElement));
const padHelpEl = document.getElementById('pad-help');

document.getElementById('btn-howto').onclick = () => toggleHowto(true);
document.getElementById('howto-close').onclick = () => toggleHowto(false);
document.getElementById('btn-start').onclick = () => startHeli();
document.getElementById('btn-summit').onclick = () => startRun();
document.getElementById('btn-lodge').onclick = () => openLodge();
document.getElementById('btn-friends').onclick = () => openFriends();
document.getElementById('btn-ach').onclick = () => toggleAch(true);
document.getElementById('btn-ach-lift').onclick = () => toggleAch(true);
document.getElementById('ach-close').onclick = () => toggleAch(false);

// ---------- combos: land a trick into a manual and keep it going into the next jump ----------
// Every trick still scores as it lands. A combo that links tricks with manuals pays a bonus when it ends:
// the manual's own points, plus everything in the chain again for every extra trick in it. Crash and it's gone.
const COMBO_GRACE = 0.6;        // s on the snow (not manualing) before a combo ends
let combo = null;               // { pts, n, names, manualT, manual (ever), grace }
const fmtS = (t) => `${t.toFixed(1)}s`;
function comboLive() {
  if (!combo) return '';
  const parts = combo.names.slice(-3);
  return `🔗 ${combo.n > 0 ? `x${combo.n + 1} · ` : ''}${parts.join(' + ')}${parts.length ? ' + ' : ''}Manual ${fmtS(combo.manualT)}`;
}
function comboLanded(res) {
  if (combo && (rider.manual || combo.grace > 0)) { combo.pts += res.points; combo.n++; combo.names.push(res.name); combo.grace = COMBO_GRACE; }
  else combo = { pts: res.points, n: 1, names: [res.name], manualT: 0, manual: false, grace: COMBO_GRACE };
}
function updateCombo(dt) {
  if (!combo && rider.manual && rider.state === 'ride') combo = { pts: 0, n: 0, names: [], manualT: 0, manual: true, grace: COMBO_GRACE };
  if (!combo) return;
  if (rider.state === 'crash' || game.mode !== 'run') {
    if (rider.state === 'crash' && combo.manual && (combo.n > 1 || combo.manualT > 1)) hud.popup('🔗 Combo lost', 0, true);
    combo = null; return;
  }
  if (rider.manual && rider.state === 'ride') { combo.manualT += dt; combo.manual = true; combo.grace = COMBO_GRACE; return; }
  if (rider.state !== 'ride') return;      // in the air or on a rail: still going
  combo.grace -= dt;
  if (combo.grace > 0) return;
  const c = combo; combo = null;
  if (!c.manual) return;                   // no manual, no combo: the tricks already scored on their own
  const manPts = Math.round(c.manualT * 150 / 10) * 10;
  if (c.n === 0 && c.manualT < 1.5) return;
  const bonus = manPts + (c.pts + manPts) * Math.max(0, c.n - 1);
  if (bonus <= 0) return;
  game.score += bonus;
  if (comp && comp.state === 'live' && (comp.id === 'pipe' || comp.id === 'park')) comp.score += bonus;
  const name = c.n > 0 ? `${c.names.join(' + ')} + Manual ${fmtS(c.manualT)}` : `Manual ${fmtS(c.manualT)}`;
  hud.popup(c.n > 1 ? `🔗 Combo x${c.n + 1}: ${name}` : `🔗 ${name}`, bonus);
  recorder.onTrick(`Combo: ${name}`, bonus);
  sfx.click();
}

function handleEvents() {
  for (const ev of rider.events) {
    if (ev.type === 'takeoff') {
      if (!ev.fromGrind || !tricks.active) { tricks.begin(); recorder.onTakeoff(); } onTakeoffAch(); longJump.takeoff(rider.pos, rider.speed);
      sfx.takeoff(rider.speed);
      if (comp && comp.id === 'jump' && comp.state === 'ready' && longJump.armed) comp.state = 'live';
    }
    else if (ev.type === 'fly-land') {
      hud.popup('Wingsuit landing!', 0);
      sfx.land(5, true);
      ach.unlock('wingsuit');
      if (ev.dist >= 800) ach.unlock('flight');
      emitPowder(30, rider.pos, rider.vel, 2.5);
    }
    else if (ev.type === 'fly-end') {   // flight over (landed or crashed): count it for the flying tips
      flightCount = (flightCount || 0) + 1; flightTips = flightCount < 2;
      try { localStorage.setItem('snowFlights', String(flightCount)); } catch {}
    }
    else if (ev.type === 'chute') { hud.popup('🪂 Parachute!', 0); sfx.chute(); }
    else if (ev.type === 'wingsuit') { hud.popup('🦅 Wingsuit!', 0); sfx.chute(); }
    else if (ev.type === 'grind-start') { if (!tricks.active) { tricks.begin(); recorder.onTakeoff(); } sfx.click(); }
    else if (ev.type === 'land') {
      sfx.land(ev.impact, terrain.groomAt(rider.pos.x, rider.pos.z) < 0.3);
      const parts = tricks.active ? tricks.parts() : [];
      const res = tricks.finish(true, rider.airTime);
      onLandAch(res, parts, rider.airTime);
      const lj = longJump.land(rider.pos, racerName(), game.sport);
      if (lj) showJumpResult(lj);
      if (lj && comp && comp.id === 'jump' && comp.state !== 'done') finishComp(lj.dist, lj.dist === null ? 'Landed off the hill' : null);
      if (res && res.points > 0) {
        game.score += res.points;
        if (comp && comp.state === 'live' && (comp.id === 'pipe' || comp.id === 'park')) comp.score += res.points;
        game.tricksLanded++;
        if (!game.bestTrick || res.points > game.bestTrick.points) game.bestTrick = res;
        recorder.onTrick(res.mult > 1 ? `${res.name} x${res.mult}` : res.name, res.points);
        hud.popup(res.mult > 1 ? `${res.name} <small>x${res.mult}</small>` : res.name, res.points);
        comboLanded(res);
      }
      if (ev.impact > 6) { chase.shake = Math.min(1, ev.impact / 14); emit(Math.min(60, Math.round(ev.impact * 4)), rider.pos, rider.vel, 4); }
      if (terrain.groomAt(rider.pos.x, rider.pos.z) < 0.3) emitPowder(Math.min(40, 10 + Math.round(ev.impact * 2)), rider.pos, rider.vel, 2.5);
    } else if (ev.type === 'crash') {
      const res = tricks.finish(false, rider.airTime);
      if (/tree/i.test(ev.reason)) ach.addCount('trees', 1);
      if (/tree|tower|lodge|yeti|rock|chair|pillar|wall|gear/i.test(ev.reason)) sfx.hit();
      sfx.crash();
      if (longJump.armed) { longJump.crashed(); hud.popup('Fell on the long jump: no distance', 0, true); if (comp && comp.id === 'jump' && comp.state !== 'done') finishComp(null, 'Fell on the landing'); }
      airCtx = null;
      game.crashes++;
      hud.popup(`${ev.reason}${res ? `<span class="pts">lost: ${res.name}</span>` : ''}`, 0, true);
      chase.shake = 0.8;
      emit(50, rider.pos, rider.vel, 4);
    } else if (ev.type === 'recovered') {
      hud.clearPopups();
    } else {
      tricks.handle(ev);
    }
  }
  rider.events.length = 0;
}

// ---------- loop ----------
const STEP = 1 / 120;
let acc = 0;
const prevPos = new THREE.Vector3(), realPos = new THREE.Vector3();
let last = performance.now();
let fpsT = 0, fpsN = 0;
window.__fps = 0;

function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = Math.max(last, now);
  // keep the loop alive even if one frame hits a bug (log it once instead of freezing the game)
  try { tick(dt, now); } catch (e) { if (!frame.errs) frame.errs = 0; if (frame.errs++ < 3) console.error(e); }
  requestAnimationFrame(frame);
}

// Debug: advance the game by hand (works even when the tab is in the background).
window.__game.advance = (seconds, fps = 60) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) { last += 1000 / fps; tick(1 / fps, last); }
};

let dtLast = 1 / 60;
function tick(dt, now) {
  dtLast = dt;
  fpsT += dt; fpsN++;
  if (fpsT > 1) { window.__fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }

  const inp = input.poll();
  hud.renderControls(input.padName || (IS_XBOX ? 'Xbox' : null));
  padHelpEl.classList.toggle('hidden', !(IS_XBOX && !input.padName));
  if (inp.helpPressed) hud.toggleHelp();

  ach.update(dt);
  if (cashToastT > 0) { cashToastT -= dt; if (cashToastT <= 0) cashToastEl.classList.add('hidden'); }
  heli.update(dt);
  // move the chairs first, so you (and the camera) sit on where the chair is this frame, not where it was last frame
  for (const l of lifts) l.update(dt);
  if (inp.padTaps.size) kickMusic();
  const typingCode = game.mode === 'online' && online.view === 'code';      // (B and N are letters in a room code)
  if (inp.taps.has('KeyN') && !typingCode) toggleMusic();
  if (inp.taps.has('KeyB') && !typingCode) toggleSfx();
  if (achOpen) {
    // achievements panel is up: Esc / B / T / Y closes it, nothing else reacts
    if (inp.menuPressed || inp.taps.has('KeyT') || inp.padTaps.has(BTN.B) || inp.padTaps.has(BTN.Y)) toggleAch(false);
    inp.confirmPressed = inp.restartPressed = inp.menuPressed = inp.leftPressed = inp.rightPressed = inp.upPressed = inp.downPressed = false;
    inp.taps.clear(); inp.padTaps.clear();
  } else if ((game.mode === 'menu' || game.mode === 'lift' || game.mode === 'liftwait') && !replayer.active && (inp.taps.has('KeyT') || inp.padTaps.has(BTN.Y))) toggleAch(true);
  // right stick (or mouse wheel) scrolls whatever screen is open
  const scrollY = (inp.lookY || 0) * 900 * dt;
  if (Math.abs(scrollY) > 0.5) {
    if (achOpen) achPanel.scrollTop += scrollY;
    else if (game.mode === 'menu') (howtoOpen ? howtoEl : lobbyNavEl).scrollTop += scrollY;
    else if (game.mode === 'lodge') lodgeEl.scrollTop += scrollY;
    else if (game.mode === 'shop' && counterOpen) counterEl.scrollTop += scrollY;
    else if (game.mode === 'online') onlineEl.scrollTop += scrollY;
  }
  if (lodge.inside && game.mode !== 'shop' && game.mode !== 'lodge') leaveShop();
  if (game.mode === 'menu') {
    if (!lobby.active) openLobby();
    if (!lobbyNavEl.querySelector('.focus')) menuNav.paint(false);
    if (howtoOpen) { if (inp.menuPressed || inp.padTaps.has(BTN.B) || inp.confirmPressed) toggleHowto(false); }
    else if (!achOpen) {
      menuNav.handle(inp);
      if (inp.taps.has('KeyC') || inp.padTaps.has(BTN.RB)) cycleChar(1);
      if (inp.padTaps.has(BTN.LB)) cycleChar(-1);
      if (inp.taps.has('KeyL') || inp.padTaps.has(BTN.X)) openLodge();
      else if (inp.taps.has('KeyF')) openFriends();
    }
    partyT -= dt; if (partyT <= 0) { partyT = 0.5; renderParty(); renderHints(); }
    lobby.update(dt, rider, { name: nameEl.value.trim() || 'You', char: game.char }, partyList());
  } else if (game.mode === 'heli') {
    updateHeliMode(dt, inp);
  } else if (game.mode === 'lodge') {
    updateLodge(dt, inp);
  } else if (game.mode === 'shop') {
    updateShop(dt, inp);
  } else if (game.mode === 'sledpick') {
    updateSledPick(dt, inp);
  } else if (game.mode === 'sled') {
    updateSled(dt, inp);
  } else if (game.mode === 'snowmo') {
    updateSnowmo(dt, inp);
  } else if (game.mode === 'passenger') {
    updatePassenger(dt, inp);
  } else if (game.mode === 'online') {
    updateOnline(dt, inp);
  } else if (game.mode === 'run') {
    if (inp.restartPressed) { if (comp && comp.online) backToRoom(); else if (comp) enterComp(comp.id); else if (ride.tagOn) hud.popup('🏷️ No restarting during tag: ride it out!', 0, true); else startRun(); }
    else if (inp.menuPressed) showMenu();
    if (inp.pausePressed) game.paused = !game.paused;
    acc += game.paused ? 0 : dt;
    // look around: hold Shift (LT) when you're stopped, or while floating under the parachute,
    // and the arrows (left stick) swing the camera instead of moving you
    // (in the wingsuit too: you glide on hands-off while you look, so you can look straight down at where you're headed)
    const canLook = (rider.state === 'ride' && rider.speed < (freeLook.on ? 4 : 2)) || rider.state === 'fly';
    const looking = !!inp.brake && canLook;
    // (the A press that signed you up shouldn't also pop a jump at the start line)
    if (game.holdJump && !inp.jump) game.holdJump = false;
    const stepInp = looking ? { ...inp, steer: 0, up: false, down: false, jump: false } : game.holdJump ? { ...inp, jump: false } : inp;
    updateFreeLook(dt, inp, looking);
    const sbxOn = comp && comp.id === 'sbx' && sbx.state !== 'idle';
    terrain.under = mine.locate(rider.pos);       // in the mine? (rider.step keeps this up to date as you move)
    const ropeX0 = rider.pos.x;
    while (acc >= STEP) {
      prevPos.copy(rider.pos);
      if (sbxOn && sbx.state === 'gate') sbx.hold(); else rider.step(STEP, stepInp);
      if (sbxOn) sbx.stepBots(STEP);
      acc -= STEP;
    }
    boundaryRope(ropeX0);
    if (sbxOn) sbx.updateVisuals(dt); else if (rider.wantShove) freeShove();
    if (!sbxOn && !comp) riderHits();
    handleEvents();
    updateCombo(dt);
    if (!game.started && rider.speed > 0.5) game.started = true;
    if (game.started && !game.paused) game.time += dt;
    // draw the rider (and aim the camera) between the last two physics steps, so fast motion is smooth
    // instead of stuttering when a frame happens to get one or three steps
    realPos.copy(rider.pos);
    if (prevPos.distanceToSquared(realPos) < 9) rider.pos.lerpVectors(prevPos, realPos, acc / STEP);
    rider.updateVisual(dt, inp);
    if (!game.paused) recorder.record(dt, rider);
    chase.update(dt, rider);
    applyStickLook(dt, inp, looking);
    applyFreeLook(dt);
    // on a controller the controls panel tucks itself away after a few seconds of riding
    if (input.padName || IS_XBOX) { helpRideT += dt; if (helpRideT > 8 && hud.showHelp && !hud.helpTouched) hud.setHelp(false); }
    rider.pos.copy(realPos);
    if (runCamBlend) {
      // ease the camera from the chair view to behind you
      runCamBlend.t = Math.min(1, runCamBlend.t + dt / 1.3);
      const e = runCamBlend.t * runCamBlend.t * (3 - 2 * runCamBlend.t);
      camera.position.lerpVectors(runCamBlend.pos, camera.position.clone(), e);
      camera.quaternion.slerpQuaternions(runCamBlend.quat, camera.quaternion.clone(), e);
      if (runCamBlend.t >= 1) runCamBlend = null;
    }

    // powder: a cloud kicks up behind you off the groomed runs (bigger when you turn or brake)
    if (rider.state === 'ride' && rider.speed > 3 && terrain.groomAt(rider.pos.x, rider.pos.z) < 0.3) {
      powderAcc += dt * (6 + rider.speed * 0.9 + rider.spray * 25);
      while (powderAcc >= 1) { powderAcc -= 1; emitPowder(1, rider.pos, rider.vel); }
    }
    // spray
    if (rider.state !== 'air' && rider.spray > 0.15) {
      const n = Math.round(rider.spray * 4);
      emit(n, rider.pos, rider.vel, 1.5 + rider.spray * 2);
    }
    hud.update({ score: game.score, time: game.time, speed: rider.state === 'crash' ? 0 : rider.speed, live: rider.state === 'air' || rider.state === 'grind' ? tricks.liveName() + (combo && combo.manual ? ' 🔗' : '') : rider.manual ? comboLive() : '' });

    // which run are we on? (for the HUD and the run summary)
    const ra = terrain.under ? null : terrain.runAt(rider.pos.x, rider.pos.z);
    const onRun = terrain.under ? (terrain.under.c && terrain.under.c.cave ? CAVE_RUN : MINE_RUN) : inBackcountry(rider.pos) ? BC_RUN : ra && ra.d < ra.run.hw + 4 ? ra.run : null;
    hud.setRun(onRun);
    if (onRun && rider.state !== 'crash') {
      const last = game.runsVisited[game.runsVisited.length - 1];
      if (!last || last.id !== onRun.id) game.runsVisited.push({ id: onRun.id, name: onRun.name, t: 0 });
      game.runsVisited[game.runsVisited.length - 1].t += dt;
    }

    // lift line: ride in between the ropes, slowly up to the blue line, and the chair picks you up
    inLane = null;
    if (rider.state === 'ride') {
      for (const l of lifts) {
        const { d, l: across } = l.laneCoords(rider.pos.x, rider.pos.z), L = l.lane;
        if (across > L.l0 - 0.4 && across < L.l1 + 0.4 && d > L.d0 - 1 && d < L.d1 + 2) {
          inLane = l;
          const sp = rider.speed;
          if (sp > 3) rider.vel.multiplyScalar(Math.max(3, sp - 8 * dt) / sp);   // shuffle along in line
          if (d >= L.d1 - 1.2) { endRun(l); break; }
        }
      }
    }
    if (game.mode === 'run') updateLiftGuide();
    if (game.mode === 'run') trackAch(dt);
    if (game.mode === 'run') updateRace(dt);
    if (game.mode === 'run') updateJumpHud();
    if (game.mode === 'run') updateComp(dt);
    // balance meter while grinding
    const grinding = game.mode === 'run' && rider.state === 'grind';
    balanceEl.classList.toggle('hidden', !grinding);
    if (grinding) {
      balDot.style.left = `${50 + 50 * Math.max(-1, Math.min(1, rider.bal || 0))}%`;
      const warn = !!rider.chairWarn, txt = warn ? `🚡 CHAIR COMING! JUMP (${input.padName ? 'A' : 'Space'}), keep holding grind` : 'BALANCE · steer ← → to stay on';
      if (balLabel.textContent !== txt) { balLabel.textContent = txt; balLabel.classList.toggle('warn', warn); }
    }
    if (game.mode === 'run') updateLodgeDoor(inp);
    if (game.mode === 'run') updateSledDoor();
    if (game.mode === 'run') updateSnowmoDoor(inp, dt);
    // stopped on a flat: remind how to push along
    const slow = game.mode === 'run' && rider.state === 'ride' && rider.speed < 1.2 && !inLane && rider.pushAmt < 0.2;
    pushHint.t = slow ? pushHint.t + dt : 0;
    const showHint = pushHint.t > 1.2;
    if (showHint) pushHintEl.textContent = input.padName ? 'Left stick up to push along (or climb a hill) · hold LT + left stick to look around' : 'Hold ↑ to push along (or climb a hill) · hold Shift + arrows to look around';
    pushHintEl.classList.toggle('hidden', !showHint);
    terrain.under = null;      // (the rest of the frame is about the mountain: other riders, tracks)
  }

  else if (game.mode === 'liftwait' || game.mode === 'lift') {
    updateLiftHelp();
    liftInput(inp, dt);
    if (game.mode === 'liftwait') {
      if (glide) updateGlide(dt);
      else {
        updateLoading(dt);
        const u = chairIdx >= 0 ? curLift.chairU(chairIdx) : -1;
        if (loading.phase === 'ready' && u >= curLift.loadU - 0.9 && u < curLift.loadU + 10) boardChair();   // chair comes up behind you: sit back onto it
      }
      rider.updateVisual(dt, inp);
      chase.update(dt, rider);
    }
    if (game.mode === 'lift') {
      const st = curLift.chairState(chairIdx);
      rider.sitAt(curLift.seatPoint(chairIdx, -1), st.dir);
      rider.updateVisual(dt, inp);
      const left = curLift.timeToTop(chairIdx);
      document.getElementById('lift-status').textContent = `${Math.ceil(left)} s to the top`;   // the lift keeps going while you watch
      if (replayer.active) {
        const k = (c) => input.keys.has(c);
        const kx = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0), ky = (k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0);
        replayer.update(dt); replayer.updateCamera(camera, dt, { x: inp.lookX + kx + inp.mouseX * 0.4, y: inp.lookY + ky + inp.mouseY * 0.4 }, terrain);
      }
      else updateLiftCamera();
      if (st.u >= curLift.unloadU && st.u < curLift.unloadU + 15) { if (replayer.active) stopReplay(); unload(); }
    }
    trailMap.draw(rider.pos, ride.mapDots());
  }

  updatePickup(dt, inp);
  if (game.mode !== 'menu' && lobby.active) { lobby.hide(); toggleHowto(false); }
  if (!(game.mode === 'run' && game.paused)) npcs.update(dt, camera.position, rider.pos);

  // wide view of the resort from the lift, normal fog while riding
  // (and the weather thickens it: a blizzard closes the view right in; not in the mines)
  const fogWant = (game.mode === 'lift' && !replayer.active ? 0.00022 : 0.00042) * (rider.onIce && game.mode === 'run' ? 1 : weather.fogK);
  scene.fog.density += (fogWant - scene.fog.density) * Math.min(1, dt * 2);

  if (LOW_GFX) {
    const gy = terrain.heightAt(rider.pos.x, rider.pos.z), above = rider.pos.y - gy;
    blob.visible = rider.state !== 'lift' && above < 6;
    blob.position.set(rider.pos.x, gy + 0.05, rider.pos.z);
    blob.scale.setScalar(1 + above * 0.15); blob.material.opacity = Math.max(0, 1 - above / 6);
  }
  updateParticles(dt);
  updatePowder(dt);
  updateMine(dt);
  updateLetters(dt);
  // shadow box follows the rider (or the replay)
  const focus = replayer.active ? replayer.pos : rider.pos;
  sun.position.copy(focus).add(SUN_OFFSET);
  sun.target.position.copy(focus);

  treeLod.update(camera.position);
  // riding together: send yourself, draw your friends
  updateToday(dt);
  coolHits(dt);
  dayNight.update(dt, camera);
  updateWeather(dt);
  applyMineLight(dt);
  clockT -= dt; if (clockT <= 0) { clockT = 0.5; const wi = weather.label().split(' ')[0], dl = dayNight.label(); const t = weather.kind === 'sunny' ? dl : dayNight.L > 0.8 ? dl.replace(/^\S+/, wi) : `${dl} · ${wi}`; if (clockEl.textContent !== t) { clockEl.textContent = t; clockEl.title = weather.label(); } }
  updateCreatures(dt);
  lodgeTVs.update(dt, (game.mode === 'shop' || game.mode === 'lodge') && lodge.inside);
  ride.send(dt, rider, game.mode, racerName(), game.score, {
    rd: pass ? [pass.id, pass.kind, pass.seat] : undefined,
    // our helicopter, while we're in it or it's coming for / waiting for us (friends see it and can climb in)
    hv: heli.group.visible && !heli.leaving && (game.mode === 'heli' || pickup.on) ? (() => { const p = heli.group.position, q = heli.group.quaternion; return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3), heli.isUfo ? 1 : 0, heli.landed ? 1 : 0]; })() : undefined,
  });
  ride.update(dt);
  ride.updateTag(dt, rider, game.mode);
  ride.updateCrown(dt, rider);
  if (game.mode === 'run') tracks.mark('me', rider);
  if (game.mode === 'snowmo') { smTrack.state = smRide.air ? 'air' : 'ride'; tracks.mark('sm', smTrack); }
  for (const f of ride.friends.values()) if (!f.off) tracks.mark(f.id, f.rider);
  for (const n of npcs.riders) if (n.active) npcTracks.mark(n, n.rider);
  tracks.flush(); npcTracks.flush();
  // friends' names on / off: N, or the Aa button on a phone (saved in this browser)
  if (inp.taps.has('KeyN') && ride.active) {
    ride.setShowNames(!ride.showNames);
    try { localStorage.setItem('snowNames', ride.showNames ? '1' : '0'); } catch {}
    hud.popup(ride.showNames ? "👀 Friends' names on" : "🙈 Friends' names off", 0);
  }
  // where your friends are: name + distance over them, or at the screen edge pointing their way
  friendMarks.update(camera, rider.pos, ride.friends, ride.showNames && ride.active && !replayer.active && (game.mode === 'run' || game.mode === 'lift' || game.mode === 'liftwait' || game.mode === 'heli' || game.mode === 'sled' || game.mode === 'snowmo'));
  if (touch) {
    const m = game.mode, open = achOpen || replayer.active;
    touch.setNames(ride.active && !open && m !== 'menu', ride.showNames);
    touch.setAction?.(open ? null : m === 'snowmo' ? (smRide.air ? null : ['HOP OFF', 'KeyG']) : m === 'run' ? smAct : m === 'shop' && !counterOpen ? shopAct : m === 'heli' && heli.rise >= 1 ? [heli.piloted ? 'AUTO' : 'FLY', 'KeyF'] : m === 'passenger' && pass && pass.kind === 'sm' ? ['HOP OFF', 'KeyG'] : null);
    touch.setMode(open ? 'off' : m === 'snowmo' ? 'snowmo' : m === 'run' || (m === 'shop' && !counterOpen) ? 'run' : m === 'heli' ? (heli.piloted ? 'pilot' : 'heli') : m === 'passenger' ? (pass && pass.kind === 'h' ? 'heli' : 'ride') : m === 'lift' ? 'lift' : m === 'sled' && sledView !== 'result' ? 'sled' : 'off');
    document.body.classList.toggle('ingame', m === 'run' || m === 'snowmo' || m === 'heli' || m === 'lift' || m === 'liftwait');
  }
  rideEvents(dt);
  const inRide = ride.active && (game.mode === 'run' || game.mode === 'lift' || game.mode === 'liftwait' || game.mode === 'heli');
  rideBadge.classList.toggle('hidden', !inRide);
  if (inRide) { const h = rideBadgeHtml(); if (rideBadge.innerHTML !== h) rideBadge.innerHTML = h; }
  // sound effects follow what you're doing
  const st = rider.state, onLiftNow = game.mode === 'lift' || game.mode === 'liftwait';
  sfx.update(dt, {
    mode: game.mode, paused: game.mode === 'run' && game.paused,
    speed: onLiftNow ? 0 : rider.speed, onGround: (st === 'ride' && !rider.climbing) || (st === 'sled' && sledRun.state !== 'push'),
    edge: Math.min(1, Math.abs(rider.lean || 0) * 1.4), skid: Math.min(1, rider.spray || 0),
    powder: st === 'ride' ? 1 - Math.min(1, terrain.groomAt(rider.pos.x, rider.pos.z) / 0.3) : 0,
    grinding: st === 'grind', flying: st === 'fly', chute: !!rider.chute,
    lift: onLiftNow ? { seat: game.mode === 'lift' && chairIdx >= 0 ? curLift.seatPoint(chairIdx, -1) : null, towers: curLift.towers } : null,
    heliDist: heli.group.visible && !heli.isUfo ? camera.position.distanceTo(heli.group.position) : null,     // (the UFO is silent)
    snowmo: game.mode === 'snowmo' && smRide.active ? { throttle: smRide.throttle, speed: smRide.speed, air: smRide.air }
      : game.mode === 'passenger' && pass && pass.kind === 'sm' ? { throttle: 0.5, speed: pass.vel ? pass.vel.length() : 10, air: false } : null,
  });
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Get the graphics card ready for everything up front (the race ghost, the helicopter, the replay rider,
// the trees and lift once their models arrive), so nothing stalls the first time it shows up.
race.prepareGhost();
function warmUp() {
  const hidden = [];
  for (const o of [race.ghostRider && race.ghostRider.root, heli.group, ghost.root]) if (o && !o.visible) { o.visible = true; hidden.push(o); }
  try { renderer.compile(scene, camera); } catch (e) { console.warn(e); }
  for (const o of hidden) o.visible = false;
}
setTimeout(warmUp, 300);
setTimeout(warmUp, 6000);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Coming through the plaza's Snow Game door: your choices from its rider desk, and you're standing just
// inside the Grand Lodge at the plaza door (as if you'd walked straight through). Walking back into that
// door takes you to the plaza.
const cameFromPlaza = fromPlaza(), choices = cameFromPlaza ? plazaChoices() : null;
if (choices) {
  setSport(choices.sport);
  if (choices.sport !== 'ski') setStance(choices.regular);
  if (choices.char !== 'plaza') setChar(choices.char);
}
if (cameFromPlaza) {
  lodge.setPlazaDoor(true);
  enterShop('plaza');
}
const plazaReady = plazaPlayer().then((p) => {
  if (!p) return;
  // your plaza character joins the Character picker (the other riders are still there); it's who you
  // ride as unless you picked another rider at the plaza's desk
  const id = addPlazaCharacter(p);
  if (!choices || choices.char === 'plaza') setChar(id, false);
  else renderCharPicks();
  if (!nameEl.value.trim()) nameEl.value = p.name;
  myLook = p.look || null;
  if (rideNet.code) rideNet.update({ look: myLook });
});
// Walked in from the family plaza: you're in your family's party straight away (no code to type).
const familyCode = plazaParty();
if (familyCode) plazaReady.catch(() => {}).then(() => joinFamilyParty(familyCode));
async function joinFamilyParty(code, back = false) {
  if (rideNet.code) return;
  if (back) hud.popup('🏡 Back in your family party', 0);
  try {
    await rideNet.join(code, { name: racerName(), char: game.char, look: myLook, sport: game.sport, regular: game.regular }, 'ride');
    await new Promise(r => setTimeout(r, 700));
    if (rideNet.players.length > MAX_PLAYERS && !rideNet.players.slice(0, MAX_PLAYERS).some(p => p.id === rideNet.id)) {
      await rideNet.leave(); ride.clear(); hud.popup(`Your family party is full (${MAX_PLAYERS} riders)`, 0, true);
    } else if (rideNet.players.length > 1) hud.popup(`🏡 Riding with your family: ${rideNet.players.filter(p => p.id !== rideNet.id).map(p => escapeHtml(p.name)).join(', ')}`, 0);
    updateFriendsBtn();
  } catch (e) { console.warn('Family party: could not connect', e); }
}
// From the plaza: the screen stays black (index.html) until you're in the lodge as the right rider —
// your plaza character loaded and on, not a built-in rider first — then it fades in. (Gives up after
// 12 seconds and fades in anyway.)
if (cameFromPlaza) {
  const t0 = performance.now();
  const modelOn = () => !rider._modelWant || (rider.rig && rider.rig.url === rider._modelWant);
  plazaReady.catch(() => {}).then(() => {
    const check = () => {
      if (modelOn() || performance.now() - t0 > 12000) {
        document.documentElement.classList.remove('aw-arrive');
        // a moment so the new rider is drawn before the fade lifts
        setTimeout(() => { const f = fadeEl(); f.style.transition = 'opacity .6s'; f.style.opacity = '0'; }, 120);
      } else setTimeout(check, 80);
    };
    check();
  });
}
function fadeEl() {
  let f = document.getElementById('door-fade');
  if (!f) {
    f = document.createElement('div'); f.id = 'door-fade';
    f.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:9999';
    document.body.appendChild(f);
  }
  return f;
}
let leaving = false;
function goToPlaza() {
  if (leaving) return;
  leaving = true;
  const f = fadeEl(); f.style.opacity = '1';
  setTimeout(() => { location.href = plazaHomeUrl(); }, 450);
}

// everything above ran: the menu is ready (index.html stops showing load errors)
window.__booted = true;
