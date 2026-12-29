// Traffic: computer cars driving round the city's streets (inside the Beltway), keeping right, turning at
// crossings, and stopping for anything in front of them (you included). They're only near you: cars too
// far away disappear and new ones turn up elsewhere. Each player has their own traffic (it isn't shared).
//
// LaneDriver is the road-following driver; the police chase's getaway car uses it too, choosing its turns
// to run away from you.
//
// Emergency vehicles with their lights on (police, fire, ambulance): cars on the same road, both ways, pull to
// the side and stop until it's gone by, and cars on side roads wait at the corner.
import { Vehicle } from './vehicles.js?v=569453b';
import { CITY_LINES } from './layout.js?v=569453b';

const LINES = CITY_LINES.map((L) => L.c);
const W = Object.fromEntries(CITY_LINES.map((L) => [L.c, L.w]));
const EDGE = LINES[LINES.length - 1];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Heading of travel along an axis: 'x' roads run along x (z = c), 'z' roads along z (x = c). */
const headingOf = (axis, dir) => (axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI);
/** The point in the right-hand lane of road (axis, c) at distance t along it, going dir. */
function lanePoint(axis, c, dir, t) {
  const w = W[c] || 11, off = (w / 4) * (axis === 'x' ? dir : -dir);
  return axis === 'x' ? { x: t, z: c + off } : { x: c + off, z: t };
}

export class LaneDriver {
  /** seg: { axis, c, dir } (start on it at distance t). */
  constructor(v, seg, { speed = 12, flee = null } = {}) {
    this.v = v; this.seg = seg; this.turn = null; this.speed = speed; this.flee = flee;   // flee: () => {x, z} to run from
    this.stuck = 0; this.backT = 0; this.wait = 0; this.pulled = false; this.pk = 0; this.mergeT = 0; this.sig = 0;
    v.ai = v.ai || {}; v.ai.ctl = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  }
  _along() { return this.seg.axis === 'x' ? this.v.pos.x : this.v.pos.z; }
  /** The next crossing ahead (its coordinate along the road), or null at the edge. */
  _next() {
    const a = this._along(), d = this.seg.dir;
    let best = null;
    for (const c of LINES) if ((c - a) * d > 4 && (best === null || Math.abs(c - a) < Math.abs(best - a))) best = c;
    return best;
  }
  _chooseTurn(at) {
    const { axis, c, dir } = this.seg;
    const other = axis === 'x' ? 'z' : 'x';
    const opts = [];
    if (Math.abs(at) < EDGE - 1) opts.push({ axis, c, dir, straight: true });       // keep going
    for (const d of [1, -1]) { if (Math.abs(c) >= EDGE - 1 && Math.sign(c) === d) continue; opts.push({ axis: other, c: at, dir: d }); }
    // (on the Beltway at the edge you can only turn inward; and no U-turns)
    if (this.flee) {
      const p = this.flee(), v = this.v;
      const away = { x: v.pos.x - p.x, z: v.pos.z - p.z };
      opts.sort((a, b) => score(b) - score(a));
      function score(o) { const h = headingOf(o.axis, o.dir); return Math.sin(h) * away.x + Math.cos(h) * away.z + Math.random() * 40; }
      return opts[0];
    }
    const r = Math.random();
    const straight = opts.find((o) => o.straight);
    if (straight && r < 0.55) return straight;
    const turns = opts.filter((o) => !o.straight);
    return turns[Math.floor(Math.random() * turns.length)] || straight;
  }

  /** Emergency vehicles about? { pull: get over to the side, hold: how far until we must stop for a side road } */
  _yield(evs, a, nx) {
    const { axis, c: line, dir } = this.seg, half = (W[line] || 11) / 2, X = axis === 'x';
    let pull = false, hold = Infinity;
    for (const e of evs) {
      const ea = X ? e.x : e.z, ec = X ? e.z : e.x, ef = X ? e.fx : e.fz, eo = X ? e.fz : e.fx, reach = 60 + e.speed * 2;
      if (Math.abs(ec - line) < half + 3) {           // on our road: until it's well past us
        const rel = Math.abs(ef) > 0.5 ? (a - ea) * Math.sign(ef) : Math.abs(a - ea);
        if (rel > -12 && rel < reach + (this.pulled ? 30 : 0)) pull = true;
      } else if (nx !== null && Math.abs(ea - nx) < (W[nx] || 11) / 2 + 3 && Math.abs(eo) > 0.5) {      // coming along the road we're about to cross
        const to = (line - ec) * Math.sign(eo); if (to > -12 && to < reach) hold = Math.min(hold, Math.abs(nx - a) - (W[nx] || 11) / 2 - this.v.spec.length / 2 - 2.5);
      }
    }
    return { pull, hold: hold > -1 ? hold : Infinity };        // (already in the crossing: carry on through)
  }

