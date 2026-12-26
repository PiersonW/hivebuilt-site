// The forest, grown in code: snow-loaded spruces with drooping boughs, a bare dead tree, and pictures of each
// (taken once at start-up) that stand in for the thousands of trees further away. No downloads.
import * as THREE from 'three';
import { rng } from './noise.js';
import { TREE_VARIANTS } from './terrain.js';
import { noiseTex } from './noisetex.js';
import { uTime } from './atmos.js';

// ---------- one bough, drawn needle by needle. Colour picture + where snow sits on it ----------
function boughTextures(low) {
  const W = low ? 256 : 512, H = W / 2, r = rng(11);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cc = mk(), cs = mk(), g = cc.getContext('2d'), s = cs.getContext('2d');
  g.lineCap = s.lineCap = 'round';
  s.fillStyle = '#000'; s.fillRect(0, 0, W, H);
  const k = W / 512;
  // a twig with needles both sides
  const twig = (x, y, a, L, depth) => {
    const n = Math.max(4, L / (3.4 * k)), dx = Math.cos(a), dy = Math.sin(a);
    g.strokeStyle = '#4a3524'; g.lineWidth = (depth ? 1.6 : 4) * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * L, y + dy * L); g.stroke();
    for (let i = 0; i < n; i++) {
      const t = i / n, px = x + dx * L * t, py = y + dy * L * t, nl = (depth ? 17 : 14) * k * (1 - t * 0.35) * (0.8 + r() * 0.4);
      for (const sd of [-1, 1]) {
        const na = a + sd * (0.75 + r() * 0.35), v = 0.55 + r() * 0.6;
        g.strokeStyle = `rgb(${38 * v + 14 * t | 0},${68 * v + 22 * t | 0},${44 * v + 6 * t | 0})`; g.lineWidth = 2.6 * k;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); g.stroke();
      }
    }
    // snow lies in clumps along it
    for (let i = 0; i < L / (7 * k); i++) {
      const t = r() * 0.96, q = (depth ? 7 : 11) * k * (0.6 + r() * 0.8) * (1 - t * 0.35), px = x + dx * L * t, py = y + dy * L * t;
      const gr = s.createRadialGradient(px, py, 0, px, py, q); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      s.fillStyle = gr; s.beginPath(); s.arc(px, py, q, 0, 6.283); s.fill();
    }
  };
  // side twigs shorten toward the tip, so the bough is a long feathery triangle
  const N = 25;
  for (let i = 0; i < N; i++) for (const sd of [-1, 1]) {
    const t = 0.03 + (i + r() * 0.5) / N * 0.93, L = (H * 0.5) * (1 - t * 0.86) * (0.78 + r() * 0.34) * Math.min(1, 0.55 + t * 4);
    twig(t * W, H / 2, sd * (0.98 - t * 0.32 + (r() - 0.5) * 0.12), L, 1);
  }
  twig(2, H / 2, 0, W * 0.96, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = low ? 1 : 4; return t; };
  // (fill the see-through parts with needle green so distant boughs don't get dark rims)
  const back = mk(), b = back.getContext('2d'); b.drawImage(cc, 0, 0);
  const im = b.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 32; d[i + 1] = 56; d[i + 2] = 38; d[i + 3] = 1; }
  b.putImageData(im, 0, 0);
  return { map: T(back, true), snow: T(cs, false) };
}

// ---------- shapes ----------
class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, v, shade, kind) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(shade, kind); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(this.c, 2));   // shade, 0 bark / 1 bough
    g.setIndex(this.i); return g;
  }
  limb(a, b, ra, rb, sides, shade = 1) {
    const d = b.clone().sub(a).normalize(), x = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x), L = a.distanceTo(b);
    const o = this.p.length / 3;
    for (let k = 0; k <= sides; k++) {
      const t = k / sides * 6.2832, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t));
      this.v(a.clone().addScaledVector(n, ra), n, k / sides, 0, shade, 0); this.v(b.clone().addScaledVector(n, rb), n, k / sides, L, shade, 0);
    }
    for (let k = 0; k < sides; k++) { const q = o + k * 2; this.tri(q, q + 2, q + 1); this.tri(q + 1, q + 2, q + 3); }
  }
}

