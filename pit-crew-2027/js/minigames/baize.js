import { canvas } from '../gfx.js';
import { pi, sin, cos, hash, T, v, gem, cone, white, black, lerp, ease } from './holiday.js';
import { X, Y, W, H, E, S, CX, CY, BAULK, D, R, colors, spots, pockets, cushions } from './billiards.js';

const brass = '#c4944e',
  oak = '#5d231c',
  ebony = '#24171e',
  ivory = '#fff1ca',
  green = '#07554c';
export const tableX = 32,
  tableZ = 68,
  barX = -206,
  barZ = -196;
const bed = 80;
function gradient(g, y, h, colors) {
  const f = g.createLinearGradient(0, y, 0, y + h);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  return f;
}
function goldRule(g, x, y, w) {
  g.fillStyle = '#c59d60';
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y + 3, w, 1);
}
function twinkle(g, x, y, r, c) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, c);
  f.addColorStop(1, c + '00');
  g.fillStyle = f;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
// The same scaled bed and jaw lines are used for the room, the shot and the guide.
export function cloth() {
  const [im, g] = canvas((W + 28) * 4, (H + 28) * 4);
  g.scale(4, 4);
  g.translate(14 - X, 14 - Y);
  g.fillStyle = gradient(g, Y - 14, H + 28, ['#321718', '#924c2b', '#561e14', '#9b5731', '#30151b']);
  g.fillRect(X - 14, Y - 14, W + 28, H + 28);
  g.strokeStyle = '#edae68';
  g.lineWidth = 0.7;
  g.strokeRect(X - 12, Y - 12, W + 24, H + 24);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = '#f2b86712';
    g.fillRect(X - 14 + hash(i) * 404, Y - 14 + hash(i + 3) * 218, hash(i + 14) * 19, 0.3);
  }
  const glow = g.createRadialGradient(CX, CY, 18, CX, CY, 223);
  glow.addColorStop(0, '#19865d');
  glow.addColorStop(0.67, '#086648');
  glow.addColorStop(1, '#024030');
  g.fillStyle = glow;
  g.fillRect(X - 6, Y - 6, W + 12, H + 12);
  for (let i = 0; i < 25000; i++) {
    g.fillStyle = i % 2 ? '#eaffee13' : '#002a1920';
    g.fillRect(X + W * hash(i), Y + H * hash(i + 248), 0.32, 0.29);
  }
  g.strokeStyle = '#e2e5bbac';
  g.lineWidth = 0.54;
  g.beginPath();
  g.moveTo(BAULK, Y);
  g.lineTo(BAULK, S);
  g.moveTo(BAULK, CY + D);
  g.arc(BAULK, CY, D, pi / 2, pi * 1.5);
  g.stroke();
  for (const [x, y] of Object.values(spots)) {
    g.fillStyle = ivory;
    g.fillRect(x - 0.5, y - 0.5, 1, 1);
  }
  for (const jaw of cushions) {
    g.beginPath();
    for (const p of jaw) g.lineTo(...p);
    g.closePath();
    g.fillStyle = '#084334';
    g.fill();
    g.strokeStyle = '#002d23';
    g.lineWidth = 0.86;
    g.stroke();
    g.beginPath();
    g.moveTo(...jaw[1]);
    g.lineTo(...jaw[2]);
    g.strokeStyle = '#64bc88';
    g.lineWidth = 0.5;
    g.stroke();
  }
  for (const [x, y, r] of pockets) {
    g.fillStyle = '#c3944d';
    g.beginPath();
    g.arc(x, y, r + 1.8, 0, 2 * pi);
    g.fill();
    g.fillStyle = '#180e0b';
    g.beginPath();
    g.arc(x, y, r + 0.3, 0, 2 * pi);
    g.fill();
    g.fillStyle = '#020709';
    g.beginPath();
    g.arc(x, y + 0.4, r - 0.7, 0, 2 * pi);
    g.fill();
  }
  for (const side of [-1, 1])
    for (let j = 1; j <= 7; j++) {
      if (j === 4) continue;
      g.fillStyle = '#f4d29c';
      g.fillRect(X + (j * W) / 8 - 0.75, CY + side * (H / 2 + 9) - 0.75, 1.5, 1.5);
    }
  return im;
}
function harbour(g) {
  g.fillStyle = gradient(g, 0, 512, ['#071333', '#242d69', '#965488', '#ff9465', '#5c4282', '#16274d']);
  g.fillRect(0, 0, 1536, 512);
  twinkle(g, 1114, 133, 99, '#ffe4c4');
  g.fillStyle = '#fff3d6';
  g.beginPath();
  g.arc(1114, 133, 23, 0, 2 * pi);
  g.fill();
  for (let j = 0; j < 200; j++) {
    g.fillStyle = '#dddff5';
    g.fillRect(1536 * hash(j), 200 * hash(j + 44), 1.6, 1.6);
  }
  for (let x = 0; x < 1536; x += 4) {
    const y = 247 + 40 * cos(x * 0.009) + 19 * sin(x * 0.027) + 8 * sin(x * 0.06);
    g.fillStyle = '#312650';
    g.fillRect(x, y, 4, 360 - y);
  }
  for (let j = 0; j < 80; j++) {
    const x = j * 20,
      h = 25 + hash(j + 57) * 89;
    g.fillStyle = j % 2 ? '#171938' : '#201e41';
    g.fillRect(x, 342 - h, 21, h);
    for (let k = 0; k < Math.floor(h / 9); k++)
      for (let w = 0; w < 3; w++) {
        if (hash(j * 500 + k * 3 + w) < 0.38) continue;
        g.fillStyle = w % 2 ? '#ffbb6d' : '#ffe1a8';
        g.fillRect(x + w * 6 + 2, 338 - k * 9, 3.8, 3.2);
      }
  }
  g.fillStyle = gradient(g, 342, 170, ['#47528a', '#151846', '#08132b']);
  g.fillRect(0, 342, 1536, 170);
  for (let j = 0; j < 2000; j++) {
    const x = hash(j + 63) * 1536;
    g.fillStyle = Math.abs(x - 1114) < 69 ? '#ffcc85ad' : j % 3 ? '#e9916c6e' : '#90b4ff85';
    g.fillRect(x, 342 + hash(j) * 167, 2 + hash(j + 16) * 25, 1.3);
  }
}
function rug(g) {
  g.fillStyle = '#27171c';
  g.fillRect(0, 0, 1024, 768);
  for (let i = 0; i < 1024; i += 26)
    for (let j = 0; j < 900; j += 170) {
      g.fillStyle = ['#5d3023', '#54271b', '#472320', '#613526'][(i / 26 + j / 170) % 4];
      g.fillRect(i, j - (i % 52 ? 86 : 0), 25, 169);
    }
  g.fillStyle = '#43132a';
  g.fillRect(180, 237, 664, 450);
  g.strokeStyle = '#ae7951';
  for (const d of [3, 8, 22, 25]) g.strokeRect(180 + d, 237 + d, 664 - d * 2, 450 - d * 2);
  for (let i = 211; i < 822; i += 26)
    for (let j = 272; j < 665; j += 23) {
      g.strokeStyle = '#803641';
      g.beginPath();
      g.moveTo(i, j);
      g.lineTo(i + 13, j - 10);
      g.lineTo(i + 26, j);
      g.lineTo(i + 13, j + 10);
      g.closePath();
      g.stroke();
      g.fillStyle = '#b9774b';
      g.fillRect(i + 12, j - 1, 2, 2);
    }
}
function crest(g) {
  g.fillStyle = '#102727';
  g.fillRect(0, 0, 960, 144);
  goldRule(g, 6, 9, 948);
  goldRule(g, 6, 130, 948);
  g.font = 'bold 86px Georgia';
  g.textAlign = 'center';
  g.fillStyle = '#ffdb8d';
  g.shadowColor = '#ff9c46';
  g.shadowBlur = 12;
  g.fillText('THE  PADDOCK', 480, 93);
  g.font = 'bold 20px Arial';
  g.fillStyle = ivory;
  g.fillText('M O T O R   C L U B     /     M O N T E   C A R L O', 480, 120);
  for (const x of [83, 877]) for (let i = 0; i < 3; i++) g.fillRect(x - 35 + i * 9, 49 + i * 11, 70 - i * 18, 4);
}
function person(G, x, z, yaw, id, t, walk = 0, serve = 0) {
  const skin = ['#e7b289', '#9c5c40', '#c88352', '#8f523d'][id],
    hair = ['#b4a49c', '#281925', '#36201b', '#141629'][id];
  const coat = ['#17202e', '#f8f1dd', '#354354', '#6e2230'][id];
  G.local(x, 0, z, yaw, 0, () => {
    G.ao(0, 0, 89, 58);
    for (const d of [-1, 1]) {
      G.link(v(11 * d, 68, 0), v(13 * d, 7, walk * d * 18), 17, '#14121f', 'cloth', 'block');
      G.soft(black, 13 * d, 6, 5 + walk * d * 18, 18, 11, 30);
    }
    G.local(0, 68 + sin(t * 2 + id) * 0.9, 0, 0, 0, () => {
      G.box(coat, 0, 25, 0, 43, 55, 27);
      gem(G, coat, 0, 44, 0, 60, 40, 36);
      G.box(white, 0, 40, 15, 13, 29, 2);
      for (const d of [-1, 1]) {
        G.box(id === 1 ? ebony : coat, d * 10, 42, 16, 9, 36, 4, 0, 0, -d * 0.31);
        G.box(id === 1 ? '#6b1010' : brass, d * 4, 54, 18, 8, 6, 3, 0, 0, d * 0.2);
        const elbow = v(d * 29, 26, walk * d * 10 + 5);
        const hand = v(d * 26, 6 + serve * (d > 0 ? 49 : 20), walk * d * 19 + 9 + serve * 31);
        G.link(v(21 * d, 51, 0), elbow, 15, coat, 'facet');
        G.link(elbow, hand, 13, coat, 'facet');
        gem(G, skin, hand.x, hand.y, hand.z, 13, 15, 13);
      }
      G.local(0, 77, 0, 0.15 * sin(t * 0.8 + id), 0.035 * cos(t), () => {
        gem(G, skin, 0, 0, 0, 38, 45, 38);
        gem(G, hair, 0, 10, -5, 42, 31, 40);
        gem(G, hair, -6, 16, 5, 33, 14, 26, 0.14);
        for (const d of [-1, 1]) {
          G.box(id === 0 ? black : ivory, d * 8, 1, 17, id === 0 ? 16 : 9, id === 0 ? 9 : 5, 4);
          if (id) G.box(black, d * 7, 1, 19, 3, 5, 2);
          G.box(hair, d * 8, 6, 17, 11, 2, 2, 0, 0, d * 0.15);
        }
        gem(G, skin, 0, -3, 19, 7, 8, 7);
        G.box('#682423', 0, -10, 15, 10, 2, 2);
        if (id === 1) G.box(hair, 0, -7, 17, 16, 3, 3);
      });
    });
  });
}

