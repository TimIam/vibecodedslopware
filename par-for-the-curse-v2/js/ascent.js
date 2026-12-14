// The front nine share one ridge. Coordinates are [uphill, elevation, across] in metres,
// with a level terrace at every cup. The right-hand trough is one unbroken slide to the foot.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BALL_R, Collider } from './physics.js';
import { toon, addOutline } from './assets.js';

export const CLIMB = 18, RUN = 80;
const LIP = 5.65, DRAIN = 7.33, BOTTOM = -3.45;
const blend = THREE.MathUtils.lerp;
const coral = 0xfc5147, golden = 0xffc343, pine = 0x0a4d48, snow = 0xfffae5;

// Each landing gives the start and end of its shelf, height, line of play and size
// of the soft catch. Shorter clubs can play either side. A clean iron can skip a shelf.
const runs = [
  ['First Light', 5, 'Land on the gold rings. The red gutter runs all the way down.',
    [[21, 34, 5, 0, 3.5], [46, 57, 11, -1, 3.2]], [77, -1]],
  ['The Orchard', 5, 'Split the pines. Leave room to turn on the upper shelf.',
    [[22, 32, 6, -4.4, 2.5], [47, 56, 12, 1.7, 2.5]], [77, -3]],
  ['Spring Break', 4, 'The striped spring skips a shelf. A miss feeds the bumpers.',
    [[24, 33, 6, 1.4, 2.1], [48, 56, 13, -3.5, 2.4]], [78, 1.5]],
  ['Lock & Key', 5, 'The shutters trade places. Wait for a gap or loft over both.',
    [[20, 28, 5, -3, 2.2], [45, 55, 12, 1.8, 2.2]], [76, -2.8]],
  ['Goose Lake', 6, 'Cross the ponds on the diagonal. The geese have right of way.',
    [[21, 32, 6, 2.3, 2.3], [46, 57, 11.5, -5, 2.3]], [78, 0.6]],
  ['Crosswind', 5, 'Check the windsocks. A long flight spends more time in the gust.',
    [[25, 34, 7, -3.5, 2.2], [47, 55, 12, 0.6, 2.1]], [77, -3.3]],
  ['The Pinball Run', 5, 'Thread the bumpers or bank off the left wall.',
    [[20, 28, 5, -4.9, 2], [45, 53, 11, 1.4, 1.9]], [76, -2]],
  ['Double Black', 6, 'Clear the ice in one shot. The second shelf has a fast sweeper.',
    [[25, 32, 7.5, 1.4, 1.9], [49, 55, 13, -4.6, 1.8]], [78, 1]],
  ['Last Chair', 6, 'Past the gates, over the lake. Leave the last putt below the flag.',
    [[22, 29, 6, -3.9, 1.9], [47, 54, 13, 1.8, 1.7]], [79, -3.6]],
];

// Sweep cross-sections along the exact same height samples for the drawing and
// the collisions. +z then +x gives an upward normal in a right-handed frame.
function ribbon(C, H, samples, section, material, tag, surf) {
  const pos = [], colors = [], index = [];
  // The left bank tapers into a single point at both junctions. Its last
  // section is a triangle fan. Never send a zero-length edge to the solver.
  const hasEdge = k => {
    const here = k * 3, previous = here - 3;
    return pos[here + 1] !== pos[previous + 1] || pos[here + 2] !== pos[previous + 2];
  };
  samples.forEach(([x, y], i) => {
    const cross = section(x, y);
    cross.forEach(([z, height, shade], j) => {
      const k = pos.length / 3, n = cross.length;
      pos.push(x, height, z);
      if (shade != null) new THREE.Color(shade).toArray(colors, 3 * k);
      if (i && j) {
        if (hasEdge(k - n)) index.push(k - n - 1, k - n, k);
        if (hasEdge(k)) index.push(k - n - 1, k, k - 1);
      }
    });
  });
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colors.length) geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(index);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, material);
  mesh.receiveShadow = true;
  H.group.add(mesh);
  if (!tag) { mesh.raycast = () => {}; return mesh; }
  const col = C.solidify(mesh, { hole: H.i, tag, surf, cell: 3 });
  col.offCourse = false;
  return col;
}

function cutY(profile, x) {
  for (let i = 1; i < profile.length; i++) {
    const [a, from] = profile[i - 1], [b, to] = profile[i];
    if (x <= b) return blend(from, to, (x - a) / (b - a));
  }
  return CLIMB;
}

