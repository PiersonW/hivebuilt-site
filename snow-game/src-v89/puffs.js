// Snow thrown into the air. Each grain or puff grows, thins out and falls; lit by the sun (brightest when the sun
// is behind it, like real spray).
import * as THREE from 'three';
import { SUN_GLSL } from './atmos.js';

export class SnowPuffs {
  constructor(scene, { max, size, grow, alpha, gravity, drag }) {
    this.max = max; this.g = gravity; this.drag = drag; this.next = 0; this.live = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.a = new Float32Array(max * 3);    // a: life left 0..1, size, random
    this.life = new Float32Array(max); this.full = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('info', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    this.sun = { value: new THREE.Vector3(1, 1, 1) }; this.amb = { value: new THREE.Vector3(0.4, 0.5, 0.6) }; this.h = { value: 900 };
    const m = new THREE.ShaderMaterial({
      uniforms: { sun: this.sun, amb: this.amb, h: this.h, size: { value: size }, grow: { value: grow }, alpha: { value: alpha } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 info; uniform float size, grow, h; varying float vA, vR; varying vec3 vV;
void main() { vec4 mv = viewMatrix * vec4(position, 1.0); float t = 1.0 - info.x; vA = info.x <= 0.0 ? 0.0 : smoothstep(0.0, 0.06, t) * info.x * smoothstep(0.25, 1.6, -mv.z); vR = info.z; vV = normalize(position - cameraPosition);
  gl_PointSize = info.x <= 0.0 ? 0.0 : clamp(size * (0.5 + info.y) * (1.0 + grow * sqrt(t)) * projectionMatrix[1][1] * h * 0.5 / max(-mv.z, 0.3), 1.0, 260.0); gl_Position = info.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 sun, amb; uniform float alpha; varying float vA, vR; varying vec3 vV;
void main() { vec2 c = gl_PointCoord * 2.0 - 1.0; float a = atan(c.y, c.x), r = length(c) * (1.0 + 0.16 * sin(a * 3.0 + vR * 20.0) + 0.09 * sin(a * 7.0 + vR * 50.0));
  float d = smoothstep(1.0, 0.1, r); if (d * vA <= 0.003) discard; float s = max(dot(vV, ${SUN_GLSL}), 0.0);
  gl_FragColor = vec4(amb + sun * (0.75 + 0.35 * -c.y + 1.6 * s * s * s * s), d * vA * alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 4;
    this.points.onBeforeRender = (r) => { const t = r.getRenderTarget(); this.h.value = t ? t.height : r.domElement.height; };
    scene.add(this.points);
  }
  add(x, y, z, vx, vy, vz, life) {
    const k = this.next; this.next = (k + 1) % this.max;
    this.p.set([x, y, z], k * 3); this.v.set([vx, vy, vz], k * 3); this.life[k] = this.full[k] = life; this.a.set([1, Math.random(), Math.random()], k * 3); this.live = 2;
  }
  update(dt) {
    if (this.live <= 0) { this.points.visible = false; return; }
    this.points.visible = true; const f = Math.exp(-this.drag * dt); let any = false;
    for (let k = 0; k < this.max; k++) {
      if (this.life[k] <= 0) continue;
      const q = k * 3; this.life[k] -= dt; this.a[q] = Math.max(0, this.life[k] / this.full[k]); any = true;
      this.v[q] *= f; this.v[q + 2] *= f; this.v[q + 1] = this.v[q + 1] * f - this.g * dt;
      this.p[q] += this.v[q] * dt; this.p[q + 1] += this.v[q + 1] * dt; this.p[q + 2] += this.v[q + 2] * dt;
    }
    this.live = any ? 2 : this.live - 1;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.info.needsUpdate = true;
  }
}
