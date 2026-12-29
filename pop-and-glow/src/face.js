// The skin. Three passes: (1) the face's slopes, colours and shadows, only when the camera moves; (2) bumps: pimples, pores and the
// skin rising into the suction tool, every frame; (3) light it all, with makeup, dirt, foam and the peel-off mask on top.
const COMMON = `#version 300 es
precision highp float; precision highp int;
float g2(vec2 p, vec2 s){ p/=s; return exp(-dot(p,p)); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3)*.0625; }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p+17.17)); }
float cell(vec2 p){ vec2 i=floor(p),f=fract(p); float d=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=hash2(i+g)*.8+.1; d=min(d,length(g+o-f)); } return d; }
`;
// the outline, the lips and the open parts, needed by two of the passes
const SHAPE = `uniform vec4 P0,P1; uniform float SM;
float dist(vec2 p){ float u=p.x/(.70*P0.x); if(p.y<-.1) return length(vec2(u,(p.y+.1)/.97)); float t=(p.y+.1)/1.03; return pow(pow(abs(u)/(1.-P0.y*.72*t*t),2.35)+pow(t,2.35),1./2.35); }
vec3 lipE(float t){ float k=max(0.,1.-t*t),m=.497-(.012+.035*SM)*t*t; float b=1.-.26*exp(-pow(t/.13,2.))+.1*exp(-pow((abs(t)-.26)/.16,2.)); return vec3(m-.056*P1.x*pow(k,.8)*b,m,m+.074*P1.x*pow(k,.62)); }
float MW(){ return .205*(1.+.12*SM); }
// where foam and the mask can sit: not on eyes, brows, lips, nostrils or hair
float allow(vec2 f){ vec2 a=vec2(abs(f.x),f.y); float r=1.-smoothstep(.93,.965,dist(f)); r*=smoothstep(-.725,-.70,f.y-.5*f.x*f.x); r*=smoothstep(.95,1.08,length((a-vec2(.30,-.13))/vec2(.185,.118)));
  float u=clamp((a.x-.13)/.36,0.,1.), by=-.315-.075*sin(u*2.35)+.02*u; vec2 b=abs(vec2(a.x-.31,f.y-by))-vec2(.172,.017); r*=smoothstep(.028,.040,length(max(b,0.)));
  float t=a.x/(MW()+.030); if(t<1.){ vec3 q=lipE(t); float w=.030*sqrt(1.-t*t); r*=1.-smoothstep(q.x-w-.005,q.x-w+.005,f.y)*(1.-smoothstep(q.z+w-.005,q.z+w+.005,f.y)); }
  return r*smoothstep(.9,1.3,length((a-vec2(.052*P0.z,.296+P0.w))/vec2(.034*P0.z,.020))); }
`;
const VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`;
const BASE = COMMON + SHAPE + `
uniform vec4 C; uniform vec2 V; uniform float RH; uniform vec3 SK,LP; uniform float FR,TR;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
const vec3 L=vec3(-.40,-.56,.72);
float face(vec2 p){
  float d=dist(p), ax=abs(p.x), n=P0.z, nl=P0.w; vec2 a=vec2(sqrt(p.x*p.x+.0016),p.y);
  float h=.60*sqrt(max(1e-4,1.-pow(min(d,1.),2.5)));
  h+=.028*g2(a-vec2(.25,-.30),vec2(.24,.07));                         // brow bone
  h-=.075*g2(a-vec2(.27,-.14),vec2(.17,.115)); h-=.03*g2(a-vec2(.115,-.12),vec2(.06,.09));
  h+=.066*pow(max(0.,1.-dot((a-vec2(.30,-.13))/vec2(.165,.118),(a-vec2(.30,-.13))/vec2(.165,.118))),.75);  // eye under the lid
  h-=.007*exp(-pow((p.y+.232-.10*pow((ax-.30)/.17,2.))/.010,2.))*smoothstep(.2,.1,abs(ax-.30));           // lid crease
  h+=.045*g2(a-vec2(.40,.19),vec2(.19,.17));                          // cheek
  float ny=smoothstep(-.34,.20,p.y), cut=1.-smoothstep(.225+nl,.315+nl,p.y+.25*ax*ax/n);
  h+=(.034+.140*ny*ny)*exp(-pow(ax/((.062+.026*ny)*n),2.))*cut*smoothstep(-.42,-.16,p.y);                 // nose bridge
  h+=.095*g2(p-vec2(0,.200+nl),vec2(.080*n,.072));                    // tip
  h+=.088*g2(a-vec2(.100*n,.232+nl),vec2(.042*n,.044));               // sides of the nose
  h-=.018*g2(a-vec2(.142*n,.215+nl),vec2(.016,.045)); h-=.045*g2(a-vec2(.052*n,.297+nl),vec2(.026*n,.013)); // nostrils
  h-=.012*exp(-pow((ax-.155-.32*(p.y-.25))/.030,2.))*smoothstep(.22,.3,p.y)*smoothstep(.52,.36,p.y);      // smile line
  h+=.030*g2(p-vec2(0,.46),vec2(.20,.13)); h-=.010*g2(p-vec2(0,.385),vec2(.016,.040))-.006*g2(a-vec2(.026,.39),vec2(.012,.04));
  float t=ax/MW(); if(t<1.){ vec3 e=lipE(t); float u=(p.y-e.x)/max(.004,e.y-e.x), v=(p.y-e.y)/max(.004,e.z-e.y), k=1.-t*t;
    if(u>0.&&u<1.) h+=.022*P1.x*k*sin(3.1416*pow(u,.8)); if(v>0.&&v<1.) h+=.032*P1.x*k*pow(sin(3.1416*pow(v,.85)),.8);
    h-=.012*exp(-pow((p.y-e.y)/.006,2.))*sqrt(k); }
  h-=.020*g2(p-vec2(0,.625),vec2(.12,.030)); h+=.045*g2(p-vec2(0,.77),vec2(.13,.10));
  return h; }
