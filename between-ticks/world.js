// Scenery, materials and the "time wave" that sweeps a cold, still look across the plaza.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const SUN = V3(.554, .743, .375); // matches the sun in assets/sky.hdr

// inner/outer: how frozen it is inside/outside the ring of radius R around c. uP: the player, who keeps a bubble of colour.
export const wave = { uC: { value: V3() }, uR: { value: 999 }, uIn: { value: 0 }, uOut: { value: 0 }, uEdge: { value: 0 }, uP: { value: V3(0, 0, 17) }, uMood: { value: 0 } };
const GLSL = `
uniform vec3 uC,uP;uniform float uR,uIn,uOut,uEdge;varying vec3 vWp;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 chill(vec3 c){
  if(!(c.r+c.g+c.b>=0.&&c.r+c.g+c.b<1e4))c=vec3(.04); c=max(c,vec3(0.)); // one bad pixel would spread through the glow pass
  float d=distance(vWp.xz,uC.xz),f=mix(uOut,uIn,smoothstep(uR+.6,uR-.6,d));
  f*=smoothstep(.7,2.4,distance(vWp,uP+vec3(0.,1.,0.)));
  float l=dot(c,vec3(.25,.6,.15));
  l=pow(l,.86)*1.12; vec3 cold=mix(vec3(l),c,.16)*vec3(.60,.88,1.20)+vec3(.003,.012,.028);
  c=mix(c,cold,f);
  return c+vec3(.5,1.1,2.)*exp(-abs(d-uR)*2.2)*uEdge;
}
`;
export function patch(m, extra) {
  if (m.isMeshStandardMaterial) m.envMapIntensity *= 1.55;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, wave);
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;`);
    let f = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=chill(gl_FragColor.rgb);');
    if (extra === 'ground') f = f.replace('#include <map_fragment>', `#include <map_fragment>
      float mac=vn(vWp.xz*.22)*.6+vn(vWp.xz*.9+7.)*.4; diffuseColor.rgb*=.74+.5*mac;
      float wet=smoothstep(5.4,3.3,length(vWp.xz)+vn(vWp.xz*1.3)*1.5); diffuseColor.rgb*=1.-.45*wet;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.16,wet);');
    if (extra === 'wall') f = f.replace('#include <map_fragment>', `#include <map_fragment>
      float gr=vn(vec2(vWp.x+vWp.z,vWp.y*.35)*1.4)*.5+vn(vec2(vWp.x-vWp.z,vWp.y)*.35)*.5; diffuseColor.rgb*=(.8+.34*gr)*mix(.72,1.,smoothstep(0.,1.6,vWp.y));`);
    s.fragmentShader = GLSL + '\n' + f;
  };
  m.customProgramCacheKey = () => 'w' + (extra || ''); return m;
}
export const mat = (color, o = {}, extra) => patch(new T.MeshStandardMaterial({ color, roughness: .72, metalness: 0, ...o }), extra);
const mc = {}; export const M = c => mc[c] ||= mat(c);
const gc = {}; export const G = (k, f) => gc[k] ||= f();
export const ball = (r, d = 20) => G('s' + r + d, () => new T.SphereGeometry(r, d, d * .75 | 0));
export const cap = (r, l) => G('c' + r + '_' + l, () => new T.CapsuleGeometry(r, l, 6, 14));
export const cyl = (a, b, h, n = 28) => G('y' + [a, b, h, n], () => new T.CylinderGeometry(a, b, h, n));
export const box = (x, y, z) => G('b' + [x, y, z], () => new T.BoxGeometry(x, y, z));
export const tor = (r, t, arc = TAU) => G('t' + [r, t, arc], () => new T.TorusGeometry(r, t, 10, 32, arc));
const lathe = (k, p, n = 36) => G('l' + k, () => new T.LatheGeometry(p.map(q => new T.Vector2(...q)), n));
export function mesh(geo, color, x = 0, y = 0, z = 0, parent, shadow = true) {
  const m = new T.Mesh(geo, color.isMaterial ? color : M(color)); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m;
}
export const grp = (x, y, z, p) => { const g = new T.Group(); g.position.set(x, y, z); p && p.add(g); return g; };
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}

