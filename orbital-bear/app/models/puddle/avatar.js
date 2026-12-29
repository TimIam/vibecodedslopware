// Puddle, a frog dressed for the weather: eyes on top, a mouth from ear to ear if he had any, and a lily that never wilts.
import { createCritter } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

export const create = (canvas) => {
  const yellow = mat(0xf6bf2b, .32), shade = mat(0xd99a18, .4), green = mat(0x6cb544, .42), red = mat(0xd8402f, .3), wood = mat(0x7a4a28, .6);
  return createCritter(canvas, {
    A: .62, B: .39, C: .46, jowl: .22, gloss: .42, bumps: [{ y: -.08, rx: .52, ry: .27, h: .05, soft: 1.2 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .4, 0, -.4); g.addColorStop(0, '#5aa539'); g.addColorStop(.55, '#74bd48'); g.addColorStop(1, '#8ccc5a'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.save(); c.filter = 'blur(9px)'; c.fillStyle = '#e9efb4'; c.beginPath(); c.ellipse(0, -.36, .56, .24, 0, 0, 7); c.fill(); c.restore();
      for (const [x, y, r] of [[-.43, .10, .045], [-.37, .175, .026], [-.50, .03, .022], [.44, .09, .04], [.38, .165, .028], [.51, .02, .02], [-.05, .30, .026], [.06, .27, .036], [0, .215, .018]]) soft(x, y, r, r * .85, 'rgba(52,120,44,.6)', .75);
      for (const s of [-1, 1]) soft(s * .42, -.075, .10, .07, 'rgba(240,130,110,.6)', .15);
    },
    eye: { x: .285, y: .335, z: .12, r: .155, turn: .12, iris: .9, pupil: [62, 42], colors: ['#ffe27a', '#f0a92a', '#a85c10'], lid: 0x69b041, rim: 0x2f6a2c, socket: 0x69b041, open: -.95 },
    mouth: { y: -.075, half: .30, open: .235, lip: 0x37702c, line: .009, bend: .11, tongue: 0xee7f94, lipUp: .07, teeth: [] },
    face({ head, front, ball }) { for (const s of [-1, 1]) ball(head, .013, mat(0x2f6a2c, .6), s * .042, .065, front(.042, .065)); },
    top: { tall: .36, sway: 1.6, under: .8, build({ put, sweep, surface, ball, THREE, TAU, DOUBLE }, g) { // a water lily, on a stem, on a pad
      g.position.set(0, .365, -.02); g = g.add(new THREE.Group()).children[0]; g.rotation.x = .38; put(g, surface((u, t) => { const a = .22 + u * (TAU - .44) + 1.2, r = t * .125; return [Math.cos(a) * r, .035 + .02 * t * t, Math.sin(a) * r * .9]; }, 40, 6), mat(0x3f8d3a, .45, 0, DOUBLE)); put(g, sweep([vec(0, -.02, 0), vec(.01, .07, .01), vec(0, .15, 0)], .013, 16, 10), mat(0x4c9a3e, .5));
      for (const [n, l, up, c, off] of [[8, .115, .5, 0xf59ab8, 0], [7, .09, .95, 0xffc3d5, .3]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + off, m = mat(c, .55, 0, DOUBLE); put(g, surface((u, t) => { const w = .033 * Math.sin(Math.PI * Math.min(1, t * .9 + .08)) ** .8, k = 2 * u - 1, r = t * l * Math.cos(up * t) + .008, y = .15 + t * l * Math.sin(up) * (.4 + .6 * t) + .012 * k * k; return [Math.cos(a) * r - Math.sin(a) * w * k, y, Math.sin(a) * r + Math.cos(a) * w * k]; }, 8, 10), m); } ball(g, .024, mat(0xf6bf2b, .6), 0, .168, 0); } },
    rise: .62, roomy: 1.6, crown: { y: .485, half: .27, z: .05 }, hat: { y: .455, z: -.02, s: [.84, .74, .66], lift: .36, dome: .03 },
    strap: [[-.13, .42, .12], [-.17, .45, .24], [-.285, .47, .24], [-.40, .43, .22], [-.45, .30, .10], [-.44, .22, .0]],
    suit: { main: yellow, boot: red, sole: mat(0x7c1f1a, .7), cuff: red, wrist: shade, hand: green, legs: mat(0x3f6f9a, .8), pads: true, over: .03 }, armRest: .8,
    wear({ root, put, ball, rod, sweep, surface, hoop, chest, THREE, TAU, DOUBLE, ticks }) {
      const wet = mat(0xf6bf2b, .32, 0, DOUBLE), skirt = new THREE.Group(); skirt.position.y = .52; root.add(skirt);
      const at = (a, t) => { const r = .295 + .10 * t ** 1.3; return [Math.cos(a) * r * 1.04, -.37 * t, Math.sin(a) * r * .92]; }; // the coat flares, and swings
      put(skirt, surface((u, t) => at(u * TAU + Math.PI / 2, t), 80, 16), wet); put(skirt, sweep(Array.from({ length: 48 }, (_, i) => vec(...at(i / 48 * TAU, 1))), .012, 96, 8, true), shade);
      put(skirt, sweep([.02, .3, .6, .98].map((t) => { const p = at(Math.PI / 2, t); return vec(.055, p[1], p[2] - .003); }), .006, 20, 6), shade); hoop(.62, .012, shade, 1.07);
      for (const y of [.62, .53, .43, .33]) { const z = y > .5 ? chest(0, y) + (y > .58 ? .006 : .035) : at(Math.PI / 2, (.52 - y) / .37)[2] + .006, o = put(y > .5 ? root : skirt, new THREE.CapsuleGeometry(.013, .045, 6, 14), wood, 0, y > .5 ? y : y - .52, z); o.rotation.z = Math.PI / 2; }
      put(root, surface((u, t) => { const a = Math.PI * (-.02 - u * .96), th = t * TAU, r = .245 + .055 * Math.cos(th); return [Math.cos(a) * r * 1.05, .70 + .07 * Math.sin(th) - .05 * Math.sin(-a), Math.sin(a) * r]; }, 40, 16), wet); // the hood, down
      const neck = put(root, sweep(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return vec(Math.cos(a) * .215, .735 - .018 * Math.sin(a), Math.sin(a) * .195); }), .03, 80, 12, true), shade);
      ticks.push((p) => { skirt.rotation.set(-p.body.bob * .8, 0, -p.body.roll * .6 + p.ears[0].x * 1.6); });
    },
  });
};
