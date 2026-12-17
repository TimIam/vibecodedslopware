// Distant cloud panorama and shallow water. Shader colors are authored in display sRGB.
import * as T from '../three.module.js';
import { SIZE } from './terrain.js';

const vertexShader = `
 varying vec3 point;
 void main() {
   point = position;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
 }`;

export function skyDome() {
  const clouds = new T.TextureLoader().load(new URL('../cumulus.webp', import.meta.url).href);
  clouds.wrapS = T.MirroredRepeatWrapping;
  const sky = new T.Mesh(new T.SphereGeometry(9000, 48, 28), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, vertexShader,
    uniforms: { clouds: { value: clouds } },
    fragmentShader: `
      uniform sampler2D clouds;
      varying vec3 point;
      void main(){
        vec3 d = normalize(point);
        float h = asin(d.y) + cameraPosition.y * .00007;
        vec2 uv = vec2(atan(d.x,d.z)/3.141593 + .36, .135 + 1.36*h);
        vec3 color = texture2D(clouds,uv).rgb;
        color = mix(vec3(.68,.89,1.),color,smoothstep(-.03,.07,h));
        color = mix(color,vec3(.02,.24,.68),smoothstep(.55,.8,h));
        float light = max(0., dot(d,normalize(vec3(.45,.6,-.65))));
        color += vec3(1.,.92,.76)*(pow(light,80.)*.35+pow(light,1800.)*1.7);
        gl_FragColor = vec4(color,1.);
      }`
  }));
  sky.renderOrder = -1;
  return sky;
}

// The same height samples that form the shore drive the foam and lagoon colors.
export function lagoon(positions, n) {
  const depth = new Uint8Array(positions.count);
  for (let i = 0; i < depth.length; ++i)
    depth[i] = T.MathUtils.clamp(Math.round((8 - positions.getY(i)) * 5), 0, 255);
  const chart = new T.DataTexture(depth, n + 1, n + 1, T.RedFormat);
  chart.minFilter = chart.magFilter = T.LinearFilter;
  chart.needsUpdate = true;

  const data = new Uint8Array(256 * 256);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 256;
  const noise = new T.DataTexture(data, 256, 256, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.generateMipmaps = noise.needsUpdate = true;
  const geo = new T.PlaneGeometry(20000,20000).rotateX(-Math.PI/2);
  const sea = new T.Mesh(geo, new T.ShaderMaterial({
    vertexShader,
    uniforms: {
      chart: { value: chart }, noiseMap: { value: noise }, time: { value: 0 },
      uvScale: { value: n / ((n + 1) * SIZE) }
    },
    fragmentShader: `
      varying vec3 point;
      uniform float time, uvScale;
      uniform sampler2D chart, noiseMap;
      float noiseAt(vec2 uv){ return texture2D(noiseMap, uv).r; }
      void main(){
        vec2 p = point.xz;
        vec3 eye = cameraPosition - point;
        float dist = length(eye);
        float h = max(0.,texture2D(chart,.5+p*uvScale).r*51.-8.);
        float reef = noiseAt(p*.00014)*.65 + noiseAt(p*.0005)*.35;
        vec2 scroll = vec2(.0008,-.002)*time;
        float ripple = noiseAt(p*vec2(.001,.003)+scroll);
        float wave = noiseAt(p*vec2(.00055,.0014)-scroll);
        float shelf = h + (reef-.5)*14. + (ripple-.5)*2.;
        vec3 c = mix(vec3(.37,.94,.87),vec3(.01,.73,.82),smoothstep(0.,12.,shelf));
        c = mix(c,vec3(.015,.42,.76),smoothstep(6.,33.,shelf));
        c = mix(c,vec3(.015,.27,.61),smoothstep(23.,47.,shelf));
        c += (wave*.5 + ripple*.5 - .5)*.09 + (reef-.5)*.085;
        float surf = h + (ripple-.5)*1.4 + .36*sin(time*1.8+wave*5.);
        float foam = 1.-smoothstep(.15,1.2,surf);
        foam += (1.-smoothstep(.06,.43,abs(surf-2.2)))*wave;
        c = mix(c,vec3(.93,1.,1.),clamp(foam,0.,1.));
        float shine = pow(max(dot(normalize(eye),normalize(vec3(-.45,.6,.65))),0.),12.);
        float sparkle = noiseAt(p*vec2(.0012,.005)+scroll*1.7);
        c += smoothstep(.81-shine*.24,.87-shine*.2,sparkle*.61+wave*.39)*.86;
        float haze = smoothstep(1800.,8500.,dist);
        gl_FragColor = vec4(mix(c,vec3(.68,.89,1.),haze),1.);
      }`
  }));
  sea.position.y = .15;
  return sea;
}
