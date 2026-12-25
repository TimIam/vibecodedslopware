// Bakes a fish's skin and fins on the GPU, once, into ordinary canvases. The species file paints only the *pattern*
// (js/fish/fishPaint.js); this shader grows the overlapping scales over it, one hash per scale, with relief, pigment
// edges, silver platelets, the lateral line, and gives every fin its rays and membrane.
// Its own small WebGL2 context, so it never touches the game renderer's state. Runs in the fish worker.
import { makeCanvas } from './fishPaint.js';
const W = 2048, H = 1024;
let gl, cv, prog, finProg, rtA, texH, f32, locs = {};

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;

const NOISE = `
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ return vec2(h21(p), h21(p+17.17)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1); return mix(mix(mix(h31(i),h31(i+e.yxx),f.x),mix(h31(i+e.xyx),h31(i+e.yyx),f.x),f.y),mix(mix(h31(i+e.xxy),h31(i+e.yxy),f.x),mix(h31(i+e.xyy),h31(i+1.),f.x),f.y),f.z); }
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*(vn(p)*1.25-.125); p=p.yzx*2.03+vec3(11.7,5.3,3.1); a*=.5; } return s; }   // through space, not over the map: nothing stretches where the snout or the belly turns away
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(11.7,5.3); a*=.5; } return s; }
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 toS(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 hsvShift(vec3 c,float h,float s){ float l=dot(c,vec3(.3,.55,.15)); c=mix(vec3(l),c,1.+s); return c*vec3(1.+h,1.,1.-h); }
`;

