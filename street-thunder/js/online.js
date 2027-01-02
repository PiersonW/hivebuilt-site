// Racing real people, the same way as the other Thunder games. Friends share a 4 letter room code; "Race anyone" finds an open
// public room or opens one. Messages only (Supabase Realtime broadcast + presence): nothing is stored and there are no tables.
// Every device rides its own bike and tells the others; the host also runs the computer riders. In public rooms people are
// shown by a made-up call sign, never by the name they typed.
const Online = (() => {
  const URL = 'https://gsgnwlbykdgdzqijocot.supabase.co';
  // the project's public key (already inside the other games); it opens nothing private
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdzZ253bGJ5a2RnZHpxaWpvY290Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxMTQ2NTYsImV4cCI6MjEwOTY5MDY1Nn0.lTebHLjVVjmVd_h2tvo6lF8ARPFCR-cuKareLSHjk1A';
  const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX = 6, LEAD = 6, WAIT = 45, GATHER = 25, newCode = () => Array.from({ length: 4 }, () => AB[Math.random() * AB.length | 0]).join('');
  const now = () => performance.now() / 1000, num = (v, a, b) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : a, int = (v, a, b) => Math.floor(num(v, a, b)), nice = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 16), anyTrack = () => DATA.tracks[Math.random() * DATA.tracks.length | 0].id, known = id => DATA.tracks.some(t => t.id === id);
  // what another device says it looks like, kept to things that exist
  const cleanLook = q => { q = q || {}; const c = DATA.colors.length; return { bike: int(q.bike, 0, DATA.bikes.length - 1), c1: int(q.c1, 0, c), c2: int(q.c2, 0, c), helmet: int(q.helmet, 0, DATA.helmets.length - 1), extra: int(q.extra, 0, DATA.extras.length - 1), fl: int(q.fl, 0, DATA.flames.length - 1) }; };
  let client;

  class Net {
    constructor() { this.id = Math.random().toString(36).slice(2, 10); this.people = []; this.ch = null; this.on = () => {}; this.onPeople = () => {}; this.up = false; }
    async join(code, me) {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.47.10/+esm'); client = client || createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 40 } } }); await this.leave(); this.code = code; this.me = Object.assign({}, me, { at: Date.now() });
      const ch = this.ch = client.channel('streetthunder:' + code, { config: { broadcast: { self: false }, presence: { key: this.id } } });
      ch.on('presence', { event: 'sync' }, () => { if (ch !== this.ch) return; const s = ch.presenceState(); this.people = Object.keys(s).map(id => Object.assign({}, s[id][s[id].length - 1], { id })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); this.onPeople(this.people); });
      ch.on('broadcast', { event: '*' }, ({ event, payload }) => { if (ch === this.ch && payload) this.on(event, payload); });
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 10000); ch.subscribe(async s => { if (ch !== this.ch) return; if (s === 'SUBSCRIBED') { clearTimeout(t); this.up = true; await ch.track(this.me); ok(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); this.up = false; no(new Error(s)); } else if (s === 'CLOSED') this.up = false; }); });
    }
    // what everyone can see about you. Sent a moment later so quick clicks count as one
    set(f) { if (!this.me) return; Object.assign(this.me, f); clearTimeout(this.w); this.w = setTimeout(() => this.up && this.ch.track(this.me), 600); }
    send(e, p) { if (this.up) this.ch.send({ type: 'broadcast', event: e, payload: Object.assign({}, p, { from: this.id }) }); }
    async leave() { clearTimeout(this.w); const ch = this.ch; this.ch = null; this.up = false; this.people = []; if (ch) try { await ch.untrack(); await client.removeChannel(ch); } catch (e) {} }
  }

  // g: what the game offers. me() {name, call, look, track, cls}; refresh(); begin(o); toLobby(); race() the online race on screen, or null
  class Rooms {
    constructor(g) { this.g = g; this.net = null; this.hall = null; this.code = ''; this.pub = false; this.R = null; this.in = false; setInterval(() => this.watch(), 500); }
    get people() { return this.net ? this.net.people : []; } get host() { return this.people.find(p => p.h); } get mine() { return !!this.net && !!this.host && this.host.id === this.net.id; } get id() { return this.net && this.net.id; }
    me(make) { const m = this.g.me(); return { name: this.pub ? m.call : m.name || m.call, look: m.look, h: make ? 1 : 0, track: this.pub ? anyTrack() : m.track, cls: m.cls, even: 1, on: 0, pub: this.pub ? 1 : 0 }; }
    async open(code, make, pub = false) {
      await this.leave(); this.pub = pub; const n = this.net = new Net(); this.code = code; this.rtt = 9; this.off = null; this.pings = 0; this.gone = 0; this.in = false; this.hid = 0; this.left = 0; n.on = (e, m) => this.net === n && this.heard(e, m); n.onPeople = () => this.net === n && this.in && this.g.refresh();
      try { await n.join(code, this.me(make)); if (!make) { for (let i = 0; i < 60 && !this.host; i++) await new Promise(r => setTimeout(r, 100)); if (!this.host) throw new Error('empty'); if (this.people.filter(p => p.id !== n.id).length >= MAX) throw new Error('full'); } if (this.net !== n) return 'left'; this.in = true; this.since = now(); return ''; }
      catch (e) { if (this.net !== n) return 'left'; await this.leave(); return e.message === 'empty' ? `No one is in room ${code}. Check the letters.` : e.message === 'full' ? `That room is full. It holds ${MAX}.` : 'Can’t reach the game server. Check your internet and try again.'; }
    }
    create() { return this.open(newCode(), true); }
    // look for an open public race; if there is none, open one and wait a little for others
    async anyone() {
      const tk = {}; await this.leave(); this.tk = tk; const H = this.hall = this.keep = new Net(); H.id = 'h' + H.id; try { await H.join('OPEN-HALL', { k: 'look' }); } catch (e) { await H.leave(); this.hall = this.keep = null; return 'Can’t reach the game server. Check your internet and try again.'; } await new Promise(r => setTimeout(r, 1500)); if (this.tk !== tk) { this.keep = null; H.leave(); return 'left'; }
      for (const p of this.rooms()) { const e = await this.open(p.code, false, true); if (!e) { this.hall = this.keep = null; await H.leave(); return ''; } if (e === 'left') { this.keep = null; H.leave(); return e; } this.hall = H; }
      const e = await this.open(newCode(), true, true); this.keep = null; if (e) { H.leave(); return e; } this.hall = H; H.set({ k: 'room', code: this.code, n: 1, open: 1 }); this.auto = now() + GATHER; return '';
    }
    rooms() { return (this.hall ? this.hall.people : []).filter(p => p.k === 'room' && p.open && p.n < MAX && /^[A-Z]{4}$/.test(p.code) && p.code !== this.code).sort((a, b) => a.at - b.at); }
    async leave() { this.tk = null; const n = this.net, h = this.hall; this.net = this.hall = null; this.in = false; this.R = null; this.auto = 0; await Promise.all([n && n.leave(), h && this.keep !== h && h.leave()]); }
    set(f) { if (this.net) this.net.set(f); }
    watch() {
      const n = this.net; if (!n || !n.up || !this.in) return; const l = n.people, hs = l.filter(p => p.h), me = l.find(p => p.id === n.id); if (!me) return;
      // the host left: whoever has been here longest takes over
      if (!hs.length) { this.gone = this.gone || now(); if (now() - this.gone > 3 && l[0].id === n.id && !n.me.h) { n.set({ h: 1, on: this.R ? 1 : 0 }); if (this.pub) this.auto = now() + GATHER; } } else { this.gone = 0; if (hs.length > 1 && n.me.h && hs[0].id !== n.id) n.set({ h: 0 }); }
      const h = this.host; if (h && h.id !== this.hid) { this.hid = h.id; this.rtt = 9; if (!this.R) this.off = null; this.pings = 0; } if (h && !this.mine && this.pings < 8) { this.pings++; n.send('q', { t: now() }); }
      if (this.pub && this.mine && !this.R) {
        const k = l.length; if (this.hall && k !== this.told) { this.told = k; this.hall.set({ n: k }); }
        // two people opened a room at the same moment: the later one moves over
        if (k === 1 && this.hall && !this.moving && now() - this.since < GATHER - 6) { const o = this.rooms()[0], own = this.hall.people.find(p => p.id === this.hall.id); if (o && own && o.at < own.at) { this.moving = 1; const H = this.hall; this.hall = null; H.leave(); this.open(o.code, false, true).then(e => { this.moving = 0; if (e && e !== 'left') this.g.again(); else this.g.refresh(); }); return; } }
        if (k > (this.had || 1)) this.auto = Math.max(this.auto, now() + 10); this.had = k; const left = Math.ceil(this.auto - now()); if (left !== this.said) { this.said = left; n.send('wait', { left }); this.left = left; this.g.refresh(); } if (this.auto && (left <= 0 || (k >= MAX && left < 20))) this.start();
      }
      const R = this.R, race = this.g.race(); if (R && race) { const d = race.p.done; if (d && now() - (R.told || 0) > 2) { R.told = now(); n.send('done', { n: R.n, t: d }); } }
    }
    heard(e, m) {
      const n = this.net, R = this.R, fromHost = this.host && m.from === this.host.id;
      if (e === 'q') { if (this.mine) n.send('a', { to: m.from, t: m.t, h: now() }); return; }
      if (e === 'a') { if (m.to !== n.id || !fromHost || this.R) return; const d = now() - m.t; if (d >= 0 && d < this.rtt) { this.rtt = d; this.off = m.h + d / 2 - now(); } return; }
      if (e === 'wait') { if (fromHost) { this.left = num(m.left, 0, 99); this.g.refresh(); } return; }
      if (e === 'go') { if (this.in && (!this.host || fromHost) && m.n !== this.last) this.go(m, this.off === null ? now() + LEAD - .1 : num(m.at, 0, 1e9) - this.off); return; }
      if (e === 'lobby') { if (this.in && fromHost && this.R) this.g.toLobby(); return; }
      const race = this.g.race(); if (!R || !race || m.n !== R.n) return; const from = race.riders.find(q => q.id === m.from && q.net);
      if (e === 'p' && from) race.hear(from, m.p);
      else if (e === 'ai' && fromHost && Array.isArray(m.l)) { for (const q of m.l.slice(0, 9)) { const a = Array.isArray(q) && race.riders.find(r => r.ai && r.id === q[9]); if (a) race.hear(a, q); } }
      else if (e === 'done') { const a = m.id ? fromHost && race.riders.find(r => r.ai && r.id === m.id) : from; if (a && !a.done) { a.done = num(m.t, 1, 5000); if (a.net) this.g.said(a.name + ' finished'); this.g.refresh(); } }
      else if (e === 'k' && from) race.struck(from, String(m.to), !!m.k, m.side < 0 ? -1 : 1);
      else if (e === 'c' && from) race.wrecked(int(m.id, 0, 999), num(m.v, 0, 120), m.side < 0 ? -1 : 1);
    }
    start() {
      if (!this.mine || this.R) return; const h = this.net.me, m = { n: Math.random().toString(36).slice(2, 9), at: now() + LEAD, track: h.track, cls: this.pub ? 1 : h.cls, even: this.pub ? 1 : h.even, seed: Math.random() * 1e9 | 0, who: this.people.slice(0, MAX).map(p => ({ id: p.id, name: nice(p.name), look: cleanLook(p.look) })) };
      this.net.send('go', m); setTimeout(() => this.net && this.net.send('go', m), 700); this.net.set({ on: 1 }); if (this.hall) { this.hall.leave(); this.hall = null; } this.go(m, m.at);
    }
    go(m, t0) { if (!known(m.track) || !Array.isArray(m.who) || !m.who.some(p => p && p.id === this.net.id)) return; this.last = m.n; this.R = { n: m.n, t0 }; this.auto = 0; this.had = 1; this.g.begin({ t0, my: this.net.id, track: m.track, cls: int(m.cls, 0, 2), even: !!m.even, seed: int(m.seed, 0, 1e9), who: m.who.slice(0, MAX).map(p => ({ id: String(p.id), name: nice(p.name) || 'Rider', look: cleanLook(p.look) })) }); }
    // called every frame of an online race
    tell(race) {
      const R = this.R, n = this.net; if (!R || !n) return; race.host = this.mine; for (const [e, p] of race.out.splice(0)) n.send(e, Object.assign({ n: R.n }, p));
      for (const r of race.riders) { if (r.ai && r.done && race.host && !r.told) { r.told = 1; n.send('done', { n: R.n, id: r.id, t: r.done }); } if (r.net && !r.gone && !n.people.some(p => p.id === r.id)) { r.away = r.away || now(); if (now() - r.away > 5) { r.gone = 1; this.g.said(r.name + ' left'); this.g.refresh(); } } else r.away = 0; }
      const t = now(); if (race.state === 'count' || t - (R.sent || 0) < .11) return; R.sent = t; n.send('p', { n: R.n, p: race.pose(race.p) }); if (race.host && t - (R.ai || 0) > .3) { R.ai = t; const l = race.riders.filter(r => r.ai).map(r => [...race.pose(r), r.id]); if (l.length) n.send('ai', { n: R.n, l }); }
    }
    over() { this.R = null; this.had = 1; if (this.mine) { this.set(Object.assign({ on: 0 }, this.pub ? { track: anyTrack() } : {})); if (this.pub) this.auto = now() + GATHER; } }
  }
  return { Rooms, MAX, WAIT, now };
})();
