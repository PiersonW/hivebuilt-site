// Every surface in the shop (brick, wood, concrete, steel) is painted by a shader once at startup.
import * as T from 'three';
const N = `precision highp float; varying vec2 vUv; uniform int pass; uniform float px, bump;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float pn(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float fb(vec2 p,vec2 per){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*pn(p,per); p=p*2.+vec2(per*0.); per*=2.; a*=.5; } return s; }
vec3 wor(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 o=vec2(h1(c),h1(c+71.)); float d=length(g+o-f); if(d<a){b=a;a=d;id=h1(c+13.);} else if(d<b)b=d; } return vec3(a,b,id); }
`;
const S = {
  brick: `void surf(vec2 u,out vec3 c,out float h,out float r){ vec2 w=vec2(fb(u*8.,vec2(8.)),fb(u*8.+.5,vec2(8.)))-.5; vec2 q=u*vec2(6.,16.)+w*vec2(.07,.14); float row=floor(q.y); q.x+=mod(row,2.)*.5; vec2 id=vec2(mod(floor(q.x),6.),mod(row,16.)); vec2 f=fract(q); vec2 e=min(f,1.-f)*vec2(2.,.75); float d=min(e.x,e.y); float m=smoothstep(.035,.085,d+(fb(u*40.,vec2(40.))-.5)*.05); float a=h1(id+3.),b=h1(id+17.); float n=fb(u*24.,vec2(24.)),g=pn(u*300.,vec2(300.)),st=fb(u*3.,vec2(3.));
    vec3 bc=mix(vec3(.17,.068,.046),vec3(.27,.125,.082),a); bc=mix(bc,vec3(.10,.05,.045),step(.84,b)*.75); bc*=.7+.6*n; vec3 mc=vec3(.30,.27,.24)*(.7+.5*n); c=mix(mc,bc,m)*(.85+.3*g); c=mix(c,c*vec3(.45,.43,.42),smoothstep(.45,.75,st)*.8); float wh=smoothstep(.56,.66,fb(u*5.+3.,vec2(5.)))*smoothstep(.35,.6,n); c=mix(c,vec3(.42,.39,.35),wh*.35); h=m*(.75+.25*b)+n*.25*m+g*.05; r=.93-.08*m; }`,
  concrete: `void surf(vec2 u,out vec3 c,out float h,out float r){ float a=fb(u*4.,vec2(4.)),b=fb(u*17.,vec2(17.)),g=pn(u*380.,vec2(380.)),p; vec3 pw=wor(u*60.,vec2(60.)); p=pw.x+step(pw.z,.88); vec2 w=vec2(a,b)*.25; vec3 k=wor(u*3.+w,vec2(3.)); float cr=1.-smoothstep(.0,.012,k.y-k.x); cr*=smoothstep(.45,.6,fb(u*6.,vec2(6.))); float pit=1.-smoothstep(.05,.16,p); c=vec3(.155,.145,.135)*(.55+.9*a)*(.8+.4*b)*(.9+.2*g); c*=1.-.6*cr; c*=1.-.35*pit; float oil=smoothstep(.58,.72,fb(u*3.+7.,vec2(3.))); c*=1.-.55*oil; h=.5+b*.2+g*.06-pit*.3-cr*.7; r=.82-.38*oil-.1*a; }`,
  oldwood: `void surf(vec2 u,out vec3 c,out float h,out float r){ float w=fb(u*vec2(2.,5.),vec2(2.,5.)); float g=.5+.5*sin(6.28318*(u.y*9.+3.*w)); float f=pn(u*vec2(10.,230.),vec2(10.,230.)),f2=pn(u*vec2(26.,420.),vec2(26.,420.)); float st=fb(u*vec2(3.,6.)+4.,vec2(3.,6.)); float crk=smoothstep(.80,.9,pn(u*vec2(4.,90.),vec2(4.,90.))); float dent=1.-smoothstep(.05,.2,wor(u*vec2(9.,9.),vec2(9.)).x);
    c=mix(vec3(.21,.115,.058),vec3(.10,.052,.028),g*.75); c*=.7+.45*f+.25*f2; c=mix(c,vec3(.045,.03,.022),smoothstep(.5,.72,st)*.75); c*=1.-.7*crk; c*=1.-.25*dent; h=.5+g*.12+f*.25+f2*.12-crk*.7-dent*.25; r=.62+.2*f-.12*st; }`,
  pine: `void surf(vec2 u,out vec3 c,out float h,out float r){ float w=fb(u*vec2(2.,4.),vec2(2.,4.)); vec2 k=vec2(.37,.6)-u; k.x*=2.2; float kd=length(k*vec2(1.,3.)); float g=.5+.5*sin(6.28318*(u.y*7.+2.2*w+.6*exp(-kd*7.))); g=pow(g,2.); float f=pn(u*vec2(12.,260.),vec2(12.,260.)); float kn=1.-smoothstep(.05,.085,kd); float dirt=fb(u*vec2(4.,5.)+2.,vec2(4.,5.));
    c=mix(vec3(.50,.31,.155),vec3(.33,.17,.075),g*.7); c*=.8+.35*f; c=mix(c,vec3(.12,.05,.025),kn*.8); c*=mix(1.,.45,smoothstep(.45,.75,dirt)); h=.5+g*.1+f*.2; r=.66+.15*f; }`,
  steel: `void surf(vec2 u,out vec3 c,out float h,out float r){ float a=fb(u*5.,vec2(5.)),b=fb(u*22.,vec2(22.)); float s=pn(u*vec2(6.,420.),vec2(6.,420.)),g=pn(u*300.,vec2(300.)); float rust=smoothstep(.60,.74,fb(u*7.+5.,vec2(7.)))*smoothstep(.4,.6,b); c=vec3(.30,.30,.31)*(.65+.5*a)*(.92+.16*s); c=mix(c,vec3(.11,.055,.03)*(.6+b),rust*.6); h=.5+s*.04+g*.05+rust*.2*b; r=.42+.2*b+.35*rust; }`,
  galv: `void surf(vec2 u,out vec3 c,out float h,out float r){ vec3 w=wor(u*22.,vec2(22.)); float a=fb(u*6.,vec2(6.)); c=vec3(.50,.52,.54)*(.86+.12*w.z)*(.7+.5*a); h=.5+.05*a; r=.40+.08*w.z; }`,
  fiber: `void surf(vec2 u,out vec3 c,out float h,out float r){ float a=fb(u*9.,vec2(9.)),b=fb(u*30.,vec2(30.)); c=vec3(.50,.45,.39)*(.55+.6*a)*(.8+.35*b); h=a*.6+b*.5; r=.95; }`,
};
export function baker(renderer) {
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(); quad.frustumCulled = false; sc.add(quad);
  const run = (mat, n, srgb) => { const rt = new T.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, anisotropy: 8, colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace }); quad.material = mat; renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); return rt.texture; };
  const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const make = (name, n, bump) => {
    const m = new T.ShaderMaterial({ uniforms: { pass: { value: 0 }, px: { value: 1 / n }, bump: { value: bump } }, vertexShader: V, fragmentShader: N + S[name] + `void main(){ vec3 c; float h,r; surf(vUv,c,h,r); if(pass==0) gl_FragColor=vec4(c,1.); else if(pass==2) gl_FragColor=vec4(1.,r,1.,1.); else { vec3 t; float a,b,q; surf(vUv+vec2(px,0.),t,a,q); surf(vUv+vec2(0.,px),t,b,q); gl_FragColor=vec4(normalize(vec3((h-a)*bump,(h-b)*bump,1.))*.5+.5,1.); } }` });
    const map = run(m, n, true); m.uniforms.pass.value = 1; const normalMap = run(m, n); m.uniforms.pass.value = 2; const roughnessMap = run(m, n); m.dispose(); return { map, normalMap, roughnessMap };
  };
  // r: fine grains, g: speckle, b: lumps, a: broad stains
  const gm = new T.ShaderMaterial({ uniforms: { pass: { value: 0 }, px: { value: 0 }, bump: { value: 0 } }, vertexShader: V, fragmentShader: N + 'void main(){ vec2 u=vUv; float g=1.-smoothstep(.1,.75,wor(u*128.,vec2(128.)).x); gl_FragColor=vec4(g*.75+.25*pn(u*250.,vec2(250.)),wor(u*150.,vec2(150.)).z,fb(u*18.,vec2(18.)),fb(u*5.,vec2(5.))); }' });
  return { make, grain: run(gm, 1024) };
}
