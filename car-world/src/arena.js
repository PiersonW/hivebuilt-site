// The Monster Arena (shapes in arenamap.js): a dirt floor with kicker ramps, mounds and bumps, junk cars
// to crush, a wall with banners, a bowl of grandstands with a gap for the entrance tunnel, light towers,
// and the pits outside with the DERBY pad.
//
// Returns { junk: [{ j, mesh }], pad }.
import * as THREE from 'three';
import { A, R, STRAIGHT, GATE, JUNK, PITS, DERBY_PAD, dirtHeight, onFloor } from './arenamap.js?v=20261226b';
import { addBox, addCircle } from './collide.js?v=20261226b';
import { Geo, canvasTex, noiseTex, signMesh } from './kit.js?v=20261226b';

const STAND_IN = R + 1.2, STAND_OUT = R + 22, STAND_H = 13;

/** A point on a stadium outline `r` from the centre line, `s` metres round it (north straight first). */
function outline(r) {
  // north straight (w = -r) west to east, east end, south straight east to west, west end
  const pts = [];
  const step = 2;
  for (let u = -STRAIGHT; u < STRAIGHT; u += step) pts.push([u, -r]);
  for (let k = 0; k < 40; k++) { const a = -Math.PI / 2 + (k / 40) * Math.PI; pts.push([STRAIGHT + Math.cos(a) * r, Math.sin(a) * r]); }
  for (let u = STRAIGHT; u > -STRAIGHT; u -= step) pts.push([u, r]);
  for (let k = 0; k < 40; k++) { const a = Math.PI / 2 + (k / 40) * Math.PI; pts.push([-STRAIGHT + Math.cos(a) * r, Math.sin(a) * r]); }
  return pts;
}
const inGate = (u, w) => w < 0 && u > GATE.u0 - 2 && u < GATE.u1 + 2;

