// The Keeper's Thirty Days: the returns policy as a chain of office. Twenty-nine calendar leaves on a gold wire, crossed off or torn from
// the hero's right shoulder round to the left, and the thirtieth hanging by one corner under the Keeper's wax seal. It never quite goes.
import { lie, useThree } from './sg_past_pearls.js';
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = i => { const s = Math.sin(i * 91.7 + 3) * 43758.5453; return s - Math.floor(s); };
const INK = '#4a35a0', RED = '#d3123a', SEAL = [0, .118, .257], LEAF = [0, .082, .262];

// ---- flat painted pieces: quads and triangles, each its own colour, seen from the side n points to
function paper(k) {
  const T = k.THREE, pos = [], col = [];
  const tri = (a, b, c, n, ca, cb = ca, cc = cb) => {
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    for (const [p, q] of [[a, ca], [b, cb], [c, cc]]) { pos.push(p.x, p.y, p.z); col.push(new T.Color(q)); }
  };
  return { tri, quad(a, b, c, d, n, ca, cb = ca) { tri(a, b, c, n, ca, ca, cb); tri(a, c, d, n, ca, cb, cb); },      // a, b in ca; c, d in cb
    done(o) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); let i = 0; k.add(g, { surface: 'paper', ...o, color: () => col[i++] }); } };
}

const INNER = [[0, .212, .2], [.065, .224, .186], [.112, .252, .136], [.13, .282, .05], [.118, .3, -.035]], OUTER = [[0, .1, .222], [.09, .118, .238], [.17, .176, .212], [.212, .252, .12], [.2, .29, .01]];
function strand(k) {
  const T = k.THREE, { mix } = k, s = paper(k), curve = P => new T.CatmullRomCurve3([...P.slice(1).reverse().map(([x, y, z]) => new T.Vector3(-x, y, z)), ...P.map(p => new T.Vector3(...p))]), inner = curve(INNER), outer = curve(OUTER);
  const leaf = (u, v0, v1, w, day, lift, low) => {
    const a = inner.getPoint(u), b = outer.getPoint(u), top = a.clone().lerp(b, v0), end = a.clone().lerp(b, v1), down = end.clone().sub(top), long = down.length(); down.normalize();
    const e = inner.getTangent(u).lerp(outer.getTangent(u), .6); e.addScaledVector(down, -e.dot(down)).normalize(); const n = e.clone().cross(down).negate(); if (n.z + n.y * .4 < 0) n.negate();
    const tilt = (hash(day) - .5) * 7 * D, dn = down.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(e, Math.sin(tilt)), ex = e.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(down, -Math.sin(tilt));
    const mid = wave(.13, .24, Math.abs(u - .5)), curl = (.012 + .012 * hash(day + 40)) * mid, P = (x, y, up = 0) => top.clone().addScaledVector(ex, x * w).addScaledVector(dn, y * long).addScaledVector(n, lift * (.4 + .6 * mid) + up + curl * y * y);
    const gone = u < .47, torn = [2, 5, 11, 24].includes(day), age = wave(.6, .1, u), hi = mix('#fffdf2', '#ffe9bd', age), lo = mix('#ffeecb', '#e8b877', age), head = !low && day % 7 < 2 ? '#1f9aa6' : RED, tail = torn ? .62 : 1;
    s.quad(P(-1, 0), P(1, 0), P(1, .3), P(-1, .3), n, head, mix(head, '#ff8a80', .25));
    s.quad(P(-1, .3), P(1, .3), P(1, tail), P(-1, tail), n, lo, hi);
    if (torn) for (const [q, l] of [[-1, .2], [-.3, .1], [.4, .26]]) s.tri(P(q, tail), P(q + .65, tail), P(q + .2, tail + l), n, hi);
    const back = n.clone().negate(); s.quad(P(-1, 0), P(1, 0), P(1, tail), P(-1, tail), back, '#c98a56', '#f0cf9c');
    if (torn || !low) return;
    if (gone) for (const q of [1, -1]) s.quad(P(-.72, .65 - q * .2, .003), P(-.36, .65 - q * .32, .003), P(.72, .65 + q * .2, .003), P(.36, .65 + q * .32, .003), n, RED);
    else s.quad(P(-.42, .46, .003), P(.42, .46, .003), P(.42, .82, .003), P(-.42, .82, .003), n, INK);
  };
  for (let i = 0; i < 15; i++) leaf(.03 + .94 * i / 14, .4, 1.04, .0285, 2 * i + 1, (i % 2) * .005, true);
  for (let i = 0; i < 14; i++) leaf(.03 + .94 * (i + .5) / 14, .04, .55, .024, 2 * i + 2, .017 + (i % 2) * .004);
  s.done({});
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#a8501a', '#ffd04a', .5 + .45 * ny + .2 * nz), '#fff6c4', Math.max(0, ny) * .4), wire = INNER.map(([x, y, z]) => [x, y + .008, z + .012]);
  k.add(k.tube([...wire.slice(1).reverse().map(([x, y, z]) => [-x, y, z]), ...wire], .014, 14, 4), { surface: 'gold', color: gold });
  k.add(k.tube([[-.118, .303, -.023], [-.08, .308, -.095], [0, .308, -.13], [.08, .308, -.095], [.118, .303, -.023]], .0125, 6, 4), { surface: 'gold', color: gold });
}

