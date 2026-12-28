// One level: number clouds drift in, the ship lines up and fires, and the storm clears a little with each right answer.
import * as A from './art.js?v=e11594b'; import { pick, choices } from './math.js?v=e11594b'; import { logTry } from './save.js?v=e11594b'; import { play, setCombo } from './audio.js?v=e11594b';
const { lerp, clamp } = A, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CROSS = [Infinity, 20, 12, 7.5], pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor(on) { this.on = on; this.fx = new A.Sparks(); this.t = 0; this.W = 800; this.H = 600; this.phase = 'off'; this.shots = []; this.puffs = []; this.bolts = []; this.scroll = 0; }
  size(w, h) { this.W = w; this.H = h; this.s = clamp(Math.min(w / 950, h / 720), .42, 1.15); this.top = clamp(h * .11, 54, 92); this.bot = h - clamp(h * .2, 84, 168); this.sx = Math.max(w * .13, 108 * this.s + 8); }
  start(lv, kid) { Object.assign(this, { lv, kid, done: 0, misses: 0, combo: 0, best: 0, earned: 0, clear: 0, shots: [], puffs: [], bolts: [], recent: [], again: [], fx: new A.Sparks(), lane: 1, y: this.H / 2, x: -200, kick: 0, cool: 0, shake: 0, hurt: 0, flash: 0, helped: 0, row: 0, phase: 'intro', pt: 0, prob: null }); setCombo(0); this.on.hud(this); this.on.sign(null); this.on.banner(lv.boss ? 'Here comes the big one!' : lv.name, 1.5); play('thunder'); }
  get r() { const lh = (this.bot - this.top) / this.lv.lanes; return Math.min(lh * .4, this.W * .06 + 18, 80); }
  laneY(i) { const lh = (this.bot - this.top) / this.lv.lanes; return this.top + lh * (i + .5); }
  get bossR() { return Math.min(this.H * .17, this.W * .13); }
  get startX() { return this.lv.boss ? this.W - this.bossR * 2.3 : this.W - this.r * 1.9; }

  ask(same) {
    if (!same) { const back = this.again.findIndex((q) => q.at <= this.done + this.misses); this.prob = back >= 0 ? this.again.splice(back, 1)[0].p : pick(this.lv, this.kid.facts, this.recent.slice(-3)); this.recent.push(this.prob.key); this.tries = 0; this.waited = false; this.nums = choices(this.prob, this.lv.lanes); }
    this.asked = this.t; this.helped = 0; this.phase = 'ask'; this.pt = 0; const r = this.r;
    this.puffs = this.nums.map((n, i) => ({ n, lane: i, y: this.laneY(i), x: this.W + r * 2 + i * 20, home: this.startX - (i % 2) * r * .7 - Math.random() * r * .4, st: 'in', t: 0, tint: (i + this.done) % 4 }));
    this.on.sign(this.prob, false); this.on.asked(this.prob);
  }
  get cross() { return this.waited ? Infinity : CROSS[this.kid.speed] * (this.prob.total > 20 || this.prob.a > 20 ? 2.2 : this.prob.total > 10 || this.prob.a > 10 ? 1.35 : 1); }

  steer(d) { if (this.phase === 'bonus') return; const n = clamp(this.lane + d, 0, this.lv.lanes - 1); if (n !== this.lane) { this.lane = n; } }
  point(y) { this.py = y; if (this.phase === 'off' || this.phase === 'win') return; this.lane = clamp(Math.floor((y - this.top) / ((this.bot - this.top) / this.lv.lanes)), 0, this.lv.lanes - 1); }
  tap(x, y) { this.point(y); const p = this.puffs.find((q) => q.st === 'in' && Math.hypot(q.x - x, (q.y - y) * 1.1) < this.r * 1.5); if (p) { this.lane = p.lane; this.fire(); } }
  fire() { if ((this.phase !== 'ask' && this.phase !== 'reveal') || this.cool > 0) return; const p = this.puffs.find((q) => q.st === 'in' && q.lane === this.lane); if (!p || p.x > this.W) return; this.cool = .34; this.kick = 1; this.aimY = p.y; this.shots.push({ x: this.sx + 95 * this.s, y: p.y, kind: this.kid.gear.blaster, to: p }); play('shoot'); }
  rested() { for (const p of this.puffs) if (p.st === 'in') p.x = Math.max(p.x, p.home); this.helped = 1; } // back from Help

  hit(p) {
    if (p.st !== 'in') return; const r = this.r, right = p.n === this.prob.ans, ms = (this.t - this.asked) * 1000;
    if (this.phase === 'ask' && !this.tries) logTry(this.kid, this.prob.key, right, this.helped || this.waited ? null : ms);
    if (!right) { if (this.phase !== 'ask') return; this.tries++; this.misses++; this.row++; this.combo = 0; setCombo(0); play('miss'); p.st = 'flinch'; p.t = 0; for (const q of this.puffs) if (q !== p) { if (q.n === this.prob.ans) q.glow = 1; else { q.st = 'drop'; q.t = 0; } } this.fx.burst(p.x, p.y, 8, () => ({ col: '#9fb2c4', r: 7 * this.s, life: .5 }), 180); this.again.push({ p: this.prob, at: this.done + this.misses + 2 }); this.phase = 'reveal'; this.pt = 0; this.on.sign(this.prob, true, true); this.on.missed(this.row); this.on.hud(this); return; }
    const first = this.phase === 'ask'; p.st = 'gone'; this.pop(p.x, p.y, r); for (const q of this.puffs) if (q.st === 'in') { q.st = 'leave'; q.t = 0; }
    this.on.sign(this.prob, true); this.phase = 'got'; this.pt = 0;
    if (first) { this.row = 0; this.done++; this.combo++; this.best = Math.max(this.best, this.combo); this.kid.bolts++; this.earned++; setCombo(this.combo); play('pop', this.combo - 1); this.hurt = this.lv.boss ? .5 : 0; if (this.lv.boss) for (let i = 0; i < 9; i++) this.fx.add({ x: p.x, y: p.y, vx: (this.W - this.bossR - p.x) * 2.4, vy: (this.H * .45 - p.y) * 2.4 + (i - 4) * 26, col: A.PARTY[i % 6], kind: 'star', r: 11 * this.s, life: .42 }); this.fx.add({ x: p.x, y: p.y - r * .2, vy: -46, col: '#fff', kind: 'text', s: this.combo > 1 ? pickOne(['Yes!', 'Boom!', 'Nice!', 'Got it!', 'Zap!']) : 'Yes!', r: 46 * this.s, life: .9 }); }
    else { play('pop', 0); this.fx.add({ x: p.x, y: p.y, vy: -40, col: '#fff', kind: 'text', s: 'That’s the one!', r: 34 * this.s, life: 1.1 }); }
    this.on.hud(this);
  }
  pop(x, y, r) { const wild = Math.min(this.combo, 12), S = this.s; this.shake = calm ? 0 : 5 + wild; this.fx.add({ x, y, kind: 'ring', col: '#fff', r, life: .45 }); this.fx.burst(x, y, 16, () => ({ col: pickOne(['#fff', '#eaf6ff', '#ffe6d2']), r: r * (.14 + Math.random() * .22), life: .7, drag: 3 }), r * 9); this.fx.burst(x, y, 10 + wild * 4, (i) => ({ col: A.PARTY[i % 6], kind: wild > 3 && i % 3 === 0 ? 'star' : 'conf', r: (6 + Math.random() * 6) * S, g: 620 * S, life: 1.1 + Math.random() * .5, drag: 1 }), r * 11); }

  step(dt, hold = 0) {
    if (this.phase === 'off') return; this.t += dt; this.pt += dt; const { W, H, s, kid } = this, k = (v) => 1 - Math.exp(-dt * v), wild = Math.min(this.combo / 10, 1);
    this.cool -= dt; this.kick = Math.max(0, this.kick - dt * 7); this.shake = Math.max(0, this.shake - dt * 30); this.hurt = Math.max(0, this.hurt - dt); this.scroll += dt * (70 + wild * 210 + (this.phase === 'bonus' ? 330 : 0) + (this.phase === 'win' ? 260 : 0));
    this.clear = lerp(this.clear, this.phase === 'win' ? 1 : this.done / this.lv.need * .82, k(this.phase === 'win' ? 2.4 : 1.5));
    if (this.phase === 'intro' && this.pt > 1.2) this.ask();
    if (this.phase === 'got' && this.pt > .85) { if (this.done >= this.lv.need) this.win(); else if (this.combo && this.combo % 5 === 0 && this.tries === 0) this.bonus(); else this.ask(); }
    // the ship
    let ty = this.laneY(this.lane), tx = this.sx; if (this.phase === 'bonus') { this.fy = clamp((hold ? (this.py = null, this.fy + hold * dt * H * 1.1) : this.py ?? this.fy), this.top, this.bot); ty = this.fy; } if (this.phase === 'win') { tx = this.sx + W * .2 + Math.max(0, this.pt - 1.1) ** 2 * W * 1.6; ty = H * .45 - Math.sin(this.pt * 4) * H * .12; }
    const y0 = this.y; this.y = lerp(this.y, ty, k(this.phase === 'bonus' ? 14 : 16)); this.x = lerp(this.x, tx, k(4)); this.rot = lerp(this.rot || 0, clamp((this.y - y0) / Math.max(dt, .001) / 1600, -.35, .35), k(12));
    const tr = kid.gear.trail, bx = this.x - 100 * s, by = this.y + 4 * s, vx = -160 - wild * 260; if (Math.random() < dt * (26 + wild * 40)) this.fx.add(tr === 0 ? { x: bx, y: by, vx, vy: (Math.random() - .5) * 40, col: '#fff', a: .5, r: 7 * s, grow: 1.4, life: .7 } : tr === 1 ? { x: bx, y: by, vx, vy: (Math.random() - .5) * 90, col: pickOne(['#ffe066', '#fff', '#ffb84d']), kind: 'star', r: 9 * s, life: .9 } : tr === 2 ? { x: bx, y: by, vx: vx * 1.3, vy: (Math.random() - .5) * 60, col: pickOne(['#ff6b3f', '#ffb02e', '#ffe066']), r: 13 * s, life: .45 } : { x: bx, y: by, vx, col: '#fff', r: 3 * s, life: .5 });
    if (tr === 3) { (this.rb ||= []).unshift(this.y); this.rb.length = Math.min(this.rb.length, 34); }
    // clouds
    for (const p of this.puffs) { p.t += dt; p.y = lerp(p.y, this.laneY(p.lane), k(8)); if (p.st === 'in') { if (!p.set) { p.x = lerp(p.x, p.home, k(5)); if (p.x - p.home < 6) p.set = 1; } else if (this.phase === 'ask' && !this.shots.length) p.x -= (p.home - this.sx - 150 * s) / this.cross * dt; } }
    if (this.phase === 'ask' && this.puffs.some((p) => p.st === 'in' && p.x < this.sx + 95 * s + this.r)) { for (const p of this.puffs) { p.st = 'past'; p.t = 0; } this.phase = 'past'; this.pt = 0; this.waited = true; this.combo = 0; setCombo(0); play('past'); this.on.banner('Whoosh! Here they come again.', 1.3); this.on.hud(this); }
    if (this.phase === 'past' && this.pt > .9) this.ask(true);
    this.puffs = this.puffs.filter((p) => p.st === 'in' || (p.st !== 'gone' && p.t < .9));
    // shots
    for (const q of this.shots) { q.x += dt * Math.max(1500, W * 2.1); if (q.to) { q.y = lerp(q.y, q.to.y, k(20)); if (q.x >= q.to.x - this.r * .7) { q.dead = 1; this.hit(q.to); } } else for (const b of this.bolts) if (!b.dead && Math.abs(b.x - q.x) < 46 * s + dt * W && Math.abs(b.y - q.y) < 44 * s) { this.grab(b); q.dead = 1; break; } } this.shots = this.shots.filter((q) => !q.dead && q.x < W + 120);
    if (this.phase === 'bonus') { if (this.pt < 5.6 && (this.next -= dt) <= 0) { this.next = .2; const u = this.pt * 1.7; this.bolts.push({ x: W + 50, y: lerp(this.top + 24, this.bot - 24, clamp(.5 + .42 * Math.sin(u) + (Math.random() - .5) * .22)) }); } if (this.pt < 6.4 && (this.gun -= dt) <= 0) { this.gun = .17; this.kick = .7; this.shots.push({ x: this.x + 95 * s, y: this.y, kind: kid.gear.blaster }); play('shoot'); } if (this.pt > 7) { this.bolts = []; this.ask(); } }
    for (const b of this.bolts) { b.x -= dt * W * .42; if (!b.dead && Math.hypot(b.x - this.x, b.y - this.y) < 80 * s) this.grab(b); } this.bolts = this.bolts.filter((b) => !b.dead && b.x > -60);
    if (this.phase === 'win') { if (Math.random() < dt * 30) this.fx.add({ x: Math.random() * W, y: -20, vy: 160 + Math.random() * 120, vx: (Math.random() - .5) * 80, col: pickOne(A.PARTY), kind: 'conf', r: 9 * s, life: 3 }); if (this.pt > 2.3) { this.phase = 'over'; this.on.won(this.result); } }
    this.fx.step(dt);
  }
  grab(b) { b.dead = 1; this.kid.bolts++; this.earned++; play('coin', this.earned); this.fx.burst(b.x, b.y, 6, () => ({ col: '#ffd84d', kind: 'bolt', r: 9 * this.s, life: .5 }), 220); this.on.hud(this); }
  bonus() { this.phase = 'bonus'; this.pt = 0; this.next = .7; this.gun = .5; this.fy = this.y; this.py = null; this.puffs = []; this.on.sign(null); this.on.banner(`${this.combo} in a row! Grab the bolts!`, 1.8); play('surge'); }
  win() { this.phase = 'win'; this.pt = 0; this.puffs = []; this.on.sign(null); const acc = this.lv.need / (this.lv.need + this.misses), stars = acc >= .9 ? 3 : acc >= .7 ? 2 : 1, was = this.kid.levels[this.lv.id] || { stars: 0, plays: 0 }, prize = stars * 3; this.kid.bolts += prize; this.earned += prize; this.kid.levels[this.lv.id] = { stars: Math.max(was.stars, stars), plays: was.plays + 1 }; this.result = { stars, misses: this.misses, best: this.best, earned: this.earned, lv: this.lv, first: !was.plays }; setCombo(6); play('win'); this.on.saved(); this.on.banner(this.lv.world.night ? 'The stars are out!' : 'The sun is out!', 2); if (this.lv.boss) { this.pop(this.W - this.bossR * 1.2, this.H * .45, this.bossR); } }

  draw(c) {
    const { W, H, s, t } = this, wild = Math.min(this.combo / 10, 1); c.save(); if (this.shake > 0) c.translate((Math.random() - .5) * this.shake, (Math.random() - .5) * this.shake); A.sky(c, W, H, t, this.lv, this.clear, { scroll: this.scroll });
    const wow = this.phase === 'bonus' ? 1 : this.phase === 'over' ? 0 : wild; if (wow > .15 && !calm) { c.save(); c.translate(this.x, this.y); c.globalAlpha = wow * .17; for (let i = 0; i < 12; i++) { c.fillStyle = A.PARTY[i % 6]; const a = i / 12 * A.TAU + t * .35; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * W * 1.3, Math.sin(a) * W * 1.3); c.lineTo(Math.cos(a + .26) * W * 1.3, Math.sin(a + .26) * W * 1.3); c.fill(); } c.restore(); c.strokeStyle = `rgba(255,255,255,${wow * .5})`; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 16 * wow; i++) { const x = W - ((t * (900 + i * 70) + i * 317) % (W + 300)), y = (i * 173.3) % H; c.moveTo(x, y); c.lineTo(x + 90 + i * 6, y); } c.stroke(); }
    if (this.lv.boss && this.phase !== 'win' && this.phase !== 'over') { const left = 1 - this.done / this.lv.need; A.boss(c, W - this.bossR * (1.15 + .1 * (1 - left)), H * .43, this.bossR * (.62 + left * .38), t, this.hurt > 0, left); }
    if (this.kid.gear.trail === 3 && this.rb) A.PARTY.forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 6.5 * s; c.lineCap = 'butt'; c.beginPath(); this.rb.forEach((y, j) => c.lineTo(this.x - 98 * s - j * 7 * s, y + (i - 2.5) * 6 * s + Math.sin(j * .5 - t * 14) * j * .12 * s)); c.stroke(); });
    const r = this.r; for (const p of this.puffs) { const o = { t: t + p.lane, tint: p.tint, glow: p.glow && p.st === 'in', aim: p.st === 'in' && p.lane === this.lane && (this.phase === 'ask' || this.phase === 'reveal') }; let { x, y } = p; if (p.st === 'leave') { y -= p.t * p.t * H * 1.1; o.alpha = clamp(1.4 - p.t * 2); o.rot = p.t * .5; } if (p.st === 'drop' || p.st === 'flinch') { const q = p.st === 'flinch' ? Math.max(0, p.t - .35) : p.t; x += p.st === 'flinch' ? Math.sin(p.t * 40) * r * .12 * (1 - p.t) : 0; y += q * q * H * .7; o.alpha = clamp(1.3 - q * 2.2); o.sad = p.st === 'flinch'; } if (p.st === 'past') { x -= p.t * p.t * W * 1.6; o.alpha = clamp(1.5 - p.t * 1.6); } A.puff(c, x, y, r, p.n, o); }
    for (const b of this.bolts) A.boltCloud(c, b.x, b.y, 32 * s, t + b.y); for (const q of this.shots) { c.save(); c.translate(q.x, q.y); c.scale(s, s); A.shot(c, { x: 0, y: 0, kind: q.kind }, t); c.restore(); }
    A.ship(c, this.x, this.y, s, this.kid, t, { rot: this.rot, kick: this.kick }); this.fx.draw(c); c.restore();
  }
}
