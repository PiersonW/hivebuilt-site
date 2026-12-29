// Fall: leaves all over the ground, deep enough to wade through. The card shows which leaf to find: its shape, colour and pattern,
// and whether it has a ladybug or nibbled holes. About a third lie face down and only show their pale back until someone picks them up.
import * as THREE from 'three'; import { uT, batch, lowBall, blades, floor } from './garden.js?v=325fde3'; import { surf } from './util.js?v=325fde3';
const PER = 13, MAXN = 2400, OUTSIDE = 1100, PI = Math.PI, S = Math.sin, C = Math.cos;
// its number (sid) = shape + 6 * colour + 36 * pattern + 144 * extra
const COLOR = ['#d8321f', '#f0801a', '#f7c71f', '#7c4a26', '#7d2c63', '#77a233'], BACK = ['#c98d76', '#d9ab78', '#dfcb8c', '#a98a68', '#a98397', '#aebb84'];
const SPOTS = 1, EDGE = 2, VEINS = 3, BUG = 1, HOLES = 2, ink = (c) => (c === 1 || c === 2 ? '#9c1f1a' : '#ffe7a8');
const kind = (n) => ({ sh: n % 6, co: Math.floor(n / 6) % 6, pa: Math.floor(n / 36) % 4, ex: Math.floor(n / 144) % 3 }), num = (k) => k.sh + 6 * k.co + 36 * k.pa + 144 * k.ex, KINDS = 432;

