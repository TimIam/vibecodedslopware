// Puts one avatar on screen and swaps avatars without stopping the show. The studio and the OBS
// overlay both use it, so what he sees is what viewers see.
import { createAnimator } from './animate.js';
import { REACTIONS, PLAIN } from './state.js';
import { MODELS } from '../models/index.js';
import { drawFx } from './fx.js';
import { createSanta, drawSnow, tall, SANTA } from './santa.js';

export function createStage(host, { onError, onReady } = {}) {
  const anim = createAnimator(); let live = null, wanted = null, token = 0, last = 0, raf = 0, retries = 0;
  const fx = document.createElement('canvas'), fg = fx.getContext('2d'); fx.className = 'fx'; host.append(fx);
  const santa = createSanta(host, fx); let room = 1, hold = 1, snow = 0;
  // an avatar that doesn't do the chat emotes makes the nearest plain face instead
  const tame = () => { const r = PLAIN[REACTIONS[Math.round(anim.target.expr)]]; if (r && live && !MODELS.find((m) => m.id === live.id)?.does.includes('emotes')) anim.target.expr = REACTIONS.indexOf(r); };
  const size = () => { const d = Math.min(2, devicePixelRatio || 1), s = Math.min(1, 2160 / Math.max(1, Math.max(host.clientWidth, host.clientHeight) * d)); return [Math.max(2, Math.round(host.clientWidth * d * s)), Math.max(2, Math.round(host.clientHeight * d * s))]; };
  const drop = (a) => { try { a.avatar.dispose?.(); } catch {} a.canvas.remove(); };

  async function load(id) {
    wanted = id; const mine = ++token, canvas = document.createElement('canvas'); let avatar;
    try {
      const mod = await import(`../models/${id}/avatar.js`);
      if (mine !== token) return;
      [canvas.width, canvas.height] = size();
      avatar = await mod.create(canvas);
    } catch (err) { if (mine === token) onError?.(err, id); return; }
    const next = { id, avatar, canvas };
    if (mine !== token) { drop(next); return; }
    // a driver reset or a sleeping laptop can take the graphics context away: build him again
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (live === next && retries++ < 5) setTimeout(() => load(id), 500); });
    const old = live; live = next; host.prepend(canvas); tame(); // under the Santa hats
    draw(0); if (old) drop(old);
    onReady?.(id);
  }
  function draw(dt) {
    const p = anim.step(dt); if (!live) return;
    const [w, h] = size(), c = live.canvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
    try { p.room = room; live.avatar.render(p, w, h);
      const a = live.avatar.anchor?.(p, w, h), at = live.avatar.crown?.(p, w, h), hats = SANTA[p.santa]?.[1] || 0;
      // The top of a head must never leave the picture, whatever is on it, however he jumps or leans in.
      // rise: ears, aerials and worn hats, above the crown, in widths of a Santa hat; a tilt lifts one ear higher
      const rise = at ? Math.max(hats ? tall(hats) + 0.12 + 0.05 * hats : 0, (at.rise ?? 0.25) + 1.1 * Math.abs(Math.sin(at.roll))) : 0, need = at ? Math.max(1, Math.min(2.5, (h - at.y + rise * at.r * 2) / h * room / 0.94)) : 1;
      // back off at once, come in again slowly, and ignore small changes, so the picture never pumps
      if (need > hold) hold = need; else if (need === 1 || need < hold - 0.05) hold += (need - hold) * (1 - Math.exp(-dt * 1.5));
      santa.draw(p, at, w, h); drawFx(fg, w, h, p, a);
      room += (hold - room) * (1 - Math.exp(-dt * (hold > room ? 22 : 6))); if (Math.abs(hold - room) < 0.002) room = hold;
      snow += ((p.santa && p.reaction === 'happy' ? p.mix * (1 - p.afk) : 0) - snow) * (1 - Math.exp(-dt * 3)); drawSnow(fg, w, h, p.t, snow); }
    catch (err) { const bad = live; live = null; drop(bad); onError?.(err, bad.id); }
  }
  const loop = (now) => { draw(last ? (now - last) / 1000 : 0); last = now; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  return { load, set(s) { anim.set(s); tame(); }, rest: anim.rest, pose: anim.pose, target: anim.target, get id() { return live?.id ?? null; }, get wanted() { return wanted; }, get avatar() { return live?.avatar; },
    advance(seconds) { for (let i = 0; i < seconds * 60; i++) anim.step(1 / 60); draw(1 / 60); }, // tests, hidden tabs
    destroy() { token++; cancelAnimationFrame(raf); if (live) drop(live); live = null; santa.destroy(); fx.remove(); } };
}
