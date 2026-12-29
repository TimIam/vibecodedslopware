// Aisle of the Damned: window management for every .panel. main.js still opens and closes panels by toggling
// their `hidden` class; this module watches for that and adds the rest:
//   - drag a window by its title bar; where you leave it is remembered (localStorage), double-click the bar to reset
//   - clicking a window brings it to the front; a newly opened one opens on top
//   - a window opening where another already sits is moved to the nearest free spot instead of covering it
//   - windows are kept on screen when the browser is resized or the UI scale changes
import * as Prefs from './ui-prefs.js';
import { emit } from './ui-events.js';   // 'open' / 'close' { id } for whoever listens (sound, the handbook)

const Z0 = 10, ZMAX = 28;
const HUD_KEEP = ['#unitframes', '#topright', '#actionbar', '#menubar', '#meter'];   // a window that moves aside does not move onto these
let order = [];                    // panels, back to front
const wins = new Map();            // el -> { id, auto }
const sc = () => Prefs.ui.scale || 1;
const isOpen = el => !el.classList.contains('hidden');
const rectOf = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };

function restack() { order.forEach((el, i) => { el.style.zIndex = Math.min(ZMAX, Z0 + i); el.classList.toggle('front', i === order.length - 1); }); }
export function focus(el) { if (order.at(-1) === el) return; order = order.filter(x => x !== el); order.push(el); restack(); }

function place(el, x, y) {                       // x, y: viewport pixels of the window's top-left corner
  const r = rectOf(el), s = sc();
  x = Math.max(4, Math.min(innerWidth - r.w - 4, x));
  y = Math.max(4, Math.min(innerHeight - r.h - 4, y));
  el.style.left = (x / s).toFixed(1) + 'px'; el.style.top = (y / s).toFixed(1) + 'px';
  el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  return { x, y };
}
function unplace(el) { for (const k of ['left', 'top', 'right', 'bottom', 'transform']) el.style[k] = ''; }

const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
// A window that would open on top of others looks for the nearest spot on screen where it covers (almost) nothing.
// If the screen is too full for that it opens where it always does, on top: a window never wanders off to a far corner.
function findSpot(el, later) {
  const me = rectOf(el), others = [...wins.keys()].filter(o => o !== el && isOpen(o) && !later?.has(o)).map(rectOf);
  if (!others.length) return null;
  const covered = (x, y, list = others) => { const r = { l: x, t: y, r: x + me.w, b: y + me.h }; let c = 0; for (const o of list) c += area(r, o); return c; };
  if (covered(me.l, me.t) <= me.w * me.h * 0.04) return null;        // barely touching: leave it where it always opens
  const hud = HUD_KEEP.map(s => document.querySelector(s)).filter(e => e && e.offsetParent !== null).map(rectOf).filter(r => r.w > 0);
  const all = others.concat(hud);
  const maxX = innerWidth - me.w - 4, maxY = innerHeight - me.h - 4;
  if (maxX < 4 || maxY < 4) return null;
  let best = null, bd = 1e9;
  const tryAt = (x, y) => { x = Math.max(4, Math.min(maxX, x)); y = Math.max(4, Math.min(maxY, y)); const d = Math.abs(x - me.l) + Math.abs(y - me.t) * 1.6; if (d < bd && covered(x, y, all) === 0) { bd = d; best = [x, y]; } };
  for (const o of others) { tryAt(o.r + 8, me.t); tryAt(o.l - me.w - 8, me.t); tryAt(o.r + 8, o.t); tryAt(o.l - me.w - 8, o.t); tryAt(me.l, o.b + 8); tryAt(me.l, o.t - me.h - 8); }
  for (let y = 4; y <= maxY; y += 28) for (let x = 4; x <= maxX; x += 28) tryAt(x, y);
  return best;
}

