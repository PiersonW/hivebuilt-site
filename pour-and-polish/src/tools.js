// the hand tools that follow your finger
import * as T from 'three';
import { M, box, cyl, lathe, tube } from './shop.js?v=214bb69';
const g = (...a) => { const o = new T.Group(); a.forEach(x => o.add(x)); o.visible = false; return o; };
export function makeTools(scene) {
  const t = {};
  { const s = lathe([[0, 0], [.75, .1], [.85, .4], [.85, 1.7], [.81, 1.7], [.8, .42], [.7, .16], [0, .06]], M.steel.clone(), 40); s.material.side = T.DoubleSide; const p = s.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (x > 0 && y > .5) p.setX(i, x * (1 - .75 * Math.min(1, (y - .5) / 1.1))); } s.geometry.computeVertexNormals(); const h = cyl(.15, 1.5, M.pine, 0, -.75, 0, .19); const i = new T.Group(); i.add(s, h); i.rotation.z = Math.PI / 2 + .5; t.scoop = g(i); }
  t.ram = g(cyl(.5, .85, M.pine, 0, .43, 0, .5, 40), cyl(.52, .12, M.dark, 0, .07, 0, .52, 40), cyl(.13, 2.6, M.pine, 0, 2.1, 0), (() => { const b = new T.Mesh(new T.SphereGeometry(.24, 20, 16), M.pine); b.position.y = 3.4; b.castShadow = true; return b; })());
  { const b = new T.SphereGeometry(.62, 32, 24), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = y > .25 ? 1 - (y - .25) * 1.9 + .06 * Math.sin(a * 11) : 1 + .02 * Math.sin(a * 7 + y * 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (y > .5) p.setY(i, y + .16); } b.computeVertexNormals(); const m = new T.Mesh(b, M.cotton); m.castShadow = true; const tie = new T.Mesh(new T.TorusGeometry(.2, .05, 10, 24), M.leather); tie.rotation.x = Math.PI / 2; tie.position.y = .56; t.bag = g(m, tie); }
  t.strike = g(box(.22, .5, 6.2, M.pine, 0, .25, 0, 4, .03));
  { const h = new T.Group(); h.add(cyl(.17, 4, M.pine, 0, -1.9, 0, .13), box(1.9, .62, .62, M.dark, 0, .15, 0, 4, .1)); h.position.set(.95, 1.9, 0); t.hammer = g(); const r = new T.Group(); r.add(cyl(.15, 4.4, M.pine, 2.2, 0, 0, .13), box(.7, 1.9, .7, M.dark, 0, 0, 0, 4, .12)); r.children[0].rotation.z = Math.PI / 2; t.hammer.add(r); t.hammer.arm = r; }
  { const bl = box(.035, .3, 5.4, M.steel, 0, 0, 0, 4, 0); t.saw = g(bl, tube([[0, 0, -2.7], [0, 1.5, -2.7], [0, 1.65, -2.4], [0, 1.65, 2.3], [0, 1.5, 2.7], [0, 0, 2.7]], .09, M.red, 80), cyl(.2, 1.5, M.pine, 0, .5, 3.1)); t.saw.children[2].rotation.x = -.35; }
  { const n = lathe([[0, 0], [.13, 0], [.2, .2], [.2, .9], [.3, 1.1], [.3, 1.9], [.2, 2], [0, 2]], M.brass, 32); n.rotation.x = Math.PI / 2; t.hose = g(n, tube([[0, 0, 1.9], [0, -.2, 3], [.6, -1.6, 4], [1.6, -4, 4.4]], .2, M.green)); }
  { const w = new T.Group(); for (let i = 0; i < 5; i++) { const d = cyl(.78 - (i % 2) * .03, .085, M.cotton, 0, 0, (i - 2) * .085, .78 - (i % 2) * .03, 60); d.rotation.x = Math.PI / 2; w.add(d); } const c = cyl(.2, .55, M.chrome); c.rotation.x = Math.PI / 2; w.add(c); const b = cyl(.36, 2.4, M.black, 0, 0, 1.75, .3); b.rotation.x = Math.PI / 2; const r = cyl(.38, .5, M.brass, 0, 0, .75, .3); r.rotation.x = Math.PI / 2; const i = new T.Group(); i.add(w, b, r); i.rotation.set(.62, .95, 0); i.scale.setScalar(.66); t.buff = g(i); t.buff.wheel = w; }
  for (const k in t) scene.add(t[k]); return t;
}
