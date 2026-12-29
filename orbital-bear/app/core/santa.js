// Santa hats, for whoever is on screen. An avatar only says where the top of its head is (`crown`);
// the hats live in their own layer above it, so they also fit on helmets, on other hats, and on
// each other. Realistic avatars get cloth and fur (santa-fur.js), cartoons get ink (santa-ink.js).
//   state.santa: 0 none, 1 a hat, 2 a hat on the hat, 3 far too many
import { createSpring } from './animate.js';
import { clamp } from './state.js';

export const SANTA = [['None', 0], ['Santa hat', 1], ['Hat on a hat', 2], ['Too many hats', 6]];
const SHRINK = 0.74, SEAT = 0.6; // each hat is this much smaller than the one under it, and sits this high on it (in hat widths)
// how tall the pile is, in widths of the bottom hat
export const tall = (n) => { let y = 0, s = 1; for (let i = 0; i < n - 1; i++) { y += SEAT * s; s *= SHRINK; } return n ? y + 0.88 * s : 0; };

// The hat itself, in hat widths: a sleeve along this line, from the band to the bobble. sw swings the tip.
export function line(t, sw) {
  const a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), d = t ** 3;
  return [b * 0.02 + c * (0.24 + 0.2 * sw) + d * (0.60 + 0.34 * sw), b * 0.56 + c * 0.9 + d * (0.2 + 0.3 * Math.abs(sw))];
}
export const girth = (t) => 0.44 * (1 - t) ** 0.8 + 0.045;

// ---- finding the top of a head ----
// from two points either side of the hat, already in canvas pixels
//   perch() makes a crown's `skull`: { at, size, box } what the hat sits on, measured from the crown in hat widths. It hides the back of the
//   fur when the head leans back; without one the hat never leans back far enough to show it.
export const perch = (crown, at, size, box) => { const W = crown.half * 2; return { at: [at[0] - (crown.x || 0), at[1] - crown.y, at[2] - (crown.z || 0)].map((n) => n / W), size: size.map((n) => n / W), box }; };
export const between = (l, r, more = {}) => ({ x: (l[0] + r[0]) / 2, y: (l[1] + r[1]) / 2, r: Math.hypot(r[0] - l[0], r[1] - l[1]) / 2, roll: Math.atan2(r[1] - l[1], r[0] - l[0]), yaw: 0, pitch: 0, ...more });
export const through = (m, x, y, half, more) => { const at = (px) => [m.a * px + m.c * y + m.e, m.b * px + m.d * y + m.f]; return between(at(x - half), at(x + half), more); };
export function mixCrown(a, b, k) { if (k <= 0) return a; const o = { ...a }; for (const n of ['x', 'y', 'r', 'roll', 'yaw', 'pitch']) o[n] = a[n] + (b[n] - a[n]) * k; return o; }