function pine(vi, low) {
  const V = TREE_VARIANTS[vi], r = rng(100 + vi * 37), H = V.h, R = 1.9 * V.w * V.h * 1.12, B = new Builder();
  const bare = [0.1, 0.07, 0.15, 0.09, 0.2][vi], up = new THREE.Vector3(0, 1, 0);
  B.limb(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, H * 0.96, 0), H * 0.021, H * 0.003, low ? 4 : 7, 0.8);
  const levels = Math.round((low ? 11 : 19) * (H / 8) ** 0.5), per = low ? 5 : 7;
  let turn = r() * 6;
  for (let l = 0; l < levels; l++) {
    const f = l / (levels - 1), t = bare + (0.985 - bare) * Math.pow(f, 0.86);         // up the trunk, closer together near the top
    const n = Math.max(3, Math.round(per * (1 - f * 0.45))); turn += 1.1 + r() * 0.5;
    for (let k = 0; k < n; k++) {
      const a = turn + (k + (r() - 0.5) * 0.5) / n * 6.2832, L = Math.max(R * 0.11, R * Math.pow(1 - f, 0.82) * (0.78 + r() * 0.42) * (f < 0.12 ? 0.75 + f * 2 : 1));
      const y0 = H * t + (r() - 0.5) * H * 0.025, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x);
      // young boughs near the top reach up; the long low ones sag under the snow and turn up at the tip
      const rise = -0.52 + 0.95 * f * f + (r() - 0.5) * 0.16, hw = L * (0.34 + r() * 0.07) + R * 0.05, fold = 0.5 + r() * 0.25, S = low ? 2 : 3;
      const o = B.p.length / 3;
      for (let q = 0; q <= S; q++) {
        const u = q / S, d = L * u, y = y0 + rise * d + L * (0.12 * Math.sin(u * 3.14) + 0.15 * u * u * (1 - f)), w = hw * (u < 0.01 ? 0.75 : 1);
        for (const m of [-1, 0, 1]) {
          const p = out.clone().multiplyScalar(d + (m ? 0 : 0.01)).addScaledVector(side, m * w); p.y = y - Math.abs(m) * w * fold;
          const nn = out.clone().multiplyScalar(0.45).addScaledVector(side, m * 0.55).addScaledVector(up, 0.75).normalize();
          B.v(p, nn, u, 0.5 + m * 0.5, 0.3 + 0.7 * Math.pow(u, 0.8) - 0.08 * Math.abs(m), 1);
        }
      }
      for (let q = 0; q < S; q++) for (const m of [0, 1]) { const i = o + q * 3 + m; B.tri(i, i + 1, i + 3); B.tri(i + 1, i + 4, i + 3); }
    }
  }
  return B.geo();
}

function deadTree(low) {
  const V = TREE_VARIANTS[5], r = rng(77), H = V.h, B = new Builder();
  const grow = (a, d, L, rad, depth) => {
    let p = a.clone(); const steps = depth === 0 ? 6 : 3;
    for (let i = 0; i < steps; i++) {
      const q = p.clone().addScaledVector(d, L / steps), f = 1 - i / steps, f2 = 1 - (i + 1) / steps;
      B.limb(p, q, rad * (0.25 + 0.75 * f), rad * (0.25 + 0.75 * f2), depth === 0 ? 6 : 3, 0.9);
      if (depth < (low ? 1 : 2) && (depth > 0 || i > 0)) for (let k = 0; k < (depth === 0 ? 3 : 2); k++) {
        const a2 = r() * 6.283, nd = new THREE.Vector3(Math.cos(a2), 0.35 + r() * 0.4, Math.sin(a2)).normalize().lerp(d, depth ? 0.45 : 0.1).normalize();
        grow(p.clone().lerp(q, r()), nd, L * (depth ? 0.42 : 0.3) * (0.5 + 0.6 * f), rad * 0.36 * (0.5 + f * 0.5), depth + 1);
      }
      p = q; d = d.clone().add(new THREE.Vector3((r() - 0.5) * 0.24, 0.03, (r() - 0.5) * 0.24)).normalize();
    }
  };
  grow(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, 1, 0), H * 0.95, H * 0.024, 0);
  return B.geo();
}

// ---------- the look, shared by the near trees and the pictures of them ----------
const TREE_FRAG = `
uniform sampler2D snowT, noiseT; varying vec2 vPart; varying vec3 vTW; varying float vLoad; varying float vUpN;
vec4 treeColor(vec4 tex) {
  vec3 n4 = texture2D(noiseT, vTW.xz * 0.21 + vTW.y * 0.13).rgb;
  if (vPart.y < 0.5) {
    vec3 bark = mix(vec3(0.105, 0.075, 0.055), vec3(0.25, 0.2, 0.165), texture2D(noiseT, vec2(vTW.x + vTW.z, vTW.y * 0.25) * 0.9).b);
    return vec4(mix(bark * vPart.x, vec3(0.86, 0.89, 0.94), smoothstep(0.25, 0.6, vUpN + n4.b * 0.4 - 0.2)), 1.0);
  }
  float lie = texture2D(snowT, vMapUv).r, front = gl_FrontFacing ? 1.0 : 0.0;
  float s = smoothstep(0.32, 0.72, lie * 0.75 + vLoad * 0.45 + (n4.b - 0.5) * 0.9) * front * 0.94;
  vec3 green = tex.rgb * mix(0.55, 1.35, vPart.x) * (0.8 + 0.5 * n4.b);
  return vec4(mix(green, vec3(0.84, 0.88, 0.94) * mix(0.62, 1.0, vPart.x), s), tex.a);
}`;
const TREE_VERT = 'attribute vec2 part; varying vec2 vPart; varying vec3 vTW; varying float vLoad; varying float vUpN;';

