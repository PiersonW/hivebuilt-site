// Sky, sunlight, the mountain range around the resort, and the Grand Lodge.
import * as THREE from 'three';
import { fbm, ridged, smoothstep, rng } from './noise.js';
import { WORLD, BASE_Z } from './terrain.js';
import { tex, SKY_PHOTO, SKY_PHOTO_SMALL } from './art.js';
import { SUN, uTime, makeSkyDome } from './atmos.js';
import { noiseTex } from './noisetex.js';
import { sunLit, farGeometry, PineArt } from './pines.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// The sky dome and the light that comes off it. Returns the sun direction.
export function setupSky(scene, renderer, { low = false } = {}) {
  const { dome, u } = makeSkyDome(scene);
  scene.userData.sky = u; scene.backgroundIntensity = 1;
  // a plain blue sky lights the scene until the photo has downloaded
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; void main() { gl_FragColor = vec4(h < 0.0 ? vec3(0.55, 0.6, 0.7) : mix(vec3(0.6, 0.75, 0.95), vec3(0.15, 0.32, 0.75), h), 1.0); }' })));
  scene.environment = pm.fromScene(es, 0.02).texture; pm.dispose();
  new RGBELoader().load(low ? SKY_PHOTO_SMALL : SKY_PHOTO, (hdr) => {
    hdr.wrapS = THREE.RepeatWrapping; hdr.needsUpdate = true;
    u.photo.value = hdr; u.hasPhoto.value = 1;
    // light the scene with it, minus its sun (that's the directional light's job, and it throws real shadows)
    const src = hdr.image.data, half = src instanceof Uint16Array, cut = half ? THREE.DataUtils.toHalfFloat(2.2) : 2.2, d = src.slice();
    for (let i = 0; i < d.length; i++) if ((i & 3) !== 3 && d[i] > cut) d[i] = cut;
    const env = new THREE.DataTexture(d, hdr.image.width, hdr.image.height, hdr.format, hdr.type);
    env.colorSpace = hdr.colorSpace; env.mapping = THREE.EquirectangularReflectionMapping; env.minFilter = env.magFilter = THREE.LinearFilter; env.flipY = hdr.flipY; env.needsUpdate = true;
    const pm2 = new THREE.PMREMGenerator(renderer), old = scene.environment;
    scene.environment = pm2.fromEquirectangular(env).texture; pm2.dispose(); env.dispose(); old.dispose();
    scene.environmentRotation.set(0, 0.595 - Math.atan2(SUN.z, SUN.x), 0);
    scene.userData.skyPhoto = hdr;
  });
  return { sky: dome, sun: SUN.clone() };
}

