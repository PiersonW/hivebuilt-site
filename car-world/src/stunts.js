// What happens in the Monster Arena (arena.js builds it, arenamap.js has its shape):
//
//   - Stunts: in any vehicle on the arena floor, big air scores points (how long and how high you flew),
//     and so does crushing a junk car with a monster truck. Crushed cars pop back after a while.
//   - Demolition derby: drive onto the DERBY pad in the pits. You and 5 computer derby cars start round the
//     floor facing the middle; 3, 2, 1, BASH! Every hit does damage (less if it lands on your front or
//     back bumper, more on your doors). Smoke means you're hurt; at zero you're out. Last car running wins.
//   - With friends (party.js runs the rules): the host can start a Derby (everyone in a derby car) or
//     Stunts (everyone in a monster truck, 2 minutes, most points wins).
import * as THREE from 'three';
import { Vehicle, impacts } from './vehicles.js?v=20261226b';
import { A, R, STRAIGHT, GATE, JUNK, JUNK_H, CRUSHED_H, DERBY_PAD, inArena, onFloor, junkAt, dirtHeight, derbySpots } from './arenamap.js?v=20261226b';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DERBY_TIME = 150;
const AI_COLORS = [0x3a86ff, 0x2ec4b6, 0xff006e, 0x8338ec, 0xfb5607, 0x06d6a0, 0xffbe0b];
const AI_NAMES = ['Blue', 'Teal', 'Pink', 'Purple', 'Orange', 'Mint', 'Yellow'];
const fmtT = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const onArenaFloor = (v) => inArena(v.pos.x, v.pos.z) && onFloor(v.pos.x - A.x, v.pos.z - A.z);

/** A pile of derby cars can shove one into the wall and out the other side: put it back in (the gate stays open). */
function keepIn(v) {
  const u = v.pos.x - A.x, w = v.pos.z - A.z, m = R - 0.8;
  if (w < 0 && u > GATE.u0 - 1 && u < GATE.u1 + 1) return;
  const cu = clamp(u, -STRAIGHT, STRAIGHT), d = Math.hypot(u - cu, w);
  if (d > m) { v.pos.x = A.x + cu + (u - cu) * m / d; v.pos.z = A.z + w * m / d; }
}

export class ArenaGames {
  /** hooks: { flash(text, t), beep(f, dur), crunch(strength) } */
  constructor({ scene, arena, hooks, fx }) {
    this.scene = scene; this.arena = arena; this.hooks = hooks; this.fx = fx;
    this.ais = []; this.aiVer = 0;
    this.derby = null;           // the derby going on
    this.score = 0;              // stunt points (this visit / this party game)
    this.bestAir = 0;
    this.wasAir = false;
    this.inside = false;
    this.party = null;           // set by main: () => party
    this.puffT = 0;
    impacts.hooks.push((a, b, hit, oa, ob) => this._impact(a, b, hit, oa, ob));
  }

  get hold() { const d = this.derby; return !!(d && !d.go); }
  get active() { return !!this.derby; }

  padAt(v) {
    if (this.derby || (this.padCool || 0) > 0) return false;
    return Math.hypot(v.pos.x - DERBY_PAD.x, v.pos.z - DERBY_PAD.z) < DERBY_PAD.r;
  }

