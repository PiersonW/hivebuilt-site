// The problems: what each level asks, which wrong answers it offers, and which facts come up more often.
// A problem is { key, kind, a, b, op, total, ans, before, slot, after, say, saySolved, wrong, slow }.
// Answers are numbers or short labels: '3/4', '1 1/4', '25%', '$30', '0.45'.
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const pairs = (as, bs, ok = () => true) => as.flatMap((a) => bs.filter((b) => ok(a, b)).map((b) => [a, b]));
const D = range(1, 9), T12 = range(1, 12), ones = (n) => n % 10, tens = (n) => Math.floor(n / 10);
const gcd = (a, b) => (b ? gcd(b, a % b) : a), lcm = (a, b) => a * b / gcd(a, b), low = (n, d) => gcd(n, d) === 1;

/* ---------- saying fractions ---------- */
const NTH = { 2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 11: 'eleventh', 12: 'twelfth', 15: 'fifteenth', 16: 'sixteenth', 18: 'eighteenth', 20: 'twentieth', 24: 'twenty-fourth', 25: 'twenty-fifth' };
const nth = (n, d) => (NTH[d] ? `${n} ${n === 1 ? NTH[d] : d === 2 ? 'halves' : `${NTH[d]}s`}` : `${n} over ${d}`);
export const words = (s) => String(s).replace(/(\d+) (\d+)\/(\d+)/g, (_, w, n, d) => `${w} and ${nth(+n, +d)}`).replace(/(\d+)\/(\d+)/g, (_, n, d) => nth(+n, +d)).replace(/\$(\d+)/g, '$1 dollars').replace(/(\d)%/g, '$1 percent')
  .replaceAll('−', 'minus').replaceAll('+', 'plus').replaceAll('×', 'times').replaceAll('÷', 'divided by').replaceAll('=', 'equals');
// What an answer is worth, so two clouds never show the same amount written two ways
export function worth(v) { if (typeof v === 'number') return v; const s = v.replace('$', ''), m = s.match(/^(?:(\d+) )?(\d+)\/(\d+)$/); return m ? +(m[1] || 0) + m[2] / m[3] : s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s); }

