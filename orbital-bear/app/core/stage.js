// Puts one avatar on screen and swaps avatars without stopping the show. The studio and the OBS
// overlay both use it, so what he sees is what viewers see.
import { createAnimator } from './animate.js';
import { drawFx } from './fx.js';

export function createStage(host, { onError, onReady } = {}) {
  const anim = createAnimator(); let live = null, wanted = null, token = 0, last = 0, raf = 0, retries = 0;
  const fx = document.createElement('canvas'), fg = fx.getContext('2d'); fx.className = 'fx'; host.append(fx);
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
    const old = live; live = next; host.insertBefore(canvas, fx);
    draw(0); if (old) drop(old);
    onReady?.(id);
  }
  function draw(dt) {
    const p = anim.step(dt); if (!live) return;
    const [w, h] = size(), c = live.canvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
    try { live.avatar.render(p, w, h); drawFx(fg, w, h, p, live.avatar.anchor?.(p, w, h)); }
    catch (err) { const bad = live; live = null; drop(bad); onError?.(err, bad.id); }
  }
  const loop = (now) => { draw(last ? (now - last) / 1000 : 0); last = now; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  return { load, set: anim.set, rest: anim.rest, pose: anim.pose, target: anim.target, get id() { return live?.id ?? null; }, get wanted() { return wanted; }, get avatar() { return live?.avatar; },
    advance(seconds) { for (let i = 0; i < seconds * 60; i++) anim.step(1 / 60); draw(1 / 60); }, // tests, hidden tabs
    destroy() { token++; cancelAnimationFrame(raf); if (live) drop(live); live = null; fx.remove(); } };
}
