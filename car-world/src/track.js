// The Speedway in the countryside south-east of town (the square between the Beltway at x = 572, the
// country road at z = 572 and the perimeter road at 1100). Plain numbers, no three.js, so the builder
// (speedway.js), the race code (race.js) and the map can all use it.
//
//   - a curvy road circuit, 14 m wide, run clockwise on the map, with the start/finish on the top straight
//   - an eighth-mile drag strip down the west side (two lanes, start at the north end)
//   - the paddock in the north-west corner, with the entrance from the road at z = 572
//   - two glowing pads in the paddock: drive onto one to start a race / a drag race

export const SPEEDWAY = { x0: 582, z0: 582, x1: 1092, z1: 1092 };
export const TRACK_W = 14;
export const LAPS = 3;

// the circuit's corners (centripetal Catmull-Rom through these, closed), clockwise on the map
const CTRL = [
  [780, 640], [900, 640], [1000, 646], [1052, 690], [1056, 770], [1004, 818], [968, 880], [1000, 940],
  [1050, 990], [1052, 1046], [1000, 1068], [940, 1040], [890, 980], [830, 1010], [790, 1060], [730, 1064],
  [700, 1010], [726, 940], [790, 905], [836, 850], [820, 780], [752, 760], [704, 724], [700, 668], [726, 642],
];

function catmull(P, n = 24) {
  const out = [];
  const N = P.length;
  for (let i = 0; i < N; i++) {
    const p0 = P[(i - 1 + N) % N], p1 = P[i], p2 = P[(i + 1) % N], p3 = P[(i + 2) % N];
    const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4;
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < n; k++) {
      const t = t1 + (t2 - t1) * (k / n);
      const lerp = (a, b, ta, tb) => [(tb - t) / (tb - ta) * a[0] + (t - ta) / (tb - ta) * b[0], (tb - t) / (tb - ta) * a[1] + (t - ta) / (tb - ta) * b[1]];
      const A1 = lerp(p0, p1, t0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
      const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3);
      out.push(lerp(B1, B2, t1, t2));
    }
  }
  return out;
}

// resample evenly every ~2 m
function resample(pts, step = 2) {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[pts.length], n = Math.round(total / step), out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = (k / n) * total;
    while (cum[j + 1] < s) j++;
    const a = pts[j], b = pts[(j + 1) % pts.length], f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { pts: out, total };
}

const raw = resample(catmull(CTRL));
/** The centre line: [{ x, z, s, hx, hz (unit direction), nx, nz (unit, to the driver's left), k (curvature, + = turning left), heading }] */
export const CIRCUIT = [];
export const LAP_LEN = raw.total;
{
  const P = raw.pts, N = P.length, ds = LAP_LEN / N;
  for (let i = 0; i < N; i++) {
    const a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
    let hx = b[0] - a[0], hz = b[1] - a[1]; const l = Math.hypot(hx, hz); hx /= l; hz /= l;
    // left of a driver facing (hx, hz) is (hz, -hx) (heading 0 = +z, left = +x)
    CIRCUIT.push({ x: P[i][0], z: P[i][1], s: i * ds, hx, hz, nx: hz, nz: -hx, heading: Math.atan2(hx, hz), k: 0 });
  }
  for (let i = 0; i < N; i++) {
    const a = CIRCUIT[(i - 2 + N) % N], b = CIRCUIT[(i + 2) % N];
    let dh = b.heading - a.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    CIRCUIT[i].k = dh / (4 * ds);
  }
}
export const STEP = LAP_LEN / CIRCUIT.length;

// the start/finish line: on the top straight, ~70 m along it
export const START_I = (() => { let best = 0, bd = Infinity; CIRCUIT.forEach((p, i) => { const d = Math.hypot(p.x - 850, p.z - 640); if (d < bd) { bd = d; best = i; } }); return best; })();
export const START = CIRCUIT[START_I];

/** Distance along the lap from the start line (0..LAP_LEN) of centre-line point i. */
export const sFrom = (i) => ((i - START_I + CIRCUIT.length) % CIRCUIT.length) * STEP;
/** The centre-line point that is s metres past the start line. */
export const at = (s) => CIRCUIT[(START_I + Math.round((((s % LAP_LEN) + LAP_LEN) % LAP_LEN) / STEP)) % CIRCUIT.length];

/** Nearest centre-line point to (x, z): { i, d (signed: + = left of the centre), dist }.
 *  Pass hint (the last i) to search only nearby (fast, and can't jump across to another part of the track). */
export function project(x, z, hint = -1, span = 40) {
  const N = CIRCUIT.length;
  let best = -1, bd = Infinity;
  const look = (i) => { const p = CIRCUIT[i], d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < bd) { bd = d; best = i; } };
  if (hint < 0) for (let i = 0; i < N; i++) look(i);
  else for (let o = -span; o <= span; o++) look((hint + o + N) % N);
  const p = CIRCUIT[best];
  return { i: best, d: (x - p.x) * p.nx + (z - p.z) * p.nz, dist: Math.sqrt(bd) };
}

/** Starting grid: 8 boxes behind the line, two by two, staggered. { x, z, heading } */
export const GRID = [];
for (let k = 0; k < 8; k++) {
  const back = 10 + k * 7, side = k % 2 === 0 ? 3.4 : -3.4;
  const p = at(-back);
  GRID.push({ x: p.x + p.nx * side, z: p.z + p.nz * side, heading: p.heading });
}

// ---------- the drag strip: two lanes heading +z (south on the map), start line at z = DRAG.start
export const DRAG = { start: 700, finish: 700 + 201.2, end: 1050, lanes: [604, 618], wall: 611, x0: 594, x1: 628 };

// ---------- the paddock (north-west corner, entrance from the road at z = 572) and the pads
export const PADDOCK = { x0: 594, z0: 590, x1: 690, z1: 676 };
export const GATE = { x: 656, w: 23 };            // the entrance (a gap in the fence) from the road at z = 572
export const PADS = {
  race: { x: 678, z: 652, r: 6, label: 'RACE', color: '#e5383b' },
  drag: { x: 611, z: 652, r: 6, label: 'DRAG RACE', color: '#ffbe0b' },
};