/* ---------- making problems ---------- */
const base = (kind, key, ans, before, wrong, o = {}) => ({ kind, key, ans, before, slot: (v) => v, after: '', wrong, slow: 1, say: `${words(before)} what?`, ...o, saySolved: o.saySolved || words(`${before} ${ans}`) });
function plus([a, b]) {
  const total = a + b, big = total > 20;
  return base('add', `${a} + ${b}`, total, `${a} + ${b} =`, [[total - 1, total + 1, ...(big ? [total - 10, total + 10] : [])], [total - 2, total + 2, Math.abs(a - b) || b, b]], { a, b, op: '+', total, must: big ? total - 10 : null, slow: big ? 2.2 : total > 10 ? 1.35 : 1, say: `${a} plus ${b}?`, saySolved: `${a} plus ${b} is ${total}` });
}
function hole([a, b]) {
  const total = a + b;
  return base('add', `${a} + ${b}`, b, `${a} +`, [[b - 1, b + 1], [b - 2, b + 2, a, total - a + 1]], { a, b, op: '+', total, hole: true, after: `= ${total}`, say: `${a} plus what makes ${total}?`, saySolved: `${a} plus ${b} makes ${total}` });
}
function minus([a, b]) {
  const total = a - b, big = a > 20, slip = big && ones(a) < ones(b) ? (tens(a) - tens(b)) * 10 + ones(b) - ones(a) : null;
  return base('sub', `${a} − ${b}`, total, `${a} − ${b} =`, [[total - 1, total + 1, ...(big ? [total - 10, total + 10] : [])], [total - 2, total + 2, a + b, b]], { a, b, op: '−', total, must: slip ?? (big ? total + 10 : null), slow: big ? 2.2 : a > 10 ? 1.35 : 1, say: `${a} minus ${b}?`, saySolved: `${a} minus ${b} is ${total}` });
}
function times([a, b]) {
  const total = a * b;
  return base('mul', `${a} × ${b}`, total, `${a} × ${b} =`, [[a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b], [a + b, total + 1, total - 1, total + 2, total + 10]], { a, b, op: '×', total, slow: total > 20 ? 1.7 : 1.25, say: `${a} times ${b}?`, saySolved: `${a} times ${b} is ${total}` });
}
function divide([a, b]) {
  const total = a / b;
  return base('div', `${a} ÷ ${b}`, total, `${a} ÷ ${b} =`, [[total - 1, total + 1], [total + 2, total - 2, b, total + 3]], { a, b, op: '÷', total, slow: a > 20 ? 1.7 : 1.25, say: `${a} divided by ${b}?`, saySolved: `${a} divided by ${b} is ${total}` });
}
const f = (n, d) => `${n}/${d}`;
const FR = { // fractions
  name: ([n, d]) => base('fname', `picture of ${f(n, d)}`, f(n, d), '', [[f(d - n, d), f(n, d + 1)], [f(n + 1, d), f(n, d - 1), f(1, n + 1)]], { n, d, pic: 'bar', say: 'What fraction is colored in?', saySolved: words(f(n, d)), slow: 2 }),
  big: (set) => { const top = [...set].sort((a, b) => worth(b) - worth(a))[0]; return base('fbig', `biggest of ${set.join('  ')}`, top, '', [], { set, ask: 'Blast the biggest', say: 'Which one is the biggest?', saySolved: `${words(top)} is the biggest`, slow: 2.2 }); },
  same: ([n, d, k]) => base('fsame', `${f(n, d)} = ?/${d * k}`, n * k, `${f(n, d)} =`, [[n, n + d * k - d, n * k + 1, n * k - 1], [n + k, n * k + 2, d]], { n, d, k, slot: (v) => `${v}/${d * k}`, say: `${words(f(n, d))} is how many ${NTH[d * k]}s?`, saySolved: `${words(f(n, d))} is the same as ${words(f(n * k, d * k))}`, slow: 2.4 }),
  of: ([n, d, w]) => { const one = w / d, x = one * n; return base('fof', `${f(n, d)} of ${w}`, x, `${f(n, d)} of ${w} =`, [[w - x, n > 1 ? one : one + 1, x + 1], [x - 1, d, x + one, w - d]], { n, d, w, say: `What is ${words(f(n, d))} of ${w}?`, saySolved: `${words(f(n, d))} of ${w} is ${x}`, slow: 2.4 }); },
  add: ([a, b, d]) => base('fadd', `${f(a, d)} + ${f(b, d)}`, f(a + b, d), `${f(a, d)} + ${f(b, d)} =`, [[f(a + b, d * 2), f(a + b + 1, d)], [f(a + b - 1, d), f(Math.abs(a - b) || a, d)]], { x: [a, d], y: [b, d], slow: 2.2 }),
  sub: ([a, b, d]) => base('fsub', `${f(a, d)} − ${f(b, d)}`, f(a - b, d), `${f(a, d)} − ${f(b, d)} =`, [[f(a - b + 1, d), f(a + b, d)], [f(a - b, d * 2), f(b, d), f(a, d)]], { x: [a, d], y: [b, d], slow: 2.2 }),
  low: ([n, d, k]) => base('flow', `${f(n * k, d * k)} in small numbers`, f(n, d), `${f(n * k, d * k)} =`, [[f(n, d + 1), f(n + 1, d + 1), f(n + 1, d + 2)], [f(1, d + 2), f(n, d + 2), f(n + 1, d + 3)]], { n, d, k, say: `${words(f(n * k, d * k))} is the same as what?`, slow: 2.6 }),
  whole: ([w, r, d]) => base('fwhole', f(w * d + r, d), `${w} ${f(r, d)}`, `${f(w * d + r, d)} =`, [[`${w + 1} ${f(r, d)}`, `${w} ${f(d - r, d)}`, `${r} ${f(1, d)}`], [`${w} ${f(1, d + 1)}`, `${w + 2} ${f(r, d)}`, `${w + 1} ${f(1, d + 1)}`]], { w, r, d, slow: 2.6 }),
  add2: ([a, b, c, d]) => { const m = lcm(b, d), n = a * m / b + c * m / d; return base('fadd', `${f(a, b)} + ${f(c, d)}`, f(n, m), `${f(a, b)} + ${f(c, d)} =`, [[f(a + c, b + d), f(a + c, m)], [f(n + 1, m), f(n - 1, m), f(n, m + 1)]], { x: [a, b], y: [c, d], slow: 3 }); },
  sub2: ([a, b, c, d]) => { const m = lcm(b, d), n = a * m / b - c * m / d; return base('fsub', `${f(a, b)} − ${f(c, d)}`, f(n, m), `${f(a, b)} − ${f(c, d)} =`, [[f(n + 1, m), f(Math.max(1, Math.abs(a - c)), m)], [f(n + 2, m), f(n, m + 1), f(n + 1, m + 1), f(n + 3, m)]], { x: [a, b], y: [c, d], slow: 3 }); },
  mul: ([a, b, c, d]) => base('fmul', `${f(a, b)} × ${f(c, d)}`, f(a * c, b * d), `${f(a, b)} × ${f(c, d)} =`, [[f(a + c, b + d), f(a * c, b + d)], [f(a * c + 1, b * d), f(a + c, b * d), f(a * c, b * d + 1)]], { x: [a, b], y: [c, d], slow: 2.8 }),
};
const swap = (k) => ones(k) * 10 + tens(k), dec = (k) => String(k / 100), pct = (k) => `${k}%`;
const PC = { // percentages
  grid: (k) => base('pgrid', `picture of ${k}%`, pct(k), '', [[pct(100 - k), pct(k + 10)], [pct(Math.abs(k - 10) || 20), pct(swap(k)), pct(k + 1), pct(k + 5)]], { k, pic: 'grid', say: 'What percent is colored in?', saySolved: `${k} percent`, slow: 2.6 }),
  from: ([n, d]) => { const k = n * 100 / d; return base('pfrom', `${f(n, d)} as a percent`, pct(k), `${f(n, d)} =`, [[pct(d), pct(n * 10 + d), pct(100 - k)], [pct(k + 10), pct(k - 5), pct(k + 5)]], { n, d, k, say: `${words(f(n, d))} is what percent?`, slow: 2.4 }); },
  to: ([n, d]) => { const k = n * 100 / d; return base('pto', `${k}% as a fraction`, f(n, d), `${k}% =`, [[f(1, Math.round(k / 10) + 1), f(n, d + 1), f(d - n, d)], [f(n + 1, d + 1), f(1, d + 2), f(n + 1, d + 3)]], { n, d, k, say: `${k} percent is what fraction?`, slow: 2.4 }); },
  dot: (k) => base('pdot', `${k}% as a decimal`, dec(k), `${k}% =`, [[dec(k * 10), dec(k / 10)], [String(k), dec(k + 10), dec(100 - k)]], { k, say: `${k} percent is what decimal?`, slow: 2.4 }),
  of: ([k, w]) => { const x = k * w / 100; return base('pof', `${k}% of ${w}`, x, `${k}% of ${w} =`, [[w - x, k === 10 ? x * 10 : w / 10, x + 1, x * 2], [x + 5, Math.abs(w - k), x - 1, x + 2, x + 10].filter(Number.isInteger)], { k, w, say: `What is ${k} percent of ${w}?`, saySolved: `${k} percent of ${w} is ${x}`, slow: k === 50 || k === 10 ? 2.2 : 3 }); },
  sale: ([k, w]) => { const off = k * w / 100, x = w - off; return base('psale', `$${w} at ${k}% off`, `$${x}`, `$${w} at ${k}% off =`, [[`$${off}`, `$${Math.abs(w - k)}`, `$${w + off}`], [`$${x - 1}`, `$${x + 2}`, `$${x + 5}`]], { k, w, off, x, say: `It costs ${w} dollars. Now it is ${k} percent off. What is the new price?`, saySolved: `The new price is ${x} dollars`, slow: 3.2 }); },
};
const SMALL = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5]];
const grow = (max) => SMALL.flatMap(([n, d]) => [2, 3, 4, 5].filter((k) => d * k <= max && NTH[d * k]).map((k) => [n, d, k]));
const two = (ok) => [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [1, 6], [5, 6], [1, 8], [3, 8], [5, 8], [1, 10], [3, 10]].flatMap(([a, b], _, all) => all.filter(([c, d]) => b !== d && lcm(b, d) <= 12 && ok(a, b, c, d)).map(([c, d]) => [a, b, c, d]));
const EASY = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10]];