const bankMat = toon(0xffffff, { params: { vertexColors: true, side: THREE.DoubleSide } });
const iceMat = toon(0xb8eef4);
const goldMat = toon(golden, { emissive: golden, emissiveIntensity: .24, params: { side: THREE.DoubleSide } });
const whiteMat = toon(snow, { params: { side: THREE.DoubleSide } });
const paint = new THREE.MeshBasicMaterial({ color: 0xffc332, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
const redMat = toon(coral);
const pineMat = toon(pine);
const corner = [0x9cdc55, 0x6fc658, 0x4fb460, 0x35a264, 0x269268, 0x197e66, 0x116669, 0x0c5357, 0x114b4b];
const snowLine = [0xb9eabe, 0x76cfb6, 0x5dc5bd, 0x52aabe, 0x619dc7, 0xbbe5ed, 0xf5fcff, 0xffffff, 0x92bdd6];
function halfpipe(C, H, track, s) {
  const fade = x => s > 0 ? 1 : THREE.MathUtils.clamp(Math.min(x - 9, 71 - x) / 4, 0, 1);
  const strip = s > 0 ? track : track.filter(([x]) => x >= 9 && x <= 71);
  const palette = H.i >= 7 ? snowLine : corner;
  ribbon(C, H, strip, (x, y) => {
    const points = palette.map((color, j) => {
      const a = j * Math.PI / 16;
      return [s * (9 + 4 * Math.sin(a) * fade(x)), y + 4 * (1 - Math.cos(a)) * fade(x), color];
    });
    points.push([s * (9 + 4 * fade(x)), y + 4.6 * fade(x), palette[8]]);
    return s > 0 ? points : points.reverse();
  }, bankMat, 'bank', 'stone');
  const trim = (a, b, mat) => ribbon(C, H, strip, (x, y) =>
    [a, b].map(([z, h]) => [s * (9 + z * fade(x)), y + h * fade(x)]), mat);
  trim([3.94, 4.32], [3.96, 4.64], goldMat);
  trim([3.88, 3.15], [3.9, 3.3], whiteMat);
  trim([2.67, 1.08], [2.86, 1.27], whiteMat);
}

// This runs at a constant grade through every terrace. The deep part follows a fixed
// cross-section so a rolling ball never hits a seam when the fairway changes slope.
function flume(C, H, track) {
  const floor = x => BOTTOM + Math.max(x, 0) * CLIMB / RUN;
  const section = (x, y) => {
    const b = floor(x);
    return [[LIP, y, 0x9c2940], [LIP + 0.24, y - 0.07, coral], [6.05, b + 0.62, 0x1b6c83],
      [6.38, b + 0.21, 0x3cbfcb], [6.86, b, 0x75edec], [7.8, b, 0x75edec],
      [8.26, b + 0.21, 0x3cbfcb], [8.6, b + 0.62, 0x1b6c83], [8.78, y - 0.07, coral], [9, y, 0x9c2940]];
  };
  ribbon(C, H, track.filter(([x]) => x >= 0), section, bankMat, 'chute', 'chute');
  // A spring under the first tee returns the ball to a playable lie at the foot.
  if (H.i === 1) {
    const col = ribbon(C, H, [[-9, 0], [0, 0]], section, bankMat, 'chute', 'sand');
    col.relay = H.frame.w(2, BALL_R, 3.4);
    col.relayRise = 6;
    C.wall(H, -8.8, LIP, -8.8, 9, BOTTOM, { h: 7, surf: 'sand', mat: redMat });
  }
  const line = (z, w, m) => ribbon(C, H, track, (x, y) =>
    [[z, y + 0.025], [z + w, y + 0.025]], m);
  line(LIP - 0.22, 0.1, whiteMat);
  line(LIP - 0.12, 0.26, redMat);

  // Chevron paint faces downhill. The fairway-side edging stays visible over the lip.
  const pos = [];
  for (let i = 1; i < track.length; ++i) {
    const [a, y0] = track[i - 1], [b, y1] = track[i];
    const count = Math.round((b - a) / 3.5);
    for (let j = 0; j < count; j++) {
      const center = a + (j + 0.5) * (b - a) / count;
      for (const side of [-1, 1]) {
        const p = (dx, dz) => [center + dx, blend(y0, y1, (center + dx - a) / (b - a)) + 0.03, LIP - .68 + side * dz];
        pos.push(...p(-.48, 0), ...p(.1, .34), ...p(.44, .34), ...p(-.48, 0), ...p(.44, .34), ...p(-.14, 0));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const arrows = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: coral, side: THREE.DoubleSide }));
  H.group.add(arrows);
  arrows.raycast = () => {};

  // Short paired marks on the slide floor give a sense of speed even down in
  // the trough. Three close together mark the boundary between holes.
  const marks = [];
  for (const x of [1, 2, 3, 10, 20, 30, 40, 50, 60, 70]) {
    for (const dir of [-1, 1]) {
      const at = (dx, dz) => [x + dx, floor(x + dx) + .009, DRAIN + dir * dz];
      const a = at(-.34, .04), b = at(.15, .43), c = at(.42, .43), d = at(-.07, .04);
      marks.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const paint = new THREE.BufferGeometry();
  paint.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3));
  const ticks = new THREE.Mesh(paint, new THREE.MeshBasicMaterial({ color: 0xe9fcf4, side: THREE.DoubleSide }));
  ticks.raycast = () => {};
  H.group.add(ticks);
}

// Soft turf rings reward accurate wedges by bleeding off roll. The pennant is on
// the outside of each target so it never blocks the shot.
function landing(C, H, shelf, side) {
  const [a, b, y, z, r] = shelf, x = (a + b) / 2;
  C.zone(H, 'rough', x, z, r, { y, rz: r * 0.9, wobble: 0 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - .23, r, 40).rotateX(-Math.PI / 2), paint);
  ring.scale.z = .9;
  ring.position.set(x, y + .025, z);
  H.group.add(ring);
  const stake = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .06, 1.65, 8), pineMat);
  pole.position.y = .825;
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(.26, .82, 3), goldMat);
  pennant.rotation.x = side * Math.PI / 2;
  pennant.position.set(0, 1.45, side * .41);
  stake.position.set(x, y, z + side * (r * .9 + .18));
  stake.add(pole, pennant);
  H.group.add(stake);
}

