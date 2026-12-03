// Music, all made live with WebAudio like the rest of the sounds:
//   - the car radio (N / Xbox left-stick click): three stations of made-up music (Rock, Country, Fun),
//     each a looping tune built from a chord progression, a bass line, drums and a melody;
//   - horn songs (press the horn twice quickly): old public-domain tunes on your horn;
//   - the ice cream truck's music-box song (F in the ice cream truck).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);       // MIDI note -> Hz
const R = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// station: tempo, chords (root notes, one per bar), sounds
const STATIONS = [
  { name: '🎸 Rock FM', bpm: 132, key: 52, prog: [0, 0, 5, 7, 0, 0, 5, 7], scale: [0, 3, 5, 7, 10], bass: 'sawtooth', lead: 'square', seed: 11, drums: 'rock' },
  { name: '🤠 Country 99', bpm: 112, key: 55, prog: [0, 5, 7, 0, 0, 5, 7, 0], scale: [0, 2, 4, 7, 9], bass: 'triangle', lead: 'triangle', seed: 23, drums: 'country' },
  { name: '🎈 Fun Radio', bpm: 124, key: 60, prog: [0, 9, 5, 7, 0, 9, 5, 7], scale: [0, 2, 4, 7, 9, 12], bass: 'square', lead: 'square', seed: 37, drums: 'fun' },
];

// public-domain tunes: [midi note, beats]
const HORN_SONGS = [
  { name: 'Charge!', bpm: 200, notes: [[67, 1], [72, 1], [76, 1], [79, 2], [76, 1], [79, 3]] },
  { name: 'La Cucaracha', bpm: 260, notes: [[60, 1], [60, 1], [60, 1], [65, 2], [69, 2], [60, 1], [60, 1], [60, 1], [65, 2], [69, 3], [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 3]] },
  { name: 'Shave and a Haircut', bpm: 220, notes: [[72, 2], [67, 1], [67, 1], [69, 2], [67, 2], [0, 2], [71, 2], [72, 2]] },
];
const ICE_CREAM = { bpm: 150, notes: [[60, 1], [60, 0.5], [62, 1], [62, 0.5], [64, 0.5], [67, 0.5], [64, 0.5], [60, 1.5], [60, 1], [60, 0.5], [62, 1], [62, 0.5], [64, 1.5], [60, 1.5], [60, 1], [60, 0.5], [62, 1], [62, 0.5], [64, 0.5], [67, 0.5], [64, 0.5], [60, 1.5], [69, 1.5], [62, 1], [65, 0.5], [64, 1.5], [60, 1.5]] };   // Pop Goes the Weasel

export class Radio {
  constructor(sfx) { this.sfx = sfx; this.station = -1; this.timer = null; this.ice = false; this.songK = 0; }
  get ctx() { return this.sfx.ctx; }
  get name() { return this.station < 0 ? null : STATIONS[this.station].name; }

