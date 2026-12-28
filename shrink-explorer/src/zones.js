// Every place, in order: nine for breathing and blood, three for the food trip, then the ones in more.js and more2.js, then the garden. Shapes are lists of [x, y, z, radius].
// Forward is +z. lane = which tubes the current and the guide light follow. places = [how far along the lane 0..1 (or a point), name].
// A place can have several routes (lanes): laneInfo gives each one its goal, place names and where its ring leads. entries = ways to start there.
import { MORE, MORE_FINDS } from './more.js?v=6cce306'; import { MORE2, MORE2_FINDS } from './more2.js?v=6cce306';
const v = (x, y, z) => [x, y, z];
// a bunch of round bubbles around a point (air sacs)
const bunch = (n, x, y, z, R, r, k = 0) => Object.fromEntries([...Array(n)].map((_, i) => { const a = i * 2.39996 + k, h = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - h * h); return [`b${x}_${y}_${z}_${i}`, { p: [[x + Math.cos(a) * q * R, y + h * R, z + Math.sin(a) * q * R, r * (0.85 + 0.3 * ((i * 7) % 5) / 5)]] }]; }));

const heart = (left) => ({
  tubes: {
    in: { p: [[-30, 10, -110, 9], [-22, 8, -80, 9], [-8, 4, -52, 10], [0, 2, -34, 12]] }, atrium: { p: [[0, 2, -26, 17], [0, 0, -8, 20], [0, 0, 6, 15]] }, gate1: { p: [[0, 0, 6, 11], [0, 0, 20, 10.5]] },
    ventricle: { p: [[0, -1, 26, 14], [2, -6, 44, 24], [4, -10, 62, 22], [4, -14, 78, 12]] }, gate2: { p: [[4, 6, 50, 12], [8, 24, 62, 10], [10, 36, 74, 9.5]] }, out: { p: [[10, 36, 74, 9.5], [10, 50, 96, 10.5], [4, 58, 124, 11], [-12, 56, 156, 10.5], [-22, 48, 190, 10]] },
  }, lane: ['in', 'atrium', 'gate1', 'ventricleIn', 'gate2', 'out'], via: { ventricleIn: [[0, 0, 20, 10], [2, -4, 36, 20], [4, 6, 50, 12]] }, left,
});

// one side of the nose (k = 1 or -1): a tall narrow slot made of three tubes, with an outer wall for the shelves
const nose = (k) => ({
  ['nose' + k]: { p: [[8 * k, 27, -14, 7], [9 * k, 30, -4, 6.4], [10 * k, 34, 10, 6], [10 * k, 35, 26, 6], [10 * k, 35, 40, 6], [7 * k, 34, 52, 6.6], [0, 30, 62, 8.6], [0, 16, 67, 9], [0, 2, 67, 9.4], [0, -9, 64, 9.4], [0, -17, 66, 8.5]] },
  ['mid' + k]: { p: [[10 * k, 40, 4, 4.8], [10 * k, 44.5, 14, 5.2], [10 * k, 45, 28, 5.4], [9 * k, 42, 46, 5]] }, ['top' + k]: { p: [[8.6 * k, 50, 13, 4.4], [8.6 * k, 52.5, 26, 5], [8.6 * k, 50, 39, 4.4]] },
});
const shelves = (k) => [{ c: v(16.5 * k, 39, 26), r: [6.6, 2.7, 17] }, { c: v(17 * k, 48, 27), r: [5.6, 2, 12] }];
const LUNG = 'Fly down the airway to the lungs';

