// Aisle of the Damned: the order wheel and everything the marks look like on the screen. The rules are js/orders.js.
//
// The wheel opens three ways:
//   held    the middle button held still (js/cam-input.js decides, a drag turns the camera), the key held down, or a finger
//           held on the world: move toward a slice, let go to choose, let go in the middle to cancel
//   open    a tap on the key, or the Orders button on a phone: it stays, and a click or tap chooses
// A quick click of the middle button does without it: attack this enemy, or everybody move to this spot (G.orders.quick).
// Esc closes it either way, and nothing it does touches your target or your own attack.
import { SLICES, sliceAt } from './orders.js';
import * as Keys from './ui-keys.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R0 = 50, R1 = 142, TAP = 260;      // the wheel in its own units (300 wide); a key let go this soon (ms) was a tap
const INK = '#1a0d06';
// Every order has a shape of its own as well as a colour: a diamond, a padlock, a barred disc, a triangle ...
const LOOK = {
  attack: { col: '#e8402e', back: 'M12 .8 23.2 12 12 23.2 .8 12Z', glyph: '<path d="M7.6 7.6l8.8 8.8M16.4 7.6l-8.8 8.8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M6.6 14.6l2.8 2.8M17.4 14.6l-2.8 2.8" stroke="#ffd9a0" stroke-width="2" stroke-linecap="round"/>' },
  cc: { col: '#6d5cf0', back: 'M3 10.2H21V22.4H3Z', glyph: '<path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="#1a0d06" stroke-width="5"/><path d="M7 10.4V7a5 5 0 0 1 10 0v3.4" fill="none" stroke="#d6d0ff" stroke-width="2.6"/><circle cx="12" cy="15" r="2.1" fill="#fff"/><path d="M12 15v4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' },
  leave: { col: '#f2c53a', back: 'M12 1.2A10.8 10.8 0 1 1 11.99 1.2Z', glyph: '<path d="M6 12h12" stroke="#2a1606" stroke-width="4.4" stroke-linecap="round"/>' },
  plan: { col: '#2f8f5a', back: 'M3 2.6H21V17H13L8 22.4V17H3Z', glyph: '<path d="M9 7.6c.6-3.200 6.200-2.700 5.700.6-.3 1.900-2.700 1.900-2.700 3.800" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/><circle cx="12" cy="14.600" r="1.300" fill="#fff"/>' },
  interrupt: { col: '#ff8a1e', back: 'M12 1.4 23.4 22H.6Z', glyph: '<path d="M13.4 7.4 9.2 14h3.2l-1.4 5.4 5-7h-3.4l1.6-5Z" fill="#fff"/>' },
  gather: { col: '#1fa998', back: 'M12 23.4C7 17 3.4 13.4 3.4 9.2a8.6 8.6 0 0 1 17.2 0C20.6 13.4 17 17 12 23.4Z', glyph: '<path d="M9.2 14V5.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M9.6 5.2 16 7.4 9.6 10Z" fill="#fff"/>' },
  back: { col: '#b0713a', back: 'M4 1.4H20Q22.6 1.4 22.6 4V20Q22.6 22.6 20 22.6H4Q1.4 22.6 1.4 20V4Q1.4 1.4 4 1.4Z', glyph: '<path d="M17.4 17.4V12a4.4 4.4 0 0 0-4.4-4.4H8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M9.8 3.6 5 7.7l4.8 4.1Z" fill="#fff"/>' },
  defend: { col: '#3f9a3c', back: 'M12 .9 21.8 4.4V11.4C21.8 17.4 17.6 21.4 12 23.4 6.400 21.4 2.200 17.4 2.200 11.4V4.4Z', glyph: '<path d="M12 6v11M7 11h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' },
  clear: { col: '#7b6f66', back: 'M12 1.2A10.8 10.8 0 1 1 11.99 1.2Z', glyph: '<path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>' },
};
const paint = id => { const l = LOOK[id]; return `<path d="${l.back}" fill="${l.col}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>${l.glyph}`; };
/** The symbol of an order, as inline SVG. */
export const icon = (id, cls = '') => `<svg class="oicon ${cls}" viewBox="-1 -1 26 26" fill="none" aria-hidden="true">${paint(id)}</svg>`;
const SAY = { attack: 'Marked: attack', cc: 'Marked: crowd control', leave: 'Marked: leave alone' };
/** What stands over a marked enemy's name, and in front of it in the target frame. */
export function badge(G, e) {
  const o = G.orders.of(e); if (!o) return '';
  return `<i class="omark" title="${esc(o.kind ? SAY[o.kind] : 'Interrupt this')}">${o.kind ? icon(o.kind) : ''}${o.stop ? icon('interrupt', o.kind ? 'small' : '') : ''}</i>`;
}
/** The marks on the minimap, on top of its dots. Far ones wait at the rim. */
const paths = {};
export function minimap(cx, G, dirOf, scale, R) {
  const draw = (id, x, z) => {
    const dx = x - G.hero.x, dz = z - G.hero.z, [sx, sy] = dirOf(dx, dz), l = Math.min(R - 7, Math.hypot(dx, dz) * scale), k = 0.62;
    cx.save(); cx.translate(sx * l, sy * l); cx.scale(k, k); cx.translate(-12, -12); const p = paths[id] ||= new Path2D(LOOK[id].back);
    cx.lineJoin = 'round'; cx.lineWidth = 5; cx.strokeStyle = '#000'; cx.stroke(p); cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke(p); cx.fillStyle = LOOK[id].col; cx.fill(p);
    if (id === 'cc') { cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.beginPath(); cx.arc(12, 9, 5, Math.PI, 0); cx.stroke(); }
    if (id === 'leave') { cx.lineWidth = 4; cx.strokeStyle = '#2a1606'; cx.beginPath(); cx.moveTo(6, 12); cx.lineTo(18, 12); cx.stroke(); }
    cx.restore();
  };
  for (const s of G.orders.spots) draw('gather', s.x, s.z);
  for (const m of G.orders.marks) if (m.ent?.alive) draw(m.kind, m.ent.x, m.ent.z);
}