  _out() {
    if (!this.bus) { this.bus = this.ctx.createGain(); this.bus.gain.value = 0.32; this.bus.connect(this.sfx.master); }
    return this.bus;
  }
  _tone(type, f, t, dur, gain, { attack = 0.01, release = 0.08, filter = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; o.connect(fl); node = fl; }
    node.connect(g); g.connect(this._out()); o.start(t); o.stop(t + dur + 0.02);
  }
  _noise(t, dur, gain, f, type = 'highpass') {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.sfx.white;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this._out()); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  _kick(t, gain = 0.6) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(this._out()); o.start(t); o.stop(t + 0.22); }

  // ---------------- the radio
  /** Next station (off → Rock → Country → Fun → off). Returns the station's name or null. */
  next() {
    if (!this.sfx.live) return null;
    this.station = this.station + 1 >= STATIONS.length ? -1 : this.station + 1;
    this._stop();
    if (this.station >= 0) this._play(STATIONS[this.station]);
    return this.name;
  }
  off() { this.station = -1; this._stop(); }
  _stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  _play(st) {
    const rnd = R(st.seed), beat = 60 / st.bpm, step = beat / 2;       // eighth notes
    // a 2-bar melody pattern per chord, made once so the tune repeats like a real song
    const mel = [];
    for (let k = 0; k < 16; k++) mel.push(rnd() < 0.7 ? st.scale[Math.floor(rnd() * st.scale.length)] : null);
    const mel2 = mel.map((n) => (n !== null && rnd() < 0.3 ? st.scale[Math.floor(rnd() * st.scale.length)] : n));
    let t = this.ctx.currentTime + 0.1, i = 0;
    const bars = st.prog.length;
    const sched = () => {
      const c = this.ctx;
      while (t < c.currentTime + 0.4) {
        const bar = Math.floor(i / 8) % bars, s8 = i % 8, root = st.key + st.prog[bar], song = Math.floor(i / (8 * bars)) % 2;
        // drums
        if (st.drums === 'rock') { if (s8 % 4 === 0) this._kick(t); if (s8 % 4 === 2) this._noise(t, 0.12, 0.35, 1800, 'bandpass'); this._noise(t, 0.04, 0.12, 7000); }
        else if (st.drums === 'country') { if (s8 % 4 === 0) this._kick(t, 0.45); if (s8 % 4 === 2) this._noise(t, 0.08, 0.25, 2500, 'bandpass'); }
        else { if (s8 % 2 === 0) this._kick(t, 0.4); if (s8 % 4 === 2) this._noise(t, 0.06, 0.25, 5000); }
        // bass
        if (st.drums === 'country') { if (s8 % 4 === 0) this._tone(st.bass, NOTE(root - 12), t, step * 1.6, 0.35); if (s8 % 4 === 2) this._tone(st.bass, NOTE(root - 5), t, step * 1.6, 0.3); }
        else if (s8 % 2 === 0) this._tone(st.bass, NOTE(root - 12), t, step * 1.7, 0.28, { filter: 900 });
        // chords on the beat (rock: power chords)
        if (s8 % 4 === 0) for (const iv of st.drums === 'rock' ? [0, 7, 12] : [0, 4, 7]) this._tone(st.drums === 'rock' ? 'sawtooth' : 'triangle', NOTE(root + iv), t, step * 3.6, 0.06, { filter: 1800, release: 0.2 });
        // melody (second time round a little different)
        const n = (song ? mel2 : mel)[(bar % 2) * 8 + s8];
        if (n !== null) this._tone(st.lead, NOTE(st.key + 12 + n + (st.prog[bar] > 6 ? 2 : 0)), t, step * 0.9, 0.09, { filter: 3000 });
        t += step; i++;
      }
    };
    sched();
    this.timer = setInterval(sched, 100);
  }

  // ---------------- horn songs and the ice cream song
  _melody(m, voice) {
    if (!this.sfx.live) return 0;
    const beat = 60 / m.bpm; let t = this.ctx.currentTime + 0.02;
    for (const [n, b] of m.notes) { if (n) voice(NOTE(n), t, beat * b * 0.92); t += beat * b; }
    return t - this.ctx.currentTime;
  }
  /** Play the next horn song on this kind of horn. Returns its name. */
  hornSong(kind = 'car') {
    const song = HORN_SONGS[this.songK++ % HORN_SONGS.length];
    const low = kind === 'air' || kind === 'truck' ? -12 : 0;
    this._melody(song, (f, t, d) => {
      const ff = f * Math.pow(2, low / 12);
      this._tone('square', ff, t, d, 0.12, { filter: 2200 }); this._tone('sawtooth', ff * 1.26, t, d, 0.06, { filter: 2000 });
    });
    return song.name;
  }
  /** The ice cream truck's song (loops until turned off). */
  iceCream(on) {
    this.ice = on;
    if (this.iceTimer) { clearTimeout(this.iceTimer); this.iceTimer = null; }
    if (!on) return;
    const loop = () => {
      if (!this.ice) return;
      const len = this._melody(ICE_CREAM, (f, t, d) => { this._tone('triangle', f * 2, t, d, 0.14, { attack: 0.005, release: d * 0.8 }); this._tone('sine', f * 4, t, d * 0.6, 0.05, { attack: 0.005, release: d * 0.5 }); });
      this.iceTimer = setTimeout(loop, (len + 0.6) * 1000);
    };
    loop();
  }
}
