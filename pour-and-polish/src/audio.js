// All sounds are made here from noise and tones
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export class Sound {
  constructor() { this.on = false; this.muted = false; this.L = {}; }
  start() {
    if (this.on) { if (this.c.state !== 'running') this.c.resume(); return; } try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phone */ }
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.on = true; this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; this.out.connect(cp); cp.connect(c.destination);
    // a small stone room
    const n = c.sampleRate * .9 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4; } const cv = c.createConvolver(); cv.buffer = ir; const rv = c.createGain(); rv.gain.value = .16; this.out.connect(cv); cv.connect(rv); rv.connect(cp);
    const N = this.N = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = N.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const B = this.B = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), b = B.getChannelData(0); let q = 0; for (let i = 0; i < b.length; i++) { q = (q + .02 * (Math.random() * 2 - 1)) / 1.02; b[i] = q * 3.5; }
    this.loop('sand', N, 'bandpass', 4200, .7); this.loop('kiln', B, 'lowpass', 420, .5); this.loop('hiss', N, 'highpass', 5200, .5); this.loop('pour', B, 'bandpass', 700, .8); this.loop('water', N, 'bandpass', 1900, .5); this.loop('buff', B, 'bandpass', 1300, 1.2); this.loop('fire', N, 'lowpass', 900, .3); this.loop('air', B, 'lowpass', 160, .4); this.set('air', .12);
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 118; g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; o.connect(f); f.connect(g); g.connect(this.out); o.start(); this.L.motor = { g: g.gain, f: o.frequency };
  }
  loop(k, buf, type, fr, Q) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = fr; f.Q.value = Q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(0, Math.random()); this.L[k] = { g: g.gain, f: f.frequency }; }
  set(k, v, f) { if (!this.on) return; const t = this.c.currentTime; this.L[k].g.setTargetAtTime(v, t, .07); if (f) this.L[k].f.setTargetAtTime(f, t, .07); }
  quiet() { for (const k in this.L) if (k !== 'air' && k !== 'kiln') this.set(k, 0); }
  mute(m) { this.muted = m; if (this.on) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .03); }
  noise(d, type, f0, f1, v, at = 0, Q = 1) { if (!this.on) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.N; f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + d + .02); }
  tone(f0, f1, d, v, at = 0, type = 'sine') { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + .02); }
  thud(v = 1) { const r = .92 + Math.random() * .16; this.tone(120 * r, 52, .16, .75 * v); this.noise(.09, 'lowpass', 900 * r, 240, .5 * v); this.noise(.12, 'bandpass', 3600, 2200, .1 * v); }
  wood(v = 1, p = 1) { this.tone(310 * p, 190 * p, .07, .4 * v, 0, 'triangle'); this.noise(.05, 'bandpass', 1500 * p, 700, .5 * v, 0, 1.6); }
  clink(v = 1, p = 1) { for (const [f, d, a] of [[1710, .5, .16], [2890, .35, .1], [4530, .22, .07], [6100, .12, .04]]) this.tone(f * p, f * p * .998, d, a * v); this.noise(.02, 'highpass', 4000, 3000, .25 * v); }
  crack(v = 1) { this.thud(.7 * v); for (let i = 0; i < 6; i++) this.noise(.03 + Math.random() * .05, 'bandpass', 1200 + Math.random() * 2600, 700, .35 * v, Math.random() * .16, 1.4); this.noise(.45, 'bandpass', 3000, 1500, .14 * v, .05, .6); }
  slide() { this.noise(.7, 'bandpass', 900, 2600, .28, 0, .8); }
  saw(v = 1) { this.noise(.1, 'bandpass', 2700 + Math.random() * 500, 3300, .5 * v, 0, 2.2); this.tone(620, 700, .08, .07 * v, 0, 'sawtooth'); }
  light() { this.noise(.5, 'lowpass', 300, 1400, .9); this.tone(70, 45, .5, .5); }
  splat() { this.noise(.3, 'highpass', 3000, 6000, .2); }
  done() { [523, 659, 784, 1047].forEach((f, i) => { this.tone(f, f, 1.1, .13, i * .09); this.tone(f * 2.01, f * 2, .6, .04, i * .09); }); }
  tick() { this.tone(900, 700, .04, .12, 0, 'triangle'); }
}
