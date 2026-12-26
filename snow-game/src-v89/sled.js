// The Sliding Track: an ice track for bobsled, skeleton and luge down the west side of the mountain, from a
// start house on the top ridge to a finish above the Ridge Lift, through about 15 banked curves.
//
// The track is a centre line with its own smooth descent (the snow is cut down or banked up to meet it). Its
// cross-section is a U of ice: a tight curve in the straights, and in the turns the outside wall swings out
// into a tall banked wall. A sled's place on the track is s (metres along) and θ (how far up the wall it has
// slid: 0 = the bottom, + = the right-hand wall). In a turn the sled climbs the outside wall until the wall
// holds it against the turn (tan θ = v²κ/g), so it banks itself; steering moves you a little up or down the
// wall. Hit the top of a wall too hard and you flip out.
//
//   const track = terrain.sled;                 // built by the terrain
//   const run = new SledRun(scene, track, rider);
//   run.start('bob' | 'skeleton' | 'luge');
//   run.update(dt, { steer, push, hold, load, tuck, brake }) -> events   // every frame
//   run.cameraTo(camera, dt)
import * as THREE from 'three';
import { smoothstep } from './noise.js';

const G = 9.81;
const DS = 0.5;                 // m between centre-line samples
const R_IN = 0.85;              // radius of the U in the straights (and the inside of turns)
const PUSH_LEN = 24;            // m of push start before you're on the sled
const SHELL = 0.28;             // thickness of the track walls
const WALL_LIP = 0.1;           // how close to the top of a wall counts as riding its lip (rad)
const FLIP_THV = 1.2;           // climbing the wall faster than this (rad/s) at the lip...
const FLIP_V = 12;              // ...going faster than this (m/s) flips you out over the top
const FLIP_FAST = 29;           // at the lip at all going faster than this (65 mph) flips you
const FLIP_STEER = 22;          // steering up into the lip faster than this (50 mph) flips you
const BRAKE = 9;                // m/s² of brake

// Centre line (x, z): from the start house on the ridge, snaking down the west side of the mountain
const PTS = [
  [-345, 36], [-345, 20], [-345, 4], [-348, -16], [-361, -37], [-373, -62], [-369, -88], [-349, -104],
  [-323, -116], [-309, -138], [-312, -165], [-334, -182], [-362, -196], [-377, -220], [-372, -248],
  [-352, -266], [-326, -276], [-309, -297], [-311, -325], [-332, -343], [-362, -352], [-378, -374],
  [-374, -402], [-352, -420], [-323, -432], [-307, -456], [-313, -484], [-338, -500], [-355, -518],
  [-358, -545], [-354, -575],
];

export const SLEDS = {
  bob: { name: 'Bobsled', icon: '🛷', push: 10.5, drag: 0.00082, tuck: 0.00082, mu: 0.006, steer: 1.6,
    tip: 'Tap Space (A) to push, then you jump in. Steer ← → to hold your line, and in fast turns steer down the wall or brake (Shift / LT) or you’ll flip out.' },
  skeleton: { name: 'Skeleton', icon: '🛷', push: 9.4, drag: 0.00115, tuck: 0.00094, mu: 0.007, steer: 2.3,
    tip: 'Tap Space (A) to sprint, then dive on head first. Hold ↓ to tuck your head down. Steer ← →; brake (Shift / LT) in fast turns or you’ll flip.' },
  luge: { name: 'Luge', icon: '🛷', push: 6.6, drag: 0.0008, tuck: 0.00068, mu: 0.0055, steer: 1.9,
    tip: 'Tap Space (A) to pull off the start handles, then lie back feet first. Hold ↓ to flatten out. Steer ← →; brake (Shift / LT) in fast turns or you’ll flip.' },
};
export const SLED_KINDS = ['bob', 'skeleton', 'luge'];

