// The problems: what each level asks, which wrong answers it offers, and which facts come up more often.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const pairs = (as, bs, ok = () => true) => as.flatMap((a) => bs.filter((b) => ok(a, b)).map((b) => [a, b]));
const D = range(1, 9);

export const WORLDS = [
  { id: 'add', name: 'Addition', op: '+', night: false, levels: [
    { id: 'a1', name: 'Up to 5', need: 8, lanes: 3, pool: pairs(range(1, 4), range(1, 4), (a, b) => a + b <= 5) },
    { id: 'a2', name: 'Up to 10', need: 10, lanes: 3, pool: pairs(D, D, (a, b) => a + b > 5 && a + b <= 10) },
    { id: 'a3', name: 'Make ten', need: 10, lanes: 3, hole: true, pool: D.map((a) => [a, 10 - a]) },
    { id: 'a4', name: 'Doubles', need: 10, lanes: 4, pool: range(2, 10).map((a) => [a, a]) },
    { id: 'a5', name: 'Past ten', need: 12, lanes: 4, pool: pairs(range(2, 9), range(2, 9), (a, b) => a + b > 10) },
    { id: 'a6', name: 'Two digits', need: 12, lanes: 4, boss: true, pool: pairs(range(12, 79), range(4, 49), (a, b) => a + b < 100 && a % 10 && b % 10) },
  ] },
  { id: 'sub', name: 'Subtraction', op: '−', night: true, levels: [
    { id: 's1', name: 'From up to 5', need: 8, lanes: 3, pool: pairs(range(2, 5), range(1, 4), (a, b) => b < a) },
    { id: 's2', name: 'From up to 10', need: 10, lanes: 3, pool: pairs(range(6, 9), range(1, 8), (a, b) => b < a) },
    { id: 's3', name: 'From ten', need: 10, lanes: 3, pool: D.map((b) => [10, b]) },
    { id: 's4', name: 'Halves', need: 10, lanes: 4, pool: range(2, 10).map((b) => [b * 2, b]) },
    { id: 's5', name: 'From the teens', need: 12, lanes: 4, pool: pairs(range(11, 18), range(2, 9), (a, b) => a - b < 10) },
    { id: 's6', name: 'Two digits', need: 12, lanes: 4, boss: true, pool: pairs(range(21, 98), range(4, 69), (a, b) => a - b > 3 && b % 10) },
  ] },
];
export const LEVELS = WORLDS.flatMap((w) => w.levels.map((l, i) => ({ ...l, op: w.op, world: w, i })));
export const level = (id) => LEVELS.find((l) => l.id === id);

export function problem(lv, [a, b]) {
  const total = lv.op === '+' ? a + b : a - b;
  return { a, b, op: lv.op, total, hole: !!lv.hole, ans: lv.hole ? b : total, key: `${a} ${lv.op} ${b}` };
}
// What the big sign says, before and after it is solved.
export const parts = (p, solved) => (p.hole
  ? [`${p.a} ${p.op}`, solved ? p.b : '?', `= ${p.total}`]
  : [`${p.a} ${p.op} ${p.b} =`, solved ? p.total : '?', '']);
export const spoken = (p, solved) => {
  const op = p.op === '+' ? 'plus' : 'minus';
  if (p.hole) return solved ? `${p.a} plus ${p.b} makes ${p.total}` : `${p.a} plus what makes ${p.total}?`;
  return `${p.a} ${op} ${p.b}${solved ? ` is ${p.total}` : '?'}`;
};

// Facts this kid has missed come up more, and nothing repeats within three problems.
export function pick(lv, facts, recent, rnd = Math.random) {
  const free = lv.pool.filter(([a, b]) => !recent.includes(`${a} ${lv.op} ${b}`)), from = free.length ? free : lv.pool;
  const w = from.map(([a, b]) => 1 + (facts[`${a} ${lv.op} ${b}`]?.miss || 0) * (lv.pool.length > 60 ? 25 : 2));
  let r = rnd() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < from.length; i++) if ((r -= w[i]) <= 0) return problem(lv, from[i]);
  return problem(lv, from.at(-1));
}

// Wrong answers are the mistakes kids really make: off by one, a forgotten ten, adding when they should take away.
export function choices(p, n, rnd = Math.random) {
  const big = p.total > 20 || p.a > 20, x = p.ans, near = [x - 1, x + 1, x - 2, x + 2], slip = [];
  if (big) slip.push(x - 10, x + 10);
  if (p.hole) slip.push(p.a, p.total - p.a + 1); else slip.push(p.op === '+' ? Math.abs(p.a - p.b) : p.a + p.b, p.b);
  if (p.op === '−' && big && p.a % 10 < p.b % 10) slip.unshift((Math.floor(p.a / 10) - Math.floor(p.b / 10)) * 10 + (p.b % 10) - (p.a % 10));
  const mix = (a) => a.map((v) => [rnd(), v]).sort((q, r) => q[0] - r[0]).map((q) => q[1]);
  const order = big ? [slip[0], ...mix([...near.slice(0, 2), ...slip.slice(1, 3)]), ...near] : [...mix(near.slice(0, 2)), ...mix([...near.slice(2), ...slip])];
  const out = [x];
  for (const v of [...order, x + 3, x + 4, x + 5]) if (out.length < n && v >= 0 && !out.includes(v)) out.push(v);
  return mix(out);
}
