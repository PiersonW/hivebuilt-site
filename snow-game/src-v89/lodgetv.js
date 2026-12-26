// The lodge hangout: a fire that moves, and two big TVs beside the fireplace looping the group's top 10
// highlights of the session, each with the name of whoever rode it.
//
//   const reel = new Reel();                       // the session's best tricks (yours and your friends')
//   reel.add(h, who)                               // h: a finished highlight from replay.js's Recorder
//   const tvs = new LodgeTVs(lodge, scene, renderer, terrain, reel, { makeGhost, low });
//   tvs.update(dt, on)                             // every frame; on = you're inside the lodge
//   const fire = new Fire(parent, { x, y, z, w, h }); fire.update(t)
import * as THREE from 'three';
import { Replayer, REC_HZ } from './replay.js';

const TOP = 10;

// ---------- the reel: top 10 of the session, best first ----------
export class Reel {
  constructor() { this.list = []; this.ver = 0; }
  // would this make the top 10?
  wants(points) { return this.list.length < TOP || points > this.list[this.list.length - 1].points; }
  add(h, who) {
    if (!h || !h.frames || h.n < 2 || !this.wants(h.points)) return false;
    if (this.list.some(x => x.frames === h.frames)) return false;
    this.list.push({ ...h, who: who || 'You' });
    this.list.sort((a, b) => b.points - a.points);
    this.list.length = Math.min(TOP, this.list.length);
    this.ver++;
    return true;
  }
}
// highlights over the network: rounded numbers in a plain array (about 15-20 KB for a 4-second trick)
export function packHighlight(h) {
  const f = h.frames, out = new Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.round(f[i] * 1000) / 1000;
  return { name: h.name, points: h.points, n: h.n, sport: h.sport, char: h.char, f: out };
}
export function unpackHighlight(m) {
  if (!m || !Array.isArray(m.f) || !m.n) return null;
  return { name: String(m.name || 'Trick').slice(0, 80), points: +m.points || 0, n: m.n | 0, sport: m.sport, char: m.char, frames: Float32Array.from(m.f) };
}

// ---------- the fire: tongues of flame on crossed cards, animated in the shader ----------
export class Fire {
  constructor(parent, { x = 0, y = 0, z = 0, w = 2.6, h = 1.9 } = {}) {
    this.u = { uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vUv;
          // noise rising up through the flame, stretched tall, wobbling side to side
          float n = noise(vec2(p.x * 6.0 + sin(uTime * 1.3 + p.y * 3.0) * 0.4, p.y * 3.0 - uTime * 2.6)) * 0.65
                  + noise(vec2(p.x * 13.0, p.y * 7.0 - uTime * 4.1)) * 0.35;
          // tongues: narrower toward the top, several across the width
          float tongues = 0.55 + 0.45 * sin(p.x * 18.0 + noise(vec2(p.x * 4.0, uTime)) * 4.0);
          float body = (1.0 - p.y) * (1.0 - pow(abs(p.x - 0.5) * 2.0, 2.0));
          float f = body * (0.6 + 0.6 * n) * mix(1.0, tongues, p.y) - p.y * 0.45;
          f = clamp(f * 1.7, 0.0, 1.0);
          if (f < 0.02) discard;
          vec3 col = mix(vec3(0.9, 0.15, 0.02), vec3(1.0, 0.62, 0.12), smoothstep(0.1, 0.55, f));
          col = mix(col, vec3(1.0, 0.95, 0.7), smoothstep(0.7, 1.0, f));
          gl_FragColor = vec4(col * 1.6, f);
        }`,
    });
    this.g = new THREE.Group(); this.g.position.set(x, y, z);
    // three cards, turned round the upright, so it looks full from any angle
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), mat); m.rotation.y = i * Math.PI / 3; m.renderOrder = 5; this.g.add(m); }
    // glowing embers under it
    const ember = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, w * 0.45), new THREE.MeshBasicMaterial({ color: 0xff5a12, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ember.rotation.x = -Math.PI / 2; ember.position.y = 0.04; this.ember = ember; this.g.add(ember);
    parent.add(this.g);
  }
  update(t) {
    this.u.uTime.value = t;
    this.ember.material.opacity = 0.65 + 0.2 * Math.sin(t * 3.1) * Math.sin(t * 1.7);
  }
}

// ---------- the TVs ----------
export class LodgeTVs {
  // spots: [{ x, y, z, ry }] in the lodge's space; makeGhost(): a Rider for the replays
  constructor(lodge, scene, renderer, terrain, reel, { spots, makeGhost, low = false }) {
    this.lodge = lodge; this.scene = scene; this.renderer = renderer; this.T = terrain; this.reel = reel; this.low = low;
    const RW = low ? 320 : 512, RH = Math.round(RW * 9 / 16), SW = 3.6, SH = SW * 9 / 16;
    this.fps = low ? 8 : 15;
    this.tvs = spots.map((s, k) => {
      // (half float: keeps the bright snow; the lodge's own exposure then tone-maps the picture on the screen)
      const rt = new THREE.WebGLRenderTarget(RW, RH, { depthBuffer: true, type: THREE.HalfFloatType });
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.rotation.y = s.ry; lodge.g.add(g);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.22, SH + 0.22, 0.12), new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.4, metalness: 0.3 }));
      frame.position.z = -0.07; g.add(frame);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: rt.texture }));
      g.add(screen);
      // the caption bar along the bottom: rank, who, the trick, the points
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 112;
      const cap = new THREE.CanvasTexture(cv); cap.colorSpace = THREE.SRGBColorSpace;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(SW, SW * 112 / 1024), new THREE.MeshBasicMaterial({ map: cap, transparent: true }));
      bar.position.set(0, -SH / 2 + SW * 56 / 1024, 0.01); g.add(bar);
      // the "no highlights yet" card
      const idle = document.createElement('canvas'); idle.width = 512; idle.height = 288;
      const it = new THREE.CanvasTexture(idle); it.colorSpace = THREE.SRGBColorSpace;
      const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 15000);
      const ghost = makeGhost(); ghost.root.visible = false;
      const player = new Replayer(ghost); ghost.root.visible = false;
      return { k, g, rt, screen, cap, cv, idle, it, cam, ghost, player, slot: -1, t: 0, acc: Math.random() / this.fps, shown: null };
    });
    this.seenVer = -1;
  }

  _caption(tv, h, rank) {
    const c = tv.cv.getContext('2d'), w = tv.cv.width, hh = tv.cv.height;
    c.clearRect(0, 0, w, hh);
    c.fillStyle = 'rgba(8,16,32,0.78)'; c.fillRect(0, 0, w, hh);
    c.fillStyle = '#ffd23a'; c.font = 'bold 46px Trebuchet MS, sans-serif'; c.textBaseline = 'middle';
    c.fillText(`#${rank}`, 22, hh / 2);
    c.fillStyle = '#ffffff'; c.font = 'bold 44px Trebuchet MS, sans-serif';
    const who = h.who.slice(0, 14); c.fillText(who, 110, hh / 2);
    const wx = 110 + c.measureText(who).width + 24;
    c.fillStyle = '#cfe3ff'; c.font = '34px Trebuchet MS, sans-serif';
    let name = h.name; while (name.length > 4 && c.measureText(name).width > w - wx - 230) name = name.slice(0, -2);
    if (name !== h.name) name = name.replace(/.$/, '…');
    c.fillText(name, wx, hh / 2);
    c.fillStyle = '#ffd23a'; c.font = 'bold 40px Trebuchet MS, sans-serif'; c.textAlign = 'right';
    c.fillText(h.points.toLocaleString(), w - 22, hh / 2); c.textAlign = 'left';
    tv.cap.needsUpdate = true;
  }
  _idle(tv) {
    const c = tv.idle.getContext('2d'), w = tv.idle.width, h = tv.idle.height;
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#173d6b'); g.addColorStop(1, '#0b1a30');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 34px Trebuchet MS, sans-serif'; c.fillText('🎬 Highlights', w / 2, h / 2 - 30);
    c.font = '22px Trebuchet MS, sans-serif'; c.fillStyle = '#cfe3ff';
    c.fillText(tv.k === 0 ? 'Land some tricks and your best' : 'Ride with friends and their best', w / 2, h / 2 + 16);
    c.fillText(tv.k === 0 ? 'ones play here, all session long' : 'tricks show up here too', w / 2, h / 2 + 46);
    tv.it.needsUpdate = true;
    tv.screen.material.map = tv.it; tv.screen.material.needsUpdate = true;
    tv.cap.image.getContext('2d').clearRect(0, 0, tv.cv.width, tv.cv.height); tv.cap.needsUpdate = true;
  }