float ear(vec2 p,out float d){ float e=P1.y; vec2 q=vec2(abs(p.x)-.735*P0.x-.05*(e-1.),p.y+.03+.10*(e-1.)); if(e>1.3) q.y+=q.x*.75; d=length(q/vec2(.095*e,.185)); float r=1.-smoothstep(.0,1.,abs(d-.72)/.26); return -.02+.05*sqrt(max(0.,1.-d*d))+.03*r; }
float neck(vec2 p,out float d){ float w=.34+.10*smoothstep(1.0,.72,p.y)*0.+.75*smoothstep(1.02,1.42,p.y)*smoothstep(1.02,1.42,p.y); d=abs(p.x)/w; if(p.y<.5) d=2.; float h=-.30+.26*sqrt(max(1e-4,1.-min(d,1.)*min(d,1.))); h+=.012*exp(-pow((abs(p.x)-.10-.10*(1.3-p.y))/.03,2.))*smoothstep(.95,1.15,p.y); return h; }
float pores(vec2 p){ float a=smoothstep(.25,.95,exp(-dot(p-vec2(0,.12),p-vec2(0,.12))*7.)+.35); float c=cell(p*74.); float d=cell(p*158.+9.); return -(1.-smoothstep(.0,.34,c))*.00115*a-(1.-smoothstep(0.,.5,d))*.00038; }
void main(){
  vec2 f=(vec2(gl_FragCoord.x,RH-gl_FragCoord.y)-V)/C.z+C.xy; float px=1./C.z, e=max(px,.0011);
  float df=dist(f), de,dn; float aF=1.-smoothstep(1.-2.4*px,1.,df); ear(f,de); neck(f,dn); float aE=1.-smoothstep(1.-9.*px,1.,de), aN=1.-smoothstep(1.-4.*px,1.,dn);
  vec2 G=vec2(0); float H=-.3, sh=1., ao=1., x1; vec3 alb=SK; float gloss=.35, lm=0., al=0.;
  if(aN>0.){ float h=neck(f,x1); G=vec2(neck(f+vec2(e,0),x1)-h,0.)/e; H=h; float u=f.y-.93+.42*f.x*f.x; sh=mix(.28,1.,smoothstep(-.02,.42,u+.10*f.x)); ao=mix(.5,1.,smoothstep(-.05,.35,u)); }
  if(aE>0.){ float h=ear(f,x1); vec2 g=vec2(ear(f+vec2(e,0),x1)-h,ear(f+vec2(0,e),x1)-h)/e; G=mix(G,g,aE); H=mix(H,h,aE); alb=mix(alb,SK*vec3(1.02,.88,.86),aE); sh=mix(sh,1.,aE); ao=mix(ao,mix(.62,1.,smoothstep(.2,.8,de)),aE); }
  if(aF>0.){
    float h=face(f); vec2 g=vec2(face(f+vec2(e,0))-h,face(f+vec2(0,e))-h)/e;
    float fade=smoothstep(130.,420.,C.z); if(fade>0.){ float q=pores(f),ee=max(px*.8,.0007); g+=fade*vec2(pores(f+vec2(ee,0))-q,pores(f+vec2(0,ee))-q)/ee; }
    float s=1., t=.012+.01*hash(gl_FragCoord.xy); for(int i=0;i<13;i++){ vec2 q=f+L.xy/L.z*t; if(dist(q)>.995) break; float k=(h+t+.004-face(q)); s=min(s,smoothstep(-.035,.02,k)+.0); t*=1.36; }
    vec2 a=vec2(abs(f.x),f.y); float o=1.-.45*g2(a-vec2(.13,-.13),vec2(.05,.07))-.40*g2(a-vec2(.155*P0.z,.245+P0.w),vec2(.022,.05))-.35*g2(f-vec2(0,.335+P0.w),vec2(.11*P0.z,.025))-.25*g2(f-vec2(0,.63),vec2(.13,.03));
    vec3 c=SK; float n=fbm(f*7.+3.); c*=.955+.10*n; vec3 rd=mix(vec3(1.05,.80,.79),vec3(1.05,.88,.84),TR);
    c=mix(c,SK*rd,.75*g2(f-vec2(0,.19),vec2(.13*P0.z,.10))+.60*g2(a-vec2(.38,.17),vec2(.17,.12))+.25*g2(f-vec2(0,.76),vec2(.14,.09))); c*=1.-.10*g2(a-vec2(.27,-.03),vec2(.12,.035));
    c*=mix(vec3(1),vec3(.96,.88,.88),.6*g2(a-vec2(.30,-.15),vec2(.15,.09)));
    if(FR>0.){ vec2 q=f*30.; vec2 i=floor(q); float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 j=i+vec2(x,y); vec2 r=hash2(j); m=max(m,step(.52,hash(j+5.))*(1.-smoothstep(.10,.26*(.4+r.x),length(j+r-q)))); } c=mix(c,c*vec3(.80,.62,.50),.34*m*smoothstep(.12,.5,g2(a-vec2(.24,.10),vec2(.30,.16)))); }
    gloss=.40+.35*g2(f-vec2(0,.1),vec2(.13,.28))+.2*g2(f-vec2(0,-.5),vec2(.35,.2));
    float tt=a.x/MW(); if(tt<1.){ vec3 q=lipE(tt); float w=.006+px; lm=smoothstep(q.x-w,q.x+w,f.y)*(1.-smoothstep(q.z-w,q.z+w,f.y)); float ln=vn(vec2(f.x*95.+3.*sin(f.y*30.),f.y*9.)); vec3 lc=LP*(.88+.22*ln); lc=mix(lc,LP*.30,exp(-pow((f.y-q.y)/.0055,2.))*sqrt(1.-tt*tt*.8)); c=mix(c,lc,lm*.92); gloss=mix(gloss,.75,lm); g.x+=lm*(ln-.5)*.12*fade; }
    float no=smoothstep(1.,.35,length((a-vec2(.052*P0.z,.296+P0.w))/vec2(.030*P0.z,.0155))); c=mix(c,SK*vec3(.20,.09,.08),no*.93); gloss*=1.-no; o*=1.-.5*no;
    float al0=allow(f);
    alb=mix(alb,c,aF); G=mix(G,g,aF); H=mix(H,h,aF); sh=mix(sh,s,aF); ao=mix(ao,o,aF); al=al0*aF; lm*=aF; }
  float A=max(aF,max(aE,aN)); o0=vec4(clamp(G,-6.,6.),H,A); o1=vec4(alb,gloss); o2=vec4(sh,ao,lm,al); }`;
const BV = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec4 C; uniform vec2 V,R; out vec2 q; flat out vec4 vb; flat out float h;
void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec2 p=((a.xy+q*a.z-C.xy)*C.z+V)/R; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1); vb=b; h=a.w; }`;
// b: redness, hole, wet, steepness
const BF = `#version 300 es
precision highp float; in vec2 q; flat in vec4 vb; flat in float h; out vec4 o;
void main(){ float r=dot(q,q); if(r>1.) discard; float k=1.-r; float dome=mix(k*k,smoothstep(0.,.75,k),vb.w); o=vec4(h*dome,vb.x*k*k*(3.-2.*k),vb.y*smoothstep(0.,.7,k),vb.z*smoothstep(0.,.3,k)); }`;
const SHADE = COMMON + SHAPE + `
uniform sampler2D g0,g1,g2t,bm,ft,mk,fo,pk,gr; uniform vec4 C; uniform vec2 V; uniform float RH,T,GLOW,DRY; uniform vec4 PE; uniform vec4 PC; uniform float PS; uniform vec3 SK; out vec4 o;
const vec3 L=normalize(vec3(-.40,-.56,.72)), L2=normalize(vec3(.75,-.1,.45)), Hv=normalize(normalize(vec3(-.40,-.56,.72))+vec3(0,0,1));
vec3 lin(vec3 c){ return c*c; }
vec3 lit(vec3 c,vec3 n,float gl,float rough,float sh,float ao,float sss){
  float d=dot(n,L); vec3 w=vec3(.42,.24,.18)*sss; vec3 k=clamp((d+w)/(1.+w),0.,1.); k*=mix(vec3(.42,.27,.25)*sss+(1.-sss)*.3,vec3(1),sh);
  vec3 r=c*(k*vec3(1.02,.985,.94)*.96+max(0.,dot(n,L2))*vec3(.16,.17,.22)+(.5-.5*n.y)*vec3(.20,.205,.22)*ao+vec3(.10,.085,.085)*ao);
  float s=max(0.,dot(n,Hv)); r+=gl*sh*(pow(s,mix(110.,16.,rough))*.34+pow(s,mix(420.,60.,rough))*.38); float fr=pow(1.-clamp(n.z,0.,1.),3.); r+=fr*(c*1.1+.02)*ao*sh*gl; return r; }
float pack(vec2 f){ return texture(pk,(f+1.)*.5).a; }
float foam(vec2 f){ return texture(fo,(f+1.)*.5).a; }
float bub(vec2 f){ float a=cell(f*34.+vec2(0,T*.05)),b=cell(f*71.),c=cell(f*140.); return sqrt(max(0.,1.-a*1.35))*.0085+sqrt(max(0.,1.-b*1.4))*.0045+sqrt(max(0.,1.-c*1.5))*.002; }
vec3 packCol(vec2 f){ vec3 c=PC.rgb; if(PS>1.5) c=mix(c,.55+.45*cos(6.283*(vec3(0,.33,.67)+f.x*.9+f.y*.7+vn(f*3.)*.5)),.75); if(PS>.5){ float g=hash(floor(f*170.)); c+=step(.93,g)*vec3(.5)*(.6+.4*sin(T*3.+g*300.)); } return c; }
void main(){
  ivec2 I=ivec2(gl_FragCoord.xy); vec2 f=(vec2(gl_FragCoord.x,RH-gl_FragCoord.y)-V)/C.z+C.xy; vec4 a=texelFetch(g0,I,0),c1=texelFetch(g1,I,0),s1=texelFetch(g2t,I,0); vec2 uv=(f+1.)*.5; vec3 col=vec3(0); float A=a.a; bool in1=all(lessThan(abs(f),vec2(1.)));
  float s=PE.w>0.?PE.z:-9.; float along=dot(f,PE.xy);
  if(A>0.){
    vec4 b=texelFetch(bm,I,0); vec2 bg=vec2(texelFetch(bm,I+ivec2(1,0),0).r-texelFetch(bm,I-ivec2(1,0),0).r,texelFetch(bm,I-ivec2(0,1),0).r-texelFetch(bm,I+ivec2(0,1),0).r)*C.z*.5;
    vec3 n=normalize(vec3(-(a.xy+bg),1.)); vec3 alb=c1.rgb; float gl=c1.a; vec3 rosy=alb*vec3(1.08,.70,.68); rosy=mix(rosy,vec3(.90,.46,.44),.20); alb=mix(alb,rosy,clamp(b.g,0.,1.)); alb*=1.-.8*clamp(b.b,0.,1.); gl*=1.-.8*clamp(b.b,0.,1.); gl+=b.a*.8; gl+=GLOW*.28; alb*=1.+GLOW*.035;
    if(in1){ vec4 d=texture(gr,uv); float dn=.6+.6*fbm(f*26.); alb=mix(alb,d.rgb/max(d.a,.01)*(.75+.5*vn(f*60.)),clamp(d.a*dn*1.25,0.,.82)); gl*=1.-.7*d.a; vec4 m=texture(mk,uv); float gm=.90+.2*vn(f*220.); alb=mix(alb,m.rgb/max(m.a,.01)*mix(gm,1.,s1.b),m.a*.92); gl+=m.a*s1.b*1.1; }
    col=lit(lin(alb),n,gl,.45,s1.r,s1.g,1.);
    if(in1&&s1.a>0.){
      float fm=foam(f)*s1.a; if(fm>.02){ float e=.0016,h=bub(f); vec2 g=vec2(bub(f+vec2(e,0))-h,bub(f+vec2(0,e))-h)/e; vec2 q=vec2(foam(f+vec2(.006,0))-foam(f-vec2(.006,0)),foam(f+vec2(0,.006))-foam(f-vec2(0,.006)))*2.2; vec3 fn=normalize(vec3(-(a.xy*.8+g*.55+q),1.)); float k=smoothstep(.10,.5,fm+(h-.007)*22.*(1.-fm)); vec3 fc=lit(vec3(.93,.96,1.),fn,.55,.25,mix(1.,s1.r,.6),mix(.75,1.,h*70.),.35); col=mix(col,fc,k*.97); }
      float pa=pack(f)*s1.a; if(pa>.02&&along>s){ float k=smoothstep(.30,.42,pa); float e=.007; vec2 q=vec2(pack(f+vec2(e,0))-pack(f-vec2(e,0)),pack(f+vec2(0,e))-pack(f-vec2(0,e)))*1.5; float st=vn(vec2(f.x*46.+f.y*9.,f.y*13.)); vec2 r=vec2(vn(f*vec2(46,13)+.4)-st,0)*.35*(1.-DRY*.6); if(DRY>.0){ float ww=vn(f*vec2(60,60)); r+=DRY*.10*vec2(vn(f*60.+vec2(.4,0))-ww,vn(f*60.+vec2(0,.4))-ww); }
        vec3 pn=normalize(vec3(-(a.xy+q+r+bg*.4),1.)); vec3 pc=lit(lin(packCol(f)),pn,mix(1.7,.75,DRY),mix(.12,.38,DRY),mix(1.,s1.r,.75),s1.g,.25); if(s>-8.) pc*=1.-.45*exp(-(along-s)*22.); col=mix(col*(1.-.3*smoothstep(.05,.3,pa)),pc,k); }
    }
  }
  if(s>-8.){ // the part already peeled, folded back over
    float k=along-s; vec2 p=f-2.*k*PE.xy; float w=.0; if(k>0.&&all(lessThan(abs(p),vec2(1.)))){ float pa=smoothstep(.30,.42,pack(p))*allow(p); vec2 ap=vec2(abs(p.x),p.y); float sd=pack(f-2.*max(0.,k-.03)*PE.xy);
      col*=1.-.30*smoothstep(.2,.6,sd)*(1.-pa); float bend=exp(-k*9.); vec2 g=PE.xy*(bend*2.4)+vec2(fbm(p*7.),fbm(p*7.+5.))*.7-.33+vec2(vn(p*60.),vn(p*60.+9.))*.10; vec3 pn=normalize(vec3(-g,1.)); vec3 bc=mix(packCol(p),vec3(1),.20); vec2 q=p*62.; vec2 i=floor(q); vec2 r=hash2(i); float nz=g2(p-vec2(0,.16),vec2(.15,.17))+.35*g2(ap-vec2(.36,.2),vec2(.2,.15))+.3*g2(p-vec2(0,.76),vec2(.16,.1)); float dt=step(1.-.8*nz,hash(i+3.))*(1.-smoothstep(.16,.34,length(fract(q)-.5-(r-.5)*.4)));
      vec3 pc=lit(lin(bc),pn,.55,.45,1.,1.,.4); pc=mix(pc,mix(vec3(.75,.62,.36),vec3(.25,.17,.10),step(.6,r.y)),dt*.9); col=mix(col,pc,pa); A=max(A,pa); } }
  col=sqrt(max(col,0.)); col=mix(col,col*col*(3.-2.*col),.16); vec4 ff=texture(ft,gl_FragCoord.xy/vec2(textureSize(g0,0))); o=vec4(col*A,A); o=ff+o*(1.-ff.a); }`;
