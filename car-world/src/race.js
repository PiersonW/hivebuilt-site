// Racing at the Speedway (the track is in track.js, the buildings in speedway.js).
//
//   - Time trial: drive across the start line in anything and your lap is timed; best laps are kept per vehicle.
//   - Race: drive onto the red RACE pad. You and 3 computer drivers in the same kind of vehicle line up
//     on the grid, five red lights come on, and when they go out: GO. Three laps.
//   - Drag race: drive onto the yellow pad. You're staged in the left lane against a computer car in the
//     other; three ambers count down, go on green (leave early and it's a red light: you lose). An eighth of
//     a mile, with your reaction time, time (ET) and speed at the finish.
//   - With friends, the host starts the same races from the party screen (party.js runs the rules) and
//     everyone races in the Speedway's race cars.
//
// Computer drivers use the normal vehicle physics: they steer toward a point ahead on the track and
// keep to a speed worked out from how sharp each corner is. They ease off if they get far ahead of you.
import { Vehicle } from './vehicles.js?v=20261226b';
import { Person } from './person.js?v=20261226b';
import { CIRCUIT, LAP_LEN, STEP, LAPS, GRID, DRAG, PADS, PADDOCK, SPEEDWAY, TRACK_W, project, sFrom, at } from './track.js?v=20261226b';

const N = CIRCUIT.length;
const MPH = 0.44704;
const wrapd = (n) => { n = ((n % N) + N) % N; return n > N / 2 ? n - N : n; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmt = (t) => { if (t == null || !isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const inside = (x, z) => x > SPEEDWAY.x0 && x < SPEEDWAY.x1 && z > SPEEDWAY.z0 && z < SPEEDWAY.z1;

/** Follows a car round the circuit: how far it's gone (prog, in metres from the start line), and
 *  whether it's on the track. Short cuts across the grass don't count. */
export class Tracker {
  constructor(x, z, behind = false) {
    const p = project(x, z);
    this.i = p.i; this.d = p.d; this.dist = p.dist; this.off = false; this.lost = false;
    this.prog = sFrom(p.i);
    if (behind && this.prog > LAP_LEN / 2) this.prog -= LAP_LEN;
  }
  update(x, z) {
    let p = project(x, z, this.i, 30);
    if (p.dist > 20) {
      const g = project(x, z);
      if (g.dist > TRACK_W / 2 + 14) { this.off = true; this.dist = g.dist; return; }
      if (Math.abs(wrapd(g.i - this.i)) * STEP > 90) { this.off = this.lost = true; this.dist = g.dist; return; }
      p = g;
    }
    this.prog += wrapd(p.i - this.i) * STEP;
    this.i = p.i; this.d = p.d; this.dist = p.dist; this.off = false; this.lost = false;
  }
}

// how fast each kind of vehicle can take each bit of the track (and brake in time for the next corner)
const profiles = {};
function profile(spec) {
  if (profiles[spec.name]) return profiles[spec.name];
  const v = CIRCUIT.map((p) => Math.min(spec.max, Math.sqrt((spec.lat * 0.8) / Math.max(1e-4, Math.abs(p.k)))));
  const dec = spec.brake * 0.5;
  for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) { const nx = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * dec * STEP)); }
  return (profiles[spec.name] = v);
}

const AI_COLORS = [0x3a86ff, 0x2ec4b6, 0xff006e, 0x8338ec, 0xfb5607, 0x06d6a0];
const AI_NAMES = ['Blue', 'Teal', 'Pink', 'Purple', 'Orange', 'Mint'];

export class Racing {
  /** hooks: { flash(text, t), beep(f, dur), board(lines) } */
  constructor({ scene, sw, hooks }) {
    this.scene = scene; this.sw = sw; this.hooks = hooks;
    this.run = null;          // the race going on (see startCircuit / startDrag)
    this.ais = [];            // the computer drivers' vehicles (main.js drives their physics)
    this.tt = null;           // time trial
    this.best = {};
    try { this.best = JSON.parse(localStorage.getItem('carworld:bestlaps') || '{}'); } catch {}
    this.padCool = 0;
    this.view = null;         // what the HUD shows of the lights: { kind: 'f1', on } | { kind: 'tree', ... }
  }