  // TV k plays ranks k+1, k+3, k+5, ... in turn (two TVs: one plays the odd ranks, the other the even ones)
  _next(tv) {
    const L = this.reel.list, mine = L.map((h, i) => i).filter(i => i % this.tvs.length === tv.k % Math.max(1, Math.min(this.tvs.length, L.length)));
    if (!mine.length) { tv.slot = -1; tv.shown = null; tv.player.stop(); this._idle(tv); return; }
    const at = mine.indexOf(tv.slot), i = mine[(at + 1) % mine.length];
    tv.slot = i; tv.shown = L[i]; tv.t = 0;
    tv.player.start(tv.shown); tv.ghost.root.visible = false;
    tv.player.yaw += tv.k * 1.7;
    tv.screen.material.map = tv.rt.texture; tv.screen.material.needsUpdate = true;
    this._caption(tv, tv.shown, i + 1);
  }

  update(dt, on) {
    if (this.reel.ver !== this.seenVer) { this.seenVer = this.reel.ver; for (const tv of this.tvs) { tv.slot = -1; this._next(tv); } }
    if (!on) return;
    // one TV renders per frame, each at most `fps` times a second
    for (const tv of this.tvs) tv.acc += dt;
    const tv = this.tvs.reduce((a, b) => (b.acc > a.acc ? b : a));
    if (tv.acc < 1 / this.fps) return;
    const step = tv.acc; tv.acc = 0;
    if (!tv.shown) return;
    // play: once through (plus a short hold), then on to its next highlight
    tv.t += step;
    if (tv.t > tv.player.duration + 1.2) { this._next(tv); if (!tv.shown) return; }
    tv.player.t = Math.min(tv.t, tv.player.duration); tv.player._apply(tv.player.t, step);
    tv.player.updateCamera(tv.cam, step, { x: 0, y: 0 }, this.T);
    this._draw(tv);
  }

  _draw(tv) {
    const L = this.lodge, R = this.renderer, S = this.scene;
    // the replay happens out on the mountain: show the lodge from outside and hide the inside for the shot
    const inner = L.g.visible, outer = L.exterior ? L.exterior.visible : null;
    L.g.visible = false; if (L.exterior) L.exterior.visible = true;
    tv.ghost.root.visible = true;
    const prev = R.getRenderTarget();
    R.setRenderTarget(tv.rt); R.render(S, tv.cam); R.setRenderTarget(prev);
    tv.ghost.root.visible = false;
    L.g.visible = inner; if (L.exterior) L.exterior.visible = outer;
  }
}
export { REC_HZ };