function seal(k) {
  const T = k.THREE, { mix } = k, V = (x, y, z) => new T.Vector3(x, y, z), WAX = { surface: 'wax' }, N = 18, R = .064;
  // wax that has run: a lumpy rim round a pressed middle
  const edge = i => 1 + [.02, .09, .03, -.03, .05, .12, .04, -.02, .03, .1, .17, .06, -.03, .02, .1, .03, -.04, .0][i % N], rows = [[1, -.012], [1.03, .006], [.95, .026], [.8, .033], [.7, .019], [0, .021]], p = [], ix = [];
  rows.forEach(([m, z], r) => { for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, q = R * m * (r < 4 ? edge(i) : 1); p.push(Math.sin(a) * q, Math.cos(a) * q, z); } });
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N, c = b + N, d = a + N; ix.push(a, c, b); if (r < rows.length - 2) ix.push(a, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  k.add(g, { ...WAX, at: SEAL, color: (x, y, z, nx, ny, nz) => { const q = Math.hypot(x - SEAL[0], y - SEAL[1]) / R; return mix(mix(mix('#8a0428', '#f5203e', .5 + .5 * ny + (y - SEAL[1]) * 3), '#7a0424', .55 * wave(.8, .68, q) * wave(.4, .7, q)), '#ffa79a', .7 * wave(.4, 1, ny)); } });
  // on a gold notary's star
  { const s = paper(k), F = V(0, 0, 1), P = (i, z) => { const a = i / 32 * 2 * Math.PI, q = i % 2 ? .072 : .088; return V(SEAL[0] + Math.sin(a) * q, SEAL[1] + Math.cos(a) * q, SEAL[2] + z - (i % 2) * .006); }, M = V(SEAL[0], SEAL[1], SEAL[2] + .004);
    for (let i = 0; i < 32; i++) s.tri(M, P(i, 0), P(i + 1, 0), F, '#b5601c', i % 2 ? '#e8962c' : '#fff0a0', i % 2 ? '#fff0a0' : '#e8962c'); s.done(WAX); }
  // pressed into it: the arrow that brings a thing back
  const s = paper(k), W = .0088, Z = SEAL[2] + .032, line = [[-.03, -.026]]; for (let i = 0; i <= 5; i++) { const a = (-90 + i * 36) * D; line.push([.012 + Math.cos(a) * .022, -.004 + Math.sin(a) * .022]); } line.push([-.008, .018]);
  const F = V(0, 0, 1), at = (x, y, z = Z) => V(SEAL[0] + x, SEAL[1] + y, z), side = line.map(([x, y], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [[x - dy / l * W, y + dx / l * W], [x + dy / l * W, y - dx / l * W]]; }), CREAM = '#fff6d8', LOW = '#ffce78', wall = (a, b) => { const n = V(b[1] - a[1], a[0] - b[0], 0); s.quad(at(...a), at(...b), at(...b, Z - .014), at(...a, Z - .014), n, '#d98a4a'); };
  for (let i = 0; i < line.length - 1; i++) { const [a, b] = side[i], [c, d] = side[i + 1]; s.quad(at(...a), at(...b), at(...d), at(...c), F, i < 3 ? LOW : CREAM, i < 2 ? LOW : CREAM); if (i !== 6) wall(b, d); }
  const H = [[-.008, .042], [-.008, -.006], [-.042, .018]]; s.tri(at(...H[0]), at(...H[1]), at(...H[2]), F, CREAM); wall(H[2], H[1]);
  s.done(WAX);
}

function lastLeaf(k) {      // day thirty, on the motion pivot: its top edge is the hinge
  const { mix } = k, T = k.THREE, V = (x, y, z) => new T.Vector3(x, y, z), s = paper(k), W = .057, L = .122, F = V(0, .15, 1), B = V(0, -.15, -1);
  const P = (x, v, up = 0) => V(LEAF[0] + x * W, LEAF[1] - v * L, LEAF[2] - .012 + .03 * v * v - .008 * x * x + up);
  const rows = [0, .3, .66, 1], tone = v => mix('#ffe2a8', '#fffdf4', wave(.2, .8, v));
  for (let i = 0; i < 3; i++) { const a = rows[i], b = rows[i + 1]; for (const q of [-1, 0]) s.quad(P(q, a), P(q + 1, a), P(q + 1, b), P(q, b), F, i ? tone(a) : '#b00c34', i ? tone(b) : '#ef2a48'); s.quad(P(-1, a), P(1, a), P(1, b), P(-1, b), B, '#d9a066', '#f6d9a4'); }
  const stroke = (pts, w) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], dx = (b[0] - a[0]) * W, dy = -(b[1] - a[1]) * L, l = Math.hypot(dx, dy), ex = -dy / l * w / W, ey = -dx / l * w / L * -1, ux = dx / l * w * .5 / W, uy = -dy / l * w * .5 / L; const q = (p, m, o) => P(p[0] + m * ex + o * ux, p[1] - m * ey + o * uy, .004); s.quad(q(a, 1, -1), q(a, -1, -1), q(b, -1, 1), q(b, 1, 1), F, INK); } };
  stroke([[-.7, .42], [-.2, .42], [-.38, .61], [-.16, .74], [-.3, .88], [-.72, .88]], .0074);
  stroke([[.24, .42], [.62, .42], [.74, .54], [.74, .78], [.62, .89], [.24, .89], [.13, .78], [.13, .54], [.24, .42]], .0074);
  s.done({ part: 'motion' });
}