// ---------------------------------------------------------------- the wheel
const at = (r, a) => [r * Math.sin(a), -r * Math.cos(a)].map(v => v.toFixed(2)).join(' ');
function drawing() {
  const n = SLICES.length, half = Math.PI / n;
  const slices = SLICES.map((s, i) => {
    const a = i * 2 * half, [x, y] = [Math.sin(a) * 99, -Math.cos(a) * 99], two = s.words.length > 1, top = y - (two ? 27 : 22);
    return `<g class="ws" data-i="${i}" role="menuitem"><path class="wp" d="M${at(R0, a - half)} L${at(R1, a - half)} A${R1} ${R1} 0 0 1 ${at(R1, a + half)} L${at(R0, a + half)} A${R0} ${R0} 0 0 0 ${at(R0, a - half)}Z"/>
      <svg x="${x - 16.5}" y="${top - 3}" width="33" height="33" viewBox="-1 -1 26 26" fill="none">${paint(s.id)}</svg>
      <text x="${x}" y="${top + 42}">${s.words.map((w, k) => `<tspan x="${x}" ${k ? 'dy="12"' : ''}>${esc(w)}</tspan>`).join('')}</text></g>`;
  }).join('');
  return `<svg viewBox="-150 -150 300 300" role="menu" aria-label="Orders"><defs>
    <radialGradient id="wpaper" gradientUnits="userSpaceOnUse" r="142"><stop offset=".3" stop-color="#d9c08f"/><stop offset=".7" stop-color="#f3e6c6"/><stop offset="1" stop-color="#dcc597"/></radialGradient>
    <radialGradient id="wgold" gradientUnits="userSpaceOnUse" r="142"><stop offset=".35" stop-color="#ffd668"/><stop offset="1" stop-color="#fff3b8"/></radialGradient>
    <linearGradient id="wbrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e2a0"/><stop offset=".25" stop-color="#b98a3c"/><stop offset=".48" stop-color="#f3cf78"/><stop offset=".7" stop-color="#7a531c"/><stop offset="1" stop-color="#d9ad58"/></linearGradient>
    <radialGradient id="whub"><stop offset="0" stop-color="#3a281a"/><stop offset="1" stop-color="#150d08"/></radialGradient></defs>
    <circle r="146" fill="none" stroke="#000" stroke-width="8"/>${slices}
    <circle r="144.500" fill="none" stroke="url(#wbrass)" stroke-width="5"/><circle r="${R0 - 2}" fill="url(#whub)" stroke="#000" stroke-width="6"/><circle r="${R0 - 2}" fill="none" stroke="url(#wbrass)" stroke-width="3.500"/>
    <path class="whand" d="M0 -46 l7 -9 l-14 0Z"/></svg><div class="whub"></div>`;
}