export class PineArt {
  constructor({ low = false } = {}) {
    this.low = low; this.tex = boughTextures(low);
    this.geos = TREE_VARIANTS.map((v, i) => i === 5 ? deadTree(low) : pine(i, low));
  }

  // the trees near you. baked: the mountain's shadow map (terrain.js), so trees in a ridge's shade go dark too
  nearMaterial(baked) {
    const m = new THREE.MeshStandardMaterial({ map: this.tex.map, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.92, alphaToCoverage: !this.low });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { snowT: { value: this.tex.snow }, noiseT: { value: noiseTex() }, uTime, shadowTex: baked.shadowTex, shadowArea: baked.shadowArea });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${TREE_VERT}\nuniform float uTime; uniform sampler2D shadowTex; uniform vec4 shadowArea; varying float vLit;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 tb = instanceMatrix[3].xyz; vPart = part;
vLoad = 0.25 + 0.75 * fract(sin(dot(tb.xz, vec2(12.9898, 78.233))) * 43758.5453);
float sway = transformed.y * transformed.y * 0.0009 + part.y * uv.x * 0.018;
transformed.x += sin(uTime * 1.3 + tb.x * 0.7 + part.x * 3.0) * sway; transformed.z += cos(uTime * 1.05 + tb.z * 0.6 + part.x * 2.0) * sway;
vTW = (instanceMatrix * vec4(position, 1.0)).xyz; vUpN = normalize(mat3(instanceMatrix) * normal).y;
vLit = 1.0 - texture2D(shadowTex, vec2((tb.x - shadowArea.x) / shadowArea.z, (shadowArea.y - tb.z) / shadowArea.w)).r;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vLit;`)
        .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${TREE_FRAG}`)
        .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv);
