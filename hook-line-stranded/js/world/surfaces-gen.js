// The texture kitchen: one GLSL recipe per surface, rendered on the GPU into tileable albedo / normal / roughness.
// A recipe sees `u` (0..1 across the tile, everything it calls is periodic in it) and writes
//   c albedo (linear; #rrggbb literals are converted), h height in METRES, r roughness, m metalness,
//   k tint mask (1 = takes opts.tint), a extra occlusion. T = tile size in metres.
// Normals come from h at true scale, crevices are darkened from h too.

export const GLSL_NOISE = /* glsl */`
#define TAU 6.2831853
// randoms come from a small table (uHash): far cheaper to compile and run than arithmetic hashes
uniform sampler2D uHash;
vec4 H(vec2 p,float s){ return texelFetch(uHash,(ivec2(p)+ivec2(int(s)*37,int(s)*91+int(s)*int(s)*7))&255,0); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
vec2 wrap(vec2 c,vec2 f){ return c-f*floor(c/f); }
float gd(vec2 c,vec2 f,float s,vec2 d){ float an=H(wrap(c,f),s).x*TAU; return dot(vec2(cos(an),sin(an)),d); }
// gradient noise, about -1..1, period 1 in u when f is whole
float N(vec2 u,vec2 f,float s){
  vec2 p=u*f,i=floor(p),d=p-i,w=d*d*d*(d*(d*6.-15.)+10.);
  return 1.5*mix(mix(gd(i,f,s,d),gd(i+vec2(1,0),f,s,d-vec2(1,0)),w.x),mix(gd(i+vec2(0,1),f,s,d-vec2(0,1)),gd(i+vec2(1,1),f,s,d-vec2(1,1)),w.x),w.y);
}
float N(vec2 u,float f,float s){ return N(u,vec2(f),s); }
float F(vec2 u,vec2 f,int o,float s){ float v=0.,q=.5; for(int i=0;i<o;i++){ v+=N(u,f,s+float(i)*13.)*q; f*=2.; q*=.5; } return v; }
float F(vec2 u,float f,int o,float s){ return F(u,vec2(f),o,s); }
// ridged fbm 0..1
float R(vec2 u,vec2 f,int o,float s){ float v=0.,q=.5; for(int i=0;i<o;i++){ float n=1.-abs(N(u,f,s+float(i)*13.)); v+=n*n*q; f*=2.; q*=.5; } return v; }
float R(vec2 u,float f,int o,float s){ return R(u,vec2(f),o,s); }
// cells: returns (F1, F2), leaves nearest vector in wd and the cell's random in wi
vec2 wd; vec4 wi;
vec2 W(vec2 u,vec2 f,float j,float s){
  vec2 p=u*f,i=floor(p),q=p-i; float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec4 n=H(wrap(i+g,f),s); vec2 d=g+.5+(n.xy-.5)*j-q; float l=dot(d,d);
    if(l<a){ b=a;a=l;wd=-d;wi=n; } else if(l<b) b=l; }
  return sqrt(vec2(a,b));
}
// distance to the cell border (cell units); also sets wd, wi
float E(vec2 u,vec2 f,float j,float s){
  vec2 p=u*f,i=floor(p),q=p-i,n0=vec2(0),g0=vec2(0); float a=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec4 n=H(wrap(i+g,f),s); vec2 d=g+.5+(n.xy-.5)*j-q; float l=dot(d,d); if(l<a){a=l;n0=d;g0=g;wi=n;} }
  wd=-n0; a=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=g0+vec2(x,y); vec2 d=g+.5+(H(wrap(i+g,f),s).xy-.5)*j-q; vec2 e=d-n0; if(dot(e,e)>1e-5) a=min(a,dot(.5*(d+n0),normalize(e))); }
  return a;
}
// broken-stone facets: every cell is a randomly tilted plane, about -1..1
float P(vec2 u,vec2 f,float s){ W(u,f,1.,s); return (wi.z-.5)+dot(wd,(fract(wi.xy*7.3+wi.zw)-.5)*2.); }
// scattered stones: dome 0..1, wi = id
float S(vec2 u,vec2 f,float dens,float s){ vec2 e=W(u,f,.8,s); vec2 ce=(u*f-wd)/f; if(wi.z>dens*(.25+3.*ss(-.05,.6,F(ce,3.,3,s+50.)))) return 0.; float an=wi.w*TAU; vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*wd; q.x*=1.+wi.x*.8;
  float rad=.1+.34*wi.y*wi.y; return sqrt(clamp(1.-dot(q,q)/(rad*rad)*(1.+.35*N(u,f*3.,s+5.)),0.,1.))*rad*2.3; }
// strokes (blades, needles, straw). returns 0 or height .3..1; bi = id, bt = along 0..1, bs = across -1..1
vec4 bi; float bt,bs;
float B(vec2 u,vec2 f,float s,float len,float wid,float dir,float spread){
  vec2 p=u*f,i=floor(p),q=p-i; float z=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec4 n=H(wrap(i+g,f),s); vec2 d=q-g-n.xy; float an=dir+(n.z-.5)*spread; vec2 e=vec2(cos(an),sin(an));
    float t=dot(d,e)/len+.5, o=dot(d,vec2(-e.y,e.x))+(fract(n.w*9.7)-.5)*.5*t*t*len; float w=wid*(1.-.75*t*t);
    if(t>0.&&t<1.&&abs(o)<w){ float zz=.3+.7*n.w; if(zz>z){ z=zz; bi=vec4(n.zw,fract(n.xy*17.3)); bt=t; bs=o/w; } } }
  return z;
}
float sat(float x){ return clamp(x,0.,1.); }
float px(vec2 u,float s){ return H(floor(u*SIZE),s).x; }
`;