// A ring of big snowy peaks around the resort, blended into the edges of the play area. Rock, snow, forest and
// shade are worked out for every pixel, so the faces hold up when you fly close.
export function buildRange(scene, terrain, { low = false } = {}) {
  const SIZE = 9000, CELLS = low ? 230 : 400, step = SIZE / CELLS;
  const cx = 0, cz = (WORLD.zTop + WORLD.zBot) / 2;
  const W = CELLS + 1;
  const pos = new Float32Array(W * W * 3), lit = new Float32Array(W * W * 2);
  const baseH = terrain.terrainHeight(0, BASE_Z - 60);
  const hgt = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = cx - SIZE / 2 + i * step, z = cz - SIZE / 2 + j * step;
    const ex = Math.min(WORLD.x1, Math.max(WORLD.x0, x)), ez = Math.min(WORLD.zTop, Math.max(WORLD.zBot, z));
    const d = Math.hypot(x - ex, z - ez);                       // distance outside the resort area
    let h;
    if (d === 0) {
      // hidden under the resort (deep, and under The Mines); along the edges just under the snow, so there's
      // no gap between the mountain and the peaks around it
      const de = Math.min(x - WORLD.x0, WORLD.x1 - x, WORLD.zTop - z, z - WORLD.zBot);
      h = de < 70 ? terrain.terrainHeight(x, z) - 8 : baseH - 400;
    }
    else {
      const edge = terrain.terrainHeight(ex, ez);
      const big = ridged(x / 2600 + 7, z / 2600 - 3, 5);
      const range = 1100 * Math.pow(big, 1.6) + 140 * fbm(x / 700, z / 700, 4);
      const behind = smoothstep(-200, 1500, z - WORLD.zTop) * 500;   // higher peaks behind the summit
      const valley = -smoothstep(0, 2500, WORLD.zBot - z) * 120;      // valley opens up below the base
      const target = Math.max(baseH - 40, baseH + 200 + range + behind + valley);
      h = edge - 1 + (target - edge) * smoothstep(0, 900, d) + 60 * smoothstep(0, 250, d) * (1 - smoothstep(250, 900, d));
      // ribs, gullies and broken crests on the high faces
      const hi = smoothstep(120, 700, target - baseH) * smoothstep(150, 900, d);
      h += hi * (190 * (ridged(x / 520 + 3, z / 520 + 9, low ? 3 : 5) - 0.42) + 26 * fbm(x / 95, z / 95, 2));
    }
    hgt[j * W + i] = h;
  }
  // the sun's shadows across the range, and how open to the sky each spot is
  const sl = Math.hypot(SUN.x, SUN.z), dx = SUN.x / sl, dz = SUN.z / sl, tan = SUN.y / sl;
  const H = (gx, gz) => { const i = Math.floor(gx), j = Math.floor(gz); if (i < 0 || j < 0 || i >= CELLS || j >= CELLS) return -1e9; const a = gx - i, b = gz - j, q = j * W + i; return (hgt[q] * (1 - a) + hgt[q + 1] * a) * (1 - b) + (hgt[q + W] * (1 - a) + hgt[q + W + 1] * a) * b; };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const q = j * W + i, h = hgt[q]; pos[q * 3] = cx - SIZE / 2 + i * step; pos[q * 3 + 1] = h; pos[q * 3 + 2] = cz - SIZE / 2 + j * step;
    let l = 1;
    for (let t = 1.5; t < 70 && l > 0; t *= 1.13) { const over = H(i + dx * t, j + dz * t) - h - t * step * tan; l = Math.min(l, 1 - Math.max(0, Math.min(1, (over + step * 0.35) / (step * 0.7)))); }
    let mean = 0, n = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) { const v = H(i + a, j + b); if (v > -1e8) { mean += v; n++; } }
    lit[q * 2] = l; lit[q * 2 + 1] = 1 - Math.max(0, Math.min(0.6, ((n ? mean / n : h) - h) / (step * 5)));
  }
  const PART = 10, parts = Array.from({ length: PART * PART }, () => []);        // (in pieces, so what's behind you isn't drawn)
  const deep = (q) => hgt[q] <= baseH - 399.9;
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const a = j * W + i, b = a + 1, cc = a + W, d = cc + 1;
    if (deep(a) && deep(b) && deep(cc) && deep(d)) continue;      // (hidden under the resort)
    const idx = parts[Math.floor(j * PART / CELLS) * PART + Math.floor(i * PART / CELLS)];
    if ((i + j) & 1) idx.push(a, cc, d, a, d, b); else idx.push(a, cc, b, b, cc, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('lit', new THREE.BufferAttribute(lit, 2));
  geo.setIndex(parts.flat());
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { noiseT: { value: noiseTex() }, rockMap: { value: terrain.rockTex }, uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lit; varying vec2 vLit; varying vec3 vP, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vP = position; vN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLit; varying vec3 vP, vN; uniform sampler2D noiseT, rockMap; uniform float uTime; vec3 rwn;\nvec4 tri3(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; } float cloud;')
      .replace('#include <color_fragment>', `
vec3 n0 = normalize(vN); float dist = length(cameraPosition - vP);
vec3 bw = pow(abs(n0), vec3(3.0)); bw /= bw.x + bw.y + bw.z;      // (seen from three sides, so cliffs don't smear)
vec4 a = texture2D(noiseT, vP.xz / 900.0), b = tri3(noiseT, vP / 260.0 + 0.3, bw), c = tri3(noiseT, vP / 71.0, bw);
float steep = 1.0 - n0.y;
vec3 g = vec3(a.r - 0.5, 0.0, a.g - 0.5) * 0.7 + vec3(b.g - 0.5, 0.0, b.r - 0.5) * (0.6 + 2.2 * steep) + vec3(c.r - 0.5, 0.0, c.g - 0.5) * (0.35 + 2.6 * steep) * smoothstep(5200.0, 900.0, dist);
rwn = normalize(n0 - g);
float slope = 1.0 - rwn.y;
// rock bands: tilted layers, snow caught on every ledge
float bed = texture2D(noiseT, vec2((vP.x * 0.6 + vP.z) / 1400.0, (vP.y + 0.25 * vP.x + 30.0 * a.b) / 120.0)).b;
vec3 R = vP / 95.0;
vec3 rc = mix(tri3(rockMap, R, bw).rgb, tri3(rockMap, R.zxy / 3.3 + 0.4, bw.zxy).rgb, 0.45); float rl = dot(rc, vec3(0.4, 0.4, 0.2));
float rock = smoothstep(0.30, 0.44, slope * 0.85 + steep * 0.35 + (0.5 - bed) * 0.42 + (0.5 - c.b) * 0.22 + (rl - 0.3) * 0.25);
vec3 snowC = mix(vec3(0.80, 0.83, 0.87), vec3(0.88, 0.90, 0.93), b.b);
vec3 stone = mix(vec3(0.17, 0.175, 0.195), vec3(0.34, 0.32, 0.31), bed) * (0.45 + 1.7 * rl);
vec3 col = mix(snowC, stone, rock);
// dark forest up to the tree line, thinning into single trees
float line = ${(baseH + 330).toFixed(1)} + 190.0 * (a.b - 0.5) + 130.0 * (b.b - 0.5);
float woods = smoothstep(line + 70.0, line - 130.0, vP.y) * smoothstep(0.52, 0.36, steep) * smoothstep(0.30, 0.44, a.b * 0.5 + b.b * 0.5 + 0.03);
vec2 r1 = mat2(0.83, 0.56, -0.56, 0.83) * vP.xz, r2 = mat2(0.31, -0.95, 0.95, 0.31) * vP.xz;
float dots = texture2D(noiseT, r1 / 23.0).b * 0.42 + texture2D(noiseT, r2 / 14.0).b * 0.36 + texture2D(noiseT, r1.yx / 610.0).b * 0.22;
float tree = mix(smoothstep(0.60, 0.44, dots + (1.0 - woods) * 0.45) * step(0.01, woods), woods * 0.62, smoothstep(1500.0, 4200.0, dist));
col = mix(col, mix(vec3(0.03, 0.055, 0.045), vec3(0.13, 0.17, 0.17), c.b * 0.7), tree * mix(0.62, 0.95, smoothstep(500.0, 1700.0, dist)));
diffuseColor.rgb = col; cloud = 1.0 - 0.3 * smoothstep(0.5, 0.7, texture2D(noiseT, vP.xz / 2600.0 + uTime * vec2(0.0016, 0.0009)).b);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * rwn);')
      .replace('#include <lights_fragment_begin>', sunLit('(vLit.x * cloud)'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vLit.y;');
  };
  const mesh = new THREE.Group(), pt = new THREE.Vector3();
  for (const idx of parts) {
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(idx);
    const box = new THREE.Box3(); for (const i of idx) box.expandByPoint(pt.fromBufferAttribute(geo.attributes.position, i));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); mesh.add(new THREE.Mesh(g, mat));
  }
  scene.add(mesh);
  // real tree pictures on the slopes just outside the resort, so the forest doesn't stop at the edge
  const r = rng(808), secs = new Map(), want = low ? 3500 : 32000, m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let k = 0, n = 0; k < want * 5 && n < want; k++) {
    const reach = 1500 * Math.pow(r(), 1.7), x = WORLD.x0 - 1500 + r() * (WORLD.x1 - WORLD.x0 + 3000), z = WORLD.zBot - 1500 + r() * (WORLD.zTop - WORLD.zBot + 3000);
    const ox = Math.max(WORLD.x0 - x, x - WORLD.x1, 0), oz = Math.max(WORLD.zBot - z, z - WORLD.zTop, 0), d = Math.hypot(ox, oz);
    if (d < 6 || d > 1500 || d > reach + 500) continue;
    const gx = (x - cx + SIZE / 2) / step, gz = (z - cz + SIZE / 2) / step, y = H(gx, gz), e = 0.6;
    const sl2 = Math.hypot(H(gx + e, gz) - H(gx - e, gz), H(gx, gz + e) - H(gx, gz - e)) / (2 * e * step);
    const line = baseH + 400 + 170 * fbm(x / 420, z / 420, 3);
    if (sl2 > 0.85 || y > line + 60 * r() || fbm(x / 160, z / 160, 3) < -0.28 + r() * 0.2) continue;
    const key = `${Math.floor(x / 600)},${Math.floor(z / 600)}`; if (!secs.has(key)) secs.set(key, []);
    secs.get(key).push([x, y - 1.2, z, Math.floor(r() * 5), 7 + 8 * Math.pow(r(), 1.3), r()]); n++;
  }
  for (const list of secs.values()) {
    const im = new THREE.InstancedMesh(farGeometry(list.map(t => [t[3], t[5]])), terrain.treeFarMat, list.length);
    list.forEach(([x, y, z, v, h], i) => { const w = h * PineArt.prototype.aspect(v) * 1.1; im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, w))); });
    im.computeBoundingSphere(); im.boundingSphere.radius += 16; scene.add(im);
  }
  return mesh;
}

// A simple lodge at the base with a pitched roof, windows and a chimney.
export function buildLodge(scene, terrain, x, z, yaw = 0) {
  const g = new THREE.Group();
  const y = terrain.terrainHeight(x, z);
  const plank = (rx, ry) => new THREE.MeshStandardMaterial({ color: new THREE.Color(2.6, 2.3, 2.0), roughness: 0.85, map: tex('weathered_brown_planks_diff_1k.jpg', { srgb: true, repeat: [rx, ry] }), normalMap: tex('weathered_brown_planks_nor_gl_1k.jpg', { repeat: [rx, ry] }) });
  const wood = plank(1, 1);
  const wallLong = plank(7, 1.6), wallEnd = plank(3.6, 1.6);
  const roofM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.7, 1.7, 1.8), roughness: 0.8, map: tex('roof_slates_02_diff_1k.jpg', { srgb: true, repeat: [7, 2.5] }), normalMap: tex('roof_slates_02_nor_gl_1k.jpg', { repeat: [7, 2.5] }) });
  const snowM = new THREE.MeshStandardMaterial({ color: 0xf4f8fd, roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffb347, emissiveIntensity: 0.6 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8580, flatShading: true });
  // 30 m across, 20 m deep, the roof ridge running front to back with a glass gable over the front doors
  // (the size of the inside in lodge.js). Stands in until the Meshy model of the outside arrives.
  const L = 30, D = 20, H = 6, R = 11;
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, H, D), [wallEnd, wallEnd, wood, wood, wallLong, wallLong]); body.position.y = H / 2; g.add(body);
  const base = new THREE.Mesh(new THREE.BoxGeometry(L + 0.6, 1.2, D + 0.6), stone); base.position.y = 0.6; g.add(base);
  const slope = Math.atan2(R - H, L / 2), sl = Math.hypot(L / 2, R - H);
  for (const s of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(sl + 1.4, 0.5, D + 2), roofM);
    slab.position.set(s * L / 4, (H + R) / 2 + 0.3, 0); slab.rotation.z = -s * slope; g.add(slab);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(sl + 1.2, 0.3, D + 1.6), snowM);
    cap.position.set(s * L / 4, (H + R) / 2 + 0.62, 0); cap.rotation.z = -s * slope; g.add(cap);
  }
  // gable ends: timber-framed glass over the front doors and up the back
  const gable = new THREE.Shape(); gable.moveTo(-L / 2, 0); gable.lineTo(L / 2, 0); gable.lineTo(0, R - H); gable.closePath();
  const gableGlass = new THREE.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffb347, emissiveIntensity: 0.45 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(gable), gableGlass);
    m.position.set(0, H, s * (D / 2 + 0.02)); if (s < 0) m.rotation.y = Math.PI; g.add(m);
    for (let i = -4; i <= 4; i++) { const h = (R - H) * (1 - Math.abs(i * 3) / (L / 2)); const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), wood); post.position.set(i * 3, H + h / 2, s * (D / 2 + 0.1)); g.add(post); }
    const tie = new THREE.Mesh(new THREE.BoxGeometry(L, 0.5, 0.5), wood); tie.position.set(0, H, s * (D / 2 + 0.15)); g.add(tie);
  }
  // windows along the sides, big glass each side of the door, and the glass back wall
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 1.8), glass);
    w.position.set(s * (L / 2 + 0.05), 3.3, i * 2.7); g.add(w);
  }
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(4, 5, 0.1), glass); w.position.set(s * 4, 3.2, D / 2 + 0.05); g.add(w); }
  { const w = new THREE.Mesh(new THREE.BoxGeometry(15, 5.2, 0.1), glass); w.position.set(0, 3.2, -D / 2 - 0.05); g.add(w); }
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.4, 0.1), new THREE.MeshStandardMaterial({ color: 0x3a2416 }));
  door.position.set(0, 1.7, D / 2 + 0.06); g.add(door);
  // sign over the door
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x2 = c.getContext('2d');
    x2.fillStyle = '#1f4fa8'; x2.fillRect(0, 0, 512, 128);
    x2.strokeStyle = '#ffd23a'; x2.lineWidth = 8; x2.strokeRect(4, 4, 504, 120);
    x2.fillStyle = '#fff'; x2.font = 'bold 46px Trebuchet MS, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
    x2.fillText('GRAND LODGE', 256, 48); x2.font = 'bold 24px Trebuchet MS, sans-serif'; x2.fillText('GEAR SHOP · COMPETITIONS', 256, 100);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 0.12), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: tex }), wood]);
    sign.position.set(0, 4.4, D / 2 + 0.14); g.add(sign);
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5, 1.6), stone); chimney.position.set(L / 2 - 1.4, H + 3.2, 0); g.add(chimney);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, y, z); g.rotation.y = yaw;
  scene.add(g);
  // picnic tables and racks in front
  const r = rng(5);
  for (let i = 0; i < 6; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1), wood);
    const tx = x + (r() < 0.5 ? -1 : 1) * (5 + r() * 9), tz = z + D / 2 + 4 + r() * 6;
    t.position.set(tx, terrain.terrainHeight(tx, tz) + 0.4, tz); t.castShadow = true; scene.add(t);
  }
  return g;
}
