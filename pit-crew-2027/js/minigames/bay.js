import {
  T,
  v,
  pi,
  white,
  black,
  gold,
  gem,
  cone,
  reach,
  sin,
  cos,
  stroke,
  disc,
  clamp,
  hash,
  ease,
} from './holiday.js';
import { text } from '../font.js';
const orange = '#ff5c05',
  teal = '#00c9bd',
  ink = '#111831';
import { WW, WH, JETTY, jettyY, scale, bankAngle, crest } from './lagoon.js';
import { vessel } from './vessels.js';
let terrain, sky;
// A direction-only sky, sampled by world azimuth. The north-facing view
// starts between the volcano and sunset. Blend across the far side seam.
const north = 0.477,
  sunBearing = -pi / 2 + (0.552 - north) * pi * 2;
function skyDome(im) {
  const tex = new T.Texture(im);
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  tex.wrapS = T.RepeatWrapping;
  const sky = new T.Mesh(
    new T.SphereGeometry(9000, 48, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { day:{value:0}, painting: { value: tex }, north: { value: north } },
      vertexShader: `varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D painting;
   uniform float north,day;varying vec3 ray;
   void main(){
     vec3 r=normalize(ray);
     float u=fract(north+.25+atan(r.z,r.x)/6.2831853);
     float v=.503+asin(r.y)*.53;
     vec3 c=texture2D(painting,vec2(u,v)).rgb;
     // In sky coordinates the sun moves down behind the actual painted cloud bands.
     float altitude=mix(.205,-.106,day);
     float radius=length(vec2((u-.552)*6.2831853,asin(r.y)-altitude));
     float disk=1.-smoothstep(.077,.081,radius);
     float horizon=smoothstep(.001,.007,r.y);
     float cloud=1.-smoothstep(.24,.51,c.g+.11*(1.-c.b));
     float veil=1.-.92*cloud;
     c+=vec3(.24,.16,.015)*exp(-radius*9.)*veil*horizon;
     c=mix(c,vec3(1.,.94-.25*day,.39),disk*horizon*veil*smoothstep(.72,.95,c.r));
     float fade=1.-smoothstep(0.,.014,min(u,1.-u));
     gl_FragColor=vec4(mix(c,texture2D(painting,vec2(1.-u,v)).rgb,.5*fade),1.);
   }`,
    }),
  );
  sky.renderOrder = -99;
  return sky;
}