// long-grain timber around q (tile units, grain along v). returns tone 0..1 light->dark, writes wh (height, m), wk (knot), wc (checks)
const WOOD = /* glsl */`
float wh,wk,wc;
float wood(vec2 u,float id,float old){
  vec2 q=u+vec2(id*7.313,id*3.771);
  W(q,vec2(6.,2.),.9,12.); vec2 kd=wd*vec2(T/6.,T/2.); float has=step(.72,wi.z), kl=length(kd*vec2(1.,.55)); float kr=.008+.014*wi.w;
  wk=has*(1.-ss(kr*.75,kr,kl+N(q,60.,3.)*.0015));
  float bend=has*exp(-kl*kl/(kr*kr*7.))*sign(kd.x)*kr*1.5;
  float x=q.x*T-bend+F(q,vec2(3.,1.),2,31.)*.035+N(q,vec2(12.,3.),7.)*.004;
  float rings=x*62.+1.1*N(q,vec2(floor(11.*T),1.),17.)+.5*N(q,vec2(floor(29.*T),2.),18.); float g=fract(rings); g=ss(0.,.8,g)*(1.-ss(.86,1.,g)); g*=.25+.75*ss(-.5,.5,N(q,vec2(floor(8.*T),2.),24.));
  g=mix(g,.5+.5*sin(kl*1400.),wk);
  float fib=N(q,vec2(floor(260.*T),floor(7.*T)),5.)*.6+N(q,vec2(floor(130.*T),floor(4.*T)),6.)*.5;
  float pore=ss(.45,.95,N(q,vec2(floor(200.*T),floor(11.*T)),9.));
  vec2 cq=q; cq.x+=(N(q,vec2(floor(40.*T),floor(9.*T)),19.)*.0016+N(q,vec2(floor(90.*T),floor(40.*T)),20.)*.0007)/T; wc=0.;
  float b1=B(cq,vec2(floor(17.*T),floor(3.*T)),21.,1.1,.034,1.5708,.05); if(b1>0.&&bi.z<.2+.45*old) wc=1.-bs*bs;
  b1=B(cq,vec2(floor(34.*T),floor(7.*T)),22.,1.2,.036,1.5708,.05); if(b1>0.&&bi.z<.12+.4*old) wc=max(wc,.65*(1.-bs*bs)); wc*=ss(-.5,.3,N(q,vec2(5.,2.),23.)+old*.3);
  wh=-g*.00042*(.35+old*1.7)+fib*.00025*(1.+old*1.5)-pore*.0003-wc*.0035*(.4+old)+wk*.0008*old;
  return sat(g*.42+fib*.3+pore*.24+.2+.3*F(q,vec2(5.,2.),4,25.));
}
// boards across u: bd = distance to the long edge (m), be = to the end joint (m), bid
float bd,be,bid; vec2 bl;
void boards(vec2 u,float n){
  float x=u.x*n,i=floor(x); float w=T/n; vec4 r=H(vec2(i,3.),5.); x-=i;
  float v=fract(u.y+floor(r.x*4.)*.25); bid=i+floor(r.y*50.); bl=vec2((x-.5)*w,v*T);
  float wob=N(u,vec2(n,6.),41.)*.0016; bd=min(x,1.-x)*w+wob; be=min(v,1.-v)*T;
}
// two nails per board on the joists; returns head mask, ns = rust streak
float ns;
float nails(float n){ float w=T/n; vec2 p=vec2(abs(bl.x)-w*.29,mod(bl.y,.5)-.045); p.y=bl.y>T-.25?bl.y-(T-.045):p.y; float nh=H(vec2(bid*2.+step(0.,bl.x),floor(bl.y*2.+.1)),33.).x; ns=(exp(-abs(p.x)*380.)*exp(-abs(p.y)*(14.+30.*nh))+exp(-dot(p,p)*9e3)*.6)*nh*nh*1.2; return 1.-ss(.0036,.0046,length(p)); }
`;

const ROCK = /* glsl */`
// fractured stone relief in metres, f = big features per tile, amp in metres
float stone(vec2 u,float f,float amp,float s){
  vec2 w=u+vec2(F(u,f,3,s+1.),F(u,f,3,s+2.))*.22/f;
  float a=P(w,vec2(f),s+3.)*.55+P(w,vec2(f*2.),s+4.)*.3+P(w,vec2(f*5.),s+5.)*.13;
  return amp*(a+F(u,f,5,s+6.)*.7+(R(u,f*4.,4,s+7.)-.5)*.16);
}
float cracks(vec2 u,float f,float s){ vec2 w=u+vec2(F(u,f*2.,5,s+1.),F(u,f*2.,5,s+2.))*.5/f; float e=E(w,vec2(f),1.,s); float br=ss(-.05,.5,N(u,f*2.,s+9.)+.3*N(u,f*7.,s+10.)); return (1.-ss(.0,.006+.022*br,e))*br; }
float lichen(vec2 u,float f,float s,float d){ f*=2.; vec2 w=u+vec2(F(u,f*2.,4,s),F(u,f*2.,4,s+1.))*.42/f; vec2 e=W(w,vec2(f),1.,s+2.); float rd=.16+.36*wi.w*wi.w, q=e.x/rd; float col=ss(-.02,.4,F(u,3.,3,s+7.)+d*.5-.15); return step(wi.z,d*2.2*col)*(1.-ss(.8,1.,q+N(u,f*9.,s+6.)*.22))*(.62+.38*ss(.45,.85,q))*ss(-.65,.1,N(u,f*11.,s+4.)); }
`;

const PLANKS = (o) => /* glsl */`
  float n=10.; boards(u,n); float t=wood(u,bid,${o.old}); vec4 rb=H(vec2(bid,1.),9.);
  float nl=nails(n);
  ${o.body}
  float gap=1.-ss(.0015,.0042,bd), ge=1.-ss(.001,.003,be); gap=max(gap,ge);
  float edge=1.-ss(.0,${o.round},min(bd,be)-.003);
  h=wh-edge*edge*${o.wear}-gap*.018+(rb.x-.5)*.004+bl.x*(rb.y-.5)*.03;
  c=mix(c,c*vec3(.42,.36,.3),edge*edge*.7); c=mix(c,vec3(.012,.01,.008),gap);
  c=mix(c,#6b3a1e,sat(ns*.75)*(1.-gap)); c=mix(c,#4a3a30*(.7+.6*px(u,3.)),nl); m=nl*.35; h+=nl*.0012;
  r=mix(r,.62,nl); a=1.-gap*.8;`;

