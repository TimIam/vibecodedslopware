// Biscuit, a toy bear cub in a spacesuit of his own: honey fur, round ears, a big nose and two little teeth.
import { createCritter, fuzzy } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

export const create = (canvas) => {
  const fur = 0xb8743a, white = mat(0xf1ece0, .8), orange = mat(0xf07a2c, .65), navy = mat(0x2b3a55, .7), steel = mat(0xc3ccd2, .3, 1);
  return createCritter(canvas, {
    A: .57, B: .47, C: .46, jowl: .14, furry: true, bumps: [{ y: -.15, rx: .29, ry: .215, h: .17, soft: .62 }],
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .5, 0, -.5); g.addColorStop(0, '#a9642e'); g.addColorStop(.5, '#bd7a3f'); g.addColorStop(1, '#c98a4d'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      soft(0, -.15, .30, .225, 'rgba(247,222,180,1)', .9); soft(0, .33, .12, .17, 'rgba(214,150,88,.7)', .2);
      for (const s of [-1, 1]) soft(s * .37, -.09, .11, .085, 'rgba(232,96,72,.5)', .15);
    },
    hat: { up: { prospector: .035 } },
    eye: { x: .205, y: .115, r: .145, iris: .92, pupil: [56, 60], colors: ['#a8622a', '#6e3816', '#341708'], lid: 0xb06c34, rim: 0x4a2512, open: -1.0 },
    brow: { color: 0x5a2d14, half: .085, thick: .024, gap: .045 },
    mouth: { y: -.215, half: .14, open: .2, lip: 0x4a2414, line: .009, bend: .075, cat: .028, lipUp: .05, teeth: [{ u0: .385, u1: .495, len: .05 }, { u0: .505, u1: .615, len: .05 }] },
    ears: { at: [.40, .34, -.05, .35], tuck: [.52, .13, -.10, 1.1], shrink: .15, spring: .7, build({ put, THREE }, g) {
      const o = put(g, new THREE.SphereGeometry(.175, 40, 28), fuzzy(fur), 0, .09, 0); o.scale.set(1, 1, .5); const i = put(g, new THREE.SphereGeometry(.115, 36, 24), fuzzy(0xf0c493), 0, .085, .052); i.scale.set(1, 1, .42); } },
    top: { tall: .1, build({ put, sweep }, g) { for (const [x, l, r] of [[-.05, .09, .55], [0, .13, .05], [.05, .09, -.5]]) { const t = put(g, sweep([vec(0, -.02, 0), vec(0, l * .6, .02), vec(-r * .06, l, .06)], (k) => .034 * (1 - k) ** .7 + .002, 20, 10), fuzzy(0x99561f), x, 0, .02); t.rotation.z = r; } } },
    face({ head, front, put, ball, THREE }) { const nose = put(head, new THREE.SphereGeometry(1, 40, 28), mat(0x2c1712, .22), 0, -.07, front(0, -.07) + .012); nose.scale.set(.085, .058, .05); const g = ball(head, .02, mat(0xffffff, .3), -.025, -.043, nose.position.z + .038); g.scale.set(1.3, .6, .4); g.castShadow = false; },
    rise: .3, crown: { half: .30 },
    suit: { main: white, quilt: .03, boot: orange, sole: navy, cuff: orange, hand: fuzzy(fur) },
    wear({ root, put, rod, ball, hoop, chest, picture, mat, THREE, TAU, ticks }) {
      hoop(.99, .034, steel); hoop(.30, .026, orange);
      const box = put(root, new THREE.BoxGeometry(.2, .125, .05, 1, 1, 1), navy, 0, .475, chest(0, .475) + .008); box.rotation.x = -.05; // a control box with nothing important on it
      const z = box.position.z + .028, lamps = [0xff5a3c, 0xffc93c, 0x5ad07a].map((c, i) => { const m = new THREE.MeshBasicMaterial({ color: c }); ball(root, .015, m, -.062 + i * .04, .505, z).scale.z = .6; return [m, new THREE.Color(c)]; });
      const dial = put(root, new THREE.CylinderGeometry(.024, .026, .02, 28), steel, .064, .495, z); dial.rotation.x = Math.PI / 2; for (const y of [.452, .435]) put(root, new THREE.BoxGeometry(.13, .008, .008), mat(0x9fb4d6, .5), -.01, y, z - .001);
      const patch = put(root, new THREE.CircleGeometry(.05, 40), new THREE.MeshStandardMaterial({ roughness: .8, map: picture(256, 256, (c) => { c.fillStyle = '#f07a2c'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#22304a'; c.beginPath(); c.arc(128, 128, 104, 0, TAU); c.fill(); c.fillStyle = '#f7deb4'; c.beginPath(); c.arc(128, 132, 50, 0, TAU); c.fill(); for (const [x, y] of [[70, 70], [190, 92], [84, 200]]) { c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); } c.strokeStyle = '#f07a2c'; c.lineWidth = 11; c.beginPath(); c.ellipse(128, 132, 92, 26, -.35, 0, TAU); c.stroke(); }) }), .15, .61, chest(.15, .61) + .012); patch.rotation.set(-.16, .5, 0);
      ticks.push((p) => lamps.forEach(([m, c], i) => m.color.copy(c).multiplyScalar(Math.sin(p.t * 2.2 - i * 2.1) > .2 || p.mouth > .25 + i * .22 ? 1 : .35))); // the lights follow his voice
    },
  });
};
