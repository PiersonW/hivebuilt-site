import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { V3, rnd, clamp, lerp, TAU, SUN, wave, mat, M, ball, cyl, mesh, grp, canvasTex, patch, A, loadAll, PROPS, TABLES, TABLE_Y, OBS, FOUNT, spin, blockers, buildPlaza } from './world.js?v=2';
import { human, limb, animate, ghost as ghostRig, dogRig, birdRig } from './people.js?v=2';
const propMesh = (k, c) => { const g = new T.Group(); PROPS[k].b(g, c); return g; };
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touchy = matchMedia('(pointer:coarse)').matches;
const go = $('go');
function fail(msg) { go.textContent = msg; }
let R;
try { R = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail('This game needs WebGL, which is off in this browser'); throw e; }
R.setPixelRatio(Math.min(devicePixelRatio || 1, touchy ? 1.4 : 1.75));
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.AgXToneMapping; R.toneMappingExposure = 1.5;
const S = new T.Scene(); S.fog = new T.Fog('#c3cdd6', 22, 300); S.add(new T.HemisphereLight('#d5e3f2', '#a08a70', .25));
const cam = new T.PerspectiveCamera(50, 1, .1, 420);
const sun = new T.DirectionalLight('#ffe9cc', 4.3); sun.position.copy(SUN).multiplyScalar(60); sun.castShadow = true; const sz = touchy ? 2048 : 4096; sun.shadow.mapSize.set(sz, sz);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 110 }); sun.shadow.bias = -.00025; sun.shadow.normalBias = .045; sun.shadow.radius = 2.2; S.add(sun);
try { await loadAll(f => { go.textContent = `Loading ${Math.round(f * 100)}%`; }); } catch (e) { fail('Some of the scenery didn’t load. Refresh to try again'); throw e; }
S.environment = A.hdr; buildPlaza(S);
// Look: soft contact shade, glow on bright water and sky, and a lens warp when time changes. Steps down by itself on slower machines.
const rt = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples: 4 }), comp = new EffectComposer(R, rt); comp.addPass(new RenderPass(S, cam));
const ao = new GTAOPass(S, cam, 8, 8); ao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1, scale: 1.15, samples: 12, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); comp.addPass(ao); const ov = ao.overrideVisibility; ao.overrideVisibility = function () { ov.call(this); S.traverse(o => { if (o.isSprite || o.isMesh && (o.material.name === 'twig' || o.material.alphaTest > 0 || o.material.transparent)) o.visible = false; }); }; // cut-out leaves and hair would count as solid cards

const bloom = new UnrealBloomPass(new T.Vector2(8, 8), .16, .5, 1.25); comp.addPass(bloom);
const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, k: { value: 0 }, v: { value: .32 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;uniform float k,v;void main(){vec2 d=u-.5;vec3 c=vec3(0.);if(k<.004)c=texture2D(tDiffuse,u).rgb;else{for(int i=0;i<10;i++){float s=1.-k*.13*float(i)/9.;float q=k*.012;c+=vec3(texture2D(tDiffuse,.5+d*(s+q)).r,texture2D(tDiffuse,.5+d*s).g,texture2D(tDiffuse,.5+d*(s-q)).b);}c/=10.;}c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.28);c=pow(max(c,0.)/.2,vec3(1.22))*.2;c*=1.-v*smoothstep(.25,.95,length(d)*1.3);gl_FragColor=vec4(c,1.);}' }); comp.addPass(lens); comp.addPass(new OutputPass());
let tier = touchy ? 0 : 2; let drawn = -1; const render = () => { if (tier !== drawn) { drawn = tier; R.toneMapping = tier > 0 ? T.AgXToneMapping : T.ACESFilmicToneMapping; R.toneMappingExposure = tier > 0 ? 1.5 : .82; } if (tier > 0) { ao.enabled = tier > 1; comp.render(); } else R.render(S, cam); };
const size = () => { R.setSize(innerWidth, innerHeight, false); comp.setPixelRatio(R.getPixelRatio()); comp.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

/* ---------- time ---------- */
const FREEZE = .0012;
const W = { hyper: false, t: 0, live: 1, since: 99, R: 999 };
function frozenAt(x, z) { const d = Math.hypot(x - wave.uC.value.x, z - wave.uC.value.z); return lerp(wave.uOut.value, wave.uIn.value, clamp((W.R + .6 - d) / 1.2, 0, 1)); }
function tsAt(x, z) { const f = frozenAt(x, z); return f > .999 ? FREEZE : lerp(W.live, FREEZE, f); }

/* ---------- gags ---------- */
const GAGS = {
  soak: ['Unplanned swim', 'Get someone into the fountain. Turning a walker works. So does a shove.', 150],
  slip: ['Classic slip', 'Leave something slippery in a walker’s path.', 150],
  bucket: ['Lights out', 'There’s a full bucket near the flower bed. It fits a head.', 140],
  cone: ['Under construction', 'Traffic cones make fine hats.', 100],
  bird: ['Bird brain', 'Pluck a bird out of the air and find it a perch.', 160],
  cake: ['Just desserts', 'Food belongs on faces. The waiter has a cake.', 140],
  hat: ['Fashion week', 'Put any odd object on someone’s head.', 80],
  stack: ['Hat rack', 'Three things on one head.', 250],
  swap: ['Switcheroo', 'Trade what someone is holding for something else.', 120],
  gone: ['It was right here', 'Take something straight out of someone’s hands.', 70],
  wall: ['Wrong turn', 'Turn a walker until they meet something solid.', 120],
  domino: ['Domino effect', 'Make one falling person take out another.', 220],
  hit: ['Special delivery', 'Throw something at someone. It hangs in the air until time starts.', 130],
  bully: ['Poetic justice', 'The kid by the bench throws water balloons. Return one.', 220],
  save: ['Close call', 'Catch the balloon before it reaches the bench.', 120],
  hose: ['Hose down', 'Point the gardener at someone dry.', 170],
  board: ['Board meeting', 'Take the skateboard. Leave the skater.', 160],
  fly: ['Frequent flyer', 'Pick a person up and launch them.', 180],
  dog: ['Fetch', 'Give a hot dog to someone who isn’t the vendor. Wait for the dog.', 230],
};
const NG = Object.keys(GAGS).length;
let save = { got: {}, best: 0 }; try { save = Object.assign(save, JSON.parse(localStorage.getItem('between-ticks') || '{}')); } catch (e) {}
const keep = () => { try { localStorage.setItem('between-ticks', JSON.stringify(save)); } catch (e) {} };
let pts = 0, run = null, lastGag = {};
function feed(html, cls) { const l = document.createElement('li'); l.className = cls || ''; l.innerHTML = html; $('feed').append(l); while ($('feed').children.length > 6) $('feed').firstChild.remove(); setTimeout(() => l.remove(), cls === 'sum' ? 6500 : 4200); }
function gag(id, who) {
  const key = id + (who ? who.id : ''), now = W.t; if (lastGag[key] !== undefined && now - lastGag[key] < 7) return; lastGag[key] = now;
  const g = GAGS[id], fresh = !save.got[id]; save.got[id] = (save.got[id] || 0) + 1; keep();
  if (run) { run.n++; run.last = 0; } const mult = run ? 1 + (run.n - 1) * .25 : 1, p = Math.round(g[2] * mult / 5) * 5; if (run) run.p += p; pts += p;
  feed(`${fresh ? 'New: ' : ''}${g[0]}<b>+${p}</b>`, fresh ? 'new' : ''); score(); snd.ding(run ? run.n : 1);
}
function score() { $('pts').textContent = pts.toLocaleString(); $('found').textContent = `${Object.keys(save.got).length} of ${NG} gags`; }

/* ---------- sound ---------- */
const snd = (() => {
  let A, out, wn, water, drone, dg, on = true, mt = 0, step = 0;
  const TUNE = [69, 72, 76, 81, 76, 72, 68, 71, 76, 80, 76, 71, 69, 72, 76, 81, 83, 84, 83, 80, 76, 71, 68, 64, 65, 69, 74, 77, 74, 69, 64, 69, 72, 76, 72, 69, 68, 71, 74, 76, 80, 83, 81, 76, 72, 69, 0, 0], BASS = [45, 52, 45, 52, 53, 45, 52, 45];
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(fr, d, v, type = 'triangle', to) { if (!A || !on) return; const o = A.createOscillator(), g = A.createGain(), t = A.currentTime; o.type = type; o.frequency.setValueAtTime(fr, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); }
  function noise(d, v, fr, q = 1, to) { if (!A || !on) return; const s = A.createBufferSource(), g = A.createGain(), b = A.createBiquadFilter(), t = A.currentTime; s.buffer = wn; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(fr, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d); }
  return {
    start() {
      if (A) return; try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } A.resume && A.resume().catch(() => {});
      out = A.createGain(); out.gain.value = .6; out.connect(A.destination);
      wn = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = wn.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = A.createBufferSource(); s.buffer = wn; s.loop = true; const b = A.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 1500; water = A.createGain(); water.gain.value = .03; s.connect(b).connect(water).connect(out); s.start(); water.f = b;
      drone = A.createOscillator(); drone.type = 'sine'; drone.frequency.value = 55; dg = A.createGain(); dg.gain.value = 0; drone.connect(dg).connect(out); drone.start();
    },
    mute() { on = !on; if (out) out.gain.value = on ? .6 : 0; return on; },
    tick(dt, s) { if (!A) return; water.gain.value = .035 * Math.min(1, s * 1.3); water.f.frequency.value = 200 + 1500 * s; dg.gain.value += ((W.hyper ? .09 : 0) - dg.gain.value) * Math.min(1, dt * 3);
      mt += dt * s; if (mt > .19) { mt = 0; const n = TUNE[step % TUNE.length], p = .45 + .55 * s; if (n) tone(f(n) * p, .32, .05); if (step % 3 === 0) tone(f(BASS[(step / 6 | 0) % 8] + (step % 6 ? 12 : 0)) * p, .4, .06); step++; } },
    stop() { tone(900, 1.1, .2, 'sawtooth', 42); noise(1.2, .3, 3000, .7, 90); }, start2() { tone(50, .8, .2, 'sawtooth', 760); noise(.8, .3, 120, .7, 4200); },
    ding(n) { tone(f(76 + Math.min(n, 8) * 2), .35, .13); setTimeout(() => tone(f(83 + Math.min(n, 8) * 2), .4, .1), 80); },
    grab() { tone(420, .09, .1, 'sine', 700); }, put() { tone(600, .1, .1, 'sine', 320); }, whoosh() { noise(.3, .3, 500, 1, 2400); },
    splash(v = 1) { noise(.7, .5 * v, 1300, .6, 350); }, thud() { tone(150, .2, .35, 'sine', 48); noise(.1, .2, 400); }, bonk() { tone(520, .16, .2, 'square', 190); }, splat() { noise(.22, .5, 700, 1.5, 200); tone(210, .16, .2, 'sine', 70); },
    slip() { tone(500, .32, .12, 'sine', 1700); }, coo() { tone(620, .2, .09, 'sine', 420); }, bark() { tone(330, .1, .2, 'sawtooth', 170); }, beat() { tone(1600, .03, .035, 'square'); },
  };
})();

