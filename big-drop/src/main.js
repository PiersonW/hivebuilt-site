import { Game, TOP, FT_M, look, mmPerUnit, sizeIndex, sizeName, sizeText, splashK, splashText } from './game.js?v=dd5ae36';
import { View } from './gl.js?v=dd5ae36'; import { Ground } from './ground.js?v=dd5ae36'; import { A } from './audio.js?v=dd5ae36'; import * as Scores from './scores.js?v=dd5ae36';
const $ = (id) => document.getElementById(id), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), mix = (a, b, k) => a + (b - a) * k;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const view = new View($('gl')), over = $('over'), ox = over.getContext('2d'), pcv = document.createElement('canvas'), pc = pcv.getContext('2d');
let W = 1, H = 1, px = 1, dpr = 1; // screen in short-side units; px: css pixels per unit
let mode = 'menu', G, T = 0, scroll = 0, flash = 0, bolt = .5, nextBolt = 3, wob = 0, wobV = 0, eat = [], pops = [], land = null, ground = null, lastSize = 0, look2 = [0, 0], blink = 2, paused = false, stick = { x: 0, y: 0 }, usePt = false; const tgt = { x: 0, y: 0 };

function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return; dpr = devicePixelRatio || 1; const oldW = W, oldH = H; px = Math.min(w, h); W = w / px; H = h / px; view.size(w, h, dpr); const k = Math.min(2, dpr); over.width = w * k; over.height = h * k; const pk = Math.min(view.fs.W / w, 2); pcv.width = Math.round(w * pk); pcv.height = Math.round(h * pk);
  if (G) { G.W = W; G.H = H; for (const d of [...G.drops, G.p]) { d.x *= W / oldW; d.y *= H / oldH; } if (ground && !land) ground = null; if (land) { land.zEnd = zoomFor(land.R); ground = newGround(); } }
}
const newGame = () => { G = new Game(W, H); land = ground = null; eat = []; pops = []; wob = wobV = 0; lastSize = sizeIndex(1); tgt.x = G.p.x; tgt.y = G.p.y; };

