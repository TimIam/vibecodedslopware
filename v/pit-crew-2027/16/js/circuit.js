import { T, pi, v, white, black, steel, ease } from './stage.js';
import { racingLine } from './scene.js';
import { TEAMS } from './data.js';

// Extrude the minimap spline into a road, with the timing point in front
// of garage zero. The whole field uses this same lap coordinate.
export function buildCircuit(track) {
  const P = racingLine(track),
    [cx, cy] = P(0);
  const sample = (t) => {
    const [x, y] = P(t);
    const flat = ease((Math.abs(t - Math.round(t)) - 0.073) / 0.043);
    return [(x - cx) * 223, -13 + Math.min(0, y - cy) * 118 * flat];
  };
  const N = 512;
  const nodes = Array.from({ length: N }, (_, i) => sample(i / N));
  const point = (t) => {
    const k = (t - Math.floor(t)) * N,
      i = Math.floor(k) % N,
      p = nodes[i],
      q = nodes[(i + 1) % N],
      f = k - Math.floor(k);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  function pose(t, offset = 0) {
    const [x, z] = point(t),
      a = point(t - 0.002),
      b = point(t + 0.002),
      yaw = Math.atan2(a[1] - b[1], b[0] - a[0]);
    return [x + Math.sin(yaw) * offset, z + Math.cos(yaw) * offset, yaw];
  }
  const vertices = [],
    colors = [];
  const strips = [
    [-5.1, -4.47, null],
    [-4.47, -4.29, white],
    [-4.29, 4.29, '#383e4c'],
    [4.29, 4.47, white],
    [4.47, 5.1, null],
  ];
  for (let i = 0; i < N; i++) {
    for (const [a, b, col] of strips) {
      const rgb = new T.Color(col || (i % 4 < 2 ? '#ed402c' : white));
      for (const [j, w] of [
        [i, a],
        [i, b],
        [i + 1, a],
        [i, b],
        [i + 1, b],
        [i + 1, a],
      ]) {
        const [x, z] = pose(j / N, w);
        vertices.push(x, 0.015, z);
        colors.push(...rgb.toArray());
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.receiveShadow = true;
  const far = Math.min(...nodes.map((p) => p[1])) - 10;
  const safe = (x, z, w, h) =>
    nodes.every(([a, b]) => Math.abs(a - x) > w / 2 + 6 || Math.abs(b - z) > h / 2 + 6);
  const structures = [];
  for (let i = -5; i <= 5; i++) {
    const x = 17 * i;
    const z = [-31, -39, -47].find((z) => safe(x, z, 15, 10));
    if (z && Math.abs(i) !== 1) structures.push([x, z, i]);
  }
  function infield(G, night) {
    const turf = {
      harbour: '#6a9470',
      forest: '#487749',
      desert: '#c59965',
      alpine: '#8d9c84',
      neon: '#34415c',
      sunset: '#76884a',
    }[track.theme];
    G.box(turf, 0, -0.17, -69, 315, 0.28, 123);
    for (const side of [-1, 1]) {
      G.link(v(0, 0.037, -13 + side * 4.17), v(0, 0.037, -13 + side * 0.1), 0.094, white, 'satin', 'block');
      for (let j = 0; j < 2; j++)
        for (let k = 0; k < 11; k++)
          G.box(
            (j + k) % 2 ? black : white,
            j * 0.39,
            0.045,
            -13 + side * (k + 0.5) * 0.38,
            0.39,
            0.026,
            0.38,
          );
    }
    for (const [x, z, i] of structures) {
      const color = TEAMS[Math.abs(i) % 5].c1,
        h = i === 0 ? 5 : 3.7;
      G.box('#b9c8d8', x, h * 0.5, z, 14.9, h, 8);
      G.box('#243453', x, h - 0.88, z + 4, 14.88, 1.53, 0.24);
      for (let j = -5; j <= 5; j++)
        G.box(
          night && j % 4 ? '#ffe0a7' : '#5885a4',
          x + j * 1.28,
          h - 0.84,
          z + 4.14,
          1.18,
          1.21,
          0.05,
          0,
          0,
          0,
          night ? 'glow' : 'satin',
        );
      G.box(color, x, h - 1.98, z + 4, 15, 0.61, 0.4);
      G.box(white, x, h + 0.12, z, 16, 0.29, 9.5);
      for (let j = -2; j <= 2; j++) G.box('#35455c', x + 2.81 * j, 1, z + 4, 2.52, 2, 0.09);
      if (!i) {
        G.box('#101f57', x, h + 1, z + 4, 13, 1.68, 0.4);
        G.text('MEDIA   CENTRE', white, x, h + 1, z + 4.23, 11.8, 1.12);
        for (let j = -1; j <= 1; j++) {
          G.box(steel, x + j * 4, h + 1.1, z, 0.18, 2.2, 0.18);
          G.ball(white, x + j * 4, h + 2.35, z, 2.36, 0.48, 2.36, 0.62, 0, -0.33);
          G.link(v(x + 4 * j, h + 2, z), v(x + 4 * j + 0.52, h + 3.43, z + 0.7), 0.11, black);
        }
      } else
        for (const j of [-1, 1]) {
          G.box(steel, x + j * 6, h + 1.87, z, 0.075, 3.8, 0.075);
          G.box(color, x + j * 6 + 0.78, h + 3, z, 1.64, 1, 0.07);
        }
    }
    // Broadcast vans and transporter cabs just behind the main straight.
    for (const sign of [-1, 1]) {
      const x = sign * 12;
      if (!safe(x, -23, 8, 3)) continue;
      G.soft(white, x, 1.63, -23, 6.2, 2.65, 2.5);
      G.box('#3261b3', x, 1.64, -21.725, 6.24, 0.61, 0.08);
      G.text('VCS     TV', white, x, 1.64, -21.67, 4.26, 0.54);
      G.soft('#e7e7dd', x + sign * 3.74, 1.31, -23, 1.68, 1.97, 2.46);
      G.box('#1c2a47', x + sign * 3.79, 1.81, -23, 1.45, 0.68, 2.49);
      for (const a of [-2.12, 3.65]) G.part('disk', black, x + sign * a, 0.54, -23, 1.09, 2.73, 1.09, pi / 2);
      G.ball(steel, x, 3.52, -23, 2.72, 0.59, 2.67, 0.88, 0.1, 0.44);
      G.link(v(x, 3.42, -23), v(x + 0.48, 4.32, -22.05), 0.091, black);
    }
    for (let j = -6; j <= 6; j++) {
      const x = j * 4.52;
      G.box('#eef4ef', x, 0.49, -18.52, 4.5, 0.94, 0.19);
      G.box(j % 2 ? '#134987' : '#c12a23', x, 0.56, -18.38, 4.38, 0.69, 0.1);
      G.text(j % 2 ? 'VCS   SPORT' : track.id.toUpperCase(), white, x, 0.56, -18.32, 3.21, 0.51);
    }
    for (let i = -14; i <= 14; i++) {
      const x = i * 8;
      G.box(steel, x, 6, far - 0.6, 0.22, 12, 0.22);
      if (!(i % 2)) {
        G.box(black, x, 13, far, 6.7, 2.2, 0.55);
        for (let j = -3; j <= 3; j++)
          G.box('#fffbd3', x + j * 0.88, 13, far + 0.31, 0.79, 1.58, 0.14, 0, 0, 0, 'glow');
      }
      G.box('#293b54', x, 10, far, 8.02, 0.41, 6);
      if (night) G.box('#84c4ff', x, 9.58, far + 3, 7.9, 0.21, 0.14, 0, 0, 0, 'glow');
      G.box(white, x, 9.82, far + 3, 8, 0.23, 0.24);
    }
    for (let i = -23; i <= 23; i++) {
      const x = i * 4.62,
        h = 3 + 5 * Math.sin(i * 17) ** 2;
      if (!safe(x, -55, 3, 3)) continue;
      if (track.theme === 'neon' || track.theme === 'harbour') {
        if (Math.abs(x) < 35) continue;
        G.box('#3c5877', x, h * 0.66, -55, 3.94, h * 1.32, 5);
        for (let j = 1; j < h; j += 1.7)
          G.box('#fcc57b', x, j, -52.46, 3.65, 0.47, 0.19, 0, 0, 0, night ? 'glow' : 'satin');
        G.box('#a7bfd9', x, h * 1.32, -55, 4, 0.28, 5.1);
      } else {
        G.box('#544533', x, h * 0.4, -55, 0.48, h * 0.78, 0.48);
        G.ball('#2d6341', x, h * 0.78, -55, 4, h * 0.94, 3.7);
      }
    }
  }
  return { mesh, pose, far, infield };
}