/* ---------- drops: fountain, hose and splashes share one pool ---------- */
const ND = 2200, dm = new T.InstancedMesh(new T.SphereGeometry(.016, 9, 7), mat('#ffffff', { roughness: .05, metalness: .2, envMapIntensity: 1, transparent: true, opacity: .5, depthWrite: false }), ND); dm.frustumCulled = false; S.add(dm);
const drops = [...Array(ND)].map(() => ({ on: false, p: V3(), v: V3(), s: 1 })), D = new T.Object3D(), C = new T.Color(); let di = 0;
for (let i = 0; i < ND; i++) dm.setColorAt(i, C.set('#bdf0f7'));
function drop(x, y, z, vx, vy, vz, s, col, kind, life) { const d = drops[di]; d.on = true; d.p.set(x, y, z); d.v.set(vx, vy, vz); d.s = s; d.k = kind; d.l = life || 4; dm.setColorAt(di, C.set(col)); dm.instanceColor.needsUpdate = true; di = (di + 1) % ND; }
function burst(x, y, z, n, col, sp = 3, s = 1.2) { for (let i = 0; i < n; i++) { const a = rnd(TAU), q = rnd(.2, 1) * sp; drop(x, y, z, Math.sin(a) * q, rnd(.4, 1.3) * sp, Math.cos(a) * q, s * rnd(.6, 1.5), col, 2, 2); } }
const WATER = ['#dcecf0', '#f4fafb', '#c2dbe2'];
let fAcc = 0;
function updDrops(dt) {
  fAcc += dt * tsAt(0, 0) * 900;
  while (fAcc > 1) { fAcc--; const a = Math.floor(rnd(12)) / 12 * TAU + rnd(-.02, .02), q = rnd(-.07, .07); if (Math.random() < .55) drop(Math.sin(a) * 2.6, .5, Math.cos(a) * 2.6, -Math.sin(a) * (2.15 + q), 5.1 + q, -Math.cos(a) * (2.15 + q), rnd(.6, 1.25), WATER[di % 3], 0); else { const c = rnd(TAU); drop(Math.sin(c) * 1.22, 1.76, Math.cos(c) * 1.22, Math.sin(c) * .35, .1, Math.cos(c) * .35, rnd(.5, 1.1), WATER[di % 3], 0); } }
  for (let i = 0; i < ND; i++) {
    const d = drops[i]; if (!d.on) { D.scale.setScalar(0); D.position.set(0, -5, 0); D.updateMatrix(); dm.setMatrixAt(i, D.matrix); continue; }
    const k = dt * tsAt(d.p.x, d.p.z);
    if (W.hyper) { const dx = d.p.x - P.x, dz = d.p.z - P.z, q = Math.hypot(dx, dz); if (q < .5 && d.p.y < P.y + 1.9) { const o = .5 / (q || .1); d.p.x = P.x + dx * o; d.p.z = P.z + dz * o; d.v.x += dx * 3; d.v.z += dz * 3; } }
    d.v.y -= 9.8 * k; d.p.addScaledVector(d.v, k); d.l -= k;
    const r = Math.hypot(d.p.x, d.p.z); if (d.l < 0 || d.p.y < (r < 2.8 ? .42 : .02)) d.on = false;
    if (d.k === 1) for (const p of people) if (p !== d.src && p.role !== 'gardener' && !p.carried && Math.abs(d.p.x - p.x) < .32 && Math.abs(d.p.z - p.z) < .32 && d.p.y < 1.7) { d.on = false; wet(p); if (gardener.hot) gag('hose'); break; }
    const sp = Math.min(3.4, 1 + d.v.length() * .5); D.position.copy(d.p); D.scale.set(d.s, d.s * sp, d.s); D.quaternion.setFromUnitVectors(UP, tv.copy(d.v).normalize()); D.updateMatrix(); dm.setMatrixAt(i, D.matrix);
  }
  dm.instanceMatrix.needsUpdate = true;
}
const UP = V3(0, 1, 0), tv = V3(), tv2 = V3(), tq = new T.Quaternion(), tq2 = new T.Quaternion();

/* ---------- bubbles over heads ---------- */
const btex = {}; const bubs = [];
function bubble(p, ch, life = 1.5) { const t = btex[ch] ||= canvasTex(128, 128, x => { x.fillStyle = '#fff6e3'; x.beginPath(); x.arc(64, 56, 50, 0, 7); x.fill(); x.beginPath(); x.moveTo(44, 96); x.lineTo(64, 126); x.lineTo(82, 96); x.fill(); x.fillStyle = '#e8401f'; x.font = '900 78px Figtree,sans-serif'; x.textAlign = 'center'; x.fillText(ch, 64, 84); }); const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false })); s.scale.setScalar(.01); S.add(s); for (const b of bubs) if (b.p === p) b.l = Math.min(b.l, .05); bubs.push({ s, p, l: life, a: 0 }); }