// ---------------- the track ----------------
export class SledTrack {
  constructor(T) {
    this.T = T;
    const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const L = curve.getLength(), n = Math.round(L / DS) + 1;
    const P = curve.getSpacedPoints(n - 1);
    this.n = n; this.ds = L / (n - 1); this.L = L;
    const A = (k = 1) => new Float32Array(n * k);
    this.x = A(); this.z = A(); this.y = A(); this.k = A();
    for (let i = 0; i < n; i++) { this.x[i] = P[i].x; this.z[i] = P[i].z; }
    // turn rate (+ = turning left), smoothed
    const hd = A();
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); hd[i] = Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]); }
    const kr = A();
    for (let i = 1; i < n - 1; i++) { let d = hd[i + 1] - hd[i - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; kr[i] = d / (2 * this.ds); }
    this.k.set(blur(blur(kr, 8), 8));
    // the descent: follow the snow, never steeper than 20% or flatter than 3% (2% through the push start),
    // smoothed so there are no bumps
    const nat = A();
    for (let i = 0; i < n; i++) nat[i] = T.terrainHeight(this.x[i], this.z[i]);
    const y = A(); y[0] = nat[0];
    const mono = (arr) => {
      for (let i = 1; i < n; i++) {
        const s = i * this.ds, lo = s < PUSH_LEN ? 0.02 : 0.03;
        arr[i] = Math.max(Math.min(arr[i], arr[i - 1] - lo * this.ds), arr[i - 1] - 0.2 * this.ds);
        if (s < PUSH_LEN) arr[i] = arr[i - 1] - 0.02 * this.ds;
      }
    };
    for (let i = 1; i < n; i++) y[i] = nat[i] - 0.3;
    mono(y);
    let sm = y; for (let k = 0; k < 3; k++) sm = blur(sm, 24);
    sm[0] = y[0];
    mono(sm);
    this.y.set(sm);
    this.finishS = this.L - 58;
    // the outside wall in the turns: wider (it banks out) and taller
    this.rOut = A(); this.thOut = A();
    for (let i = 0; i < n; i++) {
      const b = smoothstep(0.004, 0.05, Math.abs(this.k[i]));
      this.rOut[i] = R_IN + 2.3 * b;
      this.thOut[i] = 1.36 + 0.4 * b;        // 78 deg in the straights, 101 deg (past vertical) in a big turn
    }
    this._grid();
  }

  // ---- frame at s: position of the ice at the bottom, along/right/up axes, turn rate, wall shape ----
  frame(s, o = {}) {
    const f = Math.max(0, Math.min(this.n - 1.0001, s / this.ds)), i = Math.floor(f), t = f - i;
    const L = (a) => a[i] + (a[i + 1] - a[i]) * t;
    o.x = L(this.x); o.y = L(this.y); o.z = L(this.z);
    const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], dz = this.z[i + 1] - this.z[i], l = Math.hypot(dx, dy, dz) || 1;
    o.tx = dx / l; o.ty = dy / l; o.tz = dz / l;
    const h = Math.hypot(o.tx, o.tz) || 1;
    o.rx = -o.tz / h; o.rz = o.tx / h;                  // right, level
    // up (square to the track) = right x along
    o.ux = -o.rz * o.ty; o.uy = o.rz * o.tx - o.rx * o.tz; o.uz = o.rx * o.ty;
    o.k = L(this.k); o.rOut = L(this.rOut); o.thOut = L(this.thOut);
    return o;
  }
  // radius and top of the wall on the side θ is on
  side(fr, th) { const outer = th * fr.k > 0; return outer ? [fr.rOut, fr.thOut] : [R_IN, 1.36]; }
  // a point on the ice at (s, θ), and the ice's normal there (pointing into the track)
  point(fr, th, out, nrm) {
    const [R] = this.side(fr, th);
    const lat = R * Math.sin(th), up = R * (1 - Math.cos(th));
    out.set(fr.x + fr.rx * lat + fr.ux * up, fr.y + fr.uy * up, fr.z + fr.rz * lat + fr.uz * up);
    if (nrm) nrm.set(-Math.sin(th) * fr.rx + Math.cos(th) * fr.ux, Math.cos(th) * fr.uy, -Math.sin(th) * fr.rz + Math.cos(th) * fr.uz).normalize();
    return out;
  }

  _grid() {
    this.cells = new Map();
    for (let i = 0; i < this.n; i += 2) {
      const k = `${Math.floor(this.x[i] / 10)},${Math.floor(this.z[i] / 10)}`;
      let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(i);
    }
  }
  // nearest centre-line sample to (x, z): { i, d }
  nearest(x, z) {
    const gx = Math.floor(x / 10), gz = Math.floor(z / 10);
    let bi = -1, bd = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const list = this.cells.get(`${gx + a},${gz + b}`); if (!list) continue;
      for (const i of list) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    }
    return bi < 0 ? null : { i: bi, d: Math.sqrt(bd) };
  }
  // within m metres of the track (or its start house and finish area)? (keeps trees and rocks off it)
  near(x, z, m = 0) {
    const q = this.nearest(x, z);
    if (q && q.d < 6 + m) return true;
    const hp = this.housePoint();
    return Math.hypot(x - hp.x, z - hp.z) < 14 + m;
  }

  // the start house's door: ride up to here to take a sled
  housePoint() {
    if (!this._house) { const f = this.frame(0); this._house = new THREE.Vector3(f.x - f.tx * 9, 0, f.z - f.tz * 9); this._house.y = this.T.heightAt(this._house.x, this._house.z); }
    return this._house;
  }
  // where you step off at the bottom
  exitPoint() {
    const f = this.frame(this.L - 2), x = f.x + f.rx * 6, z = f.z + f.rz * 6;
    return { pos: new THREE.Vector3(x, this.T.heightAt(x, z), z), yaw: Math.atan2(f.tx, -f.tz) };
  }

  // cut the snow down to the track and bank it up under it (before the terrain mesh is built)
  carve() {
    const T = this.T, W = T.cols + 1, C = 3;
    const touched = new Map();
    for (let j = 0; j <= T.rows; j++) {
      const z = T.z0 - j * C;
      if (z > 60 || z < -620) continue;
      for (let i = 0; i <= T.cols; i++) {
        const x = T.x0 + i * C;
        if (x > -260) continue;
        const q = this.nearest(x, z);
        if (!q || q.d > 22) continue;
        // exact place across the track
        const fr = this.frame(q.i * this.ds);
        const l = Math.abs((x - fr.x) * fr.rx + (z - fr.z) * fr.rz);
        const ground = fr.y - 0.45, half = 3.4;
        const k = j * W + i;
        let h = T.H[k];
        if (l <= half) h = ground;
        else { const d = l - half; h = Math.min(Math.max(h, ground - 1.1 * d), ground + 1.1 * d); }
        T.H[k] = h;
        if (l < half + 6) T.groom[k] = 1;
      }
    }
    // a flat pad for the start house
    const hp = this.housePoint(), f0 = this.frame(0);
    for (let j = 0; j <= T.rows; j++) for (let i = 0; i <= T.cols; i++) {
      const x = T.x0 + i * C, z = T.z0 - j * C, d = Math.hypot(x - hp.x, z - hp.z);
      if (d > 16) continue;
      const k = j * W + i, w = 1 - smoothstep(9, 16, d);
      T.H[k] += (f0.y - 0.02 - T.H[k]) * w;
      T.groom[k] = Math.max(T.groom[k], w);
    }
    this._house = null;
  }

  // ---------------- art ----------------
  build(scene) {
    const g = this.group = new THREE.Group(); scene.add(g);
    const ice = new THREE.MeshStandardMaterial({ color: 0xbcdcff, roughness: 0.07, metalness: 0.0, envMapIntensity: 1.8, emissive: 0x0c2240 });
    const shell = new THREE.MeshStandardMaterial({ color: 0x3f6ea6, roughness: 0.7, flatShading: false });
    const red = new THREE.MeshStandardMaterial({ color: 0xd8382e, roughness: 0.6 });
    // the ice and the outside of the walls, ring by ring
    const NA = 22, iceP = [], iceI = [], shP = [], shI = [];
    const fr = {}, p = new THREE.Vector3(), nm = new THREE.Vector3();
    let rings = 0;
    for (let s = 0; s <= this.L + 0.01; s += 1.0) {
      this.frame(s, fr);
      const [, tL] = this.side(fr, -1), [, tR] = this.side(fr, 1);
      for (let a = 0; a <= NA; a++) {
        const th = -tL + (tL + tR) * a / NA;
        this.point(fr, th, p, nm);
        iceP.push(p.x, p.y, p.z);
        shP.push(p.x - nm.x * SHELL, p.y - nm.y * SHELL, p.z - nm.z * SHELL);
      }
      // the lips: from the top of the ice out over the wall
      for (const [th, sg] of [[-tL, -1], [tR, 1]]) {
        this.point(fr, th, p, nm);
        shP.push(p.x, p.y, p.z, p.x - nm.x * SHELL, p.y - nm.y * SHELL, p.z - nm.z * SHELL);
      }
      if (rings > 0) {
        const a0 = (rings - 1) * (NA + 1), a1 = rings * (NA + 1);
        for (let a = 0; a < NA; a++) iceI.push(a0 + a, a1 + a, a0 + a + 1, a0 + a + 1, a1 + a, a1 + a + 1);
        const S = NA + 5, b0 = (rings - 1) * S, b1 = rings * S;
        for (let a = 0; a < NA; a++) shI.push(b0 + a, b0 + a + 1, b1 + a, b0 + a + 1, b1 + a + 1, b1 + a);
        for (const o of [NA + 1, NA + 3]) shI.push(b0 + o, b1 + o, b0 + o + 1, b0 + o + 1, b1 + o, b1 + o + 1);
      }
      rings++;
    }
    const mk = (P, I, m) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); const me = new THREE.Mesh(geo, m); me.receiveShadow = true; me.castShadow = true; me.material.side = THREE.DoubleSide; g.add(me); return me; };
    mk(iceP, iceI, ice);
    mk(shP, shI, shell);
    // red stripes painted on the wall tops every 25 m (distance markers)
    for (let s = 25; s < this.L; s += 25) {
      this.frame(s, fr);
      for (const th of [-this.side(fr, -1)[1], this.side(fr, 1)[1]]) {
        this.point(fr, th, p, nm);
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), red);
        m.position.copy(p).addScaledVector(nm, -0.12); m.lookAt(p.clone().add(new THREE.Vector3(fr.tx, fr.ty, fr.tz))); g.add(m);
      }
    }
    this._house3d(g);
    this._finish3d(g);
  }

  _house3d(g) {
    const f = this.frame(0), wood = new THREE.MeshStandardMaterial({ color: 0x7a5533, roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, roughness: 0.7 });
    const yaw = Math.atan2(f.tx, f.tz);
    const at = (u, v, h) => new THREE.Vector3(f.x + f.tx * u + f.rx * v, f.y + h, f.z + f.tz * u + f.rz * v);
    // a timber shelter over the start: posts, a roof, and a START beam
    for (const u of [-10, 2]) for (const v of [-4.2, 4.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.8, 0.3), wood); post.position.copy(at(u, v, 2.7)); post.castShadow = true; g.add(post);
    }
    const r = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.3, 13.5), roof); r.position.copy(at(-4, 0, 5.7)); r.rotation.y = yaw; r.castShadow = true; g.add(r);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 11), wood); deck.position.copy(at(-5.5, 0, -0.2)); deck.rotation.y = yaw; deck.receiveShadow = true; g.add(deck);
    const sign = board(['SLIDING TRACK', 'BOBSLED · SKELETON · LUGE'], 5.2, 1.3, '#163566', '#ffffff');
    sign.position.copy(at(-10.3, 0, 4.6)); sign.rotation.y = yaw + Math.PI; g.add(sign);
    const start = board(['START'], 3, 0.7, '#d8382e', '#ffffff'); start.position.copy(at(2.1, 0, 5.1)); start.rotation.y = yaw; g.add(start);
    const start2 = start.clone(); start2.position.copy(at(1.9, 0, 5.1)); start2.rotation.y = yaw + Math.PI; g.add(start2);
  }

  _finish3d(g) {
    const f = this.frame(this.finishS), steel = new THREE.MeshStandardMaterial({ color: 0x3b4250 });
    const yaw = Math.atan2(f.tx, f.tz);
    for (const v of [-4.5, 4.5]) {
      const x = f.x + f.rx * v, z = f.z + f.rz * v;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), steel); post.position.set(x, f.y + 2.5, z); g.add(post);
    }
    const ban = board(['FINISH'], 9.4, 1.2, '#d8382e', '#ffffff'); ban.position.set(f.x, f.y + 5, f.z); ban.rotation.y = yaw + Math.PI; g.add(ban);
    // a scoreboard beside the finish that shows the last time
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    this.boardCanvas = cv; this.boardTex = new THREE.CanvasTexture(cv); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const sb = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 0.15), [0, 0, 0, 0, 1, 1].map(k => k ? new THREE.MeshBasicMaterial({ map: this.boardTex }) : steel));
    const x = f.x + f.rx * 8, z = f.z + f.rz * 8;
    sb.position.set(x, this.T.heightAt(x, z) + 3.4, z); sb.rotation.y = yaw + Math.PI * 0.75; g.add(sb);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.2), steel); pole.position.set(x, this.T.heightAt(x, z) + 1.3, z); g.add(pole);
    this.showBoard('SLIDING TRACK', 'Take a sled at the start house');
  }
  showBoard(top, bottom) {
    const g = this.boardCanvas && this.boardCanvas.getContext('2d'); if (!g) return;
    g.fillStyle = '#10161f'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#ffb02e'; g.font = 'bold 54px Trebuchet MS, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(top, 256, 92);
    g.fillStyle = '#ffffff'; g.font = '32px Trebuchet MS, sans-serif'; g.fillText(bottom, 256, 176);
    this.boardTex.needsUpdate = true;
  }
}

