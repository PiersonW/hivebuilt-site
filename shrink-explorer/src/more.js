// More places: the senses and the brain, a scraped knee, bone, the inside of a cell, the liver and the kidneys.
// Same rules as zones.js. shape = a formula used instead of tubes (the tubes then only steer the guide light).
// links = side doors to another place. back = you can turn round and fly out again. need.n counts `word` things.
import { noise3 } from './util.js?v=6cce306';
const len = Math.hypot, exp = Math.exp, sm = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// the snail shell: two and a half turns, getting tighter and higher
const snail = [...Array(46)].map((_, i) => { const a = i / 45 * Math.PI * 5, R = 34 - 26 * a / (Math.PI * 5); return [-34 + R * Math.cos(a), -6 + 13 * a / (Math.PI * 2), 58 + R * Math.sin(a), 6.4 - 1.9 * i / 45]; });

// skin: a gentle dome with creases, pores and a deep scrape
export const PORES = [[-24, -58], [26, -34], [-34, 4], [36, 22], [-14, 34], [52, -70]];
export const skinH = (x, z) => { let h = -(x * x + (z - 20) ** 2) * 0.0019 + noise3(x * 0.03, 1, z * 0.03) * 7; const c = noise3(x * 0.055 + 40, 5, z * 0.055), e = noise3(x * 0.07, 9, z * 0.07 + 30); h -= 3.2 * exp(-c * c * 70) + 2 * exp(-e * e * 80); for (const [a, b] of PORES) { const q = (x - a) ** 2 + (z - b) ** 2; h += 1.6 * exp(-q / 60) - 9 * exp(-q / 9); } const w = scrape(x, z); return h * (1 - w * 0.6) - 30 * w; };
export const scrape = (x, z) => { const q = len(x / 27, (z - 100) / 44) + noise3(x * 0.09, 3, z * 0.09) * 0.22; const t = cl((1.08 - q) / 0.42); return t * t * (3 - 2 * t); };
const gyr = (x, y, z) => { const k = 1 / 7.6; return Math.sin(x * k) * Math.cos(y * k) + Math.sin(y * k) * Math.cos(z * k) + Math.sin(z * k) * Math.cos(x * k); };
export const NUC = [10, 4, 26];
const HOLES = [[0, 0, -1], [0, 0.94, -0.35], [0.8, -0.6, 0], [-0.7, 0.4, 0.6], [0.3, -0.5, 0.82], [-0.8, -0.55, -0.2]];
const cellD = (x, y, z) => { const a = x - NUC[0], b = y - NUC[1], c = z - NUC[2], r = len(a, b, c); let d = Math.abs(r - 23) - 1.5; for (const h of HOLES) { const t = a * h[0] + b * h[1] + c * h[2]; if (t > 0) d = sm(d, 4.4 - len(a - h[0] * t, b - h[1] * t, c - h[2] * t), 2); } return Math.min(d, 64 - len(x, y * 1.15, z) + noise3(x * 0.06, y * 0.06, z * 0.06) * 4); };

