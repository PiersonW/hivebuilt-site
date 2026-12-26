// Police chases: in a police car with the siren on, the radio soon calls in a getaway car somewhere in the
// city (a red dot on the map). It runs from you, picking whichever turn takes it away. Bump it 3 times, or
// box it in until it stops, and you've caught the bad guy. Too slow (3 minutes), or let it get more than
// half a kilometre away, and it gets away.
import { Vehicle, impacts } from './vehicles.js?v=20261226b';
import { LaneDriver, streetSpot } from './traffic.js?v=20261226b';

const TIME = 180, BUMPS = 3;
const fmtT = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export class Chase {
  /** hooks: { flash(text, t), beep(f, d) } */
  constructor(scene, hooks) {
    this.scene = scene; this.hooks = hooks;
    this.run = null; this.callT = 0; this.cool = 0; this.ver = 0;
    try { this.caught = +localStorage.getItem('carworld:caught') || 0; } catch { this.caught = 0; }
    impacts.hooks.push((a, b, hit) => {
      const r = this.run; if (!r || r.done || hit < 2.5) return;
      if ((a === r.robber && b === r.cop) || (b === r.robber && a === r.cop)) {
        if (r.bumpT > 0) return;
        r.bumpT = 0.8; r.bumps++;
        if (r.bumps >= BUMPS) this._caught();
        else this.hooks.flash(`💥 Bump! ${BUMPS - r.bumps} more to stop them`, 1.5);
      }
    });
  }
  get ais() { return this.run ? [this.run.robber] : []; }
  get target() { return this.run && !this.run.done ? this.run.robber : null; }

  _start(cop) {
    const s = streetSpot(cop.pos.x, cop.pos.z, 110, 220);
    if (!s) return;
    const robber = new Vehicle('sports', this.scene, { x: s.x, z: s.z, heading: s.heading, color: 0x111111 });
    robber.wake(); robber.traffic = true;
    const drv = new LaneDriver(robber, { axis: s.axis, c: s.c, dir: s.dir }, { speed: 21, flee: () => cop.pos });
    this.run = { cop, robber, drv, t: 0, bumps: 0, bumpT: 0, slowT: 0, done: null, doneT: 0 };
    this.ver++;
    this.hooks.beep(700, 0.15); setTimeout(() => this.hooks.beep(900, 0.15), 180);
    this.hooks.flash('📻 Dispatch: Bank robbery! Catch the black getaway car (🔴 on the map)!', 4);
  }
  _caught() {
    const r = this.run; r.done = 'caught'; r.doneT = 0;
    this.caught++; try { localStorage.setItem('carworld:caught', String(this.caught)); } catch {}
    this.hooks.event?.('robber');
    this.hooks.flash(`🚓 Gotcha! Bad guy caught in ${fmtT(r.t)} · ${this.caught} caught so far`, 5);
  }
  end() { const r = this.run; if (!r) return; this.scene.remove(r.robber.group); this.run = null; this.ver++; this.cool = 20; }

  /** v: what you're driving; others: vehicles to avoid. */
  update(dt, v, others) {
    this.cool = Math.max(0, this.cool - dt);
    const r = this.run;
    if (!r) {
      // siren on in a police car: a call comes in after a moment
      if (v && v.type === 'police' && v.siren >= 2 && this.cool <= 0 && Math.abs(v.pos.x) < 600 && Math.abs(v.pos.z) < 600) {
        this.callT += dt;
        if (this.callT > 3) { this.callT = 0; this._start(v); }
      } else this.callT = 0;
      return;
    }
    r.t += dt; r.bumpT = Math.max(0, r.bumpT - dt);
    const R = r.robber;
    if (r.done) {
      Object.assign(R.ai.ctl, { throttle: 0, brake: 0, steer: 0, handbrake: true });
      r.doneT += dt; if (r.doneT > 6) this.end();
      return;
    }
    r.drv.drive(dt, others);
    // boxed in: stopped right next to you for a couple of seconds
    const d = Math.hypot(R.pos.x - r.cop.pos.x, R.pos.z - r.cop.pos.z);
    r.slowT = Math.abs(R.speed) < 1.5 && d < 9 ? r.slowT + dt : 0;
    if (r.slowT > 2) return this._caught();
    if (v !== r.cop) { r.done = 'off'; this.hooks.flash('The chase is off', 2); return; }
    if (d > 500 || r.t > TIME) { r.done = 'away'; this.hooks.flash('💨 The getaway car got away! Turn your siren off and on for another call', 4); }
  }

  status(v) {
    const r = this.run; if (!r) return null;
    if (r.done === 'caught') return { title: '🚓 Gotcha! Bad guy caught!', sub: `${this.caught} caught so far` };
    if (r.done) return null;
    const d = Math.hypot(r.robber.pos.x - r.cop.pos.x, r.robber.pos.z - r.cop.pos.z);
    return { title: `🚓 Chase! ${Math.round(d * 3.28084)} ft away · ${fmtT(TIME - r.t)}`, sub: `Bump the black car ${BUMPS} times (${r.bumps}/${BUMPS}) or box it in`, role: 'cop' };
  }
}
