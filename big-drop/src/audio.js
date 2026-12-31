// Every sound is made here; there are no sound files.
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function unmute() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* older phone */ }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) return;
  // older iPhones and iPads: a silent recording on repeat does the same job
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => {}); document.addEventListener('visibilitychange', () => { document.hidden ? a.pause() : a.play().catch(() => {}); });
}
// how much each sound is turned up, set with tools/sounds.js so they all come out of a phone about as loud as they should
export const GAIN = { tap: .53, thud: .73, step: .9, done: .83, pop: .38, dull: 1.23, flap: .54, sheet: 1.22, thock: .45, click: .36, cream: .43, keyup: .85, bell: .34, squeak: .68, tick: .52, clack: .36, detent: .86, pen: .41, bead: .49, snap: .38, crinkle: .22, refill: .18, crack: .36, squash: .23, flop: .36, bonk: .25 };
const SCALE = [0, 2, 4, 7, 9];
class Sound {
  muted = localStorage.getItem('bigdrop.mute') === '1';
  start() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return; unmute(); const c = this.c = new X(); c.resume().catch(() => {});
    const b = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .9; this.out.connect(comp); comp.connect(c.destination);
    const loop = (type, f, q) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k); k.connect(g); g.connect(this.out); s.start(0, Math.random() * 2); return { f: k.frequency, g: g.gain }; };
    this.wind = loop('bandpass', 380, .8); this.rain = loop('highpass', 3200, .3);
  }
  mute() { this.muted = !this.muted; localStorage.setItem('bigdrop.mute', this.muted ? '1' : '0'); if (this.out) this.out.gain.value = this.muted ? 0 : .9; }
  // speed: how hard you are moving; wet: how rainy it is around you
  air(speed, wet, on) { if (!this.c) return; const t = this.c.currentTime; this.wind.g.setTargetAtTime(on ? .1 + .16 * cl(speed) : 0, t, .12); this.wind.f.setTargetAtTime(300 + 520 * cl(speed), t, .12); this.rain.g.setTargetAtTime(on ? .035 * wet : 0, t, .4); }
  tone(f, f2, len, vol, type = 'sine', at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + .05); }
  noise(type, f, f2, len, vol, at = 0, rise = .01) { if (!this.c) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; k.type = type; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(k); k.connect(g); g.connect(this.out); s.start(t, Math.random() * 2); s.stop(t + len + .05); }
  // a drip: the note climbs with each catch in a row and gets deeper as you grow
  drip(kind, chain, grown) { const n = SCALE[(chain - 1) % 5] + 12 * Math.min(2, (chain - 1) / 5 | 0), f = 620 * 2 ** (n / 12) * 2 ** (-1.7 * grown); if (kind === 2) { this.tone(f * .3, f * .75, .34, .5); this.tone(f * .6, f * 1.3, .22, .22, 'sine', .07); this.noise('bandpass', 500, 1500, .22, .16); } else { this.tone(f, f * 1.75, kind ? .15 : .09, kind ? .3 : .2); } }
  level() { [0, 4, 7, 12].forEach((n, i) => this.tone(523 * 2 ** (n / 12), 523 * 2 ** (n / 12), .28, .11, 'triangle', i * .07)); }
  thunder(k = 1) { this.noise('lowpass', 900, 90, 2.6, .5 * k, .25, .06); this.noise('lowpass', 300, 60, 3.4, .5 * k, .6, .3); }
  splash(g) { const L = .5 + g * 2.4; this.noise('lowpass', 2600, 240, L, .5 + .4 * g, 0, .006); this.noise('highpass', 2600, 1200, L * .8, .1 + .22 * g, .05, .05); this.tone(320 - 250 * g, 38, .35 + g * .9, .5 + .3 * g); const n = 5 + g * 34; for (let i = 0; i < n; i++) this.tone(500 + Math.random() * 1500, 900 + Math.random() * 1900, .05 + Math.random() * .06, .03 + Math.random() * .06, 'sine', .35 + g * .8 + Math.random() * (.5 + g * 1.7)); }
}
export const A = new Sound();
