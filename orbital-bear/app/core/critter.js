// Fizz's cousins: everything that makes him lively (eyes with real lids, a mouth that can take any shape,
// ears on springs, arms that follow you, the whole wardrobe), for a head and a suit described in a `spec`.
// models/biscuit, ember, puddle, chum, boggs, aggie, dill and tuber are only specs. Units are the same as Fizz's: a head is about 1.2 wide.
import * as THREE from 'three';
import { clamp } from './state.js';
import { studioLight } from './light.js';
import { vec, mat, put, ball, rod, surface, sweep, picture, armDriver, createHelmet } from './toy.js';
import { createGear } from './gear.js';
import { createEmotes } from './emotes.js';
import { between, mixCrown, perch } from './santa.js';

const TAU = Math.PI * 2, NECK = 1.12, SPAN = 1.4, DOUBLE = { side: THREE.DoubleSide };
const mix = (a, b, k) => a + (b - a) * k;
export const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
// short fur or felt: soft light at the edges and a fine nap, instead of bare plastic
let nap = null;
export function fuzzy(color, more = {}) {
  nap ??= picture(512, 512, (c) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 512); const r = dice(5); c.lineCap = 'round'; for (let i = 0; i < 15000; i++) { const g = 70 + r() * 130 | 0, x = r() * 512, y = r() * 512, l = 5 + r() * 9; c.strokeStyle = `rgba(${g},${g},${g},.5)`; c.lineWidth = 1 + r() * 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - .5) * 5, y + l); c.stroke(); } }, { repeat: [2, 2] });
  return new THREE.MeshPhysicalMaterial({ color, roughness: .85, sheen: .55, sheenRoughness: .5, sheenColor: new THREE.Color(0xffe9d0), bumpMap: nap, bumpScale: 1.1, ...more });
}

