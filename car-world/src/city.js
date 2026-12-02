// The city: a 5 × 5 grid of downtown blocks with roads between them. Tall glass towers in the middle,
// shorter brick and concrete buildings toward the edges, a town square park in the centre, a police
// station, a fire station and the car lot where you start. Everything outside the city is grass and
// trees for now (phase 2 adds the neighborhoods and the countryside).
//
// Also exports what the cars bump into: `colliders` (boxes for buildings, circles for poles and trees)
// and `groundHeight(x, z)` (sidewalks are a curb higher than the road).
import * as THREE from 'three';

export const N = 5;               // blocks per side
export const BLOCK = 72;          // block size (m)
export const ROAD = 16;           // road width (m): two lanes each way
export const CELL = BLOCK + ROAD;
export const HALF = (N * BLOCK + (N + 1) * ROAD) / 2;   // 228: outer edge of the outer roads
export const EDGE = 330;          // the world ends here (a hedge)
export const CURB = 0.15;
const WALK = 4.5;                 // sidewalk width

/** Centre line of road k (0..N), on either axis. */
export const roadAt = (k) => -HALF + ROAD / 2 + k * CELL;
/** Block i's near edge (0..N-1). */
const blockAt = (i) => -HALF + ROAD + i * CELL;

export const colliders = { boxes: [], circles: [] };
const box = (x0, z0, x1, z1, tag) => colliders.boxes.push({ x0, z0, x1, z1, tag });
const circle = (x, z, r) => colliders.circles.push({ x, z, r });

/** Height of the ground (road 0, sidewalks and lots a curb higher). */
export function groundHeight(x, z) {
  if (Math.abs(x) > HALF || Math.abs(z) > HALF) return 0;
  const u = x + HALF - ROAD, v = z + HALF - ROAD;
  const iu = Math.floor(u / CELL), iv = Math.floor(v / CELL);
  if (iu < 0 || iv < 0 || iu >= N || iv >= N) return 0;
  return (u - iu * CELL < BLOCK && v - iv * CELL < BLOCK) ? CURB : 0;
}

// special blocks (column, row): row 0 is north (-z)
export const SPECIAL = {
  park: [2, 2],
  police: [1, 2],
  fire: [3, 2],
  lot: [2, 3],
};
const isSpecial = (i, j) => Object.values(SPECIAL).some(([a, b]) => a === i && b === j);

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- geometry builder: boxes with world-scaled UVs (so window grids line up on every building)
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, n, w, h) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let q = 0; q < 4; q++) this.n.push(...n);
    this.uv.push(0, 0, w, 0, w, h, 0, h);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Sides tiled every `tile` m (u along the wall, v up), top tiled every `tile` too. */
  box(x0, y0, z0, x1, y1, z1, tile = 14, { sides = true, top = true, vOff = 0 } = {}) {
    const w = (x1 - x0) / tile, d = (z1 - z0) / tile, h = (y1 - y0) / tile;
    if (sides) {
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], w, h);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], w, h);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], d, h);
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], d, h);
    }
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], w, d);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- textures drawn in code
function canvasTex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A 4 × 4 window grid (4 bays × 4 floors = one 14 m tile). */
function facade({ wall, glass, frame, cols = 4, rows = 4, winW = 0.62, winH = 0.55, mullion = false, seed = 1 }) {
  const r = rng(seed);
  return canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    const cw = W / cols, ch = H / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ww = cw * winW, wh = ch * winH;
      const x0 = x * cw + (cw - ww) / 2, y0 = y * ch + (ch - wh) / 2;
      if (frame) { g.fillStyle = frame; g.fillRect(x0 - 3, y0 - 3, ww + 6, wh + 6); }
      const k = 0.75 + r() * 0.5;
      const c = new THREE.Color(glass).multiplyScalar(k);
      const grad = g.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
      grad.addColorStop(0, '#' + c.clone().multiplyScalar(1.35).getHexString());
      grad.addColorStop(1, '#' + c.getHexString());
      g.fillStyle = grad; g.fillRect(x0, y0, ww, wh);
      if (mullion) { g.fillStyle = frame || wall; g.fillRect(x0 + ww / 2 - 1, y0, 2, wh); }
    }
  });
}

