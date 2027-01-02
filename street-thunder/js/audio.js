// All sound is synthesised: engine, boost, tyres, hits and a looping rock backing.
const Sound = (() => {
  let ac, master, eng, nb, music, on = true, musicOn = true, seq = null;
  const noise = () => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const loop = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return { g: g.gain, f: fl.frequency }; };
  const curve = k => { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k); } return c; };
  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      ac = new A(); master = ac.createGain(); master.gain.value = on ? .55 : 0; const cp = ac.createDynamicsCompressor(); master.connect(cp).connect(ac.destination); nb = noise();
      const g = ac.createGain(); g.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; const ws = ac.createWaveShaper(); ws.curve = curve(3);
      const os = [['sawtooth', 1, .5], ['square', .5, .35], ['sawtooth', 1.505, .18]].map(([t, m, v]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = t; og.gain.value = v; o.connect(og).connect(ws); o.start(); return [o, m]; });
      ws.connect(lp).connect(g).connect(master); eng = { g: g.gain, lp: lp.frequency, os, wind: loop('bandpass', 600, .6), boost: loop('lowpass', 500, 1), skid: loop('bandpass', 1900, 5), rpm: 0, gear: 1 };
      music = ac.createGain(); music.gain.value = musicOn ? .34 : 0; music.connect(master);
    } catch (e) { ac = null; }
  }
  const T = (p, v, t = .05) => p.setTargetAtTime(v, ac.currentTime, t);
  function engine(v, top, gas, boost, slide, air, live) {
    if (!ac) return; if (!live) { T(eng.g, 0, .15); T(eng.wind.g, 0, .2); T(eng.boost.g, 0, .1); T(eng.skid.g, 0, .05); return; }
    const r = Math.min(1.15, v / top), gears = [0, .2, .36, .52, .68, .84, 1.3]; let g = 1; while (g < 6 && r > gears[g]) g++; const lo = gears[g - 1], t = (r - lo) / (gears[g] - lo), want = .42 + t * .5 + (air ? .25 : 0) + (gas ? .06 : -.05);
    eng.rpm += (want - eng.rpm) * .25; const f = 52 + eng.rpm * 125; for (const [o, m] of eng.os) T(o.frequency, f * m, .02);
    T(eng.lp, 380 + eng.rpm * (gas ? 2300 : 900)); T(eng.g, (gas ? .17 : .09)); T(eng.wind.g, r * r * .16); T(eng.wind.f, 400 + r * 900); T(eng.boost.g, boost * .5); T(eng.boost.f, 350 + boost * 900); T(eng.skid.g, slide * .13);
  }
  function hit(f, q, len, vol, type = 'lowpass', to) { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = nb; const fl = ac.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + len); const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(fl).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len); }
  function tone(f, len, vol, type = 'square', to, when = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(master); o.start(t); o.stop(t + len + .02); }
  const fx = {
    beep: () => tone(440, .22, .25), go: () => { tone(880, .6, .3); tone(1320, .6, .15); }, low: () => tone(980, .1, .2),
    can: e => { tone(e.red ? 520 : 660, .1, .2, 'triangle'); tone(e.red ? 1040 : 990, .25, .2, 'triangle', 0, .07); }, bolt: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, .2, 'triangle', 0, i * .08)),
    boost: () => hit(300, 1, .5, .7, 'lowpass', 2600), check: () => { tone(784, .14, .22); tone(1175, .35, .22, 'square', 0, .12); }, pass: () => tone(700, .08, .08, 'triangle', 900), crash: () => { hit(1600, .7, .9, 1.1, 'lowpass', 90); hit(3000, 3, .4, .5, 'bandpass'); tone(120, .4, .5, 'sawtooth', 35); },
    smash: () => { hit(2200, .7, .55, 1, 'lowpass', 120); tone(160, .3, .4, 'sawtooth', 40); }, knock: () => { hit(900, 1, .3, .9, 'lowpass', 120); tone(220, .2, .3, 'square', 70); }, kick: () => hit(700, 1, .16, .7, 'lowpass', 150), bump: () => hit(500, 1, .14, .6), scrape: () => hit(3200, 2, .12, .35, 'bandpass'), land: () => hit(260, 1, .25, .8, 'lowpass', 70),
    hop: () => tone(180, .16, .2, 'triangle', 360), whoosh: () => hit(500, 1.2, .35, .5, 'bandpass', 1800), cut: () => hit(1400, .8, .4, .9, 'lowpass', 200), thunder: () => { hit(700, .5, 2.4, .7, 'lowpass', 50); }, buy: () => { tone(660, .09, .2); tone(880, .2, .2, 'square', 0, .08); }, no: () => tone(150, .2, .2), ui: () => tone(520, .05, .09, 'triangle'),
    finish: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, .5, .18, 'square', 0, i * .11)), timeout: () => [330, 262, 196].forEach((f, i) => tone(f, .4, .2, 'sawtooth', 0, i * .25)),
  };
  fx.launch = fx.boost; fx.timeout = fx.timeout;
  // ---------- music: sixteenth-note sequencer ----------
  const RIFF = [[0, 0, 12, 0, 0, 10, 0, 7, 0, 0, 12, 0, 3, 0, 5, 7], [0, 0, 12, 0, 0, 10, 0, 7, 8, 8, 20, 8, 10, 10, 22, 10]], CH = [0, 0, 3, 5, 0, 0, 8, 10];
  let ws; function play(tier) {
    if (!ac) return; stopMusic(); const bpm = 138 + tier * 8, st = 60 / bpm / 4, root = [41.2, 43.65, 38.9, 36.7][tier] * 2; let n = 0, next = ac.currentTime + .1;
    if (!ws) { ws = ac.createWaveShaper(); ws.curve = curve(5); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; const g = ac.createGain(); g.gain.value = .26; ws.connect(f).connect(g).connect(music); }
    const note = (f, t, len, v, type, dst) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(.0001, t + len * .6, len * .2); o.connect(g).connect(dst); o.start(t); o.stop(t + len * 1.6); };
    const nz = (t, f, len, v, type) => { const s = ac.createBufferSource(); s.buffer = nb; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(fl).connect(g).connect(music); s.start(t, Math.random()); s.stop(t + len); };
    seq = setInterval(() => {
      if (ac.currentTime > next + 1) next = ac.currentTime + .05;
      while (next < ac.currentTime + .2) {
        const i = n % 16, bar = (n / 16 | 0), ch = CH[bar % 8], t = next, k = 2 ** (1 / 12), f = root * k ** ch;
        if (i % 8 === 0 || i === 10 || (i === 6 && bar % 2)) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(music); o.start(t); o.stop(t + .3); }
        if (i % 8 === 4) { nz(t, 1500, .18, .7, 'highpass'); note(190, t, .09, .4, 'triangle', music); } if (i % 2 === 0) nz(t, 7500, i % 4 === 2 ? .09 : .04, .22, 'highpass');
        note(f * k ** RIFF[bar % 2][i], t, st * 1.1, .5, 'sawtooth', music);
        if (bar % 8 > 1 && (i === 0 || i === 6 || i === 12)) for (const q of [12, 19, 24]) note(f * k ** q, t, st * (i === 12 ? 4 : 5), .3, 'sawtooth', ws);
        next += st; n++;
      }
    }, 60);
  }
  function stopMusic() { if (seq) clearInterval(seq); seq = null; }
  return { start, engine, play, stopMusic, fx: (n, e) => { if (ac && fx[n]) try { fx[n](e || {}); } catch (x) {} }, set(s, m) { on = s; musicOn = m; if (ac) { T(master.gain, s ? .55 : 0); T(music.gain, m ? .34 : 0); } }, hush(h) { if (ac) T(master.gain, h || !on ? 0 : .55, .03); } };
})();
