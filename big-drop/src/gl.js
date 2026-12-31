// Three passes: the sky and land, then every drop as a soft blob, then the blobs become water that bends the sky behind it.
const VS = `#version 300 es
in vec2 q; out vec2 uv; void main(){ uv=q*.5+.5; gl_Position=vec4(q,0.,1.); }`;
const SKY = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform vec2 S; uniform float alt,t,scroll,flash,bolt,zoom,gy; uniform sampler2D props; uniform float propsOn;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*ns(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
float ridge(float x,float seed){ float a=.5,s=0.; x+=seed; for(int i=0;i<5;i++){ s+=a*(1.-abs(2.*ns(vec2(x,seed))-1.)); x=x*2.1+3.7; a*=.48; } return s; }
void main(){
  vec2 p=uv*S; // short side is 1
  float hy=.46*S.y, y=p.y-hy;
  // sky: gold and rose above the clouds, slate inside, soft silver-blue below
  float high=smoothstep(.8,.97,alt), inside=smoothstep(.97,.8,alt)*smoothstep(.34,.52,alt), low=smoothstep(.5,.3,alt);
  float v=uv.y;
  vec3 cHigh=mix(mix(vec3(1.,.78,.56),vec3(.93,.55,.55),smoothstep(.1,.45,v)),vec3(.24,.32,.62),smoothstep(.35,1.05,v));
  vec3 cIn=mix(vec3(.13,.17,.27),vec3(.29,.36,.49),smoothstep(0.,1.,v)*.6+.4*smoothstep(.75,.45,alt));
  vec3 cLow=mix(vec3(.80,.86,.87),vec3(.33,.45,.58),smoothstep(-.02,.62,y/S.y));
  vec3 c=cHigh*high+cIn*max(0.,1.-high-low)+cLow*low;
  if(high>.01){ vec2 sp=vec2(S.x*.74,S.y*.66); float d=length(p-sp); c+=high*(vec3(1.,.8,.5)*smoothstep(.075,.06,d)*.7+vec3(1.,.62,.35)*.28*exp(-d*3.2)); }
  // the land, once we are under the clouds
  float land=smoothstep(.46,.34,alt);
  if(land>.001){
    float cam=.02+alt*3.1; vec3 g=c;
    // nearest first, so ground that is hidden behind trees is never worked out
    float m2=.09*ridge(p.x*1.7,11.)-cam/3.6-.02;
    float tx=p.x*34.,ti=floor(tx),tr=h1(vec2(ti,5.)),tf=abs(fract(tx)-.5)*2.; float hill=.035*sin(p.x*2.3+1.)+.018*sin(p.x*5.1); float m3=hill-cam/1.25-.055, tree=m3+(.018+.04*tr)*(1.-tf)*(.85+.15*sin((y)*420.));
    if(y<max(m3,tree)) g=mix(vec3(.10,.22,.15),vec3(.22,.38,.18),clamp((m3-y)*7.+.35*fbm(p*30.),0.,1.));
    else if(y<m2) g=mix(vec3(.24,.38,.30),vec3(.38,.52,.36),fbm(p*vec2(9.,20.)))*mix(1.,.8,smoothstep(m2-.12,m2,y)), g=mix(g,vec3(.62,.72,.74),.32);
    else {
    // sun breaking through far away
    g+=vec3(.5,.42,.25)*exp(-pow((y-.03)*7.,2.))*.35*(.6+.4*sin(p.x*3.+1.));
    // big snowy mountains behind everything
    float mr=ridge(p.x*1.5,3.); float m1=-.05+.42*pow(mr,1.7)-cam/9.;
    if(y<m1){ float hgt=(y+cam/9.); float sn=smoothstep(.07,.12,hgt+.09*(fbm(p*vec2(26.,12.))-.5)); float side=smoothstep(-.05,.05,ridge(p.x*1.5+.02+hgt*.12,3.)-ridge(p.x*1.5-.02+hgt*.12,3.)+.16*(fbm(p*vec2(30.,14.))-.5)); g=mix(mix(vec3(.30,.40,.50),vec3(.38,.49,.58),side),mix(vec3(.66,.75,.85),vec3(.95,.97,1.),side),sn); g=mix(g,vec3(.70,.78,.82),smoothstep(.13,.0,hgt)*.92); }
    // the valley floor: fields that get bigger as we come down
    if(y<0.){ float z=cam/(-y+.0015); vec2 w=vec2((p.x-S.x*.5)*z,z)*vec2(2.2,1.6); w.x+=.5*sin(w.y*.7); vec2 id=floor(w); float r=h1(id+7.), r2=h1(id+31.); vec3 f=mix(vec3(.27,.45,.22),vec3(.56,.62,.28),r); f=mix(f,vec3(.67,.58,.34),step(.82,r2)); vec2 e=abs(fract(w)-.5); float near=clamp(1.6/z,0.,1.); f*=1.-.35*smoothstep(.44,.49,max(e.x,e.y))*near; f*=.86+.28*fbm(w*6.); 
      float river=abs(w.x+1.6*sin(w.y*.55)-.6); f=mix(f,vec3(.62,.75,.82),smoothstep(.17,.1,river)); 
      float haze=1.-exp(-z*.16); vec3 gg=mix(f*.92,vec3(.68,.77,.80),clamp(haze,0.,.96)); g=mix(g,gg,smoothstep(0.,-.02,y)); }
    }
    c=mix(c,g,land);
  }
  // clouds, three depths, rushing upward past us
  float dens=high*.52+max(0.,1.-high-low)*1.+low*(.42*smoothstep(.1,.42,y/S.y)+.12*smoothstep(.0,.3,alt));
  vec3 lit=mix(mix(vec3(.40,.47,.60),vec3(.62,.69,.78),low),vec3(1.,.86,.76),high), shd=mix(mix(vec3(.12,.16,.26),vec3(.42,.50,.59),low),vec3(.62,.42,.55),high);
  if(dens>.03) for(int i=0;i<3;i++){ float f=float(i), k=1.1+f*1.0; vec2 w=vec2(p.x*k*.8+f*7.3+t*.012,(p.y-scroll*(.42+.42*f))*k*1.05); float n=fbm(w+.5*fbm(w*1.7+f)), l=fbm(w+vec2(.06,.16)); float pf=1.-abs(2.*ns(w*3.1)-1.); n+=.07*(pf-.5); float a=smoothstep(.60-dens*.14,.74-dens*.1,n+.05*dens); if(high>.01) a*=mix(1.,smoothstep(.85,.1,v),high); vec3 cc=mix(shd,lit,clamp((n-l)*4.6+.5,0.,1.)); cc+=flash*vec3(.55,.62,.85)*(.3+n); c=mix(c,cc,a*(.62-.12*f)*clamp(dens*1.6,0.,1.)); }
  // lightning
  if(bolt>0.&&flash>.02){ float bx=bolt*S.x+.16*(fbm(vec2(p.y*3.,bolt*91.))-.5)*2.+.05*(ns(vec2(p.y*22.,bolt*37.))-.5), d=abs(p.x-bx)*step(.25*S.y,p.y); if(p.y>.25*S.y) c+=flash*(vec3(.9,.95,1.)*smoothstep(.006,.001,d)+vec3(.35,.45,.9)*.4*exp(-d*26.)); }
  c+=flash*vec3(.10,.12,.2);
  // thin far-off rain streaks
  for(int i=0;i<2;i++){ float k=46.+f1(i)*38.; float col=floor(p.x*k),r=h1(vec2(col,3.+f1(i))); float yy=fract(p.y*(.7+r*.5)-scroll*(1.6+r*1.2)+r*9.); float w=smoothstep(.32,.0,abs(fract(p.x*k)-.5)); c+=vec3(.75,.85,1.)*w*smoothstep(.0,.12,yy)*smoothstep(.2,.12,yy)*(.1-.035*f1(i))*smoothstep(.99,.85,alt)*step(.35,r); }
  if(propsOn>.5){ vec4 q=texture(props,vec2(uv.x,1.-uv.y)); c=c*(1.-q.a)+q.rgb; }
  o=vec4(c,1.);
}`.replace(/f1\(i\)/g, 'float(i)');
const BV = `#version 300 es
in vec2 q; in vec4 a; in vec2 b; uniform vec2 S; out vec2 p; flat out float k,rot; void main(){ p=q; k=b.y; rot=b.x; float c=cos(b.x),s=sin(b.x); vec2 l=q*a.zw*1.42; vec2 w=a.xy+vec2(c*l.x-s*l.y,s*l.x+c*l.y); gl_Position=vec4(w/S*2.-1.,0.,1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 p; flat in float k,rot; out vec4 o; void main(){ float d=dot(p,p); if(d>1.) discard; float w=(1.-d)*(1.-d); vec2 n=p*1.42; float c=cos(rot),s=sin(rot); n=vec2(c*n.x-s*n.y,s*n.x+c*n.y); n=clamp(n,-1.,1.); w*=.5; o=vec4((n*.5+.5)*w,k*w,w); }`;
const WF = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D sky,blob; uniform vec2 S; uniform float flash,alt,foam,floorY;
void main(){ vec4 f=texture(blob,uv); vec3 c=texture(sky,uv).rgb; float th=.125, w=f.a; float e=max(fwidth(w),.0015); float a=smoothstep(th-e,th+e,w); if(f.b/max(w,.0001)>.15) a*=smoothstep(floorY-.004,floorY+.002,uv.y*S.y); // landed water sits on the ground, not in it
 
  if(a>.001){ vec2 n=f.rg/max(w,.0001)*2.-1.; float me=clamp(f.b/max(w,.0001),0.,1.), r=clamp(length(n),0.,1.); float z=sqrt(max(0.,1.-r*r));
    // a drop shows the world behind it upside down
    vec2 off=-n*(.1+.16*r)/S; vec3 g=texture(sky,clamp(uv+off,.002,.998)).rgb; g=mix(g,texture(sky,clamp(uv+off*1.12,.002,.998)).rgb,vec3(1.,.0,.0)); 
    g=mix(g,g*vec3(.86,.98,1.06)+.03,.8); g=mix(g,g*vec3(.55,.98,1.12)+vec3(.0,.09,.13),me*.62);
    g*=1.-.5*pow(r,5.); g+=vec3(.8,.92,1.)*.42*smoothstep(.25,1.,-n.y)*smoothstep(1.,.72,r)*r;
    vec3 N=normalize(vec3(n,z+.12)); float sp=pow(max(0.,dot(N,normalize(vec3(-.45,.62,.65)))),46.); g+=sp*1.05; g+=.35*pow(max(0.,dot(N,normalize(vec3(.5,-.5,.5)))),20.);
    g=mix(g,vec3(.80,.92,.97)*(.62+.38*n.y*.5+.25*z),foam*.5); g+=flash*.35*r; c=mix(c,g,a); }
  else c*=1.-.12*smoothstep(.0,th,w);
  vec2 q=uv-.5; c*=1.-.34*dot(q,q); o=vec4(c,1.); }`;

export class View {
  constructor(cv) {
    const g = this.g = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]dev/.test(location.search) }); this.cv = cv; if (!g) return; this.ok = true;
    this.half = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); g.getExtension('OES_texture_float_linear');
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.bindAttribLocation(p, 0, 'q'); g.bindAttribLocation(p, 1, 'a'); g.bindAttribLocation(p, 2, 'b'); g.linkProgram(p); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
    this.sky = prog(VS, SKY); this.blob = prog(BV, BF); this.water = prog(VS, WF);
    const quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    this.full = g.createVertexArray(); g.bindVertexArray(this.full); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.inst = g.createVertexArray(); g.bindVertexArray(this.inst); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.MAX = 1400; this.data = new Float32Array(this.MAX * 6); this.n = 0; this.ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.ib); g.bufferData(g.ARRAY_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW);
    g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.FLOAT, false, 24, 0); g.vertexAttribDivisor(1, 1); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, 24, 16); g.vertexAttribDivisor(2, 1); g.bindVertexArray(null);
    this.tex = () => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
    this.props = this.tex(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); this.q = matchMedia('(pointer:coarse)').matches ? .85 : 1;
  }
  // q: picture quality 1 (best) down to .5, chosen by main.js from how fast this device draws
  size(w, h, dpr) {
    const g = this.g, short = Math.min(w, h); this.S = [w / short, h / short]; const s = Math.min(dpr, 2, 1500 / short) * this.q; this.cv.width = Math.round(w * s); this.cv.height = Math.round(h * s);
    const make = (o, k, half) => { if (o) { g.deleteTexture(o.t); g.deleteFramebuffer(o.f); } const W = Math.max(2, Math.round(this.cv.width * k)), H = Math.max(2, Math.round(this.cv.height * k)), t = this.tex(), f = g.createFramebuffer(); g.texImage2D(g.TEXTURE_2D, 0, half ? g.RGBA16F : g.RGBA8, W, H, 0, g.RGBA, half ? g.HALF_FLOAT : g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, W, H, ok: g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE }; };
    this.fs = make(this.fs, Math.min(1, 760 * this.q / (short * s)), false); this.fb = make(this.fb, 1, this.half); if (!this.fb.ok && this.half) { this.half = false; this.fb = make(this.fb, 1, false); }
  }
  put(x, y, rx, ry = rx, rot = 0, me = 0) { if (this.n >= this.MAX) return; const i = this.n++ * 6, d = this.data; d[i] = x; d[i + 1] = y; d[i + 2] = rx; d[i + 3] = ry; d[i + 4] = rot; d[i + 5] = me; }
  draw(o, props) {
    const g = this.g, S = this.S, bind = (u, n, t) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(u, n); };
    g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, this.fs.f); g.viewport(0, 0, this.fs.W, this.fs.H); let { p, u } = this.sky; g.useProgram(p); g.uniform2f(u.S, S[0], S[1]); for (const k of ['alt', 't', 'scroll', 'flash', 'bolt']) g.uniform1f(u[k], o[k]);
    if (props) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.props); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, props); } bind(u.props, 0, this.props); g.uniform1f(u.propsOn, props ? 1 : 0); g.bindVertexArray(this.full); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb.f); g.viewport(0, 0, this.fb.W, this.fb.H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); ({ p, u } = this.blob); g.useProgram(p); g.uniform2f(u.S, S[0], S[1]); g.bindVertexArray(this.inst); g.bindBuffer(g.ARRAY_BUFFER, this.ib); g.bufferSubData(g.ARRAY_BUFFER, 0, this.data.subarray(0, this.n * 6)); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.n); g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, this.cv.width, this.cv.height); ({ p, u } = this.water); g.useProgram(p); g.uniform2f(u.S, S[0], S[1]); g.uniform1f(u.flash, o.flash); g.uniform1f(u.alt, o.alt); g.uniform1f(u.foam, o.foam); g.uniform1f(u.floorY, o.floor); bind(u.sky, 0, this.fs.t); bind(u.blob, 1, this.fb.t); g.bindVertexArray(this.full); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); this.n = 0;
  }
}
