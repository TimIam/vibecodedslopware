// Thumbs: a stick on the left, look on the right, one big rod button. Drives the same input as mouse and keys.
import { h, icon } from './dom.js';
export function createTouch(ctx, ui) {
  const knob = h('i'), stick = h('div', 'stick', knob), zoneL = h('div', 'zone l', stick), zoneR = h('div', 'zone r');
  const rod = h('button', 'tb rod', 'Cast'), use = h('button', 'tb use', 'Use'), back = h('button', 'tb back', 'Reel in'), skip = h('button', { class: 'tb skip', hidden: true, onclick: () => tap('Enter') }, 'Skip');
  const top = h('div', 'tb-top', h('button', { class: 'tb s', 'aria-label': 'Cooler', onclick: () => ui.openCooler() }, icon('cooler')), h('button', { class: 'tb s', 'aria-label': 'Field guide', onclick: () => ui.openGuide() }, icon('book')), h('button', { class: 'tb s', 'aria-label': 'Pause', onclick: () => ui.openPause() }, icon('pause')));
  // the Open Blue has more to press
  const tap = c => { I.setKey(c, true); I.setKey(c, false); }, I = ctx.input;
  const seaKey = (l, c) => h('button', { class: 'tb s w', onclick: () => tap(c) }, l), yard = seaKey('Build', 'KeyB'), chart = seaKey('Chart', 'KeyM'), cups = seaKey('Cups', 'KeyT'), port = seaKey('Harbour', 'KeyF'), seaRow = h('div', 'tb-sea', yard, chart, cups, port);
  const el = h('div', 'touchpad', zoneL, zoneR, rod, use, back, skip, top, seaRow);
  if (!ui.touch) return { el: h('div', 'off'), update() {} };
  const set = (x, y) => { I.setKey('KeyW', y < -0.3); I.setKey('KeyS', y > 0.3); I.setKey('KeyA', x < -0.3); I.setKey('KeyD', x > 0.3); I.setKey('ShiftLeft', Math.hypot(x, y) > 0.97 && y < 0); };
  let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
  const cap = (e, el_) => { e.preventDefault(); try { el_.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } };
  zoneL.addEventListener('pointerdown', e => { if (sid !== null) return; cap(e, zoneL); const b = zoneL.getBoundingClientRect(); sid = e.pointerId; sx = e.clientX; sy = e.clientY; stick.style.left = sx - b.left + 'px'; stick.style.top = sy - b.top + 'px'; stick.classList.add('on'); });
  zoneL.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; let x = (e.clientX - sx) / 52, y = (e.clientY - sy) / 52; const n = Math.max(1, Math.hypot(x, y)); x /= n; y /= n; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; set(x, y); });
  const endL = e => { if (e.pointerId !== sid) return; sid = null; stick.classList.remove('on'); stick.style.left = stick.style.top = knob.style.transform = ''; set(0, 0); };
  zoneL.addEventListener('pointerup', endL); zoneL.addEventListener('pointercancel', endL);
  zoneR.addEventListener('pointerdown', e => { if (lid !== null) return; cap(e, zoneR); lid = e.pointerId; lx = e.clientX; ly = e.clientY; });
  zoneR.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; I.addLook((e.clientX - lx) * 2.6, (e.clientY - ly) * 2.2); lx = e.clientX; ly = e.clientY; });
  const endR = e => { if (e.pointerId === lid) lid = null; }; zoneR.addEventListener('pointerup', endR); zoneR.addEventListener('pointercancel', endR);
  const hold = (b, on, off) => { b.addEventListener('pointerdown', e => { cap(e, b); b.classList.add('down'); on(); }); const up = () => { if (b.classList.contains('down')) { b.classList.remove('down'); off?.(); } }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
  hold(rod, () => I.setMouse(0, true), () => I.setMouse(0, false));
  hold(use, () => I.setKey('KeyE', true), () => I.setKey('KeyE', false));
  hold(back, () => I.setKey('KeyQ', true), () => I.setKey('KeyQ', false));
  ctx.events.on('mode', ({ mode }) => { if (['menu', 'catch', 'title', 'build'].includes(mode)) { set(0, 0); I.setMouse(0, false); I.setKey('KeyE', false); I.setKey('KeyQ', false); sid = lid = null; } });
  let prompt = ''; ctx.events.on('prompt', ({ text }) => { prompt = text || ''; });
  const NAME = { idle: 'Cast', charging: 'Let go', flying: 'Casting', waiting: 'Hook', nibble: 'Hook', bite: 'Hook!', fight: 'Reel' };
  return {
    el,
    update() {
      const m = ctx.mode, s = ctx.fishing?.hud?.state || 'idle', on = ['walk', 'fish', 'sail'].includes(m) && !ui.panelOpen;
      el.classList.toggle('on', on); if (!on) return;
      const t = NAME[s] || 'Cast'; if (rod.textContent !== t) rod.textContent = t;
      rod.classList.toggle('hot', s === 'bite'); rod.hidden = m === 'sail'; back.hidden = m !== 'fish' || s === 'fight'; top.hidden = m === 'fish';
      const voyage = !!ctx.sea?.voyage, open = ctx.world?.current?.id === 'open' && !voyage; skip.hidden = !voyage; seaRow.hidden = !open || m === 'fish'; port.hidden = !ctx.sea?.dock || m !== 'sail'; cups.hidden = m !== 'walk' && !port.hidden; // Harbour takes its place when docking
      use.hidden = voyage || ctx.fishing?.hud?.state === 'charging' || !(m === 'sail' || (m === 'walk' && prompt)); use.classList.toggle('solo', m === 'sail'); const u = m === 'sail' ? 'Stop' : 'Use'; if (use.textContent !== u) use.textContent = u;
    },
  };
}
