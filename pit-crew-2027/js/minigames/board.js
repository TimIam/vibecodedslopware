import { T, Stage, v, pi, black, white } from '../stage.js';
let studio;
export function drawBoard(ctx, slots, cats, held, time, dot) {
  if (!studio) {
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: false });
    renderer.setSize(1024, 576);
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(0, 512, 288, 0, 0.1, 1100);
    camera.position.z = 650;
    const key = new T.DirectionalLight(0xffdea8, 2.27),
      rim = new T.DirectionalLight(0x90c4ff, 2);
    key.position.set(4, 6, 4);
    rim.position.set(-3, 4, -3);
    scene.add(key, rim, new T.HemisphereLight(0xffeee4, 0x856565, 1.9));
    studio = { G: new Stage(scene), scene, camera, renderer };
  }
  const { G, camera, scene, renderer } = studio;
  for (const { tier, x, y, big } of slots) {
    const c = ['', '#ffc33d', '#d2e2fa', '#df8046'][tier],
      u = big;
    G.local(x, 288 - y, 0, Math.sin(time * 0.85 + x) * 0.16, 0, () => {
      const ring = (Y, w, h, tint) =>
        G.part('disk', tint, 0, Y * u, 0, w * u, h * u, w * u, 0, 0, 0, 'paint');
      ring(1.4, 11, 2.8, '#301c30');
      ring(3, 10, 0.84, c);
      ring(4, 6, 1.1, c);
      ring(6, 2.4, 5, c);
      G.box('#ffebac', 0, 1.65 * u, 5.4 * u, 6 * u, 1.37 * u, 0.34);
      G.ball(c, 0, 12 * u, 0, 12 * u, 10 * u, 12 * u, 0, 0, 0, 'paint');
      ring(14, 12.6, 4, c);
      ring(16.2, 13.6, 0.9, '#fff4c0');
      ring(16.8, 11, 0.38, '#52311c');
      for (const s of [-1, 1]) {
        G.part('hoop', c, 6 * u * s, 13 * u, 0, 7 * u, 8 * u, 16 * u, 0, 0, 0, 'paint');
        G.link(v(6 * u * s, 9 * u, 0), v(3 * u * s, 8 * u, 0), 0.87 * u, c);
        G.link(v(4.2 * u * s, 15.6 * u, 4.9 * u), v(3.4 * u * s, 10 * u, 4 * u), 0.6 * u, '#ffedc2', 'glow');
      }
    });
  }
  for (const c of cats) {
    if (c.s === 'inbox') continue;
    if (c !== held) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.kid ? 16 : 28, c.kid ? 4 : 7);
      const ao = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      ao.addColorStop(0, '#0b0616ca');
      ao.addColorStop(1, '#0b061600');
      ctx.fillStyle = ao;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    cat(G, c, time, dot, c === held);
  }
  G.finish();
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0, 512, 288);
}

