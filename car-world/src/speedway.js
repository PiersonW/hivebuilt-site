// The Speedway: the circuit (with curbs, the start/finish line and grid, the start-light gantry, tire walls),
// the pit building and grandstands, the eighth-mile drag strip (with its "Christmas tree" of start lights
// and a timing board), the paddock and the glowing race pads, all fenced in. Shapes come from track.js.
//
// Returns handles the race code lights up: { lights: [5 materials], tree: [lane0, lane1], board(lines), padRings }.
import * as THREE from 'three';
import { SPEEDWAY as S, CIRCUIT, TRACK_W, START, GRID, DRAG, PADDOCK, PADS, GATE, STEP } from './track.js?v=20261226b';
import { addBox, addCircle } from './collide.js?v=20261226b';
import { Geo, canvasTex, noiseTex, signMesh } from './kit.js?v=20261226b';

const W2 = TRACK_W / 2;

export function buildSpeedway(group) {
  const out = { lights: [], tree: [], board: null, pads: [] };
  const N = CIRCUIT.length;

  // ---- grass over the whole place
  const grass = new Geo(); grass.flat(S.x0, S.z0, S.x1, S.z1, 0.02, 10);
  group.add(grass.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#6fa64a', 0.18, 128, 91), roughness: 1, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), { cast: false }));

  // ---- the circuit: one ribbon, textured across (white edge lines) and along
  const roadTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#3d4045'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2500; k++) { const v = 50 + Math.random() * 30; g.fillStyle = `rgb(${v},${v + 2},${v + 6})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.fillStyle = '#f2f2f2'; g.fillRect(4, 0, 4, h); g.fillRect(w - 8, 0, 4, h);
    // rubber laid down along the racing line
    g.fillStyle = 'rgba(20,20,22,0.25)'; g.fillRect(w * 0.3, 0, w * 0.4, h);
  });
  const road = new Geo(), curbs = new Geo();
  const P = (i, d) => { const p = CIRCUIT[(i + N) % N]; return [p.x + p.nx * d, p.z + p.nz * d]; };
  for (let i = 0; i < N; i++) {
    const v0 = (i * STEP) / 10, v1 = ((i + 1) * STEP) / 10;
    const [lx0, lz0] = P(i, W2), [rx0, rz0] = P(i, -W2), [lx1, lz1] = P(i + 1, W2), [rx1, rz1] = P(i + 1, -W2);
    road.quad([lx0, 0.09, lz0], [rx0, 0.09, rz0], [rx1, 0.09, rz1], [lx1, 0.09, lz1], [0, 1, 0], 1, v1 - v0, 0, v0);
    // red and white curbs on the corners, both sides
    const k = Math.max(Math.abs(CIRCUIT[i].k), Math.abs(CIRCUIT[(i + 1) % N].k));
    if (k > 1 / 90) {
      const c0 = (i * STEP) / 3, c1 = ((i + 1) * STEP) / 3;
      const [ax0, az0] = P(i, W2 + 1.3), [ax1, az1] = P(i + 1, W2 + 1.3);
      curbs.quad([ax0, 0.12, az0], [lx0, 0.12, lz0], [lx1, 0.12, lz1], [ax1, 0.12, az1], [0, 1, 0], 1, c1 - c0, 0, c0);
      const [bx0, bz0] = P(i, -W2 - 1.3), [bx1, bz1] = P(i + 1, -W2 - 1.3);
      curbs.quad([rx0, 0.12, rz0], [bx0, 0.12, bz0], [bx1, 0.12, bz1], [rx1, 0.12, rz1], [0, 1, 0], 1, c1 - c0, 0, c0);
    }
  }
  roadTex.anisotropy = 8;
  group.add(road.mesh(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }), { cast: false }));
  const curbTex = canvasTex(8, 64, (g, w, h) => { g.fillStyle = '#d62828'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f4f4f4'; g.fillRect(0, h / 2, w, h / 2); });
  group.add(curbs.mesh(new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 }), { cast: false }));

  // ---- start/finish line (checkered) and the grid boxes
  const checker = canvasTex(256, 32, (g, w, h) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 2; b++) { g.fillStyle = (a + b) % 2 ? '#111' : '#fff'; g.fillRect(a * 16, b * 16, 16, 16); } }, { repeat: false });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_W, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
  line.rotation.set(-Math.PI / 2, START.heading, 0, 'YXZ');
  line.position.set(START.x, 0.14, START.z); line.receiveShadow = true; group.add(line);
  const marks = new Geo();
  for (const g of GRID) {
    const fx = Math.sin(g.heading), fz = Math.cos(g.heading), lx = fz, lz = -fx;
    const seg = (a0, a1, b0, b1) => {   // a strip from (along a0, side b0) to (a1, b1) in this box's frame
      const pt = (a, b) => [g.x + fx * a + lx * b, 0.14, g.z + fz * a + lz * b];
      marks.quad(pt(a0, b1), pt(a0, b0), pt(a1, b0), pt(a1, b1), [0, 1, 0], 1, 1);
    };
    seg(2.6, 2.9, -1.4, 1.4); seg(0.4, 2.9, -1.4, -1.1); seg(0.4, 2.9, 1.1, 1.4);
  }
  group.add(marks.mesh(new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 }), { cast: false }));

  // ---- start-light gantry over the line: five red lights facing the grid
  {
    const g = new THREE.Group(); g.position.set(START.x, 0, START.z); g.rotation.y = START.heading; group.add(g);
    const steel = new THREE.MeshStandardMaterial({ color: 0x3b3f45, metalness: 0.6, roughness: 0.4 });
    for (const sx of [-W2 - 1.6, W2 + 1.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.4, 0.6), steel); post.position.set(sx, 3.7, 0); post.castShadow = true; g.add(post);
      const wx = START.x + Math.cos(START.heading) * sx, wz = START.z - Math.sin(START.heading) * sx;
      addCircle(wx, wz, 0.5, 7.4);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(TRACK_W + 4, 1.6, 0.8), steel); beam.position.set(0, 7.2, 0); beam.castShadow = true; g.add(beam);
    const sign = signMesh('START · FINISH', { w: 9, h: 1.3, bg: '#111', fg: '#fff' }); sign.position.set(0, 8.75, 0); g.add(sign);
    const back = sign.clone(); back.rotation.y = Math.PI; back.position.z = -0.01; g.add(back);
    const box = new THREE.Mesh(new THREE.BoxGeometry(8, 1.4, 0.5), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })); box.position.set(0, 6.0, -0.4); g.add(box);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x3a0a0a, emissive: 0xff1a1a, emissiveIntensity: 0, roughness: 0.3 });
      const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), m); bulb.position.set(-3.2 + k * 1.6, 6.0, -0.66); bulb.rotation.y = Math.PI; g.add(bulb);
      out.lights.push(m);
    }
  }

  // ---- tire walls on the outside of the tight corners
  const tires = [];
  for (let i = 0; i < N; i += 1) {
    const k = CIRCUIT[i].k;
    if (Math.abs(k) < 1 / 50 || i % 1) continue;
    const p = CIRCUIT[i], d = -(W2 + 8) * Math.sign(k);
    const x = p.x + p.nx * d, z = p.z + p.nz * d;
    if (tires.length && Math.hypot(tires[tires.length - 1][0] - x, tires[tires.length - 1][1] - z) < 1.5) continue;
    tires.push([x, z]);
  }
  if (tires.length) {
    const geo = new THREE.CylinderGeometry(0.62, 0.62, 1.05, 14);
    const tm = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.9 }), tires.length);
    const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.635, 0.635, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), tires.length);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    tires.forEach(([x, z], k) => {
      m4.makeTranslation(x, 0.52, z); tm.setMatrixAt(k, m4);
      m4.makeTranslation(x, 0.62, z); band.setMatrixAt(k, m4); band.setColorAt(k, c.set(Math.floor(k / 3) % 2 ? 0xd62828 : 0xf4f4f4));
      addCircle(x, z, 0.7, 1.05);
    });
    tm.castShadow = tm.receiveShadow = true; group.add(tm, band);
  }

  // ---- guardrails on both sides (no cutting across the grass), with a gap on the corner by the paddock
  //      so you can drive on and off the track
  {
    const segs = [];
    const gap = (p, side) => side > 0 && p.x < 735 && p.z < 715;
    for (const side of [1, -1]) for (let i = 0; i < N; i++) {
      const p = CIRCUIT[i], q = CIRCUIT[(i + 1) % N];
      if (gap(p, side) || gap(q, side)) continue;
      const d = side * (W2 + 5);
      const ax = p.x + p.nx * d, az = p.z + p.nz * d, bx = q.x + q.nx * d, bz = q.z + q.nz * d;
      segs.push([ax, az, bx, bz]);
      addCircle(ax, az, 0.45, 1.1);
    }
    const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.42, 1), new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.7, roughness: 0.35 }), segs.length);
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.75, 0.15), new THREE.MeshStandardMaterial({ color: 0x5c636a, metalness: 0.5, roughness: 0.5 }), segs.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    segs.forEach(([ax, az, bx, bz], k) => {
      const len = Math.hypot(bx - ax, bz - az);
      q4.setFromAxisAngle(up, Math.atan2(bx - ax, bz - az));
      sc.set(1, 1, len + 0.05); m4.compose(new THREE.Vector3((ax + bx) / 2, 0.62, (az + bz) / 2), q4, sc); rail.setMatrixAt(k, m4);
      rail.setColorAt(k, c.set(Math.floor(k / 4) % 2 ? 0xd62828 : 0xf4f4f4));
      m4.makeTranslation(ax, 0.38, az); post.setMatrixAt(k, m4);
    });
    rail.castShadow = true; group.add(rail, post);
  }

  // ---- pit building north of the start straight
  {
    const x0 = 760, x1 = 930, z0 = 598, z1 = 618;
    const g = new Geo(); g.box(x0, 0, z0, x1, 7, z1, 6);
    group.add(g.mesh(new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.6 })));
    const doors = canvasTex(512, 64, (c, w, h) => {
      c.fillStyle = '#e9ecef'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 8; k++) { c.fillStyle = '#2b2d42'; c.fillRect(k * 64 + 6, 10, 52, h - 10); c.fillStyle = 'rgba(255,255,255,0.12)'; for (let y = 14; y < h; y += 6) c.fillRect(k * 64 + 6, y, 52, 1); }
    }, { repeat: false });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 5), new THREE.MeshStandardMaterial({ map: doors, roughness: 0.7 }));
    face.position.set((x0 + x1) / 2, 2.5, z1 + 0.03); group.add(face);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.2, 0.8, z1 - z0 + 0.2), new THREE.MeshStandardMaterial({ color: 0xe5383b, roughness: 0.5 }));
    stripe.position.set((x0 + x1) / 2, 6.2, (z0 + z1) / 2); group.add(stripe);
    const sign = signMesh('CAR WORLD SPEEDWAY', { w: 30, h: 3, bg: '#111', fg: '#ffd23f' }); sign.position.set((x0 + x1) / 2, 9, z1 - 2); group.add(sign);
    const sb = sign.clone(); sb.rotation.y = Math.PI; sb.position.z = z1 - 2.02; group.add(sb);
    addBox(x0, z0, x1, z1, 7, 'pits');
    // pit wall between the pits and the track
    const wall = new Geo(); wall.box(x0, 0, z1 + 9, x1, 1, z1 + 9.6, 4);
    group.add(wall.mesh(new THREE.MeshStandardMaterial({ color: 0xcfd3d6, roughness: 0.8 })));
    addBox(x0, z1 + 9, x1, z1 + 9.6, 1, 'pitwall');
    const apron = new Geo(); apron.flat(x0, z1, x1, z1 + 9, 0.07, 8);
    group.add(apron.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#55585e', 0.15, 64, 92), roughness: 0.9 }), { cast: false }));
  }

  // ---- grandstands (a crowd of coloured dots on stepped seats, with a roof)
  const crowd = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#7d8590'; g.fillRect(0, 0, w, h);
    const cols = ['#e5383b', '#3a86ff', '#ffbe0b', '#2ec4b6', '#ffffff', '#8338ec', '#fb5607', '#222'];
    for (let k = 0; k < 900; k++) { g.fillStyle = cols[Math.floor(Math.random() * cols.length)]; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.6, 0, Math.PI * 2); g.fill(); }
  });
  const stand = (x0, z0, x1, z1, faceDir) => {
    // faceDir: which way the spectators look: [dx, dz] (one of the axes)
    const g = new Geo(), rows = 8, alongX = faceDir[0] === 0;
    const depth = alongX ? z1 - z0 : x1 - x0;
    for (let r = 0; r < rows; r++) {
      const a = (r / rows) * depth, b = ((r + 1) / rows) * depth, y = 0.6 + r * 0.9;
      if (alongX) { const za = faceDir[1] < 0 ? z0 + a : z1 - b, zb = faceDir[1] < 0 ? z0 + b : z1 - a; g.box(x0, 0, za, x1, y, zb, 8, { tileV: 1 }); }
      else { const xa = faceDir[0] < 0 ? x0 + a : x1 - b, xb = faceDir[0] < 0 ? x0 + b : x1 - a; g.box(xa, 0, z0, xb, y, z1, 8, { tileV: 1 }); }
    }
    group.add(g.mesh(new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 })));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 1, 0.4, z1 - z0 + 1), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 }));
    roof.position.set((x0 + x1) / 2, rows * 0.9 + 4.2, (z0 + z1) / 2); roof.castShadow = true; group.add(roof);
    const steel = new THREE.MeshStandardMaterial({ color: 0x5c636a, metalness: 0.5, roughness: 0.5 });
    const len = alongX ? x1 - x0 : z1 - z0;
    for (let t = 0; t <= len; t += len / 6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, rows * 0.9 + 4.2, 0.4), steel);
      const px = alongX ? x0 + t : (faceDir[0] < 0 ? x1 : x0), pz = alongX ? (faceDir[1] < 0 ? z1 : z0) : z0 + t;
      post.position.set(px, (rows * 0.9 + 4.2) / 2, pz); group.add(post);
    }
    addBox(x0, z0, x1, z1, rows * 0.9 + 0.6, 'stand');
  };
  stand(790, 658, 930, 676, [0, -1]);                     // facing the start straight (north)
  stand(634, 730, 648, 880, [-1, 0]);                     // facing the drag strip (west)

  // ---- the drag strip
  {
    const strip = new Geo(); strip.flat(DRAG.x0 + 2, PADDOCK.z1 - 1, DRAG.x1 - 2, DRAG.end, 0.09, 8);
    group.add(strip.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#3a3d42', 0.15, 128, 93), roughness: 0.8 }), { cast: false }));
    // lane lines, start line, finish line
    const paint = new Geo();
    for (const x of [DRAG.x0 + 2.6, DRAG.x1 - 2.6]) paint.flat(x - 0.15, PADDOCK.z1 - 1, x + 0.15, DRAG.end, 0.14, 4);
    paint.flat(DRAG.x0 + 2, DRAG.start - 0.2, DRAG.x1 - 2, DRAG.start + 0.2, 0.14, 4);
    // burnout box lines
    paint.flat(DRAG.x0 + 2, DRAG.start - 20.2, DRAG.x1 - 2, DRAG.start - 19.8, 0.14, 4);
    group.add(paint.mesh(new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 }), { cast: false }));
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(DRAG.x1 - DRAG.x0 - 4, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
    fin.rotation.x = -Math.PI / 2; fin.position.set((DRAG.x0 + DRAG.x1) / 2, 0.14, DRAG.finish); group.add(fin);
    // sand trap and a tire wall at the end
    const sand = new Geo(); sand.flat(DRAG.x0 + 2, DRAG.end, DRAG.x1 - 2, DRAG.end + 24, 0.09, 4);
    group.add(sand.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#d9c08a', 0.2, 64, 94), roughness: 1 }), { cast: false }));
    const endWall = new Geo(); endWall.box(DRAG.x0 + 2, 0, DRAG.end + 24, DRAG.x1 - 2, 1.1, DRAG.end + 25.2, 2);
    group.add(endWall.mesh(new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.9 })));
    addBox(DRAG.x0 + 2, DRAG.end + 24, DRAG.x1 - 2, DRAG.end + 25.2, 1.1, 'tirewall');
    // the concrete wall between the lanes
    const wall = new Geo(); wall.box(DRAG.wall - 0.35, 0, DRAG.start - 4, DRAG.wall + 0.35, 0.9, DRAG.end, 3);
    group.add(wall.mesh(new THREE.MeshStandardMaterial({ color: 0xd7dadd, roughness: 0.8 })));
    addBox(DRAG.wall - 0.35, DRAG.start - 4, DRAG.wall + 0.35, DRAG.end, 0.9, 'dragwall');
    // finish gantry
    const steel = new THREE.MeshStandardMaterial({ color: 0x3b3f45, metalness: 0.6, roughness: 0.4 });
    for (const x of [DRAG.x0 + 0.6, DRAG.x1 - 0.6]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), steel); post.position.set(x, 3.5, DRAG.finish); group.add(post); addCircle(x, DRAG.finish, 0.4, 7); }
    const fs = signMesh('FINISH · 1/8 MILE', { w: DRAG.x1 - DRAG.x0 - 1, h: 1.8, bg: '#111', fg: '#fff' }); fs.position.set((DRAG.x0 + DRAG.x1) / 2, 7.2, DRAG.finish); fs.rotation.y = Math.PI; group.add(fs);
    // the "Christmas tree": a pole on the wall just past the start line, a column of lights for each lane
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 0.2), steel); pole.position.set(DRAG.wall, 1.2 + 0.9, DRAG.start + 6); group.add(pole);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.8, 0.35), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })); housing.position.set(DRAG.wall, 4.4, DRAG.start + 6); group.add(housing);
    const bulb = (x, y, color, r = 0.17) => {
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.18), emissive: color, emissiveIntensity: 0, roughness: 0.3 });
      const b = new THREE.Mesh(new THREE.CircleGeometry(r, 16), m); b.position.set(x, y, DRAG.start + 6 - 0.19); b.rotation.y = Math.PI; group.add(b);
      return m;
    };
    for (const lane of [0, 1]) {
      // lane 0 (x = 604) is on the low-x side of the pole
      const x = DRAG.wall + (lane === 0 ? -0.38 : 0.38);
      out.tree.push({ pre: bulb(x, 5.55, 0xfff2b0, 0.12), stage: bulb(x, 5.25, 0xfff2b0, 0.12), amber: [bulb(x, 4.85, 0xffa000), bulb(x, 4.45, 0xffa000), bulb(x, 4.05, 0xffa000)], green: bulb(x, 3.6, 0x22ff44), red: bulb(x, 3.2, 0xff2020) });
    }
    // timing board beside the start, facing the cars on the line
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6 }));
    bm.position.set(DRAG.x1 + 5, 5.5, DRAG.start + 14); bm.rotation.y = Math.PI + 0.35; group.add(bm);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.5, 0.4), steel); bp.position.set(DRAG.x1 + 5, 1.75, DRAG.start + 14.2); group.add(bp);
    addCircle(DRAG.x1 + 5, DRAG.start + 14.2, 0.4, 7.5);
    out.board = (lines) => {
      const g = c.getContext('2d');
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 512, 256);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd23f'; g.font = '900 40px system-ui, sans-serif'; g.fillText(lines[0] || 'DRAG STRIP', 256, 40);
      g.fillStyle = '#ffffff'; g.font = '800 36px ui-monospace, Menlo, monospace';
      (lines.slice(1)).forEach((t, k) => g.fillText(t, 256, 110 + k * 58, 490));
      tex.needsUpdate = true;
    };
    out.board(['DRAG STRIP', 'Drive onto the', 'yellow pad to race']);
  }

  // ---- the paddock, the entrance, the pads
  {
    const pad = new Geo(); pad.flat(PADDOCK.x0, S.z0 - 2, PADDOCK.x1, PADDOCK.z1, 0.07, 8);
    group.add(pad.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#4b4e53', 0.18, 128, 95), roughness: 0.9 }), { cast: false }));
    const gate = signMesh('🏁 CAR WORLD SPEEDWAY 🏁', { w: 22, h: 2.4, bg: '#e5383b', fg: '#fff' });
    gate.position.set(GATE.x, 7, S.z0 + 1); gate.rotation.y = Math.PI; group.add(gate);
    const gb = gate.clone(); gb.rotation.y = 0; gb.position.z = S.z0 + 1.02; group.add(gb);
    const steel = new THREE.MeshStandardMaterial({ color: 0x3b3f45, metalness: 0.6, roughness: 0.4 });
    for (const dx of [-11.3, 11.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8.2, 0.6), steel); post.position.set(GATE.x + dx, 4.1, S.z0 + 1); group.add(post); addCircle(post.position.x, post.position.z, 0.45, 8.2); }
    for (const p of Object.values(PADS)) {
      const t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = p.color; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 26, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = `900 ${p.label.length > 5 ? 40 : 64}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.label, w / 2, h / 2 + 4);
      }, { repeat: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40), new THREE.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.6 }));
      disc.rotation.x = -Math.PI / 2; disc.position.set(p.x, 0.16, p.z); group.add(disc);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 7, 32, 1, true), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.set(p.x, 3.5, p.z); group.add(beam);
      const sign = signMesh(p === PADS.race ? '🏁 RACE 3 LAPS' : '🚦 DRAG RACE', { w: 8, h: 1.4, bg: p.color, fg: '#fff' });
      sign.position.set(p.x, 8, p.z); group.add(sign);
      const sb = sign.clone(); sb.rotation.y = Math.PI; group.add(sb);
      out.pads.push({ beam, sign, sb, p });
    }
  }

  // ---- chain-link fence round it all (a gap at the entrance)
  {
    const mesh = canvasTex(64, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(190,196,202,0.9)'; g.lineWidth = 2;
      for (let k = -h; k < w + h; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); }
    });
    const fenceMat = new THREE.MeshStandardMaterial({ map: mesh, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
    const posts = new Geo(), net = new Geo(), H = 2.4;
    const run = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 4));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; posts.box(x - 0.06, 0, z - 0.06, x + 0.06, H, z + 0.06, 2); }
      net.quad([ax, 0, az], [bx, 0, bz], [bx, H, bz], [ax, H, az], [0, 0, 1], len / 1.2, H / 1.2);
      addBox(Math.min(ax, bx) - 0.15, Math.min(az, bz) - 0.15, Math.max(ax, bx) + 0.15, Math.max(az, bz) + 0.15, H, 'fence');
    };
    run(S.x0, S.z0, GATE.x - GATE.w / 2, S.z0); run(GATE.x + GATE.w / 2, S.z0, S.x1, S.z0);   // a gap for the entrance
    run(S.x1, S.z0, S.x1, S.z1); run(S.x0, S.z1, S.x1, S.z1); run(S.x0, S.z0, S.x0, S.z1);
    group.add(posts.mesh(new THREE.MeshStandardMaterial({ color: 0x8d949a, metalness: 0.5, roughness: 0.5 })));
    group.add(net.mesh(fenceMat, { cast: false }));
  }
  return out;
}