export function buildArena(group, cell) {
  const out = { junk: [], pad: null };

  // grass over the whole square, gravel in the pits
  const grass = new Geo(); grass.flat(cell.x0, cell.z0, cell.x1, cell.z1, 0.02, 10);
  group.add(grass.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#78a94f', 0.2, 128, 101), roughness: 1, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), { cast: false }));
  const pits = new Geo(); pits.flat(PITS.x0, PITS.z0 - 4, PITS.x1, PITS.z1 + 4, 0.06, 6);
  group.add(pits.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#8f877a', 0.25, 128, 102), roughness: 1 }), { cast: false }));
  // the tunnel floor through the stands
  const tun = new Geo(); tun.flat(A.x + GATE.u0 - 2, A.z - STAND_OUT - 1, A.x + GATE.u1 + 2, A.z - R + 1, 0.07, 6);
  group.add(tun.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#7a5a3c', 0.25, 64, 103), roughness: 1 }), { cast: false }));

  // ---- the dirt floor, following the hills
  {
    const step = 0.8, nu = Math.round((2 * (STRAIGHT + R)) / step), nw = Math.round((2 * R) / step);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nw; i++) for (let k = 0; k <= nu; k++) {
      const u = -(STRAIGHT + R) + k * step, w = -R + i * step;
      const h = onFloor(u, w, -1) ? dirtHeight(u, w) : 0;
      pos.push(A.x + u, h + 0.05, A.z + w); uv.push(u / 6, w / 6);
    }
    for (let i = 0; i < nw; i++) for (let k = 0; k < nu; k++) {
      const a = i * (nu + 1) + k, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const dirt = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = '#7b5638'; c.fillRect(0, 0, W, H);
      for (let k = 0; k < 4000; k++) { const v = Math.random(); c.fillStyle = v < 0.5 ? 'rgba(60,40,24,0.35)' : 'rgba(160,120,80,0.3)'; c.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 3, 2 + Math.random() * 3); }
      c.strokeStyle = 'rgba(40,28,18,0.35)'; c.lineWidth = 5;    // tire tracks
      for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(0, Math.random() * H); c.bezierCurveTo(W * 0.3, Math.random() * H, W * 0.7, Math.random() * H, W, Math.random() * H); c.stroke(); }
    });
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: dirt, roughness: 1 }));
    m.receiveShadow = true; group.add(m);
  }

  // ---- the wall (banners all round), solid and tall for collisions so nothing flies out
  {
    const pts = [];
    for (const [u, w] of outline(R + 0.4)) if (!inGate(u, w)) pts.push([u, w]);
    const geo = new THREE.BoxGeometry(2.1, 2.4, 0.5);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), pts.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    const colors = [0xe5383b, 0xf4f4f4, 0x1d4ed8, 0xffbe0b];
    pts.forEach(([u, w], k) => {
      const nxt = pts[(k + 1) % pts.length];
      const ang = Math.atan2(nxt[0] - u, nxt[1] - w) + Math.PI / 2;
      q.setFromAxisAngle(up, ang);
      m4.compose(new THREE.Vector3(A.x + u, 1.2, A.z + w), q, one); inst.setMatrixAt(k, m4);
      inst.setColorAt(k, c.set(colors[Math.floor(k / 6) % colors.length]));
      addCircle(A.x + u + (u / Math.hypot(u, w)) * 0.3, A.z + w + (w / Math.hypot(u, w)) * 0.3, 1.0, 40);
    });
    inst.castShadow = inst.receiveShadow = true; group.add(inst);
  }

  // ---- the grandstands: a bowl of seats from the wall up and out, a back wall, a gap for the tunnel
  {
    const inn = outline(STAND_IN), outr = outline(STAND_OUT);
    const crowd = canvasTex(256, 256, (g, W, H) => {
      g.fillStyle = '#5c636e'; g.fillRect(0, 0, W, H);
      for (let r = 0; r < H; r += 16) { g.fillStyle = '#4a515b'; g.fillRect(0, r, W, 3); }
      const cols = ['#e5383b', '#3a86ff', '#ffbe0b', '#2ec4b6', '#ffffff', '#8338ec', '#fb5607', '#222', '#f4a261'];
      for (let k = 0; k < 2200; k++) { g.fillStyle = cols[Math.floor(Math.random() * cols.length)]; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 2, 0, Math.PI * 2); g.fill(); }
    });
    const seats = new Geo(), back = new Geo();
    for (let k = 0; k < inn.length; k++) {
      const a0 = inn[k], a1 = inn[(k + 1) % inn.length], b0 = outr[k], b1 = outr[(k + 1) % outr.length];
      const mu = (a0[0] + a1[0]) / 2, mw = (a0[1] + a1[1]) / 2;
      if (inGate(mu, mw)) continue;
      const P = (p, y) => [A.x + p[0], y, A.z + p[1]];
      const len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) / 8;
      seats.quad(P(a0, 2.4), P(b0, STAND_H), P(b1, STAND_H), P(a1, 2.4), [0, 1, 0], 1.4, len);
      back.quad(P(b1, 0), P(b0, 0), P(b0, STAND_H + 1), P(b1, STAND_H + 1), [0, 0, 1], 1, 1);
      addCircle(A.x + b0[0], A.z + b0[1], 1.2, 40);
    }
    const sm = seats.mesh(new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9, side: THREE.DoubleSide }));
    sm.geometry.computeVertexNormals(); group.add(sm);
    group.add(back.mesh(new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.8, side: THREE.DoubleSide })));
    // the tunnel's side walls
    for (const u of [GATE.u0 - 2, GATE.u1 + 2]) {
      const g = new Geo(); g.box(A.x + u - 0.4, 0, A.z - STAND_OUT, A.x + u + 0.4, STAND_H, A.z - R + 0.5, 4);
      group.add(g.mesh(new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.8 })));
      addBox(A.x + u - 0.4, A.z - STAND_OUT, A.x + u + 0.4, A.z - R + 0.5, 40, 'tunnel');
    }
    // sign over the tunnel, both sides
    const sign = signMesh('🔥 MONSTER ARENA 🔥', { w: 26, h: 3.2, bg: '#111', fg: '#ff7b00' });
    sign.position.set(A.x, STAND_H + 2.5, A.z - STAND_OUT - 0.2); sign.rotation.y = Math.PI; group.add(sign);
    const sin = sign.clone(); sin.rotation.y = 0; sin.position.z = A.z - R - 1; sin.position.y = 7; sin.scale.setScalar(0.7); group.add(sin);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(GATE.u1 - GATE.u0 + 5, 1.2, STAND_OUT - R), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.7 }));
    beam.position.set(A.x, STAND_H + 0.4, A.z - (R + STAND_OUT) / 2); group.add(beam);
  }

  // ---- light towers
  {
    const steel = new THREE.MeshStandardMaterial({ color: 0x6c737a, metalness: 0.6, roughness: 0.4 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: 2 });
    for (const [u, w] of [[-STRAIGHT - 20, -R - 16], [STRAIGHT + 20, -R - 16], [-STRAIGHT - 20, R + 16], [STRAIGHT + 20, R + 16]]) {
      const x = A.x + u * 1.15, z = A.z + w * 1.08;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 30, 10), steel); pole.position.set(x, 15, z); pole.castShadow = true; group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.6), steel); head.position.set(x, 30, z); head.lookAt(A.x, 0, A.z); group.add(head);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.6), lamp); face.position.copy(head.position); face.quaternion.copy(head.quaternion); face.translateZ(0.31); group.add(face);
      addCircle(x, z, 0.6, 30);
    }
  }

  // ---- junk cars (one mesh each, so they can be squashed)
  {
    const rust = [0x7a4b2a, 0x5b6770, 0x8c2f39, 0x3d5a40, 0x9c7a3c, 0x4a4e69, 0x6b705c];
    JUNK.forEach((j, k) => {
      const g = new Geo();
      const W = j.wid / 2, L = j.len / 2;
      g.color(rust[k % rust.length]).box(-W, 0.35, -L, W, 0.95, L, 2);
      g.color(rust[(k + 3) % rust.length]).box(-W + 0.12, 0.95, -L * 0.45, W - 0.12, 1.35, L * 0.3, 2);
      g.color(0x1b2633).box(-W + 0.1, 1.0, L * 0.3, W - 0.1, 1.28, L * 0.32, 2);
      g.color(0x161616);
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.box(sx * W - 0.15, 0, sz * (L - 0.8) - 0.35, sx * W + 0.15, 0.6, sz * (L - 0.8) + 0.35, 1);
      const mesh = g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.2 }));
      mesh.position.set(A.x + j.u, dirtHeight(j.u, j.w), A.z + j.w);
      group.add(mesh);
      out.junk.push({ j, mesh });
    });
  }

  // ---- the DERBY pad in the pits, and a sign
  {
    const p = DERBY_PAD;
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#ff7b00'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = '900 48px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DERBY', w / 2, h / 2 + 4);
    }, { repeat: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40), new THREE.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(p.x, 0.12, p.z); group.add(disc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 7, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.set(p.x, 3.5, p.z); group.add(beam);
    const sign = signMesh('💥 DEMOLITION DERBY', { w: 9, h: 1.4, bg: '#ff7b00', fg: '#fff' });
    sign.position.set(p.x, 8, p.z); group.add(sign);
    const sb = sign.clone(); sb.rotation.y = Math.PI; group.add(sb);
    out.pad = p;
  }
  return out;
}