// ---------- drawing: outlines in a box from -1 to 1, tip up, stem down ----------
const mirror = (h) => [...h, ...h.slice(0, -1).reverse().filter((p) => p[0] > .001).map(([x, y]) => [-x, y])];
const SHAPES = [
  { pts: mirror([[0, -.96], [.12, -.68], [.25, -.75], [.20, -.36], [.43, -.60], [.49, -.48], [.75, -.54], [.68, -.33], [.92, -.22], [.58, .04], [.64, .20], [.08, .30], [0, .30]]), y0: .3, bug: [-.02, -.18], holes: [[-.42, -.24, .085], [.36, -.08, .07], [-.12, -.55, .05]], veins: [[0, .28, 0, -.86], [0, .26, .62, -.42], [0, .26, -.62, -.42], [0, .27, .52, .1], [0, .27, -.52, .1], [0, -.3, .2, -.62], [0, -.3, -.2, -.62]] },      // maple
  { pts: mirror([[0, -.94], [.20, -.86], [.23, -.70], [.15, -.58], [.38, -.56], [.46, -.38], [.24, -.22], [.50, -.16], [.52, .06], [.24, .16], [.40, .28], [.32, .46], [.10, .48], [0, .56]]), smooth: 1, y0: .55, bug: [0, -.1], holes: [[.30, -.38, .08], [-.32, -.04, .08], [.18, .30, .055]] },      // oak
  { pts: (() => { const h = []; for (let i = 0; i <= 26; i++) { const t = i / 26, w = .60 * S(PI * t ** 1.55) ** .78; h.push([i % 26 ? Math.max(.01, w + (i % 2 ? .045 : -.02)) : 0, -.95 + t * 1.45]); } return mirror(h); })(), y0: .48, bug: [-.02, .06], holes: [[.28, .14, .085], [-.30, -.08, .07], [.12, -.42, .05]] },      // birch
  { pts: (() => { const h = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * 1.32, R = (i ? 1.08 : .55) + (i ? .045 * S(t * 26) : 0); h.push([S(a) * R * .92, .36 - C(a) * R * (i < 2 ? .92 : 1)]); } h.push([.10, .33], [0, .42]); return mirror(h); })(), y0: .4, bug: [.30, -.22], holes: [[-.34, -.30, .09], [.62, -.12, .07], [-.62, .02, .05]], veins: Array.from({ length: 11 }, (_, i) => { const a = (i - 5) * .235; return [0, .36, S(a) * .92, .36 - C(a) * .98]; }) },      // ginkgo
  { pts: mirror([[0, -.96], [.10, -.70], [.36, -.42], [.64, -.12], [.70, .18], [.54, .42], [.26, .46], [.08, .34], [0, .28]]), smooth: 1, y0: .3, bug: [0, -.12], holes: [[.36, .08, .09], [-.34, -.16, .07], [-.26, .24, .055]] },      // heart
  { pts: (() => { const h = []; for (let i = 0; i <= 18; i++) { const t = i / 18; h.push([.245 * S(PI * t ** .9) ** .85, -.97 + t * 1.6]); } return mirror(h); })(), y0: .6, bug: [0, -.12], holes: [[.10, .22, .07], [-.09, -.48, .055], [.07, -.70, .04]] },      // willow
];
function outline(c, s) { const p = s.pts, n = p.length; c.beginPath(); if (s.smooth) { const m = (i) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2]; c.moveTo(...p[0]); c.lineTo(...m(0)); for (let i = 1; i < n; i++) c.quadraticCurveTo(...p[i], ...m(i)); c.closePath(); } else { c.moveTo(...p[0]); for (const q of p) c.lineTo(...q); c.closePath(); } }
const body = (c, s, color) => { c.strokeStyle = c.fillStyle = color; c.lineJoin = c.lineCap = 'round'; c.lineWidth = .05; outline(c, s); c.fill(); if (!s.smooth) c.stroke(); };
const stem = (c, s, color) => { c.strokeStyle = color; c.lineCap = 'round'; c.lineWidth = .062; c.beginPath(); c.moveTo(0, s.y0 - .04); c.quadraticCurveTo(0, .78, .07, .94); c.stroke(); };
function veins(c, s, color, w) { c.strokeStyle = color; c.lineCap = 'round'; const L = s.veins || [[0, s.y0, 0, -.9], ...[-.55, -.28, 0, .26].flatMap((y) => [1, -1].map((k) => [0, y + .06, k * .62, y - .26]))]; L.forEach(([a, b, d, e], i) => { c.lineWidth = i ? w * .75 : w; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }); }
const spots = (c, color) => { c.fillStyle = color; for (let j = -5; j <= 4; j++) for (let i = -5; i <= 5; i++) { c.beginPath(); c.arc((i + (j & 1) * .5) * .235, j * .205 + .03, .062, 0, 7); c.fill(); } };
const edge = (c, s, color) => { c.strokeStyle = color; c.lineJoin = 'round'; c.lineWidth = .20; outline(c, s); c.stroke(); };
const disc = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const bugBack = (c, s, color) => { const [x, y] = s.bug; disc(c, x, y, .165, color); disc(c, x, y - .15, .09, color); }, bugRed = (c, s, color) => disc(c, ...s.bug, .135, color);
const bugDots = (c, s, color) => { const [x, y] = s.bug; for (const [a, b] of [[-.065, -.045], [.065, -.045], [-.06, .055], [.06, .055]]) disc(c, x + a, y + b, .029, color); c.strokeStyle = color; c.lineWidth = .022; c.beginPath(); c.moveTo(x, y - .13); c.lineTo(x, y + .13); c.stroke(); };
const clip = (c, s, f) => { c.save(); outline(c, s); c.clip(); f(); c.restore(); };