function blur(a, r) {
  const n = a.length, o = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += a[j]; c++; } o[i] = s / c; }
  return o;
}

function board(lines, w, h, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.max(64, Math.round(512 * h / w));
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = `bold ${i === 0 ? Math.min(cv.height * 0.55 / lines.length * 1.3, 90) : 34}px Trebuchet MS, sans-serif`; g.fillText(t, 256, cv.height * (i + 0.5) / lines.length); });
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.MeshStandardMaterial({ color: bg });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), [side, side, side, side, new THREE.MeshStandardMaterial({ map: tx }), new THREE.MeshStandardMaterial({ map: tx })]);
}

// ---------------- the sleds ----------------
function sledModel(kind) {
  const g = new THREE.Group();
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ae, metalness: 0.7, roughness: 0.3 });
  if (kind === 'bob') {
    const body = new THREE.MeshStandardMaterial({ color: 0xd8382e, metalness: 0.3, roughness: 0.35 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 });
    add(new THREE.BoxGeometry(0.72, 0.5, 2.3), body, 0, 0.42, 0.15);
    const nose = add(new THREE.SphereGeometry(0.5, 16, 10), body, 0, 0.42, -1.0); nose.scale.set(0.72, 0.5, 1.0);
    add(new THREE.BoxGeometry(0.74, 0.1, 2.0), white, 0, 0.55, 0.15);
    for (const x of [-0.3, 0.3]) for (const z of [-0.75, 0.85]) add(new THREE.BoxGeometry(0.05, 0.12, 0.85), steel, x, 0.07, z);
    for (const x of [-0.42, 0.42]) add(new THREE.BoxGeometry(0.05, 0.05, 0.55), steel, x, 0.72, 1.15);
  } else if (kind === 'skeleton') {
    const plate = new THREE.MeshStandardMaterial({ color: 0x1f2a3a, metalness: 0.4, roughness: 0.4 });
    add(new THREE.BoxGeometry(0.42, 0.05, 1.1), plate, 0, 0.11, 0);
    for (const x of [-0.19, 0.19]) add(new THREE.BoxGeometry(0.03, 0.07, 1.16), steel, x, 0.045, 0);
    for (const x of [-0.23, 0.23]) add(new THREE.BoxGeometry(0.05, 0.04, 0.22), steel, x, 0.15, -0.1);
  } else {
    const pod = new THREE.MeshStandardMaterial({ color: 0x2c64c8, metalness: 0.3, roughness: 0.35 });
    add(new THREE.BoxGeometry(0.42, 0.1, 0.9), pod, 0, 0.21, 0.15);
    for (const x of [-0.18, 0.18]) {
      add(new THREE.BoxGeometry(0.05, 0.1, 1.15), pod, x, 0.12, -0.05);
      add(new THREE.BoxGeometry(0.03, 0.05, 1.15), steel, x, 0.035, -0.05);
      add(new THREE.BoxGeometry(0.05, 0.08, 0.35), pod, x, 0.25, -0.68, -0.6);     // the curled-up front runners
      add(new THREE.BoxGeometry(0.04, 0.12, 0.05), steel, x * 1.4, 0.3, 0.45);      // handles
    }
  }
  return g;
}

