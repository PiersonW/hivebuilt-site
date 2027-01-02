// Motorcycles, riders and traffic, modelled in code. Forward is -z, wheels touch y = 0.
const Models = (() => {
  const { Buf, C, M, V, profile, cyl, rod, ball } = Mesh3;
  const mats = {
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .25, envMapIntensity: 1.1 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .75, envMapIntensity: 1.1 }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .02, envMapIntensity: .6 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
  };
  const DARK = '#1b1b1f', STEEL = '#b9bec6', RUB = '#131315';

  function wheel(wide, rim) {
    const b = new Buf(), side = M(0, 0, 0, Math.PI / 2);
    b.add(new THREE.TorusGeometry(.265, .075, 10, 26), M(0, 0, 0, Math.PI / 2, 1, 1, wide), RUB);
    b.add(new THREE.TorusGeometry(.2, .018, 6, 22), M(0, 0, 0, Math.PI / 2, 1, 1, 3.4 * wide), rim);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.box(0, Math.cos(a) * .1, Math.sin(a) * .1, .035 * wide, .2, .045, rim, 0, a); }
    for (const x of [-.07, .07]) b.add(new THREE.TorusGeometry(.125, .022, 4, 20), M(x * wide, 0, 0, Math.PI / 2, 1, 1, .25), STEEL);
    b.add(cyl(10), M(0, 0, 0, 0, .04, .2, .04, 0, Math.PI / 2), DARK);
    return b.geo();
  }

  // Geometry of each body style, as silhouettes in [forward, up]
  const KIT = {
    naked: { wf: .71, wr: -.70, hip: [-.28, .90], neck: [.14, 1.36], hand: [.42, 1.06], foot: [-.16, .42], knee: [.18, .80] },
    cafe: { wf: .72, wr: -.70, hip: [-.34, .88], neck: [.14, 1.29], hand: [.46, .98], foot: [-.26, .44], knee: [.12, .80] },
    sport: { wf: .70, wr: -.69, hip: [-.34, .94], neck: [.18, 1.25], hand: [.46, .93], foot: [-.34, .46], knee: [.08, .80] },
    hyper: { wf: .80, wr: -.80, hip: [-.38, .84], neck: [.18, 1.10], hand: [.50, .84], foot: [-.48, .42], knee: [-.02, .72] },
    cruiser: { wf: .92, wr: -.74, hip: [-.40, .76], neck: [-.20, 1.33], hand: [.26, 1.10], foot: [.36, .40], knee: [.22, .80] },
  };

  function bikeGeo(style, c1, c2) {
    const k = KIT[style], g = new Buf(), m = new Buf(), L = new Buf(), R = .34; let ex = [], S = null;
    const z = f => -f;
    // swingarm, forks, engine shared by all
    const forkTop = { cruiser: [.44, 1.0], hyper: [.50, .82] }[style] || [.42, .98];
    for (const x of [-.1, .1]) { rod(m, [x, R, z(k.wf)], [x, forkTop[1], z(forkTop[0])], .028, .034, style === 'sport' || style === 'hyper' ? '#d8a63a' : STEEL); rod(m, [x * 1.1, R, z(k.wr)], [x * .9, .46, z(-.08)], .03, .045, DARK); }
    m.box(0, .47, z(.08), .34, .34, .46, '#3a3b41'); m.box(0, .50, z(.10), .40, .16, .30, STEEL);
    m.add(cyl(12), M(.19, .42, z(-.02), 0, .11, .05, .11, 0, Math.PI / 2), '#7c8089'); m.add(cyl(12), M(-.19, .42, z(-.02), 0, .11, .05, .11, 0, Math.PI / 2), '#7c8089');
    rod(m, [0, .55, z(-.3)], [0, .9, z(forkTop[0])], .05, .05, DARK);
    const H = new Buf(); rod(H, [-.34, k.hand[1] - .02, z(k.hand[0])], [.34, k.hand[1] - .02, z(k.hand[0])], .018, .018, DARK);
    if (style === 'naked' || style === 'cafe') {
      for (let i = 0; i < 6; i++) m.box(0, .62 + i * .035, z(.2 + i * .012), .36 - i * .008, .018, .27, i % 2 ? '#7c8089' : STEEL, 0, -.3); rod(m, [.1, .62, z(.34)], [.1, .33, z(.36)], .028, .028, STEEL); rod(m, [-.1, .62, z(.34)], [-.1, .33, z(.36)], .028, .028, STEEL);
      g.add(profile([[.38, .84], [.34, 1.02], [.12, 1.06], [-.14, .92], [-.20, .80], [.1, .76]], .32, { bevel: .09, seg: 3 }), M(), c1);
      g.add(profile([[.36, .90], [.30, .95], [-.05, .93], [-.10, .88]], .335, { bevel: .09 }), M(), c2);
      if (style === 'naked') {
        m.add(profile([[-.14, .84], [-.16, .92], [-.5, .92], [-.72, 1.0], [-.74, .94], [-.5, .82]], .24, { bevel: .05 }), M(), DARK);
        g.add(profile([[-.45, .80], [-.46, .88], [-.84, 1.0], [-.86, .96]], .22, { bevel: .04 }), M(), c1);
        g.add(profile([[.50, .80], [.58, .92], [.50, 1.10], [.42, 1.06], [.40, .84]], .24, { bevel: .05 }), M(), c1);
        g.add(profile([[.34, .28], [.42, .44], [.22, .36], [-.14, .30], [-.10, .24]], .30, { bevel: .05 }), M(), c2);
        ex = [[.17, .62, -.78]]; rod(m, [.17, .36, z(.1)], [.17, .40, z(-.3)], .035, .04, STEEL); rod(m, [.17, .42, z(-.3)], [.17, .62, z(-.76)], .055, .065, '#8d9097', 12);
      } else {
        m.add(profile([[-.14, .84], [-.15, .90], [-.62, .90], [-.62, .84]], .24, { bevel: .04 }), M(), '#5b3320');
        g.add(profile([[-.54, .84], [-.56, .98], [-.66, 1.03], [-.84, .94], [-.84, .86]], .25, { bevel: .07 }), M(), c1);
        g.add(profile([[.44, .84], [.60, .94], [.52, 1.12], [.44, 1.06]], .30, { bevel: .08 }), M(), c1);
        ex = [[.17, .42, -.86], [-.17, .42, -.86]]; for (const x of [-.17, .17]) { rod(m, [x, .34, z(.24)], [x, .34, z(-.3)], .03, .035, STEEL); rod(m, [x, .34, z(-.28)], [x, .42, z(-.86)], .045, .06, STEEL, 12); }
      }
      m.add(cyl(16), M(0, .95, z(.60), 0, .1, .1, .1, Math.PI / 2), DARK); L.add(cyl(16), M(0, .95, z(.66), 0, .08, .01, .08, Math.PI / 2), '#fff6d8');
      g.add(profile([[k.wf + .24, .60], [k.wf, .71], [k.wf - .24, .64], [k.wf, .68]], .15, { bevel: .01 }), M(), c1);
    } else if (style === 'cruiser') {
      g.add(profile([[.42, .84], [.38, .95], [.16, .98], [-.16, .84], [-.20, .76], [.1, .74]], .34, { bevel: .12, seg: 3 }), M(), c1);
      g.add(profile([[.34, .86], [.30, .91], [.04, .90], [-.04, .84]], .352, { bevel: .12 }), M(), c2);
      m.add(profile([[-.14, .74], [-.18, .84], [-.44, .70], [-.62, .84], [-.66, .78], [-.44, .64]], .32, { bevel: .06 }), M(), '#26180f');
      g.add(profile([[-.34, .60], [-.5, .74], [-.78, .75], [-1.08, .58], [-1.14, .36], [-1.08, .36], [-1.0, .54], [-.76, .68], [-.5, .66]], .26, { bevel: .04 }), M(), c1);
      g.add(profile([[k.wf + .36, .46], [k.wf + .2, .66], [k.wf - .05, .73], [k.wf - .34, .58], [k.wf - .3, .56], [k.wf - .05, .69], [k.wf + .18, .62]], .18, { bevel: .02 }), M(), c1);
      for (const s of [-1, 1]) { m.add(cyl(10), M(0, .60, z(.1 + s * .09), 0, .09, .34, .09, s * .38), '#9da2ab'); for (let i = 0; i < 4; i++) m.add(cyl(10), M(0, .54 + i * .06, z(.1 + s * (.07 + i * .022)), 0, .12, .014, .12, s * .38), STEEL); }
      ex = [[.22, .30, -1.0], [.22, .42, -1.0]]; for (const y of [.30, .42]) { rod(m, [.16, y + .12, z(.3)], [.22, y, z(.1)], .035, .035, STEEL); rod(m, [.22, y, z(.12)], [.22, y, z(-1.0)], .045, .06, '#d6dae0', 12); }
      for (const x of [-.13, .13]) rod(m, [x, .98, z(.44)], [x * 1.7, k.hand[1], z(k.hand[0] + .04)], .018, .018, STEEL);
      m.add(cyl(16), M(0, .93, z(.60), 0, .12, .16, .12, Math.PI / 2), STEEL); L.add(cyl(16), M(0, .93, z(.69), 0, .1, .01, .1, Math.PI / 2), '#fff6d8');
    } else {
      const hy = style === 'hyper';
      // upper fairing, belly, tank, tail
      g.add(profile(hy ? [[1.08, .62], [.98, .76], [.62, .92], [.34, .88], [.22, .68], [.5, .50], [.9, .50]] : [[.90, .74], [.80, .90], [.52, 1.06], [.34, 1.0], [.24, .72], [.5, .56], [.78, .62]], .40, { bevel: .13, seg: 3 }), M(), c1);
      g.add(profile(hy ? [[.60, .52], [.40, .74], [-.06, .68], [-.44, .50], [-.5, .26], [-.1, .18], [.34, .20], [.5, .32]] : [[.58, .60], [.34, .78], [-.02, .66], [-.18, .40], [-.34, .26], [.0, .20], [.34, .24], [.46, .40]], .44, { bevel: .09, seg: 3 }), M(), c1);
      g.add(profile(hy ? [[.44, .44], [.30, .56], [-.3, .42], [-.46, .32], [-.2, .30], [.2, .34]] : [[.46, .50], [.30, .60], [-.04, .46], [-.16, .32], [.1, .34]], .452, { bevel: .09 }), M(), c2);
      g.add(profile([[.34, .82], [.28, .99], [.06, 1.02], [-.16, .88], [-.20, .78], [.1, .74]].map(p => hy ? [p[0] - .02, p[1] - .10] : p), .34, { bevel: .11, seg: 3 }), M(), c1);
      m.add(profile([[-.14, .82], [-.18, .92], [-.5, .94], [-.56, .86]].map(p => hy ? [p[0], p[1] - .10] : p), .24, { bevel: .05 }), M(), DARK);
      g.add(profile(hy ? [[-.40, .70], [-.48, .86], [-.74, 1.0], [-1.14, .96], [-1.16, .90], [-.8, .74]] : [[-.40, .84], [-.50, .99], [-.64, 1.05], [-.96, 1.10], [-.98, 1.05], [-.66, .88]], .23, { bevel: .07, seg: 3 }), M(), c1);
      g.add(profile(hy ? [[-.6, .80], [-.66, .88], [-1.08, .945], [-1.1, .91]] : [[-.56, .93], [-.62, .99], [-.9, 1.07], [-.92, 1.05]], .236, { bevel: .07 }), M(), c2);
      S = new Buf(); S.add(profile(hy ? [[.78, .84], [.52, 1.02], [.42, .98], [.5, .86]] : [[.72, .96], [.50, 1.20], [.40, 1.14], [.46, 1.0]], .26, { bevel: .09, seg: 3 }), M(), '#26333d');
      g.add(profile([[k.wf + .26, .58], [k.wf, .71], [k.wf - .26, .62], [k.wf, .67]], .17, { bevel: .02 }), M(), c2);
      for (const x of [-.11, .11]) L.add(new THREE.SphereGeometry(1, 8, 6), M(x, hy ? .66 : .80, z(hy ? 1.0 : .83), 0, .05, .025, .04), '#f4fbff');
      if (hy) { for (const x of [-.17, .17]) g.add(profile([[-.8, .80], [-.98, 1.16], [-1.18, 1.18], [-1.12, .86]], .02, { bevel: .005, smooth: false }), M(x), c2); g.box(0, 1.15, z(-1.08), .44, .02, .2, c1); }
      ex = hy ? [[.15, .46, -1.0], [-.15, .46, -1.0]] : [[.17, .66, -.84]]; for (const q of ex) { rod(m, [q[0], .30, z(.0)], [q[0], .36, z(-.34)], .035, .045, STEEL); rod(m, [q[0], .36, z(-.34)], [q[0], q[1], z(q[2] + .04)], .05, .065, '#9a9da6', 12); }
    }
    const tail = { naked: [.94, .86], cafe: [.90, .86], cruiser: [.60, 1.13], sport: [1.07, .98], hyper: [.93, 1.17] }[style];
    L.box(0, tail[0], tail[1], .15, .04, .02, '#ff2416');
    return { gloss: g.geo(), metal: m.geo(), light: L.geo(), bar: H.geo(), shield: S && S.geo(), ex, tail };
  }

  function riderGeo(style, c1, c2, suit, helmet) {
    const k = KIT[style], b = new Buf(), h = new Buf(), z = f => -f;
    const hip = [0, k.hip[1], z(k.hip[0])], neck = [0, k.neck[1], z(k.neck[0])], up = [0, hip[1] + (neck[1] - hip[1]) * .6, hip[2] + (neck[2] - hip[2]) * .62];
    ball(b, [0, hip[1] + .03, hip[2]], .17, suit, [1, .8, 1]);
    rod(b, [0, hip[1], hip[2]], up, .15, .175, suit, 10); rod(b, up, [0, neck[1] - .03, neck[2] + .02], .18, .12, c1, 10); ball(b, up, .178, suit);
    // racing stripe across the back
    b.box(0, (up[1] + neck[1]) / 2 + .09, (up[2] + neck[2]) / 2 + .09, .07, .03, .3, c2, 0, Math.atan2(neck[1] - up[1], -(neck[2] - up[2])));
    for (const s of [-1, 1]) {
      const sh = [s * .2, neck[1] - .07, neck[2] + .03], el = [s * .33, (sh[1] + k.hand[1]) / 2 - .05, (sh[2] + z(k.hand[0])) / 2 + .05], ha = [s * .29, k.hand[1] + .01, z(k.hand[0])];
      ball(b, sh, .095, c1); rod(b, sh, el, .075, .06, suit); ball(b, el, .062, c2); rod(b, el, ha, .058, .042, suit); ball(b, ha, .055, DARK);
      const kn = [s * .24, k.knee[1], z(k.knee[0])], fo = [s * .21, k.foot[1], z(k.foot[0])];
      rod(b, [s * .1, hip[1], hip[2]], kn, .105, .08, suit); ball(b, kn, .083, c2); rod(b, kn, [fo[0], fo[1] + .04, fo[2]], .075, .055, suit); b.box(fo[0], fo[1], fo[2] - .05, .09, .09, .25, DARK);
    }
    const hd = [0, neck[1] + .13, neck[2] - .07];
    if (helmet === 1) { ball(b, [0, hd[1] - .03, hd[2] - .03], .118, '#c98f6b', [.95, 1.05, 1]); ball(h, [0, hd[1] + .03, hd[2] + .025], .145, c1, [.95, .95, 1.02]); h.box(0, hd[1] + .02, hd[2] - .125, .2, .055, .05, '#11161c'); h.box(0, hd[1] + .09, hd[2] - .15, .2, .02, .1, c2); }
    else { ball(h, hd, .145, c1, [.92, 1.02, 1.08]); ball(h, [0, hd[1] + .005, hd[2] - .035], .128, '#11161c', [1, .55, 1.02]); h.box(0, hd[1] + .125, hd[2] + .02, .05, .05, .22, c2); ball(h, [0, hd[1] - .07, hd[2] - .06], .10, c2, [1, .7, 1.05]); }
    if (helmet === 2) for (let i = 0; i < 7; i++) { const a = -.75 + i * .36; h.add(new THREE.ConeGeometry(.036, .2, 6), M(0, hd[1] + Math.cos(a) * .2, hd[2] + Math.sin(a) * .21, 0, 1, 1, 1, a), i % 2 ? c1 : c2); }
    if (helmet === 3) for (const s of [-1, 1]) { rod(h, [s * .11, hd[1] + .05, hd[2]], [s * .24, hd[1] + .09, hd[2]], .045, .036, '#efe6cf'); rod(h, [s * .24, hd[1] + .09, hd[2]], [s * .30, hd[1] + .2, hd[2] - .02], .036, .022, '#efe6cf'); rod(h, [s * .30, hd[1] + .2, hd[2] - .02], [s * .28, hd[1] + .31, hd[2] - .05], .022, .004, '#efe6cf'); }
    return { suit: b.geo(), helmet: h.geo() };
  }

  // What you see of yourself in first person: bars, gloves, mirrors and a dial that works. BARS: how high the bars sit in this view,
  // a little above the real ones so that they clear the bodywork and stay in the picture
  const BARS = { naked: 1.12, cafe: 1.14, sport: 1.15, hyper: 1.03, cruiser: 1.10 }, pits = {}, glass = new THREE.MeshStandardMaterial({ color: '#9fc4dc', roughness: .1, metalness: .1, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
  let dial = null;
  function cockpit(style, c1, c2, suit) {
    const key = [style, c1, c2, suit].join(); if (pits[key]) return pits[key];
    const k = KIT[style], b = new Buf(), m = new Buf(), y = BARS[style], f = k.hand[0], D = [f + .08, y + .05, .8];
    rod(m, [-.38, y, -f], [.38, y, -f], .015, .015, STEEL);
    for (const s of [-1, 1]) {
      rod(b, [s * .21, y, -f], [s * .39, y, -f], .021, .021, RUB); ball(m, [s * .4, y, -f], .024, c2); m.box(s * .185, y, -f, .04, .05, .05, DARK); rod(m, [s * .19, y - .005, -f - .03], [s * .38, y - .012, -f - .075], .007, .006, STEEL);
      // sleeve, cuff, glove and fingers wrapped over the grip
      const el = [s * .41, y - .17, -f + .36], wr = [s * .315, y + .015, -f + .085]; rod(b, el, wr, .066, .043, suit, 10); rod(b, [el[0] + (wr[0] - el[0]) * .72, el[1] + (wr[1] - el[1]) * .72, el[2] + (wr[2] - el[2]) * .72], wr, .054, .05, c1, 10);
      ball(b, [s * .3, y + .028, -f + .035], .046, DARK, [1, .72, 1.2]); for (let i = 0; i < 4; i++) { const x = s * (.262 + i * .025); rod(b, [x, y + .034, -f + .005], [x, y + .012, -f - .034], .0125, .011, DARK); } rod(b, [s * .262, y + .02, -f + .04], [s * .235, y + .012, -f + .005], .014, .012, DARK); b.box(s * .3, y + .057, -f + .03, .07, .012, .04, c2);
      rod(m, [s * .2, y + .01, -f - .01], [s * .36, y + .15, -f - .05], .007, .006, DARK); m.box(s * .39, y + .175, -f - .05, .14, .075, .022, DARK, 0, -.1); m.box(s * .39, y + .176, -f - .037, .122, .058, .006, '#a9bccb', 0, -.1);
    }
    b.box(0, D[1] - .005, -D[0] - .012, .215, .112, .03, DARK, 0, -D[2] + .0);
    return pits[key] = { matte: b.geo(), metal: m.geo(), dash: D };
  }
  function dialMat() {
    if (dial) return dial; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const m = new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false }); let old = '';
    return dial = { m, draw(mph, n, hot) { const k = [mph, Math.round(n * 40), hot].join(); if (k === old) return; old = k; g.fillStyle = '#0d1216'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; g.textAlign = 'right'; g.font = 'italic 800 92px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(mph, 168, 82); g.textAlign = 'left'; g.font = '600 26px Barlow,sans-serif'; g.fillText('mph', 180, 80); g.fillStyle = '#2b363e'; g.fillRect(14, 98, 228, 18); g.fillStyle = hot ? '#ff8a2a' : '#19b5ff'; g.fillRect(14, 98, 228 * n, 18); t.needsUpdate = true; } };
  }
  const cache = {}, shared = {};
  function make(style, c1, c2, { suit = '#24252b', helmet = 0, extra = 0, pit = false } = {}) {
    const key = [style, c1, c2, suit, helmet].join(), k = KIT[style];
    const q = cache[key] || (cache[key] = { b: bikeGeo(style, c1, c2), r: riderGeo(style, c1, c2, suit, helmet), w: [wheel(style === 'cruiser' ? 1.25 : .95, style === 'cruiser' ? STEEL : c2), wheel(style === 'cruiser' ? 2.1 : 1.6, style === 'cruiser' ? STEEL : c2)] });
    const root = new THREE.Group(), lean = new THREE.Group(), bike = new THREE.Group(), rider = new THREE.Group(); root.add(lean); lean.add(bike, rider);
    const add = (p, g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = m !== mats.glow; p.add(o); return o; };
    add(bike, q.b.gloss, mats.gloss); add(bike, q.b.metal, mats.metal); add(bike, q.b.light, mats.glow); const bar = add(bike, q.b.bar, mats.metal), shield = q.b.shield ? add(bike, q.b.shield, mats.metal) : null; add(rider, q.r.suit, mats.matte); add(rider, q.r.helmet, mats.gloss);
    const f = add(bike, q.w[0], mats.matte), r = add(bike, q.w[1], mats.matte); f.position.set(0, .34, -k.wf); r.position.set(0, .34, -k.wr);
    const leg = new Buf(); rod(leg, [.1, k.hip[1], -k.hip[0]], [.62, .92, -k.hip[0] - .1], .1, .075, suit); rod(leg, [.62, .92, -k.hip[0] - .1], [1.12, .95, -k.hip[0] - .12], .07, .055, suit); leg.box(1.16, 1.0, -k.hip[0] - .12, .1, .26, .1, DARK);
    const kick = add(rider, leg.geo(), mats.matte); kick.visible = false;
    // extras. wave: the piece of cloth the game flaps in the wind, hinged where it is tied on
    let wave = null; const ty = q.b.tail[0], tz = q.b.tail[1];
    if (extra === 1) { const e = new Buf(); e.box(0, k.hip[1] + .13, -k.hip[0] + .34, .3, .2, .3, '#2a2a2e'); e.box(0, k.hip[1] + .235, -k.hip[0] + .34, .31, .03, .31, c2); for (const x of [-.09, .09]) e.box(x, k.hip[1] + .13, -k.hip[0] + .34, .03, .21, .32, c1); add(bike, e.geo(), mats.matte); }
    if (extra === 2) { const e = new Buf(), w = new Buf(); rod(e, [.1, ty - .05, tz - .1], [.1, ty + 1.05, tz + .12], .012, .008, STEEL); add(bike, e.geo(), mats.metal); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) w.box(0, -.07 - j * .11, .08 + i * .15, .012, .11, .15, (i + j) % 2 ? c1 : c2); wave = add(bike, w.geo(), mats.matte); wave.position.set(.1, ty + 1.04, tz + .12); }
    if (extra === 3) { const w = new Buf(); for (let i = 0; i < 6; i++) { w.box(0, -.012 * i * i, .08 + i * .16, .36 + i * .05, .02, .19, i === 5 ? c2 : c1, 0, Math.atan(.15 * i)); } wave = add(rider, w.geo(), mats.matte); wave.position.set(0, k.neck[1] + .01, -k.neck[0] + .05); }
    // first(true) swaps your body for what you would see from inside the helmet. eye: where that is
    const body = rider.children.filter(o => o !== kick), eye = V(0, BARS[style] + .385, -k.hand[0] + .5); let cock = null, on = false;
    if (pit) { const q = cockpit(style, c1, c2, suit); cock = new THREE.Group(); add(cock, q.matte, mats.matte); add(cock, q.metal, mats.metal); const s = new THREE.Mesh(shared.dial || (shared.dial = new THREE.PlaneGeometry(.2, .1)), dialMat().m); s.position.set(0, q.dash[1], -q.dash[0]); s.rotation.x = -q.dash[2]; s.translateZ(.012); cock.add(s); cock.visible = false; bike.add(cock); }
    const first = v => { if (v === on || !cock) return; on = v; cock.visible = v; bar.visible = !v; for (const o of body) o.visible = !v; if (shield) shield.material = v ? glass : mats.metal; kick.position.z = v ? -.75 : 0; };
    return { first, eye, dial: pit ? dialMat().draw : null, wave, root, lean, bike, rider, wheels: [f, r], kick, ex: q.b.ex, tail: q.b.tail, rearZ: -k.wr, style };
  }

  // Traffic, one geometry per type; paint comes from the instance colour.
  function carGeo(type) {
    const b = new Buf(), L = new Buf(), G = '#1c262e', W = '#ffffff';
    const S = {
      sedan: { l: 2.3, w: .95, body: [[2.28, .45], [2.26, .72], [1.3, .88], [-1.5, .92], [-2.26, .86], [-2.28, .40]], cab: [[1.0, .86], [.45, 1.40], [-.75, 1.42], [-1.55, .90]] },
      hatch: { l: 2, w: .92, body: [[1.98, .45], [1.94, .76], [1.1, .94], [-1.9, .98], [-1.98, .42]], cab: [[.95, .92], [.35, 1.50], [-1.35, 1.52], [-1.82, .96]] },
      van: { l: 2.6, w: 1.05, body: [[2.58, .42], [2.5, .95], [1.75, 1.15], [1.1, 2.15], [-2.5, 2.2], [-2.58, .42]], cab: [[1.82, 1.18], [1.22, 2.02], [.3, 2.02], [.3, 1.2]] },
      pickup: { l: 2.7, w: 1.05, body: [[2.68, .5], [2.64, 1.0], [1.5, 1.12], [-.55, 1.12], [-2.64, 1.1], [-2.68, .5]], cab: [[1.35, 1.10], [.8, 1.78], [-.45, 1.8], [-.6, 1.12]] },
    }[type];
    if (S) {
      b.add(profile(S.body, S.w * 2, { smooth: false, bevel: .09 }), M(), W);
      b.add(profile(S.cab, S.w * 2 - (type === 'van' ? -.01 : .22), { smooth: false, bevel: type === 'van' ? .09 : .05 }), M(), G);
      if (type !== 'van') { const c = S.cab; b.box(0, c[1][1] + .02, -(c[1][0] + c[2][0]) / 2, S.w * 2 - .34, .05, c[1][0] - c[2][0], W); for (const x of [-1, 1]) b.box(x * (S.w - .12), (c[1][1] + c[0][1]) / 2, -(c[1][0] + c[2][0]) / 2 + .05, .05, c[1][1] - c[0][1], .09, W); }
      if (type === 'pickup') b.box(0, 1.1, 1.62, 1.75, .06, 1.9, '#222226');
      b.box(0, .36, 0, S.w * 1.9, .22, S.l * 1.9, '#2a2b30');
      for (const x of [-1, 1]) { L.box(x * S.w * .7, .68, -S.l + .03, .34, .13, .06, '#fff3cf'); L.box(x * S.w * .72, type === 'van' ? .95 : .78, S.l - .02, .32, .13, .06, '#ff2a1a'); }
      b.box(0, .52, -S.l + .02, S.w * .8, .16, .06, '#141518');
    } else {
      const bus = type === 'bus', l = bus ? 5.6 : 5;
      if (bus) {
        b.box(0, 1.75, 0, 2.5, 2.7, 11.1, W); b.box(0, 2.15, .1, 2.54, .95, 10.3, G); b.box(0, 2.0, -5.56, 2.2, 1.5, .06, G); for (let i = -4; i < 5; i++) b.box(0, 2.15, i * 1.15, 2.56, .97, .12, W); b.box(0, 1.2, 0, 2.56, .18, 11.12, '#f4f1ea'); b.box(0, 3.14, .6, 1.6, .18, 3, '#d8dade');
      } else {
        b.box(0, 2.05, .9, 2.55, 2.9, 8.0, '#eceae4'); b.box(0, 1.1, .9, 2.57, .5, 8.02, W); b.add(profile([[5, .5], [4.95, 1.3], [4.55, 2.5], [3.3, 2.7], [3.3, .5]], 2.35, { smooth: false, bevel: .08 }), M(), W); b.add(profile([[4.98, 1.42], [4.62, 2.38], [3.9, 2.38], [3.9, 1.42]], 2.38, { smooth: false, bevel: .05 }), M(), G); b.box(0, .5, 0, 1.6, .3, 9.6, '#222226');
      }
      for (const x of [-1, 1]) { L.box(x * .9, .8, -l + .02, .36, .18, .06, '#fff3cf'); L.box(x * 1.0, 1.0, l - .05 + (bus ? 0 : -.06), .26, .3, .08, '#ff2a1a'); }
    }
    const wl = S ? S.l * .62 : 3.4, r = S ? .34 : .5, wx = S ? S.w - .1 : 1.12;
    for (const x of [-1, 1]) for (const zz of S ? [-1, 1] : [-1, .55, .9]) { b.add(cyl(12), M(x * wx, r, zz * wl, 0, r, .24, r, 0, Math.PI / 2), RUB); b.add(cyl(8), M(x * (wx + .05), r, zz * wl, 0, r * .55, .18, r * .55, 0, Math.PI / 2), '#8b9098'); }
    return { body: b.geo(), light: L.geo() };
  }
  const CARTINT = ['#d9dce0', '#2f3238', '#8a1f1a', '#26507e', '#c9a227', '#5d6b6e', '#f1eee6', '#3c6e5a', '#b5552b', '#9aa3ab'];
  return { make, mats, carGeo, CARTINT, KIT };
})();