  // ---------------------------------------------------------------- junk cars
  _crushCheck(all, mine) {
    for (const v of all) {
      if ((v.spec.climb || 0) < 3 || v.air || !inArena(v.pos.x, v.pos.z)) continue;
      // the front tires reach a junk car: squash it flat and roll over it
      const f = v.spec.wheelbase / 2 + 0.9, fx = Math.sin(v.heading) * Math.sign(v.speed || 1), fz = Math.cos(v.heading) * Math.sign(v.speed || 1);
      const j = junkAt(v.pos.x + fx * f, v.pos.z + fz * f) || junkAt(v.pos.x, v.pos.z);
      if (!j || j.crushed || v.pos.y > dirtHeight(j.u, j.w) + 3) continue;
      j.crushed = true; j.h = CRUSHED_H; j.t = 0;
      const e = this.arena.junk.find((x) => x.j === j); if (e) { e.mesh.scale.y = 0.37; e.mesh.rotation.z = (Math.random() - 0.5) * 0.08; }
      this.hooks.crunch(v === mine ? 9 : 4);
      if (v === mine) { this.score += 100; this.hooks.event?.('mcrush'); this.hooks.flash('💥 CRUSHED IT! +100', 1.6); }
    }
  }
  _junkBack(dt, all) {
    for (const e of this.arena.junk) {
      const j = e.j; if (!j.crushed) continue;
      j.t += dt;
      if (j.t > 40 && !all.some((v) => Math.hypot(v.pos.x - (A.x + j.u), v.pos.z - (A.z + j.w)) < 9)) { j.crushed = false; j.h = JUNK_H; e.mesh.scale.y = 1; e.mesh.rotation.z = 0; }
    }
  }
  resetJunk() { for (const e of this.arena.junk) { e.j.crushed = false; e.j.h = JUNK_H; e.j.t = 0; e.mesh.scale.y = 1; e.mesh.rotation.z = 0; } }

  // ---------------------------------------------------------------- stunts
  _stunts(v) {
    if (!v || !onArenaFloor(v)) { this.wasAir = false; return; }
    if (v.air) { this.wasAir = true; return; }
    if (!this.wasAir) return;
    this.wasAir = false;
    const t = v.airT, h = Math.max(0, v.airTop - Math.min(v.launchY ?? v.pos.y, v.pos.y));
    if (v.crashLanded) { v.crashLanded = false; this.hooks.flash('💥 Crash landing! Land on your wheels', 2); return; }
    if (t < 0.45 || !v.lip) return;
    const flips = v.lastFlips || 0, spins = v.lastSpins || 0;
    const pts = Math.round(t * 120 + h * 25) + Math.abs(flips) * 300 + spins * 150;
    this.score += pts;
    this.hooks.event?.('air'); if (flips) this.hooks.event?.('flip');
    const ft = Math.round(h * 3.28084);
    const best = t > this.bestAir; if (best) this.bestAir = t;
    const n = (k, one, many) => (k === 1 ? one : k === 2 ? 'DOUBLE ' + one : k === 3 ? 'TRIPLE ' + one : `${k}× ${many}`);
    const trick = flips < 0 ? '🤸 ' + n(-flips, 'FRONT FLIP', 'FRONT FLIPS') : flips > 0 ? '🤸 ' + n(flips, 'BACKFLIP', 'BACKFLIPS') : '';
    const spin = spins ? `🔄 ${spins * 360}° SPIN` : '';
    const what = [trick, spin].filter(Boolean).join(' + ');
    this.hooks.flash(what ? `${what}! +${pts}` : `${t > 1.6 ? '🚀 HUGE AIR!' : '🔥 BIG AIR!'} ${t.toFixed(1)} s · ${ft} ft · +${pts}${best && t > 1 ? ' · new best!' : ''}`, 2.4);
  }

  // ---------------------------------------------------------------- derby
  /** Start a derby in vehicle v. Solo: 5 computer cars. Party: { party: true, slot, n } (the host counts down). */
  startDerby(v, { party = false, slot = 0, n = 6, goIn = 4 } = {}) {
    this.end(true);
    const spots = derbySpots(party ? Math.max(2, n) : 6);
    const me = spots[slot % spots.length];
    v.resetTo(me.x, me.z, me.heading);
    v.hp = 100; v.dead = false; v.derby = true;
    const d = { party, v, t: 0, go: false, goAt: goIn, said: 4, cars: [], over: null, overT: 0, clock: 0 };
    if (!party) {
      spots.forEach((s, k) => {
        if (k === slot) return;
        const ai = new Vehicle('derby', this.scene, { x: s.x, z: s.z, heading: s.heading, color: AI_COLORS[k % AI_COLORS.length], num: 10 + Math.floor(Math.random() * 89) });
        ai.wake(); ai.derby = true; ai.hp = 100;
        ai.ai = { ctl: { throttle: 0, brake: 0, steer: 0, handbrake: true }, name: AI_NAMES[k % AI_NAMES.length], target: null, retarget: 0, stuck: 0, backT: 0, aggro: 0.85 + Math.random() * 0.15 };
        this.ais.push(ai); d.cars.push(ai);
      });
      this.aiVer++;
    }
    this.derby = d;
    this.hooks.flash('💥 DEMOLITION DERBY! Last car running wins', 3);
  }
  syncCountdown(hold) { const d = this.derby; if (!d || d.go) return; const want = d.t + hold; if (Math.abs(want - d.goAt) > 0.15) d.goAt = want; }