function cat(G, c, t, dot, held) {
  const fur = c.pal.o,
    dark = c.pal.O,
    cream = c.pal.l,
    s = c.kid ? 0.63 : 1;
  const side = c.flip ? -1 : 1;
  const sit = ['sit', 'pet', 'notice', 'lost', 'bat', 'swat'].includes(c.s);
  const nap = ['loaf', 'sleep', 'nap'].includes(c.s),
    eating = ['eat', 'drink'].includes(c.s);
  const move = ['zoom', 'walk', 'chase', 'stalk'].includes(c.s) || c.s.startsWith('go-');
  const lean = held ? 1.04 : sit ? 0.76 : nap ? 0.06 : eating ? -0.39 : 0.13;
  const height = held ? 12 : nap ? 7 : sit ? 12 : 13 + 1.1 * Math.cos(c.step * 2);
  const yaw = -(side < 0 ? pi - 0.37 : 0.37);
  const look = dot ? Math.atan2((dot.y - c.y) * 0.52 + 12, dot.x - c.x) : pi / 2;
  const head = dot ? -look - yaw : side * (sit ? -0.88 : -0.32) + Math.sin(t * 1.53 + c.x) * 0.16;
  const blink = nap || c.s === 'pet' || Math.sin(t * 1.7 + c.x) > 0.995;
  const ball = (color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
    G.part('gem', color, x * s, y * s, z * s, w * s, h * s, d * s, rx, ry, rz);
  const link = (color, a, b, w) => G.link(v(...a).multiplyScalar(s), v(...b).multiplyScalar(s), w * s, color);
  const roll = c.s === 'tumble' ? (c.t * pi * 2) / 0.7 : 0;
  G.local(c.x, 288 - c.y + c.z, held ? 380 : c.y, yaw, roll, () => {
    const dx = 10 * Math.cos(lean),
      dy = 10 * Math.sin(lean);
    ball(fur, 0, height, 0, 32, 16, 14, 0, 0, lean);
    ball(cream, dx * 0.62, height + dy - 1, 0, 17, 14, 14, 0, 0, lean);
    ball(dark, -dx, height - dy + 1, 0, 15, 15, 14);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const wave = move ? Math.sin(c.step * 0.81) * a * b : 0;
        const bat = a === 1 && b === 1 && (c.s === 'bat' || c.s === 'swat');
        const fx = a * dx + (sit && a === -1 ? 5 : 0) + wave * 4 + (held ? -2 : 0) + (bat ? 12 : 0);
        const fy = held ? height + dy * a - 10 : bat ? 9 + 4 * Math.sin(t * 20) : 2 + Math.max(0, wave * 3);
        const knee = [a * dx - 1.5 * a + wave * 2, (fy + height + dy * a) * 0.5, b * 4.6];
        link(fur, [a * dx, height + dy * a, b * 4], knee, 5.5);
        link(fur, knee, [fx, fy, b * 4], 4);
        ball(cream, fx + 0.74, fy, b * 4, 6, 4, 4.8);
      }
    }
    let prev = [-dx - 3, height - dy, 0];
    for (let j = 1; j <= 9; j++) {
      const q = j / 9,
        curve = nap || sit ? q * 3.32 : q * 1.76;
      const next = [
        -dx - 3 - 10 * Math.sin(curve),
        height - dy + (nap || sit ? -3 : held ? -16 : 19) * q + 2 * Math.sin(3 * t + q),
        9 * q + 3 * q * Math.sin(2 * t + q),
      ];
      link(j > 7 ? cream : j % 2 ? fur : dark, prev, next, 3.25);
      prev = next;
    }
    const nod = eating ? -1.5 + Math.sin(t * 7) : nap ? -1 : 0;
    G.local(
      (dx + 3) * s,
      (height + dy + 5 + nod) * s,
      0,
      Math.max(-1.32, Math.min(1.32, Math.atan2(Math.sin(head), Math.cos(head)))),
      eating ? -0.46 : 0,
      () => {
        ball(fur, 0, 0, 0, 17, 16, 18);
        for (const b of [-1, 1]) {
          G.part('cone', dark, 0, 7 * s, b * 5.6 * s, 8 * s, 11 * s, 7 * s, b * 0.21);
          G.part('cone', c.pal.p, 1.25 * s, 7 * s, b * 5.6 * s, 6 * s, 7.5 * s, 5.86 * s, b * 0.21);
          ball(cream, 6.2, -2, b * 2.22, 6.4, 5.3, 7);
          ball(black, 6.7, 1.69, b * 3.92, 3.8, blink ? 0.84 : 5.5, 4.35);
          if (!blink) {
            ball(c.pal.e, 7.57, 1.62, b * 4, 3, 4.26, 3.21);
            ball(black, 8.8, 1.88, b * 4, 1.38, 3.39, 1.53);
            ball(white, 9.37, 2.79, b * 4.31, 0.98, 1.08, 1);
          }
          for (let i = 0; i < 2; i++) link(cream, [8, -2, b * 3.5], [8.81, -0.92 - 2 * i, b * 11], 0.21);
          link(dark, [4, 6, b * 2], [6, 4.8, b * 2.74], 1.48);
        }
        ball('#cf756b', 9.25, -0.89, 0, 2.15, 1.64, 2.84);
      },
    );
  });
}