const BODY = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 o;
uniform sampler2D tCol,tSil,tSca,tRel,tGlo,tBody,tH;
uniform int mode, kind;
uniform vec4 uA;  // aspect, relief, glint, quant
uniform vec4 uB_; // edgeDark, edgeLight, baseDark, centreSpot
uniform vec4 uC;  // tone var, speckle, noise value, wobble
uniform vec4 uD;  // rough skin, rough silver, relief canvas height, skin bump
uniform vec4 uE;  // lateral dark, lateral relief, striae, ctenoid teeth
uniform vec4 uF;  // irid in scales, hue var, gloss of edge, streak
uniform vec3 cEdge, cEdgeL, cSpeck; uniform float seed;
${NOISE}
vec4 B(float u,int r){ float x=clamp(u,0.,1.)*511.; int i=int(min(floor(x),510.)); return mix(texelFetch(tBody,ivec2(i,r),0),texelFetch(tBody,ivec2(i+1,r),0),x-float(i)); }
// the skin as a surface: (out, up, along) at a place on the map, in body lengths
vec3 pos3(vec2 q){ vec4 a=B(q.x,2), e=B(q.x,3); float w=3.14159265*clamp(q.y,0.,1.), c=cos(w); return vec3(pow(max(sin(w),0.),c>=0.?e.x:e.y)*a.x, a.y+(c>=0.?pow(c,e.x)*a.z:-pow(-c,e.y)*a.w), clamp(q.x,0.,1.)); }
const vec2 LO=vec2(.001,.006), HI=vec2(.999,.994);   // marks that reach past the back gather in the outermost rows of the canvas: never read those
struct S { vec2 d; float e; vec2 id; float dx; float r; };
S scaleAt(vec2 P){
  S s; s.dx=-9.; s.e=0.; s.id=vec2(0); s.d=vec2(0); s.r=1.;
  float asp=uA.x;
  if(kind==1||kind==4){ // lozenges side by side: ganoid armour (1), triggerfish plates (4)
    vec2 q=vec2(P.x+P.y/asp, P.x-P.y/asp); q+= (vec2(vn(P*1.3+seed),vn(P*1.3+9.+seed))-.5)*.25*uC.w;
    vec2 id=floor(q), f=fract(q)-.5; s.id=id; s.d=vec2(f.x+f.y,(f.x-f.y)*asp); s.dx=.5+.5*(f.x+f.y); s.e=.5-max(abs(f.x),abs(f.y)); s.e*=2.; return s;
  }
  float hy=.5*asp, j0=floor(P.y/hy+.5);
  for(int a=-2;a<=2;a++){ float j=j0+float(a), off=.5*mod(j,2.), i0=floor(P.x-off+.08);
    for(int k=0;k<2;k++){ vec2 id=vec2(i0-float(k),j), hh=h22(id+seed)-.5; vec2 c=vec2(id.x+off,j*hy)+hh*vec2(.07,.05)*uC.w;
      vec2 d=(P-c)/vec2(1.03+hh.x*.06*uC.w,.66*asp); float r=length(d); if(d.x>-.12&&r<1.&&d.x>s.dx){ s.dx=d.x; s.d=d; s.e=1.-r; s.id=id; s.r=r; } } }
  return s;
}
void main(){
  vec4 b=B(uv.x,0), b2=B(uv.x,1);
  float up=1.-smoothstep(.498,.502,uv.y), g=mix(b.y,b.x,up), arc=(uv.y-.5)*2.*g;           // arc distance from the mid line, in body lengths
  float dL=arc-b2.x;                                                                       // from the lateral line
  vec2 P=vec2(b.z,dL/b.w); vec3 M=pos3(uv);                                          // lattice and metric coordinates
  float sm=texture(tSca,uv).r*(1.-smoothstep(.965,.995,uv.x)); S s=scaleAt(P);
  if(kind==0) sm=0.;
  float t1=h21(s.id+3.1+seed), t2=h21(s.id+8.7+seed), t3=h21(s.id*1.7+1.3+seed);
  float edge=1.-smoothstep(0.,.17,s.e), rim=smoothstep(.06,.2,s.e)*(1.-smoothstep(.2,.42,s.e));
  if(kind==1||kind==4){ edge=1.-smoothstep(.02,.16,s.e); rim=smoothstep(.1,.22,s.e)*(1.-smoothstep(.22,.45,s.e)); }
  if(mode==0){
    float sz=b.w, h=0.;
    if(kind==2||kind==5){ // cycloid / ctenoid
      h=s.dx*.72 - edge*.20 + uE.z*.022*sin(atan(s.d.y,s.d.x+.35)*30.+t1*6.)*smoothstep(.1,.5,s.dx)*(1.-edge) + .008*sin(s.r*46.)*uE.z;
      h+=uA.z*((t1-.5)*s.d.x*.9+(t2-.5)*s.d.y*1.3);
      if(kind==5) h+=smoothstep(.72,.95,s.r)*.10*uE.w*smoothstep(.005,.013,sz)*sin(atan(s.d.y,s.d.x)*floor(clamp(sz*2100.,14.,72.)));   // comb teeth keep their real size: a big scale has more of them, on a tiny one they fade out
    } else if(kind==1){ h=smoothstep(0.,.2,s.e)*.9+uA.z*((t1-.5)*s.d.x+(t2-.5)*s.d.y)+fbm(P*6.)*.16; }
    else if(kind==4){ h=smoothstep(0.,.22,s.e)*.8+uA.z*((t1-.5)*s.d.x+(t2-.5)*s.d.y)*.7+.16*vn(P*9.)+.10*vn(P*21.); }
    else if(kind==3){ vec2 q=P*vec2(1.,1.); h=s.dx*.7-edge*.2+.08*sin(s.d.y*14.); }
    h*=sz*.13*uA.y*sm;
    // the lateral line: a tube on each scale of its row
    float lw=clamp(.0042/b.w,.07,.24); float lt=smoothstep(lw,lw*.25,abs(P.y))*b2.y, dash=kind==0||kind==4?1.:smoothstep(.02,.2,s.dx)*(1.-smoothstep(.62,.9,s.dx));
    h+=lt*dash*uE.y*clamp(sz,.004,.014)*.13;
    float rel=texture(tRel,clamp(uv,LO,HI)).r-.5; h+=rel*uD.z;
    // living skin: pores, fine wrinkles
    float sk=1.-sm*.75; h+=uD.w*(.00028*(fbm(M*260.+seed,4)-.5)*sk+.00016*(vn(M*520.)-.5)*sk+.0007*(fbm(M*46.+3.,5)-.5));
    o=vec4(h,edge*sm,rim*sm,lt*dash); return;
  }
  if(mode==3){
    vec2 px=1./vec2(${W}.,${H}.); vec2 q=vec2(uv.x,1.-uv.y);
    float run=length(pos3(uv+vec2(.004,0.))-pos3(uv-vec2(.004,0.)))/(min(uv.x+.004,1.)-max(uv.x-.004,0.));   // skin length per unit of u, here: many times 1 on a steep brow
    float l=texture(tH,q-vec2(px.x,0)).r,r=texture(tH,q+vec2(px.x,0)).r,d=texture(tH,q-vec2(0,px.y)).r,u=texture(tH,q+vec2(0,px.y)).r;
    vec2 sl=vec2((r-l)/(2.*px.x*max(run,1.)),(u-d)/(2.*px.y*max(2.*g,.02)));
    sl*=smoothstep(.0004,.008,uv.x);                                // the tip of the snout is the pole of the map: relief there would gather into a star
    sl.y*=smoothstep(0.,.012,min(uv.y,1.-uv.y));                       // the flanks mirror each other: no slope across the midline, or it reads as a seam
    sl=sl/(1.+.35*length(sl)); vec3 n=normalize(vec3(-sl,1.)); o=vec4(n*.5+.5,1.); return;
  }
  vec4 hh=texture(tH,vec2(uv.x,1.-uv.y));
  // the pattern, read partly at each scale's own centre so colour steps from scale to scale as it does on a fish
  vec2 cu=vec2(-(s.d.x-.45)*b.w, -(s.d.y)*.6*b.w/max(2.*g,.02));
  vec2 wb=(vec2(fbm(M*70.+seed,3),fbm(M*70.+40.+seed,3))-.5)*.010*uC.w; wb.y/=max(2.*g,.05)/.3;
  vec2 u0=clamp(uv+wb,LO,HI); vec3 c0=toLin(texture(tCol,u0).rgb), c1=toLin(texture(tCol,clamp(u0+cu,LO,HI)).rgb);
  vec3 c=mix(c0,c1,uA.w*sm);
  float sil=mix(texture(tSil,u0).r,texture(tSil,clamp(u0+cu,LO,HI)).r,uA.w*sm), glo=texture(tGlo,uv).r; sil*=(1.-.45*smoothstep(.8,.92,uv.x))*(1.-smoothstep(.93,.985,uv.x)); glo*=1.-smoothstep(.925,.98,uv.x);
  float tone=(t1-.5);
  float big=fbm(M*9.+seed,5)-.5, mid=fbm(M*34.+seed*2.,4)-.5;
  if(mode==1){
    float v=1.+uC.z*(big*.55+mid*.5)+uC.x*tone*sm; c*=v;
    c=hsvShift(c,(big*.5+(t2-.5)*.6*sm)*uF.y,mid*.5);
    float lum=dot(c,vec3(.3,.55,.15));
    // pigment: dark along the free edge and in the pocket under the scale in front, pale just inside the edge
    c=mix(c,cEdge*mix(1.,lum*2.2,.35),clamp(hh.g*uB_.x,0.,1.)*(.65+.7*t3));
    c=mix(c,cEdgeL,clamp(hh.b*uB_.y,0.,1.)*(.5+t2));
    float pocket=(1.-smoothstep(.02,.42,s.dx))*sm; c*=1.-uB_.z*pocket;
    float spot=(1.-smoothstep(.10,.34,length(s.d-vec2(.55,0.))))*sm; c=mix(c,cEdge,spot*uB_.w);
    float st=smoothstep(.36,.10,abs(fract(P.y/uA.x+.5)-.5)); c*=1.-uF.w*st*sm*(.6+.4*vn(vec2(P.x*.5,floor(P.y/uA.x))));
    // melanophores: a fine pepper, denser where the skin is already dark
    vec3 q=M*520., id=floor(q), f=fract(q)-.5-(vec3(h31(id),h31(id+7.),h31(id+19.))-.5)*.5; float pd=1.-smoothstep(.10,.34,length(f)); float dens=uC.y*(.35+.65*(1.-smoothstep(.02,.5,lum)));
    c=mix(c,cSpeck,pd*step(h31(id+4.),dens*1.6)*.42*(1.-.5*sm));
    vec3 q2=M*190.; id=floor(q2); f=fract(q2)-.5-(vec3(h31(id),h31(id+7.),h31(id+19.))-.5)*.5; pd=1.-smoothstep(.08,.3,length(f)); c=mix(c,cSpeck,pd*step(h31(id+2.),dens*.8)*.28*(1.-.5*sm));
    c*=1.-hh.a*uE.x;
    // crevice darkening from the painted relief
    float rl=texture(tRel,clamp(uv,LO,HI)).r, rb=textureLod(tRel,clamp(uv,LO,HI),3.5).r; c*=clamp(1.+(rl-rb)*1.6*smoothstep(.0,.008,uv.x),.45,1.12);
    o=vec4(toS(c),1.); return;
  }
  // mode 2: r iridescence, g roughness, b metalness
  float rough=mix(uD.x,uD.y,sil); rough+=sm*(t2-.5)*.10+mid*.10+hh.g*.12; rough=mix(rough,.16,glo*.8); rough=max(rough,.42*smoothstep(.8,.92,uv.x)+.13*smoothstep(.93,.985,uv.x));
  float metal=smoothstep(.12,.95,sil)*(1.-.35*hh.g)*(.86+.28*tone*sm);
  float ir=(smoothstep(.15,.9,sil)*.95+.04)*mix(1.,.45+t3,uF.x*sm)*(.7+.6*big+.3);
  o=vec4(clamp(ir,0.,1.),clamp(rough,.07,1.),clamp(metal,0.,1.),1.);
}`;

const FIN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D tCol; uniform int mode;
uniform vec4 uA; // rays, spines, notch spines, notch soft
uniform vec4 uB; // membrane alpha, ray alpha, ray tone, branch start
uniform vec4 uC; // fray, ray width, relief, seed
uniform vec4 uD; // tip alpha fade, segment, aspect (w/h), root solid
uniform vec3 cRay;
${NOISE}
float notchF(float x,float n){ return 1.-n*pow(clamp(abs(x)*2.,0.,1.),mix(1.6,.7,n)); }
vec4 fin(vec2 p){ // height, ray, alpha, spine
  float q=1.-p.y, f=p.x*uA.x, i=clamp(floor(f),0.,uA.x-1.), x=f-i-.5; float sp=step(i+.5,uA.y); float hr=h11(i+uC.w);
  x+=(vn(vec2(i*7.,q*5.))-.5)*.08*q;
  float br=smoothstep(uB.w,1.,q), d=abs(x), w=uC.y*mix(1.,.5,q);
  if(sp<.5){ d=abs(abs(x)-.20*br); float b2=smoothstep(uB.w+.28,1.06,q); d=abs(d-.10*b2); w*=mix(1.,.55,br)*mix(1.,.7,b2); } else w*=mix(1.25,.35,q);
  float ray=1.-smoothstep(w*.55,w,d), rh=sqrt(max(0.,1.-pow(d/w,2.)));
  float seg=sp>.5?1.:1.-uD.y*smoothstep(.12,.35,q)*smoothstep(.62,.9,abs(sin((q*(46.+hr*6.)+hr*3.)*3.14159)));
  float lim=notchF(x,sp>.5?uA.z:uA.w)-uC.x*(vn(vec2(p.x*uA.x*3.,uC.w))*.6+vn(vec2(p.x*uA.x*9.,uC.w+4.))*.4)*(sp>.5?.3:1.);
  float cut=1.-smoothstep(lim-.012,lim+.004,q); cut=max(cut,sp*step(q,.992)*(1.-smoothstep(w*.8,w,d)));
  float al=mix(uB.x*(1.-uD.x*smoothstep(.35,1.,q)),uB.y,ray); al=mix(1.,al,smoothstep(uD.w*.5,uD.w+.02,q)); al*=cut;
  float h=rh*seg*uC.z*mix(1.,.45,q)+.10*fbm(vec2(p.x*uA.x*4.,q*9.))*uC.z*.6;
  return vec4(h,ray*seg,al,sp);
}
void main(){
  vec2 p=uv; vec4 F=fin(p);
  if(mode==1){
    vec3 c=toLin(texture(tCol,p).rgb); float q=1.-p.y;
    float m=fbm(vec2(p.x*uA.x*1.3,q*6.)+uC.w)-.5; c*=1.+m*.5;
    float vein=smoothstep(.10,.0,abs(vn(vec2(p.x*uA.x*3.,q*14.)+uC.w)-.5)); c*=1.-.10*vein*(1.-F.g);
    vec3 r=mix(c*uB.z,cRay,.35); c=mix(c,r,F.g*(.75-.3*q));
    o=vec4(toS(c),1.); return;
  }
  if(mode==2){ o=vec4(.3,F.b,.0,1.); return; }
  float e=.0009; vec2 ex=vec2(e*2.,0.), ey=vec2(0.,e*2.); float dx=fin(p+ex).r-fin(p-ex).r, dy=fin(p-ey).r-fin(p+ey).r;
  vec2 sl=vec2(dx*.9,dy*.35)*uA.x*.16/ (e*400.); sl/=1.+.4*length(sl); vec3 n=normalize(vec3(-sl,1.)); o=vec4(n*.5+.5,1.);
}`;

