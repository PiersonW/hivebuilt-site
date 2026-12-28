// The cleaning surface. A small "state" picture remembers dirt (r), soap (g), water (b) and brushed direction (a)
// for every spot; one shader changes it as tools pass over, another draws what it should look like.
const VS = `#version 300 es
in vec2 p; out vec2 uv; uniform float uFlip; void main(){ uv=p*.5+.5; gl_Position=vec4(p.x,p.y*uFlip,0.,1.); }`;
const LIB = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform float uT,uAsp;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
`;
// bubbles: normal in rg, height in b, a random number in a. Tiles in both directions.
const FOAM = LIB + `void main(){ float best=0.; vec2 n=vec2(0); float id=0.; float N=9.;
 for(int k=0;k<4;k++){ vec2 q=uv*N,c=floor(q); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=c+vec2(x,y),w=mod(g,N)+float(k)*61.; vec2 r=h2(w); vec2 d=(q-g-r); float R=(.38+.55*h1(w+9.3)*h1(w+3.7))*(k==0?.85:1.); float l=length(d)/R; if(l<1.){ float h=sqrt(1.-l*l)*R/N*9.; h=h*.8+.22*h1(w+1.7); if(h>best){best=h;n=d/R;id=h1(w+5.5);} } } N*=2.; }
 o=vec4(n*.5+.5,min(best,1.),id); }`;
// window grime: blotches, runs, specks, wiped smears
const GRIME = LIB + `uniform float uSeed; void main(){ vec2 p=vec2(uv.x*uAsp,uv.y)+uSeed*3.7;
 float bl=fbm(p*3.+fbm(p*2.)*1.6); float x=p.x*26.+vn(p*vec2(5.,3.))*2.; float run=pow(vn(vec2(x,p.y*1.3+floor(x)*0.)),5.)*vn(vec2(p.x*9.,p.y*2.+4.))*2.2;
 float sp=0.; float N=16.; for(int k=0;k<3;k++){ vec2 q=p*N,c=floor(q); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=c+vec2(i,j),r=h2(g+float(k)*17.); float R=.04+.24*pow(h1(g+2.2),3.); float d=length(q-g-r)+.12*(vn(q*4.)-.5); sp=max(sp,smoothstep(R,R*.55,d)*(.5+.5*h1(g+8.))); } N*=2.1; }
 float a=.5+vn(p*1.1)*.9; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p; float sm=(.55*vn(q*vec2(5.,34.))+.45*vn(q*vec2(8.,17.)))*smoothstep(.50,.85,vn(p*3.3+11.));
 o=vec4(bl,min(run,1.),sp,sm); }`;
const SIM = LIB + `uniform sampler2D uS,uF; uniform vec4 uB[32]; uniform int uN,uTool,uMode; uniform vec2 uSize; uniform float uDt,uFloor,uFin,uTo; uniform vec4 uR; uniform int uFinKind;
void main(){ vec4 s=texture(uS,uv); vec2 p=vec2(uv.x*uAsp,uv.y); float nz=vn(p*70.);
 if(uMode==1){ float v=(.16+.20*vn(p*vec2(34.,5.)))*uDt; vec4 up=texture(uS,uv-vec2((vn(p*vec2(18.,9.)+uT*.2)-.5)*v*.7,v)); s.b=mix(s.b,up.b,.92); bool on=p.x>uR.x&&p.x<uR.z&&p.y>uR.y&&p.y<uR.w; s.b=max(0.,s.b-uDt*(on?.07:.13)); }
 else s.b=max(0.,s.b-uDt*.35);
 float g0=s.g;
 for(int i=0;i<uN;i++){ vec4 b=uB[i]; vec2 d=p-b.xy; float a=abs(dot(d,b.zw)),c=abs(dot(d,vec2(-b.w,b.z)));
  if(uTool==1){ vec2 q=vec2(a,c)-uSize+.04; float m=length(max(q,0.))+min(max(q.x,q.y),0.)-.04+(nz-.5)*.018; float k=smoothstep(.012,-.014,m); s.g=max(s.g,k*(.72+.28*vn(p*22.))); if(uMode==0) s.r=min(s.r,mix(s.r,.80,k)); s.b=max(s.b,k*.35); }
  else if(uTool==2){ float k=step(c,uSize.y)*smoothstep(uSize.x+.006,uSize.x,a), kw=step(c,uSize.y)*smoothstep(uSize.x+.012,uSize.x+.006,a);
   if(uMode==0){ float q=smoothstep(.10,.28,g0); s.r*=1.-kw*max(q,.035); s.g*=1.-k; s.b*=1.-k; }
   else { s.g*=1.-k; s.b*=1.-k; if(s.r>uFloor) s.r=mix(s.r,uFloor,kw); s.a=mix(s.a,.5+.5*b.z,k); } }
  else if(uTool==3){ float l=length(d)+(nz-.5)*.016; float k=smoothstep(uSize.x,uSize.x*.86,l); s.g*=1.-k*.6; s.b=max(s.b,smoothstep(uSize.x*1.35,uSize.x*.5,l)*.95); if(s.r>uFloor) s.r=mix(s.r,uFloor,k*.55); s.a=mix(s.a,.5,k); } }
 if(uFin>0.){ float ed=.018*nz+.012*vn(p*24.); bool on=uMode==0||uFinKind==2||(p.x>uR.x-ed&&p.x<uR.z+ed&&p.y>uR.y-ed&&p.y<uR.w+ed); if(on){ if(uFinKind==1) s.g=max(s.g,mix(s.g,.9,uFin)); else { if(s.r>uTo) s.r=mix(s.r,uTo,uFin); if(uFinKind==2){ s.g*=1.-uFin; s.b*=1.-uFin; } } } }
 o=s; }`;
const LOOK = `uniform sampler2D uS,uF,uG,uV; uniform float uSplit,uSheen,uLod; uniform vec2 uPx;
vec4 foam(vec2 p,float soap,vec3 tint){ if(soap<.012) return vec4(tint,0.); vec4 a=texture(uF,p*1.5+vec2(0.,-uT*.004)),b=texture(uF,p*2.9+.37+vec2(0.,-uT*.007)); vec4 f=a.b>b.b*.8?a:b; float h=f.b; float cov=smoothstep(.02,.30,soap*1.15-(1.-h)*.42); vec2 n=f.rg*2.-1.; float r=length(n);
 float li=.80+.20*dot(n,normalize(vec2(-.5,-.85))); float rim=smoothstep(.72,1.,r); li=mix(li,1.,.35); vec3 c=tint*li*1.06; c=mix(c,tint*.80+vec3(.02,.05,.09),rim*.38); c+=smoothstep(.20,.06,length(n-vec2(-.36,-.42)))*.35; c+=(.5+.5*cos(6.28*(f.a+r*.8+vec3(0.,.33,.67)))-.5)*.07; return vec4(c,cov*(.80+.18*soap)); }