/* ---------- props ---------- */
const CART_Y = .76; let props = [], people = [], dog, gardener, root;
const STACK = { bucket: .1, cone: .54, cake: .11, pizza: .035, hotdog: .1, ball: .12, board: .12, coffee: .15, pigeon: .24, straw: .1, fisher: .1, croissant: .07, banana: .13, balloon: .23, paper: .36, phone: .15 };
function prop(k, x, y, z, o = {}) { const pr = { k, d: PROPS[k], m: k === 'pigeon' ? birdRig() : propMesh(k, o.col), v: V3(), spin: V3(), boost: 0, rest: true, age: 9, ...o }; if (k === 'pigeon') { pr.bird = pr.m; pr.m = new T.Group(); pr.m.add(pr.bird.g); } pr.m.position.set(x, y, z); pr.m.rotation.y = o.ry || 0; pr.m.userData.k = k; root.add(pr.m); props.push(pr); return pr; }
function kill(pr) { unhold(pr); pr.m.removeFromParent(); pr.dead = true; props = props.filter(q => q !== pr); if (P.hold === pr) P.hold = null; }
function unhold(pr) { const p = pr.holder; if (!p) return; if (p.hand === pr) p.hand = null; if (p.board === pr) p.board = null; const i = p.stack.indexOf(pr); if (i >= 0) { p.stack.splice(i, 1); restack(p); } if (p.jug) p.jug = p.jug.filter(q => q !== pr); pr.holder = null; }
function free(pr, v) { root.attach(pr.m); pr.m.scale.setScalar(1); unhold(pr); pr.rest = false; pr.age = 0; pr.v.copy(v || V3()); pr.spin.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)); }
function give(p, pr) { unhold(pr); p.hand = pr; pr.holder = p; p.b.hands[1].add(pr.m); pr.m.position.set(0, 0, 0); pr.m.scale.setScalar(1); pr.rest = true; }
function crown(p, pr) { unhold(pr); p.stack.push(pr); pr.holder = p; p.b.top.add(pr.m); pr.m.scale.setScalar(1); pr.rest = true; restack(p); }
function restack(p) { let y = 0; for (const q of p.stack) { q.m.rotation.set(0, 0, 0); q.m.position.set(0, y - (q.d.hat ? .075 : .008), 0); if (q.k === 'bucket') { q.m.rotation.x = Math.PI; q.m.position.y = y + .17; } if (q.k === 'paper') q.m.rotation.x = .1; y += STACK[q.k] - (q.d.hat ? .03 : 0); } }
function floorAt(x, z, y) { if (Math.hypot(x, z) < 2.9) return .3; if (y > .6) for (const [a, b] of TABLES) if (Math.hypot(x - a, z - b) < .42) return TABLE_Y; if (y > 1 && Math.hypot(x - 14.2, z + 4.8) < .85) return CART_Y; return 0; }
function pop(pr, p) { // soft things burst
  const q = pr.m.getWorldPosition(tv2); burst(q.x, q.y + .1, q.z, pr.d.wet ? 34 : 26, pr.d.soft, 2.6, pr.d.wet ? 1.1 : 1.6); pr.d.wet ? snd.splash(.7) : snd.splat(); kill(pr);
}
function updProp(pr, dt) {
  if (pr.holder || pr === P.hold) return;
  const m = pr.m.position; let ts = tsAt(m.x, m.z);
  if (pr.boost > 0) { pr.boost -= dt; ts = Math.max(ts, clamp(pr.boost / .22, 0, 1)); }
  const k = dt * ts;
  if (pr.k === 'pigeon') return updBird(pr, k);
  if (pr.rest) { if (pr.d.slip && pr.touched && ts > .05) for (const p of people) if (p.moving > .6 && !p.carried && Math.hypot(p.x - m.x, p.z - m.z) < .5 && m.y < .5 && !busy(p)) { p.hot = true; gag('slip', p); snd.slip(); fall(p, -Math.sin(p.h), -Math.cos(p.h), 1.2); pr.rest = false; pr.v.set(Math.sin(p.h) * 5, 2.5, Math.cos(p.h) * 5); pr.spin.set(0, 9, 0); break; } return; }
  pr.age += k; pr.v.y -= 9.8 * k; m.addScaledVector(pr.v, k);
  if (ts > FREEZE * 2) { pr.m.rotation.x += pr.spin.x * k; pr.m.rotation.y += pr.spin.y * k; pr.m.rotation.z += pr.spin.z * k; }
  const sp = pr.v.length();
  const wts = tsAt(m.x, m.z); // while the world is frozen a throw stops just short and waits
  if (sp > 3) for (const p of people) { if (p === pr.by && pr.age < .5 || p.carried || p.state === 'down') continue; if (Math.hypot(p.x - m.x, p.z - m.z) < (wts > .05 ? .36 : .75) + pr.d.r && m.y > p.y + .15 && m.y < p.y + 1.85 * p.b.k) { if (wts <= .05) { pr.boost = 0; break; } smack(p, pr); return; } }
  const f = floorAt(m.x, m.z, m.y);
  if (m.y < f) { m.y = f; if (pr.d.soft && (sp > 2.5 || pr.by)) return pop(pr); if (f === .3 && !pr.wetd) { pr.wetd = 1; burst(m.x, .5, m.z, 20, WATER[0], 2.4); snd.splash(.5); }
    if (Math.abs(pr.v.y) > 1.2) { pr.v.y *= -.38; pr.v.x *= .7; pr.v.z *= .7; pr.spin.multiplyScalar(.5); } else { pr.v.set(pr.v.x * .8, 0, pr.v.z * .8); pr.spin.set(0, pr.spin.y * .8, 0); pr.m.rotation.x *= .7; pr.m.rotation.z *= .7; if (sp < .4) { pr.rest = true; pr.m.rotation.x = pr.m.rotation.z = 0; pr.wetd = 0; } } }
  const r = Math.hypot(m.x, m.z); if (r > 23) { m.x *= 23 / r; m.z *= 23 / r; pr.v.x *= -.4; pr.v.z *= -.4; }
}
function smack(p, pr) {
  const dx = pr.v.x, dz = pr.v.z, mine = pr.touched; if (mine) { p.hot = true; gag(p.role === 'bully' && pr.k === 'balloon' ? 'bully' : 'hit', p); }
  if (pr.d.wet) { pop(pr); wet(p, true); } else if (pr.d.soft) { cream(p, pr.d.soft); pop(pr); react(p, '!'); }
  else { snd.bonk(); const heavy = pr.d.heavy && pr.v.length() > 5; if (pr.k === 'bucket') spill(pr, p); pr.v.multiplyScalar(-.25); pr.v.y = 2.5; heavy ? fall(p, dx, dz, 2) : react(p, '!'); }
}
function spill(pr, p) { if (pr.empty) return; pr.empty = true; pr.m.userData.water.visible = false; burst(p.x, 1.5, p.z, 60, WATER[0], 3, 1.3); snd.splash(); p.wetT = 6; }
function updBird(pr, k) {
  pr.t = (pr.t || rnd(20)) + k; const m = pr.m.position; let fl = .15, pk = 0;
  if (pr.mode === 'peck') { pk = Math.max(0, Math.sin(pr.t * 5)) * (Math.sin(pr.t * .8) > 0 ? 1 : 0); for (const p of people) if (p.moving > 2 && Math.hypot(p.x - m.x, p.z - m.z) < 1.4) pr.mode = 'fly'; }
  else { fl = Math.sin(pr.t * 21) * .8; const a = pr.a + W.bird * .42 * pr.dir, tx = Math.sin(a) * pr.r, tz = Math.cos(a) * pr.r, ty = pr.y + Math.sin(pr.t * 1.3) * .3, e = Math.min(1, k * (pr.fixed ? 5 : 1.4)); if (pr.age < 9) pr.age += k; tv.set(m.x, m.y, m.z); m.x = lerp(m.x, tx, e); m.y = lerp(m.y, ty, e); m.z = lerp(m.z, tz, e); if (m.distanceTo(tv) > .0005 * (k > .001)) { if (k > .002) pr.m.rotation.set(-.1, Math.atan2(m.x - tv.x, m.z - tv.z), 0); } }
  pr.bird.pose(pr.mode, fl, pk);
}

