// Spring: a clover garden. Clovers stand folded up (as real ones do at night) and all look alike; lift one and it opens.
// About one in six has four leaves, each with its own white lines; the card shows which lines to find. Some three-leaf ones
// carry a petal or a butterfly where a fourth leaf would be.
import * as THREE from 'three'; import { uT, batch, lowBall, daisy, blades, butterfly, floor } from './garden.js?v=325fde3';
const COUNT = { small: 320, medium: 650, large: 1100 }, MAXN = 1100, PLAIN = 0, PETAL = 1, BUTTERFLY = 2, FOUR = 3, LINES = 10, TRIMS = 3;
// its number (sid) = what it is (above) + 4 * white lines + 40 * trim (none, white rim, two dots)
const num = (what, line, trim) => what + 4 * line + 40 * trim, lineOf = (sid) => Math.floor(sid / 4) % LINES, trimOf = (sid) => Math.floor(sid / 40);

// ---------- the white lines, drawn along one leaf: x from the middle (0) to the tip (about 1), y across. Card and clover use the same ones. ----------
const heartPath = (c) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(.2, .1, .36, .54, .74, .53); c.bezierCurveTo(.97, .52, 1.1, .2, .88, 0); c.bezierCurveTo(1.1, -.2, .97, -.52, .74, -.53); c.bezierCurveTo(.36, -.54, .2, -.1, 0, 0); };
const way = (c, ...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }, vee = (c, x) => way(c, [x + .28, .56], [x, 0], [x + .28, -.56]), peak = (c, x) => way(c, [x - .28, .5], [x, 0], [x - .28, -.5]), bar = (c, x) => way(c, [x, .6], [x, -.6]);
const LINE = [(c) => vee(c, .5), (c) => { vee(c, .52); vee(c, .28); }, (c) => peak(c, .70), (c) => { peak(c, .74); peak(c, .50); }, (c) => bar(c, .56), (c) => { bar(c, .62); bar(c, .38); }, (c) => way(c, ...[-3, -2, -1, 0, 1, 2, 3].map((i) => [i % 2 ? .46 : .68, i * .17])),
  (c) => { for (const y of [-.24, 0, .24]) way(c, [.16, y * .2], [y ? .68 : .76, y]); }, (c) => { c.beginPath(); c.arc(.60, 0, .18, 0, 7); c.stroke(); }, (c) => { c.save(); c.translate(.36, 0); c.scale(.5, .5); c.lineWidth *= 2; heartPath(c); c.stroke(); c.restore(); }];
const TRIM = [() => {}, (c) => { c.save(); c.lineWidth = .17; heartPath(c); c.stroke(); c.restore(); }, (c) => { for (const y of [-.31, .31]) { c.beginPath(); c.arc(.82, y, .062, 0, 7); c.fill(); } }];
const white = (c, color) => { c.strokeStyle = c.fillStyle = color; c.lineWidth = .085; c.lineJoin = c.lineCap = 'round'; };
function lineTexture() {      // each drawing in its own channel, four to a layer
  const Z = 192, all = [...LINE, TRIM[1], TRIM[2]], data = new Uint8Array(Z * Z * 4 * 3), cv = document.createElement('canvas'); cv.width = cv.height = Z; const c = cv.getContext('2d', { willReadFrequently: true });
  all.forEach((f, n) => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, Z, Z); c.setTransform(Z / 1.2, 0, 0, Z / 1.2, .05 * Z, Z / 2); white(c, '#fff'); f(c); const d = c.getImageData(0, 0, Z, Z).data, o = Math.floor(n / 4) * Z * Z * 4 + n % 4; for (let i = 0; i < Z * Z; i++) data[o + i * 4] = d[i * 4 + 3]; });
  const t = new THREE.DataArrayTexture(data, Z, Z, 3); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------- the clover: four heart leaves and a stem. The fourth leaf only shows while opening, and only on those that have something there. ----------
