// Keyboard + mouse, gamepad (Xbox layout) and touch, all turned into the same few numbers.
import { clamp } from './util.js?v=0f5e6aa'; import { S } from './save.js?v=0f5e6aa';
const MAP = { KeyE: 'use', KeyF: 'light', KeyV: 'view', KeyT: 'time', KeyM: 'map', Tab: 'log', KeyQ: 'gun', Escape: 'pause', KeyP: 'pause', KeyR: 'reset', Enter: 'use', KeyH: 'help' };
export class Input {
  constructor(el) {
    this.el = el; this.k = {}; this.hit = {}; this.mx = this.my = 0; this.fire = false; this.fireHit = false; this.aim = false; this.pad = false; this.touch = false; this.was = {}; this.locked = false; this.play = () => true; this.t = { x: 0, y: 0, go: 0, boost: 0, up: 0, down: 0 };
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.play()) e.preventDefault(); if (e.repeat) return; this.pad = false; this.k[e.code] = 1; if (e.metaKey) return; if (MAP[e.code]) this.hit[MAP[e.code]] = 1; if (e.code === 'Space') this.hit.jump = 1; if (e.code === 'KeyX') { this.fireHit = true; } });
    addEventListener('keyup', (e) => { this.k[e.code] = 0; if (e.key === 'Meta') this.k = {}; }); addEventListener('blur', () => { this.k = {}; this.aim = false; });
    el.addEventListener('mousedown', (e) => { if (this.touch) return; if (!this.locked && this.play()) { this.lock(); if (e.button === 0 && !this.noLock) return; } if (e.button === 0) this.fireHit = true; if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.aim = false; }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; this.mx += e.movementX; this.my += e.movementY; } else if (this.noLock && this.play() && !this.touch) { if (this.lx0 !== undefined) { this.mx += clamp(e.clientX - this.lx0, -80, 80) * 1.4; this.my += clamp(e.clientY - this.ly0, -80, 80) * 1.4; } this.lx0 = e.clientX; this.ly0 = e.clientY; } });
    // some browsers refuse to capture the mouse: then the pointer itself steers, and holding it near an edge keeps turning
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) this.noLock = false; if (was && !this.locked) this.onUnlock?.(); });
    this.touches(el);
  }
  lock() { if (this.touch || this.pad) return; try { const p = this.el.requestPointerLock({ unadjustedMovement: false }); p?.catch?.(() => {}); } catch {} }
  free() { if (document.pointerLockElement) document.exitPointerLock(); }
  touches(el) {
    let look = null, st = null; const on = () => { if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } };
    addEventListener('touchstart', on, { passive: true });
    el.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) { if (t.clientX < innerWidth * .4 && !st) st = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!look) look = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: false });
    el.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) { if (st && t.identifier === st.id) { this.t.x = clamp((t.clientX - st.x) / 60, -1, 1); this.t.y = clamp((st.y - t.clientY) / 60, -1, 1); } if (look && t.identifier === look.id) { this.mx += (t.clientX - look.x) * 2.4; this.my += (t.clientY - look.y) * 2.4; look.x = t.clientX; look.y = t.clientY; } } }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) { if (st && t.identifier === st.id) { st = null; this.t.x = this.t.y = 0; } if (look && t.identifier === look.id) look = null; } }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    for (const b of document.querySelectorAll('[data-hold]')) { const n = b.dataset.hold; b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); this.t[n] = 1; if (n === 'up') this.hit.jump = 1; }, { passive: false }); for (const q of ['touchend', 'touchcancel']) b.addEventListener(q, () => { this.t[n] = 0; }); }
    for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); if (b.dataset.tap === 'fire') this.fireHit = true; else this.hit[b.dataset.tap] = 1; }, { passive: false });
  }
  // call once a frame: returns what the player wants to do
  edge(dt) { if (!this.noLock || this.locked || this.touch || this.lx0 === undefined || !document.hasFocus()) return; const x = this.lx0 / innerWidth * 2 - 1, y = this.ly0 / innerHeight * 2 - 1, e = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - .62) / .38; this.mx += e(x) * 900 * dt; this.my += e(y) * 350 * dt; }
  read(dt) { this.edge(dt);
    const k = this.k, t = this.t, on = (...c) => (c.some((x) => k[x]) ? 1 : 0); const o = { fwd: on('KeyW') - on('KeyS'), turn: on('KeyD') - on('KeyA'), up: on('Space') - on('KeyC', 'ControlLeft'), boost: on('ShiftLeft', 'ShiftRight'), lx: this.mx * .0022 * S.sens, ly: this.my * .0022 * S.sens * (S.inv ? -1 : 1), hit: this.hit, fire: this.fireHit, aim: this.aim };
    o.lx += (on('ArrowRight') - on('ArrowLeft')) * dt * 1.8; o.ly += (on('ArrowDown') - on('ArrowUp')) * dt * 1.3;
    if (this.touch) { o.fwd = clamp(o.fwd + t.y); o.turn += t.x; o.up += t.up - t.down; o.boost = o.boost || t.boost; if (t.y < -.4) o.fwd = -1; }
    const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.mapping === 'standard'); if (g) { const d = (v) => (Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84), b = (i) => g.buttons[i]?.pressed, v = (i) => g.buttons[i]?.value || 0, hit = (i, n) => { if (b(i) && !this.was[i]) { this.pad = true; if (n === 'fire') o.fire = true; else this.hit[n] = 1; } this.was[i] = b(i); }; const lx = d(g.axes[0]), ly = d(g.axes[1]), rx = d(g.axes[2]), ry = d(g.axes[3]); if (lx || ly || rx || ry || v(7) > .1) this.pad = true;
      o.turn += lx; o.fwd = clamp(o.fwd + Math.max(-ly, v(7)), -1, 1); o.lx += rx * Math.abs(rx) * dt * 3.0; o.ly += ry * Math.abs(ry) * dt * 2.1 * (S.inv ? -1 : 1); o.boost = o.boost || b(1) || b(10) ? 1 : 0; o.up += (b(0) ? 1 : 0) - (b(4) ? 1 : 0); if (v(6) > .3) o.aim = true; hit(0, 'jump'); hit(2, 'use'); hit(3, 'view'); hit(5, 'fire'); hit(8, 'map'); hit(9, 'pause'); hit(12, 'light'); hit(13, 'log'); hit(14, 'gun'); hit(15, 'time'); }
    this.hit = {}; this.mx = this.my = 0; this.fireHit = false; o.up = clamp(o.up, -1, 1); o.turn = clamp(o.turn, -1, 1); return o;
  }
}
