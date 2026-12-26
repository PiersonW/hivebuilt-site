// Little particle effects shared by everything: smoke, fire, flying bits from crashes, soap bubbles and
// water spray. One pool of sprites per kind (no new objects while playing).
//
//   fx.smoke(x, y, z, dark, big)   fx.fire(x, y, z, big)   fx.bits(x, y, z, color, n)
//   fx.bubbles(x, y, z)            fx.water(x, y, z, vx, vy, vz)
//   fx.update(dt)                  // every frame
import * as THREE from 'three';

function softTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  stops.forEach(([t, col]) => gr.addColorStop(t, col));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
/** Lumpy smoke or flame: lots of little soft blobs, lit from above. */
function puffTex(fire) {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let s = fire ? 5 : 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 90; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 38, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = (10 + R() * 16) * (1 - d / 70), q = 1 - d / 42, l = Math.round(175 + 80 * (1 - y / N) + R() * 20 - 40), gr = g.createRadialGradient(x, y, 0, x, y, r), C = fire ? `255,${Math.round(90 + 150 * Math.max(0, q))},${Math.round(20 + 120 * Math.max(0, q) ** 2)}` : `${l},${l},${l}`; gr.addColorStop(0, `rgba(${C},${fire ? 0.5 : 0.3})`); gr.addColorStop(1, `rgba(${C},0)`); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bubbleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(200,230,255,0.25)'; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(22, 22, 6, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

class Pool {
  constructor(scene, n, tex, { additive = false } = {}) {
    this.p = [];
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
      s.visible = false; scene.add(s);
      this.p.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 1, grow: 1, g: 0, fade: 1 });
    }
    this.next = 0;
  }
  spawn(x, y, z, o) {
    const q = this.p[this.next]; this.next = (this.next + 1) % this.p.length;
    q.s.position.set(x, y, z); q.v.set(o.vx || 0, o.vy || 0, o.vz || 0);
    q.life = 0; q.max = o.life || 1; q.size = o.size || 1; q.grow = o.grow ?? 1; q.g = o.g || 0; q.fade = o.opacity ?? 1;
    if (o.color !== undefined) q.s.material.color.set(o.color); else q.s.material.color.setScalar(1);
    q.s.visible = true; q.s.material.rotation = Math.random() * 6.28; q.spin = (Math.random() - 0.5) * 1.6;
    return q;
  }
  update(dt) {
    for (const q of this.p) {
      if (!q.s.visible) continue;
      q.life += dt;
      if (q.life > q.max) { q.s.visible = false; continue; }
      const f = q.life / q.max;
      q.v.y -= q.g * dt;
      q.s.position.addScaledVector(q.v, dt);
      q.s.material.rotation += q.spin * dt; q.s.scale.setScalar(q.size * (1 + f * q.grow));
      q.s.material.opacity = q.fade * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85);
    }
  }
}

export class Effects {
  constructor(scene, { low = false } = {}) {
    const m = low ? 0.5 : 1;
    this.smokeP = new Pool(scene, Math.round(120 * m), puffTex(false));
    // (not additive: additive flames vanish against a bright sky)
    this.fireP = new Pool(scene, Math.round(160 * m), puffTex(true));
    this.bitP = new Pool(scene, Math.round(60 * m), softTex([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0)']]));
    this.bubP = new Pool(scene, Math.round(80 * m), bubbleTex());
    this.waterP = new Pool(scene, Math.round(160 * m), softTex([[0, 'rgba(220,235,255,0.95)'], [1, 'rgba(160,200,255,0)']]));
  }
  smoke(x, y, z, dark = false, big = 1) {
    this.smokeP.spawn(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, { vy: 1.5 + Math.random(), vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, life: 1.4 + Math.random() * 0.8, size: 0.9 * big, grow: 3, color: dark ? 0x222222 : 0x999999, opacity: 0.55 });
  }
  fire(x, y, z, big = 1) {
    this.fireP.spawn(x + (Math.random() - 0.5) * 0.8 * big, y, z + (Math.random() - 0.5) * 0.8 * big, { vy: 2 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 0.8, life: 0.5 + Math.random() * 0.4, size: 1.1 * big, grow: -0.6, opacity: 0.9 });
  }
  bits(x, y, z, color = 0x444444, n = 6) {
    for (let k = 0; k < n; k++) this.bitP.spawn(x, y, z, { vx: (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 8, life: 0.8 + Math.random() * 0.5, size: 0.18 + Math.random() * 0.15, grow: 0, g: 12, color: Math.random() < 0.4 ? 0x9fc3e6 : color });
  }
  bubbles(x, y, z) {
    this.bubP.spawn(x + (Math.random() - 0.5) * 2.5, y + Math.random(), z + (Math.random() - 0.5) * 2.5, { vy: 0.6 + Math.random() * 0.8, vx: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 0.8, life: 1.8 + Math.random(), size: 0.3 + Math.random() * 0.4, grow: 0.4 });
  }
  water(x, y, z, vx, vy, vz) {
    this.waterP.spawn(x, y, z, { vx: vx + (Math.random() - 0.5) * 1.5, vy: vy + (Math.random() - 0.5) * 1.5, vz: vz + (Math.random() - 0.5) * 1.5, life: 1.1, size: 0.35, grow: 2, g: 9.8, opacity: 0.8 });
  }
  update(dt) { for (const p of [this.smokeP, this.fireP, this.bitP, this.bubP, this.waterP]) p.update(dt); }
}