function coast({ islands, isR, edges }) {
  const sea = new T.Group(),
    pos = [],
    colors = [];
  function face(a, b, c, col) {
    pos.push(...a, ...b, ...c);
    const rgb = new T.Color(col).multiplyScalar(0.78 + 0.3 * hash(pos.length)).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  function strip(points) {
    let prev;
    for (const row of points) {
      if (prev)
        for (let i = 1; i < row.length; i++) {
          const c = ['', '#ffe29e', '#86ae36', '#428742', '#644150'][i];
          face(prev[i - 1], prev[i], row[i], c);
          face(prev[i - 1], row[i], row[i - 1], c);
        }
      prev = row;
    }
  }
  for (const s of islands) {
    const rows = [];
    for (let j = 0; j <= 64; j++) {
      const a = (j * pi) / 32,
        r = isR(s, a),
        h = 30 + 23 * sin(3 * a) + 12 * cos(7 * a);
      rows.push(
        [1, 0.87, 0.68, 0.39, 0].map((k, i) => [
          s.x + s.rx * k * r * cos(a),
          [-0.23, 5, 15, 38 + 0.63 * h, 92][i],
          s.y + s.ry * k * r * sin(a),
        ]),
      );
    }
    strip(rows);
  }
  edges.forEach((bank, i) => {
    const rows = [];
    for (let j = -10; j <= Math.ceil((i < 2 ? WW : WH) / 20) + 10; j++) {
      const d = j * 20,
        b = bank(d);
      rows.push(
        [0, 27, 49, 88, 146].map((offset, k) => {
          const side = b + offset * (i % 2 ? 1 : -1);
          const y = [-0.27, 5, 9, 14 + hash(j) * 20, 41 + hash(j + 29) * 38][k];
          return i < 2 ? [d, y, side] : [side, y, d];
        }),
      );
    }
    strip(rows);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  sea.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  const surface=waterField();
  const mat = new T.ShaderMaterial({
    uniforms: {
      wakeMap:{value:surface.texture}, origin:{value:surface.origin},
      hulls: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
      day:{value:0}, clock: { value: 0 },
      sunDir: { value: new T.Vector2(cos(sunBearing), sin(sunBearing)) },
    },
    vertexShader: `
   uniform float clock;
   uniform vec2 origin;
   uniform sampler2D wakeMap;
   varying vec3 water;
   varying vec2 fieldUV;
   void main(){
     // Fine grid under the skis, stretching smoothly out to the horizon.
     vec2 q=position.xy;
     vec2 local=q*(310.+7200.*pow(abs(q),vec2(5.)));
     vec2 p=origin+local;
     fieldUV=.5+local/1280.;
     float wake=texture2D(wakeMap,fieldUV).r;
     float swell=.21*sin(.058*p.x+.034*p.y+1.52*clock)+.16*cos(.073*p.y-.026*p.x-clock);
     water=vec3(p.x,swell+wake*6.4,p.y);
     gl_Position=projectionMatrix*viewMatrix*vec4(water,1.);
   }`,
    fragmentShader: `
   uniform float clock,day;uniform vec2 sunDir;uniform vec4 hulls[4];
   varying vec3 water;
   uniform sampler2D wakeMap;
   varying vec2 fieldUV;
   float rand(vec2 p){return fract(sin(dot(p,vec2(34.247,111.57)))*1437.87);}
   void main(){
    vec2 p=water.xz;
    float d=distance(p,cameraPosition.xz);
    vec2 q=floor(p*vec2(.29,.71)+vec2(.51*sin(p.y+.8*clock),1.8*sin(.31*p.x+clock)));
    q.y+=sin(clock*1.7+p.x*.29);
    float a=rand(floor(q+sin(p)*.2));
    float wave=sin(p.y*.49+clock+p.x*.08+1.7*sin(.092*p.x+clock)+.37*sin(.47*p.x-clock));
    float l=.17*sin(q.y*1.9+.31*q.x+clock*3.)+.19*wave+.45*a+
       .12*sin(.28*p.x+.15*p.y+.81*cos(.08*p.y-clock)-clock);
    float crest=texture2D(wakeMap,fieldUV).r;
    vec3 normal=normalize(cross(dFdx(water),dFdy(water)));
    l+=clamp(dot(normal.xz,vec2(-.46,.68)),-.26,.26);
    float horizon=smoothstep(80.,950.,d);
    float stripe=length(normalize(p-cameraPosition.xz)-sunDir)+.095*l;
    float sun=1.-smoothstep(.01,.06+a*.135,stripe);
    vec3 c=mix(vec3(.005,.24,.38),vec3(.02,.83,.77),clamp(l+.28,0.,1.));
    c=mix(c,vec3(.21,.33,.64),horizon*.84);
    c+=vec3(.58,.61,.7)*smoothstep(.71,.94,l);
    c=mix(c,vec3(1.,.38+.57*a,.28),(1.-smoothstep(.60,.92,day))*sun*clamp(l+.26+horizon*.42,0.,1.));
    for(int i=0;i<4;i++){
      vec4 boat=hulls[i];
      vec2 offset=p-boat.xy;
      vec2 forward=boat.zw;
      vec2 uv=vec2(dot(offset,forward),dot(offset,vec2(-forward.y,forward.x)));
      float hull=length(uv/vec2(77.,30.));
      float ripple=hull+.06*wave+.06*a;
      c*=.57+.43*smoothstep(.76,1.6,ripple);
      c+=vec3(.58,.66,.71)*(1.-smoothstep(.0,.11,abs(ripple-.93)))*smoothstep(.42,.87,a);
    }
    float foam=smoothstep(.12,.74,crest*(.72+.68*a)+.05*wave);
    c=mix(c,vec3(.85,.99,1.),foam*.91);
    gl_FragColor=vec4(c,1.-smoothstep(1750.,5250.,d));
   }`,
    transparent: true,
    side:T.DoubleSide,
    depthWrite: true,
  });
  const sheet = new T.Mesh(new T.PlaneGeometry(2,2,256,256), mat);
  sheet.frustumCulled=false;
  sheet.renderOrder = -1;
  sea.add(sheet);
  return { sea, mat, surface };
}
function palm(G, x, y, z, h, k) {
  const tip = v(x + h * 0.18 * sin(k), y + h, z + 5 * cos(k));
  G.link(v(x, y, z), tip, 3.6, '#974633', 'facet');
  for (let j = 0; j < 7; j++) {
    const a = j * 0.9 + k;
    const mid = tip.clone().add(v(9 * cos(a), 4, 9 * sin(a)));
    const end = tip.clone().add(v(19 * cos(a), -4 + 4 * sin(j), 19 * sin(a)));
    G.link(tip, mid, 5, j % 2 ? '#5fa025' : '#abca24', 'facet', 'shard', 5);
    G.link(mid, end, 4, j % 2 ? '#237130' : '#418936', 'facet', 'shard', 6);
  }
}
function rider(G, s, t) {
  const sanna = s.driver === 'sanna';
  const accent = sanna ? orange : teal,
    skin = sanna ? '#efa166' : '#854126',
    coat = sanna ? '#fb2272' : orange;

  const speed = clamp(Math.hypot(s.vx, s.vy) / 190);
  const bank = bankAngle(s);
  G.local(s.x, s.z + (s.swell||0) + 0.44 + 0.36 * sin(t * 4 + s.ph), s.y, -s.a, 0, () => {
    // Run the hull along local X and bank the rider with the ski.
    const parent = G.base;
    G.base = parent.clone().multiply(new T.Matrix4().makeRotationX(bank));
    G.local(0, 0, 0, 0, 0.084 * speed + 0.03 * sin(t * 7 + s.ph), () => {
      gem(G, ink, -1, 1, 0, 39, 5.4, 15);
      G.soft(white, -4, 1.56, 0, 27, 1.4, 14);
      gem(G, accent, 0, 3.05, 0, 38, 5, 14.4);
      G.soft(accent, -10, 3, 0, 15, 2, 12.5);
      G.soft('#2c2140', -3, 5, 0, 17, 4.7, 7);
      G.soft('#645374', -7, 6, 0, 8, 2.4, 6);
      G.soft(accent, 9, 5, 0, 12, 7, 11, 0, 0, -0.1);
      G.soft('#191334', 10, 8, 0, 7, 2.1, 8);
      for (const q of [-1, 1]) {
        G.box(gold, -14, 4.18, 2.63 * q, 2.8, 0.29, 6, 0, q * 0.63, 0, 'glow');
        G.box(white, -10, 4.16, 4.83 * q, 8.8, 0.25, 1.16, 0, 0.17 * q);
      }
      G.link(v(8, 6, 0), v(6, 10, 0), 1.24, black);
      G.link(v(6, 10, -5), v(6, 10, 5), 0.68, ink);
      const lean = 0.31 + speed * 0.46,
        body = -3.6 + 4.55 * lean,
        head = body + 2.93 * lean;
      gem(G, '#57208f', -3, 8.4, 0, 6, 4, 7.5);
      for (const q of [-1, 1]) {
        G.link(v(-3, 8, 2.3 * q), v(1, 6, 4.7 * q), 3.41, sanna ? '#f3620e' : '#561390', 'facet');
        G.link(v(1, 6, 4.7 * q), v(-4, 3.5, 5.3 * q), 2.12, skin);
        reach(G, v(body + lean, 14, 3.3 * q), v(6, 10, 4.3 * q), v(-0.8, -0.32, q), 4.6, 1.6, ink, skin);
      }
      G.soft(coat, body, 12, 0, 5.05, 7.83, 8.1, 0, 0, -lean);
      for (let i = 0; i < 2; i++)
        G.soft(ink, body + lean * (i * 2 - 2), 10 + i * 2, 0, 5.24, 0.85, 8.24, 0, 0, -lean);
      G.box(gold, body - 2.28, 13.5, 0, 0.36, 2.1, 1.12, 0, 0, -lean);
      gem(G, skin, head, 16.5, 0, 4, 5, 4.36);
      const hair = sanna ? '#ffbf23' : '#1a1120';
      gem(G, hair, head - 0.67, 17.74, 0, 5.1, 4.58, 5.27);
      if (sanna) {
        const tail = v(head - 5.8, 18 + sin(t * 10) * 0.64, 1.35 + sin(t * 5));
        G.link(v(head - 2, 18, 0), tail, 2.4, hair, 'facet', 'gem');
        G.link(tail, v(head - 8, 15.3 + speed * 2.1, tail.z + 1), 2.3, hair, 'facet', 'gem');
        gem(G, ink, head - 2.68, 18, 0, 1.2, 2.6, 2.6);
      } else {
        G.ball(hair,head-.23,18.12,0,5.24,4.65,5.52);
        G.ball('#302234',head+.45,19.08,0,4.21,2.86,4.73);
        G.ball(hair,head-1.47,17.25,0,2.54,4.85,4.87);
      }
    });
    G.base = parent;
  });
  // The spray follows ballistic arcs in the moving stern frame.
  if (s.z < 1 && speed > 0.035)
    G.local(s.x, 0, s.y, -s.a, 0, () => {
      for (let k = 0; k < 96; k++) {
        const a = (t * (1.63 + hash(k) * 0.76) + hash(k + 43)) % 1,
          side = k % 2 ? 1 : -1;
        const f = 0.91 + hash(k + 2) * 1.92;
        G.part(
          'shard',
          k % 3 ? '#eeffff' : '#a7defc',
          4 - a * 39,
          0.6 + 4 * a * (1 - a) * speed * (1 + hash(k + 68) * 6),
          side * (6 + a * (4 + 8 * hash(k - 2))),
          f * 1.9,
          f * speed,
          f * 0.87,
          0,
          0.31 * side,
          1 - a * 2,
          'glow',
        );
      }
    });
}

const haze = new T.Fog(0xc589ad, 1250, 5600);
export function bay(view, g, s) {
  const { G, cam, scene } = view,
    { p, f, t, day, buoys, sails, boats, spray, islands, isR, edges } = s;
  terrain ??= coast(s);
  terrain.mat.uniforms.clock.value = t;terrain.mat.uniforms.day.value=day;
  const fleet = [...sails, ...boats];
  const distance = (b) => (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
  fleet.sort((a, b) => distance(a) - distance(b));
  terrain.mat.uniforms.hulls.value.forEach((u, i) => {
    const b = fleet[i],
      size = b.kind === 'sail' ? 1.18 : 1;
    u.set(b.x, b.y, size * cos(b.a), size * sin(b.a));
  });
  view.start(g, null, { fog: haze, warm: true });
  if (view.ready) sky ??= skyDome(view.im);
  else {
    g.fillStyle = '#e595ae';
    g.fillRect(0, 0, 512, 288);
  }
  scene.add(terrain.sea);
  const speed = Math.hypot(p.vx, p.vy),
    pace = clamp(speed / 210);
  const ax = cos(p.a),
    az = sin(p.a),
    behind = (55 + 6 * pace) / 0.62;
  cam.fov = 45 + 3 * pace;
  cam.far = 11000;
  cam.updateProjectionMatrix();
  cam.position.set(p.x - ax * behind, 27.5 + p.z * 0.59 + 0.2 * sin(t * 3), p.y - az * behind);
  cam.lookAt(p.x, cam.position.y - 10.5, p.y);
  if (sky) {
    sky.material.uniforms.day.value=day;sky.position.copy(cam.position);
    scene.add(sky);
  }
  const near = (x, z, d = 2600) => Math.hypot(x - p.x, z - p.y) < d && (x - p.x) * ax + (z - p.y) * az > -18;
  for (const i of islands)
    if (near(i.x, i.y, 2950)) {
      for (let j = 0; j < 22; j++) {
        const a = (j * 2 * pi) / 22 + i.i;
        const r = isR(i, a) * (0.59 + 0.18 * hash(j + i.i));
        palm(G, i.x + cos(a) * i.rx * r, 8, i.y + sin(a) * i.ry * r, 26 + hash(j + i.i) * 39, a);
      }
    }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j * 80 < (i < 2 ? WW : WH); j++) {
      const u = j * 80,
        w = edges[i](u) + (i % 2 ? 34 : -34);
      const x = i < 2 ? u : w,
        z = i < 2 ? w : u;
      if (near(x, z, 1970)) palm(G, x, 4, z, 31 + hash(j) * 38, j);
    }
  G.box('#7f4227', JETTY.x, 2, jettyY() - 110, 20, 5, 220);
  G.box('#a86845', JETTY.x, 2, jettyY() - 229, 56, 5, 26);
  for (const b of buoys) {
    const y = 1 + 0.74 * sin(t * 4 + b.ph);
    G.local(b.x, y, b.y, 0, 0.109 * sin(t * 3 + b.ph), () => {
      cone(G, '#fa1a27', 0, 6, 0, 14, 16, 14);
      G.part('rod', white, 0, 2, 0, 11, 2.4, 11);
      G.part('rod', white, 0, 7, 0, 6.5, 2, 6.5);
      G.part('rod', ink, 0, 14, 0, 0.74, 9, 0.74);
      G.box(b.c, 2, 17, 0, 4, 3, 1);
    });
  }
  const models = [];
  for (const b of fleet) {
    if (!near(b.x, b.y, 4550)) continue;
    models.push(vessel(G, b, t, scene));
  }
  terrain.surface.update(p,[p,f,...fleet]);
  for (const m of spray) G.part('shard', white, m.x, m.z, m.y, 1, 2, 1, 0, 0, m.t, 'glow');
  rider(G, p, t);
  rider(G, f, t);
  view.end(g, cam);
  scene.remove(terrain.sea, ...models);
  if (sky) scene.remove(sky);
  g.save();
  g.fillStyle = 'rgba(30,13,72,' + 0.67 * ease((day - 0.42) / 0.58) + ')';
  g.fillRect(0, 0, 512, 288);
  // Plan view of hazards and companion, with north always up.
  const mapScale = 0.047 / scale;
  g.translate(49, 242);
  disc(g, 0, 0, 34, '#e1f4f8');
  disc(g, 0, 0, 33, '#052539ca');
  g.save();
  g.beginPath();
  g.arc(0, 0, 32, 0, pi * 2);
  g.clip();
  for (const i of islands)
    disc(g, (i.x - p.x) * mapScale, (i.y - p.y) * mapScale, i.rx * mapScale, '#a3bf56', i.ry / i.rx);
  for (const b of buoys) disc(g, (b.x - p.x) * mapScale, (b.y - p.y) * mapScale, 0.86, '#ffa25b');
  for (let i = 0; i < 4; i++) {
    const line = [];
    for (let j = -700 * scale; j <= 700 * scale; j += 30 * scale) {
      const u = (i < 2 ? p.x : p.y) + j,
        d = edges[i](u) - (i < 2 ? p.y : p.x);
      line.push(i < 2 ? [j * mapScale, d * mapScale] : [d * mapScale, j * mapScale]);
    }
    stroke(g, '#ffe6b3', 1.64, ...line);
  }
  for (const b of [...sails, ...boats]) disc(g, (b.x - p.x) * mapScale, (b.y - p.y) * mapScale, 1.8, white);
  const fd = Math.hypot(f.x - p.x, f.y - p.y) * mapScale;
  const mark = Math.min(29, Math.max(7, fd)) / (fd || 1);
  disc(
    g,
    (f.x - p.x) * mapScale * mark,
    (f.y - p.y) * mapScale * mark,
    2.89,
    f.driver === 'sanna' ? orange : teal,
  );
  g.rotate(p.a);
  stroke(g, p.driver === 'sanna' ? orange : '#42ffeb', 2, [-3, -3], [4, 0], [-3, 3]);
  g.restore();
  g.translate(418, 0);
  disc(g, 0, 0, 36, black);
  disc(g, 0, 0, 34, '#c7cde3');
  disc(g, 0, 0, 32, '#081027');
  const point = (n, d) => [cos(pi * (0.78 + 1.44 * n)) * d, sin(pi * (0.78 + 1.44 * n)) * d];
  for (let i = 0; i <= 24; i++)
    stroke(g, i > 19 ? orange : white, i % 4 ? 0.89 : 2, point(i / 24, 30), point(i / 24, i % 4 ? 27 : 23));
  stroke(g, '#ff5723', 2, [0, 0], point(pace, 25));
  disc(g, 0, 0, 3.4, gold);
  text(g, Math.round(speed * 0.53) + ' KM/H', 0, 12, white, { align: 'center', italic: true });
  g.restore();
}

// Rasterise spreading port and starboard crests into a world-aligned height
// texture. Nothing is drawn over the lake. The water itself carries the wake.
function waterField(){
  const n=512, cell=2.5, origin=new T.Vector2();
  const data=new Uint8Array(n*n);
  const texture=new T.DataTexture(data,n,n,T.RedFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  function update(player,craft){
    origin.set(Math.round(player.x/cell)*cell,Math.round(player.y/cell)*cell);
    data.fill(0);
    for(const b of craft)for(const w of b.wake){
      const x=(w.x-origin.x)/cell+n/2-.5, y=(w.y-origin.y)/cell+n/2-.5;
      if(x< -64||y< -64||x>n+64||y>n+64)continue;
      const {height,spread,width}=crest(w,b.kind);
      const depth=b.kind?8:5;
      const radius=Math.ceil(Math.max(width,depth)/cell);
      for(const side of [-1,1]){
        const cx=x+side*w.nx*spread/cell,cy=y+side*w.ny*spread/cell;
        const ix=Math.round(cx),iy=Math.round(cy);
        const fade=Math.min(1,Math.min(ix,iy,n-1-ix,n-1-iy)/32);
        if(fade<=0)continue;
        for(let j=Math.max(1,iy-radius);j<=Math.min(n-2,iy+radius);j++){
          for(let i=Math.max(1,ix-radius);i<=Math.min(n-2,ix+radius);i++){
            const dx=(i-cx)*cell,dy=(j-cy)*cell;
            const across=(dx*w.nx+dy*w.ny)/width, along=(dy*w.nx-dx*w.ny)/depth;
            const h=1-across*across-along**4;
            if(h<=0)continue;
            const k=j*n+i;
            data[k]=Math.max(data[k],Math.round(fade*height*h*h*255/6.4));
          }
        }
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,origin,update};
}
