// The Mines: an abandoned mine under the mountain. A restricted area on the front-right side hides a cutting
// that dives into the slope; the tunnel turns back under the mountain, passes under the summit and the
// backside headwall, and comes out on the backside below the Snowboard Cross course.
//
// Inside: big corridors and halls with stone pillars, ice over the floor with the old rails frozen under it,
// torches along the walls, icicles hanging from the roof, old mine gear, open shafts you have to jump, two
// side passages that leave the main tunnel and come back to it further down, and 8 relics to find.
//
// How it fits the game: the tunnel is a set of corridors (centre line + floor profile + width + roof height).
// While the player is in one, terrain.under is set and the terrain answers height / normal / obstacle
// questions from the mine instead of the mountain surface (see Terrain.heightAt). Walls and the roof are
// enforced here (collide). Everything inside is drawn with one shader lit by the nearest torches.
//
//   const mine = terrain.mine;           // built by the terrain
//   mine.locate(pos) -> where in the mine (or null)
//   mine.update(dt, camera, rider, run)  // torches, lighting, relics; returns events
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep, rng, noise2, fbm } from './noise.js';
import { isLowTextures } from './art.js';

const DS = 1;               // m between centre-line samples
const R = 0.45;             // rider radius against the walls
const PIT = 16;             // how deep the open shafts go
const BED = 0.35;           // rock bed under the ice
const OPEN_WALL = 3.4;      // timber walls of the open cutting
const NT = 16;              // torches lit at once
const NCUT = 32;            // junction cut-outs
const RIDER_TOP = 1.75;
// The Ice Cave: drop into the first shaft and, instead of a dead end, a natural cave runs out of the bottom of it,
// winds down under the backside bowl (one big cavern on the way) and comes out on the slope just beside and below
// the Long Jump landing. No rails, timber or torches: glowing blue crystals light it. [x, z] after the shaft.
// (the last stretch bends west, down the fall line, so it keeps going downhill and comes out below where it ran:
// heading south it ran along the slope, and the floor had to climb 6 m to the mouth, where riders stalled)
const CAVE_PTS = [[188, 112], [204, 210], [226, 300], [248, 380], [254, 440], [236, 478], [184, 504]];
const CAVE_ZONES = [[0.38, 0.5, 9.5, 11, false]];      // the cavern (fractions of its length)

// Main tunnel centre line (x, z). The first points are the cutting (straight, heading downhill into the
// slope), then a hairpin back under the mountain, under the summit, along the west side of the bowl, and
// out heading east onto the bowl floor below the Snowboard Cross finish.
const MAIN_PTS = [
  [288, -18], [288, -40], [288, -62], [288, -76], [286, -90],
  [276, -103], [259, -107], [245, -99], [238, -82],
  [236, -60], [233, -38], [222, -10], [200, 15], [165, 45], [115, 72], [60, 92], [5, 106], [-55, 115],
  [-115, 126], [-175, 146], [-228, 180], [-266, 228], [-286, 290], [-292, 355], [-290, 420], [-284, 480],
  [-276, 530], [-266, 568], [-250, 596], [-228, 612], [-205, 618], [-180, 620], [-155, 621], [-130, 622],
];

// Wide halls with pillars and bigger rooms: [from s, to s, half width, roof height, pillars?]
const MAIN_ZONES = [
  [395, 470, 11, 12, true],     // the Great Hall
  [820, 880, 9.5, 11, true],    // the Pillar Hall
];
// Open shafts across the main tunnel: s (lip), width
const MAIN_GAPS = [[300, 9], [655, 11], [960, 10]];

// side passages, in the main tunnel's frame: [s along the main tunnel, metres to the side]
const BRANCHES = [
  { id: 1, name: 'The Ice Gallery', from: 215, to: 380, side: 1, out: 38, hw: 4.5, H: 7.4, gaps: [[0.5, 13]],
    zones: [[0.32, 0.42, 7.5, 10, false]] },
  { id: 2, name: 'The Old Workings', from: 560, to: 760, side: 1, out: 42, hw: 4.5, H: 7.4, gaps: [],
    zones: [[0.35, 0.6, 9, 10, true]] },
];

// Relics to find: [corridor id, s (0-1 along it for branches, metres for the main tunnel), across, height]
const RELICS = [
  { id: 'lantern', name: "Miner's Lantern", c: 0, s: 160, v: -2.5, h: 1.1 },
  { id: 'pick', name: 'Silver Pickaxe', c: 0, s: 304.5, v: 0, h: 3.2 },            // over the first shaft
  { id: 'helmet', name: 'Old Hard Hat', c: 0, s: 450, v: 6, h: 1.1 },
  { id: 'nugget', name: 'Gold Nugget', c: 1, s: 0.25, v: 1.5, h: 0.9 },
  { id: 'watch', name: 'Pocket Watch', c: 1, s: 0.53, v: 0, h: 3.6 },              // over the chasm
  { id: 'cage', name: "Canary's Cage", c: 2, s: 0.47, v: -5, h: 1.1 },
  { id: 'compass', name: 'Brass Compass', c: 0, s: 850, v: 0, h: 1.0 },
  { id: 'map', name: 'Map of the Mine', c: 0, s: 1060, v: 2, h: 1.1 },
];
export const RELIC_COUNT = RELICS.length;

const lerp = (a, b, t) => a + (b - a) * t;

// ---------------- corridors ----------------
class Corridor {
  constructor(id, name, pts, o = {}) {
    this.id = id; this.name = name;
    this.hw0 = o.hw || 5.5; this.H0 = o.H || 8;
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const L = curve.getLength(), n = Math.max(2, Math.round(L / DS) + 1);
    const P = curve.getSpacedPoints(n - 1);
    this.n = n; this.ds = L / (n - 1); this.L = L;
    this.x = new Float32Array(n); this.z = new Float32Array(n); this.tx = new Float32Array(n); this.tz = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = P[i].x; this.z[i] = P[i].z; }
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l;
    }
    this.f = new Float32Array(n);          // floor (top of the ice) without kickers or shafts
    this.zones = o.zones || [];            // [s0, s1, hw, H, pillars]
    this.gaps = [];                        // { s, w, lip, ramp }
    this.sIn = -1; this.sOut = 1e9;        // the open cutting is s < sIn and s > sOut (main tunnel only)
  }
  idx(s) { const f = Math.max(0, Math.min(this.n - 1.0001, s / this.ds)); return f; }
  _lerp(arr, s) { const f = this.idx(s), i = Math.floor(f); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); }
  px(s) { return this._lerp(this.x, s); }
  pz(s) { return this._lerp(this.z, s); }
  dir(s) { const i = Math.round(this.idx(s)); return [this.tx[i], this.tz[i]]; }
  point(s, v = 0) { const i = Math.round(this.idx(s)); return [this.px(s) - this.tz[i] * v, this.pz(s) + this.tx[i] * v]; }
  nominal(s) { return this._lerp(this.f, s); }
  _zoneK(s, k, base) {
    let out = base;
    for (const z of this.zones) {
      const w = smoothstep(z[0] - 10, z[0], s) * (1 - smoothstep(z[1], z[1] + 10, s));
      if (w > 0) out = lerp(out, z[k], w);
    }
    return out;
  }
  hw(s) { return this._zoneK(s, 2, this.hw0); }
  H(s) {
    let h = this._zoneK(s, 3, this.H0);
    // shafts open into a taller chamber so there's room to fly
    // (tall: room for a big pop off the kicker all the way to the landing)
    for (const g of this.gaps) h = Math.max(h, lerp(h, this.H0 + 11, smoothstep(g.s - 28, g.s - 10, s) * (1 - smoothstep(g.s + g.w + 26, g.s + g.w + 46, s))));
    return h;
  }
  wallH(s) { return 0.56 * this.H(s); }
  pillared(s) { return this.zones.some(z => z[4] && s > z[0] + 6 && s < z[1] - 6); }
  open(s) { return s < this.sIn || s > this.sOut; }
  pitAt(s) { for (const g of this.gaps) if (s > g.s && s < g.s + g.w) return g; return null; }
  // the floor you ride on: the ice, plus the kicker up to each shaft's lip; deep down inside a shaft
  floorAt(s) {
    let h = this.nominal(s);
    for (const g of this.gaps) {
      if (s > g.s && s < g.s + g.w) return g.cave ? this.nominal(g.s + g.w / 2) - PIT : h - PIT;     // (the cave's shaft: one flat floor, level with the cave)
      const u = s - (g.s - g.ramp);
      if (u > 0 && s <= g.s) h += g.lip * (u / g.ramp) * (u / g.ramp);
    }
    return h;
  }
  // height of the roof above the floor at `v` across
  roofW(s, v) {
    const hw = this.hw(s), H = this.H(s), wh = this.wallH(s), a = Math.min(1, Math.abs(v) / hw);
    return wh + (H - wh) * Math.sqrt(Math.max(0, 1 - a * a));
  }
  // half width of the tunnel at height w above the floor
  halfAt(s, w) {
    const hw = this.hw(s), H = this.H(s), wh = this.wallH(s);
    if (w <= wh) return hw;
    const t = (w - wh) / (H - wh);
    return t >= 1 ? 0 : hw * Math.sqrt(1 - t * t);
  }
  // how much daylight reaches here (1 in the open cutting, fading over the first ~25 m inside)
  sky(s) {
    if (this.open(s)) return 1;
    if (this.sIn < 0) return 0;
    return Math.max(Math.exp(-(s - this.sIn) / 9), Math.exp(-(this.sOut - s) / 9));
  }
}

// ---------------- the mine ----------------
export class Mine {
  constructor(terrain) {
    this.T = terrain;
    const main = new Corridor(0, 'The Mines', MAIN_PTS, { hw: 5.5, H: 8.4, zones: MAIN_ZONES });
    this.main = main;
    this.corr = [main];
    for (const [s, w] of MAIN_GAPS) main.gaps.push({ s, w, lip: 1.0, ramp: 7 });
    this._mainFloor();
    for (const b of BRANCHES) this.corr.push(this._branch(b));
    this.cave = this._cave(); this.corr.push(this.cave);
    this._grid();
    this._solids();
    this.relics = RELICS.map(r => {
      const c = this.corr[r.c], s = r.c === 0 ? r.s : r.s * c.L;
      const [x, z] = c.point(s, r.v);
      return { ...r, x, z, y: c.floorAt(s) + r.h, got: false };
    });
    this.events = [];
    this.dark = 0;              // 0 outside .. 1 deep in the mine (where the camera is)
    this.time = 0;
  }

