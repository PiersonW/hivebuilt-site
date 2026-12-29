// Diving with friends: a room with a 4 letter code, up to 6 divers in the same ocean, each on their own device.
// What travels: where everyone is (8 times a second), the wave clock and time of day, races, and the bigger animals.
// Each animal is run by the device of the diver nearest to it and followed by the others, so you all see the same whale
// and a shark goes for whoever is closest. Coins, chests, small fish and health stay with each player.
import * as THREE from 'three';
import { Net, newCode, MAX } from './net.js?v=8a46a8f'; import { Diver, SUITS, PAINTS } from './diver.js?v=8a46a8f'; import { Wake } from './craft.js?v=8a46a8f'; import { tag, nth } from './rivals.js?v=8a46a8f'; import { G, waveAt } from './ocean.js?v=8a46a8f'; import { hAt, floorTop, PLACES } from './world.js?v=8a46a8f'; import { clock } from './race.js?v=8a46a8f'; import { S, save } from './save.js?v=8a46a8f'; import { clamp, damp, lerp, wrap } from './util.js?v=8a46a8f';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), $ = (q) => document.querySelector(q), now = () => performance.now() / 1000;
const num = (v, a, b) => (Number.isFinite(+v) ? clamp(+v, a, b) : clamp(0, a, b)), nice = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 12), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const COL = [0xffd24a, 0xff7ab8, 0x6ee07a, 0xff8a4a, 0xb890ff, 0x4ad8ff];
const NAMES = ['Bubbles', 'Splash', 'Pebble', 'Finley', 'Coral', 'Marlin', 'Skipper', 'Ripple', 'Sandy', 'Scout'], MODES = ['swim', 'walk', 'ride', 'out'], LOCAL = ['moray', 'octopus', 'sting', 'angler'];
const LAG = .2, CALL = 12, LEAD = 4.4, WAIT = 90, PRIZE = 60;   // seconds: how far behind friends are drawn, to say yes to a race, from "go" to GO!, to finish after the winner; coins for winning
export class Pals {
  constructor(g) {
    this.g = g; this.net = null; this.in = false; this.code = ''; this.err = ''; this.busy = ''; this.f = new Map(); this.R = null; this.board = null; this.sent = 0; this.key = ''; this.lag = 0; this.ownT = 0; this.anT = 0; this.listT = 0; this.hourAt = 0; if (!S.name) { S.name = NAMES[Math.floor(Math.random() * NAMES.length)]; save(); }
    g.an.list.forEach((o, i) => { o.id = i; }); g.an.far = (o, dt, t) => this.follow(o, dt, t);
    $('#panel').addEventListener('input', (e) => { const k = e.target.dataset.k; if (k === 'name') { S.name = nice(e.target.value) || S.name; save(); this.net?.set({ name: S.name }); } else if (k === 'code') { this.typed = e.target.value = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z]/g, '').slice(0, 4); } });
    $('#panel').addEventListener('keydown', (e) => { if (e.target.dataset.k === 'code' && e.code === 'Enter') { e.preventDefault(); this.act('@join'); } });
  }
  get id() { return this.net?.id; } get others() { return this.in ? this.net.people.filter((p) => p.id !== this.id) : []; }
  get live() { return this.f.size > 0; }                                        // somebody else is in the room
  get diving() { const t = now(); return [...this.f.values()].filter((f) => t - f.at < 6); }   // and in the water
  get playing() { const g = this.g; return g.state === 'play' || g.state === 'menu' && g.from === 'play'; }
  me() { return { name: S.name, suit: S.suit, paint: S.paint, lady: S.lady ? 1 : 0 }; }
  // ---------- coming and going ----------
  async open(code, make) {
    await this.leave(); const n = this.net = new Net(); this.code = code; this.err = ''; this.busy = make ? 'Opening a room…' : `Looking for room ${code}…`; this.draw(); n.on = (e, m) => { if (this.net === n && this.in) this.heard(e, m); }; n.onPeople = () => { if (this.net === n && this.in) this.seen(); };
    try {
      await n.join(code, { ...this.me(), c: -1 }); const rest = () => n.people.filter((p) => p.id !== n.id);
      if (!make) { for (let i = 0; i < 60 && !rest().length; i++) await new Promise((k) => setTimeout(k, 100)); if (this.net !== n) return; if (!rest().length) throw new Error('empty'); if (rest().length >= MAX) throw new Error('full'); }
      if (this.net !== n) return; const used = rest().map((p) => p.c); this.c = Math.max(0, COL.findIndex((_, i) => !used.includes(i))); n.set({ c: this.c }); this.in = true; this.busy = ''; this.first = true; this.seen(); this.first = false;
    } catch (e) { if (this.net !== n) return; await this.leave(); this.err = e.message === 'empty' ? `Nobody is in room ${code}. Check the letters.` : e.message === 'full' ? `That room is full. It holds ${MAX} divers.` : 'Can’t reach the game server. Check your internet and try again.'; }
    this.draw();
  }
  async leave() { const n = this.net; this.net = null; this.in = false; this.busy = ''; this.R = null; for (const f of this.f.values()) this.drop(f); this.f.clear(); for (const o of this.g.an.list) o.fr = o.net = null; $('#pals').innerHTML = ''; await n?.leave(); }
  seen() {   // someone came, left, or changed clothes
    const l = this.others.slice(0, MAX - 1), g = this.g; for (const [id, f] of this.f) if (!l.some((p) => p.id === id)) { g.hud.toast(`${f.name} swam home.`); this.drop(f); this.f.delete(id); }
    for (const p of l) { let f = this.f.get(p.id); const name = nice(p.name) || 'Diver', suit = num(p.suit, 0, SUITS.length - 1) | 0, paint = num(p.paint, 0, PAINTS.length - 1) | 0, lady = !!p.lady, c = COL[num(p.c, 0, 5) | 0];
      if (!f) { f = { id: p.id, buf: [], off: 1e9, at: -9, pos: V(), vel: V(), mode: 'out', yaw: 0, hist: [] }; this.f.set(p.id, f); if (!this.first) g.hud.toast(`${name} joined the room!`, 'good'); }
      if (f.name !== name || f.col !== c) { f.name = name; f.col = c; if (f.tag) { this.untag(f); } } if (f.d && (f.suit !== suit || f.lady !== lady)) { f.d.lady = lady; f.d.dress(suit); } if (f.d && f.paint !== paint) f.d.repaint(paint); Object.assign(f, { suit, paint, lady }); }
    this.draw();
  }
  untag(f) { if (!f.tag) return; f.tag.material.map.dispose(); f.tag.material.dispose(); f.tag.removeFromParent(); f.tag = null; }
  drop(f) { this.untag(f); if (f.d) { f.d.root.removeFromParent(); f.d.root.traverse((o) => o.geometry?.dispose()); f.d.m.dispose(); f.d.gm.dispose(); } for (const c of f.crafts || []) c?.m.removeFromParent(); if (f.wake) { f.wake.m.removeFromParent(); f.wake.g.dispose(); } }
  build(f) { f.d = new Diver(this.g.scene, { suit: f.suit, paint: f.paint, lady: f.lady }); f.crafts = []; f.wake = new Wake(this.g.scene); }
  craft(f, i) { return f.crafts[i] ||= (() => { const s = this.g.fleet.l[i], m = s.m.clone(); this.g.scene.add(m); return { k: s.k, K: s.K, m, pos: f.pos, yaw: 0, sp: 0 }; })(); }
  // ---------- messages ----------
  send(e, m) { this.net?.send(e, m); }
  heard(e, m) {
    const f = this.f.get(m.from), g = this.g; if (!f) return;
    if (e === 's') this.state(f, m);
    else if (e === 'hour') { this.hourAt = now(); const h = num(m.h, 0, 24); if (g.state === 'play') g.fade(() => g.hourSet(h)); else g.hourSet(h); }
    else if (e === 'sc') { const o = g.an.list[m.i]; if (o && !o.fr) g.an.scare(o); }
    else if (e === 'race') { const r = g.races.list.find((q) => q.id === m.id); if (!r || !this.playing) return; if (this.R?.list?.find((o) => o.me)?.out) this.close(); if (this.R) return; this.R = { n: String(m.n), r, by: f.id, ends: now() + CALL, phase: 'call', yes: new Set() }; if (!g.races.on) { g.hud.toast(`${f.name} wants to race: ${r.name}!`, 'good'); g.au.beep(); } }
    else if (e === 'in') { const R = this.R; if (R?.phase === 'call' && R.n === m.n && R.by === this.id) { if (!R.yes.has(f.id)) { R.yes.add(f.id); g.hud.pop(`${f.name} is in!`); g.au.pop(); } } }
    else if (e === 'go') { const R = this.R; if (!R || R.n !== m.n || R.phase !== 'call' || f.id !== R.by) return; if (R.joined && Array.isArray(m.who) && m.who.includes(this.id)) this.run(m.who); else this.R = null; }
  }
  state(f, m) {
    const g = this.g, t = now(), p = Array.isArray(m.p) ? m.p : []; if (p.length < 16) return; f.off = Math.min(f.off + .002, t - num(m.t, 0, 1e9)); f.at = t;
    const q = { t: num(m.t, 0, 1e9), m: num(p[0], 0, 3) | 0, x: num(p[1], -999, 999), y: num(p[2], -130, 60), z: num(p[3], -999, 999), yaw: num(p[4], -9, 9), pitch: num(p[5], -4, 4), roll: num(p[6], -9, 9), vx: num(p[7], -60, 60), vy: num(p[8], -60, 60), vz: num(p[9], -60, 60), thr: num(p[10], 0, 1), fl: num(p[11], 0, 15) | 0, k: num(p[12], 0, 2) | 0, tr: num(p[13], -4, 4), ly: num(p[14], -9, 9), lp: num(p[15], -4, 4) }, b = f.buf, l = b.at(-1);
    if (l && q.t <= l.t) return; if (l && q.t - l.t > .4 && Math.hypot(l.vx, l.vy, l.vz) < .5) b.push({ ...l, t: q.t - .125 }); b.push(q); while (b.length > 20) b.shift(); if (!f.on) { f.pos.set(q.x, q.y, q.z); f.vel.set(q.vx, q.vy, q.vz); f.mode = MODES[q.m]; }
    // the wave clock only ever moves forward: everybody catches up with whoever is furthest ahead
    this.lag = Math.max(0, num(m.w, 0, 1e7) + .06 - G.uT.value); if (this.lag < .3) this.lag = 0;
    if (m.h !== undefined && this.net.people[0]?.id === f.id && t - this.hourAt > 4) { const h = num(m.h, 0, 24), d = Math.abs(h - g.sky.hour); if (Math.min(d, 24 - d) > .12) g.hourSet(h); }
    if (Array.isArray(m.r)) { const R = this.R, o = R?.phase === 'run' && m.r[0] === R.n && R.list.find((x) => x.id === f.id); if (o && o.t == null) { o.i = num(m.r[1], 0, 30) | 0; const e = num(m.r[2], -1, 1e4); if (e > 0) { o.t = e; g.hud.toast(`${f.name} finished in ${clock(e)}.`); this.draw('res'); } else if (e < 0) o.out = true; } }
    if (Array.isArray(m.a)) for (let i = 0; i + 8 < m.a.length && i < 360; i += 9) this.animal(f, m.a.slice(i, i + 9));
  }
  // ---------- the animals ----------
  // someone says animal i is theirs. If we both think so, the closer diver keeps it
  animal(f, [i, x, y, z, yaw, pitch, v, st, jv]) {
    const g = this.g, o = g.an.list[i]; if (!o || LOCAL.includes(o.k)) return; const n = { x: num(x, -999, 999), y: num(y, -130, 30), z: num(z, -999, 999), yaw: num(yaw, -9, 9), pitch: num(pitch, -2, 2), v: num(v, 0, 30), at: now() }, d = (p) => Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z);
    if (o.fr !== f.id) { const his = d(f.pos), cur = o.fr && this.f.get(o.fr), mine = cur ? d(cur.pos) : this.playing ? d(g.p.pos) : 1e9; if (his > mine + 1.5 || Math.abs(his - mine) <= 1.5 && f.id > (cur ? cur.id : this.id)) return; o.fr = f.id; }
    o.net = n; if (o.K.hunt) { o.state = ['roam', 'stalk', 'charge', 'away'][num(st, 0, 3) | 0]; o.st = o.state === 'roam' ? 0 : 5; o.was = false; } if (jv && !o.jump) { o.jump = { v: num(jv, -20, 20) }; o.pos.set(n.x, n.y, n.z); o.yaw = n.yaw; o.v = n.v; if (jv > 0) g.an.splash?.(o.pos, o.K.r * 3); }
  }
  // called for every animal, every frame: true if somebody else is running it (then this moves it along)
  follow(o, dt, t) {
    if (!o.fr) return false; const n = o.net; if (!n || now() - n.at > 1.6 || !this.f.has(o.fr)) { o.fr = o.net = null; return false; } if (o.jump) return true;
    const c = Math.cos(n.pitch) * n.v * dt; n.x += Math.sin(n.yaw) * c; n.z += Math.cos(n.yaw) * c; n.y -= Math.sin(n.pitch) * n.v * dt; const e = Math.hypot(n.x - o.pos.x, n.y - o.pos.y, n.z - o.pos.z), k = 1 - Math.exp(-3 * dt), w = wrap(n.yaw - o.yaw); if (e > 30) { o.pos.set(n.x, n.y, n.z); o.yaw = n.yaw; } else { o.pos.x += (n.x - o.pos.x) * k; o.pos.y += (n.y - o.pos.y) * k; o.pos.z += (n.z - o.pos.z) * k; }
    o.yr = damp(o.yr || 0, clamp(w * 2, -2, 2), 4, dt); o.yaw += w * (1 - Math.exp(-4 * dt)); o.pitch = damp(o.pitch, n.pitch, 4, dt); o.v = damp(o.v, n.v, 4, dt); return true;
  }
  herd(P) {   // the ones I run that a friend might see
    const out = [], l = this.diving.filter((f) => f.mode !== 'out'); if (!l.length) return null;
    for (const o of this.g.an.list) { if (LOCAL.includes(o.k)) continue; const md = o.pos.distanceTo(P); if (o.fr) { const f = this.f.get(o.fr); if (!f || md < o.pos.distanceTo(f.pos) - 5) o.fr = o.net = null; else continue; } if (md > 235) continue; let d = 1e9; for (const f of l) d = Math.min(d, f.pos.distanceTo(o.pos)); if (d < 190 && md < d + 3) out.push([d, o]); }
    out.sort((a, b) => a[0] - b[0]); return out.slice(0, 32).flatMap(([, o]) => [o.id, r1(o.pos.x), r1(o.pos.y), r1(o.pos.z), r2(wrap(o.yaw)), r2(o.pitch), r1(o.v), Math.max(0, ['roam', 'stalk', 'charge', 'away'].indexOf(o.state)), o.jump ? r1(o.jump.v) || .1 : 0]);
  }
  poke(o) { if (o.fr) this.send('sc', { i: o.id }); }
  // ---------- every frame ----------
  tick(dt, play) {
    if (!this.in) return; const g = this.g; if (this.lag && !(play && g.p.surf)) { if (this.lag > 2) { G.uT.value += this.lag; this.lag = 0; g.p.edgeT = 0; } else { const k = Math.min(this.lag, dt * .15); G.uT.value += k; this.lag -= k; } }
    for (const f of this.f.values()) this.move(f, dt, play); if (!play) return; this.race(dt); if (this.live) this.tell(); this.listT -= dt; if (this.listT <= 0) { this.listT = .5; this.list(); }
  }
  tell(force) {
    const g = this.g, p = g.p, t = now(), o = g.fleet.who, R = this.R, run = R?.phase === 'run', near = run || this.diving.some((f) => f.pos.distanceTo(p.pos) < 260) || !this.diving.length, gap = t - this.sent; if (!force && gap < (near ? .124 : .6)) return;
    const ride = p.mode === 'ride' && o, rot = ride ? [o.yaw, o.pitch, o.roll] : p.mode === 'walk' ? [p.by, 0, 0] : [p.by, p.bp, p.br + p.lift + (p.spin > 0 ? p.spin * 7 : 0)], P = [Math.max(0, MODES.indexOf(p.mode)), r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(wrap(rot[0])), r2(rot[1]), r2(wrap(rot[2])), r1(p.vel.x), r1(p.vel.y), r1(p.vel.z), r2(p.thr), (p.boosting ? 1 : 0) + (p.gunOn && p.mode === 'swim' ? 2 : 0) + (p.light ? 4 : 0), ride ? Math.max(0, g.fleet.l.indexOf(o)) : 0, r2(ride ? o.tr || 0 : p.lean || 0), r2(wrap(p.yaw)), r2(p.pitch)];
    const me = run && R.list.find((x) => x.me), rr = me ? [R.n, me.i, me.out ? -1 : me.t ?? 0] : undefined, key = P.slice(0, 7).map((v) => Math.round(v * 20)).join() + rr; let a; if (t - this.anT > .32) { this.anT = t; a = this.herd(p.pos); if (!a?.length) a = undefined; } if (!force && !a && key === this.key && gap < 1) return;
    this.key = key; this.sent = t; this.send('s', { t: +t.toFixed(3), w: r2(G.uT.value), h: this.net.people[0]?.id === this.id ? r2(g.sky.hour) : undefined, p: P, r: rr, a });
  }
  // put one friend where they were a moment ago
  move(f, dt, play) {
    const g = this.g, b = f.buf, on = play && b.length && now() - f.at < 6 && b.at(-1).m !== 3; if (!on) { if (f.on) { f.on = false; f.d.root.visible = false; f.wake.l.length = 0; f.wake.m.visible = false; for (const c of f.crafts) if (c) c.m.visible = false; if (f.tag) f.tag.visible = false; } if (now() - f.at > 6) f.mode = 'out'; else if (b.length) f.mode = MODES[b.at(-1).m]; return; }
    if (!f.d) this.build(f); const T = now() - f.off - (this.R?.phase === 'run' ? .02 : LAG);   // in a race: where they are right now, as well as we can guess
    let j = b.length - 1; while (j > 0 && b[j].t > T) j--; const A = b[j], B = b[j + 1]; let q = A; const oy = f.pos.y;
    if (B && B.t > A.t && T >= A.t) { const u = (T - A.t) / (B.t - A.t); q = { ...(u < .5 ? A : B) }; if (A.m === B.m && Math.hypot(A.x - B.x, A.z - B.z) < 30) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'thr', 'tr', 'pitch', 'lp']) q[k] = lerp(A[k], B[k], u); for (const k of ['yaw', 'roll', 'ly']) q[k] = A[k] + wrap(B[k] - A[k]) * u; } } else if (T > A.t) { const e = Math.min(T - A.t, .6); q = { ...A, x: A.x + A.vx * e, y: A.y + (A.m === 1 ? 0 : A.vy * e), z: A.z + A.vz * e }; }
    const fresh = !f.on || Math.hypot(q.x - f.pos.x, q.z - f.pos.z) > 25; f.on = true; if (fresh) f.pos.set(q.x, q.y, q.z); else { const k = 1 - Math.exp(-18 * dt); f.pos.x += (q.x - f.pos.x) * k; f.pos.y += (q.y - f.pos.y) * k; f.pos.z += (q.z - f.pos.z) * k; } f.vel.set(q.vx, q.vy, q.vz); f.mode = MODES[q.m]; f.yaw = q.yaw; f.lp = q.lp; const d = f.pos.distanceTo(g.cam.position), vis = d < 280, D = f.d, R = D.root, sp = f.vel.length(), w = waveAt(f.pos.x, f.pos.z); R.visible = vis; R.rotation.order = 'YXZ'; const ride = f.mode === 'ride'; f.crafts.forEach((c, i) => { if (c) c.m.visible = ride && i === q.k && d < 700; });
    if (ride) { const c = this.craft(f, q.k); c.yaw = q.yaw; c.sp = Math.hypot(q.vx, q.vz); c.m.visible = d < 700; c.m.position.copy(f.pos); c.m.rotation.set(q.pitch, q.yaw, q.roll); c.m.updateMatrixWorld(true); const wet = f.pos.y < w + .35; f.wake.update(dt, c, d < 220 && wet && c.sp > 2.5);
      if (vis) { const F = g.fleet, K = c.K; F.local(c, K.seat, R.position); R.quaternion.copy(c.m.quaternion); D.ride(dt, { lean: clamp(q.tr * .5, -1, 1) * (c.k === 'ski' ? 1 : .3), duck: c.k === 'ski' ? clamp(c.sp / 26) : 0, hands: K.hands.map((h) => F.local(c, h, V())), feet: K.feet.map((h) => F.local(c, h, V())) }); if (d < 110 && wet && c.sp > 3 && Math.random() < dt * 45) { F.local(c, [0, .05, -K.len - .15], _a); g.fx.spray(_a, 2, { v: { x: q.vx * .4, z: q.vz * .4 }, pow: 2 + c.sp * .08, size: .055, up: .9, spread: .4, life: .7 }); } } }
    else { f.wake.update(dt, { pos: f.pos, yaw: q.yaw, sp: 0, K: { len: 1, wid: .5 } }, false); if (vis) { R.position.copy(f.pos);
      if (f.mode === 'walk') { R.rotation.set(0, q.yaw, 0); D.walk(dt, Math.hypot(q.vx, q.vz), true); }
      else { R.rotation.set(-q.pitch, q.yaw, q.roll); const gun = !!(q.fl & 2); if (gun) _b.set(Math.sin(q.ly) * Math.cos(q.lp), Math.sin(q.lp), Math.cos(q.ly) * Math.cos(q.lp)); D.swim(dt, { thr: q.thr, boost: q.fl & 1, turn: q.tr, up: clamp(q.lp - q.pitch, -1, 1), gun, aim: gun ? _b.clone() : null, speed: sp }); if (d < 60 && f.pos.y < w - .3) { if (q.thr > .3 && Math.random() < dt * (q.fl & 1 ? 60 : 12)) { D.scooter.getWorldPosition(_a); g.fx.bubbles(_a, 1, { spread: .12, size: q.fl & 1 ? .022 : .012, up: .5, life: 1.6 }); } f.br = ((f.br || 0) + dt / 3.8) % 1; if (f.br > .5 && f.br < .8 && Math.random() < dt * 60) { D.b.head.getWorldPosition(_a); g.fx.bubbles(_a, 1, { spread: .1, size: .035, up: 1.1, life: 7 }); } } if (!fresh && d < 120 && (oy > w) !== (f.pos.y > w) && Math.abs(q.vy) > 3) g.fx.splash(f.pos, clamp(Math.abs(q.vy) * .2, .7, 2.2)); }
      D.lamp?.color.setScalar(q.fl & 4 ? 4 : .75); } }
    // the name floats over their head and shows through rocks, so friends can find each other
    if (!f.tag) { f.tag = tag(f.name, f.col); f.tag.material.depthTest = false; g.scene.add(f.tag); } const s = clamp(d / 13, .42, 24); f.tag.visible = d > 2.2 && d < 420; f.tag.scale.set(2.6 * s, .65 * s, 1); f.tag.position.copy(f.pos); f.tag.position.y += (ride ? 1.7 : f.mode === 'walk' ? 1.95 : .75) + s * .36;
  }
  // ---------- racing each other ----------
  call(r) { const g = this.g; if (!this.diving.length) return false; if (this.R?.phase === 'run') { if (!this.R.list.find((o) => o.me).out) { g.hud.toast('Hang on, your friends are still racing.', 'info'); return true; } this.close(); } if (this.R) return true; this.R = { n: Math.random().toString(36).slice(2, 9), r, by: this.id, ends: now() + CALL, phase: 'call', yes: new Set(), joined: true }; this.send('race', { n: this.R.n, id: r.id }); g.hud.toast('Asking your friends to race…', 'info'); return true; }
  go() { const R = this.R; if (!R.yes.size) { this.R = null; this.send('go', { n: R.n, who: [] }); this.g.hud.toast('Nobody joined this time, so off you go!', 'info'); this.g.races.begin(R.r); return; } const who = [this.id, ...R.yes].filter((i) => i === this.id || this.f.has(i)); this.send('go', { n: R.n, who }); this.run(who); }
  // while a race is being called, E answers it. Returns true if it used the prompt
  prompt(go) {
    const R = this.R, g = this.g; if (R?.phase !== 'call') return false; const left = Math.max(1, Math.ceil(R.ends - now())), by = this.f.get(R.by); if (R.by === this.id) { g.hud.prompt('E', R.yes.size ? `Start now (${R.yes.size + 1} racers, ${left})` : `Go without friends (waiting ${left})`); if (go) this.go(); }
    else if (R.joined) g.hud.prompt('', `You’re in! Waiting for ${by?.name || 'the others'} (${left})`); else { g.hud.prompt('E', `Race ${by?.name || 'a friend'}: ${R.r.name} (${left})`); if (go) { R.joined = true; this.send('in', { n: R.n }); g.au.pop(); } } return true;
  }
  run(ids) {
    const g = this.g, R = this.R; R.phase = 'run'; R.at = now() + LEAD; R.list = ids.slice(0, MAX).map((id) => { const f = this.f.get(id); return id === this.id ? { id, me: true, name: S.name, col: COL[this.c], i: 0 } : f && { id, name: f.name, col: f.col, i: 0 }; }).filter(Boolean); this.board = R; const lane = ids.indexOf(this.id) - (ids.length - 1) / 2; if (g.state === 'menu') g.resume(); g.hud.prompt('', '');
    g.fade(() => { if (this.R !== R) return; g.races.begin(R.r, { lane, at: R.at }); R.on = true; g.refresh(); });
  }
  rank(R = this.board) { const q = (o) => (o.t != null ? 1e7 - o.t : o.out ? -1 : o.i * 1e4 - (o.d || 0)); return [...R.list].sort((a, b) => q(b) - q(a)); }
  race(dt) {
    const R = this.R, g = this.g; if (!R) return; if (R.phase === 'call') { if (R.by === this.id ? now() > R.ends : now() > R.ends + 4 || !this.f.has(R.by)) { if (R.by === this.id) this.go(); else { this.R = null; if (R.joined) g.hud.toast('That race was called off.', 'info'); } } return; }
    const me = R.list.find((o) => o.me), pt = (i) => R.r.pts[Math.min(i, R.r.pts.length - 1)]; if (R.on && me.t == null && !me.out && !g.races.pal) { me.out = true; this.tell(true); } if (g.races.pal) me.i = g.races.i;
    for (const o of R.list) { const F = this.f.get(o.id), L = F?.buf.at(-1); let P = o.me ? g.p.pos : null; if (L) { const e = clamp(now() - F.off - L.t + .05, 0, .8); P = _a.set(L.x + L.vx * e, L.y + (o.t == null && !R.r.ski ? L.vy * e : 0), L.z + L.vz * e); } if (!P) { if (o.t == null) o.out = true; continue; } if (o.t == null) { const q = pt(o.i); o.d = Math.hypot(q.x - P.x, R.r.ski ? 0 : q.y - P.y, q.z - P.z); } }
    const l = this.rank(R), n = 1 + l.indexOf(me); if (now() > R.at + 3 && me.t == null && !me.out && R.was && now() - (R.said || 0) > 1.6) { const up = l.slice(0, n - 1), won = R.was.find((o) => !up.includes(o) && !o.out), lost = up.find((o) => !R.was.includes(o)); if (won || lost) { R.said = now(); g.hud.pop(won ? `You passed ${won.name}!` : `${lost.name} passed you!`, !won); if (won) g.au.pop(); } R.was = up; } else if (!R.was && now() > R.at + 3) R.was = l.slice(0, n - 1); R.place = n;
    const fin = R.list.filter((o) => o.t != null); if (fin.length && !R.t1) R.t1 = now(); if (R.list.every((o) => o.t != null || o.out) || R.t1 && now() - R.t1 > WAIT && me.t != null) this.close();
  }
  finished(time) { const R = this.R, me = R?.phase === 'run' && R.list.find((o) => o.me); if (!me) return; me.t = Math.max(.01, time); this.tell(true); }
  close() { const R = this.R; this.R = null; if (!R?.list) return; const l = this.rank(R), w = l[0], racers = R.list.length; R.over = true; this.tell(true); if (w?.t != null && racers > 1) { if (w.me) { this.g.coins(PRIZE, true); this.g.au.fanfare(); } this.g.hud.toast(w.me ? `You won the race! +${PRIZE} coins` : `${w.name} won the race!`, 'good'); } this.draw('res'); }
  get chart() { const R = this.R; return R?.phase === 'run' ? { place: R.place || 1, l: R.list.slice(1) } : null; }
  standings() { const R = this.board; if (!R) return ''; const n = R.r.pts.length; return `<ol class="who">${this.rank(R).map((o, i) => `<li><i style="background:${hex(o.col)}">${o.t != null ? i + 1 : ''}</i><b>${esc(o.name)}${o.me ? ' (you)' : ''}</b><span>${o.t != null ? clock(o.t) : o.out ? 'Left the race' : R.over ? 'Didn’t finish' : `Letter ${Math.min(o.i + 1, n)} of ${n}`}</span></li>`).join('')}</ol>${R.over ? '' : '<p>The others are still racing.</p>'}`; }
  // ---------- on the screen ----------
  list() { const g = this.g, e = $('#pals'), l = this.diving, h = l.map((f) => `<li><i style="background:${hex(f.col)}"></i>${esc(f.name)} <span>${Math.round(f.pos.distanceTo(g.p.pos))} m</span></li>`).join(''); if (this.shown !== h) { this.shown = h; e.innerHTML = h; } if (g.hud.open === 'res' && this.R) this.draw('res'); }
  where(f) { if (now() - f.at > 6) return 'Getting ready'; const p = PLACES.find((q) => S.places.includes(q.id) && Math.hypot(q.x - f.pos.x, q.z - f.pos.z) < q.r); return p ? p.name : f.mode === 'walk' ? 'On the beach' : f.mode === 'ride' ? 'On the water' : 'In the sea'; }
  visit(id) {
    const f = this.f.get(id), g = this.g; if (!f || g.races.on || now() - f.at > 6 || f.mode === 'out') return; g.resume(); g.fade(() => { const s = Math.sin(f.yaw), c = Math.cos(f.yaw), b = f.mode === 'ride' ? 7 : 2.6; let x = f.pos.x - s * b + c * 1.2, z = f.pos.z - c * b - s * 1.2; g.fleet.who = null; g.au.engine(null); if (f.mode === 'walk') g.p.place(x, floorTop(x, z, f.pos.y + 1) + .1, z, f.yaw, 'walk'); else { const h = hAt(x, z); if (h > -1.5) { x = f.pos.x; z = f.pos.z; } g.p.place(x, Math.max(hAt(x, z) + 1, Math.min(f.pos.y, -1.4)), z, f.yaw); } g.p.air = g.p.maxAir; g.p.safeT = 4; g.refresh(); });
  }
  draw(k = 'pals') { const h = this.g.hud; if (h.open === k) { const a = document.activeElement?.dataset?.a; h.show(k); if (a) $(`#panel [data-a="${a}"]`)?.focus({ preventScroll: true }); } }
  html() {
    const g = this.g, title = !this.playing, look = `<h3>Your wetsuit</h3><div class="sw">${SUITS.map((s, i) => `<button aria-label="Suit color ${i + 1}" data-a="@suit" data-v="${i}" class="${S.suit === i ? 'on' : ''}" style="background:linear-gradient(135deg, ${hex(s[1])} 55%, ${hex(s[0])} 55%)"></button>`).join('')}<button class="hair" data-a="@hair">${S.lady ? 'Long hair' : 'Short hair'}</button></div>`;
    if (this.busy) return `<h2>Play with friends</h2><p role="status">${this.busy}</p><div class="row"><button data-a="@leave">Cancel</button></div>`;
    if (!this.in) return `<h2>Play with friends</h2><p>Up to ${MAX} divers in the same ocean, each on their own computer, tablet or phone. Explore together, or race each other through the letters.</p>${this.err ? `<p class="err" role="alert">${esc(this.err)}</p>` : ''}<label class="fld">Your name<input data-k="name" type="text" maxlength="12" autocomplete="off" spellcheck="false" value="${esc(S.name)}"></label>${look}<h3>Have a code from a friend?</h3><div class="row" style="margin-top:0"><input class="code" data-k="code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Room code, 4 letters" placeholder="ABCD" value="${esc(this.typed || '')}"><button ${this.typed?.length === 4 ? 'class="go" ' : ''}data-a="@join">Join</button></div><div class="row"><button ${this.typed?.length === 4 ? '' : 'class="go" '}data-a="@make">Start a new room</button><button data-a="resume">Back</button></div>`;
    return `<h2>Room <span class="big">${esc(this.code)}</span></h2><p>Friends open Reef Runner, choose “Play with friends” and put in these letters.</p><div class="row" style="margin:0 0 6px"><button class="go" data-a="${title ? '@dive' : 'resume'}">${title ? 'Dive in' : 'Keep diving'}</button><button data-a="@share">${esc(this.shared || 'Send friends the link')}</button></div><ol class="who"><li><i style="background:${hex(COL[this.c])}"></i><b>${esc(S.name)}</b><span>You</span></li>${[...this.f.values()].map((f) => { const ok = !title && !g.races.on && now() - f.at < 6 && f.mode !== 'out'; return `<li><i style="background:${hex(f.col)}"></i><b>${esc(f.name)}</b><span>${this.where(f)}</span>${ok ? `<button data-a="@visit" data-v="${esc(f.id)}">Swim there</button>` : ''}</li>`; }).join('')}</ol>${this.f.size ? '' : '<p>Nobody else is here yet.</p>'}<p>To race, go to a glowing start ring and press ${g.input.touch ? 'Use' : g.input.pad ? 'X' : 'E'}. Your friends can join from anywhere.</p>${look}<div class="row"><button data-a="@leave">Leave the room</button></div>`;
  }
  act(a, v) {
    const g = this.g; if (a === '@make') this.open(newCode(), true); else if (a === '@join') { if (this.typed?.length === 4) this.open(this.typed, false); else { this.err = 'A room code has 4 letters.'; this.draw(); this.err = ''; $('#panel .code')?.focus(); } } else if (a === '@leave') { this.leave(); this.err = ''; this.draw(); } else if (a === '@visit') this.visit(v); else if (a === '@dive') { g.resume(); $('#play').click(); } else if (a === '@share') this.share();
    else if (a === '@suit') { S.suit = +v; g.p.d.dress(S.suit); g.p.hid = null; save(); this.net?.set(this.me()); this.draw(); } else if (a === '@hair') { S.lady = !S.lady; g.p.d.lady = S.lady; g.p.d.dress(S.suit); g.p.hid = null; save(); this.net?.set(this.me()); this.draw(); }
  }
  async share() { const u = `${location.origin}${location.pathname}?room=${this.code}`; try { if (navigator.share && this.g.input.touch) return await navigator.share({ title: 'Reef Runner', text: `Dive with me in Reef Runner! Room ${this.code}`, url: u }); await navigator.clipboard.writeText(u); this.shared = 'Link copied'; } catch (x) { if (x?.name === 'AbortError') return; this.shared = u.replace(/^https?:\/\//, ''); } this.draw(); setTimeout(() => { this.shared = ''; this.draw(); }, 6000); }
}
