// Summer: a field of flowers. They stand closed, so from outside you only see their colour; pick one and it opens.
// The card shows the one to find. Petal shape, the middle and the markings all have to match.
import * as THREE from 'three'; import { uT, batch, lowBall, daisy, blades, butterfly, floor } from './garden.js?v=325fde3';
const COUNT = { small: 400, medium: 800, large: 1350 }, MAXN = 1350;
// what a flower can be. Its number (sid) = shape + 4 * colour + 24 * middle + 96 * markings
const PETALS = [5, 8, 10, 6], COLOR = ['#f7f3ea', '#ffcf1f', '#ff7fb4', '#e02b35', '#a45fe0', '#4a8df5'], MID = ['#ffb414', '#5a2a14', '#86cf3a', '#fff6dc'];
const RING = 1, STRIPE = 2, TIP = 3, ink = (c) => (c < 2 ? '#d5304e' : '#fff3c4');      // markings are red on light petals, cream on the rest
const kind = (sid) => ({ sh: sid % 4, co: Math.floor(sid / 4) % 6, mi: Math.floor(sid / 24) % 4, ma: Math.floor(sid / 96) % 4 }), num = (k) => k.sh + 4 * k.co + 24 * k.mi + 96 * k.ma;

// petal outlines, from the middle (0) to the tip (1): how far along and how wide. The last value is where the centre line ends.
const S = Math.sin, PI = Math.PI, along = (t) => (1 - Math.cos(PI * t)) / 2, OUT = [
  (t) => { const x = along(t); return [x, .43 * S(PI * x ** 1.7) ** .62, x]; },                                       // round
  (t) => { const x = t; return [x, .23 * S(PI * x ** .85), x]; },                                                   // pointed
  (t) => { const x = along(t); return [x, .135 * S(PI * x ** 1.5) ** .4, x]; },                                       // narrow
  (t) => { const a = t < .6 ? t / .6 : 1, b = t < .6 ? 0 : (t - .6) / .4; return b ? [.72 + .28 * S(PI * Math.min(1, b * .78 + .0)) ** .8 - .16 * b ** 6, .40 * Math.cos(b * PI / 2) ** .8, .72 + .035 * b] : [.72 * a, .40 * S(a * PI / 2) ** 1.3, .72 * a]; },      // heart
];
function flowerGeometry(n) {
  const p = [], nn = [], part = [], edge = [], sx = [], sz = [], ix = [], T = 7, V = (x, y, z, k, e = 0, X = [0, 0, 0, 0], Z = X) => { p.push(x, y, z); nn.push(0, 1, 0); part.push(k); edge.push(e); sx.push(...X); sz.push(...Z); };
  for (let k = 0; k < 10; k++) for (const s of [1, -1]) { const b = p.length / 3; for (let i = 0; i <= T; i++) { const q = OUT.map((f) => f(i / T)); V(i / T, 0, 0, k, 0, q.map((a) => a[2]), [0, 0, 0, 0]); V(i / T, 0, s, k, 1, q.map((a) => a[0]), q.map((a) => s * Math.max(0, a[1] || 0))); } for (let i = 0; i < T; i++) { const a = b + i * 2, c = a + 2; s > 0 ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  const A = 6, H = 4; let b = p.length / 3; for (let j = 0; j <= H; j++) for (let i = 0; i < A; i++) V(Math.cos(i / A * 6.283), -j / H, Math.sin(i / A * 6.283), 10); for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = b + j * A + i, c = b + j * A + (i + 1) % A; ix.push(a, c, a + A, c, c + A, a + A); }
  const C = 12; b = p.length / 3; for (let j = 0; j < 3; j++) for (let i = 0; i < C; i++) { const e = j / 3 * PI / 2, a = i / C * 6.283; V(Math.cos(e) * Math.cos(a), S(e), Math.cos(e) * S(a), 11); } V(0, 1, 0, 11); for (let j = 0; j < 3; j++) for (let i = 0; i < C; i++) { const a = b + j * C + i, c = b + j * C + (i + 1) % C; j < 2 ? ix.push(a, a + C, c, c, a + C, c + C) : ix.push(a, b + 3 * C, c); }
  for (const s of [1, -1]) { b = p.length / 3; for (const [x, z] of [[0, 0], [.45, 1], [.45, -1], [1, 0]]) V(x * s, 0, z, 12); ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const g = new THREE.InstancedBufferGeometry(), at = (k, a, c) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), c)); at('position', p, 3); at('normal', nn, 3); at('part', part, 1); at('edge', edge, 1); at('sX', sx, 4); at('sZ', sz, 4); g.setIndex(ix);
  for (const [k, c] of [['aPos', 3], ['aQ', 4], ['aSt', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g;
}
// aSt: which flower, highlighted, size, how far open. A closed one shows nothing but its colour and petal outsides.
const HEAD = `attribute vec3 aPos; attribute vec4 aQ, aSt, sX, sZ; attribute float part, edge; uniform float uT;
  vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 az(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
  void flower(vec3 v, out vec3 P, out vec3 N, out vec3 L) {
    float o = aSt.w, f = 1. - o, sh = floor(mod(aSt.x + .5, 4.)); vec4 w = vec4(sh < .5, sh > .5 && sh < 1.5, sh > 1.5 && sh < 2.5, sh > 2.5); L = v; N = vec3(0., 1., 0.);
    if (part < 9.5) {
      float n = dot(w, vec4(${PETALS.map((x) => x + '.').join(', ')})), s = dot(sX, w), z = dot(sZ, w), lay = fract(part * .381); L = vec3(s, edge, z);
      if (part > n - .5) { P = vec3(0.); } else {
        float a = mix(.20, .50, f) + lay * .09 * o, b = mix(-.32, 1.98, f); if (abs(b) < .03) b = .03; float th = a + b * s, r = (sin(th) - sin(a)) / b + .06, y = (cos(a) - cos(th)) / b, an = (v.z < 0. ? -1. : 1.) * edge * 3.14159 / n * 1.3 * (1. - .6 * smoothstep(.55, 1., s)) * smoothstep(-.1, .2, s), rw = r * (1. + lay * .12);
        P = mix(vec3(r, y + abs(z) * .12, z), vec3(rw * cos(an), y, rw * sin(an)), f); N = normalize(vec3(-sin(th), cos(th), -z * .3)); float t = part * 6.28319 / n - 1.5708; P = az(P, t); N = az(N, t); P *= mix(.86, 1., o);
      }
    } else if (part < 10.5) { float h = -v.y, l = mix(1.35, 1., o), t = o * 1.5; vec3 q = vec3(v.x * .05 + .16 * h * h * o, -h * l + .02, v.z * .05); N = vec3(v.x, 0., v.z); P = vec3(q.x, q.y * cos(t) + q.z * sin(t), -q.y * sin(t) + q.z * cos(t)); N = vec3(N.x, N.z * sin(t), N.z * cos(t));
    } else if (part < 11.5) { P = v * vec3(1., .5, 1.) * dot(w, vec4(.20, .24, .25, .19)) * smoothstep(.25, .9, o) + vec3(0., .045 * o, 0.); N = normalize(v * vec3(1., 1.6, 1.) + vec3(0., .001, 0.));
    } else { P = vec3(v.x * .50, -.78 + abs(v.x) * (.42 - .16 * abs(v.x)), v.z * .11) * f; }
    P *= 1. + .16 * aSt.y; float sway = f * .035 * sin(uT * 1.6 + aPos.x * 1.7 + aPos.z * 1.1); P = qr(aQ, P * aSt.z); N = qr(aQ, N); P.x += sway * max(0., 1. + (P.y - .2) * 2.); P += aPos;
  }`;
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; }, pickOne = (name, a) => `vec3 ${name}(float i) { ${a.map((h, i) => `if (i < ${i}.5) return ${lin(h)};`).join(' ')} return vec3(1.); }`;
function material() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6, side: THREE.DoubleSide, envMapIntensity: .7 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nvarying vec3 vL; varying float vPart, vLit, vOpen, vId; flat varying float vKind;`)
      .replace('#include <beginnormal_vertex>', 'vec3 cP, cN, cL; flower(position, cP, cN, cL); vec3 objectNormal = cN;').replace('#include <begin_vertex>', 'vec3 transformed = cP; vL = cL; vPart = part; vKind = aSt.x; vLit = aSt.y; vOpen = aSt.w; vId = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL; varying float vPart, vLit, vOpen, vId; flat varying float vKind; ${pickOne('petal', COLOR)} ${pickOne('middle', MID)}`)
      .replace('#include <map_fragment>', `float id = floor(vKind + .5), co = floor(mod(id / 4., 6.)), mi = floor(mod(id / 24., 4.)), ma = floor(mod(id / 96., 4.)), inside = smoothstep(.35, .8, vOpen) * (gl_FrontFacing ? 1. : 0.); vec3 k;
      if (vPart < 9.5) { float x = vL.x, z = abs(vL.z); k = petal(co); k *= .66 + .40 * smoothstep(.05, .75, x); k *= 1. - .13 * smoothstep(.80, 1., vL.y) - .10 * (1. - smoothstep(0., .03, z)); k = mix(mix(k, k * .55 + vec3(.06, .16, .03), smoothstep(.34, .05, x)), k, vOpen);
        vec3 dye = co < 1.5 ? ${lin(ink(0))} : ${lin(ink(5))}; float mk = ma < .5 ? 0. : ma < 1.5 ? smoothstep(.38, .41, x) * smoothstep(.60, .57, x) : ma < 2.5 ? smoothstep(.052, .036, z) * smoothstep(.25, .28, x) * smoothstep(.86, .80, x) : smoothstep(.76, .79, x); k = mix(k, dye, mk * inside);
      } else if (vPart < 10.5) k = vec3(.17, .40, .08); else if (vPart < 11.5) { float d = length(vL.xz), g = sin(vL.x * 26.) * sin(vL.z * 26.); k = middle(mi) * (1. + g * .10); k = mix(k, k * .30, smoothstep(.84, .93, d)); } else k = vec3(.14, .40, .06) * (.8 + .5 * vId);
      if (vPart < 9.5 || vPart > 10.5) k = max(vec3(0.), mix(vec3(dot(k, vec3(.3, .6, .1))), k, 1.22)); k = mix(k, k * .6 + vec3(.42, .36, .16), vLit * .75); diffuseColor.rgb = k;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (.10 + vLit * .30);');
  }; m.customProgramCacheKey = () => 'flower'; return m;
}
function depthMaterial() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed, cN, cL; flower(position, transformed, cN, cL);'); }; m.customProgramCacheKey = () => 'flowerdepth'; return m; }

// the picture on the card, from the same outlines
function draw(cv, sid) {
  const { sh, co, mi, ma } = kind(sid), W = cv.width, c = cv.getContext('2d'), n = PETALS[sh], f = OUT[sh], R = W * .43; c.clearRect(0, 0, W, W); c.save(); c.translate(W / 2, W / 2); c.scale(R, R); const dark = '#' + new THREE.Color(COLOR[co]).multiplyScalar(.5).getHexString();
  for (let i = 0; i < n; i++) {
    c.save(); c.rotate(i / n * 6.2832 - PI / 2); c.translate(.06, 0); c.beginPath(); c.moveTo(0, 0); for (const s of [1, -1]) for (let k = 0; k <= 24; k++) { const t = (s > 0 ? k : 24 - k) / 24, [x, z] = f(t); c.lineTo(x * .94, s * (z || 0) * .94); } c.closePath();
    const g = c.createLinearGradient(0, 0, .9, 0); g.addColorStop(0, dark); g.addColorStop(.5, COLOR[co]); c.fillStyle = g; c.fill(); c.save(); c.clip(); c.fillStyle = ink(co); if (ma === RING) c.fillRect(.37, -1, .185, 2); if (ma === STRIPE) c.fillRect(.24, -.042, .56, .084); if (ma === TIP) c.fillRect(.73, -1, .5, 2); c.restore(); c.strokeStyle = dark; c.lineWidth = .018; c.stroke(); c.restore();
  }
  const q = [.20, .24, .25, .19][sh] * .98; c.fillStyle = MID[mi]; c.strokeStyle = '#' + new THREE.Color(MID[mi]).multiplyScalar(.3).getHexString(); c.lineWidth = .035; c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); c.stroke(); c.restore();
}
async function kit() {
  const g = flowerGeometry(MAXN), mesh = new THREE.Mesh(g, material()); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthMaterial();
  return { g, mesh, R: .45, hold: .40, stand: .42, count: (s, size) => COUNT[size], draw, tick: (t) => { uT.value = t; }, mine: null,
    // who is what this round: one flower like the card, a new colour every round, and a third of that colour differ in just one thing
    assign(f, r, past = []) {
      const any = () => Math.floor(r() * 384), last = past.length ? kind(past[past.length - 1]).co : -1; let t = any(); for (let i = 0; i < 40 && (past.includes(t) || kind(t).co === last); i++) t = any(); const T = kind(t);
      for (let i = 0; i < f.n; i++) { let k = kind(any()); if (k.co === T.co && r() < .35) { const w = ['sh', 'mi', 'ma'][Math.floor(r() * 3)], d = 1 + Math.floor(r() * 3); k = { ...T, [w]: (T[w] + d) % 4 }; } if (num(k) === t) k.ma = (k.ma + 1) % 4; f.sid[i] = num(k); } f.sid[f.target] = t;
    } };
}

// ---------- the garden ----------
function sunflower(E, x, y, z, s, face = 0, tall = 2.2) {
  const g = new THREE.Group(), st = E.M('#5f9a35', .85), pet = E.M('#ffc21c', .7), pet2 = E.M('#f59f12', .7), h = new THREE.Group(); g.position.set(x, y - .1, z); g.scale.setScalar(s); g.rotation.y = face; E.g.add(g); E.mesh(g, new THREE.CylinderGeometry(.045, .065, tall, 7), st, 0, tall / 2, 0);
  for (const [a, q] of [[.4, .45], [3.4, .62]]) { const l = lowBall(g, st, Math.cos(a) * .27, tall * q, S(a) * .27, .30, .035, .15); l.rotation.set(0, -a, .45); } h.position.set(0, tall, .06); h.rotation.x = .95; g.add(h);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 13; i++) { const a = (i + r * .5) / 13 * 6.283, p = lowBall(h, r ? pet2 : pet, Math.cos(a) * .47, -r * .035, S(a) * .47, .23, .025, .085); p.rotation.y = -a; } lowBall(h, E.M('#4a2814', .95), 0, .01, 0, .29, .10, .29); lowBall(h, E.M('#7a4a1e', .95), 0, .055, 0, .17, .085, .17); return g;
}
function poppy(E, x, y, z, s, color) { const g = new THREE.Group(); g.position.set(x, y - .1, z); g.scale.setScalar(s); g.rotation.set((E.r() - .5) * .25, E.r() * 6, (E.r() - .5) * .25); E.g.add(g); E.mesh(g, new THREE.CylinderGeometry(.02, .028, 1.1, 5), E.M('#6fa03e', .85), 0, .55, 0); const m = E.M(color, .65); for (let i = 0; i < 4; i++) { const a = i * 1.571, p = lowBall(g, m, Math.cos(a) * .15, 1.15, S(a) * .15, .17, .13, .15); p.rotation.set(0, -a, .55); } lowBall(g, E.M('#1d1520', .8), 0, 1.16, 0, .07); }
function bee(E, hw, hd, seed) {
  const b = new THREE.Group(), Y = E.M('#ffc21c', .7), K = E.M('#2a1c12', .8), W = E.M('#ffffff', .3, { transparent: true, opacity: .55, depthWrite: false }); E.g.add(b); lowBall(b, Y, 0, 0, 0, .062, .055, .085); lowBall(b, K, 0, .002, -.022, .064, .057, .016); lowBall(b, K, 0, .002, .024, .064, .057, .014); lowBall(b, K, 0, .005, .085, .036); const w = [1, -1].map((s) => { const q = new THREE.Group(); q.position.y = .045; b.add(q); const m = lowBall(q, W, s * .07, .01, -.01, .065, .006, .035); m.castShadow = false; return q; });
  // hangs over one spot for a while, then hurries to the next
  const spot = (n) => { const a = S(n * 12.99 + seed * 78.2) * 43758.5, c = S(n * 39.35 + seed * 11.1) * 24634.6; return [((a - Math.floor(a)) - .5) * hw * 1.8, ((c - Math.floor(c)) - .62) * hd * 1.4]; }, at = (t) => { const u = t / 3.4 + seed, n = Math.floor(u), k = Math.min(1, (u - n) * 2.6), e = k * k * (3 - 2 * k), p = spot(n), q = spot(n + 1); return [p[0] + (q[0] - p[0]) * e + S(t * 5 + seed) * .05, 1.02 + S(k * PI) * .35 + S(t * 7 + seed) * .025, p[1] + (q[1] - p[1]) * e + Math.cos(t * 4 + seed) * .05]; };
  E.w.anim.push((dt, t) => { const [x, y, z] = at(t), [x2, , z2] = at(t + .12); b.position.set(x, y, z); b.rotation.y = Math.atan2(x2 - x, z2 - z); const f = S(t * 70 + seed) * .6 + .25; w[0].rotation.z = f; w[1].rotation.z = -f; });
}
function decor(E0) {
  const { w, hw, hd, r, M, mesh, outside } = E0, ball = lowBall, g = new THREE.Group(); E0.g.add(g); const E = { ...E0, g, ball }, low = w.sun.shadow.mapSize.x < 2048, H = [0, -hd - .95], greens = ['#6a9c34', '#82ad3c', '#58892c', '#a3b84a'];
  blades(E0, Math.round(hw * hd * 4 * (low ? 24 : 46)), () => { const x = (r() - .5) * (hw * 2 - .1), z = (r() - .5) * (hd * 2 - .1); return w.obs.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * .8) || (Math.abs(x) < .7 && z < -hd + .7) ? null : [x, floor(x, z) - .02, z, .12 + r() * .17, .045]; }, greens, low);
  blades(E0, low ? 2000 : 4600, () => { const a = r() * 6.283, q = r() ** .7 * 9, x = Math.cos(a) * (hw + q), z = S(a) * (hd + q); return (Math.abs(x) < hw + .25 && Math.abs(z) < hd + .25) || Math.hypot(x, z + hd + .95) < 2 ? null : [x, outside(x, z) - .04, z, .35 + r() * .75, .09]; }, [...greens, '#c9bd62'], low);
  const free = (x, z) => !((Math.abs(x) < hw + .7 && Math.abs(z) < hd + .7) || (z > hd && Math.abs(x) < hw * .8) || Math.hypot(x, z + hd + .95) < 2.7);
  // rows of sunflowers behind the fence, looking in; poppies and cornflowers between them
  for (let k = 0; k < 2; k++) for (let i = 0; i < 26; i++) { const x = -hw * 1.25 + i / 25 * hw * 2.5 + (r() - .5) * .4, z = -hd - 1.5 - k * 1.5 - r() * .5; if (free(x, z)) sunflower(E, x, outside(x, z), z, .85 + r() * .35 + k * .25, (r() - .5) * .5, 1.8 + r() * .7); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -hd * .8 + i / 5 * hd * 1.5 + (r() - .5) * .4, x = s * (hw + 1.5 + r() * 1.1); sunflower(E, x, outside(x, z), z, .85 + r() * .3, -s * (.75 + r() * .4), 1.7 + r() * .6); }
  for (let i = 0; i < 70; i++) { const a = r() * 6.283, q = .8 + r() * 4, x = Math.cos(a) * (hw * 1.1 + q), z = S(a) * (hd * 1.1 + q), y = outside(x, z); if (free(x, z)) poppy(E, x, y, z, .55 + r() * .5, ['#e8352c', '#e8352c', '#f0553a', '#4f7df0', '#ffffff'][Math.floor(r() * 5)]); }
  // bushes round the house, and daisies on its roof
  const leaf = M('#4f8c34', .95), cols = ['#ffd24a', '#ff7a4d', '#ffffff', '#ff86b6']; for (let i = 0; i < 9; i++) { const a = i / 9 * 5 + 2.2, x = H[0] + Math.cos(a) * 1.25, z = H[1] + S(a) * 1.25; if (Math.abs(x) < .72 && z > H[1]) continue; ball(g, leaf, x, .16, z, .36, .3, .32); for (let k = 0; k < 5; k++) daisy(E, g, x + Math.cos(k * 1.26 + i) * .25, .37 - (k % 2) * .07, z + S(k * 1.26 + i) * .23, .065, cols[(i + k) % 4]); }
  for (const [a, y, s] of [[.5, 2.52, .15], [2.1, 2.3, .17], [3.4, 2.62, .14], [5.2, 2.42, .16], [1.2, 2.85, .12]]) { const q = 1.86 - Math.max(0, y - 1.9) * 1.05, d = daisy(E, g, H[0] + Math.cos(a) * q, y, H[1] + S(a) * q, s, '#ffcf3a'); d.lookAt(H[0] + Math.cos(a) * 9, y + 7, H[1] + S(a) * 9); d.rotateX(PI / 2); }
  // full green trees far away
  const crown = ['#5d9a3a', '#74ab42', '#4c8834', '#8bb84c'], bark = M('#7a5a48', 1); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + r() * .12, q = 22 + r() * 11, h = 4 + r() * 3, x = Math.cos(a) * q, z = S(a) * q, y = outside(x, z), m = M(crown[Math.floor(r() * 4)], 1); mesh(g, new THREE.CylinderGeometry(.22, .4, h, 8), bark, x, y + h / 2, z).castShadow = false; for (let k = 0; k < 5; k++) ball(g, m, x + Math.cos(k * 1.5) * 1.4 * (k ? 1 : 0), y + h + (k ? r() * .9 : 1.2), z + S(k * 1.5) * 1.4 * (k ? 1 : 0), 1.6 + r() * .5, 1.35, 1.6 + r() * .5).castShadow = false; }
  for (let i = 0; i < 5; i++) bee(E0, hw, hd, i * 1.37 + .4); ['#ff9d2e', '#fff2b0', '#6fb2ff'].forEach((c, i) => butterfly(E0, c, hw, hd, i * 2.3 + 1)); batch(g);
}
export const summer = {
  name: 'Summer', kit, halo: [.02, .085, .07],
  w: { sub: 'Every flower hides its pattern until you pick it. Find the match.', first: 'Find this flower!', next: 'Now find this one!', cap: 'Find this one', items: 'flowers', the: 'THE flower', pick: 'Pick', tap: 'Tap a flower to pick it', key: 'Pick a flower', match: 'A match? Take it to the red machine. If not, pick another and this one blows away.', join: 'Joining at the next flower', share: 'Come find the flower with me!', idle: ['Drop your', 'flower here'], yes: 'Match!', no: 'Not a match' },
  top() { const g = new THREE.Group(), E = { g, M: (c, r = .8, k = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...k }), mesh: (p, q, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(q, m); b.position.set(x, y, z); p.add(b); return b; } }; for (const [x, s] of [[-.36, .30], [-.06, .24], [.32, .32]]) { lowBall(g, E.M('#4f8c34'), x, 2.15, .02, .19, .08, .15); sunflower(E, x, 2.2, .04, s, 0, .32); } batch(g); return g; },
  world: { snow: 0, fog: '#d3ebf4', sky: [[1, .93, .76], [.50, .80, .98], [.13, .46, .90]], hemi: ['#dff1ff', '#97a84e', 1.2], sun: ['#ffeebf', 3.2], ground: '#93b04a', base: '#57802f', blades: '#86ab40', deep: .5, low: .34, fall: { c: '#fff4c8', size: 1.5, speed: .3, n: 120 }, puff: ['#ffd24a', '#ff86b6', '#ffffff', '#9fd46a'], gone: 1, decor,
    pot(t, { M, mesh, lathe }) { const W = M('#a8743f', .9), K = M('#5a5f68', .5, { metalness: .5 }), E = { M, mesh, g: t }; mesh(t, lathe([[0, .02], [.33, .02], [.40, .28], [.39, .55], [.34, .55], [.33, .48], [0, .48]]), W); mesh(t, new THREE.CylinderGeometry(.378, .362, .05, 28, 1, true), K, 0, .14, 0); mesh(t, new THREE.CylinderGeometry(.408, .408, .05, 28, 1, true), K, 0, .42, 0); lowBall(t, M('#4f8c34', .95), 0, .5, 0, .32, .14, .32); for (const [x, z, s, f, h] of [[0, -.08, .5, .1, 1.5], [-.17, .08, .42, -.5, 1.15], [.18, .07, .44, .5, .95]]) sunflower(E, x, .5, z, s, f, h); batch(t); } },
};
