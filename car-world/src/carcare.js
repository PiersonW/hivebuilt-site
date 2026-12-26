// Car Care Corner (the suburb block just west of downtown, on the main road): a gas station, a car wash
// you drive through (spinning brushes, bubbles, water) and a paint & body shop (drive onto the spray pad
// to pick a new colour; it fixes the dents too). main.js runs what happens there.
import * as THREE from 'three';
import { CURB, blockAt } from './layout.js?v=20261226b';
import { addBox } from './collide.js?v=20261226b';
import { Geo, canvasTex, noiseTex, signMesh } from './kit.js?v=20261226b';

export const CARCARE_BLOCK = [3, 6];

export function buildCarCare(group) {
  const b = blockAt(...CARCARE_BLOCK);
  const SW = 3, x0 = b.x0 + SW, x1 = b.x1 - SW, z0 = b.z0 + SW, z1 = b.z1 - SW, y0 = CURB;
  const out = { pumps: [], wash: null, pad: null, brushes: [], places: [] };
  const lot = new Geo(); lot.flat(x0, z0, x1, z1, y0 + 0.02, 6);
  group.add(lot.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#4a4d52', 0.18, 128, 201), roughness: 0.9 }), { cast: false }));
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 });

  // ---- gas station: a canopy over three pump islands, and a little store
  {
    const cx = x1 - 22, cz = z0 + 13;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 15), white); canopy.position.set(cx, y0 + 5.6, cz); canopy.castShadow = true; group.add(canopy);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(30.1, 0.45, 15.1), new THREE.MeshStandardMaterial({ color: 0x2a9d8f, emissive: 0x2a9d8f, emissiveIntensity: 0.25 })); stripe.position.set(cx, y0 + 5.15, cz); group.add(stripe);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6dc, emissiveIntensity: 1.5 });
    const under = new THREE.Mesh(new THREE.PlaneGeometry(28, 13), lightMat); under.rotation.x = Math.PI / 2; under.position.set(cx, y0 + 4.99, cz); group.add(under);
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x7fffd4, emissiveIntensity: 0.6 });
    for (const dx of [-10, 0, 10]) {
      const x = cx + dx;
      const isl = new Geo(); isl.box(x - 2.2, y0, cz - 0.6, x + 2.2, y0 + 0.25, cz + 0.6, 2); group.add(isl.mesh(new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.8 })));
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.2, 0.4), steel); col.position.set(x - 1.8, y0 + 2.6, cz); group.add(col);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.8), pumpMat); pump.position.set(x + 0.6, y0 + 1.2, cz); pump.castShadow = true; group.add(pump);
      for (const s of [1, -1]) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.35), screen); sc.position.set(x + 0.6, y0 + 1.7, cz + s * 0.41); if (s < 0) sc.rotation.y = Math.PI; group.add(sc); }
      addBox(x - 2.2, cz - 0.6, x + 2.2, cz + 0.6, y0 + 2.2, 'pump');
      out.pumps.push({ x, z: cz });
    }
    const sign = signMesh('⛽ GAS', { w: 6, h: 1.4, bg: '#2a9d8f' }); sign.position.set(cx, y0 + 7, cz + 7.55); group.add(sign);
    // the store
    const sx0 = x0 + 2, sx1 = x0 + 22, sz0 = z0 + 2, sz1 = z0 + 12;
    const st = new Geo(); st.box(sx0, y0, sz0, sx1, y0 + 4.5, sz1, 4); group.add(st.mesh(new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.7 })));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.2), new THREE.MeshStandardMaterial({ color: 0x2c4a66, roughness: 0.1, metalness: 0.5, emissive: 0xffe6a8, emissiveIntensity: 0.15 })); win.position.set((sx0 + sx1) / 2, y0 + 1.8, sz1 + 0.03); group.add(win);
    const ss = signMesh('GAS · SNACKS · ICE', { w: 12, h: 1.3, bg: '#e76f51' }); ss.position.set((sx0 + sx1) / 2, y0 + 3.7, sz1 + 0.05); group.add(ss);
    addBox(sx0, sz0, sx1, sz1, y0 + 4.5, 'store');
    out.places.push({ x: cx, z: cz, color: '#2a9d8f', icon: '⛽', label: 'Gas' });
  }

  // ---- car wash: a tunnel along x with brushes, drive through either way
  {
    const wx0 = x0 + 6, wx1 = x0 + 36, wz0 = -5, wz1 = 5, H = 5;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x4cc9f0, roughness: 0.5 });
    for (const [za, zb] of [[wz0, wz0 + 0.5], [wz1 - 0.5, wz1]]) {
      const w = new Geo(); w.box(wx0, y0, za, wx1, y0 + H, zb, 4); group.add(w.mesh(wallMat));
      addBox(wx0, za, wx1, zb, y0 + H, 'wash');
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(wx1 - wx0 + 1, 0.5, wz1 - wz0 + 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })); roof.position.set((wx0 + wx1) / 2, y0 + H + 0.25, 0); roof.castShadow = true; group.add(roof);
    const floor = new Geo(); floor.flat(wx0, wz0, wx1, wz1, y0 + 0.04, 3); group.add(floor.mesh(new THREE.MeshStandardMaterial({ color: 0x3d5a80, roughness: 0.15, metalness: 0.3 }), { cast: false }));
    // fuzzy brushes: stripes of colour that you can see spinning
    const fuzz = canvasTex(64, 64, (g, W, Hh) => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e63946' : '#457b9d'; g.fillRect(k * 8, 0, 8, Hh); } for (let k = 0; k < 400; k++) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(Math.random() * W, Math.random() * Hh, 1, 3); } });
    const bm = new THREE.MeshStandardMaterial({ map: fuzz, roughness: 1 });
    for (const bx of [wx0 + 10, wx0 + 20]) for (const s of [-1, 1]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.4, 16), bm); br.position.set(bx, y0 + 1.8, s * 3.3); group.add(br);
      out.brushes.push({ m: br, axis: 'y', dir: s });
    }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 8, 16), bm); top.rotation.x = Math.PI / 2; top.position.set(wx0 + 15, y0 + 3.6, 0); group.add(top);
    out.brushes.push({ m: top, axis: 'top', dir: 1 });
    for (const [x, ry] of [[wx1 + 0.05, Math.PI / 2], [wx0 - 0.05, -Math.PI / 2]]) {
      const s = signMesh('✨ CAR WASH ✨', { w: 8, h: 1.2, bg: '#4cc9f0', fg: '#03045e' }); s.position.set(x, y0 + 5.5, 0); s.rotation.y = ry; group.add(s);
    }
    out.wash = { x0: wx0, x1: wx1, z0: wz0 + 0.5, z1: wz1 - 0.5, y: y0 };
    out.places.push({ x: (wx0 + wx1) / 2, z: 0, color: '#4cc9f0', icon: '✨', label: 'Car Wash' });
  }

  // ---- paint & body shop: a garage with a spray pad in front
  {
    const px0 = x0 + 2, px1 = x0 + 30, pz0 = z1 - 20, pz1 = z1 - 2;
    const g = new Geo(); g.box(px0, y0, pz0, px1, y0 + 7, pz1, 4); group.add(g.mesh(new THREE.MeshStandardMaterial({ color: 0x9b5de5, roughness: 0.6 })));
    const door = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (c, W, H) => { c.fillStyle = '#ddd'; c.fillRect(0, 0, W, H); c.fillStyle = '#aaa'; for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2); }, { repeat: false }), roughness: 0.6 }));
    door.position.set(px1 + 0.03, y0 + 2.5, (pz0 + pz1) / 2); door.rotation.y = Math.PI / 2; group.add(door);
    const sign = signMesh('🎨 PAINT & BODY SHOP', { w: 14, h: 1.5, bg: '#f15bb5' }); sign.position.set(px1 + 0.05, y0 + 6, (pz0 + pz1) / 2); sign.rotation.y = Math.PI / 2; group.add(sign);
    addBox(px0, pz0, px1, pz1, y0 + 7, 'paintshop');
    // the spray pad: a rainbow ring
    const pad = { x: px1 + 9, z: (pz0 + pz1) / 2, r: 5 };
    const t = canvasTex(256, 256, (c, W, H) => {
      const cols = ['#f15bb5', '#fee440', '#00bbf9', '#00f5d4', '#9b5de5', '#e63946'];
      cols.forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, W / 2 - 4, (k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2); c.fill(); });
      c.fillStyle = '#333'; c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 22, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '900 44px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PAINT', W / 2, H / 2 + 3);
    }, { repeat: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(pad.r, 40), new THREE.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3 }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(pad.x, y0 + 0.05, pad.z); group.add(disc);
    out.pad = pad;
    out.places.push({ x: pad.x, z: pad.z, color: '#f15bb5', icon: '🎨', label: 'Paint Shop' });
  }
  return out;
}

/** Every frame: spin the brushes. */
export function spinBrushes(cc, dt, busy) {
  for (const b of cc.brushes) {
    if (b.axis === 'y') b.m.rotation.y += dt * (busy ? 9 : 3) * b.dir;
    else b.m.rotation.y += dt * (busy ? 7 : 2);
  }
}