export function lounge(view, surface) {
  const { G, scene } = view;
  const cam = new T.PerspectiveCamera(39, 16 / 9, 1, 2800),
    set = new T.Group(),
    plane = new T.PlaneGeometry();
  function panel(im, w, h, x, y, z, ground = false) {
    const map = new T.CanvasTexture(im);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new T.Mesh(plane, new T.MeshBasicMaterial({ map }));
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    if (ground) m.rotation.x = -pi / 2;
    set.add(m);
    return m;
  }
  function art(w, h, fn, ...args) {
    const [im, g] = canvas(w, h);
    fn(g);
    return panel(im, ...args);
  }
  art(1536, 512, harbour, 1280, 413, 140, 164, -406);
  art(1024, 768, rug, 1120, 890, 0, 0.1, 0, true);
  art(1024, 768, rug, 1120, 890, 1120, 0.1, 0, true);
  art(1024, 768, rug, 1120, 890, 0, 0.1, 890, true);
  art(1024, 768, rug, 1120, 890, 1120, 0.1, 890, true);
  art(1536, 512, harbour, 1280, 413, 1420, 164, -406);
  art(960, 144, crest, 364, 53, barX, 234, -307);
  panel(surface, W + 28, H + 28, tableX, bed, tableZ, true);
  const light = (c, ...a) => G.box(c, ...a, 0, 0, 0, 'glow');
  const brassRod = (x, y, z, w, h) => G.part('rod', brass, x, y, z, w, h, w, 0, 0, 0, 'paint');
  function lamp(x, z) {
    brassRod(x, 61, z, 4, 122);
    brassRod(x, 4, z, 34, 7);
    G.part('cone', '#f8ac57', x, 135, z, 55, 45, 55, 0, 0, 0, 'glow');
    light(ivory, x, 119, z, 39, 5, 39);
  }
  function drink(x, y, z, c, f = 1) {
    brassRod(x, y + 1, z, 15, 2);
    G.part('rod', '#bed6d2', x, y + 6, z, 2, 11, 2);
    G.part('hoop', ivory, x, y + 26, z, 19, 19, 19, pi / 2);
    G.part('hoop', '#9cb8c5', x, y + 10, z, 13, 13, 13, pi / 2);
    for (const d of [-1, 1]) G.link(v(x + 6 * d, y + 10, z), v(x + d * 9, y + 26, z), 0.8, '#abc0c0');
    if (f > 0) {
      G.part('disk', c, x, y + 10 + 6 * f, z, 15, 12 * f, 15);
      G.part('disk', '#ffc75e', x + 7, y + 24, z, 10, 2, 10, pi / 2);
    }
  }
  function room(s, t) {
    const { hero, order, service } = s;
    G.box(ebony, -494, 162, 175, 16, 335, 1207);
    G.box(oak, 258, 42, -345, 1540, 84, 20);
    for (let x = -478; x <= 1030; x += 102) {
      G.box(ebony, x, 188, -346, 11, 337, 12);
      G.box(brass, x, 181, -338, 2, 318, 2);
      G.box('#853e27', x, 43, -333, 89, 67, 6);
    }
    for (const y of [80, 176, 301]) G.box(ebony, 258, y, -340, 1540, 7, 9);
    G.box(ebony, 258, 311, -333, 1540, 21, 32);
    light('#ffbf5b', 258, 301, -315, 1540, 3, 4);
    for (let i = -3; i <= 6; i++) {
      G.box('#673022', -481, 117, i * 105, 13, 213, 96);
      G.box(brass, -473, 120, i * 105, 3, 178, 73);
      G.box('#321b26', -470, 120, i * 105, 4, 174, 69);
    }
    // Club bar, fluted walnut, lit shelves and a brass foot rail.
    G.local(barX, 0, 0, 0, 0, () => {
      G.box('#391921', 0, 129, -328, 382, 258, 29);
      for (let j = 0; j < 3; j++) {
        const y = 98 + j * 39;
        G.box(oak, 0, y, -304, 361, 6, 38);
        light('#ffac42', 0, y + 3, -287, 354, 2, 3);
        for (let i = 0; i < 17; i++) {
          const x = (i - 8) * 20,
            k = i + 17 * j,
            h = 13 + hash(k) * 9;
          const col = ['#23504a', '#a24521', '#407267', '#e58930', '#354569'][k % 5];
          G.part('rod', col, x, y + 4 + h / 2, -298, 13, h, 13);
          G.part('rod', col, x, y + h + 7, -298, 6, 10, 6);
          G.part('rod', brass, x, y + h + 13, -298, 6, 3, 6);
          G.box(k % 2 ? ivory : '#ffa45a', x, y + 12, -291, 8, 8, 1);
        }
      }
      for (const d of [-1, 1]) {
        G.box(oak, 185 * d, 122, -299, 13, 260, 32);
        light('#ffc267', 183 * d, 127, -282, 3, 243, 3);
      }
      G.box(oak, 0, 48, barZ, 396, 96, 69);
      G.box('#191726', 0, 99, barZ, 410, 10, 80);
      light('#ffb763', 0, 94, barZ + 39, 407, 3, 3);
      for (let i = -15; i <= 15; i++) G.box('#8c4530', i * 12, 50, barZ + 35, 5, 82, 4);
      G.link(v(-196, 18, -138), v(196, 18, -138), 5, brass, 'paint');
      for (const x of [-157, -99, 105, 161]) {
        brassRod(x, 32, -112, 8, 60);
        brassRod(x, 3, -112, 37, 6);
        G.part('disk', '#8e2833', x, 63, -112, 42, 12, 42);
        brassRod(x, 57, -112, 43, 3);
      }
      for (const x of [-155, 148]) drink(x, 104, -207, '#993926');
      const pour = Math.max(0, Math.min(1, (service - 0.55) / 1.05));
      const reach = order ? Math.min(1, service * 2.8, Math.max(0, (2.3 - service) * 2.4)) : 0;
      person(G, 0, -262, 0, 1, t, 0, reach);
      if (reach > 0) {
        G.local(26, 120 + reach * 14, -218, 0, -reach * 1.02, () => {
          G.part('rod', '#cdd4ce', 0, 15, 0, 16, 31, 16, 0, 0, 0, 'paint');
          brassRod(0, 0, 0, 15, 3);
        });
        if (pour > 0 && pour < 1) G.link(v(26, 134, -218), v(26, 115 + pour * 12, -218), 1.8, order.color, 'glow');
      }
      if (order) drink(26 - 26 * ease(service - 1.65), 104, -218 + 45 * ease(service - 1.65), order.color, pour);
    });
    for (const x of [125, 323, 563, 761]) {
      G.box('#40151e', x, 29, -233, 166, 53, 87);
      G.soft('#8d3032', x, 76, -266, 168, 92, 22);
      for (const d of [-1, 1]) {
        G.soft('#943533', x + d * 40, 53, -222, 78, 17, 62);
        G.soft('#682326', x + d * 83, 55, -229, 12, 51, 91);
      }
      brassRod(x, 32, -138, 7, 63);
      G.part('disk', '#45262a', x, 63, -138, 83, 6, 83);
      drink(x + 16, 66, -139, '#c63a36');
      drink(x - 15, 66, -141, '#e29131');
    }
    lamp(225, -229);
    lamp(448, -225);
    lamp(656, -225);
    lamp(-428, -160);
    person(G, 610, -109, -1.27, 2, t);
    person(G, 18, -136, 0.68, 2, t);
    person(G, 393, -110, -1.03, 3, t);
    person(G, hero.x, hero.z, hero.yaw, 0, t, hero.walk);
    // Overhead billiard light and brass suspension.
    if (s.zoom < 0.36) {
      G.local(0, 190 * ease(s.zoom / 0.36), 0, 0, 0, () => {
        for (const x of [-99, 99]) brassRod(tableX + x, 272, tableZ, 3, 127);
        G.box(green, tableX, 215, tableZ, 266, 18, 56);
        G.box(brass, tableX, 206, tableZ, 273, 4, 62);
        light('#fff6c2', tableX, 203, tableZ, 269, 4, 59);
      });
    }
  }
  function table(s) {
    G.local(tableX, 0, tableZ, 0, 0, () => {
      G.ao(0, 0, 570, 316);
      G.box(oak, 0, 64, 0, W + 26, 31, H + 26);
      G.box(brass, 0, 55, 0, W + 28, 3, H + 28);
      for (const d of [-1, 1])
        for (const i of [-1, 0, 1]) {
          const x = i * 170,
            z = d * 79;
          G.part('rod', oak, x, 28, z, 27, 56, 27);
          for (const y of [5, 38, 48]) brassRod(x, y, z, 29, 5);
        }
      const draw = (x, y, r, col) => {
        G.part('label', white, x + 0.6, bed + 0.15, y, 3.6 * r, 3 * r, 1, -pi / 2, 0, 0, 'shadow');
        // Align the centres with the bed-plane guide in the overhead view.
        if (s.zoom === 1 && s.area === 'table') {
          const scale = (r * Math.tan((39 * pi) / 360)) / 144;
          x += (256 - CX - x) * scale;
          y += (144 - CY - y) * scale;
        }
        G.ball(col, x, bed + r, y, 2 * r, 2 * r, 2 * r, 0, 0, 0, 'satin');
        G.ball(ivory, x - r * 0.32, bed + r * 1.89, y - r * 0.36, r * 0.47, 0.18, r * 0.32, 0, 0, 0, 'glow');
      };
      for (const b of s.frame.balls) if (b.on) draw(b.x - CX, b.y - CY, R, colors[b.k]);
      for (const b of s.sinks) {
        const f = ease(b.age / 0.24);
        draw(lerp(b.x, b.px, f) - CX, lerp(b.y, b.py, f) - CY, R * (1 - f), colors[b.k]);
      }
    });
  }
  function render(g, s, t) {
    const f = ease(s.zoom),
      bar = s.area === 'bar';
    const end = bar
      ? v(barX + 48, 191, 74)
      : v(tableX + 256 - CX, bed + 144 / Math.tan((39 * pi) / 360), tableZ + 144 - CY + 0.01);
    const pan = Math.max(0, s.hero.x + 120) * 0.51,
      dolly = Math.max(0, s.hero.z - 160) + pan * 0.33;
    const eye = v(255 + pan, 463, 698 + dolly).lerp(end, f);
    const look = v(pan, 81, -4 + dolly).lerp(bar ? v(barX + 49, 141, barZ) : v(end.x, bed, end.z - 0.01), f);
    // Give the overhead shot a stable north as the sight line becomes vertical.
    cam.up.set(0, bar ? 1 : 1 - f, bar ? 0 : -f).normalize();
    cam.position.copy(eye);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    view.start(g, null, { warm: true });
    g.fillStyle = '#160f1a';
    g.fillRect(0, 0, 512, 288);
    scene.add(set);
    if (f < 1 || bar) room(s, t);
    table(s);
    view.end(g, cam);
    scene.remove(set);
  }
  function onFloor(x, y, h) {
    const ray = v(x / 256 - 1, 1 - y / 144, 0.5)
      .unproject(cam)
      .sub(cam.position);
    return cam.position.clone().addScaledVector(ray, (h - cam.position.y) / ray.y);
  }
  function dispose() {
    for (const m of set.children) {
      m.material.map.dispose();
      m.material.dispose();
    }
    plane.dispose();
  }
  return { render, onFloor, dispose };
}
