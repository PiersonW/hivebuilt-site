// Help: short block lessons that solve the problem on the screen, and say why it works.
import { FONT, INK, lerp } from './art.js?v=e11594b'; import { play } from './audio.js?v=e11594b';
const RED = '#f2653f', BLUE = '#2f9fd0', GOLD = '#ffc93c', LW = 640, LH = 280;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export class Lesson {
  constructor(cv, p) { this.cv = cv; this.c = cv.getContext('2d'); this.p = p; this.b = []; this.frames = []; this.t = 0; this.i = -1; this.steps = p.op === '+' ? this.add() : this.sub(); this.next(); }
  get last() { return this.i >= this.steps.length - 1; }
  next() { if (this.last) return; this.i++; const [text, go] = this.steps[this.i]; this.text = text; go?.(); }
  make(n, col, at, o = {}) { const out = []; for (let i = 0; i < n; i++) { const [x, y] = at(i); out.push({ x, y: y - 40, tx: x, ty: y, a: 0, ta: 1, col, size: o.size || 42, at: this.t + i * (o.gap ?? .09), label: '', ding: o.ding !== false ? i : -1 }); } this.b.push(...out); return out; }
  move(list, at, gap = .09, o = {}) { list.forEach((b, i) => { [b.tx, b.ty] = at(i); b.at = this.t + i * gap; b.ding = i; Object.assign(b, o); }); }
  away(list, gap = .13) { list.forEach((b, i) => { b.ty -= 90; b.ta = 0; b.at = this.t + i * gap; b.ding = i; }); }
  count(list, f = (i) => i + 1, gap = .2, wait = .5) { list.forEach((b, i) => { b.next = { at: this.t + wait + i * gap, v: f(i), n: i }; }); }
  grid(x, y, cols = 5, q = 48) { return (i) => [x + (i % cols) * q, y + Math.floor(i / cols) * q]; }
  frame(x, y) { this.frames.push([x, y]); return this.grid(x, y); }

  add() {
    const { a, b, total } = this.p;
    if (this.p.hole) { const f = this.frame(224, 110); let blue; return [
      [`Here is a frame with ten spots. ${s(a, 'spot')} ${a === 1 ? 'is' : 'are'} full.`, () => this.make(a, RED, f)],
      [`Fill the empty spots, and count them: ${b}.`, () => { blue = this.make(b, BLUE, (i) => f(a + i), { gap: .35 }); this.count(blue, (i) => i + 1, .35, .2); }],
      [`So ${a} + ${b} = 10. Why it works: ten is made of two parts. When you know one part, the other part is whatever fills the frame.`],
    ]; }
    if (total > 20) return this.tens();
    if (a === b) { const x = (LW - a * 48) / 2 + 24, top = (i) => [x + i * 48, 105], low = (i) => [x + i * 48, 165]; let r2; return [
      [`Here is a row of ${a}.`, () => this.make(a, RED, top)],
      [`Doubles means the same again, so here is another row of ${b}.`, () => { r2 = this.make(b, BLUE, low); }],
      [`Every red block has a partner, so count by twos: ${Array.from({ length: a }, (_, i) => (i + 1) * 2).join(', ')}.`, () => this.count(r2, (i) => (i + 1) * 2, .4, .2)],
      [`${a} + ${b} = ${total}. Why it works: both rows match, so every step adds a pair. Once you know a double, you never have to count it again.`],
    ]; }
    if (total > 10) { const hi = Math.max(a, b), lo = Math.min(a, b), need = 10 - hi, rest = lo - need, f1 = this.frame(80, 110), f2 = this.frame(366, 110); let blue; return [
      [`Start with the bigger number, ${hi}. It needs ${need} more to make ten.`, () => this.make(hi, RED, f1)],
      [`Here are the other ${lo}.`, () => { blue = this.make(lo, BLUE, f2); }],
      [`Move ${need} of them over. Now the first frame is a full ten.`, () => this.move(blue.slice(0, need), (i) => f1(hi + i), .3)],
      [`${rest} left over. Ten and ${rest} more is ${total}.`, () => this.move(blue.slice(need), f2, .1)],
      [`${a} + ${b} = ${total}. Why it works: moving blocks doesn’t change how many there are. It just makes a ten, and adding to ten is easy.`],
    ]; }
    let r, l; return [
      [`Here ${a === 1 ? 'is' : 'are'} ${a}.`, () => { r = this.make(a, RED, this.grid(60, 100)); }],
      [`Here ${b === 1 ? 'comes' : 'come'} ${b} more.`, () => { l = this.make(b, BLUE, this.grid(384, 100)); }],
      [`Put them together and count them all: ${total}.`, () => { const all = [...r, ...l]; this.move(all, this.grid(224, 100), .04); this.count(all, undefined, .3, .7); }],
      [`${a} + ${b} = ${total}. Why it works: adding means joining two groups. A quick way is to start at the bigger number, ${Math.max(a, b)}, and count up ${Math.min(a, b)} more.`],
    ];
  }

  stick(n, gap = 0) { return (i) => [36 + n * 30 + gap, 34 + i * 23.5]; }
  ones(x) { return (i) => [x + Math.floor(i / 5) * 28, 60 + (i % 5) * 28]; }
  sticks(n, col, from = 0, gap = 0) { return Array.from({ length: n }, (_, i) => this.make(10, col, this.stick(from + i, gap), { size: 22, gap: .02, ding: i === 0 })); }
  tens() {
    const { a, b, total } = this.p, A = Math.floor(a / 10), a1 = a % 10, B = Math.floor(b / 10), b1 = b % 10, one = a1 + b1, carry = one >= 10, T = A + B + (carry ? 1 : 0), left = total % 10; let ra, rb, sb; const say = (n, t, o) => (t ? `${n} is ${s(t, 'ten')} and ${s(o, 'one')}.` : `${n} is just ${s(o, 'one')}.`);
    return [
      [say(a, A, a1), () => { this.sticks(A, RED); ra = this.make(a1, RED, this.ones(400), { size: 22 }); }],
      [say(b, B, b1), () => { sb = this.sticks(B, BLUE, A, 18); rb = this.make(b1, BLUE, this.ones(490), { size: 22 }); }],
      [`Put the ones together first: ${a1} + ${b1} = ${one}.`, () => { this.move([...ra, ...rb], this.ones(420), .05); this.count([...ra, ...rb], undefined, .15, .6); }],
      ...(carry ? [[`${one} is enough to build a new ten. ${left ? `${s(left, 'one')} left.` : 'No ones left.'}`, () => { const all = [...ra, ...rb]; sb.forEach((q, i) => this.move(q, this.stick(A + i), 0)); this.move(all.slice(0, 10), this.stick(A + B, 10), .06, { col: GOLD, label: '' }); this.move(all.slice(10), this.ones(420), .05, { label: '' }); this.count(all.slice(10), undefined, .15, .6); }]] : []),
      [`Now count the tens: ${T}. ${s(T, 'ten')} and ${s(left, 'one')} is ${total}.`],
      [`${a} + ${b} = ${total}. Why it works: tens go with tens and ones go with ones.${carry ? ' Ten ones and one ten are the same amount, so you can swap them.' : ''}`],
    ];
  }

  sub() {
    const { a, b, total } = this.p, A = Math.floor(a / 10);
    if (a > 20) { const a1 = a % 10, B = Math.floor(b / 10), b1 = b % 10, brk = a1 < b1, have = a1 + (brk ? 10 : 0); let st, o; return [
      [`${a} is ${s(A, 'ten')} and ${s(a1, 'one')}. We take away ${b}.`, () => { st = this.sticks(A, RED); o = this.make(a1, RED, this.ones(420), { size: 22 }); }],
      ...(brk ? [[`We need to take ${s(b1, 'one')}, but there ${a1 === 1 ? 'is' : 'are'} only ${a1}. So break a ten into ten ones. Now there are ${have}.`, () => { const q = st.pop(); o = [...o, ...q]; this.move(q, (i) => this.ones(420)(a1 + i), .08, { col: GOLD }); this.count(o, undefined, .12, 1); }]] : []),
      [`Take away ${s(b1, 'one')}. ${s(have - b1, 'one')} left.`, () => { const gone = o.splice(have - b1); this.away(gone); }],
      [B ? `Take away ${s(B, 'ten')}. ${s(Math.floor(total / 10), 'ten')} left. That makes ${total}.` : `No tens to take away, so ${s(Math.floor(total / 10), 'ten')} and ${s(total % 10, 'one')} are left: ${total}.`, () => { for (let i = 0; i < B; i++) this.away(st.pop(), .02); }],
      [`${a} − ${b} = ${total}. ${brk ? 'Why it works: breaking a ten doesn’t change how much you have. Ten ones and one ten are the same amount.' : 'Why it works: ones come from ones and tens come from tens, so you can do each part by itself.'}`],
    ]; }
    if (a === b * 2) { const x = (LW - b * 48) / 2 + 24; let low; return [
      [`Here ${a === 1 ? 'is' : 'are'} ${a}, in two rows that match.`, () => { this.make(b, RED, (i) => [x + i * 48, 105]); low = this.make(b, BLUE, (i) => [x + i * 48, 165]); }],
      [`Take one whole row away. That’s ${b}.`, () => this.away(low)],
      [`The other row is left, and it’s the same size: ${total}.`, () => this.count(this.b.slice(0, b), undefined, .25, .2)],
      [`${a} − ${b} = ${total}. Why it works: ${b} + ${b} = ${a}, so taking one ${b} away always leaves the other ${b}.`],
    ]; }
    if (a > 10) { const one = a - 10, more = b - one, f1 = this.frame(80, 110), f2 = this.frame(366, 110); let ten, o; return [
      [`${a} is a full ten and ${one} more.`, () => { ten = this.make(10, RED, f1, { gap: .05 }); o = this.make(one, BLUE, f2); }],
      [`We take away ${b}. Take the ${one} extra first. Now we’re at ten.`, () => this.away(o)],
      [`${b} is ${one} and ${more}, so take ${more} more from the ten.`, () => this.away(ten.slice(10 - more), .25)],
      [`${total} left.`, () => this.count(ten.slice(0, 10 - more), undefined, .2, .1)],
      [`${a} − ${b} = ${total}. Why it works: taking ${b} in two small steps is the same as taking it all at once, and stopping at ten makes it easy. Check it: ${total} + ${b} = ${a}.`],
    ]; }
    const f = a === 10 ? this.frame(224, 110) : this.grid(224, 100); let all; return [
      [a === 10 ? 'Here is a full frame of ten.' : `Here are ${a}.`, () => { all = this.make(a, RED, f); }],
      [`Take ${b} away.`, () => this.away(all.slice(a - b), .28)],
      [`Count what’s left: ${total}.`, () => this.count(all.slice(0, total), undefined, .3, .1)],
      [`${a} − ${b} = ${total}. Why it works: subtracting means taking some away. You can always check it by adding back: ${total} + ${b} = ${a}.`],
    ];
  }

  step(dt) {
    this.t += dt; const k = 1 - Math.exp(-dt * 11);
    for (const b of this.b) { if (this.t >= b.at) { if (b.ding >= 0) { play('block', b.ding); b.ding = -1; } b.x = lerp(b.x, b.tx, k); b.y = lerp(b.y, b.ty, k); b.a = lerp(b.a, b.ta, k); } if (b.next && this.t >= b.next.at) { b.label = b.next.v; b.bump = 1; play('block', b.next.n); b.next = null; } b.bump = Math.max(0, (b.bump || 0) - dt * 4); }
    const { cv, c } = this, w = cv.clientWidth || LW, d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(w * LH / LW * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } c.setTransform(W / LW, 0, 0, W / LW, 0, 0); c.clearRect(0, 0, LW, LH);
    c.strokeStyle = 'rgba(23,50,74,.3)'; c.lineWidth = 3; for (const [x, y] of this.frames) for (let i = 0; i < 10; i++) c.strokeRect(x + (i % 5) * 48 - 24, y + Math.floor(i / 5) * 48 - 24, 48, 48);
    c.textAlign = 'center'; c.textBaseline = 'middle'; for (const b of this.b) { if (b.a < .02) continue; const q = b.size * (1 + (b.bump || 0) * .2); c.globalAlpha = b.a; c.fillStyle = b.col; c.beginPath(); c.roundRect(b.x - q / 2, b.y - q / 2, q, q, q * .2); c.fill(); c.fillStyle = 'rgba(255,255,255,.32)'; c.beginPath(); c.roundRect(b.x - q * .38, b.y - q * .38, q * .76, q * .2, q * .1); c.fill(); if (b.label !== '') { c.fillStyle = b.col === GOLD ? INK : '#fff'; c.font = `900 ${q * .56}px ${FONT}`; c.fillText(b.label, b.x, b.y + q * .06); } } c.globalAlpha = 1;
  }
}