export const MORE = [
  { id: 'ear', group: 'Senses and brain', name: 'Ear', size: [4, 0.5], pilot: 'ship', h: 1.35, start: [0, 0, -52], yaw: 0, fog: [0x4a2a1c, 0.0115], light: [0xffe6cf, 2.1], bg: 0x2a160e, air: 1, exit: 'pass', to: 'brain', back: 'ear1',
    skin: { col: 0xe3a287, vein: 0xb04a44, glow: 0x4c1c10, bump: 0.5, scale: 0.05, veins: 0.3, wave: 0.05, rough: 0.32 },
    tubes: { canal: { p: [[0, 0, -64, 10], [0, 2, -46, 8.6], [3, 4, -28, 7.6], [2, 2, -10, 7.6], [0, 0, 4, 8.8]] }, middle: { p: [[0, 0, 4, 8.8], [0, 1, 20, 16], [0, 0, 34, 12], [0, -5, 46, 5.4], [0, -6, 58, 6.2]] }, snail: { p: snail }, throat: { p: [[8, -10, 22, 5], [16, -19, 21, 3.8], [24, -28, 19, 3.8]] },
      loop1: { p: [[3, -3, 52, 3.4], [13, 8, 50, 3], [17, 20, 51, 3], [11, 31, 53, 3], [1, 32, 55, 3], [-4, 22, 54, 3], [-1, 8, 52, 3], [0, -3, 53, 3.4]] }, loop2: { p: [[4, -5, 54, 3.4], [18, -4, 60, 3], [30, 2, 58, 3], [31, 8, 46, 3], [20, 8, 40, 3], [6, 0, 48, 3.2]] } },
    melt: 2.4, rough: 0.35, lane: ['canal', 'middle', 'snail'], places: [[0, 'Ear canal'], [[0, 0, 7], 'Middle ear'], [[0, -6, 56], 'Hearing snail'], [0.9, 'Middle of the snail']],
    goal: 'Fly through the ear and play the hearing hairs', links: [{ p: [23, -27, 19.2], r: 2.6, to: 'mouth', entry: 'eartube', say: 'fly down to the throat' }],
    entries: { ear1: { start: [0, 0, -52], hello: 'You flew into an ear. Listen! Sound is on its way in too.' }, ear2: { start: [0, 0, -52], hello: 'You flew into the other ear. Listen! Sound is on its way in too.' }, tube: { start: [18, -21.5, 20.5], yaw: -1.4, hello: 'You came up the ear tube, so you are behind the eardrum now.' } } },

  { id: 'eye', name: 'Eye', size: [2, 1], pilot: 'ship', h: 1.9, start: [0, 0, -42], yaw: 0, fog: [0x3a1410, 0.0075], light: [0xffe9da, 1.7], bg: 0x1c0806, exit: 'pass', to: 'brain', back: 'eye1', flow: 0,
    skin: { col: 0xb8503a, vein: 0x7a1218, glow: 0x3c0c06, bump: 0.35, scale: 0.03, veins: 0.7, wave: 0.04, rough: 0.35 },
    tubes: { front: { p: [[0, 0, -37, 17], [0, 0, -25, 17]] }, pupil: { p: [[0, 0, -25, 7], [0, 0, 4, 7]] }, ball: { p: [[0, 0, 50, 46]] }, nerve: { p: [[15, 0, 86, 7.4], [21, 0, 100, 6], [28, -2, 116, 5.4], [36, -4, 134, 5.4], [44, -4, 150, 5.4]] } }, via: { mid: [[0, 0, 4, 7], [0, 1, 30, 26], [6, 0, 62, 30], [15, 0, 86, 7]] },
    melt: 4, rough: 0.5, lane: ['front', 'pupil', 'mid', 'nerve'], places: [[0, 'Front of the eye'], [[0, 0, -12], 'Pupil'], [[0, 0, 8], 'Inside the eyeball'], [[16, 0, 90], 'Optic nerve']],
    goal: 'Find the picture at the back, then the nerve', entries: { eye1: { start: [0, 0, -42], hello: 'You are inside an eye! That black hole ahead is the pupil. Fly through it.' }, eye2: { start: [0, 0, -42], hello: 'You are inside the other eye! That black hole ahead is the pupil. Fly through it.' } } },

  { id: 'brain', name: 'Brain', size: [0.03, 0.02], sz: 'smaller than a nerve cell', pilot: 'ship', open: 1, h: 2.3, start: [0, 0, -96], yaw: 0, fog: [0x140f34, 0.0115], light: [0xcfd4ff, 1.35], bg: 0x0a0820, exit: 'pass', to: 'outside', toEntry: 'wave', need: { n: 6 }, word: 'nerve cells to wake up', done: 'Message sent! The brain just told an arm to wave.',
    skin: { col: 0x6a5a9c, vein: 0xd070a0, glow: 0x1c1448, bump: 0.7, scale: 0.035, veins: 0.5, wave: 0.12, rough: 0.4 },
    tubes: { hall: { p: [[0, 0, -108, 22], [6, 4, -64, 30], [-8, -4, -16, 33], [9, 5, 34, 33], [0, 0, 84, 28], [0, 0, 116, 14], [0, 0, 134, 9]] } }, melt: 5, rough: 1.4, lane: ['hall'], places: [[0, 'Nerve cell forest']],
    goal: 'Carry the spark to 6 nerve cells', hello: 'Each of these is a nerve cell. Fly close to pass on a message: "Wave your hand!"' },

  { id: 'skin', group: 'Skin, bone and cells', name: 'Scraped knee', size: [0.1, 0.1], sz: 'as thin as a hair', pilot: 'ship', h: 2.2, start: [0, 20, -96], yaw: 0, fog: [0xa4c4d4, 0.0042], light: [0xfff3e0, 3.2], bg: 0x9cc0d4, far: 1500, sky: 1, exit: 'shrink', to: 'battle', back: 'knee',
    skin: { col: 0xffffff, vein: 0xb86a58, glow: 0x2c120a, bump: 0.45, scale: 0.06, veins: 0.04, rough: 0.5, skin: 0.4 }, shape: (x, y, z) => Math.min((y - skinH(x, z)) * 0.72, 112 - Math.abs(x), z + 124, 172 - z, 62 - y), shell: (x, y, z) => (y - skinH(x, z)) * 0.72, box: [[-108, -62, -118], [108, 30, 166]],
    tubes: { path: { p: [[0, 22, -112, 9], [8, 18, -70, 9], [-6, 16, -20, 9], [0, 15, 30, 9], [0, 8, 66, 8], [0, -14, 90, 8], [0, -23, 104, 7]] } }, lane: ['path'], places: [[0, 'Skin'], [0.72, 'Edge of the scrape'], [0.88, 'Inside the scrape']],
    goal: 'Cross the skin and dive into the scrape', hello: 'This is a knee! Those giant poles are leg hairs, and that red canyon ahead is a scrape.', links: [{ p: [20, 3, 52], r: 3.4, to: 'cell', say: 'shrink into a skin cell', style: 'shrink' }, { p: [21, 5, -66], r: 3.2, to: 'root', say: 'slide down to the root of this hair' }] },

  { id: 'battle', name: 'Germ battle', size: [0.012, 0.012], pilot: 'white', open: 1, h: 2.2, start: [0, 0, -70], yaw: 0, fog: [0x4c0f12, 0.0125], light: [0xffd8c8, 2.0], bg: 0x2a0608, exit: 'pass', to: 'bone', need: { n: 12 }, word: 'germs to gobble', done: 'You did it! The scrape is clean and the hole is plugged.', flow: 1.5, cells: 60,
    skin: { col: 0xc8544a, vein: 0xf0a088, glow: 0x4a0a0c, bump: 0.8, scale: 0.045, veins: 0.4, wave: 0.2, beat: 0.15, rough: 0.3 },
    tubes: { main: { p: [[0, 0, -76, 20], [0, 0, -36, 30], [0, 2, 16, 35], [0, 0, 62, 26]] }, hole: { p: [[0, 30, 4, 11], [0, 52, 4, 13]] }, out: { p: [[0, 0, 62, 22], [0, -6, 94, 10], [0, -8, 124, 8]] } }, melt: 7, rough: 1.8, lane: ['main', 'out'], places: [[0, 'Inside the scrape'], [0.8, 'Small vein']],
    goal: 'Gobble 12 germs', hello: 'You are a white blood cell now! Germs got in through the scrape. Bump into them to gobble them up.' },

  { id: 'bone', name: 'Inside a bone', size: [0.05, 0.03], sz: 'as thin as a hair', pilot: 'ship', open: 1, h: 1.9, start: [0, 0, -92], yaw: 0, fog: [0x54201c, 0.0125], light: [0xffe8d4, 2.2], bg: 0x2c0e0c, exit: 'pass', to: 'load', need: { n: 6 }, word: 'new red cells to help', done: 'Six new red blood cells, ready for work! Follow them into the blood.', links: [{ p: [-10, 7, -26], r: 2.6, to: 'mend', say: 'visit a broken bone' }],
    skin: { col: 0xffffff, vein: 0xb03a34, glow: 0x3c120e, bump: 0.55, scale: 0.07, veins: 0.25, wave: 0.02, rough: 0.5 },
    shape: (x, y, z, base) => Math.min(sm(base, (gyr(x, y, z) + 0.42) * 4.6, 4), 46 - len(x, y * 1.15) + noise3(x * 0.05, y * 0.05, z * 0.05) * 5, z + 106, 134 - z), box: [[-52, -46, -108], [52, 46, 136]],
    tubes: { path: { p: [[0, 0, -104, 8.5], [6, 4, -66, 7.6], [-10, 8, -26, 7.6], [-8, -8, 14, 7.6], [10, -4, 52, 7.6], [4, 2, 90, 7.8], [0, 0, 130, 8]] } }, melt: 3, rough: 0, lane: ['path'], places: [[0, 'Spongy bone'], [0.4, 'Bone marrow'], [0.9, 'Into the blood']],
    goal: 'Help 6 new red blood cells', hello: 'Bones are not solid inside. This spongy maze is where new blood is made.' },

  { id: 'cell', name: 'Inside a cell', size: [0.0006, 0.0006], sz: 'far smaller than a germ', pilot: 'ship', open: 1, h: 2.0, start: [0, 0, -52], yaw: 0, fog: [0x0e3440, 0.0092], light: [0xd8f6ff, 1.9], bg: 0x082028, exit: 'pass', to: 'outside', toEntry: 'start', need: { n: 6 }, word: 'power stations to switch on', done: 'Full power! Now fly through a hole into the nucleus.',
    skin: { col: 0xffffff, vein: 0x7fd8e8, glow: 0x0c3038, bump: 0.4, scale: 0.05, veins: 0.25, wave: 0.15, rough: 0.3 }, shape: cellD, box: [[-70, -62, -70], [70, 62, 70]],
    tubes: { path: { p: [[0, 0, -58, 8], [-6, -2, -38, 8], [4, 2, -18, 6], [10, 4, 0, 4.4], [10, 4, 14, 6], [10, 4, 26, 8], [10, 4, 42, 8]] } }, lane: ['path'], places: [[0, 'Inside a cell'], [0.6, 'Nucleus']],
    goal: 'Switch on 6 power stations', hello: 'You shrank again, right into a living cell. It is as busy as a city in here.' },

  { id: 'liver', group: 'Cleaning crew', name: 'Liver', size: [0.02, 0.02], sz: 'as thin as a hair', pilot: 'ship', h: 1.5, start: [0, 0, -86], yaw: 0, fog: [0x431410, 0.0135], light: [0xffdcc4, 2.0], bg: 0x240806, exit: 'pass', to: 'kidney', need: { n: 8 }, word: 'bits of junk to clean up', done: 'Nice and clean! Leftover waste rides the blood to the kidneys.', flow: 3,
    skin: { col: 0xa8483a, vein: 0xe8a068, glow: 0x40100a, bump: 0.8, scale: 0.05, veins: 0.35, wave: 0.12, rough: 0.28 },
    tubes: { a: { p: [[0, 0, -94, 8.5], [0, 3, -62, 8]] }, b1: { p: [[0, 3, -62, 8], [20, 9, -36, 7], [28, 4, 0, 7], [18, -2, 30, 7], [0, 0, 52, 8.5]] }, b2: { p: [[0, 3, -62, 8], [-20, -5, -38, 7], [-28, -6, -4, 7], [-18, 2, 28, 7], [0, 0, 52, 8.5]] }, b3: { p: [[0, 3, -62, 8], [0, 18, -34, 6.6], [2, 24, 0, 6.6], [0, 14, 32, 7], [0, 0, 52, 8.5]] }, x1: { p: [[28, 4, 0, 5.6], [14, 16, 0, 5], [2, 24, 0, 5.6]] }, x2: { p: [[-28, -6, -4, 5.6], [-12, -10, 8, 5], [6, -8, 10, 5], [22, 0, 22, 5.6]] }, c: { p: [[0, 0, 52, 9], [0, 4, 80, 9.5], [0, 0, 112, 9.5]] } },
    melt: 3, rough: 0.7, lanes: [['a', 'b1', 'c'], ['a', 'b2', 'c'], ['a', 'b3', 'c']], places: [[0, 'Liver'], [0.8, 'Center vein']],
    goal: 'Push 8 bits of junk into the liver cells', hello: 'The liver cleans your blood. Catch the spiky purple junk and it goes into the wall.' },

  { id: 'kidney', name: 'Kidney', size: [0.05, 2], pilot: 'ship', h: 1.5, start: [0, -13, -74], yaw: 0, fog: [0x5a3414, 0.0115], light: [0xffeccc, 2.1], bg: 0x2e1a08, exit: 'finish', flow: 9,
    skin: { col: 0xe0a070, vein: 0xb04a38, glow: 0x4c280a, bump: 0.45, scale: 0.05, veins: 0.35, wave: 0.12, rough: 0.2 },
    tubes: { cup: { p: [[0, 0, -72, 21]] }, slide: { p: [[0, 0, -52, 7.5], [0, 2, -38, 6.6], [16, 6, -26, 6.4], [21, -4, -10, 6.4], [3, -9, 2, 6.4], [-14, 0, 12, 6.4], [-10, 12, 28, 6.4], [6, 8, 42, 6.4], [13, -14, 54, 6.2], [13, -44, 62, 6.2], [15, -64, 74, 6.2], [21, -66, 88, 6.2], [27, -44, 98, 6.2], [29, -16, 108, 6.6], [26, -4, 124, 7.2], [16, -10, 144, 7]] }, pipe: { p: [[16, -10, 144, 6.6], [6, -26, 166, 6.2], [0, -36, 186, 6.4]] }, bag: { p: [[0, -46, 214, 27]] }, out: { p: [[0, -66, 234, 7], [0, -80, 248, 5.8], [0, -94, 262, 5.8], [0, -106, 276, 5.8]] } }, via: { start: [[0, -13, -82, 10], [2, -14, -64, 8], [0, 0, -52, 7.5]], mid: [[0, -36, 186, 6.4], [0, -46, 212, 20], [0, -66, 234, 7]] },
    melt: 3.5, rough: 0.4, lane: ['start', 'slide', 'pipe', 'mid', 'out'], places: [[0, 'Blood filter'], [[0, 0, -50], 'Water slide'], [[16, -10, 144], 'Pipe to the bladder'], [[0, -42, 200], 'Bladder'], [[0, -68, 236], 'Way out']],
    goal: 'Ride the slide to the bladder', hello: 'Blood gets filtered here. The clean part goes back, and the leftovers become pee. Hold on, this is a water slide!', end: ['Out with the pee', 'You were filtered out of the blood, rode the water slide through the kidney, and waited at the bladder door. A real kidney has about a million of those filters. Flush!'] },
];

