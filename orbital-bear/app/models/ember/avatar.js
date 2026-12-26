// Ember, a fox who flies the mail: tall ears, white cheeks, flying goggles, a red scarf and a very large tail.
import { createCritter, fuzzy } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

export const create = (canvas) => {
  const orange = 0xe2702a, cream = 0xfff1dc, sock = 0x3a2420, leather = mat(0x6b4128, .55), wool = fuzzy(0xf3e4c6), scarf = mat(0xc9302c, .85), brass = mat(0xd9a441, .28, 1);
  return createCritter(canvas, {
    A: .56, B: .43, C: .44, jowl: .20, furry: true, bumps: [{ y: -.14, rx: .20, ry: .19, h: .25, soft: .95 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .45, 0, -.3); g.addColorStop(0, '#d55f1e'); g.addColorStop(1, '#ee8a3e'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.save(); c.filter = 'blur(5px)'; c.fillStyle = '#fff1dc'; c.beginPath(); c.moveTo(-.8, .02); c.bezierCurveTo(-.45, .0, -.33, -.10, -.20, -.10); c.bezierCurveTo(-.12, -.10, -.10, -.045, 0, -.045); c.bezierCurveTo(.10, -.045, .12, -.10, .20, -.10); c.bezierCurveTo(.33, -.10, .45, .0, .8, .02); c.lineTo(.8, -.8); c.lineTo(-.8, -.8); c.fill(); c.restore();
      for (const s of [-1, 1]) { soft(s * .13, .28, .055, .035, 'rgba(255,241,220,.85)', .5); soft(s * .37, -.10, .085, .06, 'rgba(236,104,84,.42)', .15); }
    },
    eye: { x: .215, y: .10, r: .138, iris: .86, pupil: [38, 58], colors: ['#8fe0a0', '#2f9a68', '#0f4a3a'], lid: 0xd9651f, rim: 0x3a1c14, open: -.92, turn: .2 },
    brow: { color: 0x4a2216, half: .085, thick: .019, gap: .04 },
    mouth: { y: -.215, half: .125, open: .17, lip: 0x47201a, line: .008, bend: .08, cat: .03, lipUp: .045, teeth: [{ u0: .2, u1: .32, len: .05, point: true, peek: .012 }, { u0: .68, u1: .80, len: .05, point: true, peek: .012 }] },
    ears: { at: [.33, .27, -.05, .22], tuck: [.47, .12, -.12, 1.15], shrink: .28, droop: .8, turn: .15, build({ put, surface, picture, TAU, DOUBLE }, g) {
      const tip = picture(64, 256, (c) => { const k = c.createLinearGradient(0, 0, 0, 256); k.addColorStop(0, '#3a2420'); k.addColorStop(.3, '#3a2420'); k.addColorStop(.42, '#e2702a'); k.addColorStop(1, '#e2702a'); c.fillStyle = k; c.fillRect(0, 0, 64, 256); }), cone = (w, l, d, z) => surface((u, t) => { const a = -u * TAU, r = w * (1 - t) ** .75 * (1 + .35 * Math.sin(t * Math.PI)); return [Math.cos(a) * r, t * l, z + Math.sin(a) * r * d - .05 * t * t]; }, 40, 28);
      put(g, cone(.145, .42, .42, 0), fuzzy(0xffffff, { map: tip, ...DOUBLE })); put(g, cone(.092, .30, .3, .043), fuzzy(cream)); } },
    top: { tall: .30, sway: .15, build({ put, surface, THREE, TAU }, g) { // goggles, pushed up
      g.position.set(0, .30, .20); const strap = mat(0x3a2a22, .7), lens = mat(0x79c7d8, .08, .35); for (const s of [-1, 1]) { const o = new THREE.Group(); o.position.set(s * .108, .045, .035); o.rotation.set(-.72, s * .30, 0); g.add(o); put(o, new THREE.TorusGeometry(.082, .02, 14, 48), brass); put(o, new THREE.TorusGeometry(.09, .022, 12, 48), leather, 0, 0, -.022); const l = put(o, new THREE.SphereGeometry(.08, 32, 16, 0, TAU, 0, Math.PI / 2), lens); l.rotation.x = Math.PI / 2; l.scale.y = .28; }
      const n = put(g, new THREE.CylinderGeometry(.013, .013, .05, 14), brass, 0, .055, .055); n.rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) put(g, surface((u, t) => { const a = t * 1.05, x = .19 + .26 * Math.sin(a), y = .03 - .10 * t, z = .0 - .40 * (1 - Math.cos(a)) - .16 * t; return [s * x, y + (u - .5) * .05, z]; }, 3, 20), mat(0x3a2a22, .7, 0, { side: THREE.DoubleSide })); } },
    face({ head, front, put, sweep, THREE }) {
      const nose = put(head, new THREE.SphereGeometry(1, 36, 24), mat(0x241417, .2), 0, -.095, front(0, -.095) + .008); nose.scale.set(.05, .036, .036);
      const fluff = fuzzy(cream); for (const s of [-1, 1]) for (const [y, l, a] of [[-.05, .19, -.02], [-.14, .20, -.38], [-.22, .14, -.75]]) { const t = put(head, sweep([vec(0, 0, 0), vec(s * l * .55, .012, .01), vec(s * l, .035, -.02)], (k) => .098 * (1 - k) ** .75 + .003, 22, 14), fluff, s * (.47 - Math.abs(y + .08) * .35), y, .09); t.rotation.z = s * a; } },
    rise: .62, roomy: 1.7, crown: { y: .42, half: .27 }, hat: { up: { prospector: .035 } },
    suit: { main: leather, boot: mat(0x40281c, .5), sole: mat(0x221a18, .8), cuff: wool, hand: fuzzy(sock), legs: mat(0xb79a6a, .9), over: .01 },
    tail({ put, sweep, picture }, g) { const m = fuzzy(0xffffff, { map: picture(64, 256, (c) => { const k = c.createLinearGradient(0, 256, 0, 0); k.addColorStop(0, '#d9651f'); k.addColorStop(.64, '#ee8a3e'); k.addColorStop(.72, '#fff1dc'); k.addColorStop(1, '#fff1dc'); c.fillStyle = k; c.fillRect(0, 0, 64, 256); }) }); put(g, sweep([vec(0, 0, 0), vec(.18, -.06, -.12), vec(.40, .02, -.16), vec(.53, .24, -.12), vec(.47, .50, -.06)], (t) => .004 + .036 * (1 - t) + .135 * Math.sin(Math.PI * t ** 1.3) ** .85, 72, 28), m); },
    wear({ root, put, sweep, surface, hoop, chest, rod, THREE, TAU, DOUBLE, ticks }) {
      hoop(.06, .045, wool, 1.0); hoop(.985, .05, wool, 1.12); // sheepskin at the hem and the collar
      put(root, sweep([.68, .6, .5, .4, .3, .23].map((y) => vec(0, y, chest(0, y) + .006)), .009, 40, 8), brass); const pull = put(root, new THREE.TorusGeometry(.014, .005, 8, 20), brass, 0, .585, chest(0, .585) + .022);
      for (const s of [-1, 1]) { const f = put(root, new THREE.BoxGeometry(.12, .035, .012), mat(0x54301c, .55), s * .15, .37, chest(.15, .37) + .012); f.rotation.set(-.05, s * .45, s * .12); }
      const wings = new THREE.Group(); wings.position.set(.135, .58, chest(.135, .58) + .014); wings.rotation.set(-.12, .42, 0); root.add(wings); put(wings, new THREE.SphereGeometry(.018, 20, 14), brass); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const w = put(wings, new THREE.SphereGeometry(1, 16, 10), brass, s * (.034 - i * .004), .008 - i * .011, 0); w.scale.set(.03 - i * .005, .006, .005); w.rotation.z = s * .2; }
      const roll = put(root, sweep(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return vec(Math.cos(a) * .225, .735 + .012 * Math.sin(a * 4), Math.sin(a) * .205); }), (t) => .042 + .006 * Math.sin(t * TAU * 8), 100, 12, true), scarf);
      const ends = [[-.10, .30, 0], [-.155, .24, 1]].map(([x, l, j]) => { const e = new THREE.Group(); e.position.set(x, .72, .205); root.add(e); put(e, surface((u, t) => [(u - .5) * .085 - t * .03, -t * l, .03 + .03 * Math.sin(t * 2.6) + .008 * Math.cos((u - .5) * 8)], 10, 20), mat(0xc9302c, .85, 0, DOUBLE)); for (let i = 0; i < 5; i++) rod(e, vec(-.066 + i * .018, -l, .043), vec(-.068 + i * .019, -l - .03, .045), .004, scarf); return [e, j]; });
      ticks.push((p) => ends.forEach(([e, j]) => { e.rotation.set(-.06 - .05 * Math.sin(p.t * 1.6 + j) - .25 * p.mouth, 0, p.body.roll * 1.5 + p.ears[j].x * 6 + .04 * Math.sin(p.t * 1.2 + j * 2)); }));
    },
  });
};
