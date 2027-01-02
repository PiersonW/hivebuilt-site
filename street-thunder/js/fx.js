// Particles and debris.
const FX = scene => {
  const N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 4), siz = new Float32Array(N), P = []; for (let i = 0; i < N; i++) P.push({ l: 0 }); let head = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('c4', new THREE.BufferAttribute(col, 4)); g.setAttribute('sz', new THREE.BufferAttribute(siz, 1));
  const mk = blending => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { map: { value: World.haloTex() }, h: { value: 600 } }, vertexShader: 'attribute vec4 c4;attribute float sz;varying vec4 c;uniform float h;void main(){c=c4;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(260.,sz*h/max(.1,-p.z));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec4 c;uniform sampler2D map;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(c.rgb*a*c.a,a*c.a*step(c.r+c.g+c.b,1.9)*.0);\n#include <encodings_fragment>\ngl_FragColor.a=0.;}' });
  // additive glow pool, and a soft pool for dust and smoke
  const m = mk(THREE.AdditiveBlending); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const S = 220, sp = new Float32Array(S * 3), sc = new Float32Array(S * 4), ss = new Float32Array(S), Q = []; for (let i = 0; i < S; i++) Q.push({ l: 0 }); let sh = 0; const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(sp, 3)); g2.setAttribute('c4', new THREE.BufferAttribute(sc, 4)); g2.setAttribute('sz', new THREE.BufferAttribute(ss, 1));
  const m2 = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: m.uniforms, vertexShader: m.vertexShader, fragmentShader: 'varying vec4 c;uniform sampler2D map;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,.15,d));\n#include <encodings_fragment>\n}' }); const pt2 = new THREE.Points(g2, m2); pt2.frustumCulled = false; pt2.renderOrder = 4; scene.add(pt2);
  const D = 90, deb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), D), DB = []; deb.frustumCulled = false; scene.add(deb); const M0 = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), mm = new THREE.Matrix4(); for (let i = 0; i < D; i++) { DB.push({ l: 0 }); deb.setMatrixAt(i, M0); deb.setColorAt(i, new THREE.Color(1, 1, 1)); } let dh = 0;
  const r = a => (Math.random() - .5) * 2 * a;
  return {
    uniforms: m.uniforms,
    glow(x, y, z, vx, vy, vz, life, size, c, grav = 0) { const o = P[head]; head = (head + 1) % N; Object.assign(o, { x, y, z, vx, vy, vz, l: life, L: life, s: size, c: Mesh3.C(c), g: grav }); },
    smoke(x, y, z, vx, vy, vz, life, size, c, a = .4) { const o = Q[sh]; sh = (sh + 1) % S; Object.assign(o, { x, y, z, vx, vy, vz, l: life, L: life, s: size, c: Mesh3.C(c), a }); },
    debris(x, y, z, vx, vy, vz, n, c, size = .3) { for (let i = 0; i < n; i++) { const o = DB[dh]; deb.setColorAt(dh, Mesh3.C(Array.isArray(c) ? c[i % c.length] : c)); dh = (dh + 1) % D; Object.assign(o, { x: x + r(.8), y: y + Math.random(), z: z + r(.8), vx: vx + r(7), vy: vy + 3 + Math.random() * 7, vz: vz + r(7), l: 1.8, gy: y - .2, a: r(3), b: r(3), wa: r(12), wb: r(12), sx: size * (.4 + Math.random()), sy: size * .35, sz: size * (.4 + Math.random() * 1.4) }); } deb.instanceColor.needsUpdate = true; },
    sparks(x, y, z, vx, vy, vz, n, c = '#ffc46a') { for (let i = 0; i < n; i++) this.glow(x, y, z, vx + r(5), vy + Math.random() * 5, vz + r(5), .25 + Math.random() * .35, .14 + Math.random() * .12, c, 14); },
    update(dt, h) {
      m.uniforms.h.value = h;
      for (let i = 0; i < N; i++) { const o = P[i]; if (o.l <= 0) { siz[i] = 0; col[i * 4 + 3] = 0; continue; } o.l -= dt; o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const k = Math.max(0, o.l / o.L); pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z; col[i * 4] = o.c.r; col[i * 4 + 1] = o.c.g; col[i * 4 + 2] = o.c.b; col[i * 4 + 3] = k; siz[i] = o.s * (.5 + .5 * k); }
      for (let i = 0; i < S; i++) { const o = Q[i]; if (o.l <= 0) { ss[i] = 0; sc[i * 4 + 3] = 0; continue; } o.l -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const k = Math.max(0, o.l / o.L); sp[i * 3] = o.x; sp[i * 3 + 1] = o.y; sp[i * 3 + 2] = o.z; sc[i * 4] = o.c.r; sc[i * 4 + 1] = o.c.g; sc[i * 4 + 2] = o.c.b; sc[i * 4 + 3] = k * o.a; ss[i] = o.s * (2 - k); }
      for (const n of ['position', 'c4', 'sz']) { g.attributes[n].needsUpdate = true; g2.attributes[n].needsUpdate = true; }
      for (let i = 0; i < D; i++) { const o = DB[i]; if (o.l <= 0) { if (o.on) { deb.setMatrixAt(i, M0); o.on = 0; } continue; } o.on = 1; o.l -= dt; o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < o.gy) { o.y = o.gy; o.vy *= -.4; o.vx *= .7; o.vz *= .7; } o.a += o.wa * dt; o.b += o.wb * dt; const k = Math.min(1, o.l * 3); mm.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.a, o.b, 0)), s3.set(o.sx * k, o.sy * k, o.sz * k)); deb.setMatrixAt(i, mm); } deb.instanceMatrix.needsUpdate = true;
    },
    clear() { P.forEach(o => o.l = 0); Q.forEach(o => o.l = 0); DB.forEach(o => o.l = 0); },
  };
};
