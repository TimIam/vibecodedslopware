// Tuber, a VTuber who is a tuber: a wide, lumpy masquerade potato (purple skin, gold round the eyes) who was dug up
// this morning. Heavy lids, a crooked grin, shoots growing out of his head, a burlap sack and garden boots.
import * as THREE from 'three';
import { createCritter, dice } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

const B = .47, TURN = 1.4 * .98 / (Math.PI * 2); // the skin is painted by angle round the head: x = angle * TURN

export const create = (canvas) => {
  const sprout = mat(0xb9d977, .5), tip = mat(0x8f4fae, .5), leaf = mat(0x86bd4a, .65, 0, { side: THREE.DoubleSide }), rope = mat(0xe2c48a, .9), boot = mat(0x3f7d4e, .3), hand = mat(0x8d667a, .7), soil = mat(0x4a3020, 1);
  const weave = (c) => { c.fillStyle = '#b98f58'; c.fillRect(0, 0, 256, 256); const r = dice(31); for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { const v = 150 + r() * 70, over = (i + j) % 2; c.fillStyle = `rgba(${v + 34},${v},${v * .62},.75)`; if (over) c.fillRect(i * 8, j * 8 + 1, 8, 6); else c.fillRect(i * 8 + 1, j * 8, 6, 8); } };
  const nubs = [];
  return createCritter(canvas, {
    A: .50, B, C: .42, jowl: .10, gloss: .72, wrap: 1, flare: (y) => Math.sqrt(1 + .60 * Math.min(1, (y / B) ** 2)) * (1 + .030 * Math.sin(y * 12 + .9)), // blunt ends and a bit of a waist
    bumps: [{ y: -.17, rx: .42, ry: .25, h: .055, soft: 1.3 }, { y: .34, rx: .30, ry: .13, h: .045, soft: 1.4 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, B, 0, -B); g.addColorStop(0, '#7d5a72'); g.addColorStop(.55, '#936c80'); g.addColorStop(1, '#805b6c'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      const r = dice(17);
      for (let i = 0; i < 40; i++) soft(r() * 1.4 - .7, r() - .5, .04 + r() * .07, .03 + r() * .05, i % 2 ? 'rgba(92,54,80,.20)' : 'rgba(206,164,140,.24)', .1);
      c.save(); c.filter = 'blur(3px)'; c.fillStyle = '#e6c47c'; // the gold: a patch round each eye, a chin, and a few round the back
      const patch = (x, y, rx, ry, seed) => { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, w = 1 + .08 * Math.sin(a * 3 + seed) + .05 * Math.sin(a * 5 + seed * 2); c.lineTo(x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w); } c.fill(); };
      patch(-.105, .10, .098, .19, 1); patch(.105, .085, .092, .18, 2.4); patch(.03, -.38, .14, .085, 4); patch(-.05, .41, .10, .06, 5); for (const [x, y, a, b] of [[-.36, -.2, .07, .09], [.40, .15, .08, .07], [.55, -.2, .07, .08], [-.58, .12, .08, .10]]) patch(x, y, a, b, x * 9);
      c.restore();
      for (let i = 0; i < 420; i++) { const s = .0018 + r() * .0035; soft(r() * 1.4 - .7, r() - .5, s, s * 1.3, i % 3 ? 'rgba(62,30,60,.45)' : 'rgba(240,214,170,.45)', .5); }
      c.lineCap = 'round'; for (const [x, y, w] of [[-.225, -.03, .026], [.21, -.13, .024], [.245, .20, .022], [-.20, .28, .022], [.02, .32, .024], [-.42, .1, .03], [.5, .05, .03], [-.6, -.15, .03]]) { soft(x, y, w * 1.2, w * .8, 'rgba(56,24,60,.38)', .2); c.strokeStyle = 'rgba(48,20,50,.75)'; c.lineWidth = .006; c.beginPath(); c.arc(x, y - w * .5, w, .5, Math.PI - .5); c.stroke(); } // the other kind of eyes
      for (const [x, y, a] of [[-.16, -.31, .05], [.19, -.34, .06], [.28, .02, .03], [-.29, .19, .035]]) soft(x, y, a, a * .55, 'rgba(66,42,26,.55)', .3); // mud
    },
    eye: { x: .205, y: .095, r: .135, turn: .20, stray: .07, iris: .66, pupil: [52, 52], colors: ['#8fe0c0', '#2f9c86', '#0f4a4c'], white: 0xfffaf0, lid: 0xd0a862, rim: 0x5a2f56, open: -.74, low: .80, tilt: .05,
      pair: [{ r: .142, x: .21, y: .10 }, { r: .128, x: .20, y: .085 }] },
    brow: { half: .085, thick: .018, gap: .035, color: 0x4a2350 },
    mouth: { y: -.205, half: .225, open: .22, lip: 0x4c2150, line: .008, bend: .095, skew: .045, inside: 0x35101f, tongue: 0xe07a86, lipUp: .075, teeth: [{ u0: .20, u1: .39, len: .052 }, { u0: .52, u1: .69, len: .046 }] },
    face({ head, front, put, ball, sweep }) { // short shoots, out of the dimples
      for (const [x, y, l, a] of [[-.455, .13, .075, -.9], [.43, .25, .080, .7], [.46, -.14, .055, 1.2]]) { const g = new THREE.Group(); g.position.set(x, y, front(x, y) - .012); g.rotation.set(.75, 0, -a); head.add(g); put(g, sweep([vec(0, 0, 0), vec(.006, l * .55, 0), vec(-.006, l, .008)], (t) => .017 - .006 * t, 14, 10), sprout); ball(g, .0155, tip, -.006, l, .008); nubs.push([g, -a]); }
    },
    top: { tall: .19, sway: 1, build({ put, sweep, ball, surface }, g) { // stubby shoots
      for (const [x, z, l, bx, bz] of [[-.02, .03, .135, -.03, .02], [-.13, .02, .085, -.045, .02], [.10, .0, .105, .05, .01], [.04, -.08, .07, .02, -.04], [.20, .03, .055, .035, .02]]) {
        const e = vec(x + bx, l, z + bz); put(g, sweep([vec(x, -.07, z), vec(x + bx * .1, l * .5, z + bz * .2), e], (t) => .027 - .010 * t, 18, 12), sprout); ball(g, .0195, tip, e.x, e.y, e.z).scale.y = 1.25;
        if (l > .12) for (const s of [-1, 1]) { const o = put(g, surface((u, t) => { const w = .030 * Math.sin(Math.PI * t ** .8) * (u * 2 - 1); return [s * t * .072, .035 * Math.sin(t * 2.2) + Math.abs(u * 2 - 1) * .010, w]; }, 8, 14), leaf, e.x, e.y - .012, e.z); o.rotation.y = s > 0 ? .4 : -.3; } // one of them has got as far as leaves
      } } },
    spread: 1.1, rise: .42, roomy: 1.65, hat: { lift: .40, s: [1.02, .88, .86], dome: .17 }, crown: { y: .43, half: .30 }, armRest: 1.0,
    suit: { main: mat(0xffffff, .95), boot, sole: mat(0xe9d9a8, .6), cuff: boot, hand, sleeve: hand, wrist: rope, legs: hand },
    wear({ root, put, ball, sweep, surface, suit, chest, hoop, picture, Y0, Y1, TAU, DOUBLE }) {
      // the sack: a skirt over the suit, frayed at the hem and rolled at the neck
      const cloth = mat(0xffffff, .98, 0, { ...DOUBLE, map: picture(256, 256, weave, { repeat: [6, 3] }) });
      put(root, surface((u, t) => { const a = -u * TAU + Math.PI / 2, y = Y0 + .015 + t * (Y1 - Y0 - .02), fold = .010 * Math.sin(a * 9) * (1 - t) ** 1.5, r = suit(Math.max(.06, (y - Y0) / (Y1 - Y0))) * 1.01 + .008 + .03 * (1 - t) ** 3 + fold; return [Math.cos(a) * r * 1.06, y + (t < .01 ? .010 * Math.sin(a * 23) : 0), Math.sin(a) * r * .88]; }, 144, 40), cloth);
      const roll = hoop(.95, .036, cloth, 1.0); roll.scale.y = .9;
      for (const s of [-1, 1]) put(root, new THREE.TorusGeometry(.078, .021, 10, 32), cloth, s * .232, .60, 0).rotation.set(Math.PI / 2, s * .65, 0);
      const belt = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU, r = suit(.36) * 1.04 + .026; return vec(Math.cos(a) * r * 1.06, Y0 + .36 * (Y1 - Y0), Math.sin(a) * r * .88); });
      put(root, sweep(belt, (t) => .0145 + .0035 * Math.sin(t * TAU * 60), 240, 10, true), rope); const kz = chest(.06, .37) + .05; ball(root, .027, rope, .06, .375, kz); for (const s of [-1, 1]) put(root, sweep([vec(.06, .37, kz), vec(.06 + s * .025, .32, kz + .014), vec(.06 + s * .032, .265, kz + .016)], .010, 14, 8), rope);
      const stamp = put(root, surface((u, t) => { const x = (u - .5) * .27, y = .43 + t * .20; return [x, y, chest(x, y) + .030]; }, 18, 18), mat(0xffffff, .95, 0, { transparent: true, side: THREE.DoubleSide, map: picture(512, 380, (c) => { // stencilled on
        c.fillStyle = '#5b2f63'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 118px system-ui, "Segoe UI", sans-serif'; c.fillText('TUBER', 256, 120); c.font = '800 52px system-ui, "Segoe UI", sans-serif'; c.fillText('DUG TODAY', 256, 218); c.fillRect(70, 266, 372, 12); c.font = '700 44px system-ui, "Segoe UI", sans-serif'; c.fillText('NET WT: SOME', 256, 318); c.globalCompositeOperation = 'destination-out'; const r = dice(3); for (let i = 0; i < 900; i++) { c.globalAlpha = .55; c.fillRect(r() * 512, r() * 380, 1 + r() * 4, 1 + r() * 4); } }) })); stamp.castShadow = false;
      const p = put(root, surface((u, t) => { const x = -.215 + u * .10, y = .27 + t * .085; return [x, y, chest(x, y) + .036]; }, 8, 8), mat(0x6d8f5a, .95, 0, DOUBLE)); p.castShadow = false; // a patch
      for (const [x, y, z, r] of [[-.19, .02, .20, .022], [.12, .035, .215, .017], [.22, .0, .17, .02]]) ball(root, r, soil, x, y, z).scale.z = .5;
    },
  });
};