// ---------------- poses (body frame: chest +z, up +y, feet at y = 0) ----------------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const POSES = {
  run(ph) {
    const feet = [0, 1].map(i => { const a = ph + i * Math.PI; return V(i ? -0.12 : 0.12, 0.06 + 0.2 * Math.max(0, Math.cos(a)), -0.28 + 0.45 * Math.sin(a)); });
    return { hip: V(0, 0.82, -0.2), neck: V(0, 0.82 + 0.58 * Math.cos(1.0), -0.2 + 0.58 * Math.sin(1.0)), feet, hands: [V(0.22, 0.72, 0.62), V(-0.22, 0.72, 0.62)] };
  },
  sit() {
    return { hip: V(0, 0.42, -0.05), neck: V(0, 0.42 + 0.58 * Math.cos(0.3), -0.05 + 0.58 * Math.sin(0.3)), feet: [V(0.15, 0.12, 0.6), V(-0.15, 0.12, 0.6)],
      hands: [V(0.24, 0.62, 0.38), V(-0.24, 0.62, 0.38)], kneePole: V(0, 1, 0.4) };
  },
  lugeSit(p) {
    const a = -0.1 + 0.55 * p;
    return { hip: V(0, 0.22, 0), neck: V(0, 0.22 + 0.58 * Math.cos(a), 0.58 * Math.sin(a)), feet: [V(0.12, 0.13, 0.95), V(-0.12, 0.13, 0.95)],
      hands: [V(0.32, 0.38, 0.5 - 0.4 * p), V(-0.32, 0.38, 0.5 - 0.4 * p)], kneePole: V(0, 1, 0) };
  },
  flat(kind, tuck) {
    const sk = kind === 'skeleton';
    return { hip: V(0, 0.95, 0), neck: V(0, 1.53, 0), feet: [V(0.1, 0.06, 0), V(-0.1, 0.06, 0)],
      hands: sk ? [V(0.24, 0.88, -0.03), V(-0.24, 0.88, -0.03)] : [V(0.27, 0.97, 0.02), V(-0.27, 0.97, 0.02)],
      head: sk ? V(0, 0.9, -0.45 + 0.3 * tuck) : V(0, 0.9, 0.5 - 0.35 * tuck), kneePole: V(0, 0, sk ? -1 : 1) };
  },
};
function lerpPose(A, B, e) {
  const l = (a, b) => a.clone().lerp(b, e);
  return { hip: l(A.hip, B.hip), neck: l(A.neck, B.neck), feet: [l(A.feet[0], B.feet[0]), l(A.feet[1], B.feet[1])], hands: [l(A.hands[0], B.hands[0]), l(A.hands[1], B.hands[1])],
    head: A.head || B.head ? l(A.head || A.neck.clone().sub(A.hip).normalize(), B.head || B.neck.clone().sub(B.hip).normalize()) : null, kneePole: e < 0.5 ? A.kneePole : B.kneePole };
}