  // Floor of the main tunnel: start on the snow, dive steeply into the slope through the cutting, then a
  // steady descent (steeper before each shaft so you arrive fast, and down a landing slope after it),
  // ending level with the snow on the backside.
  _mainFloor() {
    const c = this.main, T = this.T, n = c.n;
    const nat = new Float32Array(n);
    for (let i = 0; i < n; i++) nat[i] = T.terrainHeight(c.x[i], c.z[i]);
    const extra = (s) => {
      let e = 0.34 * smoothstep(0, 22, s) * (1 - smoothstep(80, 105, s));   // the dive in (eased in from the snow)
      for (const g of c.gaps) e += 0.19 * smoothstep(g.s - 60, g.s - 48, s) * (1 - smoothstep(g.s - 14, g.s - 8, s))
        + 0.2 * smoothstep(g.s + g.w - 1, g.s + g.w + 2, s) * (1 - smoothstep(g.s + g.w + 16, g.s + g.w + 22, s));
      return e;
    };
    const f0 = nat[0], fL = nat[n - 1];
    let ext = 0; for (let i = 1; i < n; i++) ext += extra((i - 0.5) * c.ds) * c.ds;
    const base = (f0 - fL - ext) / c.L;
    this.baseGrade = base;
    c.f[0] = f0;
    for (let i = 1; i < n; i++) c.f[i] = c.f[i - 1] - (base + extra((i - 0.5) * c.ds)) * c.ds;
    // where the open cutting ends (going in) and starts again (coming out)
    const need = (i) => nat[i] - c.f[i] - c.H(i * c.ds) - 1.2;
    let i0 = 0;
    let i1 = n - 1; while (i1 > 0 && need(i1) < 0) i1--;
    // the way in has no cutting: the mouth is in the uphill face of a rock knoll on the snow (see carve)
    c.sIn = 0; c.sOut = i1 * c.ds;
    i0 = Math.round(70 / c.ds);
    // how deep the rock is over the roof (for checking)
    let minCover = 1e9, at = 0;
    for (let i = i0 + 3; i < i1 - 3; i++) { const v = need(i); if (v < minCover) { minCover = v; at = i * c.ds; } }
    this.report = { L: Math.round(c.L), base: +base.toFixed(3), top: +f0.toFixed(1), bottom: +fL.toFixed(1), sIn: c.sIn, sOut: c.sOut, minCover: +minCover.toFixed(1), at };
  }

  // A side passage: leaves the main tunnel at `from`, swings out to the side and comes back in at `to`.
  // Its floor matches the main tunnel's exactly where the two overlap.
  _branch(b) {
    const m = this.main, sd = b.side, sp = b.to - b.from;
    const ctrl = [[b.from, 0], [b.from + 18, 9 * sd], [b.from + 40, b.out * 0.7 * sd], [b.from + sp * 0.35, b.out * sd],
      [b.from + sp * 0.65, b.out * sd], [b.to - 40, b.out * 0.7 * sd], [b.to - 18, 9 * sd], [b.to, 0]];
    const pts = ctrl.map(([s, v]) => m.point(s, v));
    const c = new Corridor(b.id, b.name, pts, { hw: b.hw, H: b.H });
    c.zones = b.zones.map(([a, e, hw, H, pil]) => [a * c.L, e * c.L, hw, H, pil]);
    for (const [s, w] of b.gaps) c.gaps.push({ s: s * c.L, w, lip: 1.1, ramp: 7 });
    // floor: the main tunnel's floor for the first and last 26 m, a steady descent between (steeper before a shaft)
    const proj = (i) => this._project(m, c.x[i], c.z[i]);
    const fA = (i) => m.nominal(proj(i).s);
    const n = c.n, k0 = Math.round(26 / c.ds), k1 = n - 1 - k0;
    const extra = (s) => { let e = 0; for (const g of c.gaps) e += 0.14 * smoothstep(g.s - 50, g.s - 40, s) * (1 - smoothstep(g.s - 14, g.s - 8, s)) + 0.2 * smoothstep(g.s + g.w - 1, g.s + g.w + 2, s) * (1 - smoothstep(g.s + g.w + 14, g.s + g.w + 20, s)); return e; };
    const a = fA(k0), z = fA(k1);
    let ext = 0; for (let i = k0 + 1; i <= k1; i++) ext += extra((i - 0.5) * c.ds) * c.ds;
    const base = (a - z - ext) / ((k1 - k0) * c.ds);
    for (let i = 0; i <= k0; i++) c.f[i] = fA(i);
    for (let i = k0 + 1; i <= k1; i++) c.f[i] = c.f[i - 1] - (base + extra((i - 0.5) * c.ds)) * c.ds;
    for (let i = k1 + 1; i < n; i++) c.f[i] = fA(i);
    c.base = base;
    // keep the overlap with the main tunnel as the main tunnel (its roof is higher, so the branch roof is cut away there)
    c.joins = [{ s0: 0, s1: 30 }, { s0: c.L - 30, s1: c.L }];
    return c;
  }