// One padded crossbar per carriage. Its visible reflector stripes and the solid
// move together in the ball solver, including while a shot is in flight.
function shutter(C, H, x, y, center, width, travel, speed, phase, lift = 0) {
  const visual = new THREE.Group();
  const bar = new THREE.Mesh(new RoundedBoxGeometry(.63, 1.3, width, 2, .11), redMat);
  bar.castShadow = true;
  addOutline(bar, .028);
  visual.add(bar);
  for (let s = -width / 2 + .55; s < width / 2 - .2; s += 1.05) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.65, .98, .3), whiteMat);
    stripe.rotation.x = .28;
    stripe.position.z = s;
    visual.add(stripe);
  }
  C.mover(H, { size: [.63, 1.3, width], visual, surf: 'metal', tag: 'shutter',
    motion(t, c) {
      const q = t * speed + phase;
      H.frame.w(x, y + .65 + lift * (.5 + .5 * Math.cos(q)), center + travel * Math.sin(q), c.pos);
      c.quat.copy(H.frame.q);
    } });
}

function spring(C, H, x, y, z, to) {
  const r = 1.6;
  const shape = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .3, 32), pineMat);
  shape.position.set(x, y + .1, z);
  H.group.add(shape);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r - .13, .13, 8, 32).rotateX(-Math.PI / 2), goldMat);
  ring.position.y = .15;
  shape.add(ring);
  for (let i = -1; i <= 1; i++) {
    for (const s of [-1, 1]) {
      const arrow = new THREE.Mesh(new THREE.BoxGeometry(.21, .025, 1.02), whiteMat);
      arrow.position.set(i * .58, .16, s * .4);
      arrow.rotation.y = -s * .6;
      shape.add(arrow);
    }
  }
  const col = C.world.add(new Collider('cyl', { pos: H.frame.w(x, y + .1, z), r, hh: .15, hole: H.i,
    surf: 'mushroom', tag: 'spring', relay: H.frame.w(...to) }));
  col.relayRise = 6;
  C.hits.set('spring', (c, v, p) => { if (v > .65) C.fx.sound('boing', .9, p); });
}

