// Every sound is made here; there are no sound files.
import { S } from './save.js?v=ea8af63';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hz = (m) => 440 * 2 ** ((m - 69) / 12), R = Math.random;
class Sound {
  start(ctx) {
    if (this.on) { if (this.c.state !== 'running' && this.c.resume) this.c.resume().catch(() => {}); return; } const K = window.AudioContext || window.webkitAudioContext; if (!K) return; if (!ctx) unmute(); const c = this.c = ctx || new K(); this.on = true; if (!ctx) c.resume().catch(() => {});
    const buf = (s, f) => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate); f(b.getChannelData(0), c.sampleRate); return b; };
    this.nb = buf(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
    this.gb = buf(3, (d) => { for (let k = 0; k < 7000; k++) { const at = Math.floor(R() * (d.length - 400)), n = 20 + R() * 190, a = R() ** 3 * .9; for (let i = 0; i < n; i++) d[at + i] += (R() * 2 - 1) * a * Math.exp(-i / n * 5); } });
    this.fb = buf(3, (d, sr) => { for (let k = 0; k < 420; k++) { const at = Math.floor(R() * (d.length - 3000)), f = 380 + R() * 1500, n = 500 + R() * 1600, a = R() ** 2 * .5; for (let i = 0; i < n; i++) d[at + i] += Math.sin(6.283 * f * (1 + i / n * .5) * i / sr) * a * Math.exp(-i / n * 6); } });
    // scraping: small stick-and-slip chatter with a hard ring to it
    this.sb = buf(3, (d, sr) => { let at = 0; while (at < d.length - 2000) { const f = 2100 + R() * 2600, n = 260 + R() * 700, a = .25 + R() * .75; for (let i = 0; i < n; i++) d[at + i] += (Math.sin(6.283 * f * i / sr) * .5 + (R() * 2 - 1) * .5) * a * Math.exp(-i / n * 5); at += 160 + R() * 900; } });
    const comp = c.createDynamicsCompressor(), up = c.createGain(), lim = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = .006; comp.release.value = .12; up.gain.value = 1.4; lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; comp.connect(up); up.connect(lim); lim.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = S.sound || ctx ? 1 : 0; this.out.connect(comp); const room = c.createConvolver(), send = c.createGain(); room.buffer = buf(.35, (d) => { for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / d.length * 7); }); send.gain.value = .10; this.out.connect(send); send.connect(room); room.connect(comp);
    const loop = (b, type, f, q) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(this.out); s.start(0, R()); return { s, k, g }; };
    this.L = { spray: loop(this.nb, 'highpass', 2000, .3), patter: loop(this.gb, 'bandpass', 1500, .4), scrape: loop(this.sb, 'bandpass', 3000, .7), brush: loop(this.nb, 'bandpass', 2300, .7), foam: loop(this.fb, 'lowpass', 2600, .4), suck: loop(this.nb, 'bandpass', 700, .8), gurgle: loop(this.fb, 'bandpass', 900, .8), air: loop(this.nb, 'highpass', 3200, .4), grit: loop(this.gb, 'highpass', 2600, .3), floss: loop(this.sb, 'bandpass', 1500, 2) };
    // motors: a pair of slightly different tones through a filter
    const motor = (f, type, cut, q) => { const g = c.createGain(), k = c.createBiquadFilter(), os = [1, 1.006, 2.01].map((m, i) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f * m; a.gain.value = [.5, .35, .15][i]; o.connect(a); a.connect(k); o.start(); return o; }); k.type = 'bandpass'; k.frequency.value = cut; k.Q.value = q; g.gain.value = 0; k.connect(g); g.connect(this.out); return { g, f, set: (r) => os.forEach((o, i) => o.frequency.setTargetAtTime(f * r * [1, 1.006, 2.01][i], c.currentTime, .06)) }; };
    this.M = { drill: motor(1150, 'sawtooth', 2100, 1.2), slow: motor(150, 'square', 620, .8), ultra: motor(2900, 'triangle', 3400, 2.5) };
  }
  mute() { if (this.on) this.out.gain.setTargetAtTime(S.sound ? 1 : 0, this.c.currentTime, .03); }
  // what the hand is doing right now: tool, how fast it moves (0 to 1), and whether it is touching something
  hand(id, v, touch) {
    if (!this.on) return; const t = this.c.currentTime, k = cl(v), g = (n, x, T = .05) => this.L[n].g.gain.setTargetAtTime(x, t, T), m = (n, x, r) => { this.M[n].g.gain.setTargetAtTime(x, t, .05); if (r) this.M[n].set(r); }, is = (...a) => a.includes(id);
    g('spray', is('water') ? .14 : is('ultra', 'drill') ? .05 : 0); g('patter', is('water') ? .4 : is('ultra') ? .16 : is('drill') ? .12 : 0); g('air', is('air') ? .22 : 0); g('scrape', is('scaler', 'curette', 'spoon') && touch ? .9 * k : 0, .025); if (is('scaler', 'curette', 'spoon')) this.L.scrape.k.frequency.setTargetAtTime((is('scaler') ? 3300 : 2300) + 1300 * k, t, .05);
    g('brush', is('brush') ? .62 * k : is('dye', 'varnish', 'gel', 'bond') ? .16 * k : 0, .04); if (is('brush')) this.L.brush.k.frequency.setTargetAtTime(1700 + 1600 * k, t, .04); g('foam', is('brush') ? .25 + .5 * k : is('polisher') ? .22 : 0, .08); g('suck', is('suction') ? .40 : 0, .08); g('gurgle', is('suction') ? 1.1 * touch : 0, .05); g('grit', is('polisher') && touch ? .16 : is('ultra') && touch ? .4 : is('drill', 'finish') && touch ? .22 : 0); g('floss', is('floss') ? .55 * k : 0, .03);
    m('drill', is('drill') ? .16 : is('finish') ? .11 : 0, (touch ? .86 : 1) * (is('finish') ? .72 : 1)); m('slow', is('polisher') ? .30 : 0, touch ? .84 : 1); m('ultra', is('ultra') ? (touch ? .20 : .12) : 0, touch ? 1.05 : 1);
  }
  noise(dur, type, f0, f1, v, at = 0, q = 1, atk = .004) { if (!this.on) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .012); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, R()); s.stop(t + dur + .02); }
  tone(f0, f1, dur, v, at = 0, type = 'sine', atk = .005) { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .012); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .02); }
  tap() { this.tone(520, 700, .07, .12, 0, 'triangle'); }
  pick() { this.tone(2300, 2250, .16, .05, 0, 'triangle'); this.tone(3500, 3480, .10, .025, .01); this.noise(.04, 'highpass', 3000, 2500, .14); }
  chip() { const f = 1700 + R() * 1500; this.noise(.018, 'bandpass', f * 1.4, f, .5, 0, 1.2, .001); this.tone(f, f * .8, .03, .16, 0, 'triangle', .001); }
  ding(n = 0) { const m = [72, 74, 76, 79, 81, 84, 86, 88][n % 8]; this.tone(hz(m), hz(m), .5, .12); this.tone(hz(m + 12), hz(m + 12), .3, .04); }
  step() { [76, 83, 88].forEach((n, i) => { this.tone(hz(n), hz(n), .6, .11, i * .08); this.tone(hz(n + 12), hz(n + 12), .3, .03, i * .08); }); }
  done() { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { this.tone(hz(n + 12), hz(n + 12), 1.4, .09, i * .075); }); this.noise(1.2, 'highpass', 5000, 9000, .04, .1); }
  snap() { this.noise(.05, 'bandpass', 1800, 700, .8, 0, 1, .001); this.tone(300, 120, .09, .3); this.noise(.09, 'highpass', 2500, 1500, .2, .05); }
  cloth() { this.noise(.35, 'bandpass', 900, 2200, .3, 0, .7, .1); }
  click() { this.noise(.02, 'bandpass', 2200, 1500, .6, 0, 1, .001); this.tone(900, 700, .03, .16, 0, 'square', .001); }
  beep() { this.tone(1950, 1950, .09, .12, 0, 'sine'); }
  shot() { this.click(); this.tone(980, 980, .5, .10, .06); this.noise(.4, 'bandpass', 300, 260, .2, .05); }
  no() { this.tone(300, 230, .16, .16, 0, 'triangle'); this.tone(250, 190, .18, .14, .12, 'triangle'); }
  creak(v = 1) { this.noise(.05, 'bandpass', 500 + R() * 500, 380, .5 * v, 0, 5, .004); this.tone(190 + R() * 60, 150, .05, .13 * v, 0, 'sawtooth', .003); }
  stick() { this.noise(.03, 'bandpass', 900, 500, .6, 0, 2, .001); this.tone(260, 190, .06, .2, 0, 'triangle'); }
  pop() { this.noise(.05, 'lowpass', 2200, 400, .9, 0, 1, .001); this.tone(210, 640, .11, .5, .01, 'sine', .003); this.tone(420, 1280, .08, .16, .015, 'triangle'); }
  bite() { this.noise(.025, 'bandpass', 1500, 900, .8, 0, 1.4, .001); this.tone(640, 520, .05, .25, 0, 'triangle', .001); }
  squish() { this.noise(.16, 'bandpass', 500, 900, .35, 0, 2.5, .03); }
}
// play even when an iPhone's silent switch is on
function unmute() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* older phone */ }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) return;
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => {}); document.addEventListener('visibilitychange', () => { document.hidden ? a.pause() : a.play().catch(() => {}); });
}
export const A = new Sound();