/* ---------- people behaviour ---------- */
const busy = p => p.state === 'fall' || p.state === 'down' || p.state === 'up' || p.state === 'air' || p.state === 'climb';
function person(role, name, key, x, z, h, o = {}) { const b = human(key, 'fv'.includes(({ walker: 'f', vendor: 'f', diner1: 'f', jogger: 'f' })[key] || 'm') ? 'f' : 'm'); root.add(b.g); const p = { id: people.length, role, name, b, x, z, y: 0, h, home: { x, z, h }, state: 'act', t: rnd(5), st: 0, ph: rnd(6), moving: 0, stack: [], hand: null, wi: 0, wetT: 0, away: 0, ang: 0, fx: 0, fz: 1, vx: 0, vz: 0, pend: {}, spd: 1.3, ...o }; people.push(p); return p; }
function react(p, ch, kind) { if (busy(p)) return; p.state = 'react'; p.st = 0; p.rk = kind || 'shock'; bubble(p, ch); }
function wet(p, loud) { if (p.wetT > 4.5) return; p.wetT = 6; react(p, '!', 'wet'); burst(p.x, 1.5, p.z, 14, WATER[1], 1.8); if (loud) snd.splash(.5); }
function cream(p, col) { const h = p.b.face; if (p.goo) p.goo.removeFromParent(); const g = p.goo = grp(0, 0, 0, h); for (let i = 0; i < 13; i++) mesh(ball(.034), mat(col, { roughness: .35 }), rnd(-.05, .05), rnd(-.07, .06), rnd(-.012, .004), g, false).scale.set(rnd(.8, 1.3), rnd(.6, 1.2), .5); p.gooT = 9; }
function fling(p, all) { for (const q of [...p.stack]) if (all || q.touched) { const bird = q.k === 'pigeon'; free(q, V3(rnd(-2, 2), 3, rnd(-2, 2))); if (bird) { q.mode = 'fly'; q.m.rotation.set(0, 0, 0); snd.coo(); } } }
function fall(p, dx, dz, push = 1.5) {
  if (busy(p)) return; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; p.state = 'fall'; p.st = 0; p.dom = false; p.vx = dx * push; p.vz = dz * push; setTilt(p, dx, dz);
  if (p.hand) free(p.hand, V3(dx * 2 + rnd(-1, 1), 3.5, dz * 2 + rnd(-1, 1))); if (p.jug) for (const q of [...p.jug]) free(q, V3(rnd(-3, 3), 2, rnd(-3, 3))); if (p.board) { const q = p.board; free(q, V3(Math.sin(p.h) * 4, 1, Math.cos(p.h) * 4)); q.spin.set(0, 3, 0); } fling(p, true);
}
function setTilt(p, dx, dz) { const c = Math.cos(p.h), s = Math.sin(p.h); p.fx = dx * c - dz * s; p.fz = dx * s + dz * c; }
function ends(p) { // body has hit the ground or the water
  if (Math.hypot(p.x, p.z) < FOUNT) { const r = Math.hypot(p.x, p.z), k = clamp(r, 1.5, 2.1) / (r || 1); p.x *= k; p.z *= k; p.y = .22; burst(p.x, .6, p.z, 70, WATER[1], 4.2, 1.5); snd.splash(); p.wetT = 7; if (p.hot) gag('soak', p); p.swim = true; }
  else { p.y = 0; snd.thud(); burst(p.x + Math.sin(p.h) * .3, .1, p.z, 9, '#e9d3b0', 1.6, 1); p.swim = false; }
  p.state = 'down'; p.st = 0; bubble(p, '★', 1.6);
}
function bump(p) { // what is this person about to walk into?
  const fx = Math.sin(p.h), fz = Math.cos(p.h); if (Math.hypot(p.x, p.z) < FOUNT + .35 && p.x * fx + p.z * fz < 0) return 'fountain';
  for (const o of OBS) if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + .3 && (o.x - p.x) * fx + (o.z - p.z) * fz > 0) return 'thing';
  if (Math.hypot(p.x, p.z) > 21.2 && p.x * fx + p.z * fz > 0 || p.z < -20 && Math.abs(p.x) < 7 && fz < 0) return 'thing';
  for (const q of people) if (q !== p && !q.carried && !busy(q) && Math.hypot(p.x - q.x, p.z - q.z) < .62 && (q.x - p.x) * fx + (q.z - p.z) * fz > 0) return q; return null;
}
function walk(p, sp, k) { p.x += Math.sin(p.h) * sp * k; p.z += Math.cos(p.h) * sp * k; p.ph += sp * k * 3.4; p.moving = sp; }
function toward(p, x, z, sp, k) {
  const d = Math.hypot(x - p.x, z - p.z), th = Math.atan2(x - p.x, z - p.z); let a = (th - p.h + Math.PI * 3) % TAU - Math.PI; p.h += a * Math.min(1, k * 6); walk(p, sp, k);
  const out = (ox, oz, r) => { const q = Math.hypot(p.x - ox, p.z - oz); if (q < r) { const nx = (p.x - ox) / (q || 1), nz = (p.z - oz) / (q || 1); p.x = ox + nx * r; p.z = oz + nz * r; p.x += -nz * sp * k * .7; p.z += nx * sp * k * .7; } };
  out(0, 0, FOUNT + .5); for (const o of OBS) if (Math.hypot(x - o.x, z - o.z) > o.r + .35) out(o.x, o.z, o.r + .35); return d;
}
function resolve(p) {
  const a = p.pend; p.pend = {};
  if (a.fly) { gag('fly', p); return; }
  if (a.put) { const q = a.put; let big = false; for (const pr of q) { if (pr.dead || pr.holder !== p) continue;
      if (pr.k === 'bucket') { gag('bucket', p); spill(pr, p); big = true; } else if (pr.k === 'cone') gag('cone', p); else if (pr.k === 'pigeon') { gag('bird', p); snd.coo(); big = big || 'bird'; }
      else if (pr.d.wet) { gag(p.role === 'bully' ? 'bully' : 'hit', p); pop(pr); p.wetT = 6; } else if (pr.d.soft) { gag('cake', p); cream(p, pr.d.soft); pop(pr); } else gag('hat', p); }
    if (q.length > 2) gag('stack', p); if (big && !p.sit) { bubble(p, '!'); p.state = 'blind'; p.st = 0; } else react(p, '!'); }
  if (a.swap) { gag('swap', p); react(p, '?', 'look'); } else if (a.gone) { gag('gone', p); react(p, '?', 'look'); }
  if (a.board) { gag('board', p); p.state = 'act'; fall(p, Math.sin(p.h), Math.cos(p.h), 4); }
  if (a.shove) { snd.whoosh(); p.state = 'act'; p.hot = true; fall(p, a.shove[0], a.shove[1], 4.4); return; }
  if ((a.turn || a.moved) && p.state !== 'react' && !busy(p) && p.state !== 'blind') { if (p.sit) { p.state = 'react'; p.rk = 'look'; p.st = 0; bubble(p, '?'); } else if (p.path) { p.state = 'stray'; p.st = 0; } else p.away = 9; }
  else if (a.turn || a.moved) { if (p.path) p.after = 'stray'; else if (!p.sit) p.away = 9; }
}
function updPerson(p, dt) {
  const b = p.b; if (p.carried) return pose(p, 0);
  let ts = tsAt(p.x, p.z); if (p.boost > 0) { p.boost -= dt; ts = Math.max(ts, clamp(p.boost / .22, 0, 1)); }
  const k = dt * ts; if (tsAt(p.x, p.z) > .06 && Object.keys(p.pend).length) resolve(p);
  p.t += k; p.st += k; p.moving = 0; if (p.wetT > 0) { p.wetT -= k; if (Math.random() < k * 9) drop(p.x + rnd(-.2, .2), p.y + rnd(.4, 1.4), p.z + rnd(-.2, .2), 0, 0, 0, .8, WATER[0], 2); } if (p.goo && (p.gooT -= k) < 0) { p.goo.removeFromParent(); p.goo = null; }
  const atHome = Math.hypot(p.x - p.home.x, p.z - p.home.z) < .25;
  switch (p.state) {
    case 'act':
      if (p.path) { const [x, z] = p.path[p.wi]; if (toward(p, x, z, p.board || p.role !== 'skater' ? p.spd : 1.4, k) < (p.board ? 1.3 : .5)) p.wi = (p.wi + 1) % p.path.length; }
      else if (p.away > 0) { p.away -= k; if (p.away <= 0) p.state = 'return'; } else if (!atHome) p.state = 'return'; role(p, k); break;
    case 'return': if (toward(p, p.home.x, p.home.z, 1.9, k) < .25 || p.st > 25) { p.x = p.home.x; p.z = p.home.z; p.h = p.home.h; p.state = 'act'; p.hot = false; } break;
    case 'react': if (p.st > 1.7) { fling(p); p.state = p.after || (p.path || p.away > 0 || atHome && !p.up ? 'act' : 'return'); p.after = null; p.st = 0; p.up = false; } break;
    case 'blind': if (p.st > .7) { p.h += Math.sin(p.t * 1.7 + p.id) * k * 1.1; walk(p, 2.1, k); hitStuff(p); } if (p.st > 5.5 && p.state === 'blind') { fling(p); p.state = p.path ? 'act' : 'return'; p.st = 0; } break;
    case 'stray': walk(p, Math.max(p.spd, 1.9), k); hitStuff(p); if (p.st > 7 && p.state === 'stray') { p.state = 'act'; p.hot = false; } break;
    case 'fall': { p.x += p.vx * k; p.z += p.vz * k; const o = Math.hypot(p.x, p.z), lim = Math.min(1, 21.6 / o); p.x *= lim; p.z *= lim; p.ang = Math.min(1.5, p.st * 1.2 + p.st * p.st * 5);
      if (p.ang > .45 && !p.dom) { p.dom = true; const l = Math.hypot(p.vx, p.vz) || 1, dx = p.vx / l, dz = p.vz / l; for (const q of people) if (q !== p && !busy(q) && !q.carried) { const a = q.x - p.x, c = q.z - p.z, d = Math.hypot(a, c); if (d < 1.9 && (a * dx + c * dz) / (d || 1) > .5) { if (p.hot) { q.hot = true; gag('domino', q); } fall(q, dx, dz, 2); } } }
      if (p.ang >= 1.5) ends(p); break; }
    case 'air': p.vy -= 9.8 * k; p.x += p.vx * k; p.z += p.vz * k; p.y += p.vy * k; p.ang += k * 5; { const o = Math.hypot(p.x, p.z); if (o > 21.5) { p.x *= 21.5 / o; p.z *= 21.5 / o; p.vx *= -.3; p.vz *= -.3; } } for (const q of people) if (q !== p && !busy(q) && !q.carried && tsAt(p.x, p.z) > .05 && Math.hypot(q.x - p.x, q.z - p.z) < .9 && p.y < 1.5) { q.hot = true; gag('domino', q); fall(q, p.vx, p.vz, 2.5); } if (p.y <= 0 && p.vy < 0) { p.ang = 1.5; fling(p, true); ends(p); } break;
    case 'down': if (p.st > (p.swim ? 1.5 : 1.7)) { p.state = 'up'; p.st = 0; } break;
    case 'up': p.ang = 1.5 * (1 - clamp(p.st / .6, 0, 1)); if (p.swim) { const o = Math.hypot(p.x, p.z) || 1, g = Math.max(o, Math.min(FOUNT + .8, o + k * 3.2)); p.x *= g / o; p.z *= g / o; p.y = o > 2.6 && o < 3.5 ? .5 : o < 2.6 ? .22 : 0; } if (p.st > .6 && (!p.swim || Math.hypot(p.x, p.z) > FOUNT + .7)) { p.ang = 0; p.y = 0; p.swim = false; p.state = p.path ? 'act' : 'return'; p.hot = false; p.st = 0; } break;
  }
  pose(p, k);
}
function hitStuff(p) { const o = bump(p); if (!o) return; const fx = Math.sin(p.h), fz = Math.cos(p.h); p.hot = true; if (o === 'fountain') return fall(p, fx, fz, 3.4); if (o === 'thing') { gag('wall', p); snd.bonk(); return fall(p, -fx, -fz, 1); } o.hot = true; gag('domino', o); snd.bonk(); fall(o, fx, fz, 2); fall(p, -fx, -fz, 1); }
function role(p, k) {
  if (p.role === 'bully') { const c = p.t % 3.8; if (c < 1 && !p.hand && !p.thrown) { const q = prop('balloon', 0, 0, 0); give(p, q); p.thrown = false; } if (c > 1.7 && !p.thrown) { p.thrown = true; const q = p.hand; if (q && q.k === 'balloon') { const o = V3(p.x + Math.sin(p.h) * .4, 1.35, p.z + Math.cos(p.h) * .4); free(q, V3(Math.sin(p.h) * 5.1, 4.1, Math.cos(p.h) * 5.1)); q.m.position.copy(o); q.by = p; snd.whoosh(); } } if (c < 1 && p.thrown && p.lc > 1) p.thrown = false; p.lc = c; }
  if (p.role === 'gardener') { p.acc = (p.acc || 0) + k * 190; const s = Math.sin(p.h), c = Math.cos(p.h); while (p.acc > 1) { p.acc--; drop(p.x + s * .75 - c * .2, 1.05, p.z + c * .75 + s * .2, s * 4.1 + rnd(-.25, .25), rnd(1.5, 2), c * 4.1 + rnd(-.25, .25), rnd(.7, 1.1), WATER[di % 3], 1); } }
}
/* poses: motion capture first, then whatever the moment calls for on top */
function pose(p, k) {
  const b = p.b, f = Math.min(1, k * 14), t = p.t, sit = p.sit && (p.state === 'act' || p.state === 'react' && !p.up), L = (i, x, e, z, w) => limb(b, i, x, e, z, w); let clip = 'idle', rate = 1, hx = 0, hy = 0, jaw = 0; const hold = [0, p.hand ? .75 : 0];
  b.g.position.set(p.x, p.y + (p.board && !busy(p) ? .13 : 0) + (sit ? .02 : 0), p.z); b.g.rotation.y = p.h;
  if (p.moving) { if (p.board && p.role === 'skater') { L(2, -.32, .42, -.1); L(3, .12, .34, .16); L(0, -.25, -.35, -.75 - Math.sin(t * 1.3) * .12); L(1, .25, -.35, .8); } else { clip = p.state === 'blind' ? 'drunk' : p.moving > 2.3 ? 'run' : p.moving > 1.45 ? 'fast' : 'walk'; rate = p.moving / (b.act[clip].sp || 1.2); } }
  else if (sit) clip = 'sit';
  if (p.hand && p.state !== 'react') { if (p.role === 'waiter') L(1, -1.05, -1.75, .22); else if (p.role === 'reader') { L(1, -.78, -.95, .1); L(0, -.78, -.95, -.1); hx = .22; hy = 0; } else if (p.role === 'tourist') L(1, -1.45, -.35, .1); else L(1, -.3, -1.3, .08); }
  if (p.state === 'act') {
    if (p.role === 'bully') { const c = p.t % 3.8; if (p.hand) c > 1.2 ? L(1, -2.9, -.7, .25) : L(1, -.5, -1.1, .1); if (c > 1.7 && c < 2.2) L(1, -1.1, 0, 0); if (c > 2.4) clip = 'laugh'; if (c > 1.5) jaw = .25; }
    if (p.role === 'gardener') { L(1, -.75, -.7, 0); L(0, -.72, -.85, .35); hx = .15; hold[1] = .9; } if (p.role === 'juggler') { L(1, -.35, -1.15 + Math.sin(t * 9) * .28, .12); L(0, -.35, -1.15 - Math.sin(t * 9) * .28, -.12); hx = -.22; }
    if (p.role === 'vendor' && !p.hand) L(0, -2.5, -.3 + Math.sin(t * 5) * .4, -.2); if (p.role === 'diner') { hy = Math.sin(t * .7) * .3; jaw = Math.max(0, Math.sin(t * 7)) * .12; } if (p.role === 'tourist') { hx = -.05; jaw = .12; }
  } else if (p.state === 'react') { jaw = .32; if (p.rk === 'look') { L(1, -.75, -1.15, .1); L(0, -.75, -1.15, -.1); hx = .4 * (p.st < .9 ? 1 : 0); hy = p.st > .9 ? Math.sin(p.st * 7) * .7 : 0; } else { const q = Math.sin(t * 20) * .1; L(1, -2.35 + q, -1.35, .35); L(0, -2.35 - q, -1.35, -.35); hx = -.1; if (p.rk === 'wet') hy = Math.sin(t * 22) * .25; } }
  else if (p.state === 'blind') { jaw = .3; L(0, -1.4 + Math.sin(t * 6) * .25, -.25, -.18); L(1, -1.4 - Math.sin(t * 6) * .25, -.25, .18); }
  else if (p.state === 'stray') hy = Math.sin(t * 3) * .35;
  else if (p.state === 'fall' || p.state === 'air') { jaw = .38; const q = Math.sin(t * 17); L(1, -2.3 + q * .6, -.4, .75); L(0, -2.3 - q * .6, -.4, -.75); L(2, -.65 + q * .4, .7, -.16); L(3, -.3 - q * .4, .8, .16); hx = .35; }
  else if (p.state === 'down') { jaw = .15; const fwd = p.fz > .3; if (fwd) { L(0, -2.2, -.6, -.5); L(1, -2.0, -.9, .5); } else { L(1, -.1, -.5, .9); L(0, -.1, -.35, -1.0); } L(2, fwd ? .05 : -.25, .2, -.2); L(3, fwd ? -.05 : -.5, fwd ? .3 : .8, .2); hy = .5; }
  else if (p.state === 'up') { L(2, -.9 * Math.min(1, p.ang), .9 * Math.min(1, p.ang), -.1); }
  animate(b, k, clip, rate, { hx, hy, jaw, hold, f });
  const g = b.tilt; if (p.ang || p.carried) { g.quaternion.setFromAxisAngle(tv.set(p.fz, 0, -p.fx).normalize(), p.ang); g.position.y = .13 * Math.abs(Math.sin(p.ang)); } else { g.quaternion.identity(); g.position.y = 0; }
  if (p.jug) p.jug.forEach((q, i) => { const a = (t * 1.05 + i / 3) % 1, s = ((t * 1.05 + i / 3) % 2 | 0) ? 1 : -1, lx = lerp(-s, s, a) * .22, c = Math.cos(p.h), n = Math.sin(p.h); q.m.position.set(p.x + lx * c + n * .4, 1.1 + 4 * a * (1 - a) * 1.15, p.z - lx * n + c * .4); });
  if (p.hand) upright(p.hand.m, b.hands[1], b.g, p.role === 'reader' ? .22 : 0);
}
function upright(m, hand, g, off) { hand.getWorldQuaternion(tq).invert(); g.getWorldQuaternion(tq2); m.quaternion.copy(tq.multiply(tq2)); if (off) { m.position.set(-off, -.16, .02).applyQuaternion(m.quaternion); } else m.position.set(0, -GRIP[m.userData.k] || 0, 0).applyQuaternion(m.quaternion); }
const GRIP = { coffee: .07, phone: .05, hotdog: .05, balloon: .1, cone: .3, bucket: .5, ball: .05, cake: 0, board: .1 };

