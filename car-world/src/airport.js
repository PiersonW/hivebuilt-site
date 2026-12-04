// Car World Airport (the countryside square north-west of town): a long runway with markings and edge
// lights, an apron with the planes you can fly (planes.js), a terminal with a big airliner at the gate, a
// control tower, a hangar and a windsock.
import * as THREE from 'three';
import { addBox, addCircle } from './collide.js?v=1459393';
import { Geo, canvasTex, noiseTex, signMesh } from './kit.js?v=1459393';

export function buildAirport(group, cell) {
  const out = { planes: [], lights: null };
  const rz = -650, rx0 = cell.x0 + 24, rx1 = cell.x1 - 24, RW = 30;
  // grass (pushed back so the paving on top never flickers through)
  const grass = new Geo(); grass.flat(cell.x0, cell.z0, cell.x1, cell.z1, 0.02, 10);
  group.add(grass.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#7aab52', 0.18, 128, 501), roughness: 1, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), { cast: false }));
  // runway: asphalt with a centre line, thresholds and numbers
  const rwTex = canvasTex(256, 64, (g, W, H) => {
    g.fillStyle = '#3a3d42'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 900; k++) { const v = 50 + Math.random() * 25; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    g.fillStyle = '#f2f2f2'; for (let x = 0; x < W; x += 64) g.fillRect(x + 8, H / 2 - 1.5, 32, 3);
    g.fillRect(0, 3, W, 2); g.fillRect(0, H - 5, W, 2);
  });
  const rw = new Geo(); rw.flat(rx0, rz - RW / 2, rx1, rz + RW / 2, 0.09, 1);
  const rm = rw.mesh(new THREE.MeshStandardMaterial({ map: rwTex, roughness: 0.85 }), { cast: false });
  // (UVs: stretch the texture so the centre dashes are ~30 m apart)
  { const uv = rm.geometry.attributes.uv; const L = (rx1 - rx0) / 120; uv.setXY(0, 0, 0); uv.setXY(1, L, 0); uv.setXY(2, L, 1); uv.setXY(3, 0, 1); uv.needsUpdate = true; rwTex.wrapS = THREE.RepeatWrapping; }
  group.add(rm);
  const paint = new Geo();
  for (const [x0, dir] of [[rx0 + 6, 1], [rx1 - 6, -1]]) for (let k = 0; k < 8; k++) { const z = rz - 12 + k * 3.4; paint.flat(Math.min(x0, x0 + dir * 30), z, Math.max(x0, x0 + dir * 30), z + 1.6, 0.13, 4); }
  group.add(paint.mesh(new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 }), { cast: false }));
  for (const [x, txt, ry] of [[rx0 + 50, '27', -Math.PI / 2], [rx1 - 50, '09', Math.PI / 2]]) {
    const t = canvasTex(128, 128, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = '#f2f2f2'; g.font = '900 110px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2 + 6); }, { repeat: false });
    const n = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7 }));
    n.rotation.set(-Math.PI / 2, 0, ry); n.position.set(x, 0.14, rz); group.add(n);
  }
  // edge lights (glow at night: main.js turns them up with the street lamps)
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.3 });
  const pos = [];
  for (let x = rx0; x <= rx1; x += 30) for (const s of [-1, 1]) pos.push([x, rz + s * (RW / 2 + 1)]);
  const lm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 6).translate(0, 0.25, 0), lightMat, pos.length);
  const m4 = new THREE.Matrix4(); pos.forEach(([x, z], k) => { m4.makeTranslation(x, 0, z); lm.setMatrixAt(k, m4); });
  group.add(lm); out.lights = lightMat;
  // taxiway and apron
  const ax0 = cell.x0 + 120, ax1 = cell.x1 - 140, az0 = rz - 120, az1 = rz - 40;
  const apron = new Geo(); apron.flat(ax0, az0, ax1, az1, 0.08, 6); apron.flat((ax0 + ax1) / 2 - 10, az1, (ax0 + ax1) / 2 + 10, rz - RW / 2, 0.08, 6);
  group.add(apron.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#8a8d91', 0.12, 128, 502), roughness: 0.9 }), { cast: false }));
  // terminal (glass front), tower, hangar
  const tz1 = az0, tz0 = tz1 - 28, tx0 = ax0 + 10, tx1 = tx0 + 90;
  const term = new Geo(); term.box(tx0, 0, tz0, tx1, 10, tz1, 6);
  group.add(term.mesh(new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.5 })));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(tx1 - tx0 - 4, 7), new THREE.MeshStandardMaterial({ color: 0x3e6d94, roughness: 0.08, metalness: 0.6, emissive: 0xffe2a8, emissiveIntensity: 0.05 }));
  glass.position.set((tx0 + tx1) / 2, 4.5, tz1 + 0.04); group.add(glass);
  const sign = signMesh('✈️ CAR WORLD AIRPORT', { w: 30, h: 3, bg: '#1d3557', fg: '#ffffff' }); sign.position.set((tx0 + tx1) / 2, 12, tz1 + 0.05); group.add(sign);
  addBox(tx0, tz0, tx1, tz1, 10, 'terminal');
  const tw = new THREE.Group(); tw.position.set(tx1 + 18, 0, tz0 + 8); group.add(tw);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 26, 12), new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.6 })); shaft.position.y = 13; shaft.castShadow = true; tw.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(5, 4, 4, 12), new THREE.MeshStandardMaterial({ color: 0x2c4a66, roughness: 0.1, metalness: 0.6, emissive: 0x6fa8dc, emissiveIntensity: 0.1 })); cab.position.y = 28; tw.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.8, 12), new THREE.MeshStandardMaterial({ color: 0x9aa0a6 })); cap.position.y = 30.4; tw.add(cap);
  addCircle(tw.position.x, tw.position.z, 3, 31);
  const hx0 = ax1 - 60, hx1 = ax1 - 10, hz1 = az0 - 2, hz0 = hz1 - 40;
  const hangar = new THREE.Mesh(new THREE.CylinderGeometry(25, 25, 40, 24, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8c99a6, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
  hangar.rotation.set(Math.PI / 2, 0, Math.PI / 2); hangar.scale.set(1, 1, 0.45); hangar.position.set((hx0 + hx1) / 2, 0, (hz0 + hz1) / 2); hangar.castShadow = true; group.add(hangar);
  addBox(hx0, hz0, hx1, hz1, 12, 'hangar');
  // a big airliner at the gate (just to look at)
  {
    const g = new THREE.Group(); g.position.set(tx0 + 30, 0, tz1 + 20); g.rotation.y = Math.PI; group.add(g);
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4, metalness: 0.2 }), blue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
    const f = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.1, 34, 16), white); f.rotation.x = Math.PI / 2; f.position.y = 4.2; f.castShadow = true; g.add(f);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 10), white); nose.scale.set(1, 1, 1.6); nose.position.set(0, 4.2, 17); g.add(nose);
    const w = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 5), white); w.position.set(0, 3.2, 1); w.castShadow = true; g.add(w);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 4.5), blue); fin.position.set(0, 8.5, -15); g.add(fin);
    const tp = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 3), white); tp.position.set(0, 4.8, -15.5); g.add(tp);
    for (const s of [1, -1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.1, 4, 14), new THREE.MeshStandardMaterial({ color: 0xc0c6cc, metalness: 0.6, roughness: 0.3 })); e.rotation.x = Math.PI / 2; e.position.set(s * 7, 2.0, 2.5); g.add(e); }
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 2.12, 30, 16, 1, true, Math.PI * 0.35, Math.PI * 0.3), blue); stripe.rotation.x = Math.PI / 2; stripe.position.y = 4.2; g.add(stripe);
    addBox(g.position.x - 2.5, g.position.z - 20, g.position.x + 2.5, g.position.z + 18, 7, 'airliner');
    addBox(g.position.x - 17, g.position.z - 2, g.position.x + 17, g.position.z + 4, 4, 'airliner');
  }
  // windsock
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 8), new THREE.MeshStandardMaterial({ color: 0x9aa0a6 })); pole.position.set(rx0 + 80, 3, rz + RW / 2 + 12); group.add(pole);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6b00, side: THREE.DoubleSide })); sock.rotation.z = Math.PI / 2 + 0.2; sock.position.set(rx0 + 81.5, 5.8, rz + RW / 2 + 12); group.add(sock);
  }
  // where the planes park (nose toward the runway)
  const px = (ax0 + ax1) / 2;
  out.planes = [{ kind: 'prop', x: px - 40, z: az1 - 16, heading: 0, color: 0xe5383b }, { kind: 'prop', x: px - 16, z: az1 - 16, heading: 0, color: 0xffbe0b }, { kind: 'jet', x: px + 20, z: az1 - 20, heading: 0, color: 0x1d3557 }];
  out.runway = { x0: rx0, x1: rx1, z: rz, w: RW };
  out.place = { x: px, z: (az0 + rz) / 2, color: '#1d3557', icon: '✈️', label: 'Airport' };
  return out;
}