// the picture on the card
function draw(cv, sid) {
  const k = kind(sid), s = SHAPES[k.sh], W = cv.width, c = cv.getContext('2d'), I = ink(k.co), dark = '#' + new THREE.Color(COLOR[k.co]).multiplyScalar(.42).getHexString(); c.clearRect(0, 0, W, W); c.save(); c.translate(W / 2, W / 2); c.scale(W * .49, W * .49); stem(c, s, COLOR[k.co]); body(c, s, COLOR[k.co]);
  clip(c, s, () => { if (k.pa === SPOTS) spots(c, I); if (k.pa === EDGE) edge(c, s, I); veins(c, s, k.pa === VEINS ? I : dark + '80', k.pa === VEINS ? .062 : .026); });
  if (k.ex === BUG) { bugBack(c, s, '#1c1210'); bugRed(c, s, '#ff2b1f'); bugDots(c, s, '#1c1210'); }
  if (k.ex === HOLES) for (const [x, y, r] of s.holes) { disc(c, x, y, r + .035, '#4d2f18'); c.globalCompositeOperation = 'destination-out'; disc(c, x, y, r, '#000'); c.globalCompositeOperation = 'source-over'; } c.restore();
}
// the same drawings as masks, two layers for each shape: veins, edge, spots, outline / ladybug red, ladybug black, holes with their rim
function masks() {
  const Z = 384, data = new Uint8Array(Z * Z * 4 * 12), cv = document.createElement('canvas'); cv.width = cv.height = Z; const c = cv.getContext('2d', { willReadFrequently: true });
  const put = (layer, ch, f) => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, Z, Z); c.setTransform(Z / 2, 0, 0, Z / 2, Z / 2, Z / 2); f(); const d = c.getImageData(0, 0, Z, Z).data, o = layer * Z * Z * 4; for (let i = 0; i < Z * Z; i++) data[o + i * 4 + ch] = d[i * 4 + 3]; };
  SHAPES.forEach((s, i) => { const w = '#fff', a = i * 2, b = a + 1; put(a, 0, () => veins(c, s, w, .062)); put(a, 1, () => edge(c, s, w)); put(a, 2, () => spots(c, w)); put(a, 3, () => { stem(c, s, w); body(c, s, w); });
    put(b, 0, () => bugRed(c, s, w)); put(b, 1, () => { bugBack(c, s, w); c.globalCompositeOperation = 'destination-out'; bugRed(c, s, w); c.globalCompositeOperation = 'source-over'; bugDots(c, s, w); }); put(b, 2, () => { for (const [x, y, r] of s.holes) { disc(c, x, y, r + .035, 'rgba(255,255,255,.5)'); disc(c, x, y, r, w); } }); });
  const t = new THREE.DataArrayTexture(data, Z, Z, 12); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; }, table = (name, a) => `vec3 ${name}(float i) { ${a.map((h, i) => `if (i < ${i}.5) return ${lin(h)};`).join(' ')} return vec3(1.); }`;
