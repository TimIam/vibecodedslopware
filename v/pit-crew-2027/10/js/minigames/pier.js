import { T, v, pi, sin, cos, hash, white, black, gold, gem, cone, ease, lerp } from './holiday.js';
import { canvas, mix } from '../gfx.js';
import { machine, prize } from './prizes.js';

export const locations = [-277, -201, -128, -55, 18, 91, 210];
export const inks = ['#ffd352', '#ff419e', '#27edff', '#ff8933', '#a67dff', '#60fca8', '#ff60cb'];
const glow = (g, c, x, y, r) => {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, c);
  f.addColorStop(1, c + '00');
  g.fillStyle = f;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
};
function banner(g, title, c) {
  g.fillStyle = '#170f38';
  g.fillRect(0, 0, 640, 144);
  for (let j = 0; j < 24; j++) {
    g.fillStyle = mix('#200e43', c, 0.045 + (j % 3) * 0.07);
    g.beginPath();
    g.moveTo(320, 100);
    g.lineTo(j * 52 - 268, 0);
    g.lineTo(j * 52 - 230, 0);
    g.fill();
  }
  for (let j = 0; j < 32; j++)
    for (let k = 0; k < 2; k++) {
      if ((j + k) % 2) continue;
      g.fillStyle = c;
      g.fillRect(j * 20, 108 + k * 18, 20, 18);
    }
  g.font = 'italic 1000 90px Arial';
  g.textAlign = 'center';
  g.lineWidth = 11;
  g.strokeStyle = '#090928';
  g.strokeText(title, 320, 89, 607);
  g.shadowBlur = 18;
  g.shadowColor = c;
  g.fillStyle = c;
  g.fillText(title, 320, 94, 607);
  g.fillStyle = '#fffadf';
  g.fillText(title, 320, 85, 607);
  g.shadowBlur = 0;
}
function skyline(g) {
  const f = g.createLinearGradient(0, 0, 0, 470);
  ['#2b145b', '#704498', '#e76193', '#ff974e', '#ffd080', '#a02b66'].forEach((c, i) => f.addColorStop(i / 5, c));
  g.fillStyle = f;
  g.fillRect(0, 0, 2048, 768);
  glow(g, '#ffe581', 337, 348, 267);
  g.fillStyle = '#fff2b0';
  g.beginPath();
  g.arc(337, 358, 78, 0, 2 * pi);
  g.fill();
  for (let i = 0; i < 130; i++) {
    g.fillStyle = i % 2 ? '#ffaeb642' : '#74418955';
    g.fillRect(hash(i) * 2048, 95 + hash(i + 78) * 218, 12 + hash(i + 45) * 135, 1 + hash(i + 91) * 7);
  }
  for (let i = 0; i < 2048; i += 5) {
    const y = 401 - 24 * sin(i * 0.012) - 17 * cos(i * 0.032) - hash(i) * 10;
    g.fillStyle = '#814078';
    g.fillRect(i, y, 5, 460 - y);
  }
  g.fillStyle = '#322166';
  g.fillRect(0, 429, 2048, 340);
  for (let i = 0; i < 1900; i++) {
    const x = hash(i + 32) * 2048;
    g.fillStyle = Math.abs(x - 337) < 100 ? '#ffa555' : '#835497';
    g.fillRect(x, 429 + hash(i) * 260, hash(i + 122) * 29, 2);
  }
  for (let i = 0; i < 56; i++) {
    const y = 380 - hash(i) * 45;
    g.fillStyle = '#281642';
    g.fillRect(i * 40, y, 38, 442 - y);
    for (let j = 0; j < 3; j++) {
      g.fillStyle = hash(j + 39 * i) < 0.52 ? '#f9836b' : '#674281';
      g.fillRect(i * 40 + 4 + j * 10, y + 8, 6, 12);
    }
  }
  // Pier ferris wheel against the sunset.
  g.save();
  g.translate(486, 264);
  for (const radius of [104, 113]) {
    g.lineWidth = 6;
    g.strokeStyle = '#41235b';
    g.beginPath();
    g.arc(0, 0, radius, 0, pi * 2);
    g.stroke();
  }
  for (let j = 0; j < 24; j++) {
    g.rotate(pi / 12);
    g.fillStyle = '#5d3065';
    g.fillRect(-1, -111, 3, 111);
    g.fillStyle = '#361147';
    g.fillRect(-8, -120, 16, 14);
    glow(g, j % 2 ? '#ff6bab' : '#ffc900', 0, -113, 17);
    g.fillStyle = '#fffbe5';
    g.fillRect(-4, -117, 8, 9);
  }
  for (const d of [-1, 1]) {
    g.save();
    g.rotate(0.34 * d);
    g.fillStyle = '#291a51';
    g.fillRect(-6, -9, 12, 161);
    g.restore();
  }
  g.restore();
}
function floor(g) {
  g.fillStyle = '#221539';
  g.fillRect(0, 0, 1536, 1024);
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 16; j++) {
      g.fillStyle = (i + j) % 2 ? '#483260' : '#241c48';
      g.fillRect(64 * i, 64 * j, 63, 63);
    }
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < locations.length; i++) {
    g.save();
    g.translate(768 + locations[i] * 2, 488);
    g.scale(0.39, 1.35);
    g.globalAlpha = 0.43;
    glow(g, inks[i], 0, 0, 187);
    g.globalAlpha = 0.33;
    glow(g, inks[i], 0, 32, 78);
    g.restore();
  }
  g.restore();
}
function sign(g) {
  g.textAlign = 'center';
  g.font = 'italic 1000 107px Arial';
  g.lineWidth = 15;
  g.strokeStyle = '#190c33';
  g.strokeText('TOKEN GESTURE', 524, 130);
  g.shadowColor = '#ff267f';
  g.shadowBlur = 25;
  for (let j = 0; j < 3; j++) {
    g.fillStyle = '#ff399e';
    g.fillText('TOKEN GESTURE', 524, 130);
  }
  g.fillStyle = '#fff4dd';
  g.fillText('TOKEN GESTURE', 524, 121);
  g.shadowBlur = 0;
  g.font = 'bold 33px Arial';
  g.fillStyle = '#70faff';
  g.fillText('★    S U N S E T     P I E R    /    A R C A D E    ★', 524, 177);
}
function crew(G, id, x, z, yaw, t, walk, scale = 1) {
  const skin = ['#ef995a', '#b96338', '#c56d40'][id],
    shirt = ['#fff4ce', '#157249', '#d32b4c'][id];
  const hair = ['#ae4017', '#4c251d', '#1b162e'][id],
    b = sin(t * 2 + id) * 0.58;
  G.local(x, 0, z, yaw, 0, () => {
    G.base.scale(v(scale, scale, scale));
    G.ao(0, 0, 62, 39);
    for (const d of [-1, 1]) {
      const f = d * walk;
      G.link(v(d * 6, 38, 0), v(d * 7, 5 + Math.abs(f) * 3, f * 11), 11, '#282955', 'facet', 'block');
      G.soft(white, d * 7, 4 + Math.abs(f) * 3, 3 + f * 11, 12, 7, 17);
    }
    G.local(0, 38 + b, 0, 0, 0, () => {
      const w = id === 1 ? 38 : 29;
      gem(G, shirt, 0, 17, 0, w * 1.14, 41, 24);
      G.box(shirt, 0, 12, 0, w - 2, 25, 17);
      for (const d of [-1, 1]) {
        const elbow = v(d * (w * 0.55 + 2), 16, walk * 9 * d + 2);
        G.link(v(d * 11, 30, 0), elbow, 11, shirt, 'facet');
        G.link(elbow, v(d * 15, 6, walk * 13 * d + 9), 7.5, skin, 'facet');
        gem(G, skin, d * 15, 6, walk * 13 * d + 9, 9, 10, 9);
      }
      if (id === 0) {
        G.box('#c9233c', 0, 20, 0, w, 3, 24);
        G.box('#28376a', 0, 12, 0, w, 2, 24);
      } else {
        for (const d of [-1, 1]) G.box(white, d * 6, 29, 7, 11, 2.6, 4, 0, 0, d * 0.57);
        for (let j = 0; j < 5; j++) G.box(white, 6 + (j % 3) * 2, 21 + Math.floor(j / 3) * 2, 10.5, 1.8, 1.8, 2);
      }
      G.local(0, 46, 0, 0.105 * sin(t * 1.6 + id), 0.074 * sin(t + id), () => {
        gem(G, skin, 0, 0, 0, 27, 30, 26);
        gem(G, hair, 0, 3, -5, 29, 29, id === 2 ? 25 : 22);
        if (id === 0) gem(G, hair, 0, 10, -3, 30, 18, 25);
        if (id === 0)
          for (let j = 0; j < 8; j++)
            cone(G, hair, sin(j * 2) * 10, 14 + sin(j) * 3, cos(j * 2) * 9, 15, 14, 13, -0.48);
        if (id === 1) {
          gem(G, skin, 0, 9, 1, 28, 21, 25);
          G.box(hair, 0, -4, 12.6, 15, 3.3, 4);
        }
        if (id === 2) {
          gem(G, hair, 0, 1, -8, 33, 37, 24);
          gem(G, hair, -6, 12, 6, 21, 11, 13, 0.37);
          gem(G, hair, 7, 13, 5, 18, 11, 15, -0.55);
          for (const side of [-1, 1]) gem(G, hair, side * 13, -1, 1, 7, 27, 15);
        }
        for (const d of [-1, 1]) {
          G.box(white, d * 5, 1, 11.8, 6, 5, 2);
          G.box(black, d * 4.7, 0.45, 13, 2.6, 4, 1);
          G.box(hair, d * 5, 5, 11, 7, 1.6, 2, 0, 0, 0.2 * d);
          if (id === 2) G.part('hoop', gold, d * 13, -5, 2, 6, 10, 7);
        }
        gem(G, skin, 0, -1, 13, 5, 5, 5);
        gem(G, '#541428', 0, -8, 10, 10, 6, 5);
        G.box(white, 0, -6.7, 12, 7, 1.4, 0.8);
        G.box('#ff6765', 0, -9.4, 11.8, 5, 1, 0.8);
      });
    });
  });
}

