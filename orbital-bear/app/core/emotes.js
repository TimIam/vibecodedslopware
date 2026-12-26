// Chat emotes in 3D: what each reaction does to a critter's face and body beyond the plain mood
// (which animate.js does for everyone), and the things that fly about while it lasts.
//   eyes, iris: size, 1 = as built      lids: extra lid      open, wide: the mouth      stretch: the whole head
//   hands: [upper arm, forearm] for the screen-right side, mirrored for the other
import * as THREE from 'three';
import { mat, put } from './toy.js';

const UP = [[.75, -.35, .75], [-.05, 1, .45]], TAU = Math.PI * 2;
export const EMOTES = {
  pog: { eyes: .16, iris: -.34, open: .08, wide: -.2, raise: .02, stretch: .05, hands: UP },
  laugh: { open: .1, stretch: .02, hands: [[.95, -.75, .35], [-.55, -.1, 1]] },
  cry: { eyes: .05, iris: .2, stretch: -.03, hands: UP },
  nervous: { eyes: .12, iris: -.48, wide: .12, stretch: -.03, hands: [[.45, -.9, .5], [-.75, .35, .8]] },
  dance: {}, love: { eyes: .12, iris: .1, hands: [[.45, -.8, .6], [-.6, .6, .8]] }, sleepy: { stretch: -.02 },
};
// the wild ones overdo the plain moods too
export const WILD = { pog: { eyes: .2, iris: -.34, open: .42, wide: -.32, raise: .05, stretch: .07, hands: UP }, happy: { eyes: .08, wide: .08, stretch: .03 }, angry: { eyes: .06, iris: -.3, tint: 1, odd: .2, wide: .1, stretch: -.05, hands: [[1, -.45, .2], [.15, -1, .6]] }, shocked: { eyes: .34, iris: -.5, open: .2, wide: -.45, raise: .03, stretch: .1 }, sad: { eyes: .06, iris: .3, stretch: -.06, wide: -.12 }, smug: { odd: -.12, wide: .14, stretch: -.02 } };
const KEYS = ['eyes', 'iris', 'open', 'wide', 'stretch', 'tint', 'odd', 'raise'];

