// The map: a small round map in the corner that turns with you, and the whole map (M / View / tap the
// small one) with every place labelled. The roads and places are drawn once; vehicles and you are
// drawn on top every frame.
//
// The big map zooms (pinch, mouse wheel, + / - buttons, Xbox RT / LT) and pans (drag). Tap or click a
// spot to drop a pin there (tap the pin again to take it away): a beam of light shines up from it in
// the world (main.js), and the small map shows which way it is.
import { ROADS, BLOCKS, FIELDS, EDGE, DT } from './layout.js?v=20261226b';
import { CIRCUIT, TRACK_W, DRAG, SPEEDWAY, PADDOCK } from './track.js?v=20261226b';
import { A as AR, R as AR_R, STRAIGHT as AR_S, PITS } from './arenamap.js?v=20261226b';

const SIZE = 1400;                  // pixels for the whole map
const K = SIZE / (2 * EDGE);        // pixels per metre
const px = (v) => (v + EDGE) * K;

const COLORS = {
  sports: '#ffc300', pickup: '#2f6db5', police: '#3a86ff', fire: '#e63946', ambulance: '#ffffff', semi: '#1d4e89',
  dump: '#f39c12', van: '#dddddd', suv: '#2d6a4f', moto: '#111111', bus: '#f6b40e', tractor: '#2e7d32', monster: '#1d4ed8', derby: '#8d99ae', tow: '#f77f00', garbage: '#2d6a4f', mixer: '#d62828', race: '#e5383b', icecream: '#ff8fab', excavator: '#f6b40e', tank: '#4b5320', jeep: '#556b2f', armytruck: '#4b5320', forklift: '#f6b40e',
};

