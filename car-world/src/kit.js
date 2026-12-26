// Building blocks shared by the city, the suburbs and the countryside: a geometry builder with
// world-scaled UVs (so window grids line up on every wall), textures drawn in code, signs, and the
// instanced trees and street lamps.
import * as THREE from 'three';
import { groundHeight, CURB } from './layout.js?v=20261226b';
import { addCircle } from './collide.js?v=20261226b';

export function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Collects quads / triangles (optionally with a colour each) into one BufferGeometry. */
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = null; this.col = null; }
  /** Colour for the next faces (turns on vertex colours for this geometry). */
  color(hex) { this.col = new THREE.Color(hex); if (!this.c) this.c = new Array(this.p.length).fill(1); return this; }
  _cols(n) { if (this.c) for (let k = 0; k < n; k++) this.c.push(this.col.r, this.col.g, this.col.b); }
  quad(a, b, c, d, n, w, h, u0 = 0, v0 = 0) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let q = 0; q < 4; q++) this.n.push(...n);
    this.uv.push(u0, v0, u0 + w, v0, u0 + w, v0 + h, u0, v0 + h);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    this._cols(4);
  }
  tri(a, b, c, n, uvs = [0, 0, 1, 0, 0.5, 1]) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c);
    for (let q = 0; q < 3; q++) this.n.push(...n);
    this.uv.push(...uvs);
    this.i.push(k, k + 1, k + 2);
    this._cols(3);
  }
  /** A box: sides tiled every `tile` m across and `tileV` m up; the top tiled every `tile`. */
  box(x0, y0, z0, x1, y1, z1, tile = 14, { sides = true, top = true, tileV = tile } = {}) {
    const w = (x1 - x0) / tile, d = (z1 - z0) / tile, h = (y1 - y0) / tileV;
    if (sides) {
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], w, h);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], w, h);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], d, h);
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], d, h);
    }
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], w, d);
  }
  /** A flat rectangle on the ground at height y (UVs every `tile` m). */
  flat(x0, z0, x1, z1, y, tile = 6) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], (x1 - x0) / tile, (z1 - z0) / tile, x0 / tile, -z1 / tile);
  }
  get empty() { return this.p.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = receive; return m;
  }
}

export function canvasTex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A wall of windows (cols × rows per texture tile): surfaces.js draws it, with a room behind every window. */
export function facade({ wall, glass, frame, cols = 4, rows = 4, winW = 0.62, winH = 0.55, mullion = false, brick = false, cell = null }) {
  const t = new THREE.Texture(); t.userData.facade = { wall, glass, frame, cols, rows, winW, winH, mullion, brick, cell };
  return t;
}

/** A ground surface (grass, asphalt, concrete, dirt: surfaces.js works out which from the colour and draws it). */
export function noiseTex(base) { const t = new THREE.Texture(); t.userData.noise = base; return t; }

/** Crop rows (stripes across the texture). */
export function rowsTex(ground, row, { n = 8, rowW = 0.45, spread = 0.25, seed = 3 } = {}) {
  const r = rng(seed);
  return canvasTex(128, 128, (g, W, H) => {
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(row).multiplyScalar(0.85 + r() * spread);
      g.fillStyle = '#' + c.getHexString();
      g.fillRect(0, (i + (1 - rowW) / 2) * H / n, W, rowW * H / n);
    }
    // speckle
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * W, r() * H, 2, 2); }
  });
}

/** A sign with big letters (a plane facing +z). */
export function signMesh(text, { w = 8, h = 1.6, bg = '#1d3557', fg = '#ffffff', font = 'bold 96px system-ui, sans-serif' } = {}) {
  const t = canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = parseInt(font.match(/(\d+)px/)[1], 10);
    while (g.measureText(text).width > W * 0.9 && size > 10) { size -= 4; g.font = font.replace(/\d+px/, size + 'px'); }
    g.fillText(text, W / 2, H / 2 + 4);
  }, { repeat: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
}

/** A round helipad: big H in a circle, on the ground at (x, y, z). */
export function helipad(group, x, y, z, r = 9) {
  const t = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#3b3f45'; g.beginPath(); g.arc(W / 2, H / 2, W / 2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 12; g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 14, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffffff'; g.font = '900 150px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', W / 2, H / 2 + 8);
  }, { repeat: false });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.03, z); m.receiveShadow = true;
  group.add(m);
}

// ---------- instanced props (collected while building, drawn at the end)
export const props = { trees: [], lamps: [], bales: [] };

export function addLamps(group) {
  const lamps = props.lamps;
  const pole = new THREE.LatheGeometry([[0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.15, 0.7], [0.105, 0.8], [0.075, 6.3], [0.07, 6.5]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  const arm = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 6.4, 0), new THREE.Vector3(0, 7.15, 0.35), new THREE.Vector3(0, 7.0, 1.75)), 12, 0.05, 8);
  const head = new THREE.SphereGeometry(1, 16, 8).scale(0.2, 0.08, 0.45).translate(0, 6.95, 1.95);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4249, roughness: 0.5, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c4, emissiveIntensity: 0.3 });
  props.lampHeadMat = headMat;        // (daynight.js turns them up at night)
  const lampItems = [];
  props.lampInfo = { items: lampItems, meshes: null };
  const meshes = [[pole, poleMat], [arm, poleMat], [head, headMat]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, lamps.length); im.castShadow = true; group.add(im); return im; });
  props.lampInfo.meshes = meshes;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  lamps.forEach(([x, z, a], i) => {
    q.setFromAxisAngle(up, a);
    m4.compose(new THREE.Vector3(x, CURB, z), q, one);
    meshes.forEach((im) => im.setMatrixAt(i, m4));
    lampItems.push({ x, z, i, m: m4.clone(), c: addCircle(x, z, 0.3, 8) });
  });
}

/** Lamps on a block's corners (arms out over the roads), and optionally half way along each side. */
export function blockLamps(b, mid = true) {
  const { x0, z0, x1, z1 } = b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const L = props.lamps;
  L.push([x0 + 1, z0 + 1, Math.PI], [x1 - 1, z0 + 1, Math.PI], [x0 + 1, z1 - 1, 0], [x1 - 1, z1 - 1, 0]);
  if (mid) L.push([cx, z0 + 1, Math.PI], [cx, z1 - 1, 0], [x0 + 1, cz, -Math.PI / 2], [x1 - 1, cz, Math.PI / 2]);
}
