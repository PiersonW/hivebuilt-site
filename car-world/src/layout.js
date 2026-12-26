// Where the roads are, shared by everything that builds or drives on the map. Plain numbers, no three.js.
//
// The map is 2.2 km across:
//   downtown   |x|, |z| < 228   tall buildings, 16 m roads (the original city)
//   suburbs    |x|, |z| < 580   houses on 11 m streets, ringed by the 16 m Beltway at ±572
//   countryside out to ±1100     farms and fields on long country roads, a perimeter road at ±1100
// Roads are straight lines along x or z. Every block is a curb higher than the road.

import { inArena, arenaHeight } from './arenamap.js?v=20261226b';

export const DT = 228;              // downtown's outer road edge
export const CITY = 580;            // the Beltway's outer edge: city blocks inside this
export const EDGE = 1180;           // the map ends here (a hedge)
export const CURB = 0.15;

/** City road lines (on both axes): centre line and width. */
export const CITY_LINES = [-572, -484, -396, -308, -220, -132, -44, 44, 132, 220, 308, 396, 484, 572]
  .map((c) => ({ c, w: Math.abs(c) <= 220 || Math.abs(c) === 572 ? 16 : 11 }));
/** Country roads: the main roads out of town (±44), the Beltway carried on (±572), and the perimeter (±1100). */
export const RURAL_LINES = [-1100, -572, -44, 44, 572, 1100].map((c) => ({ c, w: Math.abs(c) === 1100 ? 12 : 16 }));
export const RURAL_SPAN = 1100 + 6;

/** Every straight road piece: { axis: 'x' (runs along x, at z = c) | 'z' (runs along z, at x = c), c, w, from, to }. */
export const ROADS = [];
for (const L of CITY_LINES) for (const axis of ['x', 'z']) ROADS.push({ axis, c: L.c, w: L.w, from: -CITY, to: CITY });
for (const L of RURAL_LINES) for (const axis of ['x', 'z']) {
  if (Math.abs(L.c) <= 572) {
    // the parts outside the city (the city part is already a city road)
    ROADS.push({ axis, c: L.c, w: L.w, from: -RURAL_SPAN, to: -CITY });
    ROADS.push({ axis, c: L.c, w: L.w, from: CITY, to: RURAL_SPAN });
  } else ROADS.push({ axis, c: L.c, w: L.w, from: -RURAL_SPAN, to: RURAL_SPAN });
}

const near = (v, lines) => { for (const L of lines) if (Math.abs(v - L.c) <= L.w / 2) return L; return null; };

/** Is (x, z) on a road? */
export function onRoad(x, z) {
  if (Math.abs(x) <= CITY && Math.abs(z) <= CITY) return !!(near(x, CITY_LINES) || near(z, CITY_LINES));
  return !!((Math.abs(z) <= RURAL_SPAN && near(x, RURAL_LINES)) || (Math.abs(x) <= RURAL_SPAN && near(z, RURAL_LINES)));
}

/** Ground height: city blocks are a curb up; roads and the countryside are at 0. */
export function groundHeight(x, z) {
  if (x < -CITY && z > CITY && inArena(x, z)) return arenaHeight(x, z);    // the Monster Arena's dirt hills
  if (Math.abs(x) > CITY - 8 || Math.abs(z) > CITY - 8) return 0;
  return onRoad(x, z) ? 0 : CURB;
}

/** The city blocks: { x0, z0, x1, z1, i, j, downtown } (i, j count from the north-west). */
export const BLOCKS = [];
for (let i = 0; i < CITY_LINES.length - 1; i++) for (let j = 0; j < CITY_LINES.length - 1; j++) {
  const a = CITY_LINES[i], b = CITY_LINES[i + 1], c = CITY_LINES[j], d = CITY_LINES[j + 1];
  const x0 = a.c + a.w / 2, x1 = b.c - b.w / 2, z0 = c.c + c.w / 2, z1 = d.c - d.w / 2;
  BLOCKS.push({ x0, z0, x1, z1, i, j, downtown: Math.abs((x0 + x1) / 2) < DT && Math.abs((z0 + z1) / 2) < DT });
}
export const blockAt = (i, j) => BLOCKS.find((b) => b.i === i && b.j === j);

/** The countryside between the country roads: { x0, z0, x1, z1, i, j } (outside the city). */
export const FIELDS = [];
for (let i = 0; i < RURAL_LINES.length - 1; i++) for (let j = 0; j < RURAL_LINES.length - 1; j++) {
  const a = RURAL_LINES[i], b = RURAL_LINES[i + 1], c = RURAL_LINES[j], d = RURAL_LINES[j + 1];
  const x0 = a.c + a.w / 2, x1 = b.c - b.w / 2, z0 = c.c + c.w / 2, z1 = d.c - d.w / 2;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (Math.abs(cx) < CITY && Math.abs(cz) < CITY) continue;
  FIELDS.push({ x0, z0, x1, z1, i, j });
}

/** The nearest point on any road (lane on the right-hand side), facing along it: { x, z, heading }. */
export function nearestRoad(x, z, heading = 0) {
  let best = null;
  for (const r of ROADS) {
    const along = r.axis === 'x' ? x : z;
    const t = Math.max(r.from + 10, Math.min(r.to - 10, along));
    // which way along the road is closer to the way you're facing
    const fwd = r.axis === 'x' ? Math.sin(heading) : Math.cos(heading);
    const dir = fwd >= 0 ? 1 : -1;
    // keep right: heading +x (dir 1, axis x) means right is +z
    const lane = r.w / 4 * (r.axis === 'x' ? dir : -dir);
    const px = r.axis === 'x' ? t : r.c + lane, pz = r.axis === 'x' ? r.c + lane : t;
    const d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d) best = { x: px, z: pz, heading: r.axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI), d };
  }
  return best;
}
