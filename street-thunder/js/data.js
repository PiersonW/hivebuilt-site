// Game data: the ladder, bikes, upgrades and courses. Distances in metres, speeds in m/s.
// The ladder, prizes, upgrade prices and level caps are the same as in Thunder Trails, Rapids and Pods. Keep them in step.
const DATA = {};

DATA.divs = [
  { name: 'Amateur', prize: 1, cap: 2 },
  { name: 'Pro', prize: 2.2, cap: 4 },
  { name: 'Master', prize: 4.5, cap: 5 },
];
DATA.prize = [500, 340, 240];                    // credits for the top 3, times the division's prize
DATA.cost = [250, 500, 900, 1500, 2400];         // credits for upgrade levels 1 to 5
// The twelve races: [course, slowest rival, fastest rival, pace the checkpoint clock allows]
DATA.ladder = [
  ['strip', 56, 63.5, 57], ['harbor', 57.1, 64.5, 57.9], ['oldtown', 58.2, 65.5, 58.8], ['neon', 60.3, 67.5, 60.7],
  ['canyon', 65.4, 72.5, 65.6], ['iron', 67, 74, 67], ['pass', 69.1, 76, 68.9], ['skyline', 70.7, 77.5, 70.3],
  ['harbor', 74.3, 81, 73.7], ['storm', 75.4, 82, 74.6], ['neon', 76.5, 83, 75.5], ['thunder', 78.1, 84.5, 76.9],
];
const CUP = { strip: 'Sunset Strip', harbor: 'Harbor', oldtown: 'Old Town', neon: 'Neon', canyon: 'Canyon', iron: 'Iron Works', pass: 'Whiteout', skyline: 'Skyline', storm: 'Stormfront', thunder: 'Thunder Road' };
DATA.tour = n => { const [track, lo, hi, par] = DATA.ladder[n], div = n / 4 | 0; return { step: n, div, k: n / 11, track, lo, hi, par, short: CUP[track], name: `${DATA.divs[div].name} ${CUP[track]} Race` }; };
// any course at any division's pace, for online races
DATA.open = (id, div) => { const l = DATA.ladder.slice(div * 4, div * 4 + 4), av = i => l.reduce((a, q) => a + q[i], 0) / 4, own = l.find(q => q[0] === id); return { step: -1, div, k: (div * 4 + 1.5) / 11, track: id, lo: own ? own[1] : av(1), hi: own ? own[2] : av(2), par: own ? own[3] : av(3), name: CUP[id] }; };
DATA.prizeFor = (div, place) => place <= 3 ? Math.round(DATA.prize[place - 1] * DATA.divs[div].prize / 10) * 10 : 0;

// All five are free and upgrades carry over between them. Each is best at something. style picks the body built in bike.js
DATA.bikes = [
  { id: 'alley', name: 'Alley Cat', style: 'naked', acc: 1.12, blurb: 'Light and quickest off the line.' },
  { id: 'sidewinder', name: 'Sidewinder', style: 'sport', yaw: 1.1, blurb: 'Turns best and slides all day.' },
  { id: 'hammerjaw', name: 'Hammerjaw', style: 'cruiser', acc: .97, tough: 2, blurb: 'Kicks hardest and shrugs off crashes.' },
  { id: 'courier', name: 'Courier', style: 'cafe', tank: 1.22, blurb: 'The biggest boost tank.' },
  { id: 'wraith', name: 'Wraith', style: 'hyper', top: 1.015, yaw: .95, blurb: 'Fastest in a straight line, slower to turn.' },
];

DATA.upgrades = [
  { name: 'Engine', what: 'Top speed' },
  { name: 'Gearbox', what: 'Acceleration' },
  { name: 'Tires', what: 'Tighter turns' },
  { name: 'Boost tank', what: 'Longer boost' },
  { name: 'Frame', what: 'Harder kicks, faster recovery. Level 4 boosts through trucks' },
  { name: 'Brakes', what: 'Stops sooner, slides tighter and earns more boost' },
];
DATA.stats = (bike, lv) => ({
  top: (57 + 3.9 * lv[0]) * (bike.top || 1), acc: (14.5 + 1.5 * lv[1]) * (bike.acc || 1), yaw: (.95 + .045 * lv[2]) * (bike.yaw || 1),
  tank: (92 + 16 * lv[3]) * (bike.tank || 1), tough: 1 + lv[4] + (bike.tough || 0), smashAll: lv[4] >= 4,
  stop: 24 + 3.5 * lv[5], bite: .44 + .05 * lv[5], slideFuel: 6 + 1.2 * lv[5],
});