/* ---------- cast ---------- */
const ring = (r, n, rev) => [...Array(n)].map((_, i) => { const a = (rev ? -1 : 1) * i / n * TAU; return [Math.sin(a) * r, Math.cos(a) * r]; });
function populate() {
  if (root) { root.removeFromParent(); for (const b of bubs) b.s.removeFromParent(); bubs.length = 0; } root = new T.Group(); S.add(root); props = []; people = []; P.hold = P.carry = null; lastGag = {}; W.bird = 0;
  const biz = person('biz', 'Commuter', 'biz', -5, -5, 1.5, { path: [[5, -5], [5.6, 5.4], [-5.4, 5.2], [-5, -5]], spd: 1.5 }); give(biz, prop('coffee', 0, 0, 0));
  const wt = person('waiter', 'Waiter', 'waiter', -3, -17, 0, { path: [[-3, -11.3], [3, -11.3], [3, -17.3], [-3, -17.3]], spd: 1.4 }); give(wt, prop('cake', 0, 0, 0));
  const bl = person('bully', 'Balloon kid', 'bully', -10.5, 5, Math.atan2(-5.2, -2.1)); bl.t = 1.2;
  const rd = person('reader', 'Reader', 'reader', -15.75, 3, Math.PI / 2 - .2 + .35, { sit: true }); give(rd, prop('paper', 0, 0, 0));
  const sk = person('skater', 'Skater', 'skater', 0, 8, 1.5, { path: ring(8, 12), spd: 4.2 }); const bd = prop('board', 0, 0, 0); sk.board = bd; bd.holder = sk; sk.b.g.add(bd.m); bd.m.position.set(0, -.125, 0); bd.m.rotation.y = .3; sk.wi = 1;
  const dw = person('walker', 'Dog walker', 'walker', 12, 0, 0, { path: [[11.5, 1], [7.6, 12.6], [-1, 13.6], [-8, 9.5], [-7.8, 0], [-9.5, -9], [9.5, -9], [11.2, -5]], spd: 1.5 });
  gardener = person('gardener', 'Gardener', 'gardener', 10.2, 9.9, Math.atan2(2.7, 1.3)); crown(gardener, prop('fisher', 0, 0, 0)); gardener.noz = mesh(cyl(.014, .02, .22), mat('#b58a2c', { metalness: .8, roughness: .35 }), 0, 0, 0, gardener.b.hands[1]); gardener.noz.rotation.x = Math.PI / 2;
  const vd = person('vendor', 'Hot dog vendor', 'vendor', 15.7, -5.35, -1.25); give(vd, prop('hotdog', 0, 0, 0));
  person('diner', 'Diner', 'diner1', -6.66, -14, Math.PI / 2, { sit: true }); person('diner', 'Diner', 'diner2', 6.66, -14, -Math.PI / 2, { sit: true });
  const ts = person('tourist', 'Tourist', 'tourist', -2.7, 3.6, -.64); give(ts, prop('phone', 0, 0, 0)); crown(ts, prop('straw', 0, 0, 0));
  const jg = person('juggler', 'Juggler', 'juggler', 2.8, 10.7, .1); jg.jug = ['#e5334b', '#ffc93c', '#1fa79a'].map(c => { const q = prop('ball', 0, 1, 0, { col: c }); q.holder = jg; return q; });
  person('jogger', 'Jogger', 'jogger', 18, 2, 0, { path: ring(18.3, 16), spd: 3.1, wi: 4 });
  prop('bucket', 7.9, 0, 11.4); prop('bucket', -12.6, 0, -11); prop('cone', 5.2, 0, 15); prop('cone', 6.1, 0, 15.4); prop('cone', -13.5, 0, -7); prop('banana', 3.6, 0, 14.2); prop('banana', -4, 0, 12); prop('banana', 9.4, 0, -4);
  prop('pizza', -6, TABLE_Y, -14); prop('pizza', 6, TABLE_Y, -14); prop('coffee', -6.1, TABLE_Y, -13.6); prop('cake', 0, TABLE_Y, -14); prop('croissant', 5.85, TABLE_Y, -13.8); prop('straw', -.15, TABLE_Y, -14.25); prop('hotdog', 13.8, CART_Y, -4.3, { ry: .3 }); prop('hotdog', 14.1, CART_Y, -4.9, { ry: .3 }); prop('hotdog', 14.4, CART_Y, -5.5, { ry: .3 }); prop('balloon', -10, 0, 6); prop('balloon', -9.7, 0, 5.8); prop('balloon', -10.2, 0, 6.3);
  for (let i = 0; i < 7; i++) { const a = i * .55 + rnd(.3), r = rnd(5, 8.5), y = rnd(1.9, 3.1); prop('pigeon', Math.sin(a) * r, y, Math.cos(a) * r, { mode: 'fly', a, r, y, dir: 1, fixed: 0, rest: false }); }
  for (let i = 0; i < 5; i++) prop('pigeon', -7 + rnd(2.6), 0, 14.5 + rnd(1.8), { mode: 'peck', a: rnd(6), r: rnd(6, 10), y: rnd(2, 3), dir: -1, rest: false, ry: rnd(6) });
  const d = dogRig(); root.add(d.g); dog = { ...d, x: 12.5, z: 1, h: 0, ph: 0, own: dw, t: 0 }; const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(new Float32Array(27), 3)); dog.leash = new T.Line(lg, new T.LineBasicMaterial({ color: '#c8341a' })); dog.leash.frustumCulled = false; root.add(dog.leash);
}
function updDog(dt) {
  const d = dog, k = dt * tsAt(d.x, d.z), o = d.own; d.t += k; let tx = o.x + Math.sin(o.h + .5) * 1.3, tz = o.z + Math.cos(o.h + .5) * 1.3, sp = 2.4, snack = null, bd = 16;
  for (const q of props) if (q.k === 'hotdog' && q.touched && q !== P.hold) { const w = q.m.getWorldPosition(tv), l = Math.hypot(w.x - d.x, w.z - d.z); if (l < bd) { bd = l; snack = q; tx = w.x; tz = w.z; sp = 7; } }
  const l = Math.hypot(tx - d.x, tz - d.z), ok = k > .0005;
  if (snack && ok && !d.chase) { d.chase = true; snd.bark(); bubble({ x: d.x, z: d.z, y: -.7, stack: [], dog: d }, '!', .8); } if (!snack) d.chase = false;
  if (snack && ok && l < .75) { const p = snack.holder; if (p) { p.hot = true; gag('dog', p); fall(p, p.x - d.x, p.z - d.z, 2.4); } kill(snack); snd.bark(); d.happy = 3; burst(tx, .5, tz, 8, '#e7a55a', 1.5); }
  d.step = 0; if (l > .15) { const a = (Math.atan2(tx - d.x, tz - d.z) - d.h + Math.PI * 3) % TAU - Math.PI; d.h += a * Math.min(1, k * 8); const m = Math.min(l, sp * k); d.x += (tx - d.x) / l * m; d.z += (tz - d.z) / l * m; d.ph += m * 9; d.step = m; const r = Math.hypot(d.x, d.z); if (r < 3.8) { d.x *= 3.8 / r; d.z *= 3.8 / r; } }
  d.g.position.set(d.x, Math.abs(Math.sin(d.ph)) * .04, d.z); d.g.rotation.y = d.h; d.amt = lerp(d.amt || 0, d.step > .0001 ? 1 : 0, Math.min(1, k * 9)); d.pose(d.ph, d.amt, d.t, d.happy > 0); if (d.happy > 0) d.happy -= k;
  const vis = d.leash.visible = !snack && !busy(o) && !o.carried && Math.hypot(o.x - d.x, o.z - d.z) < 4; if (vis) { const a = o.b.hands[0].getWorldPosition(tv), p = d.leash.geometry.attributes.position; for (let i = 0; i < 9; i++) { const t = i / 8; p.setXYZ(i, lerp(a.x, d.x + Math.sin(d.h) * .25, t), lerp(a.y, .55, t) - Math.sin(t * Math.PI) * .22, lerp(a.z, d.z + Math.cos(d.h) * .25, t)); } p.needsUpdate = true; }
}

