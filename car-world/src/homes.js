// Going inside the houses. Walk up to any front door and it swings open: there's a living room, a kitchen,
// bedrooms (one has a race car for a bed), a bathroom, and in the two-storey ones stairs, a slot-car table and
// an arcade. The inside is built from the house's floor plan (houses.js) just before you get there, one house
// at a time, and taken away when you go to another. Press E (Y on a controller) at things: the TV, the fridge,
// the piano, the beds, the shower, the pets, and a radio-controlled car you can drive around the house.
import * as THREE from 'three';
import { QB, planHouse, frameOf, toWorld, toLocal, pieces, holesOf, doorLeaf, wallOf, DOOR_W, DOOR_H, WALL } from './houses.js?v=569453b';
import { surface, uNight, uSunUp } from './surfaces.js?v=569453b';
import { Kit, F, pictures, toycar, TOYC } from './furniture.js?v=569453b';
import { rng } from './kit.js?v=569453b';
import { groundHeight, EDGE } from './layout.js?v=569453b';
import { pushCircle, floorUnder } from './collide.js?v=569453b';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const PAINT = { living: ['#d9d2c3', '#c3ccc4', '#cfc0ab', '#b9c4cc', '#e2dccf'], kitchen: ['#ece6d8', '#d5dcd2', '#e6d9bf', '#dfe4e6'], kid: ['#9cc3dc', '#f0d58a', '#a9d3b4', '#c9b4dc', '#f2b8a0'], bed: ['#b6c2c9', '#cdbfb4', '#aab8a6', '#c7c3cf'], bed2: ['#e5c9c9', '#cdd8c4', '#c9d6e2'], bath: ['#d4e4e6', '#e6eceb', '#c9dcd4'], game: ['#46566b', '#5b4a63', '#3f5f5a', '#6b5547'], hall: ['#e2dccf', '#d9d2c3'] };

// ---------- light indoors: daylight comes in soft through the windows, each room has its lamp, corners are darker
const NR = 9;
const U = { uRA: { value: Array.from({ length: NR }, () => new THREE.Vector4()) }, uRY: { value: Array.from({ length: NR }, () => new THREE.Vector2()) }, uRL: { value: Array.from({ length: NR }, () => new THREE.Vector4()) }, uGlow: { value: 1 } };
const HEAD = `uniform vec4 uRA[${NR}]; uniform vec2 uRY[${NR}]; uniform vec4 uRL[${NR}]; uniform float uGlow;\n`;
const LIGHT = `{ vec3 q_ = vWp + vWn * 0.1, an = abs(vWn), lampS = vec3(0.0); float ao = 0.72;
  for (int i = 0; i < ${NR}; i++) { vec4 A = uRA[i]; vec2 Y = uRY[i];
    if (q_.x > A.x - 0.12 && q_.x < A.z + 0.12 && q_.z > A.y - 0.12 && q_.z < A.w + 0.12 && q_.y > Y.x - 0.1 && q_.y < Y.y + 0.12) {
      vec3 e = vec3(min(q_.x - A.x, A.z - q_.x), min(q_.y - Y.x, Y.y - q_.y), min(q_.z - A.y, A.w - q_.z)) + an * 3.0;
      vec3 k = mix(vec3(0.74), vec3(1.0), smoothstep(vec3(-0.05), vec3(0.9), e)); ao = k.x * k.y * k.z;
      vec3 l = uRL[i].xyz - vWp; float dd = dot(l, l), nl = dot(l, vWn) / sqrt(dd); lampS = vec3(1.0, 0.80, 0.58) * uRL[i].w * (max(nl, 0.0) * 1.7 / (1.0 + dd * 0.42) + 0.16) * mix(ao, 1.0, 0.4); break; } }
  reflectedLight.indirectDiffuse *= ao * 0.62; reflectedLight.indirectDiffuse += diffuseColor.rgb * ao * uSunUp * (0.05 + 0.30 * max(-vWn.y, 0.0)); reflectedLight.indirectSpecular *= 0.30 * ao; reflectedLight.directDiffuse += diffuseColor.rgb * lampS; reflectedLight.indirectSpecular += material.specularColor * lampS * (1.0 - material.roughness) * 0.5; }`;
export const indoor = (m, kind) => surface(m, kind, { uniforms: U, head: HEAD, light: LIGHT });

