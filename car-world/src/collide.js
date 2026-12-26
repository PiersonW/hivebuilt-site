// What things bump into: boxes (buildings, with their roof height) and circles (poles, trees), kept in a
// grid so a car only checks what's near it (there are thousands of houses and trees).

const CELL = 24;
const grid = new Map();
const key = (ix, iz) => ix * 100003 + iz;
let stamp = 0;

function put(obj, x0, z0, x1, z1) {
  for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
    for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
      const k = key(ix, iz);
      let a = grid.get(k); if (!a) grid.set(k, a = []);
      a.push(obj);
    }
}

/** A solid box from the ground up to `top` (m). */
export const boxes = [];      // every box (fires.js picks houses from these)
export function addBox(x0, z0, x1, z1, top = 30, tag = '') {
  const b = { box: true, x0, z0, x1, z1, top, tag, s: 0 };
  put(b, x0, z0, x1, z1);
  boxes.push(b);
  return b;
}
/** A solid post / trunk. */
export function addCircle(x, z, r, top = 6) {
  const c = { box: false, x, z, r, top, s: 0 };
  put(c, x - r, z - r, x + r, z + r);
  return c;
}

/** Everything whose grid cells touch the square around (x, z) of half-size r. */
export function near(x, z, r, out = []) {
  out.length = 0; stamp++;
  for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
    for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
      const a = grid.get(key(ix, iz)); if (!a) continue;
      for (const o of a) if (o.s !== stamp) { o.s = stamp; out.push(o); }
    }
  return out;
}

const tmp = [];
/**
 * Push a circle (centre x, z, radius r, standing at height y) out of everything taller than y + step.
 * Returns [dx, dz].
 */
export function pushCircle(x, z, r, y = 0, step = 0.35, skip = null) {
  let px = 0, pz = 0;
  for (const o of near(x, z, r, tmp)) {
    if (o === skip || o.top <= y + step) continue;      // you're above it (on a roof) or it's too low to matter
    if (o.box) {
      if (x + r < o.x0 || x - r > o.x1 || z + r < o.z0 || z - r > o.z1) continue;
      const qx = Math.max(o.x0, Math.min(o.x1, x)), qz = Math.max(o.z0, Math.min(o.z1, z));
      const dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
      if (d > 1e-4) { if (d < r) { px += (dx / d) * (r - d); pz += (dz / d) * (r - d); } }
      else {
        const e = [x - o.x0, o.x1 - x, z - o.z0, o.z1 - z], m = Math.min(...e);
        if (m === e[0]) px -= m + r; else if (m === e[1]) px += m + r; else if (m === e[2]) pz -= m + r; else pz += m + r;
      }
    } else {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), rr = r + o.r;
      if (d < rr && d > 1e-4) { px += (dx / d) * (rr - d); pz += (dz / d) * (rr - d); }
    }
  }
  return [px, pz];
}

/** The highest roof (or the ground, `ground`) under (x, z) that is at or below height y + step. */
export function floorUnder(x, z, y, ground, step = 0.6, skip = null) {
  let f = ground;
  for (const o of near(x, z, 0.5, tmp)) {
    if (o === skip || !o.box || o.top > y + step || o.top <= f) continue;
    if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) f = o.top;
  }
  return f;
}

/** The tallest thing within r of (x, z) (for the helicopter and wingsuit). */
export function topNear(x, z, r) {
  let t = 0;
  for (const o of near(x, z, r, tmp)) {
    if (o.box) { if (x + r >= o.x0 && x - r <= o.x1 && z + r >= o.z0 && z - r <= o.z1) t = Math.max(t, o.top); }
    else if (Math.hypot(x - o.x, z - o.z) < r + o.r) t = Math.max(t, o.top);
  }
  return t;
}