function noiseTex(base, spread, size = 256, seed = 7) {
  const r = rng(seed);
  return canvasTex(size, size, (g, W, H) => {
    const img = g.createImageData(W, H);
    const c = new THREE.Color(base);
    for (let i = 0; i < W * H; i++) {
      const k = 1 + (r() - 0.5) * spread;
      img.data[i * 4] = Math.min(255, c.r * 255 * k); img.data[i * 4 + 1] = Math.min(255, c.g * 255 * k); img.data[i * 4 + 2] = Math.min(255, c.b * 255 * k); img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
}

/** A sign with big letters (returns a mesh facing +z). */
export function signMesh(text, { w = 8, h = 1.6, bg = '#1d3557', fg = '#ffffff', font = 'bold 96px system-ui, sans-serif' } = {}) {
  const t = canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = parseInt(font.match(/(\d+)px/)[1], 10);
    while (g.measureText(text).width > W * 0.9 && size > 10) { size -= 4; g.font = font.replace(/\d+px/, size + 'px'); }
    g.fillText(text, W / 2, H / 2 + 4);
  }, { repeat: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
  return m;
}

// ---------- the city
export function buildCity(scene, { low = false } = {}) {
  const R = rng(20261201);
  const group = new THREE.Group();
  scene.add(group);

  // building styles: tall glass towers downtown, brick and concrete further out
  const styles = [
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#7f8c99', glass: '#5d86b5', frame: '#cfd6de', winW: 0.92, winH: 0.84, seed: 3 }), metalness: 0.55, roughness: 0.18 }), tall: true },
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#2c3e50', glass: '#4f9aa8', winW: 0.94, winH: 0.8, mullion: true, frame: '#20303d', seed: 4 }), metalness: 0.6, roughness: 0.15 }), tall: true },
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#d9d2c3', glass: '#3c5a78', frame: '#b8ae9a', cols: 4, winW: 0.5, winH: 0.6, seed: 5 }), metalness: 0.1, roughness: 0.7 }), tall: true },
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#9b4a35', glass: '#2e3e52', frame: '#e8e0d0', winW: 0.42, winH: 0.58, seed: 6 }), roughness: 0.85 }), tall: false },
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#c9b48a', glass: '#33475e', frame: '#8c7a5a', winW: 0.46, winH: 0.55, seed: 8 }), roughness: 0.8 }), tall: false },
    { mat: new THREE.MeshStandardMaterial({ map: facade({ wall: '#b6bcc4', glass: '#2d4a66', frame: '#ffffff', winW: 0.7, winH: 0.5, seed: 9 }), roughness: 0.6, metalness: 0.15 }), tall: false },
  ];
  const geos = styles.map(() => new Geo());
  const roofGeo = new Geo();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.95 });

  // ground: grass everywhere, asphalt over the city, raised sidewalks around each block
  const grassTex = noiseTex('#6e9a4b', 0.25, 128, 11); grassTex.repeat.set(160, 160);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; group.add(grass);
  const asphaltTex = noiseTex('#45484d', 0.22, 256, 12); asphaltTex.repeat.set(60, 60);
  const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), asphaltMat);
  road.rotation.x = -Math.PI / 2; road.position.y = 0.01; road.receiveShadow = true; group.add(road);

  const walkTex = noiseTex('#b9b6ae', 0.12, 128, 13); walkTex.repeat.set(1, 1);
  const walkGeo = new Geo(), lawnGeo = new Geo(), lotGeo = new Geo();
  const parkMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 });

  // lane paint: double yellow down the middle of every road, crosswalks at every corner
  const paint = [];   // [x, z, w, d, color]
  for (let k = 0; k <= N; k++) {
    const c = roadAt(k);
    for (let i = 0; i < N; i++) {
      const a = blockAt(i) + 3, b = blockAt(i) + BLOCK - 3;
      for (const off of [-0.18, 0.18]) {
        paint.push([c + off, (a + b) / 2, 0.14, b - a, 0xf2c230]);   // north-south road
        paint.push([(a + b) / 2, c + off, b - a, 0.14, 0xf2c230]);   // east-west road
      }
      // white dashes between lanes
      for (let s = a + 2; s < b - 3; s += 9) {
        for (const lane of [-ROAD / 4, ROAD / 4]) {
          paint.push([c + lane, s + 1.5, 0.14, 3, 0xffffff]);
          paint.push([s + 1.5, c + lane, 3, 0.14, 0xffffff]);
        }
      }
    }
    // crosswalk stripes on each side of each intersection
    for (let m = 0; m <= N; m++) {
      const c2 = roadAt(m);
      for (const side of [-1, 1]) {
        const off = side * (ROAD / 2 + 1.6);
        for (let s = -ROAD / 2 + 1.2; s < ROAD / 2 - 0.5; s += 1.5) {
          paint.push([c + s, c2 + off, 0.75, 2.6, 0xffffff]);
          paint.push([c2 + off, c + s, 2.6, 0.75, 0xffffff]);
        }
      }
    }
  }
  const pGeo = new THREE.PlaneGeometry(1, 1); pGeo.rotateX(-Math.PI / 2);
  const pMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const paintMesh = new THREE.InstancedMesh(pGeo, pMat, paint.length);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  paint.forEach(([x, z, w, d, c], i) => {
    mtx.makeScale(w, 1, d); mtx.setPosition(x, 0.025, z);
    paintMesh.setMatrixAt(i, mtx); paintMesh.setColorAt(i, col.set(c));
  });
  paintMesh.receiveShadow = true; group.add(paintMesh);

  // props collected for instancing
  const lamps = [], trees = [];

  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = blockAt(i), z0 = blockAt(j), x1 = x0 + BLOCK, z1 = z0 + BLOCK;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // curb + sidewalk slab
    walkGeo.box(x0, 0, z0, x1, CURB, z1, 6);
    // street lamps on the corners and half way along each side
    for (const [lx, lz, f] of [[x0 + 1, z0 + 1, 0], [x1 - 1, z0 + 1, 0], [x0 + 1, z1 - 1, 0], [x1 - 1, z1 - 1, 0], [cx, z0 + 1, Math.PI], [cx, z1 - 1, 0], [x0 + 1, cz, -Math.PI / 2], [x1 - 1, cz, Math.PI / 2]]) lamps.push([lx, lz, f]);
    // a row of street trees on the outer sidewalks of every block
    for (const [ax, az, bx, bz] of [[x0 + 2.2, z0 + 2.2, x1 - 2.2, z0 + 2.2], [x0 + 2.2, z1 - 2.2, x1 - 2.2, z1 - 2.2]]) {
      for (let t = 0.17; t < 0.9; t += 0.33) if (R() < 0.7) trees.push([ax + (bx - ax) * t, az + (bz - az) * t, 0.7 + R() * 0.3]);
    }

    if (isSpecial(i, j)) continue;
    // lots: split the block (inside the sidewalk) into 1–3 by 1–2 buildings
    const d = Math.hypot(cx, cz) / HALF;   // 0 downtown … ~1.3 at the corners
    const tall = d < 0.75;
    const nx = 1 + Math.floor(R() * (tall ? 2 : 3)), nz = 1 + Math.floor(R() * 2);
    const ix0 = x0 + WALK, iz0 = z0 + WALK, iw = (BLOCK - 2 * WALK) / nx, id = (BLOCK - 2 * WALK) / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const gap = 1.5;
      const bx0 = ix0 + a * iw + (a ? gap / 2 : 0), bx1 = ix0 + (a + 1) * iw - (a < nx - 1 ? gap / 2 : 0);
      const bz0 = iz0 + b * id + (b ? gap / 2 : 0), bz1 = iz0 + (b + 1) * id - (b < nz - 1 ? gap / 2 : 0);
      let h = tall ? (150 - 140 * d) * (0.55 + R() * 0.6) : 10 + R() * 22;
      h = Math.max(10, Math.round(h / 3.5) * 3.5);
      const sIdx = tall && h > 30 ? Math.floor(R() * 3) : 3 + Math.floor(R() * 3);
      const g = geos[sIdx];
      const y0 = CURB;
      if (tall && h > 60 && R() < 0.6) {
        // podium + setback tower
        const ph = 14;
        g.box(bx0, y0, bz0, bx1, y0 + ph, bz1, 14, { top: false });
        roofGeo.box(bx0, y0 + ph, bz0, bx1, y0 + ph + 0.01, bz1, 14, { sides: false });
        const inset = Math.min(bx1 - bx0, bz1 - bz0) * 0.18;
        g.box(bx0 + inset, y0 + ph, bz0 + inset, bx1 - inset, y0 + h, bz1 - inset, 14, { top: false });
        roofGeo.box(bx0 + inset, y0 + h, bz0 + inset, bx1 - inset, y0 + h + 0.01, bz1 - inset, 14, { sides: false });
        roofBits(roofGeo, bx0 + inset, bz0 + inset, bx1 - inset, bz1 - inset, y0 + h, R);
      } else {
        g.box(bx0, y0, bz0, bx1, y0 + h, bz1, 14, { top: false });
        roofGeo.box(bx0, y0 + h - 0.6, bz0, bx1, y0 + h + 0.6, bz1, 14);   // parapet band
        roofBits(roofGeo, bx0, bz0, bx1, bz1, y0 + h + 0.6, R);
      }
      box(bx0, bz0, bx1, bz1, 'building');
    }
  }

  // ----- town square park (centre)
  {
    const [i, j] = SPECIAL.park; const x0 = blockAt(i) + WALK, z0 = blockAt(j) + WALK, x1 = blockAt(i) + BLOCK - WALK, z1 = blockAt(j) + BLOCK - WALK;
    lawnGeo.box(x0, CURB, z0, x1, CURB + 0.02, z1, 6, { sides: false });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let t = 0; t < 26; t++) {
      const a = R() * Math.PI * 2, r = 12 + R() * 16;
      trees.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, 0.9 + R() * 0.6]);
    }
    // fountain
    const stone = new THREE.MeshStandardMaterial({ color: 0xc8c2b4, roughness: 0.8 });
    const water = new THREE.MeshStandardMaterial({ color: 0x4f9bd0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.3, 0.8, 32), stone); basin.position.set(cx, CURB + 0.4, cz);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 0.1, 32), water); pool.position.set(cx, CURB + 0.72, cz);
    const col1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 2.4, 16), stone); col1.position.set(cx, CURB + 1.6, cz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2, 1.2, 0.4, 24), stone); top.position.set(cx, CURB + 2.8, cz);
    for (const m of [basin, pool, col1, top]) { m.castShadow = m.receiveShadow = true; group.add(m); }
    circle(cx, cz, 6.3);
    const s = signMesh('TOWN SQUARE', { w: 7, h: 1.2, bg: '#2d6a4f' }); s.position.set(cx, CURB + 1.2, z1 - 0.3); group.add(s);
    const post = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.4, 0.2), stone); post.position.set(cx, CURB + 1.2, z1 - 0.42); group.add(post);
    box(cx - 3.6, z1 - 0.6, cx + 3.6, z1 - 0.2, 'sign');
  }

  // ----- police station (west of the square) and fire station (east)
  const stations = {};
  for (const kind of ['police', 'fire']) {
    const [i, j] = SPECIAL[kind]; const x0 = blockAt(i) + WALK, z0 = blockAt(j) + WALK, x1 = blockAt(i) + BLOCK - WALK, z1 = blockAt(j) + BLOCK - WALK;
    // building across the north half; a parking apron in front (south)
    const bz1 = z0 + 30;
    const mat = kind === 'police'
      ? new THREE.MeshStandardMaterial({ map: facade({ wall: '#cfd6de', glass: '#29496b', frame: '#1d3557', winW: 0.55, winH: 0.5, seed: 21 }), roughness: 0.6 })
      : new THREE.MeshStandardMaterial({ map: facade({ wall: '#a63a2b', glass: '#2b3440', frame: '#efe6d6', winW: 0.45, winH: 0.55, seed: 22 }), roughness: 0.85 });
    const g = new Geo(); g.box(x0, CURB, z0, x1, CURB + 12, bz1, 14, { top: false });
    roofGeo.box(x0, CURB + 11.4, z0, x1, CURB + 12.6, bz1, 14);
    const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; group.add(m);
    box(x0, z0, x1, bz1, kind);
    lotGeo.box(x0, CURB, bz1, x1, CURB + 0.02, z1, 6, { sides: false });
    const cx = (x0 + x1) / 2;
    const sign = signMesh(kind === 'police' ? 'POLICE' : 'FIRE STATION 1', { w: 14, h: 2.2, bg: kind === 'police' ? '#1d3557' : '#7a1d14' });
    sign.position.set(cx, CURB + 9.6, bz1 + 0.06); group.add(sign);
    if (kind === 'fire') {
      // two big garage doors
      for (const dx of [-8, 8]) {
        const door = new THREE.Mesh(new THREE.PlaneGeometry(6, 5.6), new THREE.MeshStandardMaterial({ map: canvasTex(64, 128, (gg, W, H) => { gg.fillStyle = '#d8d8d8'; gg.fillRect(0, 0, W, H); gg.fillStyle = '#9aa0a6'; for (let y = 0; y < H; y += 10) gg.fillRect(0, y, W, 2); gg.fillStyle = '#5e7a96'; gg.fillRect(6, 30, W - 12, 18); }, { repeat: false }), roughness: 0.5, metalness: 0.3 }));
        door.position.set(cx + dx, CURB + 2.8, bz1 + 0.05); group.add(door);
      }
    } else {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), new THREE.MeshStandardMaterial({ color: 0x24384f, roughness: 0.2, metalness: 0.5 }));
      door.position.set(cx, CURB + 1.6, bz1 + 0.05); group.add(door);
    }
    stations[kind] = { x: cx, z: bz1 + 9, facing: 0 };
  }

  // ----- car lot (south of the square): open asphalt with painted spaces, where you start
  let lotInfo;
  {
    const [i, j] = SPECIAL.lot; const x0 = blockAt(i) + WALK, z0 = blockAt(j) + WALK, x1 = blockAt(i) + BLOCK - WALK, z1 = blockAt(j) + BLOCK - WALK;
    lotGeo.box(x0, CURB, z0, x1, CURB + 0.02, z1, 6, { sides: false });
    const cx = (x0 + x1) / 2;
    // parking-space lines facing north (towards the square)
    const spaces = [];
    const lines = [];
    for (let s = 0; s < 6; s++) {
      const x = x0 + 6 + s * 9.5;
      lines.push([x - 4.75, z0 + 18, 0.15, 11]);
      spaces.push({ x, z: z0 + 18, facing: 0 });   // nose facing south, toward where you start
    }
    lines.push([x0 + 6 + 5.5 * 9.5, z0 + 18, 0.15, 11]);
    const lm = new THREE.InstancedMesh(pGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), lines.length);
    lines.forEach(([x, z, w, d], k) => { mtx.makeScale(w, 1, d); mtx.setPosition(x, CURB + 0.04, z); lm.setMatrixAt(k, mtx); });
    group.add(lm);
    const sign = signMesh('CAR LOT · PICK A RIDE', { w: 12, h: 1.8, bg: '#e5383b' });
    sign.position.set(cx, CURB + 4.2, z0 + 4.1); group.add(sign);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.6, metalness: 0.4 });
    for (const dx of [-5.5, 5.5]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.3, 8), legMat); leg.position.set(cx + dx, CURB + 1.65, z0 + 4); group.add(leg); circle(cx + dx, z0 + 4, 0.3); }
    lotInfo = { spaces, start: { x: cx, z: z0 + 34, facing: Math.PI } };
  }

  // merge the building geometry into one mesh per style
  geos.forEach((g, k) => { if (!g.p.length) return; const m = new THREE.Mesh(g.build(), styles[k].mat); m.castShadow = m.receiveShadow = true; group.add(m); });
  const roofs = new THREE.Mesh(roofGeo.build(), roofMat); roofs.castShadow = roofs.receiveShadow = true; group.add(roofs);
  const walks = new THREE.Mesh(walkGeo.build(), new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.9 })); walks.receiveShadow = true; group.add(walks);
  const lawns = new THREE.Mesh(lawnGeo.build(), parkMat); lawns.receiveShadow = true; group.add(lawns);
  const lots = new THREE.Mesh(lotGeo.build(), asphaltMat); lots.receiveShadow = true; group.add(lots);

  // trees outside the city, thinning out toward the hedge
  for (let t = 0; t < (low ? 260 : 520); t++) {
    const a = R() * Math.PI * 2, r = HALF + 12 + R() * (EDGE - HALF - 16);
    const x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r * 1.2;
    if (Math.abs(x) < HALF + 8 && Math.abs(z) < HALF + 8) continue;
    if (Math.abs(x) > EDGE - 4 || Math.abs(z) > EDGE - 4) continue;
    trees.push([x, z, 1 + R() * 0.8]);
  }
  addLamps(group, lamps);
  addTrees(group, trees, R);
  addHedgeAndHills(group, R);

  return { group, stations, lot: lotInfo };
}

