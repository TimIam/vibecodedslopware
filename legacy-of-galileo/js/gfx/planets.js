// Jupiter and its moons. Heavy noise is baked once into cube maps and tiles; drawing them after that is cheap.
import * as THREE from "three";
export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<12;i++){if(i>=n)break;s+=a*(vn(p)*2.-1.);p=p*2.03+vec3(17.1,9.2,5.7);a*=.5;}return s;}
float ridge(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<12;i++){if(i>=n)break;s+=a*(1.-abs(vn(p)*2.-1.));p=p*2.07+vec3(3.1,7.2,1.7);a*=.5;}return s;}
// nearest cell point: x distance, y second distance, z id
vec3 cell(vec3 p){vec3 i=floor(p),f=fract(p);vec3 r=vec3(9.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),o=h33(i+g),d=g+o-f;float l=dot(d,d);if(l<r.x){r.y=r.x;r.x=l;r.z=h31(i+g+7.);}else if(l<r.y)r.y=l;}return vec3(sqrt(r.xy),r.z);}`;
const FACE = /* glsl */`uniform int uFace;varying vec2 vUv;vec3 faceDir(){vec2 q=vUv*2.-1.;vec3 d;if(uFace==0)d=vec3(1.,-q.y,-q.x);else if(uFace==1)d=vec3(-1.,-q.y,q.x);else if(uFace==2)d=vec3(q.x,1.,q.y);else if(uFace==3)d=vec3(q.x,-1.,-q.y);else if(uFace==4)d=vec3(q.x,-q.y,1.);else d=vec3(-q.x,-q.y,-1.);return normalize(d);}`;
const SURF = [
/* Io */`
vec4 surf(vec3 n){ vec3 w=n+.12*vec3(fbm(n*3.,5),fbm(n*3.+9.,5),fbm(n*3.+4.,5)); float a=fbm(w*2.2,8),b=fbm(w*6.+3.,8),lat=abs(n.y);
 vec3 c=mix(vec3(.80,.66,.27),vec3(.90,.82,.55),smoothstep(-.25,.35,a)); c=mix(c,vec3(.94,.92,.83),smoothstep(.1,.42,b)*.75*(1.-lat)); c=mix(c,vec3(.70,.42,.14),smoothstep(.05,.45,-b+a*.4)*.7); c=mix(c,vec3(.40,.25,.13),smoothstep(.55,.95,lat+.15*a)*.75); c=mix(c,vec3(.55,.56,.24),smoothstep(.2,.4,fbm(w*4.+20.,6))*.35);
 for(int k=0;k<3;k++){float s=k==0?4.:k==1?8.:15.;vec3 q=cell(w*s+float(k)*11.);float r=.10+.22*fract(q.z*7.);if(q.z>.45){float e=q.x+.05*fbm(n*40.,4);float ring=smoothstep(r*2.6,r*1.5,e)*smoothstep(r*.9,r*1.4,e);if(q.z>.86)c=mix(c,vec3(.72,.22,.07),ring*.85);else c=mix(c,vec3(.95,.90,.70),ring*.55);c=mix(c,vec3(.075,.06,.05),smoothstep(r,r*.72,e)*.93);if(q.z>.8)c=mix(c,vec3(.5,.16,.05),smoothstep(r*.45,r*.3,e)*.7);}}
 c=mix(c,vec3(.80,.60,.20)*(1.+.25*fbm(n*60.,6)),smoothstep(.985,.9995,dot(n,vec3(.399,0.,.917)))*.8); c*=.93+.22*fbm(n*70.,6); return vec4(c,.5+.5*fbm(n*18.,8)); }`,
/* Europa */`
float crack(vec3 n,vec3 ax,float w,float f){vec3 q=n+.05*vec3(fbm(n*2.5+ax*5.,4),fbm(n*2.5+ax*9.,4),fbm(n*2.5+ax*13.,4));float d=abs(dot(q,ax)+.012*fbm(n*22.+ax*3.,4));return (1.-smoothstep(w*.35,w,d))*smoothstep(-.15,.25,fbm(n*f+ax*17.,3));}
vec4 surf(vec3 n){ float a=fbm(n*2.6,7),b=fbm(n*9.,7); vec3 c=mix(vec3(.74,.76,.76),vec3(.90,.91,.90),smoothstep(-.3,.3,a)); c=mix(c,vec3(.62,.50,.38),smoothstep(.05,.45,fbm(n*3.4+30.,7)+.3*b)*.62*(1.-.5*abs(n.y)));
 float L=0.,D=0.; for(int i=0;i<34;i++){float k=float(i);vec3 ax=normalize(h33(vec3(k*3.1,k*1.7,k+2.))*2.-1.);ax=normalize(vec3(ax.x,ax.y,ax.z)+vec3(0.,0.,0.));float off=(h11(k*5.3)-.5)*.9;vec3 m=normalize(n+ax*off*.0);float w=mix(.0025,.013,pow(h11(k*9.1),2.5));vec3 nn=n-ax*off;float d=crack(nn,ax,w,2.4);L=max(L,d*(i<12?1.:.7));if(w>.007)D=max(D,crack(nn,ax,w*.22,2.4));}
 c=mix(c,vec3(.45,.27,.16),L*.72); c=mix(c,vec3(.82,.78,.72),D*.55); float ch=smoothstep(.12,.3,fbm(n*5.5+50.,6)); vec3 q=cell(n*46.); c=mix(c,mix(vec3(.60,.46,.35),vec3(.88,.88,.87),step(.5,q.z)),ch*.45); c*=.95+.16*fbm(n*60.,6); return vec4(c,.5+.35*fbm(n*24.,7)+.3*L-.4*D); }`,
/* Ganymede */`
float crat(vec3 n,float s,float th,inout float br){vec3 q=cell(n*s);float r=.12+.24*fract(q.z*13.);if(q.z<th)return 0.;float e=q.x/r;br=max(br,(fract(q.z*31.)>.72?1.:0.)*(smoothstep(3.6,.4,e+.9*fbm(n*s*3.+q.z*9.,4))));return e<1.?-.7*(1.-e*e)+.3*smoothstep(.75,1.,e):.35*exp(-(e-1.)*5.);}
vec4 surf(vec3 n){ vec3 w=n+.10*vec3(fbm(n*2.,5),fbm(n*2.+7.,5),fbm(n*2.+3.,5)); vec3 q=cell(w*2.1); float dk=smoothstep(.42,.60,fract(q.z*5.))*smoothstep(.02,.10,q.y-q.x); dk=max(dk,smoothstep(.12,.3,fbm(w*1.7+5.,5))*.8); float g=sin((dot(w,normalize(h33(vec3(q.z*91.))-.5))*140.+4.*fbm(w*9.,5)))*.5+.5; vec3 c=mix(mix(vec3(.50,.47,.43),vec3(.66,.63,.58),g*.6+.4*fbm(n*20.,6)+.2),vec3(.24,.205,.175)*(1.+.7*fbm(n*13.,7)),dk*.92);
 float br=0.,h=0.; h+=crat(n,7.,.6,br)*1.; h+=crat(n+3.,16.,.45,br)*.6; h+=crat(n+5.,38.,.4,br)*.35; h+=crat(n+8.,90.,.3,br)*.2; c=mix(c,vec3(.90,.90,.89),clamp(br,0.,1.)*.75); c=mix(c,vec3(.86,.88,.90),smoothstep(.62,.92,abs(n.y)+.12*fbm(n*6.,5))*.6); c*=1.+.35*h; return vec4(c,.5+.3*h+.15*(1.-dk)*(g-.5)); }`,
/* Callisto */`
float crat(vec3 n,float s,float th,inout float br){vec3 q=cell(n*s);float r=.13+.27*fract(q.z*13.);if(q.z<th)return 0.;float e=q.x/r;br=max(br,(fract(q.z*31.)>.5?1.:.35)*smoothstep(1.7,.2,e+.5*fbm(n*s*4.+q.z*9.,4)));return e<1.?-.7*(1.-e*e)+.35*smoothstep(.7,1.,e):.35*exp(-(e-1.)*5.);}
vec4 surf(vec3 n){ vec3 c=mix(vec3(.20,.17,.14),vec3(.33,.29,.245),.5+.8*fbm(n*4.,8)); float br=0.,h=0.; h+=crat(n,6.,.6,br); h+=crat(n+3.,14.,.3,br)*.7; h+=crat(n+5.,31.,.2,br)*.5; h+=crat(n+8.,70.,.15,br)*.35; h+=crat(n+11.,150.,.1,br)*.25; c=mix(c,vec3(.74,.71,.67),clamp(br,0.,1.)*.62);
 vec3 v=normalize(vec3(.35,.28,-.89)); float d=acos(clamp(dot(n,v),-1.,1.))+.012*fbm(n*12.,4); float ring=(sin(d*78.)*.5+.5)*smoothstep(.62,.18,d)*smoothstep(.08,.14,d); c=mix(c,vec3(.52,.48,.43),ring*.42); c=mix(c,vec3(.80,.77,.72),smoothstep(.13,.03,d)*.85); c*=1.+.35*h; return vec4(c,.5+.3*h+.12*ring); }`];
const JUPITER = `
float band(float y){return 0.;}
vec4 surf(vec3 n){ float lat=asin(clamp(n.y,-1.,1.)),lon=atan(n.z,n.x); vec3 p=n;
 // shear: each latitude drifts at its own speed, curling the edges
 float edge=0.; float ys=lat*57.2958; vec3 q=n*vec3(5.,26.,5.); float w1=fbm(q,6); vec3 q2=n*vec3(11.,38.,11.)+w1*2.2; float w2=fbm(q2,7); vec3 q3=n*vec3(26.,80.,26.)+vec3(w2*2.6,w1*1.5,-w2*2.); float w3=fbm(q3,7);
 float y=ys+w1*2.6+w2*1.7+w3*.7;
 vec3 cream=vec3(.86,.80,.69),white=vec3(.93,.90,.84),rust=vec3(.60,.36,.21),brown=vec3(.44,.28,.18),tan_=vec3(.74,.60,.45),grey=vec3(.52,.51,.50),blue=vec3(.42,.46,.52);
 vec3 c=cream; c=mix(c,white,smoothstep(3.,-1.,abs(y+1.))*.5);
 c=mix(c,rust,smoothstep(6.,8.5,y)*smoothstep(19.,15.,y)*.95); c=mix(c,brown,smoothstep(8.,10.,y)*smoothstep(15.,12.,y)*.45*(1.+w2)); c=mix(c,white,smoothstep(18.,21.,y)*smoothstep(25.,22.,y)*.7); c=mix(c,tan_,smoothstep(24.,26.,y)*smoothstep(31.,28.,y)*.7); c=mix(c,cream*.96,smoothstep(31.,33.,y)*smoothstep(38.,35.,y)*.5); c=mix(c,tan_*.85,smoothstep(38.,40.,y)*smoothstep(46.,43.,y)*.5);
 c=mix(c,rust*1.05,smoothstep(-6.5,-9.,y)*smoothstep(-21.,-17.5,y)*.85); c=mix(c,brown,smoothstep(-15.,-17.,y)*smoothstep(-20.5,-18.5,y)*.55); c=mix(c,white,smoothstep(-21.,-24.,y)*smoothstep(-32.,-28.,y)*.6); c=mix(c,tan_*.9,smoothstep(-31.,-33.5,y)*smoothstep(-40.,-36.,y)*.65); c=mix(c,cream*.92,smoothstep(-40.,-42.,y)*smoothstep(-48.,-45.,y)*.5);
 float pol=smoothstep(42.,68.,abs(ys)+w1*6.); c=mix(c,mix(grey,blue,.5+w2),pol*.85);
 c+=(w2*.16+w3*.13)*(1.-pol*.4); 
 // blue-grey festoons hanging off the north belt
 float fx=sin(lon*11.+w1*4.+ys*.22); c=mix(c,blue*.95,smoothstep(.55,.95,fx)*smoothstep(1.5,5.,y)*smoothstep(8.5,6.5,y)*.75);
 // white ovals in the south, brown barges in the north
 for(int i=0;i<9;i++){float k=float(i),lo=k*.698+h11(k+3.)*.4;vec2 d=vec2(mod(lon-lo+3.14159,6.28318)-3.14159,0.);d.x*=cos(lat);d.y=(ys+33.+h11(k)*2.)/57.3;float r=length(d*vec2(1.,1.5))/(.028+.022*h11(k*7.));c=mix(c,vec3(.95,.93,.89),smoothstep(1.1,.7,r+w3*.35)*.9);c*=1.-.22*smoothstep(1.5,1.15,r)*smoothstep(.85,1.1,r);}
 for(int i=0;i<5;i++){float k=float(i),lo=k*1.31+.5;vec2 d=vec2(mod(lon-lo+3.14159,6.28318)-3.14159,(ys-15.8)/57.3);d.x*=cos(lat);float r=length(d*vec2(1.,3.))/(.05+.03*h11(k+9.));c=mix(c,vec3(.27,.14,.09),smoothstep(1.,.6,r+w3*.3)*.75);}
 // the Great Red Spot, with its wake
 vec2 g=vec2(mod(lon-1.9+3.14159,6.28318)-3.14159,(ys+22.)/57.3); g.x*=cos(lat); float R=length(g*vec2(1.,1.75)); float an=atan(g.y*1.75,g.x); if(R<.42){float sw=fbm(vec3(cos(an+R*26.)*R*26.,sin(an+R*26.)*R*26.,3.),6); float in_=smoothstep(.150,.125,R+sw*.012); c=mix(c,vec3(.93,.88,.80),smoothstep(.215,.16,R+sw*.02)*(1.-in_)*.85); c=mix(c,mix(vec3(.66,.27,.14),vec3(.80,.43,.26),smoothstep(.0,.12,R)+sw*.5),in_*.95);}
 float wk=smoothstep(.0,.25,-g.x-.12)*smoothstep(1.1,.3,-g.x)*exp(-pow((ys+17.)/5.,2.)); float tb=fbm(vec3(lon*26.,ys*.9,1.)+w2*3.,6); c=mix(c,mix(vec3(.93,.88,.80),brown,.5+tb*1.6),wk*.65);
 return vec4(clamp(c,0.,1.),.5+w3); }`;
const QUAD = "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}";
export function bakeCube(r, body, size) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); rt.texture.anisotropy = 8;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uFace: { value: 0 } }, vertexShader: QUAD, fragmentShader: `precision highp float;${FACE}${NOISE}${body}\nvoid main(){vec4 s=surf(faceDir());gl_FragColor=vec4(sqrt(clamp(s.rgb,0.,1.)),clamp(s.a,0.,1.));}` }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.Camera(); q.frustumCulled = false; s.add(q);
  rt.texture.generateMipmaps = false; for (let i = 0; i < 6; i++) { m.uniforms.uFace.value = i; if (i === 5) rt.texture.generateMipmaps = true; r.setRenderTarget(rt, i); r.render(s, c); } r.setRenderTarget(null); m.dispose(); return rt.texture;
}
// A tile of small-scale relief per moon: rg = slope, b = height, a = brightness.
const TILE = `
float ph(vec2 p,float n,float s){p=mod(p,n);return h31(vec3(p,s));}
float pn(vec2 x,float n,float s){vec2 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ph(i,n,s),ph(i+vec2(1,0),n,s),f.x),mix(ph(i+vec2(0,1),n,s),ph(i+vec2(1,1),n,s),f.x),f.y)*2.-1.;}
float pf(vec2 u,float n,float s,int o){float a=.5,r=0.;for(int i=0;i<8;i++){if(i>=o)break;r+=a*pn(u*n,n,s+float(i)*3.);n*=2.;a*=.52;}return r;}
float craters(vec2 u,float n,float s,float th){vec2 x=u*n,i=floor(x),f=fract(x);float h=0.;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 g=vec2(a,b);vec3 o=h33(vec3(mod(i+g,n),s));if(o.z<th)continue;float r=.1+.34*pow(fract(o.z*17.),2.);float e=length(g+.2+o.xy*.6-f)/r;h+=r*(e<1.?-1.1*(1.-e*e)+.45*smoothstep(.65,1.,e):.45*exp(-(e-1.)*4.5));}return h;}
float ridges(vec2 u,float n,float s){float v=pn(u*n+.35*vec2(pn(u*n*2.,n*2.,s+5.),pn(u*n*2.,n*2.,s+6.)),n,s);float d=abs(v);return smoothstep(.16,.05,d)-1.35*smoothstep(.045,.0,d);}`;
const TILES = [
  "float H(vec2 u){float f=pf(u,4.,1.,8);float fl=smoothstep(.02,.10,pf(u,6.,9.,5));return f*.7+fl*.16+.22*craters(u,5.,4.,.75);} float B(vec2 u){return .5+.5*pf(u,6.,9.,6)+.25*pf(u,32.,2.,4);}",
  "float H(vec2 u){return pf(u,5.,1.,8)*.45+.20*ridges(u,3.,2.)+.10*ridges(u,7.,3.)+.05*ridges(u,17.,7.)+.10*craters(u,6.,4.,.93);} float B(vec2 u){return .55+.35*pf(u,8.,5.,6)-.22*max(0.,ridges(u,3.,2.))-.12*max(0.,ridges(u,7.,3.));}",
  "float H(vec2 u){return pf(u,4.,1.,8)*.6+.55*craters(u,4.,4.,.45)+.35*craters(u,11.,5.,.4)+.18*craters(u,29.,6.,.4);} float B(vec2 u){return .5+.4*pf(u,8.,5.,7)+.3*craters(u,11.,5.,.4);}",
  "float H(vec2 u){return pf(u,5.,1.,8)*.6+.7*craters(u,4.,4.,.3)+.45*craters(u,9.,5.,.25)+.26*craters(u,23.,6.,.2)+.12*craters(u,53.,8.,.2);} float B(vec2 u){return .5+.4*pf(u,9.,5.,7)+.45*craters(u,9.,5.,.25);}"];
export function bakeTile(r, k, size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); rt.texture.anisotropy = 16;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: QUAD, fragmentShader: `precision highp float;varying vec2 vUv;${NOISE}${TILE}${TILES[k]}\nvoid main(){float e=1./${size}.;float h=H(vUv);gl_FragColor=vec4((H(vUv+vec2(e,0.))-h)/e,(H(vUv+vec2(0.,e))-h)/e,h,B(vUv));}` }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); r.setRenderTarget(rt); r.render(s, new THREE.Camera()); r.setRenderTarget(null); m.dispose(); return rt.texture;
}
export const bakeMoon = (r, k, size) => bakeCube(r, SURF[k], size), bakeJupiter = (r, size) => bakeCube(r, JUPITER, size);

// Lighting common to every bit of ground: opposition-bright airless rock, Jupiter's glow on the night side.
export const LIGHT = /* glsl */`
uniform vec3 uSun,uSunC,uJup,uJupC;
float airless(vec3 n,vec3 l,vec3 v){float a=max(dot(n,l),0.),b=max(dot(n,v),.02);return mix(a,2.*a/(a+b),.38)*1.05;}
vec3 shine(vec3 alb,vec3 n,vec3 v,vec3 flat_){float s=airless(n,uSun,v)*smoothstep(-.015,.03,dot(flat_,uSun));return alb*(uSunC*s+uJupC*(max(dot(n,uJup),0.)*.85+.15*smoothstep(-.3,.3,dot(flat_,uJup)))+vec3(.0016,.0018,.0022));}`;
// Distant spheres. `uniforms` are shared by reference with the stage.
export function sphereMat(tex, light, kind) {
  return new THREE.ShaderMaterial({ transparent: true, uniforms: { ...light, uMap: { value: tex }, uBody: { value: new THREE.Matrix3() }, uLit: { value: 1 }, uMoons: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uC: { value: new THREE.Vector3() }, uRad: { value: 1 }, uGain: { value: 1 }, uTime: { value: 0 } },
    vertexShader: "varying vec3 vN,vP;void main(){vN=normalize(position);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
    fragmentShader: `precision highp float;varying vec3 vN,vP;uniform samplerCube uMap;uniform mat3 uBody;uniform float uLit,uRad,uTime,uGain;uniform vec4 uMoons[4];uniform vec3 uC;${LIGHT}
    void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP),b=uBody*n;vec4 t=textureCube(uMap,b);vec3 a=t.rgb*t.rgb;float mu=max(dot(n,v),0.);
    ${kind === "jupiter" ? `
      float l=dot(n,uSun);float day=smoothstep(-.06,.22,l)*(.18+.82*pow(max(l,0.),.75));vec3 c=a*uSunC*day*pow(mu,.32)*.92;
      // haze over the limb, and dusk along the terminator
      c=mix(c,uSunC*vec3(.60,.62,.66)*day*.8,pow(1.-mu,5.)*.55);c*=mix(vec3(1.),vec3(1.12,.86,.62),smoothstep(.35,.0,l));
      for(int i=0;i<4;i++){vec3 d=uMoons[i].xyz-n*uRad;float al=dot(d,uSun);if(al>0.){float q=length(d-uSun*al);c*=1.-.97*smoothstep(uMoons[i].w*1.25,uMoons[i].w*.7,q);}}
      float nt=smoothstep(.0,-.2,l);float cl=fract(sin(floor(uTime*3.)*12.9)*43758.5);vec3 fp=normalize(vec3(sin(cl*40.),(cl-.5)*1.2,cos(cl*71.)));c+=vec3(.5,.6,1.)*.5*nt*exp(-pow(length(b-fp)*70.,2.))*step(.35,fract(cl*9.));
      float pole=abs(b.y);c+=vec3(.25,.35,1.)*.05*exp(-pow((pole-.955)*70.,2.))*(.4+.6*t.a);
      gl_FragColor=vec4(c*uGain,smoothstep(0.,.045,mu));` : `
      vec3 e=normalize(cross(vec3(0.,0.,1.),n)+1e-5),f=cross(n,e);float d=.006;float hx=textureCube(uMap,uBody*normalize(n+e*d)).a-t.a,hy=textureCube(uMap,uBody*normalize(n+f*d)).a-t.a;vec3 m=normalize(n-(e*hx+f*hy)*1.1);
      vec3 c=shine(a,m,v,n);gl_FragColor=vec4(mix(shine(a*0.,m,v,n)+a*uJupC*.4,c,uLit)*uGain,smoothstep(0.,.05,mu));`}}` });
}
