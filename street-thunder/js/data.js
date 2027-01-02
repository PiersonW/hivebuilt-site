// Game data: bikes, upgrades, circuits. Distances in metres, speeds in m/s.
const DATA = {};

DATA.tiers = [
  { id: 0, name: 'Street', need: 3, rule: 'Finish 3rd or better on every Street course to open Boulevard', purse: 1200, time: 1.0 },
  { id: 1, name: 'Boulevard', need: 2, rule: 'Finish 2nd or better on every Boulevard course to open Outlaw', purse: 2000, time: 1.0 },
  { id: 2, name: 'Outlaw', need: 1, rule: 'Win every Outlaw course to open Thunder', purse: 3200, time: 1.0 },
  { id: 3, name: 'Thunder', need: 1, rule: 'Win it, and you own the road', purse: 6000, time: 1.0 },
];
DATA.payout = [1, .7, .5, .36, .28, .22, .18, .15, .12, .1];

// style picks the body kit built in bike.js
DATA.bikes = [
  { id: 'alley', name: 'Alley Cat', tier: 0, style: 'naked', top: 57, acc: 15, yaw: .96, tank: 90, tough: 1, c: ['#e8321a', '#f4f1ea'], blurb: 'Light, quick off the line, easy to throw around.' },
  { id: 'rumbler', name: 'Rumbler', tier: 0, style: 'cruiser', top: 60, acc: 12.5, yaw: .84, tank: 100, tough: 2, c: ['#1f5fbf', '#f2c14b'], blurb: 'Heavy iron. Slow to turn, hard to knock down.' },
  { id: 'courier', name: 'Courier', tier: 0, style: 'cafe', top: 58, acc: 13.5, yaw: .9, tank: 120, tough: 1, c: ['#f4f1ea', '#2a2a2e'], blurb: 'Big boost tank for its size. Live on the red cans.' },
  { id: 'sidewinder', name: 'Sidewinder', tier: 1, style: 'sport', top: 64, acc: 16, yaw: 1.06, tank: 100, tough: 1, c: ['#f2b705', '#1a1a1e'], blurb: 'The corner specialist. Slides all day.' },
  { id: 'hammerjaw', name: 'Hammerjaw', tier: 1, style: 'cruiser', top: 67, acc: 14, yaw: .9, tank: 110, tough: 3, c: ['#2b2b30', '#e8321a'], blurb: 'Kicks like a truck. Other riders move over.' },
  { id: 'heron', name: 'Night Heron', tier: 1, style: 'sport', top: 65.5, acc: 15, yaw: .98, tank: 130, tough: 1, c: ['#6b2fb3', '#dfe6ee'], blurb: 'Long legs, deep tank, calm at full burn.' },
  { id: 'copperhead', name: 'Copperhead', tier: 2, style: 'sport', top: 71, acc: 18, yaw: 1.1, tank: 120, tough: 2, c: ['#c4581e', '#171719'], blurb: 'Does everything well and forgives nothing.' },
  { id: 'bulldog', name: 'Bulldog 88', tier: 2, style: 'naked', top: 70, acc: 20, yaw: 1.02, tank: 110, tough: 3, c: ['#0f8f83', '#f4f1ea'], blurb: 'Savage launch. Back to full speed after every crash.' },
  { id: 'wraith', name: 'Wraith', tier: 2, style: 'hyper', top: 74, acc: 16.5, yaw: .96, tank: 140, tough: 1, c: ['#dfe6ee', '#e0115f'], blurb: 'Fastest thing on two wheels, if you can keep it straight.' },
  { id: 'thunderhead', name: 'Thunderhead', tier: 3, style: 'hyper', top: 79, acc: 21, yaw: 1.14, tank: 160, tough: 3, c: ['#19b5ff', '#101014'], blurb: 'A storm with a number plate.' },
  { id: 'goldbolt', name: 'Goldbolt', tier: -1, bolts: 20, style: 'hyper', top: 77, acc: 22, yaw: 1.2, tank: 180, tough: 2, c: ['#ffcf33', '#8a1210'], blurb: 'Built from the bolts you dug out of every back alley.' },
];

DATA.upgrades = [
  { id: 'engine', name: 'Engine', what: 'Top speed', costs: [500, 1100, 2000, 3400] },
  { id: 'gears', name: 'Gearbox', what: 'Acceleration', costs: [400, 900, 1700, 2900] },
  { id: 'tires', name: 'Tires', what: 'Turning and slides', costs: [400, 900, 1700, 2900] },
  { id: 'tank', name: 'Boost tank', what: 'Boost capacity', costs: [450, 1000, 1800, 3100] },
  { id: 'frame', name: 'Frame', what: 'Kicks, ramming, recovery', costs: [350, 800, 1500, 2600] },
];
DATA.tierCost = { '-1': 2.2, 0: 1, 1: 1.35, 2: 1.8, 3: 2.3 };

