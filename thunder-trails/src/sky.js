// Sky dome, sun or moon light, and the sky's reflection on the jet.
import * as THREE from 'three';
import { G, HEAD, SKY } from './shade.js?v=11a8529';
export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; const vs = 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';
    const mk = (disc) => new THREE.ShaderMaterial({ uniforms: { ...G }, side: THREE.BackSide, depthWrite: false, vertexShader: vs, fragmentShader: `varying vec3 vD;\n${HEAD}${SKY}\nvoid main() { vec3 d = normalize(vD); vec3 c = d.y < 0.0 ? mix(airCol(vec3(d.x, 0.0, d.z)), ${disc ? 'airCol(d)' : 'vec3(0.10, 0.085, 0.07) * (uSunCol + uHor)'}, smoothstep(0.0, -0.2, d.y)) : skyCol(d, ${disc}); ${disc ? 'c = mix(airCol(d), c, smoothstep(-0.01, 0.07, d.y));' : 'c = min(c, vec3(14.0));'} gl_FragColor = vec4(c, 1.0); }` });
    const geo = new THREE.SphereGeometry(1, 48, 32); this.dome = new THREE.Mesh(geo, mk(true)); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.cs = new THREE.Scene(); const e = new THREE.Mesh(geo, mk(false)); e.frustumCulled = false; this.cs.add(e); this.pm = new THREE.PMREMGenerator(renderer);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 1); s.castShadow = true; s.shadow.mapSize.set(3072, 3072); const c = s.shadow.camera; c.left = c.bottom = -190; c.right = c.top = 190; c.near = 1; c.far = 1700; c.updateProjectionMatrix(); s.shadow.bias = -.0006; s.shadow.normalBias = .25; scene.add(s, s.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 1); scene.add(this.hemi);
  }
  set(L) {
    const c = (u, a) => u.value.setRGB(...a); c(G.uSunCol, L.sunCol); c(G.uZen, L.zen); c(G.uHor, L.hor); c(G.uGlow, L.glow); G.uSun.value.set(...L.sun).normalize(); G.uFog.value.set(L.fog, L.fogH, 0, 0); G.uCloud.value = L.cloud; G.uNight.value = L.night || 0; G.uMoon.value = L.night || 0; G.uAurora.value = L.aurora || 0; G.uCanopy.value = L.canopy || 0;
    this.sun.color.setRGB(...L.sunCol); this.sun.intensity = 1; this.hemi.color.setRGB(...L.zen).lerp(new THREE.Color().setRGB(...L.hor), .5).multiplyScalar(1.5 * L.amb); const g = L.covA.map((v, i) => v * L.sunCol[i] * .16 + L.hor[i] * .10); this.hemi.groundColor.setRGB(...g).multiplyScalar(L.amb); this.hemi.intensity = 1;
    if (this.env) this.env.dispose(); this.env = this.pm.fromScene(this.cs, 0, .1, 10); this.scene.environment = this.env.texture; this.scene.environmentIntensity = .55;
  }
  // smaller, nearer shadows on slower devices
  detail(t) { const [z, h] = [[3072, 190], [3072, 190], [2048, 160], [2048, 125], [1536, 100], [1024, 80]][t], s = this.sun.shadow, c = s.camera; if (this.z === z && this.h === h) return; this.z = z; this.h = h; s.mapSize.set(z, z); s.map?.dispose(); s.map = null; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix(); }
  update(p) { const s = 2 * (this.h || 190) / (this.z || 3072), q = (v) => Math.round(v / s) * s; this.sun.target.position.set(q(p.x), q(p.y), q(p.z)); this.sun.position.copy(this.sun.target.position).addScaledVector(G.uSun.value, 850); this.sun.target.updateMatrixWorld(); }
}
