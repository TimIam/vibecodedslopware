import * as T from './three.module.js';

// A height field shared between the surface shader, hulls and spray.
export function swell(x,z,t) {
  return .17*Math.sin(.34*x+.51*z-t*2.5)+.09*Math.sin(.84*z-.48*x+t*3.1)+.05*Math.sin(1.4*x+.83*z-t*3.7);
}

function noiseTexture() {
  const data=new Uint8Array(256*256*4);
  let s=17;
  for(let i=0;i<data.length;i++) data[i]=((s=Math.imul(1664525,s)+1013904223)>>>24);
  const tex=new T.DataTexture(data,256,256);
  tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearMipMapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping; tex.generateMipmaps=true; tex.needsUpdate=true;
  return tex;
}

function bathymetry(islands) {
  const c=document.createElement('canvas'); c.width=c.height=2048;
  const b=c.getContext('2d');
  b.fillStyle='black'; b.fillRect(0,0,2048,2048);
  b.translate(1024,1024); b.scale(1.6,1.6);
  for(const {x,z,r} of islands){
    const g=b.createRadialGradient(x,z,r*.8,x,z,r+21);
    g.addColorStop(0,'white');g.addColorStop(.22,'#ccc');g.addColorStop(.44,'#888');g.addColorStop(1,'#0000');
    b.fillStyle=g;b.fillRect(x-r-22,z-r-22,r*2+44,r*2+44);
  }
  const tex=new T.CanvasTexture(c); tex.flipY=false; return tex;
}

// Display-space palette, with the orange and violet evening shift of Summer Break.
const light={
  day:    [0x0260c9,0x99edff,0x0366ab,0x00ced2,0x83ffe2,0xfffadc,0xffffff,.42],
  sunset: [0x4953bf,0xffb275,0x253d88,0x3c92b4,0xffb55e,0xffdf84,0xffe7c1,.155],
  dusk:   [0x15134d,0xef7797,0x101348,0x364caa,0x338fde,0xffac9a,0xffb3ca,.075]
};
const shaderHead=`
uniform float t;
uniform vec3 highSky,haze,deep,lightSea,lagoon,gold,cloud,sun;
uniform sampler2D grain;
varying vec3 world;
float noise(vec2 p) { return texture2D(grain,p/256.).r; }
`;
export function ocean(scene,track) {
  const palette=light[track.sky], time={value:0};
  const shadows=Array.from({length:4},()=>new T.Vector4());
  const uniforms={t:time,riders:{value:shadows},grain:{value:noiseTexture()},depthMap:{value:bathymetry(track.islands)},
    sun:{value:new T.Vector3(.46,palette[7],-1).normalize()}};
  ['highSky','haze','deep','lightSea','lagoon','gold','cloud'].forEach((key,i)=>{
    uniforms[key]={value:new T.Color(palette[i]).convertLinearToSRGB()};
  });
  const sky=new T.Mesh(new T.SphereGeometry(1100,36,24),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 world;void main(){
      world=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
    fragmentShader:shaderHead+`
    void main(){
      vec3 d=normalize(world);
      float k=length(d-sun);
      vec3 col=mix(haze,highSky,1.-exp(-max(d.y,0.)*4.5));
      col+=gold*(.24*exp(-k*3.)+.55*exp(-k*13.));
      col=mix(col,gold*1.35,1.-smoothstep(.049,.052,k));
      vec2 uv=d.xz/max(.04,d.y+.045)*2.+t*.017;
      float n=noise(uv)*.52+noise(uv*2.1)*.26+noise(uv*4.4)*.14+noise(uv*9.)*.08;
      float cover=smoothstep(.49,.59,n-.19*d.y)*smoothstep(.03,.16,d.y);
      col=mix(col,mix(haze*.88,cloud,smoothstep(.5,.67,n)),cover*.95);
      gl_FragColor=vec4(col,1.);
    }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-5;scene.add(sky);
  // Denser tessellation near the camera.
  const grid=new T.PlaneGeometry(2,2,224,224); grid.rotateX(-Math.PI/2);
  const sea=new T.Mesh(grid,new T.ShaderMaterial({uniforms,
    vertexShader:shaderHead+`
    varying vec2 slope;
    void main(){
      vec2 p=position.xz*(50.+420.*position.xz*position.xz*position.xz*position.xz)+floor(cameraPosition.xz*2.)*.5;
      vec3 a=vec3(dot(p,vec2(.34,.51)),dot(p,vec2(-.48,.84)),dot(p,vec2(1.4,.83)))+t*vec3(-2.5,3.1,-3.7);
      vec3 h=vec3(.17,.09,.05);
      float y=dot(sin(a),h);
      vec3 c=cos(a)*h;
      slope=vec2(dot(c,vec3(.34,-.48,1.4)),dot(c,vec3(.51,.84,.83)));
      world=vec3(p.x,y,p.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:shaderHead+`
    uniform sampler2D depthMap;
    uniform vec4 riders[4];
    varying vec2 slope;
    void main(){
      vec2 p=world.xz;
      vec3 eye=cameraPosition-world;
      float dist=length(eye);eye/=dist;
      vec2 a=texture2D(grain,(p*vec2(1.4,2.4)+t*.7)/256.).rg;
      vec2 b=texture2D(grain,(p*vec2(4.,8.)-t*1.9+a*.8)/256.).rg;
      vec2 chop=(a-.5)*.19+(b-.5)*.14;
      vec3 normal=normalize(vec3(-slope.x+chop.x,1.,-slope.y+chop.y));
      vec3 refl=reflect(-eye,normal);
      float glint=max(dot(refl,sun),0.);
      float shore=texture2D(depthMap,(p+chop*14.)/1280.+.5).r;
      float surf=.43+.68*world.y+.8*slope.y+.18*noise(p*.25+t*.06)+.1*a.r;
      vec3 water=mix(deep,lightSea,clamp(surf-.0016*dist,0.,1.));
      water=mix(water,lagoon,shore);
      water=mix(water,haze,.38*pow(1.-max(0.,dot(eye,normal)),3.));
      float foam=smoothstep(.81,.95,surf+.16*b.g)*smoothstep(.13,.33,world.y);
      foam+=smoothstep(.72,.86,shore+chop.x*.7+.19*sin(shore*39.-t*3.));
      water=mix(water,cloud,clamp(foam,0.,1.)*.88);
      water+=gold*(.33*pow(glint,22.)+.58*pow(glint,145.)+1.25*pow(glint,620.));
      for(int i=0;i<4;i++){
        vec4 r=riders[i];vec2 dp=p-r.xy;
        vec2 axis=vec2(cos(r.z),sin(r.z));
        float shade=length(vec2(dot(axis,dp),dot(vec2(-axis.y,axis.x),dp)*.52));
        water*=1.-.54*r.w*(1.-smoothstep(.48,1.42,shade));
      }
      water=mix(water,haze,smoothstep(80.,440.,dist)*.94);
      gl_FragColor=vec4(water,1.);
    }`
  }));
  sea.frustumCulled=false; scene.add(sea);
  scene.fog=new T.FogExp2(palette[1],.00325);
  scene.background=new T.Color(palette[1]);
  const sun=new T.DirectionalLight(palette[5],track.sky==='day'?2.18:1.75);
  sun.position.set(60,85,36);
  scene.add(sun,new T.HemisphereLight(track.sky==='dusk'?0xbdbaff:0xffffff,0xa5c6ed,track.sky==='day'?1.85:1.48));
  return {time,shadows,dispose(){uniforms.grain.value.dispose();uniforms.depthMap.value.dispose()}};
}