// Looks only. Parts marked with a price are bought once with credits
DATA.helmets = [['Full face', 0], ['Open face', 0], ['Mohawk', 400], ['Horns', 900]];
DATA.extras = [['None', 0], ['Tail bag', 0], ['Flag', 500], ['Cape', 1200]];
DATA.colors = ['#e8321a', '#c4581e', '#f2b705', '#7fc23e', '#0f8f83', '#19b5ff', '#1f5fbf', '#232c66', '#6b2fb3', '#e0115f', '#f4f1ea', '#9aa6b0', '#4a525c', '#1a1a1e'];
DATA.gold = '#ffcf33'; DATA.goldNeed = 20;       // gold paint, for finding this many hidden bolts
DATA.flames = [['Blue', '#2f9dff'], ['Orange', '#ff7a22'], ['Violet', '#b04dff'], ['Green', '#4dff7c'], ['Pink', '#ff4da6'], ['White', '#cfe4ff']];

// Sections: [length, turn in degrees (+ right), options]
// options: g grade %, tun tunnel, br bridge, cut shortcut kind, ramp [[fraction, offset]], gap fraction
DATA.tracks = [
  { id: 'strip', name: 'Sunset Strip', theme: 'sunset', place: 'Palm-lined beach boulevard', secs: [
    [260, 0], [240, -42], [200, 0, { ramp: [[.5, 4]] }], [420, 96, { cut: 'alley' }], [260, 0, { g: 3 }], [220, -50, { g: -3 }],
    [320, 0, { ramp: [[.45, -4]] }], [400, -98, { cut: 'roof' }], [240, 30], [300, 0, { br: 1, gap: .5 }], [260, 46], [240, -40], [260, 0, { ramp: [[.4, 0]] }], [300, 52], [320, 0]] },
  { id: 'harbor', name: 'Harbor Run', theme: 'harbor', place: 'Container docks and a broken drawbridge', secs: [
    [280, 0], [240, 54], [180, 0, { ramp: [[.5, 3]] }], [430, -104, { cut: 'yard' }], [300, 0, { g: 4 }], [200, 30, { g: -5 }],
    [360, 0, { br: 1, gap: .55 }], [240, -40], [410, 100, { cut: 'yard' }], [260, 0, { ramp: [[.5, -3]] }], [260, -60], [220, 44], [300, 0, { tun: 1 }], [260, 50], [280, 0]] },
  { id: 'oldtown', name: 'Old Town Dash', theme: 'oldtown', place: 'Brick blocks, tight corners, steep hills', secs: [
    [240, 0], [180, 50], [140, 0, { g: 6 }], [190, -62, { g: 4 }], [160, 0, { g: -11 }], [200, 0, { ramp: [[.4, 3]] }], [400, 104, { cut: 'alley' }], [200, -44], [200, 0, { g: 8 }],
    [140, 0, { g: -12 }], [200, -40], [260, 0, { tun: 1 }], [400, -106, { cut: 'roof' }], [220, 0, { ramp: [[.5, -4]] }], [200, 56, { g: 5 }], [180, 0, { g: -10 }], [260, 50], [280, 0]] },

  { id: 'neon', name: 'Neon Mile', theme: 'neon', place: 'Rain-slick downtown after midnight', secs: [
    [300, 0], [220, -60], [220, 0, { ramp: [[.5, 4]] }], [420, 108, { cut: 'alley' }], [240, -50], [320, 0, { tun: 1 }], [230, 62], [260, 0, { ramp: [[.35, -4], [.8, 4]] }],
    [420, -108, { cut: 'roof' }], [260, 0, { g: 5 }], [240, -48, { g: -5 }], [360, 0, { br: 1, gap: .5 }], [250, 64], [200, -40], [400, 100, { cut: 'alley' }], [260, 0, { ramp: [[.5, 0]] }], [300, -56], [320, 0]] },
  { id: 'canyon', name: 'Canyon Cut', theme: 'canyon', place: 'Two-lane desert highway through red rock', secs: [
    [300, 0], [260, 50, { g: 4 }], [240, -64, { g: 4 }], [220, 0, { g: -8 }], [440, -106, { cut: 'dirt' }], [300, 0, { ramp: [[.5, 4]] }], [260, 60, { g: 5 }], [300, 0, { tun: 1 }],
    [420, 0, { br: 1, gap: .5 }], [240, 50, { g: -6 }], [450, 110, { cut: 'dirt' }], [240, -52, { g: 6 }], [260, 0, { g: -10 }], [300, 0, { ramp: [[.3, -4], [.75, 3]] }], [280, -70], [240, 44], [360, 0]] },
  { id: 'iron', name: 'Iron Works', theme: 'iron', place: 'Through the mill while the furnaces run', secs: [
    [260, 0], [220, 64], [200, -60], [240, 0, { ramp: [[.5, 4]] }], [420, -108, { cut: 'yard' }], [300, 0, { tun: 1 }], [220, 66], [220, 0, { g: 7 }], [180, 0, { g: -11 }],
    [420, 106, { cut: 'roof' }], [380, 0, { br: 1, gap: .55 }], [220, -62], [220, 56], [240, 0, { ramp: [[.3, -4], [.8, 4]] }], [420, -104, { cut: 'yard' }], [220, 50], [340, 0]] },

  { id: 'pass', name: 'Whiteout Pass', theme: 'snow', place: 'Ski-town switchbacks in heavy snow', secs: [
    [280, 0], [230, 64, { g: 6 }], [230, -74, { g: 6 }], [220, 0, { g: -12 }], [440, -112, { cut: 'dirt' }], [260, 0, { ramp: [[.5, 4]] }], [220, 72, { g: 5 }], [320, 0, { tun: 1 }], [220, -62, { g: -8 }],
    [400, 0, { br: 1, gap: .5 }], [450, 114, { cut: 'dirt' }], [200, -66, { g: 7 }], [200, 62, { g: -8 }], [300, 0, { g: -12 }], [300, 0, { ramp: [[.3, -4], [.8, 4]] }], [430, 104, { cut: 'roof' }], [230, -72], [230, 0, { ramp: [[.5, 0]] }], [260, -60], [360, 0]] },
  { id: 'skyline', name: 'Skyline Express', theme: 'skyline', place: 'Elevated expressway above the towers', oneway: 1, secs: [
    [320, 0], [260, -66], [240, 50, { g: 5 }], [300, 0, { g: -7, ramp: [[.6, 4]] }], [450, 112, { cut: 'roof' }], [380, 0, { br: 1, gap: .5 }], [240, -70], [240, 66], [300, 0, { ramp: [[.3, -4], [.8, 4]] }],
    [450, -114, { cut: 'roof' }], [340, 0, { tun: 1 }], [250, 70, { g: 6 }], [260, 0, { g: -11 }], [420, 0, { br: 1, gap: .55 }], [440, -108, { cut: 'roof' }], [240, 66], [260, 0, { ramp: [[.5, 0]] }], [260, 58], [380, 0]] },
  { id: 'storm', name: 'Stormfront', theme: 'storm', place: 'Flooded waterfront, lightning overhead', secs: [
    [280, 0], [220, 70], [200, -72], [260, 0, { ramp: [[.5, 4]] }], [440, -112, { cut: 'alley' }], [420, 0, { br: 1, gap: .5 }], [220, 74], [200, -66], [320, 0, { tun: 1 }], [440, 114, { cut: 'yard' }],
    [260, 0, { g: 7 }], [220, 0, { g: -12 }], [220, -72], [300, 0, { ramp: [[.3, -4], [.8, 4]] }], [440, 110, { cut: 'roof' }], [220, -70], [380, 0, { br: 1, gap: .5 }], [240, -60], [200, 54], [360, 0]] },

  { id: 'thunder', name: 'Thunder Road', theme: 'thunder', place: 'The whole city blacked out. Ride the storm.', secs: [
    [320, 0], [230, -72], [210, 74], [300, 0, { ramp: [[.3, 4], [.8, -4]] }], [450, 114, { cut: 'roof' }], [420, 0, { br: 1, gap: .5 }], [220, -76], [300, 0, { tun: 1 }], [440, -112, { cut: 'alley' }], [240, 0, { g: 8 }], [200, 0, { g: -13 }],
    [220, 74, { g: 4 }], [220, -74, { g: -4 }], [420, 0, { br: 1, gap: .5 }], [450, -112, { cut: 'yard' }], [280, 0, { ramp: [[.35, -4], [.85, 4]] }], [230, 76], [320, 0, { tun: 1 }], [450, 112, { cut: 'roof' }], [420, 0, { br: 1, gap: .55 }], [230, -70], [220, 66], [420, 0]] },
];
DATA.boltTotal = DATA.tracks.length * 3;
if (typeof module !== 'undefined') module.exports = DATA;
