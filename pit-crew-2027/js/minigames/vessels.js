import { T, v, pi, sin, cos, white } from './holiday.js';
import { hulls } from './lagoon.js';

const navy = '#112641',
  teak = '#b16a3e',
  chrome = '#e4e6da',
  glass = '#164060';
const paints = ['#f03136', '#0da29c', '#ff9036', '#2465cf', '#cc2553', '#00a27e'];
// Mesh sections go from a vertical transom to a swept, flared bow.
function model(kind, paint) {
  const sail = kind === 'sail',
    { length, beam } = hulls[kind];
  const pos = [],
    colors = [];
  function triangle(a, b, c, color) {
    pos.push(...a, ...b, ...c);
    const rgb = new T.Color(color).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  function quad(a, b, c, d, color) {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }
  const stations = [
    [-0.5, 0.7, 0],
    [-0.44, 0.92, 0],
    [-0.22, 1, 0],
    [0.05, 1, 0.2],
    [0.22, 0.87, 1.3],
    [0.35, 0.63, 3.1],
    [0.46, 0.24, 5],
    [0.5, 0, 6],
  ];
  const sections = stations.map(([u, r, h]) => {
    const x = u * length,
      w = r * beam * 0.5,
      deck = (sail ? 12 : 15) + h;
    return [-1, 1].map((d) => [
      [x * 0.87, -9, 0],
      [x * 0.96, -1, d * w * 0.79],
      [x * 0.99, 4 + h * 0.5, d * w * 0.92],
      [x, deck - 3, d * w],
      [x, deck, d * w],
      [x, deck, d * w * 0.86],
    ]);
  });
  const band = [navy, paint, white, navy, chrome];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    for (const d of [0, 1]) for (let j = 0; j < 5; j++) quad(a[d][j], a[d][j + 1], b[d][j + 1], b[d][j], band[j]);
    quad(a[0][5], a[1][5], b[1][5], b[0][5], sail ? teak : white);
  }
  const end = sections[0];
  for (let j = 0; j < 4; j++) quad(end[0][j], end[0][j + 1], end[1][j + 1], end[1][j], band[j]);
  if (sail) {
    // A curved mainsail and smaller jib cut into coloured horizontal panels.
    for (const fore of [0, 1]) {
      const cloth = (u, h) => {
        const mast = 5,
          z = (1 - h) * sin(u * pi) * 10;
        return fore
          ? [mast + 5 + u * 51 * (1 - h), 28 + 111 * h + 7 * (1 - u) * (1 - h), z - 1]
          : [mast - 2 - u * 61 * (1 - h * 0.92), 38 + 111 * h + 6 * u * (1 - h), z + u * 7 * (1 - h)];
      };
      for (let j = 0; j < 12; j++)
        for (let i = 0; i < 6; i++) {
          const stripe = fore ? j === 2 || j === 3 || j > 9 : j === 5 || j === 7 || j >= 9;
          quad(
            cloth(i / 6, j / 12),
            cloth((i + 1) / 6, j / 12),
            cloth((i + 1) / 6, (j + 1) / 12),
            cloth(i / 6, (j + 1) / 12),
            stripe ? paint : j === 1 ? navy : '#fff9de',
          );
        }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }));
}
function rig(G, paint) {
  G.part('rod', chrome, 5, 84, 0, 1.9, 149, 1.9);
  G.link(v(4, 37, 0), v(-58, 43, 7), 2.1, navy);
  G.link(v(5, 146, 0), v(60, 20, 0), 0.79, chrome);
  G.link(v(5, 145, 0), v(-63, 13, 0), 0.73, chrome);
  G.box(paint, -2, 155, 0, 14, 6, 0.6);
  G.soft(white, -14, 16, 0, 50, 11, 29);
  G.soft(teak, -43, 14, 0, 21, 4, 24);
  for (const side of [-1, 1]) {
    G.link(v(5, 142, 0), v(5, 13, side * 22), 0.66, chrome);
    for (let j = 0; j < 4; j++) G.soft(glass, -30 + 10 * j, 17, side * 14.5, 7, 4, 1.1);
    G.box(white, -47, 17, side * 15, 27, 7, 5);
  }
}
function cabin(G, paint) {
  G.soft(teak, -45, 15, 0, 56, 2, 38);
  G.soft(white, -2, 21, 0, 76, 14, 43);
  G.soft(glass, -2, 32, 0, 58, 16, 38);
  G.box(glass, 27, 31, 0, 6, 17, 35, 0, 0, 0.55);
  G.soft(white, -9, 41, 0, 68, 4, 46);
  G.soft(paint, -9, 43, 0, 66, 1.4, 44);
  G.box(white, -16, 47, 0, 3, 8, 4);
  G.part('rod', chrome, -16, 52, 0, 12, 3.8, 12);
  G.link(v(-23, 42, 0), v(-29, 61, 0), 1.3, navy);
  for (const side of [-1, 1]) {
    G.soft(white, -52, 19, side * 18, 30, 10, 6);
    G.soft(paint, -52, 23, side * 18, 28, 3, 6);
    for (let j = 0; j < 4; j++) G.box(chrome, -30 + j * 18, 33, side * 19, 2, 15, 2, 0, 0, 0.24);
    for (let j = 0; j < 5; j++) G.soft(navy, -29 + j * 13, 21, side * 21.5, 9, 4, 1.3);
    G.soft(navy, -75, 12, side * 11, 11, 19, 10);
    G.box(paint, -75, 18, side * 11, 11.3, 2, 10.3);
    G.part('hoop', '#fc532a', -32, 25, side * 22, 13, 13, 3);
    G.box(side < 0 ? '#38f193' : '#ff3c32', 3, 42, side * 23, 4, 2, 2, 0, 0, 0, 'glow');
  }
}
const cache = new Map();
export function vessel(G, b, t, scene) {
  const sail = b.kind === 'sail',
    paint = paints[sail ? b.k + 2 : b.i],
    id = b.kind + paint;
  if (!cache.has(id)) cache.set(id, model(b.kind, paint));
  const mesh = cache.get(id).clone();
  G.local(b.x, 0.56 * sin(t * 1.9 + b.x), b.y, -b.a, 0.012 * sin(t + b.y), () => {
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(G.base);
    scene.add(mesh);
    if (sail) rig(G, paint);
    else cabin(G, paint);
    const { length, beam } = hulls[b.kind];
    for (const side of [-1, 1]) {
      let last;
      for (const [x, z, h] of [
        [-0.46, 0.41, 0],
        [-0.23, 0.47, 0],
        [0, 0.47, 0],
        [0.21, 0.41, 1],
        [0.34, 0.3, 3],
        [0.46, 0.1, 5],
        [0.49, 0, 6],
      ]) {
        const y = (sail ? 12 : 15) + h,
          post = v(x * length, y + 7, side * z * beam);
        G.link(v(post.x, y - 1, post.z), post, 1.05, chrome);
        if (last) G.link(last, post, 1.01, chrome);
        last = post;
      }
    }
  });
  return mesh;
}
