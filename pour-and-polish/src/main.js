import * as T from 'three';
import { baker } from './bake.js?v=214bb69';
import { Post } from './post.js?v=214bb69';
import { Sound } from './audio.js?v=214bb69';
import { Game } from './game.js?v=214bb69';
import { cl } from './util.js?v=214bb69';
const $ = s => document.querySelector(s), cv = $('#gl'), small = Math.min(screen.width, screen.height) < 820 && navigator.maxTouchPoints > 0, xbox = /Xbox/.test(navigator.userAgent);
let G, R, post, q = 1;
function size() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, small || xbox ? 1.5 : 2) * q; R.setPixelRatio(pr); R.setSize(w, h, false); const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); post.size(W, H, q < .7 ? 0 : small ? 2 : 4); G.cam.aspect = w / h; lift(); }
let fh = 0, foot = 0, fn = 0; function lift() { const w = innerWidth, h = innerHeight; if (fn++ % 12 === 0) fh = G.name === 'home' ? 0 : Math.min(.4, Math.max(0, $('footer').offsetHeight - 70) / h); foot += (fh - foot) * .06; G.foot = foot; G.cam.setViewOffset(w, h, 0, h * (.02 + foot * .5), w, h); G.cam.updateProjectionMatrix(); }
function boot() {
  R = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NoToneMapping; const snd = new Sound(); post = new Post(R); G = new Game(R, baker(R), snd, small || xbox); size(); addEventListener('resize', size);
  let held = null; cv.addEventListener('pointerdown', e => { if (held !== null || e.button) return; held = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch { /* test clicks */ } G.ptr(e, 'down'); }); cv.addEventListener('pointermove', e => { if (held === null || held === e.pointerId) G.ptr(e, 'move'); }); for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => { if (e.pointerId === held) { held = null; G.ptr(e, 'up'); } }); cv.addEventListener('contextmenu', e => e.preventDefault());
  $('#go').onclick = () => { snd.start(); snd.tick(); G.start(); }; $('#count').onclick = () => { snd.start(); snd.tick(); G.page = 0; G.shelf(); }; $('#chip').onclick = () => { snd.tick(); G.peek(); }; $('#peek button').onclick = () => { snd.tick(); G.unpeek(); };
  let sure = 0; $('#quit').onclick = () => { if (['shelf', 'look', 'metal'].includes(G.name) || Date.now() - sure < 3000) { sure = 0; $('#quit').textContent = 'Leave'; G.unpeek(); snd.quiet(); G.lit = false; snd.set('kiln', 0); G.home(); } else { sure = Date.now(); $('#quit').textContent = 'Lose this casting?'; setTimeout(() => { $('#quit').textContent = 'Leave'; }, 3000); } };
  $('#snd').onclick = () => { snd.start(); snd.mute(!snd.muted); $('#snd').textContent = snd.muted ? 'Sound off' : 'Sound on'; }; document.addEventListener('visibilitychange', () => { if (snd.on) document.hidden ? snd.c.suspend() : snd.c.resume(); });
  let last = 0, slow = 0, n = 0, sum = 0; const draw = () => { post.focus = G.focus; post.render(G.scene, G.cam, G.frameT || 0); }; const loop = t => { requestAnimationFrame(loop); if (window.HOLD) return; const raw = (t - last) / 1000; last = t; const dt = cl(raw, .001, .05); G.frameT = t / 1000; lift(); G.update(dt); draw();
    // slow device: draw fewer pixels
    if (raw < .5 && document.visibilityState === 'visible') { sum += raw; if (++n === 50) { slow = sum / n > .03 ? slow + 1 : 0; n = sum = 0; if (slow > 1 && q > .5) { slow = 0; q *= .8; if (q < .7) post.ao = false; size(); } } } }; requestAnimationFrame(loop);
  $('#load').hidden = true; window.G = G; window.DRAW = draw; window.POST = post; window.SIZE = size; window.LIFT = lift;
}
requestAnimationFrame(() => setTimeout(() => { try { boot(); } catch (e) { console.error(e); $('#load').textContent = 'This game needs a newer browser with 3D graphics turned on.'; } }, 30));