  _impact(a, b, hit, oa, ob) {
    const d = this.derby; if (!d || !d.go || d.over || hit < 2.5) return;
    for (const [x, off, o] of [[a, oa, b], [b, ob, a]]) {
      if (!x.derby || x.dead || x.remote) continue;
      const L = x.spec.length / 2;
      const where = off > L * 0.45 ? 0.55 : off < -L * 0.45 ? 0.75 : 1.35;      // bumpers take it better than doors
      const mass = clamp(Math.sqrt(o.spec.mass / x.spec.mass), 0.35, 2);
      const dmg = hit * 1.5 * where * mass;
      x.hp = Math.max(0, x.hp - dmg);
      if (x.hp <= 0) this._knockout(x);
    }
  }
  _knockout(x) {
    x.dead = true;
    const d = this.derby;
    if (x === d.v) { this.hooks.flash('💀 You\'re knocked out! Watch the rest…', 3); this.onOut?.(); }
    else if (x.ai) this.hooks.flash(`💥 ${x.ai.name} is out!`, 1.6);
    this.hooks.crunch(8);
  }

  _driveDerby(v, dt, field) {
    const A_ = v.ai, c = A_.ctl;
    c.handbrake = false;
    if (v.dead) { c.throttle = 0; c.brake = 0; return; }
    A_.retarget -= dt;
    if (!A_.target || A_.target.dead || A_.retarget < 0) {
      // the nearest car (often), sometimes another one
      const others = field.filter((o) => o !== v && !o.dead);
      others.sort((p, q) => Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) - Math.hypot(q.pos.x - v.pos.x, q.pos.z - v.pos.z));
      A_.target = others[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * others.length)] || null;
      A_.retarget = 3 + Math.random() * 3;
    }
    if (A_.backT > 0) { A_.backT -= dt; c.throttle = 0; c.brake = 1; c.steer = A_.backSteer; return; }
    const t = A_.target;
    if (!t) { c.throttle = 0; c.brake = 0; return; }
    const tx = t.pos.x + t.vx * 0.4, tz = t.pos.z + t.vz * 0.4;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = fz, lz = -fx;
    const dx = tx - v.pos.x, dz = tz - v.pos.z;
    const alpha = Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz);
    c.steer = clamp(alpha * 2.2, -1, 1);
    c.throttle = (Math.abs(alpha) > 1.3 ? 0.7 : 1) * A_.aggro; c.brake = 0;
    A_.stuck = Math.abs(v.speed) < 1.2 ? A_.stuck + dt : 0;
    if (A_.stuck > 1.3) { A_.stuck = 0; A_.backT = 0.9 + Math.random() * 0.6; A_.backSteer = -Math.sign(alpha || 1); }
  }

  _derby(dt, v) {
    const d = this.derby;
    d.t += dt;
    const field = [d.v, ...d.cars, ...this._friendCars()];
    if (!d.go) {
      const left = Math.ceil(d.goAt - d.t);
      if (left < d.said && left <= 3 && left >= 1) { d.said = left; this.hooks.beep(440, 0.25); this.hooks.flash(String(left), 0.9); }
      if (d.t >= d.goAt) { d.go = true; this.hooks.beep(880, 0.6); this.hooks.flash('💥 BASH!', 1.2); }
      for (const c of d.cars) Object.assign(c.ai.ctl, { throttle: 0, brake: 0, steer: 0, handbrake: true });
      return;
    }
    if (!d.over) d.clock += dt;
    for (const c of [d.v, ...d.cars]) keepIn(c);
    for (const c of d.cars) this._driveDerby(c, dt, field);
    // smoke from the hurt ones
    this.puffT -= dt;
    if (this.puffT <= 0) {
      this.puffT = 0.09;
      for (const c of field) {
        if (!c.derby || c.hp >= 60) continue;
        const x = c.pos.x + Math.sin(c.heading) * c.spec.length * 0.35, z = c.pos.z + Math.cos(c.heading) * c.spec.length * 0.35, y = c.pos.y + 1.2;
        this.fx.smoke(x, y, z, c.hp < 25 || c.dead, c.dead ? 1.6 : 1);
        // fire under the hood when it's nearly done for, a big fire once it's out
        if (c.dead) { this.fx.fire(x, y - 0.2, z, 1.3); this.fx.fire(x, y - 0.2, z, 1.1); }
        else if (c.hp < 20) this.fx.fire(x, y - 0.3, z, 0.7);
      }
    }
    if (d.party || d.over) { if (d.over) { d.overT += dt; if (d.overT > 7 && !d.party) this.end(); } return; }
    const alive = field.filter((c) => !c.dead);
    if (alive.length <= 1 || d.clock >= DERBY_TIME) {
      alive.sort((p, q) => q.hp - p.hp);
      const w = alive[0];
      d.over = { winner: w === d.v ? 'You' : w?.ai?.name || '—' };
      if (w === d.v) this.hooks.event?.('derby_win');
      this.hooks.flash(w === d.v ? '🏆 YOU WIN THE DERBY!' : `💥 ${d.over.winner} wins the derby`, 5);
    }
  }
  _friendCars() { const p = this.party?.(); return p ? [...p.remotes.values()].filter((r) => r.vehicle && r.vehicle.type === 'derby').map((r) => r.vehicle) : []; }

  // ---------------------------------------------------------------- every frame
  update(dt, v, all) {
    this.padCool = Math.max(0, (this.padCool || 0) - dt);
    const here = v && inArena(v.pos.x, v.pos.z);
    if (here && !this.inside) { this.inside = true; if (!this.party?.()?.game) this.score = 0; }
    if (!here && v) this.inside = false;
    this._crushCheck(all, v);
    this._junkBack(dt, all);
    this._stunts(v);
    const d = this.derby;
    if (d) {
      if (!v || v !== d.v || !inArena(v.pos.x, v.pos.z)) { this.hooks.flash('Derby over', 2); this.end(); return; }
      this._derby(dt, v);
    }
  }

  end(quiet = false) {
    const d = this.derby;
    if (d) { d.v.hp = 100; d.v.dead = false; d.v.derby = false; if (!quiet) this.padCool = 4; }
    this.derby = null;
    for (const v of this.ais) { this.scene.remove(v.group); }
    if (this.ais.length) { this.ais = []; this.aiVer++; }
  }

  /** For the HUD banner. */
  status(v) {
    const d = this.derby;
    if (d) {
      const field = [d.v, ...d.cars];
      const alive = field.filter((c) => !c.dead).length + this._friendCars().filter((c) => !c.dead).length;
      if (!d.go) return { title: '💥 Get ready to bash!', sub: 'Hit with your bumpers: doors take the most damage' };
      if (d.over) return { title: d.over.winner === 'You' ? '🏆 You win the derby!' : `💥 ${d.over.winner} wins the derby`, sub: `Your car: ${Math.round(d.v.hp)}%` };
      const bars = field.map((c) => `${c === d.v ? 'You' : c.ai?.name} ${c.dead ? '💀' : Math.ceil(c.hp) + '%'}`).join(' · ');
      return { title: `${d.v.dead ? '💀 Out!' : `💥 Your car ${Math.ceil(d.v.hp)}%`} · ${alive} left · ${fmtT(DERBY_TIME - d.clock)}`, sub: d.party ? 'Last car running wins' : bars, role: d.v.hp < 30 ? 'it' : '' };
    }
    if (v && onArenaFloor(v)) return { title: `🏟️ Stunt score ${this.score.toLocaleString()}`, sub: `Jump the ramps for big air${v.type === 'monster' ? ' · crush the junk cars · F hops' : ' · monster trucks are in the pits'}${this.bestAir ? ` · best ${this.bestAir.toFixed(1)} s` : ''}` };
    return null;
  }
}
