// The suburbs: every city block outside downtown becomes a neighborhood of houses with front lawns,
// driveways and garages, plus a school (with school buses) and a construction site (with dump trucks).
import * as THREE from 'three';
import { BLOCKS, CURB, blockAt, CITY_LINES } from './layout.js?v=20261226b';
import { addBox, addCircle } from './collide.js?v=20261226b';
import { QB, buildHouse } from './houses.js?v=20261226b';
import { Geo, noiseTex, facade, signMesh, props, blockLamps } from './kit.js?v=20261226b';

export const SUB_SPECIAL = { school: [6, 10], construction: [10, 3], carcare: [3, 6], store: [9, 6] };      // (carcare.js builds that one)
const SW = 3;   // sidewalk width in the suburbs

const WALLS = [0xf2e8d5, 0xd9e4ec, 0xe8d3c0, 0xc9dbc5, 0xf0f0ea, 0xe6c9a8, 0xb9c7d8, 0xf4d8a6, 0xdcc6e0];
const ROOFS = [0x5a4a42, 0x3e4248, 0x7a3b2e, 0x4f5d6b, 0x6b5848, 0x394a3a];

export function buildSuburbs(group, R, { low, lotGeo }) {
  // the houses go into a mesh of each kind for every 2 x 2 blocks (so far ones cost little)
  const lawns = new Geo(), drives = new Geo(), chunks = new Map();
  const chunkOf = (b) => { const k = (b.i >> 1) * 100 + (b.j >> 1); let c = chunks.get(k); if (!c) chunks.set(k, c = { q: { w: new QB(), rf: new QB(), t: new QB(), g: new QB(), c: new QB(512) }, recs: [] }); return c; };
  const houses = [];
  const info = { parked: [], houses };
  const driveSpots = [], canSpots = [];

  for (const b of BLOCKS) {
    if (b.downtown) continue;
    blockLamps(b, false);
    const special = Object.entries(SUB_SPECIAL).find(([, [i, j]]) => i === b.i && j === b.j)?.[0];
    if (special) continue;
    lawns.flat(b.x0 + SW, b.z0 + SW, b.x1 - SW, b.z1 - SW, CURB + 0.015, 6);
    // north and south sides: houses facing the street, full width
    for (const side of ['n', 's', 'w', 'e']) {
      const alongX = side === 'n' || side === 's';
      const a0 = (alongX ? b.x0 : b.z0) + SW + (alongX ? 0 : 24), a1 = (alongX ? b.x1 : b.z1) - SW - (alongX ? 0 : 24);
      const len = a1 - a0; if (len < 12) continue;
      const n = Math.max(1, Math.floor(len / 17)), lot = len / n;
      for (let k = 0; k < n; k++) {
        const mid = a0 + lot * (k + 0.5);
        const w = Math.min(13, lot - 5) * (0.8 + R() * 0.2), d = 8.5 + R() * 3, h = R() < 0.35 ? 6 : 3.2;
        const garage = R() < 0.55 && lot - w > 7.5;
        const back = 6 + R() * 2;    // front yard depth
        // local frame: u along the street, v away from it (into the block)
        const edge = side === 'n' ? b.z0 + SW : side === 's' ? b.z1 - SW : side === 'w' ? b.x0 + SW : b.x1 - SW;
        const into = side === 'n' || side === 'w' ? 1 : -1;
        const gx = garage ? (R() < 0.5 ? -1 : 1) : 0;
        const hu = mid - gx * 3.2;     // house centre along the street (shifted when there's a garage)
        const v0 = edge + into * back, v1 = edge + into * (back + d);
        const toXZ = (u0, u1, va, vb) => alongX ? [u0, Math.min(va, vb), u1, Math.max(va, vb)] : [Math.min(va, vb), u0, Math.max(va, vb), u1];
        const [x0, z0, x1, z1] = toXZ(hu - w / 2, hu + w / 2, v0, v1);
        // (each house remembers its piece of the merged meshes, so a tornado can wreck it: damage.js)
        const chunk = chunkOf(b), q = chunk.q, rec = { n: houses.length, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, base: CURB, x0, z0, x1, z1, side, h, back, gs: gx * (side === 'n' || side === 'e' ? 1 : -1) };
        for (const k in q) rec[k] = [q[k].nv];
        const wallC = WALLS[Math.floor(R() * WALLS.length)], roofC = ROOFS[Math.floor(R() * ROOFS.length)];
        buildHouse(q, rec, wallC, roofC, low); chunk.recs.push(rec);
        for (const k in q) rec[k].push(q[k].nv);
        rec.boxes = [addBox(x0, z0, x1, z1, CURB + h + d * 0.35, 'house')];
        houses.push(rec);
        let driveU = hu + (w / 2 - 1.8) * (R() < 0.5 ? -1 : 1);
        if (garage) {
          const gu0 = gx > 0 ? hu + w / 2 : hu - w / 2 - 6, gu1 = gu0 + 6;
          const [gx0, gz0, gx1, gz1] = toXZ(gu0, gu1, v0 + into * 1.5, v0 + into * 8.5);
          rec.boxes.push(addBox(gx0, gz0, gx1, gz1, CURB + 3.2, 'garage'));
          driveU = (gu0 + gu1) / 2;
        }
        // driveway from the street to the house / garage
        const [dx0, dz0, dx1, dz1] = toXZ(driveU - 1.7, driveU + 1.7, edge - into * SW, v0 + into * (garage ? 1.5 : 0));
        drives.flat(dx0, dz0, dx1, dz1, CURB + 0.025, 4);
        // a spot to park a car on the driveway, nose toward the house (some get one, below)
        { const pv = edge + into * 3.2, facing = alongX ? (into > 0 ? 0 : Math.PI) : (into > 0 ? Math.PI / 2 : -Math.PI / 2);
          driveSpots.push(alongX ? { x: driveU, z: pv, facing } : { x: pv, z: driveU, facing });
          // a trash can at the curb beside the driveway
          const cu = driveU + 2.6, cv = edge - into * 0.9;
          canSpots.push(alongX ? { x: cu, z: cv } : { x: cv, z: cu }); }
        // a tree in the back yard and sometimes one out front
        const bt = v1 + into * (4 + R() * 6), bu = mid + (R() - 0.5) * lot * 0.6;
        if (R() < 0.8) props.trees.push(alongX ? [bu, bt, 0.8 + R() * 0.5] : [bt, bu, 0.8 + R() * 0.5]);
        if (R() < 0.3) { const fu = mid + (gx ? -gx : 1) * (w / 2 + 1), fv = edge + into * 3; props.trees.push(alongX ? [fu, fv, 0.6 + R() * 0.3] : [fv, fu, 0.6 + R() * 0.3]); }
      }
    }
  }

  // ----- school: a two-storey brick school, a bus lane in front, a playing field behind
  {
    const b = blockAt(...SUB_SPECIAL.school);
    const x0 = b.x0 + SW, z0 = b.z0 + SW, x1 = b.x1 - SW, z1 = b.z1 - SW, cx = (x0 + x1) / 2;
    lawns.flat(x0, z0, x1, z1, CURB + 0.015, 6);
    const mat = new THREE.MeshStandardMaterial({ map: facade({ wall: '#a14b38', glass: '#2e4057', frame: '#efe4cf', cols: 4, rows: 2, winW: 0.6, winH: 0.45, seed: 31 }), roughness: 0.85 });
    const g = new Geo(); const sz0 = z0 + 6, sz1 = z0 + 30;
    g.box(x0 + 6, CURB, sz0, x1 - 6, CURB + 8, sz1, 12, { top: false, tileV: 8 });
    group.add(g.mesh(mat));
    const r = new Geo(); r.box(x0 + 5.6, CURB + 8, sz0 - 0.4, x1 - 5.6, CURB + 8.6, sz1 + 0.4, 6);
    group.add(r.mesh(new THREE.MeshStandardMaterial({ color: 0x5f6368, roughness: 0.9 })));
    addBox(x0 + 6, sz0, x1 - 6, sz1, CURB + 8.6, 'school');
    const sign = signMesh('HILLSIDE ELEMENTARY', { w: 16, h: 1.8, bg: '#1d3557', fg: '#ffd23f' }); sign.position.set(cx, CURB + 6.6, sz1 + 0.06); group.add(sign);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.8), new THREE.MeshStandardMaterial({ color: 0x24384f, roughness: 0.3, metalness: 0.4 })); door.position.set(cx, CURB + 1.4, sz1 + 0.05); group.add(door);
    // bus lane: asphalt between the school and the street
    lotGeo.flat(x0, sz1 + 2, x1, z1, CURB + 0.02, 6);
    // a flag pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8, roughness: 0.3 })); pole.position.set(x0 + 4, CURB + 5, sz1 + 4); group.add(pole); addCircle(x0 + 4, sz1 + 4, 0.2, 10);
    info.school = { buses: [{ x: cx - 18, z: sz1 + 12, facing: Math.PI / 2 }, { x: cx + 6, z: sz1 + 12, facing: Math.PI / 2 }], x: cx, z: sz1 + 12 };
  }

  // ----- construction site: dirt, gravel piles, a steel frame going up and a tower crane
  {
    const b = blockAt(...SUB_SPECIAL.construction);
    const x0 = b.x0 + SW, z0 = b.z0 + SW, x1 = b.x1 - SW, z1 = b.z1 - SW, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const dirt = new Geo(); dirt.flat(x0, z0, x1, z1, CURB + 0.02, 8);
    group.add(dirt.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#8a6a48', 0.35, 128, 41), roughness: 1 }), { cast: false }));
    // dirt and rock piles to dig (dig.js makes them)
    const piles = [{ x: x0 + 10, z: z1 - 12, amount: 15, kind: 'dirt' }, { x: x0 + 26, z: z1 - 10, amount: 12, kind: 'rock' }, { x: x1 - 12, z: z1 - 13, amount: 15, kind: 'dirt' }];
    // steel frame (3 storeys) on the north half
    const steel = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6, metalness: 0.5 });
    const fg = new Geo();
    const fx0 = x0 + 8, fx1 = x1 - 8, fz0 = z0 + 6, fz1 = z0 + 28;
    for (let x = fx0; x <= fx1 + 0.1; x += (fx1 - fx0) / 5) for (let z = fz0; z <= fz1 + 0.1; z += (fz1 - fz0) / 3) { fg.box(x - 0.2, CURB, z - 0.2, x + 0.2, CURB + 12, z + 0.2, 4); addCircle(x, z, 0.3, CURB + 12); }
    for (const y of [4, 8, 12]) {
      for (let z = fz0; z <= fz1 + 0.1; z += (fz1 - fz0) / 3) fg.box(fx0, CURB + y - 0.35, z - 0.15, fx1, CURB + y, z + 0.15, 4);
      for (let x = fx0; x <= fx1 + 0.1; x += (fx1 - fx0) / 5) fg.box(x - 0.15, CURB + y - 0.35, fz0, x + 0.15, CURB + y, fz1, 4);
    }
    group.add(fg.mesh(steel));
    // tower crane
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: 0.5, metalness: 0.4 });
    const crane = new THREE.Group(); crane.position.set(x1 - 8, CURB, z0 + 34);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.6, 36, 1.6), yellow); mast.position.y = 18; crane.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 40), yellow); jib.position.set(0, 36.6, -12); crane.add(jib);
    const weight = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2, 3), new THREE.MeshStandardMaterial({ color: 0x777777 })); weight.position.set(0, 35.5, 7); crane.add(weight);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshStandardMaterial({ color: 0xf1c40f })); cab.position.set(1.6, 35, 0); crane.add(cab);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.05, 20, 0.05), new THREE.MeshStandardMaterial({ color: 0x222222 })); hook.position.set(0, 26, -26); crane.add(hook);
    crane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(crane);
    addBox(x1 - 8.8, z0 + 33.2, x1 - 7.2, z0 + 34.8, CURB + 37, 'crane');
    // orange barriers along the street sides
    const bar = new THREE.MeshStandardMaterial({ color: 0xff7f11, roughness: 0.6 });
    for (let x = x0 + 2; x < x1 - 2; x += 3) { if (Math.abs(x - cx) < 8) continue; const m = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 0.4), bar); m.position.set(x, CURB + 0.5, z1 - 0.5); group.add(m); addBox(x - 1.1, z1 - 0.7, x + 1.1, z1 - 0.3, CURB + 1, 'barrier'); }
    const sign = signMesh('CONSTRUCTION SITE', { w: 9, h: 1.4, bg: '#ff7f11', fg: '#111111' }); sign.position.set(cx, CURB + 2.4, z1 - 0.3); group.add(sign);
    info.construction = { trucks: [{ x: cx - 6, z: cz + 8, facing: 0 }, { x: cx + 6, z: cz + 8, facing: 0 }], mixer: { x: cx - 18, z: cz + 8, facing: 0 }, excavator: { x: cx + 16, z: cz + 8, facing: 0 }, piles, x: cx, z: cz + 8 };
  }

  // cars in about 70 of the driveways, spread all round the suburbs
  {
    const types = ['suv', 'pickup', 'van', 'sports', 'suv', 'pickup', 'moto', 'van'];
    const pick = driveSpots.map((s) => [R(), s]).sort((a, b) => a[0] - b[0]).slice(0, 70).map(([, s]) => s);
    for (const s of pick) info.parked.push({ ...s, type: types[Math.floor(R() * types.length)] });
  }
  // green trash cans at about 70 curbs (the garbage truck picks them up)
  {
    const pick = canSpots.map((s) => [R(), s]).sort((a, b) => a[0] - b[0]).slice(0, 70).map(([, s]) => s);
    const geo = new THREE.CylinderGeometry(0.33, 0.28, 1.05, 10).translate(0, 0.52, 0);
    const lid = new THREE.CylinderGeometry(0.36, 0.36, 0.08, 10).translate(0, 1.07, 0);
    const body = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.6 }), pick.length);
    const top = new THREE.InstancedMesh(lid, new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.6 }), pick.length);
    const m4 = new THREE.Matrix4();
    pick.forEach((s, k) => { m4.makeTranslation(s.x, CURB, s.z); body.setMatrixAt(k, m4); top.setMatrixAt(k, m4); });
    body.castShadow = top.castShadow = true; group.add(body, top);
    info.cans = { list: pick.map((s) => ({ ...s, gone: 0 })), meshes: [body, top] };
  }
  // vans and SUVs parked at the curb on a few streets (and a couple of garbage trucks and an ice cream truck)
  const small = CITY_LINES.filter((L) => L.w < 16);
  let curbN = 0;
  for (let k = 0; k < 14; k++) {
    const L = small[Math.floor(R() * small.length)], other = CITY_LINES[Math.floor(R() * (CITY_LINES.length - 1))];
    const along = other.c + other.w / 2 + 12 + R() * 50;
    const side = R() < 0.5 ? 1 : -1, axis = R() < 0.5 ? 'x' : 'z';
    const off = side * (L.w / 2 - 1.4);
    const facing = axis === 'x' ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side > 0 ? Math.PI : 0);
    const spot = axis === 'x' ? { x: along, z: L.c + off, facing } : { x: L.c + off, z: along, facing };
    if (Math.abs(spot.x) < 236 && Math.abs(spot.z) < 236) continue;   // not downtown
    const cn = curbN++;
    info.parked.push({ ...spot, type: cn === 0 || cn === 4 ? 'garbage' : cn === 7 ? 'icecream' : R() < 0.5 ? 'van' : 'suv' });
  }

  group.add(lawns.mesh(new THREE.MeshStandardMaterial({ map: (() => { const t = noiseTex('#6fa24c', 0.22, 128, 17); return t; })(), roughness: 1 }), { cast: false }));
  group.add(drives.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#c9c6be', 0.1, 64, 19), roughness: 0.9 }), { cast: false }));
  // what houses are made of (surfaces.js draws the boards, bricks, shingles and the rooms behind the glass)
  const M = (surf, o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }); m.userData.surf = surf; return m; };
  const mats = { w: M('house', { shadowSide: THREE.DoubleSide }), rf: M('shingle', { roughness: 0.93, shadowSide: THREE.DoubleSide }), t: M('plain', { roughness: 0.55 }), g: M('window', { roughness: 0.05 }), c: M('concrete') };
  info.houseMats = mats; info.houseChunks = [];
  for (const c of chunks.values()) {
    c.m = {}; for (const k in c.q) { if (!c.q[k].nv) continue; const m = c.m[k] = c.q[k].mesh(mats[k], k !== 'g' && k !== 'c'); group.add(m); }
    for (const r of c.recs) r.mesh = c.m;
    c.q = null; info.houseChunks.push(c);
  }
  return info;
}