// ---- landing ----
const FLOOR = () => H * .2;
const zoomFor = (R) => Math.min(1, H * .7 / (splashK(G.r) * 2 * R), W * .5 / (R * 8));
function newGround() { const R = look(G.r), z = zoomFor(R), mm = mmPerUnit(G.r); return new Ground(mm * Math.min(H, 1.25) / z, mm * W / 2 / z, G.r); }
function touchdown() {
  const R = look(G.r), g = cl(Math.log10(G.r) / 3.2); ground ||= newGround(); const hs = splashK(G.r) * 2 * R, air = 1.15 + 1.35 * g, v = 4 * hs / air, grav = 2 * v / air, P = [];
  const add = (x, y, vx, vy, r, wait = 0) => P.push({ x, y, vx, vy, r, wait });
  // the crown: a ring of fingers, each a chain of blobs so the water stays joined up as it rises
  const F = Math.round(11 + 13 * g); for (let i = 0; i < F; i++) { const a = i / F * Math.PI * 2 + rnd(-.1, .1), out = Math.cos(a), tall = rnd(.68, 1); for (let s = 0; s < 13; s++) { const k = .16 + .84 * s / 12; add(out * R * .7, 0, out * v * .4 * k + rnd(-1, 1) * v * .015, v * tall * k * (.92 + .08 * Math.sin(a)), R * mix(.4, .17, s / 12) * rnd(.8, 1.2)); } }
  // loose spray
  for (let i = 0, n = 70 + 560 * g | 0; i < n; i++) { const a = rnd(-1, 1) * 1.15, s = v * rnd(.3, 1); add(rnd(-1, 1) * R * .5, 0, Math.sin(a) * s * .75, Math.cos(a) * s, R * rnd(.04, .15) * (Math.random() < .14 ? 1.9 : 1), rnd(0, .1)); }
  // the jet that shoots up the middle a moment later
  for (let i = 0; i < 26; i++) { const k = i / 25; add(rnd(-1, 1) * R * .05, 0, rnd(-1, 1) * v * .02, v * mix(.25, 1, k), R * mix(.36, .14, k) * (i === 25 ? 2.1 : 1), air * .42); }
  const mm = mmPerUnit(G.r), lens = []; if (g > .3) for (let i = 0, n = 3 + 16 * g | 0; i < n; i++) lens.push({ x: rnd(.03, W - .03), y: rnd(H * .3, H), r: rnd(.008, .012 + .03 * g), at: rnd(.35, .9), v: 0 });
  land = { R, g, P, grav, t: 0, y0: G.p.y - R * .5, zEnd: zoomFor(R), z: 1, reach: Math.min(W / 2 / zoomFor(R) * 1.15, R * (9 + 13 * g)), mm, lens, front: 0, air, done: false }; land.y0 = Math.min(land.y0, FLOOR() + .2);
  G.alt = 0; G.state = 'down'; mode = mode === 'play' ? 'land' : mode; if (mode === 'land') { A.splash(g); A.air(0, 0, false); try { navigator.vibrate?.(30 + 220 * g); } catch { /* no buzz */ } if (window.__pads) for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 200 + 700 * g, strongMagnitude: .3 + .7 * g, weakMagnitude: .5 }).catch?.(() => {}); $('pause').hidden = $('hud').hidden = true; $('say').classList.remove('on'); }
}
function stepLand(dt) {
  const L = land; L.t += dt; const e = 1 - Math.pow(1 - cl(L.t / 1.1), 3); L.z = mix(1, L.zEnd, e); L.front = L.reach * (1 - Math.exp(-L.t * 1.9));
  for (const b of L.P) { if (b.wait > 0) { b.wait -= dt; continue; } if (b.dead) continue; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= L.grav * dt; if (b.y < -b.r && b.vy < 0) b.dead = true; }
  for (const b of L.lens) if (L.t > b.at) { b.v += (b.r * 1.6 - b.v * .8) * dt; b.y -= b.v * dt * 6; }
  if (!L.done && L.t > L.air + .9) { L.done = true; if (mode === 'land') finish(); }
}
function drawLand(cx, gy) {
  const L = land, z = L.z, R = L.R, sq = cl(L.t / .22);
  if (sq < 1) view.put(cx, gy + R * z * (1 - sq) * .6, R * z * (1 + sq * 1.5), R * z * (1 - sq * .82), 0, 1);
  // the puddle left behind, and a wave running out each way
  const f = L.front * z, fade = Math.exp(-L.t * .9); view.put(cx, gy, Math.max(R * z, f * .92), R * z * mix(.34, .1, cl(L.t / 2.5)), 0, .5);
  const top = R * z * (1.15 * fade + .05) * cl(L.t * 7); for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { const k = i / 13, h = top * Math.pow(1 - k, 1.5) + R * z * .07; view.put(cx + s * Math.max(0, f - k * top * 5), gy + h * .1, top * .62 + h * .2, h, s * -.25 * (1 - k), .3); }
  for (const b of L.P) if (!(b.wait > 0) && !b.dead) { const sp = Math.hypot(b.vx, b.vy), st = 1 + Math.min(.5, sp * .16); view.put(cx + b.x * z, gy + b.y * z, b.r * z * st, b.r * z / Math.sqrt(st), Math.atan2(b.vy, b.vx), .35); }
  for (const b of L.lens) if (L.t > b.at) view.put(b.x, b.y, b.r, b.r * (1.05 + b.v * 3), 0, 0);
}