function obstacles(C, H) {
  const sand = (x, z, r, rz) => C.zone(H, 'sand', x, z, r, { rz });
  const lake = (x, z, r, rz) => C.zone(H, 'water', x, z, r, { rz });
  const fir = (x, z, scale) => C.prop(H, 'tree_pine', x, z, { trunk: .35, scale, rot: x * .61 });
  const peg = (x, z, y) => C.bumper(H, x, z, y);
  switch (H.i) {
    case 1:
      fir(29, -6.6, 1.08);
      C.prop(H, 'bush', 31, -5, { scale: 1.2 });
      sand(51, 3.25, 3.6, 1.4);
      sand(74, -5.8, 1.9, 1.25);
      break;
    case 2:
      for (const [x, z, s] of [[22.5,.8,1.4], [24,4,1.12], [31,.1,1], [47.5,-2.6,1.38], [51,-6.5,1.13], [56,-3.1,1.2]]) fir(x, z, s);
      sand(75, .8, 2.8, 1.8);
      break;
    case 3:
      spring(C, H, 28.5, 6, 1.4, [50.8, 13 + BALL_R, -3.3]);
      peg(25.8,-1.5,6); peg(31.2,3.6,6); peg(32,-2.5,6);
      sand(51, 1.6, 2.2, 2.5);
      break;
    case 4:
      shutter(C, H, 21, 5, -1.6, 6, 4, 1.12, 0);
      shutter(C, H, 46, 12, -1.6, 6, 4, 1.12, Math.PI, 2.25);
      lake(50, -4.6, 3.6, 2.6);
      break;
    case 5:
      lake(26.5, -4, 4.7, 3.6);
      lake(51, 1.2, 4.1, 3.6);
      C.patrolGoose(H, 29, 6, 2, 2.3, .94, 0);
      C.patrolGoose(H, 49, 11.5, -5.3, 2.4, 1.12, 1.3);
      C.patrolGoose(H, 74, 18, -.8, 4.7, .72, 3.2);
      sand(75.2, -4.7, 2.2, 1.2);
      break;
    case 6: {
      const gust = { v: .9, range: [.65, 1.45], local() { return this.v; } };
      C.winds.push({ hole: H.i, gust, frame: H.frame, x0: 12, x1: 70, z0: -9, z1: LIP,
        y0: -1, y1: 34, f: () => gust.local() });
      C.windsock(H, 8, -5.1, gust); C.windsock(H, 44, -7, gust); C.windsock(H, 68, 3.7, gust);
      fir(29, 2, 1.28); fir(50, -5, .94);
      lake(74, 1, 2.5, 2.4);
      break;
    }
    case 7:
      for (const [x, z] of [[21,-2], [21,3.4], [24,.7], [27,-2.2], [27,3.4]]) peg(x,z,5);
      for (const [x, z] of [[46,-.85], [46,-6.8], [49,-3.6], [52,-1.3], [52,-6.8]]) peg(x,z,11);
      shutter(C, H, 72, 18, -1.55, 4.6, 4.3, .96, 1, 1.8);
      break;
    case 8:
      lake(28.3, -4.2, 2.7, 3.1);
      shutter(C, H, 50, 13, -1.6, 5.9, 4.2, 1.68, 0, 1.25);
      shutter(C, H, 54, 13, -1.6, 5.9, 4.2, 1.68, Math.PI, 1.25);
      peg(73.5, -2.6, 18); peg(75, 3.8, 18);
      break;
    case 9:
      shutter(C, H, 22.8, 6, -1.55, 6.8, 3.65, 1.35, 1, 1.4);
      peg(25, -.4, 6); peg(28, -1.25, 6);
      lake(50.5, -4.1, 3, 3.5);
      shutter(C, H, 53, 13, -1.55, 6.8, 3.65, 1.63, .5, 2.3);
      lake(73.5, -.35, 1.8, 3.9);
      fir(76.5, 3.5, 1.25);
      break;
  }
}