export function createEmotes(root, wild) {
  const table = wild ? { ...EMOTES, ...WILD } : EMOTES, w = {}, out = { w, limbs: null }; for (const n in { ...EMOTES, ...WILD }) w[n] = 0;
  const extrude = (s, d = .02) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 4, curveSegments: 20 }).center();
  const water = () => mat(0x8fdcff, .08, 0, { emissive: 0x2f8fd0, emissiveIntensity: .45, transparent: true, opacity: .9 }), wrap = (n) => n - Math.floor(n), rnd = (i) => wrap(Math.sin(i * 127.1) * 43758.5);
  const GEO = {
    drop: () => { const g = new THREE.SphereGeometry(1, 18, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const k = 1 - .62 * p.getY(i); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.7, p.getZ(i) * k); } g.computeVertexNormals(); return g; },
    heart: () => { const s = new THREE.Shape(); s.moveTo(0, -.09); s.bezierCurveTo(-.05, -.05, -.11, 0, -.1, .05); s.bezierCurveTo(-.09, .1, -.02, .1, 0, .05); s.bezierCurveTo(.02, .1, .09, .1, .1, .05); s.bezierCurveTo(.11, 0, .05, -.05, 0, -.09); return extrude(s, .035); },
    star: () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .045 : .1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return extrude(s); },
    zed: () => { const s = new THREE.Shape(); [[-.08, .08], [.08, .08], [.08, .045], [-.02, -.045], [.08, -.045], [.08, -.08], [-.08, -.08], [-.08, -.045], [.02, .045], [-.08, .045]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); return extrude(s); },
    note: () => { const s = new THREE.Shape(); s.moveTo(.02, .12); s.lineTo(.05, .12); s.quadraticCurveTo(.07, .07, .11, .05); s.quadraticCurveTo(.08, .055, .05, .065); s.lineTo(.05, -.06); s.absellipse(.012, -.07, .045, .032, 0, Math.PI * 1.9, false, .3); s.lineTo(.02, .12); return extrude(s); },
    puff: () => new THREE.SphereGeometry(1, 16, 12),
  };
  // each: how many, its shape, its colors, and where number i is at time t: x, y, z, size, turn. y 0 = the middle of his head
  const FLY = [
    ['pog', 9, 'star', [0xffd23f, 0xffd23f, 0xfff3b0], (i, t) => { const q = wrap(t * .55 + i / 9), a = i / 9 * TAU + .3; return [Math.cos(a) * (.62 + .30 * q), .08 + Math.sin(a) * (.42 + .26 * q), -.12, 1.25 * Math.sin(Math.PI * q), t * 2 + i]; }],
    ['love', 8, 'heart', [0xff3d6e, 0xff6f9a], (i, t) => { const q = wrap(t * .38 + rnd(i)), s = i % 2 ? 1 : -1; return [s * (.42 + .38 * rnd(i + 9)) + .05 * Math.sin(t * 3 + i), -.35 + .95 * q, .1 - .3 * rnd(i + 4), (.6 + .7 * rnd(i + 2)) * Math.sin(Math.PI * q) ** .6, .3 * Math.sin(t * 2.4 + i)]; }],
    ['dance', 5, 'note', [0x7ee8ff, 0xffd23f, 0xff7ab8, 0xa8f06a, 0xc79bff], (i, t) => { const q = wrap(t * .4 + i / 5), s = i % 2 ? 1 : -1; return [s * (.68 + .16 * Math.sin(q * 6 + i)), -.2 + .72 * q, -.05, 1.2 * Math.sin(Math.PI * q) ** .6, .35 * Math.sin(t * 5 + i)]; }],
    ['sleepy', 3, 'zed', [0xd9e8ff], (i, t) => { const q = wrap(t * .3 + i / 3); return [.42 + .34 * q + .04 * Math.sin(q * 9), .22 + .36 * q, .12, (.45 + .95 * q) * Math.min(1, (1 - q) * 5, q * 8), .25 * Math.sin(q * 8)]; }],
    ['cry', 14, 'drop', null, (i, t, e) => { const s = i % 2 ? 1 : -1, q = wrap(t * 1.05 + i / 14 + rnd(i) * .1); return [s * (e.x + .06 + .42 * q), e.y + .02 + .42 * q - 1.15 * q * q, e.z + .10 - .1 * q, .046 * (1 - .4 * q) * Math.min(1, q * 9), s * (-.5 - 1.5 * (q < .3 ? 1 : 0) * (.3 - q))]; }],
    ['laugh', 4, 'drop', null, (i, t, e) => { const s = i % 2 ? 1 : -1, q = wrap(t * 1.3 + i / 4); return [s * (e.x + .14 + .3 * q), e.y + .3 * q - .7 * q * q, e.z + .04, .03 * Math.sin(Math.PI * q) ** .5, -s * .7]; }],
    ['nervous', 5, 'drop', null, (i, t, e) => { const q = wrap(t * .35 + rnd(i + 3)), x = [-.40, .44, -.2, .3, -.5][i]; return [x, e.top - .04 - Math.abs(x) * .25 - .38 * q * q, e.front(x * .9, Math.min(e.top * .7, e.top - .12 - .38 * q * q)) + .03, .034 * Math.min(1, q * 6, (1 - q) * 6), 0]; }],
    ...(wild ? [['angry', 8, 'puff', [0xffffff], (i, t) => { const s = i % 2 ? 1 : -1, q = wrap(t * 1.1 + i / 8); return [s * (.52 + .42 * q), .22 + .22 * q + .03 * Math.sin(i * 5), -.02, (.03 + .075 * q) * Math.min(1, (1 - q) * 3), 0]; }]] : []),
  ].map(([name, n, shape, colors, at]) => ({ name, n, shape, colors, at, items: null })), sky = new THREE.Group(); root.add(sky);
  let geos = {};
  out.update = (p, eye) => {
    const f = 1 - Math.exp(-p.dt * 14); for (const n in w) w[n] += ((p.reaction === n ? p.mix : 0) - w[n]) * f;
    for (const k of KEYS) { out[k] = 0; for (const n in table) out[k] += (table[n][k] || 0) * w[n]; }
    const t = p.t, d = w.dance, l = w.laugh, beat = Math.abs(Math.sin(t * 6)); // about 115 beats a minute
    out.bob = .045 * d * beat + .018 * l * Math.sin(t * 26) - .012 * w.sleepy * (1 + Math.sin(t * 1.3));
    out.side = .055 * d * Math.sin(t * 6) + .006 * w.nervous * Math.sin(t * 47); out.sway = .10 * d * Math.sin(t * 6) + .05 * w.love * Math.sin(t * 2.6);
    out.roll = -.16 * d * Math.sin(t * 6 + .5) + .10 * w.love * Math.sin(t * 2.6) + .10 * w.sleepy * Math.sin(t * .65); out.nod = -.12 * l + .05 * l * Math.sin(t * 13) + w.sleepy * (.16 + .13 * Math.sin(t * 1.3)) - .10 * w.pog + .07 * d * beat - .06 * w.cry * Math.sin(t * 9) * .4;
    // who moves the arms: the dance always, and the other emotes only while no camera is
    const pose = table[p.reaction]; out.limbs = p.limbs; const tracked = p.limbs && Object.values(p.limbs).some(Boolean);
    if (p.mix > .4 && p.reaction === 'dance') { const k = Math.sin(t * 6); out.limbs = { LeftArm: [1, -.15 + .45 * k, .35], LeftForeArm: [.35, .9 * k + .3, .5], RightArm: [-1, -.15 - .45 * k, .35], RightForeArm: [-.35, .3 - .9 * k, .5] }; }
    else if (p.mix > .4 && pose?.hands && !tracked) { const [a, b] = pose.hands, j = .08 * (l + w.pog + w.cry) * Math.sin(t * 24); out.limbs = { LeftArm: a, LeftForeArm: [b[0], b[1] + j, b[2]], RightArm: [-a[0], a[1], a[2]], RightForeArm: [-b[0], b[1] - j, b[2]] }; }
    for (const s of FLY) { const on = w[s.name] * (1 - p.afk);
      if (on < .03) { if (s.items) for (const m of s.items) m.visible = false; continue; }
      s.items ??= Array.from({ length: s.n }, (_, i) => { const m = put(sky, geos[s.shape] ??= GEO[s.shape](), s.colors ? (s.shape === 'puff' ? mat(s.colors[0], .9, 0, { transparent: true, opacity: .75 }) : mat(s.colors[i % s.colors.length], .28, 0, { emissive: s.colors[i % s.colors.length], emissiveIntensity: .25 })) : water()); m.castShadow = m.receiveShadow = false; return m; });
      s.items.forEach((m, i) => { const [x, y, z, size, turn] = s.at(i, t, eye), k = size * on; m.visible = k > .002; m.position.set(x, y, z); m.scale.setScalar(Math.max(k, .001)); m.rotation.z = turn; }); }
    return out;
  };
  out.sky = sky; return out;
}