/* ---------- loading ---------- */
export const A = { m: {}, t: {} };
export const CAST = { player: 'Male_Adult_06', biz: 'Business_Male_02', waiter: 'Business_Male_06', bully: 'Male_Child_01', reader: 'Male_Adult_03', skater: 'Male_Adult_17', walker: 'Female_Adult_01', gardener: 'Gardener_Male_01', vendor: 'Chef_Female_01', diner1: 'Female_Adult_15', diner2: 'Male_Adult_13', tourist: 'Male_Adult_01', juggler: 'Male_Adult_10', jogger: 'Sports_Female_02', dog: 'Dog_Beagle_01', bird: 'Bird_Sparrow_01' };
const MODELS = 'CoffeeCart_01 outdoor_table_chair_set_01 painted_wooden_bench street_lamp_01 potted_plant_02 wooden_bucket_01 strawberry_chocolate_cake gothic_statue standing_chalkboard_01 fishermans_hat flower_gazania croissant metal_trash_can planter_box_01 tree'.split(' ');
const TEX = 'cobblestone_square square_cobblestone painted_plaster_wall white_sandstone_bricks clay_roof_tiles_02 stone_tiles'.split(' ');
export async function loadAll(progress) {
  const gl = new GLTFLoader(), tl = new T.TextureLoader(), jobs = []; let done = 0;
  const job = p => jobs.push(p.then(v => { progress(++done / total); return v; })); const total = Object.keys(CAST).length + MODELS.length + TEX.length * 3 + 5;
  for (const [k, n] of Object.entries(CAST)) job(gl.loadAsync(`assets/people/${n}.glb`).then(g => { A.m[k] = g.scene; g.scene.traverse(o => { o.name = o.name.replace('Bip02', 'Bip01'); }); }));
  for (const n of MODELS) job(gl.loadAsync(`assets/models/${n}.glb`).then(g => { A.m[n] = g.scene; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; patch(o.material); if (o.material.name === 'leaf') { o.material.color.set('#f4ffd0').multiplyScalar(1.7); o.material.emissive.set('#3c4a12'); o.material.emissiveIntensity = .22; } if (o.material.map) o.material.map.anisotropy = 4; } }); }));
  for (const n of TEX) for (const k of ['diffuse', 'nor_gl', 'arm']) job(tl.loadAsync(`assets/tex/${n}_${k}.webp`).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 12; if (k === 'diffuse') t.colorSpace = T.SRGBColorSpace; A.t[n + '_' + k] = t; }));
  job(tl.loadAsync('assets/tex/water_nor.webp').then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; A.t.water = t; }));
  job(tl.loadAsync('assets/sky.jpg').then(t => { t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; A.t.sky = t; }));
  job(new RGBELoader().loadAsync('assets/sky.hdr').then(t => { // the sun itself is a separate light: take it out of the reflections
    const d = t.image.data, cap = T.DataUtils.toHalfFloat(9); for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > cap) d[i] = cap; t.mapping = T.EquirectangularReflectionMapping; A.hdr = t; }));
  job(fetch('assets/clips.json').then(r => r.json()).then(j => { A.cj = j; })); job(fetch('assets/clips.bin').then(r => r.arrayBuffer()).then(b => { A.cb = new Int16Array(b); }));
  await Promise.all(jobs);
}
const pbr = (n, color, rep, o = {}, extra) => { const t = k => { const q = A.t[n + '_' + k].clone(); q.repeat.set(rep, rep); q.needsUpdate = true; return q; }; const arm = t('arm'); return mat(color, { map: t('diffuse'), normalMap: t('nor_gl'), roughnessMap: arm, roughness: 1, aoMap: arm, aoMapIntensity: .9, ...o }, extra); };
function model(n, x, y, z, ry, s, S) { const g = A.m[n].clone(true); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); S && S.add(g); return g; }

