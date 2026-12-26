// Chum, a shark on holiday: far too many teeth, a loud shirt, and nothing but good intentions.
import { createCritter, dice } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

export const create = (canvas) => {
  const blue = mat(0x5b87a6, .4), deep = mat(0x44697f, .45), saw = [];
  for (let i = 0; i < 9; i++) saw.push({ u0: .06 + i * .098, u1: .06 + (i + 1) * .098, len: .058, point: true, peek: i === 1 || i === 7 ? .036 : 0 }); for (let i = 0; i < 7; i++) saw.push({ u0: .18 + i * .0915, u1: .18 + (i + 1) * .0915, len: .042, point: true, low: true });
  const shirt = (c, w, h) => { c.fillStyle = '#e8513f'; c.fillRect(0, 0, w, h); const r = dice(23), leaf = (x, y, a, l, col) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .5, -l * .28, l, 0); c.quadraticCurveTo(l * .5, l * .28, 0, 0); c.fill(); c.restore(); };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const x = (i + (j % 2) * .5 + .2 * r()) * w / 8, y = (j + .5) * h / 4 + (r() - .5) * 16, s = w / 1024; for (const dx of [0, -w]) { for (let k = 0; k < 5; k++) leaf(x + dx, y, k * .55 + i, 62 * s, k % 2 ? '#1f7a6d' : '#2f9c86'); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + i; c.fillStyle = (i + j) % 2 ? '#fff0d0' : '#ffc84a'; c.beginPath(); c.ellipse(x + dx + Math.cos(a) * 17 * s, y + Math.sin(a) * 17 * s, 17 * s, 11 * s, a, 0, 7); c.fill(); } c.fillStyle = '#d8402f'; c.beginPath(); c.arc(x + dx, y, 7 * s, 0, 7); c.fill(); } } };
  return createCritter(canvas, {
    A: .53, B: .47, C: .46, jowl: .10, gloss: .36, bumps: [{ y: .02, rx: .42, ry: .26, h: .13, soft: 1.3 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .5, 0, -.2); g.addColorStop(0, '#4b7896'); g.addColorStop(1, '#6b9ab8'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.save(); c.filter = 'blur(4px)'; c.fillStyle = '#f3f3ea'; c.beginPath(); c.moveTo(-.8, -.26); c.bezierCurveTo(-.45, -.20, -.38, -.055, 0, -.05); c.bezierCurveTo(.38, -.055, .45, -.20, .8, -.26); c.lineTo(.8, -.8); c.lineTo(-.8, -.8); c.fill(); c.restore();
      const r = dice(9); for (let i = 0; i < 16; i++) soft((r() - .5) * .5, .2 + r() * .22, .008 + r() * .012, .008 + r() * .010, 'rgba(56,92,116,.6)', .6);
    },
    eye: { x: .265, y: .135, r: .13, turn: .3, iris: .9, pupil: [54, 58], colors: ['#7ee0e8', '#2a9fc0', '#0d4a6a'], lid: 0x557f9d, rim: 0x23404f, open: -.95 },
    brow: { color: 0x2f5166, half: .085, thick: .02, gap: .04 },
    mouth: { y: -.175, half: .25, open: .21, lip: 0x8a4a55, line: .007, bend: .10, inside: 0x4a1220, lipUp: .075, teeth: saw },
    face({ head, front, ball, put, sweep }) {
      for (const s of [-1, 1]) { ball(head, .013, mat(0x23404f, .6), s * .055, .03, front(.055, .03)); for (let i = 0; i < 3; i++) { const y0 = .02, x = s * (.455 + i * .022), z = .27 - i * .075, k = (y) => { const w = .53 * (1 - .10 * y / .47), q = 1 - (y / .47) ** 2 - (z / .46) ** 2; return s * (w * Math.sqrt(Math.max(0, q)) + .002); }; const o = put(head, sweep([-.13, -.06, .02, .08].map((y) => vec(k(y + y0), y + y0, z - .02 * Math.cos(y * 14))), (t) => .003 + .008 * Math.sin(Math.PI * t), 20, 8), mat(0x2f5166, .6)); o.castShadow = false; } } },
    top: { tall: .28, sway: .5, build({ put, surface, THREE }, g) { // the fin everyone runs from
      g.position.set(0, .40, -.06); g = g.add(new THREE.Group()).children[0]; g.rotation.y = -.62; put(g, surface((u, t) => { const a = -u * Math.PI * 2, l = .20 * (1 - t) ** .8, back = -.16 * t * t; return [Math.sin(a) * .062 * (1 - t) ** .7, t * .34, back + Math.cos(a) * l]; }, 36, 28), deep); } },
    rise: .55, roomy: 1.5, crown: { half: .27 },
    suit: { main: mat(0xf3f3ea, .45), boot: blue, sole: deep, cuff: mat(0xe9d3a2, .85), hand: blue, sleeve: mat(0xe8513f, .8), fore: blue, short: true, legs: mat(0xe9d3a2, .85), over: .02 },
    tail({ put, sweep, surface }, g) { put(g, sweep([vec(0, 0, 0), vec(.14, -.04, -.14), vec(.33, .03, -.17), vec(.46, .15, -.15)], (t) => .11 * (1 - t) ** .8 + .025, 36, 18), blue); for (const [dx, dy, l] of [[.10, .24, 1], [.17, -.10, .8]]) { const f = put(g, surface((u, t) => { const a = -u * Math.PI * 2, w = .065 * (1 - t) ** .7 * l; return [.45 + dx * t + Math.cos(a) * w, .14 + dy * t + Math.sin(a) * w * .5, -.15 + Math.sin(a) * .02 * (1 - t)]; }, 24, 18), deep); } },
    wear({ root, put, surface, sweep, hoop, chest, suit, Y0, Y1, picture, THREE, ticks }) {
      const map = picture(1024, 512, shirt), cloth = mat(0xffffff, .8, 0, { map, side: THREE.DoubleSide }), gap = (t) => .20 - .10 * t + .04 * (1 - t) ** 3; // worn open
      const at = (u, t) => { const g = gap(t), a = Math.PI / 2 + g + u * (Math.PI * 2 - 2 * g), y = .27 + t * .455, r = suit((y - Y0) / (Y1 - Y0)) * 1.05 + .012 + .035 * (1 - t) ** 2; return [Math.cos(a) * r * 1.06, y, Math.sin(a) * r * .9]; };
      put(root, surface((u, t) => at(1 - u, t), 90, 24), cloth); const plain = mat(0xc93d2e, .8, 0, { side: THREE.DoubleSide });
      for (const s of [0, 1]) { put(root, sweep([0, .3, .6, 1].map((t) => vec(...at(s, t))), .009, 24, 8), plain); const k = s ? 1 : -1; put(root, surface((u, t) => { const a = Math.PI / 2 - k * (.10 + u * 1.25), r = .205 + .05 * t; return [Math.cos(a) * r * 1.08, .752 - t * .075 * (1 - .4 * u), Math.sin(a) * r * .95 + .012]; }, 16, 6), plain); }
      put(root, surface((u, t) => { const a = -u * Math.PI * 2, y = .155 + t * .135, r = suit(Math.max(.06, (y - Y0) / (Y1 - Y0))) * 1.03; return [Math.cos(a) * r * 1.06, y, Math.sin(a) * r * .88]; }, 64, 8), mat(0xe9d3a2, .85)); hoop(.21, .012, mat(0xfff6e0, .7), 1.05); // shorts
      const tooth = put(root, new THREE.ConeGeometry(.017, .045, 16), mat(0xfffaf0, .3), 0, .575, chest(0, .575) + .018); tooth.rotation.x = Math.PI; put(root, sweep([vec(-.13, .725, .15), vec(-.08, .64, chest(-.08, .64) + .008), vec(0, .60, chest(0, .60) + .012), vec(.08, .64, chest(.08, .64) + .008), vec(.13, .725, .15)], .005, 40, 6), mat(0x4a2a17, .8)); // his own, he says
    },
  });
};
