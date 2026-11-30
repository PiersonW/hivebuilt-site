// Phone / tablet controls: a thumb stick on the left, a few big buttons on the right.
// Each button simply holds the matching keyboard key (Jump = Space, Grab = A, Grind = E, Brake = Shift,
// ☰ = Esc), so everything that works on a keyboard works here too. The stick gives analog steering.
//
//   const touch = new TouchControls(input);   // only on touch screens
//   touch.setMode('run' | 'lift' | 'heli' | 'snowmo' | 'sled' | 'off');   // which buttons to show, every frame

export const IS_TOUCH = (() => {
  const q = new URLSearchParams(location.search).get('touch');
  if (q) return q === '1';
  if (/Xbox/i.test(navigator.userAgent || '')) return false;
  return (navigator.maxTouchPoints || 0) > 0 && !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
})();

const BUTTONS = [
  // id, label, key, modes it shows in
  ['jump', 'JUMP', 'Space', ['run', 'heli', 'lift', 'snowmo', 'sled', 'pilot']],
  ['grab', 'GRAB', 'KeyA', ['run', 'snowmo']],
  ['grind', 'GRIND', 'KeyE', ['run']],
  ['brake', 'BRAKE', 'ShiftLeft', ['run', 'sled']],
  ['manual', 'MANUAL', 'KeyQ', ['run']],
  ['hup', 'UP', 'KeyW', ['pilot']],
  ['hdown', 'DOWN', 'KeyS', ['pilot']],
];

