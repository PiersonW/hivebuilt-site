// Materials: cast metal (sandy, washed, polished), painted wooden patterns, molten metal
import * as T from 'three';
import { GLOW } from './util.js?v=214bb69';
// melt: °C where it turns liquid. pour: °C the kiln holds. heat: seconds the kiln takes. c: polished color, o: color of the rough skin, p: how shiny it gets
export const METALS = {
  pewter: { name: 'Pewter', melt: 238, pour: 315, heat: 45, c: [.70, .69, .665], o: [.36, .36, .36], p: .16, note: 'Melts on a kitchen stove' },
  zinc: { name: 'Zinc', melt: 420, pour: 480, heat: 50, c: [.64, .67, .71], o: [.36, .38, .41], p: .15, note: 'Blue-gray and crisp' },
  aluminum: { name: 'Aluminum', melt: 660, pour: 735, heat: 60, c: [.90, .905, .91], o: [.47, .47, .47], p: .11, note: 'Light, bright, pours like water' },
  brass: { name: 'Brass', melt: 930, pour: 1040, heat: 72, c: [.89, .71, .33], o: [.36, .25, .11], p: .07, note: 'Copper and zinc' },
  silver: { name: 'Silver', melt: 962, pour: 1065, heat: 74, c: [.965, .95, .905], o: [.44, .43, .41], p: .05, note: 'The brightest shine of all' },
  bronze: { name: 'Bronze', melt: 950, pour: 1095, heat: 76, c: [.80, .52, .27], o: [.25, .14, .075], p: .09, note: 'Copper and tin, used for statues' },
  gold: { name: 'Gold', melt: 1064, pour: 1150, heat: 78, c: [1., .73, .27], o: [.55, .35, .12], p: .05, note: 'Never tarnishes' },
  copper: { name: 'Copper', melt: 1085, pour: 1180, heat: 80, c: [.955, .55, .40], o: [.22, .09, .055], p: .07, note: 'Warm and red' },
  iron: { name: 'Cast iron', melt: 1175, pour: 1345, heat: 88, c: [.40, .395, .39], o: [.07, .068, .068], p: .22, note: 'Glows orange, turns black' },
  steel: { name: 'Steel', melt: 1480, pour: 1590, heat: 98, c: [.60, .59, .575], o: [.12, .118, .118], p: .09, note: 'Almost white hot' },
  platinum: { name: 'Platinum', melt: 1768, pour: 1870, heat: 110, c: [.80, .785, .755], o: [.42, .41, .39], p: .07, note: 'The hottest pour in the shop' },
};
export const MORDER = Object.keys(METALS);
export const F = c => Math.round((c * 9 / 5 + 32) / 5) * 5; // shown in °F
let grain; export const setGrain = t => { grain = t; }; export const time = { value: 0 };
export const TRI = `uniform sampler2D tGrain; varying vec3 vP0; varying vec3 vN0; vec4 tri(float s){ vec3 w=pow(abs(vN0),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(tGrain,vP0.yz*s)*w.x+texture2D(tGrain,vP0.xz*s)*w.y+texture2D(tGrain,vP0.xy*s)*w.z; }
vec3 bumpBy(vec3 n,float h){ vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r1=cross(b,n),r2=cross(n,a); float d=dot(a,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g); }\n`;
export const patch = (m, uni, f) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, uni, { tGrain: { value: grain }, uTime: time }); f(s); }; return m; };
export const V0 = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP0; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP0=position; vN0=normal;'); };
// cast metal. mask (per point): x = sand still stuck on, y = how polished
export function metalMat(k, { heat = 0, wet = 0, fixed = null } = {}) {
  const M = METALS[k], u = { uC: { value: new T.Color(...M.c) }, uO: { value: new T.Color(...M.o) }, uP: { value: M.p }, uHeat: { value: heat }, uWet: { value: wet }, uFix: { value: new T.Vector2(...(fixed || [0, 0])) } };
  const m = patch(new T.MeshStandardMaterial({ metalness: 1, roughness: .5 }), u, s => { V0(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${fixed ? '' : 'attribute vec2 mask;'} varying vec2 vMask; uniform vec2 uFix;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMask=${fixed ? 'uFix' : 'mask'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMask; uniform vec3 uC,uO; uniform float uP,uHeat,uWet; ${GLOW} ${TRI}`)
      .replace('#include <color_fragment>', `vec4 g1=tri(.9), g2=tri(.23), g3=tri(1.3); float pol=smoothstep(.0,1.,vMask.y+(g1.b-.5)*.5*(1.-vMask.y)*step(.01,vMask.y)); float dirt=smoothstep(.42,.60,vMask.x*1.15+(g2.b-.5)*.9+(g1.b-.5)*.5-.02)*step(.004,vMask.x); float film=smoothstep(.0,.6,vMask.x)*.75;
        vec3 skin=mix(uO,uO*mix(vec3(1.),vec3(.55,.5,.5),smoothstep(.4,.65,g2.a)),.8)*(.7+.6*g2.b); skin=mix(skin,uC*.7,smoothstep(.45,.7,g1.b)*.4); vec3 base=mix(skin,uC,pol); base=mix(base,vec3(.09,.05,.033),film); vec3 sand=mix(vec3(.085,.042,.024),vec3(.23,.125,.07),g3.r)*(.7+.6*g1.b); diffuseColor.rgb=mix(base,sand,dirt);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(.50+.22*g1.b,uP+.05*g2.b,pow(pol,.7)),.97,max(dirt,film*.8)); roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.16+.12*g2.b),uWet*(1.-dirt*.6)*(1.-pol*.9));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=(1.-dirt)*(1.-film*.8)*mix(.82,1.,pol);')
      .replace('#include <normal_fragment_maps>', `normal=bumpBy(normal,mix((g3.r*.0042+g1.b*.013)*(1.-pol)+g2.b*.004*(1.-pol*.92),g3.r*.012+g1.b*.11+.05,dirt)*mix(1.,.6,uWet));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glowAt(uHeat)*(.65+.6*g2.b);');
  }); m.customProgramCacheKey = () => 'metal' + !!fixed; m.u = u; return m;
}
// painted wooden pattern: dust from the sand's own dust map settles on it where you shake the bag
export function patternMat(color, field) {
  const u = { tF: { value: field ? field.tex : null }, uS: { value: new T.Vector2(field ? field.w : 1, field ? field.d : 1) }, uD: { value: field ? 1 : 0 } };
  const m = patch(new T.MeshPhysicalMaterial({ color, roughness: .38, clearcoat: .55, clearcoatRoughness: .22 }), u, s => { V0(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tF; uniform vec2 uS; uniform float uD; float dd; ${TRI}`)
      .replace('#include <color_fragment>', `vec4 g1=tri(.35),g2=tri(1.4); dd=0.; if(uD>.5) dd=(uD>1.5?.72:texture2D(tF,vP0.xz/uS*.5+.5).g)*smoothstep(-.1,.5,vN0.y); dd=clamp(dd*(.55+.9*g2.b),0.,.93); diffuseColor.rgb*=.82+.3*g1.b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.10,.05),smoothstep(.60,.72,g1.b)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.65,.60),dd);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness+.2*g1.b,.95,dd);').replace('#include <clearcoat_normal_fragment_maps>', '')
      .replace('#include <normal_fragment_maps>', 'normal=bumpBy(normal,g1.b*.012+g2.r*.012*dd);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-dd;'); });
  m.customProgramCacheKey = () => 'pattern'; m.u = u; return m;
}
// liquid metal: a bright mirror with drifting skin that glows by its temperature. If inv is given, it is cut to the inside of a crucible.
export function moltenMat(k, { cut = false } = {}) {
  const M = METALS[k], u = { uHeat: { value: M.pour }, uInv: { value: new T.Matrix4() }, uSkin: { value: .35 }, uC: { value: new T.Color(...M.c) }, uO: { value: new T.Color(...M.o) }, uFlow: { value: 1 } };
  const m = patch(new T.MeshStandardMaterial({ metalness: 1, roughness: .12, side: T.DoubleSide }), u, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D tGrain; uniform mat4 uInv; uniform float uHeat,uSkin,uTime,uFlow; uniform vec3 uC,uO; ${GLOW}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut ? 'vec3 q=(uInv*vec4(vW,1.)).xyz; if(q.y>2.42||length(q.xz)>mix(.60,.93,smoothstep(.1,1.3,q.y))+.02) discard;' : ''}`)
      .replace('#include <color_fragment>', `float tt=uTime*.02*uFlow; vec2 wp=(texture2D(tGrain,vW.xz*.09+tt).bg-.5)*.22; float a=texture2D(tGrain,vW.xz*.13+wp.xx+vec2(tt,-tt*.6)).b, b=texture2D(tGrain,vW.xz*.31+wp.xx*1.6-vec2(tt*.7,tt)).b; float sk=smoothstep(.60-uSkin*.28,.66-uSkin*.16,a*.7+b*.3); diffuseColor.rgb=mix(uC,uO*.7,sk);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.09,.62,sk);').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+vec3(a-.5,b-.5,0.)*mix(.35,.8,sk));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glowAt(uHeat-sk*uHeat*.13)*mix(1.,.62,sk);'); });
  m.customProgramCacheKey = () => 'molten' + cut; m.u = u; return m;
}