// The same rock extends down from each shoulder to sea level. Stepped striations
// and irregular buttresses break up the silhouette seen from the cart path.
function ridge(C, H, track) {
  const along = [];
  for (let k = 1; k < track.length; k++) {
    const [a, ay] = track[k - 1], [b, by] = track[k], n = Math.ceil((b - a) / 4);
    for (let j = 0; j < n; j++) along.push([blend(a, b, j / n), blend(ay, by, j / n)]);
  }
  along.push(track.at(-1));
  const colors = H.i < 7 ? [0x13474b, 0x2f7462, 0x457465, 0x45636a, 0x304959]
    : [0x84a9c3, 0xc2dbe3, 0x7594ac, 0x595b79, 0x385470];
  for (const s of [-1, 1]) {
    const mesh = ribbon(C, H, along, (x, y) => {
      const u = x + (H.i - 1) * RUN, ledge = .5 + .45 * Math.sin(u * 1.8);
      const v = s > 0 ? 1 : THREE.MathUtils.clamp(Math.min(x - 9, 71 - x) / 4, 0, 1);
      const edge = 9 + 4 * v;
      return [[edge * s, y + v * 4.6 - .08, colors[0]], [(edge + ledge * .8) * s, y + v * 3.6 - .2, colors[1]],
        [(edge + ledge * 1.2) * s, y + v * 2.6 - 2, colors[2]], [(edge + ledge * 1.7) * s, y - 8.5 - ledge * 3, colors[3]],
        [(edge + 5 + ledge * 7) * s, -45 - H.frame.o.y, colors[4]]];
    }, bankMat);
    mesh.geometry = mesh.geometry.toNonIndexed();
    mesh.geometry.computeVertexNormals();
  }
}

// Numbered fabric course markers face the approaching player. Mount the signposts
// in the outside rough so a mis-hit can clip one, without blocking the launch line.
function trailhead(C, H, profile) {
  const x = 10.55, z = -5.38, y = cutY(profile, x);
  const post = new THREE.Group();
  post.position.set(x, y, z); post.rotation.y = -1.02;
  H.group.add(post);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055, .086, 3.24, 10), pineMat);
  pole.position.y = 1.62;
  pole.castShadow = true;
  post.add(pole);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), goldMat);
  cap.position.y = 3.24;
  post.add(cap);
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(.044,.044,1.62,8), pineMat);
  cross.position.y = 3.05; cross.rotation.z = Math.PI / 2;
  post.add(cross);
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 384;
  const g = canvas.getContext('2d');
  const stripe = H.i <= 3 ? '#14836d' : H.i <= 6 ? '#2365a3' : '#d13d36';
  g.fillStyle = '#102e34'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = stripe; g.fillRect(10, 10, 236, 364);
  g.fillStyle = '#ffbe31'; g.fillRect(10, 10, 236, 18);
  g.beginPath(); g.arc(166, 76, 27, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#102e34'; g.beginPath();
  g.moveTo(10,151); g.lineTo(92,64); g.lineTo(124,99); g.lineTo(147,78);
  g.lineTo(246,164); g.lineTo(246,336); g.lineTo(10,336); g.fill();
  g.fillStyle = '#fff7d9'; g.beginPath();
  g.moveTo(62,110); g.lineTo(92,78); g.lineTo(133,122); g.lineTo(90,102); g.fill();
  g.font = '1000 168px "Arial Black",system-ui'; g.textAlign = 'center';
  g.fillText(String(H.i).padStart(2, '0'), 128, 277, 218);
  g.fillStyle = '#ffbe31'; g.font = '900 35px system-ui'; g.fillText('PAR ' + H.par, 128, 321);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.92),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  banner.position.set(0, 2.01, .093);
  post.add(banner);
  C.world.add(new Collider('cyl', { pos: H.frame.w(x, y + 1.62, z), r: .07, hh: 1.62, surf: 'wood', hole: H.i }));
  C.prop(H, 'tree_pine', 9.45, -8, { y: cutY(profile, 9.45), scale: .96, rot: .77, trunk: .26 });
  C.prop(H, 'tree_pine', 13.8, -7.8, { y: cutY(profile, 13.8), scale: 1.36, rot: 2.46, trunk: .3 });
  C.prop(H, 'bush', 8.55, -7.08, { y: 0, scale: 1.22, rot: .9, outline: .018 });
  C.prop(H, 'flowers', 8.35, -5.65, { y: 0, scale: 1.36, rot: .7, outline: .006 });
  C.prop(H, 'flowers', 12.15, -6.5, { y: cutY(profile, 12.15), scale: 1.42, rot: 2, outline: .006 });
}