export const RECIPES = {
  sand: { tile: 2, size: 1024, relief: .03, glsl: `
    vec2 w=vec2(F(u,3.,3,2.),F(u,3.,3,3.))*.035; float und=F(u,2.,4,1.)*.014;
    float rp=sin((u.y*13.+u.x*2.+(w.x+w.y)*14.)*TAU); rp=rp*.5+.5; rp=pow(rp,1.5); float rm=ss(-.35,.4,F(u,2.,3,8.));
    float g=px(u,1.),g2=px(u,2.); float lump=F(u,40.,4,4.);
    h=und+rp*.0045*rm+lump*.0016+(g-.5)*.0007;
    c=mix(#dcc79c,#eadcba,sat(.5+F(u,4.,5,5.)*.9)); c=mix(c,#cbb083,(1.-rp)*rm*.28);
    c*=.9+.2*g; c=mix(c,#8d6f4a,step(.965,g2)*.55); c=mix(c,#fff6e2,step(g2,.06)*.5);
    float s=S(u,vec2(34.),.035,21.); if(s>0.){ vec3 sc=wi.w<.45?#f3e9d8:(wi.w<.7?#d9a98a:#a5917a); c=mix(c,sc*(.85+.2*N(u,180.,3.)),ss(0.,.12,s)); h+=s*.006; r=.6; }
    float q=S(u,vec2(90.),.07,22.); if(q>0.){ c=mix(c,wi.w<.6?#efe4cf:#97856c,.8); h+=q*.0016; }
    r=.93-.12*step(g2,.06); m=0.;` },
  wet_sand: { tile: 2, size: 1024, relief: .02, glsl: `
    float und=F(u,2.,4,1.)*.01; vec2 w=vec2(F(u,3.,3,2.),F(u,3.,3,3.))*.03; float rp=.5+.5*sin((u.y*9.+u.x*1.+(w.x+w.y)*12.)*TAU);
    float g=px(u,1.); h=und+rp*rp*.0035+F(u,30.,3,4.)*.0008+(g-.5)*.0003;
    c=mix(#9c8259,#b0966c,sat(.5+F(u,3.,5,5.)*.9))*(.9+.18*g); c=mix(c,#77603f,(1.-rp)*.25);
    float s=S(u,vec2(30.),.035,21.); if(s>0.){ c=mix(c,wi.w<.5?#e6d9c4:#6d5f50,ss(0.,.1,s)); h+=s*.007; }
    r=.3+.22*sat(.5+und*50.)+.1*rp+g*.06; if(s>0.) r=.25;` },
  black_sand: { tile: 2, size: 1024, relief: .03, glsl: `
    vec2 w=vec2(F(u,3.,3,2.),F(u,3.,3,3.))*.035; float und=F(u,2.,4,1.)*.014; float rp=pow(.5+.5*sin((u.y*12.+u.x*3.+(w.x+w.y)*14.)*TAU),1.5); float rm=ss(-.3,.4,F(u,2.,3,8.));
    float g=px(u,1.),g2=px(u,2.); h=und+rp*.004*rm+F(u,40.,4,4.)*.0016+(g-.5)*.0008;
    c=mix(#24211f,#3a3532,sat(.5+F(u,4.,5,5.)))*(.7+.6*g); c=mix(c,#6d6256,rp*rm*.14); c=mix(c,#8f8472,step(.975,g2)*.6); c=mix(c,#5e5a2e,step(g2,.012)*.8);
    float s=S(u,vec2(32.),.09,21.); if(s>0.){ c=mix(c,wi.w<.75?#1c1a1a:#5b4a42,ss(0.,.1,s)); c*=.8+.4*px(u,5.); h+=s*.008; }
    r=.82-.35*step(.93,g)*step(.5,g2);` },
  rock: { tile: 3, size: 1024, relief: .2, glsl: `
    float s=stone(u,3.,.09,1.),ck=cracks(u,3.,40.); float gr=F(u,48.,5,50.); h=s-ck*.016+gr*.0045-ss(.35,.8,F(u,26.,4,51.))*.005;
    float t=sat(.5+F(u,3.,6,20.)*.95); c=mix(#6d655a,#a0947f,t); c=mix(c,#857468,ss(.1,.6,F(u,5.,4,22.))*.6); c=mix(c,#4f4a44,ss(.15,.6,F(u,9.,4,23.))*.5);
    c*=.84+.2*px(u,3.)+.3*gr; c*=1.+s*4.; c=mix(c,#b5aa95,ss(.2,.7,F(u,11.,5,24.))*.35); c=mix(c,#3b352d,ck*.7);
    float l=lichen(u,7.,60.,.3); vec3 lc=fract(wi.x*7.)<.82?#a5a68e:#a08250; c=mix(c,lc,l*.7); h+=l*.001; r=.86+.08*N(u,30.,7.)+l*.05;` },
  cliff: { tile: 4, size: 1024, relief: .3, glsl: `
    float y=u.y*9.+F(u,2.,4,2.)*.9+P(u,vec2(5.),3.)*.3; float b=floor(y),f=y-b; b=mod(b,9.); vec4 q=H(vec2(b,4.),6.);
    float led=ss(0.,.1+.12*q.x,f+N(u,30.,32.)*.04)*(1.-ss(.6,1.,f)*.6); float vs=E(u+vec2(b*.37+F(u,6.,5,8.)*.06,F(u,7.,4,18.)*.04),vec2(5.,9.),.9,b+30.); float vj=(1.-ss(.0,.022,vs))*ss(-.35,.25,N(u,9.,31.));
    h=led*.085*q.x*q.x+led*.01+q.y*.05+stone(u,4.,.085,10.)-vj*.014+F(u,50.,5,50.)*.005-ss(.3,.8,F(u,22.,4,51.))*.009; h+=(.5+.5*sin(y*TAU*4.+F(u,8.,3,9.)*4.))*.004;
    c=mix(#8f7f68,#b8a688,q.z); c=mix(c,#6f6558,q.w*.6); c=mix(c,#a77c55,ss(.05,.6,F(u,vec2(4.,8.),4,21.))*.45); c*=.85+.3*sat(.5+F(u,12.,5,22.))+.1*(px(u,3.)-.5);
    c=mix(c,#453d33,ss(.15,.7,F(u,vec2(14.,2.),4,24.))*.55); c=mix(c,c*.6,(1.-ss(0.,.1,f))*.8*q.x); c*=1.-vj*.35; c*=1.+F(u,34.,5,25.)*.35;
    float l=lichen(u,9.,60.,.22); c=mix(c,#9fa282,l*.6); r=.9+.06*N(u,30.,7.);` },
  granite: { tile: 2, size: 1024, relief: .07, glsl: `
    h=F(u,2.,5,1.)*.03+P(u+F(u,6.,3,3.)*.02,vec2(3.),2.)*.012; float ck=cracks(u,2.,40.); h-=ck*.012;
    W(u+N(u,90.,8.)*.004,vec2(150.),1.,5.); float id=wi.z; vec3 k1=id<.42?#a9a9a8:(id<.68?#8b8e93:(id<.82?#c6bdb3:(id<.93?#4a4b4f:#2a2b2e)));
    W(u+N(u,60.,9.)*.006,vec2(64.),1.,6.); vec3 k2=wi.z<.3?#bdb0a7:(wi.z<.75?#96999d:#5d6066); c=mix(k1,k2,.42); h+=(id-.5)*.0007;
    c*=.86+.3*sat(.5+F(u,3.,5,20.)); c=mix(c,#6f6a60,ss(.1,.6,F(u,4.,4,21.))*.4); c=mix(c,#3a3834,ck*.8);
    float l=lichen(u,6.,60.,.35); c=mix(c,wi.w<.55?#a8ad96:(wi.x<.85?#5c6152:#9c8350),l*.7); h+=l*.0012; r=.74+.14*N(u,20.,7.)+l*.12;` },
  basalt: { tile: 2, size: 1024, relief: .12, glsl: `
    float s=stone(u,3.,.05,1.); vec2 e=W(u+N(u,30.,3.)*.006,vec2(48.),1.,7.); float pit=step(wi.z,.4)*(1.-ss(.6,1.,e.x/(.1+.3*wi.w))); vec2 e2=W(u,vec2(120.),1.,8.); float p2=step(wi.z,.45)*(1.-ss(.6,1.,e2.x/(.15+.25*wi.w)));
    pit*=ss(-.3,.3,F(u,4.,3,9.)+.1); h=s-pit*.007-p2*.0022-cracks(u,3.,40.)*.014+F(u,50.,3,50.)*.0015;
    c=mix(#2b2928,#4a4643,sat(.5+F(u,4.,6,20.))); c=mix(c,#5e4438,ss(.1,.6,F(u,5.,4,22.))*.55); c*=.75+.5*px(u,3.)*.7; c*=1.-pit*.55-p2*.3; c*=1.+s*5.;
    float l=lichen(u,8.,60.,.14); c=mix(c,#7f806d,l*.5); r=.8+.1*N(u,20.,7.);` },
  soil: { tile: 2, size: 1024, relief: .05, glsl: `
    float a=F(u,4.,6,1.); vec2 e=W(u+F(u,20.,3,3.)*.02,vec2(34.),1.,4.); float cl=(1.-e.x)*wi.z; vec2 e2=W(u,vec2(90.),1.,5.); float cl2=(1.-e2.x)*wi.z;
    h=a*.025+cl*.011+cl2*.004+(px(u,1.)-.5)*.001; c=mix(#40342a,#6e5a45,sat(.5+a*.8)); c*=.7+.4*cl+.3*cl2+.15*px(u,2.); c=mix(c,#877459,ss(.2,.7,F(u,7.,4,9.))*.3);
    float s=S(u,vec2(22.),.13,21.); if(s>0.){ c=mix(c,mix(#7d766a,#a2947e,wi.w)*(.85+.2*N(u,90.,3.)),ss(0.,.1,s)); h+=s*.016; }
    float b=B(u,vec2(16.),31.,1.1,.035,0.,TAU); if(b>0.&&bi.y>.45){ c=mix(c,mix(#8f7348,#59402a,bi.z),.85); h+=.003; } r=.94;` },
  mud: { tile: 2, size: 1024, relief: .04, glsl: `
    float a=F(u,3.,5,1.); vec2 w=u+vec2(F(u,8.,3,2.),F(u,8.,3,3.))*.04; float e=E(w,vec2(9.),.95,4.); float dry=ss(-.1,.35,a); float ck=(1.-ss(0.,.05,e))*dry;
    float pd=1.-ss(-.42,-.2,a); h=max(a,-.32)*.03-ck*.012+ss(0.,.3,e)*.004*dry+F(u,40.,3,6.)*.0016*(1.-pd);
    c=mix(#362b1d,#63523a,sat(.45+a*.8+dry*.1)); c*=.88+.2*sat(.5+F(u,24.,4,7.)); c=mix(c,#20180f,ck*.85); c=mix(c,#41432a,ss(.05,.5,F(u,5.,4,8.))*.4); c*=1.-pd*.35;
    float b=B(u,vec2(9.),31.,.9,.05,0.,TAU); if(b>0.&&bi.y>.72&&pd<.5){ c=mix(c,#6e5836,.7); h+=.003; }
    r=mix(.42+.3*dry,.07,pd)+.08*N(u,30.,9.)*(1.-pd);` },
  grass: { tile: 2, size: 1024, relief: .06, glsl: `
    float a=F(u,3.,5,1.),pt=sat(.5+F(u,2.,5,9.)*1.1); h=a*.02; c=mix(#2f3018,#4d4c28,sat(.5+F(u,20.,3,2.))); r=.95;
    for(int i=0;i<6;i++){ float q=float(i); vec2 f=vec2(30.+q*3.); float b=B(u,f,40.+q*7.,1.7,.17-.012*q,q*1.05+F(u,4.,2,14.)*1.5,2.6);
      if(b>0.){ vec3 gc=mix(#4f6b2c,#8fa552,bi.x); gc=mix(gc,#a99a5c,step(1.-.22*(1.-pt),bi.y)*.75); gc=mix(gc,#6b8f3c,pt*.45); gc*=(.62+.08*q)*(.65+.45*bt)*(1.-.22*abs(bs))*(1.+.12*step(0.,bs)); c=gc; h=a*.02+.006+.006*q*b+.005*bt-.0012*bs*bs; r=.68; } }
    c*=.78+.4*pt;` },
  snow: { tile: 3, size: 1024, relief: .06, glsl: `
    float a=F(u,2.,4,1.)*.03; vec2 w=u+vec2(F(u,3.,3,2.),F(u,3.,3,3.))*.07; float sa=R(w,vec2(3.,9.),4,4.); float ms=ss(-.2,.5,F(u,2.,3,6.));
    float g=px(u,1.); h=a+sa*.014*ms+F(u,30.,4,7.)*.0025+(g-.5)*.0011; c=mix(#e6edf5,#f7f9fb,sat(.4+sa*.7+a*8.)); c=mix(c,#d3e0ee,ss(.2,.7,.5-sa)*.5); c*=.97+.03*g; r=.72-.4*step(.985,px(u,2.))+.08*N(u,40.,8.);` },
  ice: { tile: 3, size: 1024, relief: .02, glsl: `
    float a=F(u,2.,5,1.); vec2 w=u+vec2(F(u,3.,4,2.),F(u,3.,4,3.))*.06; float e=E(w,vec2(3.),1.,4.),e2=E(w+.31,vec2(7.),1.,5.); float ck=exp(-e*170.)+.5*exp(-e2*130.)*ss(-.2,.4,N(u,3.,6.)); float hz=exp(-e*9.)*.3*ss(-.5,.4,F(u,9.,4,15.));
    W(u,vec2(50.),1.,7.); float bub=step(wi.z,.22*ss(-.1,.5,N(u,4.,9.)))*(1.-ss(.1,.22,length(wd)));
    c=mix(#4e8ca3,#a7d2df,sat(.45+a*.9)); c=mix(c,#e8f5f8,sat(ck*.8+hz+bub*.7)); float fr=ss(.1,.65,F(u,4.,6,11.)); c=mix(c,#eef5f9,fr*.75);
    h=a*.006-ck*.0015+fr*.0015+F(u,60.,3,12.)*.0004*(.3+fr*2.); r=.07+.45*fr+.25*sat(ck)+.04*N(u,20.,13.);` },
  moss: { tile: 1, size: 1024, relief: .05, glsl: `
    float a=F(u,3.,5,1.); vec2 e=W(u+vec2(F(u,9.,3,3.),F(u,9.,3,4.))*.03,vec2(9.),1.,5.); float cu=sqrt(sat(1.-e.x*e.x*1.3)); h=a*.014+cu*.02; vec3 b0=mix(#2f3b17,#56702a,sat(cu*.8+a*.5)); c=b0*.75; r=.96;
    for(int i=0;i<3;i++){ float q=float(i); float b=B(u,vec2(74.+q*9.),20.+q*5.,1.2,.15,q*2.,TAU); if(b>0.){ c=mix(b0,#8fa544,bi.x*.55+.1*q)*(.62+.6*bt)*(1.-.25*abs(bs)); h=a*.014+cu*.02+.0025*q*b+.0015*bt; } }
    c=mix(c,#8a7a3e,ss(.25,.7,F(u,5.,4,8.))*.4);` },
  bark: { tile: 1, size: 1024, relief: .05, glsl: `
    vec2 w=u+vec2(F(u,vec2(5.,3.),4,1.)*.045,F(u,vec2(6.,4.),3,2.)*.05); w.y+=N(u,vec2(23.,5.),14.)*.05; w.x+=N(u,vec2(20.,14.),15.)*.012; float e=E(w,vec2(9.,2.),.95,3.); float id=wi.z,id2=wi.w; float fl=R(u+id,vec2(26.,6.),4,5.); float pl=ss(.0,.2,e+(fl-.5)*.09);
    h=pl*.013+id*.004*pl+fl*.007*pl+F(u,40.,3,6.)*.0014; float strat=.5+.5*sin((id2*3.+u.y*24.+F(u,8.,3,7.)*2.)*TAU*.5); h+=strat*.0012*pl;
    c=mix(#46382b,mix(#6d5a49,#91806d,id),sat(pl*(.6+.5*fl))); c=mix(c,#a39583,ss(.55,.9,fl)*pl*.35); c*=.86+.26*px(u,3.)*.6+.1*N(u,vec2(90.,20.),4.); c=mix(c,#5b6638,ss(.15,.6,F(u,4.,4,9.))*.45*pl); r=.93;` },
  palm_bark: { tile: 1, size: 1024, relief: .03, glsl: `
    float y=u.y*14.+F(u,vec2(3.,2.),3,1.)*.45+N(u,vec2(11.,1.),2.)*.08; float b=floor(y),f=y-b; b=mod(b,14.); vec4 q=H(vec2(b,2.),4.); float lip=ss(0.,.1,f)*(1.-ss(.1,1.,f)*.75);
    float fib=N(u,vec2(120.,9.),5.)*.6+N(u,vec2(240.,16.),6.)*.4; float sp=1.-abs(N(u+b*.17,vec2(16.,3.),7.)); sp=ss(.93,1.,sp);
    h=lip*.011*(.6+.6*q.x)+fib*.0013-sp*.006+F(u,20.,3,8.)*.0015; c=mix(#7d6b55,#ab9a82,sat(q.y*.6+.3+fib*.35)); c=mix(c,#4d3d2d,(1.-ss(0.,.13,f))*.85); c=mix(c,#c0b39c,ss(.08,.2,f)*(1.-ss(.2,.4,f))*.35); c=mix(c,#2f2318,sp*.8); c*=.8+.4*sat(.5+F(u,3.,5,9.)); c=mix(c,#878d73,ss(.2,.6,F(u,4.,4,10.))*.35); r=.9;` },
  leaf: { tile: .25, size: 512, relief: .003, glsl: `
    float sx=abs(fract(u.x)-.5)*2.; float mid=1.-ss(0.,.05,sx); float sv=abs(fract(u.y*4.-sx*1.1)-.5)*2.; float side=1.-ss(0.,.1,sv*(.6+sx)); float e=E(u,vec2(26.),.95,4.); float ven=1.-ss(0.,.09,e);
    h=-(side*.0006+mid*.001)-ven*.00012+sv*.0009*(1.-mid)+N(u,30.,3.)*.00008; c=mix(#38592a,#64853f,sat(.5+F(u,3.,4,1.)*.8)); c*=.88+.12*sv; c=mix(c,#a3b272,max(mid*.75,side*.5)); c=mix(c,#6b9443,ven*.25); c=mix(c,#8d8d3e,ss(.35,.8,F(u,5.,4,2.))*.5); r=.42+.14*ven+.1*N(u,20.,5.);` },
  palm_frond: { tile: .5, size: 512, relief: .008, glsl: `
    float n=14.,x=u.x*n,i=floor(x),f=x-i; vec4 q=H(vec2(i,1.),2.); float pl=1.-abs(f-.5)*2.; float rib=1.-ss(0.,.09,abs(f-.5)); float line=.5+.5*sin(u.x*n*9.*TAU);
    h=pl*.006-ss(.9,1.,1.-pl)*.004+line*.00016+rib*.0006; c=mix(#3d5f28,#7c9548,sat(q.x*.5+.25+F(u,vec2(6.,2.),4,3.)*.6)); c*=.6+.45*ss(0.,.35,pl); c=mix(c,#b7bd63,rib*.55); c*=.93+.1*line; c=mix(c,#a98f4b,ss(.4,.8,F(u,vec2(14.,3.),4,5.)+q.y*.2)*.7); r=.46+.1*N(u,30.,6.);` },
  pine_needles: { tile: .5, size: 512, relief: .03, glsl: `
    c=#1d2013; h=0.; r=.8; for(int i=0;i<6;i++){ float q=float(i); float b=B(u,vec2(9.+q),10.+q*9.,2.,.06,q*1.05,1.6); if(b>0.){ c=mix(#2f5233,#5f8850,bi.x)*(.5+.12*q)*(1.-.4*abs(bs)); c=mix(c,#8fae9f*(.5+.1*q),step(abs(abs(bs)-.45),.13)*.3); c=mix(c,#8a6a3c*(.5+.1*q),step(.94,bi.z)); h=.003*q*b+.0012*(1.-bs*bs); r=.5; } } h+=F(u,3.,4,3.)*.004;` },
  planks: { tile: 2, size: 1024, relief: .03, wood: 1, glsl: PLANKS({ old: '.25', round: '.007', wear: '.0028', body: `
    c=mix(#c39a68,#7d5432,t); c=mix(c,c*mix(#d8b48a,#8d6a4c,rb.z)*2.,.42); c=mix(c,#4a2c18,wk*.75); c*=1.-wc*.6; c*=.9+.24*sat(.5+F(u,3.,5,50.)); r=.68+.12*t;` }) },
  old_planks: { tile: 2, size: 1024, relief: .03, wood: 1, glsl: PLANKS({ old: '1.', round: '.014', wear: '.007', body: `
    c=mix(#b0a697,#675a4c,t); c=mix(c,#8b6a49,ss(-.1,.6,F(u+rb.xy,vec2(7.,3.),4,51.))*.42+rb.z*.2); c*=.72+.5*rb.w; c=mix(c,#3d2f24,wk*.6); c*=1.-wc*.8; c=mix(c,#5f6a45,ss(.1,.6,F(u,4.,5,52.)+(1.-ss(0.,.03,bd))*.35)*.45); c*=.82+.34*sat(.5+F(u,3.,5,50.)); r=.9;` }) },
  painted_wood: { tile: 2, size: 1024, relief: .03, wood: 1, paint: 0xb8503c, glsl: PLANKS({ old: '.8', round: '.009', wear: '.004', body: `
    vec3 wd0=mix(#a89a86,#66584a,t)*(1.-wc*.7); float wearn=F(u+rb.xy,vec2(10.,4.),5,60.)+N(u,vec2(90.,12.),61.)*.22+wc*.7+(1.-ss(0.,.012,min(bd,be)))*.55+wk*.25; float ch=ss(.36,.41,wearn), lip=ss(.27,.36,wearn)-ch;
    float dirt=sat(.5+F(u,vec2(6.,3.),5,62.)); vec3 pt=vec3(.86)*(.72+.34*dirt)*(.93+.14*rb.x)*(.96+.08*N(u,vec2(180.,8.),63.)); k=1.-ch; c=mix(pt*(1.+lip*.12),wd0,ch); c=mix(c,c*#8f8069*1.6,ss(.1,.6,F(u,vec2(16.,2.),4,64.))*.35);
    wh=mix(wh*.35+.0009+lip*.0003,wh,ch); float al=ss(.965,1.,1.-abs(N(u+rb.yx,vec2(40.,18.),65.)))*(1.-ch); wh-=al*.0005; c*=1.-al*.3; r=mix(.46+.2*dirt,.9,ch);` }) },
  // plain timber without board joints: for beams, posts and boards modelled one by one. Grain along v.
  wood: { tile: 1, size: 1024, relief: .01, wood: 1, jitter: 1, glsl: `float t=wood(u,1.,.3); c=mix(#c09663,#7a5231,t); c=mix(c,#4a2c18,wk*.75); c*=1.-wc*.6; c*=.86+.28*sat(.5+F(u,3.,5,50.)); h=wh+F(u,vec2(5.,2.),3,2.)*.0015; r=.68+.12*t;` },
  old_wood: { tile: 1, size: 1024, relief: .01, wood: 1, jitter: 1, glsl: `float t=wood(u,1.,1.); c=mix(#aea393,#62554a,t); c=mix(c,#8b6a49,ss(-.1,.6,F(u,vec2(5.,2.),4,51.))*.45); c=mix(c,#3d2f24,wk*.6); c*=1.-wc*.8; c=mix(c,#5f6a45,ss(.15,.6,F(u,4.,5,52.))*.35); c*=.8+.36*sat(.5+F(u,3.,5,50.)); h=wh*1.3+F(u,vec2(5.,2.),3,2.)*.003; r=.9;` },
  painted: { tile: 1, size: 1024, relief: .01, wood: 1, jitter: 1, paint: 0xb8503c, glsl: `float t=wood(u,1.,.8); vec3 w0=mix(#a89a86,#66584a,t)*(1.-wc*.7); float q=F(u,vec2(7.,4.),5,60.)+N(u,vec2(50.,10.),61.)*.22+wc*.7+wk*.2; float ch=ss(.42,.46,q),lip=ss(.33,.42,q)-ch; float dirt=sat(.5+F(u,vec2(5.,3.),5,62.));
    k=1.-ch; c=mix(vec3(.86)*(.74+.32*dirt)*(1.+lip*.12),w0,ch); c=mix(c,c*#8f8069*1.6,ss(.1,.6,F(u,vec2(12.,2.),4,64.))*.3); h=mix(wh*.35+.0009+lip*.0003,wh,ch); r=mix(.46+.2*dirt,.9,ch);` },
  thatch: { tile: 1, size: 1024, relief: .08, glsl: `
    float y=u.y*4.+N(u,vec2(9.,1.),1.)*.12+N(u,vec2(40.,1.),2.)*.1; float f=y-floor(y); h=(1.-f)*.03; c=#3a2c18; r=.92; float sh=.45+.55*ss(0.,.3,1.-f);
    for(int i=0;i<5;i++){ float q=float(i); float b=B(u,vec2(30.+q*4.),10.+q*9.,2.,.1,1.5708,.55); if(b>0.){ c=mix(#8a7042,#e0c68c,bi.x); c=mix(c,#8d8674,bi.z*.55); c*=(.58+.11*q)*(1.-.35*bs*bs); h=(1.-f)*.03+.0035*q*b+.002*(1.-bs*bs); } }
    c*=sh*(.8+.4*sat(.5+F(u,3.,4,9.)));` },
  rope: { tile: .2, size: 512, relief: .02, glsl: `
    float x=(u.x*6.+u.y*4.); float f=fract(x),i=mod(floor(x),2.); float st=sqrt(sat(1.-pow(abs(f-.5)*2.,2.))); float y2=fract(u.y*30.-u.x*18.+f*1.5); float yarn=sqrt(sat(1.-pow(abs(y2-.5)*2.,2.)));
    float fb=N(u,vec2(90.,60.),1.)*.5+N(u+f*.1,vec2(160.,120.),2.)*.5; h=st*.009+yarn*.0016+fb*.0005; c=mix(#8d7347,#cdb381,sat(yarn*.5+.3+fb*.3)); c*=.42+.6*ss(0.,.65,st); c*=.72+.3*ss(0.,.5,yarn); c*=.85+.3*sat(.5+F(u,2.,4,4.)); r=.95;` },
  canvas: { tile: .25, size: 512, relief: .002, glsl: `
    vec2 p=u*96.; vec2 i=floor(p),f=p-i-.5; float od=mod(i.x+i.y,2.); float ty=N(u,vec2(96.,9.),2.)*.12,tx=N(u,vec2(9.,96.),3.)*.12; float wa=sqrt(sat(1.-pow((f.x+ty)*1.95,2.)))*(.6+.4*cos(f.y*3.14)); float we=sqrt(sat(1.-pow((f.y+tx)*1.95,2.)))*(.6+.4*cos(f.x*3.14)); float z=od>.5?max(wa,we*.55):max(we,wa*.55);
    h=z*.0006+F(u,3.,3,4.)*.0006; c=mix(#a89c80,#e2d8bf,z); c*=.92+.1*H(vec2(i.x,1.),5.).x+.06*H(vec2(i.y,2.),6.).x; c=mix(c,#b7a27a,ss(.0,.7,F(u,2.,4,7.))*.25); r=.94;` },
  rust: { tile: 1, size: 1024, relief: .008, glsl: `
    float a=F(u,3.,6,1.); float fk=ss(.02,.1,a+N(u,24.,2.)*.12); float g=F(u,30.,4,3.); vec2 e=W(u,vec2(60.),1.,4.); float pit=step(wi.z,.35)*(1.-ss(.1,.4,e.x)); h=a*.002+fk*.0014+g*.0009-pit*.0012+(px(u,1.)-.5)*.0003;
    c=mix(#4a2616,#8f4a22,sat(.5+g)); c=mix(c,#b9692c,ss(.1,.6,F(u,7.,5,5.))*.7); c=mix(c,#2d1d18,ss(.15,.6,F(u,6.,5,6.))*.6); c=mix(c,#6d3d28,fk*.5); c*=.8+.4*px(u,2.); c*=1.-pit*.4; m=.12; r=.9-.12*fk;` },
  iron: { tile: 1, size: 1024, relief: .006, glsl: `
    vec2 e=W(u+N(u,9.,1.)*.02,vec2(17.),1.,2.); h=e.x*e.x*.0022+F(u,5.,5,3.)*.0016+N(u,150.,4.)*.00012; float rs=ss(.18,.5,F(u,5.,6,5.)+N(u,40.,6.)*.1); float sc=ss(.985,1.,1.-abs(N(u,vec2(5.,60.),7.)));
    c=mix(#4b4d50,#6d7073,sat(.5+F(u,7.,5,8.))); c=mix(c,#8d9094,sc*.5); c=mix(c,mix(#59301c,#8c4b25,px(u,2.)),rs*.85); h+=rs*.0005*px(u,3.); m=1.-rs*.85; r=mix(.5+.16*F(u,12.,4,9.),.92,rs);` },
  brass: { tile: 1, size: 512, relief: .002, glsl: `
    float t=ss(-.1,.6,F(u,4.,6,1.)); float sc=ss(.97,1.,1.-abs(N(u,vec2(4.,90.),7.)))*.5+ss(.98,1.,1.-abs(N(u,vec2(70.,6.),8.)))*.5; h=F(u,6.,4,3.)*.0007-sc*.0001; c=mix(#d9b160,#8f6c34,t*.75); c=mix(c,#5b4a2c,ss(.35,.8,F(u,9.,5,4.))*.6); c=mix(c,#efd08a,sc*.5); m=1.-.2*t; r=.24+.26*t+.1*F(u,30.,3,5.)+sc*.12;` },
  copper: { tile: 1, size: 512, relief: .003, glsl: `
    float t=F(u,3.,6,1.); float v=ss(.1,.5,t+F(u,vec2(22.,9.),4,2.)*.45); h=F(u,6.,4,3.)*.0008+v*.0005*(.5+px(u,1.)); c=mix(#c98562,#8a4f35,sat(.5+F(u,6.,5,4.))); c=mix(c,#5b3426,ss(-.1,.2,t)*.5); c=mix(c,mix(#4f8f7c,#8cc0a8,sat(.5+F(u,16.,4,5.))),v); m=1.-v*.95; r=mix(.3+.12*F(u,20.,3,6.),.86,v);` },
  roof_tile: { tile: 2, size: 1024, relief: .09, glsl: `
    vec2 p=u*vec2(8.,8.); float j=floor(p.y); float i=floor(p.x); vec4 q=H(wrap(vec2(i,j),vec2(8.)),3.); float fx=p.x-i, fy=p.y-j; fy+=(q.x-.5)*.05; fx+=(q.y-.5)*.02*fy;
    float pan=.5-.5*cos(fx*TAU); float rx=(fx-.8)/.2; float roll=sqrt(sat(1.-rx*rx)); float px0=(fx-.3)/.32; float prof=roll*.042+min(px0*px0,1.)*.013; float ov=1.-fy; h=prof+ov*.022+q.z*.004; h+=F(u,30.,4,4.)*.0009; float lip=1.-ss(0.,.07,fy); h-=lip*.016; float sd=1.-ss(0.,.035,min(fx,1.-fx));
    h-=sd*.008; c=mix(#39434d,#64707b,q.w); c*=.84+.32*sat(.5+F(u,5.,5,5.)); c=mix(c,#7d7a70,ss(.1,.6,F(u,9.,5,6.))*.3); c*=1.-.6*max(lip,sd); float ms=ss(.22,.55,F(u,5.,5,8.)+lip*.12+sd*.1); c=mix(c,#5f6b3a,ms*.6); r=mix(.44+.2*sat(.5+F(u,8.,4,9.)),.95,ms);` },
  stone_block: { tile: 2.4, size: 1024, relief: .06, glsl: `
    float row=floor(u.y*8.); vec4 rr=H(vec2(row,1.),2.); float nx=rr.x<.5?4.:5.; float x=u.x*nx+rr.y; float i=floor(x); vec4 q=H(vec2(mod(i,nx),row),3.); vec2 f=vec2(x-i,fract(u.y*8.)); vec2 sz=vec2(T/nx,T/8.); vec2 d2=min(f,1.-f)*sz; d2+=vec2(N(u,18.,4.),N(u,18.,5.))*.004; float d=min(d2.x,d2.y); vec2 cr=max(.03-d2,0.); d=min(d,.03-length(cr));
    float jn=1.-ss(.005,.011,d), ed=1.-ss(.006,.03,d); vec2 uo=u+q.xy; float tool=N(uo,vec2(90.,20.),6.)*.5+F(uo,24.,4,7.); h=(1.-jn)*.024-ed*ed*.007+q.z*.008+F(uo,6.,4,8.)*.009+tool*.0024+(f.x-.5)*(q.w-.5)*.012; h-=ss(.55,.8,F(uo,8.,3,9.))*.01;
    c=mix(#77726a,#a39c8d,q.w); c=mix(c,#8d7d68,q.x*.45); c*=.84+.34*sat(.5+F(uo,5.,6,10.)); c*=.93+.14*px(u,1.); c=mix(c,#5b564c*(.8+.3*px(u,2.)),jn); c=mix(c,#4e5a34,ss(.0,.5,F(u,4.,5,12.)+jn*.25-.1)*.5*(jn*.6+.4)); c*=1.-ed*.18; float l=lichen(u,9.,60.,.2); c=mix(c,#b2b19b,l*.5*(1.-jn)); r=.88;` },
  cobble: { tile: 2, size: 1024, relief: .06, glsl: `
    vec2 w=u+vec2(F(u,4.,3,1.),F(u,4.,3,2.))*.012; vec2 sv=vec2(16.); vec2 p=w*sv; p.x+=mod(floor(p.y),2.)*.5; vec2 i=floor(p); vec4 q=H(wrap(i,sv),4.); vec2 f=p-i-.5; f+=(q.xy-.5)*.035; float an=(q.z-.5)*.11; f=mat2(cos(an),-sin(an),sin(an),cos(an))*f; vec2 hs=vec2(.49,.485)-q.wx*.035; vec2 z=max(abs(f)-hs+.17,0.); float d=.17-length(z)+N(u,40.,5.)*.022;
    float st=ss(0.,.03,d); float dm=1.-pow(1.-sat(d/.42),2.6); h=st*(.012+dm*.02+q.w*.007)+F(u+q.xy,14.,4,6.)*.0035*st+(px(u,1.)-.5)*.0006; vec3 jc=mix(#5d5342,#857862,px(u,2.)); c=mix(#5f5d5b,#918b82,q.x); c=mix(c,#7d6a5a,step(.75,q.y)*.6); c=mix(c,#4a4d52,step(q.y,.25)*.6); c*=.85+.3*sat(.5+F(u+q.xy,10.,5,7.))+.1*N(u,150.,8.); c=mix(jc,c,st); c=mix(c,#4d5a2f,(1.-st)*ss(-.1,.4,F(u,4.,4,9.))*.7);
    r=mix(.95,.62-.14*dm+.1*N(u,30.,10.),st); a=mix(.6,1.,st);` },
  plaster: { tile: 2, size: 1024, relief: .015, glsl: `
    float tr=F(u+N(u,4.,1.)*.03,vec2(7.,11.),5,2.); h=tr*.0035+F(u,60.,3,3.)*.0006; float e=E(u+vec2(F(u,8.,4,4.),F(u,8.,4,5.))*.05,vec2(3.),1.,6.); float ck=(1.-ss(0.,.007,e))*ss(0.,.4,N(u,3.,7.)+.1); h-=ck*.003; float ps=ss(.47,.5,F(u,3.,6,8.)); h-=ps*.005;
    c=mix(#cfc2a8,#e6dcc8,sat(.5+F(u,3.,6,9.))); c*=.95+.08*tr; c=mix(c,#a3947a,ss(.05,.7,F(u,vec2(9.,2.),5,10.))*.4); c=mix(c,#6d6250,ck*.75); c=mix(c,#a08e74*(.8+.3*px(u,1.)),ps); k=1.-ps; r=.9;` },
  paper: { tile: .5, size: 512, relief: .0008, glsl: `
    c=mix(#e9d9b6,#f8eed6,sat(.5+F(u,5.,5,1.))); h=F(u,8.,4,2.)*.00015; for(int i=0;i<3;i++){ float q=float(i); float b=B(u,vec2(9.+q*4.),10.+q*7.,1.8,.012,q*2.,TAU); if(b>0.){ c=mix(c,bi.z<.75?#fffaf0:#b99f72,.5); h+=.00012; } } c*=.97+.04*N(u,120.,4.); r=.85;` },
  glass: { tile: 1, size: 512, relief: .002, glsl: `
    float s=ss(.1,.7,F(u,3.,5,1.)); W(u,vec2(20.),1.,3.); float b=step(wi.z,.1)*(1.-ss(.08,.12,length(wd))); h=F(u,3.,3,4.)*.0016+b*.0003; c=mix(#cfe6e4,#e8f1ec,s); r=.03+.16*s+.05*sat(F(u,vec2(30.,3.),4,5.));` },
};
export const NAMES = Object.keys(RECIPES);

