// Six more places: a tooth with a cavity, a cold, a broken bone, a nerve, an arm muscle and the root of a hair.
// Same rules as more.js. c = colour on the map.
import { noise3 } from './util.js?v=6cce306';
const len = Math.hypot, exp = Math.exp, sm = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), st = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// the top of a back tooth: four bumps, grooves between them, and a hole in the middle
export const PIT = [0, 8, 25];
export const pit = (x, z) => st(PIT[2] + 5, PIT[2] - 9, len(x - PIT[0], z - PIT[1]) + noise3(x * 0.1, 7, z * 0.1) * 5);
export const toothH = (x, z) => { const r = len(x * 0.95, z * 0.9); let h = noise3(x * 0.04, 2, z * 0.04) * 3 - 64 * st(66, 112, r); for (const [a, b] of [[-40, -38], [40, -38], [-40, 46], [40, 46]]) h += 25 * exp(-((x - a) ** 2 + (z - b) ** 2) / 640); return h - 40 * pit(x, z); };
// gentler in the steep sides of the hole, so no bit of wall is skipped
export const toothD = (x, y, z) => { const p = pit(x, z); return (y - toothH(x, z)) * (0.62 - 1.6 * p * (1 - p)); };
// two broken bone ends with a gap between them
const boneD = (x, y, z) => { const X = Math.abs(x), k = x > 0 ? 1 : -1; return Math.max(len(y, z) - 21 - noise3(x * 0.06, y * 0.06, z * 0.06) * 3, 13 + noise3(y * 0.16 + k * 7, z * 0.16, k * 3) * 7 + noise3(y * 0.5, z * 0.5, k * 5) * 1.6 - X); };
// a hair in its tunnel
export const HAIR = [[0, 74, -128], [0, -20, 58]];
export const hairD = (x, y, z) => { const [a, b] = HAIR, Y = b[1] - a[1], Z = b[2] - a[2], t = cl(((y - a[1]) * Y + (z - a[2]) * Z) / (Y * Y + Z * Z)), d = len(x, y - a[1] - Y * t, z - a[2] - Z * t) - 5.4 - 6.4 * st(0.86, 1, t); return d; };
const down = (t, o) => [0, HAIR[0][1] + (HAIR[1][1] - HAIR[0][1]) * t - 0.89 * o, HAIR[0][2] + (HAIR[1][2] - HAIR[0][2]) * t - 0.45 * o];
const pinkSkin = { col: 0xe08a83, vein: 0xa02a38, glow: 0x4a0f12, bump: 0.6, scale: 0.05, veins: 0.4, wave: 0.12, rough: 0.27 };

