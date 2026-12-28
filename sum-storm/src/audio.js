// All sound is made here: pops, notes that climb with the combo, and a small tune that adds players as the combo grows.
import { S } from './save.js?v=e11594b';
let ac, out, mus, timer, beat = 0, nextAt = 0, level = 0, noise;
export function wake() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ac = new A(); const lim = ac.createDynamicsCompressor(); lim.connect(ac.destination); out = ac.createGain(); out.gain.value = S.sound ? .5 : 0; out.connect(lim); mus = ac.createGain(); mus.gain.value = S.music ? .16 : 0; mus.connect(lim);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextAt = ac.currentTime + .1; timer = setInterval(tune, 90);
}
export function levels() { if (!ac) return; out.gain.setTargetAtTime(S.sound ? .5 : 0, ac.currentTime, .05); mus.gain.setTargetAtTime(S.music ? .16 : 0, ac.currentTime, .1); }
export const setCombo = (n) => { level = n; };
export const hush = (on) => { if (!ac) return; mus.gain.setTargetAtTime(!S.music ? 0 : on ? .04 : .16, ac.currentTime, .2); };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function tone(m, at, len, type = 'triangle', v = .3, to = out, slide = 0) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz(m), at); if (slide) o.frequency.exponentialRampToValueAtTime(hz(m + slide), at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .008); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g).connect(to); o.start(at); o.stop(at + len + .02); }
function hiss(at, len, f, v = .3, to = out, type = 'bandpass') { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.001, at + len); s.connect(q).connect(g).connect(to); s.start(at, Math.random() * .5); s.stop(at + len); }
const PENTA = [0, 2, 4, 7, 9];
const FX = {
  shoot: (t) => tone(84, t, .13, 'square', .07, out, -22),
  pop: (t, n) => { hiss(t, .12, 1500, .5); tone(55, t, .14, 'sine', .5, out, -18); const m = 67 + PENTA[n % 5] + 12 * Math.floor(Math.min(n, 14) / 5); tone(m, t + .03, .35, 'triangle', .34); tone(m + 7, t + .11, .4, 'triangle', .26); },
  miss: (t) => { tone(52, t, .28, 'sine', .4, out, -5); tone(47, t + .13, .3, 'sine', .3, out, -3); },
  past: (t) => hiss(t, .5, 700, .2), coin: (t, n) => tone(79 + PENTA[n % 5], t, .14, 'triangle', .22), tap: (t) => tone(76, t, .07, 'triangle', .16),
  surge: (t) => [60, 64, 67, 72, 76, 79].forEach((m, i) => tone(m, t + i * .06, .3, 'sawtooth', .1)), win: (t) => [[67, 0], [67, .12], [67, .24], [72, .36], [76, .54], [79, .72], [84, .9]].forEach(([m, d]) => { tone(m, t + d, .5, 'triangle', .3); tone(m - 12, t + d, .5, 'square', .06); }),
  buy: (t) => { hiss(t, .06, 3000, .3); hiss(t + .12, .06, 2400, .3); tone(72, t + .24, .4, 'triangle', .3); tone(79, t + .32, .5, 'triangle', .3); }, thunder: (t) => { hiss(t, .9, 160, .8, out, 'lowpass'); }, block: (t, n) => tone(72 + PENTA[n % 5] + 12 * (Math.floor(n / 5) % 2), t, .1, 'triangle', .13),
};
export const play = (n, a = 0) => { if (ac && S.sound && ac.state === 'running') FX[n]?.(ac.currentTime + .005, a); };
const BASS = [48, 48, 53, 55, 45, 45, 53, 55], LEAD = [72, 0, 76, 0, 79, 76, 0, 74, 0, 72, 74, 0, 76, 0, 0, 0, 77, 0, 76, 74, 0, 72, 0, 74, 0, 76, 0, 72, 0, 0, 67, 0];
function tune() { if (document.hidden || ac.state !== 'running') { nextAt = Math.max(nextAt, ac.currentTime); return; } while (nextAt < ac.currentTime + .25) { const s = .148 - Math.min(level, 12) * .0018, i = beat % 128, t = Math.max(nextAt, ac.currentTime), b = BASS[Math.floor(i / 16)]; if (S.music) { if (i % 8 === 0 || i % 8 === 5) tone(b - 0, t, .3, 'triangle', .55, mus); if (i % 4 === 2) for (const k of [12, 16, 19]) tone(b + k - (k === 16 && b === 45 ? 1 : 0), t, .12, 'triangle', .2, mus); const l = LEAD[i % 32]; if (l && (i < 96 || level > 3)) tone(l, t, .24, 'square', .1, mus); if (level >= 3 && i % 2 === 0) hiss(t, .03, 7000, .25, mus, 'highpass'); if (level >= 5 && i % 8 === 4) hiss(t, .1, 1800, .5, mus); if (level >= 5 && i % 8 === 0) tone(36, t, .16, 'sine', 1.1, mus, -12); if (level >= 8 && l) tone(l + 12, t, .18, 'triangle', .14, mus); } nextAt = t + s; beat++; } }

// Reading out loud, with the voice built into the device
export const canTalk = () => 'speechSynthesis' in window;
export function say(s) { if (!canTalk() || !S.sound) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(s.replaceAll('−', ' minus ').replaceAll('+', ' plus ').replaceAll('=', ' equals ')); u.lang = 'en-US'; u.rate = .95; u.pitch = 1.1; speechSynthesis.speak(u); } catch { /* no voice */ } }
export const quiet = () => { try { speechSynthesis.cancel(); } catch { /* no voice */ } };