  /** others: things to not drive into ([{ pos }]). Fills v.ai.ctl. */
  drive(dt, others, evs = []) {
    const v = this.v, c = v.ai.ctl, S = v.spec;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = fz, lz = -fx;
    c.handbrake = false;
    if (this.backT > 0) { this.backT -= dt; c.throttle = 0; c.brake = 1; c.steer = this.backSteer; return; }
    const { axis, c: line, dir } = this.seg;
    const a = this._along(), nx = this._next();
    let want = this.speed, tgt;
    if (this.turn) {
      // round the corner: aim a little way down the new road
      // (the crossing is where the new road meets ours: at our road's line coordinate along it)
      const T = this.turn;
      tgt = lanePoint(T.axis, T.c, T.dir, line + T.dir * 9); want = Math.min(want, 7.5);
      if (Math.abs(wrap(v.heading - headingOf(T.axis, T.dir))) < 0.35) { this.seg = { axis: T.axis, c: T.c, dir: T.dir }; this.turn = null; this.sig = 0; }
    } else {
      const dist = nx === null ? Infinity : Math.abs(nx - a);
      if (nx !== null && dist < (this.flee ? 13 : 32) && !this.decided) {
        const ch = this._chooseTurn(nx); this.decided = nx;
        if (!ch.straight) { this.pending = ch; this.sig = wrap(headingOf(ch.axis, ch.dir) - headingOf(axis, dir)) > 0 ? 1 : 2; }
      }
      if (this.decided !== undefined && this.decided !== null && Math.abs(this.decided - a) > 20 && (this.decided - a) * dir < 0) { this.decided = null; this.pending = null; this.sig = 0; }
      if (this.pending && dist < 13) want = Math.min(want, 7.5);
      if (this.pending && (nx === null || Math.abs(this.pending.c - a) < 6)) { this.turn = this.pending; this.pending = null; this.decided = null; }
      if (nx === null && !this.turn) want = Math.min(want, 4);
      tgt = lanePoint(axis, line, dir, a + dir * Math.max(8, Math.abs(v.speed) * 0.7));
      const w = W[line] || 11, y = evs.length ? this._yield(evs, a, nx) : NONE;
      const clear = !LINES.some((L) => Math.abs(L - a) < (W[L] || 11) / 2 + S.length / 2 + 1);       // (never stop in the middle of a crossing)
      if (this.pulled && !y.pull) this.mergeT = 1.6;
      this.pulled = y.pull;
      this.pk += clamp((y.pull && clear ? 1 : 0) - this.pk, -dt * 1.2, dt * 2);
      const side = (axis === 'x' ? 1 : -1) * dir, over = (w / 4 - 1.15) * this.pk;       // from the lane to the curb
      if (axis === 'x') tgt.z += side * over; else tgt.x += side * over;
      if (y.pull && clear) {
        const off = ((axis === 'x' ? v.pos.z : v.pos.x) - line) * side, short = w / 2 - 1.15 - off;
        want = short > 0.45 && dist > w / 2 + 6 ? Math.min(want, 5.5) : 0;
      }
      if (y.hold < 40) want = Math.min(want, Math.max(0, (y.hold - 0.5) * 0.7));
    }
    this.mergeT = Math.max(0, this.mergeT - dt);
    if (!this.flee) { const g = this.pulled ? 2 : this.sig || (this.mergeT > 0 ? 1 : 0); if (g !== v.signal) { v.signal = g; v.sigT = 0; } }
    // steer toward the target
    const dx = tgt.x - v.pos.x, dz = tgt.z - v.pos.z, D = Math.hypot(dx, dz) || 1;
    const alpha = Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz);
    c.steer = clamp(Math.atan((2 * Math.sin(alpha) / D) * S.wheelbase) / (S.steerMax / (1 + Math.abs(v.speed) * 0.035)), -1, 1);
    // something in front? stop for it
    let block = Infinity;
    for (const o of others) {
      if (o === v) continue;
      const rx = o.pos.x - v.pos.x, rz = o.pos.z - v.pos.z;
      if (Math.abs(rx) > 20 || Math.abs(rz) > 20) continue;
      const ahead = rx * fx + rz * fz, side = Math.abs(rx * lx + rz * lz);
      if (ahead > 0 && side < 2.3) block = Math.min(block, ahead - (o.spec ? o.spec.length / 2 : 0.5) - S.length / 2);
    }
    if (!this.flee && block < 12) want = Math.min(want, Math.max(0, (block - 2) * 1.2));
    c.throttle = v.speed < want - 0.5 ? 1 : v.speed < want ? 0.3 : 0;
    c.brake = v.speed > want + (want <= 0 ? 0.2 : 1) ? 1 : 0;
    if (want <= 0.1 && v.speed < 0.5) { c.brake = 0; c.handbrake = true; c.throttle = 0; }
    // stuck (crashed into something): back up a bit
    this.stuck = Math.abs(v.speed) < 1 && want > 2 ? this.stuck + dt : 0;
    if (this.stuck > 2) { this.stuck = 0; this.backT = 1.2; this.backSteer = -Math.sign(alpha || 1); }
  }
}