// ---- one frame ----
function autopilot() { const g = G; let best, bs = -1; for (const d of g.drops) { if (d.y < .1 || d.y > H - .1) continue; const s = d.r / (Math.hypot(d.x - g.p.x, d.y - g.p.y) + .1); if (s > bs) { bs = s; best = d; } } return best ? { ax: cl((best.x - g.p.x) * 5, -1, 1) * .7, ay: cl((best.y - g.p.y) * 5, -1, 1) * .7 } : {}; }
function input() {
  if (mode !== 'play') return autopilot(); if (G.alt < 400) return { tx: W / 2, ty: Math.max(G.p.y, H * .45) };
  if (stick.x || stick.y) { usePt = false; return { ax: stick.x, ay: stick.y }; } return usePt ? { tx: tgt.x, ty: tgt.y } : {};
}
function step(dt) {
  T += dt; const playing = mode === 'play', p = G.p;
  if (!land) {
    G.step(dt, input()); if (mode === 'menu' && G.alt < 1500) newGame();
    if (!usePt) { tgt.x = p.x; tgt.y = p.y; }
    for (const e of G.ev.splice(0)) { eat.push({ dx: e.d.x - p.x, dy: e.d.y - p.y, s: e.s, t: 0 }); wobV += (e.d.kind === 2 ? 5 : e.d.kind ? 2.6 : 1.1) * (Math.abs(e.d.y - p.y) > Math.abs(e.d.x - p.x) ? 1 : -1); if (playing) { A.drip(e.d.kind, e.chain, cl(Math.log10(G.r) / 3)); if (e.d.kind === 2) pops.push({ x: p.x, y: p.y + G.R, t: 0, s: '×' + (e.gain ** 3).toFixed(1) + ' water' }); } }
    const si = sizeIndex(G.r); if (si > lastSize) { lastSize = si; if (playing && si > 2) { say('Big as ' + sizeName(G.r) + '!'); A.level(); } }
    if (G.alt < 900 && !ground && mode !== 'menu') ground = newGround();
    if (mode !== 'menu' && p.y - G.R * .55 <= groundY()) touchdown();
  } else stepLand(dt);
  scroll += dt * (land ? .9 * Math.exp(-land.t * 9) : .95 + .35 * G.prog);
  wobV += (-wob * 190 - wobV * 8) * dt; wob = cl(wob + wobV * dt, -.28, .28);
  for (const e of eat) e.t += dt / .16; eat = eat.filter((e) => e.t < 1); for (const e of pops) e.t += dt; pops = pops.filter((e) => e.t < 1.1);
  flash *= Math.exp(-dt * 5); const a = G.alt / TOP; if (a > .4 && a < .84 && (nextBolt -= dt) < 0) { nextBolt = rnd(5, 10); bolt = rnd(.12, .88); flash = calm ? .25 : .85; if (playing) A.thunder(rnd(.4, 1)); }
  if (playing) A.air(Math.hypot(p.vx, p.vy) / 1.4, .4 + .6 * cl((.9 - a) * 4), true);
}
const groundY = () => FLOOR() - G.alt / 270;
function draw() {
  const p = G.p, R = G.R; let gx = W / 2, gy = groundY(), props = null;
  if (land) { gy = mix(land.y0, FLOOR(), 1 - Math.exp(-land.t * 6)); const sh = calm ? 0 : .035 * land.g * Math.exp(-land.t * 3.2); gx += Math.sin(land.t * 71) * sh; gy += Math.sin(land.t * 57 + 1) * sh; }
  if (ground && gy > -.6) { const k = pcv.width / W, z = land ? land.z : 1; ground.draw(pc, pcv.width, pcv.height, k * z / mmPerUnit(land ? G.r : G.show), gx * k, (H - gy) * k, land ? land.front * land.mm : 0, land ? land.t : -1, T); props = pcv; }
  if (land) drawLand(gx, gy); else {
    for (const d of G.drops) { const s = d.now ?? d.s; if (d.y < -.1 || d.y > H + .1) continue; const w = .05 * Math.sin(T * 7 + d.ph); view.put(d.x, d.y, s * (.97 + w), s * (1.07 - w)); }
    const sp = Math.hypot(p.vx, p.vy), st = 1 + Math.min(.2, sp * .13); view.put(p.x, p.y, R * st * (1 + wob * .4), R / st * (1 - wob * .4), Math.atan2(p.vy, p.vx), 1); if (Math.abs(wob) > .01) view.put(p.x, p.y, R * .8 * (1 + wob), R * .8 * (1 - wob), 0, 1);
    for (const e of eat) { const k = 1 - e.t; view.put(p.x + e.dx * k * k, p.y + e.dy * k * k, e.s * (.4 + .6 * k), e.s * (.4 + .6 * k), 0, e.t); }
  }
  view.draw({ alt: G.alt / TOP, t: T, scroll, flash, bolt, foam: land ? .35 + .65 * Math.exp(-land.t * .8) : 0, floor: land ? gy - .008 : -9 }, props);
  // the face and the little labels
  const k = over.width / W; ox.setTransform(1, 0, 0, 1, 0, 0); ox.clearRect(0, 0, over.width, over.height); if (!land) face(p.x * k, (H - p.y) * k, R * k);
  ox.textAlign = 'center'; for (const e of pops) { ox.globalAlpha = cl((1.1 - e.t) * 3); ox.font = `800 ${.042 * k}px ui-rounded,system-ui`; ox.fillStyle = '#ffe3a3'; ox.strokeStyle = '#14203a99'; ox.lineWidth = .008 * k; const y = (H - e.y - .03 - e.t * .08) * k; ox.strokeText(e.s, e.x * k, y); ox.fillText(e.s, e.x * k, y); } ox.globalAlpha = 1;
}
function face(x, y, R) {
  let n, nd = 9; for (const d of G.drops) { const q = Math.hypot(d.x - G.p.x, d.y - G.p.y) / (d.kind + 1); if (q < nd) { nd = q; n = d; } } const a = n ? Math.atan2(n.y - G.p.y, n.x - G.p.x) : -1.57; look2[0] += (Math.cos(a) - look2[0]) * .12; look2[1] += (Math.sin(a) - look2[1]) * .12;
  const [lx, ly] = look2, near = G.alt < 1400, e = R * (near ? .21 : .17), cx = x + lx * R * .13, cy = y - ly * R * .13 - R * .03; blink -= 1 / 60; if (blink < -.12) blink = rnd(1.5, 4.5); const open = blink < 0 ? .12 : 1;
  ox.fillStyle = '#10203a'; for (const s of [-1, 1]) { ox.beginPath(); ox.ellipse(cx + s * R * .3 + lx * R * .05, cy - ly * R * .05, e * .82, e * open, 0, 0, 7); ox.fill(); } ox.fillStyle = '#fff'; if (open === 1) for (const s of [-1, 1]) { ox.beginPath(); ox.arc(cx + s * R * .3 + lx * R * .05 - e * .22, cy - ly * R * .05 - e * .34, e * .3, 0, 7); ox.fill(); }
  ox.strokeStyle = ox.fillStyle = '#10203a'; ox.lineWidth = Math.max(1.2, R * .06); ox.lineCap = 'round'; ox.beginPath(); if (near || G.chain > 3) { ox.ellipse(cx, cy + R * .33, R * .11, R * (near ? .14 : .1), 0, 0, 7); ox.fill(); } else { ox.arc(cx, cy + R * .2, R * .16, .5, Math.PI - .5); ox.stroke(); }
}

