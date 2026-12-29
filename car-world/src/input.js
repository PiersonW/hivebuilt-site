// Keyboard, Xbox controller (Gamepad API, standard mapping) and on-screen touch controls, merged into
// one state each frame: { throttle, brake, steer (+1 = left), moveX, moveY, lookX, lookY, handbrake, run }
// plus one-shot presses: use (hop in/out), siren, horn (held), camera, reset.

const KEYS = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  handbrake: ['ShiftLeft', 'ShiftRight'], run: ['ShiftLeft', 'ShiftRight'], boost: ['Space', 'KeyB'],
  use: ['KeyE', 'Enter', 'NumpadEnter'], siren: ['KeyQ'], horn: ['KeyH'], camera: ['KeyC'], reset: ['KeyR'],
  action: ['KeyF'], map: ['KeyM'], time: ['KeyT'], weather: ['KeyY'], radio: ['KeyN'], sigL: ['KeyZ'], sigR: ['KeyX'], hazard: ['KeyV'], climb: ['Space'], sink: ['ShiftLeft', 'ShiftRight'], party: ['KeyP'],
  navUp: ['ArrowUp'], navDown: ['ArrowDown'], back: ['Escape'],
};
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

try { navigator.gamepadInputEmulation = 'gamepad'; } catch { /* other browsers */ }

const dead = (v, d = 0.15) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

export class Input {
  constructor() {
    this.keys = new Set();
    this.tapped = new Set();
    this.prevPad = [];
    this.mdx = 0; this.mdy = 0; this.dragId = null;
    this.touch = { x: 0, y: 0, gas: false, brake: false, horn: false, taps: new Set() };
    this.usedPad = false;
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') { if (e.code === 'Escape') e.target.blur(); return; }   // typing a name or code
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.tapped.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    // drag on the game to look around
    window.addEventListener('pointerdown', (e) => { if (e.target.tagName === 'CANVAS' && this.dragId === null) { this.dragId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; } });
    const end = (e) => { if (e.pointerId === this.dragId) this.dragId = null; };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    window.addEventListener('pointermove', (e) => { if (e.pointerId === this.dragId) { this.mdx += e.clientX - this.lx; this.mdy += e.clientY - this.ly; this.lx = e.clientX; this.ly = e.clientY; } });
  }