export const MORE_FINDS = [
  ['wax', 'ear', { p: [-3, 6, -36] }, 'Earwax', 'Earwax catches dust and dirt, then slowly carries it out of your ear. Most ears clean themselves.'],
  ['drum', 'ear', { p: [4, 2, 1] }, 'Eardrum', 'Sound makes this thin skin shake. The shaking carries the sound deeper into your ear.'],
  ['stirrup', 'ear', { p: [4, 6, 36] }, 'Stirrup', 'Three tiny bones pass the shaking along. The stirrup is the smallest bone in your whole body.'],
  ['notes', 'ear', [0.62, 0, 0.1], 'High to low', 'High sounds shake the start of the snail and low sounds shake the far end. Fly along it and listen!'],
  ['hears', 'ear', [0.84, 0, 0.1], 'Hearing hairs', 'Very loud noise can destroy these tiny hair cells, and they do not grow back. Protect your ears!'],
  ['dizzy', 'ear', { p: [8, 31.5, 54] }, 'Balance loop', 'Secret find! Liquid in these loops feels you turn. Spin around and stop, and it keeps moving. That makes you dizzy.', 1],
  ['pupil', 'eye', { p: [0, 5, -17] }, 'Pupil', 'The black dot in your eye is really a hole. The colored ring around it makes it smaller in bright light.'],
  ['lens', 'eye', { p: [0, -5, 11] }, 'Lens', 'This clear lens changes shape to help you see things that are near or far away.'],
  ['upside', 'eye', { p: [-8, 6, 74] }, 'Upside-down picture', 'The picture at the back of your eye is upside down! Your brain makes sense of it for you.'],
  ['cones', 'eye', { p: [-24, -20, 78] }, 'Rods and cones', 'Cone cells see color. Rod cells see in dim light, but not in color. That is why everything looks gray at night.'],
  ['blind', 'eye', { p: [12, 5, 82] }, 'Blind spot', 'The nerve leaves the eye here, so there is nothing to see with. Everyone has a blind spot in each eye.'],
  ['floater', 'eye', { p: [26, 24, 42] }, 'Floaters', 'Secret find! Tiny clumps in the jelly cast shadows. They look like little squiggles drifting past.', 1],
  ['billions', 'brain', [0.16, 0.5, 0.3], 'Nerve cells', 'Your brain has about 86 billion nerve cells. That is more than ten for every person on Earth.'],
  ['fast', 'brain', [0.42, 2.5, 0.3], 'Super speed', 'The fastest nerve signals zip along at more than 250 miles an hour.'],
  ['gap', 'brain', [0.60, 4.5, 0.35], 'Tiny gap', 'Most nerve cells do not quite touch. Chemicals carry the message across a tiny gap.'],
  ['hungry', 'brain', [0.80, 1.5, 0.3], 'Hungry brain', 'Your brain is only a small part of your weight, but it uses about one fifth of your energy.'],
  ['nopain', 'brain', { p: [-26, 14, -14] }, 'No ouch', 'Secret find! The brain itself cannot feel pain. Headaches come from the parts around it.', 1],
  ['hair', 'skin', { p: [14, 12, -62] }, 'Goosebumps', 'A tiny muscle is attached to each hair. When it pulls, the hair stands up and you get a goosebump.'],
  ['pore', 'skin', { p: [-34, 6, 4] }, 'Sweat pore', 'You have millions of these. Sweat comes out and cools you down as it dries.'],
  ['flake', 'skin', { p: [-16, 8, -22] }, 'Skin flakes', 'The top of your skin is made of dead cells. Thousands of them fall off every day, and new ones take their place.'],
  ['scab', 'skin', { p: [-14, 0, 78] }, 'Scab', 'A scab is a bandage made by your body. It is blood that has clumped together and dried out.'],
  ['skinbugs', 'skin', { p: [58, 2, -10] }, 'Living on you', 'Secret find! Tiny living things live all over your skin. Many of them help keep bad germs away.', 1],
  ['first', 'battle', { p: [10, 4, -40] }, 'First to arrive', 'Your kind of white blood cell is usually the first to reach a cut. It eats germs whole.'],
  ['net', 'battle', { p: [0, 25, 4] }, 'Sticky net', 'Platelets clump together, and threads called fibrin hold them in place. Together they plug the hole.'],
  ['hot', 'battle', { p: [-22, -8, 20] }, 'Hot and puffy', 'Cells and liquid rush to a cut to help. That can make it swell up and feel warm.'],
  ['pus', 'battle', { p: [16, -20, 44] }, 'Pus', 'Secret find! Pus is mostly dead white blood cells that were fighting germs. Gross, but heroic.', 1],
  ['sponge', 'bone', [0.14, 0, 0.1], 'Spongy bone', 'These thin struts work like the beams in a building. They keep bones strong without making them heavy.'],
  ['marrow', 'bone', [0.42, 0, 0.1], 'Bone marrow', 'This soft red stuff makes red blood cells, white blood cells and platelets, all from the same kind of starter cell.'],
  ['spit', 'bone', [0.70, 0, 0.1], 'Out it goes', 'A new red blood cell pushes out its own nucleus before it starts work.'],
  ['babies', 'bone', { p: [-22, 6, 40] }, 'Baby bones', 'Secret find! Babies have about 300 bones. Some of them join together, so grown-ups have 206.', 1],
  ['power', 'cell', { p: [-30, 8, -14] }, 'Power stations', 'These are mitochondria. They turn food into energy the cell can use. Many cells have hundreds of them.'],
  ['walker', 'cell', { p: [20, -22, -28] }, 'Tiny walker', 'This is a real thing! It walks along a track with a big bag on its back, taking close to 100 steps a second.'],
  ['builder', 'cell', { p: [-26, -18, 22] }, 'Protein builders', 'The little dots are ribosomes. They follow instructions from your DNA to build the parts you are made of.'],
  ['dna', 'cell', { p: [10, 10, 22] }, 'DNA', 'DNA holds the instructions for building you. Stretch out all of it from one cell and it would be about six feet long.'],
  ['bubble', 'cell', { p: [36, 24, 12] }, 'Delivery bubble', 'Secret find! Cells pack things into little bubbles and send them where they need to go.', 1],
  ['jobs', 'liver', [0.10, 0, 0.1], 'Busy liver', 'Your liver has more than 500 jobs. Cleaning your blood is just one of them.', 0, 0],
  ['sugar', 'liver', [0.45, 0, 0.1], 'Sugar store', 'The liver saves extra sugar after you eat. It lets the sugar out again when you need energy.', 0, 0],
  ['regrow', 'liver', [0.45, 0, 0.1], 'It grows back', 'If part of a healthy liver is removed, the rest can grow back. That is how someone can share a piece of theirs.', 0, 1],
  ['brown', 'liver', [0.45, 0, 0.1], 'Why poop is brown', 'Secret find! Old red blood cells get taken apart. Gut bacteria turn the leftovers into the brown color in poop.', 1, 2],
  ['million', 'kidney', { p: [11, -9, -80] }, 'A million filters', 'This knot of tiny blood vessels is a filter. Each of your kidneys has about a million of them.'],
  ['back', 'kidney', { p: [-14, 2, 13] }, 'Taking water back', 'Kidneys filter about 150 quarts a day, but almost all of it goes back. Only one or two quarts become pee.'],
  ['stone', 'kidney', { p: [27, -5, 122] }, 'Kidney stone', 'Sometimes minerals and salts in pee stick together and make a hard little stone.'],
  ['full', 'kidney', { p: [-10, -38, 212] }, 'Bladder', 'A grown-up’s bladder can hold about two cups. As it fills, nerves tell the brain it is time to go.'],
  ['yellow', 'kidney', { p: [15, -58, 218] }, 'Why pee is yellow', 'Secret find! The yellow color comes from old red blood cells. Gut bacteria help make it.', 1],
];
// colours for the formula-made walls
const paintTo = (c, a) => c.setRGB(a[0], a[1], a[2]);
export const TINT = {
  skin: (c, x, y, z) => { const w = scrape(x, z), n = noise3(x * 0.12, 2, z * 0.12); let k = mix([0.80, 0.42, 0.25], [0.70, 0.33, 0.19], cl(0.5 + n)); k = mix(k, [0.78, 0.2, 0.13], cl(w * 5)); k = mix(k, [0.34, 0.015, 0.02], cl((w - 0.35) * 2.2)); for (const [a, b] of PORES) k = mix(k, [0.36, 0.12, 0.08], cl(1.3 - len(x - a, z - b) / 3.6)); paintTo(c, k); },
  bone: (c, x, y, z) => { const m = cl(0.5 + noise3(x * 0.06, y * 0.06, z * 0.06) * 1.6) * cl((z + 80) / 50); paintTo(c, mix([0.86, 0.70, 0.50], [0.52, 0.06, 0.05], m)); },
  cell: (c, x, y, z) => { const r = len(x - NUC[0], y - NUC[1], z - NUC[2]); paintTo(c, r < 27 ? mix([0.34, 0.14, 0.62], [0.55, 0.26, 0.75], cl(0.5 + noise3(x * 0.2, y * 0.2, z * 0.2))) : [0.10, 0.44, 0.50]); },
};