// ---- words on screen ----
const say = (s) => { const e = $('say'); e.textContent = s; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); };
let hudT = 0; function hud(dt) { if ((hudT -= dt) > 0) return; hudT = .06; const f = Math.round(G.alt / 10) * 10, [u, m] = sizeText(G.r); $('ft').textContent = f.toLocaleString('en-US') + ' ft'; $('mt').textContent = Math.round(G.alt * FT_M).toLocaleString('en-US') + ' m up'; $('us').textContent = u + ' wide'; $('metric').textContent = m; $('gauge').firstElementChild.style.top = (1 - G.alt / TOP) * 100 + '%'; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const table = (a, me = -1) => a.length ? `<table aria-label="Biggest drops">${a.map((s, i) => `<tr class="${i === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(s.name)}</td><td>${sizeText(s.r)[0]}</td></tr>`).join('')}</table>` : '';
function menu() {
  mode = 'menu'; paused = false; newGame(); G.alt = TOP * .985; for (let i = 0; i < 260; i++) G.step(1 / 60, autopilot()); G.ev = []; $('held').hidden = $('end').hidden = $('hud').hidden = $('pause').hidden = true; const a = Scores.list();
  $('menu').innerHTML = `<h1>Big Drop</h1><p>You are a raindrop, 20,000 feet up. Touch other drops to grow. Hit the ground as big as you can.</p><button class="go">Fall</button><p class="how">Move with your finger, the mouse, arrow keys or a controller</p>${table(a.slice(0, 5))}`; $('menu').hidden = false; $('menu').querySelector('.go').onclick = play; A.air(0, 0, false);
}
function play() { A.start(); document.activeElement?.blur?.(); $('menu').hidden = $('end').hidden = $('held').hidden = true; $('hud').hidden = $('pause').hidden = false; paused = false; newGame(); usePt = false; mode = 'play'; nextBolt = 3; }
function finish() {
  mode = 'done'; const i = Scores.add(G.r, G.got), a = Scores.list(), [u, m] = sizeText(G.r), first = i === 0 && a.length > 1, best = a[0]; $('hud').hidden = true;
  $('end').innerHTML = `${first ? '<div class="best">New biggest drop!</div>' : ''}<h2>Big as ${sizeName(G.r)}</h2><div class="facts"><div><b>${u}</b>${m} wide</div><div><b>${splashText(G.r).split(' · ')[0]}</b>splash height</div><div><b>${G.got}</b>drops caught</div></div>${i >= 0 ? `<label>Name <input maxlength="12" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(Scores.lastName())}" placeholder="Drop"></label>` : `<p>Biggest so far: ${sizeText(best.r)[0]}, by ${esc(best.name)}</p>`}<div class="row"><button class="go">Fall again</button><button class="alt">Back to the start</button></div><div id="tb">${table(a.slice(0, 5), i)}</div>`;
  $('end').hidden = false; const n = $('end').querySelector('input'); if (n) { n.oninput = () => { Scores.rename(i, n.value); $('tb').innerHTML = table(Scores.list().slice(0, 5), i); }; n.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); }; } $('end').querySelector('.go').onclick = play; $('end').querySelector('.alt').onclick = menu;
}
function hold(on) { if (mode !== 'play' || paused === on) return; paused = on; $('held').hidden = !on; A.air(0, 0, false); if (on) $('resume').focus({ preventScroll: true }); }
$('resume').onclick = () => hold(false); $('quit').onclick = menu; $('pause').onclick = () => hold(true);
const sndIcon = () => { $('snd').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>${A.muted ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'}</svg>`; $('snd').setAttribute('aria-label', A.muted ? 'Turn sound on' : 'Turn sound off'); }; $('snd').onclick = () => { A.start(); A.mute(); sndIcon(); }; sndIcon();

// ---- steering ----
let finger = null;
addEventListener('pointerdown', (e) => { if (mode !== 'play' || paused || e.target.closest?.('button')) return; A.start(); if (e.pointerType !== 'mouse') { finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; tgt.x = G.p.x; tgt.y = G.p.y; usePt = true; } });
addEventListener('pointermove', (e) => { if (mode !== 'play' || paused) return; if (e.pointerType === 'mouse') { tgt.x = e.clientX / px; tgt.y = H - e.clientY / px; usePt = true; } else if (finger?.id === e.pointerId) { tgt.x = cl(tgt.x + (e.clientX - finger.x) / px * 1.35, 0, W); tgt.y = cl(tgt.y - (e.clientY - finger.y) / px * 1.35, 0, H); finger.x = e.clientX; finger.y = e.clientY; } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (finger?.id === e.pointerId) finger = null; });
const keys = new Set(), DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); } if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') hold(!paused); if ((e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); press(); } });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); hold(true); }); document.addEventListener('visibilitychange', () => document.hidden && hold(true));
const press = () => { if (paused) hold(false); else if (mode === 'menu' || mode === 'done') play(); };
let padWas = {}; function pads() { let x = 0, y = 0; for (const c of keys) { x += DIR[c][0]; y += DIR[c][1]; } let a = false, s = false; for (const g of navigator.getGamepads?.() || []) { if (!g?.connected) continue; window.__pads = true; const b = (i) => g.buttons[i]?.pressed; const gx = g.axes[0] || 0, gy = g.axes[1] || 0; if (Math.hypot(gx, gy) > .18) { x += gx; y -= gy; } if (b(14)) x--; if (b(15)) x++; if (b(12)) y++; if (b(13)) y--; a ||= b(0); s ||= b(9); } if (a && !padWas.a) press(); if (s && !padWas.s) mode === 'play' ? hold(!paused) : press(); padWas = { a, s }; stick = { x: cl(x, -1, 1), y: cl(y, -1, 1) }; }

let last = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, raw); pads(); if (paused) return; step(dt); draw(); if (mode === 'play') hud(dt);
  // if this device can't keep up, draw a little softer
  if (raw < .2) { seen++; slow += raw; if (seen === 70) { if (slow / seen > .0235 && view.q > .5) { view.q *= .78; resize(); } seen = slow = 0; } }
}
if (!view.ok) $('menu').innerHTML = '<h2>This browser can’t draw the rain</h2><p>Big Drop needs WebGL 2. Try the newest Safari, Chrome, Edge or Firefox.</p>';
else { addEventListener('resize', resize); resize(); menu(); requestAnimationFrame(frame); }
if (/[?&]dev/.test(location.search)) window.dev = { get G() { return G; }, get land() { return land; }, get mode() { return mode; }, view, play, menu, step, draw, hud, ground: () => ground, pause(v) { paused = v; }, set(alt, r) { G.alt = alt; if (r) { G.r = G.show = r; } }, run(s) { for (let i = 0; i < s * 60; i++) step(1 / 60); draw(); hud(1); } };
