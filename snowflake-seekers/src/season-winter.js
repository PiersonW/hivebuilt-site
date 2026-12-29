// Winter: snowflakes. Every one is different and lies in plain sight; the card shows which one to find.
// Drawn in one go with instancing; shapes come from a stack of small distance pictures, so edges stay sharp up close.
import * as THREE from 'three';
import { N, EXT, RANGE, FLAKES, differs, bake, draw } from './flakes.js?v=b64da1f';
const tex = (data, S, n) => { const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.anisotropy = 4; t.needsUpdate = true; return t; };
async function bakeAll(progress) { const S = 64, b = new Uint8Array(S * S * 2 * N); let t = performance.now(); for (let i = 0; i < N; i++) { bake(i, S, b, i * S * S * 2); if (performance.now() - t > 24) { progress(i / N); await new Promise((r) => setTimeout(r)); t = performance.now(); } } return tex(b, S, N); }

const time = { value: 0 };
function flakeMaterial(map, size) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .32, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .55 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTex = { value: map }; s.uniforms.uT = time; s.uniforms.uPx = { value: 1 / size };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      in vec3 aPos; in vec4 aQ; in vec4 aSt; out vec2 vP; out vec3 vTx; out vec3 vTy; flat out vec4 vSt; flat out float vShell; flat out float vId;
      vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = qr(aQ, vec3(0., 1., 0.));')
      .replace('#include <begin_vertex>', `vP = position.xz * ${EXT.toFixed(2)}; vSt = aSt; vShell = position.y; vId = float(gl_InstanceID);
      vec3 transformed = aPos + qr(aQ, vec3(position.x, -position.y * .055, position.z) * vec3(${EXT.toFixed(2)}, 1., ${EXT.toFixed(2)}) * aSt.z);
      vTx = normalMatrix * qr(aQ, vec3(1., 0., 0.)); vTy = normalMatrix * qr(aQ, vec3(0., 0., 1.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2DArray uTex; uniform float uT, uPx; in vec2 vP; in vec3 vTx; in vec3 vTy; flat in vec4 vSt; flat in float vShell; flat in float vId; float gH;
      vec2 fs(vec2 p) { return texture(uTex, vec3(abs(p) / ${EXT.toFixed(2)}, vSt.x)).rg; }
      float hg(vec2 s) { return sqrt(clamp((s.r - .5) * ${(RANGE / .05).toFixed(2)}, 0., 1.)) - s.g * .45; }`)
      .replace('#include <map_fragment>', `vec2 s0 = fs(vP); float dd = (s0.r - .5) * ${RANGE.toFixed(2)}, aa = max(fwidth(dd), 1e-4); diffuseColor.a = clamp(dd / aa + .5, 0., 1.); if (diffuseColor.a < .06) discard; gH = hg(s0);
      vec3 ice = mix(vec3(.34, .54, .92), vec3(.93, .97, 1.), clamp(gH, 0., 1.)); ice *= mix(vec3(1.), vec3(.13, .27, .62), vSt.w); ice *= 1. - .42 * s0.g; if (vShell > .5) ice *= vec3(.36, .5, .78);
      float seen = step(1.5, vSt.y), lit = mod(vSt.y, 2.); ice = mix(ice, ice * vec3(.60, .60, .86), seen); ice = mix(ice, vec3(1., .56, .06) * (vShell > .5 ? .5 : 1.), lit * .85); diffuseColor.rgb = ice;`)
      .replace('#include <normal_fragment_maps>', `float e = uPx * 1.2; float hx = hg(fs(vP + vec2(e, 0.))) - hg(fs(vP - vec2(e, 0.))), hy = hg(fs(vP + vec2(0., e))) - hg(fs(vP - vec2(0., e)));
      if (vShell < .5) diffuseColor.rgb *= clamp(1. + (hy - hx) * .32, .6, 1.12); if (vShell < .5) normal = normalize(normal - normalize(vTx) * hx * .55 - normalize(vTy) * hy * .55);`)
      .replace('#include <emissivemap_fragment>', `vec2 gc = floor(vP * 26.); float gr = fract(sin(dot(gc, vec2(12.98, 78.23)) + vId * 3.7) * 43758.5); float gl = pow(max(0., sin(gr * 60. + uT * (.6 + gr) + dot(normalize(vViewPosition), vec3(31., 17., 23.)) * 3.)), 60.) * step(.86, gr);
      totalEmissiveRadiance += vec3(.9, .97, 1.) * gl * (1. - vSt.w) * (1. - seen) * .9 + vec3(1., .5, .04) * lit * (.3 + .15 * sin(uT * 7.));`);
  }; m.customProgramCacheKey = () => 'flake' + size; return m;
}
// two stacked sheets give each flake a visible thickness
function sheets() { const p = [], ix = []; [1, 0].forEach((s, k) => { p.push(-1, s, -1, 1, s, -1, 1, s, 1, -1, s, 1); const o = k * 4; ix.push(o, o + 2, o + 1, o, o + 3, o + 2); }); return [new Float32Array(p), ix]; }
function flakeGeometry(n) {
  const g = new THREE.InstancedBufferGeometry(), [p, ix] = sheets(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  for (const [k, c] of [['aPos', 3], ['aQ', 4], ['aSt', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g;
}

const PER = 11;                                      // flakes per square unit of garden
async function kit(progress) {
  const map = await bakeAll(progress), g = flakeGeometry(N), mesh = new THREE.Mesh(g, flakeMaterial(map, 64)); mesh.receiveShadow = true;
  // the flake in your own hands gets a sharper picture
  const mt = new THREE.DataArrayTexture(new Uint8Array(192 * 192 * 2), 192, 192, 1); mt.format = THREE.RGFormat; mt.minFilter = THREE.LinearMipmapLinearFilter; mt.magFilter = THREE.LinearFilter; mt.generateMipmaps = true;
  const own = new THREE.Mesh(flakeGeometry(1), flakeMaterial(mt, 192)); own.frustumCulled = false; own.visible = false;
  return { g, mesh, R: .27, hold: .3, count: (s) => Math.min(N, Math.round(s.W * s.D * PER)), shapes: N, twins: (a, b) => differs(FLAKES[a], FLAKES[b]) < 2, draw, tick: (t) => { time.value = t; }, mine: { mesh: own, load(id) { bake(id, 192, mt.image.data, 0); mt.needsUpdate = true; } } };
}
export const winter = {
  name: 'Winter', kit, halo: [.045, .10, .30],
  w: { sub: 'Every snowflake is different. Find the match.', first: 'Find this snowflake!', next: 'Now find this one!', cap: 'Find this one', items: 'snowflakes', the: 'THE snowflake', pick: 'Pick up', tap: 'Tap a snowflake to pick it up', key: 'Pick up a snowflake', match: 'Does it match? Take it to the red machine. If not, pick up another and this one melts away.', join: 'Joining at the next snowflake', share: 'Come find snowflakes with me!', idle: ['Drop your', 'snowflake here'], yes: 'Match!', no: 'Not a match' },
  world: { snow: 1, fog: '#cddff5', sky: [[1, .86, .76], [.62, .76, .96], [.29, .46, .80]], hemi: ['#cfe2ff', '#8199d6', 1.15], sun: ['#ffdcb0', 2.7], ground: '#eef5ff', base: '#6f93dd', deep: .235, low: 0, fall: { c: '#ffffff', size: 1, speed: 1 }, puff: ['#ffffff'] },
};