DATA.paints = ['#e8321a', '#f2b705', '#19b5ff', '#1f5fbf', '#6b2fb3', '#e0115f', '#0f8f83', '#f4f1ea', '#2b2b30', '#c4581e'];

DATA.stats = function (bike, up) {
  up = up || {};
  const u = k => up[k] || 0;
  return {
    top: bike.top + u('engine') * 2.1,
    acc: bike.acc + u('gears') * 1.5,
    yaw: bike.yaw + u('tires') * .055,
    tank: bike.tank * (1 + u('tank') * .17),
    tough: bike.tough + u('frame'),
    smashAll: u('frame') >= 4,
  };
};

// Sections: [length, turn in degrees (+ right), options]
// options: g grade %, tun tunnel, br bridge, cut shortcut kind, ramp [[fraction, offset]], gap fraction
DATA.tracks = [
  { id: 'strip', name: 'Sunset Strip', tier: 0, theme: 'sunset', place: 'Palm-lined beach boulevard', secs: [
    [260, 0], [240, -42], [200, 0, { ramp: [[.5, 4]] }], [420, 96, { cut: 'alley' }], [260, 0, { g: 3 }], [220, -50, { g: -3 }],
    [320, 0, { ramp: [[.45, -4]] }], [400, -98, { cut: 'roof' }], [240, 30], [300, 0, { br: 1, gap: .5 }], [260, 46], [240, -40], [260, 0, { ramp: [[.4, 0]] }], [300, 52], [320, 0]] },
  { id: 'harbor', name: 'Harbor Run', tier: 0, theme: 'harbor', place: 'Container docks and a broken drawbridge', secs: [
    [280, 0], [240, 54], [180, 0, { ramp: [[.5, 3]] }], [430, -104, { cut: 'yard' }], [300, 0, { g: 4 }], [200, 30, { g: -5 }],
    [360, 0, { br: 1, gap: .55 }], [240, -40], [410, 100, { cut: 'yard' }], [260, 0, { ramp: [[.5, -3]] }], [260, -60], [220, 44], [300, 0, { tun: 1 }], [260, 50], [280, 0]] },
  { id: 'oldtown', name: 'Old Town Dash', tier: 0, theme: 'oldtown', place: 'Brick blocks, tight corners, steep hills', secs: [
    [240, 0], [180, 50], [140, 0, { g: 6 }], [190, -62, { g: 4 }], [160, 0, { g: -11 }], [200, 0, { ramp: [[.4, 3]] }], [400, 104, { cut: 'alley' }], [200, -44], [200, 0, { g: 8 }],
    [140, 0, { g: -12 }], [200, -40], [260, 0, { tun: 1 }], [400, -106, { cut: 'roof' }], [220, 0, { ramp: [[.5, -4]] }], [200, 56, { g: 5 }], [180, 0, { g: -10 }], [260, 50], [280, 0]] },

  { id: 'neon', name: 'Neon Mile', tier: 1, theme: 'neon', place: 'Rain-slick downtown after midnight', secs: [
    [300, 0], [220, -60], [220, 0, { ramp: [[.5, 4]] }], [420, 108, { cut: 'alley' }], [240, -50], [320, 0, { tun: 1 }], [230, 62], [260, 0, { ramp: [[.35, -4], [.8, 4]] }],
    [420, -108, { cut: 'roof' }], [260, 0, { g: 5 }], [240, -48, { g: -5 }], [360, 0, { br: 1, gap: .5 }], [250, 64], [200, -40], [400, 100, { cut: 'alley' }], [260, 0, { ramp: [[.5, 0]] }], [300, -56], [320, 0]] },
  { id: 'canyon', name: 'Canyon Cut', tier: 1, theme: 'canyon', place: 'Two-lane desert highway through red rock', secs: [
    [300, 0], [260, 50, { g: 4 }], [240, -64, { g: 4 }], [220, 0, { g: -8 }], [440, -106, { cut: 'dirt' }], [300, 0, { ramp: [[.5, 4]] }], [260, 60, { g: 5 }], [300, 0, { tun: 1 }],
    [420, 0, { br: 1, gap: .5 }], [240, 50, { g: -6 }], [450, 110, { cut: 'dirt' }], [240, -52, { g: 6 }], [260, 0, { g: -10 }], [300, 0, { ramp: [[.3, -4], [.75, 3]] }], [280, -70], [240, 44], [360, 0]] },
  { id: 'iron', name: 'Iron Works', tier: 1, theme: 'iron', place: 'Through the mill while the furnaces run', secs: [
    [260, 0], [220, 64], [200, -60], [240, 0, { ramp: [[.5, 4]] }], [420, -108, { cut: 'yard' }], [300, 0, { tun: 1 }], [220, 66], [220, 0, { g: 7 }], [180, 0, { g: -11 }],
    [420, 106, { cut: 'roof' }], [380, 0, { br: 1, gap: .55 }], [220, -62], [220, 56], [240, 0, { ramp: [[.3, -4], [.8, 4]] }], [420, -104, { cut: 'yard' }], [220, 50], [340, 0]] },

  { id: 'pass', name: 'Whiteout Pass', tier: 2, theme: 'snow', place: 'Ski-town switchbacks in heavy snow', secs: [
    [280, 0], [230, 64, { g: 6 }], [230, -74, { g: 6 }], [220, 0, { g: -12 }], [440, -112, { cut: 'dirt' }], [260, 0, { ramp: [[.5, 4]] }], [220, 72, { g: 5 }], [320, 0, { tun: 1 }], [220, -62, { g: -8 }],
    [400, 0, { br: 1, gap: .5 }], [450, 114, { cut: 'dirt' }], [200, -66, { g: 7 }], [200, 62, { g: -8 }], [300, 0, { g: -12 }], [300, 0, { ramp: [[.3, -4], [.8, 4]] }], [430, 104, { cut: 'roof' }], [230, -72], [230, 0, { ramp: [[.5, 0]] }], [260, -60], [360, 0]] },
  { id: 'skyline', name: 'Skyline Express', tier: 2, theme: 'skyline', place: 'Elevated expressway above the towers', oneway: 1, secs: [
    [320, 0], [260, -66], [240, 50, { g: 5 }], [300, 0, { g: -7, ramp: [[.6, 4]] }], [450, 112, { cut: 'roof' }], [380, 0, { br: 1, gap: .5 }], [240, -70], [240, 66], [300, 0, { ramp: [[.3, -4], [.8, 4]] }],
    [450, -114, { cut: 'roof' }], [340, 0, { tun: 1 }], [250, 70, { g: 6 }], [260, 0, { g: -11 }], [420, 0, { br: 1, gap: .55 }], [440, -108, { cut: 'roof' }], [240, 66], [260, 0, { ramp: [[.5, 0]] }], [260, 58], [380, 0]] },
  { id: 'storm', name: 'Stormfront', tier: 2, theme: 'storm', place: 'Flooded waterfront, lightning overhead', secs: [
    [280, 0], [220, 70], [200, -72], [260, 0, { ramp: [[.5, 4]] }], [440, -112, { cut: 'alley' }], [420, 0, { br: 1, gap: .5 }], [220, 74], [200, -66], [320, 0, { tun: 1 }], [440, 114, { cut: 'yard' }],
    [260, 0, { g: 7 }], [220, 0, { g: -12 }], [220, -72], [300, 0, { ramp: [[.3, -4], [.8, 4]] }], [440, 110, { cut: 'roof' }], [220, -70], [380, 0, { br: 1, gap: .5 }], [240, -60], [200, 54], [360, 0]] },

  { id: 'thunder', name: 'Thunder Road', tier: 3, theme: 'thunder', place: 'The whole city blacked out. Ride the storm.', secs: [
    [320, 0], [230, -72], [210, 74], [300, 0, { ramp: [[.3, 4], [.8, -4]] }], [450, 114, { cut: 'roof' }], [420, 0, { br: 1, gap: .5 }], [220, -76], [300, 0, { tun: 1 }], [440, -112, { cut: 'alley' }], [240, 0, { g: 8 }], [200, 0, { g: -13 }],
    [220, 74, { g: 4 }], [220, -74, { g: -4 }], [420, 0, { br: 1, gap: .5 }], [450, -112, { cut: 'yard' }], [280, 0, { ramp: [[.35, -4], [.85, 4]] }], [230, 76], [320, 0, { tun: 1 }], [450, 112, { cut: 'roof' }], [420, 0, { br: 1, gap: .55 }], [230, -70], [220, 66], [420, 0]] },
];
DATA.boltTotal = DATA.tracks.length * 3;
if (typeof module !== 'undefined') module.exports = DATA;
