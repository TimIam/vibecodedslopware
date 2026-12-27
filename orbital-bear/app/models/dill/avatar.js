// Dill, a pickle who was accepted into the space program by mistake: a tall warty head in a big foil-lined helmet,
// two eyes that don't quite agree, no nose, and the grin of someone who has not asked how he gets home.
// He lives in his helmet, so for him the helmet button takes it off (`sealed` in core/critter.js).
import * as THREE from 'three';
import { createCritter, dice } from '../../core/critter.js';
import { mat, vec } from '../../core/toy.js';

const B = .555, TURN = 1.4 * .98 / (Math.PI * 2); // the skin is painted by angle round the head: x = angle * TURN

export const create = (canvas) => {
  const white = mat(0xeef0f1, .62), silver = mat(0xc3ccd2, .3, 1), collar = mat(0xd5dade, .42, .25), grey = mat(0x9aa3ab, .7), red = mat(0xd8392b, .45), glove = mat(0xdfe3e6, .7);
  let fog = 0;
  return createCritter(canvas, {
    A: .40, B, C: .38, jowl: .07, gloss: .34, wrap: 1, flare: (y) => { const k = Math.min(1, (y / B) ** 2); return Math.sqrt(1 + .62 * k); }, // an egg, filled out into a gherkin
    paint(c, { soft }) {
      const g = c.createLinearGradient(0, B, 0, -B); g.addColorStop(0, '#7d9426'); g.addColorStop(.35, '#a9b23c'); g.addColorStop(1, '#c3c053'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      const r = dice(23); c.save(); c.filter = 'blur(5px)'; // the stripes, running end to end
      for (let i = 0; i < 18; i++) { const x = (i + .5) / 18 * 1.372 - .686, w = .010 + r() * .012; c.strokeStyle = i % 2 ? 'rgba(70,98,20,.42)' : 'rgba(222,226,130,.42)'; c.lineWidth = w; c.beginPath(); for (let j = 0; j <= 20; j++) c.lineTo(x + .006 * Math.sin(j * .8 + i * 2), -.54 + j * .054); c.stroke(); }
      c.restore();
      for (let i = 0; i < 260; i++) soft(r() * 1.4 - .7, r() * 1.04 - .52, .003 + r() * .004, .003 + r() * .005, i % 3 ? 'rgba(236,236,160,.5)' : 'rgba(60,86,18,.45)', .4);
      for (const s of [-1, 1]) soft(s * .80 * TURN, -.10, .030, .045, 'rgba(236,140,80,.42)', .15);
    },
    eye: { x: .178, y: .145, r: .135, turn: .20, stray: .15, iris: .47, pupil: [66, 66], colors: ['#3a3a20', '#26280f', '#14160a'], white: 0xfffdf4, lid: 0x9ba636, rim: 0x43590f, open: -1.18, low: 1.0,
      pair: [{ r: .148, x: .182, y: .15 }, { r: .126, x: .178, y: .135 }] },
    mouth: { y: -.195, half: .245, open: .25, ajar: .30, lip: 0x4c5f14, line: .008, bend: .10, skew: .02, inside: 0x4a1512, tongue: 0xc9604f, lipUp: .07, teeth: [{ u0: .12, u1: .88, len: .058 }] },
    face({ head, put, blush }) {
      // warts, all the way round, but never where the eyes roll or the mouth stretches
      const r = dice(41), m = blush(mat(0x99a338, .36)), pale = blush(mat(0xbcc058, .36)), out = vec(0, 0, 1), W = (y) => { const k = (y / B) ** 2; return .40 * (1 - .07 * y / B) * Math.sqrt((1 + .62 * k) * Math.max(0, 1 - k)); }, geo = new THREE.SphereGeometry(1, 18, 12);
      const spot = (a, y) => vec(Math.sin(a) * W(y), y, Math.cos(a) * W(y) * .95), n = new THREE.Vector3(), done = [];
      for (let i = 0; i < 900 && done.length < 96; i++) { const a = (r() * 2 - 1) * Math.PI, y = r() * .90 - .42, P = spot(a, y); if (P.z > .06 && y > -.45 && y < .32 && Math.abs(P.x) < .335 && !(y > .02 && Math.abs(P.x) < .022)) continue; if (done.some((q) => q.distanceTo(P) < .085)) continue; done.push(P);
        n.crossVectors(spot(a + .01, y).sub(P), spot(a, y + .01).sub(P)).normalize(); const s = .013 + r() * .012, o = put(head, geo, r() > .5 ? m : pale, P.x, P.y, P.z); o.quaternion.setFromUnitVectors(out, n); o.scale.set(s, s * 1.15, s * .75); }
    },
    top: { tall: .17, sway: .9, build({ put, sweep, ball }, g) { // a stalk, and a sprig of dill where the hair would be
      const stem = mat(0x55701c, .7), leaf = mat(0x3f6a1f, .75); put(g, sweep([vec(0, -.02, 0), vec(.005, .035, 0), vec(.03, .075, .01)], (t) => .036 - .012 * t, 16, 12), stem); ball(g, .025, stem, .03, .075, .01).scale.y = .6;
      const r = dice(9); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3, l = .13 + r() * .06, lean = .55 + r() * .4, at = (t) => vec(Math.cos(a) * l * lean * t + .008, .02 + l * (1.05 * t - .75 * lean * t * t), Math.sin(a) * l * lean * t);
        put(g, sweep([0, .35, .7, 1].map(at), (t) => .0065 * (1 - t) + .002, 14, 6), leaf);
        for (let j = 2; j < 8; j++) { const t = j / 8, p = at(t), w = .042 * (1.15 - t); for (const s of [-1, 1]) put(g, sweep([p, p.clone().add(vec(-Math.sin(a) * s * w * .6, w * .45, Math.cos(a) * s * w * .6)), p.clone().add(vec(-Math.sin(a) * s * w, w * .5, Math.cos(a) * s * w))], (k) => .0042 * (1 - k) + .0012, 6, 5), leaf); } } } },
    sealed: true, raise: .075,
    glass: { half: [.70, .70, .68], at: [0, .055, 0], cut: -.72, metal: collar, build({ put, surface, sweep, ball, picture, TAU, DOUBLE }, shell, ticks) {
      // units here: the glass is a ball of radius 1. The back of it is a white shell lined with crinkled foil, the front is clear
      const OPEN = 1.36, CUT = -.72, bowl = (r, floor = CUT) => (u, t) => { const th = OPEN + t * (Math.PI - OPEN), a = u * TAU; return [Math.cos(a) * Math.sin(th) * r, Math.max(floor, Math.sin(a) * Math.sin(th) * r), Math.cos(th) * r]; };
      const r = dice(77), facets = Array.from({ length: 420 }, () => [r() * 512, r() * 512, r()]), foil = (ink) => picture(512, 512, (c) => { const d = c.createImageData(512, 512); // each point belongs to its nearest facet, and each facet tips its own way
        for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { let a = 1e9, b = 1e9, k = 0; for (const f of facets) { let dx = Math.abs(f[0] - x); if (dx > 256) dx = 512 - dx; const q = dx * dx + (f[1] - y) ** 2; if (q < a) { b = a; a = q; k = f[2]; } else if (q < b) b = q; } const [R, G, B2] = ink(k, Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 9)), i = (y * 512 + x) * 4; d.data[i] = R; d.data[i + 1] = G; d.data[i + 2] = B2; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); });
      const gold = new THREE.MeshStandardMaterial({ roughness: .46, metalness: .45, side: THREE.DoubleSide, map: foil((k, e) => { const v = (.62 + .38 * k) * (.80 + .20 * e); return [214 * v, 190 * v, 104 * v]; }), bumpMap: foil((k, e) => { const v = 90 + 110 * k * e + 40 * e; return [v, v, v]; }), bumpScale: 3 });
      const lining = surface(bowl(.955, CUT + .025), 96, 40), P = lining.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getY(i), P.getX(i)), d = Math.acos(Math.max(-1, Math.min(1, -P.getZ(i) / .955))) / 2.6; lining.attributes.uv.setXY(i, .5 + Math.cos(a) * d * .8, .5 + Math.sin(a) * d * .8); } put(shell, lining, gold).castShadow = false; const back = put(shell, surface(bowl(1.0), 96, 40), white); back.material = white.clone(); back.material.side = THREE.DoubleSide; back.castShadow = false;
      // the seal round his neck: it rises to meet him, so no collar shows when he looks down
      const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; put(shell, surface((u, t) => { const a = -u * TAU, r = .14 + .57 * t; return [Math.cos(a) * r, CUT + .012 + .235 * (1 - ease(.36, .54, r)) + .035 * (1 - ease(.54, .70, r)), Math.sin(a) * r]; }, 72, 24), mat(0xb4bcc2, .8, 0, DOUBLE)).castShadow = false;
      const S = Math.sin(OPEN), Z = Math.cos(OPEN), low = Math.asin(CUT / S), rim = (rad, z) => (a) => vec(Math.cos(a) * S * rad, Math.sin(a) * S * rad, Z + z), arc = (f, a, b, n = 48) => Array.from({ length: n }, (_, i) => f(a + (b - a) * i / (n - 1)));
      put(shell, sweep(arc(rim(1.0, .02), low, Math.PI - low), .062, 120, 16), white); put(shell, sweep(arc(rim(.945, .055), low, Math.PI - low), .020, 120, 10), silver);
      for (const s of [-1, 1]) { const m = Math.PI / 2 - s * .72; put(shell, sweep(arc(rim(1.012, .024), m - .17, m + .17, 14), .071, 24, 16), red); // red flashes on both shoulders of the rim
        for (const d of [-.17, .17]) { const p = rim(1.012, .024)(m + d); ball(shell, .071, red, p.x, p.y, p.z); }
        const pod = put(shell, new THREE.CylinderGeometry(.15, .17, .09, 40), white, s * 1.0, -.12, -.16); pod.rotation.z = -s * Math.PI / 2; const cap = put(shell, new THREE.CylinderGeometry(.085, .095, .05, 32), red, s * 1.06, -.12, -.16); cap.rotation.z = -s * Math.PI / 2; }
      for (let i = 0; i < 13; i++) { const a = low + .12 + (Math.PI - 2 * low - .24) * i / 12, p = rim(1.0, .082)(a); ball(shell, .014, silver, p.x, p.y, p.z); }
      // his breath on the glass: it creeps up while he shouts, and clears again
      const mist = new THREE.MeshBasicMaterial({ color: 0xf2f8fb, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, map: picture(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 8, 128, 128, 126); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) });
      const pane = put(shell, surface((u, t) => { const a = (u - .5) * 1.25, b = -.42 + (t - .5) * .62; return [Math.sin(a) * Math.cos(b) * .975, Math.sin(b) * .975, Math.cos(a) * Math.cos(b) * .975]; }, 28, 18), mist); pane.castShadow = pane.receiveShadow = false; pane.renderOrder = 55;
      ticks.push((p) => { const want = Math.max(0, p.mouth - .5) * 1.9 + (p.reaction === 'nervous' ? .55 * p.mix : 0); fog += (want - fog) * (1 - Math.exp(-p.dt * (want > fog ? 1.1 : .7))); mist.opacity = .9 * Math.min(1, fog) * (1 - p.afk); pane.visible = mist.opacity > .01; });
    } },
    hat: { lift: .335, s: [.79, .84, .73] }, spread: 1.2, rise: .42, roomy: 1.7, crown: { y: .50, half: .25 }, armRest: .72,
    suit: { main: white, high: .675, quilt: .035, boot: white, sole: grey, cuff: red, hand: glove, wrist: red, legs: white },
    wear({ root, put, hoop, chest, picture, surface, sweep }) {
      hoop(.88, .026, silver); hoop(.20, .020, grey);
      const tag = put(root, surface((u, t) => { const x = -.155 + u * .125, y = .485 + t * .042; return [x, y, chest(x, y) + .016]; }, 12, 6), mat(0xffffff, .8, 0, { side: THREE.DoubleSide, map: picture(256, 86, (c) => { c.fillStyle = '#2d3640'; c.fillRect(0, 0, 256, 86); c.strokeStyle = '#d8392b'; c.lineWidth = 7; c.strokeRect(5, 5, 246, 76); c.fillStyle = '#eef0f1'; c.font = '900 58px system-ui, "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DILL', 128, 47); }) })); tag.castShadow = false;
      const patch = put(root, surface((u, t) => { const x = .05 + u * .105, y = .452 + t * .105; return [x, y, chest(x, y) + .016]; }, 12, 12), mat(0xffffff, .8, 0, { transparent: true, side: THREE.DoubleSide, map: picture(256, 256, (c) => { // mission patch: a jar in orbit
        c.fillStyle = '#d8392b'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.fillStyle = '#22304a'; c.beginPath(); c.arc(128, 128, 106, 0, 7); c.fill(); c.fillStyle = '#cfe3b0'; c.beginPath(); c.roundRect(88, 82, 80, 104, 18); c.fill(); c.fillStyle = '#f2d15c'; c.fillRect(86, 66, 84, 22); c.fillStyle = '#6f8f22'; for (const x of [106, 128, 150]) { c.beginPath(); c.roundRect(x - 9, 100, 18, 74, 9); c.fill(); } c.strokeStyle = '#eef0f1'; c.lineWidth = 8; c.beginPath(); c.ellipse(128, 134, 94, 28, -.4, 0, 7); c.stroke(); }) })); patch.castShadow = false;
      const box = put(root, new THREE.BoxGeometry(.17, .085, .05), grey, 0, .385, chest(0, .385) + .012); box.rotation.x = -.05; const z = box.position.z + .028;
      [0xd8392b, 0xf2d15c].forEach((c, i) => { const k = put(root, new THREE.CylinderGeometry(.015, .017, .018, 20), mat(c, .4), -.05 + i * .042, .388, z); k.rotation.x = Math.PI / 2; }); for (const y of [.402, .388, .374]) put(root, new THREE.BoxGeometry(.05, .006, .008), mat(0x2d3640, .6), .045, y, z);
      for (const s of [-1, 1]) put(root, sweep([vec(s * .075, .38, z - .02), vec(s * .15, .345, chest(.15, .345) + .03), vec(s * .245, .37, .15), vec(s * .285, .42, .0)], .014, 30, 10), s > 0 ? red : grey); // hoses
    },
  });
};