const NONE = { pull: false, hold: Infinity }, EMERGENCY = new Set(['police', 'fire', 'ambulance']);
const TYPES = ['suv', 'van', 'pickup', 'sports', 'suv', 'pickup', 'van', 'sports'];
const COLORS = [0x22252a, 0x8d99ae, 0x7f1d1d, 0x2d6a4f, 0xf4f5f7, 0x3a86ff, 0xe5383b, 0xffbe0b, 0x6c757d, 0x1d3557, 0xfb8500, 0x8338ec];

/** A random spot on a city street between rMin and rMax from (x, z): { axis, c, dir, x, z, heading } */
export function streetSpot(x, z, rMin, rMax) {
  for (let k = 0; k < 40; k++) {
    const axis = Math.random() < 0.5 ? 'x' : 'z', c = LINES[Math.floor(Math.random() * LINES.length)], dir = Math.random() < 0.5 ? 1 : -1;
    const t = (Math.random() * 2 - 1) * (EDGE - 15);
    const p = lanePoint(axis, c, dir, t);
    // not right in a crossing
    if (LINES.some((L) => Math.abs(L - t) < 12)) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < rMin || d > rMax) continue;
    return { axis, c, dir, x: p.x, z: p.z, heading: headingOf(axis, dir) };
  }
  return null;
}

export class Traffic {
  constructor(scene, { low = false } = {}) {
    this.scene = scene; this.cars = []; this.loose = []; this.ver = 0;      // loose: ones a tow truck has taken
     this.max = low ? 9 : 16;
    this.on = true; this.spawnT = 0;
  }
  update(dt, focus, all, person) {
    // too far: gone
    for (const d of [...this.cars]) {
      const v = d.v;
      if (Math.hypot(v.pos.x - focus.x, v.pos.z - focus.z) > 330 || (d.stuckT || 0) > 20) this._remove(d);
    }
    for (const v of [...this.loose]) if (!v.towedBy && Math.hypot(v.pos.x - focus.x, v.pos.z - focus.z) > 330) { this.scene.remove(v.group); this.loose.splice(this.loose.indexOf(v), 1); this.ver++; }
    const inCity = Math.abs(focus.x) < 640 && Math.abs(focus.z) < 640;
    this.spawnT -= dt;
    if (this.on && inCity && this.cars.length < this.max && this.spawnT <= 0) {
      this.spawnT = 0.3;
      const s = streetSpot(focus.x, focus.z, this.cars.length < this.max / 2 ? 60 : 140, 280);
      if (s && !all.some((o) => Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < 12)) {
        const v = new Vehicle(TYPES[Math.floor(Math.random() * TYPES.length)], this.scene, { x: s.x, z: s.z, heading: s.heading, color: COLORS[Math.floor(Math.random() * COLORS.length)] });
        v.wake(); v.traffic = true;
        const d = new LaneDriver(v, { axis: s.axis, c: s.c, dir: s.dir }, { speed: 10 + Math.random() * 5 });
        this.cars.push(d); this.ver++;
      }
    }
    const others = person ? [...all, { pos: person.pos }] : all;
    // emergency vehicles with their lights on (one that has parked, like at a fire, stops counting after a few seconds)
    const evs = [];
    for (const o of all) {
      if (!(o.siren > 0) || !EMERGENCY.has(o.spec.siren)) { o.stillT = 0; continue; }
      o.stillT = Math.abs(o.speed) < 1 ? (o.stillT || 0) + dt : 0; if (o.stillT > 6) continue;
      const k = o.speed < -0.5 ? -1 : 1; evs.push({ x: o.pos.x, z: o.pos.z, fx: Math.sin(o.heading) * k, fz: Math.cos(o.heading) * k, speed: Math.abs(o.speed) });
    }
    for (const d of this.cars) {
      d.drive(dt, others, evs);
      d.stuckT = Math.abs(d.v.speed) < 0.5 && !d.pulled ? (d.stuckT || 0) + dt : 0;
    }
  }
  _remove(d) { this.scene.remove(d.v.group); this.cars.splice(this.cars.indexOf(d), 1); this.ver++; }
  /** A tow truck has hooked this one: nobody's driving it any more. */
  hooked(v) { const d = this.cars.find((q) => q.v === v); if (!d) return; this.cars.splice(this.cars.indexOf(d), 1); v.ai = null; v.signal = 3; v.sigT = 0; this.loose.push(v); this.ver++; }
  get vehicles() { return [...this.cars.map((d) => d.v), ...this.loose]; }
}