vec2 fw = fwidth(vMapUv * vec2(512.0, 256.0)); tx.a *= 1.0 + 0.35 * max(0.0, log2(max(fw.x, fw.y)));     // (keep far boughs from thinning out)
vec4 tc = treeColor(tx); diffuseColor.rgb = tc.rgb; diffuseColor.a = vPart.y < 0.5 ? 1.0 : clamp(tc.a, 0.0, 1.0);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
        .replace('#include <lights_fragment_begin>', sunLit('vLit'))
        // low sun shines through the needles and snow toward you
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vLit * vPart.y * 0.07 * pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.0), 2.0);
#endif
reflectedLight.indirectDiffuse *= mix(0.45, 1.0, vPart.x);`);
    };
    m.customProgramCacheKey = () => 'pine-near-2';
    return m;
  }

  // take the pictures: every kind of tree from two sides, colour and surface direction
  bakeAtlas(renderer) {
    const CW = this.low ? 128 : 256, CH = CW * 2, W = CW * 6, H = CH * 2;
    const target = () => new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: this.low ? 1 : 4, samples: 4 });
    const A = target(), N = target(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -50, 50);
    const mat = (nrm) => {
      const m = new THREE.MeshBasicMaterial({ map: this.tex.map, side: THREE.DoubleSide, alphaTest: 0.35, toneMapped: false });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { snowT: { value: this.tex.snow }, noiseT: { value: noiseTex() } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${TREE_VERT} varying vec3 vNv;`)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part; vLoad = 0.62; vTW = (modelMatrix * vec4(position, 1.0)).xyz; vUpN = normal.y; vNv = normalize(mat3(modelViewMatrix) * normal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nvarying vec3 vNv;\n${TREE_FRAG}`)
          .replace('#include <map_fragment>', 'vec4 tc = treeColor(texture2D(map, vMapUv)); diffuseColor.rgb = tc.rgb * mix(0.6, 1.0, vPart.x); diffuseColor.a = vPart.y < 0.5 ? 1.0 : tc.a;')
          .replace('#include <opaque_fragment>', nrm ? 'gl_FragColor = vec4(normalize(vNv) * 0.5 + 0.5, 1.0);' : 'gl_FragColor = vec4(sqrt(outgoingLight), 1.0);')     // (square root: more shades in the darks)
          .replace('#include <colorspace_fragment>', '');
      };
      m.customProgramCacheKey = () => 'pine-atlas-' + nrm; return m;
    };
    const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.autoClear = false;
    for (const [rt, nrm] of [[A, false], [N, true]]) {
      const m = mat(nrm); rt.scissorTest = false; rt.viewport.set(0, 0, W, H);
      renderer.setRenderTarget(rt); renderer.setClearColor(nrm ? new THREE.Color(0.5, 0.75, 0.93) : new THREE.Color(0.32, 0.38, 0.36), 0); renderer.clear();
      this.geos.forEach((g, i) => {
        const v = TREE_VARIANTS[i], hw = v.h * this.aspect(i) / 2, mesh = new THREE.Mesh(g, m); scene.add(mesh);
        cam.left = -hw; cam.right = hw; cam.top = v.h * 1.02; cam.bottom = 0; cam.updateProjectionMatrix();
        for (const row of [0, 1]) { mesh.rotation.y = row * 1.7; rt.viewport.set(i * CW, row * CH, CW, CH); renderer.setRenderTarget(rt); renderer.render(scene, cam); }
        scene.remove(mesh);
      });
      rt.viewport.set(0, 0, W, H); m.dispose();
    }
    renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.autoClear = auto;
    return { color: A.texture, normal: N.texture };
  }
  aspect(i) { return i === 5 ? 0.62 : 1.9 * TREE_VARIANTS[i].w * 1.12 * 2.35; }      // picture width per metre of height
}

// three.js's light loop with the sun multiplied by our own shadow value (GLSL expression)
export function sunLit(expr) {
  const src = THREE.ShaderChunk.lights_fragment_begin, at = src.indexOf('( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  return src.slice(0, at) + src.slice(at).replace('RE_Direct( directLight,', `directLight.color *= ${expr};\n\t\tRE_Direct( directLight,`);
}

// ---------- faraway trees: a picture that turns to face you, lit like the real thing ----------
export function farGeometry(list) {
  // list: [variant, shade 0..1] per tree
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(list.length * 2); list.forEach(([v, s], i) => { a[i * 2] = v; a[i * 2 + 1] = s; });
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(a, 2));
  return g;
}
export function farMaterial(baked, low) {
  const U = { atlas: { value: null }, atlasN: { value: null } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: !low });
  m.userData.u = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { shadowTex: baked.shadowTex, shadowArea: baked.shadowArea });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 kind; varying vec2 vA; varying float vShade, vLit; varying vec3 vR, vU, vF; uniform sampler2D shadowTex; uniform vec4 shadowArea;`)
      .replace('#include <project_vertex>', `vec3 tb = instanceMatrix[3].xyz, toC = cameraPosition - tb;
float tdist = length(toC); vec3 fw = normalize(vec3(toC.x, 0.0, toC.z)), rt = vec3(fw.z, 0.0, -fw.x);
vec3 upv = normalize(vec3(0.0, 1.0, 0.0) - fw * clamp(toC.y / tdist, -0.8, 0.8) * 0.55);      // (lean back a little when seen from above)
vec3 wp = tb + rt * position.x * length(instanceMatrix[0].xyz) + upv * position.y * length(instanceMatrix[1].xyz);
vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;
float hs = fract(sin(dot(tb.xz, vec2(12.9898, 78.233))) * 43758.5453), flip = step(0.5, fract(hs * 7.0)), row = step(0.5, hs);
vA = vec2((kind.x + mix(0.01, 0.99, mix(uv.x, 1.0 - uv.x, flip))) / 6.0, (row + mix(0.002, 0.995, uv.y)) * 0.5); vShade = kind.y;
mat3 vm = mat3(viewMatrix); vR = vm * rt * (1.0 - 2.0 * flip); vU = vm * vec3(0.0, 1.0, 0.0); vF = vm * fw;
vec2 bu = vec2((tb.x - shadowArea.x) / shadowArea.z, (shadowArea.y - tb.z) / shadowArea.w);
vLit = (bu.x < 0.0 || bu.y < 0.0 || bu.x > 1.0 || bu.y > 1.0) ? 1.0 : 1.0 - texture2D(shadowTex, bu).r;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D atlas, atlasN; varying vec2 vA; varying float vShade, vLit; varying vec3 vR, vU, vF;`)
      .replace('#include <map_fragment>', `vec4 ac = texture2D(atlas, vA); vec2 afw = fwidth(vA * vec2(1536.0, 1024.0));
diffuseColor = vec4(ac.rgb * ac.rgb * (0.82 + 0.36 * vShade), clamp(ac.a * (1.0 + 0.22 * max(0.0, log2(max(afw.x, afw.y)))), 0.0, 1.0));`)
      .replace('#include <normal_fragment_begin>', `vec3 an = texture2D(atlasN, vA).xyz * 2.0 - 1.0;
vec3 normal = normalize(vR * an.x + vU * an.y + vF * an.z); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;`)
      .replace('#include <lights_fragment_begin>', sunLit('vLit'));
  };
  m.customProgramCacheKey = () => 'pine-far-2';
  return m;
}