`;
const WIN = LIB + LOOK + `uniform vec4 uC; uniform vec2 uW; 
vec3 view(vec2 v,float l){ if(v.y>uW.x&&v.y<uW.y){ float d=(v.y-uW.x)/(uW.y-uW.x); v.x+=(sin(v.y*420.-uT*1.6+sin(v.x*30.)*2.)+sin(v.y*190.+uT*1.1+v.x*55.))*.0007*(1.+4.*d)*smoothstep(1.,.7,uW.y>.99?0.:d); }
 if(l<.6) return texture(uV,v,-.3).rgb; float r=exp2(l)*.0006; vec2 k=vec2(r,r*.45); return (textureLod(uV,v+k,l).rgb+textureLod(uV,v-k,l).rgb+textureLod(uV,v+vec2(-k.y,k.x)*1.5,l).rgb+textureLod(uV,v+vec2(k.y,-k.x)*1.5,l).rgb)*.25; }
void main(){ vec2 p=vec2(uv.x*uAsp,uv.y); vec4 s=texture(uS,uv); if(uv.x<uSplit) s=vec4(1.,0.,0.,0.); vec4 g=texture(uG,uv); vec4 f=texture(uF,p*2.);
 float den=clamp(.55+(g.r-.48)*1.5+g.g*.35,0.,1.); float cov=clamp(s.r*(.80+.22*den+g.b*.14-g.a*.10),0.,.985); cov*=smoothstep(0.,.12,s.r);
 vec2 off=(f.rg-.5)*.012*s.b+vec2(vn(p*vec2(30.,7.)-vec2(0.,uT*.5))-.5,0.)*.012*s.b; vec2 v=uC.xy+uv*uC.zw+off;
 float l=max(s.r*5.2,s.g*3.5); vec3 c=view(v,l); vec3 vb=textureLod(uV,v,7.).rgb; float lum=dot(vb,vec3(.3,.5,.2));
 vec3 gr=mix(vec3(.50,.43,.31),vec3(.27,.21,.14),clamp(den*1.05-.1,0.,1.)); gr=mix(gr,vec3(.17,.13,.09),g.b*.55); gr=mix(gr,vec3(.58,.53,.42),g.a*.45); gr*=.72+.62*lum; gr=mix(gr,gr*vb*1.7,.35);
 c=mix(c,gr,cov);
 // soap
 vec2 e=vec2(2.5*uPx.x,2.5*uPx.y); vec4 fo=foam(p,s.g,mix(vec3(.97,.985,1.),vec3(.86,.80,.70),s.r*.32)); fo.rgb*=.92+.12*lum; float sh=foam(p-vec2(.004,.006),texture(uS,uv-vec2(.004/uAsp,.006)).g*step(uSplit,uv.x),vec3(1)).a; c*=1.-.22*sh*(1.-fo.a); c=mix(c,fo.rgb,fo.a);
 // the glass itself
 float cl=(1.-s.r)*(1.-fo.a); float ref=smoothstep(.0,.02,sin((p.x*.9+p.y*.55)*3.1+.6)-.80)*.045; c+=ref*cl; float w=uv.x*.7+uv.y*.35; c+=exp(-pow((w-uSheen*1.6+.25)*9.,2.))*.42*step(.001,uSheen)*cl;
 float ed=min(min(p.x,uAsp-p.x),min(p.y,1.-p.y)); c*=.80+.20*smoothstep(0.,.05,ed+.012); c*=.92+.08*smoothstep(0.,.10,p.y);
 o=vec4(c,1.); }`;
const RUG = LIB + LOOK + `uniform vec4 uR; uniform vec3 uMurk; uniform float uTurn;
void main(){ vec2 p=vec2(uv.x*uAsp,uv.y); vec4 s=texture(uS,uv); vec2 q=(p-uR.xy)/(uR.zw-uR.xy); if(uv.x<uSplit) s=vec4(1.,0.,0.,.5);
 // floor
 float n=fbm(p*5.),m=vn(p*170.); vec3 fl=vec3(.60,.615,.62)*(.84+.22*n)+(m-.5)*.045; vec2 t=abs(fract((p-vec2(uAsp*.5,.5))*1.35+.5)-.5); float jt=smoothstep(.493,.497,max(t.x,t.y)); fl*=1.-.35*jt; fl*=1.-.10*smoothstep(.5,.8,vn(p*9.+3.));
 vec2 cd=abs(p-.5*(uR.xy+uR.zw)-vec2(.0,.010))-.5*(uR.zw-uR.xy); float sd=length(max(cd,0.)); vec3 c=fl*(1.-.45*exp(-sd*34.));
 vec2 rq=uTurn>.5?vec2(q.y,1.-q.x):q; vec2 gx=dFdx(rq),gy=dFdy(rq); vec4 g=texture(uG,uv); bool in_=q.x>-.02&&q.x<1.02&&q.y>-.02&&q.y<1.02;
 if(in_){ float fz=vn(p*210.)*.6+vn(p*430.)*.4; vec2 wb=(vec2(vn(p*160.),vn(p*160.+9.))-.5)*.0035; vec4 r=textureGrad(uV,rq+wb,gx,gy); if(rq.x<.002||rq.x>.998||rq.y<.001||rq.y>.999) r.a=0.; 
  float lay=s.a-.5; float wet=max(smoothstep(.02,.5,s.b),smoothstep(.1,.5,s.g)); vec3 k=r.rgb*(.80+.36*fz)*(1.+lay*.16+ (vn(vec2(dot(p,vec2(1.,.02))*150.,p.y*7.))-.5)*.10*abs(lay)*2.); k*=mix(1.,.80,wet);
  float th=fbm(p*11.)*.75+fz*.25; float d=s.r; float cov=smoothstep(th-.42,th+.30,d*1.36-.14)*smoothstep(0.,.10,d); cov=max(cov,d*.52); vec3 mud=mix(vec3(.33,.245,.165),vec3(.17,.12,.078),g.r*1.1)*(.70+.55*fz); mud=mix(mud,vec3(.11,.085,.055),g.b*.6); mud=mix(mud,vec3(.40,.33,.24),g.a*.35); mud=mix(mud*1.75+vec3(.05,.035,.02),mud,smoothstep(.62,.97,d)); mud*=mix(1.,.80,wet);
  k=mix(k,mud,min(cov,.975)); c=mix(c,k,smoothstep(.35,.65,r.a)); }
 // water running over everything
 float w=smoothstep(.03,.55,s.b); if(w>.002){ vec2 wp=p*vec2(30.,9.)-vec2(0.,uT*2.4); float a=vn(wp),b=vn(wp+vec2(.35,0.)),d=vn(wp+vec2(0.,.35)); vec2 nn=vec2(b-a,d-a)*3.; if(!in_) c=mix(c,c*.60,w*.8); c=mix(c,uMurk*(.72+.5*a),w*(in_?.36:.62)); c+=pow(clamp(dot(normalize(vec3(nn,1.)),normalize(vec3(-.45,-.6,.75))),0.,1.),42.)*.42*w; }
 vec4 fo=foam(p,s.g,mix(vec3(.98,.99,1.),uMurk*1.25+.12,.45*smoothstep(.0,.8,s.r))); float sh=foam(p-vec2(.004,.006),texture(uS,uv-vec2(.004/uAsp,.006)).g*step(uSplit,uv.x),vec3(1)).a; c*=1.-.28*sh*(1.-fo.a); c=mix(c,fo.rgb*.97,fo.a);
 float sw=uv.x*.7+uv.y*.35; if(in_) c+=exp(-pow((sw-uSheen*1.6+.25)*8.,2.))*.30*step(.001,uSheen);
 vec2 vg=uv-.5; c*=1.08-.55*dot(vg,vg); o=vec4(c,1.); }`;

export class Surface {
  constructor(cv) {
    const g = this.g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!g) throw new Error('no webgl2'); this.cv = cv; this.up();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); cv.addEventListener('webglcontextrestored', () => location.reload());
  }
  up() {
    const g = this.g; this.half = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); this.an = g.getExtension('EXT_texture_filter_anisotropic');
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.P = {}; for (const [k, f] of Object.entries({ foam: FOAM, grime: GRIME, sim: SIM, win: WIN, rug: RUG })) this.P[k] = this.prog(f, k);
    this.foamT = this.target(1024, 1024, false, true); this.run('foam', this.foamT, { uAsp: 1 }); g.bindTexture(g.TEXTURE_2D, this.foamT.t); g.generateMipmap(g.TEXTURE_2D);
  }
  prog(fs, name) {
    const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(name + ': ' + g.getShaderInfoLog(h)); g.attachShader(p, h); }
    g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(name + ': ' + g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const a = g.getActiveUniform(p, i), n = a.name.replace('[0]', ''); u[n] = { l: g.getUniformLocation(p, a.name), t: a.type }; } return { p, u };
  }
  target(w, h, half, rep) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); half ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); const q = rep ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, q); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, q); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, rep ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  run(name, to, un, rect) {
    const g = this.g, { p, u } = this.P[name]; g.useProgram(p); g.bindFramebuffer(g.FRAMEBUFFER, to ? to.f : null); if (to) g.viewport(0, 0, to.w, to.h); else g.viewport(...rect); let n = 0; un.uFlip = to ? 1 : -1;
    for (const k in u) { const v = un[k], { l, t } = u[k]; if (v === undefined) continue; if (t === g.SAMPLER_2D) { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, v); g.uniform1i(l, n++); } else if (t === g.FLOAT) g.uniform1f(l, v); else if (t === g.INT) g.uniform1i(l, v); else if (t === g.FLOAT_VEC2) g.uniform2fv(l, v); else if (t === g.FLOAT_VEC3) g.uniform3fv(l, v); else if (t === g.FLOAT_VEC4) g.uniform4fv(l, v); }
    g.drawArrays(g.TRIANGLES, 0, 3); g.activeTexture(g.TEXTURE0);
  }
  // start a new surface: asp = width / height, pic = the clean picture underneath
  begin(mode, asp, pic, seed) {
    const g = this.g; for (const t of [this.a, this.b, this.gr]) if (t) { g.deleteTexture(t.t); g.deleteFramebuffer(t.f); } if (this.pic) g.deleteTexture(this.pic);
    const L = 1100, w = Math.round(asp > 1 ? L : L * asp), h = Math.round(asp > 1 ? L / asp : L); this.mode = mode; this.asp = asp; this.a = this.target(w, h, this.half); this.b = this.target(w, h, this.half); this.gr = this.target(w, h, false); this.run('grime', this.gr, { uAsp: asp, uSeed: seed });
    g.bindFramebuffer(g.FRAMEBUFFER, this.a.f); g.clearColor(1, 0, 0, .5); g.clear(g.COLOR_BUFFER_BIT);
    const t = this.pic = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, pic); g.generateMipmap(g.TEXTURE_2D); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); if (this.an) g.texParameterf(g.TEXTURE_2D, this.an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  sim(un, stamps) { let first = true; do { const n = stamps.splice(0, 32), B = new Float32Array(128); n.forEach((s, i) => B.set(s, i * 4)); this.run('sim', this.b, { uFin: 0, uFinKind: 0, uTo: 0, ...un, uS: this.a.t, uF: this.foamT.t, uAsp: this.asp, uMode: this.mode, uB: B, uN: n.length, uDt: first ? un.uDt : 0 }); [this.a, this.b] = [this.b, this.a]; first = false; un.uFin = 0; } while (stamps.length); }
  draw(un, rect) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, null); this.run(this.mode ? 'rug' : 'win', null, { ...un, uS: this.a.t, uF: this.foamT.t, uG: this.gr.t, uV: this.pic, uAsp: this.asp, uPx: [1 / this.a.w, 1 / this.a.h] }, rect); }
}