const bez = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
function half(n) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push(t < .62 ? [bez(0, .2, .36, .74, t / .62), bez(0, .1, .54, .53, t / .62)] : [bez(.74, .97, 1.1, .88, (t - .62) / .38), bez(.53, .52, .2, 0, (t - .62) / .38)]); } return o; }
function cloverGeometry(n) {
  const p = [], part = [], edge = [], ix = [], out = half(10), K = 1;
  for (let leaf = 0; leaf < 4; leaf++) for (const s of [1, -1]) { const b = p.length / 3; out.forEach(([x, z], i) => { const m = .88 * i / (out.length - 1); for (let k = 0; k <= K; k++) { const u = k / K; p.push(m + (x - m) * u, 0, s * z * u); part.push(leaf); edge.push(u); } }); for (let i = 0; i < out.length - 1; i++) for (let k = 0; k < K; k++) { const a = b + i * (K + 1) + k, c = a + K + 1; s > 0 ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  const S = 6, H = 5, b = p.length / 3; for (let j = 0; j <= H; j++) for (let i = 0; i < S; i++) { const a = i / S * 6.283; p.push(Math.cos(a), -j / H, Math.sin(a)); part.push(4); edge.push(0); } for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) { const a = b + j * S + i, c = b + j * S + (i + 1) % S; ix.push(a, c, a + S, c, c + S, a + S); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(part), 1)); g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(edge), 1)); g.setIndex(ix);
  for (const [k, c] of [['aPos', 3], ['aQ', 4], ['aSt', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g;
}
// aSt: kind, highlighted, size, how far open
const HEAD = `attribute vec3 aPos; attribute vec4 aQ, aSt; attribute float part, edge; uniform float uT;
  vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 az(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
  void clover(vec3 v, out vec3 P, out vec3 N) {
    float o = aSt.w, f = 1. - o, kd = mod(floor(aSt.x + .5), 4.), four = step(.5, kd), late = smoothstep(.25, .85, o);
    if (part < 3.5) {
      float fly = step(2.5, part) * step(1.5, kd) * step(kd, 2.5), a = f * 1.1 + .1 + fly * (.45 + .4 * sin(uT * 9.)) * o, b = mix(.1, 1.36, f), s = v.z < 0. ? -1. : 1., w = abs(v.z);
      vec3 q = vec3(v.x, w * sin(a) - f * v.x * v.x * .1, s * w * cos(a)), n = vec3(0., cos(a), -s * sin(a));
      float k = step(2.5, part) * (1. - four * late), decoy = step(2.5, part) * step(kd, 2.5); q *= (1. - k) * (1. - decoy * .16); q.x += .05;
      q = vec3(q.x * cos(b) - q.y * sin(b), q.x * sin(b) + q.y * cos(b), q.z); n = vec3(n.x * cos(b) - n.y * sin(b), n.x * sin(b) + n.y * cos(b), n.z);
      float t = part * mix(2.0944, 1.5708, four * late) + .7854 * o; P = az(q, t); N = az(n, t); P *= mix(.8, 1., o);
    } else {
      float h = -v.y, L = mix(1.45, 1.0, o), t = o * 1.5; vec3 q = vec3(v.x * .055 + .16 * h * h * o, -h * L - .02, v.z * .055); N = vec3(v.x, 0., v.z);
      P = vec3(q.x, q.y * cos(t) + q.z * sin(t), -q.y * sin(t) + q.z * cos(t)); N = vec3(N.x, N.z * sin(t), N.z * cos(t));
    }
    float sway = f * .035 * sin(uT * 1.6 + aPos.x * 1.7 + aPos.z * 1.1); P = qr(aQ, P * aSt.z); N = qr(aQ, N); P.x += sway * max(0., 1. + (P.y - .2) * 2.); P += aPos;
  }`;
function material() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .62, side: THREE.DoubleSide, envMapIntensity: .7 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.uniforms.uLines = { value: lineTexture() }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nvarying vec3 vL; flat varying float vKind; varying float vPart, vLit, vOpen; varying float vId;`)
      .replace('#include <beginnormal_vertex>', 'vec3 cP, cN; clover(position, cP, cN); vec3 objectNormal = cN;').replace('#include <begin_vertex>', 'vec3 transformed = cP; vL = vec3(position.x, edge, position.z); vPart = part; vKind = aSt.x; vLit = aSt.y; vOpen = aSt.w; vId = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uLines; varying vec3 vL; flat varying float vKind; varying float vPart, vLit, vOpen; varying float vId;\nfloat inkAt(vec2 p, float n) { vec4 c = texture(uLines, vec3((p.x + .06) / 1.2, p.y / 1.2 + .5, floor(n / 4. + .01))); float i = mod(n, 4.); return i < .5 ? c.r : i < 1.5 ? c.g : i < 2.5 ? c.b : c.a; }')
      .replace('#include <map_fragment>', `float id = floor(vKind + .5), kd = mod(id, 4.), line = mod(floor(id / 4.), 10.), trim = floor(id / 40.); vec3 k = mix(vec3(.045, .27, .05), vec3(.13, .45, .06), vId * .8 + .2 * vL.x);
      if (vPart < 3.5) { float x = vL.x, z = abs(vL.z); k *= .74 + .4 * smoothstep(0., .07, z); k *= 1. - .16 * smoothstep(.80, 1., vL.y);
        float band = x - .50 - z * .5, mk = inkAt(vL.xz, line); if (trim > .5) mk = max(mk, inkAt(vL.xz, 9. + trim)); k = mix(k, vec3(.50, .76, .36), smoothstep(.11, .03, abs(band)) * smoothstep(0., .05, z) * .16 * (1. - vOpen)); k = mix(k, vec3(.90, .97, .84), mk * smoothstep(.4, .9, vOpen)); k *= mix(.8 + .35 * smoothstep(0., .9, x), 1., vOpen);
        if (vPart > 2.5 && kd < 2.5) { float wing = step(1.5, kd);
          vec3 petal = mix(vec3(1., .30, .50), vec3(1., .72, .82), smoothstep(.1, .9, x)), fly = mix(vec3(1., .42, .02), vec3(.04, .03, .05), max(smoothstep(.74, .84, vL.y), smoothstep(.07, .03, z))); fly = mix(fly, vec3(1.), step(.86, vL.y) * step(.5, sin(x * 34.)) * .9); k = mix(petal, fly, wing); }
      } else k = vec3(.20, .42, .10); k = mix(k, vec3(1., .60, .06), vLit * .72); diffuseColor.rgb = k;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .10 + vec3(1., .5, .04) * vLit * .18;');
  }; m.customProgramCacheKey = () => 'clover'; return m;
}
function depthMaterial() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed, cN; clover(position, transformed, cN);'); }; m.customProgramCacheKey = () => 'cloverdepth'; return m; }

