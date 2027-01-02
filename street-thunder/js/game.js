// Ties it together: loop, cameras, input, HUD, menus and saved progress.
{
  const $ = id => document.getElementById(id), { clamp, lerp, smooth, wrap } = Track, { Buf, C, M: Mx, rod, cyl, V } = Mesh3, root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  const ORD = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'), money = n => '$' + Math.round(n).toLocaleString('en-US'), clock = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0'), mph = v => Math.round(v * 2.45);

  let screen = 'title';

  // ---------- saved progress ----------
  const KEY = 'street-thunder-v1', fresh = () => ({ v: 1, rev: 0, cash: 0, bike: 'alley', track: 'strip', ups: {}, paint: {}, best: {}, bolts: {}, sound: true, music: true });
  let save = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) save = Object.assign(fresh(), s); } catch (e) {}
  let cloud = null, cloudT = 0, cloudBusy = false, cloudDirty = false;
  const pushCloud = () => { if (!cloud) return; cloudDirty = true; clearTimeout(cloudT); cloudT = setTimeout(async () => { if (cloudBusy) return; cloudBusy = true; try { while (cloudDirty) { cloudDirty = false; await cloud.set({ json: JSON.stringify(save) }); } } catch (e) {} cloudBusy = false; }, 600); };
  const store = () => { save.rev++; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} pushCloud(); };
  (async () => { // the same garage on every device, when the viewer's account allows it
    try {
      if (!window.claude || !claude.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
      const doc = db.doc('data/users/' + id + '/save'), snap = await doc.get(); if (snap.metadata && snap.metadata.fromCache) return;
      if (snap.exists) { const s = JSON.parse(snap.data().json); if (s && s.v === 1 && s.rev > save.rev) { save = Object.assign(fresh(), s); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} Sound.set(save.sound, save.music); if (screen !== 'race') refresh(); } }
      cloud = doc; if (!snap.exists ? save.rev > 0 : JSON.parse(snap.data().json).rev < save.rev) pushCloud();
    } catch (e) {}
  })();
  const bikeOf = id => DATA.bikes.find(b => b.id === id), ups = id => save.ups[id] || {}, paintOf = b => save.paint[b.id] || b.c[0];
  const tierOpen = t => t <= 0 || DATA.tracks.filter(k => k.tier === t - 1).every(k => save.best[k.id] && save.best[k.id].place <= DATA.tiers[t - 1].need) && tierOpen(t - 1);
  const boltCount = () => Object.values(save.bolts).reduce((a, b) => a + b.length, 0), bikeOpen = b => b.bolts ? boltCount() >= b.bolts : tierOpen(b.tier);

  // ---------- renderer ----------
  let R; try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('load').innerHTML = '<p>This game needs WebGL, which this browser has turned off.</p>'; throw e; }
  R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.enabled = !touch;
  const DPRS = [2, 1.5, 1.15, .85, .65]; let dq = touch ? 1 : 0; const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .15, 2600), fx = FX(scene); cam.rotation.order = 'YXZ';
  let vw = 1, vh = 1; const size = () => {
    // in the garage the canvas covers only the open area beside the panel; while racing it fills the window
    const g = screen === 'garage', el = R.domElement.style, W = innerWidth || 1, H = innerHeight || 1; let L = 0, T0 = 0; vw = W; vh = H;
    if (g) { const q = $('garage').getBoundingClientRect(), k = $('garage').querySelector('.panel').getBoundingClientRect(), wide = k.left > 4; T0 = q.top; vw = wide ? k.left : W; vh = (wide ? q.bottom : k.top) - q.top; garage.cam.aspect = vw / vh; garage.cam.fov = 27 * Math.max(1, 1.15 / garage.cam.aspect); garage.cam.updateProjectionMatrix(); }
    el.left = L + 'px'; el.top = T0 + 'px'; el.width = vw + 'px'; el.height = vh + 'px'; el.visibility = screen === 'courses' ? 'hidden' : ''; R.setPixelRatio(Math.min(devicePixelRatio || 1, DPRS[dq])); R.setSize(vw, vh, false); cam.aspect = vw / vh; cam.updateProjectionMatrix();
  };

  // ---------- garage ----------
  const garage = (() => {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(34, 1, .1, 80), b = new Buf(), g = new Buf(); s.background = C('#1a1413');
    for (let x = -9; x < 9; x += 1.5) for (let z = -6; z < 9; z += 1.5) b.box(x + .75, -.05, z + .75, 1.47, .1, 1.47, (Math.round(x / 1.5) + Math.round(z / 1.5)) % 2 ? '#8b8884' : '#7d7a77');
    for (let y = 0; y < 13; y++) b.box(0, .25 + y * .5, -6, 11, .46, .12, y % 2 ? '#d43a20' : '#c9341c'); b.box(0, 3, -6.15, 30, 9, .1, '#3a2c29'); for (const x of [-5.7, 5.7]) b.box(x, 3.2, -5.9, .5, 6.6, .5, '#f4f1ea');
    for (const x of [-7.6, 7.6]) { for (let y = 0; y < 4; y++) { b.box(x, .6 + y * .95, -5.3, 2.4, .08, 1, '#9da2ab'); for (let i = 0; i < 4; i++) b.box(x - .8 + i * .52, .85 + y * .95, -5.3, .36, .42, .5, ['#19b5ff', '#f2b705', '#f4f1ea', '#e8321a', '#2b2b30'][(i * 3 + y * 2) % 5]); } for (const q of [-1.2, 1.2]) b.box(x + q, 1.9, -5.3, .08, 3.8, 1, '#5a5d64'); }
    for (const x of [-3.4, 3.4]) for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(.34, .14, 8, 18), Mx(x, .14 + i * .27, -4.9, 0, 1, 1, 1, Math.PI / 2), '#17171a');
    b.box(0, -.12, 1.5, 30, .1, 16, '#5d5a58'); b.add(cyl(48), Mx(0, .03, 0, 0, 1.9, .1, 1.9), '#2a2526'); g.add(new THREE.TorusGeometry(1.92, .03, 6, 64), Mx(0, .07, 0, 0, 1, 1, 1, Math.PI / 2), '#ff4a2a'); for (const x of [-3, 0, 3]) g.box(x, 5.4, -1, .22, .06, 4.5, '#fff6e6');
    const m = new THREE.Mesh(b.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .1 })); m.receiveShadow = true; s.add(m, new THREE.Mesh(g.geo(), new THREE.MeshBasicMaterial({ vertexColors: true })));
    const k = new THREE.SpotLight('#fff2e0', 2.6, 30, .62, .6, .6); k.position.set(3.5, 6.5, 5); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -.0005; const k2 = new THREE.PointLight('#ff7a4a', 1.1, 16, 1.2); k2.position.set(-4, 2.6, -3); const k3 = new THREE.PointLight('#8fd0ff', .9, 16, 1.2); k3.position.set(-4, 3, 4); s.add(k, k.target, k2, k3, new THREE.HemisphereLight('#ffe9da', '#5a3a30', .32));
    // studio strips for the paint to reflect
    const es = new THREE.Scene(), eb = new Buf(); es.background = new THREE.Color(.12, .1, .1); for (const [x, y, z, a, d, e2] of [[0, 6, 0, 2, .1, 8], [-7, 3, 0, .1, 3, 6], [7, 3, 2, .1, 2, 5], [0, 2, 8, 6, 1.4, .1]]) eb.box(x, y, z, a, d, e2, '#ffffff'); const em = new THREE.Mesh(eb.geo(), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) })); es.add(em); const pm = new THREE.PMREMGenerator(R); s.environment = pm.fromScene(es, .03).texture;
    return { scene: s, cam: c, turn: .7, drag: 0, model: null, key: '' };
  })();
  function showBike() { const b = bikeOf(save.bike), key = b.id + paintOf(b); if (garage.key === key) return; garage.key = key; if (garage.model) garage.scene.remove(garage.model.root); const m = Models.make(b.style, paintOf(b), b.c[1]); m.rider.visible = false; m.root.position.y = .08; garage.model = m; garage.scene.add(m.root); }

  // ---------- race objects ----------
  let world = null, T = null, worldId = null, race = null, models = [], paused = false, attract = false, camS = null, popT = 0, shake = 0, fovK = 0;
  const mapCache = {}, courseOf = d => mapCache[d.id] || (mapCache[d.id] = Track.build(d));
  const cars = {}; for (const k of Object.keys(Sim.CARS)) { const g = Models.carGeo(k), a = new THREE.InstancedMesh(g.body, Models.mats.gloss.clone(), 24), b = new THREE.InstancedMesh(g.light, Models.mats.glow, 24); a.material.envMapIntensity = .6; for (const o of [a, b]) { o.frustumCulled = false; o.count = 0; scene.add(o); } a.castShadow = true; a.setColorAt(0, new THREE.Color(1, 1, 1)); cars[k] = [a, b]; }
  const picks = {}; {
    const can = (c, c2, r) => { const b = new Buf(); b.add(cyl(14), Mx(0, 0, 0, 0, .34 * r, .9 * r, .34 * r), c); for (const y of [-.5, .5]) b.add(cyl(14), Mx(0, y * r, 0, 0, .38 * r, .12 * r, .38 * r), '#e9edf2'); b.add(cyl(10), Mx(0, .62 * r, 0, 0, .12 * r, .16 * r, .12 * r), '#e9edf2'); b.add(cyl(14), Mx(0, 0, 0, 0, .35 * r, .2 * r, .35 * r), c2); return b.geo(); };
    const sh = new THREE.Shape(); [[.15, .9], [-.42, -.08], [-.06, -.08], [-.2, -.9], [.44, .16], [.08, .16], [.4, .9]].forEach((p, i) => i ? sh.lineTo(...p) : sh.moveTo(...p)); const bg = new THREE.ExtrudeGeometry(sh, { depth: .22, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }); bg.translate(0, 0, -.11); const bb = new Buf(); bb.add(bg, Mx(0, 0, 0, 0, 1.15, 1.15, 1.15), '#ffcf1f');
    for (const [k, g] of [['blue', can('#0f8fe8', '#bfe9ff', 1.1)], ['red', can('#f02a1a', '#ffd9c8', 1.45)], ['bolt', bb.geo()]]) { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, metalness: .2, emissive: C(k === 'blue' ? '#0a5f9a' : k === 'red' ? '#8a1408' : '#a86a00') }), 64); m.frustumCulled = false; m.count = 0; scene.add(m); picks[k] = m; }
  }
  const beam = (() => { const g = new THREE.PlaneGeometry(7, 20); g.rotateX(-Math.PI / 2); g.translate(0, .06, -12); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: World.haloTex(), color: '#bcb08a', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 2; scene.add(m); return m; })();
  const flame = (() => { const g = new THREE.ConeGeometry(.1, .8, 10, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, .4); return { g, a: new THREE.MeshBasicMaterial({ color: '#2f9dff', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), b: new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) }; })();
  const shadowG = new THREE.PlaneGeometry(1.5, 2.6); shadowG.rotateX(-Math.PI / 2); const shadowM = new THREE.MeshBasicMaterial({ map: World.haloTex(), color: 0, transparent: true, opacity: .75, depthWrite: false });
  const RIVALS = [['sport', '#f2b705', '#1a1a1e'], ['hyper', '#e0115f', '#f4f1ea'], ['naked', '#0f8f83', '#f4f1ea'], ['cruiser', '#3a3a42', '#e8321a'], ['sport', '#1f5fbf', '#f4f1ea'], ['cafe', '#f4f1ea', '#1f5fbf'], ['naked', '#c4581e', '#1a1a1e'], ['sport', '#6b2fb3', '#f2b705'], ['cruiser', '#8a1f1a', '#f2c14b']];
  function addModel(style, a, b, suit) { const m = Models.make(style, a, b, { suit }); m.fl = m.ex.map(e => { const o = new THREE.Group(); o.add(new THREE.Mesh(flame.g, flame.a)); const c = new THREE.Mesh(flame.g, flame.b); c.scale.set(.5, .5, .5); o.add(c); o.position.set(e[0], e[1], -e[2]); o.visible = false; m.bike.add(o); return o; }); m.sh = new THREE.Mesh(shadowG, shadowM); m.sh.renderOrder = 1; scene.add(m.root, m.sh); m.wa = 0; return m; }
  function setWorld(def) { if (worldId === def.id) return; if (world) world.dispose(); T = courseOf(def); world = World.build(T, scene, touch ? 0 : 1); world.calm = calm; world.env(R); { const k = world.th.night ? 3.2 : 1; Models.mats.gloss.envMapIntensity = 1.1 * k; Models.mats.metal.envMapIntensity = 1.1 * k; Models.mats.matte.envMapIntensity = .6 * k; for (const q in cars) cars[q][0].material.envMapIntensity = .6 * k; } world.onThunder = () => screen === 'race' && !paused && setTimeout(() => Sound.fx('thunder'), 300); worldId = def.id; }
  function setRace(def, bot) {
    setWorld(def); for (const m of models) scene.remove(m.root, m.sh); fx.clear(); const b = bot ? bikeOf('sidewinder') : bikeOf(save.bike); race = new Sim.Race(T, b, bot ? { tank: 4, engine: 2 } : ups(b.id), { bolts: save.bolts[def.id] || [] }); attract = bot; if (bot) { race.state = 'race'; race.count = 0; race.riders.forEach((e, i) => { e.v = 45; e.s += 150 + i * 2; }); race.p.v = 50; race.cursor = race.p.s + 200; race.cars = []; }
    models = race.riders.map((e, i) => i ? addModel(...RIVALS[i - 1], ['#24252b', '#3a3d45', '#2b2430'][i % 3]) : addModel(b.style, bot ? b.c[0] : paintOf(b), b.c[1])); world.barricades.forEach(q => q.mesh.visible = true); camS = null; shake = 0; fovK = 0; prevNitro = -1;
  }

  // ---------- input ----------
  const keys = {}, tb = {}; let steerK = 0, padPrev = {};
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (screen === 'race') { if (/^(Arrow|Space|Shift|Key[WASDXEK])/.test(k)) e.preventDefault(); if ((k === 'KeyP' || k === 'Escape') && !e.repeat) pause(!paused); } if (k === 'KeyM' && !e.repeat) { save.sound = !save.sound; store(); syncSound(); } keys[k] = true; });
  addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (screen === 'race' && !paused && race && race.state === 'race') pause(true); }); document.addEventListener('visibilitychange', () => document.hidden && screen === 'race' && !paused && race.state === 'race' && pause(true));
  for (const el of document.querySelectorAll('#pad button')) { const k = el.dataset.k, set = v => e => { e.preventDefault(); tb[k] = v; el.classList.toggle('on', v); }; el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch (x) {} set(true)(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, set(false)); el.addEventListener('contextmenu', e => e.preventDefault()); }
  function input(dt) {
    let l = keys.ArrowLeft || keys.KeyA || tb.l, r = keys.ArrowRight || keys.KeyD || tb.r, st = (r ? 1 : 0) - (l ? 1 : 0), gas = keys.ArrowUp || keys.KeyW || touch ? 1 : 0, br = keys.ArrowDown || keys.KeyS || tb.b ? 1 : 0, bo = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight || tb.n), act = !!(keys.KeyX || keys.KeyE || keys.KeyK || tb.h);
    steerK += clamp(st - steerK, -dt * (st ? 6 : 9), dt * (st ? 6 : 9)); let steer = steerK;
    let p = null; try { p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(q => q && q.connected); } catch (e) {}
    if (p) { const ax = p.axes[0] || 0, B = i => p.buttons[i] ? p.buttons[i].value : 0; if (Math.abs(ax) > .12) steer = Math.sign(ax) * Math.pow(Math.abs(ax), 1.4); if (B(14)) steer = -1; if (B(15)) steer = 1; gas = Math.max(gas, B(7)); br = Math.max(br, B(6)); bo = bo || B(0) > .5 || B(5) > .5; act = act || B(2) > .5 || B(1) > .5; const s = B(9) > .5; if (s && !padPrev.s) pause(!paused); padPrev.s = s; }
    return { steer, gas, brake: br, boost: bo, act };
  }

  // ---------- drawing the race ----------
  const o1 = {}, o2 = {}, mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), eA = new THREE.Euler(0, 0, 0, 'YXZ'), vA = V(0, 0, 0), vB = V(0, 0, 0), ONE = V(1, 1, 1), cA = new THREE.Color(), focus = V(0, 0, 0), vel = V(0, 0, 0);
  const tint = Models.CARTINT.map(C); let time = 0, prevNitro = -1;
  const wpos = (e, out) => { e.path.pos(e.s, e.d, out); out.y = e.y; return out; };
  function drawRiders(dt) {
    race.riders.forEach((e, i) => {
      const m = models[i], o = wpos(e, o1), dist = Math.abs(race.prog(e) - race.prog(race.p)); m.root.visible = dist < 420; m.sh.visible = dist < 120 && !e.fell; if (!m.root.visible) return;
      m.root.position.set(o.x, o.y, o.z); const slide = (e.slide || 0) * Math.sign(e.lean) * .38; m.root.rotation.set(e.pitch, -(o.h + e.a * 1.15 + slide), 0, 'YXZ');
      const gy = Math.max(e.path.roadY(e.s), e.path.ground(e.s, e.d)); m.sh.position.set(o.x, gy + .05, o.z); m.sh.rotation.y = m.root.rotation.y; const hgt = clamp((o.y - gy) / 7, 0, .7); m.sh.scale.setScalar(1 + hgt);
      const w = e.crash > 0 ? 0 : e.boost * (.17 + .02 * Math.sin(time * 23 + i)) * (e.air > .1 ? .3 : 1) + (e.me && race.state === 'count' ? 0 : 0); m.lean.position.set(0, m.rearZ * Math.sin(w) - (e.squash || 0) * .08, m.rearZ * (1 - Math.cos(w))); m.lean.rotation.set(w, 0, -e.lean * (e.crash > 0 ? 0 : 1));
      if (e.crash > 0) { const t = e.spin * .5, el = Math.min(2, (m.ct = (m.ct || 0) + dt)); m.bike.rotation.set(-t * 1.3, t * .4, 1.25 * Math.min(1, el * 4)); m.bike.position.y = .25; m.rider.rotation.set(-t * 1.7, 0, -t * .3); m.rider.position.set(-.8 * Math.min(1, el), .1 + Math.max(0, 1.4 * Math.sin(Math.min(Math.PI, el * 2.6))), -3.4 * Math.min(1, el * 1.3)); if (Math.random() < dt * 30 && e.v > 5) fx.sparks(o.x, o.y + .2, o.z, 0, 1, 0, 2); }
      else if (m.ct) { m.ct = 0; m.bike.rotation.set(0, 0, 0); m.bike.position.set(0, 0, 0); m.rider.rotation.set(0, 0, 0); m.rider.position.set(0, 0, 0); }
      if (e.crash <= 0) { m.rider.rotation.z = -e.lean * .22; m.rider.position.x = e.lean * .08; }
      m.lean.visible = !(e.inv > 0 && (e.inv * 9 | 0) % 2); m.wa -= e.v * dt / .34; for (const q of m.wheels) q.rotation.x = m.wa; m.wheels[0].rotation.y = e.crash > 0 ? 0 : -e.a * .2;
      m.kick.visible = e.kick > 0; if (e.kick > 0) { m.kick.scale.x = (e.kickSide || 1) * (.5 + .5 * Math.sin(Math.min(1, (.4 - e.kick) * 5) * 1.57)); }
      const bo = e.boost > .1 && e.crash <= 0; for (const f of m.fl) { f.visible = bo; if (bo) f.scale.set(1 + Math.random() * .3, 1 + Math.random() * .3, e.boost * (.8 + Math.random() * .5)); }
      const d2 = dist < 90; if (bo && d2 && Math.random() < dt * 60) { const h = o.h + e.a, bx = -Math.sin(h), bz = Math.cos(h); fx.glow(o.x + bx * 1.3, o.y + .65, o.z + bz * 1.3, bx * 4 + Math.sin(h) * e.v * .6, .5, bz * 4 - Math.cos(h) * e.v * .6, .16, .55, i ? '#c8541a' : '#1f6fd8'); }
      if (world.th.wet && d2 && e.air < .05 && e.v > 20 && Math.random() < dt * 26) fx.smoke(o.x - Math.sin(o.h) * .9, o.y + .15, o.z + Math.cos(o.h) * .9, Math.sin(o.h) * e.v * .5, 1.2, -Math.cos(o.h) * e.v * .5, .32, .55, '#b9cbd6', .22);
      if (d2 && (e.slide || 0) > .4 && Math.random() < dt * 50) fx.smoke(o.x - Math.sin(o.h) * .8, o.y + .12, o.z + Math.cos(o.h) * .8, Math.sin(o.h) * e.v * .3, .9, -Math.cos(o.h) * e.v * .3, .6, .7, world.th.snow ? '#ffffff' : '#d9d4cc', .32);
      if (d2 && e.air < .05 && e.path.kind === 'dirt' && Math.random() < dt * 40) fx.smoke(o.x, o.y + .2, o.z, 0, 1.3, 0, .8, 1, world.th.snow ? '#ffffff' : '#d9a070', .4);
      if (i === 0) { beam.visible = !!world.th.night && e.crash <= 0; beam.position.set(o.x, gy + .03, o.z); beam.rotation.set(Math.atan(o.g || 0), m.root.rotation.y, 0, 'YXZ'); }
    });
  }
  function drawCars() {
    const n = {}; for (const k in cars) n[k] = 0; const M = T.main;
    for (const c of race.cars) { if (c.s < 0) continue; const [a, b] = cars[c.type], i = n[c.type]; if (i >= 24) continue; n[c.type]++; M.pos(c.s, c.d, o2); eA.set(c.dir > 0 ? Math.atan(o2.g) : -Math.atan(o2.g), -o2.h + (c.dir > 0 ? 0 : Math.PI) + c.rot, c.roll); qA.setFromEuler(eA); mA.compose(vA.set(o2.x, o2.y + (c.h2 || 0) + (c.roll ? Math.abs(Math.sin(c.roll)) * c.h * .5 : 0), o2.z), qA, ONE); a.setMatrixAt(i, mA); b.setMatrixAt(i, mA); a.setColorAt(i, c.type === 'bus' ? C('#e0a21a') : tint[c.tint * tint.length | 0]); }
    for (const k in cars) { const [a, b] = cars[k]; a.count = b.count = n[k]; a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; if (a.instanceColor) a.instanceColor.needsUpdate = true; }
  }
  function drawPicks() {
    const n = { blue: 0, red: 0, bolt: 0 }, here = race.prog(race.p);
    [T.main, ...T.cuts.map(c => c.path)].forEach((p, pi) => { for (const k of p.picks) { const s = p.cut ? p.cut.map(k.s) : k.s; if (s < here - 25 || s > here + 380 || race.taken.has(pi + ':' + k.id)) continue; p.pos(k.s, k.d, o2); eA.set(0, time * 2.4 + k.s, k.type === 'bolt' ? 0 : .3); const z = k.type === 'bolt' ? 1.1 : 1; mA.compose(vA.set(o2.x, o2.y + k.h + .15 + Math.sin(time * 3 + k.s) * .12, o2.z), qA.setFromEuler(eA), vB.set(z, z, z)); picks[k.type].setMatrixAt(n[k.type]++, mA); if (Math.random() < .12 && s < here + 160) fx.glow(o2.x, o2.y + k.h + .15, o2.z, 0, .6, 0, .35, k.type === 'blue' ? 2.2 : 3, k.type === 'blue' ? '#0f6fc8' : k.type === 'red' ? '#b82a14' : '#c98a10'); } });
    for (const k in picks) { picks[k].count = n[k]; picks[k].instanceMatrix.needsUpdate = true; }
  }
  function moveCam(dt) {
    const e = race.p, o = wpos(e, o1), v = e.v, portrait = vw < vh; focus.set(o.x, o.y, o.z); vel.set(Math.sin(o.h) * v, 0, -Math.cos(o.h) * v);
    const H = o.h + e.a * .5; if (!camS) camS = { h: H, y: o.y, r: 0, d: 5 }; camS.h += wrap(H - camS.h) * Math.min(1, dt * 7); const ty = e.fell ? camS.y : o.y; camS.y += (ty - camS.y) * Math.min(1, dt * (e.air > .1 ? 13 : 18)); camS.r += (-e.lean * .13 - camS.r) * Math.min(1, dt * 5); fovK += (clamp(v / 90, 0, 1) * .6 + e.boost * .55 - fovK) * Math.min(1, dt * 4);
    let dist = 4.5 + fovK * .5, hgt = 1.75 + (portrait ? .5 : 0), h = camS.h, look = 9, ly = 1.05;
    if (attract) { const q = time * .16; h += Math.sin(q) * .95; dist = 5.6 + Math.cos(q * 1.7) * 1.1; hgt = 1.1 + .7 * Math.sin(q * 1.3) + .4; look = 2.2; }
    else if (race.state === 'count') { const k = calm ? 1 : smooth(1 - clamp((race.count - .9) / 2.6, 0, 1)); h += (1 - k) * 2.5; dist = lerp(3.9, dist, k); hgt = lerp(.8, hgt, k); look = lerp(.2, 9, k); ly = lerp(.8, 1.05, k); }
    else if (race.state !== 'race') { const k = smooth(race.endT / 2.5); h += k * 2.5 + race.endT * .05 * k; dist = lerp(dist, 4.6, k); hgt = lerp(hgt, 1.2, k); look = lerp(9, 0, k); ly = .9; }
    const s = Math.sin(h), c = Math.cos(h); let cy = camS.y + hgt; if (!e.path.cut) { const under = T.main.ground(e.s - dist * Math.cos(h - o.h), e.d); if (under > camS.y - 20) cy = Math.max(cy, under + .7); }
    cam.position.set(o.x - s * dist, cy, o.z + c * dist); cam.up.set(0, 1, 0); cam.lookAt(o.x + s * look, camS.y + ly, o.z - c * look); shake *= Math.exp(-dt * 6); const sk = calm ? 0 : shake + e.boost * .035 + (v > 60 ? (v - 60) * .0004 : 0); cam.position.x += (Math.random() - .5) * sk; cam.position.y += (Math.random() - .5) * sk; if (!attract && race.state !== 'count') cam.rotateZ(camS.r);
    const fov = (portrait ? 76 : 60) + (calm ? 4 : fovK * 24); if (Math.abs(cam.fov - fov) > .05 || true) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  // streaks of air past the camera at speed
  const lines = (() => { const n = 46, g = new THREE.BufferGeometry(), a = new Float32Array(n * 6), L = []; g.setAttribute('position', new THREE.BufferAttribute(a, 3)); for (let i = 0; i < n; i++) L.push({ a: Math.random() * 6.28, r: 1.6 + Math.random() * 3, z: Math.random() * 30 }); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.frustumCulled = false; cam.add(m); scene.add(cam); return dt => { const b = race.p.boost, k = calm ? 0 : clamp((race.p.v - 55) / 160, 0, .12) + b * .2; m.material.opacity = k; if (!k) return; for (let i = 0; i < n; i++) { const q = L[i]; q.z -= race.p.v * dt * 1.2; if (q.z < 1) { q.z = 24 + Math.random() * 10; q.a = Math.random() * 6.28; q.r = 1.8 + Math.random() * 3.4; } const x = Math.cos(q.a) * q.r * 1.5, y = Math.sin(q.a) * q.r; a.set([x, y, -q.z, x, y, -q.z - 1.5 - b * 2.5], i * 6); } g.attributes.position.needsUpdate = true; }; })();

  // ---------- events ----------
  const pop = (txt, cls = '') => { const el = $('pop'); el.className = ''; el.textContent = txt; void el.offsetWidth; el.className = 'go ' + cls; };
  const feed = (label, n) => { const d = document.createElement('div'); d.textContent = label + (n ? '  +' + n : ''); $('feed').prepend(d); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 1900); };
  function events() {
    const e = race.p, o = wpos(e, {}), vx = Math.sin(o.h) * e.v, vz = -Math.cos(o.h) * e.v;
    for (const v of race.ev) {
      if (v.t === 'cut') { const q = world.barricades.find(b => b.cut === e.path.cut); if (q && q.mesh.visible) { q.mesh.visible = false; const p = q.mesh.position; fx.debris(p.x, p.y + .5, p.z, vx * .7, 2, vz * .7, 18, ['#f4f1ea', '#e8661a', '#6a4f3a'], .8); } }
      if (attract) continue; Sound.fx(v.t, v);
      if (v.t === 'beep') pop(v.n, 'count'); if (v.t === 'go') pop('Go', 'count hot'); if (v.t === 'check') pop('Checkpoint  +' + v.add + 's', 'blue'); if (v.t === 'style') feed(v.label, v.n); if (v.t === 'bolt' && v.isNew) pop('Hidden bolt  ' + v.n + ' of 3', 'gold'); if (v.t === 'low') pop(v.n, 'hot'); if (v.t === 'finish') pop(ORD(v.r) + ' place', v.r <= 3 ? 'gold' : ''); if (v.t === 'timeout') pop('Out of time', 'hot'); if (v.t === 'launch') pop('Launch', 'blue');
      if (v.t === 'boost') { shake = .16; for (let i = 0; i < 10; i++) fx.glow(o.x, o.y + .6, o.z, vx * .8 + (Math.random() - .5) * 8, Math.random() * 3, vz * .8 + (Math.random() - .5) * 8, .35, 1, '#2f8dff'); }
      if (v.t === 'crash') { shake = .7; fx.sparks(o.x, o.y + .6, o.z, vx * .4, 3, vz * .4, 40); fx.debris(o.x, o.y + .3, o.z, vx * .5, 3, vz * .5, 12, [paintOf(race.bike), '#2b2b30', '#b9bec6'], .28); pop(v.why === 'fall' ? 'Came up short' : 'Wiped out', 'hot'); }
      if (v.t === 'smash') { shake = .45; const q = T.main.pos(v.s, v.d, {}); fx.sparks(q.x, q.y + 1, q.z, vx * .7, 4, vz * .7, 30); fx.debris(q.x, q.y + .8, q.z, vx * .7, 4, vz * .7, 14, ['#d9dce0', '#2b2b30', '#9fd6ff'], .35); }
      if (v.t === 'knock') { shake = .3; fx.sparks(o.x, o.y + .8, o.z, vx, 3, vz, 18); } if (v.t === 'scrape') { const q = v.side * .5; fx.sparks(o.x + Math.cos(o.h) * q, o.y + .5, o.z + Math.sin(o.h) * q, vx * .7, 2, vz * .7, 7); shake = Math.max(shake, .12); } if (v.t === 'bump') shake = Math.max(shake, .14);
      if (v.t === 'land') { shake = Math.max(shake, Math.min(.5, v.v * .025)); for (let i = 0; i < 8; i++) fx.smoke(o.x, o.y + .1, o.z, vx * .5 + (Math.random() - .5) * 6, 1, vz * .5 + (Math.random() - .5) * 6, .5, .8, '#d9d4cc', .3); }
      if (v.t === 'can') for (let i = 0; i < 14; i++) fx.glow(o.x, o.y + 1, o.z, vx + (Math.random() - .5) * 9, (Math.random() - .3) * 8, vz + (Math.random() - .5) * 9, .4, .7, v.red ? '#ff5a3a' : '#3fa8ff');
      if (v.t === 'finish' || v.t === 'timeout') { $('hud').classList.add('over'); setTimeout(() => results(), v.t === 'finish' ? 2600 : 2000); }
    } race.ev.length = 0;
  }

  // ---------- HUD ----------
  const mapG = $('map').getContext('2d'); let mapK = null;
  const bounds = t => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const m = t.main; for (let i = 0; i < m.n; i++) { a = Math.min(a, m.x[i]); b = Math.max(b, m.x[i]); c = Math.min(c, m.z[i]); d = Math.max(d, m.z[i]); } return [a, b, c, d]; };
  function prepMap() { const S = 220, [a, b, c, d] = bounds(T), k = (S - 28) / Math.max(b - a, d - c); mapK = (x, z) => [14 + (x - a) * k + (S - 28 - (b - a) * k) / 2, 14 + (z - c) * k + (S - 28 - (d - c) * k) / 2]; }
  function drawMap() {
    const g = mapG, m = T.main; g.clearRect(0, 0, 220, 220); g.lineJoin = g.lineCap = 'round'; const path = () => { g.beginPath(); for (let i = T.start / 4 | 0; i < T.finish / 4; i += 6) g.lineTo(...mapK(m.x[i], m.z[i])); g.stroke(); }; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 11; path(); g.strokeStyle = '#fff'; g.lineWidth = 5; path();
    const f = m.at(T.finish, o2); let [x, y] = mapK(f.x, f.z); g.fillStyle = '#111'; g.fillRect(x - 7, y - 7, 14, 14); g.fillStyle = '#fff'; g.fillRect(x - 5, y - 5, 5, 5); g.fillRect(x, y, 5, 5);
    race.riders.slice().reverse().forEach(e => { e.path.pos(e.s, e.d, o2); [x, y] = mapK(o2.x, o2.z); g.beginPath(); g.arc(x, y, e.me ? 8 : 4.5, 0, 7); g.fillStyle = e.me ? '#e8321a' : '#19b5ff'; g.fill(); g.lineWidth = 2; g.strokeStyle = e.me ? '#fff' : '#06222e'; g.stroke(); });
  }
  let hudT = 0; const txt = (id, v) => { const el = $(id); if (el._v !== v) el.textContent = el._v = v; };
  function hud(dt) { const e = race.p; txt('rank', race.rank + ''); txt('rankS', ORD(race.rank).slice(-2)); txt('clock', Math.ceil(race.clock) + ''); $('clock').classList.toggle('low', race.clock < 8); txt('speed', mph(e.v) + ''); const n = e.nitro / e.cap; if (Math.abs(n - prevNitro) > .003) { $('fuel').style.transform = `scaleX(${n})`; prevNitro = n; } $('gauge').classList.toggle('burn', e.boost > .1); $('draft').hidden = !e.draft; txt('style', race.style.toLocaleString('en-US')); hudT -= dt; if (hudT < 0) { hudT = .1; drawMap(); } }

  // ---------- menus ----------
  const SVG = {}; const routeSvg = d => { if (SVG[d.id]) return SVG[d.id]; const t = courseOf(d), m = t.main, [a, b, c, e] = bounds(t), k = 84 / Math.max(b - a, e - c), X = x => (8 + (x - a) * k + (84 - (b - a) * k) / 2).toFixed(1), Y = z => (8 + (z - c) * k + (84 - (e - c) * k) / 2).toFixed(1); let p = ''; for (let i = 0; i < m.n; i += 8) p += (i ? 'L' : 'M') + X(m.x[i]) + ' ' + Y(m.z[i]); const cuts = t.cuts.map(q => { let s = ''; for (let i = 0; i < q.path.n; i += 6) s += (i ? 'L' : 'M') + X(q.path.x[i]) + ' ' + Y(q.path.z[i]); return s; }).join(''); return SVG[d.id] = `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="ct" d="${cuts}"/><path class="rt" d="${p}"/><circle cx="${X(m.x[17])}" cy="${Y(m.z[17])}" r="3.6"/></svg>`; };
  const BOLT = '<svg class="bolt" viewBox="0 0 12 20" aria-hidden="true"><path d="M7.5 0 0 11.5h4.6L2.6 20 12 7.6H7.2L11 0z"/></svg>', LOCK = '<svg class="lock" viewBox="0 0 20 24" aria-hidden="true"><path d="M4 10V7a6 6 0 0 1 12 0v3h2v13H2V10zm3 0h6V7a3 3 0 0 0-6 0z"/></svg>';
  function courses() {
    $('tiers').innerHTML = DATA.tiers.map(t => { const open = tierOpen(t.id), ks = DATA.tracks.filter(k => k.tier === t.id), ok = ks.filter(k => save.best[k.id] && save.best[k.id].place <= t.need).length; return `<section class="tier t${t.id}${open ? '' : ' shut'}"><header><h2>${t.name}</h2><p>${open ? t.rule : DATA.tiers[t.id - 1].rule}</p><b>${ok} of ${ks.length} cleared</b></header><div class="cards">${ks.map(k => { const th = THEMES[k.theme], r = save.best[k.id], bl = save.bolts[k.id] || []; return `<button class="card${save.track === k.id ? ' sel' : ''}" id="c-${k.id}" data-track="${k.id}" ${open ? '' : 'disabled'} aria-pressed="${save.track === k.id}" style="--a:${th.sky[0]};--b:${th.sky[1]};--c:${th.sky[2]}">${routeSvg(k)}<span class="nm">${k.name}</span><span class="pl">${k.place}</span><span class="ft">${open ? (r ? `<em class="p${r.place}">${ORD(r.place)}</em><i>${clock(r.time)}</i>` : '<i>Not raced yet</i>') : LOCK + '<i>Locked</i>'}<span class="bl" aria-label="${bl.length} of 3 bolts found">${[0, 1, 2].map(i => BOLT.replace('"bolt"', bl.includes(i) ? '"bolt on"' : '"bolt"')).join('')}</span></span></button>`; }).join('')}</div></section>`; }).join('');
  }
  const RNG = { top: [52, 88], acc: [11, 28], yaw: [.75, 1.45], tank: [70, 310], tough: [0, 7] }, LAB = { engine: ['top', 'Top speed', s => mph(s.top) + ' mph'], gears: ['acc', 'Acceleration', s => s.acc.toFixed(1)], tires: ['yaw', 'Handling', s => Math.round(s.yaw * 100) + ''], tank: ['tank', 'Boost tank', s => Math.round(s.tank) + ''], frame: ['tough', 'Frame', s => s.tough + ''] };
  function garageUI() {
    const b = bikeOf(save.bike), u = ups(b.id), s = DATA.stats(b, u), pc = (k, v) => clamp((v - RNG[k][0]) / (RNG[k][1] - RNG[k][0]) * 100, 3, 100);
    $('rack').innerHTML = DATA.bikes.map(q => { const o = bikeOpen(q); return `<button id="b-${q.id}" data-bike="${q.id}" class="${q.id === b.id ? 'sel' : ''}" ${o ? '' : 'disabled'} title="${o ? '' : q.bolts ? 'Find ' + q.bolts + ' hidden bolts' : 'Opens with the ' + DATA.tiers[q.tier].name + ' circuit'}" aria-pressed="${q.id === b.id}"><span class="sw" style="background:${save.paint[q.id] || q.c[0]}"></span>${o ? q.name : LOCK + q.name}</button>`; }).join('');
    $('bname').textContent = b.name; $('bblurb').textContent = b.blurb;
    $('ups').innerHTML = DATA.upgrades.map(g => { const lv = u[g.id] || 0, [k, lab, f] = LAB[g.id], nx = lv < 4 ? DATA.stats(b, Object.assign({}, u, { [g.id]: lv + 1 })) : s, cost = lv < 4 ? Math.round(g.costs[lv] * DATA.tierCost[b.tier] / 50) * 50 : 0; return `<div class="up"><div class="in"><b>${g.name}</b><span><em>${lab} </em>${f(s)}${lv < 4 ? ' → ' + f(nx) : ''}</span><div class="bar"><i class="nx" style="width:${pc(k, nx[k])}%"></i><i style="width:${pc(k, s[k])}%"></i></div></div><div class="lv" aria-label="Level ${lv} of 4">${[0, 1, 2, 3].map(i => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div><button id="u-${g.id}" data-up="${g.id}" data-cost="${cost}" ${lv >= 4 || cost > save.cash ? 'disabled' : ''}>${lv >= 4 ? 'Maxed' : money(cost)}</button></div>`; }).join('');
    $('paints').innerHTML = DATA.paints.concat(b.tier < 0 ? ['#ffcf33'] : []).map((c, i) => `<button id="p-${i}" data-paint="${c}" class="${paintOf(b) === c ? 'sel' : ''}" style="background:${c}" aria-label="Paint ${i + 1}"></button>`).join(''); showBike();
  }
  function bar() { $('cash').textContent = money(save.cash); $('bolts').innerHTML = BOLT.replace('"bolt"', '"bolt on"') + boltCount() + ' of ' + DATA.boltTotal; const t = DATA.tracks.find(k => k.id === save.track), b = bikeOf(save.bike); $('pick').innerHTML = `<b>${t.name}</b><span>on ${b.name}</span>`; }
  function refresh() { if (!bikeOpen(bikeOf(save.bike))) save.bike = 'alley'; if (!tierOpen((DATA.tracks.find(k => k.id === save.track) || {}).tier)) save.track = 'strip'; courses(); garageUI(); bar(); syncSound(); }
  const syncSound = () => { Sound.set(save.sound, save.music); for (const q of document.querySelectorAll('[data-do=sound]')) { q.setAttribute('aria-pressed', save.sound); q.textContent = save.sound ? 'Sound on' : 'Sound off'; } for (const q of document.querySelectorAll('[data-do=music]')) { q.setAttribute('aria-pressed', save.music); q.textContent = save.music ? 'Music on' : 'Music off'; } };
  function go(s) { screen = s; document.body.dataset.screen = s; for (const id of ['title', 'courses', 'garage']) $(id).hidden = id !== s; $('top').hidden = $('foot').hidden = !(s === 'courses' || s === 'garage'); $('hud').hidden = s !== 'race'; $('pad').hidden = !(s === 'race' && touch); $('results').hidden = $('pause').hidden = true; for (const q of document.querySelectorAll('#top [data-go]')) q.setAttribute('aria-current', q.dataset.go === s ? 'page' : 'false'); if (s !== 'race') { Sound.engine(0, 1, 0, 0, 0, 0, false); Sound.stopMusic(); refresh(); } size(); if (s === 'title' && (!race || !attract)) setRace(DATA.tracks[0], true); }
  const busy = (label, f) => { $('load').hidden = false; $('load').querySelector('p').textContent = label; requestAnimationFrame(() => setTimeout(() => { f(); R.compile(scene, cam); last = performance.now(); $('load').hidden = true; }, 30)); };
  function startRace() { const d = DATA.tracks.find(k => k.id === save.track); store(); Sound.start(); busy('Loading ' + d.name, () => { go('race'); paused = false; setRace(d, false); prepMap(); $('hud').classList.remove('over'); $('feed').innerHTML = ''; $('pop').className = ''; $('hint').hidden = Object.keys(save.best).length > 1; Sound.play(d.tier); if (document.activeElement) document.activeElement.blur(); steerK = 0; for (const k in tb) tb[k] = false; }); }
  function pause(p) { if (screen !== 'race' || !race || race.state === 'done' || race.state === 'timeout') return; paused = p; $('pause').hidden = !p; Sound.hush(p); if (p) $('resume').focus(); last = performance.now(); }
  function results() {
    if (screen !== 'race' || !race || attract || !$('results').hidden || (race.state !== 'done' && race.state !== 'timeout')) return; const r = race.result(), d = race.def, before = DATA.tiers.map(t => tierOpen(t.id)), gold0 = boltCount(), old = save.best[d.id], need = DATA.tiers[d.tier].need; let bonus = 0;
    if (r.won) { const had = old ? old.place : 99; if (r.place <= need && had > need) bonus = Math.round(DATA.tiers[d.tier].purse * .5); save.best[d.id] = { place: Math.min(had, r.place), time: old ? Math.min(old.time, r.time) : r.time }; } const bolts = r.newBolts.length * 400 * (1 + d.tier * .5); if (r.newBolts.length) save.bolts[d.id] = [...new Set([...(save.bolts[d.id] || []), ...r.newBolts])];
    const tot = r.purse + r.style + bonus + bolts; save.cash += tot; const opened = DATA.tiers.find(t => !before[t.id] && tierOpen(t.id)), gold = gold0 < 20 && boltCount() >= 20, champ = d.tier === 3 && r.won && r.place === 1;
    if (opened) { const nb = DATA.bikes.find(b => b.tier === opened.id); save.track = DATA.tracks.find(k => k.tier === opened.id).id; if (nb) save.bike = nb.id; } store();
    const rec = r.won && old && r.time < old.time, L = [[r.won ? 'Purse' : 'Show-up money', money(r.purse)], ['Style, ' + race.style.toLocaleString('en-US') + ' pts', money(r.style)]]; if (bonus) L.push(['Course cleared', money(bonus)]); if (bolts) L.push([r.newBolts.length + (r.newBolts.length > 1 ? ' hidden bolts' : ' hidden bolt'), money(bolts)]); L.push(['Total', money(tot)]);
    $('rplace').textContent = r.won ? ORD(r.place) : 'Out of time'; $('rtrack').textContent = d.name + (r.won ? ', ' + clock(r.time) + (rec ? ', new best' : '') : ''); $('rlines').innerHTML = L.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    const t = r.tally; $('rstats').innerHTML = [[mph(r.maxV), 'mph top speed'], [t.near, 'near misses'], [t.smash, 'cars smashed'], [t.knock, 'riders dropped'], [r.bestAir.toFixed(1) + 's', 'best air'], [t.cuts + ' of ' + T.cuts.length, 'shortcuts']].map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('');
    $('rnews').textContent = champ && !(old && old.place === 1) ? 'You won Thunder Road. Every course on the map is yours.' : opened ? opened.name + ' circuit open. New bikes are in your garage.' : gold ? '20 bolts found. Goldbolt is in your garage.' : r.won && r.place > need ? 'You need ' + ORD(need) + (need > 1 ? ' or better' : '') + ' to clear this course.' : !r.won ? 'Save boost for the last stretch before each checkpoint.' : ''; $('rnews').hidden = !$('rnews').textContent; $('results').classList.toggle('win', r.won && r.place <= need); $('results').hidden = false; $('pad').hidden = true; $('rnext').textContent = opened ? 'See new bikes' : 'Courses'; $('rnext').dataset.go = opened ? 'garage' : 'courses'; $('rnext').focus();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; Sound.start(); const d = b.dataset; if (d.k) return;
    if (d.up) { const c = +d.cost; if (save.cash >= c) { save.cash -= c; const u = save.ups[save.bike] = Object.assign({}, ups(save.bike)); u[d.up] = (u[d.up] || 0) + 1; store(); Sound.fx('buy'); garageUI(); bar(); const n = $('u-' + d.up); if (n && !n.disabled) n.focus({ preventScroll: true }); } return; }
    Sound.fx('ui');
    if (d.track) { save.track = d.track; store(); for (const q of document.querySelectorAll('.card')) { const s = q.dataset.track === d.track; q.classList.toggle('sel', s); q.setAttribute('aria-pressed', s); } bar(); }
    else if (d.bike) { save.bike = d.bike; store(); garageUI(); bar(); $('b-' + d.bike).focus({ preventScroll: true }); } else if (d.paint) { save.paint[save.bike] = d.paint; store(); garageUI(); }
    else if (d.go) { if (paused) { paused = false; Sound.hush(false); } go(d.go); } else if (d.do === 'race') startRace(); else if (d.do === 'resume') pause(false); else if (d.do === 'pause') pause(true); else if (d.do === 'sound') { save.sound = !save.sound; store(); syncSound(); } else if (d.do === 'music') { save.music = !save.music; store(); syncSound(); }
  });
  { let dn = null; $('garage').addEventListener('pointerdown', e => { if (!e.target.closest('.panel')) dn = e.clientX; }); addEventListener('pointermove', e => { if (dn !== null) { garage.turn += (e.clientX - dn) * .008; garage.drag = 2; dn = e.clientX; } }); addEventListener('pointerup', () => dn = null); }

  // ---------- loop ----------
  let last = performance.now(), slow = 0, fast = 0, avg = 16;
  function tick(dt) {
    time += dt;
    if (screen === 'courses') return null; if (screen === 'garage') { if (garage.drag > 0) garage.drag -= dt; else if (!calm) garage.turn += dt * .35; if (garage.model) garage.model.root.rotation.y = garage.turn; garage.cam.position.set(0, 1.6, 6.6); garage.cam.lookAt(0, .62, 0); return [garage.scene, garage.cam]; }
    if (!race) return null; if (!paused) {
      const n = Math.max(1, Math.ceil(dt * 60 - .01)); let inp = null; for (let i = 0; i < n; i++) { inp = attract ? Sim.bot(race, .8) : input(dt / n); race.step(dt / n, inp); } if (attract && race.state !== 'race') { setRace(DATA.tracks[0], true); }
      const e = race.p; if (!attract) { Sound.engine(race.state === 'count' ? (inp.gas ? 18 + Math.sin(time * 9) * 3 : 3) : e.v, race.st.top, inp.gas, e.boost, e.slide || 0, e.air > .15, e.crash <= 0); if (race.t > 9) $('hint').hidden = true; }
      events(); drawRiders(dt); drawCars(); drawPicks(); moveCam(dt); lines(dt); world.update(dt, cam, focus, vel); fx.update(dt, R.getPixelRatio() * vh / (2 * Math.tan(cam.fov * Math.PI / 360))); if (!attract) hud(dt);
    } return [scene, cam];
  }
  function frame(t) {
    requestAnimationFrame(frame); if (window.__hold) return; const ms = t - last; last = t; const dt = clamp(ms / 1000, .001, .05); const q = tick(dt); if (q) R.render(q[0], q[1]);
    // drop resolution, then shadows, when the device can't keep up
    if (ms < 200 && screen === 'race' && !paused) { avg += (ms - avg) * .05; if (avg > 24) { slow += ms; if (slow > 1400) { slow = 0; avg = 16; if (dq < DPRS.length - 1) { dq++; size(); } else if (R.shadowMap.enabled && world) { R.shadowMap.enabled = false; world.sun.castShadow = false; scene.traverse(o => o.material && [].concat(o.material).forEach(m => m.needsUpdate = true)); } } } else slow = 0; }
  }
  addEventListener('resize', size);
  window.ST = { save: () => save, race: () => race, tick, render: () => { const q = tick(.0001); if (q) R.render(q[0], q[1]); }, go, startRace, R, refresh, setSave: s => { Object.assign(save, s); refresh(); }, results, keys };
  const boot = st => { const f = (document.fonts && document.fonts.load) ? Promise.race([Promise.all(['italic 800 40px "Barlow Condensed"', '600 16px "Barlow"'].map(q => document.fonts.load(q))), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve(); f.catch(() => {}).then(() => { size(); go('title'); size(); if (st && (st.s === 'courses' || st.s === 'garage')) go(st.s); $('load').hidden = true; last = performance.now(); requestAnimationFrame(frame); }); };
  const hot = window.claude && claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ s: screen === 'race' ? 'courses' : screen })); if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
}
