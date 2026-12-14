import {
  T,
  pi,
  v,
  sin,
  cos,
  abs,
  gem,
  cone,
  hash,
  clamp,
  white,
  black,
  gold,
  reach,
  disc,
  stroke,
  ease,
  sparkle,
} from './holiday.js';
import { text } from '../font.js';
let terrain;
function hills(w) {
  const colors = new Uint8Array(600 * 450 * 4);
  for (let i = 0; i < w.dS.length; i++) {
    colors[i * 4] = Math.min(255, w.dT[i] * 6);
    colors[i * 4 + 1] = clamp(0.5 + w.dS[i] / 52) * 255;
    colors[i * 4 + 2] = w.gl[i] * 255;
    colors[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(colors, 600, 450);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const mat = new T.ShaderMaterial({
    uniforms: { survey: { value: map }, clock: { value: 0 } },
    vertexShader: `
    varying vec3 world;
    void main(){world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}
  `,
    fragmentShader: `
    varying vec3 world;
    uniform sampler2D survey;
    uniform float clock;
    float grain(vec2 p){return fract(sin(dot(p,vec2(74.34,31.3)))*2154.73);}
    void main(){
     vec2 p=world.xz;
     float d=distance(cameraPosition.xz,p);
     vec3 data=texture2D(survey,p/vec2(2400.,1800.)).rgb;
     float r=grain(floor(p*2.5)),s=grain(floor(p*.36));
     float a=sin(p.x*.06+cos(p.y*.13))*cos(p.y*.14)+s*.53+r*.31;
     vec3 heath=mix(vec3(.35,.35,.09),vec3(.63,.72,.13),s*.3+r*.72);
     heath=mix(heath,vec3(.66,.16,.59)+r*vec3(.28,.32,.15),smoothstep(.48,.69,a-data.b*.32));
     vec3 dirt=mix(vec3(.46,.31,.24),vec3(.96,.82,.54),r*.58+s*.4);
     vec3 c=mix(dirt,heath,smoothstep(.17,.26,data.r+.06*(s-.4)));
     if(data.g<.51)c=mix(vec3(.061,.37,.55),vec3(.68,.94,1.),clamp(.23+r*.37+.32*sin(.27*p.x+clock*3.+1.1*p.y),0.,1.));
     if(data.g>.5&&data.g<.57)c=mix(c,vec3(.41,.31,.26),.54);
     float edge=168.+22.*sin(p.x*.0061)+12.*sin(p.x*.017+1.);
     c*=.86+.09*cos(p.x*.07)+.06*sin(p.y*.12);
     gl_FragColor=vec4(c,(1.-smoothstep(165.,365.,d))*smoothstep(edge-6.,edge+3.,p.y));
    }`,
    transparent: true,
    depthWrite: false,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(3000, 2400), mat);
  plane.rotation.x = -pi / 2;
  plane.position.set(1200, 0, 900);
  plane.renderOrder = -1;
  return plane;
}
const skin = '#aa5529',
  shirt = '#009090',
  rust = '#e15309',
  khaki = '#bd915c';
function dev(G, s, speed) {
  const { px, py, clock, dist, yaw, wet } = s;
  const step = dist * 0.194,
    bob = 0.49 * sin(step * 2) * speed + 0.09 * cos(clock * 2.45);
  G.local(px, wet ? -1.12 : 0, py, yaw, 0, () => {
    G.ao(0, 0, 23, 13);
    for (const sd of [-1, 1]) {
      const march = sin(step) * sd * speed,
        up = Math.max(0, cos(step) * sd) * speed;
      const foot = v(2.39 * sd, 1 + up * 2.72, 5 * march);
      const knee = v(2.56 * sd, 7.25 + 0.79 * up, 2.49 * march - 1.2 - 3 * up);
      G.link(v(2.21 * sd, 14 + bob, 0), knee, 4.31, khaki, 'facet');
      G.link(knee, foot, 3.42, '#92663e', 'facet');
      gem(G, khaki, knee.x, knee.y, knee.z, 4, 4, 4);
      G.soft('#41262b', foot.x, foot.y, foot.z - 0.71, 3.77, 2.61, 6.18);
      G.box(black, foot.x, foot.y - 0.79, foot.z - 0.74, 3.97, 0.88, 6.21);
      G.soft('#aa7441', 3.77 * sd, knee.y + 3.6, knee.z * 0.6, 1.4, 3.21, 3.22);
    }
    G.local(0, bob, 0, 0, 0.034 * sin(step) * speed, () => {
      G.soft(khaki, 0, 14, 0, 9.6, 5.4, 6.1);
      G.soft('#513025', 0, 15.34, 0, 9.8, 2, 6.4);
      G.soft(shirt, 0, 20.51, -0.62, 10.15, 10.82, 6.9, -0.18);
      G.link(v(0, 24, -1.16), v(0, 28, -1.46), 4.27, skin);
      G.local(0, 29.32, -1.75, -0.46 + 0.19 * sin(clock * 0.86), 0.015, () => {
        gem(G, skin, 0, 0, 0, 7.59, 9.13, 7.89);
        gem(G, '#180f19', -0.27, 2.76, 0.64, 8.68, 6.78, 9.02, 0.13);
        gem(G, '#18131f', 0, 0.61, 2.12, 8.42, 6.64, 6.17);
        gem(G, skin, 0.24, -0.35, -3.68, 1.74, 1.73, 1.7);
        for (const sd of [-1, 1]) {
          gem(G, skin, sd * 3.68, -0.53, -0.25, 1.41, 2.37, 1.48);
          G.link(v(sd * 3.81, 0.09, -0.23), v(sd * 3.25, 0.13, -3.84), 0.31, black);
          G.part('hoop', black, sd * 1.79, 0.03, -3.96, 3, 2.94, 6);
          G.ball('#281718', sd * 1.69, 0.01, -3.61, 0.54, 0.7, 0.6);
        }
        G.box(black, 0, 0.1, -4, 1.56, 0.31, 0.24);
      });
      // Framed pack with a rolled mat, cinch straps and hip buckle.
      G.soft('#ac3905', 0, 20.16, 4.24, 10.24, 12.78, 7.82, -0.21);
      G.soft('#ff6514', 0, 20, 5.37, 10.28, 11.72, 7.29, -0.21);
      G.soft('#fe7221', 0, 17.45, 8.55, 8.11, 5.74, 2.71, -0.19);
      G.part('rod', '#ffb315', 0, 27, 4.8, 4.88, 14, 4.88, 0, 0, pi / 2, 'facet');
      for (const sd of [-1, 1]) {
        G.part('disk', '#aa5605', sd * 7.06, 27, 4.8, 3.69, 0.21, 3.69, 0, 0, pi / 2);
        G.part('disk', gold, sd * 7.18, 27, 4.8, 2.31, 0.21, 2.31, 0, 0, pi / 2);
        G.part('disk', '#412820', sd * 4.15, 27, 4.8, 5.15, 1.04, 5.15, 0, 0, pi / 2);
        G.box('#40242a', sd * 3.36, 21.11, 8.62, 0.98, 9.11, 0.79, -0.21);
        G.soft('#eca537', sd * 3.36, 21.62, 9, 1.63, 1.35, 1);
        G.link(v(sd * 3.36, 25.33, 4.16), v(sd * 3.88, 25.53, -4.22), 1.71, '#26323a');
        G.link(v(sd * 3.88, 25.53, -4.22), v(sd * 3.37, 16.41, -3.69), 1.69, '#26323a');
        const march = sin(step) * speed * sd,
          hand = v(sd * 8.5, 16 + 0.86 * march, -5.61 - 5 * march);
        reach(G, v(sd * 4.87, 23, -1.19), hand, v(sd * 0.2, -0.2, 1), 6.44, 2.71, shirt, skin);
        G.link(hand, v(sd * 9, -bob + 1.25 * speed * Math.max(0, sd * cos(step)), hand.z + 1.9), 0.51, '#371c19');
        G.part('rod', black, hand.x, hand.y + 1.5, hand.z, 1.24, 2.54, 1.24);
        G.part('rod', gold, hand.x, hand.y - 2, hand.z + 0.21, 0.65, 1.5, 0.65);
      }
    });
  });
}
function animal(G, a, t, sheep) {
  const fur = sheep ? '#f4e4bb' : '#ae6331',
    step = a.s === 'graze' || sheep ? 0 : sin(t * 14);
  G.local(a.x, 0, a.y, a.flip ? pi : 0, 0, () => {
    G.ao(1, 0, 29, 16);
    gem(G, fur, 0, 9, 0, 18, 11, 9);
    const h = sheep || a.s === 'graze' ? 6 + 4 * sin(t + a.x) : 18;
    G.link(v(5, 10, 0), v(10, h, 0), 4.6, fur, 'facet');
    gem(G, sheep ? black : '#84421d', 11, h, 0, 6, 5, 4.3);
    for (const side of [-1, 1]) {
      gem(G, black, 10, h + 1, side * 2.37, 1.76, 1.75, 1.09);
      for (const end of [-1, 1])
        G.link(
          v(end * 5, 8, side * 2),
          v(end * 5 + 3 * step * end * side, 0, side * 2),
          1.51,
          sheep ? black : fur,
        );
    }
  });
}
const haze = new T.Fog(0xc6aed1, 92, 360);
export function glen(view, g, s) {
  const { G, cam, scene } = view,
    { w, px, py, clock, t, vx, vy, small, deer, birds, ripples, boom } = s;
  terrain ??= hills(w);
  terrain.material.uniforms.clock.value = clock;
  view.start(g, view.im, { fog: haze });
  scene.add(terrain);
  const speed = clamp(Math.hypot(vx, vy) / 63);
  cam.fov = 46;
  cam.far = 700;
  cam.updateProjectionMatrix();
  const d = 56 + 15 * boom,
    X = px + 18 - 12 * boom,
    Y = 22.9 + 20 * boom;
  cam.position.set(X, Y, py + d);
  cam.lookAt(X, 22.2 - 5 * boom, py);
  dev(G, s, speed);
  const visible = (x, z) => z > py - 302 && z < py + 16 && abs(x - X) < (py + d - z) * 0.85 + 10;
  for (const { x, y, s: spr, ph, r } of w.things) {
    if (!visible(x, y)) continue;
    if (spr === w.SPR.sign) {
      G.box('#77462a', x, 10, y, 2.54, 21, 2.34);
      G.box('#693117', x, 16, y, 18, 6, 1.7, 0, 0.23, 0.12);
      G.box('#b36e33', x, 16, y + 0.72, 17.62, 5.41, 0.74, 0, 0.23, 0.12);
      G.text('TRAIL >', white, x, 16, y + 1.32, 14, 3.21, 0, 0.23, 0.12);
      G.box(white, x, 10, y + 1.26, 2.09, 2.55, 0.1);
      G.box('#cf1427', x, 10, y + 1.36, 2.09, 0.89, 0.1);
    } else if (spr === w.SPR.bench) {
      G.box('#854020', x, 8, y, 25, 2, 7);
      G.box('#a57043', x, 14, y + 3, 25, 8, 1.54);
      for (const side of [-1, 1]) G.box('#66331a', x + side * 9, 4, y, 2, 8, 5);
    } else if (w.SPR.rock.includes(spr)) {
      gem(G, '#645459', x, 1, y, 2.29 * r, 1.73 * r, 1.89 * r, ph + 0.35);
      gem(G, '#788339', x - 2, r * 0.58, y, 1.82 * r, 0.63 * r, 1.19 * r, 0.31);
    } else {
      const h = (20 + 16 * hash(ph)) * (1 - 0.47 * ease((y - 1200) / 210)) * ease((302 - py + y) / 82);
      G.part('rod', '#543124', x, h * 0.3, y, 3.7, h * 0.63, 3.68);
      for (let i = 0; i < 3; i++)
        cone(
          G,
          ['#173b29', '#295433', '#527234'][i],
          x,
          h * (0.45 + 0.18 * i),
          y,
          h * (0.62 - 0.1 * i),
          h * 0.53,
          h * (0.62 - 0.1 * i),
          0.03 * sin(ph + clock),
          ph,
        );
    }
    G.ao(x, y, 29, 19);
  }
  if (w.bridge && visible(w.bridge.x, w.bridge.y)) {
    const { x, y } = w.bridge;
    for (let i = -6; i <= 6; i++) G.box('#a57144', x, 0.31, y + i * 4.51, 26, 1, 4.24);
    for (const sd of [-1, 1]) {
      for (let i = -1; i <= 1; i++) G.box('#54281a', x + sd * 13, 5, y + i * 28, 1.5, 10, 1.5);
      G.box('#995432', x + sd * 13, 10, y, 1.46, 1.48, 57);
    }
  }
  // World-space clumps stay anchored when Dev walks past.
  for (let i = -10; i <= 10; i++)
    for (let j = -15; j <= 1; j++) {
      const u = Math.floor(px / 8) + i,
        b = Math.floor(py / 8) + j,
        k = u * 143 + b;
      const x = u * 8 + hash(k) * 8,
        y = b * 8 + hash(k + 53) * 8;
      if (!visible(x, y) || y < 175 || w.at(w.dS, x, y) < 2) continue;
      const gap = w.at(w.dT, x, y);
      if (gap < 8) {
        gem(G, '#88736a', x, 0, y, 1.21 + hash(k) * 2, 0.91, 1.74);
        continue;
      }
      const tint = hash(k * 4);
      gem(G, tint > 0.65 ? '#868225' : '#65682a', x, -0.21, y, 6.44, 2.8, 5.22);
      if (tint < 0.56)
        for (let n = 0; n < 4; n++) {
          const stem = x + 2.2 * cos(n * 1.58),
            z = y + 2.2 * sin(n * 1.58),
            h = 1.46 + hash(k + n) * 1.56;
          const angle = 0.64 * cos(n * 1.58) + 0.11 * sin(clock + n);
          G.part('shard', '#606120', stem, h * 0.44, z, 1.4, h * 1.35, 1.24, 0, k, angle, 'facet');
          G.part(
            'shard',
            ['#a01881', '#912567', '#f275ca', '#db51ae'][n],
            stem - 0.4 * sin(angle),
            h,
            z,
            1.69,
            h,
            1.49,
            0,
            k,
            angle,
            'facet',
          );
          gem(G, n === 0 ? '#f2bae7' : '#ed78cb', stem - 0.67 * sin(angle), h * 1.34, z, 0.72, 0.76, 0.72);
        }
    }
  for (const d of deer) if (visible(d.x, d.y)) animal(G, d, clock, false);
  for (let i = 0; i < 3; i++) {
    const x = 719 + i * 17,
      y = 1504 + i * 12;
    if (visible(x, y)) animal(G, { x, y, flip: i % 2 }, clock, true);
  }
  for (const a of small)
    if (visible(a.x, a.y)) {
      const c = a.squirrel ? '#b44715' : '#a28d7b',
        h = 2 + (a.s === 'idle' ? 0 : abs(sin(clock * 12)) * 2);
      gem(G, c, a.x, h, a.y, 5, 4, 3.36);
      gem(G, c, a.x + 1.87, h + 1, a.y, 3, 3, 3);
      for (const sd of [-1, 1]) gem(G, c, a.x + 1.28, h + 2.78, a.y + sd * 0.68, 0.99, 3, 1, 0.46);
    }
  for (const a of birds)
    if (visible(a.x, a.y)) {
      gem(G, a.c, a.x, a.z + 1, a.y, 3, 2, 2);
      if (a.z)
        for (const sd of [-1, 1])
          gem(G, a.c, a.x + sd * 1.84, a.z + 1, a.y, 3.5, 0.42, 1.77, sd * sin(clock * 28));
    }
  for (const a of ripples) G.part('hoop', '#92ebff', a.x, 0.44, a.y, a.a * 17, a.a * 17, 0.3, pi / 2);
  view.end(g, cam);
  g.save();
  if (t > 0.3) {
    g.fillStyle = 'rgba(205,73,3,' + 0.25 * sin(pi * clamp((t - 0.3) * 1.55)) + ')';
    g.fillRect(0, 0, 512, 288);
  }
  g.fillStyle = 'rgba(8,10,52,' + 0.84 * ease((t - 0.52) / 0.48) + ')';
  g.fillRect(0, 0, 512, 288);
  if (t > 0.71)
    for (let i = 0; i < 75; i++)
      sparkle(g, hash(i) * 512, hash(i * 6) * 175, Math.max(0, 1.3 * sin(i + clock * 2)), '#fff7af');
  g.translate(37, 244);
  disc(g, 0, 0, 29, '#060d1c');
  disc(g, 0, 0, 27, '#c19e59');
  disc(g, 0, 0, 25, '#071522');
  for (let i = 0; i < 24; i++)
    stroke(
      g,
      white,
      0.74,
      [21 * cos((i * pi) / 12), 21 * sin((i * pi) / 12)],
      [24 * cos((i * pi) / 12), 24 * sin((i * pi) / 12)],
    );
  text(g, 'N', 0, -21, white, { align: 'center' });
  g.rotate(-s.yaw);
  for (let i = 0; i < 2; i++) {
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(6, 0);
    g.lineTo(-6, 0);
    g.closePath();
    g.fillStyle = i ? white : '#fb3520';
    g.fill();
    g.rotate(pi);
  }
  g.restore();
}