function opened(el, later) {
  const w = wins.get(el), saved = Prefs.winPos(w.id);
  if (saved) { const s = sc(); place(el, saved.x * s, saved.y * s); w.auto = false; }
  else {
    unplace(el);
    // measure without the entrance slide: finish it on the windows already open, hold it on this one until it is placed
    for (const o of wins.keys()) if (o !== el && isOpen(o)) for (const a of o.getAnimations?.() || []) { try { a.finish(); } catch { } }
    el.style.animation = 'none';
    const spot = findSpot(el, later);
    if (spot) { place(el, spot[0], spot[1]); w.auto = true; }
    else {
      const r = rectOf(el);
      if (r.l < 0 || r.t < 0 || r.r > innerWidth || r.b > innerHeight) { place(el, r.l, r.t); w.auto = true; }
      // Large reference windows share the centre when the desktop is full.
      // Retire only obscured auto-placed windows, leaving custom layouts alone.
      const big = ['char', 'map', 'craft', 'settings', 'help'];
      if (big.includes(w.id)) for (const other of order) {
        const id = wins.get(other).id;
        if (other === el || !isOpen(other) || !big.includes(id) || Prefs.winPos(id)) continue;
        const a = rectOf(el), b = rectOf(other);
        if (area(a, b) > 0.6 * Math.min(a.w * a.h, b.w * b.h)) other.classList.add('hidden');
      }
    }
    void el.offsetWidth; el.style.animation = '';
  }
  focus(el);
  emit('open', { id: w.id });
}
function closed(el) { const w = wins.get(el); if (w.auto) { unplace(el); w.auto = false; } order = order.filter(x => x !== el); restack(); emit('close', { id: w.id }); }

function dragStart(el, ev) {
  if (ev.button !== 0 || ev.target.closest('.x, button, input, select, a')) return;
  const r = rectOf(el), dx = ev.clientX - r.l, dy = ev.clientY - r.t, head = ev.currentTarget;
  let moved = false, at = null;
  const move = e => {
    if (!moved && Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 3) return;
    moved = true; el.classList.add('dragging');
    at = place(el, e.clientX - dx, e.clientY - dy);
  };
  const up = e => {
    head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
    try { head.releasePointerCapture(e.pointerId); } catch { }
    el.classList.remove('dragging');
    if (moved && at) { const s = sc(); Prefs.saveWin(wins.get(el).id, { x: +(at.x / s).toFixed(1), y: +(at.y / s).toFixed(1) }); wins.get(el).auto = false; }
  };
  try { head.setPointerCapture(ev.pointerId); } catch { }
  head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
}

export function reset(el) { Prefs.saveWin(wins.get(el).id, null); unplace(el); wins.get(el).auto = false; }
export function resetAll() { Prefs.clearWins(); for (const [el, w] of wins) { unplace(el); w.auto = false; } }
export const openList = () => order.filter(isOpen).map(el => wins.get(el).id);
export const top = () => { for (let i = order.length - 1; i >= 0; i--) if (isOpen(order[i])) return order[i]; return null; };
// positions for tests: { id: { x, y, w, h, z } } of every open window, in viewport pixels
export function state() { const o = {}; for (const [el, w] of wins) if (isOpen(el)) { const r = rectOf(el); o[w.id] = { x: Math.round(r.l), y: Math.round(r.t), w: Math.round(r.w), h: Math.round(r.h), z: +el.style.zIndex || Z0, saved: !!Prefs.winPos(w.id) }; } return o; }

export function init() {
  // several windows can open in one tick (the pawnbroker opens with your bag): place them in the order they opened,
  // each one against the windows that were there before it
  const mo = new MutationObserver(list => {
    const opening = [];
    for (const m of list) { const el = m.target, was = (m.oldValue || '').split(/\s+/).includes('hidden'), now = !isOpen(el); if (was && !now) { if (!opening.includes(el)) opening.push(el); } else if (!was && now) closed(el); }
    const later = new Set(opening);
    for (const el of opening) { later.delete(el); if (isOpen(el)) opened(el, later); }
  });
  for (const el of document.querySelectorAll('.panel')) {
    wins.set(el, { id: el.id.replace(/^panel-/, ''), auto: false });
    mo.observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    el.addEventListener('pointerdown', () => focus(el), true);
    const head = el.querySelector('header');
    if (head) { head.addEventListener('pointerdown', ev => dragStart(el, ev)); head.addEventListener('dblclick', ev => { if (!ev.target.closest('.x')) reset(el); }); head.title = ''; }
    if (isOpen(el)) opened(el);
  }
  addEventListener('resize', () => { for (const el of wins.keys()) if (isOpen(el) && el.style.left) { const r = rectOf(el); place(el, r.l, r.t); } });
}
