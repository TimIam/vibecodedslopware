// Fizz, a backyard rocketeer from nowhere in particular: a wide coral head with leafy ear fins, amber
// eyes and one good tooth, in a quilted teal flight suit. Built from geometry; the mouth is a strip
// between two moving curves laid on the curve of his face, so it can take any shape.
import * as THREE from 'three';
import { clamp } from '../../core/state.js';
import { studioLight } from '../../core/light.js';
import { vec, mat, put, ball, rod, surface, sweep, picture, armDriver, createHelmet } from '../../core/toy.js';
import { createGear } from '../../core/gear.js';
import { between, mixCrown, perch } from '../../core/santa.js';

const A = .60, B = .45, C = .46, HEAD_Y = 1.12, TAU = Math.PI * 2;
const wide = (y) => A * (1 - .16 * y / B);                    // jowly: wider below than above
const front = (x, y) => C * Math.sqrt(Math.max(0, 1 - (x / wide(y)) ** 2 - (y / B) ** 2)); // his face's depth at (x, y)

export async function create(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 50), lights = studioLight(renderer, scene, { reach: 2 });
  const root = new THREE.Group(), head = new THREE.Group(); scene.add(root); root.add(head);

  // skin: coral, paler round the muzzle, violet freckles over the brow
  const skinPic = picture(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9604f'); g.addColorStop(.45, '#ee8068'); g.addColorStop(1, '#f7a889'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const m = c.createRadialGradient(w * .75, h * .66, 10, w * .75, h * .66, 170); m.addColorStop(0, 'rgba(255,214,186,.95)'); m.addColorStop(.6, 'rgba(255,205,176,.6)'); m.addColorStop(1, 'rgba(255,200,170,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; c.fillStyle = 'rgba(122,58,120,.55)';
    for (let i = 0; i < 110; i++) { const x = rnd() * w, y = h * (.06 + .27 * rnd()); c.beginPath(); c.ellipse(x, y, 4 + rnd() * 8, 3 + rnd() * 5, 0, 0, TAU); c.fill(); }
    for (const sx of [-1, 1]) { const b = c.createRadialGradient(w * .75 + sx * 108, h * .60, 4, w * .75 + sx * 108, h * .60, 46); b.addColorStop(0, 'rgba(226,72,84,.5)'); b.addColorStop(1, 'rgba(226,72,84,0)'); c.fillStyle = b; c.fillRect(0, 0, w, h); }
  });
  const skin = mat(0xffffff, .55, 0, { map: skinPic }), coral = mat(0xe4705c, .6), violet = mat(0x7a3f7c, .7), teal = mat(0x2f7f86, .85), deep = mat(0x1f565d, .85), cream = mat(0xf0e6cf, .7), rubber = mat(0x2c3338, .7), steel = mat(0xc3ccd2, .3, 1), orange = mat(0xe0673c, .6);
  const skull = new THREE.SphereGeometry(1, 72, 54), P = skull.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) * B; P.setXYZ(i, P.getX(i) * wide(y), y, P.getZ(i) * C); } skull.computeVertexNormals(); put(head, skull, skin);

  // eyes, each with an upper and a lower lid that turn round the ball
  const iris = picture(256, 256, (c) => { c.fillStyle = '#fff6df'; c.fillRect(0, 0, 256, 256); const g = c.createRadialGradient(128, 128, 20, 128, 128, 82); g.addColorStop(0, '#ffd257'); g.addColorStop(.7, '#ee8f22'); g.addColorStop(1, '#8a3f12'); c.fillStyle = g; c.beginPath(); c.arc(128, 128, 82, 0, TAU); c.fill(); c.strokeStyle = 'rgba(120,50,10,.35)'; c.lineWidth = 3; for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; c.beginPath(); c.moveTo(128 + Math.cos(a) * 48, 128 + Math.sin(a) * 48); c.lineTo(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76); c.stroke(); } c.fillStyle = '#1c0f16'; c.beginPath(); c.ellipse(128, 128, 40, 48, 0, 0, TAU); c.fill(); });
  const white = mat(0xfff6df, .22), look = new THREE.MeshStandardMaterial({ map: iris, roughness: .18 }), glint = new THREE.MeshBasicMaterial({ color: 0xffffff }), lidMat = mat(0xd9604f, .6, 0, { side: THREE.DoubleSide });
  const R = .15, eyes = [-1, 1].map((s) => {
    const g = new THREE.Group(); g.position.set(s * .235, .10, front(.235, .10) - .055); g.rotation.y = s * .16; head.add(g);
    const eye = new THREE.Group(); g.add(eye); ball(eye, R, white, 0, 0, 0);
    const cap = put(eye, new THREE.SphereGeometry(R * 1.006, 40, 20, 0, TAU, 0, .72), look); cap.rotation.x = Math.PI / 2; // the iris is a cap on the ball
    const uv = cap.geometry.attributes.uv, q = cap.geometry.attributes.position, k = 1 / (R * 1.006 * Math.sin(.72)) / 2; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + q.getX(i) * k, .5 - q.getZ(i) * k);
    for (const [r, x, y] of [[.021, -.045, .055], [.010, .04, -.04]]) { const o = ball(g, r, glint, x, y, Math.sqrt((R * 1.012) ** 2 - x * x - y * y)); o.scale.z = .1; o.lookAt(o.getWorldPosition(vec()).add(vec(x, y, .14).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion())))); o.castShadow = o.receiveShadow = false; } // flat, so the lids can pass over
    const hood = (r, top) => { const o = put(g, new THREE.SphereGeometry(r, 40, 20, 0, TAU, top ? 0 : Math.PI / 2, Math.PI / 2), lidMat); const rim = put(o, new THREE.TorusGeometry(r, .008, 8, 48), violet); rim.rotation.x = Math.PI / 2; return o; };
    const brow = put(head, sweep([vec(-.10, -.012, 0), vec(0, .02, .012), vec(.10, -.012, 0)], (t) => .005 + .023 * Math.sin(Math.PI * t) ** .7, 24, 12), violet);
    return { s, eye, up: hood(R * 1.07, true), low: hood(R * 1.055, false), brow };
  });
  ball(head, .012, violet, -.03, -.035, front(.03, -.035)); ball(head, .012, violet, .03, -.035, front(.03, -.035)); // nostrils

  // mouth: every layer is a grid between the lower lip and the upper lip, pushed onto the face
  const NU = 40, NV = 10, mouthLayer = (m, off) => { const g = surface(() => [0, 0, 0], NU, NV), o = new THREE.Mesh(g, m); o.frustumCulled = false; head.add(o); return { g, off }; };
  const flat = (c) => mat(c, .5, 0, { side: THREE.DoubleSide }), lips = mouthLayer(flat(0xb8433f), .004), cave = mouthLayer(new THREE.MeshBasicMaterial({ color: 0x3a0f1d, side: THREE.DoubleSide }), .008), tongue = mouthLayer(flat(0xe8728a), .011), gum = mouthLayer(flat(0xfff6df), .014);
  function lay({ g, off }, lo, hi, u0 = 0, u1 = 1) { const q = g.attributes.position; let n = 0; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = u0 + (u1 - u0) * i / NU, [x, a] = lo(u), [x2, b] = hi(u), t = j / NV, X = x + (x2 - x) * t, Y = a + (b - a) * t; q.setXYZ(n++, X, Y, front(X, Y) + off); } q.needsUpdate = true; g.computeVertexNormals(); }
  function mouth(p) {
    const mood = p.smile - p.frown + .16 * (1 - p.smile), half = .175 * (1 + .30 * p.smile - .55 * p.pucker), open = .23 * p.mouth, cy = -.172 - .02 * mood, line = .008 + .012 * p.pucker;
    const arch = (u) => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), bend = (u) => .085 * mood * ((2 * u - 1) ** 2 - .5) + .012 * Math.sin(u * 5) * (1 - p.mouth), X = (u, k = 1) => (u - .5) * 2 * half * k;
    const up = (u, e = 0) => cy + bend(u) + open * .28 * arch(u) + e, dn = (u, e = 0) => cy + bend(u) - open * .72 * arch(u) - e;
    lay(lips, (u) => [X(u, 1.06), dn(u, line + .012 * arch(u))], (u) => [X(u, 1.06), up(u, line)]);
    lay(cave, (u) => [X(u), dn(u)], (u) => [X(u), up(u)]);
    lay(tongue, (u) => [X(u, .86), dn(u, -.002)], (u) => [X(u, .86), dn(u) + (up(u) - dn(u)) * .42 * arch(u)], .12, .88);
    const drop = (u) => Math.min(up(u) - dn(u) + .014, .062); // one good tooth, which shows even with his mouth shut
    lay(gum, (u) => { const k = (u - .60) / .13; return [X(u), up(u) - Math.max(.022, drop(u)) * (1 - .25 * (2 * k - 1) ** 4)]; }, (u) => [X(u), up(u, .002)], .60, .73);
  }

  // ear fins: three soft leaves a side on springs
  const finMat = mat(0xe4705c, .65, 0, { side: THREE.DoubleSide }), fins = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * .55, .05, -.06); head.add(g);
    const leaves = [[.55, .30], [.02, .34], [-.5, .25]].map(([a, l]) => { const f = new THREE.Group(); g.add(f); f.rotation.z = s * a; put(f, surface((u, t) => { const w = .085 * Math.sin(Math.PI * Math.min(1, t * .86 + .1)) ** .8, k = 2 * u - 1; return [s * t * l, k * w + .03 * t * t, .035 * (1 - k * k) - .05 * t * t]; }, 14, 20), finMat); const vein = put(f, sweep([vec(0, 0, .036), vec(s * l * .5, .008, .026), vec(s * l * .96, .028, -.012)], (t) => .013 * (1 - t) + .003, 20, 8), violet); vein.castShadow = false; ball(f, .024, violet, s * l, .03, -.045); return { f, a }; });
    return { g, s, leaves }; });
  const tuft = new THREE.Group(); tuft.position.y = B - .02; head.add(tuft); for (const [x, l, r] of [[-.05, .13, .5], [0, .19, 0], [.05, .13, -.5]]) { const t = put(tuft, sweep([vec(0, 0, 0), vec(0, l * .6, .015), vec(-r * .05, l, .05)], (k) => .026 * (1 - k) ** .7 + .002, 20, 10), violet, x, 0, 0); t.rotation.z = r; }

  // body: a quilted, pear-shaped suit
  const suit = (t) => .17 + .155 * Math.sin(Math.PI * Math.min(1, .16 + .84 * (1 - t))) ** .8, Y0 = .17, Y1 = .74, chest = (x, y) => { const r = suit((y - Y0) / (Y1 - Y0)) * 1.035; return r * .88 * Math.sqrt(Math.max(0, 1 - (x / (r * 1.06)) ** 2)); };
  put(root, surface((u, t) => { const a = -u * TAU, puff = 1 + .035 * Math.abs(Math.sin(t * Math.PI * 5)) , r = (t < .06 ? suit(.06) * Math.sqrt(1 - ((.06 - t) / .06) ** 2 * .55) : suit(t)) * puff; return [Math.cos(a) * r * 1.06, Y0 + t * (Y1 - Y0), Math.sin(a) * r * .88]; }, 72, 80), teal);
  for (const [t, r] of [[.99, .03], [.33, .024]]) { const o = put(root, new THREE.TorusGeometry(suit(t) * 1.03, r, 14, 64), t > .9 ? steel : cream, 0, Y0 + t * (Y1 - Y0), 0); o.rotation.x = Math.PI / 2; o.scale.y = .87; }
  const pocket = put(root, new THREE.BoxGeometry(.17, .11, .03, 4, 4, 1), deep, -.02, .272, .245); pocket.rotation.x = -.06; put(root, new THREE.BoxGeometry(.18, .032, .036), cream, -.02, .318, .262); const pencil = rod(root, vec(.02, .30, .272), vec(.035, .425, .300), .011, orange); pencil.castShadow = false; // a pencil, for the maths
  const patch = put(root, new THREE.CircleGeometry(.058, 40), new THREE.MeshStandardMaterial({ roughness: .8, map: picture(256, 256, (c) => { c.fillStyle = '#e0673c'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#f0e6cf'; c.beginPath(); c.arc(128, 128, 102, 0, TAU); c.fill(); c.strokeStyle = '#1f565d'; c.lineWidth = 14; c.setLineDash([22, 16]); c.beginPath(); c.moveTo(58, 176); c.bezierCurveTo(80, 60, 150, 50, 186, 158); c.stroke(); c.setLineDash([]); c.strokeStyle = '#c4372c'; c.lineWidth = 18; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(186 - 18, 170 - d * 18); c.lineTo(186 + 18, 170 + d * 18); c.stroke(); } }) }), .125, .575, chest(.125, .575) + .012); patch.rotation.set(-.12, .42, 0); // up, over, and down again
  for (const s of [-1, 1]) { rod(root, vec(s * .13, .24, 0), vec(s * .15, .10, .01), .095, teal, .085); const b = put(root, new THREE.SphereGeometry(1, 32, 20, 0, TAU, 0, Math.PI / 2), cream, s * .16, .015, .05); b.scale.set(.125, .13, .175); const sole = put(root, new THREE.CylinderGeometry(1, 1, .035, 40), rubber, s * .16, .005, .05); sole.scale.set(.132, 1, .184); const cuff = put(root, new THREE.TorusGeometry(.088, .02, 10, 32), orange, s * .15, .125, .01); cuff.rotation.x = Math.PI / 2; }
  const arms = [-1, 1].map((s) => { const upper = new THREE.Group(), lower = new THREE.Group(); upper.position.set(s * .205, .625, 0); root.add(upper); lower.position.y = -.17; upper.add(lower);
    ball(upper, .075, teal, 0, 0, 0); rod(upper, vec(0, 0, 0), vec(0, -.17, 0), .07, teal, .062); ball(lower, .062, teal, 0, 0, 0); rod(lower, vec(0, 0, 0), vec(0, -.12, 0), .062, teal, .066); const c = put(lower, new THREE.TorusGeometry(.062, .018, 10, 32), orange, 0, -.125, 0); c.rotation.x = Math.PI / 2;
    ball(lower, .068, cream, 0, -.185, 0); for (let i = -1; i < 2; i++) { const f = ball(lower, .029, cream, i * .037, -.245, .012); f.scale.y = 1.5; } const th = ball(lower, .028, cream, -s * .066, -.185, .025); th.scale.y = 1.3; return { side: s, upper, lower }; }), moveArms = armDriver(arms, .62);

  const helmet = createHelmet(head, { half: [.84, .70, .74], at: [0, .06, 0], cut: -.80, metal: steel, visor: true });
  const gear = createGear({ head, body: root, fit: {
    hat: { at: [0, .315, -.03], s: [.92, .86, .70], lift: .43, dome: .11, up: { outlaw: .02, prospector: .055 }, clear: [-1, 1].map((s) => [s * .235, .10, front(.235, .10) - .055, R * 1.14]) },
    eye: [-.247, .10, front(.235, .10) - .055 + .055], eyeR: .145, eyeBulge: .66, eyeFront: .115, mouth: [0, -.19, front(0, -.19) + .02], lip: [0, -.095, front(0, -.1) + .03], faceS: .9, edge: [.50, -.20, .20],
    strap: [[-.56, .0, -.05], [-.51, .04, .19], [-.40, .08, .35], [-.27, .14, .47], [-.1, .215, .435], [.12, .29, .37], [.3, .315, .245], [.41, .32, .05]],
    neck: [0, .715, 0], neckS: .8, neckHalf: [.375, .325], badge: [-.125, .56, chest(-.125, .56) + .012], badgeTurn: -.4, bodyS: .74, back: [0, .50, -.24], packX: .36,
    harness: [[.14, .73, -.18], [.15, .755, .06], ...[[.155, .69], [.17, .60], [.19, .50], [.215, .41]].map(([x, y]) => [x, y, chest(x, y) + .02]), [.30, .36, .02]], poncho: { w: .46, d: .41, drop: .40 } } });

  const v = new THREE.Vector3(); let height = 0, seen = 1, low = 0, last = 0, hatted = 0;
  function render(p, w, h) {
    const k = (r) => 1 - Math.exp(-p.dt * r), glass = Math.max(p.helmet, p.afk), f = p.frame, mood = p.smile - p.frown;
    head.position.y = HEAD_Y + p.squash * .8; head.rotation.set(p.pitch * .8, p.yaw, -p.roll, 'YXZ'); head.scale.set(1 + p.pop - p.squash * .5, 1 + p.pop + p.squash, 1 + p.pop);
    root.position.set((p.body.x + p.shake) * 1.6, p.body.bob * .8 + .006 * p.breath, 0); root.rotation.z = -p.body.roll; root.scale.setScalar(p.body.zoom);
    mouth(p); moveArms(p); helmet(glass, p.afk); gear.update(p, glass);
    for (const e of eyes) {
      const b = e.s < 0 ? p.blinkL : p.blinkR, scowl = Math.max(0, -p.brow), lift = Math.max(0, p.brow);
      e.eye.rotation.set(clamp(p.gazeY, -1, 1) * .35, clamp(p.gazeX, -1, 1) * .45 - e.s * .16, 0);
      e.up.rotation.set(-.86 - .3 * lift + 1.49 * b + .45 * scowl * (1 - b), 0, e.s * (.42 * scowl - .16 * p.frown) * (1 - b * .7)); e.low.rotation.x = .62 - .42 * b - .34 * p.smile * (1 - b);
      const by = .295 + .05 * lift - .055 * scowl - .012 * b, bx = e.s * (.235 - .03 * scowl); e.brow.visible = !p.hat; e.brow.position.set(bx, by, front(bx, by) + .012); e.brow.rotation.set(-.5, e.s * .4, e.s * (.10 + .42 * scowl - .38 * p.frown - .1 * mood));
    }
    fins.forEach((o, i) => { const e = p.ears[i], droop = .42 * p.frown - .18 * lift(p) - .1 * p.smile, tuck = glass; o.g.rotation.set(0, o.s * (.35 + 1.15 * tuck), o.s * (e.y * 9 - droop) - e.x * 7); o.g.scale.setScalar(1 - .22 * tuck); o.leaves.forEach((l, j) => { l.f.rotation.z = o.s * (l.a * (1 + .25 * lift(p) - .3 * p.frown) + .05 * Math.sin(p.t * 1.9 + j)); }); });
    hatted += ((p.hat || p.santa ? 1 : 0) - hatted) * k(14); tuft.visible = hatted < .97; tuft.scale.set(1, Math.max(.01, 1 - hatted), 1); tuft.rotation.set(-p.ears[0].y * 9, 0, p.ears[0].x * 11);

    if (last !== w + 'x' + h) { renderer.setSize(w, h, false); last = w + 'x' + h; }
    const top = HEAD_Y + B - .02 + .27 * glass + (gear.tall ? gear.tall - .13 + .16 * glass + .05 : 0), base = [-.06, .28, .62][f], roomy = glass > .5 ? 1.85 : p.hat ? 1.75 : 1.68; camera.aspect = w / h;
    const need = Math.max([2.0, 1.52, 1.12][f], (top + [.14, .22, .3][f] - base) * (f === 0 ? 1.06 : 1), (f === 2 ? Math.max(1.3, roomy - .28) : roomy) / camera.aspect), c = height ? k(6) : 1; height += (need - height) * c; low += (base - low) * c;
    seen = height * p.room; camera.position.set(0, low + seen / 2, seen / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + .3); camera.updateProjectionMatrix(); renderer.render(scene, camera);
  }
  const lift = (p) => Math.max(0, p.brow);
  return { parts: { head, hat: gear.hat }, render, anchor() { head.getWorldPosition(v).project(camera); return { x: v.x / 2 + .5, y: .5 - v.y / 2, r: .56 / seen }; },
    crown(p, w, h) { // on his head, on the glass, or on whatever hat he already has
      const g = gear.crown, on = Math.max(p.helmet, p.afk), px = (c) => (x) => { v.set(c.x + x, c.y, 0).applyMatrix4(head.matrixWorld).project(camera); return [(v.x / 2 + .5) * w, (.5 - v.y / 2) * h]; }, spot = (c) => { const f = px(c); return between(f(-c.half), f(c.half), { yaw: p.yaw + (c.turn || 0), pitch: p.pitch * .8 }); };
      const b = g && gear.block, bare = { x: 0, y: .45, half: .31 }; return { skull: g ? b && perch(g, b.at, b.size) : on < .5 ? perch(bare, [0, 0, 0], [A, B, C]) : null, ...(g ? spot(g) : mixCrown(spot({ x: 0, y: .45, half: .31 }), spot({ x: 0, y: .69, half: .36 }), on)), rise: p.hat ? .47 : .34 };
    },
    dispose() { lights.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } };
}