export class Face {
  constructor(cv) {
    this.cv = cv; const g = this.g = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!g || !(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))) throw new Error('nogl');
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const pr = (v, f) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, v)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const a = g.getActiveUniform(p, i); u[a.name] = g.getUniformLocation(p, a.name); } return { p, u }; };
    this.pb = pr(VS, BASE); this.pi = pr(BV, BF); this.ps = pr(VS, SHADE); this.va = g.createVertexArray(); this.vi = g.createVertexArray(); g.bindVertexArray(this.vi); this.ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.ib); this.max = 700; this.inst = new Float32Array(this.max * 8); g.bufferData(g.ARRAY_BUFFER, this.inst.byteLength, g.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); g.vertexAttribDivisor(i, 1); }
    this.layers = {}; this.pe = [0, 0, 0, 0]; this.pack = { c: [.1, .1, .12], s: 0 }; this.dry = 0; this.glow = 0; this.smile = 0; this.stale = true;
  }
  tex(f, w, h, i, t) { const g = this.g, x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.texImage2D(g.TEXTURE_2D, 0, i, w, h, 0, f, t, null); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return x; }
  size(w, h) {
    const g = this.g; if (this.w === w && this.h === h) return; this.w = this.cv.width = w; this.h = this.cv.height = h; for (const t of this.gb || []) g.deleteTexture(t); if (this.fa) { g.deleteFramebuffer(this.fa); g.deleteFramebuffer(this.fb); }
    this.gb = [this.tex(g.RGBA, w, h, g.RGBA16F, g.HALF_FLOAT), this.tex(g.RGBA, w, h, g.RGBA8, g.UNSIGNED_BYTE), this.tex(g.RGBA, w, h, g.RGBA8, g.UNSIGNED_BYTE), this.tex(g.RGBA, w, h, g.RGBA16F, g.HALF_FLOAT)];
    this.fa = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fa); for (let i = 0; i < 3; i++) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, this.gb[i], 0); g.drawBuffers([0, 1, 2].map((i) => g.COLOR_ATTACHMENT0 + i));
    this.fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.gb[3], 0); this.stale = true;
  }
  client(c) { this.c = c; this.stale = true; }
  // name: ft (screen sized), mk, fo, pk, gr
  up(name, cv) { const g = this.g; let t = this.layers[name]; if (!t) { t = this.layers[name] = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); } g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, name === 'ft'); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv); }
  // only a part of the flat drawing changed (a blink)
  patch(cv, x, y) { const g = this.g; g.bindTexture(g.TEXTURE_2D, this.layers.ft); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.texSubImage2D(g.TEXTURE_2D, 0, x, this.h - y - cv.height, g.RGBA, g.UNSIGNED_BYTE, cv); }
  // cam: x, y, s (device pixels a unit), cx, cy (device pixels). bumps: [x, y, radius, height, red, hole, wet, steep, ...]
  draw(cam, bumps, n, t) {
    const g = this.g, c = this.c, k = [cam.x, cam.y, cam.s, cam.cx, cam.cy, this.smile].join(); g.viewport(0, 0, this.w, this.h); g.disable(g.BLEND);
    const cu = (u) => { g.uniform4f(u.C, cam.x, cam.y, cam.s, 0); g.uniform2f(u.V, cam.cx, cam.cy); if (u.RH) g.uniform1f(u.RH, this.h); };
    const sh = (u) => { g.uniform4f(u.P0, c.wide, c.jaw, c.nose, c.noseL); g.uniform4f(u.P1, c.lips, c.ear, 0, 0); g.uniform1f(u.SM, this.smile); };
    if (this.stale || k !== this.key) { this.stale = false; this.key = k; const { p, u } = this.pb; g.bindFramebuffer(g.FRAMEBUFFER, this.fa); g.useProgram(p); g.bindVertexArray(this.va); cu(u); sh(u); g.uniform3fv(u.SK, c.skin); g.uniform3fv(u.LP, c.lip); g.uniform1f(u.FR, c.freckles); g.uniform1f(u.TR, c.uni ? 1 : 0); g.drawArrays(g.TRIANGLES, 0, 3); }
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); n = Math.min(n, this.max); if (n) { const { p, u } = this.pi; g.useProgram(p); g.bindVertexArray(this.vi); g.bindBuffer(g.ARRAY_BUFFER, this.ib); g.bufferSubData(g.ARRAY_BUFFER, 0, bumps, 0, n * 8); cu(u); g.uniform2f(u.R, this.w, this.h); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); g.disable(g.BLEND); }
    g.bindFramebuffer(g.FRAMEBUFFER, null); const { p, u } = this.ps; g.useProgram(p); g.bindVertexArray(this.va); cu(u); sh(u); [['g0', this.gb[0]], ['g1', this.gb[1]], ['g2t', this.gb[2]], ['bm', this.gb[3]], ['ft', this.layers.ft], ['mk', this.layers.mk], ['fo', this.layers.fo], ['pk', this.layers.pk], ['gr', this.layers.gr]].forEach(([m, x], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(u[m], i); }); g.activeTexture(g.TEXTURE0);
    g.uniform1f(u.T, t); g.uniform1f(u.GLOW, this.glow); g.uniform1f(u.DRY, this.dry); g.uniform4fv(u.PE, this.pe); g.uniform4f(u.PC, ...this.pack.c, 1); g.uniform1f(u.PS, this.pack.s); g.drawArrays(g.TRIANGLES, 0, 3);
  }
}
