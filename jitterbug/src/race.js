// Racing friends: a room with a 4 letter code, one shared clock, and the other bugs on your floor.
// The dancers are not sent over the internet. Every device builds the same crowd from the same seed and moves it to the same
// beat, so the shoes match. The one thing that differs is a shoe aimed at a bug: whoever it is aimed at tells the others.
import { Net, newCode, MAX } from './net.js?v=29cccb4'; import { Bug, BUGS } from './bugs.js?v=29cccb4'; import { Player } from './player.js?v=29cccb4'; import { VENUES } from './venues.js?v=29cccb4'; import { S, save } from './save.js?v=29cccb4'; import { clamp, damp, lerp, wrap } from './util.js?v=29cccb4';
export const COL = ['#ff5fa2', '#ffd21a', '#3ad8ff', '#8cf05a', '#c08cff', '#ff8a3c'], esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const LEAD = 4.5, WAIT = 45, LONGEST = 300;      // seconds: from the start button to "Go!", to finish after the winner, and at most
const now = () => performance.now() / 1000, num = (v, a, b) => (Number.isFinite(+v) ? clamp(+v, a, b) : a), nice = (s) => String(s || '').trim().slice(0, 12), bugOk = (b) => (BUGS.some((q) => q.id === b) ? b : 'ladybug'), $ = (q) => document.querySelector(q);
const NAMES = ['Zippy', 'Twitch', 'Scoot', 'Pepper', 'Wiggles', 'Dash', 'Noodle', 'Pickle', 'Skitter', 'Button', 'Jelly', 'Turbo'];
export class Race {
  constructor(g) { this.g = g; this.net = null; this.R = null; this.code = ''; this.wins = 0; this.rtt = 9; this.off = null; if (!S.name) S.name = NAMES[Math.floor(Math.random() * NAMES.length)]; setInterval(() => this.watch(), 500); }
  get people() { return this.net?.people || []; } get host() { return this.people.find((p) => p.h); } get mine() { return !!this.net && this.host?.id === this.net.id; } get lobby() { return !!this.net && !this.R; }
  name(v) { S.name = nice(v) || S.name; save(); this.net?.set({ name: S.name }); }
  // ---- coming and going
  async open(code, make) {
    await this.leave(); const n = this.net = new Net(); this.code = code; this.wins = 0; this.rtt = 9; this.off = null; this.pings = 0; this.gone = 0; n.on = (e, m) => this.net === n && this.heard(e, m); n.onPeople = () => this.net === n && this.in && this.seen(); this.in = false;
    try {
      await n.join(code, { name: S.name, bug: S.bug, w: 0, h: make ? 1 : 0, venue: S.venue, crowd: S.crowd, on: 0 });
      if (!make) { for (let i = 0; i < 60 && !this.host; i++) await new Promise((r) => setTimeout(r, 100)); if (!this.host) throw new Error('empty'); if (this.people.filter((p) => p.id !== n.id).length >= MAX) throw new Error('full'); }
      if (this.net !== n) return; this.in = true; this.g.toLobby(); this.seen();
    } catch (e) { if (this.net !== n) return; await this.leave(); return e.message === 'empty' ? `No one is in room ${code}. Check the letters.` : e.message === 'full' ? `That room is full. It holds ${MAX}.` : 'Can’t reach the game server. Check your internet and try again.'; }
  }
  async leave() { const n = this.net; this.net = null; this.in = false; this.end(); await n?.leave(); }
  // someone came, left, or changed something
  seen() { const g = this.g, h = this.host; if (this.lobby && h && !this.mine) { const v = VENUES.some((q) => q.id === h.venue) ? h.venue : S.venue, c = num(h.crowd, 0, 2) | 0; if (c !== S.crowd) { S.crowd = c; if (v === S.venue && !g.busy) g.people(); } if (v !== S.venue) { S.venue = v; g.load(); } } if (['lobby', 'board'].includes(g.menu.on)) g.menu.draw(); }
  watch() {
    const n = this.net; if (!n?.up || !this.in) return; const l = n.people, hs = l.filter((p) => p.h), me = l.find((p) => p.id === n.id); if (!me) return;
    // the host left: after a few seconds, whoever has been here longest takes over. Two hosts after a dropped connection: the first one stays
    if (!hs.length) { this.gone ||= now(); if (now() - this.gone > 3 && l[0].id === n.id && !n.me.h) { n.set({ h: 1, venue: S.venue, crowd: S.crowd, on: this.R && !this.R.over ? 1 : 0 }); } } else { this.gone = 0; if (hs.length > 1 && n.me.h && hs[0].id !== n.id) n.set({ h: 0 }); }
    // how far apart are the host's clock and ours? the quickest answer is the best one
    const h = this.host; if (h && h.id !== this.hid) { this.hid = h.id; this.rtt = 9; this.off = null; this.pings = 0; } if (h && !this.mine && !this.R && this.pings < 8) { this.pings++; n.send('q', { t: now() }); }
    const R = this.R; if (R) { if (R.mine !== undefined && !R.over && now() - (R.told || 0) > 2) { R.told = now(); n.send('done', { n: R.n, t: R.mine, pct: R.pct }); } this.check(); if (this.g.menu.on === 'board') this.g.menu.draw(); }
  }
  set(f) { this.net?.set(f); }
  // ---- messages
  heard(e, m) {
    const n = this.net, R = this.R, r = R?.all.get(m.from); if (e === 'q') { if (this.mine) n.send('a', { to: m.from, t: m.t, h: now() }); return; }
    if (e === 'a') { if (m.to !== n.id || m.from !== this.host?.id) return; const d = now() - m.t; if (d >= 0 && d < this.rtt) { this.rtt = d; this.off = m.h + d / 2 - now(); } return; }
    if (e === 'go') { if (this.in && (!this.host || m.from === this.host.id) && m.n !== this.last) this.go(m, this.off === null ? now() + LEAD - .08 : num(m.at, 0, 1e9) - this.off); return; }
    if (e === 'lobby') { if (this.in && m.from === this.host?.id && this.R) this.g.toLobby(); return; }
    if (!R || !r || m.n !== R.n || r.me) return;
    if (e === 'p') { const q = { t: num(m.t, -9, 1e4), x: num(m.x, -20, 20), y: num(m.y, 0, 3), z: num(m.z, -20, 20), w: num(m.w, -9, 9), s: num(m.s, 0, 2), k: m.k ? 1 : 0 }, l = r.buf.at(-1); if (l && q.t <= l.t) return; if (l && q.s === 1 && l.s !== 1 && !R.over) this.g.say(`${r.name} got squished!`, 1.1); r.buf.push(q); if (r.buf.length > 24) r.buf.shift(); }
    else if (e === 'aim') this.g.party.aimed(num(m.d, 0, 500), num(m.f, 0, 1), +m.b, num(m.x, -20, 20), num(m.z, -20, 20), m.from < n.id);
    else if (e === 'bug') { if (bugOk(m.bug) !== r.bugId) { r.bugId = bugOk(m.bug); this.body(r); } }
    else if (e === 'done') this.done(r, m.t === null ? null : num(m.t, 0, 1e4), num(m.pct, 0, 100));
  }
  // ---- a race
  start() { if (!this.mine || this.people.length < 2) return; const m = { n: Math.random().toString(36).slice(2, 9), at: now() + LEAD, venue: S.venue, crowd: S.crowd, seed: Math.floor(Math.random() * 1e9), who: this.people.slice(0, MAX).map((p) => ({ id: p.id, name: nice(p.name), bug: bugOk(p.bug) })) }; this.net.send('go', m); setTimeout(() => this.net?.send('go', m), 700); this.net.set({ on: 1 }); this.go(m, m.at); }
  async go(m, t0) {
    const g = this.g, n = this.net, who = (Array.isArray(m.who) ? m.who : []).slice(0, MAX); if (!who.some((p) => p.id === n.id) || !VENUES.some((v) => v.id === m.venue)) return; this.last = m.n; this.end(); const R = { n: m.n, t0, seed: num(m.seed, 0, 1e9) | 0, all: new Map(), last: -LEAD, over: false, cut: LONGEST, bpm: VENUES.find((v) => v.id === m.venue).bpm };
    who.forEach((p, i) => R.all.set(p.id, { id: p.id, me: p.id === n.id, name: p.id === n.id ? S.name : nice(p.name) || 'Bug', bugId: bugOk(p.bug), col: COL[i], lane: i - (who.length - 1) / 2, buf: [], at: 0 })); S.crowd = num(m.crowd, 0, 2) | 0; const far = g.room?.V.id !== m.venue || S.venue !== m.venue; S.venue = m.venue; if (far) await g.load(); else await g.busy; if (this.net !== n || this.last !== m.n) return; this.R = R; R.last = this.el;
    g.begin(); for (const r of R.all.values()) if (!r.me) this.body(r); this.marks(); const me = R.all.get(n.id); if (me.bugId !== S.bug) { me.bugId = S.bug; n.send('bug', { n: R.n, bug: S.bug }); }
  }
  get el() { return now() - this.R.t0; } get beat() { return 8 + (this.el + LEAD) * this.R.bpm / 60; }
  body(r) { r.p?.bug.free(); const g = this.g, b = new Bug(r.bugId), p = r.p = new Player(b, g.room.W, g.room.start, g.room.goal); p.x = this.lane(r); p.safe = 0; g.scene.add(b.g); p.pose(0, 0); }
  lane(r) { return this.g.room.start.x + r.lane * .075; }
  marks() { this.unmark(); const R = this.R, way = $('#way'); for (const r of R.all.values()) { if (r.me) { way.querySelector('i.you').style.background = r.col; continue; } r.dot = document.createElement('i'); r.dot.style.background = r.col; way.prepend(r.dot); r.tag = document.createElement('div'); r.tag.className = 'tag'; r.tag.textContent = r.name; r.tag.style.setProperty('--c', r.col); $('#tags').append(r.tag); } way.append(way.querySelector('i.you')); }
  unmark() { $('#tags').textContent = ''; for (const i of document.querySelectorAll('#way i:not(.you)')) i.remove(); $('#way i.you').style.background = ''; }
  end() { const R = this.R; this.R = null; if (R) for (const r of R.all.values()) r.p?.bug.free(); this.unmark(); }
  // the time that has really passed, even if this device draws slowly. After a long gap (another tab) the crowd catches up at once
  tick(dt) { const R = this.R, el = this.el, d = el - R.last; R.last = el; if (d > 1) { this.g.party.begin(this.beat); this.g.p.safe = Math.max(this.g.p.safe, 1.5); } for (const [a, w] of [[-3, '3'], [-2, '2'], [-1, '1'], [0, 'Go!']]) if (el >= a && el - d < a && d < 1) { this.g.say(w, a ? .9 : 1.1, 'big'); this.g.au.tone(a ? 520 : 1040, a ? 520 : 1040, a ? .16 : .4, .3, { type: 'triangle' }); } return clamp(d, 0, .3); }
  send() { const R = this.R, p = this.g.p, t = R.last; if (t - (R.sent || -9) < .125) return; const s = p.state === 'squish' ? 1 : p.state === 'tumble' ? 2 : 0, k = p.pw > 0 ? 1 : 0, key = [p.x.toFixed(3), p.y.toFixed(3), p.z.toFixed(3), p.yaw.toFixed(1), s, k].join(); if (key === R.key && t - R.sent < 1) return; R.key = key; R.sent = t; this.net?.send('p', { n: R.n, t: +t.toFixed(3), x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), w: +wrap(p.yaw).toFixed(2), s, k }); }
  aim(q) { this.net?.send('aim', { n: this.R.n, ...q }); }
  // draw the others a fifth of a second late, sliding between the places they told us about
  others(dt) {
    const R = this.R, t = this.el - .2; for (const r of R.all.values()) { if (r.me || !r.p) continue; const b = r.buf, p = r.p; let i = b.length - 1; while (i > 0 && b[i].t > t) i--; const a = b[i], c = b[i + 1] || a; let v = 0; if (a) { const w = c.t - a.t, u = w > 0 ? clamp((t - a.t) / Math.min(w, .4)) : 0, far = Math.hypot(c.x - a.x, c.z - a.z), go = w > 0 && u > 0 && u < 1; p.x = lerp(a.x, c.x, u); p.y = lerp(a.y, c.y, u); p.z = lerp(a.z, c.z, u); p.yaw = a.w + wrap(c.w - a.w) * u; v = go ? Math.min(1.5, far / Math.min(w, .4)) : 0; const st = ['ok', 'squish', 'tumble'][a.s | 0]; if (st !== p.state) { p.state = st; p.st = 0; p.tum = 0; if (st === 'squish') p.squished++; } p.pw = a.k; }
      p.st += dt; const is = (n) => p.pw > 0 && r.bugId === n; p.sp = damp(p.sp, v, 12, dt); p.sq = p.state === 'squish' ? Math.min(1, p.sq + dt * 14) : damp(p.sq, 0, 12, dt); if (p.state === 'tumble') p.tum += dt * 13; p.wing = damp(p.wing, is('ladybug') ? 1 : 0, 14, dt); p.fly = is('cat') ? 1 : 0; p.flat = damp(p.flat, is('roach') ? 1 : 0, 18, dt); p.brace = damp(p.brace, is('rhino') ? 1 : 0, 18, dt); p.roll = is('pill') ? p.roll + p.sp * dt / .009 : 0; p.pose(dt, p.y > .004 ? 0 : p.sp); }
  }
  // name tags and the dots along the top, after the camera has moved
  glass(cam, V) {
    const R = this.R, L = this.g.room.W.RL, on = this.g.mode === 'play' && !this.g.away; for (const r of R.all.values()) { if (r.me || !r.p) continue; const p = r.p; r.dot.style.setProperty('--p', r.t != null ? 1 : clamp((L / 2 - p.z) / L)); V.set(p.x, p.y + p.d.h * 1.6 + .012, p.z); const D = V.distanceTo(cam.position); V.project(cam); const show = on && r.t == null && !this.left(r) && V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.1; r.tag.style.opacity = show ? clamp(1.25 - D / 5, .45, 1) : 0; if (show) r.tag.style.transform = `translate(${((V.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - V.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.1 - D / 6, .7, 1).toFixed(2)})`; }
  }
  left(r) { return !r.me && !this.people.some((p) => p.id === r.id); }
  pct(r) { const L = this.g.room.W.RL, z = r.me ? this.g.p.z : r.p ? r.p.z : L / 2; return clamp((L / 2 - z) / L) * 100; }
  ranks() { const R = this.R, k = (r) => (r.t != null ? r.t : 1e5 - (r.pct ?? this.pct(r))); return [...R.all.values()].sort((a, b) => this.left(a) * (a.t == null) - this.left(b) * (b.t == null) || k(a) - k(b)); }
  // ---- the end. t is the time, or null for "ran out of time"
  finish(t) { const R = this.R, r = R.all.get(this.net?.id); if (!r || R.mine !== undefined) return; R.mine = t; R.pct = Math.round(this.pct(r)); R.told = now(); this.net.send('done', { n: R.n, t, pct: R.pct }); this.done(r, t, R.pct); }
  done(r, t, pct) { const R = this.R; if (r.out) return; r.out = 1; r.t = t; r.pct = t === null ? pct : 100; if (t !== null) { R.cut = Math.min(R.cut, t + WAIT); if (!r.me && !R.over) { this.g.say(`${r.name} made it!`, 1.3); this.g.au.ready(); } } this.check(); }
  check() {
    const R = this.R; if (!R || R.over) return; const el = this.el; if (el > R.cut && R.mine === undefined) return this.g.timeUp(); const l = [...R.all.values()], left = l.filter((r) => !r.out && !this.left(r)); if (left.length && el < R.cut + 3) { const w = Math.ceil(R.cut - el); if (R.mine === undefined && w <= 10 && w !== R.warn && w > 0) { R.warn = w; this.g.say(w, .8); } return; }
    R.over = true; const w = this.ranks()[0]; if (w.me && w.t != null) this.set({ w: ++this.wins }); if (this.mine) this.set({ on: 0 });
  }
}
