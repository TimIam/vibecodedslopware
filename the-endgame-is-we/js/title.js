// The Endgame is We: the logo. It arrives as the first game's (THE ENDGAME IS ME), and then the M thinks about it,
// jumps, turns itself over and comes down as a W. Drawn on a canvas in the page's own lettering.
import { flat } from './looks.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, out3 = k => 1 - (1 - k) ** 3, H = n => { const x = Math.sin(n * 91.7 + 47.3) * 43758.5453; return x - Math.floor(x); };
const T = { gap: .055, shake: 1.75, jump: 2.35, land: 3.35, done: 4.1 };   // seconds: letters in, the M trembles, goes, comes down

export function createTitle({ styleId, onSound, calm = false }) {
  const F = flat(styleId), rows = ['THE ENDGAME', 'IS ME'];
  let t = 0, said = new Set(), lay = null, sparks = [], fontReady = false;
  document.fonts?.load(`${/Cinzel/.test(F.font) ? 700 : 400} 60px "${F.font}"`).finally(() => { fontReady = true; lay = null; });
  const fontOf = s => `${/Cinzel/.test(F.font) ? 700 : 400} ${s}px "${F.font}", "Silkscreen", sans-serif`;
  const say = (k, at, s) => { if (t >= at && !said.has(k)) { said.add(k); onSound?.(s); return true; } };
  function layout(c, w, h) {
    if (lay && lay.w === w && lay.h === h) return lay;
    const L = []; let n = 0;
    rows.forEach((row, r) => {
      let s = h * (r ? .3 : .17); c.font = fontOf(s); const sp = s * .03; let wide = 0; for (const ch of row) wide += c.measureText(ch).width + sp;
      const max = w * (r ? .62 : .8); if (wide > max) { s *= max / wide; c.font = fontOf(s); wide = max; }
      let x = w / 2 - wide / 2; const y = h * (r ? .425 : .175);
      for (const ch of row) { const m = c.measureText(ch), a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent; if (ch !== ' ') L.push({ ch, x: x + m.width / 2, y, s, w: m.width, base: (a - d) / 2, i: n++, r, m: r === 1 && ch === 'M', e: r === 1 && ch === 'E' }); x += m.width + s * .03; }
    });
    return lay = { w, h, L, m: L.find(l => l.m) };
  }
  // one letter about its own middle, so that an M turned over sits exactly where the M sat
  function letter(c, l, o = {}) {
    c.save(); c.translate(l.x + (o.dx || 0), l.y + (o.dy || 0)); c.rotate(o.rot || 0); c.scale(o.sx || 1, o.sy || 1); c.globalAlpha = o.alpha ?? 1;
    c.font = fontOf(l.s); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const u = l.s, rot = o.rot || 0, dx = Math.sin(rot), dy = Math.cos(rot);          // (the thickness always hangs down the screen)
    c.lineWidth = u * .17; c.strokeStyle = F.ink; for (const k of [.11, 0]) c.strokeText(l.ch, dx * u * k, l.base + dy * u * k);
    c.fillStyle = F.logo[2]; for (let k = .1; k > .005; k -= .02) c.fillText(l.ch, dx * u * k, l.base + dy * u * k);
    const g = c.createLinearGradient(0, -u * .4 * Math.sign(dy || 1), 0, u * .4 * Math.sign(dy || 1)); (o.cols || F.logo.slice(0, 2)).forEach((k, i, a) => g.addColorStop(i / (a.length - 1), k)); c.fillStyle = g; c.fillText(l.ch, 0, l.base);
    if (o.white > 0) { c.globalAlpha *= o.white; c.fillStyle = '#fff'; c.fillText(l.ch, 0, l.base); }
    c.restore();
  }
  function heart(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * .4, y + r * .6, x - r * 1.1, y + r * .2, x - r, y - r * .35); c.bezierCurveTo(x - r * .95, y - r * .9, x - r * .25, y - r, x, y - r * .4); c.bezierCurveTo(x + r * .25, y - r, x + r * .95, y - r * .9, x + r, y - r * .35); c.bezierCurveTo(x + r * 1.1, y + r * .2, x + r * .4, y + r * .6, x, y + r); c.closePath(); }
  return {
    get t() { return t; }, set t(v) { t = v; }, get done() { return t >= T.done; }, get flipped() { return t >= T.land; },
    skip() { t = Math.max(t, T.done); for (const k of ['a', 'b', 's', 'j', 'l']) said.add(k); },
    replay() { t = T.shake - .35; said.delete('s'); said.delete('j'); said.delete('l'); sparks = []; },
    update(dt) {
      if (!fontReady && t < .02) return; t += Math.min(dt, .05);
      say('a', .1, 'titleThud'); say('b', .75, 'titleThud'); say('s', T.shake, 'shake'); say('j', T.jump, 'whoosh');
      if (say('l', T.land, 'titleBoom') && lay) for (let i = 0; i < 46; i++) { const a = -Math.PI * H(i) , v = .35 + .8 * H(i * 3); sparks.push({ a, v, i, t: 0 }); }
      for (const s of sparks) s.t += dt; sparks = sparks.filter(s => s.t < 1.6);
    },
    draw(c, w, h, { up = 0 } = {}) {
      const { L, m } = layout(c, w, h), landT = t - T.land, thump = landT > 0 && landT < .45 && !calm ? (1 - landT / .45) ** 2 : 0;
      c.save(); c.translate(0, -up * h + thump * h * .012 * Math.sin(landT * 70));
      for (const l of L) {
        if (l.m) continue;
        const k = clamp((t - .08 - l.i * T.gap) / .26, 0, 1); if (!k) continue;
        // when the W lands, the letters beside it are knocked about
        const near = Math.exp(-Math.abs(l.x - m.x) / (w * .16)), hop = landT > 0 ? Math.max(0, Math.sin(landT * 11) * Math.exp(-landT * 5)) * near : 0, idle = t > T.done && !calm ? Math.sin(t * 1.6 + l.i * .5) * h * .0022 : 0;
        letter(c, l, { sx: 1 + (1 - out3(k)) * 1.5, sy: 1 + (1 - out3(k)) * 1.5, alpha: k, white: 1 - k, dy: -hop * h * .06 + idle, rot: hop * .14 * Math.sign(l.x - m.x || 1) });
      }
      const k0 = clamp((t - .08 - m.i * T.gap) / .26, 0, 1), W = [F.hot, F.paper, F.b];
      if (t < T.shake) { if (k0) letter(c, m, { sx: 1 + (1 - out3(k0)) * 1.5, sy: 1 + (1 - out3(k0)) * 1.5, alpha: k0, white: 1 - k0 }); }
      else if (t < T.jump) { const k = (t - T.shake) / (T.jump - T.shake); letter(c, m, { rot: Math.sin(t * 60) * .06 * k, dx: Math.sin(t * 47) * h * .004 * k, sy: 1 - .24 * k * k, sx: 1 + .12 * k * k, dy: h * .032 * k * k, white: k * .3 }); }
      else if (t < T.land) {
        const at = q => { const k = clamp((q - T.jump) / (T.land - T.jump), 0, 1); return { rot: Math.PI * 5 * (1 - (1 - k) ** 2.2), dy: -h * .5 * 4 * k * (1 - k) * .62, sx: 1 + 1.1 * Math.sin(k * Math.PI), k }; };
        const n = calm ? 1 : 7; for (let i = n - 1; i >= 0; i--) { const p = at(t - i * .013); letter(c, m, { rot: p.rot, dy: p.dy, sx: p.sx, sy: p.sx, alpha: i ? .16 : 1, cols: p.k > .5 ? W : undefined, white: i ? .5 : .15 }); }
      } else {
        const q = Math.exp(-landT * 7) * Math.cos(landT * 24), beat = t > T.done && !calm ? Math.max(0, Math.sin(t * 2.6)) ** 8 * .035 : 0;
        if (landT < .5) { c.save(); c.globalAlpha = 1 - landT * 2; c.strokeStyle = F.paper; c.lineWidth = h * .02 * (1 - landT * 2); c.beginPath(); c.ellipse(m.x, m.y + m.s * .36, m.s * (.4 + landT * 5), m.s * (.09 + landT * 1.1), 0, 0, TAU); c.stroke(); c.restore(); }
        letter(c, m, { rot: Math.PI, sx: 1 + .3 * q + beat, sy: 1 - .34 * q + beat, dy: m.s * .1 * Math.max(0, q), cols: W, white: Math.max(0, 1 - landT * 4) });
      }
      for (const s of sparks) { const r = s.v * s.t * h * .7 * (1 - s.t * .22), x = m.x + Math.cos(s.a) * r, y = m.y + m.s * .3 + Math.sin(s.a) * r + s.t * s.t * h * .24; c.globalAlpha = clamp((1.6 - s.t) * 1.6, 0, 1); c.fillStyle = s.i % 3 ? F.hot : s.i % 2 ? F.paper : F.b; heart(c, x, y, h * (.008 + .014 * H(s.i * 7))); c.fill(); }
      c.globalAlpha = 1; c.restore();
      if (landT > 0 && landT < .12 && !calm) { c.fillStyle = `rgba(255,255,255,${.75 * (1 - landT / .12)})`; c.fillRect(0, 0, w, h); }
    },
  };
}