  // The Ice Cave (see CAVE_PTS): from the bottom of the first shaft, through its north-east wall, down to the bowl.
  _cave() {
    const m = this.main, g = m.gaps[0], sm = g.s + g.w / 2, T = this.T;
    const [ax, az] = m.point(sm, m.hw(sm) - 1.5);          // in the shaft, by the wall it leaves through
    const c = new Corridor(3, 'The Ice Cave', [[ax, az], ...CAVE_PTS], { hw: 4.6, H: 7 });
    c.cave = true; g.cave = c;                              // (falling into this shaft takes you into the cave)
    c.zones = CAVE_ZONES.map(([a, e, hw, H, pil]) => [a * c.L, e * c.L, hw, H, pil]);
    // floor: from the shaft bottom, a steady descent that keeps a good roof of rock overhead, easing up to meet the
    // snow at the far end (where it opens out)
    // S: the snow over the middle; R: the lowest snow across its width. Both from heightAt, which has the Long Jump's
    // exact hill (up to 1.4 m below the coarse grid): laid out on the grid alone, the roof came out just under the
    // jump's landing and you could drop through the snow into the cave.
    const n = c.n, S = new Float32Array(n), R = new Float32Array(n), f0 = m.nominal(sm) - PIT;
    for (let i = 0; i < n; i++) {
      S[i] = T.heightAt(c.x[i], c.z[i]); R[i] = S[i];
      const [tx, tz] = c.dir(i * c.ds);
      for (const v of [-6.5, -3.5, 3.5, 6.5]) R[i] = Math.min(R[i], T.heightAt(c.x[i] - tz * v, c.z[i] + tx * v));
    }
    const fE = S[n - 1], L = c.L;
    for (let i = 0; i < n; i++) {
      const s = i * c.ds, lin = f0 + (fE - f0) * s / L;
      const cover = (c.H(s) + 4) * (1 - smoothstep(L - 26, L - 2, s));
      c.f[i] = Math.min(lin, R[i] - cover);
    }
    // smooth it (a few passes), never above the rock cover, and start exactly at the shaft bottom
    for (let pass = 0; pass < 6; pass++) {
      const f = Float32Array.from(c.f);
      for (let i = 1; i < n - 1; i++) { let sum = 0, k = 0; for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) { sum += f[j]; k++; } c.f[i] = sum / k; }
      // (never above the snow, so it meets the slope flush where it comes out, even where the slope dips)
      for (let i = 0; i < n; i++) { const s = i * c.ds; c.f[i] = Math.min(c.f[i], R[i] - (c.H(s) + 2) * (1 - smoothstep(L - 26, L - 2, s)), S[i] - 0.4); }
      c.f[0] = f0; c.f[n - 1] = Math.min(fE, S[n - 1] - 0.4);
    }
    // level with the shaft bottom for the first stretch (you land on it), then easing down into the descent
    for (let i = 0; i < n; i++) { const s = i * c.ds; if (s < 34) c.f[i] = f0 + (c.f[i] - f0) * smoothstep(12, 34, s); }
    // never uphill on the way out (a rise just inside the mouth stalls you and you slide back in)
    for (let i = n - 2; i > n - 70; i--) c.f[i] = Math.max(c.f[i], Math.min(c.f[i + 1], S[i] - 0.4));
    // where it opens out (no rock left over the roof) near the far end
    let i1 = n - 1; while (i1 > n / 2 && S[i1] - c.f[i1] - c.H(i1 * c.ds) - 1.2 < 0) i1--;
    c.sIn = -100; c.sOut = Math.min(L - 6, i1 * c.ds);
    c.sky = (s) => c.open(s) ? 1 : Math.exp(-(c.sOut - s) / 9);   // daylight in from the far end only
    // where it leaves the shaft: cut the shaft wall (see _cutters)
    c.joins = [{ s0: 0, s1: 30 }];
    return c;
  }

  // nearest point on a corridor's centre line (brute force over the samples, then refine): { s, lat, d }
  _project(c, x, z, hint = -1) {
    let bi = 0, bd = Infinity;
    const lo = hint >= 0 ? Math.max(0, hint - 60) : 0, hi = hint >= 0 ? Math.min(c.n - 1, hint + 60) : c.n - 1;
    for (let i = lo; i <= hi; i++) { const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    return this._refine(c, bi, x, z);
  }
  // Smooth (s, lat) for a point near sample i: measured along each sample's own tangent and blended
  // between the two samples either side, so the floor has no little steps at the bends of the centre line.
  _refine(c, i, x, z) {
    const along = (k) => (x - c.x[k]) * c.tx[k] + (z - c.z[k]) * c.tz[k];
    const across = (k) => -(x - c.x[k]) * c.tz[k] + (z - c.z[k]) * c.tx[k];
    let j = along(i) >= 0 ? i : i - 1;
    let beyond = false;
    if (j < 0) { j = 0; beyond = along(0) < -0.5; }
    if (j >= c.n - 1) { j = c.n - 2; beyond = along(c.n - 1) > 0.5; }
    const sa = j * c.ds + along(j), sb = (j + 1) * c.ds + along(j + 1);
    const a = Math.max(0, Math.min(1, along(j) / c.ds));
    const sv = sa + (sb - sa) * a, lat = across(j) + (across(j + 1) - across(j)) * a;
    return { s: Math.max(0, Math.min(c.L, sv)), lat, d: Math.abs(lat), beyond };
  }

  // spatial index of every sample, 8 m cells
  _grid() {
    this.cells = new Map();
    this.corr.forEach((c, ci) => {
      for (let i = 0; i < c.n; i++) {
        const k = `${Math.floor(c.x[i] / 8)},${Math.floor(c.z[i] / 8)}`;
        let a = this.cells.get(k); if (!a) this.cells.set(k, a = []);
        a.push(ci, i);
      }
    });
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const c of this.corr) for (let i = 0; i < c.n; i++) { x0 = Math.min(x0, c.x[i]); x1 = Math.max(x1, c.x[i]); z0 = Math.min(z0, c.z[i]); z1 = Math.max(z1, c.z[i]); }
    this.box = { x0: x0 - 20, x1: x1 + 20, z0: z0 - 20, z1: z1 + 20 };
  }

  // every corridor near (x, z): [{ c, s, lat, d }]
  _near(x, z) {
    const B = this.box;
    if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) return [];
    const gx = Math.floor(x / 8), gz = Math.floor(z / 8), best = new Map();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.cells.get(`${gx + a},${gz + b}`);
      if (!list) continue;
      for (let k = 0; k < list.length; k += 2) {
        const ci = list[k], i = list[k + 1], c = this.corr[ci];
        const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2;
        const cur = best.get(ci);
        if (!cur || d < cur.d) best.set(ci, { i, d });
      }
    }
    const out = [];
    for (const [ci, { i }] of best) {
      const c = this.corr[ci], r = this._refine(c, i, x, z);
      if (r.beyond) continue;
      out.push({ c, s: r.s, lat: r.lat, d: r.d });
    }
    return out;
  }

  // the snow at (x, z) as the mountain has it (with the Long Jump's hill), whatever terrain.under says
  _snowAt(x, z) { const T = this.T, u = T.under; T.under = null; const h = T.heightAt(x, z); T.under = u; return h; }

  // Where is p in the mine? -> { c, s, lat, open, x, y, z } or null (on the mountain)
  locate(p) {
    let best = null, bk = Infinity;
    for (const q of this._near(p.x, p.z)) {
      const c = q.c, hw = c.hw(q.s), fl = c.nominal(q.s), open = c.open(q.s);
      if (Math.abs(q.lat) > hw + 1.2) continue;
      if (p.y < fl - PIT - 4 || p.y > fl + (open ? 6 : c.H(q.s) + 0.8)) continue;
      // up on the snow over a tunnel with its roof under the snow: that's the mountain, not the mine
      // (inside, you're always well below that snow; only where a roof pokes out of the slope, at a mouth, can't this tell)
      if (!open && p.y > fl + c.H(q.s) - 1.2) { const snow = this.T.terrainHeight(p.x, p.z), sj = this._snowAt(p.x, p.z); if (Math.min(snow, sj) > fl + c.H(q.s) - 0.5 && p.y > Math.min(snow, sj) - 0.4) continue; }
      const k = Math.abs(q.lat) - hw;
      if (k < bk) { bk = k; best = { c, s: q.s, lat: q.lat, open, x: p.x, y: p.y, z: p.z }; }
    }
    return best;
  }

  // Floor height at (x, z) for someone at U in the mine (null = not in the mine here: use the mountain).
  floorNear(x, z, U) {
    if (Math.abs(x - U.x) > 40 || Math.abs(z - U.z) > 40) return null;
    let pick = null, pk = Infinity, near = null, nk = Infinity;
    for (const q of this._near(x, z)) {
      const hw = q.c.hw(q.s), k = Math.abs(q.lat) - hw;
      if (k < 0.5) { const fy = this._mouthEase(q, q.c.floorAt(q.s)), dy = Math.abs(q.c.nominal(q.s) - U.y) + (q.c === U.c ? -0.5 : 0); if (dy < pk) { pk = dy; pick = fy; } }
      if (k < nk) { nk = k; near = q; }
    }
    if (pick !== null) return pick;
    if (near && nk < 8) return this._mouthEase(near, near.c.floorAt(near.s));
    return null;
  }
  // the way in: over the first 6 m the ice rises or falls smoothly from the snow you rode in on, so there's no
  // ledge to trip on (beside the walls the snow ends up to half a metre below the ice)
  _mouthEase(q, fy) {
    if (q.c !== this.main || q.s >= 6) return fy;
    const [ox, oz] = this.main.point(0), [tx, tz] = this.main.dir(0), lat = Math.max(-this.main.hw(0), Math.min(this.main.hw(0), q.lat));
    const snow = this.T.terrainHeight(ox - tx * 0.6 - tz * lat, oz - tz * 0.6 + tx * lat);
    if (Math.abs(snow - fy) > 1.5) return fy;
    return fy + (snow - fy) * (1 - smoothstep(0, 6, Math.max(0, q.s)));
  }

  // pillars and old gear you can hit, as obstacles like trees ({ x, z, y, r, h, kind })
  obstacleNear(x, z) {
    for (const o of this.solids) if (Math.abs(o.x - x) < o.r + 0.3 && Math.abs(o.z - z) < o.r + 0.3 && Math.hypot(o.x - x, o.z - z) < o.r + 0.2) return o;
    return null;
  }

  // the open cutting at the way out, and the lane and mouth at the way in (kept clear of trees and rocks)
  nearOpen(x, z, m = 0) {
    for (const q of this._near(x, z)) if (q.c.open(q.s) && Math.abs(q.lat) < q.c.hw(q.s) + 8 + m) return true;
    const e = this.entranceUV(x, z);
    if (e.u > -75 && e.u < 6 && Math.abs(e.v - this.laneV(e.u)) < (e.u > -16 ? this.main.hw(0) + 2 : 3.5) + m) return true;
    const [px, pz] = this.main.point(this.main.L);
    return Math.hypot(x - px, z - pz) < 14 + m;
  }

  // up on the snow near the way in (for the "restricted area" warning)
  nearEntrance(x, z, r = 40) { const e = this.entranceUV(x, z); return e.u > -r && e.u < 4 && Math.abs(e.v) < r; }

  // Walls, roof and shafts. Called after the rider has moved (while the rider is in the mine).
  collide(r) {
    const p = r.pos, near = this._near(p.x, p.z);
    if (!near.length) return;
    // down in the Ice Cave's shaft: its end walls are solid all the way down (only the cave opening leads on)
    const cg = this.cave && this.main.gaps.find(g => g.cave);
    if (cg) {
      const q = near.find(x => x.c === this.main);
      if (q && q.s > cg.s - 1 && q.s < cg.s + cg.w + 1 && p.y < this.main.nominal(q.s) - 3) {
        const [tx, tz] = this.main.dir(q.s), lo = cg.s + 0.5, hi = cg.s + cg.w - 0.5;
        const d = q.s < lo ? lo - q.s : q.s > hi ? hi - q.s : 0;
        if (d) {
          p.x += tx * d; p.z += tz * d;
          const va = r.vel.x * tx + r.vel.z * tz;
          if (va * d < 0) { r.vel.x -= tx * va * 1.3; r.vel.z -= tz * va * 1.3; }
        }
      }
    }
    // inside any corridor? (where two overlap, the union counts)
    let host = null, hk = Infinity;
    for (const q of near) {
      const k = Math.abs(q.lat) - q.c.hw(q.s);
      if (Math.abs(q.c.nominal(q.s) - p.y) > PIT + 6) continue;
      // (above a corridor's roof isn't in it: flying over the first shaft you're high above the Ice Cave that leaves
      // from its bottom, and taking the cave as yours there pushed you down under its roof, into the cave)
      if (p.y > q.c.nominal(q.s) + (q.c.open(q.s) ? 6 : q.c.H(q.s) + 0.8)) continue;
      if (k < hk) { hk = k; host = q; }
    }
    if (!host) return;
    const c = host.c, s = host.s, hw = c.hw(s);
    const [tx, tz] = c.dir(s), nx = -tz, nz = tx;
    if (Math.abs(host.lat) > hw - R && r.state !== 'grind') {
      const sg = Math.sign(host.lat), push = Math.abs(host.lat) - (hw - R);
      p.x -= nx * sg * push; p.z -= nz * sg * push;
      const vout = (r.vel.x * nx + r.vel.z * nz) * sg;
      if (vout > 0) {
        if (vout > 11 && (r.state === 'ride' || r.state === 'air')) r.doCrash('Slammed into the mine wall!');
        r.vel.x -= nx * sg * vout * 1.1; r.vel.z -= nz * sg * vout * 1.1;
      }
    }
    // the roof (not over the open cutting)
    if (!c.open(s)) {
      const roof = c.nominal(s) + c.roofW(s, Math.min(Math.abs(host.lat), hw - 0.6));
      if (p.y + RIDER_TOP > roof) { p.y = roof - RIDER_TOP; if (r.vel.y > 0) r.vel.y *= -0.2; }
    }
    // fell into a shaft
    const g = c.pitAt(s);
    if (g && g.cave && p.y < c.nominal(s) - 2.5 && !g.caveSaid) { g.caveSaid = true; this.events.push({ type: 'cave' }); }
    if (g && g.cave && p.y > c.nominal(s) - 1) g.caveSaid = false;      // (say it again next time you drop in)
    if (g && !g.cave && p.y < c.nominal(s) - 2.5) {
      r.doCrash('Fell down a mine shaft!');
      const back = Math.max(c === this.main ? c.sIn + 10 : 4, g.s - 55);
      const [bx, bz] = c.point(back), [dx, dz] = c.dir(back);
      r.reset(new THREE.Vector3(bx, c.floorAt(back), bz), Math.atan2(dx, -dz));
      r.vel.set(dx, 0, dz).multiplyScalar(9);
      this.events.push({ type: 'respawn' });
      this.gapTry = null;
      return;
    }
    // clearing a shaft: take off before the lip, land past the far edge
    if (r.state === 'air' && !this.gapTry) for (const gg of c.gaps) if (s > gg.s - 12 && s < gg.s + 1) this.gapTry = { c, g: gg };
    if (this.gapTry && r.state === 'ride') {
      const t = this.gapTry; this.gapTry = null;
      if (t.c === c && s > t.g.s + t.g.w) this.events.push({ type: 'gap', name: c === this.main ? 'Shaft Gap' : 'Chasm Gap', pts: c === this.main ? 1500 : 2500 });
    }
    if (r.state === 'crash') this.gapTry = null;
  }

  // keep a camera inside the tunnel the rider is in
  clampCamera(pos, target) {
    const U = this.locate(target);
    if (!U) return;
    let host = null, hk = Infinity;
    for (const q of this._near(pos.x, pos.z)) {
      if (Math.abs(q.c.nominal(q.s) - target.y) > 12) continue;
      const k = Math.abs(q.lat) - q.c.hw(q.s) + (q.c === U.c ? -1 : 0);
      if (k < hk) { hk = k; host = q; }
    }
    if (!host) { pos.lerp(target, 0.7); pos.y = target.y + 1.5; return; }
    const c = host.c, s = host.s, hw = c.hw(s) - 0.5, [tx, tz] = c.dir(s), nx = -tz, nz = tx;
    if (Math.abs(host.lat) > hw) { const d = (Math.abs(host.lat) - hw) * Math.sign(host.lat); pos.x -= nx * d; pos.z -= nz * d; }
    const fl = c.floorAt(s);
    pos.y = Math.max(pos.y, fl + 0.5);
    if (!c.open(s)) pos.y = Math.min(pos.y, c.nominal(s) + c.roofW(s, Math.min(Math.abs(host.lat), hw)) - 0.5);
  }

  // solid things in the mine: pillars and the old gear along the walls (filled in by _props)
  _solids() { this.solids = []; }

  // ---------------- carving the cutting into the mountain ----------------
  carve() {
    const T = this.T, W = T.cols + 1;
    const c = this.main;
    // the way in: a rocky knoll on the slope, tall enough to roof the first stretch of tunnel, with the mouth
    // in its uphill face. You ride up to it on plain snow.
    const [ox, oz] = c.point(0), [tx, tz] = c.dir(0), nx = -tz, nz = tx;
    const k0 = Math.max(0, Math.floor((ox - 70 - T.x0) / 3)), k1 = Math.min(T.cols, Math.ceil((ox + 70 - T.x0) / 3));
    const j0 = Math.max(0, Math.floor((T.z0 - oz - 90) / 3)), j1 = Math.min(T.rows, Math.ceil((T.z0 - oz + 90) / 3));
    const need = (u) => Math.max(0, c.nominal(u) + c.H(u) + 3.2 - T.terrainHeight(...c.point(u)));
    const prof = []; for (let u = 0; u <= 90; u++) prof.push(need(u));
    this.knollLen = prof.findIndex((v, i) => i > 5 && v <= 0.01); if (this.knollLen < 0) this.knollLen = 90;
    const add = new Float32Array((k1 - k0 + 1) * (j1 - j0 + 1));
    for (let j = j0; j <= j1; j++) for (let i = k0; i <= k1; i++) {
      const x = T.x0 + i * 3, z = T.z0 - j * 3, u = (x - ox) * tx + (z - oz) * tz, v = (x - ox) * nx + (z - oz) * nz;
      if (u < -6 || u > this.knollLen + 30) continue;
      const hw = c.hw(Math.max(0, u)), av = Math.abs(v);
      // (keep the snow in front of and just inside the mouth as it is, so you ride straight in)
      if (av < hw + 1.5 && u < 3.5) continue;
      const m = prof[Math.max(0, Math.min(90, Math.round(u)))] || 0;
      const top = Math.max(m, prof[0] * (1 - smoothstep(-1, this.knollLen + 20, u)));
      const face = smoothstep(-5, -1, u);
      const side = 1 - smoothstep(hw + 2.5, hw + 4 + top * 1.1, av);
      const rough = 0.85 + 0.3 * fbm(x / 9, z / 9, 2);
      add[(j - j0) * (k1 - k0 + 1) + (i - k0)] = top * face * side * rough;
    }
    for (let j = j0; j <= j1; j++) for (let i = k0; i <= k1; i++) {
      const a = add[(j - j0) * (k1 - k0 + 1) + (i - k0)];
      if (a > 0) T.H[j * W + i] += a;
    }
    // the ride in: smooth the snow in front of the mouth into a ramp that's level across and meets the tunnel
    // floor exactly (the slope used to tilt across the lane and dip up to a metre below the floor on the left,
    // so riders tripped on a lip where the ice starts)
    const f0 = c.floorAt(0), RAMP = 12;
    const upHill = T.terrainHeight(ox - tx * RAMP, oz - tz * RAMP);
    for (let j = j0; j <= j1; j++) for (let i = k0; i <= k1; i++) {
      const x = T.x0 + i * 3, z = T.z0 - j * 3, u = (x - ox) * tx + (z - oz) * tz, av = Math.abs((x - ox) * nx + (z - oz) * nz);
      if (u < -RAMP - 3 || u > 3.5) continue;
      const hw = c.hw(0);
      const across = av < hw + 3 ? 1 : u < -3 ? smoothstep(hw + 6, hw + 3, av) : 0;
      if (across <= 0) continue;
      const want = u >= 0 ? c.floorAt(u) : f0 + (upHill - f0) * Math.min(1, -u / RAMP);
      const w = across * (u >= -RAMP ? 1 : smoothstep(-RAMP - 3, -RAMP, u));
      const k = j * W + i;
      T.H[k] += (want - T.H[k]) * w;
    }
    // the way out: a short cutting down to the bowl floor
    for (const [c, s0, s1] of [[this.main, this.main.sOut - 4, this.main.L], ...(this.cave ? [[this.cave, this.cave.sOut - 4, this.cave.L]] : [])]) {
      for (let s = s0; s <= s1; s += 1) {
        const [px, pz] = c.point(s), hw = c.hw(s), f = c.nominal(s);
        const R2 = hw + 22;
        const i0 = Math.max(0, Math.floor((px - R2 - T.x0) / 3)), i1 = Math.min(T.cols, Math.ceil((px + R2 - T.x0) / 3));
        const jj0 = Math.max(0, Math.floor((T.z0 - pz - R2) / 3)), jj1 = Math.min(T.rows, Math.ceil((T.z0 - pz + R2) / 3));
        for (let j = jj0; j <= jj1; j++) for (let i = i0; i <= i1; i++) {
          const x = T.x0 + i * 3, z = T.z0 - j * 3, q = this._project(c, x, z, Math.round(s / c.ds));
          if (Math.abs(q.s - s) > 0.6 || q.beyond || q.s < 0.3 || q.s > c.L - 0.3) continue;
          const a = Math.abs(q.lat), ends = smoothstep(0, 8, Math.min(q.s, c.L - q.s));    // (meets the snow smoothly at the end)
          const dip = c.cave ? 0 : 1.4;     // (the cave: the snow is its floor out here, so no step down)
          const want = a <= hw + 0.6 ? f - dip * ends : f + Math.min(OPEN_WALL - 0.3, T.H[j * W + i] - f) * ends + (a - hw - 0.6) * 1.6;
          const k = j * W + i;
          if (want < T.H[k]) T.H[k] = want;
          if (a < hw + 6) T.groom[k] = 1;
        }
      }
    }
  }

  // where the way in is: u metres along the tunnel's first direction from the mouth (negative = up the
  // slope in front of it), v across
  entranceUV(x, z) {
    const c = this.main, [ox, oz] = c.point(0), [tx, tz] = c.dir(0);
    return { u: (x - ox) * tx + (z - oz) * tz, v: -(x - ox) * tz + (z - oz) * tx };
  }

  // the trees round the way in: a thick stand up the slope from the mouth with a narrow lane through it
  // (and some round the knoll). -> [[x, z], ...]
  treeSpots(rr) {
    const out = [], c = this.main, [ox, oz] = c.point(0), [tx, tz] = c.dir(0), nx = -tz, nz = tx;
    for (let k = 0; k < 900 && out.length < 150; k++) {
      const u = -70 + rr() * (this.knollLen + 95), v = (rr() * 2 - 1) * 55;
      const lane = this.laneV(u);
      if (u < 6 && Math.abs(v - lane) < (u > -16 ? c.hw(0) + 2.5 : 4.2)) continue;   // the lane (as wide as the mouth near it)
      if (u > -6 && u < this.knollLen && Math.abs(v) < c.hw(0) + 6) continue;   // not on the knoll's face or top
      const x = ox + tx * u + nx * v, z = oz + tz * u + nz * v;
      if (out.some(([a, b]) => Math.hypot(a - x, b - z) < 3.2)) continue;
      out.push([x, z]);
    }
    return out;
  }
  // the lane through the trees wiggles a little so you can't see the mouth from up the hill
  laneV(u) { return u > -4 ? 0 : 5 * Math.sin((u + 4) / 11) * smoothstep(-4, -20, u); }

  // ---------------- art ----------------
  build(scene, rockTex) {
    this.scene = scene;
    this.uniforms = {
      time: { value: 0 }, rockMap: { value: rockTex },
      torch: { value: Array.from({ length: NT }, () => new THREE.Vector4(0, -1e5, 0, -1)) },
      sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, sunCol: { value: new THREE.Color(0.95, 0.9, 0.82) }, skyCol: { value: new THREE.Color(0.42, 0.5, 0.66) },
      camPos: { value: new THREE.Vector3() },
      cutA: { value: [] }, cutB: { value: [] }, cutC: { value: [] },
    };
    this._cutters();
    this.torches = [];
    const group = this.group = new THREE.Group();
    scene.add(group);
    for (const c of this.corr) {
      const mat = this._mat(c.id, false);
      group.add(new THREE.Mesh(this._tube(c), mat));
      const props = this._props(c);
      if (props) group.add(new THREE.Mesh(props, mat));
      const ice = this._ice(c);
      if (ice) { const m = new THREE.Mesh(ice, this._mat(c.id, true)); m.renderOrder = 1; group.add(m); }
    }
    for (const m of group.children) m.frustumCulled = false;
    this._flames();
    this._relicArt();
    this._portals(rockTex);
    this._surface();
  }

  // junction cut-outs: where a side passage meets the main tunnel, each one's walls are cut away inside the other
  _cutters() {
    const A = [], B = [], C = [], m = this.main;
    const add = (o, oy, dx, dz, len, slope, hw, H, wh, target, ice) => {
      A.push(new THREE.Vector4(o[0], oy, o[1], len)); B.push(new THREE.Vector4(dx, dz, slope, hw)); C.push(new THREE.Vector4(H, wh, target, ice ? 1 : 0));
    };
    // a cut along corridor `k` from sa to sb, in short straight pieces so it follows the bends
    // (one long box drifted off a curving tunnel and cut holes through to the outside)
    // (each piece is sized from the narrowest, lowest part of corridor `sz` along it, minus a margin,
    //  so it never cuts above the other tunnel's roof)
    const along = (k, sa, sb, n, sz, mg, target, ice) => {
      for (let i = 0; i < n; i++) {
        let a = lerp(sa, sb, i / n), e = lerp(sa, sb, (i + 1) / n);
        const step = Math.sign(sb - sa) * 0.6;            // overlap the pieces a little at each bend
        if (i > 0) a -= step; if (i < n - 1) e += step;
        const [ax, az] = k.point(a), [bx, bz] = k.point(e);
        let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        let hw = 1e9, H = 1e9, wh = 1e9;
        for (let t = 0; t <= 8; t++) {
          const q = sz === k ? lerp(a, e, t / 8) : this._project(sz, ...k.point(lerp(a, e, t / 8))).s;
          hw = Math.min(hw, sz.hw(q)); H = Math.min(H, sz.H(q)); wh = Math.min(wh, sz.wallH(q));
        }
        add([ax, az], k.nominal(a), dx, dz, l, (k.nominal(a) - k.nominal(e)) / l, hw - mg[0], H - mg[1], wh - mg[2], target, ice);
      }
    };
    for (const c of this.corr) {
      if (c === m) continue;
      for (const j of c.joins) {
        const atStart = j.s0 === 0;
        // the main tunnel's walls, cut where the side passage goes through them (not its floor or ice)
        const s0 = atStart ? 0 : c.L, s1 = atStart ? 34 : c.L - 34;
        along(c, s0, s1, 3, c, [0.3, 0.3, 0.15], m.id, false);
        if (c.cave) continue;      // (the cave leaves from the bottom of a shaft: only the shaft wall needs cutting)
        // the side passage's walls, floor and ice inside the main tunnel
        const [ax, az] = c.point(s0), ms = this._project(m, ax, az).s;
        along(m, ms - 30, ms + 30, 4, m, [0.6, 0.5, 0.3], c.id, true);
      }
    }
    while (A.length < NCUT) { A.push(new THREE.Vector4(0, -1e5, 0, 0)); B.push(new THREE.Vector4(1, 0, 0, 0)); C.push(new THREE.Vector4(0, 0, -1, 0)); }
    this.uniforms.cutA.value = A; this.uniforms.cutB.value = B; this.uniforms.cutC.value = C;
    this.cutList = { A, B, C };
  }

  _mat(id, ice) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, myId: { value: id } },
      vertexShader: VERT, fragmentShader: (ice ? '#define ICE\n' : '') + FRAG,
      side: THREE.DoubleSide, transparent: ice, depthWrite: true,
    });
    return mat;
  }

  // the tunnel itself: rings of rough rock (or timber walls in the open cutting)
  _tube(c) {
    const pos = [], col = [], aux = [], idx = [];
    const rr = rng(1000 + c.id);
    // ring positions: every sample, plus a pair at each shaft edge so the shaft walls are straight down
    const ss = [];
    for (let i = 0; i < c.n; i++) ss.push(i * c.ds);
    for (const g of c.gaps) ss.push(g.s - 0.02, g.s + 0.02, g.s + g.w - 0.02, g.s + g.w + 0.02);
    if (c.sIn > 0) ss.push(c.sIn - 0.01, c.sIn + 0.01, c.sOut - 0.01, c.sOut + 0.01);
    if (c.cave) ss.push(c.sOut - 0.01, c.sOut + 0.01);
    ss.sort((a, b) => a - b);
    const NFL = 6, NWL = 6, NAR = 14;
    let prevClosed = null, prevOpen = null;
    const vtx = (x, y, z, r, g, b, type, sky) => { pos.push(x, y, z); col.push(r, g, b); aux.push(type, sky); return pos.length / 3 - 1; };
    for (const s of ss) {
      const [px, pz] = c.point(s), [tx, tz] = c.dir(s), nx = -tz, nz = tx;
      const hw = c.hw(s), H = c.H(s), wh = c.wallH(s), f = c.nominal(s), pit = c.pitAt(s);
      const bed = pit ? (pit.cave ? c.nominal(pit.s + pit.w / 2) - PIT - f - 0.03 : -PIT - 0.5) : -BED, sky = c.sky(s), open = c.open(s);
      if (c.cave && open) continue;                        // (the cave just ends at its mouth: no walls out on the slope)
      const ring = [];
      // profile points (v across, w up, kind: 0 floor, 1 wall, 2 roof)
      const prof = [];
      for (let k = 0; k <= NFL; k++) prof.push([-hw + 2 * hw * k / NFL, bed, 0]);
      if (open) {
        const top = Math.min(OPEN_WALL, Math.max(0.6, this.T.terrainHeight(px, pz) - f + 0.8));
        const L = [], Rr = [];
        for (let k = 1; k <= NWL; k++) { const w = bed + (top - bed) * k / NWL; Rr.push([hw, w, 3]); L.push([-hw, w, 3]); }
        Rr.push([hw + 1.0, top, 3]); L.push([-hw - 1.0, top, 3]);
        prof.push(...Rr); prof.unshift(...L.reverse());
      } else {
        for (let k = 1; k <= NWL; k++) prof.push([hw, bed + (wh - bed) * k / NWL, 1]);
        for (let k = 1; k < NAR; k++) { const a = Math.PI * k / NAR; prof.push([hw * Math.cos(a), wh + (H - wh) * Math.sin(a), 2]); }
        for (let k = NWL; k >= 1; k--) prof.push([-hw, bed + (wh - bed) * k / NWL, 1]);
      }
      prof.forEach(([v, w, kind], k) => {
        // rough rock: push the walls and roof outward a little (never inward, so you never clip them)
        let vv = v, ww = w;
        if (kind === 1 || kind === 2) {
          const n = Math.max(0, 0.25 + 0.55 * fbm(s / 5 + k * 0.37, k * 0.9 + c.id * 7, 3)) + (kind === 2 ? 0.25 : 0) + (c.cave ? 0.9 * Math.max(0, fbm(s / 9 + k * 0.21, k * 0.6 + 40, 3)) : 0);
          const ox = kind === 1 ? Math.sign(v) : v / hw, oy = kind === 1 ? 0 : (w - wh) / (H - wh);
          const ol = Math.hypot(ox, oy) || 1;
          vv += ox / ol * n; ww += oy / ol * n;
        }
        // colour: brown-grey rock, darker low down, frosted pale blue high up; timber in the cutting
        let r, g, b, type = 0;
        const t = 0.82 + 0.18 * noise2(s / 3.3 + k, c.id * 3.1 + k * 0.7);
        if (kind === 3 && !c.cave) { r = 0.55 * t; g = 0.38 * t; b = 0.24 * t; type = 2; }
        else if (kind === 3) { r = 0.5 * t; g = 0.47 * t; b = 0.45 * t; }            // (the cave's mouth: bare rock)
        else if (kind === 0) { r = 0.42 * t; g = 0.4 * t; b = 0.4 * t; type = 0.25; }
        else {
          const frost = smoothstep(0.55, 0.95, (w - bed) / (H - bed)) * (0.6 + 0.4 * noise2(s / 7, k * 0.5));
          r = lerp(0.62 * t, 0.86, frost); g = lerp(0.57 * t, 0.93, frost); b = lerp(0.52 * t, 1.0, frost);
        }
        ring.push(vtx(px + nx * vv, f + ww, pz + nz * vv, r, g, b, type, sky));
      });
      const prev = open ? prevOpen : prevClosed;
      if (prev && prev.length === ring.length && Math.abs(prev.s - s) < 1.5) {
        for (let k = 0; k < ring.length - 1; k++) idx.push(prev[k], ring[k], prev[k + 1], prev[k + 1], ring[k], ring[k + 1]);
        if (!open) idx.push(prev[ring.length - 1], ring[ring.length - 1], prev[0], prev[0], ring[ring.length - 1], ring[0]);
      }
      ring.s = s;
      if (open) { prevOpen = ring; prevClosed = null; } else { prevClosed = ring; prevOpen = null; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('acol', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // the ice over the floor (with the kickers built up before each shaft)
  _ice(c) {
    const pos = [], col = [], aux = [], idx = [];
    const N = 6;
    let prev = null;
    const vtx = (x, y, z, sky) => { pos.push(x, y, z); col.push(0.45, 0.68, 0.95); aux.push(3, sky); return pos.length / 3 - 1; };
    const ss = [];
    for (let i = 0; i < c.n; i++) ss.push(i * c.ds);
    for (const g of c.gaps) ss.push(g.s - 0.03, g.s + g.w + 0.03);
    ss.sort((a, b) => a - b);
    for (const s of ss) {
      if (c.pitAt(s)) { prev = null; continue; }
      if (c.cave && s > c.sOut + 0.02) break;          // (past the cave's mouth the snow is the floor)
      const [px, pz] = c.point(s), [tx, tz] = c.dir(s), nx = -tz, nz = tx, hw = c.hw(s) + 0.1, y = c.floorAt(s), sky = c.sky(s);
      const ring = [];
      for (let k = 0; k <= N; k++) { const v = -hw + 2 * hw * k / N; ring.push(vtx(px + nx * v, y, pz + nz * v, sky)); }
      // kicker sides (and the face down into the shaft)
      const lift = y - c.nominal(s);
      if (lift > 0.03) for (const sg of [-1, 1]) {
        const a = vtx(px + nx * hw * sg, y, pz + nz * hw * sg, sky), b = vtx(px + nx * hw * sg, c.nominal(s) - BED, pz + nz * hw * sg, sky);
        ring.push(a, b);
      }
      if (prev && Math.abs(prev.s - s) < 1.5) {
        for (let k = 0; k < N; k++) idx.push(prev[k], ring[k], prev[k + 1], prev[k + 1], ring[k], ring[k + 1]);
        if (prev.length === ring.length && ring.length > N + 1) for (const o of [N + 1, N + 3]) idx.push(prev[o], ring[o], prev[o + 1], prev[o + 1], ring[o], ring[o + 1]);
      }
      // the lip: a face from the ice down into the shaft
      for (const g of c.gaps) if (Math.abs(s - (g.s - 0.03)) < 1e-6 || Math.abs(s - (g.s + g.w + 0.03)) < 1e-6) {
        const down = [];
        for (let k = 0; k <= N; k++) { const v = -hw + 2 * hw * k / N; down.push(vtx(px + nx * v, c.nominal(s) - BED - 0.3, pz + nz * v, sky)); }
        for (let k = 0; k < N; k++) idx.push(ring[k], down[k], ring[k + 1], ring[k + 1], down[k], down[k + 1]);
      }
      ring.s = s; prev = ring;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('acol', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // rails and ties under the ice, torches, timber, icicles, pillars and the old gear
  _props(c) {
    const geos = [], rr = rng(77 + c.id * 13);
    const put = (geo, r, g, b, type, sky, m) => {
      const gg = geo.index ? geo.toNonIndexed() : geo.clone();
      gg.applyMatrix4(m);
      const n = gg.attributes.position.count;
      for (const k of Object.keys(gg.attributes)) if (k !== 'position' && k !== 'normal') gg.deleteAttribute(k);
      const col = new Float32Array(n * 3), aux = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; aux[i * 2] = type; aux[i * 2 + 1] = sky; }
      gg.setAttribute('acol', new THREE.BufferAttribute(col, 3)); gg.setAttribute('aux', new THREE.BufferAttribute(aux, 2));
      if (!gg.attributes.normal) gg.computeVertexNormals();
      geos.push(gg);
    };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
    const at = (s, v, w, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) => {
      const [x, z] = c.point(s, v), [tx, tz] = c.dir(s);
      E.set(pitch, Math.atan2(tx, tz) + yaw, roll, 'YXZ'); Q.setFromEuler(E);
      return M.compose(V.set(x, c.nominal(s) + w, z), Q, S.set(sx, sy, sz)).clone();
    };
    const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8), cone = new THREE.ConeGeometry(0.5, 1, 5);
    const nearGap = (s, m) => c.gaps.some(g => s > g.s - m && s < g.s + g.w + m);
    const inJoin = (s) => c !== this.main && (s < 32 || s > c.L - 32);
    const nearJoin = (s) => c === this.main && this.corr.some(b => b !== c && b.joins && [0, b.L].some(e => Math.abs(this._project(c, ...b.point(e)).s - s) < 26));
    const sky = (s) => c.sky(s);
    // rails and ties, frozen under the ice. Each rail is one continuous bar swept along the floor
    // (vertex at every sample, so it bends with the corridor and follows the slope just under the ice);
    // it only breaks at the shafts and where a side tunnel joins. Ties every metre (every other on low graphics).
    const low = isLowTextures(), RT = 0.09, RW = 0.045, TOP = -0.09;     // rail height, half width, top below the ice
    const railRun = [];
    const flushRail = () => {
      if (railRun.length < 2) { railRun.length = 0; return; }
      for (const v of [-0.55, 0.55]) {
        const P = [], I = [];
        for (const q of railRun) {
          const x = q.x + q.nx * v, z = q.z + q.nz * v, yt = q.y + TOP, yb = yt - RT;
          // four corners of the rail section: top left, top right, bottom right, bottom left
          P.push(x - q.nx * RW, yt, z - q.nz * RW, x + q.nx * RW, yt, z + q.nz * RW, x + q.nx * RW, yb, z + q.nz * RW, x - q.nx * RW, yb, z - q.nz * RW);
        }
        for (let k = 0; k < railRun.length - 1; k++) for (let f = 0; f < 4; f++) {
          const a = k * 4 + f, b = k * 4 + (f + 1) % 4, c2 = a + 4, d = b + 4;
          I.push(a, c2, b, b, c2, d);
        }
        const gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setIndex(I);
        put(gg, 0.42, 0.3, 0.24, 1, railRun[0].sky, new THREE.Matrix4());
      }
      railRun.length = 0;
    };
    for (let i = 0; i < c.n && !c.cave; i++) {      // (no rails in the cave)
      const s = i * c.ds;
      // under the ice all the way (under the kickers too, where the ice is thicker), broken at the shafts and joins
      const ok = !inJoin(s) && !c.gaps.some(g => s > g.s - 0.4 && s < g.s + g.w + 0.4);
      if (!ok) { flushRail(); continue; }
      const [tx, tz] = [c.tx[i], c.tz[i]];
      railRun.push({ x: c.x[i], z: c.z[i], y: c.nominal(s), nx: -tz, nz: tx, sky: sky(s) });
      if ((!low || i % 2 === 0) && rr() < 0.88) put(box, 0.38, 0.27, 0.17, 2, sky(s), at(s, (rr() - 0.5) * 0.1, TOP - RT - 0.05, (rr() - 0.5) * 0.15, 0, 0, 1.7, 0.08, 0.22));
    }
    flushRail();
    // broken rails hanging into each shaft
    for (const g of c.gaps) for (const [e, d] of [[g.s, 1], [g.s + g.w, -1]]) for (const v of [-0.55, 0.55]) {
      put(box, 0.42, 0.3, 0.24, 1, 0, at(e + d * 0.9, v + (rr() - 0.5) * 0.4, -1.4, (rr() - 0.5) * 0.4, d * 1.1, 0, 0.08, 0.1, 2.8));
    }
    // torches along the walls, alternating sides; timber sets in the narrow parts
    let side = 1;
    for (let s = (c === this.main ? Math.max(0, c.sIn - 6) : 34); s < (c === this.main ? Math.min(c.L, c.sOut + 6) : c.L - 34); s += 10.5) {
      if (nearGap(s, 4) || inJoin(s) || c.cave) continue;
      side = -side;
      const hw = c.hw(s), v = side * (hw - 0.05);
      { const [qx, qz] = c.point(s, v * 1.05); if (this._near(qx, qz).some(q => q.c !== c && Math.abs(q.lat) < q.c.hw(q.s) + 1)) { side = -side; continue; } }
      put(box, 0.2, 0.18, 0.16, 1, sky(s), at(s, v, 2.7, 0, 0, 0, 0.12, 0.35, 0.12));
      put(cyl, 0.42, 0.28, 0.16, 2, sky(s), at(s, v - side * 0.25, 2.95, 0, 0, side * 0.45, 0.09, 0.7, 0.09));
      const [fx, fz] = c.point(s, v - side * 0.42);
      this.torches.push({ x: fx, y: c.nominal(s) + 3.45, z: fz, ph: rr() * 6.28 });
    }
    // torches on both walls at each edge of every shaft, so you can see the drop coming
    for (const g of c.gaps) for (const e of [g.s - 2, g.s + g.w + 2]) for (const sg of [-1, 1]) {
      const hw = c.hw(e), v = sg * (hw - 0.05);
      put(box, 0.2, 0.18, 0.16, 1, 0, at(e, v, 2.7, 0, 0, 0, 0.12, 0.35, 0.12));
      put(cyl, 0.42, 0.28, 0.16, 2, 0, at(e, v - sg * 0.25, 2.95, 0, 0, sg * 0.45, 0.09, 0.7, 0.09));
      const [fx, fz] = c.point(e, v - sg * 0.42);
      this.torches.push({ x: fx, y: c.nominal(e) + 3.45, z: fz, ph: rr() * 6.28 });
    }
    for (let s = (c === this.main ? c.sIn + 8 : 40); s < (c === this.main ? c.sOut - 8 : c.L - 40); s += 13) {
      if (nearGap(s, 22) || c.pillared(s) || c.hw(s) > c.hw0 + 0.5 || nearJoin(s) || c.cave) continue;
      const hw = c.hw(s), wh = c.wallH(s), wood = [0.36, 0.25, 0.15];
      for (const sg of [-1, 1]) put(box, ...wood, 2, sky(s), at(s, sg * (hw - 0.15), wh / 2 - 0.1, 0, 0, 0, 0.32, wh + 0.3, 0.32));
      put(box, ...wood, 2, sky(s), at(s, 0, wh + 0.1, 0, 0, (rr() - 0.5) * 0.04, 2 * hw + 0.4, 0.36, 0.36));
    }
    // icicles from the roof
    for (let s = (c === this.main ? c.sIn + 3 : 2); s < (c === this.main ? c.sOut - 3 : c.L - 2); s += 0.9) {
      if (rr() > (isLowTextures() ? 0.3 : 0.6) || inJoin(s)) continue;
      const hw = c.hw(s), v = (rr() * 2 - 1) * hw * 0.8, top = c.roofW(s, v) + 0.2;
      const len = 0.35 + 2.1 * rr() ** 2.2, w = top - len;
      if (w < 4.2) continue;
      put(cone, 0.7, 0.86, 1.0, 4, 0, at(s, v, w + len / 2, 0, Math.PI, 0, 0.11 + len * 0.06, len, 0.11 + len * 0.06));
    }
    // stone pillars in the halls (solid)
    for (const z of c.zones) {
      if (!z[4]) continue;
      for (let s = z[0] + 9; s < z[1] - 6; s += 15) for (const sg of [-1, 1]) {
        const hw = c.hw(s), v = sg * hw * 0.48, top = c.roofW(s, v) + 0.6;
        put(this._pillarGeo(rr, top), 0.6, 0.56, 0.52, 0, 0, at(s, v, -BED, rr() * 6, 0, 0));
        const [x, zz] = c.point(s, v);
        this.solids.push({ x, z: zz, y: c.nominal(s) - 0.5, r: 1.15, h: 40, kind: 'pillar' });
      }
    }
    // old gear along the walls (solid): mine carts, crates, barrels, and a few smaller things
    for (let s = (c === this.main ? c.sIn + 20 : 45); s < (c === this.main ? c.sOut - 15 : c.L - 45); s += 17 + rr() * 16) {
      if (nearGap(s, 14) || nearJoin(s) || c.cave) continue;
      const sg = rr() < 0.5 ? -1 : 1, hw = c.hw(s), kind = rr();
      const v = sg * (hw - 1.05);
      const [x, zz] = c.point(s, v);
      if (kind < 0.3) {         // mine cart, sometimes tipped over
        const tip = rr() < 0.35 ? sg * 1.25 : 0, yaw = (rr() - 0.5) * 0.5;
        put(box, 0.32, 0.25, 0.2, 1, 0, at(s, v, 0.55 + (tip ? -0.05 : 0), yaw, 0, tip, 1.05, 0.7, 1.6));
        put(box, 0.26, 0.2, 0.16, 1, 0, at(s, v, 0.95, yaw, 0, tip, 1.15, 0.08, 1.7));
        if (!tip) for (const a of [-0.6, 0.6]) for (const b of [-0.5, 0.5]) put(cyl, 0.15, 0.14, 0.13, 1, 0, at(s + a, v + b, 0.18, 0, 0, Math.PI / 2, 0.36, 0.08, 0.36));
        if (!tip && rr() < 0.6) put(this._rubble(rr), 0.5, 0.45, 0.4, 0, 0, at(s, v, 0.95, 0, 0, 0, 0.8, 0.35, 1.2));
        this.solids.push({ x, z: zz, y: c.nominal(s) - 0.3, r: 0.95, h: 1.4, kind: 'prop' });
      } else if (kind < 0.6) {  // stack of crates
        const n = 1 + Math.floor(rr() * 3);
        for (let k = 0; k < n; k++) put(box, 0.48, 0.34, 0.2, 2, 0, at(s + (rr() - 0.5) * 0.3, v, 0.35 + k * 0.7, rr() * 0.4, 0, 0, 0.7, 0.7, 0.7));
        this.solids.push({ x, z: zz, y: c.nominal(s) - 0.3, r: 0.6, h: 0.7 * n + 0.2, kind: 'prop' });
      } else if (kind < 0.85) { // barrels
        for (let k = 0; k < 2; k++) put(cyl, 0.36, 0.24, 0.14, 2, 0, at(s + (k - 0.5) * 0.75, v, 0.45, 0, 0, 0, 0.62, 0.9, 0.62));
        this.solids.push({ x, z: zz, y: c.nominal(s) - 0.3, r: 0.75, h: 1.1, kind: 'prop' });
      } else {                  // a pickaxe and a shovel leaning on the wall, a lantern on a hook
        const vw = sg * (hw - 0.3);
        put(box, 0.38, 0.26, 0.15, 2, 0, at(s, vw, 0.75, 0, 0, sg * 0.25, 0.06, 1.4, 0.06));
        put(box, 0.3, 0.3, 0.32, 1, 0, at(s, vw - sg * 0.18, 1.42, 0, 0, sg * 0.25 + Math.PI / 2, 0.08, 0.7, 0.07));
        put(box, 0.38, 0.26, 0.15, 2, 0, at(s + 0.6, vw, 0.7, 0, 0, sg * 0.2, 0.06, 1.3, 0.06));
        put(box, 0.3, 0.3, 0.32, 1, 0, at(s + 0.6, vw - sg * 0.05, 0.12, 0, 0, sg * 0.2, 0.28, 0.35, 0.04));
      }
    }
    // the Ice Cave: clusters of glowing blue crystals along the walls (they're its lights: see FRAG, ph >= 1000)
    if (c.cave) {
      let sd = 1;
      for (let s = 8; s < c.sOut - 4; s += 9 + rr() * 5) {
        sd = -sd;
        const hw = c.hw(s), v = sd * (hw - 0.6);
        for (let k = 0; k < 4; k++) {
          const h = 0.5 + rr() * 1.3;
          put(cone, 0.55, 0.85, 1.0, 4, 0, at(s + (rr() - 0.5) * 1.4, v + (rr() - 0.5) * 0.6, h / 2 - 0.1, rr() * 6, (rr() - 0.5) * 0.6, sd * (0.2 + rr() * 0.4), 0.22 + rr() * 0.18, h, 0.22 + rr() * 0.18));
        }
        const [lx, lz] = c.point(s, v - sd * 0.4);
        this.torches.push({ x: lx, y: c.nominal(s) + 1.3, z: lz, ph: 1000 + rr() * 6.28, crystal: true });
      }
    }
    return geos.length ? mergeGeometries(geos) : null;
  }

  _pillarGeo(rr, top) {
    const pts = [];
    const n = 16;
    for (let k = 0; k <= n; k++) {
      const t = k / n, y = t * top;
      let r = 1.0 + 0.55 * (1 - smoothstep(0, 0.12, t)) + 0.6 * smoothstep(0.85, 1, t);
      r += 0.08 * Math.sin(t * 23 + rr() * 6);
      pts.push(new THREE.Vector2(r, y));
    }
    const g = new THREE.LatheGeometry(pts, 9);
    return g;
  }
  _rubble(rr) { const g = new THREE.DodecahedronGeometry(0.6, 0); return g; }

  // torch flames (and their glow) as camera-facing sprites
  _flames() {
    const torches = this.torches.filter(t => !t.crystal);      // (the cave's crystals are lights, not flames)
    const n = torches.length;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const ip = new Float32Array(n * 2 * 4);
    torches.forEach((t, k) => {
      ip.set([t.x, t.y, t.z, t.ph], k * 4);                   // flame
      ip.set([t.x, t.y + 0.1, t.z, t.ph + 100], (n + k) * 4);  // glow
    });
    g.setAttribute('ipos', new THREE.InstancedBufferAttribute(ip, 4));
    g.instanceCount = n * 2;
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: this.uniforms.time },
      vertexShader: `attribute vec4 ipos; uniform float time; varying vec2 vUv; varying float vGlow;
        void main() {
          vUv = uv; vGlow = ipos.w > 50.0 ? 1.0 : 0.0;
          float ph = mod(ipos.w, 100.0);
          float fl = 0.85 + 0.1 * sin(time * 11.0 + ph * 7.0) + 0.07 * sin(time * 23.0 + ph * 13.0);
          vec2 sz = vGlow > 0.5 ? vec2(4.0) * fl : vec2(0.6, 1.05) * fl;
          vec4 mv = viewMatrix * vec4(ipos.xyz, 1.0);
          mv.xy += position.xy * sz + (vGlow > 0.5 ? vec2(0.0) : vec2(0.0, 0.3));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 vUv; varying float vGlow; uniform float time;
        void main() {
          vec2 p = vUv - 0.5;
          vec3 c;
          if (vGlow > 0.5) { float a = exp(-dot(p, p) * 14.0); c = vec3(1.0, 0.5, 0.18) * a * 0.38; }
          else {
            p.x *= 1.0 + 0.6 * (vUv.y);
            float a = smoothstep(0.5, 0.0, length(vec2(p.x * 2.2, p.y * 1.1 + 0.12)));
            c = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.9, 0.55), a) * a * 1.6;
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    this.group.add(mesh);
  }

  // the 8 relics: little glowing things to ride through
  _relicArt() {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc74a, emissive: 0x7a4a08, metalness: 0.8, roughness: 0.35 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x5a3a08, metalness: 0.7, roughness: 0.4 });
    const silver = new THREE.MeshStandardMaterial({ color: 0xdde4ee, emissive: 0x3a4250, metalness: 0.9, roughness: 0.3 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4f2a, emissive: 0x24140a });
    const glass = new THREE.MeshStandardMaterial({ color: 0xffe9a0, emissive: 0xffa630, emissiveIntensity: 1.6 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xe8d6a8, emissive: 0x4a3a20 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc8402a, emissive: 0x401008 });
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, h, s = 10) => new THREE.CylinderGeometry(r, r, h, s);
    const make = (id) => {
      const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
      if (id === 'lantern') { add(C(0.16, 0.3), glass); add(C(0.2, 0.05), brass, 0, 0.17); add(C(0.2, 0.05), brass, 0, -0.17); add(new THREE.TorusGeometry(0.12, 0.015, 6, 12), brass, 0, 0.3); }
      else if (id === 'pick') { add(B(0.05, 0.7, 0.05), wood); add(new THREE.ConeGeometry(0.05, 0.36, 5), silver, 0.2, 0.33, 0, 0, 0, -Math.PI / 2); add(new THREE.ConeGeometry(0.05, 0.36, 5), silver, -0.2, 0.33, 0, 0, 0, Math.PI / 2); }
      else if (id === 'helmet') { add(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); add(C(0.28, 0.03, 14), red); add(C(0.06, 0.05), glass, 0, 0.12, 0.2, Math.PI / 2); }
      else if (id === 'nugget') { const o = add(new THREE.DodecahedronGeometry(0.2, 0), gold); o.scale.set(1.2, 0.8, 1); }
      else if (id === 'watch') { add(C(0.2, 0.06, 18), gold, 0, 0, 0, Math.PI / 2); add(C(0.17, 0.065, 18), paper, 0, 0, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.05, 0.015, 6, 10), gold, 0, 0.24); }
      else if (id === 'cage') { add(C(0.2, 0.04, 12), brass, 0, -0.22); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; add(C(0.01, 0.42, 4), brass, Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19); } add(new THREE.SphereGeometry(0.2, 10, 6, 0, 6.28, 0, Math.PI / 2), brass, 0, 0.2).scale.y = 0.6; add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0x806010 }), 0, -0.08); }
      else if (id === 'compass') { add(C(0.2, 0.06, 18), brass, 0, 0, 0, Math.PI / 2); add(C(0.16, 0.065, 18), paper, 0, 0, 0, Math.PI / 2); add(B(0.03, 0.26, 0.07), red, 0, 0, 0); }
      else { add(C(0.06, 0.5, 10), paper, 0, 0, 0, 0, 0, Math.PI / 2); add(B(0.46, 0.3, 0.01), paper, 0, -0.17, 0); add(B(0.5, 0.025, 0.02), red, 0, -0.3, 0); }
      g.scale.setScalar(1.7);
      return g;
    };
    const glow = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const r of this.relics) {
      const g = make(r.id);
      const halo = new THREE.Sprite(glow); halo.scale.setScalar(2.6); halo.position.y = 0.05; g.add(halo);
      g.position.set(r.x, r.y, r.z);
      this.group.add(g);
      r.obj = g;
    }
  }

  // timber portals with a rock face round them, at both ends
  _portals(rockTex) {
    const c = this.main;
    const rock = new THREE.MeshStandardMaterial({ color: 0xd8d0c4, map: rockTex, flatShading: true, roughness: 1 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6d4a2c, roughness: 0.9, flatShading: true });
    const rr = rng(4242);
    for (const [s, out] of [[c.sIn, -1], [c.sOut, 1]]) {
      const [px, pz] = c.point(s), [tx, tz] = c.dir(s), nx = -tz, nz = tx, f = c.nominal(s);
      const hw = c.hw(s), H = c.H(s), wh = c.wallH(s);
      // rock face: a ring round the arch, pushed out (toward the cutting) a little
      const pos = [], idx = [], N = 22;
      for (let k = 0; k <= N; k++) {
        const a = Math.PI * k / N, v = k === 0 ? hw : k === N ? -hw : hw * Math.cos(a), w = k === 0 || k === N ? -BED : wh + (H - wh) * Math.sin(a);
        const ov = v + Math.sign(v || 0.001) * (3 + rr() * 2.5) * (k === 0 || k === N ? 1 : Math.abs(Math.cos(a)) + 0.3), ow = w + (k === 0 || k === N ? -0.4 : (3 + rr() * 3) * Math.sin(a));
        const back = -out * 0.2, back2 = -out * (1.2 + rr());
        pos.push(px + nx * v + tx * back, f + w, pz + nz * v + tz * back);
        pos.push(px + nx * ov + tx * back2, f + ow, pz + nz * ov + tz * back2);
      }
      for (let k = 0; k < N; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const uv = []; for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] * 0.15 + pos[k + 2] * 0.15, pos[k + 1] * 0.15);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const face = new THREE.Mesh(g, rock); face.material.side = THREE.DoubleSide; face.castShadow = true; face.receiveShadow = true;
      this.group.add(face);
      // timber frame: two posts and a cap
      const yaw = Math.atan2(tx, tz);
      for (const sg of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, wh + 1.2, 0.45), wood);
        post.position.set(px + nx * sg * (hw - 0.3), f + (wh + 1.2) / 2 - BED, pz + nz * sg * (hw - 0.3)); post.rotation.y = yaw; post.castShadow = true;
        this.group.add(post);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2 * hw + 0.6, 0.5, 0.5), wood);
      cap.position.set(px, f + wh + 0.75, pz); cap.rotation.y = yaw; cap.castShadow = true;
      this.group.add(cap);
      // the name board over the entrance
      const sign = signBoard(out < 0 ? ['THE MINES', 'CLOSED · KEEP OUT'] : ['THE MINES', 'NO ENTRY'], 4.6, 1.3);
      sign.position.set(px - tx * out * 0.4, f + wh + 1.75, pz - tz * out * 0.4); sign.rotation.y = yaw + (out < 0 ? Math.PI : 0);
      this.group.add(sign);
    }
  }

  // the restricted area round the way in: caution tape strung through the trees (across the lane too, you
  // ride straight through it), warning signs, and tape crossed over the mouth
  _surface() {
    const T = this.T, c = this.main;
    const [ox, oz] = c.point(0), [tx, tz] = c.dir(0), nx = -tz, nz = tx;
    const P = (u, v) => [ox + tx * u + nx * v, oz + tz * u + nz * v];
    const post = new THREE.MeshStandardMaterial({ color: 0x3a3a3a });
    const tapeMat = new THREE.MeshStandardMaterial({ map: cautionTex(), side: THREE.DoubleSide, roughness: 0.6, emissive: 0x2a2200 });
    // a sagging tape between two points (heights above the snow)
    const tape = (a, b, ha = 1.1, hb = 1.1) => {
      const ya = T.heightAt(a[0], a[1]) + ha, yb = T.heightAt(b[0], b[1]) + hb, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const N = Math.max(2, Math.ceil(L / 1.5)), pos = [], uv = [], idx = [];
      for (let k = 0; k <= N; k++) {
        const t = k / N, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = ya + (yb - ya) * t - Math.sin(Math.PI * t) * L * 0.035;
        const tw = Math.sin(t * 9 + L) * 0.03;
        pos.push(x, y + 0.05 + tw, z, x, y - 0.05 - tw, z); uv.push(t * L / 1.2, 1, t * L / 1.2, 0);
        if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, tapeMat));
    };
    const stake = (p) => { const y = T.heightAt(p[0], p[1]); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 5), post); m.position.set(p[0], y + 0.7, p[1]); this.group.add(m); };
    // tape lines across the slope through the trees, each one crossing the lane
    for (const [u, w] of [[-72, 42], [-44, 30], [-18, 20]]) {
      const pts = [];
      for (let v = -w; v <= w + 0.01; v += 6) pts.push(P(u + Math.sin(v * 0.4) * 1.5, v));
      pts.forEach((p, k) => { stake(p); if (k) tape(pts[k - 1], p, 1.05 + 0.1 * Math.sin(k), 1.05 + 0.1 * Math.sin(k + 1)); });
    }
    // crossed over the mouth (snapped on one side, hanging)
    const hw = c.hw(0), wh = c.wallH(0);
    const mo = (v, h) => { const [x, z] = P(-0.6, v); return [x, z, h]; };
    const tapeAbs = (a, b) => { const ga = T.heightAt(a[0], a[1]), gb = T.heightAt(b[0], b[1]); tape([a[0], a[1]], [b[0], b[1]], a[2] + c.nominal(0) - ga, b[2] + c.nominal(0) - gb); };
    tapeAbs(mo(-hw + 0.4, wh), mo(hw - 0.4, 0.6));
    tapeAbs(mo(hw - 0.4, wh), mo(0.5, 0.15));
    // signs: at the outer tape, beside the lane, and at the mouth
    const signs = [[['⚠ RESTRICTED AREA', 'KEEP OUT'], P(-73, this.laneV(-73) + 7)], [['CAUTION', 'NO SKIERS BEYOND'], P(-45, this.laneV(-45) - 6.5)], [['DANGER', 'ABANDONED MINE'], P(-6, hw + 3)]];
    for (const [lines, [x, z]] of signs) {
      const y = T.heightAt(x, z), b = signBoard(lines, 2.4, 1.0);
      b.position.set(x, y + 1.9, z); b.rotation.y = Math.atan2(-tx, -tz); this.group.add(b);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), new THREE.MeshStandardMaterial({ color: 0x5a3e26 })); p.position.set(x, y + 1.0, z); this.group.add(p);
    }
  }

  // ---------------- every frame ----------------
  // camera: where you're looking from; rider: the player (or null); run: true while riding (relics count)
  update(dt, camera, rider, run, paused = false) {
    if (paused) dt = 0;
    this.time += dt;
    if (!this.uniforms) return this.events.splice(0);
    const U = this.uniforms;
    U.time.value = this.time;
    U.camPos.value.copy(camera.position);
    // the nearest torches light the tunnel
    const cp = camera.position, B = this.box;
    const near = cp.x > B.x0 - 100 && cp.x < B.x1 + 100 && cp.z > B.z0 - 100 && cp.z < B.z1 + 100;
    if (near) {
      const list = this.torches.map(t => [(t.x - cp.x) ** 2 + (t.y - cp.y) ** 2 + (t.z - cp.z) ** 2, t]);
      list.sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < NT; k++) { const t = list[k] && list[k][1]; if (t) U.torch.value[k].set(t.x, t.y, t.z, t.ph); else U.torch.value[k].set(0, -1e5, 0, -1); }
    }
    // how dark it is where the camera is (for the sun and sky light on everything else)
    const Uc = this.locate(cp);
    const want = Uc ? 1 - Uc.c.sky(Uc.s) : 0;
    this.dark += (want - this.dark) * Math.min(1, dt * 3);
    // relics: spin, bob, and get picked up when you ride through one
    for (const r of this.relics) {
      if (!r.obj) continue;
      r.obj.visible = !r.got;
      r.obj.rotation.y = this.time * 1.6;
      r.obj.position.y = r.y + Math.sin(this.time * 2 + r.x) * 0.12;
      if (run && rider && !r.got && rider.state !== 'crash') {
        const d = Math.hypot(rider.pos.x - r.x, rider.pos.y + 0.9 - r.y, rider.pos.z - r.z);
        if (d < 1.9) { r.got = true; this.events.push({ type: 'relic', relic: r }); }
      }
    }
    // the run through: the clock starts at the mouth and stops when you come out on the backside
    if (run && rider) {
      const P = this.locate(rider.pos);
      if (P && P.c === this.main && P.s < this.main.sIn + 20 && !this.entered) { this.entered = true; this.clock = 0; this.outT = 0; this.events.push({ type: 'enter' }); }
      if (this.entered) {
        this.clock += dt;
        this.outT = P ? 0 : this.outT + dt;
        if (this.outT > 2) { this.entered = false; this.events.push({ type: 'left' }); }        // rode back out
      }
      if (P && P.c === this.main && P.s > this.main.sOut && this.entered) { this.entered = false; this.events.push({ type: 'through', time: this.clock }); }
    }
    return this.events.splice(0);
  }

  // the nearest torch to p (for the light that falls on the rider)
  nearestTorch(p) {
    let best = null, bd = Infinity;
    for (const t of this.torches) { const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2 + (t.z - p.z) ** 2; if (d < bd) { bd = d; best = t; } }
    return best;
  }

  // new run: put the relics back
  resetRun() { for (const r of this.relics) r.got = false; this.entered = false; this.clock = 0; this.gapTry = null; }

  // for the terrain shader: cut the mountain away where it covers the cutting and the mouth of each tunnel
  portalCutters() {
    const c = this.main, A = [], B = [], C = [], D = [];
    // way in: from 3 m in front of the mouth to 9 m inside. Only cut what rises above the snow in front of
    // the mouth (the knoll's face); inside, everything in the tunnel's shape.
    {
      const [ox, oz] = c.point(0), [tx, tz] = c.dir(0), back = 3, len = 12;
      const T = this.T, sy = T.terrainHeight(ox - tx * back, oz - tz * back), ey = c.nominal(9);
      const slope = (sy - ey) / len;
      A.push(new THREE.Vector4(ox - tx * back, sy, oz - tz * back, len));
      B.push(new THREE.Vector4(tx, tz, slope, c.hw(0) + 0.15));
      C.push(new THREE.Vector4(c.H(0) + 0.6, c.wallH(0), -1, -1));
      D.push(new THREE.Vector4(back + 0.2, 0.3, -4, 0));
    }
    // way out: the cutting and the mouth
    {
      const s0 = c.sOut - 28, s1 = c.L + 3, base = Math.max(0, s0 - 3);
      const [ax, az] = c.point(base), [bx, bz] = c.point(Math.min(c.L, s1));
      let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      const sm = (s0 + s1) / 2, slope = (c.nominal(base) - c.nominal(Math.min(c.L, s1))) / l;
      A.push(new THREE.Vector4(ax, c.nominal(base), az, l + 3));
      B.push(new THREE.Vector4(dx, dz, slope, c.hw(sm) + 0.15));
      C.push(new THREE.Vector4(c.H(sm) + 0.4, c.wallH(sm), c.sOut - base, c.L + 5 - base));
      D.push(new THREE.Vector4(0, -2.5, -2.5, 0));
    }
    // the Ice Cave's mouth, the same way
    const cv = this.cave;
    if (cv) {
      const s0 = cv.sOut - 20, s1 = cv.L + 3, base = Math.max(0, s0 - 3);
      const [ax, az] = cv.point(base), [bx, bz] = cv.point(Math.min(cv.L, s1));
      let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      const sm = (s0 + s1) / 2, slope = (cv.nominal(base) - cv.nominal(Math.min(cv.L, s1))) / l;
      A.push(new THREE.Vector4(ax, cv.nominal(base), az, l + 3));
      B.push(new THREE.Vector4(dx, dz, slope, cv.hw(sm) + 0.15));
      // (the snow is the floor out past the mouth: keep everything up to 0.35 m over the floor, and only ever cut
      // the tunnel's own shape, never the full height, so there's no hole to see under the mountain)
      C.push(new THREE.Vector4(cv.H(sm) + 0.4, cv.wallH(sm), 1e9, -1e9));
      D.push(new THREE.Vector4(1e9, 0.35, 0.35, 0));
    }
    return { A, B, C, D };
  }
}

// a painted board with a few lines of text
function signBoard(lines, w, h) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
  const g = cv.getContext('2d');
  g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#2a1d10'; g.lineWidth = 14; g.strokeRect(7, 7, cv.width - 14, cv.height - 14);
  g.fillStyle = '#b3261e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = `bold ${i === 0 ? 64 : 40}px Trebuchet MS, sans-serif`; g.fillStyle = i === 0 ? '#b3261e' : '#2a1d10'; g.fillText(t, cv.width / 2, cv.height * (lines.length === 1 ? 0.5 : 0.33 + i * 0.36)); });
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [0, 0, 0, 0, 1, 1].map(k => k ? new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }) : new THREE.MeshStandardMaterial({ color: 0x5a3e26 })));
  return m;
}

// yellow and black caution tape
let _caution = null;
function cautionTex() {
  if (_caution) return _caution;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32;
  const g = cv.getContext('2d');
  g.fillStyle = '#f5c400'; g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#111'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 29, 256, 3);
  g.font = 'bold 20px Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('CAUTION', 14, 17); g.fillText('CAUTION', 142, 17);
  for (const x of [112, 240]) { g.beginPath(); g.moveTo(x, 4); g.lineTo(x + 8, 4); g.lineTo(x + 2, 28); g.lineTo(x - 6, 28); g.fill(); }
  _caution = new THREE.CanvasTexture(cv); _caution.colorSpace = THREE.SRGBColorSpace; _caution.wrapS = THREE.RepeatWrapping; _caution.anisotropy = 4;
  return _caution;
}

let _glow = null;
function glowTex() {
  if (_glow) return _glow;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,220,150,0.5)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(cv);
  return _glow;
}

// ---------------- shader ----------------
// One shader for everything inside: rock (a rock photo projected from three sides), plain colours (metal),
// timber (with a grain), ice. Lit by the 16 nearest torches (flickering), daylight near the portals, and a
// faint blue in the dark. Junction cut-outs remove one tunnel's walls where another tunnel runs through.
const VERT = `
attribute vec3 acol; attribute vec2 aux;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vA;
void main() {
  vec4 p = vec4(position, 1.0); vec3 n = normal;
  vec4 w = modelMatrix * p;
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vC = acol; vA = aux;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `
uniform sampler2D rockMap; uniform vec4 torch[${NT}]; uniform float time;
uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyCol; uniform vec3 camPos;
uniform vec4 cutA[${NCUT}]; uniform vec4 cutB[${NCUT}]; uniform vec4 cutC[${NCUT}]; uniform float myId;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vA;
float flick(float ph) { return 0.82 + 0.12 * sin(time * 11.0 + ph * 7.0) + 0.08 * sin(time * 23.0 + ph * 13.0); }
void main() {
  for (int k = 0; k < ${NCUT}; k++) {
    if (abs(cutC[k].z - myId) > 0.1) continue;
    if (cutC[k].w < 0.5 && vA.x > 0.2 && vA.x < 0.3) continue;      // (never the main tunnel's floor)
#ifdef ICE
    if (cutC[k].w < 0.5) continue;
#endif
    vec3 q = vW - cutA[k].xyz;
    float u = q.x * cutB[k].x + q.z * cutB[k].y;
    if (u < 0.0 || u > cutA[k].w) continue;
    float v = -q.x * cutB[k].y + q.z * cutB[k].x, w = q.y + cutB[k].z * u;
    float lo = cutC[k].w > 0.5 ? -1.2 : -0.6;
    if (w < lo || w > cutC[k].x) continue;
    float hw = cutB[k].w, H = cutC[k].x, wh = cutC[k].y;
    float hlf = w < wh ? hw : hw * sqrt(max(0.0, 1.0 - pow((w - wh) / (H - wh), 2.0)));
    if (abs(v) < hlf) discard;
  }
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 alb = vC; float type = vA.x, sky = vA.y;
  if (type < 0.5) {
    vec3 bw = abs(N); bw = pow(bw, vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
    vec3 P = vW * 0.32;
    vec3 rc = texture2D(rockMap, P.zy).rgb * bw.x + texture2D(rockMap, P.xz).rgb * bw.y + texture2D(rockMap, P.xy).rgb * bw.z;
    alb *= rc * 1.7;
  } else if (type > 1.5 && type < 2.5) {
    float gr = sin((vW.x + vW.z) * 5.0 + sin(vW.y * 3.0) * 2.0) * 0.5 + 0.5;
    alb *= 0.78 + 0.22 * gr;
  }
  vec3 V = normalize(camPos - vW);
  vec3 light = vec3(0.035, 0.042, 0.058);
  light += sky * (skyCol * (0.45 + 0.35 * N.y) + sunCol * max(dot(N, sunDir), 0.0));
  vec3 spec = vec3(0.0);
  float shin = type > 2.5 ? 60.0 : 12.0, ks = type > 2.5 ? 1.4 : (type > 0.5 && type < 1.5 ? 0.35 : 0.06);
  for (int i = 0; i < ${NT}; i++) {
    vec4 t = torch[i];
    if (t.w < 0.0) continue;
    vec3 L = t.xyz - vW; float d = length(L); L /= max(d, 1e-3);
    float a = max(0.0, 1.0 - d / 24.0); a = a * a * (1.3 + 2.5 / (1.0 + d * d * 0.3));
    vec3 tc = t.w > 999.0 ? vec3(0.32, 0.72, 1.0) * (0.95 + 0.1 * sin(time * 1.4 + t.w)) * a * 1.15 : vec3(1.0, 0.55, 0.22) * flick(t.w) * a;     // (blue: the cave's crystals)
    light += tc * (0.22 + 0.9 * max(dot(N, L), 0.0));
    spec += tc * pow(max(dot(N, normalize(L + V)), 0.0), shin) * ks;
  }
  vec3 c = alb * light + spec;
  float alpha = 1.0;
#ifdef ICE
  float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float crack = smoothstep(0.92, 1.0, abs(sin(vW.x * 1.7 + sin(vW.z * 0.9) * 2.0)) * abs(sin(vW.z * 1.3 + vW.x * 0.4)));
  c = alb * light * 0.32 + spec * 1.5 + vec3(0.1, 0.16, 0.24) * fr * (0.4 + sky) + crack * light * 0.3;
  alpha = 0.3 + 0.5 * fr + sky * 0.1;
#endif
  if (type > 3.5) c += vec3(0.02, 0.035, 0.05);
  float fd = length(vW - camPos);
  c *= 1.0 - smoothstep(55.0, 120.0, fd) * (1.0 - sky);
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
