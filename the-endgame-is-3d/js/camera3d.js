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

  function overlay(ctx, accent) {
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
