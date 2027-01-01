import { destRock } from '/the-endgame-is-me/js/world.js';
import { drawText } from '/the-endgame-is-me/js/art.js';

const labels = { overhead: 'Overhead', third: 'Third person', first: 'First person' };
const names = Object.keys(labels);
const key = 'bosshours.camera3d';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCamera(canvas, playing, onEscape) {
  const url = new URL(location.href);
  let mode = 'overhead', pitch, yaw, boss, map, locked = false, notice = 0;
  function set(value, remember = true) {
    if (!names.includes(value)) return;
    mode = value;
    boss = null;
    pitch = mode === 'third' ? .46 : .21;
    if (remember) {
      try { localStorage.setItem(key, mode); } catch {}
      if (playing()) notice = performance.now() + 1350;
    }
    sync();
  }
  function sync() {
    if (document.pointerLockElement === canvas && (mode === 'overhead' || !playing())) {
      locked = false;
      document.exitPointerLock();
    }
  }
  function lock() {
    if (mode === 'overhead' || !playing() || document.pointerLockElement) return;
    // Embedded browsers can deny pointer lock. Dragging and the arrow keys still work.
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {}
  }
  document.addEventListener('pointerlockchange', () => {
    const was = locked;
    locked = document.pointerLockElement === canvas;
    if (locked) sync();
    else if (was && playing()) onEscape();
  });
  function track(g) {
    const b = g.boss;
    if (b !== boss || g.map !== map || g.entering || b.taunt || b.evade) {
      boss = b; map = g.map; yaw = b.face;
    }
  }
  function look(x, y) {
    if (mode === 'overhead' || !playing() || !boss || !Number.isFinite(x + y)) return;
    // Keep a short turn queue during channels so the reticle always follows the real attack.
    const target = yaw + x - boss.face;
    yaw = boss.face + clamp(Math.atan2(Math.sin(target), Math.cos(target)), -2.8, 2.8);
    pitch = clamp(pitch + y, mode === 'third' ? -.10 : -.53, .93);
  }
  canvas.addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas || e.buttons) look(e.movementX * .0035, e.movementY * .0025);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && e.buttons) look(e.movementX * .008, e.movementY * .005);
  });
  function drive(g, side, forward, delta, tilt) {
    track(g);
    look(delta, tilt);
    const b = g.boss, c = Math.cos(b.face), s = Math.sin(b.face);
    return { ax: forward * c - side * s, ay: forward * s + side * c,
      mx: b.x + Math.cos(yaw) * 40, my: b.y + Math.sin(yaw) * 40 };
  }
  function view(g) {
    if (mode === 'overhead' || g.scene || g.boss.dead) return null;
    track(g);
    return { first: mode === 'first', pitch };
  }

  function overlay(ctx, g, active, accent, touch) {
    if (active) {
      // A small heading-up radar keeps attacks from behind and the next patrol stone readable.
      const b = g.boss, c = Math.cos(b.face), s = Math.sin(b.face);
      ctx.save();
      ctx.translate(21, touch ? 76 : 135);
      if (touch) ctx.scale(.8, .8);
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#061011ca'; ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = .7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11,-11); ctx.lineTo(0,0); ctx.lineTo(11,-11);
      ctx.fillStyle = accent + '35'; ctx.fill();
      function mark(o, color, size, edge) {
        if (!o) return;
        const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx,dy);
        if (!edge && d > 115) return;
        const k = Math.min(.20, 14 / (d || 1));
        ctx.fillStyle = color;
        ctx.fillRect(Math.round((dy*c-dx*s)*k - size/2), Math.round(-(dx*c+dy*s)*k - size/2), size,size);
      }
      if (g.map.mode === 'patrol' && !g.map.plain && !g.clear) mark(destRock(g), '#ffd44e', 3, true);
      for (const u of g.units) if (!u.dead && !u.gone && u.role !== 'rider') mark(u, '#ff725b', 2);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(0,-3); ctx.lineTo(2,2); ctx.lineTo(-2,2); ctx.fill();
      ctx.restore();
    }
    if (performance.now() < notice) drawText(ctx, labels[mode].toUpperCase(), 160, 32, accent, { align: 'center' });
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  if (names.includes(saved)) set(saved, false);
  if (url.searchParams.has('camera')) {
    set(url.searchParams.get('camera'));
    url.searchParams.delete('camera');
    history.replaceState(history.state, '', url);
  }
  return { labels, current: () => mode, cycle: () => set(names[(names.indexOf(mode) + 1) % names.length]),
    set, view, drive, lock, sync, overlay };
}
