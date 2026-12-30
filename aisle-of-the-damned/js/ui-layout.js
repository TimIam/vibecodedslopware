// Where the pieces of the screen stand, and Edit UI, the mode to move them in (Esc, "Edit UI"). Tim: "drag and drop bars to
// change where all the locations of everything is", with a snap to grid that can be turned off.
//
// The stylesheets still say where a piece stands by itself. A moved one keeps that place and gets an offset on top (the CSS
// property `translate`, which nothing else in the HUD uses): it grows, wraps and makes room as before. The offset is kept as a
// part of the window (0..1), so it holds in another window size, and a moved piece is always kept whole on the screen.
// Phones have a layout of their own. The damage meter is the exception (`free`): its saved place is its upper left corner and
// js/ui-meter.js puts it there; it can be dragged at any time, not only in here.
import * as Prefs from './ui-prefs.js';

export const PIECES = [
  { id: 'me', name: 'You', sel: '#me', also: '#me-auras' },
  { id: 'party', name: 'Group', sel: '#party' },
  { id: 'target', name: 'Target', sel: '#targetbox' },
  { id: 'arrow', name: 'Quest arrow and boss', sel: '#topcenter' },
  { id: 'map', name: 'Minimap', sel: '#topright' },
  { id: 'quests', name: 'Objectives', sel: '#objectives' },
  { id: 'bar', name: 'Action bar', sel: '#actionbar' },
  { id: 'pet', name: 'Pet bar', sel: '#petbar', on: 'bar' },      // goes with the action bar, and stays on the screen when that one is at the top
  { id: 'cast', name: 'Cast bar', sel: '#castbar', also: '#recallbar, #ridebar, #siegetake' },
  { id: 'prompt', name: 'Hints', sel: '#prompt' },
  { id: 'menu', name: 'Menu and gold', sel: '#menubar' },
  { id: 'chat', name: 'Chat', sel: '#chat' },
  { id: 'meter', name: 'Damage meter', sel: '#meter', free: true },
];
export const STEP = 20, EDGE = 2;
const BY = Object.fromEntries(PIECES.map(p => [p.id, p])), media = q => globalThis.matchMedia?.(q) || { matches: false }, small = media('(max-width: 680px), (max-height: 510px)');
const $ = s => document.querySelector(s), size = () => { const ui = Prefs.ui.scale || 1; return { ui, W: innerWidth / ui, H: innerHeight / ui }; };
const kind = () => (small.matches ? 'small' : 'wide');
let live = null, box = null, before = null, drag = null, picked = null, timer = 0, watch = null, readers = new Set();

// ---------------------------------------------------------------- the sums, without a browser (tools/layout.test.mjs)
/** Kept whole on the screen; what is larger than the screen starts at its edge. */
export const inside = (v, len, max) => Math.max(EDGE, Math.min(v, max - len - EDGE));
/** To the nearest line of a grid that goes out from the middle of the screen: by its left edge, its middle or its right edge. */
export function snap(v, len, max, step = STEP) {
  let best = Infinity; for (const at of [v, v + len / 2, v + len]) { const d = Math.round((at - max / 2) / step) * step + max / 2 - at; if (Math.abs(d) < Math.abs(best)) best = d; }
  return v + best;
}
/** A saved layout with everything out of it that is no place. */
export function clean(o) {
  const out = {}; for (const [id, p] of Object.entries(o && typeof o === 'object' ? o : {})) if (BY[id] && Number.isFinite(p?.x) && Number.isFinite(p?.y) && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1) out[id] = { x: p.x, y: p.y };
  return out;
}