/** Air-conditioning boxes and a stair hut on a roof. */
function roofBits(g, x0, z0, x1, z1, y, R) {
  const w = x1 - x0, d = z1 - z0;
  const n = 1 + Math.floor(R() * 3);
  for (let k = 0; k < n; k++) {
    const bw = 2 + R() * 3, bd = 2 + R() * 3, bh = 1.2 + R() * 2.5;
    const bx = x0 + 1.5 + R() * Math.max(0.1, w - bw - 3), bz = z0 + 1.5 + R() * Math.max(0.1, d - bd - 3);
    g.box(bx, y, bz, bx + bw, y + bh, bz + bd, 6);
  }
}

function addLamps(group, lamps) {
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 7, 8); pole.translate(0, 3.5, 0);
  const arm = new THREE.BoxGeometry(0.12, 0.12, 2); arm.translate(0, 6.9, 0.95);
  const head = new THREE.BoxGeometry(0.45, 0.18, 0.8); head.translate(0, 6.85, 1.9);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4249, roughness: 0.5, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c4, emissiveIntensity: 0.3 });
  const meshes = [[pole, poleMat], [arm, poleMat], [head, headMat]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, lamps.length); im.castShadow = true; group.add(im); return im; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  lamps.forEach(([x, z]) => circle(x, z, 0.3));
  // point each arm out over the road (by which side of the block the lamp stands on)
  lamps.forEach(([x, z], i) => {
    const u = ((x + HALF - ROAD) % CELL + CELL) % CELL, v = ((z + HALF - ROAD) % CELL + CELL) % CELL;
    const nearW = u < 2, nearE = u > BLOCK - 2, nearN = v < 2, nearS = v > BLOCK - 2;
    let a = 0;
    if (nearN) a = Math.PI; else if (nearS) a = 0; else if (nearW) a = -Math.PI / 2; else if (nearE) a = Math.PI / 2;
    q.setFromAxisAngle(up, a); m4.compose(new THREE.Vector3(x, CURB, z), q, one);
    meshes.forEach((im) => im.setMatrixAt(i, m4));
  });
}