export class Minimap {
  constructor(places) {
    this.places = places;
    this.base = document.createElement('canvas'); this.base.width = this.base.height = SIZE;
    const g = this.base.getContext('2d');
    g.fillStyle = '#7fae5a'; g.fillRect(0, 0, SIZE, SIZE);
    for (const f of FIELDS) { g.fillStyle = '#93b866'; g.fillRect(px(f.x0), px(f.z0), (f.x1 - f.x0) * K, (f.z1 - f.z0) * K); }
    for (const b of BLOCKS) { g.fillStyle = b.downtown ? '#a9a9ad' : '#c4d3a8'; g.fillRect(px(b.x0), px(b.z0), (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); }
    g.fillStyle = '#4a4d52';
    for (const r of ROADS) {
      const w = Math.max(2, r.w * K);
      if (r.axis === 'x') g.fillRect(px(r.from), px(r.c) - w / 2, (r.to - r.from) * K, w);
      else g.fillRect(px(r.c) - w / 2, px(r.from), w, (r.to - r.from) * K);
    }
    // the Speedway: grass, the circuit, the drag strip, the paddock
    g.fillStyle = '#6fa64a'; g.fillRect(px(SPEEDWAY.x0), px(SPEEDWAY.z0), (SPEEDWAY.x1 - SPEEDWAY.x0) * K, (SPEEDWAY.z1 - SPEEDWAY.z0) * K);
    g.fillStyle = '#4a4d52';
    g.fillRect(px(PADDOCK.x0), px(SPEEDWAY.z0), (PADDOCK.x1 - PADDOCK.x0) * K, (PADDOCK.z1 - SPEEDWAY.z0) * K);
    g.fillRect(px(DRAG.x0 + 2), px(640), (DRAG.x1 - DRAG.x0 - 4) * K, (DRAG.end - 640) * K);
    g.strokeStyle = '#3d4045'; g.lineWidth = TRACK_W * K; g.lineJoin = 'round';
    g.beginPath(); CIRCUIT.forEach((p, i) => (i ? g.lineTo(px(p.x), px(p.z)) : g.moveTo(px(p.x), px(p.z)))); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.stroke();
    // the Monster Arena: the pits, the stands, the dirt floor
    g.fillStyle = '#9a9184'; g.fillRect(px(PITS.x0), px(PITS.z0), (PITS.x1 - PITS.x0) * K, (PITS.z1 - PITS.z0) * K);
    const stadium = (r) => { g.beginPath(); g.moveTo(px(AR.x - AR_S), px(AR.z - r)); g.lineTo(px(AR.x + AR_S), px(AR.z - r)); g.arc(px(AR.x + AR_S), px(AR.z), r * K, -Math.PI / 2, Math.PI / 2); g.lineTo(px(AR.x - AR_S), px(AR.z + r)); g.arc(px(AR.x - AR_S), px(AR.z), r * K, Math.PI / 2, Math.PI * 1.5); g.closePath(); };
    g.fillStyle = '#8a9099'; stadium(AR_R + 22); g.fill();
    g.fillStyle = '#7b5638'; stadium(AR_R); g.fill();
    g.fillStyle = '#7b5638'; g.fillRect(px(AR.x - 9), px(AR.z - AR_R - 22), 18 * K, 23 * K);
    g.strokeStyle = '#2f5a2a'; g.lineWidth = 6; g.strokeRect(3, 3, SIZE - 6, SIZE - 6);
    // place markers
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of places) {
      g.fillStyle = p.color; g.beginPath(); g.arc(px(p.x), px(p.z), 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = '900 11px system-ui, sans-serif'; g.fillText(p.icon, px(p.x), px(p.z) + 1);
    }
    this.small = document.getElementById('minimap');
    this.big = document.getElementById('bigmap');
    this.sg = this.small.getContext('2d');
    this.bg = this.big.getContext('2d');
    this.open = false;
    this.pin = null;                 // { x, z } in the world, or null
    this.onPin = null;               // called with the new pin (or null) when it changes
    this.zoom = 1; this.cx = SIZE / 2; this.cy = SIZE / 2;     // the big map's view (centre in map pixels)
    this.cursor = null;              // the Xbox cursor on the big map (canvas pixels), or null
    this._wire();
  }

  toggle() {
    this.open = !this.open; document.getElementById('mapwrap').classList.toggle('hidden', !this.open); document.body.classList.toggle('map-open', this.open);
    if (this.open) { this.zoom = 1; this.cx = this.cy = SIZE / 2; this.cursor = null; }
  }

  setPin(p) { this.pin = p; if (this.onPin) this.onPin(p); }

  // ---- the big map's view: canvas pixels <-> map pixels
  _span() { return SIZE / this.zoom; }
  _clampView() {
    this.zoom = Math.min(10, Math.max(1, this.zoom));
    const h = this._span() / 2;
    this.cx = Math.min(SIZE - h, Math.max(h, this.cx)); this.cy = Math.min(SIZE - h, Math.max(h, this.cy));
  }
  _toCanvas(mx, my) { const W = this.big.width, sp = this._span(); return [(mx - this.cx + sp / 2) * W / sp, (my - this.cy + sp / 2) * W / sp]; }
  _toMap(cx, cy) { const W = this.big.width, sp = this._span(); return [this.cx - sp / 2 + cx * sp / W, this.cy - sp / 2 + cy * sp / W]; }
  /** Zoom by f, keeping the map point under canvas point (ax, ay) where it is. */
  zoomAt(f, ax = this.big.width / 2, ay = this.big.height / 2) {
    const [mx, my] = this._toMap(ax, ay);
    this.zoom *= f; this._clampView();
    const W = this.big.width, sp = this._span();
    this.cx = mx - (ax / W - 0.5) * sp; this.cy = my - (ay / W - 0.5) * sp; this._clampView();
  }
  /** Drop (or pick up) the pin at a canvas point. */
  tapAt(ax, ay) {
    if (this.pin) { const [x, y] = this._toCanvas(px(this.pin.x), px(this.pin.z)); if (Math.hypot(x - ax, y - 15 * 1.6 - ay) < 30 || Math.hypot(x - ax, y - ay) < 22) { this.setPin(null); return; } }
    const [mx, my] = this._toMap(ax, ay);
    this.setPin({ x: mx / K - EDGE, z: my / K - EDGE });
  }

  _wire() {
    const B = this.big, wrap = document.getElementById('mapwrap');
    const toCanvas = (e) => { const r = B.getBoundingClientRect(); return r.width ? [(e.clientX - r.left) * B.width / r.width, (e.clientY - r.top) * B.height / r.height] : [B.width / 2, B.height / 2]; };
    const pts = new Map();
    let moved = false, pinched = false, last = null, drag = 0;
    // tap the dark edge to close
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) { e.preventDefault(); this.toggle(); } });
    B.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { B.setPointerCapture(e.pointerId); } catch { /* fine without */ }
      pts.set(e.pointerId, toCanvas(e));
      if (pts.size === 1) { moved = false; pinched = false; drag = 0; } else pinched = true;
      last = null;
    });
    B.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const old = pts.get(e.pointerId), now = toCanvas(e);
      pts.set(e.pointerId, now);
      if (pts.size === 1) {
        const dx = now[0] - old[0], dy = now[1] - old[1];
        drag += Math.hypot(dx, dy);
        if (drag > 12) moved = true;
        if (moved) { const sc = this._span() / B.width; this.cx -= dx * sc; this.cy -= dy * sc; this._clampView(); }
      } else {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (last) {
          this.zoomAt(d / Math.max(1, last.d), mid[0], mid[1]);
          const sc = this._span() / B.width;
          this.cx -= (mid[0] - last.mid[0]) * sc; this.cy -= (mid[1] - last.mid[1]) * sc; this._clampView();
        }
        last = { d, mid };
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const at = pts.get(e.pointerId);
      pts.delete(e.pointerId); last = null;
      if (pts.size === 0 && !moved && !pinched) this.tapAt(at[0], at[1]);
    };
    B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up);
    B.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = toCanvas(e); this.zoomAt(Math.exp(-e.deltaY * 0.002), x, y); }, { passive: false });
    const btn = (id, f) => { const el = document.getElementById(id); if (el) el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); }); };
    btn('map-in', () => this.zoomAt(1.6)); btn('map-out', () => this.zoomAt(1 / 1.6));
    btn('map-unpin', () => this.setPin(null)); btn('map-close', () => this.toggle());
  }

  /** The Xbox controller on the big map: the stick moves a cursor, A drops the pin, RT / LT zoom. */
  pad(s, dt) {
    const W = this.big.width;
    if (!this.cursor) this.cursor = [W / 2, W / 2];
    const c = this.cursor, sp = 450 * dt;
    c[0] += s.moveX * sp; c[1] -= s.moveY * sp;
    // push against the edge: the map slides along
    const scale = this._span() / W;
    for (const i of [0, 1]) {
      const over = c[i] < 50 ? c[i] - 50 : c[i] > W - 50 ? c[i] - (W - 50) : 0;
      if (over) { if (i === 0) this.cx += over * scale * dt * 6; else this.cy += over * scale * dt * 6; }
      c[i] = Math.min(W - 10, Math.max(10, c[i]));
    }
    this._clampView();
    if (s.zoomIn) this.zoomAt(Math.exp(s.zoomIn * dt * 2.2), c[0], c[1]);
    if (s.zoomOut) this.zoomAt(Math.exp(-s.zoomOut * dt * 2.2), c[0], c[1]);
    if (s.ok) this.tapAt(c[0], c[1]);
  }

  /** me: { x, z, heading }, view: metres across the small map, vehicles / helis: lists. */
  draw(me, view, vehicles, helis, friends = []) {
    const c = this.small, g = this.sg, S = c.width;
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
    const scale = S / view;                          // canvas px per metre
    g.translate(S / 2, S / 2);
    g.rotate(Math.PI + me.heading);                  // the way you're facing is up
    g.scale(scale / K, scale / K);
    g.translate(-px(me.x), -px(me.z));
    g.drawImage(this.base, 0, 0);
    for (const v of vehicles) this._dot(g, px(v.pos.x), px(v.pos.z), COLORS[v.type] || '#fff', 4 / (scale / K) * 1.6);
    for (const h of helis) this._dot(g, px(h.pos.x), px(h.pos.z), '#ff8a1f', 5 / (scale / K) * 1.6);
    for (const f of friends) this._dot(g, px(f.x), px(f.z), f.color, (f.it ? 9 : 7) / (scale / K) * 1.6);
    g.restore();
    // you: an arrow in the middle, pointing up
    g.fillStyle = '#ffd23f'; g.strokeStyle = '#111'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(S / 2, S / 2 - 9); g.lineTo(S / 2 + 7, S / 2 + 7); g.lineTo(S / 2, S / 2 + 3); g.lineTo(S / 2 - 7, S / 2 + 7); g.closePath(); g.fill(); g.stroke();
    // north marker on the rim
    const nAng = me.heading + Math.PI / 2;
    g.fillStyle = '#fff'; g.font = '900 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', S / 2 + Math.cos(nAng) * (S / 2 - 10), S / 2 + Math.sin(nAng) * (S / 2 - 10));

    // the pin on the small map (on the rim when it's far away)
    if (this.pin) {
      const dx = (px(this.pin.x) - px(me.x)) * scale / K, dz = (px(this.pin.z) - px(me.z)) * scale / K;
      const a = Math.PI + me.heading, c0 = Math.cos(a), s0 = Math.sin(a);
      let x = dx * c0 - dz * s0, y = dx * s0 + dz * c0;
      const l = Math.hypot(x, y), R = S / 2 - 14;
      if (l > R) { x *= R / l; y *= R / l; }
      this._pinMark(g, S / 2 + x, S / 2 + y + 6, 0.9);
    }

    if (this.open) {
      const B = this.big, bg = this.bg, W = B.width, sp = this._span();
      bg.fillStyle = '#7fae5a'; bg.fillRect(0, 0, W, W);
      bg.drawImage(this.base, this.cx - sp / 2, this.cy - sp / 2, sp, sp, 0, 0, W, W);
      const at = (x, z) => this._toCanvas(px(x), px(z));
      const zk = Math.min(2, 1 + (this.zoom - 1) * 0.15);     // dots grow a little when zoomed in
      for (const v of vehicles) { const [x, y] = at(v.pos.x, v.pos.z); this._dot(bg, x, y, COLORS[v.type] || '#fff', 3 * zk); }
      for (const h of helis) { const [x, y] = at(h.pos.x, h.pos.z); this._dot(bg, x, y, '#ff8a1f', 4 * zk); }
      for (const f of friends) { const [x, y] = at(f.x, f.z); this._dot(bg, x, y, f.color, 7); }
      bg.font = '800 13px system-ui, sans-serif'; bg.textAlign = 'center';
      for (const p of this.places) if (p.label) { const [x, y] = at(p.x, p.z); bg.fillStyle = 'rgba(0,0,0,.55)'; const tw = bg.measureText(p.label).width + 8; bg.fillRect(x - tw / 2, y + 9, tw, 17); bg.fillStyle = '#fff'; bg.fillText(p.label, x, y + 18); }
      const [x, z] = at(me.x, me.z);
      if (this.pin) {
        const [qx, qy] = at(this.pin.x, this.pin.z);
        bg.strokeStyle = 'rgba(255,210,63,.85)'; bg.setLineDash([8, 8]); bg.lineWidth = 3;
        bg.beginPath(); bg.moveTo(x, z); bg.lineTo(qx, qy); bg.stroke(); bg.setLineDash([]);
        this._pinMark(bg, qx, qy, 1.6);
        const m = Math.hypot(this.pin.x - me.x, this.pin.z - me.z);
        bg.font = '800 14px system-ui, sans-serif'; const t = m > 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
        const tw = bg.measureText(t).width + 10; bg.fillStyle = 'rgba(0,0,0,.65)'; bg.fillRect(qx - tw / 2, qy + 6, tw, 19); bg.fillStyle = '#ffd23f'; bg.fillText(t, qx, qy + 20);
      }
      bg.save(); bg.translate(x, z); bg.rotate(-me.heading + Math.PI);
      bg.fillStyle = '#ffd23f'; bg.strokeStyle = '#111'; bg.lineWidth = 2;
      bg.beginPath(); bg.moveTo(0, -11); bg.lineTo(8, 8); bg.lineTo(0, 4); bg.lineTo(-8, 8); bg.closePath(); bg.fill(); bg.stroke();
      bg.restore();
      if (this.cursor) {
        const [cx, cy] = this.cursor;
        bg.strokeStyle = '#fff'; bg.lineWidth = 3; bg.beginPath(); bg.arc(cx, cy, 12, 0, Math.PI * 2);
        for (const [ax, ay, bx, by] of [[-22, 0, -7, 0], [7, 0, 22, 0], [0, -22, 0, -7], [0, 7, 0, 22]]) { bg.moveTo(cx + ax, cy + ay); bg.lineTo(cx + bx, cy + by); }
        bg.stroke();
      }
    }
  }

  /** A pin with its point at (x, y). */
  _pinMark(g, x, y, k) {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = '#ff2d55'; g.strokeStyle = '#111'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -6, -8, -9, -8, -15); g.arc(0, -15, 8, Math.PI, 0); g.bezierCurveTo(8, -9, 3, -6, 0, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -15, 3, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  _dot(g, x, z, color, r) {
    g.fillStyle = color; g.strokeStyle = '#111'; g.lineWidth = r * 0.35;
    g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

export { DT };