// ---------------------------------------------------------------- the places
const all = () => live || (live = clean(Prefs.get('uiLayout')?.[kind()]));
export const at = id => all()[id] || null;
export const moved = id => !!at(id);
function save() { Prefs.set('uiLayout', { ...(Prefs.get('uiLayout') || {}), [kind()]: { ...all() } }); }
function put(id, p) { if (p) all()[id] = p; else delete all()[id]; place(); for (const f of readers) f(id); }
/** One place, saved. null: back to where it stands by itself. */
export function set(id, p) { put(id, p); save(); }
export const onChange = f => { readers.add(f); };
/** How far an element was moved from its own place, in interface pixels. */
export const off = e => e?._off || [0, 0];
function shift(e, x, y) { const o = off(e); if (Math.abs(o[0] - x) < 0.25 && Math.abs(o[1] - y) < 0.25) return; e._off = [x, y]; e.style.translate = x || y ? `${x.toFixed(2)}px ${y.toFixed(2)}px` : ''; }
function rect(e) { if (!e) return null; const { ui } = size(), r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? { l: r.left / ui, t: r.top / ui, w: r.width / ui, h: r.height / ui } : null; }
export function place() {
  const { W, H } = size();
  for (const p of PIECES) {
    if (p.free) continue; const e = $(p.sel), a = at(p.id); along = p.on && moved(p.on); if (!e || !a && !e._off && !along) continue;
    let x = (a?.x || 0) * W, y = (a?.y || 0) * H; const r = rect(e);      // not on the screen now: the place it will have
    if (r && (a || along)) { const [ox, oy] = off(e), l = r.l - ox, t = r.t - oy; x = inside(l + x, r.w, W) - l; y = inside(t + y, r.h, H) - t; }
    shift(e, x, y); if (p.also) for (const o of document.querySelectorAll(p.also)) shift(o, x, y);
  }
}

// ---------------------------------------------------------------- Edit UI
export const editing = () => !!box && !box.hidden;
const BAR = `<b>Edit UI</b><p>Drag a piece to where you want it.</p><label><input type="checkbox" data-do="snap"><span>Snap to grid</span></label>
  <div><button type="button" data-do="reset">Reset all</button><button type="button" data-do="cancel">Cancel</button><button type="button" data-do="done" class="primary">Done</button></div><small>Arrow keys nudge the chosen piece. Right-click puts one back.</small>`;
