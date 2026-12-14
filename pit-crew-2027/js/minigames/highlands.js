import { T, hash, sin, cos, ease, clamp, abs, lerp, disc } from './holiday.js';
import { mix, canvas } from '../gfx.js';

// Trail distance is northward (-Z), and the river flows east across the ridge.
export const summit = 3450,
  ford = 1240,
  span = 96;
const curve = (p) => 93 * sin(p * 0.0034) + 43 * sin(p * 0.0076) - 31 * sin(p * 0.0017);
export const trail = (p) => lerp(curve(p), curve(ford), ease((196 - abs(p - ford)) / 100));
export const channel = (p) => abs(p - ford) < span;
export function grade(p) {
  const rise = 13 * sin(p * 0.005) + 27 * sin(p * 0.0023) + p * 0.028 + 61 * ease((p - 2420) / 830);
  return lerp(rise, 25, ease((235 - abs(p - ford)) / 135));
}
export function land(x, p) {
  const d = x - trail(p),
    k = ease((abs(d) - 12) / 135);
  const hillside = 13 * sin(p * 0.012 + x * 0.017) + 11 * cos(x * 0.03 - p * 0.016) + 34 * ease((-d - 96) / 220);
  const foliage = k * hillside + ease((abs(d) - 14) / 46) * 2.6 * sin(p * 0.074 + x * 0.065);
  const banks = ease((abs(p - ford) - 49) / 46);
  const height = lerp(4, grade(p) + foliage, banks);
  const edge = Math.max(ease((d - 135 - 46 * sin(p * 0.004)) / 340), ease((p - summit - 19) / 132));
  return lerp(height, -175, Math.max(edge, ease((-d - 372) / 134)));
}
export const ground = (x, p) => (channel(p) && abs(x - trail(ford)) < 18 ? 25 : land(x, p));
export const places = [
  { name: 'Heather Brae', from: 0, note: 'Even the sheep have the weekend off.' },
  { name: 'Rowan Wood', from: 505, note: 'No headsets. Just birds.' },
  { name: 'Silver Burn', from: 960, note: 'All that water and nobody wants inters.' },
  { name: 'Stag Hollow', from: 1530, note: 'Easy now. Let them come to us.' },
  { name: 'The Old Keep', from: 2040, note: 'Could use a little work on the garage.' },
  { name: 'High Pastures', from: 2790, note: 'We can see the boats from here.' },
  { name: 'Lochview Point', from: 3350, note: 'Nobody needs you for anything. Bliss.' },
];
export const region = (p) => places.findLastIndex((a) => p >= a.from);