/* ---------- player ---------- */
const P = { b: human('player'), x: 0, z: 17, y: 0, h: Math.PI, vx: 0, vz: 0, hold: null, carry: null, yaw: .12, pitch: .16, act: 0, path: [] };
S.add(P.b.g); const anchor = P.b.hands[1], ghosts = [0, 1, 2, 3].map(() => ghostRig('player', S)), pbones = []; P.b.root.traverse(o => { if (o.isBone || o.isSkinnedMesh || o.name.startsWith('Bip01') || o === P.b.root) pbones.push(o); });
const gmap = ghosts.map(q => pbones.map(o => o === P.b.root ? q.list[0] : q.list.find(n => n.name === o.name)));
let gi = 0, gt = 0;
function ghost(al, jit = 0) { const i = gi = (gi + 1) % ghosts.length, q = ghosts[i]; q.a = al; q.g.visible = true; q.g.position.copy(P.b.g.position); q.g.quaternion.copy(P.b.g.quaternion); pbones.forEach((o, j) => { const m = gmap[i][j]; if (m) { m.position.copy(o.position); m.quaternion.copy(o.quaternion); } }); q.g.position.x += rnd(-jit, jit); q.g.position.z += rnd(-jit, jit); }
// the streak everyone else would have seen
let streak = null; function drawStreak() { if (P.path.length < 5) return; const c = new T.CatmullRomCurve3(P.path.slice(-300)); const g = new T.TubeGeometry(c, Math.min(500, P.path.length * 4), .05, 6); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#ffb98a', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); S.add(m); streak = { m, n: g.index.count, t: 0 }; }

const ringM = new T.Mesh(new T.RingGeometry(.54, .58, 64), new T.MeshBasicMaterial({ color: '#ffe9b8', transparent: true, opacity: .8, depthTest: false, side: 2 })); ringM.rotation.x = -Math.PI / 2; ringM.renderOrder = 3; S.add(ringM);
const arrow = (() => { const s = new T.Shape(); s.moveTo(-.025, .58); s.lineTo(-.025, 1.7); s.lineTo(-.13, 1.7); s.lineTo(0, 2); s.lineTo(.13, 1.7); s.lineTo(.025, 1.7); s.lineTo(.025, .58); const m = new T.Mesh(new T.ShapeGeometry(s), ringM.material); const g = grp(0, .06, 0, S); m.rotation.x = Math.PI / 2; g.add(m); g.visible = false; m.renderOrder = 3; return g; })();

let target = null, acts = [], actKey = '', touched = new Set(), step = 0, stepT = 0, started = false, director = 0;
const mark = o => { touched.add(o); o.hot = true; if (step === 1) { step = 2; stepT = 0; } P.act = .3; };
function grab(pr) { const save1 = pr.k === 'balloon' && pr.by && !pr.rest && !pr.touched; unhold(pr); P.hold = pr; pr.touched = true; pr.by = null; pr.rest = true; pr.boost = 0; anchor.add(pr.m); pr.m.position.set(0, 0, 0); pr.m.rotation.set(0, 0, 0); pr.m.scale.setScalar(1); snd.grab(); P.act = .3; if (save1) { touched.add(pr); P.save = true; if (!W.hyper) gag('save'); } if (pr.mode === 'peck') pr.mode = 'fly'; if (step === 1) { step = 2; stepT = 0; } }
function toss(v, boost) { const pr = P.hold; P.hold = null; free(pr, v); pr.boost = boost; pr.m.position.set(P.x + Math.sin(P.h) * .75, P.y + 1.25, P.z + Math.cos(P.h) * .75); if (!boost) { pr.m.rotation.set(0, P.h, 0); pr.spin.set(0, 0, 0); } touched.add(pr); }
function options() {
  const a = [], t = target, h = P.hold, c = P.carry, w = W.hyper;
  if (c) { a.push(['E', 'Set down', () => { setDown(); snd.put(); }], ['F', 'Launch', () => { const q = P.carry; P.carry = null; q.carried = false; q.state = 'air'; q.vx = Math.sin(P.h) * 7.5; q.vz = Math.cos(P.h) * 7.5; q.vy = 4.5; q.y = P.y + 1.9; q.boost = .3; q.pend.fly = 1; q.x = P.x + Math.sin(P.h) * .5; q.z = P.z + Math.cos(P.h) * .5; snd.whoosh(); }]); return a; }
  if (h) {
    if (t && t.b && w) { a.push(['E', 'Put on head', () => { P.hold = null; crown(t, h); (t.pend.put ||= []).push(h); mark(t); snd.put(); }]); if (!t.jug) a.push(['Q', t.hand ? 'Swap for ' + t.hand.d.n : 'Put in hand', () => { const old = t.hand; P.hold = null; if (old) { unhold(old); } give(t, h); t.pend.swap = 1; mark(t); if (old) grab(old); }]); }
    else a.push(['E', w ? 'Leave it here' : 'Drop', () => { toss(V3(), 0); snd.put(); }]);
    a.push(['F', 'Throw', () => { const s = h.d.heavy ? 9 : 11; toss(V3(Math.sin(P.h) * s, 2.2, Math.cos(P.h) * s), .34); snd.whoosh(); }]); return a;
  }
  if (!t) return a; if (!t.b) { a.push(['E', 'Grab', () => { const j = t.holder; if (j) { j.pend.gone = 1; mark(j); } grab(t); }]); return a; }
  if (!w) return a; const it = t.hand || t.board || t.stack[t.stack.length - 1];
  if (it) a.push(['E', 'Take ' + it.d.n, () => { if (it === t.board) t.pend.board = 1; else if (it === t.hand) t.pend.gone = 1; else { if (t.pend.put) { t.pend.put = t.pend.put.filter(q => q !== it); if (!t.pend.put.length) delete t.pend.put; } } mark(t); grab(it); }]);
  if (!t.sit || t.up) a.push(['Q', 'Turn', () => { t.h += Math.PI / 4; t.pend.turn = 1; mark(t); snd.put(); }]);
  a.push(['F', 'Shove', () => { t.pend.shove = [t.x - P.x, t.z - P.z]; setTilt(t, t.x - P.x, t.z - P.z); t.ang = .22; mark(t); snd.put(); }], ['C', 'Pick up', () => { mark(t); P.carry = t; t.carried = true; t.up = !!t.sit; t.pend.moved = 1; delete t.pend.shove; t.fx = 1; t.fz = 0; t.ang = 1.5; snd.grab(); }]); return a;
}
function setDown() { const t = P.carry; if (!t) return; P.carry = null; t.carried = false; t.h = P.h; t.x = P.x + Math.sin(P.h) * 1.1; t.z = P.z + Math.cos(P.h) * 1.1; t.y = 0; t.ang = 0; if (Math.hypot(t.x, t.z) < FOUNT) { t.pend = { shove: [Math.sin(P.h), Math.cos(P.h)] }; t.y = .15; } if (busy(t)) t.state = 'act'; }
function pick() {
  target = null; if (P.carry) return; let best = 1e9; const fx = -Math.sin(P.yaw) * .6 + Math.sin(P.h) * .6, fz = -Math.cos(P.yaw) * .6 + Math.cos(P.h) * .6, fl = Math.hypot(fx, fz) || 1;
  const tryit = (o, x, z, r, bias) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d > r) return; const c = (dx * fx + dz * fz) / (d * fl || 1); if (c < 0 && d > .8) return; const s = d - c * 1.1 + bias - (o === last ? .25 : 0); if (s < best) { best = s; target = o; } };
  if (W.hyper) for (const p of people) tryit(p, p.x, p.z, 2.5, 0);
  if (!P.hold) for (const q of props) { if (q.holder && !q.holder.jug) continue; if (q.holder && !W.hyper) continue; const m = q.m.position; if (m.y < 3.7) tryit(q, m.x, m.z, 2.1, q.holder ? .7 : -.35); } last = target;
}
let last = null;