/* ---------- the map ---------- */
const L = (id, name, make, pool, o = {}) => ({ id, name, need: 10, lanes: 4, make, facts: pool, ...o });
// A table level asks every fact, and only ends when each one has been right on the first try.
const all = { need: 12, all: true };
// The storm at the end mixes the levels before it.
const mixOf = (levels, each) => levels.flatMap((l) => { const q = l.facts.map((x) => l.make(x)), step = Math.max(1, Math.floor(q.length / each)); return q.filter((_, i) => i % step === 0).slice(0, each); });
const storm = (id, name, levels, each = 8) => L(id, name, (p) => p, mixOf(levels, each), { need: 20, boss: true });

const ADD = [
  L('a1', 'Up to 5', plus, pairs(range(1, 4), range(1, 4), (a, b) => a + b <= 5), { need: 8, lanes: 3 }),
  L('a2', 'Up to 10', plus, pairs(D, D, (a, b) => a + b > 5 && a + b <= 10), { lanes: 3 }),
  L('a3', 'Make ten', hole, D.map((a) => [a, 10 - a]), { lanes: 3 }),
  L('a4', 'Doubles', plus, range(2, 10).map((a) => [a, a])),
  L('b1', 'Ten and more', plus, range(1, 9).flatMap((n) => [[10, n], [n, 10]])),
  L('b2', 'Almost doubles', plus, range(2, 9).flatMap((n) => [[n, n + 1], [n + 1, n]])),
  L('a5', 'Past ten', plus, pairs(range(2, 9), range(2, 9), (a, b) => a + b > 10), { need: 12 }),
  L('b3', 'Up to 20', plus, pairs(range(11, 18), range(1, 8), (a, b) => ones(a) + b < 10)),
  L('b4', 'Whole tens', plus, pairs(range(10, 80, 10), range(10, 80, 10), (a, b) => a + b <= 100)),
  L('b5', 'Tens and ones', plus, pairs(range(20, 90, 10), D)),
  L('b6', 'Add a little', plus, pairs(range(21, 88), range(1, 8), (a, b) => ones(a) && ones(a) + b < 10)),
  L('b7', 'Reach the next ten', plus, pairs(range(21, 79), D, (a, b) => ones(a) + b === 10)),
  L('b8', 'Jump past a ten', plus, pairs(range(23, 79), range(3, 9), (a, b) => ones(a) + b > 10), { need: 12 }),
  L('b9', 'Add whole tens', plus, pairs(range(11, 79), range(10, 60, 10), (a, b) => ones(a) && a + b < 100)),
  L('b10', 'Two digits', plus, pairs(range(11, 78), range(11, 58), (a, b) => ones(a) && ones(b) && ones(a) + ones(b) < 10 && a + b < 100), { need: 12 }),
  L('a6', 'Two digits, new ten', plus, pairs(range(12, 79), range(12, 59), (a, b) => ones(a) + ones(b) >= 10 && a + b < 100), { need: 12, boss: true }),
];
const SUB = [
  L('s1', 'From up to 5', minus, pairs(range(2, 5), range(1, 4), (a, b) => b < a), { need: 8, lanes: 3 }),
  L('s2', 'From up to 10', minus, pairs(range(6, 9), range(1, 8), (a, b) => b < a), { lanes: 3 }),
  L('s3', 'From ten', minus, D.map((b) => [10, b]), { lanes: 3 }),
  L('s4', 'Halves', minus, range(2, 10).map((b) => [b * 2, b])),
  L('t1', 'Back to ten', minus, range(1, 9).flatMap((n) => [[10 + n, n], [10 + n, 10]])),
  L('t2', 'Almost halves', minus, range(2, 9).flatMap((n) => [[n * 2 + 1, n], [n * 2 + 1, n + 1]])),
  L('t3', 'Stay in the teens', minus, pairs(range(12, 19), range(1, 8), (a, b) => b < ones(a))),
  L('s5', 'From the teens', minus, pairs(range(11, 18), range(2, 9), (a, b) => a - b < 10), { need: 12 }),
  L('t4', 'Whole tens', minus, pairs(range(20, 100, 10), range(10, 90, 10), (a, b) => b < a)),
  L('t5', 'Down to a whole ten', minus, pairs(range(21, 99), D, (a, b) => ones(a) === b)),
  L('t6', 'Take a little', minus, pairs(range(22, 99), range(1, 8), (a, b) => b < ones(a))),
  L('t7', 'Start at a whole ten', minus, pairs(range(20, 90, 10), D)),
  L('t8', 'Back past a ten', minus, pairs(range(21, 88), range(3, 9), (a, b) => ones(a) && ones(a) < b), { need: 12 }),
  L('t9', 'Take whole tens', minus, pairs(range(21, 99), range(10, 80, 10), (a, b) => ones(a) && a > b)),
  L('t10', 'Two digits', minus, pairs(range(22, 99), range(11, 78), (a, b) => ones(b) && ones(a) > ones(b) && a - b > 10), { need: 12 }),
  L('s6', 'Two digits, break a ten', minus, pairs(range(31, 98), range(12, 79), (a, b) => ones(b) && ones(a) < ones(b) && a - b > 3), { need: 12, boss: true }),
];
const MUL = T12.map((n) => L(`m${n}`, `${n}s`, times, T12.map((b) => [n, b]), all));
MUL.push(L('m13', 'All the tables', times, pairs(T12, T12), { need: 24, boss: true }));
const DIV = T12.map((n) => L(`d${n}`, `÷ ${n}`, divide, T12.map((q) => [n * q, n]), all));
DIV.push(L('d13', 'All the division', divide, pairs(T12, T12).map(([n, q]) => [n * q, n]), { need: 24, boss: true }));
const FRA = [
  L('f1', 'Name the fraction', FR.name, [2, 3, 4, 5, 6, 8].flatMap((d) => range(1, d - 1).map((n) => [n, d]))),
  L('f2', 'Find the biggest', FR.big, [[2, 3, 4, 5], [2, 3, 6, 8], [3, 4, 6, 10], [2, 4, 5, 8], [3, 5, 6, 8], [4, 6, 8, 12], [2, 5, 10, 12], [3, 4, 8, 12]].map((s) => s.map((d) => f(1, d))).concat([[8, 1, 3, 5, 7], [5, 1, 2, 3, 4], [6, 1, 2, 4, 5], [10, 1, 3, 7, 9], [8, 2, 3, 4, 6], [12, 1, 5, 7, 11], [9, 2, 4, 5, 7], [10, 2, 4, 5, 8]].map(([d, ...s]) => s.map((n) => f(n, d))))),
  L('f3', 'Same size', FR.same, grow(16)),
  L('f4', 'One part of a number', FR.of, [2, 3, 4, 5, 6, 8, 10].flatMap((d) => range(2, d < 6 ? 9 : 6).map((q) => [1, d, d * q]))),
  L('f5', 'Add fractions', FR.add, [3, 4, 5, 6, 7, 8, 9, 10, 12].flatMap((d) => pairs(range(1, d - 2), range(1, d - 2), (a, b) => a + b < d).map(([a, b]) => [a, b, d]))),
  L('f6', 'Take away fractions', FR.sub, [3, 4, 5, 6, 7, 8, 9, 10, 12].flatMap((d) => pairs(range(2, d - 1), range(1, d - 2), (a, b) => b < a).map(([a, b]) => [a, b, d]))),
  L('f7', 'More parts of a number', FR.of, [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 8], [3, 10]].flatMap(([n, d]) => range(2, d < 6 ? 8 : 5).map((q) => [n, d, d * q]))),
  L('f8', 'Smaller numbers', FR.low, grow(20)),
  L('f9', 'More than one whole', FR.whole, [2, 3, 4, 5, 6, 8].flatMap((d) => [1, 2, 3].flatMap((w) => range(1, d - 1).filter((r) => low(r, d)).map((r) => [w, r, d])))),
  L('f10', 'Add, different parts', FR.add2, two((a, b, c, d) => { const m = lcm(b, d), n = a * m / b + c * m / d; return n < m && low(n, m); })),
  L('f11', 'Take away, different parts', FR.sub2, two((a, b, c, d) => { const m = lcm(b, d), n = a * m / b - c * m / d; return n > 0 && low(n, m); })),
  L('f12', 'Times a fraction', FR.mul, SMALL.flatMap(([a, b]) => SMALL.filter(([c, d]) => low(a * c, b * d) && b * d <= 20 && b <= 4).map(([c, d]) => [a, b, c, d]))),
];
FRA.push(storm('f13', 'Fraction storm', FRA));
const PER = [
  L('p1', 'Out of 100', PC.grid, [...range(5, 95, 5), 12, 23, 27, 34, 38, 41, 46, 52, 63, 68, 74, 79, 81, 87, 92]),
  L('p2', 'Fraction to percent', PC.from, EASY),
  L('p3', 'Percent to fraction', PC.to, EASY),
  L('p4', 'Percents and decimals', PC.dot, [...range(1, 9), ...range(10, 90, 10), 12, 15, 25, 34, 45, 58, 65, 75, 86, 95]),
  L('p5', '50% is half', PC.of, range(4, 100, 4).map((w) => [50, w])),
  L('p6', '10% of a number', PC.of, range(10, 200, 10).map((w) => [10, w])),
  L('p7', '25% is a fourth', PC.of, range(8, 100, 4).map((w) => [25, w])),
  L('p8', 'Count by 10%', PC.of, pairs([20, 30, 40, 60, 70, 80, 90], range(10, 100, 10))),
  L('p9', '75% of a number', PC.of, range(8, 80, 4).map((w) => [75, w])),
  L('p10', '5% and 15%', PC.of, pairs([5, 15], range(20, 200, 20))),
  L('p11', 'Sale prices', PC.sale, [...pairs([10, 20, 30], range(10, 100, 10)), ...pairs([25, 50], range(20, 100, 20))]),
];
PER.push(storm('p12', 'Percent storm', PER));