/* ---------- props ---------- */
const fit = (n, s, y = 0) => g => { const m = model(n, 0, y, 0, 0, s, g); return m; };
export const PROPS = {
  coffee: { n: 'coffee', r: .1, b: g => { mesh(lathe('cup', [[0, 0], [.036, 0], [.05, .135], [.0, .135]]), '#f3efe6', 0, 0, 0, g); mesh(lathe('lid', [[0, .15], [.045, .15], [.047, .138], [.054, .136], [.054, .128], [0, .128]]), '#2b2523', 0, 0, 0, g); mesh(cyl(.049, .042, .06), mat('#a9784c', { roughness: .95 }), 0, .068, 0, g); } },
  cake: { n: 'cake', r: .2, soft: '#f3dcd6', b: g => { fit('strawberry_chocolate_cake', 1.35, .015)(g); mesh(lathe('plate', [[0, 0], [.11, 0], [.2, .018], [.2, .024], [.1, .01], [0, .01]]), mat('#f4f2ee', { roughness: .2 }), 0, 0, 0, g); } },
  pizza: { n: 'pizza', r: .22, soft: '#d98b2c', b: g => { const t = G('pz', () => mat('#ffffff', { roughness: .55, map: canvasTex(512, 512, x => { const c = 256; x.fillStyle = '#b9783a'; x.fillRect(0, 0, 512, 512); const g = x.createRadialGradient(c, c, 60, c, c, 256); g.addColorStop(0, '#e9b04a'); g.addColorStop(.8, '#dd9336'); g.addColorStop(.86, '#a8401c'); g.addColorStop(.9, '#c98a4a'); g.addColorStop(1, '#8a5528'); x.fillStyle = g; x.beginPath(); x.arc(c, c, 256, 0, 7); x.fill(); for (let i = 0; i < 900; i++) { const a = rnd(TAU), r = Math.sqrt(Math.random()) * 212; x.fillStyle = ['#f3cf7c66', '#b5502055', '#fbe6a855', '#8a3c1644'][i % 4]; x.beginPath(); x.ellipse(c + Math.sin(a) * r, c + Math.cos(a) * r, rnd(3, 14), rnd(2, 8), a, 0, 7); x.fill(); } for (let i = 0; i < 13; i++) { const a = i * 2.4, r = Math.sqrt(i / 13) * 195, X = c + Math.sin(a) * r, Y = c + Math.cos(a) * r; x.fillStyle = '#7c1c10'; x.beginPath(); x.arc(X, Y, 29, 0, 7); x.fill(); x.fillStyle = '#b23420'; x.beginPath(); x.arc(X - 2, Y - 2, 25, 0, 7); x.fill(); } for (let i = 0; i < 26; i++) { x.fillStyle = '#3d5a22'; x.save(); x.translate(c + rnd(-180, 180) * .9, c + rnd(-180, 180) * .9); x.rotate(rnd(6)); x.beginPath(); x.ellipse(0, 0, 13, 6, 0, 0, 7); x.fill(); x.restore(); } }) })); mesh(G('pzg', () => new T.CylinderGeometry(.21, .2, .022, 40)), t, 0, .012, 0, g); mesh(G('pzr', () => new T.TorusGeometry(.198, .017, 8, 40)), '#b87a42', 0, .018, 0, g).rotation.x = Math.PI / 2; } },
  hotdog: { n: 'hot dog', r: .15, b: g => { const bun = G('bun', () => mat('#c98a48', { roughness: .6 })), k = grp(0, 0, 0, g); k.scale.setScalar(.72); for (const s of [-1, 1]) mesh(cap(.055, .2), bun, 0, .05, s * .043, k).rotation.z = Math.PI / 2; mesh(cap(.04, .3), G('sau', () => mat('#8e3320', { roughness: .3 })), 0, .09, 0, k).rotation.z = Math.PI / 2; for (let i = 0; i < 12; i++) mesh(ball(.014, 8), G('mus', () => mat('#e2a91c', { roughness: .3 })), -.15 + i * .027, .13, Math.sin(i * 1.7) * .018, k); } },
  cone: { n: 'traffic cone', r: .2, heavy: 1, b: g => { const o = G('cn', () => mat('#d8481a', { roughness: .55 })); mesh(box(.36, .03, .36), G('cnb', () => mat('#26262a', { roughness: .8 })), 0, .015, 0, g); mesh(lathe('cone', [[.145, .03], [.14, .05], [.03, .56], [.02, .57], [0, .57]]), o, 0, 0, 0, g); for (const [y, a, b] of [[.27, .091, .065], [.42, .0605, .0445]]) mesh(G('cs' + y, () => new T.CylinderGeometry(b, a, y === .27 ? .115 : .075, 32, 1, true)), G('cnw', () => mat('#eceae4', { roughness: .35 })), 0, y + .01, 0, g); } },
  bucket: { n: 'bucket of water', r: .22, heavy: 1, b: g => { fit('wooden_bucket_01', 1.12)(g); g.userData.water = mesh(cyl(.13, .12, .01), G('bw', () => mat('#5b7f86', { roughness: .05 })), 0, .24, 0, g); } },
  banana: { n: 'banana peel', r: .2, slip: 1, b: g => { const o = G('bno', () => mat('#d8b02a', { roughness: .55 })), i2 = G('bni', () => mat('#efe3b4', { roughness: .8 })); for (let i = 0; i < 4; i++) { const k = grp(0, .1, 0, g); k.rotation.y = i * TAU / 4 + .3 * (i % 2); const c = new T.CatmullRomCurve3([V3(0, 0, 0), V3(.05, .005, 0), V3(.1, -.06, 0), V3(.16, -.094, 0), V3(.21, -.085, 0)]); const a = mesh(G('bn' + i, () => new T.TubeGeometry(c, 14, .022, 7)), o, 0, 0, 0, k); a.scale.set(1, 1, 1.25); const b = mesh(a.geometry, i2, .004, .006, 0, k); b.scale.set(.96, 1, .9); } mesh(cyl(.012, .022, .06, 9), '#6b5420', 0, .125, 0, g); } },
  board: { n: 'skateboard', r: .3, slip: 1, heavy: 1, b: g => { const wd = G('bd', () => mat('#1d1c1f', { roughness: .95 })), un = G('bu', () => mat('#b0522f', { roughness: .4 })); const sh = G('bs', () => { const s = new T.Shape(); s.absarc(0, .29, .105, 0, Math.PI); s.absarc(0, -.29, .105, Math.PI, TAU); const e = new T.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false, curveSegments: 20, steps: 1 }); e.rotateX(Math.PI / 2); const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const z = Math.abs(p.getZ(i)); if (z > .25) p.setY(i, p.getY(i) + (z - .25) * .45); } e.computeVertexNormals(); return e; }); mesh(sh, wd, 0, .117, 0, g); mesh(sh, un, 0, .105, 0, g); for (const s of [-1, 1]) { mesh(box(.15, .02, .03), G('tr', () => mat('#9aa0a6', { metalness: 1, roughness: .35 })), 0, .055, s * .2, g); for (const q of [-1, 1]) mesh(cyl(.028, .028, .035, 18), '#e9e2d0', q * .085, .03, s * .2, g).rotation.z = Math.PI / 2; } } },
  ball: { n: 'juggling ball', r: .09, heavy: 1, b: (g, c) => { mesh(ball(.062), G('jb' + c, () => mat(c || '#a8201a', { roughness: .45 })), 0, .062, 0, g); } },
  balloon: { n: 'water balloon', r: .13, soft: '#8fc4d4', wet: 1, b: g => { const m = G('bl', () => patch(new T.MeshPhysicalMaterial({ color: '#c2185b', roughness: .12, clearcoat: 1, transparent: true, opacity: .9 }))); mesh(ball(.1, 26), m, 0, .11, 0, g).scale.y = 1.14; mesh(cyl(.006, .018, .03, 8), m, 0, .235, 0, g).rotation.x = Math.PI; } },
  paper: { n: 'newspaper', r: .22, b: g => { const m = G('pap', () => mat('#ffffff', { roughness: .95, side: 2, map: canvasTex(512, 400, (x, w, h) => { x.fillStyle = '#d9d4c6'; x.fillRect(0, 0, w, h); x.fillStyle = '#26262a'; x.font = '700 44px Georgia,serif'; x.fillText('The Daily Tick', 90, 52); x.fillRect(20, 66, w - 40, 2); x.font = '700 25px Georgia,serif'; x.fillText('Nothing happened', 20, 98); x.fillText('in no time at all', 20, 126); x.fillStyle = '#8c8a84'; x.fillRect(270, 78, 220, 130); x.fillStyle = '#4b4b50'; for (let c = 0; c < 4; c++) for (let i = 0; i < (c > 1 ? 20 : 27); i++) x.fillRect(20 + c * 122, (c > 1 ? 222 : 142) + i * 9, 108 - (i % 5 ? 0 : rnd(50)), 3); }) })); for (const s of [-1, 1]) { const q = G('ppg' + s, () => { const p = new T.PlaneGeometry(.29, .4, 10, 1), a = p.attributes.position, u = p.attributes.uv; for (let i = 0; i < a.count; i++) { const t = a.getX(i) / .29 + .5; a.setZ(i, Math.sin(t * 3.1) * .03); u.setX(i, s < 0 ? t / 2 : .5 + t / 2); } p.computeVertexNormals(); return p; }); const p = mesh(q, m, s * .14, .2, 0, g); p.rotation.y = -s * .32; } } },
  phone: { n: 'phone', r: .09, b: g => { mesh(G('pho', () => { const s = new T.Shape(), w = .036, h = .075, r = .009; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5); return new T.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 2 }); }), G('phm', () => mat('#15161a', { roughness: .15, metalness: .6 })), 0, .075, 0, g); mesh(box(.066, .14, .001), G('scr', () => mat('#0b0c10', { roughness: .08, emissive: '#3b6f94', emissiveIntensity: .7 })), 0, .075, -.0022, g); } },
  straw: { n: 'straw hat', r: .2, hat: 1, b: g => { const m = G('str', () => mat('#d9b875', { roughness: .9, bumpScale: 1.4, bumpMap: canvasTex(128, 128, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#555'; x.fillRect(i * 8, j * 8, 7, 7); } }) })); m.bumpMap.repeat.set(7, 3); mesh(lathe('straw', [[0, .115], [.05, .118], [.083, .105], [.094, .07], [.1, .004], [.12, -.004], [.19, -.012], [.205, -.006], [.205, -.012], [.12, -.012], [.1, -.006]], 48), m, 0, 0, 0, g); m.side = 2; mesh(G('rib', () => new T.CylinderGeometry(.098, .1025, .028, 40, 1, true)), '#3a2320', 0, .02, 0, g); } },
  fisher: { n: 'sun hat', r: .2, hat: 1, b: g => { fit('fishermans_hat', 1.06, .03)(g); } },
  croissant: { n: 'croissant', r: .12, b: g => { fit('croissant', 1.1)(g); } },
  pigeon: { n: 'bird', r: .2, b: g => { g.userData.bird = true; } },
};

/* ---------- plaza ---------- */
export const TABLES = [[-6, -14], [0, -14], [6, -14]];
export const TABLE_Y = .735;
export const OBS = [...TABLES.map(([x, z]) => ({ x, z, r: .55 })), { x: 14.2, z: -4.8, r: 1.15 }, { x: -15.9, z: 3, r: .7, bench: 1 }, { x: 12.9, z: 11.2, r: 1.15 }];
export const FOUNT = 3.2;
export const spin = [], blockers = [];

function buildStreet(S) { // sixteen building fronts, modelled and then merged by material
  const parts = {}, mats = {
    stone: pbr('white_sandstone_bricks', '#d8ccb8', .42, { normalScale: new T.Vector2(.8, .8) }, 'wall'), trim: pbr('painted_plaster_wall', '#d9cfbd', .5, {}, 'wall'),
    roof: pbr('clay_roof_tiles_02', '#e6c9b8', .34, { normalScale: new T.Vector2(1.3, 1.3) }), iron: mat('#1b1d20', { roughness: .5, metalness: .7 }), frame: mat('#e4dfd3', { roughness: .5 }), door: mat('#2f3d36', { roughness: .45 }),
    glass: mat('#ffffff', { roughness: .06, metalness: .15, envMapIntensity: 1.5, map: canvasTex(256, 384, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#171c20'); g.addColorStop(1, '#2b2a28'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (const s of [0, 1]) for (let i = 0; i < 7; i++) { const X = s ? w - i * 9 - 9 : i * 9; x.fillStyle = i % 2 ? '#8f877a' : '#6f685e'; x.fillRect(X, 0, 9, h); } }) }),
  };
  const shopTex = k => canvasTex(512, 400, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ['#4a3b28', '#55503f', '#3a3c42'][k]); g.addColorStop(.6, ['#2c241c', '#36322a', '#26282e'][k]); g.addColorStop(1, '#151210'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.filter = 'blur(1.6px)';
    if (k === 0) for (let r = 0; r < 3; r++) { x.fillStyle = '#4f3e2b'; x.fillRect(20, 130 + r * 78, w - 40, 7); for (let X = 28; X < w - 40;) { const H = rnd(24, 52), q = rnd(6, 15); x.fillStyle = ['#7c6242', '#5d3026', '#8f8670', '#39463f', '#94764a', '#44505c'][Math.random() * 6 | 0]; if (Math.random() < .86) x.fillRect(X, 130 + r * 78 - H, q, H); X += q + 1.5; } }
    if (k === 1) { for (let r = 0; r < 2; r++) { x.fillStyle = '#6b553a'; x.fillRect(16, 235 + r * 75, w - 32, 10); for (let i = 0; i < 9; i++) { x.fillStyle = ['#a8713a', '#8f5a2a', '#c08d50'][i % 3]; x.beginPath(); x.ellipse(50 + i * 52, 225 + r * 75, rnd(17, 25), rnd(9, 16), 0, 0, 7); x.fill(); } } }
    if (k === 2) for (let i = 0; i < 4; i++) { const X = 75 + i * 120; x.fillStyle = ['#5c6c7a', '#8a7a68', '#6d3c3a', '#48564c'][i]; x.beginPath(); x.moveTo(X - 24, 160); x.lineTo(X + 24, 160); x.lineTo(X + 17, 215); x.lineTo(X + 34, 330); x.lineTo(X - 34, 330); x.lineTo(X - 17, 215); x.fill(); x.fillStyle = '#b6a894'; x.beginPath(); x.ellipse(X, 138, 10, 15, 0, 0, 7); x.fill(); }
    x.filter = 'none'; for (let i = 0; i < 4; i++) { const q = x.createRadialGradient(70 + i * 124, 46, 2, 70 + i * 124, 46, 90); q.addColorStop(0, '#ffe2a8'); q.addColorStop(.1, '#ffc56a88'); q.addColorStop(1, '#ffc56a00'); x.fillStyle = q; x.fillRect(0, 0, w, 170); }
    x.globalAlpha = .1; x.fillStyle = '#cfe0ee'; x.beginPath(); x.moveTo(w * .5, 0); x.lineTo(w * .78, 0); x.lineTo(w * .42, h); x.lineTo(w * .14, h); x.fill();
  });
  for (const k of [0, 1, 2]) { const t = shopTex(k); mats['shop' + k] = mat('#ffffff', { roughness: .04, metalness: .05, map: t, emissive: '#ffffff', emissiveIntensity: .3, emissiveMap: t }); }
  ['#e0bd94', '#cf9a80', '#ead8b8', '#d3aca0', '#d2cfbb', '#e2c794', '#c58f78', '#e0d8ca'].forEach((c, i) => mats['wall' + i] = pbr('painted_plaster_wall', c, .3, { normalScale: new T.Vector2(1.2, 1.2) }, 'wall'));
  ['#3f5a50', '#6b3a2c', '#3d5068', '#55603f'].forEach((c, i) => mats['shut' + i] = mat(c, { roughness: .6, bumpScale: 3, bumpMap: G('louv', () => { const t = canvasTex(8, 256, x => { for (let i = 0; i < 24; i++) { const g = x.createLinearGradient(0, i * 10.7, 0, i * 10.7 + 10.7); g.addColorStop(0, '#000'); g.addColorStop(.8, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, i * 10.7, 8, 10.7); } }); return t; }) }));
  [['#8c3b2c', '#e6dcc6'], ['#35594f', '#e6dcc6'], ['#b58a3c', '#e9e0cd']].forEach((c, i) => mats['awn' + i] = mat('#ffffff', { side: 2, roughness: .95, map: canvasTex(512, 8, x => { for (let k = 0; k < 18; k++) { x.fillStyle = c[k % 2]; x.fillRect(k * 28.45, 0, 29, 8); } }) }));
  const X4 = new T.Matrix4(), add = (k, g, x = 0, y = 0, z = 0, ry = 0, rx = 0) => { let q = g.index ? g.toNonIndexed() : g.clone(); for (const n in q.attributes) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); q.applyMatrix4(X4.makeRotationFromEuler(new T.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z)); q.applyMatrix4(base); (parts[k] ||= []).push(q); };
  const bx = (k, w, h, d, x, y, z, ry, rx) => { const g = new T.BoxGeometry(w, h, d); if (!/glass|shop|shut|awn/.test(k)) { const u = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { const ax = Math.abs(n.getX(i)) > .5, ay = Math.abs(n.getY(i)) > .5; u.setXY(i, u.getX(i) * (ax ? d : w), u.getY(i) * (ay ? d : h)); } } add(k, g, x, y, z, ry, rx); };
  const rect = (x, y, w, h) => { const p = new T.Path(); p.moveTo(x - w / 2, y); p.lineTo(x + w / 2, y); p.lineTo(x + w / 2, y + h); p.lineTo(x - w / 2, y + h); p.closePath(); return p; };
  const wall = (k, w, y0, y1, holes) => { const s = new T.Shape(); s.moveTo(-w / 2, y0); s.lineTo(w / 2, y0); s.lineTo(w / 2, y1); s.lineTo(-w / 2, y1); s.closePath(); s.holes = holes.map(h => rect(...h)); add(k, new T.ExtrudeGeometry(s, { depth: .34, bevelEnabled: false }), 0, 0, -.34); };
  let base = new T.Matrix4(); const rows = 27, W = 2 * rows * Math.tan(Math.PI / 16) + .02, GF = 4.1;
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, north = i === 8, fl = north ? 1 : 2 + (i * 7 % 3 > 0 ? 1 : 0), fh = 3.15 + (i * 5 % 3) * .12, H = GF + fl * fh + .5, wk = 'wall' + (i * 3 % 8), sk = 'shut' + (i % 4), nw = i % 3 === 1 ? 4 : 3;
    base = new T.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * rows, 0, Math.cos(a) * rows);
    // ground floor: two shop windows and a door
    const go = [[-3.1, .55, 3.3, 2.75], [3.1, .55, 3.3, 2.75], [0, 0, 1.5, 3.3]]; wall('stone', W, 0, GF, go);
    for (const [x, y, w, h] of go) { const d = w < 2; add(d ? 'glass' : 'shop' + i % 3, new T.PlaneGeometry(w, h), x, y + h / 2, -.27); for (const s of [-1, 1]) bx(d ? 'door' : sk, .11, h, .1, x + s * (w / 2 - .055), y + h / 2, -.22); bx(d ? 'door' : sk, w, .13, .1, x, y + h - .065, -.22); bx(d ? 'door' : sk, w, d ? .9 : .16, .1, x, y + (d ? .45 : .08), -.22); bx(d ? 'door' : sk, .06, h, .08, x, y + h / 2, -.22); if (!d) { bx(sk, w, .05, .07, x, y + h * .74, -.22); bx('trim', w + .3, .12, .5, x, y - .04, -.1); } }
    if (!north && i % 4 !== 2) for (const s of [-1, 1]) { const q = 'awn' + (i % 3); bx(q, 3.6, .03, 1.5, s * 3.1, 3.35, .68, 0, .42); bx(q, 3.6, .24, .02, s * 3.1, 2.95, 1.36); }
    bx('trim', W, .28, .22, 0, GF, .05); bx('trim', W, .1, .32, 0, GF + .16, .08);
    // upper floors
    const wins = []; for (let f = 0; f < fl; f++) for (let c = 0; c < nw; c++) wins.push([(c - (nw - 1) / 2) * (W / nw), GF + f * fh + (f === 0 ? .55 : .8), 1.08, f === 0 ? 2.15 : 1.8, f, c]); wall(wk, W, GF, H, wins);
    for (const [x, y, w, h, f, c] of wins) {
      add('glass', new T.PlaneGeometry(w, h), x, y + h / 2, -.26); for (const s of [-1, 1]) { bx('frame', .07, h, .08, x + s * (w / 2 - .035), y + h / 2, -.21); bx('trim', .13, h + .26, .07, x + s * (w / 2 + .065), y + h / 2, .02); } bx('frame', .08, h, .07, x, y + h / 2, -.2); for (const q of [0, .36, .7, 1]) bx('frame', w, .055, .06, x, y + clamp(q * h, .03, h - .03), -.21);
      bx('trim', w + .5, .16, .17, x, y + h + .14, .05); bx('trim', w + .44, .1, .26, x, y - .05, .06);
      const sh = (i * 31 + f * 7 + c * 13) % 9; if (i % 3 !== 2 && sh) for (const s of [-1, 1]) bx(sk, .52, h, .045, x + s * (w / 2 + .38), y + h / 2, .07, s * (sh === 4 ? .5 : .05));
      if (f === 0 && (i + c) % 2 === 0 && !north) { bx('trim', w + .9, .1, .72, x, y - .1, .36); for (let k = 0; k <= 13; k++) bx('iron', .018, .86, .018, x - .96 + k * .148, y + .38, .68); for (const s of [-1, 1]) { bx('iron', .02, .03, .68, x + s * .97, y + .81, .35); for (let k = 0; k < 4; k++) bx('iron', .016, .86, .016, x + s * .97, y + .38, .08 + k * .17); } bx('iron', 1.96, .035, .03, x, y + .82, .68); bx('iron', 1.96, .025, .025, x, y + 0, .68); }
    }
    bx('trim', W, .22, .3, 0, H - .3, .1); bx('trim', W + .05, .16, .5, 0, H - .1, .18); bx('trim', W + .05, .1, .66, 0, H + .03, .25);
    bx(wk, .3, H, 7, -W / 2 + .15, H / 2, -3.8); bx(wk, .3, H, 7, W / 2 - .15, H / 2, -3.8);
    { const L = 5.2, g = new T.PlaneGeometry(W + .1, L); const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * W, u.getY(k) * L); add('roof', g, 0, H + .08 + Math.sin(.5) * L / 2, .55 - Math.cos(.5) * L / 2, 0, -Math.PI / 2 + .5); bx('iron', W, .1, .12, 0, H + .1, .6); }
    for (const s of i % 2 ? [-1] : [1, -.4]) { bx(wk, .8, 2.2, .7, s * 3, H + 2.2, -2.6); bx('trim', .95, .12, .85, s * 3, H + 3.3, -2.6); for (const q of [-.2, .2]) add('roof', new T.CylinderGeometry(.11, .13, .4, 12), s * 3 + q, H + 3.55, -2.6); }
  }
  // clock tower
  base = new T.Matrix4().makeTranslation(0, 0, -36); bx('stone', 6, 20, 6, 0, 10, 0); bx('trim', 6.6, .5, 6.6, 0, 15.6, 0); bx('wall2', 5.8, 6, 5.8, 0, 19, 0); bx('trim', 6.8, .6, 6.8, 0, 22.2, 0); bx('trim', 7.2, .25, 7.2, 0, 22.6, 0); for (const sx of [-1, 1]) bx('trim', .6, 6, .3, sx * 2.65, 19, 2.95); for (const s of [-1, 1]) { add('glass', new T.PlaneGeometry(1, 2.6), s * 1.3, 12.4, 3.02); bx('trim', 1.4, .2, .3, s * 1.3, 11, 3.1); bx('trim', 1.4, .2, .3, s * 1.3, 13.8, 3.1); } { const g = new T.ConeGeometry(5, 6, 4); g.rotateY(Math.PI / 4); const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 26, u.getY(k) * 7); add('roof', g, 0, 25.7, 0); } add('iron', new T.CylinderGeometry(.05, .05, 2.4), 0, 29.6, 0); add('iron', new T.SphereGeometry(.25), 0, 29, 0);
  // café front
  base = new T.Matrix4().makeTranslation(0, 0, -20.9); bx('stone', 13, .5, 4.2, 0, .25, -2.1); bx('door', 13.2, .7, 4.4, 0, 3.75, -2.1); bx('trim', 13.5, .14, 4.7, 0, 4.16, -2.1); for (const s of [-1, 1]) bx('door', .2, 3.4, 4.2, s * 6.4, 1.9, -2.1);
  for (let k = 0; k <= 8; k++) bx('door', k % 4 ? .1 : .24, 3, .18, -6.35 + k * 1.5875, 1.95, 0); for (const y of [.55, 2.75]) bx('door', 12.9, .12, .16, 0, y, 0); for (let k = 0; k < 4; k++) add('shop1', new T.PlaneGeometry(3.15, 2.95), -4.76 + k * 3.175, 1.98, -.06); bx('awn0', 13, .03, 2.2, 0, 3.55, .95, 0, .3); bx('awn0', 13, .26, .02, 0, 3.1, 2.0);
  for (const k in parts) { const m = new T.Mesh(mergeGeometries(parts[k]), mats[k]); m.castShadow = k !== 'glass' && !k.startsWith('shop'); m.receiveShadow = true; m.frustumCulled = false; S.add(m); }
  const sign = mesh(new T.PlaneGeometry(4.6, .58), mat('#ffffff', { roughness: .5, map: canvasTex(1024, 128, (x, w, h) => { x.fillStyle = '#2f3d36'; x.fillRect(0, 0, w, h); x.fillStyle = '#d9b36a'; x.font = '600 92px Georgia,serif'; x.textAlign = 'center'; x.fillText('Café Minuit', w / 2, 94); }) }), 0, 3.78, -20.78, S, false);
  const face = grp(0, 19.1, -33.02, S); mesh(G('cf', () => new T.CircleGeometry(2.3, 64)), mat('#ffffff', { roughness: .4, map: canvasTex(1024, 1024, x => { x.fillStyle = '#e9e1cd'; x.fillRect(0, 0, 1024, 1024); x.translate(512, 512); x.fillStyle = '#1d1f24'; x.strokeStyle = '#1d1f24'; x.lineWidth = 10; x.beginPath(); x.arc(0, 0, 480, 0, 7); x.stroke(); x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 440, 0, 7); x.stroke(); x.font = '600 110px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; 'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((n, i) => { x.save(); x.rotate(i * TAU / 12); x.translate(0, -365); x.fillText(n, 0, 0); x.restore(); }); for (let i = 0; i < 60; i++) { x.save(); x.rotate(i * TAU / 60); x.fillRect(-3, -478, 6, i % 5 ? 20 : 36); x.restore(); } }) }), 0, 0, .1, face, false); mesh(tor(2.36, .12), mats.trim, 0, 0, .1, face);
  const hand = (w, l, c, z) => { const k = grp(0, 0, z, face); mesh(box(w, l, .04), c, 0, l / 2 - .3, 0, k); return k; }, hh = hand(.18, 1.5, '#1d1f24', .2), mh = hand(.12, 2.15, '#1d1f24', .26), sh = hand(.05, 2.4, '#9c2a1c', .31);
  spin.push(t => { const s = Math.floor(t) + Math.min(1, (t % 1) * 7); sh.rotation.z = -s * TAU / 60; mh.rotation.z = -(t / 60 + 24) * TAU / 60; hh.rotation.z = -12.4 / 12 * TAU; });
}

export function buildPlaza(S) {
  const st = A.t.sky; // the top half of the photo of the sky
  const sky = new T.Mesh(new T.SphereGeometry(180, 48, 24), new T.ShaderMaterial({ side: 1, depthWrite: false, fog: false, uniforms: { f: wave.uMood, t: { value: st } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform float f;uniform sampler2D t;void main(){vec3 d=normalize(p);float u=atan(d.z,d.x)/6.2831853+.5,v=(asin(clamp(d.y,-.05,1.))/3.1415926)*${(2048 / 1064).toFixed(4)};vec3 c=textureGrad(t,vec2(u,v+.0376),vec2(0.),vec2(0.)).rgb;c=c*c*.35+c*.95;float l=dot(c,vec3(.3,.6,.1));c=mix(c,l*vec3(.52,.76,1.06)*.95,f);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); S.add(sky);
  buildStreet(S);
  // paving: old setts with two bands of cut stone
  const uv = (g, s) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * s, p.getY(i) * s); return g; };
  const gm = pbr('cobblestone_square', '#e8dccb', 1, { normalScale: new T.Vector2(1.5, 1.5) }, 'ground'), bm = pbr('square_cobblestone', '#d7c6b4', 1, { normalScale: new T.Vector2(1.1, 1.1) }, 'ground'), sm = pbr('stone_tiles', '#cfc6b8', 1, {}, 'ground');
  const gd = mesh(uv(new T.CircleGeometry(40, 90), .42), gm, 0, 0, 0, S, false); gd.rotation.x = -Math.PI / 2;
  for (const [a, b, m, s] of [[9.2, 10.3, bm, .5], [16.6, 17.4, bm, .5], [3.3, 4.3, bm, .5], [23.4, 28, sm, .4]]) { const r = mesh(uv(new T.RingGeometry(a, b, 128), s), m, 0, a > 20 ? .05 : .006, 0, S, false); r.rotation.x = -Math.PI / 2; }
  mesh(G('kerb', () => new T.CylinderGeometry(23.4, 23.4, .06, 128, 1, true)), mat('#a39a8c', { side: 2 }), 0, .025, 0, S, false);
  // café furniture
  const cloth = mat('#d8cdb8', { side: 2, roughness: .95 }), pole = mat('#4a3a2c', { roughness: .6 });
  for (const [x, z] of TABLES) { model('outdoor_table_chair_set_01', x, 0, z, Math.PI / 2, 1.0, S); mesh(cyl(.022, .022, 2.5), pole, x + .1, 1.25, z - .5, S); const u = mesh(G('umb', () => { const g = new T.ConeGeometry(1.45, .5, 8, 4, true); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, p.getY(i) - Math.sin(r / 1.45 * Math.PI) * .07); } g.computeVertexNormals(); return g; }), cloth, x + .1, 2.55, z - .5, S); blockers.push(u); }
  model('standing_chalkboard_01', -3.4, 0, -17.6, .3, .8, S); for (const x of [-6.9, -2.2, 2.2, 6.9]) model('potted_plant_02', x, 0, -19.9, x, 1.25, S); model('metal_trash_can', 9.8, 0, -18.6, .4, .95, S);
  // fountain
  const lime = pbr('painted_plaster_wall', '#cfc3ae', 1, { side: 2, normalScale: new T.Vector2(1.6, 1.6) }); lime.map.repeat.set(9, 1); lime.normalMap.repeat.set(9, 1); lime.roughnessMap.repeat.set(9, 1);
  mesh(new T.LatheGeometry([[2.7, .05], [2.72, .4], [2.78, .5], [2.86, .56], [3.16, .57], [3.24, .53], [3.25, .47], [3.19, .43], [3.13, .4], [3.1, .3], [3.14, .18], [3.24, .12], [3.3, .1], [3.3, 0]].map(p => new T.Vector2(...p)), 96), lime, 0, 0, 0, S);
  mesh(new T.LatheGeometry([[.62, 0], [.6, .5], [.42, .6], [.3, .75], [.24, 1.1], [.3, 1.3], [.5, 1.42], [1, 1.56], [1.22, 1.72], [1.25, 1.78], [1.2, 1.79], [1.1, 1.7], [.5, 1.62], [.45, 1.9], [0, 1.9]].map(p => new T.Vector2(...p)), 64), lime, 0, 0, 0, S);
  const stat = model('gothic_statue', 0, 1.88, 0, -.2, .88, S); stat.position.z = .05;
  const wn = A.t.water.clone(), w2 = A.t.water.clone(); wn.needsUpdate = true; wn.repeat.set(2, 2); const wm = mat('#24474a', { roughness: .05, metalness: 0, normalMap: wn, normalScale: new T.Vector2(.2, .2), envMapIntensity: .8, transparent: true, opacity: .93 });
  for (const [r, y] of [[2.76, .44], [1.14, 1.745]]) { const w = mesh(new T.CircleGeometry(r, 64), wm, 0, y, 0, S, false); w.rotation.x = -Math.PI / 2; } spin.push(t => { wn.offset.set(t * .05, Math.sin(t * .3) * .2 + t * .03); });
  // vendor cart
  model('CoffeeCart_01', 14.2, 0, -4.8, -1.25, 1, S); mesh(cyl(.025, .025, 2.6), pole, 15, 1.3, -4.2, S); const cu = mesh(G('umb', () => 0), mat('#8c3b2c', { side: 2, roughness: .95 }), 15, 2.65, -4.2, S); blockers.push(cu);
  const bn = model('painted_wooden_bench', -15.9, 0, 3, Math.PI / 2 - .2, 1, S); bn.scale.set(1.5, .95, 1.05);
  // flower bed
  const ter = pbr('painted_plaster_wall', '#c99274', 1, { side: 2 }); mesh(new T.LatheGeometry([[.98, .3], [1.02, .4], [1.14, .4], [1.16, .34], [1.1, .28], [1.06, 0]].map(p => new T.Vector2(...p)), 48), ter, 12.9, 0, 11.2, S); mesh(cyl(1, 1, .3), mat('#2e2118', { roughness: 1 }), 12.9, .18, 11.2, S);
  { const fl = A.m.flower_gazania.children[0].children.length > 1 ? A.m.flower_gazania.children[0] : A.m.flower_gazania, ks = fl.children; for (let i = 0; i < 64; i++) { const a = i * 2.4, q = Math.sqrt(i / 64) * .9, k = ks[i % ks.length].clone(true); k.position.set(12.9 + Math.sin(a) * q, .33, 11.2 + Math.cos(a) * q); k.rotation.y = a * 3; k.scale.multiplyScalar(rnd(1, 1.5)); S.add(k); } }
  // trees
  const kerbM = pbr('painted_plaster_wall', '#cfc3ae', .6, { normalScale: new T.Vector2(1.5, 1.5) });
  for (const a of [.5, 1.15, 2.35, 3.95, 4.55, 5.1, 5.75]) { const x = Math.sin(a) * 21.3, z = Math.cos(a) * 21.3, s = rnd(1.7, 2.05); const g = model('tree', x, .3, z, rnd(TAU), s, S); blockers.push({ position: V3(x, 3.6, z), set visible(v) { g.visible = v; } }); for (let q = 0; q < 4; q++) { const w = a + q * Math.PI / 2; mesh(box(1.72, .44, .16), kerbM, x + Math.sin(w) * .78, .22, z + Math.cos(w) * .78, S).rotation.y = w; } const e = mesh(cyl(1, 1, .3, 4), mat('#2e2118', { roughness: 1 }), x, .2, z, S); e.rotation.y = a + Math.PI / 4; }
  const poles = [.85, 1.75, 2.62, 3.66, 4.3, 5.4].map(a => [Math.sin(a) * 19.8, Math.cos(a) * 19.8]); for (const [x, z] of poles) model('street_lamp_01', x, 0, z, Math.atan2(x, z), 1.25, S);
  // bunting
  const fl = [], FC = ['#a8402c', '#c99a3a', '#3f6b64', '#ddd2ba', '#6d4a5a'], top = (t, i) => 4.3 + Math.pow(t * 2 - 1, 2) * .5 + i * .22; for (let i = 0; i < 3; i++) { const p = poles[i], q = poles[i + 3], pts = []; for (let k = 0; k <= 40; k++) { const t = k / 40; pts.push(V3(lerp(p[0], q[0], t), top(t, i), lerp(p[1], q[1], t))); } mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, .008, 4), '#4a4038', 0, 0, 0, S); for (let k = 1; k < 62; k++) { const t = k / 62; fl.push([lerp(p[0], q[0], t), top(t, i), lerp(p[1], q[1], t), Math.atan2(q[0] - p[0], q[1] - p[1]) + Math.PI / 2]); } }
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-.15, 0, 0, .15, 0, 0, 0, -.34, 0], 3)); tri.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); tri.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, .5, 0], 2)); tri.setIndex([0, 2, 1]);
  const fi = new T.InstancedMesh(tri, mat('#ffffff', { side: 2, roughness: .95 }), fl.length), D = new T.Object3D(), C = new T.Color(); fi.castShadow = true; fi.frustumCulled = false; fl.forEach((f, i) => fi.setColorAt(i, C.set(FC[i % 5]))); S.add(fi);
  spin.push(t => { fl.forEach((f, i) => { D.position.set(f[0], f[1], f[2]); D.rotation.set(Math.sin(t * 2.4 + i * .7) * .3 + .1, f[3], 0, 'YXZ'); D.updateMatrix(); fi.setMatrixAt(i, D.matrix); }); fi.instanceMatrix.needsUpdate = true; });
  // drifting leaves
  const N = 70, pm = new T.InstancedMesh(new T.CircleGeometry(.032, 5), mat('#8a7a34', { side: 2 }), N), ps = [...Array(N)].map(() => [rnd(-20, 20), rnd(7), rnd(-20, 20), rnd(9)]); pm.frustumCulled = false; pm.castShadow = true; S.add(pm);
  spin.push(t => { ps.forEach((p, i) => { const y = ((p[1] - t * .45) % 7 + 7) % 7; D.position.set(p[0] + Math.sin(t * .7 + p[3]) * .8, y + .03, p[2] + Math.cos(t * .5 + p[3])); D.rotation.set(t * 1.4 + p[3], t + p[3] * 2, 0); D.scale.set(1, 1.7, 1); D.updateMatrix(); pm.setMatrixAt(i, D.matrix); }); pm.instanceMatrix.needsUpdate = true; D.scale.set(1, 1, 1); });
}