export async function createCritter(canvas, spec) {
  nap = null; // textures belong to one renderer's life
  const { A, B, C, jowl = .16, bumps = [], eye: E, mouth: M } = spec, HEAD_Y = NECK + (spec.raise ?? 0); // raise: a longer neck
  // the front of the head: an egg, plus a muzzle or snout pushed out of it. flare(y): wider or narrower at a height, all the way round
  const flare = spec.flare ?? (() => 1), wide = (y) => A * (1 - jowl * y / B) * flare(y), front = (x, y) => {
    const e = Math.sqrt(Math.max(0, 1 - (x / wide(y)) ** 2 - (y / B) ** 2)); let z = C * e * flare(y);
    for (const b of bumps) z += b.h * Math.max(0, 1 - (x / b.rx) ** 2 - ((y - b.y) / b.ry) ** 2) ** (b.soft ?? .8) * Math.min(1, e * 1.7); return z; };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 50), lights = studioLight(renderer, scene, { reach: 2 });
  const root = new THREE.Group(), head = new THREE.Group(); scene.add(root); root.add(head);

  // skin is painted straight on in head units: x right, y up (below spec.wrap, x goes round the head instead: .2 is a fifth of a turn / 1.4)
  const paint = picture(1024, 1024, (c) => { c.translate(512, 512); c.scale(1024 / SPAN, -1024 / SPAN); spec.paint(c, { soft(x, y, rx, ry, color, edge = .6) { c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, color); g.addColorStop(edge, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); } }); });
  const skin = spec.furry ? fuzzy(0xffffff, { map: paint }) : mat(0xffffff, spec.gloss ?? .5, 0, { map: paint });
  const skull = new THREE.SphereGeometry(1, 144, 108), P = skull.attributes.position, UV = skull.attributes.uv;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) * B, x = P.getX(i) * wide(y), z = P.getZ(i); P.setXYZ(i, x, y, z > 0 ? front(x, y) : z * C * flare(y)); UV.setXY(i, .5 + (y < spec.wrap ? Math.atan2(P.getX(i) / wide(y), P.getZ(i) / C) / TAU * .98 : x / SPAN), .5 + y / SPAN); }
  skull.computeVertexNormals(); // the sphere's own seam is at the side: share the normals there
  { const n = skull.attributes.normal, w = 145; for (let j = 0; j < 109; j++) { const a = j * w, b = a + w - 1, v = vec(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  put(head, skull, skin);
  const kit = { head, blush(m) { flush.push([m, m.color.clone(), m.color.clone().multiply(new THREE.Color(1.5, .26, .3))]); return m; }, root, front, skin, vec, mat, put, ball, rod, surface, sweep, picture, fuzzy, THREE, TAU, DOUBLE };

  // eyes, each with an upper and a lower lid that turn round the ball
  const own = (s) => ({ ...E, ...(E.pair?.[s < 0 ? 0 : 1]) }), R = E.r, cut = E.iris ?? .78, white = mat(E.white ?? 0xfffaf0, .2), glint = new THREE.MeshBasicMaterial({ color: 0xffffff }), lidMat = spec.furry ? fuzzy(E.lid, DOUBLE) : mat(E.lid, .55, 0, DOUBLE), rimMat = mat(E.rim, .7), browMat = mat(spec.brow?.color ?? 0, .8);
  const socketMat = spec.furry ? fuzzy(E.socket ?? 0) : mat(E.socket ?? 0, spec.gloss ?? .5), flush = [skin, lidMat, socketMat].map((m) => [m, m.color.clone(), m.color.clone().multiply(new THREE.Color(1.5, .26, .3))]);
  const look = new THREE.MeshStandardMaterial({ roughness: .16, map: picture(256, 256, (c) => { c.fillStyle = '#' + new THREE.Color(E.white ?? 0xfffaf0).getHexString(); c.fillRect(0, 0, 256, 256); const g = c.createRadialGradient(128, 140, 14, 128, 128, 92); E.colors.forEach((k, i) => g.addColorStop([0, .62, 1][i], k)); c.fillStyle = g; c.beginPath(); c.arc(128, 128, 92, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 3; for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; c.beginPath(); c.moveTo(128 + Math.cos(a) * 54, 128 + Math.sin(a) * 54); c.lineTo(128 + Math.cos(a) * 85, 128 + Math.sin(a) * 85); c.stroke(); } c.fillStyle = '#140d12'; c.beginPath(); c.ellipse(128, 128, ...(E.pupil ?? [50, 54]), 0, 0, TAU); c.fill(); }) });
  const loved = picture(256, 256, (c) => { c.fillStyle = '#fff4f6'; c.fillRect(0, 0, 256, 256); c.translate(128, 122); c.scale(1.0, 1.0); c.fillStyle = '#ff2f63'; c.beginPath(); c.moveTo(0, 88); c.bezierCurveTo(-60, 44, -106, 4, -92, -46); c.bezierCurveTo(-78, -92, -18, -88, 0, -42); c.bezierCurveTo(18, -88, 78, -92, 92, -46); c.bezierCurveTo(106, 4, 60, 44, 0, 88); c.fill(); }), iris = look.map; iris.center.set(.5, .5);
  const eyeZ = E.z ?? front(E.x, E.y) - R * .46, turn = E.turn ?? .16;
  const eyes = [-1, 1].map((s) => { const { r: R, x: ex, y: ey } = own(s), z = E.z ?? front(ex, ey) - R * .46;
    const g = new THREE.Group(); g.position.set(s * ex, ey, z); g.rotation.y = s * turn; head.add(g);
    if (E.socket) { const o = ball(g, R * 1.16, socketMat, 0, -.01, -R * .28); o.scale.y = 1.02; }
    const eye = new THREE.Group(); g.add(eye); ball(eye, R, white, 0, 0, 0);
    const cap = put(eye, new THREE.SphereGeometry(R * 1.006, 40, 20, 0, TAU, 0, cut), look); cap.rotation.x = Math.PI / 2;
    const uv = cap.geometry.attributes.uv, q = cap.geometry.attributes.position, k = 1 / (R * 1.006 * Math.sin(cut)) / 2; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + q.getX(i) * k, .5 - q.getZ(i) * k);
    for (const [r, x, y] of [[.16, -.30, .37], [.075, .27, -.27]]) { const X = x * R, Y = y * R, o = ball(g, r * R, glint, X, Y, Math.sqrt((R * 1.012) ** 2 - X * X - Y * Y)); o.scale.z = .1; o.quaternion.setFromUnitVectors(vec(0, 0, 1), vec(X, Y, .93 * R).normalize()); o.castShadow = o.receiveShadow = false; } // flat, so the lids can pass over
    const hood = (r, top) => { const o = put(g, new THREE.SphereGeometry(r, 40, 20, 0, TAU, top ? 0 : Math.PI / 2, Math.PI / 2), lidMat), rim = put(o, new THREE.TorusGeometry(r, R * .055, 8, 48), rimMat); rim.rotation.x = Math.PI / 2; return o; };
    const b = spec.brow, brow = b && put(head, sweep([vec(-b.half, -.012, 0), vec(0, .02, .012), vec(b.half, -.012, 0)], (t) => .005 + b.thick * Math.sin(Math.PI * t) ** .7, 24, 12), browMat);
    return { s, g, z, R, x: ex, y: ey, eye, up: hood(R * 1.07, true), low: hood(R * 1.055, false), brow };
  });

  // mouth: every layer is a grid between the lower lip and the upper lip, pushed onto the face
  const NU = 44, NV = 10, layer = (m, off, nu = NU) => { const g = surface(() => [0, 0, 0], nu, NV), o = new THREE.Mesh(g, m); o.frustumCulled = false; head.add(o); return { g, off, nu }; };
  const flat = (c) => mat(c, .5, 0, DOUBLE), teethMat = mat(0xfffaf0, .4, 0, { ...DOUBLE, emissive: 0x6a6458, emissiveIntensity: .5 }), lips = layer(flat(M.lip), .004), cave = layer(new THREE.MeshBasicMaterial({ color: M.inside ?? 0x3a0f1d, side: THREE.DoubleSide }), .009), tongue = layer(flat(M.tongue ?? 0xe8728a), .012), teeth = M.teeth.map((t) => ({ ...t, ...layer(teethMat, .015 + (M.fat ?? 0) * 1.1, 12) }));
  function lay({ g, off, nu }, lo, hi, u0 = 0, u1 = 1) { const q = g.attributes.position; let n = 0; for (let j = 0; j <= NV; j++) for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, [x, a] = lo(u), [x2, b] = hi(u), t = j / NV, X = x + (x2 - x) * t, Y = a + (b - a) * t; q.setXYZ(n++, X, Y, front(X, Y) + off); } q.needsUpdate = true; g.computeVertexNormals(); }
  // fat rubber lips, for those who have them: a tube round the edge of the mouth
  const LN = 72, LR = 10, fat = M.fat && (() => { const g = surface(() => [0, 0, 0], LR, LN), o = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: M.lip, roughness: .3, clearcoat: .7, clearcoatRoughness: .2, side: THREE.DoubleSide })); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; head.add(o); return g; })();
  function layLips(X, up, dn, r) {
    const pts = []; for (let i = 0; i < LN; i++) { const top = i < LN / 2, k = (1 - Math.cos((top ? i : i - LN / 2) / (LN / 2) * Math.PI)) / 2, u = top ? k : 1 - k, x = X(u, 1.02), side = Math.sin(Math.PI * u) ** .5; pts.push([x, top ? up(u) + r * .8 * side : dn(u) - r * 1.0 * side, r * (.62 + .38 * side) * (top ? .9 : 1.12)]); }
    const q = fat.attributes.position; let n = 0;
    for (let i = 0; i <= LN; i++) { const [x, y, w] = pts[i % LN], a = pts[(i + LN - 1) % LN], b = pts[(i + 1) % LN], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let j = 0; j <= LR; j++) { const th = j / LR * TAU, X2 = x + nx * Math.cos(th) * w, Y2 = y + ny * Math.cos(th) * w; q.setXYZ(n++, X2, Y2, front(x, y) + .012 + Math.sin(th) * w); } }
    q.needsUpdate = true; fat.computeVertexNormals();
  }
  const emote = createEmotes(root, spec.wild), eyeAt = { x: E.x, y: E.y, z: eyeZ + R * .6, top: B, front };
  function mouth(p) { // M.ajar: a grin that never quite shuts
    const mood = p.smile - p.frown + .3 * (1 - p.smile), half = M.half * (1 + .28 * p.smile - .55 * p.pucker) * (1 + emote.wide), gape = Math.max(p.mouth, (M.ajar ?? 0) * (1 - p.pucker) * (1 - .6 * p.frown)), open = M.open * gape * (1 + emote.open), wob = .010 * (emote.w.cry + emote.w.nervous), cy = M.y - .02 * mood + emote.raise, thick = (M.line ?? .008) + .012 * p.pucker;
    const arch = (u) => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), cat = (u) => (M.cat ?? 0) * (1 - Math.abs(Math.sin((u - .5) * TAU))) * Math.max(0, 1 - Math.abs(2 * u - 1) * 2) * (1 - p.pucker); // cat: the little peak under a nose
    const bend = (u) => (M.bend ?? .085) * mood * ((2 * u - 1) ** 2 - .5) + (M.skew ?? 0) * (u - .5) * (1 - p.mouth) + cat(u) + (wob > .001 ? wob * Math.sin(u * 19 + p.t * 17) : 0), X = (u, k = 1) => (u - .5) * 2 * half * k;
    const up = (u) => cy + bend(u) + open * .24 * arch(u), dn = (u) => cy + bend(u) * (1 - .3 * p.mouth) - open * .76 * arch(u);
    lay(lips, (u) => [X(u, 1.05), dn(u) - thick - .012 * arch(u) * p.mouth], (u) => [X(u, 1.05), up(u) + thick]);
    if (fat) layLips(X, up, dn, M.fat * (1 - .25 * p.mouth) * (1 + .3 * p.pucker));
    lay(cave, (u) => [X(u), dn(u)], (u) => [X(u), up(u)]);
    lay(tongue, (u) => [X(u, .84), dn(u) + .002], (u) => [X(u, .84), dn(u) + (up(u) - dn(u)) * .42 * arch(u)], .13, .87);
    for (const t of teeth) { // peek: how much shows with the mouth shut
      const mid = (t.u0 + t.u1) / 2, gap = up(mid) - dn(mid), len = Math.min(gap * (t.low ? .6 : .92) + (t.peek ?? 0), t.len) * (t.peek ? 1 : clamp(gap / .03, 0, 1)), w = (u) => { const k = 2 * (u - t.u0) / (t.u1 - t.u0) - 1; return t.point ? 1 - Math.abs(k) ** 1.15 : 1 - .22 * k ** 4; };
      if (t.low) lay(t, (u) => [X(u, .97), dn(u)], (u) => [X(u, .97), dn(u) + len * w(u)], t.u0, t.u1); else lay(t, (u) => [X(u, .97), up(u) - len * w(u)], (u) => [X(u, .97), up(u)], t.u0, t.u1);
    }
  }
  // ears on springs; under a hat or a helmet they fold down to the side
  const ears = spec.ears ? [-1, 1].map((s) => { const g = new THREE.Group(); head.add(g); spec.ears.build(kit, g, s); return { g, s }; }) : [];
  const top = new THREE.Group(); top.position.set(0, B - .02, 0); head.add(top); spec.top?.build(kit, top); // whatever grows on top, and makes way for hats
  spec.face?.(kit);

  // body: a pear-shaped suit, and whatever he wears over it
  const S = spec.suit, suit = (t) => .17 + .155 * Math.sin(Math.PI * Math.min(1, .16 + .84 * (1 - t))) ** .8, Y0 = .17, Y1 = S.high ?? .74, chest = (x, y) => { const r = suit((y - Y0) / (Y1 - Y0)) * 1.035; return r * .88 * Math.sqrt(Math.max(0, 1 - (x / (r * 1.06)) ** 2)); };
  put(root, surface((u, t) => { const a = -u * TAU + Math.PI / 2, puff = 1 + (S.quilt ?? 0) * Math.abs(Math.sin(t * Math.PI * 5)), r = (t < .06 ? suit(.06) * Math.sqrt(1 - ((.06 - t) / .06) ** 2 * .55) : suit(t)) * puff; return [Math.cos(a) * r * 1.06, Y0 + t * (Y1 - Y0), Math.sin(a) * r * .88]; }, 96, 80), S.main);
  const hoop = (t, r, m, k = 1.03) => { const o = put(root, new THREE.TorusGeometry(suit(t) * k, r, 14, 64), m, 0, Y0 + t * (Y1 - Y0), 0); o.rotation.x = Math.PI / 2; o.scale.y = .87; return o; };
  for (const s of [-1, 1]) {
    rod(root, vec(s * .13, .24, 0), vec(s * .15, .10, .01), .095, S.legs ?? S.main, .085);
    const b = put(root, new THREE.SphereGeometry(1, 32, 20, 0, TAU, 0, Math.PI / 2), S.boot, s * .16, .015, .05); b.scale.set(.125, .13, .175); const sole = put(root, new THREE.CylinderGeometry(1, 1, .035, 40), S.sole, s * .16, .005, .05); sole.scale.set(.132, 1, .184);
    const cuff = put(root, new THREE.TorusGeometry(.088, .02, 10, 32), S.cuff, s * .15, .125, .01); cuff.rotation.x = Math.PI / 2;
  }
  const arms = [-1, 1].map((s) => { const upper = new THREE.Group(), lower = new THREE.Group(), sl = S.sleeve ?? S.main, fore = S.fore ?? sl; upper.position.set(s * .205, .625, 0); root.add(upper); lower.position.y = -.17; upper.add(lower);
    ball(upper, .075, sl, 0, 0, 0); rod(upper, vec(0, 0, 0), vec(0, S.short ? -.13 : -.17, 0), S.short ? .082 : .07, sl, S.short ? .072 : .062); if (S.short) rod(upper, vec(0, -.1, 0), vec(0, -.17, 0), .056, fore, .056); ball(lower, .06, fore, 0, 0, 0); rod(lower, vec(0, 0, 0), vec(0, -.12, 0), .06, fore, .064); const c = put(lower, new THREE.TorusGeometry(.062, .018, 10, 32), S.wrist ?? S.cuff, 0, -.125, 0); c.rotation.x = Math.PI / 2; if (S.short) c.visible = false;
    ball(lower, .068, S.hand, 0, -.185, 0); for (let i = -1; i < 2; i++) { const f = ball(lower, S.pads ? .026 : .029, S.hand, i * .037 * (S.pads ? 1.25 : 1), -.245, .012); f.scale.y = 1.5; if (S.pads) ball(lower, .031, S.hand, i * .05, -.282, .014); } const th = ball(lower, .028, S.hand, -s * .066, -.185, .025); th.scale.y = 1.3; return { side: s, upper, lower }; }), moveArms = armDriver(arms, spec.armRest ?? .62);
  const tail = new THREE.Group(); tail.position.set(0, .30, -.2); root.add(tail); spec.tail?.(kit, tail);
  const ticks = []; spec.wear({ ...kit, chest, hoop, suit, Y0, Y1, ticks });

  // spec.glass: a helmet of his own, with anything else built onto it. spec.sealed: he lives in it, and the helmet button takes it off
  const helmet = createHelmet(head, { half: [.84, .74, .78], at: [0, .06, 0], cut: -.78, metal: mat(0xc3ccd2, .3, 1), visor: true, ...spec.glass }), worn = (p) => (spec.sealed ? 1 - p.helmet : p.helmet);
  spec.glass?.build?.(kit, helmet.shell, ticks); let trail = 0;
  // a helmet he always wears has solid walls: a hand that would go through them swings out to the side instead
  const clearOf = (limbs) => { const G = spec.glass, out = { ...limbs }, c = HEAD_Y + G.at[1], unit = (d, s, t) => { const l = Math.hypot(...d), q = [s, .12, .2].map((o, i) => d[i] / l * (1 - t) + o * t), m = Math.hypot(...q); return q.map((n) => n / m); };
    for (const [s, a, b] of [[-1, 'RightArm', 'RightForeArm'], [1, 'LeftArm', 'LeftForeArm']]) { const d0 = limbs[a], d1 = limbs[b] || d0; if (!d1) continue; const from = d0 || [s * .6, -1, .12];
      for (let t = 0; t <= 1; t += .1) { const u = unit(from, s, t), v = unit(d1, s, t), at = (i) => u[i] * .17 + v[i] * .21, y = .625 + at(1) - c; out[a] = d0 || t ? u : null; out[b] = v; if (y < G.cut * G.half[1] - .15 || Math.hypot(s * .205 + at(0), at(2)) > G.half[0] * Math.sqrt(Math.max(1 - G.cut ** 2, 1 - (y / G.half[1]) ** 2)) + .11) break; } }
    return out; };
  // the wardrobe is Fizz's: work out where each piece goes from the shape of this head
  const hy = B * .7, hw = wide(hy) * Math.sqrt(1 - .49) * 1.2, hd = C * Math.sqrt(1 - .49) * 1.2, hs = spec.hat ?? {}, dy = E.y - .10, F = [[-.56, 0, -.05], [-.51, .04, .19], [-.40, .08, .35], [-.27, .14, .47], [-.1, .215, .435], [.12, .29, .37], [.3, .315, .245], [.41, .32, .05]];
  const hatY = hs.y ?? hy, noseTip = front(0, M.y);
  // a monocle lies on the face round the eye: turned to match it, and just far enough out to miss the brow and the nose
  const ringR = R * .97 * 1.18, ringTurn = Math.atan(clamp((front(E.x - ringR, E.y) - front(E.x + ringR, E.y)) / (2 * ringR), 0, .55)); let ringZ = eyeZ + R * .6;
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, X = ringR * Math.cos(a) * Math.cos(ringTurn); ringZ = Math.max(ringZ, front(E.x + X, E.y + ringR * Math.sin(a)) + .025 + ringR * Math.cos(a) * Math.sin(ringTurn)); }
  const gear = createGear({ head, body: root, fit: {
    hat: { at: [0, hatY, hs.z ?? -.03], s: hs.s ?? [hw / .5, .84, hd / .56], lift: hs.lift ?? .46, up: hs.up, dome: hs.dome ?? .13, clear: eyes.flatMap((e) => [[e.s * e.x, e.y, e.z, e.R * 1.2], ...(E.socket ? [[e.s * e.x, e.y - .01, e.z - e.R * .28, e.R * 1.18]] : [])]) },
    eye: [-E.x, E.y, eyeZ + R * .46], eyeR: R * .97, eyeBulge: .7, eyeFront: ringZ - eyeZ - R * .46, eyeTurn: ringTurn, eyeDeep: ringZ - eyeZ, mouth: [0, M.y - .01, noseTip + .02], lip: [0, M.y + (M.lipUp ?? .07), front(0, M.y + (M.lipUp ?? .07)) + .025], faceS: .9 * Math.min(1.1, M.half / .165), edge: [A * .86, -.20, .16],
    strap: spec.strap ?? F.map(([x, y, z]) => { const X = x * A / .6, Y = (y + dy) * Math.min(1, B / .45), f = front(X, Y); return [X, Y, z > .06 ? Math.max(f + .02, Math.abs(x + E.x) < .06 ? eyeZ + R * 1.1 : 0) : z * C / .46]; }),
    neck: [0, .715, 0], neckS: .8, neckHalf: [.375 + 1.4 * (S.over ?? 0), .325 + 1.4 * (S.over ?? 0)], badge: [-.125, .56, chest(-.125, .56) + (S.over ?? 0) + .012], badgeTurn: -.4, bodyS: .74, back: [0, .50, -.24], packX: .36,
    harness: [[.14, .73, -.18], [.15, .755, .06], ...[[.155, .69], [.17, .60], [.19, .50], [.215, .41]].map(([x, y]) => [x, y, chest(x, y) + .02 + (S.over ?? 0)]), [.30, .36, .02]], poncho: { w: .46, d: .41, drop: .40 } } });

  const v = new THREE.Vector3(), tall = spec.top?.tall ?? 0, rise = spec.rise ?? .3; let height = 0, seen = 1, low = 0, last = '', hatted = 0, tucked = 0, held = 0; const E0 = E.open ?? -.95;
  function render(p, w, h) {
    const k = (r) => 1 - Math.exp(-p.dt * r), glass = Math.max(worn(p), p.afk), f = p.frame, mood = p.smile - p.frown, lift = Math.max(0, p.brow), scowl = Math.max(0, -p.brow);
    head.position.y = HEAD_Y + p.squash * .8; head.rotation.set(p.pitch * .8, p.yaw, -p.roll, 'YXZ'); head.scale.set(1 + p.pop - p.squash * .5, 1 + p.pop + p.squash, 1 + p.pop);
    root.position.set((p.body.x + p.shake) * 1.6, p.body.bob * .8 + .006 * p.breath, 0); root.rotation.z = -p.body.roll; root.scale.setScalar(p.body.zoom);
    // eyes have no room to swell under a brim or behind an eyepatch
    const m = emote.update(p, eyeAt); emote.sky.position.copy(head.position); held += ((p.hat && worn(p) < .5 || p.prop > 2 ? 1 : 0) - held) * (1 - Math.exp(-p.dt * 14)); m.eyes *= 1 - held; m.odd *= 1 - held; root.position.x += m.side; root.position.y += m.bob; root.rotation.z += m.sway; head.rotation.x += m.nod; head.rotation.z += m.roll;
    head.scale.x *= 1 - m.stretch * .5; head.scale.y *= 1 + m.stretch; iris.repeat.setScalar(1 / Math.max(.3, 1 + m.iris)); look.map = m.w.love > .5 ? loved : iris;
    if (spec.wild) for (const [t, a, b] of flush) t.color.lerpColors(a, b, clamp(m.tint, 0, 1));
    mouth(p); { const limbs = spec.glass && glass > .5 && m.limbs ? clearOf(m.limbs) : m.limbs; moveArms(limbs === p.limbs ? p : { ...p, limbs }); } helmet(glass, p.afk); if (spec.glass) { trail += (p.yaw - trail) * k(8); helmet.group.rotation.y = clamp(trail - p.yaw, -.35, .35); } gear.update(p, glass); for (const t of ticks) t(p);
    for (const e of eyes) {
      const b = e.s < 0 ? p.blinkL : p.blinkR, dart = m.w.nervous * (Math.sin(p.t * 3.1) > 0 ? .8 : -.8);
      e.g.scale.setScalar((1 + m.eyes + m.odd * -e.s) * (1 + .05 * m.w.love * Math.sin(p.t * 9))); e.g.position.z = e.z + (m.eyes > 0 ? m.eyes * .25 : 0);
      e.eye.rotation.set(clamp(p.gazeY, -1, 1) * .35, clamp(p.gazeX + dart, -1, 1) * .45 - e.s * turn + e.s * (E.stray ?? 0), 0);
      e.up.rotation.set(E0 - .25 * lift + (1.49 - E0 - .86) * b + .45 * scowl * (1 - b), 0, e.s * ((E.tilt ?? 0) + .42 * scowl - .16 * p.frown) * (1 - b * .7)); e.low.rotation.x = (E.low ?? .66) - .46 * b - .34 * p.smile * (1 - b);
      if (e.brow) { e.brow.visible = !p.hat; const by = e.y + e.R + spec.brow.gap + .05 * lift - .055 * scowl - .012 * b, bx = e.s * (e.x - .03 * scowl); e.brow.position.set(bx, by, front(bx, by) + .012); e.brow.rotation.set(-.5, e.s * .4, e.s * (.10 + .42 * scowl - .38 * p.frown - .1 * mood)); }
    }
    hatted += ((p.hat || p.santa ? 1 : 0) - hatted) * k(14); tucked = Math.max(hatted * (spec.ears?.fold ?? 1), glass);
    ears.forEach((o, i) => { const e = p.ears[i], q = spec.ears, droop = (q.droop ?? .5) * p.frown + .25 * scowl - .12 * lift, a = q.at, b = q.tuck;
      o.g.position.set(o.s * mix(a[0], b[0], tucked), mix(a[1], b[1], tucked), mix(a[2], b[2], tucked));
      o.g.rotation.set(-e.y * 5 * (1 - tucked * .6), o.s * (q.turn ?? 0), -o.s * (mix(a[3], b[3], tucked) + droop) + (o.s * e.y * 6 - e.x * 9) * (q.spring ?? 1) + .02 * Math.sin(p.t * 1.7 + i * 2)); o.g.scale.setScalar(1 - (q.shrink ?? .2) * tucked); });
    const stand = spec.top?.stays ? 0 : hatted; top.visible = stand < .97; top.scale.setScalar(Math.max(.01, 1 - stand)); if (spec.top?.under) top.scale.multiplyScalar(1 - (1 - spec.top.under) * glass); const sway = spec.top?.sway ?? 1; top.rotation.set(-p.ears[0].y * 9 * sway, 0, p.ears[0].x * 11 * sway);
    tail.rotation.set(0, .12 * Math.sin(p.t * 1.1) + p.body.roll * 2, .10 * Math.sin(p.t * 1.4) + p.ears[0].x * 5 + (p.reaction === 'happy' ? .3 * p.mix * Math.sin(p.t * 11) : 0));

    if (last !== w + 'x' + h) { renderer.setSize(w, h, false); last = w + 'x' + h; }
    const crest = HEAD_Y + B - .02 + mix(Math.max(tall, .02), .33, glass) + (gear.tall ? gear.tall - .13 + .16 * glass + .05 + hatY - hy : 0), base = [-.06, .28, .62][f], roomy = glass > .5 ? 1.85 : p.hat ? 1.75 : spec.roomy ?? 1.6; camera.aspect = w / h;
    const need = Math.max([2.0, 1.52, 1.12][f], (crest + [.14, .22, .3][f] - base) * (f === 0 ? 1.06 : 1), (f === 2 ? Math.max(1.3, roomy - .28) : roomy) / camera.aspect), c = height ? k(6) : 1; height += (need - height) * c; low += (base - low) * c;
    seen = height * p.room; camera.position.set(0, low + seen / 2, seen / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + .3); camera.updateProjectionMatrix(); renderer.render(scene, camera);
  }
  const cr = { x: 0, y: B, half: .31, ...spec.crown };
  return { parts: { head, hat: gear.hat }, render, anchor() { head.getWorldPosition(v).project(camera); return { x: v.x / 2 + .5, y: .5 - v.y / 2, r: .56 / seen, spread: spec.spread }; },
    crown(p, w, h) { // on his head, on the glass, or on whatever hat he already has
      const g = gear.crown, on = Math.max(worn(p), p.afk), px = (c) => (x) => { v.set(c.x + x, c.y, c.z ?? 0).applyMatrix4(head.matrixWorld).project(camera); return [(v.x / 2 + .5) * w, (.5 - v.y / 2) * h]; }, spot = (c) => { const f = px(c); return between(f(-c.half), f(c.half), { yaw: p.yaw + (c.turn || 0), pitch: p.pitch * .8 }); };
      const b = g && gear.block, bare = cr; return { skull: g ? b && perch(g, b.at, b.size) : on < .5 && cr.y < B + .03 ? perch(bare, [0, 0, 0], [A, B, C]) : null, ...(g ? spot(g) : mixCrown(spot(cr), spot({ x: 0, y: .74, half: .36 }), on)), rise: p.hat ? .5 : rise };
    },
    dispose() { lights.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } };
}
