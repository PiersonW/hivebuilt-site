// The rules of the fall, with no graphics, so tools/tune.mjs can play thousands of rounds.
// Screen units: the short side of the screen is 1. x goes right, y goes UP. Sizes in the world are in millimetres (r = radius).
export const TOP = 20000, FT_M = .3048, TIME = 92;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
// how big you look on screen for your real size: you grow, and the camera slowly backs away
export const look = (r) => .026 + .084 * cl(Math.log10(r) / 3.6) ** 1.2;
export const mmPerUnit = (r) => r / look(r);

export class Game {
  constructor(W, H) {
    this.W = W; this.H = H; this.r = 1; this.alt = TOP; this.t = 0; this.got = 0; this.big = 0; this.drops = []; this.ev = [];
    this.p = { x: W / 2, y: H * .55, vx: 0, vy: 0 }; this.show = 1; this.next = 0; this.nextBig = 5; this.nextLine = 3; this.chain = 0; this.chainT = 0; this.wind = 0; this.state = 'fall';
  }
  get prog() { return 1 - this.alt / TOP; }
  get R() { return look(this.show); }
  // kind 0 little, 1 middle, 2 big
  add(kind, x, y, vy) {
    const s = kind === 2 ? rnd(.046, .066) : kind ? rnd(.021, .033) : rnd(.0095, .016);
    // real rain: small drops fall slower than you, so they come up from below; big ones fall faster and drop past you from above
    if (vy === undefined) vy = kind === 2 ? -rnd(.3, .46) : kind ? rnd(.14, .3) : rnd(.24, .5);
    const d = { x: x ?? rnd(.03, this.W - .03), y: y ?? (vy > 0 ? -.05 : this.H + .09), vy, vx: 0, s, r: s * mmPerUnit(this.show), kind, ph: rnd(0, 6.28) };
    this.drops.push(d); return d;
  }
  // inp: {tx,ty} a place to go, or {ax,ay} a stick, each -1..1
  step(dt, inp) {
    this.t += dt; const { p, W, H } = this, pr = this.prog;
    if (this.state === 'fall') { this.alt -= TOP / TIME * (.75 + .52 * pr) * dt; if (this.alt <= 0) { this.alt = 0; this.state = 'drop'; } }
    let wx = 0, wy = 0; const max = 1.5;
    if (inp.tx !== undefined) { wx = (inp.tx - p.x) * 9; wy = (inp.ty - p.y) * 9; const m = Math.hypot(wx, wy); if (m > max) { wx *= max / m; wy *= max / m; } }
    else { const m = Math.max(1, Math.hypot(inp.ax || 0, inp.ay || 0)); wx = (inp.ax || 0) / m * 1.15; wy = (inp.ay || 0) / m * 1.15; }
    const k = 1 - Math.exp(-dt * 11); p.vx += (wx - p.vx) * k; if (this.state === 'fall') p.vy += (wy - p.vy) * k; else p.vy -= 5 * dt;
    // gusts lean the whole sky
    this.wind = .05 * Math.sin(this.t * .37) + .035 * Math.sin(this.t * .91 + 2);
    p.x += p.vx * dt; p.y += p.vy * dt; const R = this.R;
    p.x = cl(p.x, R, W - R); if (this.state === 'fall') p.y = cl(p.y, R + .02, H - R - .02);
    this.show += (this.r - this.show) * (1 - Math.exp(-dt * 7));
    // new drops, until the ground is close
    if (this.alt > 500) {
      const area = W * H / 2;
      if ((this.next -= dt * area) <= 0) { this.next = rnd(.12, .3); this.add(Math.random() < .2 ? 1 : 0); }
      if ((this.nextBig -= dt * area) <= 0) { this.nextBig = rnd(4, 7.5); this.add(2); }
      if ((this.nextLine -= dt * area) <= 0) { this.nextLine = rnd(4.5, 8); const x = rnd(.15, W - .15), n = 6 + Math.random() * 5 | 0, a = rnd(-.14, .14), w = rnd(.6, 1.1), v = rnd(.3, .42); for (let i = 0; i < n; i++) this.add(i === n - 1 ? 1 : 0, cl(x + a * Math.sin(i * w), .03, W - .03), -.05 - i * .055, v); }
    }
    if (this.chainT > 0 && (this.chainT -= dt) <= 0) this.chain = 0;
    const scale = mmPerUnit(this.show);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i], s = d.r / scale; d.now = s;
      d.x += (d.vx + this.wind) * dt; d.y += d.vy * dt; const dx = p.x - d.x, dy = p.y - d.y, dist = Math.hypot(dx, dy);
      if (dist < R + s * .8 + .004) {
        const before = this.r; this.r = Math.cbrt(this.r ** 3 + d.r ** 3); this.got++; if (d.kind === 2) this.big++; this.chain++; this.chainT = .9;
        this.ev.push({ t: 'catch', d, s, gain: this.r / before, chain: this.chain }); this.drops.splice(i, 1);
      } else if (d.y > H + .2 || d.y < -1.2 || d.x < -.2 || d.x > W + .2) this.drops.splice(i, 1);
      // drops very close get pulled in, the way real ones snap together
      else if (dist < R + s + .035) { const f = .5 * dt / dist; d.x += dx * f; d.y += dy * f; }
    }
  }
}

const NAMES = [[2.6, 'a grain of rice'], [4.5, 'a ladybug'], [8, 'a pea'], [14, 'a blueberry'], [20, 'a marble'], [30, 'a grape'], [43, 'a golf ball'], [58, 'an egg'], [73, 'a baseball'], [105, 'an orange'], [150, 'a grapefruit'], [215, 'a cantaloupe'], [250, 'a basketball'], [370, 'a watermelon'], [560, 'a beach ball'], [1100, 'a hula hoop'], [1600, 'a snowman'], [2400, 'a refrigerator'], [3300, 'a pickup truck'], [5000, 'an elephant'], [8000, 'a garage'], [13000, 'a house'], [22000, 'a castle tower'], [1e9, 'a small moon']];
export const sizeIndex = (r) => NAMES.findIndex(([m]) => r * 2 < m);
export const sizeName = (r) => NAMES[sizeIndex(r)][1];
export function sizeText(r) { const d = r * 2, inch = d / 25.4; const us = inch < 1 ? inch.toFixed(2) + ' in' : inch < 24 ? inch.toFixed(1) + ' in' : (inch / 12).toFixed(1) + ' ft'; const m = d < 100 ? d.toFixed(1) + ' mm' : d < 1000 ? (d / 10).toFixed(1) + ' cm' : (d / 1000).toFixed(2) + ' m'; return [us, m]; }
// how high the splash goes, in drop widths: bigger drops splash higher for their size too
export const splashK = (r) => 2.6 + 2.6 * cl(Math.log10(r) / 3.3);
export const splashText = (r) => sizeText(splashK(r) * r).join(' · ');
