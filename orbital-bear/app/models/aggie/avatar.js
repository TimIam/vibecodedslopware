// Aggie, a fly agaric in dungarees: huge round eyes set in a red cap, a wide mouth that opens under its rim,
// gills for a chin, a ragged skirt for a collar, and a fly who thinks the cap is his.
import * as THREE from 'three';
import { createCritter, dice, fuzzy } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SPAN = 1.4, RIM = -.125; // where the cap ends and the gills begin

export const create = (canvas) => {
  const cream = mat(0xf6e8cb, .75), wartMat = mat(0xfff4dc, .8), moss = fuzzy(0x5f7d3a), brass = mat(0xd9a441, .28, 1), red = mat(0xcf2a22, .35);
  return createCritter(canvas, {
    A: .74, B: .50, C: .62, jowl: .10, gloss: .28, wrap: RIM - .025, flare: (y) => .80 + .20 * smooth(RIM - .05, RIM, y),
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, .5, 0, RIM); g.addColorStop(0, '#d8291f'); g.addColorStop(.6, '#cf231c'); g.addColorStop(1, '#e2482a'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.fillStyle = '#f8ebcf'; c.fillRect(-1, -1, 2, 1 + RIM - .022);
      for (let i = -48; i <= 48; i++) { c.strokeStyle = `rgba(176,128,78,${i % 2 ? .42 : .25})`; c.lineWidth = .0045; c.beginPath(); c.moveTo(i * SPAN / 96, RIM - .03); c.lineTo(i * SPAN / 96, -.52); c.stroke(); } // gills
      const s = c.createLinearGradient(0, RIM - .02, 0, RIM - .12); s.addColorStop(0, 'rgba(140,72,40,.55)'); s.addColorStop(1, 'rgba(140,72,40,0)'); c.fillStyle = s; c.fillRect(-1, RIM - .12, 2, .10);
      for (const k of [-1, 1]) soft(k * .185, -.235, .040, .055, 'rgba(255,120,100,.55)', .15);
    },
    eye: { x: .205, y: .125, r: .205, turn: .14, iris: .80, pupil: [54, 58], colors: ['#7fb04a', '#4d7f2c', '#1f3d14'], lid: 0xc4211b, rim: 0x6d0f10, tilt: -.16, open: -1.12, low: .95 },
    brow: { color: 0xfff4dc, half: .085, thick: .024, gap: .030 },
    mouth: { y: -.225, half: .235, open: .215, lip: 0x8a3a30, line: .007, bend: .075, inside: 0x4a1220, tongue: 0xf08a92, lipUp: .05, teeth: [{ u0: .40, u1: .495, len: .042 }, { u0: .505, u1: .60, len: .042 }] },
    face({ head, put, THREE: T }) {
      // the warts: scraps of the veil she grew out of, thick in the middle and smaller toward the rim
      // each is at an angle round the cap (0 is the front) and a height
      const r = dice(11), out = vec(0, 0, 1), n = new T.Vector3(), W = (y) => .74 * (1 - .10 * y / .5) * Math.sqrt(1 - (y / .5) ** 2), spot = (a, y) => { const k = W(y) / .74; return vec(Math.sin(a) * W(y), y, Math.cos(a) * .62 * k); };
      const wart = (a, y, s) => { const P = spot(a, y), e = .01; n.crossVectors(spot(a + e, y).sub(P), spot(a, y + e).sub(P)).normalize();
        const g = new T.SphereGeometry(1, 40, 28), q = g.attributes.position, b = r() * 6, d = r() * 6; for (let i = 0; i < q.count; i++) { const X = q.getX(i), Y = q.getY(i), h = Math.atan2(Y, X), k = 1 + Math.hypot(X, Y) * (.12 * Math.sin(3 * h + b) + .06 * Math.sin(5 * h + d)); q.setXY(i, X * k, Y * k); } g.computeVertexNormals();
        const o = put(head, g, wartMat, P.x, P.y, P.z); o.quaternion.setFromUnitVectors(out, n); o.scale.set(s, s, s * .45); };
      for (const [a, y, s] of [[0, .455, .070], [0, .30, .036], [-.62, .425, .050], [.70, .43, .044], [0, .015, .028], [-1.0, .30, .055], [1.05, .29, .060], [-1.05, .09, .042], [1.08, .07, .036], [-.75, -.075, .026], [.62, -.08, .030], [-1.42, .16, .050], [1.45, .17, .046], [-1.35, -.04, .034], [1.38, -.045, .036],
        [-1.75, .33, .056], [1.8, .31, .054], [-1.9, .06, .050], [1.95, .05, .052], [-2.3, .22, .058], [2.35, .20, .062], [-2.2, -.06, .034], [2.5, -.05, .036], [-2.8, .06, .054], [2.9, .08, .046], [-2.75, .36, .055], [2.7, .37, .058], [3.14, .26, .05], [-3.0, -.07, .03]]) wart(a, y, s);
    },
    spread: 1.15, rise: .62, roomy: 1.75, crown: { y: .47, half: .30 }, hat: { y: .34, z: -.02, s: [.98, .84, .86], lift: .32 }, strap: [[-.69, -.01, 0], [-.60, .03], [-.45, .08], [-.205, .15, .71], [.02, .30], [.20, .385], [.36, .37], [.48, .31]].map(([x, y, z]) => [x, y, z ?? .62 * Math.sqrt(Math.max(0, 1 - (x / (.74 * (1 - .2 * y))) ** 2 - (y / .5) ** 2)) + .022]), armRest: .7,
    suit: { main: cream, boot: red, sole: wartMat, cuff: moss, hand: cream, legs: moss, over: .014 },
    wear({ root, head, front, put, ball, sweep, surface, suit, chest, picture, Y0, Y1, TAU, DOUBLE, ticks }) {
      // the skirt: a ragged ring every fly agaric wears
      const skirt = put(root, surface((u, t) => { const a = u * TAU, rag = 1 + .10 * Math.sin(a * 7) * t + .05 * Math.sin(a * 13 + 1) * t, r = .15 + .17 * t ** .8 * rag; return [Math.cos(a) * r * 1.08, .765 - .115 * t ** 1.6 * rag + .012 * Math.sin(a * 11) * t, Math.sin(a) * r]; }, 140, 16), mat(0xfff1d3, .85, 0, DOUBLE));
      const at = (a, y, o) => { const r = suit((y - Y0) / (Y1 - Y0)) + o; return [Math.cos(a) * r * 1.06, y, Math.sin(a) * r * .88]; };
      const cloth = fuzzy(0x5f7d3a, DOUBLE), thread = mat(0xe2c06a, .8);
      put(root, surface((u, t) => at(-u * TAU, Y0 + .005 + t * .235, .012), 96, 24), cloth);
      const bib = (u, t) => { const x = (u - .5) * (.27 - .05 * t), y = .395 + t * .17; return [x, y, chest(x, y) + .010]; }; put(root, surface(bib, 24, 16), cloth);
      put(root, sweep(Array.from({ length: 48 }, (_, i) => vec(...at(i / 48 * TAU, .412, .013))), .009, 96, 8, true), moss);
      put(root, sweep([bib(.03, 0), bib(.03, .5), bib(.03, .97), bib(.5, .97), bib(.97, .97), bib(.97, .5), bib(.97, 0)].map(([x, y, z]) => vec(x, y, z + .004)), .0045, 90, 6), thread);
      for (const s of [-1, 1]) { put(root, sweep([vec(s * .10, .55, chest(.10, .55) + .018), vec(s * .125, .64, chest(.125, .64) + .02), vec(s * .15, .735, .05), vec(s * .13, .70, -.17), vec(s * .08, .42, -.27)], .017, 40, 8), moss); const b = put(root, new THREE.CylinderGeometry(.021, .021, .012, 28), brass, s * .10, .545, chest(.10, .545) + .034); b.rotation.x = Math.PI / 2 - .1; }
      const patch = put(root, surface((u, t) => { const x = (u - .5) * .125, y = .435 + t * .075; return [x, y, chest(x, y) + .017]; }, 12, 10), mat(0xffffff, .9, 0, { side: THREE.DoubleSide, map: picture(256, 160, (c) => { c.fillStyle = '#4d682e'; c.fillRect(0, 0, 256, 160); c.strokeStyle = '#e2c06a'; c.lineWidth = 5; c.setLineDash([14, 9]); c.strokeRect(10, 10, 236, 140); c.setLineDash([]); c.fillStyle = '#f8ebcf'; c.fillRect(112, 78, 32, 52); c.fillStyle = '#d8291f'; c.beginPath(); c.arc(128, 84, 48, Math.PI, 0); c.fill(); c.fillStyle = '#fff4dc'; for (const [x, y, r] of [[128, 54, 9], [102, 70, 7], [153, 70, 7]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }) })); patch.castShadow = false;
      for (const s of [-1, 1]) for (const [x, y, z, r] of [[-.045, .085, .185, .022], [.05, .075, .185, .018], [.005, .115, .125, .020], [.095, .06, .10, .018], [-.10, .06, .08, .018]]) { const o = ball(root, r, wartMat, s * .16 + x, y, z); o.scale.z = .7; }
      // the fly: sits on the cap, and goes for a lap when she talks loudly, reacts, or he feels like it
      const fly = new THREE.Group(), black = mat(0x23262e, .4), wing = new THREE.MeshPhysicalMaterial({ color: 0xdcefff, roughness: .15, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false }); fly.scale.setScalar(1.25); head.add(fly);
      ball(fly, .024, black, 0, 0, 0).scale.set(1, .9, 1.35); ball(fly, .017, black, 0, .004, .036); for (const s of [-1, 1]) ball(fly, .0115, mat(0xb3202a, .2), s * .011, .010, .045);
      const wings = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * .008, .018, .004); fly.add(g); const w = put(g, new THREE.SphereGeometry(1, 16, 10), wing, s * .024, 0, -.022); w.scale.set(.018, .003, .036); w.rotation.y = -s * .6; w.castShadow = false; return { g, s }; });
      const HOME = vec(.44, .285, front(.44, .285) + .022); let lap = 0, next = 4, seat = 0;
      ticks.push((p) => {
        skirt.rotation.set(p.body.bob * .4, 0, p.ears[0].x * 1.6 + p.body.roll * .4);
        next -= p.dt; if (lap <= 0 && (next < 0 || (p.mix > .5 && !p.afk && p.reaction !== 'sleepy' && next < 6))) { lap = 1; next = 9 + 5 * Math.abs(Math.sin(p.t)); }
        if (lap > 0) lap = Math.max(0, lap - p.dt / 3.2);
        const up = Math.max(p.helmet, p.afk) > .05 ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, lap))) ** .5; seat += (up - seat) * (1 - Math.exp(-p.dt * 12)); const dressed = p.hat || p.santa, out = dressed ? 1 : seat; fly.visible = !dressed || seat > .05; fly.scale.setScalar(dressed ? .05 + 1.2 * seat : 1.25); // under a hat he keeps clear of the brim
        const a = (1 - lap) * TAU * 2 + .78, X = Math.cos(a) * .80, Z = Math.sin(a) * .80, Y = (dressed ? .17 : .25) + .04 * Math.sin(p.t * 9) + (dressed ? 0 : Z * Math.sin(p.pitch * .8)); fly.position.set(HOME.x + (X - HOME.x) * out, HOME.y + (Y - HOME.y) * out, HOME.z + (Z - HOME.z) * out);
        fly.rotation.set(-.35 * (1 - seat), seat > .05 ? -a : .5 + .3 * Math.sin(Math.floor(p.t * .7) * 2.3), -.75 * (1 - seat));
        for (const { g, s } of wings) g.rotation.z = seat > .05 ? s * 1.0 * Math.sin(p.t * 90) : s * .12;
      });
    },
  });
};