export function pier(view, games) {
  const { G, scene } = view;
  const cam = new T.PerspectiveCamera(36, 16 / 9, 1, 2200);
  const set = new T.Group();
  const textures = [];
  const plane = new T.PlaneGeometry();
  function surface(image, x, y, z, w, h, { cut = false, ground = false, pixel = false } = {}) {
    const tex = new T.CanvasTexture(image);
    tex.colorSpace = T.SRGBColorSpace;
    if (pixel) {
      tex.magFilter = T.NearestFilter;
      tex.minFilter = T.NearestFilter;
      tex.generateMipmaps = false;
    }
    textures.push(tex);
    const mesh = new T.Mesh(plane, new T.MeshBasicMaterial({ map: tex, transparent: cut, depthWrite: !cut }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    if (ground) mesh.rotation.x = -pi / 2;
    set.add(mesh);
    return tex;
  }
  function art(w, h, draw, ...args) {
    const [im, g] = canvas(w, h);
    draw(g);
    return surface(im, ...args);
  }
  art(2048, 768, skyline, 0, 150, -213, 1080, 418);
  art(1536, 1024, floor, 0, -0.3, 50, 768, 512, { ground: true });
  art(1048, 208, sign, 0, 223, -74, 315, 63, { cut: true });
  // Neon spill is baked onto transparent strips, not extra lights per cabinet.
  function halo(x, y, z, w, h, c) {
    art(
      128,
      128,
      (g) => {
        g.globalAlpha = 0.49;
        glow(g, c, 64, 64, 63);
      },
      x,
      y,
      z,
      w,
      h,
      { cut: true },
    );
  }
  halo(-145, 262, -61, 820, 40, '#ff3777');
  // Angled bands of reflected ceiling lights on the front glass.
  art(
    750,
    540,
    (g) => {
      const sheen = g.createLinearGradient(0, 0, 750, 540);
      sheen.addColorStop(0, '#67e8ff42');
      sheen.addColorStop(0.3, '#519eff04');
      sheen.addColorStop(0.8, '#ff8ff005');
      sheen.addColorStop(1, '#ff6ada3d');
      g.fillStyle = sheen;
      g.fillRect(0, 0, 750, 540);
      g.transform(1, 0, -0.46, 1, 0, 0);
      for (const x of [105, 826]) {
        g.fillStyle = '#ffeaff17';
        g.fillRect(x, 0, 24, 540);
        g.fillStyle = '#ffffff24';
        g.fillRect(x + 35, 0, 4, 540);
      }
    },
    210,
    96,
    44,
    140,
    109,
    { cut: true },
  );
  const glassPanel = set.children.at(-1);
  const screens = games.map((game, i) => {
    const x = locations[i + 1];
    art(640, 144, (g) => banner(g, game.title, inks[i + 1]), x, 145, 30, 64, 17);
    halo(x, 149, 32, 107, 57, inks[i + 1]);
    halo(x, 64, 40, 83, 12, inks[i + 1]);
    return surface(game.im, x, 98, 21, 48, 36, { pixel: true });
  });
  const light = (color, x, y, z, w, h, d) => G.box(color, x, y, z, w, h, d, 0, 0, 0, 'glow');
  function cabinet(i) {
    const x = locations[i],
      c = inks[i],
      body = mix('#151236', c, 0.24);
    G.local(x, 0, 0, 0, 0, () => {
      G.ao(0, 22, 105, 85);
      G.box('#150d30', 0, 70, -7, 66, 140, 46);
      G.box(body, 0, 31, 5, 66, 62, 54);
      G.box('#090b20', 0, 5, 6, 67, 10, 55);
      G.box(body, 0, 143, 2, 69, 24, 54);
      G.box('#090a21', 0, 96, 17, 60, 61, 7);
      for (const d of [-1, 1]) {
        G.box(body, 32 * d, 98, 9, 5, 74, 32);
        light(c, 33 * d, 99, 26, 2, 69, 2);
        light(c, 32 * d, 34, 33, 2, 53, 1);
        light(c, 34 * d, 143, 30, 2, 22, 2);
        for (let j = 0; j < 5; j++) G.box('#08051d', d * 17 + 3 * j - 6, 124, 21, 1.35, 6, 1);
        G.box('#161431', d * 6, 39, 33, 10, 16, 2);
        light('#ff464d', d * 6, 43, 34.5, 4, 5, 1);
        for (let j = 0; j < 3; j++) G.box(c, d * 22, 19 + 6 * j, 32.5, 11, 3, 1, 0, 0, 0.33 * d, 'glow');
      }
      for (const h of [133, 155]) light(c, 0, h, 30, 70, 2, 2);
      G.box('#252354', 0, 63, 26, 69, 8, 25);
      light(c, 0, 63, 39, 68, 2, 2);
      G.part('rod', steel, -17, 70, 29, 2.2, 8, 2.2);
      G.ball('#ff2141', -17, 73, 29, 7, 7, 7);
      for (let j = 0; j < 3; j++)
        G.part('disk', [gold, c, '#ff3051'][j], 5 + j * 7, 68, 32 - (j % 2) * 5, 5, 2, 5);
      // Match the cabinet badge to the game on the CRT.
      G.local(0, 19, 34, 0, 0, () => {
        if (i === 1 || i === 2) {
          G.part(i === 1 ? 'disk' : 'rod', c, 0, 0, 0, 18, 2, 18, pi / 2, 0, 0, 'glow');
          G.part('disk', black, 0, 0, 1, 10, 1, 10, pi / 2);
          if (i === 1) G.part('hoop', white, 0, 0, 2, 14, 14, 14);
        } else if (i === 3) {
          cone(G, c, 0, 1, 0, 16, 19, 5);
          light(white, 0, 0, 2, 9, 3, 2);
          light(c, 0, -7, 0, 19, 3, 2);
        } else if (i === 4) {
          for (const d of [-1, 1]) G.link(v(0, 9, 0), v(8 * d, -8, 0), 2.4, c, 'glow', 'block');
          light(white, 0, -4, 0, 13, 2, 2);
        } else {
          for (let j = -1; j <= 1; j++) G.box(c, 0, j * 6, 0, 18, 2, 1, 0, 0, 0.15 * (j ? -1 : 1), 'glow');
        }
      });
      light(white, 0, 117.7, 21, 48, 1, 1);
    });
  }
  const steel = '#ac99cb';
  function room(t, state) {
    for (let i = -5; i <= 5; i++) {
      G.box('#211740', i * 89, 156, -106, 5, 340, 7);
      G.box('#904266', i * 89 - 3, 156, -106, 1, 340, 7);
    }
    for (const y of [9, 175, 276]) G.box('#301845', 0, y, -108, 935, 6, 9);
    for (const h of [264, 283]) {
      G.box('#311444', 0, h, -78, 870, 9, 14);
      light(h === 264 ? '#fc318d' : '#39cbff', 0, h, -70, 870, 3, 2);
    }
    for (let i = -12; i <= 12; i++) {
      const x = i * 31,
        y = 264 - 18 * cos(x * 0.019);
      cone(G, ['#ffb724', '#ff406e', '#685eed', '#20dbed'][(i + 12) % 4], x, y - 9, -94, 24, 23, 2, pi);
      G.link(v(x - 16, y + 3, -94), v(x + 16, 267 - 18 * cos((x + 31) * 0.019), -94), 1.8, '#42204e');
    }
    for (let i = 1; i <= 5; i++) cabinet(i);
    G.local(locations[0], 0, 0, 0, 0, () => {
      G.box('#203262', 0, 61, 0, 63, 122, 53);
      light(gold, 0, 119, 27, 63, 4, 1);
      G.text('CHANGE', gold, 0, 101, 28, 54, 14);
      for (const d of [-1, 1]) {
        G.box('#111329', d * 15, 64, 28, 23, 43, 3);
        G.part('disk', gold, d * 15, 74, 31, 14, 2, 14, pi / 2);
        light('#ff7d1e', d * 15, 56, 30, 16, 4, 1);
      }
      G.text('6 TOKENS', white, 0, 28, 28, 45, 10);
    });
    if (state.zoom !== 1 || state.focus === 6)
      G.local(locations[6], 0, 0, 0, 0, () => machine(G, state.crane, state.session, state.top > 0.07));
    // Prize shelf above the changer.
    G.box('#211532', -267, 156, -2, 94, 4, 28);
    light('#ff64cc', -267, 156, 13, 94, 2, 1);
    G.box('#251746', -267, 185, -7, 75, 17, 2);
    G.text('PRIZES', gold, -267, 185, -4, 59, 11);
    state.session.won.slice(-6).forEach((p, i) => prize(G, p, -304 + i * 15, 165, 5, 0.34));
    if (state.zoom > 0.45 && state.focus === 6 && state.top < 0.75) {
      for (let j = 0; j < 3; j++) {
        const x = 210 + (j - 1) * 48;
        const follow = Math.atan2(210 + state.crane.x - x, 90);
        crew(G, j, x, -75, follow, t + j * 1.4, state.crane.held ? 0.65 : 0, j === 1 ? 1.31 : 1.19);
      }
    }
    if (state.zoom < 0.42) {
      const { x, z, walk, dir } = state.hero;
      crew(G, 0, x, z, pi - dir * 0.84, t, walk, 0.86);
      crew(G, 1, state.focus === 0 ? -215 : -246, 78, 0.9, t, 0, 0.82);
      crew(G, 2, 259, 84, -1.08, t, 0, 0.88);
    }
  }
  const project = (x, y, z) => {
    const p = v(x, y, z).project(cam);
    return { x: (1 + p.x) * 256, y: (1 - p.y) * 144 };
  };
  function render(g, t, state) {
    const { focus, zoom, top } = state,
      u = ease(zoom),
      machine = focus === 6;
    glassPanel.visible = top < 0.07;
    const cx = locations[focus],
      look = 98;
    const pos = machine ? v(cx, lerp(166, 256, top), lerp(222, 0.05, top)) : v(cx, look, 95);
    cam.position.copy(v(-77 + state.hero.x * 0.2, 203, 607)).lerp(pos, u);
    cam.lookAt(v(0, 105, 0).lerp(v(cx, machine ? lerp(82, 51, top) : 98, machine ? 0 : 21), u));
    cam.updateMatrixWorld();
    for (let i = 0; i < screens.length; i++) {
      if (zoom === 1 && focus !== i + 1) continue;
      const slot = games[i];
      (focus === i + 1 && zoom > 0.5 ? slot.game : slot.demo).draw(slot.ctx);
      screens[i].needsUpdate = true;
    }
    view.start(g, null, { warm: true });
    g.fillStyle = '#251245';
    g.fillRect(0, 0, 512, 288);
    scene.add(set);
    room(t, state);
    if (!zoom) {
      const x = locations[focus];
      const y = focus === 6 ? 192 : focus ? 172 : 142;
      G.part('cone', gold, x, y + sin(t * 4) * 3, 57, 16, 13, 9, 0, 0, pi, 'glow');
      G.part('hoop', gold, x, 0.4, 58, 51, 51, 51, pi / 2, 0, 0, 'glow');
    }
    view.end(g, cam);
    scene.remove(set);
  }
  function dispose() {
    scene.remove(set);
    set.children.forEach((m) => m.material.dispose());
    textures.forEach((t) => t.dispose());
    plane.dispose();
  }
  return { render, project, dispose };
}