  get active() { return !!this.run; }
  /** True while racers must wait on the grid (the red lights). */
  get hold() { const r = this.run; return !!(r && r.kind === 'circuit' && !r.go); }
  /** Race progress (for friends' positions). */
  get progress() { const r = this.run; return r && r.kind === 'circuit' && r.me ? r.me.tr.prog : null; }

  /** Is this vehicle on a pad? Returns 'race' | 'drag' | null. */
  padAt(v) {
    if (this.run || this.padCool > 0) return null;
    for (const k of Object.keys(PADS)) { const p = PADS[k]; if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < p.r) return k; }
    return null;
  }

  // ---------------------------------------------------------------- computer drivers
  _addAI(type, spot, k) {
    const v = new Vehicle(type, this.scene, { x: spot.x, z: spot.z, heading: spot.heading, color: AI_COLORS[k % AI_COLORS.length] });
    v.wake();
    v.ai = { ctl: { throttle: 0, brake: 0, steer: 0, handbrake: true }, name: AI_NAMES[k % AI_NAMES.length], skill: 1, lane: 0, stuck: 0 };
    if (v.parts.seat) { const p = new Person(this.scene, { shirt: AI_COLORS[k % AI_COLORS.length] }); p.sitOn(v); v.ai.rider = p; }
    this.ais.push(v);
    return v;
  }
  _clearAIs() {
    for (const v of this.ais) { this.scene.remove(v.group); if (v.trailer) this.scene.remove(v.trailer.group); }
    this.ais = [];
  }

  /** Steer round the circuit. */
  _driveCircuit(v, r, dt, playerProg) {
    const S = v.spec, A = v.ai, c = A.ctl, prof = profile(S);
    r.tr.update(v.pos.x, v.pos.z);
    const spd = Math.abs(v.speed);
    const look = clamp(5 + spd * 0.5, 7, 28), ahead = Math.round(look / STEP);
    const t = CIRCUIT[(r.tr.i + ahead) % N];
    const tx = t.x + t.nx * A.lane, tz = t.z + t.nz * A.lane;
    this._steerTo(v, tx, tz);
    let vt = Infinity;
    for (let k = 0; k <= ahead; k += 2) vt = Math.min(vt, prof[(r.tr.i + k) % N]);
    // ease off when far ahead of you, push a bit when behind
    const rubber = playerProg == null ? 1 : clamp(1 - (r.tr.prog - playerProg) / 500, 0.72, 1.05);
    vt *= A.skill * rubber;
    if (r.fin != null) vt = Math.min(vt, 10);
    c.handbrake = false;
    c.throttle = v.speed < vt - 0.4 ? 1 : v.speed < vt ? 0.3 : 0;
    c.brake = v.speed > vt + 1.2 ? 1 : 0;
    // stuck (spun round, against a tire wall): put it back on the track
    A.stuck = spd < 1.5 ? A.stuck + dt : 0;
    if (A.stuck > 2.5 || r.tr.off) { const p = CIRCUIT[r.tr.i]; v.resetTo(p.x + p.nx * A.lane, p.z + p.nz * A.lane, p.heading); A.stuck = 0; r.tr.off = false; }
  }

  _steerTo(v, tx, tz) {
    const S = v.spec, c = v.ai.ctl;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = fz, lz = -fx;
    const dx = tx - v.pos.x, dz = tz - v.pos.z, D = Math.hypot(dx, dz) || 1;
    const alpha = Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz);
    const ang = Math.atan((2 * Math.sin(alpha) / D) * S.wheelbase);
    c.steer = clamp(ang / (S.steerMax / (1 + Math.abs(v.speed) * 0.035)), -1, 1);
  }

  // ---------------------------------------------------------------- the circuit race
  /** Start a race in vehicle v. Solo: 3 computer drivers, you at the back of the grid.
   *  Party: { party: true, slot, others: () => [{ prog, fin }] } (the host's countdown sets the lights). */
  startCircuit(v, { party = false, slot = 3, others = null } = {}) {
    this.end(true);
    const g = GRID[slot];
    v.resetTo(g.x, g.z, g.heading);
    const r = { kind: 'circuit', party, v, t: 0, go: false, goAt: party ? 9 : 7 + Math.random(), lit: 0, racers: [], others, fin: null, place: null, laps: [], lapStart: 0, doneT: 0 };
    r.me = { tr: new Tracker(g.x, g.z, true), lap: 0 };
    if (!party) {
      const skills = [0.97, 0.92, 0.87];
      for (let k = 0; k < 3; k++) {
        const ai = this._addAI(v.type, GRID[k], k);
        ai.ai.skill = skills[k]; ai.ai.lane = [-1.5, 1.5, 0][k];
        const tr = new Tracker(GRID[k].x, GRID[k].z, true);
        r.racers.push({ v: ai, tr, fin: null });
      }
    }
    this.run = r;
    this.view = { kind: 'f1', on: 0 };
    this.hooks.flash('🏁 Go when the red lights go out!', 3);
  }

  /** Party: the host's countdown (seconds until GO). */
  syncCountdown(hold) {
    const r = this.run; if (!r || r.go) return;
    const want = r.t + hold;
    if (Math.abs(want - r.goAt) > 0.15) r.goAt = want;
  }

  _circuit(dt, v) {
    const r = this.run;
    r.t += dt;
    if (!r.go) {
      // five red lights, one a second; when they all go out, GO
      const lit = clamp(Math.floor(r.t - (r.goAt - 6.5)), 0, 5);
      if (lit > r.lit) { r.lit = lit; this.hooks.beep(440, 0.25); }
      if (r.t >= r.goAt) { r.go = true; r.clock = 0; r.lapStart = 0; this.hooks.beep(880, 0.6); this.hooks.flash('GO! GO! GO!', 1.5); this.view = { kind: 'f1', on: 0, go: true }; }
      else this.view = { kind: 'f1', on: r.lit };
      for (const x of r.racers) Object.assign(x.v.ai.ctl, { throttle: 0, brake: 0, steer: 0, handbrake: true });   // (brake at a standstill would reverse)
      return;
    }
    r.clock += dt;
    if (r.clock > 2) this.view = null;
    // you
    const me = r.me;
    me.tr.update(v.pos.x, v.pos.z);
    const lapNow = Math.floor(me.tr.prog / LAP_LEN);
    if (r.fin == null && lapNow > me.lap) {
      me.lap = lapNow;
      if (lapNow >= 1) {
        const lt = r.clock - r.lapStart; r.laps.push(lt); r.lapStart = r.clock;
        this._saveBest(v, lt);
        if (lapNow >= LAPS) this._finishMe();
        else this.hooks.flash(lapNow === LAPS - 1 ? `🏁 Final lap! (last lap ${fmt(lt)})` : `Lap ${lapNow + 1} of ${LAPS} · last lap ${fmt(lt)}`, 2.5);
      }
    }
    // the computer drivers
    for (const x of r.racers) {
      this._driveCircuit(x.v, x, dt, me.tr.prog);
      if (x.fin == null && x.tr.prog >= LAPS * LAP_LEN) x.fin = r.clock;
    }
    if (r.fin != null) {
      r.doneT += dt;
      if (r.doneT > 9) this.end();
    }
  }

  _finishMe() {
    const r = this.run;
    r.fin = r.clock;
    r.place = this._place();
    this.hooks.event?.('race_finish'); if (r.place === 1) this.hooks.event?.('race_win');
    this.hooks.flash(r.place === 1 ? '🏆 You won!' : `You finished ${ord(r.place)}!`, 5);
    this.onFinish?.(r.fin, r.place);
  }

  /** Where you are in the race (1 = winning). */
  _place() {
    const r = this.run;
    const mine = { prog: r.me.tr.prog, fin: r.fin };
    const all = [mine, ...r.racers.map((x) => ({ prog: x.tr.prog, fin: x.fin })), ...(r.others ? r.others() : [])];
    all.sort((a, b) => {
      const af = a.fin != null, bf = b.fin != null;
      if (af && bf) return a.fin - b.fin;
      if (af !== bf) return af ? -1 : 1;
      return b.prog - a.prog;
    });
    return all.indexOf(mine) + 1;
  }

  _saveBest(v, lt) {
    const k = v.type;
    if (!this.best[k] || lt < this.best[k]) {
      const had = this.best[k];
      this.best[k] = lt;
      try { localStorage.setItem('carworld:bestlaps', JSON.stringify(this.best)); } catch {}
      return had ? 'new' : 'first';
    }
    return null;
  }

  // ---------------------------------------------------------------- drag racing
  /** Line up on the drag strip in vehicle v. Solo: a computer car in the other lane.
   *  Party: { party: true, lane, greenIn (s), solo (no friend in the other lane) } */
  startDrag(v, { party = false, lane = 0, greenIn = 4, vsAI = !party } = {}) {
    this.end(true);
    const stage = (veh, ln) => veh.resetTo(DRAG.lanes[ln], DRAG.start - veh.spec.length / 2 - 0.25, 0);
    stage(v, lane);
    const r = { kind: 'drag', party, v, t: 0, greenAt: greenIn, ambers: 0, green: false, cars: [{ v, lane, me: true }], result: null, doneT: 0, beeped: 0 };
    if (vsAI) {
      const ai = this._addAI(v.type, { x: DRAG.lanes[1 - lane], z: 0, heading: 0 }, Math.floor(Math.random() * 6));
      stage(ai, 1 - lane);
      ai.ai.rt = 0.16 + Math.random() * 0.3;
      r.cars.push({ v: ai, lane: 1 - lane, ai: true });
    }
    this.run = r;
    this.view = { kind: 'tree', lane, ambers: 0, green: false, red: false };
    this.hooks.flash('🚦 Go on GREEN! Too early = red light', 3);
    this._board(['DRAG RACE', vsAI ? 'You vs Computer' : 'Get ready…', 'Wait for green!']);
  }

  syncGreen(greenIn) { const r = this.run; if (!r || r.kind !== 'drag' || r.green) return; const want = r.t + greenIn; if (Math.abs(want - r.greenAt) > 0.15) r.greenAt = want; }

  _drag(dt) {
    const r = this.run;
    r.t += dt;
    // the tree: three ambers half a second apart, then green
    const ambers = clamp(Math.floor((r.t - (r.greenAt - 1.5)) / 0.5) + 1, 0, 3);
    if (ambers > r.ambers) { r.ambers = ambers; this.hooks.beep(520, 0.15); }
    if (!r.green && r.t >= r.greenAt) { r.green = true; this.hooks.beep(990, 0.45); }
    for (const c of r.cars) {
      const v = c.v, front = v.pos.z + v.spec.length / 2;
      c.staged = front > DRAG.start - 0.7 && front < DRAG.start + 0.3;
      c.pre = front > DRAG.start - 2.5 && front < DRAG.start + 0.3;
      if (c.ai) {
        const A = v.ai, go = r.t >= r.greenAt + A.rt && !r.result?.aborted;
        this._steerTo(v, DRAG.lanes[c.lane], v.pos.z + 25);
        A.ctl.throttle = go && c.fin == null ? 1 : 0;
        A.ctl.brake = c.fin != null && v.speed > 1 ? 0.7 : 0;
        A.ctl.handbrake = !go || (c.fin != null && v.speed <= 1);
      }
      if (c.left == null && front > DRAG.start + 0.05) {
        c.left = r.t;
        if (r.t < r.greenAt) { c.red = true; if (c.me) { this.hooks.beep(180, 0.6); this.hooks.flash('🔴 RED LIGHT! You left before green.', 3); } }
        c.rt = r.t - r.greenAt;
      }
      if (c.left != null && c.fin == null && front >= DRAG.finish) {
        c.fin = r.t; c.et = c.fin - c.left; c.mph = Math.abs(v.speed) / MPH;
        if (c.me) this.onDrag?.({ rt: c.rt, et: c.et, mph: c.mph, red: !!c.red, tot: c.fin - r.greenAt });
      }
    }
    const me = r.cars.find((c) => c.me), opp = r.cars.find((c) => !c.me);
    this.view = { kind: 'tree', lane: me.lane, ambers: r.green ? 0 : r.ambers, green: r.green && !me.red, red: !!me.red, staged: me.staged };
    // a winner
    if (!r.result) {
      const done = me.fin != null && (!opp || opp.fin != null);
      const late = me.fin != null && r.t - me.fin > 6;
      const afk = me.left == null && r.t > r.greenAt + 12;
      if (afk) { r.result = { aborted: true }; this.hooks.flash('Drag race over: you never left the line!', 3); this._board(['DRAG RACE', 'No run']); }
      else if (done || late) {
        let line = '';
        if (!opp) line = me.red ? '🔴 Red light!' : `Your time: ${(me.fin - r.greenAt).toFixed(3)} s`;
        else {
          const meWins = me.red && !opp.red ? false : opp.red && !me.red ? true : opp.fin == null ? true : me.fin <= opp.fin;
          const by = opp.fin != null ? Math.abs(me.fin - opp.fin).toFixed(2) : null;
          line = meWins ? `🏆 You win${by && !opp.red ? ` by ${by} s` : ''}!` : opp.red ? '' : `Computer wins${by ? ` by ${by} s` : ''}`;
          if (me.red) line = '🔴 Red light: you lose!';
          else if (opp.red && !me.red) line = '🏆 You win! The computer red-lit.';
        }
        r.result = { line };
        if (line.startsWith('🏆')) this.hooks.event?.('drag_win');
        if (line) this.hooks.flash(line, 4);
        this._board(['DRAG RACE', `YOU  ${me.et.toFixed(2)}s ${Math.round(me.mph)}mph${me.red ? ' RED' : ''}`, opp && opp.fin != null ? `${opp.ai ? 'CPU' : 'OPP'}  ${opp.et.toFixed(2)}s ${Math.round(opp.mph)}mph${opp.red ? ' RED' : ''}` : '', `RT ${me.rt.toFixed(3)}`]);
      }
    } else {
      r.doneT += dt;
      if (r.doneT > 7 && !r.party) this.end();
    }
  }

  _board(lines) { this.hooks.board?.(lines); }

  // ---------------------------------------------------------------- every frame
  /** v: the vehicle you're driving (or null). */
  update(dt, v) {
    this.padCool = Math.max(0, this.padCool - dt);
    const r = this.run;
    if (r) {
      // left the vehicle or the Speedway: the race is off
      if (!v || v !== r.v || !inside(v.pos.x, v.pos.z)) { this.hooks.flash(r.kind === 'drag' ? 'Drag race over' : 'Race cancelled', 2.5); this.end(); return; }
      if (r.kind === 'circuit') this._circuit(dt, v); else this._drag(dt);
      return;
    }
    // time trial: any lap of the circuit in anything
    if (!v || !inside(v.pos.x, v.pos.z)) { this.tt = null; return; }
    if (!this.tt) { const p = project(v.pos.x, v.pos.z); if (p.dist < TRACK_W / 2 + 4) this.tt = { tr: new Tracker(v.pos.x, v.pos.z), lap: null, t: 0, start: null, type: v.type }; else return; }
    const tt = this.tt;
    if (tt.type !== v.type) { this.tt = null; return; }
    tt.t += dt;
    tt.tr.update(v.pos.x, v.pos.z);
    if (tt.tr.off && tt.tr.dist > 60) { this.tt = null; return; }
    if (tt.tr.lost && tt.start != null) { tt.start = null; this.hooks.flash('Lap not counted: stay on the track!', 2); }
    const lapNow = Math.floor(tt.tr.prog / LAP_LEN);
    if (tt.lap == null) tt.lap = lapNow;
    if (lapNow > tt.lap) {
      if (tt.start != null) {
        const lt = tt.t - tt.start, was = this.best[v.type], b = this._saveBest(v, lt);
        this.hooks.event?.('lap');
        this.hooks.flash(b === 'new' ? `⏱ New best lap! ${fmt(lt)} (was ${fmt(was)})` : b === 'first' ? `⏱ Lap ${fmt(lt)}` : `⏱ Lap ${fmt(lt)} · best ${fmt(this.best[v.type])}`, 3);
      }
      tt.start = tt.t;
    } else if (lapNow < tt.lap) tt.start = null;      // backwards over the line
    tt.lap = lapNow;
  }

  /** Stop the race (and take the computer cars away). */
  end(quiet = false) {
    if (this.run && !quiet) this.padCool = 3;
    this.run = null; this.view = null;
    this._clearAIs();
  }

  /** For the HUD banner: { title, sub } or null. */
  status(v) {
    const r = this.run;
    if (r && r.kind === 'circuit') {
      if (!r.go) return { title: '🏁 Wait for the lights to go out…', sub: `${LAPS} laps · ${r.party ? 'race your friends' : 'vs 3 computer drivers'}` };
      const place = r.fin != null ? r.place : this._place(), total = 1 + r.racers.length + (r.others ? r.others().length : 0);
      if (r.fin != null) return { title: place === 1 ? '🏆 You won!' : `Finished ${ord(place)} of ${total}`, sub: `Time ${fmt(r.fin)} · best lap ${fmt(Math.min(...r.laps))}` };
      const lap = clamp(r.me.lap + 1, 1, LAPS);
      return { title: `Lap ${lap}/${LAPS} · ${ord(place)} of ${total} · ${fmt(r.clock)}`, sub: r.me.tr.lost ? '⚠️ Go back to the track!' : `This lap ${fmt(r.clock - r.lapStart)}${this.best[v?.type] ? ` · best ${fmt(this.best[v.type])}` : ''}` };
    }
    if (r && r.kind === 'drag') {
      const me = r.cars.find((c) => c.me);
      if (r.result) return { title: r.result.line || 'Drag race', sub: me.fin != null ? `RT ${me.rt.toFixed(3)} · ET ${me.et.toFixed(2)} s · ${Math.round(me.mph)} mph` : '' };
      if (!r.green) return { title: '🚦 Wait for green…', sub: me.staged ? 'Staged ✔' : 'Roll up to the line' };
      return { title: me.red ? '🔴 Red light!' : '🟢 GO!', sub: `${fmt(r.t - r.greenAt)}` };
    }
    if (this.tt && v) {
      const tt = this.tt, b = this.best[v.type];
      return { title: tt.start != null ? `⏱ ${fmt(tt.t - tt.start)}` : '⏱ Cross the start line to time a lap', sub: b ? `Best lap in the ${v.spec.name}: ${fmt(b)}` : 'Time trial' };
    }
    return null;
  }

  /** R pressed at the Speedway: back onto the track (or the drag strip). Returns true if handled. */
  reset(v) {
    if (!inside(v.pos.x, v.pos.z)) return false;
    const r = this.run;
    if (r && r.kind === 'drag') return true;      // (no resets in a drag race)
    const tr = r && r.kind === 'circuit' ? r.me.tr : null;
    const p = tr ? CIRCUIT[tr.i] : CIRCUIT[project(v.pos.x, v.pos.z).i];
    if (!tr && v.pos.x < PADDOCK.x1) return false;      // (paddock / drag strip: back to the road outside)
    v.resetTo(p.x, p.z, p.heading);
    if (tr) { tr.i = project(p.x, p.z, tr.i).i; }
    return true;
  }
}

export { at, LAPS };