export const WORLDS = [
  { id: 'add', name: 'Addition', op: '+', night: false, levels: ADD },
  { id: 'sub', name: 'Subtraction', op: '−', night: true, levels: SUB },
  { id: 'mul', name: 'Times tables', op: '×', night: false, levels: MUL },
  { id: 'div', name: 'Division', op: '÷', night: false, levels: DIV, after: 'mul' },
  { id: 'fra', name: 'Fractions', op: '½', night: false, levels: FRA, after: 'div' },
  { id: 'per', name: 'Percentages', op: '%', night: true, levels: PER, after: 'fra' },
];
export const LEVELS = WORLDS.flatMap((w) => w.levels.map((l, i) => { const o = { ...l, op: w.op, world: w, i }; let pool; Object.defineProperty(o, 'pool', { get: () => (pool ||= l.facts.map((x) => l.make(x))) }); return o; }));
export const level = (id) => LEVELS.find((l) => l.id === id);
export const worldDone = (kid, id) => WORLDS.find((w) => w.id === id).levels.every((l) => kid.levels[l.id]);
// A level opens after the one before it; a whole subject opens after the subject it builds on.
export const isOpen = (kid, l) => !!(kid.open || kid.levels[l.id] || (l.i ? kid.levels[l.world.levels[l.i - 1].id] : !l.world.after || worldDone(kid, l.world.after)));

