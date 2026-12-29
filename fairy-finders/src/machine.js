// The checking machine: carry a snowflake over, drop it in the slot like a big coin, and the screen says right or wrong.
import * as THREE from 'three';
const M = (c, r = .6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
const FONT = 'ui-rounded, "Avenir Next", system-ui, sans-serif';
export class Machine {
  constructor(scene) {
    const g = this.g = new THREE.Group(); scene.add(g); const add = (geo, m, x, y, z) => { const b = new THREE.Mesh(geo, m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    const slab = (w, h, d, r) => { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); const q = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 3 }); q.translate(0, 0, -d / 2); return q; };
    const red = M('#b3263d', .35), gold = M('#e9b949', .28, { metalness: .85 }), dark = M('#181c2e', .5), snow = M('#eef5ff', .85), sph = new THREE.SphereGeometry(1, 16, 12);
    add(slab(.86, 1.3, .5, .08), red, 0, .65, 0); add(slab(.44, .82, .04, .1), gold, 0, .82, .26); add(slab(.3, .72, .04, .06), dark, 0, .82, .275);
    add(new THREE.BoxGeometry(.055, .64, .02), new THREE.MeshBasicMaterial({ color: '#000' }), 0, .82, .325); this.glow = add(new THREE.BoxGeometry(.105, .69, .012), new THREE.MeshBasicMaterial({ color: '#ffd36b' }), 0, .82, .318); this.glow.castShadow = false;
    add(slab(1.24, .78, .34, .1), red, 0, 1.76, .02); add(slab(1.08, .63, .03, .05), dark, 0, 1.76, .2);
    this.c = document.createElement('canvas'); this.c.width = 640; this.c.height = 360; this.tx = new THREE.CanvasTexture(this.c); this.tx.colorSpace = THREE.SRGBColorSpace; const scr = add(new THREE.PlaneGeometry(1.03, .58), new THREE.MeshBasicMaterial({ map: this.tx, toneMapped: false }), 0, 1.76, .243); scr.castShadow = false;
    this.bulbs = []; for (let i = 0; i < 24; i++) { const u = i / 24 * 4, k = Math.floor(u), f = u - k, x = [-.6 + 1.2 * f, .6, .6 - 1.2 * f, -.6][k], y = [.37, .37 - .74 * f, -.37, -.37 + .74 * f][k]; const b = add(sph, new THREE.MeshBasicMaterial({ color: '#ffd36b' }), x, 1.76 + y, .21); b.scale.setScalar(.027); b.castShadow = false; this.bulbs.push(b); }
    for (const [x, y, z, a, b, c] of [[0, 2.17, 0, .62, .11, .22], [-.3, 2.2, .03, .25, .1, .2], [.36, 2.19, 0, .22, .09, .19], [0, 0.42, .3, .52, .12, .14]]) { const s = add(sph, snow, x, y, z); s.scale.set(a, b, c); (this.caps ||= []).push(s); }
    this.light = new THREE.PointLight('#ffd36b', 1.2, 3.4, 1.8); this.light.position.set(0, 1.5, .9); g.add(this.light); this.w = { idle: ['', ''], yes: '', no: '' }; this.say('idle');
  }
  // each season has its own words on the screen, and something on top instead of snow
  theme(T) { this.w = T.w; for (const s of this.caps) s.visible = !!T.world.snow; if (this.deco) this.g.remove(this.deco); this.deco = T.top ? T.top() : null; if (this.deco) this.g.add(this.deco); this.key = ''; }
  place(x, z) { this.g.position.set(x, 0, z); this.x = x; this.z = z; this.fx = x; this.fz = z + .82; }      // fx, fz: where you stand to use it
  slot(out) { return out.set(this.x, .82, this.z + .33); }
  say(s, who = '') { this.st = s; this.who = who; this.since = performance.now(); this.key = ''; }
  update(t) {
    const age = (performance.now() - this.since) / 1000; if ((this.st === 'no' && age > 2.6) || (this.st === 'wait' && age > 6)) this.say('idle');
    const st = this.st, col = { idle: '#ffd36b', wait: '#8fd0ff', yes: '#5dff9a', no: '#ff5a5a' }[st], n = Math.floor(t * (st === 'yes' ? 10 : st === 'wait' ? 14 : 3)); this.bulbs.forEach((b, i) => b.material.color.set(st === 'no' ? (n % 2 ? col : '#4a1420') : (i + n) % 3 ? '#5a4524' : col)); this.glow.material.color.set(col).multiplyScalar(st === 'idle' ? .7 + .3 * Math.sin(t * 4) : 1); this.light.color.set(col); this.light.intensity = st === 'yes' ? 1.8 : 1.1;
    const k = st + (st === 'wait' ? Math.floor(age * 6) % 4 : st === 'idle' ? Math.floor(t * 1.5) % 2 : 0); if (k === this.key) return; this.key = k; const x = this.c.getContext('2d'); x.fillStyle = { idle: '#111a3c', wait: '#0f2a4c', yes: '#0c7a43', no: '#8e1626' }[st]; x.fillRect(0, 0, 640, 360); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = x.lineJoin = 'round';
    const T = (s, y, z, c = '#fff', w = 800) => { x.font = `${w} ${z}px ${FONT}`; x.fillStyle = c; x.fillText(s, 320, y, 600); }; if (st === 'idle') { T(this.w.idle[0], 90, 74, '#ffd36b'); T(this.w.idle[1], 172, 74, '#ffd36b'); if (k.endsWith('0')) { x.fillStyle = '#ffd36b'; x.beginPath(); x.moveTo(270, 245); x.lineTo(370, 245); x.lineTo(320, 315); x.fill(); } }
    if (st === 'wait') { T('Checking', 130, 92); for (let i = 0; i < 3; i++) { x.fillStyle = i < +k.at(-1) ? '#8fd0ff' : '#1f4470'; x.beginPath(); x.arc(230 + i * 90, 245, 26, 0, 7); x.fill(); } }
    if (st === 'yes') { x.strokeStyle = '#fff'; x.lineWidth = 34; x.beginPath(); x.moveTo(235, 105); x.lineTo(300, 165); x.lineTo(410, 45); x.stroke(); T(this.w.yes, 235, 96); T(this.who, 318, 48, '#d5ffe5', 700); } if (st === 'no') { x.strokeStyle = '#fff'; x.lineWidth = 34; x.beginPath(); x.moveTo(262, 48); x.lineTo(378, 164); x.moveTo(378, 48); x.lineTo(262, 164); x.stroke(); T(this.w.no, 258, 88); }
    this.tx.needsUpdate = true;
  }
}