// the picture on the card
function draw(cv, sid) {
  const W = cv.width, c = cv.getContext('2d'); c.clearRect(0, 0, W, W); c.save(); c.translate(W / 2, W * .47); c.scale(W * .43, W * .43); c.lineCap = 'round'; c.strokeStyle = '#5fa83d'; c.lineWidth = .07; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(.03, .6, .26, 1.08); c.stroke();
  for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.translate(.04, 0); const g = c.createLinearGradient(0, 0, 1, 0); g.addColorStop(0, '#2f8f35'); g.addColorStop(1, '#69c74a'); heartPath(c); c.fillStyle = g; c.fill(); c.clip(); c.strokeStyle = '#24762c'; c.lineWidth = .025; c.beginPath(); c.moveTo(0, 0); c.lineTo(.88, 0); c.stroke(); white(c, '#f4fdec'); LINE[lineOf(sid)](c); TRIM[trimOf(sid)](c); c.restore(); } c.restore();
}
async function kit() {
  const g = cloverGeometry(MAXN), mesh = new THREE.Mesh(g, material()); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthMaterial();
  return { g, mesh, R: .42, hold: .40, stand: .42, count: (s, size) => COUNT[size], draw, tick: (t) => { uT.value = t; }, mine: null,
    // who is what this round: one four-leaf clover like the card, other four-leaf ones with other lines (some nearly right), and some with
    // something that looks like a fourth leaf
    assign(f, r, past = []) {
      const any = (what) => num(what, Math.floor(r() * LINES), Math.floor(r() * TRIMS)), last = past.length ? lineOf(past[past.length - 1]) : -1; let t = any(FOUR); for (let i = 0; i < 40 && (past.includes(t) || lineOf(t) === last); i++) t = any(FOUR); const L = lineOf(t), T = trimOf(t);
      for (let i = 0; i < f.n; i++) { const u = r(); let k = any(u < .17 ? FOUR : u < .22 ? PETAL : u < .27 ? BUTTERFLY : PLAIN); if (u < .06) k = r() < .5 ? num(FOUR, L, (T + 1 + Math.floor(r() * 2)) % 3) : num(FOUR, (L + 1 + Math.floor(r() * 9)) % 10, T); if (k === t) k = num(FOUR, (L + 1) % 10, T); f.sid[i] = k; } f.sid[f.target] = t;
    } };
}

