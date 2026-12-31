// Help: short block lessons that solve the problem on the screen, and say why it works.
import { FONT, INK, lerp, label } from './art.js?v=391dcbb'; import { play } from './audio.js?v=391dcbb';
const RED = '#f2653f', BLUE = '#2f9fd0', GOLD = '#ffc93c', LW = 640, LH = 280;
const GREEN = '#3fa35f', PALE = '#dfe8ee', f = (n, d) => `${n}/${d}`, gcd = (a, b) => (b ? gcd(b, a % b) : a), up = (t) => t[0].toUpperCase() + t.slice(1);
const PARTS = { 2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 11: 'eleventh', 12: 'twelfth', 15: 'fifteenth', 16: 'sixteenth', 18: 'eighteenth', 20: 'twentieth' };
const many = (d) => (d === 2 ? 'halves' : `${PARTS[d]}s`);
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export class Lesson {
  constructor(cv, p) { this.cv = cv; this.c = cv.getContext('2d'); this.p = p; this.b = []; this.frames = []; this.bars = []; this.notes = []; this.t = 0; this.i = -1; this.steps = this[p.kind](); this.next(); }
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
    if (total > 10 && Math.max(a, b) >= 10) { const hi = Math.max(a, b), lo = Math.min(a, b), one = hi - 10, f1 = this.frame(80, 110), f2 = this.frame(366, 110); let blue; return [
      [one ? `${hi} is a full ten and ${one} more.` : 'Here is a full ten.', () => { this.make(10, RED, f1, { gap: .05 }); this.make(one, RED, f2); }],
      [`Here ${lo === 1 ? 'comes' : 'come'} ${lo} more. The ten is already full, so ${lo === 1 ? 'it goes' : 'they go'} next to it.`, () => { blue = this.make(lo, BLUE, (i) => f2(one + i)); }],
      [`Count on from ${hi}: ${Array.from({ length: lo }, (_, i) => hi + 1 + i).join(', ')}.`, () => this.count(blue, (i) => hi + 1 + i, .3, .2)],
      [`${a} + ${b} = ${total}. Why it works: ${one ? `the ten never changes, so you only add ${one} + ${lo} = ${one + lo}. Ten and ${one + lo} more is ${total}.` : `ten and ${lo} more is always ${total}. That’s what the 1 in ${total} means: one ten.`}`],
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
      [one ? `Put the ones together first: ${a1} + ${b1} = ${one}.` : 'There are no ones to add, so just look at the tens.', () => { this.move([...ra, ...rb], this.ones(420), .05); this.count([...ra, ...rb], undefined, .15, .6); }],
      ...(carry ? [[`${one} is enough to build a new ten. ${left ? `${s(left, 'one')} left.` : 'No ones left.'}`, () => { const all = [...ra, ...rb]; sb.forEach((q, i) => this.move(q, this.stick(A + i), 0)); this.move(all.slice(0, 10), this.stick(A + B, 10), .06, { col: GOLD, label: '' }); this.move(all.slice(10), this.ones(420), .05, { label: '' }); this.count(all.slice(10), undefined, .15, .6); }]] : []),
      [`Now count the tens: ${T}. ${s(T, 'ten')} and ${s(left, 'one')} is ${total}.`],
      [`${a} + ${b} = ${total}. Why it works: tens go with tens and ones go with ones.${carry ? ' Ten ones and one ten are the same amount, so you can swap them.' : ''}`],
    ];
  }

  sub() {
    const { a, b, total } = this.p, A = Math.floor(a / 10);
    if (a > 20 || (a === 20 && b !== 10)) { const a1 = a % 10, B = Math.floor(b / 10), b1 = b % 10, brk = a1 < b1, have = a1 + (brk ? 10 : 0); let st, o; return [
      [`${a} is ${s(A, 'ten')} and ${s(a1, 'one')}. We take away ${b}.`, () => { st = this.sticks(A, RED); o = this.make(a1, RED, this.ones(420), { size: 22 }); }],
      ...(brk ? [[`We need to take ${s(b1, 'one')}, but there ${a1 ? `${a1 === 1 ? 'is' : 'are'} only ${a1}` : 'are none'}. So break a ten into ten ones. Now there are ${have}.`, () => { const q = st.pop(); o = [...o, ...q]; this.move(q, (i) => this.ones(420)(a1 + i), .08, { col: GOLD }); this.count(o, undefined, .12, 1); }]] : []),
      [b1 ? `Take away ${s(b1, 'one')}. ${have - b1 ? `${s(have - b1, 'one')} left` : 'No ones left'}.` : `There are no ones to take away${a1 ? `, so the ${s(a1, 'one')} ${a1 === 1 ? 'stays' : 'stay'}` : ''}.`, () => { const gone = o.splice(have - b1); this.away(gone); }],
      [B ? `Take away ${s(B, 'ten')}. ${total >= 10 ? `${s(Math.floor(total / 10), 'ten')} left. That makes` : 'No tens left, so the answer is'} ${total}.` : `No tens to take away, so ${s(Math.floor(total / 10), 'ten')} and ${s(total % 10, 'one')} are left: ${total}.`, () => { for (let i = 0; i < B; i++) this.away(st.pop(), .02); }],
      [`${a} − ${b} = ${total}. ${brk ? 'Why it works: breaking a ten doesn’t change how much you have. Ten ones and one ten are the same amount.' : 'Why it works: ones come from ones and tens come from tens, so you can do each part by itself.'}`],
    ]; }
    if (a === b * 2) { const x = (LW - b * 48) / 2 + 24; let low; return [
      [`Here ${a === 1 ? 'is' : 'are'} ${a}, in two rows that match.`, () => { this.make(b, RED, (i) => [x + i * 48, 105]); low = this.make(b, BLUE, (i) => [x + i * 48, 165]); }],
      [`Take one whole row away. That’s ${b}.`, () => this.away(low)],
      [`The other row is left, and it’s the same size: ${total}.`, () => this.count(this.b.slice(0, b), undefined, .25, .2)],
      [`${a} − ${b} = ${total}. Why it works: ${b} + ${b} = ${a}, so taking one ${b} away always leaves the other ${b}.`],
    ]; }
    if (a > 10 && (b === 10 || b <= a - 10)) { const one = a - 10, whole = b === 10, f1 = this.frame(80, 110), f2 = this.frame(366, 110), left = one - b; let ten, o; return [
      [`${a} is a full ten and ${one} more.`, () => { ten = this.make(10, RED, f1, { gap: .05 }); o = this.make(one, BLUE, f2); }],
      whole ? ['We take away 10. That’s the whole ten.', () => this.away(ten, .06)] : [`We take away ${b}. There ${one === 1 ? 'is' : 'are'} ${one} extra, so take ${b === one ? (b === 1 ? 'it' : 'all of them') : `${b} from there`}.`, () => this.away(o.slice(left), .25)],
      [whole ? `The ${one} extra ${one === 1 ? 'is' : 'are'} left: ${total}.` : left ? `The ten is still full, and ${left} more ${left === 1 ? 'is' : 'are'} left. That’s ${total}.` : 'The full ten is left: 10.', () => { if (left && !whole) this.count(o.slice(0, left), (i) => 11 + i, .3, .1); else if (whole) this.count(o, undefined, .3, .1); }],
      [`${a} − ${b} = ${total}. Why it works: ${whole ? `${a} is made of 10 and ${one}. Take the 10 away, and ${one} is what’s left.` : `you only take from the ${one} extra, so the ten never changes.${left ? ` ${one} − ${b} = ${left}, so ${a} − ${b} = ${total}.` : ''}`}`],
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

  /* ---------- times tables and division: rows of blocks ---------- */
  rows(r, n) { const q = Math.min(38, 256 / r, 470 / n); return { q, at: (row, i) => [(LW - n * q) / 2 + q * (i + .5) - 20, (LH - r * q) / 2 + q * (row + .5)] }; }
  row(g, row, n, col, o = {}) { return this.make(n, col, (i) => g.at(row, i), { size: g.q * .86, gap: .012, ding: false, ...o }); }
  tally(g, row, n, v, at = 0) { const [x, y] = g.at(row, n - 1); this.note(v, x + g.q / 2 + 12, y, { size: Math.min(24, g.q * .84), align: 'left', at }); }
  mul() {
    const { a, b, total } = this.p, g = this.rows(a, b), put = (from, to, col) => { for (let r = from; r < to; r++) { this.row(g, r, b, col).forEach((q) => { q.at += (r - from) * .22; }); this.tally(g, r, b, (r + 1) * b, (r - from) * .22 + .15); } };
    const why = b === 1 || a === 1 ? 'Why it works: one group of a number, or a number of ones, is just that number.' : `Why it works: times means equal groups. ${a} rows of ${b} and ${b} rows of ${a} have the same blocks, so ${b} × ${a} is ${total} too.`;
    if (a <= 5) return [
      [`${a} × ${b} means ${s(a, 'row')} of ${b}.`, () => put(0, a, RED)],
      [a === 1 ? `Just one row, so it’s ${total}.` : `Count by ${b}s, one row at a time: ${Array.from({ length: a }, (_, i) => (i + 1) * b).join(', ')}.`],
      [`${a} × ${b} = ${total}. ${why}`]];
    if (a === 9) { let last; return [
      [`9 × ${b} is hard to count. 10 × ${b} is easy: it’s ${10 * b}.`, () => { const h = this.rows(10, b); g.at = h.at; g.q = h.q; put(0, 9, RED); last = this.row(h, 9, b, GOLD); last.forEach((q) => { q.at += 2; }); this.tally(h, 9, b, 10 * b, 2.1); }],
      [`9 rows is one row less than 10 rows, so take one row of ${b} away.`, () => { this.away(last, .03); this.notes.at(-1).off = this.t; }],
      [`${10 * b} − ${b} = ${total}.`],
      [`9 × ${b} = ${total}. ${why}`]]; }
    const cut = a > 10 ? 10 : 5, rest = a - cut;
    return [
      [`Break it into easy parts. First, ${cut} rows of ${b}: ${cut} × ${b} = ${cut * b}.`, () => put(0, cut, RED)],
      ...(rest ? [[`Now ${s(rest, 'more row')} of ${b}: ${rest} × ${b} = ${rest * b}.`, () => put(cut, a, BLUE)], [`Put the two parts together: ${cut * b} + ${rest * b} = ${total}.`]] : [[`${cut === 10 ? 'Ten' : 'Five'} rows of ${b}. Count by ${b}s to check: the last row lands on ${total}.`]]),
      [`${a} × ${b} = ${total}. ${why}`]];
  }
  div() {
    const { a, b, total } = this.p, g = this.rows(total, b);
    return [
      [`${a} ÷ ${b} asks: how many groups of ${b} fit in ${a}?`, () => this.row(g, 0, b, RED).forEach((q, i) => { q.at = this.t + i * .06; })],
      [`Keep making rows of ${b} until you reach ${a}. ${total === 1 ? 'One row is enough.' : `That takes ${total} rows.`}`, () => { this.tally(g, 0, b, b); for (let r = 1; r < total; r++) { this.row(g, r, b, r % 2 ? BLUE : RED).forEach((q) => { q.at += r * .25; }); this.tally(g, r, b, (r + 1) * b, r * .25 + .15); } }],
      [`Think of the times table backwards: what times ${b} makes ${a}? ${total} × ${b} = ${a}.`],
      [`${a} ÷ ${b} = ${total}. Why it works: dividing undoes multiplying. If you know ${total} × ${b}, you already know this one.`]];
  }

  /* ---------- fractions: bars ---------- */
  note(v, x, y, o = {}) { this.notes.push({ v: String(v), x, y, size: 24, align: 'center', a: 0, col: INK, ...o, at: this.t + (o.at || 0) }); }
  bar(y, n, d, col, o = {}) { const b = { x: 70, y, w: 420, h: 46, n, d, col, from: 0, a: 0, k: 0, at: this.t, ...o }; this.bars.push(b); if (o.label !== false) this.note(o.label || f(n, d), b.x + b.w + 48, y + b.h / 2, { size: 30, at: .3 }); return b; }
  fname() { const { n, d } = this.p; return [
    [`Count all the parts: ${d}. The parts are the same size, so each one is called a ${PARTS[d]}.`, () => { this.q = this.bar(110, 0, d, RED, { label: false, count: true }); }],
    [`Now count the colored parts: ${n}.`, () => { this.q.n = n; this.q.k = 0; }],
    [`The colored part is ${f(n, d)}. Why it works: the bottom number says how many equal parts make the whole. The top number says how many you have.`, () => this.note(f(n, d), 565, 133, { size: 34 })]]; }
  fbig() { const { set, ans } = this.p, same = new Set(set.map((x) => x.split('/')[1])).size === 1; return [
    ['Here is every fraction, on bars that are the same length.', () => set.forEach((x, i) => { const [n, d] = x.split('/').map(Number); this.bar(18 + i * 64, n, d, x === ans ? RED : BLUE); })],
    [same ? 'All the parts are the same size here. So the one with the most parts is the biggest.' : 'Each one has just one part. Look at how wide that part is.'],
    [`${ans} is the biggest. Why it works: ${same ? 'when the bottoms match, the biggest top wins.' : 'cutting something into more parts makes every part smaller. So a small bottom number means a big part.'}`]]; }
  fsame() { const { n, d, k } = this.p; return [
    [`Here is ${f(n, d)}.`, () => this.bar(60, n, d, RED)],
    [`Cut every part into ${k}. Now there are ${d * k} parts, and ${n * k} of them are colored.`, () => this.bar(150, n * k, d * k, BLUE)],
    [`The colored length did not change, so ${f(n, d)} = ${f(n * k, d * k)}.`],
    [`${f(n, d)} = ${f(n * k, d * k)}. Why it works: if the bottom gets ${k} times bigger, the top does too. It’s the same amount in smaller pieces.`]]; }
  flow() { const { n, d, k } = this.p; return [
    [`Here is ${f(n * k, d * k)}.`, () => this.bar(60, n * k, d * k, BLUE)],
    [`Find a number that goes into both ${n * k} and ${d * k}. ${k} works: ${n * k} ÷ ${k} = ${n}, and ${d * k} ÷ ${k} = ${d}.`, () => this.bar(150, n, d, RED)],
    [`${f(n * k, d * k)} = ${f(n, d)}. Why it works: we glued every ${k} small parts into one bigger part. The colored length is the same.`]]; }
  fwhole() { const { w, r, d } = this.p, t = w * d + r; return [
    [`${f(t, d)} means ${t} parts, and each part is a ${PARTS[d]}.`, () => { for (let i = 0; i <= w; i++) this.bar(16 + i * 64, i < w ? d : r, d, i < w ? RED : BLUE, { label: i < w ? '1 whole' : f(r, d) }); }],
    [`${d} parts fill one whole bar. ${t} parts fill ${s(w, 'bar')}, with ${s(r, 'part')} left over.`],
    [`${f(t, d)} = ${w} ${f(r, d)}. Why it works: ${t} ÷ ${d} is ${w}, with ${r} left. The left over parts are still ${many(d)}.`]]; }
  fof() { const { n, d, w } = this.p, one = w / d, x = one * n, g = this.rows(d, one); let rows; return [
    [`We want ${f(n, d)} of ${w}. Here are all ${w}, shared into ${d} equal rows.`, () => { rows = Array.from({ length: d }, (_, r) => { const q = this.row(g, r, one, BLUE); q.forEach((z) => { z.at += r * .2; }); return q; }); }],
    [`${w} ÷ ${d} = ${one}, so one row, or 1/${d}, is ${one}.`, () => rows[0].forEach((q) => { q.col = GOLD; })],
    ...(n > 1 ? [[`We need ${n} of those rows: ${n} × ${one} = ${x}.`, () => rows.slice(0, n).flat().forEach((q) => { q.col = GOLD; })]] : []),
    [`${f(n, d)} of ${w} = ${x}. Why it works: divide by the bottom to find one part${n > 1 ? ', then times by the top to get all the parts you need' : ''}.`]]; }
  // Adding and taking away: get matching parts first, then count parts
  match(why) { const { x: [a, b], y: [c, d] } = this.p, m = b * d / gcd(b, d); return { a, b, c, d, m, A: a * m / b, C: c * m / d, diff: b !== d, steps: b === d ? [] : [[`The parts are different sizes, so we can’t ${why} yet. Cut both into ${many(m)}.`, () => { this.bars = []; this.notes = []; this.bar(20, a * m / b, m, RED); this.bar(84, c * m / d, m, BLUE); }]] }; }
  fadd() { const q = this.match('count them together'), { a, b, c, d, m, A, C } = q; return [
    [`Here is ${f(a, b)}, and here is ${f(c, d)}.`, () => { this.bar(20, a, b, RED); this.bar(84, c, d, BLUE); }], ...q.steps,
    [`Now put the parts in one bar: ${A} + ${C} = ${A + C}.`, () => { this.bar(190, A, m, RED, { label: false }); this.bar(190, C, m, BLUE, { from: A, over: true, label: f(A + C, m), at: this.t + .6 }); }],
    [`${f(a, b)} + ${f(c, d)} = ${f(A + C, m)}. Why it works: the bottom is the size of the parts, and that doesn’t change when you put them together. Only add the tops.`]]; }
  fsub() { const q = this.match('take one from the other'), { a, b, c, d, m, A, C } = q; return [
    [`Start with ${f(a, b)}. We take away ${f(c, d)}.`, () => { this.bar(20, a, b, RED); this.bar(84, c, d, BLUE); }], ...q.steps,
    [`Take ${s(C, 'part')} away from ${A}: ${A} − ${C} = ${A - C}.`, () => { this.bar(190, A, m, PALE, { label: false }); this.bar(190, A - C, m, RED, { over: true, label: f(A - C, m), at: this.t + .6 }); }],
    [`${f(a, b)} − ${f(c, d)} = ${f(A - C, m)}. Why it works: the bottom is the size of the parts, and that stays the same. Only take away from the top.`]]; }
  fmul() { const { x: [a, b], y: [c, d] } = this.p, W = 420, H = 190, X = 110, Y = 40; return [
    [`${f(a, b)} × ${f(c, d)} means ${f(a, b)} of ${f(c, d)}. Here is ${f(c, d)} of a square.`, () => { this.bars.push({ x: X, y: Y, w: W, h: H, n: c, d, col: BLUE, from: 0, a: 0, k: 0, at: this.t }); }],
    [`Now cut it the other way into ${b} rows, and take ${a} of them.`, () => { this.bars.push({ x: X, y: Y, w: W * c / d, h: H * a / b, n: c, d: c, rows: a, col: GOLD, from: 0, a: 0, k: 0, at: this.t, over: true }, { x: X, y: Y, w: W, h: H, n: 0, d, rows: b, col: GOLD, from: 0, a: 0, k: 1, at: this.t, over: true }); }],
    [`The gold part is ${a * c} of ${b * d} small pieces.`],
    [`${f(a, b)} × ${f(c, d)} = ${f(a * c, b * d)}. Why it works: tops times tops counts the gold pieces, and bottoms times bottoms counts all the pieces.`]]; }

  /* ---------- percentages ---------- */
  hundred(k, split) { const q = 24, x = 200, y = 20; for (let i = 0; i < 100; i++) this.b.push({ x: x + Math.floor(i / 10) * q + q / 2, y: y + (i % 10) * q + q / 2, tx: x + Math.floor(i / 10) * q + q / 2, ty: y + (i % 10) * q + q / 2, a: 0, ta: 1, col: i < k ? RED : PALE, size: q * .88, at: this.t + i * .008, label: '', ding: -1 }); if (split) this.note(split, 540, 140, { size: 34, at: .8 }); }
  pgrid() { const { k } = this.p, t = Math.floor(k / 10), o = k % 10; return [
    ['Percent means “out of 100.” This square has 100 small blocks.', () => this.hundred(k)],
    [`Every full column is 10. ${t ? `There ${t === 1 ? 'is' : 'are'} ${s(t, 'full column')}` : 'There are no full columns'}${o ? `, and ${o} more` : ''}.`],
    [`${k} out of 100 is ${k}%. Why it works: “per cent” is an old way to say “for every hundred.”`, () => this.note(`${k}%`, 540, 140, { size: 38 })]]; }
  pfrom() { const { n, d, k } = this.p; return [
    [`Here is ${f(n, d)}. The whole bar is 100%.`, () => this.bar(70, n, d, RED)],
    [`Share 100 into ${d} equal parts: 100 ÷ ${d} = ${100 / d}. So each part is ${100 / d}%.`, () => { for (let i = 0; i < d; i++) this.note(`${100 / d}`, 70 + 420 / d * (i + .5), 140, { size: Math.min(24, 330 / d), at: i * .12 }); }],
    ...(n > 1 ? [[`${n} parts are colored: ${n} × ${100 / d} = ${k}.`]] : []),
    [`${f(n, d)} = ${k}%. Why it works: a percent is a fraction with 100 on the bottom, so ${f(n, d)} is the same as ${f(k, 100)}.`]]; }
  pto() { const { n, d, k } = this.p, g = 100 / d; return [
    [`${k}% means ${k} out of 100.`, () => this.hundred(k, f(k, 100))],
    [`Make the numbers smaller. ${g} goes into both: ${k} ÷ ${g} = ${n}, and 100 ÷ ${g} = ${d}.`, () => { this.b = []; this.notes = []; this.bar(110, n, d, RED); }],
    [`${k}% = ${f(n, d)}. Why it works: it’s the same amount. ${f(n, d)} just says it with bigger parts.`]]; }
  pdot() { const { k, ans } = this.p; return [
    [`${k}% means ${k} out of 100.`, () => this.hundred(k)],
    [`A decimal counts the same way. The first spot after the dot is tenths, and the second is hundredths. ${k} hundredths is 0.${String(k).padStart(2, '0')}.`, () => this.note(`0.${String(k).padStart(2, '0')}`, 540, 140, { size: 36 })],
    ...(k % 10 ? [] : [[`The last zero doesn’t change anything, so we can write ${ans}.`]]),
    [`${k}% = ${ans}. Why it works: both ways say “out of 100.” To go from percent to decimal, move the dot two spots left.`]]; }
  // One bar that is the whole amount, cut into parts that are each worth the same
  chunk(k, w) { const d = k === 50 ? 2 : k % 25 === 0 ? 4 : k % 10 === 0 ? 10 : 20; return { d, n: k * d / 100, one: w / d, each: 100 / d }; }
  strip(k, w, y = 80) { const { d, n, one, each } = this.chunk(k, w); return [
    [`The whole bar is ${w}. That’s 100%.`, () => { this.q = this.bar(y, 0, d, RED, { label: String(w) }); }],
    [`Cut it into ${d} equal parts. Each part is ${each}%, and ${w} ÷ ${d} = ${one}.`, () => { for (let i = 0; i < d; i++) if (d < 20 || i % 2 === 0) this.note(one, 70 + 420 / d * (i + .5), y + 66, { size: d > 9 ? 17 : 24, at: i * .06 }); }],
    [n === 1 ? `${k}% is one part, so it’s ${one}.` : `${k}% is ${n} parts: ${n} × ${one} = ${n * one}.`, () => { this.q.n = n; this.q.k = 0; }]]; }
  pof() { const { k, w, ans } = this.p; return [...this.strip(k, w),
    [`${k}% of ${w} = ${ans}. Why it works: ${{ 50: '50 is half of 100, so 50% is always half.', 25: '25 is a fourth of 100, so 25% is always a fourth.', 75: '75% is three fourths. Find one fourth, then take three of them.', 10: '10 is a tenth of 100, so 10% is the number divided by ten.', 5: '5% is half of 10%. Find 10% first, then cut it in half.', 15: '15% is 10% and 5% put together.' }[k] || `once you know 10% is ${w / 10}, you can count by 10% to get any of the others.`}`]]; }
  psale() { const { k, w, off, x } = this.p; return [...this.strip(k, w),
    [`That part comes off the price: $${w} − $${off} = $${x}.`, () => { this.q.col = PALE; this.bar(this.q.y, this.q.d, this.q.d, GREEN, { from: this.q.n, over: true, n: this.q.d - this.q.n, label: false }); }],
    [`$${w} at ${k}% off = $${x}. Why it works: ${k}% goes away, so you still pay ${100 - k}% of the price.`]]; }

  step(dt) {
    this.t += dt; const k = 1 - Math.exp(-dt * 11);
    for (const b of this.b) { if (this.t >= b.at) { if (b.ding >= 0) { play('block', b.ding); b.ding = -1; } b.x = lerp(b.x, b.tx, k); b.y = lerp(b.y, b.ty, k); b.a = lerp(b.a, b.ta, k); } if (b.next && this.t >= b.next.at) { b.label = b.next.v; b.bump = 1; play('block', b.next.n); b.next = null; } b.bump = Math.max(0, (b.bump || 0) - dt * 4); }
    const { cv, c } = this, w = cv.clientWidth || LW, d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(w * LH / LW * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } c.setTransform(W / LW, 0, 0, W / LW, 0, 0); c.clearRect(0, 0, LW, LH);
    c.strokeStyle = 'rgba(23,50,74,.3)'; c.lineWidth = 3; for (const [x, y] of this.frames) for (let i = 0; i < 10; i++) c.strokeRect(x + (i % 5) * 48 - 24, y + Math.floor(i / 5) * 48 - 24, 48, 48);
    for (const b of this.bars) { if (this.t < b.at) continue; b.a = lerp(b.a, 1, k); b.k = lerp(b.k, 1, k * .5); const q = b.w / b.d, rows = b.rows || 1; c.globalAlpha = b.a; if (!b.over) { c.fillStyle = '#fff'; c.fillRect(b.x, b.y, b.w, b.h); } c.fillStyle = b.col; c.fillRect(b.x + b.from * q, b.y, b.n * q * b.k, b.h); c.strokeStyle = 'rgba(23,50,74,.7)'; c.lineWidth = b.d > 12 ? 2 : 3; for (let r = 0; r < rows; r++) for (let i = 0; i < b.d; i++) c.strokeRect(b.x + i * q, b.y + r * b.h / rows, q, b.h / rows); } c.globalAlpha = 1;
    c.textAlign = 'center'; c.textBaseline = 'middle'; for (const b of this.b) { if (b.a < .02) continue; const q = b.size * (1 + (b.bump || 0) * .2); c.globalAlpha = b.a; c.fillStyle = b.col; c.beginPath(); c.roundRect(b.x - q / 2, b.y - q / 2, q, q, q * .2); c.fill(); c.fillStyle = 'rgba(255,255,255,.32)'; c.beginPath(); c.roundRect(b.x - q * .38, b.y - q * .38, q * .76, q * .2, q * .1); c.fill(); if (b.label !== '') { c.fillStyle = b.col === GOLD ? INK : '#fff'; c.font = `900 ${q * .56}px ${FONT}`; c.fillText(b.label, b.x, b.y + q * .06); } }
    c.fillStyle = INK; for (const n of this.notes) { if (this.t < n.at) continue; n.a = lerp(n.a, n.off ? 0 : 1, k); c.globalAlpha = n.a; label(c, n.v, n.x, n.y, n.size, n.align); } c.globalAlpha = 1;
  }
}