export class Homes {
  /** hooks: flash(text, s), sfx, hearts(x, y, z) */
  constructor(scene, houses, { sfx, flash, low = false, event = () => {} }) {
    this.scene = scene; this.houses = houses; this.sfx = sfx; this.flash = flash; this.low = low; this.event = event;
    this.cur = null; this.inside = false; this.k = 0; this.near = null; this.hold = null; this.rc = null; this.visited = new Set();
    this.grid = new Map(); for (const h of houses) { const k = Math.floor(h.x / 30) * 100003 + Math.floor(h.z / 30); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(h); }
    const M = (kind, o = {}) => indoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }), kind);
    const pics = pictures();
    this.mats = {
      wall: M('plain', { roughness: 0.92 }), floor: M('floorwood', { roughness: 0.4 }), tile: M('tile', { roughness: 0.3 }), carpet: M('plain', { roughness: 1 }),
      prop: M('none', { roughness: 0.6 }), soft: M('plain', { roughness: 0.95 }), wood: M('wood', { roughness: 0.45 }), gloss: M('none', { roughness: 0.16 }), metal: M('none', { roughness: 0.28, metalness: 0.9 }),
      leaf: M('none', { roughness: 0.6, side: THREE.DoubleSide }), pic: M('none', { map: pics, roughness: 0.7 }), mirror: M('none', { roughness: 0.03, metalness: 1 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }), leafDoor: M('plain', { roughness: 0.5 }),
    };
    this.tvC = document.createElement('canvas'); this.tvC.width = 320; this.tvC.height = 180; this.tvG = this.tvC.getContext('2d'); this.tvT = new THREE.CanvasTexture(this.tvC); this.tvT.colorSpace = THREE.SRGBColorSpace;
    this.tvM = new THREE.MeshBasicMaterial({ map: this.tvT, toneMapped: true }); this.chan = 0; this.tvClock = 0;
    this.drops = this._drops(); this.hearts = this._hearts(); this.lightsOn = true;
  }

  // ---------------- building one house's inside
  _build(h) {
    this._clear();
    const P = planHouse(h), f = frameOf(h), R = rng(P.look.seed + 5), H = P.w / 2, g = new THREE.Group(), q = {};
    for (const k of Object.keys(this.mats)) q[k] = new QB(256).frame(f);
    const blocks = [], acts = [], C = this.cur = { h, P, f, g, q, blocks, acts, ramp: P.stairs, open: 0, lights: [], tv: null, t: 0 };
    const IN = (o) => ({ u0: o.u0 <= -H + 0.01 ? -H + WALL : o.u0 + 0.05, u1: o.u1 >= H - 0.01 ? H - WALL : o.u1 - 0.05, v0: o.v0 <= 0.01 ? WALL : o.v0 + 0.05, v1: o.v1 >= P.d - 0.01 ? P.d - WALL : o.v1 - 0.05 });
    const S = P.stairs && { a: Math.min(P.stairs.u0, P.stairs.u1), b: Math.max(P.stairs.u0, P.stairs.u1), v0: P.stairs.v0, v1: P.stairs.v1 };
    const paint = {}; const trim = '#f3f1ea';
    P.rooms.forEach((o, i) => {
      const r = o.in = IN(o), y0 = P.floor[o.fl], y1 = P.ceil[o.fl], col = (paint[o.type] ??= PAINT[o.type][Math.floor(R() * PAINT[o.type].length)]);
      // floor and ceiling (with the stairs' hole in them)
      const fm = o.type === 'bath' ? 'tile' : o.type === 'kitchen' && h.n % 2 ? 'tile' : ['kid', 'bed', 'bed2'].includes(o.type) && h.n % 3 ? 'carpet' : 'floor';
      const fc = fm === 'tile' ? ['#e3e6e4', '#cfd6d6', '#d9d0c0'][h.n % 3] : fm === 'carpet' ? ['#b9ada0', '#a3a9ae', '#c4b69c'][h.n % 3] : ['#a9743f', '#8a5a34', '#c79a66', '#6f4a2e'][h.n % 4];
      const flat = (mat, c, y, up, hole) => { q[mat].color(c); pieces(r.u0 - (r.u0 < -H + 0.2 ? 0.15 : 0.06), r.u1 + (r.u1 > H - 0.2 ? 0.15 : 0.06), r.v0 - (r.v0 < 0.2 ? 0.15 : 0.06), r.v1 + (r.v1 > P.d - 0.2 ? 0.15 : 0.06), hole ? [{ s0: S.a, s1: S.b, y0: S.v0, y1: S.v1 + 0.2 }] : [], (a, b, va, vb) => up ? q[mat].quad([a, y, vb], [b, y, vb], [b, y, va], [a, y, va], a, vb, b, va) : q[mat].quad([a, y, va], [b, y, va], [b, y, vb], [a, y, vb], a, va, b, vb)); };
      flat(fm, fc, y0, true, S && o.type === 'hall'); flat('wall', '#f4f2ec', y1, false, S && o.fl === 0 && o.type === 'living');
      // the four walls
      const sides = {
        f: { a: r.u0, b: r.u1, ts: 1, p: (s, y, i = 0) => [s, y, r.v0 + i], ax: 'u', at: o.v0, ext: o.v0 <= 0.01 ? 'f' : null },
        b: { a: r.u0, b: r.u1, ts: -1, p: (s, y, i = 0) => [s, y, r.v1 - i], ax: 'u', at: o.v1, ext: o.v1 >= P.d - 0.01 ? 'b' : null },
        l: { a: r.v0, b: r.v1, ts: -1, p: (s, y, i = 0) => [r.u0 + i, y, s], ax: 'v', at: o.u0, ext: o.u0 <= -H + 0.01 ? 'l' : null },
        r: { a: r.v0, b: r.v1, ts: 1, p: (s, y, i = 0) => [r.u1 - i, y, s], ax: 'v', at: o.u1, ext: o.u1 >= H - 0.01 ? 'r' : null },
      };
      o.sides = sides; o.doors = [];
      for (const k in sides) {
        const W = sides[k], holes = [], quad = (mat, a, b, ya, yb, i = 0) => { const [s, e] = W.ts > 0 ? [a, b] : [b, a]; q[mat].quad(W.p(s, ya, i), W.p(e, ya, i), W.p(e, yb, i), W.p(s, yb, i), s, ya, e, yb); };
        W.quad = quad; W.holes = holes;
        if (W.ext) for (const x of holesOf(P, W.ext)) { if (x.s1 > W.a && x.s0 < W.b && x.y1 > y0 && x.y0 < y1) holes.push({ ...x, y0: x.y0 === 0 ? y0 : x.y0, win: x.y0 > 0 }); }
        else for (const w of P.walls) if (w.fl === o.fl && w.axis === W.ax && Math.abs(w.at - W.at) < 0.02) for (const D of w.doors) if (D.c > W.a && D.c < W.b) holes.push({ s0: D.c - D.w / 2, s1: D.c + D.w / 2, y0, y1: y0 + D.h });
        q.wall.color(o.type === 'game' || o.type === 'kid' ? col : col); pieces(W.a, W.b, y0, y1, holes, (a, b, ya, yb) => quad('wall', a, b, ya, yb));
        // skirting board, and the frames round doors and windows
        q.prop.color(trim); pieces(W.a, W.b, y0, y0 + 0.11, holes.filter((x) => !x.win).map((x) => ({ ...x, s0: x.s0 - 0.08, s1: x.s1 + 0.08 })), (a, b, ya, yb) => { quad('prop', a, b, ya, yb, 0.014); const [s, e] = W.ts > 0 ? [a, b] : [b, a]; q.prop.quad(W.p(s, yb, 0.014), W.p(e, yb, 0.014), W.p(e, yb, 0), W.p(s, yb, 0)); });
        for (const x of holes) {
          const T = 0.08, i = 0.02, e = x.win ? -WALL + 0.06 : W.ext ? -WALL : -0.05;
          q.prop.color(trim); quad('prop', x.s0 - T, x.s0, x.y0 - (x.win ? T : 0), x.y1 + T, i); quad('prop', x.s1, x.s1 + T, x.y0 - (x.win ? T : 0), x.y1 + T, i); quad('prop', x.s0, x.s1, x.y1, x.y1 + T, i); if (x.win) quad('prop', x.s0, x.s1, x.y0 - T, x.y0, i);
          const jamb = (s, dir) => { const A = W.p(s, x.y0, i), B = W.p(s, x.y0, e), c = W.p(s, x.y1, e), D = W.p(s, x.y1, i); ((W.ts > 0) === (dir > 0)) ? q.prop.quad(A, B, c, D) : q.prop.quad(B, A, D, c); };
          jamb(x.s0, 1); jamb(x.s1, -1);
          const [s, t] = W.ts > 0 ? [x.s0, x.s1] : [x.s1, x.s0]; q.prop.quad(W.p(s, x.y1, e), W.p(t, x.y1, e), W.p(t, x.y1, i), W.p(s, x.y1, i));
          if (x.win) {
            const j = i + 0.05; q.prop.quad(W.p(s, x.y0, j), W.p(t, x.y0, j), W.p(t, x.y0, e), W.p(s, x.y0, e)); quad('prop', x.s0, x.s1, x.y0 - 0.03, x.y0, j);
            // the bars, seen from inside
            const my = (x.y0 + x.y1) / 2; quad('prop', x.s0, x.s1, my - 0.02, my + 0.02, e + 0.012); if (x.s1 - x.s0 > 1) quad('prop', (x.s0 + x.s1) / 2 - 0.016, (x.s0 + x.s1) / 2 + 0.016, x.y0, x.y1, e + 0.013);
            if (o.type !== 'bath') { // curtains on a rail
              const cc = { living: ['#b8a07a', '#7d8f88', '#a65e4e'], kitchen: ['#f0ead8', '#d9a441'], kid: ['#d62828', '#3a86ff'], bed: ['#8d99ae', '#b08d79'], bed2: ['#cdb4db', '#a3b18a'], game: ['#33415c'], hall: ['#d8d2c4'] }[o.type], cl = cc[h.n % cc.length], bot = o.type === 'living' ? x.y0 - 0.35 : x.y0 - 0.12, top = x.y1 + 0.16;
              q.metal.color('#4a4438'); quad('metal', x.s0 - 0.32, x.s1 + 0.32, top, top + 0.025, 0.1); q.soft.color(cl);
              for (const sd of [0, 1]) { const n = 9, wd = 0.3; for (let z = 0; z < n; z++) { const a = sd ? x.s1 + 0.26 - (z + 1) / n * wd : x.s0 - 0.26 + z / n * wd, b = a + wd / n, za = 0.075 + 0.028 * Math.sin((z + (sd ? 1 : 0)) * 2.1), zb = 0.075 + 0.028 * Math.sin((z + (sd ? 0 : 1)) * 2.1); const [s2, t2, i1, i2] = W.ts > 0 ? [a, b, za, zb] : [b, a, zb, za]; q.soft.quad(W.p(s2, bot, i1), W.p(t2, bot, i2), W.p(t2, top, i2), W.p(s2, top, i1), s2, bot, t2, top); } }
            }
          } else if (!W.ext) o.doors.push({ k, s0: x.s0, s1: x.s1 });
        }
      }
      // the ceiling light
      const lu = o.type === 'hall' ? (r.u0 + r.u1) / 2 + (S ? 1.5 * P.m : 0) : (r.u0 + r.u1) / 2, lv = o.type === 'hall' ? (P.hall[0] + P.hall[1]) / 2 : (S && o.type === 'living') ? (r.v0 + S.v0) / 2 : (r.v0 + r.v1) / 2;
      const kt = new Kit(q, blocks, acts, R); kt.at(lu, lv, 0, y1);
      if (o.type === 'kitchen') kt.cyl('metal', '#2b2b2b', 0, -0.62, 0, 0.006, 0.006, 0.62, 6).cyl('metal', '#2b2b2b', 0, -0.8, 0, 0.17, 0.05, 0.18, 24).cyl('glow', '#ffe2b0', 0, -0.805, 0, 0.13, 0.13, 0.01, 20);
      else kt.cyl('metal', '#c9a24b', 0, -0.03, 0, 0.2, 0.2, 0.03, 28).cyl('glow', '#ffe9c4', 0, -0.1, 0, 0.12, 0.18, 0.07, 28);
      const [wx, wz] = toWorld(f, lu, lv); C.lights.push({ x: wx, y: f.oy + y1 - (o.type === 'kitchen' ? 0.85 : 0.25), z: wz, k: o.type === 'game' ? 0.7 : 1 });
      const [ax, az] = toWorld(f, r.u0, r.v0), [bx, bz] = toWorld(f, r.u1, r.v1);
      U.uRA.value[i].set(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)); U.uRY.value[i].set(f.oy + y0, f.oy + (S && o.type === 'living' ? 3.0 : y1));
    });
    for (let i = P.rooms.length; i < NR; i++) { U.uRA.value[i].set(1e6, 1e6, 1e6, 1e6); U.uRL.value[i].set(0, 0, 0, 0); }
    // ---- solid walls: outside ones (gap at the front door) and the ones between rooms
    const seg = (a, b, c, d, y0, y1) => blocks.push({ a, b, c, d, y0, y1, wall: true });
    seg(-H, 0, -DOOR_W / 2, WALL, 0, h.h); seg(DOOR_W / 2, 0, H, WALL, 0, h.h); seg(-H, P.d - WALL, H, P.d, 0, h.h); seg(-H, 0, -H + WALL, P.d, 0, h.h); seg(H - WALL, 0, H, P.d, 0, h.h); if (P.two) seg(-DOOR_W / 2, 0, DOOR_W / 2, WALL, DOOR_H, h.h);
    for (const w of P.walls) pieces(w.a, w.b, 0, 1, w.doors.map((D) => ({ s0: D.c - D.w / 2, s1: D.c + D.w / 2, y0: 0, y1: 1 })), (a, b) => { const y0 = P.floor[w.fl], y1 = w.fl ? h.h : P.two ? 3.0 : P.ceil[0]; w.axis === 'u' ? seg(a, w.at - 0.05, b, w.at + 0.05, y0, y1) : seg(w.at - 0.05, a, w.at + 0.05, b, y0, y1); });
    // thresholds under the doorways
    q.wood.color('#7a5230'); for (const w of P.walls) for (const D of w.doors) { const y = P.floor[w.fl] + 0.004; w.axis === 'u' ? q.wood.quad([D.c - D.w / 2, y, w.at + 0.06], [D.c + D.w / 2, y, w.at + 0.06], [D.c + D.w / 2, y, w.at - 0.06], [D.c - D.w / 2, y, w.at - 0.06], 0, 0, 1, 0.1) : q.wood.quad([w.at - 0.06, y, D.c + D.w / 2], [w.at + 0.06, y, D.c + D.w / 2], [w.at + 0.06, y, D.c - D.w / 2], [w.at - 0.06, y, D.c - D.w / 2], 0, 0, 0.1, 1); }
    q.wood.quad([-DOOR_W / 2, 0.035, WALL + 0.05], [DOOR_W / 2, 0.035, WALL + 0.05], [DOOR_W / 2, 0.035, -0.02], [-DOOR_W / 2, 0.035, -0.02], 0, 0, 1, 0.2);
    if (S) this._stairs(C, S, trim);
    this._furnish(C, R);
    for (const k in q) if (q[k].nv) { const m = q[k].mesh(this.mats[k], k !== 'glow' && k !== 'pic'); g.add(m); }
    // the front door's leaf (the house's own one is hidden while this is here)
    const dq = new QB(256); doorLeaf(dq, P.look, 0, 0, 0.05); C.door = dq.mesh(this.mats.leafDoor); const [dx, dz] = toWorld(f, -DOOR_W / 2, 0.05); C.door.position.set(dx, f.oy, dz); C.yaw = Math.atan2(-f.uz, f.ux); C.door.rotation.y = C.yaw; g.add(C.door);
    this._leaf(h, false);
    this.scene.add(g); g.userData.home = true; this._lights();
  }

  /** Hide / show the merged house's own door. */
  _leaf(h, on) {
    const m = h.mesh.t, A = m.geometry.attributes.position, [a, b] = h.door; if (h.hurt >= 2) { if (on && h.leaf && h.saved && h.saved.t) { h.saved.t.set(h.leaf, (a - h.t[0]) * 3); h.leaf = null; } return; }      // (wrecked: give the builders the door back)
    if (!on) { h.leaf = A.array.slice(a * 3, b * 3); for (let i = a; i < b; i++) A.array[i * 3 + 1] = -5; } else if (h.leaf) { A.array.set(h.leaf, a * 3); h.leaf = null; }
    A.clearUpdateRanges(); A.addUpdateRange(a * 3, (b - a) * 3); A.needsUpdate = true;
  }

  _stairs(C, S, trim) {
    const { P, q, blocks } = C, n = 15, run = S.b - S.a, m = P.m, y0 = P.floor[0], rise = P.floor[1] - y0, at = (t) => P.stairs.u0 + (P.stairs.u1 - P.stairs.u0) * t;
    for (let i = 0; i < n; i++) {
      const a = at(i / n), b = at((i + 1) / n), lo = Math.min(a, b), hi = Math.max(a, b), y = y0 + rise * (i + 1) / n, ex = 0.025;
      q.wood.color('#8a5a34').box(m > 0 ? lo : lo - ex, y - 0.035, S.v0 - 0.02, m > 0 ? hi + ex : hi, y, S.v1 - 0.05, 'b');
      q.prop.color(trim).box(lo, y - rise / n, S.v0, hi, y - 0.035, S.v1 - 0.05, 'tb');
      q.wall.color('#e2dccf').box(lo, y0, S.v0, hi, y - rise / n, S.v1 - 0.05, 'tbklr');
      // banister
      const c = (a + b) / 2; q.prop.color(trim).box(c - 0.015, y, S.v0 + 0.02, c + 0.015, y + 0.86, S.v0 + 0.05, 'tb');
    }
    const rail = (u0, ya, u1, yb, v) => { const w = 0.03, A = [[u0, ya, v - w], [u0, ya, v + w], [u0, ya + 0.05, v + w], [u0, ya + 0.05, v - w]], B = [[u1, yb, v - w], [u1, yb, v + w], [u1, yb + 0.05, v + w], [u1, yb + 0.05, v - w]], fl = u1 > u0; q.wood.color('#6b4226'); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fl ? q.wood.quad(A[j], B[j], B[i], A[i], 0, 0, 1, 0.06) : q.wood.quad(A[i], B[i], B[j], A[j], 0, 0, 1, 0.06); } };
    rail(at(0), y0 + 0.95, at(1), y0 + rise + 0.95, S.v0 + 0.035);
    // upstairs: a railing round the hole; the hole's edges
    const y1 = P.floor[1]; q.prop.color(trim);
    for (let u = S.a + 0.1; u < S.b; u += 0.14) q.prop.box(u - 0.013, y1, S.v0 - 0.06, u + 0.013, y1 + 0.92, S.v0 - 0.034, 'tb');
    q.wood.color('#6b4226').box(S.a, y1 + 0.92, S.v0 - 0.08, S.b, y1 + 0.98, S.v0 - 0.015, '');
    const ue = P.stairs.u0; q.prop.color(trim); for (let v = S.v0; v < S.v1 - 0.05; v += 0.14) q.prop.box(ue - 0.013 + 0.03 * m, y1, v, ue + 0.013 + 0.03 * m, y1 + 0.92, v + 0.026, 'tb'); q.wood.color('#6b4226').box(ue + 0.03 * m - 0.03, y1 + 0.92, S.v0 - 0.08, ue + 0.03 * m + 0.03, y1 + 0.98, S.v1 - 0.05, '');
    const yc = P.ceil[0]; q.prop.quad([S.b, yc, S.v0], [S.a, yc, S.v0], [S.a, y1, S.v0], [S.b, y1, S.v0]); q.prop.quad([S.a, yc, S.v0], [S.b, yc, S.v0], [S.b, y1, S.v0], [S.a, y1, S.v0]);
    q.prop.quad([S.a, yc, S.v1], [S.a, yc, S.v0], [S.a, y1, S.v0], [S.a, y1, S.v1]); q.prop.quad([S.a, yc, S.v0], [S.a, yc, S.v1], [S.a, y1, S.v1], [S.a, y1, S.v0]); q.prop.quad([S.b, yc, S.v0], [S.b, yc, S.v1], [S.b, y1, S.v1], [S.b, y1, S.v0]); q.prop.quad([S.b, yc, S.v1], [S.b, yc, S.v0], [S.b, y1, S.v0], [S.b, y1, S.v1]);
    q.wall.color('#e2dccf').quad([S.b, yc, S.v1 - 0.05], [S.a, yc, S.v1 - 0.05], [S.a, y1, S.v1 - 0.05], [S.b, y1, S.v1 - 0.05]);
    const w = (a, b, y, yy, v) => blocks.push({ a: Math.min(a, b), c: Math.max(a, b), b: v - 0.04, d: v + 0.04, y0: y, y1: yy, wall: true });
    w(at(0.1), at(1), 0, 2.95, S.v0); w(S.a, S.b, y1, y1 + 1.0, S.v0 - 0.04); blocks.push({ a: ue - 0.05 + 0.03 * m, c: ue + 0.05 + 0.03 * m, b: S.v0 - 0.08, d: S.v1, y0: y1, y1: y1 + 1.0, wall: true });
    // closed in behind the bottom step's far end
    blocks.push({ a: Math.min(at(1), at(0.97)), c: Math.max(at(1), at(0.97)), b: S.v0, d: S.v1, y0: 0, y1: 2.3, wall: true });
  }

  // ---------------- furniture
  _furnish(C, R) {
    const { P, q, blocks, acts } = C, k = new Kit(q, blocks, acts, R), h = this, two = P.two;
    const S = C.ramp && { a: Math.min(P.stairs.u0, P.stairs.u1), c: Math.max(P.stairs.u0, P.stairs.u1), b: P.stairs.v0, d: P.stairs.v1 };
    const keep = [];        // places to leave clear: in front of doors, the foot of the stairs
    for (const o of P.rooms) for (const D of o.doors) { const r = o.in, w = 0.95; const z = D.k === 'f' ? [D.s0, r.v0, D.s1, r.v0 + w] : D.k === 'b' ? [D.s0, r.v1 - w, D.s1, r.v1] : D.k === 'l' ? [r.u0, D.s0, r.u0 + w, D.s1] : [r.u1 - w, D.s0, r.u1, D.s1]; keep.push({ a: z[0], b: z[1], c: z[2], d: z[3], fl: o.fl }); }
    keep.push({ a: -0.75, b: 0, c: 0.75, d: 1.5, fl: 0 });
    if (S) { keep.push({ a: S.a, b: S.b, c: S.c, d: S.d, fl: 0 }); const m = P.m; keep.push({ a: Math.min(0, 1.1 * m), c: Math.max(0, 1.1 * m), b: S.b - 0.4, d: S.d, fl: 0 }); }
    const mid = blocks.length;
    const fits = (fl, a, b, c, d, pad = 0.03) => { const y = P.floor[fl]; for (const z of keep) if (z.fl === fl && a < z.c - 0.01 && c > z.a + 0.01 && b < z.d - 0.01 && d > z.b + 0.01) return false; for (let i = mid; i < blocks.length; i++) { const z = blocks[i]; if (Math.abs(z.y0 - y) < 1.5 && a - pad < z.c && c + pad > z.a && b - pad < z.d && d + pad > z.b) return false; } return true; };
    /** Put a piece against one of the room's walls, as near to `pref` (0..1 along it) as it fits. */
    const place = (o, name, walls, pref = 0.5, opt = {}, w = F[name].w, d = F[name].d) => {
      const r = o.in, p = F[name];
      for (const kk of walls) {
        const W = o.sides[kk], L = W.b - W.a; if (L < w) continue; let best = null;
        for (let s = W.a + w / 2 + 0.02; s <= W.b - w / 2 - 0.02; s += 0.08) {
          const sc = Math.abs((s - W.a) / L - pref); if (best && sc >= best.sc) continue;
          if (p.tall && W.holes.some((x) => x.win && x.s1 > s - w / 2 + 0.05 && x.s0 < s + w / 2 - 0.05)) continue;
          const z = kk === 'f' ? [s - w / 2, r.v0, s + w / 2, r.v0 + d] : kk === 'b' ? [s - w / 2, r.v1 - d, s + w / 2, r.v1] : kk === 'l' ? [r.u0, s - w / 2, r.u0 + d, s + w / 2] : [r.u1 - d, s - w / 2, r.u1, s + w / 2];
          if (!fits(o.fl, ...z)) continue; best = { sc, s, kk };
        }
        if (best) { const g = name === 'bed' ? 0.12 : 0.01, s = best.s, y = P.floor[o.fl]; kk === 'f' ? k.at(s, r.v0 + g, 0, y) : kk === 'b' ? k.at(s, r.v1 - g, PI, y) : kk === 'l' ? k.at(r.u0 + g, s, PI / 2, y) : k.at(r.u1 - g, s, -PI / 2, y); const oo = { ...opt, room: o, wall: kk, s, rot: k.rot }; p.make(k, oo, h, w); return oo; }
      }
      return null;
    };
    const free = (o, name, u, v, rot, w = F[name].w, d = F[name].d) => { const t = Math.abs(Math.sin(rot)) > 0.5, a = t ? d : w, b = t ? w : d; if (!fits(o.fl, u - a / 2, v - b / 2, u + a / 2, v + b / 2, 0.02)) return false; k.at(u - Math.sin(rot) * d / 2, v - Math.cos(rot) * d / 2, rot, P.floor[o.fl]); const oo = { rot }; F[name].make(k, oo, h, w); return oo; };
    const rug = (o, name, u, v, w, d, ry = 0) => { k.at(u, v, 0, P.floor[o.fl]); k.pic(name, 0, 0.012, 0, w, d, true, ry); };
    /** Pictures where there's bare wall. */
    const hang = (o, name, walls, w, hh, y = 1.55, pref = 0.5) => { for (const kk of walls) { const W = o.sides[kk]; let best = null; for (let s = W.a + w / 2 + 0.1; s < W.b - w / 2 - 0.1; s += 0.1) { if (W.holes.some((x) => x.s1 > s - w / 2 - 0.35 && x.s0 < s + w / 2 + 0.35)) continue; const r = o.in, z = kk === 'f' ? [s, r.v0 + 0.15] : kk === 'b' ? [s, r.v1 - 0.15] : kk === 'l' ? [r.u0 + 0.15, s] : [r.u1 - 0.15, s]; let bad = (W.used || []).some(([a, b]) => s + w / 2 > a - 0.1 && s - w / 2 < b + 0.1); if (S && o.type === 'living' && z[1] > S.b - 0.1) bad = true; for (let i = mid; i < blocks.length && !bad; i++) { const B = blocks[i]; if (B.y1 > P.floor[o.fl] + y - hh / 2 && B.y0 < P.floor[o.fl] + y && z[0] > B.a - w / 2 && z[0] < B.c + w / 2 && z[1] > B.b - w / 2 && z[1] < B.d + w / 2) bad = true; } if (bad) continue; const sc = Math.abs((s - W.a) / (W.b - W.a) - pref); if (!best || sc < best.sc) best = { sc, s, z }; } if (best) { (W.used ||= []).push([best.s - w / 2, best.s + w / 2]); const r = o.in, s = best.s, Y = P.floor[o.fl]; kk === 'f' ? k.at(s, r.v0, 0, Y) : kk === 'b' ? k.at(s, r.v1, PI, Y) : kk === 'l' ? k.at(r.u0, s, PI / 2, Y) : k.at(r.u1, s, -PI / 2, Y); if (name !== 'clock') k.rb('wood', ['#2b2320', '#c29a6b', '#f3f1ea'][Math.floor(R() * 3)], 0, y - hh / 2 - 0.03, 0.014, w + 0.06, hh + 0.06, 0.025, 0.004); k.pic(name, 0, y, 0.03, w, hh); return true; } } return false; };
    const side = (s) => (P.m > 0 ? s : s === 'l' ? 'r' : 'l');       // (floor plans come mirrored)

    for (const o of P.rooms) {
      const r = o.in, cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, L = side('l'), Rr = side('r');
      if (o.type === 'living') {
        const vEnd = S ? S.b : r.v1, tv = place(o, 'tv', [L, 'b', 'f'], S ? 0.4 : 0.5) || place(o, 'tv', ['b', L]);
        if (tv) {   // the sofa looks at the TV
          const dir = tv.rot, D = 3.1, [tu, tv_] = [tv.wall === 'l' ? r.u0 : tv.wall === 'r' ? r.u1 : tv.s, tv.wall === 'f' ? r.v0 : tv.wall === 'b' ? r.v1 : tv.s];
          let sofa = null; for (const dd of [D, 2.8, 2.55, 3.4, 2.35]) for (const sh of [0, 0.3, -0.3, 0.6, -0.6]) { if (sofa) break; const u = tu + Math.sin(dir) * dd + Math.cos(dir) * sh, v = tv_ + Math.cos(dir) * dd - Math.sin(dir) * sh; if (u > r.u0 + 0.5 && u < r.u1 - 0.5 && v > r.v0 + 0.5 && v < vEnd - 0.5) sofa = free(o, 'sofa', u, v, dir + PI); }
          if (!sofa) sofa = place(o, 'sofa', ['f', 'b', Rr, L]);
          const u = tu + Math.sin(dir) * 1.62, v = tv_ + Math.cos(dir) * 1.62; rug(o, R() < 0.5 ? 'rugA' : 'rugB', u, v, Math.abs(Math.sin(dir)) > 0.5 ? 1.9 : 2.6, Math.abs(Math.sin(dir)) > 0.5 ? 2.6 : 1.9); free(o, 'coffee', u, v, dir);
        } else place(o, 'sofa', ['b', 'f', L, Rr]);
        if (R() < 0.5) place(o, 'piano', ['b', 'f', L, Rr], 0.2); place(o, 'shelf', ['b', L, 'f', Rr], 0.85); place(o, 'floorlamp', [L, 'f', 'b'], 0.02); place(o, 'plant', ['f', L, 'b'], 0.98);
        hang(o, 'hills', ['b', 'f', L, Rr], 0.95, 0.68); hang(o, 'shapes', [Rr, 'f', 'b', L], 0.7, 0.52);
        o.pet = true;
      } else if (o.type === 'kitchen') {
        const W = o.sides[Rr], Lw = W.b - W.a; place(o, 'fridge', ['b', Rr, 'f'], P.m > 0 ? 0.98 : 0.02); place(o, 'fridge2', []);
        let c = null; for (let w = Math.min(4.2, Lw - 0.1); w >= 1.8 && !c; w -= 0.3) c = place(o, 'counter', [Rr], 0.0, {}, w) || place(o, 'counter', ['f'], 0.5, {}, w);
        if (c) { const w = 0.5, Wc = o.sides[c.wall], len = c.w0 || 0; for (let s = Wc.a + 0.35; s < Wc.b - 0.3; s += w) { if (Wc.holes.some((x) => x.s1 > s - w / 2 - 0.1 && x.s0 < s + w / 2 + 0.1)) continue; const z = c.wall === 'l' ? [r.u0, s - w / 2, r.u0 + 0.3, s + w / 2] : c.wall === 'r' ? [r.u1 - 0.3, s - w / 2, r.u1, s + w / 2] : [s - w / 2, r.v0, s + w / 2, r.v0 + 0.3]; const hit = blocks.slice(mid).filter((B) => z[0] < B.c && z[2] > B.a && z[1] < B.d && z[3] > B.b); if (!hit.length || hit.some((B) => B.y1 > 1.4)) continue; c.wall === 'l' ? k.at(r.u0 + 0.01, s, PI / 2, P.floor[0]) : c.wall === 'r' ? k.at(r.u1 - 0.01, s, -PI / 2, P.floor[0]) : k.at(s, r.v0 + 0.01, 0, P.floor[0]); F.upper.make(k, {}, h, w, c.cab || '#f0ede6'); } }
        for (const [a, b] of [[0, 0], [-0.3, 0], [-0.5, -0.3], [-0.3, 0.4], [0, 0.6], [-0.6, 0.5], [0, -0.6]]) { if (free(o, 'table', cu + a * P.m, cv + b, PI / 2, 1.5, 1.95) || free(o, 'table', cu + a * P.m, cv + b, 0, 1.3, 1.5)) break; }
        hang(o, 'clock', ['b', L, 'f'], 0.32, 0.32, 1.95);
      } else if (o.type === 'kid') {
        const b = place(o, 'carbed', ['b', L, Rr, 'f'], P.m > 0 ? 0.05 : 0.95); place(o, 'toyshelf', [L, Rr, 'b', 'f'], 0.4); place(o, 'desk', ['b', L, Rr, 'f'], P.m > 0 ? 0.95 : 0.05); place(o, 'closet', ['f', L, Rr, 'b'], P.m > 0 ? 0.05 : 0.95); place(o, 'beanbag', [Rr, 'f', L], 0.5);
        rug(o, 'rug', cu, cv - 0.1, 2.0, 1.5); k.at(cu, cv - 0.1, 0, P.floor[o.fl] + 0.014); for (let i = 0; i < 6; i++) { const a = R() * 6.28; toycar(k, (R() - 0.5) * 1.7, 0, (R() - 0.5) * 1.2, a, TOYC[Math.floor(R() * TOYC.length)], 1.1); }
        hang(o, 'car1', [L, Rr, 'f', 'b'], 0.9, 0.68, 1.6); hang(o, 'car2', [Rr, 'f', 'b', L], 0.9, 0.68, 1.6); hang(o, 'kidart', ['f', 'b', L, Rr], 0.42, 0.32, 1.4);
        // building blocks on the floor
        for (let i = 0; i < 9; i++) k.at(r.u0 + 0.5 + R() * (r.u1 - r.u0 - 1), r.v0 + 0.5 + R() * (r.v1 - r.v0 - 1), R() * 6, P.floor[o.fl]).rb('prop', TOYC[i % TOYC.length], 0, 0, 0, 0.055, 0.055, 0.055, 0.005);
        C.rcSpot = [cu, P.floor[o.fl], cv + 0.95 < r.v1 - 0.3 ? cv + 0.9 : cv - 0.95];
        // stars on the ceiling that glow at night
        C.stars = []; for (let i = 0; i < 26; i++) C.stars.push([r.u0 + 0.2 + R() * (r.u1 - r.u0 - 0.4), P.ceil[o.fl] - 0.006, r.v0 + 0.2 + R() * (r.v1 - r.v0 - 0.4), 0.025 + R() * 0.03]);
      } else if (o.type === 'bed' || o.type === 'bed2') {
        const b = place(o, 'bed', ['b', L, Rr, 'f']); if (b) for (const sgn of [-1, 1]) place(o, 'night', [b.wall], clamp((b.s + sgn * 1.12 - o.sides[b.wall].a) / (o.sides[b.wall].b - o.sides[b.wall].a), 0, 1)); place(o, 'dresser', ['f', Rr, L, 'b'], 0.6); place(o, 'closet', [L, Rr, 'f', 'b'], 0.1); if (o.type === 'bed2') place(o, 'desk', ['f', Rr, L], 0.3); place(o, 'plant', ['f', 'b', L, Rr], 0.95);
        rug(o, 'rugB', cu, cv - 0.2, 1.8, 1.3); hang(o, 'shapes', ['b', L, Rr, 'f'], 0.8, 0.6, 1.75); hang(o, 'hills', [Rr, L, 'f'], 0.7, 0.5);
      } else if (o.type === 'bath') {
        place(o, 'tub', ['b', Rr, 'f', L], 0.95) || place(o, 'tub', [Rr, L], 0.95); place(o, 'vanity', [L, Rr, 'f', 'b'], 0.5); place(o, 'toilet', [Rr, L, 'f', 'b'], 0.35);
        k.at(cu, cv, 0, P.floor[o.fl]).rb('soft', '#3a86a8', 0, 0.002, 0, 0.75, 0.022, 0.5, 0.01);
      } else if (o.type === 'game') {
        const t = place(o, 'tv', ['b', L], 0.25); if (t) { const c = Math.cos(t.rot), s = Math.sin(t.rot), u = t.wall === 'b' ? t.s : t.wall === 'l' ? r.u0 : r.u1, v = t.wall === 'b' ? r.v1 : t.s; for (const x of [-0.6, 0.6]) free(o, 'beanbag', u + s * 1.75 + c * x, v + c * 1.75 - s * x, t.rot + PI); }
        place(o, 'arcade', ['f', L, Rr, 'b'], 0.1); for (const [a, b] of [[1.4, 0], [1.6, 0.2], [1.2, -0.2], [0.8, 0], [1.9, 0], [0.4, 0]]) if (free(o, 'slots', cu + a * P.m, cv + b, 0)) break; place(o, 'shelf', [Rr, 'b', 'f'], 0.8); hang(o, 'car1', ['f', L, Rr], 1.2, 0.9); hang(o, 'car2', [Rr, 'b', 'f', L], 1.2, 0.9);
        rug(o, 'rugA', cu - 1.3 * P.m, cv + 0.3, 2.4, 1.8);
      } else if (o.type === 'hall') hang(o, 'hills', ['f', 'b'], 0.6, 0.45, 1.6, 0.75);
      // the light switch, just inside the door
    }
    if (C.stars) { q.glow.color('#d8ffb0', 0.8); C.starQ = new QB(128).frame(C.f); C.starQ.color('#caffa0'); for (const [u, y, v, s] of C.stars) { C.starQ.quad([u - s, y, v - s], [u + s, y, v - s], [u + s, y, v + s], [u - s, y, v + s]); } C.starM = new THREE.Mesh(C.starQ.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 })); C.g.add(C.starM); }
    acts.push({ u: 0.95 * (R() < 2 ? -P.m : 1), v: 0.5, y: P.floor[0], r: 0.7, label: 'Light switch', fn: (H) => H.lightSwitch() });
    if (C.rcSpot) this._rcCar(C);
    if (P.pet) this._pet(C, P.pet, R);
  }

  // ---- moving things the furniture asks for
  screen(p, rot, w, h) { const C = this.cur, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.tvM), [x, z] = toWorld(C.f, p[0], p[2]); m.position.set(x, C.f.oy + p[1], z); m.rotation.y = rot + Math.atan2(-C.f.uz, C.f.ux); C.g.add(m); (C.tvs ||= []).push(m); }
  fridge(p, rot, c) { const C = this.cur, g = new THREE.Group(), b = new QB(128); b.color(c).box(0, 0, -0.03, 0.8, 1.27, 0.03, ''); b.color('#9a9da0').box(0.7, 0.25, 0.03, 0.725, 0.85, 0.06, ''); b.color('#e63946').box(0.25, 0.75, 0.031, 0.31, 0.81, 0.036); b.color('#ffd166').box(0.4, 0.9, 0.031, 0.47, 0.95, 0.036); b.color('#3a86ff').box(0.18, 0.95, 0.031, 0.25, 1.0, 0.036); b.color('#fffdf5').box(0.24, 0.5, 0.031, 0.44, 0.74, 0.034); const m = b.mesh(this.mats.gloss); g.add(m); const [x, z] = toWorld(C.f, p[0], p[2]); g.position.set(x, C.f.oy + p[1], z); C.fr = { g, base: rot + Math.atan2(-C.f.uz, C.f.ux), k: 0, open: false }; g.rotation.y = C.fr.base; C.g.add(g); }
  _car(c, s) { const q = {}; for (const k of ['gloss', 'prop', 'metal']) q[k] = new QB(256); const k = new Kit(q, [], [], () => 0.5); k.at(0, 0, 0, 0); toycar(k, 0, 0, 0, 0, c, s); const g = new THREE.Group(); for (const n in q) if (q[n].nv) g.add(q[n].mesh(this.mats[n])); return g; }
  slotcars(p, rot) { const C = this.cur, [x, z] = toWorld(C.f, p[0], p[2]), g = new THREE.Group(); g.position.set(x, C.f.oy + p[1], z); g.rotation.y = rot + Math.atan2(-C.f.uz, C.f.ux); C.g.add(g); C.slot = { g, race: 0, cars: [['#e63946', 1.0], ['#3a86ff', 0.86]].map(([c, r]) => { const m = this._car(c, 0.95); g.add(m); return { m, r, a: PI / 2, v: 1.4, laps: 0 }; }) }; }
  _rcCar(C) {
    const q = {}; for (const k of ['gloss', 'prop', 'metal', 'glow']) q[k] = new QB(256); const k = new Kit(q, [], [], () => 0.5); k.at(0, 0, 0, 0); const c = TOYC[C.h.n % 6];
    k.rb('gloss', c, 0, 0.05, 0, 0.17, 0.05, 0.34, 0.02).rb('gloss', c, 0, 0.085, 0.09, 0.15, 0.02, 0.14, 0.009).rb('gloss', '#14202b', 0, 0.095, -0.03, 0.13, 0.055, 0.15, 0.02).rb('gloss', c, 0, 0.145, -0.04, 0.11, 0.012, 0.1, 0.005).rb('gloss', '#f7f7f7', 0, 0.101, 0.09, 0.04, 0.006, 0.15, 0.002).rb('gloss', c, 0, 0.15, -0.16, 0.18, 0.012, 0.05, 0.005).rb('prop', '#222', -0.06, 0.09, -0.16, 0.01, 0.06, 0.03, 0.002).rb('prop', '#222', 0.06, 0.09, -0.16, 0.01, 0.06, 0.03, 0.002).rb('prop', '#1c1d20', 0, 0.045, 0.17, 0.18, 0.03, 0.03, 0.01).cyl('metal', '#c8c8c8', 0.05, 0.14, -0.1, 0.002, 0.002, 0.2, 5);
    for (const s of [-1, 1]) k.cyl('glow', '#fff6d8', s * 0.055, 0.06, 0.168, 0.016, 0.016, 0.01, 12, [PI / 2, 0, 0]);
    const g = new THREE.Group(); for (const n in q) if (q[n].nv) g.add(q[n].mesh(this.mats[n])); const wheels = [];
    for (const s of [-1, 1]) for (const z of [-0.105, 0.11]) { const wq = { prop: new QB(256), metal: new QB(256) }, wk = new Kit(wq, [], [], () => 0.5); wk.at(0, 0, 0, 0); wk.cyl('prop', '#161616', 0, -0.027, 0, 0.05, 0.05, 0.054, 20, [0, 0, PI / 2]).cyl('metal', '#dcdcdc', 0, -0.029, 0, 0.028, 0.028, 0.058, 6, [0, 0, PI / 2]); const w = new THREE.Group(), sp = new THREE.Group(); w.add(sp); sp.add(wq.prop.mesh(this.mats.prop), wq.metal.mesh(this.mats.metal)); w.position.set(s * 0.095, 0.05, z); g.add(w); wheels.push({ w, sp, front: z > 0 }); }
    const [x, z] = toWorld(C.f, C.rcSpot[0], C.rcSpot[2]); C.car = { g, wheels, pos: new THREE.Vector3(x, C.f.oy + C.rcSpot[1], z), hd: Math.atan2(C.f.ux, C.f.uz), v: 0, spin: 0, steer: 0 }; C.g.add(g); this._carSync();
  }
  _carSync() { const c = this.cur.car; c.g.position.copy(c.pos); c.g.rotation.y = c.hd; for (const w of c.wheels) { w.sp.rotation.x = c.spin; if (w.front) w.w.rotation.y = c.steer * 0.45; } }

  _pet(C, kind, R) {
    const q = { soft: new QB(512), gloss: new QB(128) }, dog = kind === 'dog', col = (dog ? ['#c68b4f', '#4a3426', '#efe6d6', '#8a5a34'] : ['#3b3b3f', '#d9822b', '#e8e2d6', '#8d8d92'])[Math.floor(R() * 4)], s = dog ? 1 : 0.62, dk = new THREE.Color(col).multiplyScalar(0.6);
    const k = new Kit(q, [], [], R); k.at(0, 0, 0, 0); const B = (c, x, y, z, r, a = 1, b = 1, d = 1) => k.ball('soft', c, x * s, y * s, z * s, r * s, a, b, d);
    B(col, 0, 0.4, 0.02, 0.15, 0.95, 0.95, 1.9); B('#f3ede0', 0, 0.36, 0.16, 0.115, 0.9, 0.95, 1.1); B(col, 0, 0.5, 0.24, 0.1, 0.9, 1.35, 1);
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.add(q.soft.mesh(this.mats.soft));
    const part = (f, x, y, z) => { const qq = { soft: new QB(256), gloss: new QB(256) }, kk = new Kit(qq, [], [], R); kk.at(0, 0, 0, 0); f((mat, c, a, b, d, r, sx = 1, sy = 1, sz = 1) => kk.ball(mat, c, a * s, b * s, d * s, r * s, sx, sy, sz)); const p = new THREE.Group(); for (const n in qq) if (qq[n].nv) p.add(qq[n].mesh(this.mats[n])); p.position.set(x * s, y * s, z * s); body.add(p); return p; };
    const head = part((b) => { b('soft', col, 0, 0.05, 0.05, 0.115, 1, 0.95, 1.05); b('soft', dog ? '#f3ede0' : col, 0, 0.0, dog ? 0.17 : 0.14, dog ? 0.062 : 0.05, 0.9, 0.75, dog ? 1.4 : 0.9); b('gloss', dog ? '#15110f' : '#d98a8a', 0, 0.03, dog ? 0.255 : 0.19, dog ? 0.022 : 0.012); for (const e of [-1, 1]) { b('gloss', '#15110f', e * 0.045, 0.075, 0.145, dog ? 0.016 : 0.02); if (dog) b('soft', '#' + dk.getHexString(), e * 0.105, 0.06, 0.02, 0.06, 0.45, 1.35, 0.8); else b('soft', col, e * 0.06, 0.155, 0.03, 0.04, 0.7, 1.4, 0.4); } }, 0, 0.62, 0.3);
    const tail = part((b) => { for (let i = 0; i < 6; i++) b('soft', col, 0, i * (dog ? 0.035 : 0.06), -i * (dog ? 0.04 : 0.02), 0.032 - i * 0.002); }, 0, 0.45, -0.26);
    const legs = [[-0.08, 0.2], [0.08, 0.2], [-0.08, -0.18], [0.08, -0.18]].map(([x, z]) => part((b) => { b('soft', col, 0, -0.1, 0, 0.045, 1, 2.6, 1); b('soft', '#f3ede0', 0, -0.255, 0.015, 0.045, 1, 0.75, 1.3); }, x, 0.29, z));
    const room = P_room(C, 'living'), [x, z] = toWorld(C.f, (room.in.u0 + room.in.u1) / 2, 1.2); g.position.set(x, C.f.oy + 0.03, z); C.g.add(g);
    C.pet = { kind, g, body, head, tail, legs, u: (room.in.u0 + room.in.u1) / 2, v: 1.9, hd: 0, tu: 0, tv: 1.9, wait: 2, ph: 0, v_: 0, happy: 0, room };
    C.pet.act = { r: 1.1, y: 0.03, label: dog ? 'Pet the dog' : 'Pet the cat', fn: (H) => { C.pet.happy = 2.5; H._heart(); dog ? H.bark() : H.meow(); H.event('pet'); } }; C.acts.push(C.pet.act);
  }

  _clear() { const C = this.cur; if (!C) return; if (this.rc) { this.rc = null; this.sfx.rcMotor?.(-1); } this._leaf(C.h, true); this.scene.remove(C.g); C.g.traverse((o) => { if (o.isMesh && !o.geometry.userData.keep) o.geometry.dispose(); }); this.cur = null; this.water_ = null; this.hold = null; }
  _lights() { const C = this.cur; if (!C) return; C.lights.forEach((l, i) => U.uRL.value[i].set(l.x, l.y, l.z, this.lightsOn ? l.k * (0.42 + 0.62 * Math.max(uNight.value, 1 - uSunUp.value)) : 0)); this.mats.glow.color.setScalar(this.lightsOn ? 1.5 : 0.35); }

  // ---------------- what you bump into (x, z in the world; pos.y your feet)
  push(pos, r, tall = 1.6) {
    const C = this.cur, [u0, v0] = toLocal(C.f, pos.x, pos.z), y = pos.y - C.f.oy; let u = u0, v = v0;
    for (let it = 0; it < 2; it++) for (const b of C.blocks) {
      if (b.y1 <= y + 0.3 || b.y0 >= y + tall) continue;
      const qu = clamp(u, b.a, b.c), qv = clamp(v, b.b, b.d), du = u - qu, dv = v - qv, d = Math.hypot(du, dv);
      if (d >= r) continue;
      if (d > 1e-4) { u += du / d * (r - d); v += dv / d * (r - d); }
      else { const e = [u - b.a, b.c - u, v - b.b, b.d - v], m = Math.min(...e); if (m === e[0]) u = b.a - r; else if (m === e[1]) u = b.c + r; else if (m === e[2]) v = b.b - r; else v = b.d + r; }
    }
    const od = C.open < 0.6 ? 1 : 0;
    if (od && y < 2 && Math.abs(u) < DOOR_W / 2 + r) { if (v > -r && v < 0.08) v = v < 0.02 ? -r : 0.08 + r; }
    if (u !== u0 || v !== v0) [pos.x, pos.z] = toWorld(C.f, u, v);
  }
  floor(pos, ground) {
    const C = this.cur, P = C.P, [u, v] = toLocal(C.f, pos.x, pos.z), y = pos.y - C.f.oy; if (Math.abs(u) > P.w / 2 || v < 0 || v > P.d) return ground;
    let f = P.floor[0]; const S = P.stairs;
    if (S) { const t = (u - S.u0) / (S.u1 - S.u0), on = t > 0 && t < 1 && v > S.v0 && v < S.v1; if (on) { const h = P.floor[0] + (P.floor[1] - P.floor[0]) * Math.min(1, t * 1.02); if (h <= y + 0.75) f = h; } else if (P.floor[1] <= y + 0.45) f = P.floor[1]; }
    return C.f.oy + f;
  }
  /** Which house's front door is close (x, z)? */
  _find(x, z) { let best = null, bd = 9; const a = Math.floor(x / 30), b = Math.floor(z / 30); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const h of this.grid.get(i * 100003 + j) || []) { if (h.hurt) continue; const f = h.fr || (h.fr = frameOf(h)), d = Math.hypot(x - f.ox + f.vx * 0.8, z - f.oz + f.vz * 0.8); if (d < bd) { bd = d; best = h; } } return best; }

  // ---------------- every frame. person: you; foot: walking around; s: the controls
  update(dt, person, foot, s, camYaw) {
    const p = person.pos; let C = this.cur;
    if (C && C.h.hurt) { const out = this.inside; const [x, z] = toWorld(C.f, 0, -2.5); this._leave(person); this._clear(); C = null; if (out && foot) { p.x = x; p.z = z; p.y = 0.2; this.flash('🌪️ The tornado wrecked the house! Run!', 3); } }
    if (!this.inside && !this.rc) { const h = foot && p.y < 5 ? this._find(p.x, p.z) : null; if (h && (!C || C.h !== h)) this._build(h); else if (!h && C) { const [u, v] = toLocal(C.f, p.x, p.z); if (Math.hypot(u, v) > 26) this._clear(); } C = this.cur; }
    this.inside = false; this.near = null; person.home = null; person.skipBox = null;
    if (!C) { this.k = Math.max(0, this.k - dt * 3); return; }
    C.t += dt;
    const [u, v] = toLocal(C.f, p.x, p.z), P = C.P, y = p.y - C.f.oy, inHouse = foot && Math.abs(u) < P.w / 2 && v > 0 && v < P.d && y < C.h.h;
    if (foot && y < C.h.h - 0.2) { person.home = this; person.skipBox = C.h.boxes[0]; }
    this.inside = inHouse;
    if (inHouse && !this.visited.has(C.h.n)) { this.visited.add(C.h.n); this.event('home'); if (this.visited.size === 1) this.flash('🏠 Come on in! Press ' + (person.padName ? 'Y' : 'E') + ' at things to use them', 3.5); }
    const seen = this.rc ? this._rcIn(C) : inHouse;       // (is the camera's side of things indoors?)
    this.k += ((seen ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    // the front door
    const want = foot && Math.hypot(u, v * 0.9) < 2.4 && y < 2.2 ? 1 : 0, was = C.open; C.open += clamp(want - C.open, -dt * 2.4, dt * 2.8); if (was === 0 && want) this.sfx.doorOpen?.(); if (was > 0 && C.open === 0) this.sfx.door();
    const e = C.open * C.open * (3 - 2 * C.open); C.door.rotation.y = C.yaw - e * 1.75; C.g.visible = C.open > 0.001 || inHouse || !!this.rc || Math.hypot(u, v) < 16;
    this.lt = (this.lt || 0) - dt; if (this.lt < 0) { this.lt = 0.5; this._lights(); }
    if (C.starM) C.starM.material.opacity = clamp(uNight.value * 1.3 - 0.2, 0, 1) * (this.lightsOn ? 0.35 : 1);
    this._move(dt, C, person, inHouse, s);
    if (!foot) return;
    // the nearest thing to press E at
    if (!this.hold && !this.rc && (inHouse || C.open > 0.5 || C.car && Math.hypot(C.car.pos.x - p.x, C.car.pos.z - p.z) < 1.2)) {
      if (C.pet) { C.pet.act.u = C.pet.u; C.pet.act.v = C.pet.v; } if (C.car) { const [a, b] = toLocal(C.f, C.car.pos.x, C.car.pos.z); C.carAct ||= { r: 0.9, label: 'Drive the remote-control car!', fn: (H) => H.startRc() }; Object.assign(C.carAct, { u: a, v: b, y: C.car.pos.y - C.f.oy }); if (!C.acts.includes(C.carAct)) C.acts.push(C.carAct); }
      let bd = 1; const fu = Math.sin(person.facing) * C.f.ux + Math.cos(person.facing) * C.f.uz, fv = Math.sin(person.facing) * C.f.vx + Math.cos(person.facing) * C.f.vz;
      for (const a of C.acts) { if (Math.abs(a.y - y) > 0.9) continue; const du = a.u - u, dv = a.v - v, d = Math.hypot(du, dv), k = d / a.r - 0.18 * (d > 0.01 ? (du * fu + dv * fv) / d : 0); if (d < a.r && k < bd) { bd = k; this.near = a; } }
    }
  }

  _move(dt, C, person, inHouse, s) {
    // fridge door
    const F_ = C.fr; if (F_) { F_.k += clamp((F_.open ? 1 : 0) - F_.k, -dt * 3, dt * 3); F_.g.rotation.y = F_.base - F_.k * 1.9; if (!inHouse) F_.open = false; }
    if (C.slot) { const S = C.slot; if (S.race > 0) S.race -= dt; for (const [i, c] of S.cars.entries()) { const wantV = S.race > 0 ? 4.6 + Math.sin(C.t * (1.7 + i * 0.6) + i * 2) * 1.1 : 1.3 + i * 0.15; c.v += (wantV - c.v) * Math.min(1, dt * 3); c.a -= c.v * dt; const rx = 0.78 * c.r + 0.02, rz = 0.38 * c.r + 0.02; c.m.position.set(Math.cos(c.a) * rx, 0, Math.sin(c.a) * rz); c.m.rotation.y = Math.atan2(Math.sin(c.a) * rx, -Math.cos(c.a) * rz); c.dist = (c.dist || 0) + c.v * dt; } if (S.race <= 0 && S.going) { S.going = false; const w = S.cars[0].dist > S.cars[1].dist ? 'red' : 'blue'; this.flash(`🏁 The ${w} car wins!`, 2.5); this.sfx.tune?.([523, 659, 784, 1047]); } }
    if (C.pet) this._petMove(dt, C, person, inHouse);
    if (C.tvs && inHouse) { this.tvClock -= dt; if (this.tvClock <= 0) { this.tvClock = 1 / 15; this._draw(C.t); this.tvT.needsUpdate = true; } this.tvM.color.setScalar(1.1); }
    // water
    const W = this.water_, D = this.drops; D.visible = !!W; if (W) { W.t -= dt; const A = D.geometry.attributes.position; for (let i = 0; i < A.count; i++) { const d = D.d[i]; d.y -= d.v * dt; d.v += 9 * dt; if (d.y < W.lo) { d.y = W.p.y - Math.random() * 0.05; d.v = 1.2; d.x = (Math.random() - 0.5) * W.w; d.z = (Math.random() - 0.5) * W.w; } const sp = 1 + (W.p.y - d.y) * W.sp; A.setXYZ(i, W.p.x + d.x * sp, d.y, W.p.z + d.z * sp); } A.needsUpdate = true; this.sfx.tap?.(W.t > 0 && inHouse ? 1 : 0); if (W.t <= 0 || !inHouse) { this.water_ = null; this.sfx.tap?.(0); D.visible = false; } }
    for (const h of this.hearts) if (h.t > 0) { h.t -= dt; h.s.position.y += dt * 0.5; h.s.material.opacity = Math.min(1, h.t); h.s.visible = h.t > 0; }
    // sitting / bouncing
    const H = this.hold; if (H) {
      H.t += dt; const mv = Math.hypot(s.moveX, s.moveY) > 0.3 && H.t > 0.35;
      person.pos.set(H.x, H.y, H.z); person.speed = 0; person.vy = 0;
      if (H.kind === 'bounce') { const ph = (H.t * 1.35) % 1; person.pos.y = H.y + Math.sin(ph * PI) * 0.75; if (ph < H.ph) { this.sfx.boing?.(); this.event('bounce'); } H.ph = ph; person.group.position.copy(person.pos); person.facing += dt * 1.5; person.group.rotation.y = person.facing; const a = Math.sin(ph * PI); person.arms[0].rotation.z = 2.4 * a; person.arms[1].rotation.z = -2.4 * a; }
      else { person.group.position.set(H.x, H.y, H.z); person.group.rotation.y = person.facing = H.f; }
      if (mv || s.use) { s.use = false; this._leave(person); person.pos.set(H.ox, H.oy, H.oz); person.sync(0); }
    }
    if (this.rc) this._rcMove(dt, C, s);
  }
  _leave(person) { if (this.hold) { person.mode = 'walk'; person.setPose('walk'); this.hold = null; } if (this.rc) { this.rc = null; this.sfx.rcMotor?.(-1); } }

  _petMove(dt, C, person, inHouse) {
    const p = C.pet, r = p.room.in, [pu, pv] = toLocal(C.f, person.pos.x, person.pos.z); p.happy = Math.max(0, p.happy - dt); p.wait -= dt;
    const S = C.P.stairs, vm = S ? S.v0 - 0.3 : r.v1 - 0.3;
    if (p.wait <= 0) { p.wait = 2.5 + Math.random() * 4; const come = inHouse && p.kind === 'dog' && Math.random() < 0.6 && person.pos.y - C.f.oy < 1; p.tu = clamp(come ? pu + (Math.random() - 0.5) : r.u0 + 0.4 + Math.random() * (r.u1 - r.u0 - 0.8), r.u0 + 0.3, r.u1 - 0.3); p.tv = clamp(come ? pv + (Math.random() - 0.5) : r.v0 + 0.4 + Math.random() * (vm - r.v0 - 0.4), r.v0 + 0.3, vm); }
    const du = p.tu - p.u, dv = p.tv - p.v, d = Math.hypot(du, dv), near = Math.hypot(pu - p.u, pv - p.v); let sp = d > 0.15 && p.happy <= 0 && near > 0.6 ? 1.3 : 0; p.v_ += (sp - p.v_) * Math.min(1, dt * 6);
    const look = sp ? Math.atan2(du, dv) : near < 3 && inHouse ? Math.atan2(pu - p.u, pv - p.v) : p.hd; p.hd += wrap(look - p.hd) * Math.min(1, dt * 6);
    const w = _w.set(0, C.f.oy + 0.03, 0); [w.x, w.z] = toWorld(C.f, p.u + Math.sin(p.hd) * p.v_ * dt, p.v + Math.cos(p.hd) * p.v_ * dt); this.push(w, 0.2, 0.6);[p.u, p.v] = toLocal(C.f, w.x, w.z); p.v = Math.max(p.v, 0.35);
    p.ph += dt * p.v_ * 9; [w.x, w.z] = toWorld(C.f, p.u, p.v); p.g.position.copy(w); p.g.rotation.y = p.hd + C.yaw; const sw = Math.sin(p.ph) * 0.55 * Math.min(1, p.v_);
    p.legs[0].rotation.x = p.legs[3].rotation.x = sw; p.legs[1].rotation.x = p.legs[2].rotation.x = -sw; p.tail.rotation.z = Math.sin(C.t * (p.kind === 'dog' ? 14 : 2.5)) * (p.kind === 'dog' ? 0.5 + (p.happy ? 0.3 : 0) : 0.3); p.head.rotation.x = p.happy ? -0.35 + Math.sin(C.t * 9) * 0.1 : Math.sin(C.t * 0.8) * 0.08; p.body.position.y = p.happy && p.kind === 'dog' ? Math.abs(Math.sin(C.t * 8)) * 0.07 : 0;
  }

  // ---------------- the remote-control car
  // Indoors it goes round the furniture; out of the front door it can go anywhere in the world (faster out there).
  startRc() { const c = this.cur.car; this.rc = c; c.home ||= { pos: c.pos.clone(), hd: c.hd }; this.flash('🎮 Drive it anywhere, even out of the front door!', 3.5); this.sfx.beep(900, 0.08); this.event('rc'); }
  /** Is the remote-control car inside the house? */
  _rcIn(C) { const [u, v] = toLocal(C.f, C.car.pos.x, C.car.pos.z); return Math.abs(u) < C.P.w / 2 && v > 0 && v < C.P.d; }
  /** Back to where you found it. */
  rcHome() { const c = this.cur?.car; if (!c || !c.home) return; c.pos.copy(c.home.pos); c.hd = c.home.hd; c.v = 0; c.steer = 0; this._carSync(); }
  _rcMove(dt, C, s) {
    const c = this.rc, out = !this._rcIn(C); c.out = (c.out || 0) + ((out ? 1 : 0) - (c.out || 0)) * Math.min(1, dt * 3);
    const gas = clamp(Math.max(s.throttle, s.boost ? 1 : 0, s.moveY > 0.2 ? s.moveY : 0) - Math.max(s.brake, s.moveY < -0.2 ? -s.moveY : 0), -1, 1), st = clamp(s.steer || -s.moveX, -1, 1); c.steer += (st - c.steer) * Math.min(1, dt * 10);
    const fast = s.boost || s.run, top = out ? (fast ? 16 : 9) : fast ? 4.6 : 3.1;
    c.v += (gas * (gas < 0 ? (out ? 3 : 1.7) : top) - c.v) * Math.min(1, dt * (gas ? 2.6 : 2)); c.hd += c.steer * clamp(c.v / 1.2, -1, 1) * 3.4 / (1 + Math.max(0, Math.abs(c.v) - 3) * 0.13) * dt;
    // small steps, so it can't jump through a wall
    const n = Math.max(1, Math.ceil(Math.abs(c.v) * dt / 0.08)), h = dt / n, skip = C.h.boxes[0]; let hit = 0;
    for (let i = 0; i < n; i++) {
      c.pos.x += Math.sin(c.hd) * c.v * h; c.pos.z += Math.cos(c.hd) * c.v * h; const wx = c.pos.x, wz = c.pos.z;
      const [u, v] = toLocal(C.f, wx, wz); if (Math.hypot(u, v) < 2.2) C.open = 1;
      if (Math.abs(u) < C.P.w / 2 + 2 && v > -2 && v < C.P.d + 2) this.push(c.pos, 0.13, 0.17);
      const [px, pz] = pushCircle(c.pos.x, c.pos.z, 0.13, c.pos.y, 0.4, skip); c.pos.x = clamp(c.pos.x + px, 3 - EDGE, EDGE - 3); c.pos.z = clamp(c.pos.z + pz, 3 - EDGE, EDGE - 3);
      hit = Math.max(hit, Math.hypot(c.pos.x - wx, c.pos.z - wz)); if (hit > 0.004 && Math.abs(c.v) > 0.8) break;
    }
    if (hit > 0.004 && Math.abs(c.v) > 0.8) { this.sfx.click(); c.v *= -0.35; }
    const f = this.floor(c.pos, floorUnder(c.pos.x, c.pos.z, c.pos.y, groundHeight(c.pos.x, c.pos.z), 0.4, skip)); c.pos.y += (f - c.pos.y) * Math.min(1, dt * 14); c.spin += c.v * dt / 0.05; this._carSync(); this.sfx.rcMotor?.(Math.min(1.3, Math.abs(c.v) / (out ? 11 : 4.6)));
    if (s.use || s.back) {
      s.use = false; this.rc = null; this.sfx.rcMotor?.(-1); this.sfx.beep(500, 0.08); c.v = 0;
      // left far away: it comes home by itself, so you can always find it again
      const [u, v] = toLocal(C.f, c.pos.x, c.pos.z); if (Math.abs(u) > C.P.w / 2 + 6 || v < -9 || v > C.P.d + 6) { this.rcHome(); this.flash('🏠 The remote-control car is back at the house', 2.5); }
    }
  }
  /** Real cars knock the little one about. */
  rcBump(list) {
    const c = this.rc; if (!c) return; const p = c.pos;
    for (const v of list) {
      if (Math.abs(v.pos.x - p.x) > 14 || Math.abs(v.pos.z - p.z) > 14 || Math.abs(v.pos.y - p.y) > 1.5) continue;
      for (const q of v.circles(_rcC)) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = q.r + 0.13; if (d >= m || d < 1e-4) continue; p.x += dx / d * (m - d); p.z += dz / d * (m - d); if (Math.abs(c.v) + Math.abs(v.speed) > 1) { this.sfx.click(); c.v *= -0.35; } }
    }
    this._carSync();
  }

  // ---------------- pressing E
  use(person) { const a = this.near; if (!a) return false; this._who = person; a.fn(this); return true; }
  _hold(kind, p, person, dy, f) { const C = this.cur, [x, z] = toWorld(C.f, p[0], p[2]); this.hold = { kind, x, z, y: C.f.oy + p[1] + dy, f, t: 0, ph: 0, ox: person.pos.x, oy: person.pos.y, oz: person.pos.z }; person.mode = 'ride'; }
  sit(p, seat, rot) { const w = this._who; this._hold('sit', p, w, seat - 0.80, rot + this.cur.yaw); w.setPose('sit'); this.sfx.click(); }
  bounce(p) { this._hold('bounce', p, this._who, 0, 0); this._who.setPose('walk'); this.sfx.boing?.(); }
  channel() { this.chan = (this.chan + 1) % 5; this.sfx.click(); }
  piano() { const t = this.tune_ = ((this.tune_ ?? -1) + 1) % 3; this.sfx.tune?.([[392, 392, 440, 392, 523, 494], [262, 262, 392, 392, 440, 440, 392], [330, 294, 262, 294, 330, 330, 330]][t], 0.28, 'triangle'); }
  toggleFridge() { const F_ = this.cur.fr; F_.open = !F_.open; this.sfx.door(); }
  lightSwitch() { this.lightsOn = !this.lightsOn; this.sfx.click(); this._lights(); }
  slotRace() { const S = this.cur.slot; if (S.going) return; S.going = true; S.race = 7; S.cars.forEach((c) => { c.dist = Math.random() * 1.5; }); this.sfx.beep(880, 0.2); this.flash('🚦 And they\'re off!', 1.5); }
  arcade() { this.sfx.tune?.([440, 554, 659, 880, 659, 880, 1108], 0.09, 'square'); this.flash(`🕹️ RACE 3000: ${(5000 + Math.floor(Math.random() * 90000)).toLocaleString()} points!`, 2.5); }
  flush() { this.sfx.flush?.(); }
  bark() { this.sfx.bark?.(); } meow() { this.sfx.meow?.(); }
  _wat(p, w, lo, sp, t) { const C = this.cur, [x, z] = toWorld(C.f, p[0], p[2]); if (this.water_) { this.water_.t = 0; return; } this.water_ = { p: new THREE.Vector3(x, C.f.oy + p[1], z), w, lo: C.f.oy + p[1] - lo, sp, t }; for (const d of this.drops.d) { d.y = this.water_.p.y - Math.random() * lo; d.v = 1 + Math.random() * 3; d.x = (Math.random() - 0.5) * w; d.z = (Math.random() - 0.5) * w; } }
  water(p) { this._wat(p, 0.012, 0.18, 0, 4); }
  shower(p) { this._wat(p, 0.14, 1.65, 0.55, 8); }
  _drops() { const n = 160, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8efff, size: 0.014, transparent: true, opacity: 0.8, depthWrite: false })); m.frustumCulled = false; m.visible = false; m.d = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, v: 0 })); this.scene.add(m); return m; }
  _hearts() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.font = '48px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('❤️', 32, 36); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return Array.from({ length: 5 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.visible = false; s.scale.setScalar(0.16); this.scene.add(s); return { s, t: 0 }; }); }
  _heart() { const p = this.cur.pet; this.hearts.forEach((h, i) => { h.t = 1.2 + i * 0.15; h.s.visible = true; h.s.position.copy(p.g.position).add(_w.set((Math.random() - 0.5) * 0.5, 0.6 + i * 0.08, (Math.random() - 0.5) * 0.5)); }); }

  /** What's on TV. */
  _draw(t) {
    const g = this.tvG, W = 320, H = 180; const wheel = (x, y, r, a) => { g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#ccc'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + Math.cos(a + i * 1.05) * r * 0.6, y + Math.sin(a + i * 1.05) * r * 0.6); g.lineTo(x - Math.cos(a + i * 1.05) * r * 0.6, y - Math.sin(a + i * 1.05) * r * 0.6); g.stroke(); } };
    if (this.chan === 0) { // a road race, seen from behind
      g.fillStyle = '#7cc4f0'; g.fillRect(0, 0, W, 80); g.fillStyle = '#5a8f4a'; g.fillRect(0, 80, W, 100); const bend = Math.sin(t * 0.7) * 60;
      for (let i = 0; i < 26; i++) { const k = i / 26, y = 80 + k * k * 100, w = 14 + k * k * 260, x = 160 + bend * (1 - k) * (1 - k), h2 = 100 * ((i + 1) / 26) ** 2 - k * k * 100 + 1; g.fillStyle = (Math.floor(8 / (k + 0.08) + t * 9) % 2) ? '#c1121f' : '#fff'; g.fillRect(x - w / 2 - 6 * k - 1, y, w + 12 * k + 2, h2); g.fillStyle = '#4a4d54'; g.fillRect(x - w / 2, y, w, h2); if (Math.floor(8 / (k + 0.08) + t * 9) % 2) { g.fillStyle = '#fff'; g.fillRect(x - w * 0.01, y, w * 0.02 + 1, h2); } }
      for (const [c, o, z] of [['#ffd60a', Math.sin(t * 0.9) * 0.25, 0.45 + 0.12 * Math.sin(t * 0.5)], ['#e63946', Math.sin(t * 1.3 + 2) * 0.22, 0.8]]) { const y = 80 + z * z * 100, w = 14 + z * z * 260, x = 160 + bend * (1 - z) ** 2 + o * w, s = w / 5.2; g.fillStyle = c; g.beginPath(); g.roundRect(x - s / 2, y - s * 0.45, s, s * 0.42, s * 0.1); g.fill(); g.fillStyle = '#15202b'; g.fillRect(x - s * 0.36, y - s * 0.66, s * 0.72, s * 0.24); g.fillStyle = '#f33'; g.fillRect(x - s * 0.44, y - s * 0.3, s * 0.16, s * 0.09); g.fillRect(x + s * 0.28, y - s * 0.3, s * 0.16, s * 0.09); }
      g.fillStyle = '#fff'; g.font = '900 16px system-ui'; g.fillText(`LAP ${1 + Math.floor(t / 20) % 9}/9`, 10, 22);
    } else if (this.chan === 1) { // fish
      const a = g.createLinearGradient(0, 0, 0, H); a.addColorStop(0, '#48cae4'); a.addColorStop(1, '#023e8a'); g.fillStyle = a; g.fillRect(0, 0, W, H); g.fillStyle = '#d9c38f'; g.fillRect(0, 160, W, 20); for (let i = 0; i < 9; i++) { g.strokeStyle = '#2b9348'; g.lineWidth = 5; g.beginPath(); g.moveTo(20 + i * 37, 164); g.quadraticCurveTo(20 + i * 37 + Math.sin(t * 1.4 + i) * 14, 140, 20 + i * 37 + Math.sin(t * 1.4 + i) * 9, 120 - (i % 3) * 12); g.stroke(); } for (let i = 0; i < 7; i++) { const d = i % 2 ? 1 : -1, x = ((t * (18 + i * 6) * d + i * 90) % 380 + 380) % 380 - 30, y = 30 + i * 18 + Math.sin(t * 2 + i) * 5; g.fillStyle = ['#ff9f1c', '#ffd60a', '#ef476f', '#f1f1f1'][i % 4]; g.beginPath(); g.ellipse(x, y, 14, 8, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - d * 11, y); g.lineTo(x - d * 23, y - 8); g.lineTo(x - d * 23, y + 8); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x + d * 7, y - 2, 1.8, 0, 7); g.fill(); }
    } else if (this.chan === 2) { // monster truck jump
      g.fillStyle = '#2b1a4a'; g.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 47},60%,${45 + 20 * Math.sin(t * 6 + i)}%)`; g.fillRect((i * 8.1) % W, 70 + (i * 13) % 30, 6, 7); } g.fillStyle = '#8a5a34'; g.fillRect(0, 140, W, 40); g.beginPath(); g.moveTo(60, 140); g.lineTo(125, 105); g.lineTo(125, 140); g.fill(); g.beginPath(); g.moveTo(260, 140); g.lineTo(205, 112); g.lineTo(205, 140); g.fill(); for (let i = 0; i < 3; i++) { g.fillStyle = ['#8d99ae', '#588157', '#bc6c25'][i]; g.fillRect(132 + i * 24, 128, 21, 12); } const k = (t * 0.32) % 1, x = -40 + k * 400, j = clamp((x - 60) / 65, 0, 1), y = x < 60 ? 122 : x < 125 ? 122 - 35 * j : x < 205 ? 87 - Math.sin((x - 125) / 80 * PI) * 45 + 0 : x < 260 ? 94 + 28 * (x - 205) / 55 : 122; g.save(); g.translate(x, y); g.rotate(x > 60 && x < 125 ? -0.45 : x < 205 && x > 125 ? -0.45 + (x - 125) / 80 * 0.9 : x < 260 && x > 205 ? 0.45 : 0); g.fillStyle = '#2dc653'; g.fillRect(-26, -22, 52, 13); g.fillRect(-10, -34, 24, 13); g.fillStyle = '#15202b'; g.fillRect(-6, -31, 16, 8); wheel(-17, 4, 13, t * 12); wheel(17, 4, 13, t * 12); g.restore();
    } else if (this.chan === 3) { // rocket
      g.fillStyle = '#0b1026'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) g.fillRect((i * 71) % W, (i * 37 + t * (30 + i % 40)) % H, 1.5, 1.5 + (i % 3)); g.fillStyle = '#e9c46a'; g.beginPath(); g.arc(250, 45, 24, 0, 7); g.fill(); g.strokeStyle = '#f4a261'; g.lineWidth = 4; g.beginPath(); g.ellipse(250, 45, 38, 8, -0.3, 0, 7); g.stroke(); const y = 95 + Math.sin(t * 2) * 6; g.fillStyle = '#ff7b00'; g.beginPath(); g.moveTo(148, y + 34); g.lineTo(160, y + 62 + Math.random() * 18); g.lineTo(172, y + 34); g.fill(); g.fillStyle = '#f1f1f1'; g.beginPath(); g.ellipse(160, y, 17, 42, 0, 0, 7); g.fill(); g.fillStyle = '#e63946'; g.beginPath(); g.moveTo(145, y + 14); g.lineTo(130, y + 42); g.lineTo(148, y + 34); g.moveTo(175, y + 14); g.lineTo(190, y + 42); g.lineTo(172, y + 34); g.fill(); g.fillStyle = '#118ab2'; g.beginPath(); g.arc(160, y - 10, 8, 0, 7); g.fill();
    } else { g.fillStyle = '#050506'; g.fillRect(0, 0, W, H); }
  }

  /** Keep the camera in the house: pull it in until nothing's between it and your head. */
  clampCam(head, cam) {
    const C = this.cur; if (!C || !(this.inside || this.rc)) return 1;
    const o = C.f.oy, P = C.P, [hu, hv] = toLocal(C.f, head.x, head.z), [cu, cv] = toLocal(C.f, cam.x, cam.z), hy = head.y - o, cy = cam.y - o, R = 0.13; let t = 1;
    const cut = (a, b, y0, c, d, y1) => { let lo = 0, hi = 1; for (const [s, e, m, M] of [[hu, cu, a, c], [hv, cv, b, d], [hy, cy, y0, y1]]) { const D = e - s; if (Math.abs(D) < 1e-6) { if (s < m || s > M) return; continue; } let t0 = (m - s) / D, t1 = (M - s) / D; if (t0 > t1) [t0, t1] = [t1, t0]; lo = Math.max(lo, t0); hi = Math.min(hi, t1); if (lo > hi) return; } if (lo > 0) t = Math.min(t, lo); };
    for (const b of C.blocks) if (b.wall || b.y1 - b.y0 > 1.5) cut(b.a - R, b.b - R, b.y0 - R, b.c + R, b.d + R, b.y1 + R);
    const fl = hy > 2.9 && P.two ? 1 : 0; if (hv > 0 && hv < P.d && Math.abs(hu) < P.w / 2) { const top = fl || !P.two ? P.ceil[fl] - 0.12 : P.ceil[0] - 0.12, S = P.stairs, onS = S && hv > S.v0 && (hu - S.u0) / (S.u1 - S.u0) > 0 && (hu - S.u0) / (S.u1 - S.u0) < 1; if (!onS && cy > top && hy < top) t = Math.min(t, (top - hy) / (cy - hy)); if (onS && cy > P.ceil[1] - 0.12) t = Math.min(t, (P.ceil[1] - 0.12 - hy) / (cy - hy)); }
    if (t < 1) { t = Math.max(0.02, t - 0.02); cam.x = head.x + (cam.x - head.x) * t; cam.y = head.y + (cam.y - head.y) * t; cam.z = head.z + (cam.z - head.z) * t; }
    return t;
  }
}
const _rcC = [], _w = new THREE.Vector3(), P_room = (C, t) => C.P.rooms.find((o) => o.type === t);
F.fridge2 = { w: 1, d: 1, make() {} };