  /** Show and wire the on-screen controls (phones and tablets). */
  enableTouch() {
    document.getElementById('touch').classList.remove('hidden');
    document.body.classList.add('touch-mode');
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let id = null;
    const move = (e) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.touch.x = x; this.touch.y = y;
      knob.style.transform = `translate(${x * 45}px, ${y * 45}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; try { stick.setPointerCapture(id); } catch { /* (it still works without) */ } move(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const up = (e) => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
    const hold = (elId, key) => {
      const el = document.getElementById(elId);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch[key] = true; el.classList.add('on'); });
      const off = () => { this.touch[key] = false; el.classList.remove('on'); };
      el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
    };
    hold('t-gas', 'gas'); hold('t-brake', 'brake'); hold('t-horn', 'horn'); hold('t-boost', 'boost'); hold('t-skid', 'skid');
    const tap = (elId, name) => document.getElementById(elId).addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch.taps.add(name); });
    tap('t-use', 'use'); tap('t-siren', 'siren'); tap('t-act', 'action'); tap('minimap', 'map'); tap('t-reset', 'reset'); tap('t-radio', 'radio'); tap('t-sigl', 'sigL'); tap('t-sigr', 'sigR');
  }

  _k(name) { return KEYS[name].some((k) => this.keys.has(k) || this.tapped.has(k)); }
  _t(name) { return KEYS[name].some((k) => this.tapped.has(k)); }

  _pad() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    return pads.find((p) => p.mapping === 'standard') || pads[0] || null;
  }

  poll() {
    const s = {
      throttle: this._k('up') ? 1 : 0,
      brake: this._k('down') ? 1 : 0,
      steer: (this._k('left') ? 1 : 0) - (this._k('right') ? 1 : 0),
      moveX: (this._k('right') ? 1 : 0) - (this._k('left') ? 1 : 0),
      moveY: (this._k('up') ? 1 : 0) - (this._k('down') ? 1 : 0),
      handbrake: this._k('handbrake'), run: this._k('run'), horn: this._k('horn'), boost: this._k('boost'),
      use: this._t('use'), siren: this._t('siren'), camera: this._t('camera'), reset: this._t('reset'),
      action: this._t('action'), map: this._t('map'), party: this._t('party'), time: this._t('time'), weather: this._t('weather'), radio: this._t('radio'), sigL: this._t('sigL'), sigR: this._t('sigR'), hazard: this._t('hazard'),
      navUp: this._t('navUp'), navDown: this._t('navDown'), ok: false, back: this._t('back'), climb: this._k('climb') ? 1 : 0, sink: this._k('sink') ? 1 : 0,
      lookX: this.mdx * 0.005, lookY: this.mdy * 0.005, padLook: false, any: this.tapped.size > 0,
    };
    this.mdx = this.mdy = 0;
    this.tapped.clear();

    const p = this._pad();
    if (p) {
      const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
      const v = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
      const tap = (i) => b(i) && !this.prevPad[i];
      const lx = dead(p.axes[0] || 0), ly = dead(p.axes[1] || 0);
      const rx = dead(p.axes[2] || 0), ry = dead(p.axes[3] || 0);
      s.throttle = Math.max(s.throttle, v(BTN.RT), b(BTN.A) ? 1 : 0);
      if (b(BTN.A)) s.boost = true;                                              // A: the booster (with full gas)
      s.brake = Math.max(s.brake, v(BTN.LT));
      s.climb = Math.max(s.climb, v(BTN.RT), b(BTN.A) ? 1 : 0); s.sink = Math.max(s.sink, v(BTN.LT));
      s.zoomIn = v(BTN.RT); s.zoomOut = v(BTN.LT);
      if (Math.abs(lx) > Math.abs(s.steer)) s.steer = -lx;
      if (Math.hypot(lx, ly) > 0.95) s.run = true;
      if (b(BTN.LEFT) || b(BTN.RIGHT)) s.stickSteer = s.steer;                   // (driving: the d-pad is the turn signals, not steering)
      s.sigL = s.sigL || tap(BTN.LEFT); s.sigR = s.sigR || tap(BTN.RIGHT);
      if (b(BTN.LEFT)) s.steer = 1; if (b(BTN.RIGHT)) s.steer = -1;
      if (lx || ly) { s.moveX = lx; s.moveY = -ly; }
      if (b(BTN.UP)) s.moveY = 1; if (b(BTN.DOWN)) s.moveY = -1;
      if (rx || ry) { s.lookX += rx * 0.05; s.lookY += ry * 0.04; s.padLook = true; }
      s.handbrake = s.handbrake || b(BTN.B);
      s.run = s.run || b(BTN.RB) || Math.hypot(lx, ly) > 0.92;
      s.horn = s.horn || b(BTN.LB);
      s.use = s.use || tap(BTN.Y);
      s.siren = s.siren || tap(BTN.X);
      s.map = s.map || tap(BTN.VIEW);
      s.party = s.party || tap(BTN.MENU);
      s.reset = s.reset || tap(11);
      s.time = s.time || tap(BTN.UP); s.weather = s.weather || tap(BTN.DOWN);
      s.radio = s.radio || tap(10);                                                // left stick click: the radio      // d-pad: skip ahead in time, rain on/off
      // menus: d-pad / stick flick up and down, A presses, B goes back
      const flickUp = ly < -0.6 && !(this.prevLy < -0.6), flickDown = ly > 0.6 && !(this.prevLy > 0.6);
      this.prevLy = ly;
      s.navUp = s.navUp || tap(BTN.UP) || flickUp; s.navDown = s.navDown || tap(BTN.DOWN) || flickDown;
      s.ok = tap(BTN.A); s.back = s.back || tap(BTN.B);
      s.action = s.action || tap(BTN.RB);
      s.any = s.any || p.buttons.some((x, i) => x.pressed && !this.prevPad[i]);
      if (s.any || lx || ly || rx || ry) this.usedPad = true;
      this.prevPad = p.buttons.map((x) => x.pressed);
    }

    const t = this.touch;
    if (t.x || t.y) { s.steer = -t.x; s.moveX = t.x; s.moveY = -t.y; s.run = s.run || Math.hypot(t.x, t.y) > 0.9; }
    if (t.gas) { s.throttle = 1; s.climb = 1; }
    if (t.brake) { s.brake = 1; s.sink = 1; }
    if (t.horn) s.horn = true;
    if (t.skid) s.handbrake = true;
    if (t.taps.has('reset')) s.reset = true;
    if (t.taps.has('radio')) s.radio = true;
    if (t.taps.has('sigL')) s.sigL = true;
    if (t.taps.has('sigR')) s.sigR = true;
    if (t.boost) { s.boost = true; s.throttle = 1; }
    if (t.taps.has('use')) s.use = true;
    if (t.taps.has('siren')) s.siren = true;
    if (t.taps.has('action')) s.action = true;
    if (t.taps.has('map')) s.map = true;
    t.taps.clear();
    return s;
  }
}