function puttAndTee(C, H) {
  const [, , , , [x, z]] = runs[H.i - 1];
  H.tee = H.frame.w(4.8, BALL_R, 0);
  C.zone(H, 'tee', 4.8, 0, 1.8, { y: 0, rz: 2.3, wobble: .02 });
  for (const s of [-1, 1]) {
    const marker = C.prop(H, 'tee_marker', 6, s * 1.9, { scale: .8, y: 0, rot: 0, outline: .02 });
    marker?.traverse(o => {
      if (!o.isMesh || o.material.name !== 'tee_marker') return;
      if (H.i <= 3) o.material = goldMat;
      if (H.i >= 7) o.material = redMat;
    });
  }
  C.zone(H, 'green', x, z, H.i < 6 ? 4.5 : 3.75, { y: CLIMB, rz: 3.65, wobble: .07 });
  H.cupLocal = { frame: H.frame, x, y: CLIMB, z };
  C.makeCup(H, H.frame.w(x, CLIMB, z));
  if (H.i === 1) {
    C.block(H, -7, 6, -18.2, -8.6, 0, 0, { thick: .5, noRock: true, mat: toon(0xcfc8b8), radius: .06 });
    C.cartSpots.push({ p: H.frame.w(-3, 0, -15.6), yaw: H.frame.yaw });
    C.wall(H, -8.7, -9, -8.7, LIP, 0, { wood: true, h: 3 });
    C.sign(H, .2, 4, 0, ['BALL RETURN', '↓  ALL THE WAY  ↓'], -1.92);
    C.prop(H, 'parasol_bench', -5, 1.8, { y: 0, rot: 1.02, scale: 1.2 });
    C.prop(H, 'tee_clock', -.8, -6.5, { y: 0, rot: .85, scale: 1.1 });
  }
  if (H.i === runs.length) {
    C.wall(H, 88.5, -9, 88.5, 8.84, CLIMB, { wood: true, h: 3 });
    C.prop(H, 'parasol_bench', 85, 1.8, { y: CLIMB, rot: -1.82 });
    C.sign(H, 85, -4.5, CLIMB, ['THE SUMMIT', '162 m'], -Math.PI / 2);
  }
}

export function buildAscentHole(C, H, roughMat) {
  const [name, par, blurb, shelves] = runs[H.i - 1];
  C.holeInfo(H, name, par, blurb);
  H.aims = shelves.map(([a, b, y, z]) => [(a + b) / 2, z, y]);
  const profile = [[0, 0], [9, 0], ...shelves.flatMap(([a, b, y]) => [[a, y], [b, y]]), [71, CLIMB], [RUN, CLIMB]];
  if (H.i === 1) profile.unshift([-9, 0]);
  if (H.i === runs.length) profile.push([89, CLIMB]);
  for (let i = 1; i < profile.length; i++) {
    const [a, from] = profile[i - 1], [b, to] = profile[i];
    const ice = H.i === 8 && from !== to;
    const top = { outline: false, noRock: true, radius: 0, thick: .8 };
    if (ice) Object.assign(top, { surf: 'metal', mat: iceMat });
    const rough = a >= 9 && b <= 71;
    C.block(H, a, b, rough ? -7.4 : -9, LIP, from, to, { ...top, mown: true });
    if (rough) C.block(H, a, b, -9, -7.4, from, to, { ...top, mat: roughMat, surf: 'rough' });
  }
  const track = [...profile, [13, cutY(profile, 13)], [67, cutY(profile, 67)]].sort((a, b) => a[0] - b[0]);
  halfpipe(C, H, track, -1);
  halfpipe(C, H, track, 1);
  flume(C, H, track);
  ridge(C, H, track);
  puttAndTee(C, H);
  trailhead(C, H, profile);
  shelves.forEach((s, i) => { if (H.i !== 3 || i) landing(C, H, s, s[3] > 0 ? 1 : -1); });
  obstacles(C, H);
}

// The shared pad belongs to the player approaching the flag until the next tee.
// Recovering a ball from the flume at the foot must still register as hole one.
export function ascentHoleAt(p, current) {
  const uphill = -p.z;
  const index = THREE.MathUtils.clamp(Math.floor(uphill / RUN) + 1, 1, runs.length);
  const x = uphill - (index - 1) * RUN;
  if (current && current === index - 1 && x < 8.5) return current;
  if (current && current === index + 1 && x > RUN - 8.5) return current;
  return index;
}

export function inFlume(p) {
  const z = p.x;
  return z > LIP && z < 9 && p.y < BOTTOM + Math.max(0, -p.z) * CLIMB / RUN + 1.5;
}