// Compile and link are started first and checked later, so the driver can do them on its own threads.
function start(vs, fs) {
  const p = gl.createProgram();
  p.shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); return sh; });
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
  return p;
}
function finish(p) {
  if (p.L) return p;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('fish bake: ' + p.shaders.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(p));
  const L = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const a = gl.getActiveUniform(p, i); L[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
  p.L = L; return p;
}
function open() {
  if (gl && !gl.isContextLost()) return;
  cv = makeCanvas(W, H);
  gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('fish bake: no WebGL2');
  f32 = !!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_color_buffer_half_float');
  prog = start(VERT, BODY); finProg = start(VERT, FIN);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  texH = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH);
  const lin = !!gl.getExtension('OES_texture_float_linear') && f32;
  gl.texStorage2D(gl.TEXTURE_2D, 1, lin ? gl.RGBA32F : gl.RGBA16F, W, H); params(gl.LINEAR);
  rtA = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, rtA); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texH, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function init() { open(); finish(prog); finish(finProg); }
// Wait for the two big shaders without blocking anyone: asking for the link status early stalls the whole GPU process.
export async function readyBake() {
  open();
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (ext) for (const p of [prog, finProg]) while (!p.L && !gl.isContextLost() && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12));
  init();
}
const params = (f, min = f) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
function set(p, vals) {
  for (const k in vals) { const l = p.L[k]; if (!l) continue; const v = vals[k];
    if (l[1] === gl.SAMPLER_2D || l[1] === gl.INT) gl.uniform1i(l[0], v); else if (typeof v === 'number') gl.uniform1f(l[0], v); else if (v.length === 3) gl.uniform3fv(l[0], v); else gl.uniform4fv(l[0], v); }
}
const up = (unit, src, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); const fl = src._f16; gl.texImage2D(gl.TEXTURE_2D, 0, fl ? gl.RGBA16F : gl.RGBA8, gl.RGBA, fl ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); params(gl.LINEAR, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };
const copy = (w = W, h = H) => { const c = makeCanvas(w, h); const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, w, h); return c; };