// ---------------- a run down the track ----------------
export class SledRun {
  constructor(scene, track, rider) {
    this.scene = scene; this.track = track; this.rider = rider;
    this.models = {};
    for (const k of SLED_KINDS) { const m = sledModel(k); m.visible = false; scene.add(m); this.models[k] = m; }
    this.fr = {}; this.p = new THREE.Vector3(); this.nrm = new THREE.Vector3();
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    this.active = false;
  }

  start(kind) {
    this.kind = kind; this.cfg = SLEDS[kind];
    this.s = 0; this.v = 0; this.th = 0; this.thV = 0;
    this.state = 'push'; this.loadT = 0; this.clock = 0; this.timing = false; this.time = null;
    this.stride = 0; this.pull = 0; this.tuck = 0; this.wallT = 0; this.crashT = 0; this.flip = 0;
    this.active = true;
    for (const k of SLED_KINDS) this.models[k].visible = k === kind;
    this.rider.state = 'sled';
    this.events = [];
    this._place(0);
    this.camSnap = true;
  }

  stop() {
    this.active = false;
    for (const k of SLED_KINDS) this.models[k].visible = false;
  }

  // input: { steer (-1..1), push (tapped this frame), hold (up held), load (down tapped), tuck (down held) }
  update(dt, inp) {
    if (!this.active) return [];
    const STEP = 1 / 120;
    this.acc = (this.acc || 0) + Math.min(dt, 0.1);
    let pushed = !!inp.push;
    while (this.acc >= STEP) { this._step(STEP, inp, pushed); pushed = false; this.acc -= STEP; }
    this._place(dt);
    return this.events.splice(0);
  }