export const MORE2 = [
  { id: 'cavity', group: 'More adventures', c: '#b0487a', name: 'Tooth with a hole', size: [0.2, 0.2], pilot: 'ship', open: 1, h: 2.2, start: [0, 26, -96], yaw: 0, fog: [0x6a2c30, 0.0062], light: [0xfff2e4, 2.7], bg: 0x4a1a1e, exit: 'pass', to: 'mouth', toEntry: 'molar', need: { n: 8 }, word: 'sugar bugs to chase out', done: 'All clean! Now the hole is getting a shiny new filling.',
    skin: { col: 0xffffff, vein: 0xd8c8a0, glow: 0x2a1c10, bump: 0.12, scale: 0.05, veins: 0.05, rough: 0.16 }, shape: (x, y, z) => Math.min(toothD(x, y, z), 104 - Math.abs(x), z + 124, 130 - z, 66 - y), shell: toothD, box: [[-116, -76, -116], [116, 34, 116]],
    tubes: { path: { p: [[0, 28, -112, 9], [0, 20, -60, 9], [0, 6, -22, 8], [0, -12, 4, 8], [0, -10, 20, 8], [0, 10, 44, 8], [0, 26, 84, 9], [0, 28, 122, 9]] } }, rough: 26, lane: ['path'], places: [[0, 'Top of a tooth'], [0.36, 'Inside the hole'], [0.66, 'Top of a tooth']],
    goal: 'Chase 8 sugar bugs out of the hole', hello: 'This is the top of a back tooth, and it has a hole in it! Fly into the sugar bugs to chase them out.' },

  { id: 'cold', c: '#b0487a', name: 'Catching a cold', size: [0.004, 0.004], sz: 'smaller than a germ', pilot: 'ship', open: 1, h: 2.2, start: [0, 0, -84], yaw: 0, fog: [0x5a2434, 0.0112], light: [0xffe2dc, 2.1], bg: 0x34121c, exit: 'pass', to: 'outside', toEntry: 'sneeze', need: { n: 10 }, word: 'cold viruses to tag', done: 'The cold is beaten! Uh oh, the nose is starting to tickle. Follow the blue light!', flow: 0.8,
    skin: { ...pinkSkin, col: 0xd87a8c }, tubes: { hall: { p: [[0, 0, -96, 15], [4, 2, -52, 25], [-6, 0, 0, 29], [5, -2, 50, 26], [0, 0, 92, 14], [0, 0, 122, 9]] } }, melt: 5, rough: 1.2, lane: ['hall'], places: [[0, 'Lining of the nose'], [0.85, 'The tickly bit']],
    goal: 'Tag 10 cold viruses', hello: 'Cold viruses are landing in this nose! Get close and your ship throws sticky Y shapes called antibodies.' },

  { id: 'mend', c: '#b0487a', name: 'Broken bone', size: [0.3, 0.3], pilot: 'ship', open: 1, h: 2, start: [0, 0, -82], yaw: 0, fog: [0x561a1a, 0.0105], light: [0xffe8d4, 2.3], bg: 0x300c0c, exit: 'pass', to: 'outside', toEntry: 'start', need: { n: 8 }, word: 'bone builders to wake', done: 'The break is bridged! It will get harder and smoother from here.',
    skin: { col: 0xffffff, vein: 0xb03a34, glow: 0x3c120e, bump: 0.5, scale: 0.06, veins: 0.3, wave: 0.04, rough: 0.45 }, shape: (x, y, z, base) => Math.min(base, boneD(x, y, z)), shell: (x, y, z, base) => Math.min(base, boneD(x, y, z)), box: [[-78, -46, -110], [78, 46, 132]],
    tubes: { path: { p: [[0, 0, -94, 11], [0, 1, -60, 22], [0, 0, -20, 36], [0, 0, 20, 36], [0, 0, 60, 22], [0, 0, 92, 11], [0, 0, 126, 8.5]] }, side: { p: [[-40, 0, 0, 36], [40, 0, 0, 36]] } }, melt: 6, rough: 1, lane: ['path'], places: [[0, 'Near a broken bone'], [0.3, 'The break'], [0.7, 'Past the break']],
    goal: 'Wake 8 bone builders', hello: 'Crack! This bone broke in two. Fly close to the sleepy bone builders to wake them, and watch the gap.' },

  { id: 'spine', c: '#b0487a', name: 'Nerve highway', size: [0.02, 0.02], sz: 'as thin as a hair', pilot: 'ship', h: 1.5, start: [0, 0, -88], yaw: 0, fog: [0x1a2450, 0.0118], light: [0xc4d0ff, 1.35], bg: 0x0e1434, exit: 'pass', flow: 7, back: 'hand',
    skin: { col: 0xb8a4b8, vein: 0x7a8ae0, glow: 0x1c2450, bump: 0.35, scale: 0.05, veins: 0.3, wave: 0.03, rough: 0.35 },
    tubes: { finger: { p: [[0, 0, -100, 8], [6, 3, -60, 6.8], [-6, 0, -10, 6.8], [8, 6, 40, 6.8], [0, 0, 88, 7.2]], rib: [1.1, 11] }, cord: { p: [[0, 0, 88, 9], [0, 0, 112, 13]] }, short: { p: [[0, 0, 112, 9], [18, -8, 136, 6.8], [26, -16, 164, 6.8], [18, -22, 200, 6.8], [12, -24, 236, 7.2]], rib: [1.1, 11] }, up: { p: [[0, 0, 112, 9], [-12, 16, 132, 7], [-14, 46, 146, 7], [-8, 82, 156, 7], [0, 118, 166, 7], [2, 150, 184, 7.4]], rib: [1.1, 11] } }, melt: 3, rough: 0.3,
    lanes: [['finger', 'cord', 'short'], ['finger', 'cord', 'up']], laneInfo: [{ goal: 'Race the message to the spinal cord', to: 'pull', places: [[0, 'Nerve in the arm'], [[0, 0, 98], 'Spinal cord'], [[18, -8, 136], 'Shortcut to the arm muscle']] }, { goal: 'Take the message up to the brain', to: 'brain', places: [[0, 'Nerve in the arm'], [[0, 0, 98], 'Spinal cord'], [[-12, 16, 132], 'Up to the brain']] }],
    goal: 'Race the message to the spinal cord', hello: 'Ouch! This finger touched something prickly. Race the message to the spinal cord. The gold rings make you faster!' },

  { id: 'pull', c: '#b0487a', name: 'Arm muscle', size: [0.0008, 0.0008], sz: 'smaller than a germ', pilot: 'ship', open: 1, h: 2.2, start: [0, 0, -92], yaw: 0, fog: [0x4a1020, 0.0098], light: [0xffe0d8, 2.0], bg: 0x2a0812, exit: 'pass', to: 'outside', toEntry: 'flex', need: { n: 8 }, word: 'calcium sparks to set off', done: 'Heave! The whole muscle is pulling. Go see what the arm is doing!',
    skin: { col: 0xb84a54, vein: 0xf0a088, glow: 0x3c0a14, bump: 0.5, scale: 0.05, veins: 0.3, wave: 0.06, rough: 0.35 }, tubes: { hall: { p: [[0, 0, -108, 25], [0, 0, 104, 25], [0, 0, 124, 12], [0, 0, 140, 8.5]] } }, melt: 5, rough: 0.7, lane: ['hall'], places: [[0, 'Inside a muscle']],
    goal: 'Set off 8 calcium sparks', hello: 'These ropes run through every muscle. Touch the green calcium sparks and watch the little arms grab and pull.' },

  { id: 'root', c: '#b0487a', name: 'Root of a hair', size: [0.1, 0.1], sz: 'as thin as a hair', pilot: 'ship', open: 1, h: 1.8, start: down(0.06, 12), yaw: 0, fog: [0x5a2a1c, 0.0108], light: [0xffe8d4, 2.2], bg: 0x30140c, exit: 'pass', to: 'outside', toEntry: 'top', need: { n: 6 }, word: 'color cells to wake', done: 'What a lovely color! The hair is growing again. Follow the blue light out!', back: 'top',
    skin: { col: 0xe0a084, vein: 0xb04a44, glow: 0x4c1c10, bump: 0.6, scale: 0.05, veins: 0.4, wave: 0.05, rough: 0.35 }, shape: (x, y, z, base) => Math.min(base, hairD(x, y, z)), shell: (x, y, z, base) => base, box: [[-40, -74, -150], [40, 98, 146]],
    tubes: { sleeve: { p: [down(0, 5).concat(18), down(0.4, 5).concat(17), down(0.8, 5).concat(18)] }, room: { p: [[0, -28, 62, 33]] }, out: { p: [[0, -34, 88, 16], [0, -30, 116, 9.5], [0, -28, 142, 8.5]] } }, via: { ride: [...[0, 0.2, 0.4, 0.6, 0.8].map((t) => down(t, 13).concat(6)), [0, -51, 58, 8], [0, -44, 84, 8], [0, -31, 112, 9]] }, melt: 6, rough: 0.9, lane: ['ride', 'out'], places: [[0, 'Beside a hair'], [0.6, 'Root of the hair'], [0.86, 'Way out']],
    goal: 'Wake 6 color cells', hello: 'That giant log is one single hair! Follow it down to the root, where it is made.' },
];