// paint: { color, silver, scale, relief, gloss } canvases, body: Float32Array(512*4*4), u: uniforms
// -> { map, orm, normal } canvases of size w x h
export function bakeBody(paint, body, u, w = W, h = H) {
  init(); gl.useProgram(prog); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST);
  const T = [up(0, paint.color), up(1, paint.silver), up(2, paint.scale), up(3, paint.relief, true), up(4, paint.gloss)];
  const tb = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tb); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 512, 4, 0, gl.RGBA, gl.FLOAT, body); params(gl.NEAREST);
  set(prog, { tCol: 0, tSil: 1, tSca: 2, tRel: 3, tGlo: 4, tBody: 5, tH: 6, ...u });
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, rtA); set(prog, { mode: 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, texH);
  const out = {}; for (const [m, k] of [[1, 'map'], [2, 'orm'], [3, 'normal']]) { set(prog, { mode: m }); gl.drawArrays(gl.TRIANGLES, 0, 3); out[k] = copy(w, h); }
  for (const t of [...T, tb]) gl.deleteTexture(t);
  return out;
}
// cells: [{ canvas, x, y, w, h, u }] in atlas pixels (y down) of a 2048x1024 atlas
export function bakeFins(cells, w = W, h = H) {
  init(); gl.useProgram(finProg); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST);
  const T = cells.map(c => up(0, c.canvas)), out = {};
  for (const [m, k, clear] of [[1, 'map', [0.5, 0.5, 0.5]], [2, 'aux', [0, 0, 0]], [3, 'normal', [0.5, 0.5, 1]]]) {
    gl.scissor(0, 0, W, H); gl.clearColor(...clear, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    cells.forEach((c, i) => { gl.viewport(c.x, H - c.y - c.h, c.w, c.h); gl.scissor(c.x, H - c.y - c.h, c.w, c.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[i]); set(finProg, { tCol: 0, mode: m, ...c.u }); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    out[k] = copy(w, h);
  }
  T.forEach(t => gl.deleteTexture(t)); gl.disable(gl.SCISSOR_TEST);
  return out;
}
export const BAKE_W = W, BAKE_H = H;