function toggle() {
  if (!started || !$('list').hidden) return; const was = W.hyper; if (W.since < .5) return;
  if (was) { if (P.carry) setDown(); }
  W.hyper = !was; W.since = 0; wave.uC.value.set(P.x, 0, P.z); wave.uOut.value = was ? 1 : 0; wave.uIn.value = was ? 0 : 1; W.R = 0; $('wl').textContent = was ? 'Stop time' : 'Start time';
  if (!was) { snd.stop(); touched = new Set(); P.path = []; run = null; P.save = false; if (step === 0) { step = 1; stepT = 0; } }
  else { snd.start2(); W.live = .07; run = { n: 0, p: 0, t: 0, last: 0 }; if (P.save) gag('save'); drawStreak(); director = touched.size ? 5.5 : 0; if (step === 2) { step = 3; stepT = 0; } }
}

/* ---------- input ---------- */
const keys = {}, K = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (e.code === 'Escape') $('list').hidden = true; if (!started || e.ctrlKey || e.metaKey || e.altKey) return; if (K[e.code]) { keys[K[e.code]] = 1; if (e.code.startsWith('Arrow')) e.preventDefault(); } if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); } if (!e.repeat) { const a = acts.find(a => 'Key' + a[0] === e.code); if (a && $('list').hidden) a[2](); } });
addEventListener('keyup', e => { if (K[e.code]) keys[K[e.code]] = 0; if (e.code === 'Space') e.preventDefault(); }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
const cv = $('c'), joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 }; let drag = null;
const turn = (dx, dy, s) => { P.yaw -= dx * s; P.pitch = clamp(P.pitch + dy * s, -.12, 1.1); P.looked = 1.5; };
cv.addEventListener('pointerdown', e => { if (!started) return; if (e.pointerType === 'touch' && e.clientX < innerWidth * .45 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; $('stick').hidden = false; $('stick').style.left = e.clientX + 'px'; $('stick').style.top = e.clientY + 'px'; } else { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.pointerType === 'mouse' && !document.pointerLockElement) try { const r = cv.requestPointerLock(); r && r.catch && r.catch(() => {}); } catch (_) {} } try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
addEventListener('pointermove', e => { if (document.pointerLockElement === cv) return turn(clamp(e.movementX, -90, 90), clamp(e.movementY, -90, 90), .0026); if (e.pointerId === joy.id) { const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, l = Math.hypot(dx, dy), m = Math.min(1, l / 50) / (l || 1); joy.x = dx * m; joy.y = dy * m; $('stick').firstElementChild.style.transform = `translate(${joy.x * 40}px,${joy.y * 40}px)`; } else if (drag && e.pointerId === drag.id) { turn(e.clientX - drag.x, e.clientY - drag.y, .0065); drag.x = e.clientX; drag.y = e.clientY; } });
const up = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('stick').hidden = true; $('stick').firstElementChild.style.transform = ''; } if (drag && drag.id === e.pointerId) drag = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
$('watch').onclick = toggle; $('bMute').onclick = e => { const on = snd.mute(); e.target.textContent = on ? 'Sound on' : 'Sound off'; e.target.setAttribute('aria-pressed', !on); }; $('bReset').onclick = () => { if (W.hyper) { W.since = 9; toggle(); director = 0; } populate(); feed('Everyone’s back where they started'); };
$('bList').onclick = () => { document.exitPointerLock && document.exitPointerLock(); $('gl').innerHTML = Object.entries(GAGS).map(([k, g]) => `<li class="${save.got[k] ? 'got' : ''}"><b>${g[0]}${save.got[k] ? ` · done ${save.got[k]}×` : ''}</b>${g[1]}</li>`).join(''); $('list').hidden = false; $('bClose').focus(); };
$('bClose').onclick = () => { $('list').hidden = true; $('bList').blur(); }; $('list').onclick = e => { if (e.target === $('list')) $('list').hidden = true; };
// clicked buttons must not keep focus, or Space would press them again
$('hud').addEventListener('click', e => { const b = e.target.closest('button'); b && b.blur(); });

