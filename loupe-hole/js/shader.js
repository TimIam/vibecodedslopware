// The gem tracer. Every pixel sends rays down the microscope, refracts them into the stone, follows them from facet to facet
// and paints whatever inclusions they pass, so a feature shows its real reflections in the pavilion.
export const MAXP = 60, MAXI = 64;
export const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

export const TRACE = `#version 300 es
precision highp float; precision highp int;
out vec4 O;
uniform vec2 uRes, uPan; uniform mat3 uRot; // uRot: scope -> stone
uniform float uFov,uFocus,uAp,uN,uNo,uBi,uFrame,uSoft,uGlow,uPat,uStr,uIns,uTurn,uDim; uniform int uMode,uNP,uNI,uSpp,uPatT,uDvT,uLwT,uSwT,uStrT,uFrost;
uniform int N1,N3,N7,N9; // loop lengths. Written as numbers, Chrome on Windows unrolls every loop and freezes the page for 47 s
uniform vec4 uP[${MAXP}]; uniform vec3 uGird,uAbs,uAbsB,uDvA,uDvB,uLwA,uLwB,uSwA,uSwB,uPh; uniform vec3 uC;
uniform sampler2D uInc, uText;
#define PI 3.14159265
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float n1(float x){ float i=floor(x),f=x-i; f=f*f*(3.-2.*f); return mix(h11(i),h11(i+1.),f); }
float n2(vec2 x){ vec2 i=floor(x),f=x-i; f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 x){ return n2(x)*.55+n2(x*2.1+7.)*.3+n2(x*4.3+3.)*.15; }
float n3(vec3 p){ return n2(p.xy+vec2(p.z*1.7,p.z*.9))*.5+n2(p.yz+vec2(p.x*.8,-p.x*1.3))*.5; }
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }

// growth patterns inside the crystal, 0..1
float pattern(int T, vec3 p){
  if(T==1){ float r=length(p-vec3(.55,-2.0,-1.0)); return n1(r*30.)*.4+n1(r*74.)*.4+n1(r*11.)*.2; }                       // curved striae
  if(T==2){ float z=abs(fract(p.x*1.7+.12*n1(p.z*3.))-.5)*.62; float v=p.y+z+p.z*.35; return n1(v*24.)*.6+n1(v*61.)*.4; }     // chevrons
  if(T==3){ p.xy+=vec2(.27,-.19)+.02*n2(p.xy*5.); float r=max(abs(dot(p.xy,vec2(1,0))),max(abs(dot(p.xy,vec2(.5,.866))),abs(dot(p.xy,vec2(.5,-.866)))))+p.z*.18; return n1(r*21.+3.)*.6+n1(r*47.)*.4; } // straight, angular zones
  if(T==4){ float v=dot(p,normalize(vec3(.35,.12,1.)))+p.x*.0; v+=.55*p.y; return n1(v*34.)*.6+n1(v*83.)*.4; }                // CVD layers
  if(T==5){ vec3 g=p*13.,i=floor(g),f=g-i; float a=9.,b=9.,id=0.; for(int x=-N1;x<=N1;x++)for(int y=-N1;y<=N1;y++)for(int z=-N1;z<=N1;z++){ vec3 c=vec3(x,y,z),h=h33(i+c); float d=length(c+h-f); if(d<a){b=a;a=d;id=h.x*.7+h.y*.3;} else if(d<b)b=d; } return mix(1.,id*.6,smoothstep(.0,.13,b-a)); } // grains
  if(T==6){ vec2 q=abs(p.xy-vec2(.04,-.03)); float mi=min(q.x,q.y),ma=max(q.x,q.y); float arm=smoothstep(.018,-.018,mi-(.09+.20*ma)), mid=smoothstep(.02,-.02,q.x+q.y-.30+.25*p.z); float s=max(arm,mid); return clamp(mix(.12+.22*n1((q.x+q.y)*24.),.62+.38*n1(ma*27.+4.),s)-.35*smoothstep(.02,.0,abs(mi-(.09+.20*ma)))*(1.-mid),0.,1.); } // cuboctahedral sectors: a cross
  if(T==7){ vec2 w=p.xy*2.2+vec2(p.z*1.5,0.); w+=1.3*vec2(fb(w+4.),fb(w+9.)); return .5+.5*sin(fb(w*1.4)*26.); }               // roiled
  if(T==8){ vec2 w=p.xz*1.1+p.y*.4; w+=.9*vec2(n2(w*1.6),n2(w*1.6+5.)); return .5+.5*sin((w.x+w.y*.3)*13.); }                  // swirls in glass
  if(T==10){ vec3 q=abs(p-vec3(.06,-.04,-.3)); float r=pow(pow(q.x,1.4)+pow(q.y,1.4)+pow(q.z,1.4),.71)+.03*n2(p.xy*4.); return n1(r*19.)*.65+n1(r*52.)*.35; } // octahedral growth rings
  if(T==11){ return smoothstep(.35,.75,fb(p.xy*7.+p.z*2.))*.7+.3*n1((p.z+.55*p.y+.35*p.x)*40.); }                             // mottled dislocations over layers
  return .5;
}
vec3 sky(vec3 d){ // d points away from the stone, in scope space (+z is up the tube)
  if(uMode==0){ float v=.16+.34*smoothstep(-.2,1.,d.z); v*=smoothstep(.985,.93,d.z);
    float s=0.; for(int i=0;i<N9;i++){ float a=float(i)*2.4+uTurn,z=.25+.65*fract(float(i)*.618); vec3 l=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z); s+=smoothstep(.965,.992,dot(d,l))*(i<3?4.:2.2); }
    return vec3(.93,.97,1.06)*v+vec3(1.,.97,.92)*s; }
  if(uMode==1){ float r=smoothstep(-.12,-.3,d.z)*smoothstep(-.86,-.7,d.z); return vec3(1.,.95,.86)*(r*.34+.012); }
  if(uMode==2){ return vec3(1.,.97,.92)*mix(.03,1.,smoothstep(-.25,-.6,d.z)); }
  if(uMode==3){ vec3 a=normalize(vec3(-.62,.42,.66)),b=normalize(vec3(.7,.1,.55)); return vec3(1.,.98,.95)*(.02+.10*smoothstep(.1,.9,d.z)+3.*smoothstep(.93,.98,dot(d,a))+1.6*smoothstep(.95,.985,dot(d,b))); }
  if(uMode==4){ return vec3(1.); }
  return vec3(.012,.004,.03);
}
vec3 lit(vec3 df,vec3 bf,vec3 oh){ if(uMode==1)return df; if(uMode==2)return bf; if(uMode==3)return oh; if(uMode==0)return mix(oh,bf,.45)*.8; if(uMode==4)return bf*.5; if(uMode==7)return bf*.5*uDvB; return df*vec3(.02,.008,.04); }
float disc(float d,float r,float w){ return smoothstep(r+w,max(0.,r-w),d)*min(1.,(r*r*1.6)/((r+w*.6)*(r+w*.6))); }
float solid(float m,float w){ return smoothstep(1.+w,max(0.,1.-w),m)/((1.+w*.6)*(1.+w*.6)); }

float nrm(vec3 q,float f){ // convex "size" of a mineral crystal: its shape
  if(f<.25) return length(q)*(1.+.06*sin(q.x*5.+f*40.)*sin(q.y*6.));
  if(f<.5) return max(length(q)*.94,(abs(q.x)+abs(q.y)+abs(q.z))*.66);
  if(f<.75) return max(max(abs(q.x),abs(.5*q.x+.866*q.y)),max(abs(.5*q.x-.866*q.y),abs(q.z)));
  vec3 s=vec3(q.x+.35*q.y,q.y,q.z+.25*q.x); return max(abs(s.x),max(abs(s.y),abs(s.z)));
}
void put(inout vec3 acc,inout vec3 T,vec3 c,float a){ a=clamp(a,0.,1.); acc+=T*a*c; T*=1.-a; }

void inclusions(vec3 p,vec3 d,float tm,float s0,float F,inout vec3 acc,inout vec3 T){
  for(int i=0;i<uNI;i++){
    vec4 A=texelFetch(uInc,ivec2(0,i),0); vec3 oc=A.xyz-p; float tc=dot(oc,d);
    vec4 S=texelFetch(uInc,ivec2(1,i),0); int K=int(A.w+.5);
    float R=max(S.x,max(S.y,S.z))*1.15, t0=clamp(tc,0.,tm);
    float w0=abs(s0+t0/uN-F)*uAp*.62+uDim; vec3 cp=oc-d*t0;
    if(dot(cp,cp)>(R+w0*1.5)*(R+w0*1.5)) continue;
    vec4 Q=texelFetch(uInc,ivec2(2,i),0), C=texelFetch(uInc,ivec2(3,i),0); Q.xyz=-Q.xyz;
    vec3 o=qrot(Q,p-A.xyz), v=qrot(Q,d); float sd=S.w; vec3 c=C.rgb; float op=C.a;
    if(K==1||K==7||K==8){ // solids: crystal, bubble, metal
      vec3 oo=o/S.xyz, vv=v/S.xyz; float f=K==1?fract(sd*7.31):0.;
      float lo=max(0.,tc-R*1.3), hi=min(tm,tc+R*1.3); if(hi<=0.||lo>=tm) continue;
      for(int k=0;k<N9;k++){ float a=mix(lo,hi,.38),b=mix(lo,hi,.62); if(nrm(oo+vv*a,f)<nrm(oo+vv*b,f)) hi=b; else lo=a; }
      float t=.5*(lo+hi); vec3 q=oo+vv*t; float m=nrm(q,f); float w=w0/min(S.x,min(S.y,S.z)*1.5);
      if(K==8){ m*=1.+.35*(n3(q*1.7+sd*9.)-.5); float a=solid(m,w); if(a<.004)continue;
        float g=smoothstep(.75,.2,length(q.xy-vec2(-.35,.3)))*.8+.25*n3(q*3.+sd);
        put(acc,T,lit(vec3(.05)+c*g*.28,vec3(.012),c*(.25+1.1*g)),a*op); continue; }
      float a=solid(m,w); if(a<.004)continue;
      float rim=smoothstep(.45,1.,m), e=1e-3; vec3 g=normalize(vec3(nrm(q+vec3(e,0,0),f)-m,nrm(q+vec3(0,e,0),f)-m,nrm(q+vec3(0,0,e),f)-m)+1e-6);
      if(K==7){ float hi2=smoothstep(.34,.0,length(q.xy-vec2(-.3,.35)))+.0; float ring=smoothstep(.55,.95,m);
        put(acc,T,lit(vec3(.9,.95,1.)*(ring*1.1+hi2+.10),mix(vec3(.95),vec3(.02),ring),vec3(.7)*(hi2*1.5+ring*.4)),a*mix(.45,1.,ring)*op); continue; }
      float sh=.35+.65*abs(dot(g,normalize(vec3(.4,.6,.7))));
      put(acc,T,lit(c*(sh*.6+rim*.75),c*(1.-.8*rim)*sh*.8,c*(sh*.8+rim*.2)),a*op*mix(.62,1.,rim)); continue;
    }
    if(K==3){ // needles, drill holes and nail heads
      vec3 ax=vec3(1,0,0); float b=v.x, dn=1.-b*b; float t=dn<1e-4?tc:clamp((o.x*b-dot(o,v))/dn,0.,tm); float u=clamp(o.x+t*b,-S.x,S.x); t=clamp(dot(vec3(u,0,0)-o,v),0.,tm);
      float r=S.y*(sd<0.?mix(.12,1.,(u/S.x*.5+.5)):1.); float dd=length(o+v*t-vec3(u,0,0)); float w=abs(s0+t/uN-F)*uAp*.62+uDim*.7;
      float a=smoothstep(r+w,max(0.,r-w),dd)*r/(r+w*.55); float core=smoothstep(r*.3,r,dd);
      put(acc,T,lit(c*mix(.75,1.15,core),c*.12+.3*(1.-core)*vec3(1.),c*.9),a*op); continue;
    }
    // everything else lies on one or more planes z=const of its own frame
    int L=(K==4)?5:(K==5)?3:1;
    if(abs(v.z)<.015) continue;
    for(int l=0;l<L;l++){
      float lz=L==1?0.:(float(l)/float(L-1)*2.-1.)*S.z; float t=(lz-o.z)/v.z;
      if(L==1&&S.z>0.&&K!=10){ vec2 u=(o+v*t).xy; float bend=(fb(u/S.x*1.6+sd*13.)-.5)*S.z; t=(bend-o.z)/v.z; }
      if(t<0.||t>tm) continue;
      vec2 u=(o+v*t).xy; vec2 e=u/S.xy; float r=length(e); float w=abs(s0+t/uN-F)*uAp*.62+uDim; float wn=w/S.x; float gl=1.-abs(v.z);
      if(r>1.3+wn) continue; float ang=atan(e.y,e.x);
      if(K==2){ // feather: a cleavage crack, stepped and silky
        float ed=.45+.42*n1(ang*1.6+sd*50.)+.13*n1(ang*5.+sd*20.)+.07*n1(ang*17.+sd*9.); float a=smoothstep(ed+.03+wn,ed-.03-wn,r); if(a<.004)continue;
        vec2 fo=e+vec2(1.2,.15); float fa=atan(fo.y,fo.x); float st=n1(fa*38.+sd*9.+n2(e*3.))*.6+n1(fa*95.+sd)*.4, hk=n1(length(fo)*9.+sd*7.); float edge=smoothstep(ed-.22,ed,r);
        put(acc,T,lit(c*(.35+.5*st+.3*hk+edge*.4),vec3(.18)+.35*st*vec3(1.),c*(.5+.5*st)),a*op*(.14+.5*st*st+.22*hk*st+.14*edge+gl*.35)); }
      else if(K==4){ // cloud of pinpoints
        float cell=Q.w*0.+max(.012,S.x*.115); float fall=smoothstep(1.02,.55,length(vec3(e,lz/S.z*.7))); if(fall<=0.)continue; float rad=op;
        vec2 g=u/cell+float(l)*17.3+sd*31., ci=floor(g), h=h22(ci)*.6+.2; float hz=h21(ci+3.); float rr=rad*(.55+.9*hz*hz);
        float a=(hz<fall*(dot(c,vec3(1))<.6?.5:.8)+.1)?disc(length(fract(g)-h)*cell,rr,w):0.; a=mix(a,min(.5,3.*rad*rad/(cell*cell)),smoothstep(.12,.32,w/cell)*fall);
        bool dark=dot(c,vec3(1))<.6; put(acc,T,lit(dark?vec3(.17,.15,.13)+c:c*1.15,dark?vec3(.01):vec3(.12),dark?vec3(.12):c),a*fall); }
      else if(K==5){ // rutile silk: needles in three directions, 60 degrees apart
        float fall=smoothstep(1.02,.5,r); if(fall<=0.)continue;
        for(int k=0;k<N3;k++){ float an=float(k)*PI/3.+.2; vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*u; float gap=S.x*.055, ln=S.x*.42;
          float row=floor(q.y/gap)+float(l)*31.+float(k)*7.+floor(sd*100.); float off=h11(row); float cu=q.x/ln+off*7., ci=floor(cu), hh=h21(vec2(row,ci)); if(hh<.55)continue;
          float yy=(fract(q.y/gap)-.5-(hh-.7)*.7)*gap; float fx=fract(cu); float ends=smoothstep(0.,.05,fx-.5*(1.-hh))*smoothstep(0.,.05,hh*.98-fx);
          float b=op; float a=smoothstep(b+w,max(0.,b-w),abs(yy))*b/(b+w*.55)*ends;
          if(C.b<.5){ float dd=abs(fract(cu*13.+hh*3.)-.5); a*=smoothstep(.30,.12,dd)*1.2; }
          vec3 ir=mix(vec3(1.),.55+.45*cos(6.28*(vec3(0.,.33,.67)+hh*2.+q.x*2.)),.55);
          put(acc,T,lit(vec3(1.,.93,.88)*.95,vec3(.35,.12,.12),ir*1.25),a*fall*.9); } }
      else if(K==6||K==12){ // healed fractures: fingerprints, flux veils (coarse), discoid halos
        bool co=C.a>1.; float f=co?9.:17.; if(K==12)f=11.;
        float ed=K==12?.96:.6+.4*n1(ang*2.+sd*40.); float a0=smoothstep(ed+.04+wn,ed-(K==12?.06:.3)-wn,r); if(K==6)a0*=smoothstep(.30,.56,fb(vec2(e.x*1.6+e.y,e.y*3.6-e.x)+sd*23.)); if(a0<.004)continue;
        vec2 q=e*f*(S.x>.2?1.4:1.)+sd*70.; q+=1.6*vec2(n2(q*.35),n2(q*.35+8.)); if(!co) q.x*=1.9;
        float F1=9.,F2=9.; vec2 ci=floor(q); for(int x=-N1;x<=N1;x++)for(int y=-N1;y<=N1;y++){ vec2 g=ci+vec2(x,y); float dd=length(g+h22(g)*.85-q); if(dd<F1){F2=F1;F1=dd;}else if(dd<F2)F2=dd; }
        float ww=wn*f; float ch=smoothstep(.34+ww,.16,F2-F1), dr=smoothstep(.36+ww,.2-ww*.3,F1);
        float net=co?max(ch*.9,dr*.4):dr*.85; if(K==12){ float rim=smoothstep(.55,.9,r); net=rim*dr*.9+.22*(1.-rim)+smoothstep(.05+wn,.0,abs(r-.95))*.6; }
        net=mix(net,.32,smoothstep(.15,.6,ww)); float br=co?1.25:1.;
        put(acc,T,lit(c*br*(.55+.6*ch),co?vec3(.12,.05,.05):vec3(.30,.14,.12),K==12?c*(.7+.8*smoothstep(.2,.9,gl)):c*.9),a0*net*min(op,1.)*(.8+gl*.4)); }
      else if(K==9){ // a fracture filled with glass: hardly there, until it flashes
        float ed=.8+.2*n1(ang*3.+sd*50.); float a0=smoothstep(ed+.03+wn,ed-.03-wn,r); if(a0<.004)continue;
        float ph=v.z*3.1+v.x*2.3+n2(e*2.+sd*9.)*.5; float fl=smoothstep(.5,.95,sin(ph*2.2+sd*6.)*.5+.5);
        vec3 col=(uMode==2)?mix(vec3(.15,.35,1.),vec3(.35,.2,1.),n2(e*3.)):mix(vec3(1.,.42,.08),vec3(.15,.35,1.),smoothstep(.35,.65,n2(e*1.7+sd*5.)+.2*v.x));
        vec2 q=e*4.5+sd*40.; q+=.7*n2(q*.6); vec2 ci=floor(q),h=h22(ci)*.5+.25; float bb=h21(ci+9.); float dd=length((fract(q)-h)*vec2(1.,1.3)); float br=.10+.16*bb; float bub=bb>.74?1.:0.; float ring=smoothstep(.07,.0,abs(dd-br)-wn*2.)*bub, fil=smoothstep(br+.02,br-.02,dd)*bub;
        float edge=smoothstep(.05+wn,.0,abs(r-ed+.03));
        put(acc,T,lit(col*1.5,col*1.1,col*1.8),a0*(.06+.46*fl)); put(acc,T,lit(vec3(1.),vec3(.03),vec3(1.)),a0*(ring*.8+fil*.18)); put(acc,T,lit(vec3(.7),vec3(.1),vec3(.7)),edge*.35); }
      else if(K==10){ // three-phase inclusion: jagged cavity, brine, a bubble and a salt cube
        float jag=S.y*(.55+.45*n1(u.x/S.x*9.+sd*30.))*smoothstep(1.,.65,abs(e.x)); float m=abs(u.y)/max(jag,1e-4); float a0=smoothstep(1.+w/jag,1.-min(.9,w/jag),m)*smoothstep(.97,.9,abs(e.x)); if(a0<.004)continue;
        float edge=smoothstep(.6,1.,m); vec2 bc=u-vec2(-.35*S.x,0.); float br=S.y*.42; float bd=length(bc)/br; float bu=smoothstep(1.+w/br,1.-w/br,bd), brim=bu*smoothstep(.55,.95,bd);
        vec2 sq=abs(mat2(.94,.34,-.34,.94)*(u-vec2(.25*S.x,.05*S.y))); float sr=S.y*.34; float sa=max(sq.x,sq.y)/sr; float sm=smoothstep(1.+w/sr,1.-w/sr,sa), srim=sm*smoothstep(.65,.95,sa);
        put(acc,T,lit(vec3(.95),vec3(.02,.05,.03),vec3(.7)),max(max(brim,srim),edge*.85)*a0); put(acc,T,lit(vec3(.55,.72,.62),vec3(.7,.9,.78),vec3(.4,.55,.46)),a0*(.35+.3*bu)); }
      else if(K==11){ // platinum platelet
        float m=max(e.y*.9,max(-e.y*.45+e.x*.78,-e.y*.45-e.x*.78)); if(sd>.5)m=max(abs(e.x),max(abs(.5*e.x+.866*e.y),abs(.5*e.x-.866*e.y))); m/=(sd>.5?.85:.48); float a=smoothstep(1.+wn*2.,1.-wn*2.,m);
        put(acc,T,lit(c*.55,vec3(.01),c*(1.+1.2*gl)),a*op); }
      if(max(T.r,max(T.g,T.b))<.02) return;
    }
  }
}
vec3 mfocus(vec3 p,vec3 d,float tm,float s0,float F){ return p+d*clamp((F-s0)*uN,0.02,tm); }

vec3 strain(vec3 p,vec3 d){
  if(uStrT==0) return vec3(.012);
  if(uStrT==1){ vec2 w=p.xy*1.9+p.z; w+=1.1*vec2(fb(w+2.),fb(w+11.)); float v=fb(w*1.7); float r=1.-abs(2.*fb(w*2.6+5.)-1.); v=smoothstep(.2,.85,v)*.75+pow(r,5.)*.45; v+=.10*sin((p.x*.8+p.y)*34.+3.*n2(p.xy*3.))*n2(p.xy*4.+2.); v*=uStr; return (.5-.5*cos(6.28*max(v,0.)*vec3(.72,.84,1.02)))*.85; }
  if(uStrT==2){ float v=n1((p.x*.9+p.y*.25)*17.)*.6+n1((p.x*.9+p.y*.25)*43.+4.)*.4; v=smoothstep(.3,.9,v)*(.55+.6*n2(p.xy*vec2(3.,.8))); v*=uStr; return (.5-.5*cos(6.28*v*vec3(.62,.78,1.0)))*.9; }
  if(uStrT==3){ vec3 c=uRot*vec3(1,0,0); vec3 a=uC; vec3 X=uRot*vec3(1,0,0),Y=uRot*vec3(0,1,0); vec2 q=vec2(dot(a,X),dot(a,Y)); float s=dot(q,q); float ph=atan(q.y,q.x); float i=pow(sin(2.*ph),2.)*smoothstep(.0,.05,s); return vec3(.95,.92,.98)*(.02+.9*i); }
  if(uStrT==4){ vec3 g=p*13.; vec3 i=floor(g),f=g-i; float a=9.,id=0.; for(int x=-N1;x<=N1;x++)for(int y=-N1;y<=N1;y++)for(int z=-N1;z<=N1;z++){ vec3 c=vec3(x,y,z),h=h33(i+c); float dd=length(c+h-f); if(dd<a){a=dd;id=h.x;} } vec3 X=uRot*vec3(1,0,0),Y=uRot*vec3(0,1,0); float ph=id*PI+atan(X.y,X.x); return vec3(.95)*(.12+.8*pow(sin(2.*ph),2.)); }
  return vec3(.03+.10*smoothstep(.4,.8,fb(p.xy*2.5+p.z)));
}
vec3 glow(vec3 p){
  int K=uMode==5?uLwT:uMode==6?uSwT:uDvT; float w=0.; if(uMode<8&&(K!=0||uMode==7)) w=pattern(K,p);
  if(uMode==5) return mix(uLwA,uLwB,w);
  if(uMode==6) return mix(uSwA,uSwB,w);
  if(uMode==7) return mix(uDvA,uDvB,w);
  if(uMode==8) return uPh*uGlow;
  return vec3(0.);
}
float fres(float c,float e,out bool tir){ float k=1.-e*e*(1.-c*c); tir=k<0.; if(tir)return 1.; float t=sqrt(k); float a=(e*c-t)/(e*c+t),b=(c-e*t)/(c+e*t); return .5*(a*a+b*b); }

vec3 trace(vec2 px,vec2 lens,float odd){
  float mn=min(uRes.x,uRes.y); vec2 uv=(px-.5*uRes)/mn*uFov+uPan;
  vec3 dw=normalize(vec3(-lens*uAp*.75,-1.)); vec3 ow=vec3(uv,uFocus)-dw*((uFocus-5.)/dw.z);
  vec3 o=uRot*ow,d=uRot*dw; float a=-1e9,a2=-1e9,b=1e9; vec3 n=vec3(0),n2_=vec3(0); bool gd=false;
  for(int i=0;i<uNP;i++){ vec4 q=uP[i]; float nd=dot(q.xyz,d),h=q.w-dot(q.xyz,o),t=h/nd; if(nd<0.){ if(t>a){a2=a;n2_=n;a=t;n=q.xyz;} else if(t>a2){a2=t;n2_=q.xyz;} } else if(t<b)b=t; }
  float A=0.; if(uGird.z>.5){ vec2 g=uGird.xy; A=dot(d.xy*d.xy,g); float B=dot(o.xy*d.xy,g),C=dot(o.xy*o.xy,g)-1.,k=B*B-A*C; if(A>1e-7){ if(k<0.)a=1e9; else { k=sqrt(k); float t0=(-B-k)/A; b=min(b,(-B+k)/A); if(t0>a){a=t0; vec3 p=o+d*t0; n=normalize(vec3(p.xy*g,0.)); a2=-1e9; gd=true;} } } else if(C>0.)a=1e9; }
  if(uGird.z<.5&&abs(n.z)<1e-4) gd=true;
  if(a>=b){ // past the stone
    if(uMode==2) return vec3(1.,.97,.92)*.92; if(uMode==0) return vec3(.045,.052,.058); if(uMode==4) return vec3(.01); return vec3(.006,.006,.008);
  }
  vec3 p=o+d*a; float N=uN;
  float ew=smoothstep(0.,uSoft,a-a2); vec3 nn=a2>-1e8?normalize(mix(normalize(n+n2_),n,ew)):n; if(dot(nn,d)>-.02)nn=n;
  float F=length(ow-(ow+dw*a))*0.+(ow.z+dw.z*a-uFocus); // air left between the surface and the focal plane
  bool tir; vec3 acc=vec3(0),T=vec3(1); float c=-dot(nn,d); float fr=fres(c,uNo/N,tir);
  vec3 toW=vec3(0); mat3 back=transpose(uRot);
  acc+=fr*sky(back*reflect(d,nn));
  if(gd){ // bruted girdle, and what the laser wrote on it
    float ux=atan(p.y,p.x*1.)+PI*.5; vec3 g=vec3(.0); float frz=.5+.5*n2(vec2(ux*160.,p.z*160.));
    vec3 lt=(uMode==3)?vec3(.55):(uMode==0)?vec3(.42):(uMode==1)?vec3(.30):(uMode==2)?vec3(.12):vec3(.01); lt*=.45+.55*max(0.,-dot(d,n)); g=lt*frz*mix(vec3(1),exp(-uAbs*.6),.8);
    if(uIns>.5&&abs(ux)<.55){ float ins=texture(uText,vec2(ux/1.1+.5,.5+p.z/.056)).r*step(abs(p.z),.028); g=mix(g,(uMode==3||uMode==0)?vec3(.98):vec3(.02),ins*.9); }
    if(uFrost==1||uIns>.5) return acc*.3+g+glow(p)*.4; }
  T*=1.-fr; d=refract(d,nn,uNo/N); if(uBi>.02&&odd>.5){ vec3 w=uC-d*dot(uC,d); w-=nn*dot(w,nn); p+=w*uBi*3.4; } if(uMode==1&&ew<1.)acc+=vec3(.10)*(1.-ew);
  float s=0.;
  for(int i=0;i<N7;i++){
    float t=1e9,t2=1e9; vec3 m=vec3(0,0,1),m2=m; bool g=false;
    for(int k=0;k<uNP;k++){ vec4 q=uP[k]; float nd=dot(q.xyz,d); if(nd>1e-6){ float h=(q.w-dot(q.xyz,p))/nd; if(h<t){t2=t;m2=m;t=h;m=q.xyz;} else if(h<t2){t2=h;m2=q.xyz;} } }
    if(uGird.z>.5){ vec2 q=uGird.xy; float A1=dot(d.xy*d.xy,q),B=dot(p.xy*d.xy,q),C=dot(p.xy*p.xy,q)-1.; if(A1>1e-7){ float h=(-B+sqrt(max(0.,B*B-A1*C)))/A1; if(h<t){t=h; vec3 z=p+d*h; m=normalize(vec3(z.xy*q,0.)); g=true;} } }
    t=max(t,0.);
    vec3 fp=mfocus(p,d,t,s,F);
    if(uMode==4) acc+=T*strain(fp,d)*mix(vec3(1.),exp(-uAbs*.5),.8);
    if(uMode>=5) acc+=T*glow(uMode==7&&i==0?p+d*.02:fp)*(i==0?.62:.16);
    if(i==0||(uMode<5&&i<4)) inclusions(p,d,t,s,F,acc,T); // called in one place only: every call is another copy for the compiler on Windows
    if(uMode==4) return acc;
    if(uMode>=5&&i>2) break;
    vec3 ab=uAbs; if(uPatT>0&&i<2){ float w=pattern(uPatT,fp); float vis=1./(1.+abs(length(fp-p)/N+s-F)*uAp*30.); ab=mix(uAbs,uAbsB,w); T*=1.-uPat*(uMode==2?1.:uMode==1?.45:.3)*(w)*mix(1.,vis,.5);
      if(uMode==1) acc+=T*uPat*w*.10*vis; }
    T*=exp(-ab*t);
    p+=d*t; s+=t/N;
    if(i<2&&!g&&uMode<4){ float ew2=.0028+uDim*1.3+abs(s-F)*uAp*.3; float ed=(t2-t)*dot(d,m2)/max(.02,length(cross(m,m2))); float ln=smoothstep(ew2,ew2*.35,ed)*min(1.,.0065/ew2)*(i==0?1.:.5); // back facet edges catch the light
      if(uMode==1)acc+=T*ln*.36; else if(uMode==3)acc+=T*ln*.3; T*=1.-ln*(uMode==2?.75:.45); }
    if(g){ acc+=T*((uMode==2)?.45:(uMode==0)?.3:(uMode==1)?.10:(uMode==3)?.12:.0); break; }
    float cs=dot(d,m); float R=fres(cs,N/uNo,tir);
    if(!tir){ vec3 r=refract(d,-m,N/uNo); if(uMode==0){ vec3 r1=refract(d,-m,(N-.012)/uNo),r2=refract(d,-m,(N+.016)/uNo); if(dot(r2,r2)<.5)r2=r; acc+=T*(1.-R)*vec3(sky(back*r1).r,sky(back*r).g,sky(back*r2).b); } else acc+=T*(1.-R)*sky(back*r); }
    T*=R; if(max(T.r,max(T.g,T.b))<.012) break;
    d=reflect(d,m);
  }
  if(uMode<4) acc+=T*(uMode==2?.10:uMode==1?.02:.12);
  return acc;
}
void main(){
  vec3 c=vec3(0); float mn=min(uRes.x,uRes.y); if(length((gl_FragCoord.xy-.5*uRes)/mn)>.503){ O=vec4(0,0,0,1); return; }
  for(int i=0;i<uSpp;i++){ float k=uFrame*float(uSpp)+float(i); vec2 j=fract(vec2(.5)+k*vec2(.7548777,.5698403)); float r=sqrt(fract(k*.618034+.5)),a=k*2.39996; c+=min(vec3(3.),trace(gl_FragCoord.xy+j-.5,r*vec2(cos(a),sin(a)),mod(k,2.))); }
  O=vec4(c/float(uSpp),1.);
}`;

export const SHOW = `#version 300 es
precision highp float; out vec4 O; uniform sampler2D uT; uniform vec2 uRes; uniform float uMul,uRim;
void main(){ vec2 q=gl_FragCoord.xy/uRes; vec2 e=(gl_FragCoord.xy-.5*uRes)/min(uRes.x,uRes.y); float r=length(e)*2.;
  vec2 ca=(q-.5)*.0035*r*r; vec3 c=vec3(texture(uT,q+ca).r,texture(uT,q).g,texture(uT,q-ca).b)*uMul;
  c=c*(1.+c*.12)/(1.+c*.42); c=pow(max(c,0.),vec3(.4545)); c*=1.-.32*smoothstep(.62,1.,r);
  float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); c+=(g-.5)*.008;
  float a=smoothstep(1.,1.-3./min(uRes.x,uRes.y),r); if(uRim<.5)a=1.; O=vec4(c*a,a); }`;
