// The UFO (made in Meshy from Pierson's concept art, 2026-11-29). The model is the saucer only; the blue tractor
// beam is drawn here in code so it can be switched on and off:
//
//   const ufo = makeUfo();            // ufo.group goes in the scene; the saucer's underside sits at y = 0
//   ufo.setBeam(true);                 // beam fades in (false fades it out); ufo.beamOn tells you which
//   ufo.update(dt);                    // every frame: fades, shimmer, slow spin
//
// The beam is a soft open cone (additive blue, brightest at the saucer, fading toward the ground) plus a glow disc
// on the saucer's underside. BEAM_LEN is how far down it reaches; setBeamLength() changes it (e.g. to the ground).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lightenModel } from './art.js';

export const UFO_DIAMETER = 12;      // metres across the rim
const BEAM_LEN = 30;
const BEAM_COLOR = new THREE.Color(0x58e6ff);
const FADE = 2.5;                    // beam fade speed (1 / seconds)

let loading = null;
function loadModel() {
  if (!loading) loading = new GLTFLoader().loadAsync('assets/ufo/ufo.glb').then((gltf) => {
    const root = lightenModel(gltf.scene);     // (low graphics: Xbox and phones get smaller textures, no detail maps)
    root.updateMatrixWorld(true);
    // centre it, scale the rim to UFO_DIAMETER, underside at y = 0
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const s = UFO_DIAMETER / Math.max(size.x, size.z);
    root.position.set(-c.x * s, -box.min.y * s, -c.z * s);
    root.scale.setScalar(s);
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    return { root, height: size.y * s };
  });
  return loading;
}

// Beam: open cone, alpha falls off with distance from the saucer and toward the cone's edge-on silhouette.
function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: BEAM_COLOR }, uOpacity: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `
      varying float vV; varying vec3 vN; varying vec3 vView;
      void main() {
        vV = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
      varying float vV; varying vec3 vN; varying vec3 vView;
      void main() {
        float down = pow(vV, 1.6);                              // 1 at the saucer, 0 at the far end
        float edge = pow(abs(dot(normalize(vN), vView)), 0.8);  // softer where we look along the cone wall
        float ripple = 0.85 + 0.15 * sin(vV * 40.0 - uTime * 6.0);
        gl_FragColor = vec4(uColor, uOpacity * down * edge * ripple * 0.55);
      }`,
  });
}

export function makeUfo() {
  const group = new THREE.Group();
  const spin = new THREE.Group(); group.add(spin);   // the saucer turns slowly; the beam doesn't need to

  // stand-in disc until the model loads (and if it can't)
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(UFO_DIAMETER * 0.5, UFO_DIAMETER * 0.3, 1.6, 32),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.6, roughness: 0.35 }));
  stand.position.y = 0.8; spin.add(stand);
  loadModel().then((m) => { spin.remove(stand); spin.add(m.root.clone()); })
    .catch((e) => console.warn('UFO model not loaded, keeping the stand-in', e));

  // beam: cone from the emitter (radius ~1/7 of the saucer) widening downward, pointing -y
  const beamMat = beamMaterial();
  const geo = new THREE.CylinderGeometry(UFO_DIAMETER * 0.14, UFO_DIAMETER * 0.34, 1, 40, 12, true);
  geo.translate(0, -0.5, 0);                         // top at y = 0, unit length downward
  const beam = new THREE.Mesh(geo, beamMat);
  beam.scale.y = BEAM_LEN; beam.position.y = 0.15; beam.renderOrder = 10; beam.visible = false;
  group.add(beam);

  // glow disc on the underside
  const glowMat = new THREE.MeshBasicMaterial({ color: BEAM_COLOR, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(UFO_DIAMETER * 0.16, 32), glowMat);
  glow.rotation.x = Math.PI / 2; glow.position.y = 0.1; glow.visible = false;
  group.add(glow);

  // light the snow under it while the beam is on
  const light = new THREE.SpotLight(BEAM_COLOR, 0, BEAM_LEN * 1.5, Math.atan(0.34 * UFO_DIAMETER / BEAM_LEN) * 1.4, 0.6, 1);
  light.position.y = 0; light.target.position.set(0, -BEAM_LEN, 0);
  group.add(light, light.target);

  let level = 0, t = 0;
  const ufo = {
    group,
    beamOn: false,
    setBeam(on) { ufo.beamOn = !!on; },
    toggleBeam() { ufo.beamOn = !ufo.beamOn; return ufo.beamOn; },
    setBeamLength(m) { beam.scale.y = Math.max(1, m); light.distance = m * 1.5; light.target.position.y = -m; },
    update(dt) {
      t += dt;
      level += ((ufo.beamOn ? 1 : 0) - level) * Math.min(1, dt * FADE * 2);
      if (Math.abs(level) < 0.002) level = 0;
      const vis = level > 0;
      beam.visible = glow.visible = vis;
      beamMat.uniforms.uOpacity.value = level;
      beamMat.uniforms.uTime.value = t;
      glowMat.opacity = 0.8 * level;
      light.intensity = 40 * level;
      spin.rotation.y += dt * 0.35;
    },
  };
  return ufo;
}
