// The map: a small round map in the corner that turns with you, and the whole map (M / View / tap the
// small one) with every place labelled. The roads and places are drawn once; vehicles and you are
// drawn on top every frame.
import { ROADS, BLOCKS, FIELDS, EDGE, DT } from './layout.js';
import { CIRCUIT, TRACK_W, DRAG, SPEEDWAY, PADDOCK } from './track.js';
import { A as AR, R as AR_R, STRAIGHT as AR_S, PITS } from './arenamap.js';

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
  }

  toggle() { this.open = !this.open; this.big.parentElement.classList.toggle('hidden', !this.open); }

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

    if (this.open) {
      const B = this.big, bg = this.bg, W = B.width;
      bg.drawImage(this.base, 0, 0, W, W);
      const k = W / SIZE;
      for (const v of vehicles) this._dot(bg, px(v.pos.x) * k, px(v.pos.z) * k, COLORS[v.type] || '#fff', 3);
      for (const h of helis) this._dot(bg, px(h.pos.x) * k, px(h.pos.z) * k, '#ff8a1f', 4);
      for (const f of friends) this._dot(bg, px(f.x) * k, px(f.z) * k, f.color, 7);
      bg.font = '800 13px system-ui, sans-serif'; bg.textAlign = 'center';
      for (const p of this.places) if (p.label) { bg.fillStyle = 'rgba(0,0,0,.55)'; const tw = bg.measureText(p.label).width + 8; bg.fillRect(px(p.x) * k - tw / 2, px(p.z) * k + 9, tw, 17); bg.fillStyle = '#fff'; bg.fillText(p.label, px(p.x) * k, px(p.z) * k + 18); }
      const x = px(me.x) * k, z = px(me.z) * k;
      bg.save(); bg.translate(x, z); bg.rotate(-me.heading + Math.PI);
      bg.fillStyle = '#ffd23f'; bg.strokeStyle = '#111'; bg.lineWidth = 2;
      bg.beginPath(); bg.moveTo(0, -11); bg.lineTo(8, 8); bg.lineTo(0, 4); bg.lineTo(-8, 8); bg.closePath(); bg.fill(); bg.stroke();
      bg.restore();
    }
  }

  _dot(g, x, z, color, r) {
    g.fillStyle = color; g.strokeStyle = '#111'; g.lineWidth = r * 0.35;
    g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

export { DT };