export const ZONES = [
  { id: 'mouth', name: 'Nose, mouth and throat', size: [5, 1.2], pilot: 'ship', h: 1.5, start: [0, 2, -3], yaw: 0, fog: [0x4a1a1c, 0.011], light: [0xffe2cf, 2.0], bg: 0x2a0c0e,
    skin: { col: 0xe08a83, vein: 0xa02a38, glow: 0x4a0f12, bump: 0.75, scale: 0.045, veins: 0.42, wave: 0.10, rough: 0.27 },
    tubes: {
      mouth: { p: [[0, 1, -8, 10], [0, 1, 4, 16], [0, 2, 18, 17], [0, 2, 32, 14], [0, -2, 46, 11], [0, -9, 57, 10], [0, -17, 66, 8.5]] },
      air: { p: [[0, -17, 66, 8.5], [0, -28, 76, 7], [0, -38, 88, 7.5]] }, windpipe: { p: [[0, -38, 88, 7.5], [0, -48, 106, 9], [2, -60, 134, 9.5], [0, -74, 166, 9.5], [-3, -88, 198, 9.5], [0, -98, 226, 9]], rib: [1.0, 7] },
      food: { p: [[0, -17, 66, 8], [0, -15.5, 78, 6.6], [0, -16, 94, 6.2], [0, -20, 114, 6.2], [0, -27, 136, 6.2], [0, -33, 152, 6.4]] },
      ...nose(1), ...nose(-1), sinus: { p: [[13, 44, 27, 3], [21, 45, 27, 2.9], [27, 43, 27, 4]] }, sinusRoom: { p: [[34, 41, 27, 9]] }, ear: { p: [[5, 21, 67, 4], [12, 23, 68, 2.8], [18, 26, 68, 2.4]] },
    }, solids: [{ c: v(0, -15, 12), r: [11, 9, 24] }, ...shelves(1), ...shelves(-1)], melt: 5, rough: 0.7, exit: 'pass', air: 1, links: [{ p: [16, 25.2, 68], r: 2.2, to: 'ear', entry: 'tube', say: 'fly up to the ear' }, { p: [11.6, -3.4, 16], r: 2, to: 'cavity', say: 'shrink into a sore tooth', style: 'shrink' }, { p: [10, 35, 34], r: 2.6, to: 'cold', say: 'shrink down to fight a cold', style: 'shrink' }],
    lanes: [['mouth', 'air', 'windpipe'], ['nose1', 'air', 'windpipe'], ['nose-1', 'air', 'windpipe'], ['mouth', 'food']],
    laneInfo: [
      { goal: LUNG, to: 'lungs', places: [[0, 'Mouth'], [0.21, 'Throat'], [0.31, 'Voice box'], [0.40, 'Windpipe']] },
      ...[1, 2].map(() => ({ goal: 'Fly through the nose and down to the lungs', to: 'lungs', places: [[0, 'Nostril'], [[9, 32, 6], 'Nose'], [[0, 30, 62], 'Back of the nose'], [[0, -7, 65], 'Throat'], [[0, -28, 76], 'Voice box'], [[0, -46, 102], 'Windpipe']] })),
      { goal: 'Follow the food tube to the stomach', to: 'stomach', places: [[0, 'Mouth'], [[0, -8, 56], 'Throat'], [[0, -15.5, 78], 'Food tube']] },
    ],
    entries: {
      mouth: { lane: 0, start: [0, 2, -3], hello: 'You are the size of a grain of rice, and you just flew into a mouth.' },
      nose: { lane: 1, start: [8.6, 28, -9], hello: 'You are the size of a grain of rice, and you just flew up a nostril. Mind the hairs!' },
      nose2: { lane: 2, start: [-8.6, 28, -9], hello: 'You are the size of a grain of rice, and you just flew up a nostril. Mind the hairs!' },
      molar: { lane: 0, start: [7, 0, 16], yaw: -0.5, hello: 'All fixed! You are back in the mouth. The throat is straight ahead.' },
      eartube: { lane: 1, start: [11, 22.6, 67.8], yaw: -1.57, hello: 'The ear tube brought you out at the back of the nose. The throat is just below.' },
      food: { lane: 3, start: [0, 2, -3], hello: 'Follow a bite of food. It is about to be swallowed, and so are you!' },
    } },

  { id: 'lungs', name: 'Lungs', size: [1.2, 0.08], pilot: 'ship', h: 1.35, start: [0, 0, -34], yaw: 0, fog: [0x57262a, 0.013], light: [0xffe4d6, 1.9], bg: 0x35151a,
    skin: { col: 0xeaa29b, vein: 0xb03a4a, glow: 0x55161a, bump: 0.55, scale: 0.05, veins: 0.6, wave: 0.12, rough: 0.3 },
    tubes: {
      top: { p: [[0, 0, -40, 9.5], [0, 0, -20, 9.5], [0, 0, 2, 9.5]], rib: [0.9, 7] },
      R: { p: [[0, 0, 0, 9], [-14, -4, 18, 8], [-28, -10, 40, 7]], rib: [0.6, 6] }, L: { p: [[0, 0, 0, 8.5], [18, -2, 16, 7], [38, -6, 34, 6.2]], rib: [0.6, 6] },
      R1: { p: [[-28, -10, 40, 6.6], [-30, -20, 62, 5.4], [-24, -28, 84, 4.4], [-26, -30, 100, 4]] }, R2: { p: [[-28, -10, 40, 6.4], [-46, -4, 56, 5.2], [-60, 4, 76, 4.2], [-64, 8, 92, 4]] },
      L1: { p: [[38, -6, 34, 6], [44, -16, 56, 5], [40, -26, 78, 4.3], [42, -30, 94, 4]] }, L2: { p: [[38, -6, 34, 6], [56, 2, 48, 5], [66, 12, 68, 4.2], [66, 16, 84, 4]] },
      ...bunch(11, -26, -30, 111, 7.5, 5.6), ...bunch(9, -64, 9, 101, 7, 5.4, 1), ...bunch(11, 42, -31, 105, 7.5, 5.6, 2), ...bunch(9, 66, 17, 94, 7, 5.4, 3),
      c1: { p: [[-26, -30, 111, 7]] }, c2: { p: [[-64, 9, 101, 6.5]] }, c3: { p: [[42, -31, 105, 7]] }, c4: { p: [[66, 17, 94, 6.5]] },
    }, melt: 2.4, rough: 0.35, lanes: [['top', 'R', 'R1', 'c1'], ['top', 'R', 'R2', 'c2'], ['top', 'L', 'L1', 'c3'], ['top', 'L', 'L2', 'c4']],
    places: [[0, 'Windpipe'], [0.26, 'Bronchus'], [0.58, 'Bronchioles'], [0.90, 'Air sacs']], exit: 'shrink', air: 1,
    goal: 'Pick a branch and find the air sacs at the end', hello: 'The windpipe splits in two. Any branch works. Pick one!' },

  { id: 'sac', name: 'Inside an air sac', size: [0.002, 0.0005], pilot: 'ship', h: 2.0, start: [0, 0, -30], yaw: 0, fog: [0x6a2a30, 0.009], light: [0xffeae0, 1.7], bg: 0x42181e,
    skin: { col: 0xf0b3aa, vein: 0xd8283a, glow: 0x6a1a20, bump: 0.4, scale: 0.028, veins: 0.75, wave: 0.35, rough: 0.2, net: 0.55 },
    tubes: { main: { p: [[0, 0, -34, 26], [0, 0, 0, 38], [0, 0, 30, 30]] }, ...bunch(14, 0, 0, 0, 36, 15), wall: { p: [[14, -6, 30, 16], [22, -10, 52, 11], [26, -12, 66, 8]] } }, melt: 5, rough: 0.8, lane: ['main', 'wall'],
    places: [[0, 'Air sac'], [0.72, 'The thinnest wall']], exit: 'cross', air: 1,
    goal: 'Follow the oxygen to the thinnest wall', hello: 'You are now smaller than a speck of dust. Those glowing pairs are oxygen.' },

  { id: 'load', name: 'Lung capillary', size: [0.008, 0.008], pilot: 'cell', h: 1.15, start: [0, 0, -86], yaw: 0, fog: [0x5a0f12, 0.017], light: [0xffd2c4, 1.9], bg: 0x380608,
    skin: { col: 0xdc6a5c, vein: 0xf09a86, glow: 0x5c0c10, bump: 0.45, scale: 0.06, veins: 0.3, wave: 0.10, beat: 0.12, rough: 0.3 },
    tubes: { a: { p: [[0, 0, -92, 7.5], [4, 2, -66, 6.5], [-8, -2, -40, 6.2], [-4, -8, -14, 6.2]] }, b1: { p: [[-4, -8, -14, 6], [10, -2, 6, 5.6], [18, 6, 30, 5.6], [6, 4, 54, 6]] }, b2: { p: [[-4, -8, -14, 6], [-18, -12, 8, 5.6], [-20, -4, 32, 5.6], [6, 4, 54, 6]] }, c: { p: [[6, 4, 54, 6.4], [12, 2, 78, 7], [4, -4, 104, 8], [0, -4, 122, 9]] } },
    melt: 3, rough: 0.4, lanes: [['a', 'b1', 'c'], ['a', 'b2', 'c']], flow: 6, cells: 80, o2: 14,
    places: [[0, 'Lung capillary'], [0.8, 'Small vein']], exit: 'pass', need: { o2: 8 }, mission: 1,
    goal: 'Pick up 8 loads of oxygen', hello: 'You are a red blood cell now! The body has a job for you: carry oxygen.' },

  { id: 'left', name: 'Left side of the heart', size: [0.008, 0.008], pilot: 'cell', h: 1.7, start: [-29, 10, -104], yaw: 0.2, fog: [0x5c0d10, 0.0095], light: [0xffc9b8, 2.0], bg: 0x320507,
    skin: { col: 0xc94a40, vein: 0xf0a590, glow: 0x520a0c, bump: 0.95, scale: 0.034, veins: 0.42, wave: 0.05, beat: 0.85, rough: 0.27 }, ...heart(true), melt: 6, rough: 1.0, flow: 9, cells: 210, bright: 1,
    places: [[0, 'Pulmonary vein'], [0.24, 'Left atrium'], [0.41, 'Left ventricle'], [0.60, 'Aorta']], exit: 'pass', mission: 1,
    goal: 'Ride through the heart. Wait for each valve to open', hello: 'Hear that? You are about to go through a beating heart.' },

  { id: 'artery', name: 'Artery', size: [0.008, 0.008], pilot: 'cell', h: 1.5, start: [0, 0, -112], yaw: 0, fog: [0x5a0e10, 0.0115], light: [0xffcdbc, 1.9], bg: 0x340608,
    skin: { col: 0xd4584a, vein: 0xf4b09a, glow: 0x560c0e, bump: 0.55, scale: 0.042, veins: 0.35, wave: 0.04, beat: 0.6, rough: 0.26 },
    tubes: { a: { p: [[0, 0, -120, 11], [6, 4, -80, 11], [-10, -2, -40, 10.5], [-4, -10, 0, 10]] }, leg: { p: [[-4, -10, 0, 9], [14, -20, 34, 8.4], [22, -34, 70, 7.6], [10, -44, 106, 7], [0, -48, 138, 6.6]] }, rest: { p: [[-4, -10, 0, 9], [-26, -2, 28, 7.4], [-42, 6, 54, 6], [-52, 8, 74, 5]] } },
    melt: 4, rough: 0.5, lane: ['a', 'leg'], flow: 15, pulse: 1, cells: 190, whites: 3, germs: 3, platelets: 40, bright: 1,
    places: [[0, 'Artery'], [0.5, 'Leg artery'], [0.85, 'Arteriole']], side: 'Resting branch', exit: 'pass', mission: 1,
    goal: 'Find the running leg muscle that needs oxygen', hello: 'Full speed! The heart just pushed you into an artery.' },

  { id: 'muscle', name: 'Leg muscle', size: [0.008, 0.008], pilot: 'cell', h: 1.2, start: [0, 0, -100], yaw: 0, fog: [0x4c0d12, 0.0155], light: [0xffc4b4, 1.8], bg: 0x2a0508,
    skin: { col: 0xc8564e, vein: 0x74121c, glow: 0x480a0e, bump: 0.6, scale: 0.055, veins: 0.4, wave: 0.12, beat: 0.1, rough: 0.33 },
    tubes: { a: { p: [[0, 0, -108, 8], [-6, 2, -78, 7.4], [4, 4, -48, 7.2], [0, 0, -20, 7.4]] }, b1: { p: [[0, 0, -20, 7], [16, 4, 4, 6.8], [18, 0, 34, 6.8], [0, -4, 60, 7.2]] }, b2: { p: [[0, 0, -20, 7], [-16, -4, 4, 6.8], [-18, -8, 34, 6.8], [0, -4, 60, 7.2]] }, c: { p: [[0, -4, 60, 7.4], [6, -4, 86, 7.6], [0, 0, 114, 8.4], [0, 2, 132, 9]] } },
    melt: 3, rough: 0.4, lanes: [['a', 'b1', 'c'], ['a', 'b2', 'c']], flow: 5, cells: 60, fibres: 8,
    places: [[0, 'Muscle capillary'], [0.82, 'Small vein']], exit: 'pass', need: { fed: 6, co2: 4 }, mission: 1,
    goal: 'Give oxygen to 6 hungry muscle fibres', hello: 'This leg is running! The dark fibres are running low on oxygen. Fly close to feed them.' },

  { id: 'right', name: 'Right side of the heart', size: [0.008, 0.008], pilot: 'cell', h: 1.7, start: [-29, 10, -104], yaw: 0.2, fog: [0x36080f, 0.0098], light: [0xffbfb8, 1.7], bg: 0x1e0409,
    skin: { col: 0xa83c42, vein: 0xd98b8a, glow: 0x3a070e, bump: 0.95, scale: 0.034, veins: 0.42, wave: 0.05, beat: 0.75, rough: 0.27 }, ...heart(false), melt: 6, rough: 1.0, flow: 9, cells: 210, dark: 1,
    places: [[0, 'Big vein'], [0.24, 'Right atrium'], [0.41, 'Right ventricle'], [0.60, 'Pulmonary artery']], exit: 'pass', mission: 1,
    goal: 'Carry the carbon dioxide back through the heart', hello: 'Back to the heart, on the other side this time. The blood here is a darker red.' },

  { id: 'home', name: 'Back at the lungs', size: [0.008, 0.008], pilot: 'cell', h: 1.15, start: [0, 0, -86], yaw: 0, fog: [0x5a1216, 0.0165], light: [0xffd8cc, 2.0], bg: 0x380a0c,
    skin: { col: 0xe07a6c, vein: 0xf5ab98, glow: 0x5c1014, bump: 0.45, scale: 0.06, veins: 0.3, wave: 0.12, beat: 0.12, rough: 0.3 },
    tubes: { a: { p: [[0, 0, -92, 8], [-6, 2, -64, 7], [6, 6, -36, 6.6], [2, 0, -8, 6.6], [-8, -6, 20, 6.6], [0, -4, 48, 7], [6, 0, 72, 8]] } }, melt: 3, rough: 0.4, lane: ['a'], flow: 5, cells: 60, windows: 6,
    places: [[0, 'Lung capillary']], exit: 'finish', need: { out: 4 }, mission: 1,
    goal: 'Drop the carbon dioxide at the bright windows', hello: 'Back where you started. Let the carbon dioxide go so it can be breathed out.' },

  { id: 'stomach', name: 'Food tube and stomach', size: [1.2, 1.2], pilot: 'ship', gut: 1, h: 1.6, start: [0, 58, -146], yaw: 0, fog: [0x54201a, 0.0095], light: [0xffe6d0, 3.6], bg: 0x2e100c,
    skin: { col: 0xdf8672, vein: 0xa8323a, glow: 0x50140e, bump: 0.7, scale: 0.042, veins: 0.4, wave: 0.12, rough: 0.24, squeeze: 1.5 },
    tubes: { gullet: { p: [[0, 60, -156, 7], [2, 54, -126, 6.8], [-2, 43, -94, 6.8], [0, 31, -64, 6.2], [0, 25, -46, 5.4]] }, stomach: { p: [[0, 25, -46, 5.4], [1, 20, -32, 10], [4, 12, -14, 22], [6, 0, 14, 28], [4, -15, 42, 26], [-4, -25, 68, 18], [-14, -24, 88, 11.5], [-22, -21, 104, 7.4]] }, dome: { p: [[14, 28, -2, 18]] }, exit: { p: [[-22, -21, 104, 7.4], [-30, -20, 122, 8], [-40, -22, 138, 8.5]] } },
    melt: 6, rough: 0.8, fold: { a: 4, f: 0.15, g: 0.03, z: [-34, 92] }, lane: ['gullet', 'stomach', 'exit'], flow: 3.2, exit: 'pass', to: 'small', acid: -30,
    places: [[0, 'Food tube'], [[1, 20, -34], 'Stomach'], [[-22, -21, 106], 'Way out']],
    goal: 'Cross the stomach and find the way out', hello: 'Down the food tube you go. Feel the walls squeeze you along!' },

  { id: 'small', name: 'Small intestine', size: [0.9, 0.5], pilot: 'ship', gut: 1, h: 1.4, start: [0, 0, -106], yaw: 0, fog: [0x6b3234, 0.0125], light: [0xffe8dc, 2.0], bg: 0x34130f,
    skin: { col: 0xf0a196, vein: 0xc04858, glow: 0x5c1c1c, bump: 0.45, scale: 0.05, veins: 0.4, wave: 0.12, rough: 0.28, squeeze: 1.0 },
    tubes: { gut: { p: [[0, 0, -114, 9.4], [0, -2, -86, 9.4], [14, -8, -60, 9], [30, -14, -36, 9], [24, -20, -8, 9], [0, -22, 10, 9], [-24, -18, 28, 9], [-32, -10, 54, 9], [-14, -4, 76, 9], [12, -4, 92, 9], [30, -10, 114, 9], [20, -16, 142, 9], [0, -16, 164, 9]], rib: [1.5, 11] }, bile: { p: [[8, -2, -66, 5], [8, 10, -64, 3.4], [4, 20, -58, 3], [0, 27, -50, 3.4]] } },
    melt: 4, rough: 0.5, lane: ['gut'], flow: 3, villi: 12500, nuts: 20, exit: 'pass', to: 'large', need: { food: 8 }, links: [{ p: [2, 23.4, -54], r: 2.4, to: 'liver', say: 'follow the green tube to the liver', style: 'shrink' }],
    places: [[0, 'First bend'], [0.22, 'Small intestine'], [0.9, 'Almost at the end']],
    goal: 'Bump 8 nutrients into the wall', hello: 'See the velvety walls? They soak up food. Touch the glowing nutrients to send them through.' },

  { id: 'large', name: 'Large intestine', size: [0.9, 0.9], pilot: 'ship', gut: 1, h: 1.6, start: [-16, -35, -102], yaw: 0.35, fog: [0x4e3322, 0.0105], light: [0xffe6c8, 2.0], bg: 0x2a120c,
    skin: { col: 0xdcab8c, vein: 0xa04a44, glow: 0x46240f, bump: 0.6, scale: 0.04, veins: 0.5, wave: 0.12, rough: 0.24, squeeze: 1.1 },
    tubes: { door: { p: [[-18, -36, -110, 7], [-12, -34, -92, 6.6], [-4, -31, -76, 6]] }, colon: { p: [[0, -30, -66, 13], [0, -10, -46, 13.5], [2, 14, -26, 13.5], [8, 30, -2, 13.5], [20, 32, 26, 13], [32, 28, 54, 13], [36, 8, 80, 12.5], [32, -16, 102, 12], [18, -28, 124, 10.5], [2, -30, 146, 10], [-4, -36, 168, 11], [-4, -42, 190, 10.5]], rib: [4, 19] }, appendix: { p: [[3, -40, -66, 5.4], [6, -50, -60, 3.7], [8, -58, -48, 3.3], [6, -61, -38, 3.6]] } },
    melt: 5, rough: 0.6, lane: ['door', 'colon'], flow: 2.4, bugs: 190, puffs: 6, clods: 26, exit: 'finish',
    places: [[0, 'Way in'], [[0, -26, -62], 'Going up'], [[10, 31, 2], 'Going across'], [[36, 12, 76], 'Going down'], [[2, -30, 146], 'Rectum']],
    goal: 'Fly up, across and down to the way out', hello: 'Welcome to the large intestine. The colorful little things are friendly bacteria.' },

  ...MORE, ...MORE2,

  // outside the body. free = open air: the ship can change size here
  { id: 'outside', name: 'In the garden', free: 1, size: [5, 5], pilot: 'ship', air: 0, start: [62, 6, -400], yaw: 0, fog: [0xa9cbdc, 0.00022], light: [0xfff1dd, 1], far: 7600, exit: 'pass', places: [[0, 'Outside']],
    goal: 'Shrink the ship, then pick a way in', entries: {
      start: { lane: 0, start: [62, 6, -400], big: 1, hello: 'Shrink the ship whenever you like, then pick a way in: mouth, nose, ears, eyes, a finger, the scraped knee or the top of her head. Look for the blue lights!' },
      mouth: { lane: 0, start: [0, -3, -74], yaw: Math.PI, hello: 'You flew back out of the mouth. Turn around to go in again.' },
      nose: { lane: 1, start: [3.6, -2, -68], yaw: Math.PI, hello: 'You flew back out of the nose. Turn around to go in again.' },
      nose2: { lane: 2, start: [-3.6, -2, -68], yaw: Math.PI, hello: 'You flew back out of the nose. Turn around to go in again.' },
      ear1: { lane: 3, start: [72, 31, -2], yaw: Math.PI / 2, hello: 'You flew back out of the ear. Turn around to go in again.' }, ear2: { lane: 4, start: [-72, 31, -2], yaw: -Math.PI / 2, hello: 'You flew back out of the ear. Turn around to go in again.' },
      eye1: { lane: 5, start: [17.5, 27, -64], yaw: Math.PI, hello: 'You flew back out of the eye. Turn around to go in again.' }, eye2: { lane: 6, start: [-17.5, 27, -64], yaw: Math.PI, hello: 'You flew back out of the eye. Turn around to go in again.' },
      knee: { lane: 7, start: [23, -332, -26], yaw: Math.PI, hello: 'You are back outside, next to the scraped knee.' },
      hand: { lane: 8, start: [-78, -282, -44], yaw: Math.PI, hello: 'You are back outside, next to her finger.' },
      top: { lane: 9, start: [-70, 122, -150], yaw: 0.42, hello: 'You popped out on top of her head! Every one of those hairs has a root like that.' },
      sneeze: { lane: 0, start: [4.4, 4, -60], yaw: 0, fling: 1.5, hello: 'AH-CHOO! A sneeze blasts out air and tiny drops. That is why you cover your nose!' },
      flex: { lane: 0, start: [50, -60, -330], hello: 'Look at that arm go! You made that muscle pull.' },
      wave: { lane: 0, start: [20, -30, -330], hello: 'Look, a wave! That was the message you carried through the brain.' },
    } },
];
export const byId = Object.fromEntries(ZONES.map((z, i) => [z.id, Object.assign(z, { i })]));