export default {
  id: 'sg_thirty_days', name: "The Keeper's Thirty Days", base: 'neck', slot: 'neck', cls: 'mender',
  note: 'Day thirty hangs by a corner. It has all month.',
  sky: 'ruby',
  icon(K) {
    const { path, line, face, oval, group, repeat, star, ink } = K, W = 'M9 5 Q14 38 50 40 Q86 38 91 5';
    const leaf = ([x, y, a], i) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path(i === 1 ? 'M-9.5 -2 H9.5 V15 L5 20 1 15 -4 22 -9.5 17Z' : 'M-9.5 -2 H9.5 V24 H-9.5Z', i < 3 ? '#ffe6b4' : '#fffbea', 2.6) + face('M-8.3 -1 H8.3 V6 H-8.3Z', '#e01c44') +
      (i === 1 ? '' : i < 3 ? line('M-5 10 5 20M5 10 -5 20', '#e01c44', 3.4) : face('M-4.5 10.5 H4.5 V19.5 H-4.5Z', '#4a35a0')));
    return group('translate(8 5) scale(.84)', repeat(6, i => leaf([[15, 7, 42], [20, 27, 32], [32, 38, 14], [68, 38, -14], [80, 27, -32], [85, 7, -42]][i], i)) + line(W, ink, 9) + line(W, '#f5a623', 5) + line('M10.500 8 Q16 35 49 38', '#fff2a8', 1.8) +
      // day thirty, by one corner
      group('rotate(-5 50 78)', path('M32 62 H68 V97 L62 98.500 H32Z', '#fffbea', 3) + line('M38 81.500 H46 L42 87 Q48 87.500 46.500 91.500 Q44 95 37.500 93', '#4a35a0', 3.8) + path('M57 81.500 Q62 81.500 62 88 Q62 94 57 94 Q52 94 52 88 Q52 81.500 57 81.500Z', 'none', 3.8, '#4a35a0')) +
      // the seal
      path('M' + Array.from({ length: 28 }, (_, i) => { const a = i / 14 * Math.PI, r = i % 2 ? 22 : 27; return (50 + Math.sin(a) * r).toFixed(1) + ' ' + (53 - Math.cos(a) * r).toFixed(1); }).join('L') + 'Z', 'gold', 2.6) +
      path('M50 33 Q62 32 67 42 Q73 52 68 62 Q64 72 53 72 Q42 75 34 66 Q27 57 31 46 Q36 33 50 33Z', '#d3123a', 2.8) + face('M50 38 Q60 38 63.500 47 Q66 58 59 64 Q50 70 40 64 Q33 57 36 47 Q40 38 50 38Z', '#9c0830') + line('M34 48 Q38 36 50 35.500', '#ffb0a0', 2.6) +
      line('M42 61 H53 Q60 60.500 60 54.500 Q60 48.500 53 48.500 H48', ink, 9) + path('M49 40.500 V56.500 L38 48.500Z', '#fff6d8', 2.4) + line('M42 61 H53 Q60 60.500 60 54.500 Q60 48.500 53 48.500 H48', '#fff6d8', 5)) + star(16, 74, .75) + star(85, 72, .6);
  },
  wear: [
    { on: 'chest', build(k) { useThree(k.THREE); strand(k); return { animate({ pivot }) { lie(pivot); } }; } },
    { on: 'chest', build(k) { useThree(k.THREE); seal(k); lastLeaf(k); return { pivot: LEAF, animate({ t, walk, hit, power, pivot }) {
      lie(pivot, { pendant: true });
      const gust = wave(.55, .95, Math.sin(t * .7)), f = Math.sin(t * 2.2) * .05 + gust * Math.sin(t * 15) * .1;      // still, then a draught gets under it; a blow very nearly takes it
      pivot.rotation.set(-.06 - .3 * gust - f - walk * (.12 + .08 * Math.sin(t * 9)) - 1.5 * hit - .4 * (power - hit), .1 * gust * Math.sin(t * 11), .05 + .05 * Math.sin(t * 1.3) + .3 * hit);
    } }; } },
  ],
};