  _step(dt, inp, pushed) {
    const T = this.track, fr = T.frame(this.s, this.fr), c = this.cfg;
    if (this.timing) this.clock += dt;
    if (this.state === 'crash') {
      this.crashT += dt; this.v = Math.max(0, this.v - 14 * dt); this.flip += dt * 7;
      this.s += this.v * dt;
      if (this.crashT > 1.6) { this.state = 'stopped'; this.events.push({ type: 'crashed' }); }
      return;
    }
    // along the track: gravity down the slope, ice friction, air drag; the push start; braking after the finish
    const slope = fr.ty;
    let a = -G * slope;
    if (this.state === 'push') {
      // run (or pull) to get going: each tap is a hard stride, holding up is a jog
      if (pushed) { this.v += Math.max(0, (c.push - this.v)) * 0.3; this.pull = 1; this.events.push({ type: 'stride' }); }
      if (inp.hold && this.v < c.push * 0.6) a += 2.2;
      this.pull = Math.max(0, this.pull - dt * 3);
      if (this.s > 0.8 && !this.timing) { this.timing = true; this.clock = 0; this.events.push({ type: 'go' }); }
      if (this.s >= PUSH_LEN || (inp.load && this.s > 3)) { this.state = 'load'; this.loadT = 0; this.events.push({ type: 'load' }); }
    } else if (this.state === 'load') {
      this.loadT += dt; if (this.loadT >= 0.45) this.state = 'ride';
    }
    const riding = this.state === 'ride' || this.state === 'load' || this.state === 'finish';
    this.tuck += ((riding && inp.tuck ? 1 : 0) - this.tuck) * Math.min(1, dt * 6);
    const load = Math.max(0.3, Math.cos(this.th) + fr.k * this.v * this.v * Math.sin(this.th) / G);
    const drag = (c.drag + (c.tuck - c.drag) * this.tuck) * (riding ? 1 : 1.6);
    a -= c.mu * G * load + drag * this.v * this.v;
    if (this.state === 'finish') a -= 7;
    if (this.state === 'push' && !riding) a -= 0.15;      // (running on ice is a bit of work)
    // scraping a wall costs speed
    if (this.wallT > 0) { a -= 6 * this.wallT; this.wallT = Math.max(0, this.wallT - dt * 4); }
    // the brake (Shift / LT / BRAKE): a claw that digs into the ice
    this.braking = riding && this.state !== 'finish' && !!inp.brake;
    if (this.braking) a -= BRAKE;
    this.v = Math.max(0, this.v + a * dt);
    if (Math.abs(inp.steer || 0) > 0.1 && riding) this.v *= 1 - 0.015 * dt;
    this.s += this.v * dt;
    // across: the wall holds you against the turn; steering moves you up or down it
    const [R, top] = T.side(fr, this.th);
    const out = fr.k * this.v * this.v;                     // pull toward the outside of the turn (+ = right)
    let thA = (out * Math.cos(this.th) - G * Math.sin(this.th)) / R - 4.5 * this.thV;
    if (riding) thA += (inp.steer || 0) * c.steer;
    this.thV += thA * dt; this.th += this.thV * dt;
    const [, topL] = T.side(fr, -1), [, topR] = T.side(fr, 1);
    // up at the lip of a wall: scrape along it, or (climbing it fast) flip out over the top
    if (this.th > topR - WALL_LIP || this.th < -topL + WALL_LIP) {
      // flip out: shooting up the wall, or hitting its lip too fast (take the curves too fast and you go over:
      // steer down the wall or brake), or steering up into the lip at speed
      const climbing = Math.sign(this.thV) === Math.sign(this.th);
      const steerUp = riding && Math.abs(inp.steer || 0) > 0.5 && Math.sign(inp.steer) === Math.sign(this.th);
      const hard = (climbing && Math.abs(this.thV) > FLIP_THV && this.v > FLIP_V) || this.v > FLIP_FAST || (steerUp && this.v > FLIP_STEER);
      if (hard) { this.state = 'crash'; this.crashT = 0; this.timing = false; this.events.push({ type: 'crash', reason: 'Flipped out over the wall!' }); return; }
      this.th = Math.max(-topL + WALL_LIP, Math.min(topR - WALL_LIP, this.th)); if (Math.sign(this.thV) === Math.sign(this.th)) this.thV *= -0.25; this.wallT = Math.min(1, this.wallT + 0.6);
      this.events.push({ type: 'wall' });
    }
    // crossing the finish
    if (this.timing && this.s >= T.finishS && this.state !== 'finish') {
      this.timing = false; this.time = this.clock; this.state = 'finish';
      this.events.push({ type: 'finish', time: this.clock, kind: this.kind });
    }
    if (this.state === 'finish' && (this.v < 0.3 || this.s > T.L - 3)) { this.v = 0; this.state = 'stopped'; this.events.push({ type: 'stopped' }); }
    if (this.s > T.L - 1) { this.s = T.L - 1; this.v = 0; }
  }

