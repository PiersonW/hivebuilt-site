// Scenery, materials, and mesh builders. Everything shares one set of "time wave" uniforms,
// so the cold frozen look sweeps across the plaza as a ring from wherever the player stands.
const T = window.THREE;
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// inner/outer: how frozen it is inside/outside the ring of radius R around c.
const wave = { uC: { value: T && V3() }, uR: { value: 999 }, uIn: { value: 0 }, uOut: { value: 0 }, uEdge: { value: 0 }, uP: { value: T && V3() } };
const WAVE_GLSL = `
uniform vec3 uC,uP;uniform float uR,uIn,uOut,uEdge;varying vec3 vWp;
vec3 chill(vec3 c){
  float d=distance(vWp.xz,uC.xz);
  float f=mix(uOut,uIn,smoothstep(uR+.6,uR-.6,d));
  f*=smoothstep(.5,2.3,distance(vWp,uP+vec3(0.,1.,0.)));
  float l=dot(c,vec3(.3,.59,.11));
  vec3 cold=mix(vec3(.02,.13,.26),vec3(.80,.95,1.),smoothstep(.0,1.,l*1.02));
  c=mix(c,mix(cold,c,.16),f);
  return c+vec3(.55,.95,1.)*exp(-abs(d-uR)*1.7)*uEdge;
}`;
function mat(color, o = {}) {
  const { warm, ...rest } = o;
  const m = new T.MeshLambertMaterial({ color, ...rest });
  if (!warm) m.onBeforeCompile = s => {
    Object.assign(s.uniforms, wave);
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;`);
    s.fragmentShader = WAVE_GLSL + "\n" + s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb=chill(gl_FragColor.rgb);');
  };
  return m;
}
const mc = {}; const M = (c, warm) => mc[c + (warm ? 'w' : '')] ||= mat(c, { warm });
const gc = {}; const G = (k, f) => gc[k] ||= f();
const ball = (r, d = 16) => G('s' + r + d, () => new T.SphereGeometry(r, d, d * .75 | 0));
const cap = (r, l) => G('c' + r + '_' + l, () => new T.CapsuleGeometry(r, l, 5, 12));
const cyl = (a, b, h, n = 20) => G('y' + [a, b, h, n], () => new T.CylinderGeometry(a, b, h, n));
const box = (x, y, z) => G('b' + [x, y, z], () => new T.BoxGeometry(x, y, z));
const tor = (r, t, arc = TAU) => G('t' + [r, t, arc], () => new T.TorusGeometry(r, t, 8, 24, arc));
function mesh(geo, color, x = 0, y = 0, z = 0, parent, shadow = true) {
  const m = new T.Mesh(geo, color.isMaterial ? color : M(color));
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
  if (parent) parent.add(m); return m;
}
const grp = (x, y, z, p) => { const g = new T.Group(); g.position.set(x, y, z); p && p.add(g); return g; };
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* ---------- people ---------- */
function human(o) {
  const w = o.warm, c = k => M(k, w);
  const g = new T.Group(), tilt = grp(0, 0, 0, g), hips = grp(0, .86, 0, tilt);
  const skin = c(o.skin || '#e8b48c'), shirt = c(o.shirt), pants = c(o.pants || '#3b4a63'), shoe = c(o.shoe || '#3a2b2b'), hair = c(o.hair || '#3a241a');
  const t = mesh(cap(.2, .34), shirt, 0, .34, 0, hips); t.scale.set(1.12, 1, .82);
  if (o.belly) mesh(ball(.25), shirt, 0, .22, .06, hips);
  const pel = mesh(ball(.2), pants, 0, .02, 0, hips); pel.scale.set(1.1, .7, .85);
  if (o.skirt) mesh(cyl(.19, .36, .46), c(o.skirt), 0, -.14, 0, hips);
  if (o.apron) { const a = mesh(box(.32, .62, .03), c(o.apron), 0, .12, .19, hips); a.rotation.x = .03; }
  if (o.tie) mesh(box(.07, .34, .03), c(o.tie), 0, .4, .175, hips);
  if (o.scarf) { const s = mesh(tor(.14, .055), c(o.scarf), 0, .62, 0, hips); s.rotation.x = Math.PI / 2; }
  if (o.pack) mesh(box(.32, .42, .18), c(o.pack), 0, .36, -.25, hips);
  mesh(cyl(.07, .08, .14), skin, 0, .64, 0, hips);
  const head = grp(0, .84, 0, hips);
  mesh(ball(.235, 24), skin, 0, 0, 0, head).scale.set(1, 1.08, .97);
  mesh(ball(.045), skin, 0, -.02, .235, head, false);
  for (const s of [-1, 1]) mesh(ball(.05), skin, s * .235, -.01, 0, head, false);
  const eyes = [-1, 1].map(s => {
    const e = grp(s * .088, .045, .198, head);
    mesh(ball(.046), c('#ffffff'), 0, 0, 0, e, false).scale.z = .6;
    mesh(ball(.026), c('#1b1d28'), 0, 0, .024, e, false); return e;
  });
  const brows = [-1, 1].map(s => { const b = mesh(box(.085, .02, .02), hair, s * .088, .12, .212, head, false); return b; });
  const mouth = mesh(ball(.05), c('#7c2f2f'), 0, -.105, .2, head, false); mouth.scale.set(1, .22, .5);
  const H = o.style || 'short';
  if (H !== 'bald') {
    const cp = mesh(G('hair', () => new T.SphereGeometry(.255, 22, 14, 0, TAU, 0, Math.PI * .52)), hair, 0, .035, -.02, head); cp.rotation.x = -.3;
    if (H === 'bun') mesh(ball(.11), hair, 0, .25, -.13, head);
    if (H === 'long') mesh(cap(.17, .26), hair, 0, -.16, -.13, head).scale.set(1.15, 1, .6);
    if (H === 'afro') mesh(ball(.34), hair, 0, .13, -.08, head);
    if (H === 'spike') for (let i = 0; i < 6; i++) { const k = mesh(cyl(0, .08, .2, 6), hair, Math.sin(i - 2.5) * .15, .25, -.02 + (i % 2) * .09, head); k.rotation.z = -(i - 2.5) * .2; k.rotation.x = .5; }
    if (H === 'pony') { const k = mesh(cap(.07, .26), hair, 0, 0, -.33, head); k.rotation.x = .5; }
  }
  if (o.beard) mesh(ball(.16), hair, 0, -.14, .09, head).scale.set(1.1, .7, .85);
  if (o.glasses) for (const s of [-1, 1]) mesh(tor(.062, .011), c('#22232c'), s * .088, .045, .24, head, false);
  const top = grp(0, .255, -.01, head);
  const limb = (x, y, r, up, lo, a, b, end) => {
    const j = grp(x, y, 0, hips); mesh(cap(r, up - r), a, 0, -up / 2, 0, j);
    const k = grp(0, -up, 0, j); mesh(cap(r * .9, lo - r), b, 0, -lo / 2, 0, k); end(k); return [j, k];
  };
  const arms = [], legs = [], hands = [];
  for (const s of [-1, 1]) {
    arms.push(limb(s * .285, .54, .07, .27, .26, shirt, o.sleeve === 'short' ? skin : shirt, k => { mesh(ball(.078), skin, 0, -.3, 0, k); hands.push(grp(0, -.34, 0, k)); }));
    legs.push(limb(s * .115, 0, .095, .4, .36, o.shorts || o.skirt ? (o.shorts ? pants : skin) : pants, o.shorts || o.skirt ? skin : pants, k => { const b = mesh(ball(.1), shoe, 0, -.4, .05, k); b.scale.set(.95, .6, 1.6); }));
  }
  g.scale.setScalar(o.size || 1);
  return { g, tilt, hips, head, eyes, brows, mouth, top, arms, legs, hands, torso: t };
}

/* ---------- props: name, radius, mesh ---------- */
const PROPS = {
  coffee: { n: 'coffee', r: .12, b: g => { mesh(cyl(.085, .06, .2), '#fff6e3', 0, .1, 0, g); mesh(cyl(.09, .09, .03), '#7a4a2c', 0, .21, 0, g); mesh(cyl(.083, .073, .08), '#d98b4a', 0, .11, 0, g); } },
  cake: { n: 'cake', r: .24, soft: '#fff0f2', b: g => { mesh(cyl(.3, .3, .025), '#e8edf0', 0, 0, 0, g); mesh(cyl(.21, .22, .17), '#ffd9df', 0, .1, 0, g); mesh(cyl(.215, .215, .06), '#fffaf5', 0, .2, 0, g); for (let i = 0; i < 6; i++) mesh(ball(.035), '#e02b45', Math.sin(i * TAU / 6) * .15, .25, Math.cos(i * TAU / 6) * .15, g); } },
  pizza: { n: 'pizza', r: .25, soft: '#f6b13c', b: g => { mesh(cyl(.29, .29, .035), '#d9934a', 0, .02, 0, g); mesh(cyl(.25, .25, .04), '#f9c548', 0, .03, 0, g); for (let i = 0; i < 7; i++) mesh(cyl(.045, .045, .05, 10), '#c4361f', Math.sin(i * 2.4) * .06 * Math.sqrt(i * 2), .03, Math.cos(i * 2.4) * .06 * Math.sqrt(i * 2), g); } },
  hotdog: { n: 'hot dog', r: .15, b: g => { for (const s of [-1, 1]) mesh(cap(.055, .22), '#e7a55a', 0, .05, s * .045, g).rotation.z = Math.PI / 2; mesh(cap(.045, .3), '#b8442c', 0, .1, 0, g).rotation.z = Math.PI / 2; mesh(cap(.012, .24), '#ffd23e', 0, .145, 0, g).rotation.z = Math.PI / 2; } },
  cone: { n: 'traffic cone', r: .25, heavy: 1, b: g => { mesh(box(.46, .04, .46), '#e8501f', 0, .02, 0, g); mesh(cyl(.045, .18, .56), '#ff6a2b', 0, .32, 0, g); mesh(cyl(.097, .13, .13), '#fffaf0', 0, .33, 0, g); } },
  bucket: { n: 'bucket of water', r: .24, heavy: 1, b: g => { mesh(G('bk', () => new T.CylinderGeometry(.24, .18, .36, 20, 1, true)), G('bkm', () => mat('#3a8fd0', { side: 2 })), 0, .18, 0, g); mesh(cyl(.18, .18, .02), '#2c75b0', 0, .01, 0, g); g.userData.water = mesh(cyl(.22, .2, .03), '#a8e6f5', 0, .3, 0, g); mesh(tor(.24, .012, Math.PI), '#dfe6ea', 0, .34, 0, g); } },
  banana: { n: 'banana peel', r: .2, slip: 1, b: g => { for (let i = 0; i < 4; i++) { const k = grp(0, .09, 0, g); k.rotation.y = i * TAU / 4 + .3; const a = mesh(cap(.04, .17), '#ffd93b', .1, -.02, 0, k); a.rotation.z = 1.05; a.scale.z = 1.3; } mesh(cyl(.02, .045, .12, 8), '#a8822a', 0, .14, 0, g); } },
  board: { n: 'skateboard', r: .3, slip: 1, heavy: 1, b: g => { const d = mesh(box(.24, .03, .62), '#1fa79a', 0, .11, 0, g); for (const s of [-1, 1]) { const e = mesh(box(.24, .03, .16), '#1fa79a', 0, .135, s * .37, g); e.rotation.x = -s * .35; for (const q of [-1, 1]) mesh(cyl(.045, .045, .05, 12), '#ffe9c4', q * .1, .045, s * .23, g).rotation.z = Math.PI / 2; } } },
  ball: { n: 'juggling ball', r: .11, heavy: 1, b: (g, c) => { mesh(ball(.11), c || '#e5334b', 0, .11, 0, g); mesh(tor(.108, .012), '#fff6e3', 0, .11, 0, g); } },
  balloon: { n: 'water balloon', r: .15, soft: '#9be3f5', wet: 1, b: g => { mesh(ball(.15), '#ff4f8b', 0, .15, 0, g).scale.y = 1.12; mesh(cyl(.01, .035, .06, 8), '#d93070', 0, .34, 0, g).rotation.x = Math.PI; } },
  paper: { n: 'newspaper', r: .22, b: g => { const m = G('pap', () => mat('#ffffff', { map: canvasTex(128, 96, (x, w, h) => { x.fillStyle = '#f5f0e2'; x.fillRect(0, 0, w, h); x.fillStyle = '#33363d'; x.fillRect(8, 6, 112, 12); for (let i = 0; i < 9; i++) for (const q of [8, 70]) x.fillRect(q, 26 + i * 7, 50, 2.5); }) })); for (const s of [-1, 1]) { const p = mesh(box(.27, .38, .01), m, s * .13, .19, 0, g); p.rotation.y = -s * .3; } } },
  phone: { n: 'phone', r: .09, b: g => { mesh(box(.1, .2, .02), '#22232c', 0, .1, 0, g); mesh(box(.085, .17, .022), '#7fe3ff', 0, .1, -.002, g); } },
  straw: { n: 'straw hat', r: .25, hat: 1, b: g => { mesh(cyl(.36, .36, .025, 28), '#ecc777', 0, .01, 0, g); mesh(cyl(.18, .22, .17), '#f3d68f', 0, .09, 0, g); mesh(cyl(.225, .228, .05), '#e0473a', 0, .045, 0, g); } },
  bowler: { n: 'bowler hat', r: .22, hat: 1, b: g => { mesh(cyl(.3, .3, .025, 28), '#2a2c3a', 0, .01, 0, g); mesh(G('bw', () => new T.SphereGeometry(.22, 20, 10, 0, TAU, 0, Math.PI / 2)), '#2a2c3a', 0, .01, 0, g); mesh(cyl(.224, .226, .05), '#8b2f45', 0, .04, 0, g); } },
  cap: { n: 'baseball cap', r: .2, hat: 1, b: g => { mesh(G('bw2', () => new T.SphereGeometry(.245, 20, 10, 0, TAU, 0, Math.PI / 2)), '#e5334b', 0, -.07, 0, g); mesh(cyl(.17, .17, .02), '#b82238', 0, -.05, .22, g).scale.z = .9; } },
  chef: { n: 'chef hat', r: .22, hat: 1, b: g => { mesh(cyl(.2, .2, .16), '#ffffff', 0, .06, 0, g); for (let i = 0; i < 5; i++) mesh(ball(.13), '#ffffff', Math.sin(i * TAU / 5) * .12, .2, Math.cos(i * TAU / 5) * .12, g); } },
  pigeon: { n: 'pigeon', r: .2, b: g => { const b = mesh(ball(.13), '#7d8aa3', 0, .15, 0, g); b.scale.set(.85, .9, 1.45); mesh(ball(.075), '#4f6a78', 0, .29, .15, g); mesh(cyl(.0, .025, .07, 8), '#f0a13c', 0, .28, .245, g).rotation.x = Math.PI / 2; for (const s of [-1, 1]) mesh(ball(.014), '#1b1d28', s * .062, .31, .19, g); mesh(box(.12, .02, .2), '#5c687f', 0, .17, -.24, g); g.userData.w = [-1, 1].map(s => { const k = grp(s * .09, .2, 0, g); const f = mesh(box(.32, .02, .19), '#98a5bd', s * .16, 0, 0, k); mesh(box(.1, .022, .17), '#4d576b', s * .3, 0, -.01, k); return k; }); } },
};
function propMesh(k, c) { const g = new T.Group(); PROPS[k].b(g, c); return g; }

function dogMesh() {
  const g = new T.Group(), f = '#c98646';
  const b = mesh(cap(.15, .36), f, 0, .42, 0, g); b.rotation.x = Math.PI / 2;
  const h = grp(0, .62, .36, g); mesh(ball(.155), f, 0, 0, 0, h); mesh(cap(.07, .1), '#f5dcb8', 0, -.04, .15, h).rotation.x = Math.PI / 2; mesh(ball(.035), '#22232c', 0, -.01, .26, h);
  for (const s of [-1, 1]) { mesh(ball(.025), '#1b1d28', s * .07, .05, .13, h); const e = mesh(cap(.045, .12), '#8a5527', s * .15, -.02, -.02, h); e.rotation.z = s * .35; }
  mesh(tor(.13, .025), '#e5334b', 0, .52, .27, g).rotation.x = .9;
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => { const l = grp(x * .09, .34, z * .19, g); mesh(cap(.045, .22), f, 0, -.15, 0, l); return l; });
  const tail = grp(0, .5, -.3, g); mesh(cap(.035, .2), f, 0, .12, 0, tail); tail.rotation.x = -.6;
  return { g, h, legs, tail };
}

/* ---------- plaza ---------- */
const TABLES = [[-6, -14], [0, -14], [6, -14]];
const OBS = [ // things you bump into
  ...TABLES.map(([x, z]) => ({ x, z, r: .75 })), { x: 14.2, z: -4.8, r: 1.1 }, { x: -15.9, z: 3, r: .8, bench: 1 }, { x: 12.9, z: 11.2, r: 1.15 },
];
const FOUNT = 3.2;
const blockers = []; // tall things that hide when the camera is right on top of them
const spin = []; // animated bits: f(worldTime)
function facade(i, hgt, col, trim) {
  return canvasTex(512, 640, (x, w, h) => {
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    x.fillStyle = '#00000010'; for (let k = 0; k < 90; k++) x.fillRect(rnd(w), rnd(h), rnd(20, 50), 5);
    x.fillStyle = trim; x.fillRect(0, 0, w, 24); x.fillRect(0, h - 190, w, 14);
    const sh = ['#2f7f86', '#b5493a', '#40638f', '#5d7a4a'][i % 4];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const X = 44 + c * 118, Y = 52 + r * 134;
      x.fillStyle = trim; x.fillRect(X - 6, Y - 6, 62, 96); x.fillStyle = '#35566b'; x.fillRect(X, Y, 50, 84);
      x.fillStyle = '#9fd3e2'; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 50, Y); x.lineTo(X, Y + 62); x.fill();
      x.fillStyle = trim; x.fillRect(X + 23, Y, 4, 84); x.fillRect(X, Y + 38, 50, 4);
      x.fillStyle = sh; x.fillRect(X - 26, Y - 4, 20, 92); x.fillRect(X + 56, Y - 4, 20, 92);
      if ((r + c + i) % 3 === 0) { x.fillStyle = '#7b4a32'; x.fillRect(X - 6, Y + 84, 62, 12); for (let k = 0; k < 7; k++) { x.fillStyle = k % 2 ? '#e84a5f' : '#ffd0d8'; x.beginPath(); x.arc(X + k * 8, Y + 82, 6, 0, 7); x.fill(); } }
    }
    for (let c = 0; c < 3; c++) { const X = 30 + c * 160; x.fillStyle = trim; x.fillRect(X - 6, h - 152, 142, 152); x.fillStyle = c === 1 ? sh : '#2b4a5c'; x.fillRect(X, h - 146, 130, 146); if (c !== 1) { x.fillStyle = '#7fb9cc'; x.beginPath(); x.moveTo(X, h - 146); x.lineTo(X + 110, h - 146); x.lineTo(X, h - 30); x.fill(); } }
  });
}
function stripes(a, b, n = 10) { return canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * w / n, 0, w / n + 1, h); } }); }

function buildPlaza(S) {
  // sky
  const sky = new T.Mesh(new T.SphereGeometry(160, 24, 16), new T.ShaderMaterial({
    side: 1, depthWrite: false, fog: false, uniforms: { f: wave.uMood = { value: 0 } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;uniform float f;void main(){float h=clamp(p.y*1.7,0.,1.);vec3 w=mix(vec3(1.,.90,.72),vec3(.30,.70,.90),pow(h,.55));vec3 c=mix(vec3(.66,.88,.95),vec3(.03,.20,.38),pow(h,.6));gl_FragColor=vec4(mix(w,c,f),1.);}'
  })); S.add(sky);
  const cloudM = mat('#ffffff', { emissive: '#8899a5', fog: false });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU, c = grp(Math.sin(a) * 105, rnd(34, 58), Math.cos(a) * 105, S);
    for (let k = 0; k < 4; k++) { const b = mesh(ball(8), cloudM, k * 9 - 14, rnd(-1, 2), rnd(-3, 3), c, false); b.scale.set(1.2, rnd(.45, .8), 1); }
    c.lookAt(0, 30, 0); spin.push(t => { c.position.x = Math.sin(a + t * .004) * 105; c.position.z = Math.cos(a + t * .004) * 105; });
  }
  // paving
  const pave = canvasTex(2048, 2048, (x, w) => {
    const C = w / 2, u = w / 50; x.fillStyle = '#c9a582'; x.fillRect(0, 0, w, w);
    const cols = ['#e9c9a0', '#e3bd92', '#edd2ae', '#dfb588'], red = ['#cf7f5f', '#c87455', '#d68b69'];
    for (let r = 24, k = 0; r > .5; r -= .75, k++) {
      const n = Math.max(8, Math.round(r * TAU / 1.15)), band = k % 8 === 3 || k % 8 === 4;
      for (let i = 0; i < n; i++) {
        const a = (i + (k % 2) / 2) / n * TAU, g = .035 / r;
        x.fillStyle = (band ? red : cols)[Math.random() * (band ? 3 : 4) | 0];
        x.beginPath(); x.arc(C, C, r * u, a + g, a + TAU / n - g); x.arc(C, C, (r - .69) * u, a + TAU / n - g, a + g, true); x.fill();
      }
    }
  });
  const gd = mesh(new T.CircleGeometry(25, 72), mat('#ffffff', { map: pave }), 0, 0, 0, S, false); gd.rotation.x = -Math.PI / 2;
  const road = mesh(new T.CircleGeometry(60, 48), '#b9a796', 0, -.02, 0, S, false); road.rotation.x = -Math.PI / 2;
  // buildings
  const cols = ['#f2b880', '#e98f6e', '#f6dcae', '#f0a59a', '#dfe3c8', '#f4c76d', '#d98870'], roof = ['#a84632', '#8d4a3c', '#b85a3a'];
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, north = i === 8, h = north ? 7.5 : 10 + (i * 37 % 7), b = grp(Math.sin(a) * 31, 0, Math.cos(a) * 31, S); b.rotation.y = a + Math.PI;
    mesh(new T.BoxGeometry(11, h, 8), mat('#ffffff', { map: facade(i, h, cols[i % 7], '#fff3dc') }), 0, h / 2, 0, b, false);
    mesh(new T.BoxGeometry(11.5, .5, 8.6), '#fff3dc', 0, h, 0, b, false);
    const rf = mesh(G('roof', () => new T.CylinderGeometry(4.2, 7.9, 2.6, 4, 1)), roof[i % 3], 0, h + 1.5, 0, b, false); rf.rotation.y = Math.PI / 4; rf.scale.set(1, 1, .78);
    mesh(box(.9, 2, .9), '#b5674c', i % 2 ? 2.6 : -2.6, h + 2.6, 1, b, false);
    if (!north) { const aw = mesh(G('aw', () => new T.BoxGeometry(10, .12, 2)), G('awm' + i % 3, () => mat('#ffffff', { map: stripes(['#1fa79a', '#e5533d', '#e8a92f'][i % 3], '#fff6e3', 14) })), 0, 2.95, 4.7, b); aw.rotation.x = .35; }
  }
  // clock tower
  const tw = grp(0, 0, -35, S);
  mesh(box(6, 24, 6), '#f3d3a1', 0, 12, 0, tw, false); mesh(box(6.8, .8, 6.8), '#fff3dc', 0, 16.4, 0, tw, false); mesh(box(7, 1, 7), '#fff3dc', 0, 24, 0, tw, false);
  const tr = mesh(cyl(0, 5, 7, 4), '#2f7f86', 0, 28, 0, tw, false); tr.rotation.y = Math.PI / 4; mesh(ball(.5), '#ffcf5a', 0, 31.8, 0, tw, false);
  const face = grp(0, 20.2, 3.05, tw);
  mesh(cyl(2.9, 2.9, .3, 40), '#2f7f86', 0, 0, 0, face, false).rotation.x = Math.PI / 2; mesh(cyl(2.55, 2.55, .36, 40), '#fffaf0', 0, 0, 0, face, false).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) { const k = grp(0, 0, .22, face); k.rotation.z = i * TAU / 12; mesh(box(i % 3 ? .1 : .2, .4, .06), '#22384a', 0, 2.2, 0, k, false); }
  const hand = (w, l, c, z) => { const k = grp(0, 0, z, face); mesh(box(w, l, .06), c, 0, l / 2 - .25, 0, k, false); return k; };
  const hh = hand(.26, 1.5, '#22384a', .25), mh = hand(.18, 2.2, '#22384a', .3), sh = hand(.1, 2.5, '#ff5a3c', .35);
  spin.push(t => { const s = Math.floor(t) + Math.min(1, (t % 1) * 7); sh.rotation.z = -s * TAU / 60; mh.rotation.z = -(t / 60 + 24) * TAU / 60; hh.rotation.z = -12.4 / 12 * TAU; });
  // café
  const cf = grp(0, 0, -22.8, S);
  mesh(box(13, 4.2, 4), '#1f8a86', 0, 2.1, 0, cf); mesh(box(13.6, .4, 4.6), '#fff3dc', 0, 4.3, 0, cf);
  for (const x of [-4.4, 4.4]) { mesh(box(3.4, 2, .1), '#fff3dc', x, 1.9, 2, cf); mesh(box(3.1, 1.7, .12), '#ffdf9a', x, 1.9, 2.02, cf); for (let i = 0; i < 3; i++) mesh(cyl(.13, .13, .5), ['#e5533d', '#a8503c', '#fff6e3'][i], x - 1 + i, 1.3, 2.05, cf); }
  mesh(box(1.7, 2.8, .12), '#fff3dc', 0, 1.4, 2, cf); mesh(box(1.4, 2.5, .14), '#14494f', 0, 1.3, 2.02, cf);
  const aw = mesh(box(13, .1, 2.6), mat('#ffffff', { map: stripes('#ff5a3c', '#fff6e3', 20) }), 0, 3.3, 3.1, cf); aw.rotation.x = .28;
  mesh(box(5, 1.1, .2), mat('#ffffff', { map: canvasTex(512, 112, (x, w, h) => { x.fillStyle = '#0c3346'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff6e3'; x.font = '78px "Lilita One",sans-serif'; x.textAlign = 'center'; x.fillText('Café Minuit', w / 2, 84); }) }), 0, 4.9, 1.9, cf);
  for (const [x, z] of TABLES) {
    mesh(cyl(.62, .62, .05, 28), '#fffaf0', x, .76, z, S); mesh(cyl(.05, .05, .74), '#33464f', x, .38, z, S); mesh(cyl(.3, .34, .05), '#33464f', x, .03, z, S);
    mesh(cyl(.03, .03, 2.5), '#f5ead2', x, 1.8, z, S); blockers.push(mesh(cyl(.02, 1.5, .5, 10), x ? '#ff5a3c' : '#ffc34d', x, 2.95, z, S));
    for (const s of [-1, 1]) { mesh(cyl(.25, .25, .05), '#1f8a86', x + s * 1.15, .47, z, S); mesh(cyl(.04, .2, .46), '#33464f', x + s * 1.15, .23, z, S); mesh(box(.05, .5, .42), '#1f8a86', x + s * 1.4, .76, z, S); }
  }
  // fountain
  const prof = [[0, .1], [2.75, .1], [2.8, .5], [2.85, .56], [3.2, .56], [3.25, .48], [3.15, .4], [3.15, .12], [3.4, .1], [3.4, 0]].map(p => new T.Vector2(...p));
  mesh(new T.LatheGeometry(prof, 48), mat('#f1e4cf', { side: 2 }), 0, 0, 0, S);
  const wm = mat('#5cc4d6', { emissive: '#0e4a5c' }); const water = mesh(new T.CircleGeometry(2.82, 40), wm, 0, .42, 0, S, false); water.rotation.x = -Math.PI / 2;
  const rings = [0, 1, 2].map(() => { const r = mesh(new T.RingGeometry(.9, 1, 40), mat('#c8f2f5', { transparent: true, opacity: .5 }), 0, .43, 0, S, false); r.rotation.x = -Math.PI / 2; return r; });
  spin.push(t => rings.forEach((r, i) => { const k = (t * .35 + i / 3) % 1; r.scale.setScalar(.6 + k * 2.1); r.material.opacity = .55 * (1 - k); }));
  const col = [[.5, 0], [.42, .5], [.22, .7], [.2, 1.3], [.35, 1.45], [1.15, 1.62], [1.2, 1.74], [1, 1.7], [.2, 1.66], [.16, 2.1], [.26, 2.2], [0, 2.3]].map(p => new T.Vector2(...p));
  mesh(new T.LatheGeometry(col, 32), mat('#f1e4cf', { side: 2 }), 0, .1, 0, S);
  // hot dog cart
  const ct = grp(14.2, 0, -4.8, S); ct.rotation.y = -1.25;
  mesh(box(1.9, .7, .9), '#e5334b', 0, .75, 0, ct); mesh(box(2, .06, 1), '#fff6e3', 0, 1.12, 0, ct); mesh(box(1.92, .14, .92), '#ffc93c', 0, .6, 0, ct);
  for (const s of [-1, 1]) { const w = mesh(tor(.33, .05), '#33363d', s * .6, .36, .5, ct); for (let i = 0; i < 3; i++) { const k = mesh(box(.03, .62, .03), '#33363d', s * .6, .36, .5, ct); k.rotation.z = i * 1.05; } }
  mesh(cyl(.03, .03, 1.6), '#fff6e3', .75, 1.9, 0, ct); const um = mesh(cyl(.02, 1.5, .55, 12), '#ffc93c', .1, 2.9, 0, ct); mesh(cyl(1.5, 1.5, .1, 12), '#e5334b', .1, 2.6, 0, ct);
  // bench, flower bed, trees, lamps with bunting
  const bn = grp(-15.9, 0, 3, S); bn.rotation.y = Math.PI / 2 - .2;
  for (let i = 0; i < 3; i++) { mesh(box(2.1, .05, .15), '#b56c3c', 0, .48, -.15 + i * .18, bn); mesh(box(2.1, .13, .05), '#b56c3c', 0, .66 + i * .17, -.3 - i * .03, bn); }
  for (const s of [-1, 1]) { mesh(box(.07, .48, .5), '#33464f', s * .9, .24, 0, bn); mesh(box(.07, .6, .07), '#33464f', s * .9, .8, -.36, bn); }
  const bed = (x, z, r) => { mesh(cyl(r, r, .34, 24), '#c8785a', x, .17, z, S); mesh(cyl(r - .12, r - .12, .36, 24), '#5b3d2b', x, .18, z, S); for (let i = 0; i < r * 24; i++) { const a = i * 2.4, q = Math.sqrt(i / (r * 24)) * (r - .2), X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q, h = rnd(.5, .72); mesh(cyl(.02, .02, .4, 5), '#4c8a3f', X, h - .2, Z, S, false); mesh(ball(.085, 8), ['#ff5a7a', '#ffd23e', '#ffffff', '#b06be0'][i % 4], X, h, Z, S); } };
  bed(12.9, 11.2, 1.15);
  const leaf = ['#5aa34a', '#6fb755', '#4b9148'], ico = new T.IcosahedronGeometry(1, 2);
  for (const a of [.5, 1.15, 2.35, 3.95, 4.55, 5.1, 5.75]) {
    const x = Math.sin(a) * 21.3, z = Math.cos(a) * 21.3, s = rnd(.9, 1.2);
    mesh(cyl(1, .9, .6, 20), '#c8785a', x, .3, z, S); mesh(cyl(.14, .24, 3), '#7d5138', x, 1.7, z, S);
    for (let i = 0; i < 6; i++) { const b = mesh(ico, leaf[i % 3], x + Math.sin(i * 1.26) * .95 * (i ? 1 : 0), 3.6 * s + (i ? rnd(-.3, .5) : 1), z + Math.cos(i * 1.26) * .95 * (i ? 1 : 0), S); b.scale.setScalar(rnd(.95, 1.3)); blockers.push(b); }
  }
  const poles = [.85, 1.75, 2.62, 3.66, 4.3, 5.4].map(a => [Math.sin(a) * 19.8, Math.cos(a) * 19.8]);
  for (const [x, z] of poles) { mesh(cyl(.06, .09, 5), '#24444c', x, 2.5, z, S); mesh(cyl(.17, .25, .2), '#24444c', x, .1, z, S); mesh(ball(.27), mat('#fff2c8', { emissive: '#8a7a4a' }), x, 5.2, z, S); }
  const fl = [], FC = ['#ff5a3c', '#ffc93c', '#1fa79a', '#fff6e3', '#ff8fa8'];
  poles.forEach((p, i) => { const q = poles[(i + 3) % 6]; if (i < 3) for (let k = 1; k < 56; k++) { const t = k / 56; fl.push([lerp(p[0], q[0], t), 5 + Math.pow(t * 2 - 1, 2) * 1.1 - .2 + i * .25, lerp(p[1], q[1], t), Math.atan2(q[0] - p[0], q[1] - p[1]) + Math.PI / 2]); } });
  poles.forEach((p, i) => p.top = i); // bunting strings share the lamp tops
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-.2, 0, 0, .2, 0, 0, 0, -.42, 0], 3)); tri.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); tri.setIndex([0, 2, 1]);
  const fi = new T.InstancedMesh(tri, mat('#ffffff', { side: 2, emissive: '#3a3028' }), fl.length), D = new T.Object3D(), C = new T.Color(); fi.castShadow = true; fi.frustumCulled = false;
  fl.forEach((f, i) => fi.setColorAt(i, C.set(FC[i % 5]))); S.add(fi);
  spin.push(t => { fl.forEach((f, i) => { D.position.set(f[0], f[1], f[2]); D.rotation.set(Math.sin(t * 3 + i * .7) * .35, f[3], 0, 'YXZ'); D.updateMatrix(); fi.setMatrixAt(i, D.matrix); }); fi.instanceMatrix.needsUpdate = true; });
  for (let i = 0; i < 3; i++) { const p = poles[i], q = poles[i + 3], pts = []; for (let k = 0; k <= 30; k++) { const t = k / 30; pts.push(V3(lerp(p[0], q[0], t), 5 + Math.pow(t * 2 - 1, 2) * 1.1 - .2 + i * .25, lerp(p[1], q[1], t))); } S.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#6b5a50' }))); }
  // drifting petals
  const N = 140, pm = new T.InstancedMesh(new T.CircleGeometry(.055, 6), mat('#ffb3c4', { side: 2, emissive: '#55303a' }), N), ps = [...Array(N)].map(() => [rnd(-20, 20), rnd(7), rnd(-20, 20), rnd(9)]); pm.frustumCulled = false; S.add(pm);
  spin.push(t => { ps.forEach((p, i) => { const y = ((p[1] - t * .45) % 7 + 7) % 7; D.position.set(p[0] + Math.sin(t * .7 + p[3]) * .8, y + .03, p[2] + Math.cos(t * .5 + p[3])); D.rotation.set(t * 1.4 + p[3], t + p[3] * 2, 0); D.updateMatrix(); pm.setMatrixAt(i, D.matrix); }); pm.instanceMatrix.needsUpdate = true; });
}