export class TouchControls {
  constructor(input) {
    this.input = input;
    this.mode = 'off';
    document.body.classList.add('touch');
    // iPhone Safari ignores user-scalable=no, so stop double-tap and pinch zoom here.
    // A quick second tap would zoom; cancel that and still let menu buttons get their click.
    let lastEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastEnd < 350 && e.cancelable && !e.target.closest('input, textarea')) {
        e.preventDefault();
        const b = e.target.closest('button, a, [data-row]');
        if (b) b.click();
      }
      lastEnd = now;
    }, { passive: false });
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    const el = this.el = document.createElement('div');
    el.id = 'touch';
    el.innerHTML = `<div id="t-look-zone"></div><div id="t-stick-zone"><div id="t-stick"><div id="t-knob"></div></div></div>` +
      `<div id="t-btns">${BUTTONS.map(([id, label]) => `<div class="t-btn" id="t-${id}" data-id="${id}">${label}</div>`).join('')}</div>` +
      `<div class="t-btn t-small" id="t-menu">☰</div>` +
      `<div class="t-btn t-small hidden" id="t-names">Aa</div>` +
      `<div class="t-btn hidden" id="t-act"></div>`;
    document.body.appendChild(el);
    this.stick = { id: null, x0: 0, y0: 0 };
    const zone = el.querySelector('#t-stick-zone'), base = el.querySelector('#t-stick'), knob = el.querySelector('#t-knob');
    const R = 55;
    const setStick = (dx, dy) => {
      const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const sx = Math.max(-1, Math.min(1, dx / R)), sy = Math.max(-1, Math.min(1, dy / R));
      input.touchSteer = Math.abs(sx) < 0.12 ? 0 : sx;
      input.touchY = sy;
    };
    zone.addEventListener('pointerdown', (e) => {
      if (this.stick.id !== null) return;
      e.preventDefault();
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
      const r = zone.getBoundingClientRect();
      base.style.left = `${e.clientX - r.left}px`; base.style.top = `${e.clientY - r.top}px`;
      base.classList.add('on');
      try { zone.setPointerCapture(e.pointerId); } catch {}
      setStick(0, 0);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick.id) { e.preventDefault(); setStick(e.clientX - this.stick.x0, e.clientY - this.stick.y0); } });
    const endStick = (e) => { if (e.pointerId !== this.stick.id) return; this.stick.id = null; base.classList.remove('on'); setStick(0, 0); input.touchY = 0; };
    zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

    // drag a finger on the right of the screen (away from the buttons) to look around, like a right stick:
    // the further you drag, the faster the view swings; let go and it eases back behind you
    const look = el.querySelector('#t-look-zone'); let lk = null;
    look.addEventListener('pointerdown', (e) => { if (lk) return; e.preventDefault(); lk = { id: e.pointerId, x0: e.clientX, y0: e.clientY }; try { look.setPointerCapture(e.pointerId); } catch {} });
    look.addEventListener('pointermove', (e) => {
      if (!lk || e.pointerId !== lk.id) return; e.preventDefault();
      const c = (d) => Math.max(-1, Math.min(1, d / 70));
      input.touchLookX = c(e.clientX - lk.x0); input.touchLookY = c(e.clientY - lk.y0);
    });
    const lookEnd = (e) => { if (!lk || e.pointerId !== lk.id) return; lk = null; input.touchLookX = 0; input.touchLookY = 0; };
    look.addEventListener('pointerup', lookEnd); look.addEventListener('pointercancel', lookEnd);

    // buttons hold their key while a finger is on them
    const hold = (b, code) => {
      const down = (e) => { e.preventDefault(); b.classList.add('down'); input.keys.add(code); input.tapped.add(code); try { b.setPointerCapture(e.pointerId); } catch {} };
      const up = (e) => { e.preventDefault(); b.classList.remove('down'); input.keys.delete(code); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    for (const [id, , code] of BUTTONS) hold(el.querySelector(`#t-${id}`), code);
    hold(el.querySelector('#t-menu'), 'Escape');
    // friends' names on / off (only shown when you're riding with friends)
    this.namesBtn = el.querySelector('#t-names');
    hold(this.namesBtn, 'KeyN');
    // the one extra button that shows when there's something to do here (hop on / off a snowmobile, climb in, call the helicopter)
    this.act = el.querySelector('#t-act'); this.actCode = null;
    this.act.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.actCode) return; this.act.classList.add('down'); this.input.keys.add(this.actCode); this.input.tapped.add(this.actCode); });
    const actUp = (e) => { e.preventDefault(); this.act.classList.remove('down'); for (const k of ['KeyG', 'KeyK', 'Enter', 'KeyF']) this.input.keys.delete(k); };
    this.act.addEventListener('pointerup', actUp); this.act.addEventListener('pointercancel', actUp);
    this.act.addEventListener('contextmenu', (e) => e.preventDefault());
    this.btns = Object.fromEntries(BUTTONS.map(([id, , , modes]) => [id, { el: el.querySelector(`#t-${id}`), modes }]));
    this.setMode('off');
  }

  setMode(mode, label = null) {
    if (mode === this.mode && label === this.label) return;
    this.mode = mode; this.label = label;
    this.el.classList.toggle('hidden', mode === 'off');
    this.el.querySelector('#t-stick-zone').classList.toggle('hidden', mode === 'lift');
    this.el.querySelector('#t-look-zone').classList.toggle('hidden', mode === 'lift' || mode === 'off');
    this.el.querySelector('#t-menu').classList.toggle('hidden', mode === 'lift');
    for (const [id, b] of Object.entries(this.btns)) b.el.classList.toggle('hidden', !b.modes.includes(mode));
    this.btns.jump.el.textContent = mode === 'lift' ? 'JUMP OFF' : mode === 'snowmo' ? 'HOP' : mode === 'sled' ? 'PUSH' : 'JUMP';
    this.btns.grab.el.textContent = mode === 'snowmo' ? 'TRICK' : 'GRAB';
    // leaving a screen: let go of everything
    for (const k of ['Space', 'KeyA', 'KeyE', 'ShiftLeft', 'Escape', 'KeyG', 'KeyK', 'KeyN', 'KeyQ', 'KeyW', 'KeyS', 'KeyF']) this.input.keys.delete(k);
    this.input.touchSteer = 0; this.input.touchY = 0; this.input.touchLookX = 0; this.input.touchLookY = 0;
  }

  // the names button: shown while riding with friends; crossed out when names are off
  setNames(show, on) {
    const k = (show ? 1 : 0) + (on ? 2 : 0);
    if (k === this.namesK) return; this.namesK = k;
    this.namesBtn.classList.toggle('hidden', !show);
    this.namesBtn.classList.toggle('off', !on);
  }

  // act = ['HOP ON', 'KeyG'] or null
  setAction(act) {
    const label = act ? act[0] : null;
    if (label === this.actLabel) return;
    this.actLabel = label; this.actCode = act ? act[1] : null;
    if (label) this.act.textContent = label;
    this.act.classList.toggle('hidden', !label);
    this.act.classList.remove('down');
  }
}