function mount() {
  box = document.createElement('div'); box.id = 'uiedit'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Edit UI');
  box.innerHTML = `<div class="uegrid"></div><div class="ueboxes"></div><div class="uebar">${BAR}</div>`; document.body.append(box);
  const boxes = box.querySelector('.ueboxes'), bar = box.querySelector('.uebar'), tick = bar.querySelector('[data-do="snap"]');
  for (const p of PIECES) { const b = document.createElement('button'); b.type = 'button'; b.dataset.piece = p.id; b.innerHTML = `<span>${p.name}</span>`; b.setAttribute('aria-label', `${p.name}. Drag it, or move it with the arrow keys`); b.onfocus = () => choose(p.id); boxes.append(b); p.box = b; }
  tick.onchange = () => { Prefs.set('uiSnap', tick.checked); grid(); };
  bar.addEventListener('click', ev => { const what = ev.target.closest('button')?.dataset.do; if (what === 'reset') { live = {}; settle(); save(); } else if (what === 'cancel') { live = clean(before); settle(); save(); stop(); } else if (what === 'done') stop(); });
  box.addEventListener('contextmenu', ev => { ev.preventDefault(); const id = ev.target.closest('[data-piece]')?.dataset.piece; if (id) { set(id, null); draw(); } });
  box.addEventListener('pointerdown', ev => {
    ev.stopPropagation(); if (ev.button !== 0 || drag) return; const b = ev.target.closest('[data-piece]'), hold = !b && ev.target.closest('.uebar') && !ev.target.closest('button, label'); if (!b && !hold) return;
    ev.preventDefault(); if (b) { b.focus({ preventScroll: true }); choose(b.dataset.piece); }
    const r = rect(b || bar); drag = { id: b?.dataset.piece, x: ev.clientX, y: ev.clientY, l: r.l, t: r.t, w: r.w, h: r.h, pointer: ev.pointerId }; box.setPointerCapture(ev.pointerId); box.classList.add('dragging');
  });
  box.addEventListener('pointermove', ev => {
    if (!drag || ev.pointerId !== drag.pointer) return; const { ui, W, H } = size(); let l = drag.l + (ev.clientX - drag.x) / ui, t = drag.t + (ev.clientY - drag.y) / ui;
    if (!drag.id) { bar.style.left = inside(l, drag.w, W) + 'px'; bar.style.top = inside(t, drag.h, H) + 'px'; bar.style.translate = 'none'; return; }
    if (Prefs.get('uiSnap')) { l = snap(l, drag.w, W); t = snap(t, drag.h, H); }
    to(drag.id, l, t);
  });
  const end = () => { if (!drag) return; if (drag.id) save(); drag = null; box.classList.remove('dragging'); draw(); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end); box.addEventListener('lostpointercapture', end);
  addEventListener('keydown', key, true);
}
/** Its upper left corner to (l, t), in interface pixels, as far as the screen goes. */
function to(id, l, t) {
  const p = BY[id], e = $(p.sel), r = rect(e), { W, H } = size(); if (!r) return; l = inside(l, r.w, W); t = inside(t, r.h, H);
  const [ox, oy] = p.free ? [r.l, r.t] : off(e); put(id, { x: (l - r.l + ox) / W, y: (t - r.t + oy) / H }); draw();
}
function key(ev) {
  if (!editing() || $('.modal:not(.hidden)')) return;
  const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], inBar = ev.target.closest?.('.uebar');
  if (ev.key === 'Escape') { ev.preventDefault(); stop(); }
  else if (go && picked) { ev.preventDefault(); const r = rect($(BY[picked].sel)), n = ev.shiftKey ? 10 : 1; if (r) { to(picked, r.l + go[0] * n, r.t + go[1] * n); save(); } }
  else if (ev.key === 'Tab' || inBar && (ev.key === ' ' || ev.key === 'Enter')) { ev.stopPropagation(); return; }
  ev.stopImmediatePropagation();      // the game does nothing with keys while this is open
}
function choose(id) { picked = id; for (const p of PIECES) p.box.classList.toggle('on', p.id === id); }
function grid() { box.classList.toggle('snap', !!Prefs.get('uiSnap')); }
function settle() { place(); for (const f of readers) f(null); draw(); }
function draw() {
  if (!editing()) return;
  for (const p of PIECES) {
    const r = rect($(p.sel)), b = p.box; b.hidden = !r; if (!r) continue;
    b.style.cssText = `left:${r.l}px;top:${r.t}px;width:${r.w}px;height:${r.h}px;z-index:${Math.max(1, 900 - Math.round(r.w * r.h / 400))}`; b.classList.toggle('moved', moved(p.id));
  }
}
export function start() {
  const hud = $('#hud'); if (!hud || hud.classList.contains('hidden') || editing()) return false;
  if (!box) mount(); before = JSON.parse(JSON.stringify(all())); box.hidden = false; hud.classList.add('uiediting'); document.activeElement?.blur?.();
  box.querySelector('[data-do="snap"]').checked = !!Prefs.get('uiSnap'); box.querySelector('.uebar').style.cssText = ''; choose(null); grid(); settle(); clearInterval(timer); timer = setInterval(() => ($('#hud').classList.contains('hidden') ? stop() : drag || (place(), draw())), 200);
  return true;
}
export function stop() { if (!editing()) return; if (drag) { drag = null; save(); } box.hidden = true; box.classList.remove('dragging'); clearInterval(timer); $('#hud').classList.remove('uiediting'); document.activeElement?.blur?.(); settle(); }

export function init() {
  Prefs.onChange(k => { if (k === 'uiLayout' && !Prefs.get('uiLayout')) { live = {}; settle(); } });      // "back to the defaults" in Settings
  small.addEventListener?.('change', () => { live = null; settle(); }); addEventListener('resize', () => requestAnimationFrame(place)); setInterval(place, 500);
  if (globalThis.ResizeObserver) { watch = new ResizeObserver(place); for (const p of PIECES) { const e = !p.free && $(p.sel); if (e) watch.observe(e); } }      // the open chat, a longer list: before it is drawn
  place();
}
/** For tests. */
export const state = () => ({ editing: editing(), picked, at: { ...all() }, boxes: PIECES.filter(p => p.box && !p.box.hidden).map(p => p.id) });