/* ---------- frame ---------- */
const cp = V3(9, 5, 20), cl = V3(0, 2, 0); let fov = 50, shake = 0, tickT = 0;
function movePlayer(dt) {
  let mx = (keys.r || 0) - (keys.l || 0) + joy.x, mz = (keys.d || 0) - (keys.u || 0) + joy.y; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const mv = Math.min(1, l);
  if (mv > .1 && director && W.since > .9) director = 0; if (!started || !$('list').hidden) mx = mz = 0;
  const sp = (keys.run || joy.id !== null && mv > .97 ? 7.4 : 4.6) * (P.carry ? .8 : 1), c = Math.cos(P.yaw), s = Math.sin(P.yaw), wx = (mx * c + mz * s) * sp, wz = (-mx * s + mz * c) * sp, e = 1 - Math.exp(-dt * 12);
  P.vx = lerp(P.vx, wx, e); P.vz = lerp(P.vz, wz, e); const v = Math.hypot(P.vx, P.vz); P.x += P.vx * dt; P.z += P.vz * dt;
  if (v > .5) { const a = (Math.atan2(P.vx, P.vz) - P.h + Math.PI * 3) % TAU - Math.PI; P.h += a * Math.min(1, dt * 13); }
  if (touchy && mv > .2 && !(P.looked > 0) && mz < .5) P.yaw += -mx * dt * 1.3; P.looked -= dt;
  const out = (x, z, r) => { const d = Math.hypot(P.x - x, P.z - z); if (d < r) { const k = r / (d || .01); P.x = x + (P.x - x) * k; P.z = z + (P.z - z) * k; } };
  out(0, 0, .85); OBS.forEach(o => out(o.x, o.z, o.r + .25)); people.forEach(p => { if (!p.carried && p.state !== 'down' && p.y < 1) out(p.x, p.z, .48); });
  if (P.z < -20.3 && Math.abs(P.x) < 7) P.z = -20.3; const r = Math.hypot(P.x, P.z); if (r > 22) { P.x *= 22 / r; P.z *= 22 / r; }
  const gy = r < 2.95 ? .12 : r < 3.4 ? .56 : 0; P.y = lerp(P.y, gy, Math.min(1, dt * 14));
  const b = P.b; b.g.position.set(P.x, P.y, P.z); b.g.rotation.y = P.h; P.act -= dt; const clip = v > 2.4 ? 'run' : v > .25 ? 'walk' : 'idle';
  if (P.carry) { limb(b, 0, -2.95, -.15, -.12); limb(b, 1, -2.95, -.15, .12); } else if (P.hold) limb(b, 1, -.75, -.95, .1); else if (P.act > 0) limb(b, 1, -1.5, -.1, 0); if (W.since < .55) limb(b, 0, -.95, -1.45, .45);
  animate(b, dt, clip, clip === 'idle' ? 1 : Math.min(2.1, v / b.act[clip].sp), { hx: P.carry ? -.2 : 0, hold: [0, P.hold ? .75 : 0], f: 1 - Math.exp(-dt * 13) }); if (P.hold) upright(P.hold.m, anchor, b.g, 0);
  if (P.carry) { const t = P.carry; t.h = P.h; t.y = P.y + 2.0; t.x = P.x - Math.cos(P.h) * .95; t.z = P.z + Math.sin(P.h) * .95; }
  if (P.hold && P.hold.bird) P.hold.bird.pose('peck', 0, 0);
  if (W.hyper) { const p = P.path, e2 = p[p.length - 1]; if (!e2 || Math.hypot(e2.x - P.x, e2.z - P.z) > .35) p.push(V3(P.x, P.y + .95, P.z)); gt -= dt; if (gt < 0 && (v > 3 || W.since < .7)) { gt = .055; ghost(v > 6 ? .2 : .12, W.since < .7 ? .22 : 0); } }
  for (const g of ghosts) { g.a -= dt * .55; if (g.a <= 0) g.g.visible = false; else g.m.opacity = g.a * .6; }
}
function updCam(dt) {
  let d = 4.1, tx = P.x + Math.cos(P.yaw) * .35, ty = P.y + 1.5, tz = P.z - Math.sin(P.yaw) * .35, yaw = P.yaw, pit = P.pitch, e = 1 - Math.exp(-dt * 14);
  if (!started) { const a = W.t * .05 + .35; cp.set(Math.sin(a) * 9.8, 1.75, Math.cos(a) * 9.8); cl.set(0, 2.3, 0); cam.position.copy(cp); cam.lookAt(cl); cam.setViewOffset(innerWidth, innerHeight, 0, $('title').offsetHeight / 2, innerWidth, innerHeight); return; }
  if (director > 0) { // after time restarts, frame everything the player touched
    director -= dt; let n = 0, x = 0, z = 0; for (const o of touched) { const q = o.b ? o : !o.dead && !o.holder && o.m.position; if (q) { x += q.x; z += q.z; n++; } } if (n) { x /= n; z /= n; let r = 1.5; for (const o of touched) { const q = o.b ? o : !o.dead && !o.holder && o.m.position; if (q) r = Math.max(r, Math.hypot(q.x - x, q.z - z)); } r = Math.min(r, 9); tx = x; tz = z; ty = 1; d = clamp(r * 1.7 + 3.4, 4.4, 14); pit = Math.asin(Math.min(.3, 2.5 / d)); yaw = P.yaw + Math.sin((5.5 - director) * .3) * .25; } else director = 0; e = 1 - Math.exp(-dt * 4.5); }
  for (const b of blockers) b.visible = b.position.distanceTo(cp) > 2.9;
  const c = Math.cos(pit); tv.set(tx + Math.sin(yaw) * c * d, Math.max(.35, ty + Math.sin(pit) * d), tz + Math.cos(yaw) * c * d); const r = Math.hypot(tv.x, tv.z); if (r > 25) { tv.x *= 25 / r; tv.z *= 25 / r; } if (tv.z < -19.9 && Math.abs(tv.x) < 8) tv.z = -19.9;
  cp.lerp(tv, e); cl.lerp(tv2.set(tx, ty, tz), e); cam.position.copy(cp); const q = calm ? 0 : shake; if (q > 0) { cam.position.x += rnd(-q, q); cam.position.y += rnd(-q, q); } cam.lookAt(cl);
  let f = W.hyper ? 58 : 50; if (!calm && W.hyper && W.since < .28) f = 38; if (!calm && W.hyper && W.since >= .28 && W.since < .75) f = 84; if (!W.hyper && W.since < .35 && !calm) f = 72; if (cam.aspect < .8) f += 9; fov = lerp(fov, f, 1 - Math.exp(-dt * 9)); cam.fov = fov; cam.updateProjectionMatrix();
}
function hud(dt) {
  acts = started ? options() : []; const key = acts.map(a => a[0] + a[1]).join(); if (key !== actKey) { actKey = key; $('acts').replaceChildren(...acts.map((a, i) => { const b = document.createElement('button'), k = document.createElement('kbd'); k.textContent = a[0]; b.append(k, a[1]); b.onclick = () => { const q = acts[i]; q && q[2](); }; return b; })); }
  const t = started && director <= 0 ? target : null, tag = $('tag'); ringM.visible = !!t; arrow.visible = !!(t && t.b && !t.sit); tag.hidden = !t;
  if (t) { const q = t.b ? t : t.m.position; ringM.position.set(q.x, t.b ? .05 : q.y + .02, q.z); ringM.scale.setScalar(t.b ? 1 : .55); arrow.position.set(q.x, .06, q.z); arrow.rotation.y = t.b ? t.h : 0; tv.set(q.x, t.b ? t.y + 2.25 * t.b.k + t.stack.length * .2 : q.y + .6, q.z).project(cam); tag.textContent = t.b ? t.name : t.d.n[0].toUpperCase() + t.d.n.slice(1); tag.style.transform = `translate(${clamp((tv.x + 1) / 2 * innerWidth, 60, innerWidth - 60)}px,${clamp((1 - tv.y) / 2 * innerHeight, 70, innerHeight - 40)}px) translate(-50%,-50%)`; }
  stepT += dt; const say = [touchy ? 'Tap the watch to stop time' : 'Press Space to stop time', 'Only you can move. Walk up to someone and mess with them', stepT > 3 ? `Do as much as you like, then ${touchy ? 'tap the watch' : 'press Space'} to start time` : '', stepT > 6 && stepT < 12 ? 'Stop time again whenever you like. The Gags button has ideas' : ''][step]; if ($('hint').textContent !== say) $('hint').textContent = say;
  $('hs').setAttribute('transform', `rotate(${(Math.floor(W.t) + Math.min(1, W.t % 1 * 7)) * 6})`); $('hm').setAttribute('transform', `rotate(${W.t / 10 + 100})`);
}
function frame(dt) {
  W.since += dt; W.R = W.since < 4 ? Math.pow(W.since / 1.15, 1.9) * 42 : 999; wave.uR.value = W.R; wave.uEdge.value = W.since < 2 ? .9 : 0; wave.uP.value.set(P.x, P.y, P.z);
  if (!W.hyper) W.live = Math.min(1, W.since < .9 ? .07 + W.since * .25 : W.live + dt * .9); shake = W.since < .3 && W.hyper ? .05 : 0;
  const s = lerp(W.live, FREEZE, W.hyper ? clamp(W.since * 2.2, 0, 1) : clamp(1 - W.since * 4, 0, 1)), mood = wave.uMood; mood.value = lerp(mood.value, W.hyper ? 1 : 0, 1 - Math.exp(-dt * 3.5)); $('cold').style.opacity = mood.value * .25; $('flash').style.opacity = started && !calm ? Math.max(0, (.22 - W.since)) : 0;
  W.t += dt * s; W.bird += dt * s; snd.tick(dt, s); lens.uniforms.k.value = calm || !started ? 0 : Math.max(0, W.hyper ? Math.sin(clamp(W.since / .8, 0, 1) * Math.PI) : .7 - W.since * 1.6); lens.uniforms.v.value = lerp(.3, .6, mood.value); for (const f of spin) f(W.t); if (W.hyper && (tickT -= dt) < 0) { tickT = 2.2; snd.beat(); }
  movePlayer(dt); for (const p of people) updPerson(p, dt); for (const q of [...props]) updProp(q, dt); updDog(dt); updDrops(dt); pick();
  for (let i = bubs.length - 1; i >= 0; i--) { const b = bubs[i], p = b.p, k = dt * tsAt(p.x, p.z); b.a += k; b.l -= k; const y = p.state === 'down' ? 1 : 2.15 * (p.b ? p.b.k : 1) + p.stack.length * .3; b.s.position.set(p.x, p.y + y, p.z); b.s.scale.setScalar(Math.max(.001, Math.min(1, b.a * 9) * Math.min(1, b.l * 7) * .36)); if (b.l <= 0) { b.s.removeFromParent(); b.s.material.dispose(); bubs.splice(i, 1); } }
  if (streak) { const q = streak; q.t += dt; q.m.geometry.setDrawRange(0, Math.floor(q.n * Math.min(1, q.t / .45) / 3) * 3); q.m.material.opacity = Math.max(0, .75 - Math.max(0, q.t - .35)); if (q.t > 1.2) { S.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); streak = null; } }
  if (run) { run.t += dt; run.last += dt; if (run.last > 4.5 && run.t > 5 || run.t > 16) { if (run.n) { const best = run.p > save.best; if (best) { save.best = run.p; keep(); } feed(`${run.n} gag${run.n > 1 ? 's' : ''} in one tick<b>+${run.p.toLocaleString()}${best ? ', your best' : ''}</b>`, 'sum'); } run = null; } }
  updCam(dt); hud(dt);
}
$('ticks').innerHTML = [...Array(12)].map((_, i) => `<path d="M0-${i % 3 ? 43 : 40}V-46" stroke="#0c3346" stroke-width="${i % 3 ? 2 : 4}" transform="rotate(${i * 30})"/>`).join('');
$('keys').textContent = touchy ? 'Left thumb moves, right thumb looks, buttons do the rest.' : 'WASD or arrows to move, Shift to run, mouse to look (click to lock it), Space for the watch. Sound recommended.';
populate(); score(); for (let i = 0; i < 60; i++) frame(1 / 30);
go.disabled = false; go.textContent = 'Play';
go.onclick = () => { started = true; cam.clearViewOffset(); $('title').hidden = true; $('hud').hidden = false; snd.start(); cp.set(6, 5, 24); W.since = 9; go.blur(); };
let prev = performance.now(), paused = false; function loop(n) { requestAnimationFrame(loop); const dt = Math.min(.05, (n - prev) / 1000); prev = n; if (paused) return; frame(dt); render(); // step quality down if this machine can't keep up
  if (started && document.visibilityState === 'visible') { slow += n - lastN; if (++cnt === 80) { const ms = slow / cnt; if (ms > 26 && ms < 400) { if (tier > 0) tier--; else if (R.getPixelRatio() > .8) { R.setPixelRatio(R.getPixelRatio() * .8); size(); } else if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map.dispose(); sun.shadow.map = null; } } cnt = slow = 0; } } lastN = n; } let slow = 0, cnt = 0, lastN = performance.now(); requestAnimationFrame(loop);
window.game = { W, P, frame, toggle, gag, get people() { return people; }, get props() { return props; }, get acts() { return acts; }, get target() { return target; }, pause(v) { paused = v; }, draw() { render(); }, set tier(v) { tier = v; }, cam, S, save, get dog() { return dog; } };