// ---------- the garden ----------
function tulip(E, x, z, s, color, y = E.outside(x, z)) { const g = new THREE.Group(); g.position.set(x, y - .1, z); g.scale.setScalar(s); g.rotation.set((E.r() - .5) * .2, E.r() * 6, (E.r() - .5) * .2); E.g.add(g); const st = E.M('#5c9a3c', .8); E.mesh(g, new THREE.CylinderGeometry(.035, .05, 1.7, 8), st, 0, .85, 0); E.mesh(g, E.lathe([[0, 1.62], [.16, 1.66], [.25, 1.82], [.24, 2.02], [.17, 2.2]]), E.M(color, .6, { side: THREE.DoubleSide })); for (let i = 0; i < 3; i++) { const p = E.ball(g, E.M(color, .6), Math.cos(i * 2.094) * .13, 2.06, Math.sin(i * 2.094) * .13, .13, .2, .09); p.rotation.y = -i * 2.094 + 1.57; } for (const q of [0, 2.4]) { const l = E.ball(g, st, Math.cos(q) * .17, .55, Math.sin(q) * .17, .035, .55, .12); l.rotation.set(0, -q, -.22); } return g; }
function decor(E) {
  const { w, hw, hd, r, M, mesh, outside } = E, ball = lowBall, g = new THREE.Group(), E0 = E; E0.g.add(g); E = { ...E, g, ball }; const low = w.sun.shadow.mapSize.x < 2048, greens = ['#4f9a33', '#63ad3c', '#3f8630', '#79b948'];
  blades(E0, Math.round(hw * hd * 4 * (low ? 26 : 52)), () => { const x = (r() - .5) * (hw * 2 - .1), z = (r() - .5) * (hd * 2 - .1); return w.obs.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * .8) || (Math.abs(x) < .7 && z < -hd + .7) ? null : [x, floor(x, z) - .02, z, .13 + r() * .17, .045]; }, greens, low);
  blades(E0, low ? 1800 : 4200, () => { const a = r() * 6.283, q = r() ** .7 * 8, x = Math.cos(a) * (hw + q), z = Math.sin(a) * (hd + q); return Math.abs(x) < hw + .25 && Math.abs(z) < hd + .25 ? null : Math.hypot(x, z + hd + .95) < 2 ? null : [x, outside(x, z) - .04, z, .3 + r() * .6, .09]; }, greens, low);
  const cols = ['#ff5f7e', '#ffc93a', '#ff8a3d', '#c65bd6', '#ff9fc4', '#ffffff', '#e8364f']; for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283 + r() * .15, q = 1 + r() * 3, x = Math.cos(a) * (hw * 1.12 + q), z = Math.sin(a) * (hd * 1.12 + q); if (Math.abs(x) < hw + .6 && Math.abs(z) < hd + .6) continue; if (z > hd && Math.abs(x) < hw * .75) continue; if (Math.hypot(x, z + hd + .95) < 2.6) continue; tulip(E, x, z, .85 + r() * .7, cols[Math.floor(r() * cols.length)]); }
  // little flowers low in the grass, and bushes by the house where the snow drifts were
  for (let i = 0; i < 16 + hw * hd * .5; i++) { const x = (r() - .5) * (hw * 2 - .8), z = (r() - .5) * (hd * 2 - .8); if (w.obs.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + .2) || (Math.abs(x) < .9 && z < -hd + 1)) continue; daisy(E, g, x, floor(x, z) + .12 + r() * .07, z, .07 + r() * .03, ['#ffffff', '#ffffff', '#ffe27a', '#cfe0ff'][Math.floor(r() * 4)]).rotation.set((r() - .5) * .5, 0, (r() - .5) * .5); }
  const leaf = M('#4c8f3a', .95), H = [0, -hd - .95]; for (let i = 0; i < 9; i++) { const a = i / 9 * 5.0 + 2.2, x = H[0] + Math.cos(a) * 1.25, z = H[1] + Math.sin(a) * 1.25; if (Math.abs(x) < .72 && z > H[1]) continue; ball(g, leaf, x, .16, z, .36, .3, .32); for (let k = 0; k < 5; k++) daisy(E, g, x + Math.cos(k * 1.26 + i) * .25, .37 - (k % 2) * .07, z + Math.sin(k * 1.26 + i) * .23, .065, cols[(i + k) % cols.length]); }
  for (const [a, y, s] of [[.5, 2.52, .15], [2.1, 2.3, .17], [3.4, 2.62, .14], [5.2, 2.42, .16], [4.3, 2.12, .13], [1.2, 2.85, .12]]) { const q = 1.86 - Math.max(0, y - 1.9) * 1.05; const d = daisy(E, g, H[0] + Math.cos(a) * q, y, H[1] + Math.sin(a) * q, s, cols[Math.floor(a * 3) % cols.length]); d.lookAt(H[0] + Math.cos(a) * 9, y + 7, H[1] + Math.sin(a) * 9); d.rotateX(Math.PI / 2); }
  // blossom trees far away, on round green hills
  const pink = ['#f7b3cd', '#fbd0de', '#f39bbd', '#a9d27c', '#8fc26a'], bark = M('#7a5a48', 1); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + r() * .12, q = 22 + r() * 11, h = 4 + r() * 3, x = Math.cos(a) * q, z = Math.sin(a) * q, y = outside(x, z), m = M(pink[Math.floor(r() * pink.length)], 1); mesh(g, new THREE.CylinderGeometry(.22, .4, h, 8), bark, x, y + h / 2, z).castShadow = false; for (let k = 0; k < 5; k++) { const b = ball(g, m, x + Math.cos(k * 1.5) * 1.3 * (k ? 1 : 0), y + h + (k ? r() * .9 : 1.1), z + Math.sin(k * 1.5) * 1.3 * (k ? 1 : 0), 1.5 + r() * .5, 1.25, 1.5 + r() * .5); b.castShadow = false; } }
  ['#ffb52e', '#7fb4ff', '#ff86b6', '#ffffff', '#c79bff'].forEach((c, i) => butterfly(E0, c, hw, hd, i * 1.7 + 1)); batch(g);
}
export const spring = {
  name: 'Spring', kit, halo: [.045, .10, .30],
  w: { sub: 'Find the four-leaf clover with the same white lines.', first: 'Find this four-leaf clover!', next: 'Now find this one!', cap: 'Find this one', items: 'clovers', the: 'the four-leaf clover', pick: 'Lift', tap: 'Tap a clover to lift it', key: 'Lift a clover', match: 'Four leaves and the same lines? Take it to the red machine. If not, lift another and this one blows away.', join: 'Joining at the next clover', share: 'Come find the four-leaf clover with me!', idle: ['Drop your', 'clover here'], yes: 'Lucky!', no: 'Not a match' },
  top() { const g = new THREE.Group(), E = { M: (c, r = .8, k = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...k }), ball: (p, m, x, y, z, a, b = a, c = a) => { const q = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), m); q.position.set(x, y, z); q.scale.set(a, b, c); q.castShadow = true; p.add(q); return q; } }; for (const [x, y, z, s, c, t] of [[-.38, 2.2, .1, .15, '#ffffff', .5], [-.1, 2.24, .06, .11, '#ff9fc4', .7], [.36, 2.2, .1, .14, '#ffd24a', .4]]) { E.ball(g, E.M('#4c8f3a'), x, 2.15, .02, s * 1.2, .08, .15); daisy(E, g, x, y, z, s, c).rotation.x = t; } return g; },
  world: { snow: 0, fog: '#d9ecf2', sky: [[1, .95, .84], [.66, .86, .98], [.28, .58, .92]], hemi: ['#e6f4ff', '#8fae5a', 1.25], sun: ['#fff0cf', 2.9], ground: '#79ab4a', base: '#4f7f31', blades: '#6fae42', deep: .5, low: .34, fall: { c: '#ffc4d9', size: 2.6, speed: .55, n: 170 }, puff: ['#8fd06a', '#bfe88f', '#ffc4d9'], gone: 1, decor,
    pot(t, { M, mesh, lathe }) { const ball = lowBall; mesh(t, lathe([[0, .04], [.24, .04], [.35, .5], [.4, .51], [.4, .62], [.33, .62], [.32, .54], [0, .54]]), M('#c4693f', .9)); const E = { M, ball }; ball(t, M('#4c8f3a', .95), 0, .64, 0, .34, .22, .34); ['#ff6f91', '#ffd24a', '#ffffff', '#c79bff', '#ff9d5c', '#ff6f91', '#ffffff'].forEach((c, i) => { const a = i * .9, q = i ? .25 : 0; const d = daisy(E, t, Math.cos(a) * q, .84 + (i ? (i % 2) * .06 : .12), Math.sin(a) * q, .13, c); d.rotation.set(Math.sin(a) * .5 * (i ? 1 : 0) + .15, 0, -Math.cos(a) * .5 * (i ? 1 : 0)); }); batch(t); } },
};
