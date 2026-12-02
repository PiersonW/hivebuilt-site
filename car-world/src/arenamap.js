// The Monster Arena's shape (plain numbers, no three.js): a stadium with a dirt floor south-west of town.
// Its floor has hills: two big kicker ramps facing each other with junk cars in the gap between them,
// dirt mounds, a row of bumps and a row of junk cars to crush. layout.js's groundHeight() asks here, so
// vehicles and people drive and walk over all of it; vehicles.js lets vehicles fly off the ramps.
//
// Arena coordinates: u along x (the long way), w along z, from the centre A.

export const A = { x: -836, z: 860 };
export const STRAIGHT = 30, R = 50;          // straight walls for |u| < 30, half-circle ends of radius 50
export const GATE = { u0: -7, u1: 7 };        // the entrance through the north wall (w = -50)
export const BOX = { x0: A.x - STRAIGHT - R - 4, x1: A.x + STRAIGHT + R + 4, z0: A.z - R - 4, z1: A.z + R + 4 };
export const KICK_H = 4.2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Is (u, w) on the arena floor (inside the wall)? */
export function onFloor(u, w, margin = 0) {
  const au = Math.abs(u);
  if (au <= STRAIGHT) return Math.abs(w) <= R - margin;
  return Math.hypot(au - STRAIGHT, w) <= R - margin;
}
export const inArena = (x, z) => x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1;

// the dirt hills (not counting the junk cars)
const MOUNDS = [[-56, -22, 9, 2.4], [56, -22, 9, 2.4], [-56, 22, 9, 2.4], [56, 22, 9, 2.4]];
const BUMPS = [[-16, -32, 4.5, 1.0], [-5, -32, 4.5, 1.0], [6, -32, 4.5, 1.0], [17, -32, 4.5, 1.0]];

function kicker(u, w) {
  const side = smooth((9.5 - Math.abs(w)) / 1.4); if (!side) return 0;
  const a = Math.abs(u);
  let h = 0;
  if (a >= 10 && a <= 32) h = KICK_H * Math.pow((32 - a) / 22, 1.5);   // the long face up to the lip
  else if (a >= 7 && a < 10) h = KICK_H * ((a - 7) / 3);              // the steep back down into the gap
  return h * side;
}

/** Height of the dirt (no junk cars). */
export function dirtHeight(u, w) {
  let h = kicker(u, w);
  for (const [mu, mw, r, mh] of MOUNDS) { const d = Math.hypot(u - mu, w - mw); if (d < r) h = Math.max(h, mh * Math.cos((d / r) * Math.PI / 2) ** 2); }
  for (const [mu, mw, r, mh] of BUMPS) { const d = Math.hypot(u - mu, w - mw); if (d < r) h = Math.max(h, mh * Math.cos((d / r) * Math.PI / 2) ** 2); }
  return h;
}

/** Junk cars: in the gap between the kickers, and a row to crush on the south side. `h` drops when crushed.
 *  { u, w, len (along w), wid (along u), h } */
export const JUNK = [];
for (const u of [-2.3, 0, 2.3]) for (const w of [-3.2, 3.2]) JUNK.push({ u, w, len: 4.2, wid: 1.9 });
for (const u of [-14, -7, 0, 7, 14]) JUNK.push({ u, w: 30, len: 4.2, wid: 1.9 });
export const JUNK_H = 1.35, CRUSHED_H = 0.5;
for (const j of JUNK) { j.h = JUNK_H; j.crushed = false; j.t = 0; }

function junkHeight(u, w) {
  let h = 0;
  for (const j of JUNK) {
    const du = Math.abs(u - j.u) - j.wid / 2, dw = Math.abs(w - j.w) - j.len / 2;
    if (du > 0.5 || dw > 0.5) continue;
    const out = Math.hypot(Math.max(0, du), Math.max(0, dw));
    h = Math.max(h, j.h * smooth(1 - out / 0.5));
  }
  return h;
}

/** The ground height anywhere in the arena box (0 outside the floor). */
export function arenaHeight(x, z) {
  const u = x - A.x, w = z - A.z;
  if (!onFloor(u, w)) return 0;
  return dirtHeight(u, w) + junkHeight(u, w);
}

/** Just the dirt (no junk cars) at (x, z): the smooth part that can launch you. */
export function dirtAt(x, z) { const u = x - A.x, w = z - A.z; return onFloor(u, w) ? dirtHeight(u, w) : 0; }

/** The junk car under (x, z), if any. */
export function junkAt(x, z) {
  const u = x - A.x, w = z - A.z;
  return JUNK.find((j) => Math.abs(u - j.u) < j.wid / 2 + 0.3 && Math.abs(w - j.w) < j.len / 2 + 0.3) || null;
}

/** The wall, as points every ~1.5 m round the edge (for building it and for collisions). Skips the gate. */
export function wallPoints(step = 1.5, inset = 0) {
  const pts = [], r = R - inset;
  const add = (u, w, nu, nw) => { if (w < 0 && u > GATE.u0 - 0.5 && u < GATE.u1 + 0.5 && Math.abs(w + r) < 1) return; pts.push({ x: A.x + u, z: A.z + w, nu, nw }); };
  for (let u = -STRAIGHT; u <= STRAIGHT; u += step) { add(u, -r, 0, -1); add(u, r, 0, 1); }
  const n = Math.ceil((Math.PI * r) / step);
  for (let k = 1; k < n; k++) {
    const a = -Math.PI / 2 + (k / n) * Math.PI;
    add(STRAIGHT + Math.cos(a) * r, Math.sin(a) * r, Math.cos(a), Math.sin(a));
    add(-STRAIGHT - Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a), Math.sin(a));
  }
  return pts;
}

/** Where derby cars line up: round the floor facing the middle. */
export function derbySpots(n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.3;
    const u = Math.cos(a) * 58, w = Math.sin(a) * 34;
    out.push({ x: A.x + u, z: A.z + w, heading: Math.atan2(-u, -w) });
  }
  return out;
}

// the pits outside the north wall, and the pad that starts a derby
export const PITS = { x0: A.x - 70, x1: A.x + 70, z0: 584, z1: A.z - R - 24 };
export const DERBY_PAD = { x: A.x - 40, z: A.z - R - 40, r: 6 };
