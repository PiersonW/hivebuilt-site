// Mouse, keyboard, gamepad (Xbox layout) and touch, all turned into: stick x/y, burner, brake, and button presses.
import { clamp, damp } from './util.js?v=5b3b5c8'; import { S } from './save.js?v=5b3b5c8';
const MAP = { Space: 'fire', Enter: 'fire', KeyF: 'flare', KeyV: 'view', KeyR: 'again', Escape: 'pause', KeyP: 'pause' };
export class Input {
  constructor(el) {
    this.el = el; this.k = {}; this.hit = {}; this.was = {}; this.m = { x: 0, y: 0, on: false, l: false, r: false }; this.key = { x: 0, y: 0 }; this.t = { x: 0, y: 0 }; this.play = () => false; this.kind = 'mouse'; this.tried = true;
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (this.play() && (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab')) e.preventDefault(); if (e.repeat || e.metaKey) return; this.k[e.code] = 1; if (MAP[e.code]) this.hit[MAP[e.code]] = 1; if (/Arrow|Key[WASD]/.test(e.code)) this.kind = 'keys'; });
    addEventListener('keyup', (e) => { this.k[e.code] = 0; if (e.key === 'Meta') this.k = {}; }); addEventListener('blur', () => { this.k = {}; this.m.l = this.m.r = false; });
    // the mouse is a stick: how far it is from the middle of the screen is how hard you pull
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = Math.min(innerWidth, innerHeight) * .40 / S.sens, m = this.m, dx = e.movementX || 0, dy = e.movementY || 0; if (this.kind !== 'touch' && Math.hypot(dx, dy) > 1) this.kind = 'mouse';
      if (document.pointerLockElement === el) { if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; m.x += dx / r; m.y -= dy / r; } else { const ax = (e.clientX - innerWidth / 2) / r, ay = (innerHeight / 2 - e.clientY) / r; if (m.fresh) { m.ox = ax; m.oy = ay; m.fresh = false; } const k = Math.max(0, 1 - Math.hypot(dx, dy) / r); m.ox *= k; m.oy *= k; m.x = ax - m.ox; m.y = ay - m.oy; } m.x = clamp(m.x, -1, 1); m.y = clamp(m.y, -1, 1); m.on = true; });
    document.addEventListener('pointerlockchange', () => { const w = this.locked; this.locked = document.pointerLockElement === el; if (w && !this.locked && this.play()) this.onUnlock?.(); });
    el.addEventListener('mousedown', (e) => { if (this.kind === 'touch' || !this.play()) return; if (!this.locked && !this.tried) { this.tried = true; this.grab(); return; } if (e.button === 0) this.hit.fire = 1; if (e.button === 2) this.m.r = true; }); addEventListener('mouseup', () => { this.m.r = false; }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    let st = null; const on = () => { if (this.kind !== 'touch') { this.kind = 'touch'; document.body.classList.add('touch'); } }; const zone = document.querySelector('#stick'), nub = zone.querySelector('i');
    el.addEventListener('touchstart', (e) => { e.preventDefault(); on(); for (const t of e.changedTouches) if (!st && t.clientX < innerWidth * .6) { st = { id: t.identifier, x: t.clientX, y: t.clientY }; zone.style.left = t.clientX + 'px'; zone.style.top = t.clientY + 'px'; zone.style.opacity = 1; } }, { passive: false });
    el.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (st && t.identifier === st.id) { let x = (t.clientX - st.x) / 62, y = (st.y - t.clientY) / 62; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.t.x = x; this.t.y = y; nub.style.transform = `translate(${x * 44}px,${-y * 44}px)`; } }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) if (st && t.identifier === st.id) { st = null; this.t.x = this.t.y = 0; nub.style.transform = ''; zone.style.opacity = 0; } }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    for (const b of document.querySelectorAll('[data-hold]')) { const n = b.dataset.hold; b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); this.t[n] = 1; b.classList.add('on'); }, { passive: false }); for (const q of ['touchend', 'touchcancel']) b.addEventListener(q, () => { this.t[n] = 0; b.classList.remove('on'); }); } for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); this.hit[b.dataset.tap] = 1; }, { passive: false });
  }
  // start of a flight: stick in the middle, mouse captured if the browser allows it
  grab() { Object.assign(this.m, { x: 0, y: 0, ox: 0, oy: 0, fresh: true, r: false }); this.hit = {}; if (this.kind === 'touch' || this.kind === 'pad' || document.pointerLockElement === this.el) return; try { this.el.requestPointerLock()?.catch?.(() => {}); } catch {} }
  free() { if (document.pointerLockElement) document.exitPointerLock(); }
  pad() { return [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.mapping === 'standard'); }
  read(dt) {
    const k = this.k, on = (...c) => (c.some((x) => k[x]) ? 1 : 0), o = { x: 0, y: 0, yaw: on('KeyE') - on('KeyQ'), burn: on('ShiftLeft', 'ShiftRight', 'KeyC'), brake: on('ControlLeft', 'KeyB', 'KeyX') || this.m.r ? 1 : 0, hit: this.hit };
    const kx = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), ky = on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS'); this.key.x = damp(this.key.x, kx, kx ? 5 : 9, dt); this.key.y = damp(this.key.y, ky, ky ? 5 : 9, dt);
    if (this.kind === 'mouse' && this.m.on) { const dz = (v) => (Math.abs(v) < .035 ? 0 : v); o.x = dz(this.m.x); o.y = dz(this.m.y); } else if (this.kind === 'keys') { o.x = this.key.x; o.y = this.key.y; } else if (this.kind === 'touch') { o.x = this.t.x; o.y = this.t.y; o.burn ||= this.t.burn || 0; o.brake ||= this.t.brake || 0; }
    const g = this.pad(); if (g) { const d = (v) => (Math.abs(v) < .12 ? 0 : (v - Math.sign(v) * .12) / .88), b = (i) => g.buttons[i]?.pressed, v = (i) => g.buttons[i]?.value || 0, lx = d(g.axes[0]), ly = d(g.axes[1]); if (lx || ly || v(7) > .2 || v(6) > .2 || g.buttons.some((q) => q.pressed)) this.kind = 'pad'; const hit = (i, n) => { if (b(i) && !this.was[i]) this.hit[n] = 1; this.was[i] = b(i); };
      if (this.kind === 'pad') { o.x = lx; o.y = -ly; o.yaw += d(g.axes[2]); o.burn = v(7) > .25 || b(0) ? 1 : 0; o.brake = v(6) > .25 ? 1 : 0; } hit(2, 'fire'); hit(5, 'fire'); hit(1, 'flare'); hit(4, 'flare'); hit(3, 'view'); hit(8, 'again'); hit(9, 'pause'); }
    if (S.inv) o.y = -o.y; this.hit = {}; return o;
  }
  rumble(s, w, ms) { try { this.pad()?.vibrationActuator?.playEffect('dual-rumble', { strongMagnitude: clamp(s), weakMagnitude: clamp(w), duration: ms }); } catch {} }
}