  // put the sled and the rider where they are on the track
  _place(dt) {
    const T = this.track, fr = T.frame(this.s, this.fr), p = this.p, n = this.nrm;
    T.point(fr, this.th, p, n);
    const F = new THREE.Vector3(fr.tx, fr.ty, fr.tz); F.addScaledVector(n, -F.dot(n)).normalize();
    const Rt = new THREE.Vector3().crossVectors(F, n).normalize();
    const m = this.models[this.kind];
    const basis = new THREE.Matrix4().makeBasis(Rt, n, F.clone().negate());
    m.position.copy(p); m.quaternion.setFromRotationMatrix(basis);
    if (this.state === 'crash') m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.flip));
    // the rider
    const r = this.rider, k = this.kind;
    const upright = new THREE.Quaternion().setFromRotationMatrix(basis);
    const flatQ = new THREE.Quaternion().setFromRotationMatrix(k === 'luge'
      ? new THREE.Matrix4().makeBasis(Rt, F.clone().negate(), n.clone().negate())
      : new THREE.Matrix4().makeBasis(Rt, F, n));
    let pose, q, pos;
    this.stride += (this.state === 'push' ? this.v : 0) * dt;
    const runPose = POSES.run(this.stride * Math.PI * 2 / 1.7);
    if (k === 'luge') {
      const sitP = POSES.lugeSit(this.pull), flatP = POSES.flat(k, this.tuck);
      const sitPos = p.clone().addScaledVector(n, 0.12), flatPos = p.clone().addScaledVector(n, 0.27).addScaledVector(F, 0.95);
      const e = this.state === 'push' ? 0 : this.state === 'load' ? ease(this.loadT / 0.45) : 1;
      pose = e <= 0 ? sitP : e >= 1 ? flatP : lerpPose(sitP, flatP, e);
      q = upright.clone().slerp(flatQ, e); pos = sitPos.lerp(flatPos, e);
    } else {
      const ride = k === 'bob' ? POSES.sit() : POSES.flat(k, this.tuck);
      const runPos = p.clone().addScaledVector(F, k === 'bob' ? -1.6 : -1.15);
      const ridePos = k === 'bob' ? p.clone().addScaledVector(n, 0.2).addScaledVector(F, 0.1) : p.clone().addScaledVector(n, 0.3).addScaledVector(F, -0.95);
      const rideQ = k === 'bob' ? upright : flatQ;
      const e = this.state === 'push' ? 0 : this.state === 'load' ? ease(this.loadT / 0.45) : 1;
      pose = e <= 0 ? runPose : e >= 1 ? ride : lerpPose(runPose, ride, e);
      q = upright.clone().slerp(rideQ, e); pos = runPos.lerp(ridePos, e);
      if (this.state === 'push' || (this.state === 'load' && e < 0.5)) pos.y = Math.max(pos.y, p.y);
    }
    if (this.state === 'crash') { q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.flip)); }
    r.root.position.copy(pos); r.root.quaternion.copy(q);
    r.pos.copy(pos); r.vel.set(fr.tx, fr.ty, fr.tz).multiplyScalar(this.v);
    r.sledPose(pose);
    this.worldPos = p.clone(); this.fwd = F; this.up = n;
  }

  // chase camera behind the sled, a little above, looking down the track
  cameraTo(cam, dt) {
    const T = this.track, f = T.frame(Math.max(0, this.s - 5), {}), ahead = T.frame(Math.min(T.L, this.s + 8), {});
    const want = new THREE.Vector3(f.x, f.y + 1.7, f.z).addScaledVector(this.up, 0.5).lerp(this.worldPos.clone().addScaledVector(this.fwd, -4.5).addScaledVector(this.up, 1.6), 0.45);
    const look = new THREE.Vector3(ahead.x, ahead.y + 0.4, ahead.z).lerp(this.worldPos, 0.45);
    const g = T.T.heightAt(want.x, want.z) + 1.2; if (want.y < g) want.y = g;
    if (this.camSnap) { this.camPos.copy(want); this.camLook.copy(look); this.camSnap = false; }
    const k = 1 - Math.exp(-6 * dt);
    this.camPos.lerp(want, k); this.camLook.lerp(look, 1 - Math.exp(-9 * dt));
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    const fov = 64 + Math.min(14, this.v * 0.3);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  }
}
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