export function createSanta(host, above) {
  const hats = Array.from({ length: SANTA.at(-1)[1] }, () => ({ on: 0, pop: createSpring(230, 15), hop: createSpring(150, 11), swing: createSpring(60, 5.5), lean: createSpring(110, 9), sw: 0 }));
  let layer = null, loading = false, kind = '', was = null, vx = 0, vy = 0, popped = 0;
  const drop = () => { if (layer) { layer.dispose?.(); layer.canvas.remove(); layer = null; } };
  async function get(want) {
    if (loading) return; loading = true; const canvas = document.createElement('canvas'); canvas.className = 'santa';
    try { const mod = await import(want === 'ink' ? './santa-ink.js' : './santa-fur.js'), l = mod.create(canvas); drop(); layer = { ...l, canvas }; kind = want; host.insertBefore(canvas, above); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (layer?.canvas === canvas) { layer = null; canvas.remove(); } }); }
    catch (err) { console.error('santa hats:', err); setTimeout(() => { loading = false; }, 3000); return; }
    loading = false;
  }
  return {
    draw(p, at, w, h) {
      const count = SANTA[clamp(p.santa | 0, 0, SANTA.length - 1)][1], dt = Math.max(p.dt, 1e-3);
      if (!at || (!count && hats[0].on < 0.02)) { if (layer) { layer.canvas.style.display = 'none'; } was = null; for (const s of hats) s.on = 0; return; }
      const want = at.ink ? 'ink' : 'fur'; if (!layer || kind !== want) get(want); if (!layer) return;
      const c = layer.canvas; c.style.display = ''; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      // the bobbles feel the head move, in hat widths a second
      const f = 1 - Math.exp(-dt * 20), W = at.r * 2, now = { x: at.x / W, y: at.y / W, yaw: at.yaw };
      if (was && dt < 0.1) { vx += (clamp((now.x - was.x) / dt - (now.yaw - was.yaw) / dt * 0.5, -6, 6) - vx) * f; vy += (clamp((now.y - was.y) / dt, -6, 6) - vy) * f; } was = now;
      const jolt = Math.max(0, p.pop - popped); popped = p.pop; const list = []; let x = at.x, y = at.y, size = W, roll = at.roll;
      hats.forEach((s, i) => {
        const side = i % 2 ? -1 : 1;
        s.on = clamp(s.pop(i < count ? 1 : 0, dt * (1 - 0.09 * i)), 0, 1.3); // the pile lands from the bottom up
        s.hop.kick(jolt * (16 + 9 * i)); const hop = Math.max(0, s.hop(0, dt)); // the start of a shout throws them up, the top one furthest, and they land again
        s.sw = clamp(s.swing(side * (-vx * 0.55 - Math.sin(at.roll) * 1.6) + Math.abs(vy) * 0.12 + 0.05 * Math.sin(p.t * 1.3 + i), dt), -1.5, 1.1);
        const wob = s.lean((-vx * 0.035 + 0.012 * Math.sin(p.t * 1.1 + i * 0.8)) * i, dt);
        if (s.on > 0.02) {
          const tilt = roll + (i ? side * 0.1 : -0.05) + wob, up = hop + Math.max(0, 1 - s.on) * 0.5; x += Math.sin(tilt) * up * size; y -= Math.cos(tilt) * up * size;
          list.push({ x, y, size: size * Math.min(1.12, 0.35 + 0.65 * s.on), roll: tilt, yaw: at.yaw, pitch: at.skull ? at.pitch : Math.max(at.pitch, -0.1), skull: i ? null : at.skull, side, sw: s.sw, seed: i });
          const off = 0.05 * side * Math.cos(at.yaw); x += (Math.sin(tilt) * SEAT + Math.cos(tilt) * off) * size; y -= (Math.cos(tilt) * SEAT - Math.sin(tilt) * off) * size; roll = tilt * 0.9;
        }
        size *= SHRINK;
      });
      layer.draw(list, w, h, p, at);
    },
    destroy: drop,
  };
}

// Snow, for a happy face under a Santa hat. Same call every frame, no memory: each flake's path is worked out from the clock.
export function drawSnow(g, w, h, t, amount) {
  if (amount < 0.02) return; g.save(); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(60,80,120,.35)';
  for (let i = 0; i < 46; i++) {
    const a = Math.sin(i * 127.1) * 43758.5, b = Math.sin(i * 311.7) * 24634.6, u = a - Math.floor(a), v = b - Math.floor(b), q = (t * (0.10 + 0.09 * v) + u) % 1, r = h * (0.004 + 0.007 * v);
    g.globalAlpha = amount * Math.min(1, q * 8, (1 - q) * 5) * (0.65 + 0.35 * v); g.lineWidth = r * 0.35;
    g.beginPath(); g.arc(((v * 7.3 + u) % 1) * w + Math.sin(t * (0.7 + u) + i) * h * 0.03, q * h * 1.04, r, 0, 7); g.fill(); g.stroke();
  }
  g.restore();
}
