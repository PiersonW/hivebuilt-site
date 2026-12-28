// The nine places of the first journey, in order. Shapes are lists of [x, y, z, radius].
// Forward is +z. lane = which tubes the current and the guide light follow. places = [how far along the lane 0..1, name].
const v = (x, y, z) => [x, y, z];
// a bunch of round bubbles around a point (air sacs)
const bunch = (n, x, y, z, R, r, k = 0) => Object.fromEntries([...Array(n)].map((_, i) => { const a = i * 2.39996 + k, h = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - h * h); return [`b${x}_${y}_${z}_${i}`, { p: [[x + Math.cos(a) * q * R, y + h * R, z + Math.sin(a) * q * R, r * (0.85 + 0.3 * ((i * 7) % 5) / 5)]] }]; }));

const heart = (left) => ({
  tubes: {
    in: { p: [[-30, 10, -110, 9], [-22, 8, -80, 9], [-8, 4, -52, 10], [0, 2, -34, 12]] }, atrium: { p: [[0, 2, -26, 17], [0, 0, -8, 20], [0, 0, 6, 15]] }, gate1: { p: [[0, 0, 6, 11], [0, 0, 20, 10.5]] },
    ventricle: { p: [[0, -1, 26, 14], [2, -6, 44, 24], [4, -10, 62, 22], [4, -14, 78, 12]] }, gate2: { p: [[4, 6, 50, 12], [8, 24, 62, 10], [10, 36, 74, 9.5]] }, out: { p: [[10, 36, 74, 9.5], [10, 50, 96, 10.5], [4, 58, 124, 11], [-12, 56, 156, 10.5], [-22, 48, 190, 10]] },
  }, lane: ['in', 'atrium', 'gate1', 'ventricleIn', 'gate2', 'out'], via: { ventricleIn: [[0, 0, 20, 10], [2, -4, 36, 20], [4, 6, 50, 12]] }, left,
});

export const ZONES = [
  { id: 'mouth', name: 'Mouth and windpipe', size: [5, 1.2], pilot: 'ship', h: 1.5, start: [0, 2, -3], yaw: 0, fog: [0x4a1a1c, 0.011], light: [0xffe2cf, 2.0], bg: 0x2a0c0e,
    skin: { col: 0xe08a83, vein: 0xa02a38, glow: 0x4a0f12, bump: 0.75, scale: 0.045, veins: 0.42, wave: 0.10, rough: 0.27 },
    tubes: {
      mouth: { p: [[0, 1, -8, 10], [0, 1, 4, 16], [0, 2, 18, 17], [0, 2, 32, 14], [0, -2, 46, 11], [0, -9, 57, 10], [0, -17, 66, 8.5]] },
      air: { p: [[0, -17, 66, 8.5], [0, -28, 76, 7], [0, -38, 88, 7.5]] }, windpipe: { p: [[0, -38, 88, 7.5], [0, -48, 106, 9], [2, -60, 134, 9.5], [0, -74, 166, 9.5], [-3, -88, 198, 9.5], [0, -98, 226, 9]], rib: [1.0, 7] },
      food: { p: [[0, -13, 60, 8], [0, -15, 76, 6], [0, -15, 92, 5], [0, -17, 106, 4]] },
    }, solids: [{ c: v(0, -15, 12), r: [11, 9, 24] }], melt: 5, rough: 0.7, lane: ['mouth', 'air', 'windpipe'],
    places: [[0, 'Mouth'], [0.21, 'Throat'], [0.31, 'Voice box'], [0.40, 'Windpipe']], side: 'Food tube', exit: 'pass', air: 1,
    goal: 'Fly down the airway to the lungs', hello: 'You are the size of a grain of rice, and you just flew into a mouth.' },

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
].map(([id, zone, at, name, text, hidden = 0, lane = 0]) => ({ id, zone, at, name, text, hidden, lane }));
