// Boggs, a swamp frog raised on stream chat: one eye bigger than the other, rubber lips, an underbite, a throat
// that swells when he talks, and a headset that glows with his voice. He overdoes every emote there is.
import * as THREE from 'three';
import { createCritter } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

export const create = (canvas) => {
  const hoodie = mat(0x3b2a63, .9), dark = mat(0x2a1d49, .9), cord = mat(0xf4f0ff, .7), hand = mat(0xa9d334, .35), shell = mat(0x1d1f2a, .35, .2);
  const glow = new THREE.MeshBasicMaterial({ color: 0x35f0d0 }), sac = new THREE.MeshPhysicalMaterial({ color: 0xffc94a, roughness: .25, clearcoat: .8 });
  let puff = 0;
  return createCritter(canvas, {
    A: .65, B: .385, C: .47, jowl: .26, gloss: .3, wild: true, bumps: [{ y: -.12, rx: .50, ry: .25, h: .09, soft: 1.1 }, { y: .10, rx: .17, ry: .12, h: .03, soft: 1.5 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .4, 0, -.4); g.addColorStop(0, '#8fc41f'); g.addColorStop(.5, '#b2dc36'); g.addColorStop(1, '#cbe65a'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.save(); c.filter = 'blur(8px)'; c.fillStyle = '#ffe489'; c.beginPath(); c.ellipse(0, -.42, .6, .22, 0, 0, 7); c.fill(); c.restore();
      for (const [x, y, r, k] of [[-.50, .06, .075, .8], [-.40, .16, .04, 1], [-.575, -.05, .035, 1], [.47, .10, .06, 1.2], [.56, .0, .045, .9], [.36, .19, .03, 1], [-.06, .25, .05, .7], [.08, .30, .035, 1], [.02, .17, .018, 1]]) { soft(x, y, r * 1.25, r * k * 1.25, 'rgba(22,120,112,.35)', .7); soft(x, y, r, r * k, 'rgba(24,104,104,.95)', .85); } // blotches, like a poison dart frog
      for (const s of [-1, 1]) soft(s * .47, -.12, .09, .06, 'rgba(255,120,110,.5)', .15);
    },
    eye: { x: .275, y: .335, z: .13, r: .17, turn: .16, stray: .13, iris: .95, pupil: [40, 40], colors: ['#c9a2ff', '#8a4be0', '#3d1a80'], lid: 0x9bcb2a, rim: 0x3f6a12, socket: 0x9bcb2a, open: -.80,
      pair: [{ r: .195, x: .285, y: .35 }, { r: .150, x: .265, y: .315 }] },
    mouth: { y: -.135, half: .27, open: .225, lip: 0x9a4a8c, fat: .034, line: .004, bend: .10, skew: .035, inside: 0x3a0d2c, tongue: 0xff7fa0, lipUp: .10,
      teeth: [{ u0: .27, u1: .38, len: .06, low: true, peek: .058 }, { u0: .64, u1: .72, len: .045, low: true, peek: .042 }] },
    face({ head, front, ball, put, blush }) { const wart = blush(mat(0xa9d334, .35));
      for (const s of [-1, 1]) { const n = ball(head, .017, mat(0x3f6a12, .6), s * .05, .055, front(.05, .055)); n.scale.set(1, .6, .5); n.rotation.z = s * .5; }
      for (const [x, y, r] of [[-.33, .02, .022], [-.42, -.02, .015], [.40, .03, .018], [.17, .19, .016], [-.15, .13, .013]]) ball(head, r, wart, x, y, front(x, y)); // warts
      const throat = put(head, new THREE.SphereGeometry(.2, 40, 28), sac, 0, -.375, .06); head.userData.throat = throat;
    },
    top: { tall: .28, under: 1, stays: false, sway: 0, build({ head, put, sweep, rod, ball, THREE: T }, g) { // headset: the band goes over behind his eyes
      g.position.set(0, 0, 0); const band = (r, w, m, z) => put(g, sweep(Array.from({ length: 24 }, (_, i) => { const a = Math.PI * (-.04 + 1.08 * i / 23); return vec(Math.cos(a) * r, Math.sin(a) * (r * .86), z); }), w, 60, 12), m);
      band(.655, .026, shell, -.07); band(.675, .010, glow, -.07);
      for (const s of [-1, 1]) { const cup = new T.Group(); cup.position.set(s * .625, -.045, -.04); cup.rotation.z = -s * Math.PI / 2; g.add(cup); put(cup, new T.CylinderGeometry(.135, .15, .075, 40), shell, 0, .04, 0); const pad = put(cup, new T.TorusGeometry(.115, .035, 14, 40), dark, 0, 0, 0); pad.rotation.x = Math.PI / 2; const ring = put(cup, new T.TorusGeometry(.095, .013, 10, 40), glow, 0, .08, 0); ring.rotation.x = Math.PI / 2; ring.castShadow = false; }
      put(g, sweep([vec(-.64, -.13, 0), vec(-.62, -.24, .16), vec(-.50, -.30, .34), vec(-.38, -.30, .44)], .011, 30, 8), shell); const mic = put(g, new T.CapsuleGeometry(.026, .04, 8, 16), dark, -.36, -.298, .455); mic.rotation.z = 1.2; } },
    spread: 1.13, rise: .5, roomy: 1.75, crown: { y: .50, half: .28, z: .05 }, hat: { y: .50, z: -.02, s: [.90, .74, .68], lift: .36, dome: .03 },
    strap: [[-.10, .42, .14], [-.15, .47, .28], [-.285, .50, .30], [-.42, .45, .26], [-.49, .30, .10], [-.46, .22, .0]],
    suit: { main: hoodie, boot: mat(0xf4f0ff, .5), sole: mat(0x35c9b0, .5), cuff: dark, hand, legs: mat(0x2b3040, .9), pads: true, over: .012 }, armRest: .7,
    wear({ root, head, put, ball, sweep, surface, hoop, chest, picture, TAU, DOUBLE, ticks }) {
      hoop(.06, .036, dark, 1.0);
      const pocket = put(root, surface((u, t) => { const w = .30 - .09 * t ** 1.5, x = (u - .5) * w, y = .27 + t * .13; return [x, y, chest(x, y) + .016]; }, 20, 10), mat(0x33245a, .9, 0, DOUBLE));
      const print = put(root, surface((u, t) => { const x = (u - .5) * .25, y = .385 + t * .23; return [x, y, chest(x, y) + .010]; }, 16, 16), mat(0xffffff, .8, 0, { transparent: true, side: THREE.DoubleSide, map: picture(256, 256, (c) => { // a webbed footprint
        c.fillStyle = '#b2dc36'; const toes = [[-.95, 128], [-.33, 168], [.33, 168], [.95, 128]]; c.translate(128, 206); c.beginPath(); c.moveTo(-20, 14); toes.forEach(([a, l], i) => { const x = Math.sin(a) * l, y = -Math.cos(a) * l; c.lineTo(x, y); if (i < 3) { const m = (a + toes[i + 1][0]) / 2; c.quadraticCurveTo(Math.sin(m) * 74, -Math.cos(m) * 74, Math.sin(toes[i + 1][0]) * toes[i + 1][1], -Math.cos(toes[i + 1][0]) * toes[i + 1][1]); } }); c.lineTo(20, 14); c.quadraticCurveTo(0, 46, -20, 14); c.fill(); for (const [a, l] of toes) { c.beginPath(); c.arc(Math.sin(a) * l, -Math.cos(a) * l, 15, 0, 7); c.fill(); } }) })); print.castShadow = false;
      put(root, surface((u, t) => { const a = Math.PI * (-.04 - u * .92), th = t * TAU, r = .25 + .06 * Math.cos(th); return [Math.cos(a) * r * 1.05, .70 + .075 * Math.sin(th) - .05 * Math.sin(-a), Math.sin(a) * r]; }, 40, 16), mat(0x3b2a63, .9, 0, DOUBLE)); // the hood, down
      put(root, sweep(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return vec(Math.cos(a) * .215, .728 - .022 * Math.sin(a), Math.sin(a) * .195); }), .034, 80, 12, true), dark);
      const cords = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * .06, .705, chest(.06, .68) + .035); root.add(g); put(g, sweep([vec(0, 0, 0), vec(s * .006, -.045, .012), vec(s * .01, -.10, .012)], .0075, 16, 8), cord); ball(g, .011, cord, s * .01, -.105, .012); return g; });
      const a = new THREE.Color(0x35f0d0), b = new THREE.Color(0xff4fd8);
      ticks.push((p) => {
        const want = Math.max(.25 + .1 * p.breath, .2 + .3 * p.mouth, p.reaction === 'smug' || p.reaction === 'angry' ? .9 * p.mix : 0); puff += (want - puff) * (1 - Math.exp(-p.dt * 9)); const th = head.userData.throat; th.scale.set(.75 + .55 * puff, .5 + .5 * puff, .6 + .55 * puff);
        glow.color.lerpColors(a, b, .5 + .5 * Math.sin(p.t * (p.reaction === 'dance' ? 6 : .9))).multiplyScalar(.6 + .7 * p.mouth); cords.forEach((c, i) => { c.rotation.set(-.05 - p.body.bob, 0, p.body.roll * 1.6 + p.ears[i].x * 7 + .03 * Math.sin(p.t * 1.5 + i)); });
      });
    },
  });
};