function addTrees(group, trees, R) {
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 3, 6); trunk.translate(0, 1.5, 0);
  const crown = new THREE.IcosahedronGeometry(2.2, 0); crown.translate(0, 4.4, 0);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }), trees.length);
  const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), trees.length);
  tm.castShadow = cm.castShadow = true; cm.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  const greens = [0x4f7d3a, 0x5e8f3e, 0x3f6e35, 0x6b9a44, 0x557f2f];
  trees.forEach(([x, z, s], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
    m4.compose(new THREE.Vector3(x, groundHeight(x, z), z), q, new THREE.Vector3(s, s * (0.9 + R() * 0.3), s));
    tm.setMatrixAt(i, m4); cm.setMatrixAt(i, m4);
    cm.setColorAt(i, c.set(greens[Math.floor(R() * greens.length)]));
    circle(x, z, 0.35 * s);
  });
  group.add(tm, cm);
}

function addHedgeAndHills(group, R) {
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3f6b32, roughness: 1 });
  const E = EDGE;
  for (const [x, z, w, d] of [[0, -E, 2 * E + 3, 3], [0, E, 2 * E + 3, 3], [-E, 0, 3, 2 * E + 3], [E, 0, 3, 2 * E + 3]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), hedgeMat); m.position.set(x, 1.2, z); m.castShadow = m.receiveShadow = true; group.add(m);
    box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 'hedge');
  }
  // mountains all the way round in the distance (it's Utah)
  const mtnMat = new THREE.MeshStandardMaterial({ color: 0x7d8a96, roughness: 1, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.9, flatShading: true });
  for (let k = 0; k < 34; k++) {
    const a = (k / 34) * Math.PI * 2 + R() * 0.1, r = 1250 + R() * 300, h = 160 + R() * 340, w = 260 + R() * 260;
    const g = new THREE.ConeGeometry(w, h, 5 + Math.floor(R() * 3), 1); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mtnMat); m.position.set(Math.cos(a) * r, -10, Math.sin(a) * r); m.rotation.y = R() * 6; group.add(m);
    if (h > 300) { const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.3, h * 0.3, m.geometry.parameters.radialSegments, 1), snowMat); cap.position.set(m.position.x, -10 + h * 0.85 + 0.5, m.position.z); cap.rotation.y = m.rotation.y; group.add(cap); }
  }
}
