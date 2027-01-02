// Race simulation. No rendering here: main.js reads state and drains race.ev each frame.
const Sim = (() => {
  const { clamp, lerp, smooth, rng } = typeof Track !== 'undefined' ? Track : require('./track.js');
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');
  const G = 23;
  const NAMES = ['Vex', 'Duchess', 'Moto', 'Kilo', 'Rooster', 'Saint', 'Pinball', 'Juno', 'Grit'];
  const CARS = {
    sedan: { l: 2.3, w: .95, h: 1.5 }, hatch: { l: 2, w: .92, h: 1.6 }, van: { l: 2.6, w: 1.05, h: 2.3 },
    pickup: { l: 2.7, w: 1.05, h: 1.9 }, bus: { l: 5.6, w: 1.3, h: 3.2, big: 1 }, truck: { l: 5, w: 1.3, h: 3.5, big: 1 },
  };
  const KINDS = ['sedan', 'sedan', 'hatch', 'hatch', 'van', 'pickup', 'sedan', 'bus', 'truck'];
  class Race {
    // lv: the six upgrade levels. opts.tour: which race of the ladder. opts.ease: under 1 makes rivals slower and the clock kinder
    constructor(track, bike, lv, opts = {}) {
      this.T = track; this.def = track.def; this.C = opts.tour || D.tour(0); this.ease = opts.ease || 1; this.st = D.stats(bike, lv); this.bike = bike;
      this.R = rng(opts.seed || (Math.random() * 1e9)); this.ev = []; this.t = 0; this.state = 'count'; this.count = 3.6;
      this.taken = new Set(); this.style = 0; this.tally = { near: 0, air: 0, smash: 0, knock: 0, cans: 0, cuts: 0 }; this.newBolts = [];
      this.have = new Set(opts.bolts || []); this.next = 0; this.bestAir = 0; this.maxV = 0;
      const M = track.main;
      const mk = (i, s, d) => ({ i, path: M, s, d, a: 0, v: 0, y: M.ground(s, d), vy: 0, air: 0, yawV: 0, lean: 0, pitch: 0, boost: 0, crash: 0, inv: 0, spin: 0, tuck: 0, done: 0 });
      // opts.net: { who, my } for an online race. Computer riders fill the front of the grid, people start behind them
      const net = this.net = opts.net || null; this.host = !net; this.out = []; this.seed = opts.seed || 1; this.paths = [M, ...track.cuts.map(c => c.path)];
      this.riders = [];
      const order = [0, 1, 2, 3, 4, 5, 6, 7, 8].slice(0, net ? 10 - net.who.length : 9), at = net ? order.length + net.who.findIndex(w => w.id === net.my) : 9;
      const grid = k => [track.start - 6 - (k >> 1) * 7 - (k & 1) * 3, (k & 1 ? 1 : -1) * 2.6];
      const me = mk(0, ...grid(at)); me.me = 1; me.id = net ? net.my : 'me'; me.nitro = this.st.tank * .35; me.cap = this.st.tank; me.name = 'You'; this.p = me; this.riders.push(me);
      // the quick ones tend to start near the front, but no two races have the same order
      const quick = order.map(k => [k + this.R() * 4.5, k]).sort((a, b) => a[0] - b[0]).map((q, i) => [q[1], order.length > 1 ? 1 - i / (order.length - 1) : .5]), f = []; for (const [k, v] of quick) f[k] = v;
      for (const k of order) {
        const e = mk(k + 1, ...grid(k)); e.ai = 1; e.id = 'c' + k; e.name = NAMES[k]; e.want = e.d; e.think = this.R() * .5;
        e.pace = lerp(this.C.lo, this.C.hi, f[k]) * this.ease; e.acc = 13.5 + this.C.k * 6 + f[k] * 2; e.burn = 0; e.cutter = k === 0 || k === 2 || k === 5; this.riders.push(e);
      }
      if (net) net.who.forEach((w, i) => { if (w.id === net.my) return; const e = mk(this.riders.length, ...grid(order.length + i)); e.net = 1; e.id = w.id; e.name = w.name; e.look = w.look; this.riders.push(e); });
      this.cars = []; this.past = []; this.carSeq = 0; this.cursor = track.start + 260;
      this.clock = this.segTime(track.start, track.checks[0]) + 9;
      this.rank = 10; this.fillTraffic();
    }
    emit(t, o) { this.ev.push(Object.assign({ t }, o)); }
    segTime(a, b) { return (b - a) / (this.C.par * this.ease * .72); }
    prog(e) { return e.path.cut ? e.path.cut.map(e.s) : e.s; }

    // is this rider moved by this device?
    local(r) { return r.me || (r.ai && this.host); }
    // the front person: computer riders ease off or press according to them
    lead() { if (!this.net) return this.prog(this.p); let m = -1e9; for (const r of this.riders) if ((r.me || r.net) && !r.gone) m = Math.max(m, this.prog(r)); return m; }

    // Online, every device has to see the same cars. Each one is a function of the race clock alone: it passes a fixed spot at a
    // fixed time at a fixed speed, and only exists between two broken bridges.
    sharedTraffic() {
      const M = this.T.main, R = rng(this.seed + 99), end = this.T.finish + 200, lanes = [-6.75, -2.25, 2.25, 6.75], sp = lerp(62, 42, this.C.k); this.all = [];
      for (let s = this.T.start + 260; s < end; s += sp * (.55 + R() * .9)) {
        const lane = R() * 4 | 0, d = lanes[lane], dir = this.def.oneway || d > 0 ? 1 : -1, type = KINDS[R() * KINDS.length | 0], v = dir > 0 ? 15 + R() * 9 + this.C.k * 6 : 13 + R() * 6, tint = R(); let a = -1e4, b = M.len - 10; if (M.gaps.some(g => s > g.s - 30 && s < g.s + g.len + 10)) continue;
        for (const g of M.gaps) { if (g.s + g.len < s) a = Math.max(a, g.s + g.len + 5); else b = Math.min(b, g.s - 25); }
        this.all.push({ id: this.all.length, type, ...CARS[type], s: -1e5, d, s0: s, d0: d, t0: Math.max(0, (s - this.T.start - 480) / (this.C.par * .95)), a, b, dir, v, y: 0, hit: 0, near: 0, tint, vx: 0, vy: 0, rot: 0, roll: 0 });
      }
    }
    placeCars() {
      const M = this.T.main, me = this.prog(this.p); this.cars = this.all.filter(c => {
        if (c.hit) return c.hit < 4; const s = c.s0 + c.dir * c.v * (this.t - c.t0); if (s < c.a || s > c.b) { c.s = -1e5; return false; } c.s = s; c.d = c.d0;
        for (const r of M.ramps) if (!r.full && Math.abs(c.d0 - r.d) < 4 && s > r.s - 90 && s < r.s + 90) c.d = lerp(c.d0, r.d + (c.d0 > r.d ? 4 : -4), smooth((90 - Math.abs(s - r.s)) / 45));
        return s > me - 60 && s < me + 480;
      });
      this.past = this.all.filter(c => !c.hit && c.s > 0 && c.s <= me - 60 && c.s > me - 260);
    }
    // where a rider is, for the other devices: clock, path, s, d, speed, heading, lean, height over the road, flags
    pose(r) { return [+this.t.toFixed(3), Math.max(0, this.paths.indexOf(r.path)), +r.s.toFixed(2), +r.d.toFixed(2), +r.v.toFixed(1), +r.a.toFixed(3), +r.lean.toFixed(2), +(r.y - r.path.roadY(r.s)).toFixed(2), (r.boost > .3 ? 1 : 0) + (r.crash > 0 ? 2 : 0) + (r.inv > 0 ? 4 : 0) + (r.slide > .4 ? 8 : 0) + (r.kick > 0 ? 16 : 0) + (r.kickSide < 0 ? 32 : 0)]; }
    hear(r, p) {
      if (!Array.isArray(p)) return; const n = (v, a, b) => Number.isFinite(+v) ? clamp(+v, a, b) : 0, path = this.paths[n(p[1], 0, this.paths.length - 1) | 0], q = { t: n(p[0], -9, 5000), path, s: n(p[2], 0, path.len), d: n(p[3], -40, 40), v: n(p[4], 0, 150), a: n(p[5], -1.5, 1.5), lean: n(p[6], -1.2, 1.2), h: n(p[7], -80, 40), f: n(p[8], 0, 63) | 0 }; if (r.q && q.t <= r.q.t) return; r.q = q;
    }
    // put someone else's rider where it should be by now, from the last thing we heard
    follow(r, dt) {
      const q = r.q; if (r.gone || !q) { r.v = 0; r.boost = 0; return; }
      const age = clamp(this.t - q.t, 0, 1.2), k = q.path.at(q.s, this._o || (this._o = {})).k, go = q.v * Math.cos(q.a) / Math.max(.35, 1 - q.d * k), s = q.s + go * age, d = q.d + Math.sin(q.a) * q.v * Math.min(age, .35) * .8;
      if (r.path !== q.path || Math.abs(s - r.s) > 40) { r.path = q.path; r.s = s; r.d = d; } else { r.s += go * dt + (s - r.s - go * dt) * Math.min(1, dt * 7); r.d += (d - r.d) * Math.min(1, dt * 9); }
      r.v = q.v; r.a += (q.a - r.a) * Math.min(1, dt * 8); r.lean += (q.lean - r.lean) * Math.min(1, dt * 9); r.boost += ((q.f & 1) - r.boost) * Math.min(1, dt * 6); r.inv = q.f & 4 ? .2 : 0; r.slide = q.f & 8 ? 1 : 0; r.kickSide = q.f & 32 ? -1 : 1; r.kick = q.f & 16 ? r.kick > 0 ? Math.max(.05, r.kick - dt) : .4 : 0;
      if (q.f & 2) { if (!(r.crash > 0)) r.spin = 0; r.crash = .3; r.spin += r.v * dt * .35; } else if (r.crash > 0) { r.crash = 0; r.spin = 0; }
      const base = r.path.roadY(r.s); r.h = r.h === undefined ? q.h : r.h + (q.h - r.h) * Math.min(1, dt * 12); if (r.h < .05 && r.h > -1) r.h = 0; r.y = base + r.h; r.air = r.h > .25 ? r.air + dt : 0; r.pitch += (Math.atan((r.path.roadY(r.s + 2) - base) / 2) + (r.air ? .1 : 0) - r.pitch) * Math.min(1, dt * 8); r.tuck = 1;
      r.want = r.d; r.think = 0; r.vy = 0;
    }
    // somebody kicked or rammed a rider that this device moves
    struck(from, to, hard, side) {
      const r = this.riders.find(q => q.id === to); if (!r || !this.local(r) || r.crash > 0 || r.inv > 0 || this.state === 'count' || Math.abs(this.prog(from) - this.prog(r)) > 25) return;
      if (r.me) { if (this.state !== 'race') return; if (hard) this.crash(r, 'rider', from.name); else { r.d += side * .8; r.v = Math.max(8, r.v - 4); this.emit('kick', {}); } }
      else if (hard) this.topple(r); else { r.d += side * .8; r.want = r.d + side * 2; r.v -= 4; }
    }
    wrecked(id, v, side) { const c = this.all && this.all[id]; if (c && !c.hit && c.s > 0) this.launch(c, v, side, true); }

    fillTraffic() {
      if (this.net) { if (!this.all) this.sharedTraffic(); this.placeCars(); return; }
      const M = this.T.main, gapAt = s => M.gaps.some(g => s > g.s - 170 && s < g.s + 110), rampAt = s => M.ramps.find(r => !r.full && s > r.s - 90 && s < r.s + 110);
      const space = lerp(62, 42, this.C.k), lim = Math.min(this.T.finish + 120, this.prog(this.p) + 480);
      while (this.cursor < lim) {
        const s = this.cursor; this.cursor += space * (.55 + this.R() * .9);
        if (gapAt(s)) continue;
        const r = rampAt(s), one = this.def.oneway; let lane = this.R() * 4 | 0;
        const lanes = [-6.75, -2.25, 2.25, 6.75];
        if (r) { if (Math.abs(r.d) < 1) continue; lane = r.d > 0 ? (this.R() * 2 | 0) : 2 + (this.R() * 2 | 0); }
        const d = lanes[lane], dir = one || d > 0 ? 1 : -1, type = KINDS[this.R() * KINDS.length | 0];
        this.cars.push({ id: this.carSeq++, type, ...CARS[type], s, d, dir, v: dir > 0 ? 15 + this.R() * 9 + this.C.k * 6 : 13 + this.R() * 6, y: 0, hit: 0, near: 0, tint: this.R(), vx: 0, vy: 0, rot: 0, roll: 0 });
      }
      const back = this.prog(this.p) - 60;
      // traffic left far behind no longer matters to the race, but it is still drawn for anyone looking back
      for (const c of this.cars) if (c.s <= back && c.s > 0 && !c.hit) this.past.push(c); this.past = this.past.filter(c => c.s > back - 200 && c.s > 0);
      this.cars = this.cars.filter(c => c.s > back && c.s < this.T.main.len - 10 && !(c.hit && c.hit > 4));
    }

    step(dt, inp) {
      this.t += dt;
      if (this.state === 'count') {
        const was = Math.ceil(this.count - .6); this.count -= dt; const now = Math.ceil(this.count - .6);
        if (now !== was && now > 0 && now <= 3) this.emit('beep', { n: now });
        // hitting boost in the last beat before the lights gives a launch
        if (inp.boost && !this._pb) this.pressT = this.count - .6; this._pb = inp.boost;
        if (this.count <= .6) {
          this.state = 'race'; this.t = 0; this.emit('go');
          if (this.pressT !== undefined && this.pressT < .38 && inp.boost) { this.p.v = 30; this.emit('launch'); this.addStyle(150, 'Launch boost'); }
          for (const e of this.riders) if (!e.me) e.hold = this.R() * .35;
        }
        return;
      }
      this.stepPlayer(dt, inp);
      for (const e of this.riders) if (!e.me) { if (e.net || (!this.host && e.q && this.t - e.q.t < 2.5)) this.follow(e, dt); else this.stepRival(e, dt); }
      this.stepCars(dt); this.contacts(dt, inp);
      const place = r => r.done ? 1e6 - r.done : r.gone ? -1e6 : this.prog(r), order = this.riders.slice().sort((a, b) => place(b) - place(a));
      order.forEach((e, i) => e.rank = i + 1);
      if (this.state === 'race') {
        if (this.p.rank !== this.rank) { this.emit(this.p.rank < this.rank ? 'pass' : 'passed', { r: this.p.rank }); this.rank = this.p.rank; }
        if (!this.net) this.clock -= dt; const lo = Math.ceil(this.clock);
        if (lo !== this._lo && lo <= 5 && lo > 0) this.emit('low', { n: lo }); this._lo = lo;
        const pr = this.prog(this.p);
        if (pr >= this.T.checks[this.next]) {
          if (this.next === this.T.checks.length - 1) { this.p.done = this.t; this.rank = this.p.rank = 1 + this.riders.filter(e => !e.me && e.done && (!this.net || e.done < this.t)).length; this.finish('done'); }
          else { const add = Math.round(this.segTime(this.T.checks[this.next], this.T.checks[this.next + 1]) * .92 + 2); this.clock += add; this.next++; this.emit('check', { add: this.net ? 0 : add }); }
        } else if (this.clock <= 0) { this.clock = 0; this.finish('timeout'); }
      } else { this.endT += dt; if (this.net) this.rank = this.p.rank; }
      this.fillTraffic();
    }
    finish(how) { this.state = how; this.endT = 0; this.time = this.t; this.emit(how === 'done' ? 'finish' : 'timeout', { r: this.rank }); }
    addStyle(n, label) { if (this.state !== 'race') return; this.style += n; this.emit('style', { n, label }); }
    fuel(n) { this.p.nitro = Math.min(this.p.cap, this.p.nitro + n); }

    vertical(e, dt) {
      const g = e.path.ground(e.s, e.d), py = e.y;
      e.vy -= G * dt; const by = e.y + e.vy * dt;
      if (by > g + .04) { e.y = by; e.air += dt; }
      else {
        const hard = e.vy; e.y = g;
        if (e.air > .3) { if (e.me) { this.emit('land', { v: -hard, air: e.air }); if (e.air > .75) { this.tally.air++; this.bestAir = Math.max(this.bestAir, e.air); this.addStyle(Math.round(e.air * 120), e.air > 1.5 ? 'Massive air' : 'Big air'); this.fuel(e.air * 9); } } e.squash = Math.min(1, -hard / 14); }
        e.vy = clamp((g - py) / dt, -30, e.v * .3); e.air = 0;
      }
      const slope = (e.path.ground(e.s + 2, e.d) - e.path.ground(e.s - .5, e.d)) / 2.5;
      const tp = e.air > .08 ? clamp(e.vy / Math.max(20, e.v) * 1.1, -.35, .45) : Math.abs(slope) < 1 ? Math.atan(slope) : 0;
      e.pitch += (tp - e.pitch) * Math.min(1, dt * (e.air ? 4 : 12)); e.squash = (e.squash || 0) * Math.exp(-7 * dt);
    }
    advance(e, dt) {
      const o = e.path.at(e.s, this._o || (this._o = {})), ds = e.v * Math.cos(e.a) / Math.max(.35, 1 - e.d * o.k);
      e.s += ds * dt; e.d += e.v * Math.sin(e.a) * dt; return o.k * ds;
    }
    // Hand over between the main road and a shortcut. Returns true on a change.
    junction(e, enter) {
      const M = this.T.main, o = this._j || (this._j = {});
      const move = (path, q) => { const A = e.path.at(e.s, o).h + e.a; e.path = path; e.s = q.s; e.d = q.d; e.a = Track_wrap(A - path.at(q.s, o).h); return true; };
      if (!e.path.cut) {
        if (!enter) return false;
        for (const c of this.T.cuts) if (e.s > c.s0 + 20 && e.s < c.sSplit && e.d * c.side > M.w + .5) {
          M.pos(e.s, e.d, o); const q = c.path.nearest(o.x, o.z, 0, c.bSplit + 20);
          if (Math.abs(q.d) < c.path.w + .6) { move(c.path, q); if (e.me) { e.cutIn = 1; this.emit('cut', { kind: c.kind }); } return true; }
        }
        return false;
      }
      const c = e.path.cut;
      if (e.s > c.bMerge + 30 || (e.s < c.bSplit && e.d * -c.side > c.path.w + .8)) {
        const out = e.s > c.bMerge; c.path.pos(e.s, e.d, o); const q = M.nearest(o.x, o.z, c.s0 - 20, c.s1 + 40); move(M, q);
        if (out && e.me) { this.tally.cuts++; this.addStyle(200, 'Shortcut'); } return true;
      }
      return false;
    }
    limit(e, side) {
      const p = e.path;
      if (!p.cut) return Track_opening(this.T, e.s, side) || p.w + p.side - .5;
      const c = p.cut; if (side === -c.side && (e.s < c.bSplit || e.s > c.bMerge)) return 30;
      return p.w - .3;
    }

    stepPlayer(dt, inp) {
      const e = this.p, st = this.st, auto = this.state !== 'race';
      if (auto) inp = { steer: clamp(-e.d * .05 - e.a * 2, -1, 1), gas: this.state === 'done' ? .6 : 0, brake: this.state === 'done' ? 0 : .5 };
      if (e.inv > 0) e.inv -= dt; if (e.kick > 0) e.kick -= dt; if (e.boostT > 0) e.boostT -= dt;
      if (e.crash > 0) {
        e.crash -= dt; e.v *= Math.exp(-1.6 * dt); e.spin += e.v * dt * .35; this.advance(e, dt); e.d = clamp(e.d, -(e.path.w + 1), e.path.w + 1);
        const g = e.path.ground(e.s, e.d); if (!e.fell) { e.vy -= G * dt; e.y = Math.max(g, e.y + e.vy * dt); if (e.y <= g) e.vy = Math.abs(e.vy) * .3; } else e.y -= 20 * dt;
        if (e.crash <= 0) this.respawn(e);
        return;
      }
      const grounded = e.air < .06, want = inp.boost && e.nitro > 0 && !auto;
      if (want) { if (!e.boost) this.emit('boost'); e.nitro = Math.max(0, e.nitro - 15 * dt); e.boost = Math.min(1, e.boost + dt * 5); } else e.boost = Math.max(0, e.boost - dt * 4);
      const top = st.top * (auto ? .6 : 1) + e.boost * 17;
      let acc = 0;
      if (inp.gas > 0) acc += st.acc * inp.gas * Math.max(0, 1 - Math.pow(e.v / top, 2.2)) * 1.15;
      if (e.boost > 0) acc += 20 * e.boost * Math.max(0, 1 - Math.pow(e.v / (top + 3), 3));
      if (e.v > top) acc -= (e.v - top) * .55;
      if (!inp.gas) acc -= 3 + e.v * .05;
      if (inp.brake && grounded) acc -= st.stop * inp.brake;
      const off = Math.abs(e.d) > e.path.w + .4 && !e.path.cut; if (off && grounded) acc -= e.v * .10;
      // slipstream
      e.draft = 0; for (const r of this.riders) if (!r.me && r.path === e.path) { const q = r.s - e.s; if (q > 3 && q < 26 && Math.abs(r.d - e.d) < 1.5) e.draft = 1; }
      if (e.draft && inp.gas) acc += 3.2;
      e.v = Math.max(0, e.v + acc * dt * (grounded ? 1 : .35));
      // steering: brake or Slide while turning breaks the rear loose
      const slide = grounded && e.v > 22 && Math.abs(inp.steer) > .5 && (inp.brake || 0) > .2; e.slide = (e.slide || 0) + ((slide ? 1 : 0) - (e.slide || 0)) * Math.min(1, dt * 6);
      if (slide) { e.v += 15 * dt * (inp.gas ? 1 : 0); this.fuel(st.slideFuel * dt); e.slideT = (e.slideT || 0) + dt; } else { if (e.slideT > 1) this.addStyle(Math.round(e.slideT * 60), 'Power slide'); e.slideT = 0; }
      const grip = Math.min(1, e.v / 14) * (1 - .32 * clamp(e.v / 95, 0, 1)) * (1 + st.bite * e.slide) * (grounded ? 1 : .45);
      e.yawV += (inp.steer * st.yaw * grip - e.yawV) * Math.min(1, dt * 9);
      const curve = this.advance(e, dt);
      e.a += (e.yawV - curve * .55) * dt; if (Math.abs(inp.steer) < .1) e.a *= Math.exp(-3.2 * dt); else e.a *= Math.exp(-.7 * dt);
      e.a = clamp(e.a, -.75, .75); this.maxV = Math.max(this.maxV, e.v);
      this.junction(e, true);
      for (const sd of [-1, 1]) {
        const L = this.limit(e, sd); if (e.d * sd <= L) continue;
        const imp = e.v * Math.max(0, Math.sin(e.a * sd)); e.d = e.d * sd - L > 1.5 ? e.d - sd * 14 * dt : sd * L;
        if (imp > 21 && e.inv <= 0 && !e.boost) { this.crash(e, 'wall'); return; }
        if (imp > 1.2) { this.emit('scrape', { side: sd, v: imp }); e.v *= 1 - clamp(.02 + imp * .010, 0, .25); }
        if (e.a * sd > 0) e.a = -e.a * .35; if (e.a * sd > -.02) e.a = -.02 * sd;
        e.v *= Math.exp(-.35 * dt);
      }
      this.vertical(e, dt);
      const o = e.path.at(e.s, this._o); e.lean += (clamp(e.yawV * .62 + curve * .3, -.95, .95) - e.lean) * Math.min(1, dt * 9); e.tuck += ((inp.gas && !inp.brake ? 1 : 0) - e.tuck) * dt * 4;
      if (e.y < e.path.roadY(e.s) - 7) { e.fell = 1; this.crash(e, 'fall'); return; }
      // pickups
      for (const k of e.path.picks) {
        if (Math.abs(k.s - e.s) > 3 + e.v * dt || Math.abs(k.d - e.d) > 1.9) continue; const key = (e.path.cut ? this.T.cuts.indexOf(e.path.cut) + 1 : 0) + ':' + k.id;
        if (this.taken.has(key)) continue; if (Math.abs(e.path.roadY(k.s) + k.h - e.y - .9) > 2.6) continue;
        this.taken.add(key);
        if (k.type === 'bolt') { const isNew = !this.have.has(k.bolt); this.have.add(k.bolt); if (isNew) this.newBolts.push(k.bolt); this.fuel(40); this.emit('bolt', { isNew, n: this.have.size }); this.addStyle(isNew ? 500 : 100, isNew ? 'Hidden bolt' : 'Bolt'); }
        else { this.fuel(k.type === 'red' ? 62 : 27); this.tally.cans++; this.emit('can', { red: k.type === 'red' }); }
      }
      // action: kick a rival alongside, otherwise hop
      if (inp.act && !e.pa) {
        let best = null, bd = 9; for (const r of this.riders) if (!r.me && r.path === e.path && !r.gone && !(r.crash > 0) && !(r.ko > this.t) && Math.abs(r.s - e.s) < 4.5 && Math.abs(r.d - e.d) < 3.4 && Math.abs(r.y - e.y) < 2) { const q = Math.abs(r.d - e.d) + Math.abs(r.s - e.s) * .3; if (q < bd) { bd = q; best = r; } }
        if (best) { e.kick = .4; e.kickSide = Math.sign(best.d - e.d) || 1; best.hp = (best.hp === undefined ? 3 : best.hp) - (1 + this.st.tough * .5); if (this.local(best)) { best.d += e.kickSide * .8; best.want = best.d + e.kickSide * 2; best.v -= 4; } else if (best.hp > 0) this.out.push(['k', { to: best.id, k: 0, side: e.kickSide }]); if (best.hp <= 0) this.knock(best, 'Kicked ' + best.name); else this.emit('kick', {}); }
        else if (grounded && e.v > 12) { e.vy = 8.2; e.y += .06; this.emit('hop'); }
        else { e.kick = .4; e.kickSide = inp.steer < 0 ? -1 : 1; }
      }
      e.pa = inp.act;
    }
    crash(e, why, by) { e.crash = why === 'fall' ? 1.3 : Math.max(1.0, 1.75 - this.st.tough * .1); e.spin = 0; e.vy = why === 'fall' ? -10 : 6; e.v *= why === 'fall' ? .3 : .6; e.boost = 0; e.slideT = 0; this.emit('crash', { why, by }); }
    respawn(e) {
      if (e.fell) { const M = this.T.main, g = M.gaps.find(g => e.s > g.s - 20 && e.s < g.s + g.len + 20); if (g) e.s = g.s + g.len + 12; e.fell = 0; }
      e.crash = 0; e.spin = 0; e.d = clamp(e.d, -(e.path.w - 2), e.path.w - 2); e.a = 0; e.yawV = 0; e.lean = 0; e.vy = 0; e.air = 0; e.pitch = 0; e.y = e.path.ground(e.s, e.d); e.v = 24 + this.st.tough * 3; e.inv = 2.4;
      if (e.me) this.emit('respawn');
    }
    topple(r) { r.crash = 2.6; r.spin = 0; r.vy = 7; r.hp = 3; }
    // a rider on another device is told about it, and can't be knocked again until that has played out
    knock(r, label) { if (this.local(r)) this.topple(r); else { r.hp = 3; r.ko = this.t + 4; this.out.push(['k', { to: r.id, k: 1, side: 1 }]); } this.tally.knock++; this.addStyle(300, label); this.fuel(18); this.emit('knock', { s: r.s }); }

    stepRival(e, dt) {
      if (e.hold > 0) { e.hold -= dt; return; }
      if (e.crash > 0) {
        e.crash -= dt; e.v *= Math.exp(-1.5 * dt); e.spin += e.v * dt * .35; this.advance(e, dt); e.d = clamp(e.d, -(e.path.w + 1), e.path.w + 1);
        const g = e.path.roadY(e.s); e.vy -= G * dt; e.y = Math.max(g, e.y + e.vy * dt); if (e.y <= g) e.vy = Math.abs(e.vy) * .3;
        if (e.crash <= 0) { e.spin = 0; e.a = 0; e.v = 26; e.y = g; e.vy = 0; } return;
      }
      const P = this.prog(e), gap = P - this.lead(), M = this.T.main;
      // Rubber band: leaders ease off, stragglers press. It narrows late in the race so the finish is earned.
      const late = clamp(P / this.T.finish, 0, 1), band = gap > 0 ? -clamp(gap / 260, 0, 1) * lerp(.17, .09, late) : clamp(-gap / 380, 0, 1) * lerp(.10, .05, late);
      let tv = e.pace * (1 + band); if (e.done) tv *= .7;
      e.burn -= dt; if (e.burn < -6 - e.i && this.R() < .01) { e.burn = 1.4 + this.R(); } const b = e.burn > 0 && !e.done; if (b) tv += 9; e.boost += ((b ? 1 : 0) - e.boost) * Math.min(1, dt * 5);
      const k = Math.abs(e.path.at(e.s + 12, this._o).k); tv = Math.min(tv, 1.02 / Math.max(.004, k) * .55 + 18);
      e.v += clamp((tv - e.v) * 1.6, -14, (e.acc + (b ? 12 : 0)) * Math.max(.25, 1 - Math.pow(e.v / (tv + 22), 2))) * dt;
      e.think -= dt;
      if (e.think <= 0) {
        e.think = .22 + this.R() * .2;
        if (!e.path.cut) {
          if (this.R() < .07) e.want = (this.R() * 2 - 1) * 7;
          const clearAt = d => { let q = 1e9; for (const c of this.all || this.cars) if (!c.hit && c.s > e.s - 3 && Math.abs(c.d - d) < c.w + 1.3) q = Math.min(q, (c.s - e.s) / Math.max(8, e.v - c.v * c.dir)); return q; };
          if (clearAt(e.want) < 1.7 || clearAt(e.d) < 1) { let bq = -1, bd = e.want; for (const d of [-7.9, -4.5, 0, 4.5, 7.9]) { const q = Math.min(3, clearAt(d)) - Math.abs(d - e.d) * .12; if (q > bq) { bq = q; bd = d; } } e.want = bd; }
          for (const g of M.gaps) if (e.s > g.s - 120 && e.s < g.s) e.want = clamp(e.want, -6.5, 6.5);
          e.aim = null; if (e.cutter) for (const c of this.T.cuts) if (e.s > c.s0 - 60 && e.s < c.sSplit) e.aim = c;
        } else e.want = clamp(e.want, -1.5, 1.5);
      }
      const want = e.aim && !e.path.cut && e.s > e.aim.s0 ? e.aim.side * (M.w + 5) : e.aim && !e.path.cut ? e.aim.side * 6.5 : e.want;
      const dv = clamp((want - e.d) * 1.5, -11, 11); e.a += (Math.asin(clamp(dv / Math.max(18, e.v), -.5, .5)) - e.a) * Math.min(1, dt * 5);
      const curve = this.advance(e, dt); e.lean += (clamp(curve * .95 + dv * .035, -.9, .9) - e.lean) * Math.min(1, dt * 6);
      this.junction(e, !!e.aim); if (e.path.cut) { e.aim = null; }
      const L = e.path.cut ? e.path.w - 1 : (e.aim ? 40 : M.w + 1.5); if (!(e.path.cut && (e.s < e.path.cut.bSplit || e.s > e.path.cut.bMerge)) && Math.abs(e.d) > L) e.d += (Math.sign(e.d) * L - e.d) * Math.min(1, dt * 5);
      const inGap = e.path.gaps.find(g => e.s > g.s && e.s < g.s + g.len);
      if (inGap && e.y < e.path.roadY(e.s) + .1) { e.y = e.path.roadY(e.s) + .1; e.vy = 0; e.air += dt; } else { this.vertical(e, dt); if (inGap) e.y = Math.max(e.y, e.path.roadY(e.s)); }
      e.tuck = 1;
      if (!e.done && P >= this.T.finish) e.done = Math.max(.001, this.t);
    }

    stepCars(dt) {
      if (!this.net) for (const c of this.past) { c.s += c.v * c.dir * dt; c.y = this.T.main.roadY(c.s); if (this.T.main.gaps.some(g => c.s > g.s - 25 && c.s < g.s + g.len + 5)) c.s = -1e5; }
      const M = this.T.main;
      for (const c of this.cars) {
        if (c.hit) { c.hit += dt; c.vy -= 20 * dt; c.s += c.v * dt; c.d += c.vx * dt; c.h2 = (c.h2 || 0) + c.vy * dt; c.rot += c.wr * dt; c.roll += c.wl * dt; if (c.h2 < 0) { c.h2 = 0; c.vy = Math.abs(c.vy) * .35; c.v *= .7; c.vx *= .7; c.wl *= .5; c.wr *= .6; } c.y = M.roadY(c.s) + c.h2; continue; }
        if (this.net) { c.y = M.roadY(c.s); continue; }
        c.s += c.v * c.dir * dt; c.y = M.roadY(c.s);
        for (const g of M.gaps) if (c.s > g.s - 25 && c.s < g.s + g.len + 5) c.s = -1e5;
        for (const r of M.ramps) if (!r.full && c.s > r.s - 60 && c.s < r.s + 30 && Math.abs(c.d - r.d) < 4) c.d += (c.d > 0 ? -1 : 1) * 4 * dt;
      }
    }
    launch(c, v, side, told) { if (this.net && !told) this.out.push(['c', { id: c.id, v: +v.toFixed(1), side }]); c.hit = .001; c.v = v * .75; c.vx = side * (5 + this.R() * 7); c.vy = 8 + this.R() * 5; c.h2 = .1; c.wr = (this.R() - .5) * 9; c.wl = side * (3 + this.R() * 6); }

    contacts(dt) {
      const e = this.p; if (e.crash > 0) return;
      if (!e.path.cut) for (const c of this.cars) {
        if (c.hit) continue; const ds = c.s - e.s, dd = c.d - e.d, gx = Math.abs(dd) - c.w - .42, gz = Math.abs(ds) - c.l - 1.0, over = e.y - c.y > c.h - .25, rel = e.v - c.v * c.dir;
        if (gz < rel * dt && ds > -c.l - 1 && gx < 0 && !over) {
          const side = Math.sign(dd) || 1;
          if (this.state !== 'race') { this.launch(c, e.v, side); continue; }
          if (e.boost > .3 && (!c.big || this.st.smashAll)) { this.launch(c, e.v, side); e.v *= .965; this.tally.smash++; this.emit('smash', { s: c.s, d: c.d }); this.addStyle(c.big ? 250 : 120, c.big ? 'Flattened' : 'Smash'); }
          else if (e.inv > 0) { e.d -= side * 4 * dt; }
          else if (gx > -.55 || Math.abs(rel) < 15) { e.d -= side * (-gx + .05); e.a = -side * .06; if (gx <= -.55) e.v = Math.max(8, c.v * c.dir * .9); else e.v *= .93; this.emit('bump', {}); }
          else { this.launch(c, e.v * .4, side); c.vy *= .5; this.crash(e, 'car'); return; }
        } else if (!c.near && ds < 0 && ds > -c.l - 4 && !over) { c.near = 1; if (gx < 1.15 && rel > 16 && e.air < .2) { this.tally.near++; this.fuel(6); this.addStyle(c.dir < 0 ? 80 : 50, c.dir < 0 ? 'Head-on miss' : 'Near miss'); this.emit('whoosh', { side: Math.sign(dd) }); } }
        else if (!c.near && over && Math.abs(ds) < 2 && gx < 0) { c.near = 1; this.fuel(10); this.addStyle(150, 'Car jump'); }
      }
      for (let i = 0; i < this.riders.length; i++) for (let j = i + 1; j < this.riders.length; j++) {
        const a = this.riders[i], b = this.riders[j]; if (a.path !== b.path || a.gone || b.gone || !(this.local(a) || this.local(b)) || a.crash > 0 || b.crash > 0 || Math.abs(a.s - b.s) > 2.1 || Math.abs(a.d - b.d) > 1.05 || Math.abs(a.y - b.y) > 1.6) continue;
        const sd = Math.sign(b.d - a.d) || 1, ov = 1.05 - Math.abs(a.d - b.d);
        if (a.me && a.boost > .5 && b.s > a.s && a.v - b.v > 5 && !(b.inv > 0) && !(b.ko > this.t)) { this.knock(b, 'Rammed ' + b.name); continue; }
        const q = a.me ? .3 : .5; if (this.local(a)) a.d -= sd * ov * q; if (this.local(b)) b.d += sd * ov * (1 - q);
        if (a.me) { if (!this._bt || this.t - this._bt > .4) { this._bt = this.t; this.emit('bump', { soft: 1 }); } b.want = clamp(b.d + sd * 2.5, -8, 8); }
      }
    }
    result() {
      const won = this.state === 'done'; return { won, place: won ? this.rank : this.riders.length, style: this.style, time: this.time, tally: this.tally, newBolts: this.newBolts, bestAir: this.bestAir, maxV: this.maxV };
    }
  }
  const Track_wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const Track_opening = (T, s, side) => (typeof Track !== 'undefined' ? Track : require('./track.js')).opening(T, s, side);

  // A simple automatic rider, used for the title screen and for balance testing. skill 0..1
  function bot(r, skill) {
    const e = r.p, o = e.path.at(e.s + 8 + e.v * .25, {}), M = r.T.main;
    if (r._bw === undefined) { r._bw = e.d; r._bt2 = 0; }
    r._bt2 -= 1 / 60;
    let want = e.path.cut ? 0 : r._bw;
    if (!e.path.cut && r._bt2 <= 0) {
      r._bt2 = .12 + (1 - skill) * .35;
      const clearAt = d => { let q = 4; for (const c of r.cars) if (!c.hit && c.s > e.s - 4 && Math.abs(c.d - d) < c.w + 1.1) q = Math.min(q, (c.s - e.s) / Math.max(8, e.v - c.v * c.dir)); return q; };
      let bq = -9; for (const d of [-8, -6.5, -4.5, -2.3, 0, 2.3, 4.5, 6.5, 8]) { let q = clearAt(d) - Math.abs(d - e.d) * .1; for (const k of M.picks) if (k.s > e.s + 10 && k.s < e.s + 140 && Math.abs(k.d - d) < 1.5) q += .5 * skill; if (q > bq) { bq = q; r._bw = d; } }
      want = r._bw;
    }
    if (skill > .6 && !e.path.cut) for (const c of r.T.cuts) if (e.s > c.s0 - 50 && e.s < c.sSplit) want = c.side * (e.s > c.s0 ? M.w + 6 : 7);
    const ta = clamp((want - e.d) * .05, -.3, .3), steer = clamp((ta - e.a) * 5 + o.k * e.v * .55 / r.st.yaw * 1.3, -1, 1);
    const gapNear = M.gaps.some(g => e.s > g.s - 130 && e.s < g.s);
    const boost = e.nitro > 4 && (gapNear || (skill > .3 && (r._on ? e.nitro > 5 : e.nitro > e.cap * (.9 - skill * .5)))); r._on = boost;
    return { steer, gas: 1, brake: 0, boost, act: false };
  }
  return { Race, bot, CARS, G };
})();
if (typeof module !== 'undefined') module.exports = Sim;
