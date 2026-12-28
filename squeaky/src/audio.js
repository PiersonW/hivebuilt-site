// Every sound is made here; there are no sound files. Tools have a loop that follows how fast the hand moves.
import { S } from './save.js?v=ab7d87b';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hz = (m) => 440 * 2 ** ((m - 69) / 12);
class Sound {
  start() {
    if (this.on) { if (this.c.state !== 'running') this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(); this.on = true;
    const buf = (s, f) => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); f(d); return b; }; this.nb = buf(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    // sand: thousands of tiny separate clicks
    this.gb = buf(3, (d) => { const sr = c.sampleRate; for (let k = 0; k < 9000; k++) { const at = Math.floor(Math.random() * (d.length - 400)), n = 20 + Math.random() * 190, a = Math.pow(Math.random(), 3) * .9; for (let i = 0; i < n; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / n * 5); } });
    // bubbles: soft wet pops
    this.fb = buf(3, (d) => { const sr = c.sampleRate; for (let k = 0; k < 420; k++) { const at = Math.floor(Math.random() * (d.length - 3000)), f = 380 + Math.random() * 1500, n = 500 + Math.random() * 1600, a = Math.pow(Math.random(), 2) * .5; for (let i = 0; i < n; i++) d[at + i] += Math.sin(6.283 * f * (1 + i / n * .5) * i / sr) * a * Math.exp(-i / n * 6); } });
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(c.destination); this.out = c.createGain(); this.out.gain.value = S.sound ? .9 : 0; this.out.connect(comp);
    const loop = (b, type, f, q, to = this.out) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(to); s.start(0, Math.random()); return { s, k, g }; };
    this.L = { swish: loop(this.nb, 'bandpass', 900, .7), foam: loop(this.fb, 'lowpass', 2600, .4), wipe: loop(this.nb, 'bandpass', 2600, 1.1), spray: loop(this.nb, 'highpass', 1700, .3), sprayLow: loop(this.nb, 'bandpass', 420, .6), sand: loop(this.gb, 'bandpass', 3000, .5), sandLow: loop(this.gb, 'lowpass', 700, .6), drip: loop(this.nb, 'bandpass', 700, .5) };
    // the squeak: a rubbery tone that wobbles and only speaks at speed
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = this.sq = c.createGain(), m = c.createOscillator(), mg = c.createGain(); o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = o2.frequency.value = 900; o2.detune.value = 9; m.frequency.value = 23; mg.gain.value = 26; m.connect(mg); mg.connect(o.frequency); mg.connect(o2.frequency); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2.2; g.gain.value = 0; const og = c.createGain(); og.gain.value = .25; o2.connect(og); og.connect(f); o.connect(f); f.connect(g); g.connect(this.out); o.start(); o2.start(); m.start(); this.of = [o.frequency, o2.frequency];
  }
  mute() { if (this.on) this.out.gain.setTargetAtTime(S.sound ? .9 : 0, this.c.currentTime, .03); }
  g(n, v, t = .04) { this.L[n].g.gain.setTargetAtTime(v, this.c.currentTime, t); }
  // tool: '', sponge, squeegee, spray, sand. v = speed (about 0 to 1), wet = is there soap or water under it
  hand(tool, v, wet = 1) {
    if (!this.on) return; const t = this.c.currentTime, k = cl(v);
    this.g('swish', tool === 'sponge' ? .10 + .34 * k : 0, .06); if (tool === 'sponge') this.L.swish.k.frequency.setTargetAtTime(500 + 900 * k, t, .06); this.g('foam', tool === 'sponge' ? .35 + .5 * k : 0, .09);
    const s = tool === 'squeegee' && k > .02; this.g('wipe', s ? (wet ? .05 + .17 * k : .24 * k) : 0); if (s) this.L.wipe.k.frequency.setTargetAtTime(wet ? 1900 + 1800 * k : 1100, t, .05); const sq = s ? cl((k - .14) * 1.7) * (wet ? .15 : .06) * (.65 + .35 * Math.sin(t * 5.3)) : 0; this.sq.gain.setTargetAtTime(sq, t, .035); if (s) for (const f of this.of) f.setTargetAtTime((wet ? 760 : 520) + 640 * k + 60 * Math.sin(t * 3.1), t, .05);
    this.g('spray', tool === 'spray' ? .30 : 0, .05); this.g('sprayLow', tool === 'spray' ? .42 + .15 * Math.sin(t * 9) : 0, .05); if (tool === 'spray') this.L.spray.k.frequency.setTargetAtTime(1500 + 700 * k, t, .08);
    this.g('sand', tool === 'sand' ? .25 + 1.5 * k : 0, .03); this.g('sandLow', tool === 'sand' ? .3 + 1.6 * k : 0, .03);
  }
  drain(v) { if (this.on) this.g('drip', v * .10, .2); }
  noise(dur, type, f0, f1, v, at = 0, q = 1) { if (!this.on) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + .02); }
  tone(f0, f1, dur, v, at = 0, type = 'sine') { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .02); }
  tap() { this.tone(520, 700, .07, .14, 0, 'triangle'); }
  pick(k) { if (k === 'sponge') { this.noise(.16, 'lowpass', 1400, 300, .4); this.tone(240, 380, .1, .1); } else if (k === 'spray') { this.noise(.08, 'bandpass', 1500, 900, .4); this.tone(180, 120, .1, .2); } else { this.tone(1300, 1250, .12, .07, 0, 'triangle'); this.noise(.05, 'highpass', 3000, 2500, .18); } }
  step() { [76, 83].forEach((n, i) => { this.tone(hz(n), hz(n), .5, .13, i * .09); this.tone(hz(n + 12), hz(n + 12), .3, .04, i * .09); }); }
  done() { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { this.tone(hz(n + 12), hz(n + 12), 1.5, .11, i * .075); this.tone(hz(n + 24), hz(n + 24), .8, .03, i * .075); }); this.noise(1.2, 'highpass', 5000, 9000, .05, .1); }
  thud(m) { this.noise(.14, 'lowpass', 900, 130, .5 * m); this.noise(.22, 'bandpass', 3200, 1500, .22 * m, .01, .6); this.tone(130, 62, .13, .34 * m); }
}
export const A = new Sound();