// A relief mesh built once. The shader picks out path edges, rock and heather
// in world coordinates so the pattern stays put as the camera travels.
export function terrain(props) {
  const pos = [],
    map = [],
    tri = [];
  const cols = 150;
  for (let j = 0; j <= 498; j++) {
    const p = j * 8 - 240;
    for (let i = 0; i <= cols; i++) {
      const x = (i - cols / 2) * 8,
        y = land(x, p),
        k = j * (cols + 1) + i;
      pos.push(x, y, -p);
      map.push(x - trail(p), abs(p - ford), y - grade(p));
      if (i && j) tri.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
    }
  }
  // Bake soft contact and canopy shade onto the shared ground grid.
  const shadow = new Float32Array(pos.length / 3);
  for (const o of props) {
    const size = o.h ? o.h * 0.26 : o.r;
    const x = o.x - size * 0.55,
      p = o.p - size * 0.72,
      span = Math.ceil(size / 5);
    const a = Math.round(x / 8) + cols / 2,
      b = Math.round((p + 240) / 8);
    for (let i = a - span; i <= a + span; i++)
      for (let j = b - span; j <= b + span; j++) {
        const k = j * (cols + 1) + i,
          dx = (pos[k * 3] - x) / size,
          dz = (pos[k * 3 + 2] + p) / size;
        shadow[k] = Math.max(shadow[k], 0.36 * ease(1 - 0.56 * dx * dx - 0.54 * dz * dz + 0.57 * dx * dz));
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('shade', new T.Float32BufferAttribute(shadow, 1));
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('survey', new T.Float32BufferAttribute(map, 3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const mat = new T.ShaderMaterial({
    uniforms: { mist: { value: new T.Color() }, clock: { value: 0 } },
    vertexShader: `
   attribute vec3 survey;attribute float shade;varying float canopy;
   varying vec3 world,info,n;
   void main(){world=position;canopy=shade; info=survey;n=normal;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
    fragmentShader: `
   varying vec3 world,info,n;
   uniform vec3 mist;varying float canopy;
   uniform float clock;
   float rand(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
   void main(){
     vec2 p=world.xz;
     float d=length(world-cameraPosition);
     float r=rand(floor(p*2.)),s=rand(floor(p*.37));
     float h=sin(p.x*.085+cos(p.y*.042))+cos(p.y*.117+p.x*.024)+.51*sin(p.x*.31+p.y*.17);
     float bloom=smoothstep(1.03,1.61,h+r*.76+s*.47);
     vec3 grass=mix(vec3(.24,.35,.11),vec3(.75,.75,.21),.24*r+.19*s+.44+.12*h);
     vec3 c=mix(grass,mix(vec3(.29,.09,.23),vec3(.87,.42,.72),.65*r+.34*s),bloom);
     float stone=max(1.-smoothstep(.56,.86,n.y),smoothstep(8.,25.,-info.z));
     c=mix(c,vec3(.32,.29,.34)+.12*r+.12*s+.04*h,stone);
     float w=abs(info.x)+1.6*h+1.8*s;
     vec3 path=mix(vec3(.5,.32,.19),vec3(.99,.84,.58),.43*r+.31*s+.14+.07*h);
     c=mix(path,c,smoothstep(10.,15.,w));
     c*=.70+.34*max(0.,dot(n,normalize(vec3(.53,1.,-.44))))+.08*sin(.043*p.y+.02*p.x);
     if(info.y<69.){
       float wave=sin(.67*p.y+.38*sin(.35*p.x-clock*4.)+.03*p.x)+.6*sin(1.4*p.y+.2*p.x-clock*2.);
       vec3 water=mix(vec3(.075,.32,.45),vec3(.36,.83,.9),.42+.21*wave+.14*r);
       water+=smoothstep(1.46,1.8,wave+r*.35)*.42;
       c=mix(water,c,smoothstep(55.,65.,info.y+2.*h));
     }
     gl_FragColor=vec4(mix(c*(1.-canopy),mist,smoothstep(100.,1260.,d)*.85),1.);
   }`,
  });
  return new T.Mesh(geo, mat);
}
// Far ridges are painted in layers from a seeded height profile. Nearer
// layers scroll faster and mirror in the water below the horizon.
function ridge(index) {
  const [im, g] = canvas(1536, 288);
  const colors = [
    ['#706999', '#baa5c2'],
    ['#414675', '#927798'],
    ['#273d61', '#57657e'],
    ['#203653', '#475c5d'],
  ][index];
  function noise(x, k) {
    const i = Math.floor(x);
    return lerp(hash(i + k), hash(i + k + 1), x - i);
  }
  const line = [];
  for (let x = 0; x < im.width; x++) {
    const u = x * (1 + 0.16 * index) + index * 221;
    let h = 0;
    for (let j = 0; j < 7; j++) h += (noise((u * (1 << j)) / 109, j * 51) - 0.4) * 93 * Math.pow(0.53, j);
    line.push(142 - (1 - index * 0.241) * (62 + h * 0.69 + 25 * cos(u * 0.009)));
  }
  for (let x = 0; x < im.width; x++) {
    const top = Math.round(line[x]);
    for (let y = top; y < 144; y++) {
      const i = Math.floor(x + 0.46 * (y - top) + 4 * sin(y * 0.2 + x * 0.05));
      const a = line[Math.max(0, i - 4) % line.length],
        b = line[(i + 4) % line.length];
      const l = clamp(0.44 + 0.12 * (b - a) + 0.08 * sin(i * 1.15) + 0.18 * hash(x + 56 * y));
      const snow = index < 2 && y < 51 + sin(i * 0.25) * 5 + sin(i * 0.08) * 8 + 5 * l;
      g.fillStyle = snow ? mix('#baaed0', '#fff5ed', l) : mix(colors[0], colors[1], l);
      g.fillRect(x, y, 1, 1);
    }
  }
  g.save();
  g.translate(0, 288);
  g.scale(1, -1);
  g.globalAlpha = 0.15;
  g.drawImage(im, 0, 0, 1536, 144, 0, 0, 1536, 144);
  g.restore();
  return im;
}
let ranges;
export function vista(g, s, horizon, pan) {
  ranges ??= [0, 1, 2, 3].map(ridge);
  const dusk = ease((s.t - 0.19) / 0.47),
    night = ease((s.t - 0.64) / 0.34);
  const tint = (day, gold, blue) => mix(mix(day, gold, dusk), blue, night);
  const grad = g.createLinearGradient(0, horizon - 168, 0, horizon + 113);
  const fog = tint('#a6c4dc', '#ff9e53', '#7e648e');
  grad.addColorStop(0, tint('#134ba3', '#493e90', '#040d32'));
  grad.addColorStop(0.36, tint('#65baff', '#df6a60', '#293570'));
  grad.addColorStop(0.595, fog);
  grad.addColorStop(0.6, tint('#99c6e1', '#f7a26c', '#515880'));
  grad.addColorStop(1, tint('#09599a', '#613865', '#0a1f3c'));
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 288);
  g.save();
  g.translate(0, horizon);
  const sx = 379 - pan * 1.12 - s.p * 0.012,
    sy = -91 + s.t * 99;
  g.globalAlpha = night;
  for (let i = 0; i < 205; i++)
    disc(g, hash(i) * 512, -hash(i * 2 + 15) * 148, 0.2 + 0.53 * hash(i * 3), '#fffad8');
  disc(g, 125 - pan, -71, 10, '#fffcd8');
  g.globalAlpha = 1 - night;
  const flare = g.createRadialGradient(sx, sy, 7, sx, sy, 67);
  flare.addColorStop(0, '#fffbd3');
  flare.addColorStop(0.35, '#ffda8077');
  flare.addColorStop(1, '#ffbc5900');
  disc(g, sx, sy, 67, flare);
  disc(g, sx, sy, 11, '#ffffe4');
  for (let i = 0; i < 39; i++) {
    const x = ((hash(i) * 780 + 780 + 0.72 * s.clock - pan) % 780) - 113,
      y = -36 - 107 * hash(i + 46);
    for (let j = 0; j < 13; j++) {
      const r = hash(i * 34 + j);
      g.globalAlpha = (0.15 + 0.34 * r) * (1 - night);
      disc(
        g,
        x + 46 * r,
        y - 12 * hash(j * 11 + i),
        4 + 14 * hash(i * 51 + j),
        dusk > 0.5 ? '#ffd2ac' : '#fffaf3',
        0.44,
      );
    }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 4; i++) {
    const u = clamp(0.5 + (pan + s.x * (0.046 + i * 0.029) + s.p * (0.014 + i * 0.009)) / 768);
    g.drawImage(ranges[i], u * 768, 0, 768, 288, 0, -95, 512, 190);
  }
  for (let i = 0; i < 790; i++) {
    const y = hash(i * 5) * 188,
      x = hash(i) * 512 + 2 * sin(s.clock * 2 + i);
    g.globalAlpha = 0.06 + 0.26 * hash(i * 3);
    g.fillStyle = abs(x - sx) < 15 + y * 0.3 ? '#fffbd5' : '#a2e7ff';
    g.fillRect(x, y, 2 + hash(i * 11) * 11, 0.7);
  }
  g.restore();
  return fog;
}

// The surface clips the island meshes at the waterline. World-space ripples
// stay attached to the loch even while the walker pans the camera.
export function water() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, sun: { value: 0 }, mist: { value: new T.Color() } },
    vertexShader: `varying vec3 point;
   void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
   varying vec3 point;
   uniform float clock,sun;
   uniform vec3 mist;
   float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
   void main(){
     vec3 ray=point-cameraPosition;
     float d=length(ray);
     vec2 p=point.xz;
     float a=hash(floor(p*vec2(.05,.32)+vec2(clock*.31,0.)));
     float r=sin(p.y*.42+2.*sin(p.x*.06-clock)+clock*1.9)+.57*cos(.28*p.y+.018*p.x-clock*2.+a);
     float glint=exp(-13.*abs(ray.x/d-.19+.07*sun));
     vec3 c=mix(vec3(.028,.28,.44),vec3(.17,.55,.69),.41+.26*a+.13*r);
     c+=vec3(.12,.19,.24)*smoothstep(1.6,2.32,r+a);
     c=mix(c,mist,smoothstep(520.,3800.,d)*.63);
     c+=vec3(.99,.76,.44)*glint*(.1+smoothstep(.84,1.55,a+r))*(.33+.7*sun);
     gl_FragColor=vec4(c,1.-smoothstep(3350.,7200.,d));
   }`,
  });
  const geo = new T.PlaneGeometry(16000, 18000);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -87, -4800);
  return new T.Mesh(geo, mat);
}
