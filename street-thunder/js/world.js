// Turns a course plus a theme into meshes: road, blocks, props, tunnels, bridges, sky, weather.
const World = (() => {
  const { Buf, C, mix, M, V, profile, cyl, rod, ball } = Mesh3, { rng, clamp, lerp, smooth, STEP, TUN, BRIDGE, ALLEY } = Track;
  const CH = 40; // samples per chunk (160 m)
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = (c, rep = true) => { const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

  // ---------- textures ----------
  function roadTex(oneway, wet) {
    return tex(canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const R = rng(7);
      for (let i = 0; i < 9000; i++) { const v = 205 + R() * 50 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(R() * w, R() * h, 2, 2); }
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,.09)'; const x = (i + .5) * w / 4; g.fillRect(x - 30, 0, 18, h); g.fillRect(x + 12, 0, 18, h); }
      g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let j = 0; j < 8; j++) g.lineTo(x += (R() - .5) * 50, y += R() * 30); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(150, 300, 90, 70); g.fillRect(330, 90, 60, 110);
      g.fillStyle = '#fff'; const L = (x, a, b, c = '#fff') => { g.fillStyle = c; g.shadowColor = 'transparent'; g.fillRect(x - 3, a, 6, b - a); };
      // paint brighter than the asphalt by darkening everything else
      const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] *= .62; d.data[i + 1] *= .62; d.data[i + 2] *= .62; } g.putImageData(d, 0, 0);
      L(10, 0, h); L(w - 10, 0, h); L(w / 4, 60, 240); L(w * .75, 60, 240); L(w / 4, 316, 496); L(w * .75, 316, 496);
      if (oneway) { L(w / 2, 60, 240); L(w / 2, 316, 496); } else { L(w / 2 - 7, 0, h, '#ffc21a'); L(w / 2 + 7, 0, h, '#ffc21a'); }
    }));
  }
  function facade(kind, lit, seed) {
    const S = 512, n = 8, cs = S / n, R = rng(seed), em = canvas(S, S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }), eg = em.getContext('2d');
    const warm = ['#ffd58a', '#ffe9b8', '#ffc46a', '#cfe6ff', '#ffdf9f'];
    const c = canvas(S, S, g => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
      if (kind === 'brick') { for (let y = 0; y < S; y += 8) for (let x = (y / 8 % 2) * 8; x < S; x += 16) { const v = 215 + R() * 40 | 0; g.fillStyle = `rgb(${v},${v - 5},${v - 8})`; g.fillRect(x, y, 15, 7); } g.globalAlpha = .25; g.fillStyle = '#555'; for (let y = 7; y < S; y += 8) g.fillRect(0, y, S, 1); g.globalAlpha = 1; }
      if (kind === 'metal' || kind === 'wood') for (let i = 0; i < S; i += 8) { const v = 200 + R() * 50 | 0; g.fillStyle = `rgb(${v},${v},${v})`; kind === 'wood' ? g.fillRect(0, i, S, 7) : g.fillRect(i, 0, 5, S); g.fillStyle = 'rgba(0,0,0,.25)'; kind === 'wood' ? g.fillRect(0, i + 7, S, 1) : g.fillRect(i + 5, 0, 3, S); }
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
        const x = q * cs, y = r * cs, on = R() < lit; let wx, wy, ww, wh;
        if (kind === 'glass') { wx = x + 2; wy = y + 10; ww = cs - 4; wh = cs - 12; } else if (kind === 'metal') { if (r % 2) continue; wx = x + 8; wy = y + 14; ww = cs - 16; wh = 24; } else { wx = x + 17; wy = y + 12; ww = 30; wh = 38; }
        const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#6f8ea3'); gr.addColorStop(.5, '#3b5060'); gr.addColorStop(1, '#22303a'); g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
        if (kind === 'glass') { g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx + ww * .6, wy); g.lineTo(wx + ww * .9, wy); g.lineTo(wx + ww * .3, wy + wh); g.fill(); g.fillStyle = '#c9cfd4'; g.fillRect(x, y, cs, 8); }
        else if (kind !== 'metal') { g.fillStyle = '#efe7d8'; g.fillRect(wx - 3, wy + wh, ww + 6, 4); g.fillRect(wx - 2, wy - 4, ww + 4, 4); g.fillRect(wx + ww / 2 - 1, wy, 2, wh); g.fillRect(wx, wy + wh / 2 - 1, ww, 2); if (R() < .2) { g.fillStyle = '#d7d2c6'; g.fillRect(wx, wy, ww, wh * (.2 + R() * .4)); } }
        if (on) { const k = warm[R() * warm.length | 0]; eg.globalAlpha = .55 + R() * .45; eg.fillStyle = k; eg.fillRect(wx, wy, ww, wh); eg.globalAlpha = 1; eg.fillStyle = '#000'; if (kind === 'glass') eg.fillRect(wx + ww * R(), wy, 3, wh); else { eg.fillRect(wx + ww / 2 - 1, wy, 2, wh); eg.fillRect(wx, wy + wh / 2 - 1, ww, 2); } }
      }
    });
    return [tex(c), tex(em)];
  }
  function shopTex(night) {
    const W = 1024, H = 192, R = rng(33), em = canvas(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }), e = em.getContext('2d');
    const names = ['NOODLES', 'PAWN', 'TATTOO', 'DINER', 'RECORDS', 'LAUNDRY'], col = ['#c8321f', '#1f6f8f', '#d99a1c', '#2c7a55', '#6a3a86', '#b8441c'];
    const c = canvas(W, H, g => {
      g.fillStyle = '#8a8580'; g.fillRect(0, 0, W, H); const w = W / 6;
      for (let i = 0; i < 6; i++) {
        const x = i * w; g.fillStyle = '#3a3a3e'; g.fillRect(x + 6, 66, w - 12, H - 66); const gl = g.createLinearGradient(0, 74, 0, H); gl.addColorStop(0, '#ffdf9a'); gl.addColorStop(1, '#8a5f34'); g.fillStyle = gl; g.fillRect(x + 12, 76, w * .56, H - 92); g.fillRect(x + w * .68, 76, w * .24, H - 78);
        g.fillStyle = 'rgba(30,20,20,.55)'; for (let j = 0; j < 6; j++) g.fillRect(x + 18 + R() * w * .45, 110 + R() * 40, 8 + R() * 14, 60); g.fillStyle = col[i]; g.fillRect(x + 4, 8, w - 8, 36); for (let j = 0; j < 8; j++) { g.fillStyle = j % 2 ? '#f4efe4' : col[i]; g.beginPath(); const a = x + 4 + j * (w - 8) / 8; g.moveTo(a, 46); g.lineTo(a + (w - 8) / 8, 46); g.lineTo(a + (w - 8) / 8, 66); g.lineTo(a, 66); g.fill(); }
        g.fillStyle = '#fff'; g.font = '800 27px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[i], x + w / 2, 27);
        e.fillStyle = '#d9a05a'; e.globalAlpha = .9; e.fillRect(x + 12, 76, w * .56, H - 92); e.fillRect(x + w * .68, 76, w * .24, H - 78); e.globalAlpha = .8; e.fillStyle = '#fff'; e.font = g.font; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillText(names[i], x + w / 2, 27);
      }
    });
    return [tex(c), tex(em)];
  }
  // Sign atlas: 4 columns x 8 rows; u,v rect by index
  const ADS = [['START', '#e8321a', '#fff'], ['FINISH', '#111', '#fff'], ['CHECKPOINT', '#19b5ff', '#fff'], ['BRIDGE OUT', '#f2b705', '#111'], ['ZAPP COLA', '#c81f2f', '#fff'], ['MUDFLAP TIRES', '#f4f1ea', '#111'], ['BIG LOU LAW', '#123a7a', '#ffd23d'], ['HOTEL', '#1a1030', '#ff4fa0'], ['THUNDER FM 99', '#101014', '#19b5ff'], ['KRUNCH', '#f28a1c', '#fff'], ['OCTANE COFFEE', '#5a2f1c', '#ffe0b0'], ['RENT-A-WRENCH', '#0f8f83', '#fff'], ['BAR', '#101014', '#ffd23d'], ['ARCADE', '#1a1030', '#8dff5a'], ['24 HR', '#101014', '#ff4a3a'], ['RAMEN', '#1a1030', '#21d4ff']];
  let signs; const signTex = () => signs || (signs = tex(canvas(1024, 1024, (g, W) => ADS.forEach(([t, b, f], i) => {
    const x = i % 2 * 512, y = (i >> 1) * 128; g.fillStyle = b; g.fillRect(x, y, 512, 128); g.strokeStyle = f; g.lineWidth = 5; if (i > 2) g.strokeRect(x + 9, y + 9, 494, 110);
    if (i === 1) for (let a = 0; a < 32; a++) for (let j = 0; j < 2; j++) { g.fillStyle = (a + j) % 2 ? '#fff' : '#111'; g.fillRect(x + a * 16, y + j * 12, 16, 12); g.fillRect(x + a * 16, y + 104 + j * 12, 16, 12); }
    g.fillStyle = f; g.font = 'italic 800 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 256, y + 68, 470);
  })), false));
  const signUV = i => { const u = i % 2 / 2, v = 1 - (i >> 1) / 8; return [[u + .002, v - .124], [u + .498, v - .124], [u + .498, v - .001], [u + .002, v - .001]]; };
  const haloTex = (() => { let t; return () => t || (t = tex(canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.2, 'rgba(255,255,255,.55)'); r.addColorStop(.5, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), false)); })();

  // ---------- prop templates, built once ----------
  const P = {};
  function prop(k) {
    if (P[k]) return P[k]; const b = new Buf(), L = new Buf();
    if (k === 'palm') { let x = 0; for (let i = 0; i < 6; i++) { rod(b, [x, i * 1.5, 0], [x + .12 + i * .05, (i + 1) * 1.5, 0], .2 - i * .012, .18 - i * .012, i % 2 ? '#8f6a4a' : '#a37a55', 6); x += .12 + i * .05; } for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .2, c = Math.cos(a), s = Math.sin(a), g = i % 2 ? '#3f8a4a' : '#2f6f3f'; let p = [x, 9, 0]; for (let j = 1; j < 4; j++) { const r = j * 1.15, q = [x + c * r, 9 + .55 * j - .32 * j * j, s * r], w = [.38, .42, .3, .05], n = [-s, 0, c]; const A = d => [p[0] + n[0] * d * w[j - 1], p[1] - Math.abs(d) * .16, p[2] + n[2] * d * w[j - 1]], B = d => [q[0] + n[0] * d * w[j], q[1] - Math.abs(d) * .16, q[2] + n[2] * d * w[j]]; b.quad(A(0), B(0), B(1), A(1), g); b.quad(A(-1), B(-1), B(0), A(0), g); b.quad(A(1), B(1), B(0), A(0), g); b.quad(A(0), B(0), B(-1), A(-1), g); p = q; } } }
    if (k === 'tree') { rod(b, [0, 0, 0], [0, 3, 0], .2, .13, '#6a4a34', 6); for (const [x, y, z, r, c] of [[0, 4.3, 0, 1.7, '#5f9a48'], [.9, 3.7, .4, 1.2, '#4d8540'], [-.8, 3.8, -.5, 1.25, '#71a850'], [.1, 5.3, -.2, 1.1, '#7fb65a']]) b.add(new THREE.IcosahedronGeometry(1, 1), M(x, y, z, 0, r, r * .9, r), c); }
    if (k === 'pine') { rod(b, [0, 0, 0], [0, 1.4, 0], .24, .2, '#5a4132', 6); for (let i = 0; i < 4; i++) { const r = 2.1 - i * .46; b.add(new THREE.ConeGeometry(r, 2.3, 8), M(0, 2.2 + i * 1.45, 0, i * .4), '#2f5a4c'); b.add(new THREE.ConeGeometry(r * .8, 1.3, 8), M(0, 2.75 + i * 1.45, 0, i * .4), '#eef4f7'); } }
    if (k === 'cactus') { b.add(new THREE.CapsuleGeometry(.3, 3, 3, 8), M(0, 1.8, 0), '#4f7f4a'); for (const s of [-1, 1]) { rod(b, [0, 1.5 + s * .3, 0], [s * .9, 1.6 + s * .3, 0], .2, .2, '#4f7f4a'); b.add(new THREE.CapsuleGeometry(.2, 1, 3, 8), M(s * .9, 2.2 + s * .3, 0), '#5b8f54'); } }
    if (k === 'lamp') { rod(b, [0, 0, 0], [0, 7.4, 0], .11, .07, '#3c4046', 6); rod(b, [0, 7.3, 0], [2.3, 7.8, 0], .06, .05, '#3c4046', 5); b.box(2.5, 7.78, 0, .9, .14, .34, '#3c4046'); L.box(2.5, 7.69, 0, .74, .04, .26, '#ffffff'); }
    if (k === 'pole') { rod(b, [0, 0, 0], [0, 8.5, 0], .16, .12, '#6a4f3a', 6); b.box(0, 7.8, 0, .14, .14, 2.6, '#6a4f3a'); b.box(0, 7.1, 0, .14, .14, 2.0, '#6a4f3a'); }
    if (k === 'rock') { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, R = rng(5), m = {}; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(), s = m[q] || (m[q] = .78 + R() * .4); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * .8, p.getZ(i) * s); } g.computeVertexNormals(); b.add(g, M(), '#ffffff'); }
    if (k === 'snowpile') b.add(new THREE.SphereGeometry(1, 8, 5), M(0, 0, 0, 0, 2.2, 1, 1.4), '#f4f8fa');
    if (k === 'crane') { const Y = '#e8a21a'; for (const x of [-5, 5]) for (const z of [-3, 3]) b.box(x, 11, z, .8, 22, .8, Y); b.box(0, 22, 0, 12, 1.4, 7.4, Y); b.box(0, 26, -6, 1.6, 1.6, 40, Y); b.box(0, 30, 0, .8, 9, .8, Y); rod(b, [0, 34, 0], [0, 26, -24], .12, .12, '#444'); rod(b, [0, 34, 0], [0, 26, 12], .12, .12, '#444'); b.box(0, 24, -5, 2.6, 2.6, 3, '#d9dde0'); for (const x of [-5, 5]) b.box(x, 12, 0, .5, .5, 6, Y); }
    if (k === 'stack') { b.add(new THREE.CylinderGeometry(1.5, 2.4, 34, 14), M(0, 17, 0), '#8d5a48'); for (const y of [27, 31]) b.add(new THREE.CylinderGeometry(1.72, 1.8, 1.8, 14), M(0, y, 0), '#e9e2d8'); L.add(new THREE.CylinderGeometry(1.2, 1.2, .4, 10), M(0, 34.1, 0), '#ff7a2a'); }
    P[k] = { b: b.geo(), l: L.empty ? null : L.geo() }; return P[k];
  }

  function build(T, scene, quality) {
    const th = THEMES[T.def.theme], main = T.main, paths = [main, ...T.cuts.map(c => c.path)], R = rng(T.def.id.charCodeAt(1) * 7919 + T.def.id.length), group = new THREE.Group(); scene.add(group);
    const baseY = T.minY - (th.drop || 6), chunks = [], halos = [], disposables = [];
    const nCh = Math.ceil(main.n / CH); for (let i = 0; i < nCh; i++) chunks.push({ plain: new Buf(), glow: new Buf(), sign: new Buf(), road: new Buf(), fac: new Buf(), shop: new Buf(), wet: new Buf(), halo: [], hc: [] });
    const chunkAt = s => chunks[clamp(s / STEP / CH | 0, 0, nCh - 1)];
    // occupancy grid of road samples
    const grid = new Map(), key = (x, z) => (Math.round(x / 40)) + ',' + Math.round(z / 40);
    paths.forEach(p => { for (let i = 0; i < p.n; i++) { const k = key(p.x[i], p.z[i]); (grid.get(k) || grid.set(k, []).get(k)).push([p.x[i], p.z[i], p.w + p.side, p.y[i], p === main]); } });
    const freeRect = (x, z, h, hw, hd, pad = 1.2) => { const c = Math.cos(h), s = Math.sin(h), cx = Math.round(x / 40), cz = Math.round(z / 40), rr = Math.ceil((Math.hypot(hw, hd) + 16) / 40) + 0; for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) for (const q of grid.get((cx + i) + ',' + (cz + j)) || []) { const dx = q[0] - x, dz = q[1] - z, r = q[2] + pad; if (Math.abs(dx * c + dz * s) < hd + r && Math.abs(-dx * s + dz * c) < hw + r) return false; } return true; };
    const at = (p, i, d, y = 0) => { i = clamp(i, 0, p.n - 1); const h = p.h[i]; return [p.x[i] + Math.cos(h) * d, p.y[i] + y, p.z[i] + Math.sin(h) * d]; };
    const inGap = i => main.gaps.some(g => i * STEP >= g.s - 1 && i * STEP < g.s + g.len - 1);
    const openAt = (i, sd) => T.cuts.some(c => c.side === sd && ((i * STEP > c.s0 - 2 && i * STEP < c.sSplit + 4) || (i * STEP > c.sMerge - 4 && i * STEP < c.s1 + 2)) && c.edge(i * STEP) > main.w + 1.5);

    // ---------- main road ----------
    const W = main.w, SW = main.side, roadC = C(th.road).clone().multiplyScalar(1.55);
    for (let i = 0; i < main.n - 1; i++) {
      const c = chunks[i / CH | 0], j = i + 1, fl = main.fl[i], br = fl & BRIDGE, tun = fl & TUN, gap = inGap(i), v0 = (i % 6) / 6, v1 = v0 + 1 / 6;
      if (!gap) c.road.quad(at(main, i, -W), at(main, i, W), at(main, j, W), at(main, j, -W), roadC, [[0, v0], [1, v0], [1, v1], [0, v1]]);
      for (const sd of [-1, 1]) {
        const Q = (d0, y0, d1, y1, col, b = c.plain) => sd > 0 ? b.quad(at(main, i, d0, y0), at(main, i, d1, y1), at(main, j, d1, y1), at(main, j, d0, y0), col) : b.quad(at(main, i, -d1, y1), at(main, i, -d0, y0), at(main, j, -d0, y0), at(main, j, -d1, y1), col);
        const open = openAt(i, sd), E = W + SW;
        if (!gap) {
          if (!open) { Q(W, 0, W + .25, .14, '#d9d4cc'); Q(W + .25, .14, E, .14, (i >> 1) % 2 ? th.walk : mix(th.walk, '#000', .07)); } else Q(W, -.02, W + 8, -.06, mix(th.road, th.ground, .35));
          if (!open) { // barrier that matches where the rules stop you
            const k = main.k[i + 2] || 0, hot = Math.abs(k) > .0035 && Math.sign(k) !== sd, col = hot ? ((i % 2) ? '#f4f1ea' : '#d3281a') : th.rail, hgt = tun ? .5 : br ? 1.15 : .8;
            Q(E - .1, .1, E, hgt, col); Q(E, hgt, E + .28, hgt, mix(col, '#fff', .2)); c.plain.quad(...(sd > 0 ? [at(main, j, E + .28, hgt), at(main, i, E + .28, hgt), at(main, i, E + .28, -.3), at(main, j, E + .28, -.3)] : [at(main, i, -E - .28, hgt), at(main, j, -E - .28, hgt), at(main, j, -E - .28, -.3), at(main, i, -E - .28, -.3)]), mix(col, '#000', .3));
            if (th.night && i % 2 === 0 && !tun) { const a = at(main, i, sd * (E - .12), hgt - .12), b2 = at(main, j, sd * (E - .12), hgt - .12); c.glow.quad(...(sd > 0 ? [a, b2, [b2[0], b2[1] + .09, b2[2]], [a[0], a[1] + .09, a[2]]] : [b2, a, [a[0], a[1] + .09, a[2]], [b2[0], b2[1] + .09, b2[2]]]), hot ? '#ff5a3a' : th.neon ? th.neon[(i >> 4) % th.neon.length] : th.lamp); }
          }
        }
        // ground to the horizon line, or a deck edge when elevated
        if (br || th.elevated) { if (!gap) c.plain.quad(...(sd > 0 ? [at(main, j, E + .3, 0), at(main, i, E + .3, 0), at(main, i, E + .1, -1.6), at(main, j, E + .1, -1.6)] : [at(main, i, -E - .3, 0), at(main, j, -E - .3, 0), at(main, j, -E - .1, -1.6), at(main, i, -E - .1, -1.6)]), mix(th.walk, '#000', .35)); }
        else { const far = th.water === sd ? 16 : 74; Q(E, -.1, far, -.14, i % 5 < 3 ? th.ground : mix(th.ground, '#000', .05)); Q(far, -.14, far + 14, baseY - main.y[i] - 1, mix(th.ground, '#000', .12)); }
        if (tun) {
          const H = 5.6, wc = mix(th.walk, '#000', .45), wl = mix('#d9cfbf', th.fog[0], .3); const q2 = (a0, y0, a1, y1, col, b = c.plain) => sd > 0 ? b.quad(at(main, i, a0, y0), at(main, i, a1, y1), at(main, j, a1, y1), at(main, j, a0, y0), col) : b.quad(at(main, j, -a0, y0), at(main, j, -a1, y1), at(main, i, -a1, y1), at(main, i, -a0, y0), col);
          q2(E + .1, .4, E + .1, 2, wl); q2(E + .1, 2, E + .1, 4, wc); q2(E + .1, 4, W - 2, H + .8, wc); q2(W - 2, H + .8, 0, H + .9, mix(th.walk, '#000', .6));
          c.glow.quad(...(sd > 0 ? [at(main, i, E, 3.2), at(main, i, E, 3.38), at(main, j, E, 3.38), at(main, j, E, 3.2)] : [at(main, j, -E, 3.2), at(main, j, -E, 3.38), at(main, i, -E, 3.38), at(main, i, -E, 3.2)]), th.neon ? th.neon[(i >> 3) % th.neon.length] : '#ffb54a'); if (i % 3 === 0) q2(4.6, H + .7, 3.4, H + .72, '#fff1cf', c.glow);
          Q(E + .1, H + 2.6, E + 5, H + 2.6, mix(th.ground, '#fff', .05)); c.plain.quad(at(main, i, -E, H + 2.6), at(main, i, E, H + 2.6), at(main, j, E, H + 2.6), at(main, j, -E, H + 2.6), th.ground); c.plain.quad(...(sd > 0 ? [at(main, j, E + 5, H + 2.6), at(main, i, E + 5, H + 2.6), at(main, i, E + 5, -1), at(main, j, E + 5, -1)] : [at(main, i, -E - 5, H + 2.6), at(main, j, -E - 5, H + 2.6), at(main, j, -E - 5, -1), at(main, i, -E - 5, -1)]), mix(th.walk, '#000', .3));
        }
      }
      if (tun && (!(main.fl[i - 1] & TUN) || !(main.fl[j] & TUN))) { // portal
        const first = !(main.fl[i - 1] & TUN), n = first ? i : j, h = -main.h[n], pc = mix(th.walk, '#fff', .15); for (const sd of [-1, 1]) { const q = at(main, n, sd * (W + SW + 2.7), 4); c.plain.box(q[0], q[1], q[2], 5, 9.4, 1.2, pc, h); } const q = at(main, n, 0, 7.8); c.plain.box(q[0], q[1], q[2], 2 * (W + SW) + 10.6, 2.6, 1.3, pc, h); for (let a = 0; a < 7; a++) { const t = at(main, n, -9 + a * 3, 6.9); c.glow.box(t[0], t[1], t[2], 1.4, .22, 1.42, a % 2 ? '#fff' : '#ffb02e', h); }
      }
    }
    const post = (s, d, y, sx, sy, sz, col, buf = 'plain') => { const o = main.pos(s, d, {}); chunkAt(s)[buf].box(o.x, o.y + y, o.z, sx, sy, sz, col, -o.h); };
    const board = (s, d, y, w, h, idx, yaw = 0, pth = main) => { const o = pth.pos(s, d, {}), hh = o.h + yaw, rx = Math.cos(hh) * w / 2, rz = Math.sin(hh) * w / 2, bx = -Math.sin(hh) * .12, bz = Math.cos(hh) * .12, cb = chunkAt(pth === main ? s : pth.cut.map(s)); const X = o.x, Y = o.y + y, Z = o.z; cb.sign.quad([X - rx + bx, Y - h / 2, Z - rz + bz], [X + rx + bx, Y - h / 2, Z + rz + bz], [X + rx + bx, Y + h / 2, Z + rz + bz], [X - rx + bx, Y + h / 2, Z - rz + bz], '#fff', signUV(idx)); cb.plain.box(X, Y, Z, w + .3, h + .3, .18, '#2a2b30', -hh); };
    const halo = (x, y, z, col, size, s) => { const c = chunkAt(s); c.halo.push(x, y, z); const k = C(col); c.hc.push(k.r, k.g, k.b); };
    const streak = (s, d, col, len = 13, w = 1.5) => { if (!th.wet || main.gaps.some(g => s + len > g.s && s - len < g.s + g.len)) return; const k = C(col).clone().multiplyScalar(.5), b = chunkAt(s).wet, n = 3; for (let i = 0; i < n; i++) { const a = main.pos(s - len / 2 + len * i / n, d, {}), e = main.pos(s - len / 2 + len * (i + 1) / n, d, {}), q = (o, x) => [o.x + Math.cos(o.h) * x, o.y + .03, o.z + Math.sin(o.h) * x]; b.quad(q(a, -w), q(a, w), q(e, w), q(e, -w), k, [[0, i / n], [1, i / n], [1, (i + 1) / n], [0, (i + 1) / n]]); } };

    // gantries
    const gantry = (s, idx, col) => { for (const d of [-12.6, 12.6]) { post(s, d, 4.2, .7, 8.4, .7, col); post(s, d, .4, 1.3, .8, 1.3, '#2a2b30'); } post(s, 0, 8.3, 25.8, .6, .7, col); post(s, 0, 6.2, 25.2, .3, .4, col); board(s, 0, 7.25, 16, 1.9, idx); for (let i = -2; i < 3; i++) { const o = main.pos(s, i * 5, {}); chunkAt(s).glow.box(o.x, o.y + 8.75, o.z, 1, .3, .5, '#fff2c8', -o.h); } };
    gantry(T.start, 0, '#e8321a'); T.checks.forEach((s, i) => gantry(s, i === T.checks.length - 1 ? 1 : 2, i === T.checks.length - 1 ? '#f4f1ea' : '#19b5ff'));
    for (const s of [T.start, T.finish]) for (let i = 0; i < 24; i++) for (let j = 0; j < 2; j++) { const a = main.pos(s + j * .75, -9 + i * .75, {}), q = (ds, dd) => { const o = main.pos(s + j * .75 + ds, -9 + i * .75 + dd, {}); return [o.x, o.y + .02, o.z]; }; chunkAt(s).plain.quad(q(0, 0), q(0, .75), q(.75, .75), q(.75, 0), (i + j) % 2 ? '#fff' : '#15151a'); }

    // ramps
    for (const r of main.ramps) {
      const b = chunkAt(r.s), n = 6, w = r.w / 2, hy = t => r.h * t * (.55 + .45 * t), q = (t, d, y) => { const o = main.pos(r.s + r.len * t, r.d + d, {}); return [o.x, o.y + y, o.z]; };
      for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n; b.plain.quad(q(a, -w, hy(a) + .02), q(a, w, hy(a) + .02), q(e, w, hy(e) + .02), q(e, -w, hy(e) + .02), r.full ? (i % 2 ? '#f2b705' : '#1c1c20') : (i % 2 ? '#e8321a' : '#f4f1ea')); for (const sd of [-1, 1]) b.plain.quad(...(sd > 0 ? [q(a, w, -.1), q(e, w, -.1), q(e, w, hy(e)), q(a, w, hy(a))] : [q(e, -w, -.1), q(a, -w, -.1), q(a, -w, hy(a)), q(e, -w, hy(e))]), '#5a5b62');
        for (const sd of [-1, 1]) { const d = sd * (w - .15); b.glow.quad(q(a, d - .12, hy(a) + .05), q(a, d + .12, hy(a) + .05), q(e, d + .12, hy(e) + .05), q(e, d - .12, hy(e) + .05), '#ffb02e'); } }
      b.plain.quad(q(1, w, -.1), q(1, -w, -.1), q(1, -w, hy(1)), q(1, w, hy(1)), '#3a3b41');
      if (r.full) { board(r.s - 150, -13.4, 4.6, 7, 1.9, 3); board(r.s - 150, 13.4, 4.6, 7, 1.9, 3); for (const d of [-13.4, 13.4]) post(r.s - 150, d, 2, .3, 4, .3, '#3c4046'); }
    }
    // broken bridge ends
    for (const g of main.gaps) for (const [s, e] of [[g.s, 1], [g.s + g.len, -1]]) for (let i = 0; i < 9; i++) { const l = .6 + R() * 2.2, o = main.pos(s + e * l / 2, -8 + i * 2, {}); chunkAt(s).plain.box(o.x, o.y - .5, o.z, 1.6, .8, l, i % 2 ? '#6f6c6a' : '#56545a', -o.h, 0, (R() - .5) * .2); if (i % 2) { const a = main.pos(s + e * (l + .8), -8 + i * 2, {}); chunkAt(s).plain.box(a.x, a.y - .4, a.z, .08, .08, 1.8, '#8a4a2e', -a.h, e * .2); } }

    // bridges: two portal towers and hanging cables
    for (const m of T.marks) if (m.o.br) { const a = m.s0 + 28, b = m.s1 - 28, tc = th.water ? '#c8402a' : mix(th.rail, '#000', .15); for (const s of [a, b]) { for (const d of [-13.3, 13.3]) { post(s, d, 9, 1.5, 34, 1.8, tc); } for (const y of [11, 17, 24]) post(s, 0, y, 25, 1.2, 1.2, tc); if (th.night) for (const d of [-13.3, 13.3]) { const o = main.pos(s, d, {}); halo(o.x, o.y + 26.5, o.z, '#ff3a2a', 1, s); } }
      const n = Math.round((b - a) / 12); for (const d of [-13.3, 13.3]) for (let i = 0; i < n; i++) { const y = t => 4 + 21 * Math.pow(Math.abs(t * 2 - 1), 2), p0 = main.pos(lerp(a, b, i / n), d, {}), p1 = main.pos(lerp(a, b, (i + 1) / n), d, {}), c = chunkAt(lerp(a, b, i / n)).plain; rod(c, [p0.x, p0.y + y(i / n), p0.z], [p1.x, p1.y + y((i + 1) / n), p1.z], .16, .16, tc, 5); if (y(i / n) > 2) rod(c, [p0.x, p0.y + .8, p0.z], [p0.x, p0.y + y(i / n), p0.z], .05, .05, '#d9d4cc', 4); } }

    // chevrons on the outside of hard corners
    for (const m of T.marks) if (Math.abs(m.deg) > 38) { const sd = -Math.sign(m.deg); for (let s = m.s0 + (m.s1 - m.s0) * .3; s < m.s0 + (m.s1 - m.s0) * .75; s += 26) { if (main.fl[s / STEP | 0]) continue; const o = main.pos(s, sd * 13, {}), h = -o.h, c = chunkAt(s); c.plain.box(o.x, o.y + 1.6, o.z, 3, 1.5, .14, '#15151a', h); for (let i = -1; i < 2; i++) for (const u of [-1, 1]) c.glow.box(o.x + Math.cos(o.h) * (i * .9) + Math.sin(-o.h) * .1, o.y + 1.6 + u * .27, o.z + Math.sin(o.h) * (i * .9) + Math.cos(o.h) * .1, .26, .72, .05, '#ffcf1f', h, 0, sd * u * .75 * -1 * -1); } }

    // ---------- shortcuts ----------
    const barricades = [];
    for (const c of T.cuts) {
      const p = c.path, k = c.kind, buf = i => chunkAt(c.map(i * STEP)).plain, glo = i => chunkAt(c.map(i * STEP)).glow, W2 = p.w, surf = { alley: '#5e5a62', yard: '#77736c', dirt: th.snow ? '#c9d5de' : '#a9683e', roof: '#6a6f78' }[k], sc = th.night ? mix(surf, th.ground, .55) : C(surf);
      for (let i = 2; i < p.n - 3; i++) {
        const j = i + 1, s = i * STEP, mid = s > c.bSplit && s < c.bMerge; buf(i).quad(at(p, i, -W2, .0), at(p, i, W2, .0), at(p, j, W2, .0), at(p, j, -W2, .0), i % 4 < 2 ? sc : mix(sc, '#000', .08));
        if (!mid) continue; const gy = main.roadY(c.near[i].s), rise = p.y[i] - gy;
        for (const sd of [-1, 1]) {
          const q = (d0, y0, d1, y1, col, b = buf(i)) => sd > 0 ? b.quad(at(p, i, d0, y0), at(p, i, d1, y1), at(p, j, d1, y1), at(p, j, d0, y0), col) : b.quad(at(p, j, -d0, y0), at(p, j, -d1, y1), at(p, i, -d1, y1), at(p, i, -d0, y0), col);
          const out = (d, y0, y1, col) => buf(i).quad(...(sd > 0 ? [at(p, j, d, y1), at(p, i, d, y1), at(p, i, d, y0), at(p, j, d, y0)] : [at(p, i, -d, y1), at(p, j, -d, y1), at(p, j, -d, y0), at(p, i, -d, y0)]), col);
          if (k === 'alley') { const wc = mix(th.bld ? th.bld.tint[(i >> 3) % th.bld.tint.length] : '#8a5a44', '#000', (th.night ? .45 : .3) + (i % 3 ? 0 : .12)); q(W2 + .1, 0, W2 + .1, 1.2, mix(wc, '#000', .25)); q(W2 + .1, 1.2, W2 + .1, 4.4, wc); q(W2 + .1, 4.4, W2 + .5, 4.4, '#d9d4cc'); out(W2 + .5, -.3, 4.4, wc); if (i % 5 === (sd > 0 ? 0 : 2)) { const a = at(p, i, sd * (W2 - .5), .6); buf(i).box(a[0], a[1], a[2], 1, 1.3, 1.9, i % 2 ? '#2f6f5a' : '#3f5f86', -p.h[i]); } q(W2, 3.1, W2, 3.22, th.neon ? th.neon[i % th.neon.length] : '#ffcf7a', glo(i)); }
          else if (k === 'yard') { if (i % 3 === 0) { const a = at(p, i + 1, sd * (W2 + 1.45), 0), cs = ['#b8441c', '#1f6f8f', '#3f7a55', '#d99a1c', '#8a8f96', '#8a2f2a']; for (let y = 0; y < 2 + (i % 2); y++) { buf(i).box(a[0], a[1] - rise + 1.3 + y * 2.62, a[2], 2.5, 2.56, 11.6, cs[(i + y * 2 + (sd > 0 ? 1 : 0)) % 6], -p.h[i + 1]); } } if (rise > .2) q(W2, -rise, W2, 0, '#55565c'); q(W2, .0, W2, .7, i % 2 ? '#f2b705' : '#1c1c20'); }
          else if (k === 'dirt') { if (i % 2 === 0) { const a = at(p, i, sd * (W2 + 2), .2), z = 1.3 + R() * 1.6; buf(i).add(prop('rock').b, M(a[0], a[1], a[2], R() * 6, z, z * (1 + R()), z), th.rocks[R() * 4 | 0]); } q(W2 - .1, 0, W2 + .6, .9, mix(sc, '#000', .15)); }
          else { out(W2 + .25, -Math.max(rise, 0) - .5, .05, '#565b66'); q(W2, 0, W2 + .05, .9, i % 2 ? '#e8321a' : '#f4f1ea'); out(W2 + .25, 0, .9, '#8a8f98'); q(W2 + .05, .9, W2 + .25, .9, '#fff'); q(W2 - .05, .55, W2 - .04, .66, '#19b5ff', glo(i)); }
        }
        if (k === 'alley' && i % 5 === 0) { const a = at(p, i, 0, 5); buf(i).box(a[0], a[1], a[2], W2 * 2 + 1, .12, .12, '#2a2b30', -p.h[i]); const l = at(p, i, 0, 4.7); glo(i).box(l[0], l[1], l[2], .9, .12, .3, '#ffe2a8', -p.h[i]); halo(l[0], l[1] - .1, l[2], '#ffd08a', 1, c.map(s)); }
      }
      // painted arrows lead in once you know to look
      for (let i = 9; i * STEP < c.bSplit + 24; i += 4) { const q = (ds, d) => { const o = p.pos(i * STEP + ds, d, {}); return [o.x, o.y + .05, o.z]; }; if (Math.abs(c.near[i].d) < main.w + 1) continue; for (const u of [-1, 1]) { const a = q(0, u * 1.5), b = q(1.2, u * 1.5), t = q(3.2, 0), e = q(2, 0); buf(i).quad(...(u > 0 ? [e, a, b, t] : [a, e, t, b]), '#f4f1ea'); } }
      // planks across the mouth, smashed when you ride through
      const bs = c.bSplit - 14, o = p.pos(bs, 0, {}), g = new Buf(); for (const y of [.55, 1.15]) for (let i = -4; i < 4; i++) g.box(i * 1.15 + .57, y, 0, 1.15, .28, .09, i % 2 ? '#f4f1ea' : '#e8661a'); for (const x of [-4.2, 0, 4.2]) g.box(x, .7, .1, .14, 1.5, .14, '#6a4f3a'); const m = new THREE.Mesh(g.geo(), matPlain()); m.position.set(o.x, o.y, o.z); m.rotation.y = -o.h; m.castShadow = true; group.add(m); barricades.push({ mesh: m, cut: c, s: bs });
      const gl = p.pos(bs, 0, {}); halo(gl.x - 3, gl.y + 1.7, gl.z, '#ff9a2a', 1, c.map(bs)); halo(gl.x + 3, gl.y + 1.7, gl.z, '#ff9a2a', 1, c.map(bs));
    }

    // ---------- buildings ----------
    const B = th.bld, FT = 28;
    function tower(x, y0, z, h, w, d, H, tint, cb, shop) { // h heading: local x across depth, z along street
      const c = Math.cos(h), s = Math.sin(h), q = (u, v, y) => [x + c * u - s * v, y, z + s * u + c * v], top = y0 + H, off = (R() * 8 | 0) / 8; let b0 = y0;
      const wall = (a, b, l, yy0, yy1, buf, col, tw, t0, t1) => buf.quad(q(...a, yy0), q(...b, yy0), q(...b, yy1), q(...a, yy1), col, [[off, t0], [off + tw, t0], [off + tw, t1], [off, t1]]);
      const sides = [[[-d / 2, -w / 2], [-d / 2, w / 2], w], [[d / 2, w / 2], [d / 2, -w / 2], w], [[d / 2, -w / 2], [-d / 2, -w / 2], d], [[-d / 2, w / 2], [d / 2, w / 2], d]];
      if (shop) { for (const [a, b, l] of sides) wall(a, b, l, y0, y0 + 4.6, cb.shop, '#fff', Math.max(1, Math.round(l / 5)) / 6, 0, 1); b0 += 4.6; }
      const fl = Math.max(1, Math.round((top - b0) / 3.5)); for (const [a, b, l] of sides) wall(a, b, l, b0, top, cb.fac, tint, Math.max(1, Math.round(l / 3.5)) / 8, 0, fl / 8);
      const rc = mix(tint, '#2a2b30', .45);
      if (B.chalet) { const e = 1, r = d * .42; cb.plain.quad(q(-d / 2 - e, w / 2 + e, top - .4), q(0, w / 2 + e, top + r), q(0, -w / 2 - e, top + r), q(-d / 2 - e, -w / 2 - e, top - .4), '#f4f8fa'); cb.plain.quad(q(0, w / 2 + e, top + r), q(d / 2 + e, w / 2 + e, top - .4), q(d / 2 + e, -w / 2 - e, top - .4), q(0, -w / 2 - e, top + r), '#e6eef3'); for (const v of [-w / 2, w / 2]) { cb.plain.quad(q(-d / 2, v, top), q(d / 2, v, top), q(0, v, top + r), q(0, v, top + r), tint); cb.plain.quad(q(d / 2, v, top), q(-d / 2, v, top), q(0, v, top + r), q(0, v, top + r), tint); } cb.plain.box(...q(d * .2, w * .2, top + r * .8), .9, 2, .9, '#7a5a4a'); return; }
      cb.plain.quad(q(-d / 2, w / 2, top), q(d / 2, w / 2, top), q(d / 2, -w / 2, top), q(-d / 2, -w / 2, top), rc);
      const pr = mix(tint, '#fff', .25); cb.plain.box(...q(-d / 2, 0, top + .3), .5, .9, w + .5, pr, -h); cb.plain.box(...q(d / 2, 0, top + .3), .5, .9, w + .5, pr, -h); cb.plain.box(...q(0, -w / 2, top + .3), d, .9, .5, pr, -h); cb.plain.box(...q(0, w / 2, top + .3), d, .9, .5, pr, -h);
      if (R() < .5) cb.plain.box(...q(R() * 4 - 2, R() * 6 - 3, top + 1.1), 3, 2.2, 2.6, '#8d9298', -h);
      if (R() < .22 && H < 40) { const a = q(2, 2, top); cb.plain.add(cyl(10), M(a[0], a[1] + 3.6, a[2], 0, 1.5, 2.8, 1.5), '#7a543a'); cb.plain.add(new THREE.ConeGeometry(1.7, 1.2, 10), M(a[0], a[1] + 5.6, a[2]), '#4a3a34'); for (const u of [-1, 1]) for (const v of [-1, 1]) cb.plain.box(a[0] + u, a[1] + 1.1, a[2] + v, .18, 2.3, .18, '#3a3b41'); }
      if (H > 45) { cb.plain.box(...q(0, 0, top + 5), .3, 10, .3, '#d9dde0'); if (th.night) { const a = q(0, 0, top + 10); cb.halo.push(a[0], a[1], a[2]); cb.hc.push(1, .05, .03); } }
    }
    if (B) for (const sd of [-1, 1]) for (const row of [0, 1]) {
      if (th.water === sd && row) continue;
      for (let s = 0; s < main.len - 10;) {
        const w = row ? 16 + R() * 14 : 12 + R() * 12, sm = s + w / 2, i = sm / STEP | 0; s += w + (row ? 8 + R() * 16 : R() < .16 ? 7 : .6); const fl = main.fl[Math.min(i, main.n - 1)] || 0;
        if ((fl & BRIDGE && !th.elevated) || (fl & TUN && !row) || R() < (B.sparse || (row ? .15 : .04)) || (th.water === sd && !row && th.water && R() < .7)) continue;
        let d = row ? 16 + R() * 12 : 10 + R() * 8; const front = row ? 36 + R() * 26 : 14.4 + (th.elevated ? 5 + R() * 6 : 0), H = lerp(...(row ? B.far : B.h), Math.pow(R(), 1.6)); let o, ok = false;
        for (let t = 0; t < 3 && !ok; t++) { o = main.pos(sm, sd * (front + d / 2), {}); ok = freeRect(o.x, o.z, o.h, w / 2, d / 2, th.elevated ? 3 : .8); if (!ok) d *= .62; } if (!ok || d < 5) continue;
        const y0 = th.elevated ? baseY : o.y - .6, hh = th.elevated ? H + (o.y - baseY) * (row ? 1 : .55) : H; tower(o.x, y0, o.z, o.h, w, d, hh + .6, B.tint[R() * B.tint.length | 0], chunkAt(sm), !row && !th.elevated && B.kit !== 'metal' && !B.chalet);
        // wall signs
        if (!row && th.neon && !th.elevated && R() < .6) { const e = main.pos(sm, sd * (front - .8), {}), cb = chunkAt(sm), nc = th.neon[R() * th.neon.length | 0], y = 6 + R() * 5; if (R() < .55) { const id = [7, 12, 13, 14, 15][R() * 5 | 0]; board(s - w * .2, sd * (front - 1.5), y + 1, 4.2, 1.5, id); } else { cb.glow.box(e.x, e.y + y + 1, e.z, .25, 6 + R() * 5, .25, nc, -e.h); } halo(e.x, e.y + y, e.z, nc, 1, sm); streak(sm, sd * (4 + R() * 4), nc, 20, 1.7); }
      }
    }
    // rock country
    if (th.rocks) for (const sd of [-1, 1]) for (let s = 10; s < main.len; s += 13 + R() * 16) {
      const i = s / STEP | 0; if (main.fl[i] & BRIDGE) continue; const far = R() < .6, r = far ? 12 + R() * 16 : 5 + R() * 6, d = far ? 44 + R() * 50 : 17 + r + R() * 8, o = main.pos(s, sd * d, {}), H = far ? 16 + R() * 34 : 5 + R() * 13; if (!freeRect(o.x, o.z, 0, r * 1.05, r * 1.05, 1)) continue;
      const b = chunkAt(s).plain, n = 7, L = 5, a0 = R() * 6, ring = k => { const sc = [1.15, 1, .96, .82, .8, .6][k] * r, pts = []; for (let a = 0; a < n; a++) { const t = a0 + a / n * 6.283, rr = sc * (.82 + .3 * Math.abs(Math.sin(a * 2.3 + a0))); pts.push([o.x + Math.cos(t) * rr, o.y - 3 + (H + 3) * k / L, o.z + Math.sin(t) * rr]); } return pts; }; let p0 = ring(0);
      for (let k = 1; k <= L; k++) { const p1 = ring(k), col = th.snow && k > 2 ? '#eef4f7' : th.rocks[(k + (a0 | 0)) % 4]; for (let a = 0; a < n; a++) { const c = (a + 1) % n; b.quad(p0[c], p0[a], p1[a], p1[c], mix(col, '#000', (a % 3) * .05)); } p0 = p1; } const c = [o.x, o.y + H + .4, o.z]; for (let a = 0; a < n; a++) b.quad(p0[(a + 1) % n], p0[a], c, c, th.snow ? '#ffffff' : mix(th.rocks[3], '#fff', .12));
    }
    // ---------- props ----------
    const put = (k, s, d, ry = 0, sc = 1, tint = '#fff', lc) => { const o = main.pos(s, d, {}), t = prop(k), c = chunkAt(s), m = M(o.x, o.y - .05, o.z, -o.h + ry, sc, sc, sc); c.plain.add(t.b, m, tint); if (t.l) c.glow.add(t.l, m, lc || '#fff'); return o; };
    const clear = (s, sd, d, r) => { const i = clamp(s / STEP | 0, 0, main.n - 1); if (main.fl[i] & TUN || openAt(i, sd)) return false; const o = main.pos(s, sd * d, {}); return !T.cuts.some(c => { const q = c.path.nearest(o.x, o.z, 0, 1e9); return q.dist < c.path.w + r; }); };
    let side = 1; for (let s = 24; s < main.len - 10; s += 34) { side = -side; if (!th.props.includes('lamp') || !clear(s, side, 12.5, 2) || inGap(s / STEP | 0)) continue; const o = put('lamp', s, side * 12.6, side > 0 ? Math.PI : 0, 1, '#fff', th.lamp); if (th.night || th.lit > .15) { const q = main.pos(s, side * 10.1, {}); halo(q.x, q.y + 7.6, q.z, th.lamp, 1, s); streak(s, side * 7.5, th.lamp, 17, 1.6); } }
    const each = (k, gap, f) => { if (th.props.includes(k)) for (const sd of [-1, 1]) for (let s = 30 + R() * gap; s < main.len - 10; s += gap * (.6 + R() * .8)) { const fl = main.fl[s / STEP | 0]; if (fl & BRIDGE || fl & TUN) continue; f(s, sd); } };
    each('palm', 24, (s, sd) => { if (clear(s, sd, 13.1, 2)) put('palm', s, sd * 13.1, R() * 6, .85 + R() * .35); if (th.water === sd && R() < .7 && clear(s + 8, sd, 18, 3)) put('palm', s + 8, sd * (15 + R() * 3), R() * 6, 1 + R() * .3); });
    each('tree', 22, (s, sd) => clear(s, sd, 13.2, 2) && put('tree', s, sd * 13.2, R() * 6, .7 + R() * .3));
    each('pine', 8, (s, sd) => { const d = 15 + R() * R() * 60; const o = main.pos(s, sd * d, {}); if (freeRect(o.x, o.z, 0, 1.5, 1.5)) put('pine', s, sd * d, R() * 6, .8 + R() * .9); });
    each('snowpile', 18, (s, sd) => clear(s, sd, 13.6, 2) && put('snowpile', s, sd * 14, R() * 3, .6 + R() * .8));
    each('cactus', 26, (s, sd) => { const d = 14 + R() * 24; if (clear(s, sd, d, 4)) put('cactus', s, sd * d, R() * 6, .8 + R() * .7); });
    each('rock', 15, (s, sd) => { const d = 15 + R() * 26; if (clear(s, sd, d, 5)) put('rock', s, sd * d, R() * 6, .6 + R() * 2, th.rocks[R() * 4 | 0]); });
    each('pole', 44, (s, sd) => sd > 0 && clear(s, sd, 14, 2) && put('pole', s, 14));
    each('billboard', 190, (s, sd) => { if (!clear(s, sd, 14, 5)) return; for (const d of [13.2, 16.8]) post(s, sd * d, 4, .35, 8.4, .35, '#3c4046'); board(s, sd * 15.2, 9.6, 9, 3.2, 4 + (R() * 8 | 0), -sd * .28); });
    each('container', 34, (s, sd) => { const cs = ['#b8441c', '#1f6f8f', '#3f7a55', '#d99a1c', '#8a8f96', '#8a2f2a'], d = th.water === sd ? 18 : 15 + R() * 4; const o = main.pos(s, sd * d, {}); if (!freeRect(o.x, o.z, o.h, 6.2, 1.5, .4)) return; for (let y = 0; y < 1 + R() * 3; y++) { chunkAt(s).plain.box(o.x, o.y + 1.3 + y * 2.62, o.z, 2.5, 2.56, 12, cs[R() * 6 | 0], -o.h); } });
    each('crane', 330, (s, sd) => { const o = main.pos(s, sd * 34, {}); if (th.water === sd && freeRect(o.x, o.z, 0, 8, 8)) put('crane', s, sd * 30, sd > 0 ? -Math.PI / 2 : Math.PI / 2, 1.2); });
    each('stack', 120, (s, sd) => { const d = 40 + R() * 24, o = main.pos(s, sd * d, {}); if (freeRect(o.x, o.z, 0, 3, 3)) { put('stack', s, sd * d, 0, 1 + R() * .4); halo(o.x, o.y + 38, o.z, '#ff7a2a', 1, s); } });
    if (th.props.includes('pipe')) for (let s = 90; s < main.len - 60; s += 150) { const i = s / STEP | 0; if (main.fl[i] || openAt(i, 1) || openAt(i, -1)) continue; for (const d of [-13.2, 13.2]) post(s, d, 4.4, .6, 9, .6, '#77716c'); post(s, 0, 8.8, 27, 1.1, 1.1, '#a8603e'); post(s + 1.6, 0, 9.4, 27, .7, .7, '#8f9296'); }

    // ---------- materials and chunk meshes ----------
    const std = (o) => { const m = new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o)); disposables.push(m); return m; };
    const [ft, fe] = facade(B ? B.kit === 'plaster' ? 'plaster' : B.kit : 'brick', th.lit, 11), [st, se] = shopTex(th.night);
    const mats = {
      plain: std({}), fac: std({ map: ft, emissiveMap: fe, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: th.night ? .8 : .8 }), shop: std({ map: st, emissiveMap: se, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: th.night ? .9 : .35 }),
      road: new THREE.MeshStandardMaterial({ vertexColors: true, map: roadTex(T.def.oneway, th.wet), roughness: th.wet ? .3 : .86, metalness: th.wet ? .35 : 0, envMapIntensity: th.wet ? 1.3 : .5 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }), sign: new THREE.MeshBasicMaterial({ map: signTex(), vertexColors: true, color: new THREE.Color(th.night ? 1 : .86, th.night ? 1 : .86, th.night ? 1 : .86) }),
      wet: new THREE.MeshBasicMaterial({ vertexColors: true, map: haloTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
    const hm = new THREE.PointsMaterial({ size: 7, map: haloTex(), vertexColors: true, transparent: true, opacity: th.night ? .8 : .45, blending: THREE.AdditiveBlending, depthWrite: false }); disposables.push(hm, ft, fe, st, se, mats.road.map, ...Object.values(mats));
    for (const c of chunks) {
      for (const k of ['plain', 'fac', 'shop', 'road', 'glow', 'sign', 'wet']) if (!c[k].empty) { const m = new THREE.Mesh(c[k].geo(), mats[k]); m.receiveShadow = k === 'plain' || k === 'road' || k === 'fac'; m.castShadow = (k === 'plain' || k === 'fac') && !th.night; m.matrixAutoUpdate = false; if (k === 'wet') m.renderOrder = 2; group.add(m); disposables.push(m.geometry); c[k] = null; }
      if (c.halo.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.halo, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.hc, 3)); const p = new THREE.Points(g, hm); p.renderOrder = 3; group.add(p); disposables.push(g); }
    }
    // ---------- sky, sea, light ----------
    const sunDir = V(...th.sunDir).normalize();
    const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: C(th.sky[0]) }, b: { value: C(th.sky[1]) }, c: { value: C(th.sky[2]) }, f: { value: C(th.fog[0]) }, sun: { value: C(th.sun) }, dir: { value: sunDir }, night: { value: th.night ? 1 : 0 }, cl: { value: th.clouds }, flash: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec3 v;void main(){v=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 v;uniform vec3 a,b,c,f,sun,dir;uniform float night,cl,flash,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),q.x),q.y);}
        void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 k=mix(c,b,smoothstep(0.,.22,y));k=mix(k,a,smoothstep(.16,.75,y));k=mix(f,k,smoothstep(-.01,.07,d.y));
        float s=max(dot(d,dir),0.);k+=sun*(pow(s,9.)*.22+pow(s,90.)*.35)*(1.-night*.6);k=mix(k,sun*1.5,smoothstep(.9988,.9993,s)*(1.-night*.35));
        vec2 u=d.xz/(d.y+.16)*1.5+time*.004;float q=n(u*1.2)*.5+n(u*2.7)*.3+n(u*6.)*.2;q=smoothstep(.72-cl*.36,.95-cl*.2,q)*smoothstep(.02,.2,d.y);k=mix(k,mix(mix(c,vec3(1.),.35-night*.3),b,.35+.3*n(u*3.+4.)),q*.75);
        if(night>.5&&cl<.5){vec2 g=floor(d.xz/(d.y+.3)*130.);k+=step(.9975,h(g))*smoothstep(.1,.4,d.y)*.7;}k+=vec3(.55,.68,.85)*flash*(.35+q*.9);gl_FragColor=vec4(k,1.);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        }` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 20), skyM); sky.frustumCulled = false; sky.renderOrder = -10; group.add(sky);
    const bk = backdrop(th), back = new THREE.Mesh(new THREE.CylinderGeometry(1000, 1000, 260, 48, 1, true), new THREE.MeshBasicMaterial({ map: bk, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })); back.renderOrder = -9; group.add(back);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1100, 40), th.water ? new THREE.MeshStandardMaterial({ color: C(th.base), roughness: .32, metalness: .35, normalMap: waveTex(), normalScale: new THREE.Vector2(.5, .5), envMapIntensity: 1 }) : new THREE.MeshLambertMaterial({ color: C(th.base) })); sea.rotation.x = -Math.PI / 2; sea.position.y = baseY; group.add(sea); disposables.push(skyM, bk, back.material, sea.material);
    const sun = new THREE.DirectionalLight(C(th.sunC), th.sunI), hemi = new THREE.HemisphereLight(C(th.hemi[0]), C(th.hemi[1]), th.hemi[2]); sun.castShadow = quality > 0; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -62; sc.right = sc.top = 62; sc.near = 10; sc.far = 360; sun.shadow.bias = -.0006; sun.shadow.normalBias = .08; group.add(sun, sun.target, hemi);
    scene.fog = new THREE.Fog(C(th.fog[0]), th.fog[1], th.fog[2]);

    // weather
    let wx = null; if (th.rain || th.snow || th.embers) {
      const n = (th.snow ? 1500 : th.embers ? 160 : 1100 * th.rain) | 0, p = new Float32Array(n * (th.rain ? 6 : 3)), g = new THREE.BufferGeometry(), B3 = 46; wx = { n, B3, x: [], g, rain: th.rain }; for (let i = 0; i < n; i++) wx.x.push([R() * B3, R() * 24, R() * B3, .7 + R() * .6]); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      wx.o = th.rain ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C('#b9d3e6'), transparent: true, opacity: .32 })) : new THREE.Points(g, new THREE.PointsMaterial({ size: th.snow ? .16 : .13, color: C(th.snow ? '#ffffff' : '#ff8a3a'), transparent: true, opacity: .9, map: haloTex(), depthWrite: false })); wx.o.frustumCulled = false; group.add(wx.o); disposables.push(g, wx.o.material);
    }
    const W0 = { group, th, sky, sun, hemi, barricades, baseY, flash: 0, nextFlash: 3, onThunder: null,
      env(renderer) { const s = new THREE.Scene(), m = new THREE.Mesh(sky.geometry, skyM); s.add(m); const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0, 1, 2000); pm.dispose(); scene.environment = rt.texture; this.rt = rt; },
      update(dt, cam, focus, vel) {
        sky.position.copy(cam.position); back.position.set(cam.position.x, cam.position.y + 60, cam.position.z); sea.position.x = cam.position.x; sea.position.z = cam.position.z; if (th.water) { const nm = sea.material.normalMap; nm.offset.set(cam.position.x / 2200 * 60 + skyM.uniforms.time.value * .01, -cam.position.z / 2200 * 60 + skyM.uniforms.time.value * .014); }
        skyM.uniforms.time.value += dt; sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 170);
        if (th.flash) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.nextFlash = (3 + Math.random() * 7) / th.flash; this.flash = 1; if (this.onThunder) this.onThunder(); } this.flash *= Math.exp(-dt * 5); const f = W0.calm ? this.flash * .25 : this.flash * (.6 + .4 * Math.sin(performance.now() * .04)); skyM.uniforms.flash.value = f; hemi.intensity = th.hemi[2] + f * 1.6; }
        if (wx) { const a = wx.g.attributes.position.array, B3 = wx.B3, vy = wx.rain ? 30 : th.snow ? 3.2 : -2.2, cx = cam.position.x, cy = cam.position.y - 9, cz = cam.position.z, md = (v, m) => ((v % m) + m) % m; for (let i = 0; i < wx.n; i++) { const q = wx.x[i]; q[1] = md(q[1] - vy * q[3] * dt, 24); if (!wx.rain) { q[0] += Math.sin(q[1] + i) * dt; } const x = cx - B3 / 2 + md(q[0] - cx, B3), z = cz - B3 / 2 + md(q[2] - cz, B3), y = cy + q[1]; if (wx.rain) { const l = .032; a.set([x, y, z, x - vel.x * l, y + vy * .035, z - vel.z * l], i * 6); } else a.set([x, y, z], i * 3); } wx.g.attributes.position.needsUpdate = true; }
      },
      dispose() { scene.remove(group); disposables.forEach(d => d.dispose && d.dispose()); barricades.forEach(b => b.mesh.geometry.dispose()); if (this.rt) this.rt.dispose(); scene.environment = null; } };
    return W0;
  }
  let mp; const matPlain = () => mp || (mp = new THREE.MeshLambertMaterial({ vertexColors: true }));
  let wv; function waveTex() { if (wv) return wv; const S = 128, h = (x, y) => { let v = 0; for (const [a, b, c] of [[1, 2, .5], [3, -1, .3], [-2, 4, .22], [5, 3, .14], [-6, 2, .1]]) v += Math.sin((x * a + y * b) / S * 6.283) * c; return v; }; wv = new THREE.CanvasTexture(canvas(S, S, g => { const d = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, dx = (h(x + 1, y) - h(x - 1, y)) * 3, dy = (h(x, y + 1) - h(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1); d.data[i] = 128 - dx / l * 127; d.data[i + 1] = 128 - dy / l * 127; d.data[i + 2] = 128 + 127 / l; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); })); wv.wrapS = wv.wrapT = THREE.RepeatWrapping; wv.repeat.set(60, 60); return wv; }
  function backdrop(th) {
    const [k, c1, c2] = th.back, R = rng(k.length * 91); const t = tex(canvas(2048, 256, (g, W, H) => {
      const layer = (col, f) => { g.fillStyle = col; f(); };
      const ridge = (base, amp, rough) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) { const u = x / W * 6.283; let y = Math.sin(u * 3 + amp) * .4 + Math.sin(u * 7) * .25 + Math.sin(u * 17) * .15 * rough + Math.sin(u * 41) * .09 * rough; g.lineTo(x, H - base - amp * (y * .5 + .5)); } g.lineTo(W, H); g.fill(); };
      const city = (lo, hi) => { for (let x = 0; x < W;) { const w = 14 + R() * 34, h = lo + (hi - lo) * Math.pow(R(), 2); g.fillRect(x, H - h, w + 1, h); if (R() < .2) g.fillRect(x + w / 2 - 1, H - h - 16, 2, 16); x += w; } };
      const lights = n => { if (!th.lit || !th.night) return; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,214,140,${R() * th.lit})`; g.fillRect(R() * W, H - R() * 90, 2, 2); } };
      if (k === 'city' || k === 'cranes') { layer(c2, () => city(30, 190)); layer(c1, () => city(20, 110)); lights(900); if (k === 'cranes') for (let i = 0; i < 9; i++) { const x = R() * W; g.fillStyle = c1; g.fillRect(x, H - 150, 5, 150); g.fillRect(x + 22, H - 150, 5, 150); g.fillRect(x - 46, H - 158, 120, 7); } }
      else if (k === 'stacks') { layer(c2, () => city(20, 90)); for (let i = 0; i < 22; i++) { const x = R() * W, h = 90 + R() * 90; g.fillStyle = i % 2 ? c1 : c2; g.beginPath(); g.moveTo(x - 9, H); g.lineTo(x - 5, H - h); g.lineTo(x + 5, H - h); g.lineTo(x + 9, H); g.fill(); g.globalAlpha = .25; for (let j = 0; j < 9; j++) { g.beginPath(); g.arc(x + j * 7, H - h - j * 7, 6 + j * 2.4, 0, 7); g.fill(); } g.globalAlpha = 1; } layer(c1, () => city(15, 60)); }
      else if (k === 'mesa') { for (const [c, lo, hi] of [[c2, 60, 150], [c1, 30, 100]]) layer(c, () => { g.fillRect(0, H - 26, W, 26); for (let x = 0; x < W;) { const w = 60 + R() * 170, h = lo + R() * (hi - lo); g.beginPath(); g.moveTo(x - 24, H); g.lineTo(x, H - h); g.lineTo(x + w * .6, H - h - 4); g.lineTo(x + w * .6 + 26, H); g.fill(); x += w + R() * 120; } }); }
      else { const pk = k === 'peaks'; layer(c2, () => ridge(40, pk ? 190 : 90, pk ? 2.4 : .6)); layer(c1, () => ridge(20, pk ? 120 : 60, pk ? 2 : .5)); }
      const f = g.createLinearGradient(0, H - 70, 0, H), q = new THREE.Color(th.fog[0]), s = [q.r, q.g, q.b].map(v => v * 255 | 0).join(); f.addColorStop(0, `rgba(${s},0)`); f.addColorStop(1, `rgba(${s},1)`); g.globalCompositeOperation = 'source-atop'; g.fillStyle = f; g.fillRect(0, 0, W, H);
    })); t.wrapS = THREE.RepeatWrapping; t.repeat.x = 2; return t;
  }
  return { build, haloTex, signTex };
})();
