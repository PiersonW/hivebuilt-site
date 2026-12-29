// Every sound is made here; there are no sound files. Tools have a loop that follows how fast the hand moves.
import { S } from './save.js?v=6e27758'; import { FOLEY } from './foley.js?v=6e27758';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hz = (m) => 440 * 2 ** ((m - 69) / 12);
class Sound {
  k = 1;
  // ctx is only passed by the sound checks (tools/sounds.js), which record instead of playing
  start(ctx) {
    if (this.on && !ctx) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ctx) unmute(); const c = this.c = ctx || new A(); this.on = true; if (!ctx) c.resume().catch(() => {});
    const buf = (s, f) => { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); f(d); return b; }; this.nb = buf(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    // sand: thousands of tiny separate clicks
    this.gb = buf(3, (d) => { const sr = c.sampleRate; for (let k = 0; k < 9000; k++) { const at = Math.floor(Math.random() * (d.length - 400)), n = 20 + Math.random() * 190, a = Math.pow(Math.random(), 3) * .9; for (let i = 0; i < n; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / n * 5); } });
    // bubbles: soft wet pops
    this.fb = buf(3, (d) => { const sr = c.sampleRate; for (let k = 0; k < 420; k++) { const at = Math.floor(Math.random() * (d.length - 3000)), f = 380 + Math.random() * 1500, n = 500 + Math.random() * 1600, a = Math.pow(Math.random(), 2) * .5; for (let i = 0; i < n; i++) d[at + i] += Math.sin(6.283 * f * (1 + i / n * .5) * i / sr) * a * Math.exp(-i / n * 6); } });
    // out > a small tiled room > even out the levels > louder > a stop so it never crackles
    const comp = c.createDynamicsCompressor(), up = c.createGain(), lim = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = .006; comp.release.value = .12; up.gain.value = 1.5; lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; comp.connect(up); up.connect(lim);
    // soft ceilings: a pile of sounds at once gets rounder, not crackly. bend(range, line, top): straight up to line, then eases to top
    const bend = (range, line, top) => { const g = c.createGain(), w = c.createWaveShaper(), n = 4097, q = new Float32Array(n); g.gain.value = 1 / range; for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * range, a = Math.abs(x); q[i] = Math.sign(x) * (a < line ? a : line + (top - line) * Math.tanh((a - line) / (top - line))); } w.curve = q; g.connect(w); return [g, w]; };
    const [li, lo] = bend(3, .75, .97), [bi, bo] = bend(32, 2, 5); lim.connect(li); lo.connect(c.destination); bo.connect(comp);
    this.out = c.createGain(); this.out.gain.value = S.sound || ctx ? 1 : 0; this.out.connect(bi); const room = c.createConvolver(), send = c.createGain(); room.buffer = buf(.4, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7) * (i < 200 ? i / 200 : 1); }); send.gain.value = .13; bo.connect(send); send.connect(room); room.connect(comp);
    const loop = (b, type, f, q, to = this.out) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(to); s.start(0, Math.random()); return { s, k, g }; };
    this.loop = loop; this.L = { swish: loop(this.nb, 'bandpass', 900, .7), foam: loop(this.fb, 'lowpass', 2600, .4), wipe: loop(this.nb, 'bandpass', 2600, 1.1), spray: loop(this.nb, 'highpass', 1700, .3), sprayLow: loop(this.nb, 'bandpass', 420, .6), drip: loop(this.nb, 'bandpass', 900, .5), fizz: loop(this.gb, 'highpass', 4200, .3), patter: loop(this.gb, 'bandpass', 1500, .4), whirr: loop(this.nb, 'bandpass', 900, 1.6) };
    // the squeak: a rubbery tone that wobbles and only speaks at speed
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = this.sq = c.createGain(), m = c.createOscillator(), mg = c.createGain(); o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = o2.frequency.value = 900; o2.detune.value = 9; m.frequency.value = 23; mg.gain.value = 26; m.connect(mg); mg.connect(o.frequency); mg.connect(o2.frequency); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2.2; g.gain.value = 0; const og = c.createGain(); og.gain.value = .25; o2.connect(og); og.connect(f); o.connect(f); f.connect(g); g.connect(this.out); o.start(); o2.start(); m.start(); this.of = [o.frequency, o2.frequency];
  }
  // sounds from foley.js: made the first time an activity needs them, then kept
  prep(what) { if (!this.on) return; this.B ||= {}; for (const n of { wrap: ['bubble', 'film'], sand: ['fine', 'coarse', 'flop'], squish: ['squelch', 'goo', 'refill', 'crack', 'grind'], spin: ['bonk'] }[what] || []) { const o = FOLEY[n], c = this.c; if (this.B[n] && (!o.loop || this.L[n])) continue; this.B[n] ||= Array.from({ length: o.n }, () => { const b = c.createBuffer(1, Math.round(c.sampleRate * o.s), c.sampleRate); o.f(b.getChannelData(0), c.sampleRate); return b; }); if (o.loop) this.L[n] = this.loop(this.B[n][0], 'lowpass', 9000, .3); } }
  shot(n, v = 1, rate = 1) { const l = this.B?.[n]; if (!l) return; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === this.lastShot) i = (i + 1) % l.length; this.lastShot = i; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = l[i]; s.playbackRate.value = rate; g.gain.value = v * this.k; s.connect(g); g.connect(this.out); s.start(); }
  mute() { if (this.on) this.out.gain.setTargetAtTime(S.sound ? 1 : 0, this.c.currentTime, .03); }
  g(n, v, t = .04) { if (!this.L[n]) return; this.L[n].g.gain.setTargetAtTime(v, this.c.currentTime, t); }
  // tool: '', sponge, squeegee, spray, sand. v = speed (about 0 to 1), wet = is there soap or water under it
  hand(tool, v, wet = 1) {
    if (!this.on) return; const t = this.c.currentTime, k = cl(v);
    this.g('swish', tool === 'sponge' ? .10 + .34 * k : 0, .06); if (tool === 'sponge') this.L.swish.k.frequency.setTargetAtTime(500 + 900 * k, t, .06); this.g('foam', tool === 'sponge' ? .4 + .6 * k : 0, .09); this.g('fizz', tool === 'sponge' ? .10 + .22 * k : 0, .12);
    const s = tool === 'squeegee' && k > .02; this.g('wipe', s ? (wet ? .05 + .17 * k : .24 * k) : 0); if (s) this.L.wipe.k.frequency.setTargetAtTime(wet ? 1900 + 1800 * k : 1100, t, .05); const sq = s ? cl((k - .14) * 1.7) * (wet ? .24 : .09) * (.65 + .35 * Math.sin(t * 5.3)) : 0; this.sq.gain.setTargetAtTime(sq, t, .035); if (s) for (const f of this.of) f.setTargetAtTime((wet ? 760 : 520) + 640 * k + 60 * Math.sin(t * 3.1), t, .05);
    this.g('spray', tool === 'spray' ? .22 : 0, .05); this.g('sprayLow', tool === 'spray' ? .42 + .15 * Math.sin(t * 9) : 0, .05); this.g('patter', tool === 'spray' ? .5 + .4 * k : 0, .06); if (tool === 'spray') this.L.spray.k.frequency.setTargetAtTime(1500 + 700 * k, t, .08);
const cut = tool === 'sand'; this.g('fine', cut ? .16 + .30 * k : 0, .035); this.g('coarse', cut ? .11 + .38 * k : 0, .035); if (cut && this.L.fine) for (const n of ['fine', 'coarse']) this.L[n].s.playbackRate.setTargetAtTime(.8 + .35 * k, t, .08);
  }
  drain(v) { if (this.on) this.g('drip', v * .13, .2); }
  noise(dur, type, f0, f1, v, at = 0, q = 1, atk = .004) { if (!this.on) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); v *= this.k; g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .012); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + .02); }
  tone(f0, f1, dur, v, at = 0, type = 'sine', atk = .005) { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); v *= this.k; g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(v * .012, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .012); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .02); }
  tap() { this.tone(520, 700, .07, .14, 0, 'triangle'); }
  pick(k) { if (k === 'sponge') { this.noise(.16, 'lowpass', 1400, 300, .4); this.tone(240, 380, .1, .1); } else if (k === 'spray') { this.noise(.08, 'bandpass', 1500, 900, .4); this.tone(180, 120, .1, .2); } else { this.tone(1300, 1250, .12, .07, 0, 'triangle'); this.noise(.05, 'highpass', 3000, 2500, .18); } }
  step() { [76, 83].forEach((n, i) => { this.tone(hz(n), hz(n), .5, .13, i * .09); this.tone(hz(n + 12), hz(n + 12), .3, .04, i * .09); }); }
  done() { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { this.tone(hz(n + 12), hz(n + 12), 1.5, .11, i * .075); this.tone(hz(n + 24), hz(n + 24), .8, .03, i * .075); }); this.noise(1.2, 'highpass', 5000, 9000, .05, .1); }
  thud(m) { this.noise(.14, 'lowpass', 900, 130, .5 * m); this.noise(.22, 'bandpass', 3200, 1500, .22 * m, .01, .6); this.tone(130, 62, .13, .34 * m); this.tone(420, 210, .07, .16 * m); }

  // ---- fidgets. p nudges the pitch so no two in a row sound the same; everything has a part above 400 Hz, because
  // phone speakers can't play much below that.
  quiet() { if (!this.on) return; for (const n of ['goo', 'grind', 'whirr']) this.g(n, 0, .05); }
  // pop it: the rubber lets go (click), the hollow rings upward (the "pop"), the sheet thumps
  pop(p = 1) { const k = p * (.96 + Math.random() * .08); this.noise(.022, 'bandpass', 2600 * k, 1300 * k, .85, 0, 1.2, .001); this.tone(430 * k, 1180 * k, .075, .62, .002, 'sine', .002); this.tone(860 * k, 1900 * k, .035, .16, .002, 'triangle', .001); this.tone(210 * k, 110 * k, .08, .42, 0, 'sine', .002); }
  dull() { this.noise(.05, 'lowpass', 900, 300, .35, 0, 1, .002); this.tone(300, 210, .05, .14); }
  flap() { this.noise(.42, 'bandpass', 500, 1900, .32, 0, .8, .16); this.noise(.12, 'lowpass', 1500, 300, .6, .44, 1, .002); this.tone(260, 130, .12, .34, .44); this.tone(620, 380, .06, .14, .44); }
  // bubble wrap: a hard snap, a bit of air, then the plastic settling
  snap(p = 1) { this.shot('bubble', .8 + Math.random() * .2, p); }
  crinkle(v = 1) { this.shot('film', v * (.6 + Math.random() * .4), .85 + Math.random() * .3); }
  flop(m) { this.shot('flop', m, .9 + Math.random() * .2); }
  sheet() { this.noise(.55, 'bandpass', 1400, 4200, .2, 0, .7, .2); for (let i = 0; i < 26; i++) this.noise(.009, 'bandpass', 2800 + Math.random() * 4000, 2600, .06 + Math.random() * .13, Math.random() * .55, 1.5, .001); }
  // keys: thock (deep), click (sharp and high), cream (soft and round), bell (a note with each press)
  key(kind, p, down) {
    const k = p * (.97 + Math.random() * .06); if (!down) { this.noise(.014, 'bandpass', (kind === 'click' ? 5200 : 2600) * k, 2200, kind === 'cream' ? .16 : .34, 0, 1.1, .0008); this.tone(620 * k, 520 * k, .03, .11, 0, 'triangle', .001); return; }
    if (kind === 'click') { this.noise(.009, 'highpass', 4600, 4000, .8, 0, .8, .0006); this.noise(.012, 'bandpass', 3400 * k, 2600, .55, .016, 2, .0006); this.tone(480 * k, 400 * k, .045, .3, .016, 'triangle', .001); }
    else if (kind === 'cream') { this.noise(.04, 'lowpass', 1700 * k, 600, .6, 0, 1, .002); this.tone(390 * k, 300 * k, .075, .46, 0, 'sine', .002); this.tone(780 * k, 640 * k, .04, .12, 0, 'sine', .002); }
    else { this.noise(.012, 'bandpass', 2300 * k, 1500, .6, 0, 1, .0008); this.noise(.055, 'bandpass', 520 * k, 380, .95, .002, 2.6, .001); this.tone(330 * k, 215 * k, .085, .6, .001, 'sine', .002); this.tone(690 * k, 560 * k, .04, .2, .001, 'triangle', .001); }
  }
  bell(m) { const f = hz(m); this.tone(f, f, 1.4, .3, 0, 'sine', .002); this.tone(f * 2, f * 2, .7, .1, 0, 'sine', .002); this.tone(f * 5.4, f * 5.4, .12, .05, 0, 'sine', .001); }
  // squishies: a soft squelch, and a breath of air when Reset fills them back up. The duck squeaks too; the wax ones crack.
  squeak(up) { if (!this.on) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), d = up ? .15 : .21, a = up ? [1500, 2050, 1250] : [980, 1750, 1450]; o.type = 'sawtooth'; o.frequency.setValueAtTime(a[0], t); o.frequency.exponentialRampToValueAtTime(a[1], t + d * .35); o.frequency.exponentialRampToValueAtTime(a[2], t + d); f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 1.6; g.gain.setValueAtTime(0, t); const v = (up ? .3 : .42) * this.k; g.gain.linearRampToValueAtTime(v, t + .012); g.gain.setValueAtTime(v, t + d * .6); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(f); f.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + .02); this.noise(d, 'bandpass', 2600, 1800, .12, 0, 1, .01); }
  squash(v = 1, p = 1) { this.shot('squelch', v, p * (.85 + Math.random() * .25)); }
  refill() { this.shot('refill'); }
  crack(v = 1) { const now = this.on ? this.c.currentTime : 0; if (!this.on || now - (this.ct ?? -1) < .03) return; this.ct = now; this.shot('crack', .3 + .7 * v, .85 + Math.random() * .4); }
  bonk(v = 1) { this.shot('bonk', .25 + .75 * v, .9 + Math.random() * .25); }
  // v = how fast the squishy is being kneaded, w = how much broken wax is moving with it
  knead(v, w = 0) { if (!this.on) return; this.g('goo', .5 * cl(v), .05); this.g('grind', .55 * cl(w), .035); if (this.L.goo) this.L.goo.s.playbackRate.setTargetAtTime(.8 + .4 * cl(v), this.c.currentTime, .1); }
  // spinner: w = turns a second
  whirr(w) { if (!this.on) return; const k = cl(w / 7); this.g('whirr', k ? .07 + .27 * k : 0, .06); this.L.whirr.k.frequency.setTargetAtTime(450 + 1700 * k, this.c.currentTime, .08); }
  tick(v, at = 0) { this.noise(.010, 'bandpass', 3000 + 900 * v, 2300, .16 + .3 * v, at, 2, .0007); this.tone(1250, 900, .012, .1 + .1 * v, at, 'triangle', .001); }
  // busy board
  clack(on) { const k = on ? 1.15 : .9; this.noise(.012, 'highpass', 2600, 2200, .8, 0, .8, .0007); this.noise(.05, 'bandpass', 950 * k, 620 * k, .9, .003, 2.4, .001); this.tone(520 * k, 340 * k, .05, .4, .003, 'triangle', .001); this.noise(.01, 'bandpass', 3600, 3000, .22, .034, 2, .0007); }
  detent(p = 1) { this.noise(.009, 'bandpass', 3300 * p, 2500 * p, .6, 0, 2, .0006); this.tone(900 * p, 620 * p, .02, .26, 0, 'triangle', .001); }
  pen(down) { const k = down ? 1 : 1.3; this.noise(.008, 'highpass', 3800, 3400, .6, 0, 1, .0006); this.tone(1500 * k, 1250 * k, .028, .22, 0, 'triangle', .001); this.noise(.012, 'bandpass', 2300 * k, 1700, .7, .022, 2.2, .0007); }
  bead(v = 1, p = 1) { if (!this.on) return; const now = this.c.currentTime; if (now - (this.bt ?? -1) < .028) return; this.bt = now; v = .15 + .85 * cl(v); const k = p * (.95 + Math.random() * .1); this.noise(.007, 'bandpass', 3600 * k, 3000, .6 * v, 0, 1.5, .0006); this.tone(1180 * k, 1080 * k, .06, .42 * v, 0, 'sine', .001); this.tone(2650 * k, 2500 * k, .025, .14 * v, 0, 'sine', .001); }
}
// Phones: without this, an iPhone with its silent switch on plays nothing at all, because web page sounds count as a ringtone.
function unmute() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* older phone */ }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) return;
  // older iPhones and iPads: a silent recording on repeat does the same job
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => {}); document.addEventListener('visibilitychange', () => { document.hidden ? a.pause() : a.play().catch(() => {}); });
}
// how much each sound is turned up, set with tools/sounds.js so they all come out of a phone about as loud as they should
export const GAIN = { tap: .53, thud: .73, step: .9, done: .83, pop: .38, dull: 1.23, flap: .54, sheet: 1.22, thock: .45, click: .36, cream: .43, keyup: .85, bell: .34, squeak: .68, tick: .52, clack: .36, detent: .86, pen: .41, bead: .49, snap: .38, crinkle: .22, refill: .18, crack: .36, squash: .23, flop: .36, bonk: .25 };
for (const n of ['tap', 'thud', 'step', 'done', 'pop', 'dull', 'flap', 'snap', 'crinkle', 'sheet', 'key', 'bell', 'squash', 'refill', 'crack', 'bonk', 'flop', 'squeak', 'tick', 'clack', 'detent', 'pen', 'bead']) { const f = Sound.prototype[n]; Sound.prototype[n] = function (...a) { const o = this.k; this.k = GAIN[n === 'key' ? (a[2] ? a[0] : 'keyup') : n] ?? 1; f.apply(this, a); this.k = o; }; }
export { Sound };
export const A = new Sound();