/**
 * o: { G, canvas, look(x, y) -> { foe, friend, x, z } what is under a point, can() may it open now, scale() of the interface, sound(id, o) }
 */
export function init({ G, canvas, look, can, scale = () => 1, sound = () => { } }) {
  const el = document.createElement('div'); el.id = 'wheel'; el.hidden = true; el.innerHTML = drawing(); document.body.appendChild(el);
  const svg = el.querySelector('svg'), hub = el.querySelector('.whub'), hand = el.querySelector('.whand'), parts = [...el.querySelectorAll('.ws')];
  let on = null, what = null, pick = -1, cx = 0, cy = 0, ox = 0, oy = 0, key = null, size = 300, why = [], wasAt = 0;
  const cleanFoe = e => (e?.alive && e.team !== G.hero.team && ['monster', 'agent', 'bot'].includes(e.kind) ? e : null);
  /** What an order from here would be about: what the pointer is on, else your target. */
  function about(seen) {
    const t = G.target?.alive ? G.target : null, f = seen?.friend || (t?.kind === 'ally' && t.partyId != null ? { id: t.partyId, name: t.name } : null);
    return { foe: cleanFoe(seen?.foe) || cleanFoe(t), friend: f, x: seen?.x, z: seen?.z };
  }
  function words() {
    const s = SLICES[pick], foe = what.foe?.name, mark = what.foe && G.orders.of(what.foe);
    if (!s) return `<b>${esc(foe || what.friend?.name || 'Orders')}</b><small>${on === 'open' ? 'Pick one' : 'Let go: cancel'}</small>`;
    if (why[pick]) return `<small class="no">${esc(why[pick])}</small>`;
    const [a, b] = { attack: ['Attack', foe], cc: ['Hold', foe], interrupt: ['Interrupt', foe], leave: ['Leave alone', foe], gather: ['Gather', 'at this spot'], back: ['Fall back', 'to you'], defend: ['Defend', what.friend?.name || 'you'], clear: ['Clear', mark ? foe : 'all marks'], plan: ['Ask the group', 'What now?'] }[s.id];
    return `<small>${esc(a)}</small><b>${esc(b)}</b>`;
  }
  function show() {
    parts.forEach((p, i) => { p.classList.toggle('on', i === pick); p.classList.toggle('off', !!why[i]); });
    const h = words(); if (hub._h !== h) { hub.innerHTML = h; hub._h = h; }
    hand.style.display = pick < 0 ? 'none' : ''; if (pick >= 0) hand.setAttribute('transform', `rotate(${pick * 360 / SLICES.length})`);
  }
  const dead = () => 34 * size / 300;
  function aim(dx, dy) { const i = sliceAt(dx, dy, dead()); if (i !== pick) { pick = i; if (i >= 0) sound('ui_hover'); show(); } }
  function open(how, x, y, seen) {
    if (on || !can()) return false;
    on = how; what = about(seen); why = SLICES.map(s => G.orders.cannot(s.id, what)); pick = -1; ox = oy = 0; wasAt = performance.now();
    size = Math.min(300 * scale(), innerWidth - 16, innerHeight - 16);
    cx = Math.max(size / 2 + 6, Math.min(innerWidth - size / 2 - 6, x)); cy = Math.max(size / 2 + 6, Math.min(innerHeight - size / 2 - 6, y));
    svg.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px`; hub.style.cssText = `left:${cx}px;top:${cy}px;font-size:${12 * size / 300}px;width:${86 * size / 300}px`;
    el.hidden = false; el.classList.toggle('open', how === 'open'); canvas.classList.add('ordering'); show(); sound('ui_tick'); return true;
  }
  function close() { if (!on) return; on = null; key = null; el.hidden = true; canvas.classList.remove('ordering'); }
  function choose() {
    const s = SLICES[pick], w = what; close(); if (!s) return null;
    const r = G.orders.give(s.id, w); if (r.ok) sound('ui_pick'); return s.id;
  }
  const stay = () => { on = 'open'; el.classList.add('open'); show(); };
  const middle = () => [innerWidth / 2, innerHeight / 2];

  const W = {
    get on() { return !!on; }, get how() { return on; }, get pick() { return SLICES[pick]?.id || null; }, get about() { return what; }, can, look,
    /** The middle button (js/cam-input.js): seen is what was under the pointer when it went down. */
    hold: (x, y, seen) => open('held', x, y, seen),
    /** The mouse moved this much while the wheel is up. */
    move(dx, dy) {
      ox += dx; oy += dy; const l = Math.hypot(ox, oy), most = size * 0.42; if (l > most) { ox *= most / l; oy *= most / l; }      // back to the middle is never far
      aim(ox, oy);
    },
    release: () => choose(), cancel: close,
    /** The middle button was only clicked. */
    click(seen) { if (on || !can()) return; const r = G.orders.quick({ foe: cleanFoe(seen?.foe), x: seen?.x, z: seen?.z }); if (r.ok) sound('ui_pick'); },
    key(ev, x, y) { if (on) { if (on === 'open') close(); return; } if (open('held', x, y, look(x, y))) key = ev.code || ev.key; },
    /** The Orders button: about your target, and the ground at your feet. */
    button() { if (on) { close(); return; } open('open', ...middle(), { x: G.hero?.x, z: G.hero?.z }); },
    place: () => ({ x: cx, y: cy, size }),
    // checks: where a slice is on the screen
    spot(id) { const a = SLICES.findIndex(s => s.id === id) * 2 * Math.PI / SLICES.length; return [cx + Math.sin(a) * size * 0.33, cy - Math.cos(a) * size * 0.33]; },
  };
  addEventListener('keyup', ev => { if (key == null || (ev.code || ev.key) !== key) return; key = null; if (on !== 'held') return; if (pick < 0 && performance.now() - wasAt < TAP) stay(); else choose(); }, true);
  addEventListener('keydown', ev => {
    if (!on) return; const eat = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    if (ev.key === 'Escape') { eat(); close(); return; }
    if (on !== 'open') return;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { eat(); const n = SLICES.length; pick = pick < 0 ? 0 : (pick + (ev.key === 'ArrowRight' ? 1 : n - 1)) % n; show(); }
    else if (ev.key === 'Enter') { eat(); choose(); }
  }, true);
  addEventListener('blur', close);
  // it stays open: the whole screen is its own until something is picked, so no click falls through to the world
  el.addEventListener('pointermove', ev => { if (on === 'open') aim(ev.clientX - cx, ev.clientY - cy); });
  el.addEventListener('mousedown', ev => { ev.preventDefault(); ev.stopPropagation(); });
  el.addEventListener('contextmenu', ev => { ev.preventDefault(); close(); });
  el.addEventListener('click', ev => { ev.stopPropagation(); if (on !== 'open') return; const dx = ev.clientX - cx, dy = ev.clientY - cy; aim(dx, dy); if (Math.hypot(dx, dy) > size * 0.56) pick = -1; choose(); });

  // ---- a finger held on the world: the same wheel, about what is under the finger
  let touch = null;
  const drop = () => { clearTimeout(touch?.timer); touch = null; };
  canvas.addEventListener('touchstart', ev => {
    drop(); if (ev.touches.length !== 1 || on) return; const t = ev.touches[0], x = t.clientX, y = t.clientY;
    touch = { x, y, up: false, timer: setTimeout(() => { if (touch && open('held', x, y, look(x, y))) { touch.up = true; navigator.vibrate?.(12); } }, 420) };
  }, { passive: true });
  canvas.addEventListener('touchmove', ev => {
    if (!touch) return; const t = ev.touches[0];
    if (touch.up) { ev.preventDefault(); if (on === 'held') aim(t.clientX - touch.x, t.clientY - touch.y); } else if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 10) drop();
  }, { passive: false });
  canvas.addEventListener('touchend', ev => { if (touch?.up) { ev.preventDefault(); if (on === 'held') { if (pick < 0) stay(); else choose(); } } drop(); }, { passive: false });
  canvas.addEventListener('touchcancel', () => { if (touch?.up) close(); drop(); });

  const btn = document.createElement('button'); btn.id = 'btn-orders'; btn.type = 'button'; btn.title = 'Orders to your group. You can also hold a finger on an enemy or a spot.'; btn.setAttribute('aria-label', 'Orders to your group');
  btn.innerHTML = icon('attack') + '<span>Orders</span>'; btn.onclick = () => W.button(); document.getElementById('hud')?.appendChild(btn);
  const name = () => { btn.title = `Orders to your group (${Keys.pretty(Keys.keysOf('orders')[0]) || 'no key'}). You can also hold a finger on an enemy or a spot.`; }; name(); Keys.onChange(name);
  G.orders.onOrder = o => { if (!o.mine) sound('ui_confirm', { gain: 0.45 }); };
  return W;
}