const hex = s => s.replace(/#([0-9a-f]{6})\b/g, (_, x) => 'vec3(' + [0, 2, 4].map(i => { const v = parseInt(x.slice(i, i + 2), 16) / 255; return (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).toFixed(5); }).join(',') + ')');

// One packed integer output on purpose: ANGLE/D3D compiles multi-output shaders a second time, on the main thread, at
// the first draw. With one output everything is compiled ahead on driver threads.
const PACK = 'o=uvec4(floatBitsToUint(h),packUnorm2x16(sqrt(clamp(c.rg,0.,1.))),packUnorm2x16(vec2(sqrt(clamp(c.b,0.,1.)),k)),uint(clamp(r,.03,1.)*1023.+.5)|(uint(clamp(m,0.,1.)*1023.+.5)<<10)|(uint(clamp(a,0.,1.)*1023.+.5)<<20));';
export const NOISE_SHADER = `precision highp float; precision highp int; out vec4 o; in vec2 vP;
#define SIZE 256.
${GLSL_NOISE} void main(){ vec2 u=vP; o=clamp(.5+.75*vec4(F(u,4.,6,1.),F(u,4.,6,2.),F(u,3.,5,3.),F(u,6.,5,4.)),0.,1.); }`;
export const recipeShader = (name) => {
  const s = RECIPES[name];
  return `precision highp float; precision highp int;
out highp uvec4 o; in vec2 vP;
#define T float(${s.tile})
#define SIZE ${s.size.toFixed(1)}
${GLSL_NOISE}${hex(s.wood ? WOOD : /stone\(|cracks\(|lichen\(/.test(s.glsl) ? ROCK : '')}
void main(){ vec2 u=vP; vec3 c=vec3(.5); float h=0.,r=.9,m=0.,k=1.,a=1.;
{ ${hex(s.glsl)} }
${PACK} }`;
};

// second pass: height -> normal + crevice occlusion, packed for the material.
// FLAT: o0 albedo+tint mask, o1 normal+height, o2 ao/rough/metal. LAYER (terrain arrays): o0 albedo+height, o1 nx ny rough ao
export const packShader = layer => `precision highp float; in vec2 vP;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; ${layer ? '' : 'layout(location=2) out vec4 o2;'}
uniform highp usampler2D tA; uniform float tile,size,relief;
float g(vec2 d){ return uintBitsToFloat(textureLod(tA,fract(vP+d/size),0.).r); }
void main(){
  uvec4 q0=textureLod(tA,vP,0.); vec2 q1=unpackUnorm2x16(q0.y),q2=unpackUnorm2x16(q0.z); vec4 A=vec4(q1*q1,q2.x*q2.x,q2.y),B=vec4(uintBitsToFloat(q0.x),vec3(q0.w&1023u,(q0.w>>10)&1023u,(q0.w>>20)&1023u)/1023.); float h=B.r,e=tile/size;
  vec2 d=vec2(g(vec2(1,0))-g(vec2(-1,0)),g(vec2(0,1))-g(vec2(0,-1)))/(2.*e);
  vec2 s1=vec2(g(vec2(1,1))-g(vec2(-1,1))+g(vec2(1,-1))-g(vec2(-1,-1)),g(vec2(1,1))-g(vec2(1,-1))+g(vec2(-1,1))-g(vec2(-1,-1)))/(4.*e);
  d=mix(d,s1,.5); d/=1.+.3*length(d); vec3 n=normalize(vec3(-d,1.));
  float occ=0.; for(int i=0;i<16;i++){ float an=float(i)*2.399963, q=sqrt((float(i)+.5)/16.)*${layer ? '26.' : '26.'}+1.; float dh=g(vec2(cos(an),sin(an))*q)-h; occ+=clamp(dh/(q*e)*1.5,-.35,1.); }
  occ=clamp(occ/16.*1.5,0.,.85); float ao=(1.-occ)*B.a;
  float cv=clamp(1.-occ*.75,0.,1.);
  vec3 alb=A.rgb*mix(cv,1.,.15);
  float hh=clamp(.5+h/relief,0.,1.);
  ${layer ? 'o0=vec4(alb,hh); o1=vec4(n.xy*.5+.5,B.g,ao);' : 'o0=vec4(alb,1.); o1=vec4(n*.5+.5,hh); o2=vec4(ao,B.g,B.b,A.a);'}
}`;