function material(map) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .72, side: THREE.DoubleSide, envMapIntensity: .6 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uMap = { value: map }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      in vec3 aPos; in vec4 aQ; in vec4 aSt; out vec2 vP; flat out vec4 vSt; flat out float vId; vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <beginnormal_vertex>', `vId = fract(sin(float(gl_InstanceID) * 12.9898 + aSt.x) * 43758.5); vP = position.xz; vSt = aSt; float c1 = .05 + .20 * vId, c2 = .05 * sin(vId * 40.), w = 2.6 + vId;
      vec3 lp = vec3(position.x, c1 * position.x * position.x + c2 * position.z * position.z + .035 * sin(position.z * w + vId * 6.) * position.x, position.z), ln = normalize(vec3(-2. * c1 * position.x - .035 * sin(position.z * w + vId * 6.), 1., -2. * c2 * position.z - .035 * w * cos(position.z * w + vId * 6.) * position.x)); vec3 objectNormal = qr(aQ, ln);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = aPos + qr(aQ, lp * aSt.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mediump sampler2DArray uMap; in vec2 vP; flat in vec4 vSt; flat in float vId; ${table('face', COLOR)} ${table('back', BACK)}`)
      .replace('#include <map_fragment>', `float id = floor(vSt.x + .5), sh = mod(id, 6.), co = mod(floor(id / 6.), 6.), pa = mod(floor(id / 36.), 4.), ex = mod(floor(id / 144.), 3.); vec2 uv = vP * .5 + .5; vec4 A = texture(uMap, vec3(uv, sh * 2.)), B = texture(uMap, vec3(uv, sh * 2. + 1.));
      float a = clamp((A.a - .5) / max(fwidth(A.a), 1e-3) + .5, 0., 1.); if (ex > 1.5) a *= smoothstep(.82, .68, B.b); if (a < .06) discard; diffuseColor.a = a; vec3 k;
      if (gl_FrontFacing) { vec3 base = face(co), dye = co > .5 && co < 2.5 ? ${lin(ink(1))} : ${lin(ink(0))}; k = base * (.86 + .22 * vId) * (1. - .16 * smoothstep(.2, 1., length(vP)));
        if (pa > .5 && pa < 1.5) k = mix(k, dye, A.b); if (pa > 1.5 && pa < 2.5) k = mix(k, dye, A.g); k = pa > 2.5 ? mix(k, dye, A.r) : k * (1. - .30 * A.r);
        if (ex > .5 && ex < 1.5) { k = mix(k, vec3(.95, .03, .015), B.r); k = mix(k, vec3(.012, .007, .006), B.g); } if (ex > 1.5) k = mix(k, vec3(.07, .03, .01), smoothstep(.15, .4, B.b));
        k = max(vec3(0.), mix(vec3(dot(k, vec3(.3, .6, .1))), k, 1.18));
      } else { k = back(co) * (.80 + .2 * vId); k *= 1. + .22 * A.r; if (ex > 1.5) k = mix(k, vec3(.10, .05, .02), smoothstep(.15, .4, B.b)); }
      k *= mix(vec3(1.), vec3(.34, .24, .20), vSt.w); float lit = step(.5, vSt.y); k = mix(k, k * .55 + vec3(.55, .42, .14), lit * .8); diffuseColor.rgb = k;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (.07 + lit * .38);');
  }; m.customProgramCacheKey = () => 'leaf'; return m;
}
function geometry(n, q = 5) {
  const p = [], ix = []; for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) p.push(i / q * 2 - 1, 0, j / q * 2 - 1); for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = j * (q + 1) + i, c = a + q + 1; ix.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  for (const [k, c] of [['aPos', 3], ['aQ', 4], ['aSt', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g;
}
let mat = null; const leafMaterial = () => (mat ||= material(masks()));
const E3 = new THREE.Euler(), Q = new THREE.Quaternion();
const lay = (g, i, sid, x, y, z, rx, ry, rz, size, dark = 0) => { Q.setFromEuler(E3.set(rx, ry, rz, 'XZY')); g.attributes.aPos.setXYZ(i, x, y, z); g.attributes.aQ.setXYZW(i, Q.x, Q.y, Q.z, Q.w); g.attributes.aSt.setXYZW(i, sid, 0, size, dark); };
async function kit() {
  const g = geometry(MAXN), mesh = new THREE.Mesh(g, leafMaterial()); mesh.receiveShadow = true; mesh.renderOrder = 1;
  return { g, mesh, R: .29, hold: .48, glow: .42, count: (s) => Math.min(MAXN, Math.round(s.W * s.D * PER)), draw, tick: (t) => { uT.value = t; }, mine: null,
    // who is what this round: one leaf like the card, never the same shape twice in a row, and a quarter of the others differ in one thing
    assign(f, r, past = []) {
      const any = () => Math.floor(r() * KINDS), last = past.length ? kind(past[past.length - 1]).sh : -1; let t = any(); for (let i = 0; i < 40 && (past.includes(t) || kind(t).sh === last); i++) t = any(); const T = kind(t), size = { sh: 6, co: 6, pa: 4, ex: 3 };
      for (let i = 0; i < f.n; i++) { let k = kind(any()); if (r() < .25) { const w = ['sh', 'co', 'pa', 'ex'][Math.floor(r() * 4)]; k = { ...T, [w]: (T[w] + 1 + Math.floor(r() * (size[w] - 1))) % size[w] }; } if (num(k) === t) k.pa = (k.pa + 1) % 4; f.sid[i] = num(k); f.yaw[i] = r() * 6.283; f.flip[i] = r() < .34 ? 1 : 0; } f.sid[f.target] = t; f.off[f.target] = .02;
    } };
}

// ---------- the garden ----------
function pumpkin(E, g, x, y, z, s, color = '#ee7a1c', face = 0) {
  const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(s); p.rotation.y = face; g.add(p); const m = E.M(color, .6), m2 = E.M('#' + new THREE.Color(color).multiplyScalar(.82).getHexString(), .6); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, b = lowBall(p, i % 2 ? m : m2, C(a) * .46, .5, S(a) * .46, .34, .47, .28); b.rotation.y = -a; }
  const st = E.mesh(p, new THREE.CylinderGeometry(.05, .10, .34, 7), E.M('#5d6b2c', .9), .03, 1.02, 0); st.rotation.z = -.25; return p;
}
function smile(E, p) {      // a friendly lit-up face
  const m = new THREE.MeshBasicMaterial({ color: '#ffd45e' }), g = new THREE.Group(), add = (q) => { const b = new THREE.Mesh(new THREE.ShapeGeometry(q, 14), m); b.position.z = .83; g.add(b); }; for (const s of [-1, 1]) { const e = new THREE.Shape(); e.absellipse(s * .24, .64, .085, .115, 0, 6.283); add(e); } const u = new THREE.Shape(); u.moveTo(-.36, .44); u.quadraticCurveTo(0, .30, .36, .44); u.quadraticCurveTo(0, .02, -.36, .44); add(u); p.add(g); return g;
}
function decor(E0) {
  const { w, hw, hd, r, M, mesh, outside } = E0, g = new THREE.Group(); E0.g.add(g); const E = { ...E0, g, ball: lowBall }, low = w.sun.shadow.mapSize.x < 2048, H = [0, -hd - .95], tan = ['#b8a04a', '#a59640', '#8f9440', '#cbb060'];
  blades(E0, low ? 1700 : 4000, () => { const a = r() * 6.283, q = r() ** .7 * 9, x = C(a) * (hw + q), z = S(a) * (hd + q); return (Math.abs(x) < hw + .25 && Math.abs(z) < hd + .25) || Math.hypot(x, z + hd + .95) < 2 ? null : [x, outside(x, z) - .04, z, .25 + r() * .55, .08]; }, tan, low);
  // leaves under the ones you can pick, and all over the grass outside
  const under = Math.round(hw * hd * 4 * 5), n = under + OUTSIDE, lg = geometry(n, 3), any = () => Math.floor(r() * KINDS); for (let i = 0; i < n; i++) {
    if (i < under) { const x = (r() - .5) * (hw * 2 - .3), z = (r() - .5) * (hd * 2 - .3); lay(lg, i, Math.floor(r() * 6) + 6 * [0, 1, 3, 3, 3, 4][Math.floor(r() * 6)], x, surf(x, z) - .215 + r() * .03, z, (r() - .5) * .3, r() * 6.283, (r() - .5) * .3, .30, 1.12); continue; }
    let x = 0, z = 0; do { const a = r() * 6.283, q = r() ** .8 * 8 + .3; x = C(a) * (hw + q); z = S(a) * (hd + q); } while ((Math.abs(x) < hw + .4 && Math.abs(z) < hd + .4) || Math.hypot(x, z + hd + .95) < 1.7); lay(lg, i, any(), x, outside(x, z) + .05 + r() * .05, z, (r() - .5) * .5 + (r() < .3 ? PI : 0), r() * 6.283, (r() - .5) * .5, .24 + r() * .12, 0); }
  const ground = new THREE.Mesh(lg, leafMaterial()); ground.frustumCulled = false; ground.receiveShadow = true; ground.renderOrder = 2; w.base.renderOrder = 3;      // drawn after the top leaves, so whatever they cover costs nothing
  E0.g.add(ground);
  // leaves coming down
  const N = low ? 16 : 28, fg = geometry(N, 3), air = new THREE.Mesh(fg, leafMaterial()), F = Array.from({ length: N }, () => ({ sid: any(), x: (r() - .5) * hw * 2.6, z: (r() - .5) * hd * 2.4, p: r() * 7, v: .45 + r() * .35, s: r() * 6.283 })); air.frustumCulled = false; E0.g.add(air);
  w.anim.push((dt, t) => { F.forEach((f, i) => { const h = 6.6 - (t * f.v + f.p) % 6.6, k = Math.min(1, Math.max(0, h - .55) * 3) * Math.min(1, (6.6 - h) * 2); lay(fg, i, f.sid, f.x + S(t * 1.3 + f.s) * .5, h, f.z + C(t * 1.1 + f.s) * .4, S(t * 1.9 + f.s) * 1.1, f.s + t * .7, C(t * 1.6 + f.s) * .9, .21 * k + .0001, 0); }); for (const k of ['aPos', 'aQ', 'aSt']) fg.attributes[k].needsUpdate = true; });
  // pumpkins, tall corn behind the fence, bushes turned red
  const col = ['#ee7a1c', '#f0912a', '#e2661a', '#f3e6c8'], free = (x, z) => !((Math.abs(x) < hw + .8 && Math.abs(z) < hd + .8) || (z > hd && Math.abs(x) < hw * .8) || Math.hypot(x, z + hd + .95) < 2.7);
  for (const [x, z, s, c, f] of [[-1.38, .75, .42, 0, .5], [-1.62, .22, .30, 1, 0], [1.42, .72, .34, 3, -.4], [1.62, .2, .40, 2, 0]]) pumpkin(E, g, H[0] + x, .1, H[1] + z, s, col[c], f);
  for (let i = 0; i < 22; i++) { const a = r() * 6.283, q = .9 + r() * 3, x = C(a) * (hw * 1.1 + q), z = S(a) * (hd * 1.1 + q); if (free(x, z)) pumpkin(E, g, x, outside(x, z) - .06, z, .4 + r() * .5, col[Math.floor(r() * 4)], r() * 6); }
  const stalk = M('#b99b4c', .9), husk = M('#d9c277', .9), cob = M('#f2b632', .7); for (let i = 0; i < 30; i++) { const x = -hw * 1.3 + i / 29 * hw * 2.6 + (r() - .5) * .3, z = -hd - 2.1 - r() * 1.8; if (!free(x, z)) continue; const y = outside(x, z) - .1, h = 2.5 + r() * 1; mesh(g, new THREE.CylinderGeometry(.03, .05, h, 6), stalk, x, y + h / 2, z); for (let k = 0; k < 6; k++) { const a = k * 2.4 + i, l = lowBall(g, k % 2 ? stalk : husk, x + C(a) * .28, y + h * (.22 + k * .13), z + S(a) * .28, .36, .02, .055); l.rotation.set(0, -a, k % 3 ? .5 : -.45); } lowBall(g, cob, x + .08, y + h * .55, z + .08, .06, .17, .06); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 3.6 + 2.9, x = H[0] + C(a) * 1.3, z = H[1] + S(a) * 1.2; lowBall(g, M(['#b8482a', '#c9702a', '#a5642e'][i % 3], .95), x, .2, z, .36, .32, .32); }
  const crown = ['#d9541e', '#ee8a22', '#f2b92c', '#b9381f', '#c96a26'], bark = M('#6b4c3a', 1); for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283 + r() * .12, q = 21 + r() * 11, h = 4 + r() * 3, x = C(a) * q, z = S(a) * q, y = outside(x, z), m = M(crown[Math.floor(r() * 5)], 1); mesh(g, new THREE.CylinderGeometry(.22, .42, h, 8), bark, x, y + h / 2, z).castShadow = false; for (let k = 0; k < 5; k++) lowBall(g, m, x + C(k * 1.5) * 1.4 * (k ? 1 : 0), y + h + (k ? r() * .9 : 1.2), z + S(k * 1.5) * 1.4 * (k ? 1 : 0), 1.6 + r() * .5, 1.35, 1.6 + r() * .5).castShadow = false; }
  batch(g);
}
export const fall = {
  name: 'Fall', kit, halo: [.60, .80, .92],
  w: { sub: 'Some leaves lie face down. Find the match.', first: 'Find this leaf!', next: 'Now find this one!', cap: 'Find this one', items: 'leaves', the: 'THE leaf', pick: 'Pick up', tap: 'Tap a leaf to pick it up', key: 'Pick up a leaf', match: 'A match? Take it to the red machine. If not, pick up another and this one blows away.', join: 'Joining at the next leaf', share: 'Come find the leaf with me!', idle: ['Drop your', 'leaf here'], yes: 'Match!', no: 'Not a match' },
  top() { const g = new THREE.Group(), E = { M: (c, r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), mesh: (p, q, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(q, m); b.position.set(x, y, z); p.add(b); return b; } }; pumpkin(E, g, -.34, 2.12, .02, .27, '#ee7a1c', .2); pumpkin(E, g, .02, 2.12, .02, .19, '#f3e6c8'); pumpkin(E, g, .34, 2.12, .02, .24, '#e2661a', -.2); batch(g); return g; },
  world: { snow: 0, fog: '#f0dcc0', sky: [[1, .86, .66], [.78, .84, .86], [.34, .58, .84]], hemi: ['#ffeeda', '#a3764a', 1.2], sun: ['#ffd29a', 3.1], ground: '#a3984c', base: '#6a4024', blades: '#b89f52', deep: .235, low: 0, fall: { c: '#ffe2a0', size: 1.3, speed: .4, n: 60 }, puff: ['#f0801a', '#d8321f', '#f7c71f'], gone: 1, decor,
    pot(t, { M, mesh }) { const E = { M, mesh }, b = new THREE.Group(); t.add(b); const p = pumpkin(E, b, 0, .44, 0, .56, '#ee7a1c', .3), at = p.clone(); pumpkin(E, b, -.34, .42, .20, .24, '#f3e6c8'); batch(b); at.clear(); t.add(at); smile(E, at); } },
};
