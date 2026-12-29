// Sound effects, all made live with WebAudio (no audio files), like the Snow Game: engines that rev
// through the gears (a high V8 for the sports car, a rumbly diesel for the fire truck), tire squeal,
// road and wind noise, the police siren (wail and yelp), the fire truck's mechanical siren and air
// horn, car horns, crashes and doors. Starts after your first click / key / button press.

export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.8; this.gear = 1; this.rpm = 0; this.sirenT = 0; }

  start() {
    if (!this.ctx) this._init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.2);
  }

  _init() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(ctx.destination);
    const n = ctx.sampleRate * 4;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
    const loop = (buf, type, f, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(fl); fl.connect(g); g.connect(this.master); s.start(0, Math.random() * 2);
      return { g, f: fl };
    };
    this.squeal = loop(this.white, 'bandpass', 1800, 7);
    this.road = loop(this.brown, 'lowpass', 260, 0.7);
    this.wind = loop(this.white, 'bandpass', 600, 0.4);
    this.rattle = loop(this.brown, 'bandpass', 140, 2);    // diesel clatter
    this.steps = loop(this.white, 'bandpass', 900, 1.5);   // footsteps (pulsed)
    this.rainL = loop(this.white, 'highpass', 1400, 0.4);  // rain
    this.jet = loop(this.brown, 'lowpass', 900, 0.7);       // the booster's roar

    // engine: saw + square an octave down + a buzzy upper saw, through a lowpass that opens with throttle
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.Q.value = 2.5;
    const shaper = ctx.createWaveShaper(); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.5); }
    shaper.curve = curve;
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = 'square';
    this.o3 = ctx.createOscillator(); this.o3.type = 'sawtooth';
    this.g1 = ctx.createGain(); this.g2 = ctx.createGain(); this.g3 = ctx.createGain();
    this.g1.gain.value = 0.5; this.g2.gain.value = 0.35; this.g3.gain.value = 0.12;
    this.o1.connect(this.g1); this.o2.connect(this.g2); this.o3.connect(this.g3);
    for (const g of [this.g1, this.g2, this.g3]) g.connect(shaper);
    // a little wobble (cylinders not quite even): on its own gain stage AFTER the engine's volume, so with
    // the engine off it's silent (it used to wobble the volume itself, so a buzz played while you walked)
    const trem = ctx.createGain(); trem.gain.value = 1;
    shaper.connect(this.engF); this.engF.connect(this.eng); this.eng.connect(trem); trem.connect(this.master);
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 9; const lg = ctx.createGain(); lg.gain.value = 0.35;
    this.lfo.connect(lg); lg.connect(trem.gain);
    for (const o of [this.o1, this.o2, this.o3, this.lfo]) o.start();

    // siren voice
    this.sir = ctx.createOscillator(); this.sir.type = 'triangle';
    this.sir2 = ctx.createOscillator(); this.sir2.type = 'sawtooth';
    this.sirF = ctx.createBiquadFilter(); this.sirF.type = 'lowpass'; this.sirF.frequency.value = 3200;
    this.sirG = ctx.createGain(); this.sirG.gain.value = 0;
    this.sir2G = ctx.createGain(); this.sir2G.gain.value = 0;
    this.sir.connect(this.sirF); this.sir2.connect(this.sir2G); this.sir2G.connect(this.sirF);
    this.sirF.connect(this.sirG); this.sirG.connect(this.master);
    this.sir.start(); this.sir2.start();

    // backup beeper
    const bo = ctx.createOscillator(); bo.type = 'square'; bo.frequency.value = 1100;
    this.beepG = ctx.createGain(); this.beepG.gain.value = 0; bo.connect(this.beepG); this.beepG.connect(this.master); bo.start();
    // helicopter rotor: brown noise, its volume pulsed by an oscillator at the blade rate
    const rs = ctx.createBufferSource(); rs.buffer = this.brown; rs.loop = true;
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 380;
    const am = ctx.createGain(); am.gain.value = 0.5;
    this.rotorLfo = ctx.createOscillator(); this.rotorLfo.frequency.value = 15;
    const lg2 = ctx.createGain(); lg2.gain.value = 0.5; this.rotorLfo.connect(lg2); lg2.connect(am.gain);
    this.rotorG = ctx.createGain(); this.rotorG.gain.value = 0;
    rs.connect(rf); rf.connect(am); am.connect(this.rotorG); this.rotorG.connect(this.master); rs.start(); this.rotorLfo.start();
    this.whine = ctx.createOscillator(); this.whine.type = 'sine'; this.whine.frequency.value = 900;
    this.whineG = ctx.createGain(); this.whineG.gain.value = 0; this.whine.connect(this.whineG); this.whineG.connect(this.master); this.whine.start();
    this.flyWind = loop(this.white, 'bandpass', 700, 0.8);

    // horn voices (built on demand)
    this.hornNodes = null;
    this.tone = null;
  }

  get live() { return this.ctx && this.ctx.state === 'running'; }

  /** Engine tone for this vehicle type. */
  setEngine(spec) {
    this.spec = spec; this.gear = 1;
    if (!this.ctx) return;
    const t = spec.engine.tone, T = this.ctx.currentTime;
    const mix = { sport: [0.5, 0.25, 0.22], sedan: [0.45, 0.35, 0.1], truck: [0.4, 0.5, 0.08], diesel: [0.35, 0.6, 0.05], moto: [0.55, 0.2, 0.3] }[t];
    this.g1.gain.setTargetAtTime(mix[0], T, 0.05); this.g2.gain.setTargetAtTime(mix[1], T, 0.05); this.g3.gain.setTargetAtTime(mix[2], T, 0.05);
    this.tone = t;
  }

  /** Every frame. v: the vehicle you're driving or null (on foot). walk: walking speed 0..1. */
  update(dt, v, { walk = 0, sirenFrom = null, sirenDist = 0, heli = null, heliDist = 0, wind = 0 } = {}) {
    if (!this.live) return;
    const T = this.ctx.currentTime, k = 0.06;
    // backup beeper on the big trucks: beep… beep… while reversing
    const backing = v && v.spec.beeper && v.speed < -0.3;
    this.beepT = backing ? (this.beepT || 0) + dt : 0;
    this.beepG.gain.setTargetAtTime(backing && (this.beepT % 1) < 0.5 ? 0.12 : 0, T, 0.008);
    // air brakes: a hiss when a heavy truck comes to a stop
    if (v && v.spec.air) {
      if (this.lastSpeed > 0.8 && Math.abs(v.speed) <= 0.8 && v.braking) this._burst(this.white, 'highpass', 3000, 0.6, 0.35, 0.9);
      this.lastSpeed = Math.abs(v.speed);
    }
    // helicopter: the rotor's whop-whop (noise pulsed at the blade rate) and the turbine whine
    const hk = heli ? (heli.on ? 1 : 0) / (1 + heliDist / 40) : 0;
    this.rotorG.gain.setTargetAtTime(0.55 * hk * (heli ? heli.rpm : 0), T, 0.1);
    this.rotorLfo.frequency.setTargetAtTime(4 + 13 * (heli ? heli.rpm : 0), T, 0.2);
    this.whine.frequency.setTargetAtTime(400 + 700 * (heli ? heli.rpm : 0), T, 0.2);
    this.whineG.gain.setTargetAtTime(0.05 * hk * (heli ? heli.rpm : 0), T, 0.1);
    // wind rushing past the wingsuit / parachute
    this.flyWind.g.gain.setTargetAtTime(Math.min(0.5, wind), T, 0.1);
    this.flyWind.f.frequency.setTargetAtTime(300 + wind * 1200, T, 0.1);
    if (v) {
      const E = v.spec.engine, spd = Math.abs(v.speed), max = v.spec.max;
      // gears: each gear tops out a bit higher than the last
      const top = (g) => max * Math.pow(Math.max(1, g) / E.gears, 0.8);   // (gear 0 = reverse: use first's range)
      let rpm = (spd / top(this.gear)) * E.red;
      if (rpm > E.red * 0.94 && this.gear < E.gears && v.throttle > 0) { this.gear++; rpm = (spd / top(this.gear)) * E.red; }
      while (this.gear > 1 && (spd / top(this.gear - 1)) * E.red < E.red * 0.72) { this.gear--; rpm = (spd / top(this.gear)) * E.red; }
      if (v.speed < -0.2) this.gear = 0;
      rpm = Math.max(rpm, E.idle + v.throttle * (E.red - E.idle) * (spd < 3 ? 0.35 : 0.08));
      rpm = Math.min(rpm, E.red * 1.02);
      this.rpm += (rpm - this.rpm) * Math.min(1, dt * 10);
      if (!Number.isFinite(this.rpm)) this.rpm = E.idle;
      const f = (this.rpm / 60) * (E.cyl / 2) * ({ diesel: 1, moto: 1.6 }[this.tone] || 0.5);
      this.o1.frequency.setTargetAtTime(f, T, 0.02);
      this.o2.frequency.setTargetAtTime(f / 2, T, 0.02);
      this.o3.frequency.setTargetAtTime(f * 2.01, T, 0.02);
      this.lfo.frequency.setTargetAtTime(Math.max(4, f / 4), T, 0.05);
      const load = 0.35 + 0.65 * v.throttle;
      this.engF.frequency.setTargetAtTime(f * (2.5 + 5 * v.throttle) + 200, T, 0.04);
      this.eng.gain.setTargetAtTime((this.tone === 'diesel' ? 0.36 : 0.3) * load, T, k);
      this.rattle.g.gain.setTargetAtTime(this.tone === 'diesel' ? 0.25 + 0.35 * v.throttle : 0, T, k);
      this.rattle.f.frequency.setTargetAtTime(Math.max(60, f * 1.5), T, k);
      this.squeal.g.gain.setTargetAtTime(Math.min(0.35, Math.max(0, v.slip - 2.2) * 0.05) * (spd > 3 ? 1 : 0), T, 0.03);
      this.squeal.f.frequency.setTargetAtTime(1500 + Math.min(800, v.slip * 40), T, 0.05);
      this.road.g.gain.setTargetAtTime(Math.min(0.5, spd * 0.012), T, k);
      this.wind.g.gain.setTargetAtTime(Math.min(0.25, Math.max(0, spd - 12) * 0.006), T, k);
    } else {
      this.rpm = 0;
      this.eng.gain.setTargetAtTime(0, T, 0.25);
      for (const c of [this.rattle, this.squeal, this.road, this.wind]) c.g.gain.setTargetAtTime(0, T, 0.1);
    }
    // footsteps: noise ticked in time with the stride
    this.stepT = (this.stepT || 0) + dt * (1.8 + walk * 1.6);
    const tick = walk > 0.05 && (this.stepT % 1) < 0.12 ? 0.18 * Math.min(1, walk + 0.3) : 0;
    this.steps.g.gain.setTargetAtTime(tick, T, 0.01);

    // siren from the nearest vehicle that has it on
    const mode = sirenFrom ? sirenFrom.siren : 0;
    if (mode >= 2) {
      this.sirenT += dt;
      const t = this.sirenT, fire = sirenFrom.spec.siren === 'fire';
      let f;
      if (fire) {
        // mechanical siren: winds up, then slowly winds down
        const ph = t % 5;
        f = ph < 2.6 ? 380 + 720 * Math.sin((ph / 2.6) * Math.PI / 2) : 1100 - 640 * ((ph - 2.6) / 2.4);
        if (mode === 3) f = 620 + 480 * (0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 1.6));
      } else if (mode === 3 && sirenFrom.spec.siren === 'ambulance') f = (t % 1.1) < 0.55 ? 960 : 770;   // hi-lo
      else if (mode === 2) f = 720 + 620 * (0.5 - 0.5 * Math.cos((t / 4.4) * Math.PI * 2));   // wail
      else f = 720 + 620 * ((t * 3.2) % 1);                                                           // yelp
      this.sir.frequency.setTargetAtTime(f, T, 0.01);
      this.sir2.frequency.setTargetAtTime(f * 1.003, T, 0.01);
      this.sir2G.gain.setTargetAtTime(fire ? 0.55 : 0.12, T, 0.05);
      this.sirF.frequency.setTargetAtTime(fire ? 2200 : 3600, T, 0.05);
      const att = 1 / (1 + sirenDist / 22);
      this.sirG.gain.setTargetAtTime(0.32 * att, T, 0.04);
    } else {
      this.sirG.gain.setTargetAtTime(0, T, 0.06);
    }
  }

  /** Hold the horn: on true while held. */
  horn(on, kind = 'car') {
    if (!this.live) return;
    const ctx = this.ctx, T = ctx.currentTime;
    if (on && !this.hornNodes) {
      const freqs = kind === 'air' ? [165, 208, 247] : kind === 'truck' ? [300, 378] : kind === 'moto' ? [560, 690] : [415, 523];
      const g = ctx.createGain(); g.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'air' ? 1400 : 2200;
      const oscs = freqs.map((fr) => { const o = ctx.createOscillator(); o.type = kind === 'air' ? 'sawtooth' : 'square'; o.frequency.value = fr; o.connect(f); o.start(); return o; });
      f.connect(g); g.connect(this.master);
      g.gain.setTargetAtTime(kind === 'air' ? 0.32 : 0.16, T, kind === 'air' ? 0.06 : 0.01);
      this.hornNodes = { g, oscs };
    } else if (!on && this.hornNodes) {
      const { g, oscs } = this.hornNodes; this.hornNodes = null;
      g.gain.setTargetAtTime(0, T, 0.04);
      oscs.forEach((o) => o.stop(T + 0.3));
    }
  }

  _burst(buf, type, f, q, gain, dur, delay = 0) {
    const ctx = this.ctx, T = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, T); g.gain.exponentialRampToValueAtTime(0.001, T + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(T, Math.random() * 2); s.stop(T + dur + 0.05);
  }
  _thump(f0, f1, gain, dur, delay = 0) {
    const ctx = this.ctx, T = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, T); g.gain.exponentialRampToValueAtTime(0.001, T + dur);
    o.connect(g); g.connect(this.master); o.start(T); o.stop(T + dur + 0.05);
  }

  crash(strength) {
    if (!this.live) return;
    const k = Math.min(1, strength / 18);
    this._burst(this.brown, 'lowpass', 900, 0.8, 0.5 + 0.6 * k, 0.25 + 0.5 * k);
    this._thump(110, 38, 0.6 * (0.4 + k), 0.3);
    if (k > 0.3) { this._burst(this.white, 'bandpass', 2600, 4, 0.25 * k, 0.35); this._burst(this.white, 'bandpass', 4200, 8, 0.15 * k, 0.6, 0.08); }
  }

  door() {
    if (!this.live) return;
    this._burst(this.white, 'highpass', 2500, 0.7, 0.15, 0.05);
    this._thump(160, 70, 0.4, 0.12, 0.03);
  }

  starter(spec) {
    if (!this.live) return;
    const ctx = this.ctx, T = ctx.currentTime;
    // starter motor whirr, then the engine catches
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(30, T); o.frequency.linearRampToValueAtTime(48, T + 0.45);
    const am = ctx.createGain(); am.gain.value = 0; const amO = ctx.createOscillator(); amO.frequency.value = 11; const amG = ctx.createGain(); amG.gain.value = 0.12;
    amO.connect(amG); amG.connect(am.gain);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    o.connect(f); f.connect(am); am.connect(this.master);
    o.start(T); amO.start(T); o.stop(T + 0.5); amO.stop(T + 0.5);
    this.rpm = spec.engine.idle * 1.8;   // catches with a little rev
  }

  /** Short beep on the menu or when switching the siren. */
  /** Hydraulic whine while the dump bed / ladder moves. */
  hydraulic(on) {
    if (!this.live) return;
    if (!this.hyd) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 140; const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; this.hyd = this.ctx.createGain(); this.hyd.gain.value = 0; o.connect(f); f.connect(this.hyd); this.hyd.connect(this.master); o.start(); }
    this.hyd.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.08);
  }

  /** The parachute opening: a fabric whump. */
  chute() { if (this.live) { this._burst(this.brown, 'lowpass', 500, 0.8, 0.8, 0.5); this._thump(90, 50, 0.5, 0.3); } }

  /** The turn signal's tick-tock. */
  tick(on) { if (this.live) this._thump(on ? 1700 : 1250, on ? 1300 : 950, 0.09, 0.035); }
  click() { if (this.live) this._thump(900, 700, 0.12, 0.06); }
  /** The booster roaring (0..1). */
  booster(k) { if (this.live) this.jet.g.gain.setTargetAtTime(k * 0.7, this.ctx.currentTime, 0.06); }
  /** Rain (0..1) and a clap of thunder (0..1, once). */
  weather(rain, thunder = 0) {
    if (!this.live) return;
    const T = this.ctx.currentTime;
    this.rainL.g.gain.setTargetAtTime(rain * 0.09, T, 0.5);
    if (thunder > 0) {
      const d = 0.4 + Math.random() * 1.2;      // the sound comes a moment after the flash
      this._burst(this.brown, 'lowpass', 180, 0.7, 0.9 * thunder, 2.6, d);
      this._thump(70, 35, 0.5 * thunder, 1.8, d);
    }
  }
  /** Tornado: the town's warning sirens (siren 0..1, near: how close the nearest pole is) and the roar (0..1). */
  tornado(siren, near, roar, t) {
    if (!this.live) return;
    const ctx = this.ctx, T = ctx.currentTime;
    if (!this.tw) {
      // the siren: two sawtooth voices a third apart through a horn-ish filter, winding up and down
      const g = ctx.createGain(); g.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600; f.Q.value = 2;
      const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 900; bp.gain.value = 8;
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = 'sawtooth';
      o1.connect(f); o2.connect(f); f.connect(bp); bp.connect(g); g.connect(this.master); o1.start(); o2.start();
      // the roar: deep rumble and howling wind
      const mk = (buf, type, fr, q) => { const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = fr; fl.Q.value = q; const gg = ctx.createGain(); gg.gain.value = 0; src.connect(fl); fl.connect(gg); gg.connect(this.master); src.start(0, Math.random() * 2); return { g: gg, f: fl }; };
      this.tw = { g, o1, o2, rumble: mk(this.brown, 'lowpass', 220, 0.8), howl: mk(this.white, 'bandpass', 420, 2.5) };
    }
    const w = this.tw;
    // one wail: up for 4 s, hold 3 s, down for 6 s
    const c = t % 13, lo = 170, hi = 560;
    const fq = c < 4 ? lo + (hi - lo) * (1 - Math.exp(-c * 1.1)) : c < 7 ? hi : hi - (hi - lo) * (1 - Math.exp(-(c - 7) * 0.45));
    w.o1.frequency.setTargetAtTime(fq, T, 0.05); w.o2.frequency.setTargetAtTime(fq * 1.26, T, 0.05);
    // the horns turn round on the pole: louder, quieter, louder
    const turn = 0.62 + 0.38 * Math.sin(t * 1.3);
    w.g.gain.setTargetAtTime(siren * (0.025 + 0.11 * near) * turn * (fq / hi), T, 0.08);
    w.rumble.g.gain.setTargetAtTime(roar * 0.9, T, 0.2);
    w.howl.g.gain.setTargetAtTime(roar * 0.22, T, 0.2);
    w.howl.f.frequency.setTargetAtTime(380 + 160 * Math.sin(t * 0.9), T, 0.3);
  }
  // ---- in the houses
  /** A few notes one after another. */
  tune(notes, gap = 0.16, type = 'triangle') { if (!this.live) return; const ctx = this.ctx; notes.forEach((f, i) => { const T = ctx.currentTime + i * gap, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(type === 'square' ? 0.06 : 0.22, T + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, T + gap * 2.6); o.connect(g); g.connect(this.master); o.start(T); o.stop(T + gap * 2.7); }); }
  _slide(type, f0, f1, dur, gain, delay = 0) { if (!this.live) return; const ctx = this.ctx, T = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1800; o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + dur); g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(gain, T + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, T + dur); o.connect(l); l.connect(g); g.connect(this.master); o.start(T); o.stop(T + dur + 0.02); }
  boing() { this._slide('sine', 150, 420, 0.22, 0.35); this._slide('triangle', 300, 200, 0.25, 0.08, 0.05); }
  bark() { for (const d of [0, 0.24]) { this._slide('sawtooth', 520, 210, 0.13, 0.4, d); if (this.live) this._burst(this.white, 'bandpass', 900, 1.5, 0.25, 0.1, d); } }
  meow() { this._slide('sawtooth', 520, 880, 0.18, 0.16); this._slide('sawtooth', 880, 460, 0.42, 0.16, 0.17); }
  flush() { if (this.live) { this._burst(this.white, 'bandpass', 700, 0.8, 0.45, 2.2); this._burst(this.brown, 'lowpass', 400, 0.8, 0.5, 2.8, 0.2); } }
  doorOpen() { if (this.live) { this._slide('sawtooth', 190, 260, 0.35, 0.025, 0.05); this._thump(180, 90, 0.2, 0.1); } }
  /** Water running (0..1). */
  tap(k) { if (!this.live) return; if (!this.tapG) { const src = this.ctx.createBufferSource(); src.buffer = this.white; src.loop = true; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6; this.tapG = this.ctx.createGain(); this.tapG.gain.value = 0; src.connect(f); f.connect(this.tapG); this.tapG.connect(this.master); src.start(); } this.tapG.gain.setTargetAtTime(k * 0.1, this.ctx.currentTime, 0.08); }
  /** The remote-control car's little motor (speed 0..1, -1 = off). */
  rcMotor(k) { if (!this.live) return; if (!this.rcM) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2; const g = this.ctx.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.master); o.start(); this.rcM = { o, g }; } const T = this.ctx.currentTime; this.rcM.o.frequency.setTargetAtTime(150 + Math.max(0, k) * 620, T, 0.05); this.rcM.g.gain.setTargetAtTime(k < 0 ? 0 : 0.03 + k * 0.05, T, 0.06); }
  /** A start-light beep (race lights, the drag strip's tree). */
  beep(f = 660, dur = 0.22) {
    if (!this.live) return;
    const ctx = this.ctx, T = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.1, T + 0.01);
    g.gain.setValueAtTime(0.1, T + dur - 0.03); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
    o.connect(g); g.connect(this.master); o.start(T); o.stop(T + dur + 0.02);
  }
}