export const MORE2_FINDS = [
  ['sugar', 'cavity', { p: [20, 6, -30] }, 'Sugar bugs', 'Germs on your teeth eat the sugar you eat. Then they make acid, and the acid makes holes in teeth.'],
  ['dentin', 'cavity', { p: [-13, -20, 14] }, 'Under the enamel', 'This yellow layer is called dentin. It is softer than enamel, so a hole grows faster once it gets here.'],
  ['pulp', 'cavity', { p: [4, -29, 8] }, 'Tooth nerve', 'Deep inside, a tooth is alive! It has nerves and blood in the middle. That is why a bad cavity hurts.'],
  ['twenty', 'cavity', { p: [0, 30, 96] }, 'Two sets', 'Kids get 20 baby teeth. Grown-ups can have 32 teeth.'],
  ['plaque', 'cavity', { p: [-62, 14, 4] }, 'Plaque', 'Secret find! This sticky film is full of germs. Brushing and flossing scrub it off.', 1],
  ['dock', 'cold', [0.14, 0, 0.2], 'Cold virus', 'A cold virus grabs the outside of a nose cell to get in. It fits a special spot, a bit like a key in a lock.'],
  ['copies', 'cold', [0.36, 2, 0.4], 'Copy machine', 'A virus cannot make more of itself alone. It gets inside a cell and tricks the cell into making copies.'],
  ['alarm', 'cold', [0.56, 4, 0.4], 'Alarm!', 'A cell with a virus inside sends out a warning. The cells next door get ready to fight before the virus arrives.'],
  ['ybody', 'cold', [0.74, 1, 0.3], 'Antibodies', 'Antibodies are shaped like the letter Y. The tips stick to one kind of germ and mark it for the clean-up crew.'],
  ['again', 'cold', { p: [-22, -10, 4] }, 'Another cold?', 'Secret find! There are more than 150 kinds of the most common cold virus. That is one reason you can catch colds again and again.', 1],
  ['clot', 'mend', { p: [0, 14, -34] }, 'First, a clot', 'Right after a bone breaks, blood clumps up around it. That protects it and brings in helper cells.'],
  ['soft', 'mend', { p: [0, 0, 0] }, 'Soft bridge', 'After about a week, soft new bone joins the two ends. It is not strong enough to use yet.'],
  ['hard', 'mend', { p: [0, -14, 34] }, 'Hard bridge', 'Over the next weeks the soft part turns hard. That is why a cast stays on for so long.'],
  ['shape', 'mend', { p: [6, 2, 78] }, 'Finishing touches', 'Your body keeps shaping the new bone for months, or even years. It trims off the extra bits.'],
  ['quick', 'mend', { p: [40, 28, 6] }, 'Fast healers', 'Secret find! Kids’ bones heal faster than grown-ups’ bones.', 1],
  ['coat', 'spine', [0.14, 0, 0.1], 'Speedy coat', 'Many nerves wear a fatty coat called myelin. It makes messages go much faster.', 0, 0],
  ['cord', 'spine', { p: [0, 7, 104] }, 'Spinal cord', 'This bundle of nerves runs down inside your backbone. The bones around it keep it safe.', 0, 0],
  ['reflex', 'spine', [0.72, 0, 0.1], 'Quick, move!', 'For an ouch, your spinal cord can tell your arm to pull away before your brain even knows it hurts.', 0, 0],
  ['ouch', 'spine', [0.74, 0, 0.1], 'Now it hurts', 'The message reaches your brain a tiny bit later. That is when you say ouch!', 0, 1],
  ['pairs', 'spine', { p: [-9, -5, 108] }, 'Branches', 'Secret find! 31 pairs of nerves branch off the spinal cord. They reach your arms, legs and body.', 1, 0],
  ['tug', 'pull', [0.14, 0, 0.1], 'Tiny tuggers', 'Little arms on the thick ropes grab the thin ropes and pull. Lots of tiny pulls make one big move.'],
  ['calcium', 'pull', [0.38, 2, 0.3], 'Calcium', 'Calcium is the go signal. When it floods in, the ropes can grab each other. When it leaves, the muscle relaxes.'],
  ['onlypull', 'pull', [0.62, 4, 0.3], 'No pushing', 'Muscles can only pull. They never push! So they work in teams, one to bend and one to straighten.'],
  ['hundreds', 'pull', [0.82, 0, 0.1], 'So many muscles', 'You have more than 600 muscles.'],
  ['fuel', 'pull', { p: [15, 14, 20] }, 'Muscle fuel', 'Secret find! Every tiny tug uses up a bit of energy that came from your food.', 1],
  ['alive', 'root', { p: [0, -49, 48] }, 'Alive down here', 'Hair grows from the root, where new cells are made. The hair you can see is dead. That is why haircuts do not hurt.'],
  ['color', 'root', { p: [-17, -38, 70] }, 'Hair color', 'Color cells in the root paint each hair as it grows. When they wear out, the hair grows in gray.'],
  ['slow', 'root', { p: [0, -31, 122] }, 'Slow and steady', 'The hair on your head grows about half an inch a month.'],
  ['fall', 'root', { p: down(0.34, 13) }, 'Falling out', 'You lose about 50 to 100 hairs a day. Don’t worry, that is normal, and new ones grow.'],
  ['curl', 'root', { p: [19, -20, 62] }, 'Curly or straight?', 'Secret find! Cut a hair and look at the end. Straight hair is round. Curly hair is more of an oval.', 1],
];
const put = (c, a) => c.setRGB(a[0], a[1], a[2]);
export const TINT2 = {
  cavity: (c, x, y, z) => { const p = pit(x, z), n = noise3(x * 0.12, y * 0.12, z * 0.12); let k = mix([0.90, 0.84, 0.72], [0.80, 0.70, 0.52], cl(0.4 + n)); k = mix(k, [0.40, 0.22, 0.08], cl(1 - Math.abs(p - 0.16) / 0.16) * 0.85); k = mix(k, [0.70, 0.45, 0.14], cl((p - 0.25) * 4)); k = mix(k, [0.24, 0.10, 0.03], cl(n * 2.4) * cl((p - 0.3) * 4)); put(c, mix(k, [0.75, 0.10, 0.08], cl((-31 - y) / 7) * p)); },
  mend: (c, x, y, z) => { const b = boneD(x, y, z), i = cl(1.6 - Math.abs(b)), e = cl(1 - (Math.abs(x) - 13) / 7); put(c, mix([0.50, 0.07, 0.06], mix([0.88, 0.76, 0.56], [0.58, 0.12, 0.09], e * cl(0.6 + noise3(y * 0.3, z * 0.3, 1))), i)); },
};