// What the big sign says, before and after it is solved: text before, the answer spot, text after.
export const parts = (p, solved) => [p.before, String(p.slot(solved ? p.ans : '?')), p.after];
export const spoken = (p, solved) => (solved ? p.saySolved : p.say);

// Facts this kid has missed come up more, and nothing repeats within three problems.
export function pick(pool, facts, recent, rnd = Math.random) {
  const free = pool.filter((p) => !recent.includes(p.key)), from = free.length ? free : pool;
  const w = from.map((p) => 1 + (facts[p.key]?.miss || 0) * (pool.length > 60 ? 25 : 2));
  let r = rnd() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < from.length; i++) if ((r -= w[i]) <= 0) return from[i];
  return from.at(-1);
}

// Wrong answers are the mistakes kids really make: off by one, a forgotten ten, the next row of the table, adding the bottoms.
export function choices(p, n, rnd = Math.random) {
  const shuffle = (a) => a.map((v) => [rnd(), v]).sort((q, r) => q[0] - r[0]).map((q) => q[1]);
  if (p.set) return shuffle(p.set);
  const out = [p.ans], used = [worth(p.ans)], num = typeof p.ans === 'number', x = p.ans;
  const m = String(x).match(/^(\d+)\/(\d+)$/), spare = num ? [x + 3, x + 4, x + 5, x + 6] : m ? [[0, 1], [1, 1], [0, 2], [1, 2], [2, 3]].map(([a, b]) => `${+m[1] + a}/${+m[2] + b}`) : [];
  for (const v of [...(p.must == null ? [] : [p.must]), ...shuffle(p.wrong[0]), ...shuffle(p.wrong[1]), ...spare]) {
    const q = worth(v); if (out.length >= n) break;
    if (!Number.isFinite(q) || q < 0 || (q === 0 && !['add', 'sub'].includes(p.kind)) || (num && !Number.isInteger(q)) || /(^|\D)0\/|\/[01]$/.test(v) || (String(v).endsWith('%') && q > 1) || used.some((u) => Math.abs(u - q) < 1e-9)) continue;
    out.push(v); used.push(q);
  }
  return shuffle(out);
}
