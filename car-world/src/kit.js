// Building blocks shared by the city, the suburbs and the countryside: a geometry builder with
// world-scaled UVs (so window grids line up on every wall), textures drawn in code, signs, and the
// instanced trees and street lamps.
import * as THREE from 'three';
import { groundHeight, CURB } from './layout.js?v=830becd';
import { addCircle } from './collide.js?v=830becd';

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

/** A grid of windows (cols × rows per texture tile). */
export function facade({ wall, glass, frame, cols = 4, rows = 4, winW = 0.62, winH = 0.55, mullion = false, seed = 1 }) {
  const r = rng(seed);
  // the same windows, some lit (for night: daynight.js uses it as the glow map)
  const lit = rng(seed + 100);
  const glow = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const cw = W / cols, ch = H / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (lit() > 0.55) continue;
      const ww = cw * winW, wh = ch * winH, x0 = x * cw + (cw - ww) / 2, y0 = y * ch + (ch - wh) / 2;
      const b = 0.6 + lit() * 0.4; g.fillStyle = `rgb(${255 * b},${235 * b},${190 * b})`; g.fillRect(x0, y0, ww, wh);
    }
  });
  const tex = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    const cw = W / cols, ch = H / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ww = cw * winW, wh = ch * winH;
      const x0 = x * cw + (cw - ww) / 2, y0 = y * ch + (ch - wh) / 2;
      if (frame) { g.fillStyle = frame; g.fillRect(x0 - 3, y0 - 3, ww + 6, wh + 6); }
      const c = new THREE.Color(glass).multiplyScalar(0.75 + r() * 0.5);
      const grad = g.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
      grad.addColorStop(0, '#' + c.clone().multiplyScalar(1.35).getHexString());
      grad.addColorStop(1, '#' + c.getHexString());
      g.fillStyle = grad; g.fillRect(x0, y0, ww, wh);
      if (mullion) { g.fillStyle = frame || wall; g.fillRect(x0 + ww / 2 - 1, y0, 2, wh); }
    }
  });
  tex.userData.glow = glow;
  return tex;
}

export function noiseTex(base, spread, size = 256, seed = 7) {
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

export function addTrees(group, R, low) {
  const trees = low ? props.trees.filter((_, i) => i % 2 === 0) : props.trees;
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 3, 6); trunk.translate(0, 1.5, 0);
  const crown = new THREE.IcosahedronGeometry(2.2, 0); crown.translate(0, 4.4, 0);
  const pine = new THREE.ConeGeometry(2.0, 5.5, 7); pine.translate(0, 5, 0);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }), trees.length);
  const leafy = trees.filter((t) => !t[3]), pines = trees.filter((t) => t[3]);
  const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), Math.max(1, leafy.length));
  const pm = new THREE.InstancedMesh(pine, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), Math.max(1, pines.length));
  cm.count = leafy.length; pm.count = pines.length;
  tm.castShadow = cm.castShadow = pm.castShadow = true; cm.receiveShadow = pm.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const greens = [0x4f7d3a, 0x5e8f3e, 0x3f6e35, 0x6b9a44, 0x557f2f], pineG = [0x2f5a32, 0x386b3a, 0x2a4f2c];
  let li = 0, pi = 0;
  const treeItems = [];
  props.treeInfo = { tm, cm, pm, items: treeItems };     // (the tornado knocks them over: damage.js)
  trees.forEach(([x, z, s, isPine], i) => {
    q.setFromAxisAngle(up, R() * 6.28);
    m4.compose(new THREE.Vector3(x, groundHeight(x, z), z), q, new THREE.Vector3(s, s * (0.9 + R() * 0.3), s));
    tm.setMatrixAt(i, m4);
    const item = { x, z, s, i, pine: !!isPine, j: isPine ? pi : li, m: m4.clone() };
    if (isPine) { pm.setMatrixAt(pi, m4); pm.setColorAt(pi++, c.set(pineG[Math.floor(R() * pineG.length)])); }
    else { cm.setMatrixAt(li, m4); cm.setColorAt(li++, c.set(greens[Math.floor(R() * greens.length)])); }
    item.c = addCircle(x, z, 0.35 * s, 7 * s);
    treeItems.push(item);
  });
  group.add(tm, cm, pm);
}

export function addLamps(group) {
  const lamps = props.lamps;
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 7, 8); pole.translate(0, 3.5, 0);
  const arm = new THREE.BoxGeometry(0.12, 0.12, 2); arm.translate(0, 6.9, 0.95);
  const head = new THREE.BoxGeometry(0.45, 0.18, 0.8); head.translate(0, 6.85, 1.9);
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