// Things to find: [id, zone, where, name, one surprising sentence]. where = [lane 0..1, angle, how far out 0..1] ; h = hidden bonus
export const FINDS = [
  ['tooth', 'mouth', [0.05, 0.2, 0.7], 'Tooth', 'Tooth enamel is the hardest thing your body makes. It is even harder than bone.'],
  ['tongue', 'mouth', [0.10, 3.14, 0.35], 'Tongue', 'The little bumps on a tongue are not taste buds. Taste buds are much smaller, and they hide inside some of the bumps.'],
  ['uvula', 'mouth', [0.17, 0, 0.5], 'Uvula', 'This dangly bit helps close off your nose when you swallow, so lunch goes down and not up.'],
  ['flap', 'mouth', [0.27, 0.1, 0.45], 'Epiglottis', 'This flap covers your windpipe each time you swallow. When something slips past it, you usually cough.'],
  ['cords', 'mouth', [0.36, 0, 0.1], 'Vocal folds', 'When you talk, these two folds shake more than a hundred times every second.'],
  ['cilia', 'mouth', [0.62, 3.0, 0.6], 'Cilia', 'Tiny hairs sweep mucus and dust up and out of your lungs, all day and all night.'],
  ['popcorn', 'mouth', [0.02, 2.2, 0.72], 'Lost popcorn', 'Secret find! A bit of popcorn stuck behind a tooth. Somebody needs to floss.', 1],
  ['nhair', 'mouth', { p: [9.5, 30, -5] }, 'Nose hairs', 'These hairs catch dirt and dust before it can go any deeper.'],
  ['shelf', 'mouth', { p: [8.5, 37.5, 22] }, 'Nose shelves', 'These curved shelves warm and dampen the air on its way to your lungs. You have three on each side.'],
  ['smell', 'mouth', { p: [8.6, 53, 27] }, 'Smell patch', 'Cells up here catch smells. They use about 400 different kinds of smell sensor.'],
  ['sinus', 'mouth', { p: [35, 41, 27] }, 'Sinus', 'Secret find! This is a sinus, a space full of air inside the bones of your face. It drains into your nose.', 1],
  ['ear', 'mouth', { p: [6, 21, 66] }, 'Ear tube', 'This little tunnel leads to your ear. It opens when you swallow or yawn, and that can make your ears pop.'],
  ['booger', 'mouth', { p: [-10, 31.5, 12] }, 'Booger', 'Secret find! A booger is dried mucus mixed with dust, pollen and dirt. Now you know.', 1],
  ['carina', 'lungs', [0.24, 0, 0.1], 'The big split', 'The right tube is wider and steeper, so things breathed in by accident usually end up on that side.', 0, 0],
  ['bronchi', 'lungs', [0.66, 0.6, 0.4], 'Bronchioles', 'Your airways keep splitting into smaller and smaller branches, like an upside-down tree.', 0, 1],
  ['sacs', 'lungs', [0.93, 0, 0.1], 'Air sacs', 'A grown-up has around 480 million of these tiny bubbles. Spread out flat, they would cover the floor of a big room or more.', 0, 2],
  ['dust', 'lungs', [0.72, 2.6, 0.5], 'Speck of dust', 'Secret find! Sticky mucus catches a lot of dust before it can get this deep.', 1, 3],
  ['o2', 'sac', [0.30, 1.2, 0.3], 'Oxygen', 'Oxygen travels in pairs. Only about one fifth of the air you breathe is oxygen.'],
  ['eater', 'sac', [0.42, 4.2, 0.55], 'Dust eater', 'This cell crawls around the air sac and swallows dust and germs. It is part of your cleanup crew.'],
  ['thin', 'sac', [0.86, 0, 0.1], 'The thinnest wall', 'This wall is over 100 times thinner than a sheet of paper. That is how oxygen slips through.'],
  ['red', 'load', [0.22, 0, 0.2], 'Red blood cells', 'A red blood cell has no nucleus, which leaves more room to carry oxygen.', 0, 0],
  ['squeeze', 'load', [0.55, 0, 0.1], 'Tight squeeze', 'Real capillaries are so narrow that red blood cells bend and go through one at a time.', 0, 1],
  ['hemo', 'load', [0.88, 0, 0.1], 'Hemoglobin', 'You are packed with about 270 million hemoglobins. Each one can hold four oxygens.', 0, 0],
  ['latrium', 'left', [0.32, 0, 0.1], 'Left atrium', 'This is the waiting room. Fresh blood from the lungs gathers here before the big pump.'],
  ['lvent', 'left', [0.47, 2.8, 0.4], 'Left ventricle', 'The heart’s most powerful pump. Its wall is about three times thicker than the right side’s.'],
  ['valve', 'left', [0.565, 0, 0.1], 'Heart valve', 'Lub-dub! You hear a heartbeat when the valves close and the blood behind them stops short.'],
  ['aorta', 'left', [0.82, 0, 0.1], 'Aorta', 'The widest artery you have. In a grown-up it is about one inch across at its widest.'],
  ['white', 'artery', [0.2, 1.2, 0.3], 'White blood cell', 'The body’s guards. They can squeeze out through blood vessel walls to chase germs.'],
  ['plate', 'artery', [0.36, 4, 0.4], 'Platelets', 'When you get a cut, these little discs stick together and plug the hole.'],
  ['plasma', 'artery', [0.66, 0, 0.1], 'Plasma', 'More than half of your blood is a yellowish liquid called plasma, and most of that is water.'],
  ['ring', 'artery', [0.88, 0, 0.1], 'Muscle ring', 'Small arteries can squeeze tighter or open wider. That is how the body sends blood where it is needed.'],
  ['fibre', 'muscle', [0.2, 0.5, 0.3], 'Muscle fibre', 'Working muscles use oxygen to turn food into power. Hard exercise makes them need far more of it.', 0, 0],
  ['co2', 'muscle', [0.62, 0, 0.1], 'Carbon dioxide', 'This is the leftover gas. Red cells carry some of it, but most rides in the liquid part of the blood.', 0, 1],
  ['vvalve', 'muscle', [0.9, 0, 0.1], 'Into the veins', 'Veins in your legs have one-way doors. When leg muscles squeeze, they push the blood back up.', 0, 0],
  ['dark', 'right', [0.1, 0, 0.1], 'Dark red blood', 'Blood is never blue. With less oxygen it is dark red. Veins only look blue through your skin.'],
  ['rvent', 'right', [0.47, 2.8, 0.4], 'Right ventricle', 'This side only pumps to the lungs next door, so it does not need to be as strong.'],
  ['pulm', 'right', [0.8, 0, 0.1], 'Pulmonary artery', 'Most arteries carry blood full of oxygen. This one is the odd one out.'],
  ['trip', 'home', [0.3, 0, 0.1], 'Round trip', 'A red blood cell goes all the way around your body in about a minute when you are resting.'],
  ['life', 'home', [0.75, 0, 0.1], 'A long life', 'A red blood cell works for about 120 days. A grown-up’s bones make about 2 million new ones every second.'],
  ['gullet', 'stomach', { p: [0, 48, -108] }, 'Food tube', 'Food does not just fall down. Muscles squeeze behind each bite and push it to your stomach in about six seconds.'],
  ['door', 'stomach', { p: [0, 27, -53] }, 'Stomach door', 'This ring of muscle opens for food, then shuts again. When acid leaks back up through it, you feel heartburn.'],
  ['folds', 'stomach', { p: [18, 24, 2] }, 'Stomach folds', 'An empty stomach is full of folds. They flatten out as you eat, so there is room for dinner.'],
  ['acid', 'stomach', { p: [4, -24, 40] }, 'Stomach acid', 'This acid kills many germs and helps take your food apart.'],
  ['coat', 'stomach', { p: [-10, 2, 18] }, 'Slippery coat', 'A thick layer of mucus covers these walls. It protects your stomach from its own acid.'],
  ['corn', 'stomach', { p: [16, -26, 26] }, 'Sweet corn', 'Secret find! Your body can digest the soft inside of corn, but not the tough yellow skin.', 1],
  ['pylorus', 'stomach', { p: [-17, -22, 93] }, 'The way out', 'This door only lets a little mushy food through at a time.'],
  ['bile', 'small', { p: [9, 0, -65] }, 'Bile', 'This yellow-green juice is bile. Your liver makes it, and it breaks fat up into tiny drops.'],
  ['villi', 'small', [0.05, 0.6, 0.45], 'Villi', 'These tiny fingers soak up food. They give the wall far more surface to soak it up with.'],
  ['court', 'small', [0.36, 0, 0.2], 'All folded up', 'Flatten out every fold and finger in a grown-up’s gut, and it would cover about half a badminton court.'],
  ['toblood', 'small', [0.55, 3, 0.35], 'Into the blood', 'Sugar from your food goes through this wall and into your blood, which carries it around your body.'],
  ['long', 'small', [0.76, 0, 0.1], 'So long', 'A grown-up’s small intestine is about 20 feet long. It only fits because it is coiled up.'],
  ['rumble', 'small', { p: [2, 24, -53] }, 'Tummy rumble', 'Secret find! That rumbling is gas and liquid being squeezed along. It can happen even when you are not hungry.', 1],
  ['appendix', 'large', { p: [7, -60, -42] }, 'Appendix', 'Secret find! Nobody is completely sure what the appendix does. It may be a safe hiding place for helpful bacteria.', 1],
  ['helpers', 'large', { p: [1, 0, -38] }, 'Friendly bacteria', 'Trillions of tiny living things live in your gut. Most of them are bacteria, and many of them help you.'],
  ['vitk', 'large', { p: [9, 30, 0] }, 'Vitamin makers', 'Some gut bacteria make vitamins. One of them is vitamin K, which helps your blood clot when you get a cut.'],
  ['gas', 'large', { p: [27, 31, 42] }, 'Gas', 'Bacteria make gas when they munch on leftovers. You know where that gas goes.'],
  ['water', 'large', { p: [36, 6, 82] }, 'Soaking up water', 'The large intestine soaks up water. That turns runny leftovers into solid poop.'],
  ['poop', 'large', { p: [26, -30, 116] }, 'Poop', 'Secret find! Poop is about three quarters water. A lot of what is left is bacteria.', 1],
  ['slow', 'large', { p: [2, -29, 143] }, 'A slow trip', 'Food takes about six hours to get through the stomach and small intestine. The large intestine takes a day or two more.'],
  ['bell', 'large', { p: [-4, -37, 170] }, 'Rectum', 'When this part fills up and stretches, nerves tell your brain that it is time to find a bathroom.'],
  ...MORE_FINDS, ...MORE2_FINDS,
].map(([id, zone, at, name, text, hidden = 0, lane = 0]) => ({ id, zone, at, name, text, hidden, lane }));
