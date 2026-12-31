// Every sound is made here; there are no sound files.
import { S } from './save.js?v=5304eef';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hz = (m) => 440 * 2 ** ((m - 69) / 12), rn = (a, b) => a + Math.random() * (b - a);
class Sound {
  start() {
    if (this.on) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; } const W = window.AudioContext || window.webkitAudioContext; if (!W) return; unmute(); const c = this.c = new W(); this.on = true; c.resume().catch(() => {});
    const buf = (s, f) => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate); f(b.getChannelData(0), c.sampleRate); return b; }; this.nb = buf(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const drops = (n, lo, hi, len, pw) => buf(3, (d, sr) => { for (let k = 0; k < n; k++) { const at = Math.floor(Math.random() * (d.length - 4000)), f = rn(lo, hi), m = rn(.4, 1) * len, a = Math.pow(Math.random(), pw) * .5; for (let i = 0; i < m; i++) d[at + i] += Math.sin(6.283 * f * (1 + i / m * .6) * i / sr) * a * Math.exp(-i / m * 6); } }); this.fb = drops(420, 380, 1900, 2000, 2); this.gb = drops(5000, 1800, 6000, 160, 3);
    const comp = c.createDynamicsCompressor(), up = c.createGain(), lim = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; up.gain.value = 1.5; lim.threshold.value = -5; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; comp.connect(up); up.connect(lim); lim.connect(c.destination); this.out = c.createGain(); this.out.gain.value = S.sound ? 1 : 0; this.out.connect(comp);
    const room = c.createConvolver(), send = c.createGain(); room.buffer = buf(.4, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); }); send.gain.value = .11; this.out.connect(send); send.connect(room); room.connect(comp);
    const loop = (b, type, f, q) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(this.out); s.start(0, Math.random()); return { s, k, g }; };
    this.L = { air: loop(this.nb, 'bandpass', 1500, .8), slurp: loop(this.fb, 'bandpass', 900, .8), swish: loop(this.nb, 'bandpass', 900, .7), foam: loop(this.fb, 'lowpass', 2600, .4), spray: loop(this.nb, 'highpass', 1900, .3), cream: loop(this.nb, 'lowpass', 520, .8), peel: loop(this.gb, 'bandpass', 2600, .5), fan: loop(this.nb, 'bandpass', 520, .5) };
    const m = this.m = c.createGain(), lp = this.mlp = c.createBiquadFilter(); m.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 900; this.mo = [1, 2.01, 3.98].map((k, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = 96 * k; g.gain.value = [.5, .5, .2][i]; o.connect(g); g.connect(lp); o.start(); return [o, k]; }); lp.connect(m); m.connect(this.out);
  }
  mute() { if (this.on) this.out.gain.setTargetAtTime(S.sound ? 1 : 0, this.c.currentTime, .03); }
  g(n, v, t = .05) { if (this.on) this.L[n].g.gain.setTargetAtTime(v, this.c.currentTime, t); }
  // the pump: power 1 to 3, seal = pressed on skin, busy = something is coming out
  pump(on, power = 2, seal = 0, busy = 0) { if (!this.on) return; const t = this.c.currentTime, f = (78 + power * 20) * (1 + seal * .13 - busy * .10); this.m.gain.setTargetAtTime(on ? .10 + power * .018 : 0, t, on ? .06 : .12); this.mlp.frequency.setTargetAtTime(700 + power * 260 - seal * 260, t, .08); for (const [o, k] of this.mo) o.frequency.setTargetAtTime((on ? f : 46) * k, t, on ? .09 : .2); this.g('air', on ? (.20 + power * .05) * (1 - seal * .55) : 0, .06); this.L.air.k.frequency.setTargetAtTime(1500 + power * 350 - seal * 700, t, .06); this.g('slurp', on ? busy * 1.3 : 0, .05); }
  hand(n, v) { if (!this.on) return; const k = cl(v); this.g('swish', n === 'sponge' ? .10 + .3 * k : n === 'brush' ? .05 + .14 * k : 0); this.g('foam', n === 'sponge' ? .4 + .5 * k : 0, .08); this.g('spray', n === 'spray' ? .3 : 0); this.g('cream', n === 'cream' ? .16 + .5 * k : 0); this.g('fan', n === 'fan' ? .5 : 0, .2); this.g('peel', n === 'peel' ? .15 + 2.2 * k : 0, .03); }
  noise(dur, type, f0, f1, v, at = 0, q = 1, atk = .003) { if (!this.on) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + .02); }
  tone(f0, f1, dur, v, at = 0, type = 'sine', atk = .003) { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .02); }
  tap() { this.tone(520, 700, .07, .3, 0, 'triangle'); }
  // a blackhead letting go: a small wet "thp"
  thp() { const now = this.on ? this.c.currentTime : 0; if (now - (this.tt || -1) < .03) return; this.tt = now; const k = rn(.8, 1.3); this.tone(360 * k, 1250 * k, .055, .5, 0, 'sine', .002); this.noise(.03, 'bandpass', 2200 * k, 900, .5, 0, 1.2, .001); }
  pop() { const k = rn(.9, 1.1); this.noise(.025, 'bandpass', 1700 * k, 800, 1, 0, 1, .001); this.tone(300 * k, 900 * k, .09, .8, .002); this.tone(180, 90, .1, .55); this.squelch(.05); }
  squelch(at = 0, v = 1) { for (let i = 0; i < 5; i++) { const f = rn(260, 760); this.tone(f, f * rn(1.4, 2.1), rn(.04, .09), .26 * v, at + i * .045 + rn(0, .02)); } this.noise(.22, 'bandpass', 700, 1500, .32 * v, at, 2.5, .03); }
  plip() { const now = this.on ? this.c.currentTime : 0; if (now - (this.pt || -1) < .05) return; this.pt = now; const f = rn(700, 1300); this.tone(f, f * .7, .04, .12, 0, 'triangle'); }
  dump() { for (let i = 0; i < 16; i++) { const f = rn(160, 420); this.tone(f, f * .55, .08, .3, .25 + i * .03 + rn(0, .03)); } this.noise(.5, 'lowpass', 900, 260, .7, .25, 1, .05); }
  pluck() { this.tone(1500, 2300, .03, .35, 0, 'triangle', .001); this.noise(.015, 'highpass', 4000, 3000, .4, 0, 1, .001); }
  gold() { [84, 88, 91, 96].forEach((n, i) => this.tone(hz(n), hz(n), .7, .2, i * .07)); }
  step() { [76, 83].forEach((n, i) => this.tone(hz(n), hz(n), .5, .2, i * .09)); }
  shutter() { this.noise(.03, 'highpass', 3000, 2500, .7); this.noise(.05, 'bandpass', 1500, 900, .7, .08); }
  done() { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { this.tone(hz(n + 12), hz(n + 12), 1.4, .15, i * .075); }); }
}
// Phones: without this, an iPhone with its silent switch on plays nothing at all, because web page sounds count as a ringtone.
function unmute() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* older phone */ }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) return;
  // older iPhones and iPads: a silent recording on repeat does the same job
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => {}); document.addEventListener('visibilitychange', () => { document.hidden ? a.pause() : a.play().catch(() => {}); });
}
export const A = new Sound();
