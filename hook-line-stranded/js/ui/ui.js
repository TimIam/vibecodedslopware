// The interface. Panels, toasts and fades are the shared API (docs/CONTRACT.md); each screen has its own file.
import { h, icon, key, isTouch } from './dom.js';
import { clamp } from '../core/util.js';
import { createStudio } from './studio.js';
import { createHud } from './hud.js';
import { createCatchCard } from './catchcard.js';
import { createTitle } from './title.js';
import { createTouch } from './touch.js';
import { openShop } from './shop.js';
import { openPassage } from './passage.js';
import { openCooler } from './cooler.js';
import { openGuide } from './guide.js';
import { openPause } from './pause.js';

const PLAY = ['walk', 'fish', 'sail'];

export function createUI(ctx) {
  const root = document.getElementById('ui'), ev = ctx.events;
  root.classList.toggle('touch', isTouch());
  const veilText = h('b', '', 'Reading the tide…'), veilFill = h('em'), veilBar = h('i', '', veilFill);
  const veil = h('div', 'veil', veilText, veilBar), toasts = h('div', { class: 'toasts', 'aria-live': 'polite' }), relock = h('div', 'relock', 'Click to look around');
  let panel = null;

  const api = {
    root, h, icon, key, touch: isTouch(),
    get panelOpen() { return !!panel; }, get panelId() { return panel?.id || null; },
    // { id, title, sub, lead, className, render(body, ui), onClose, keepMode, tick(dt) } -> close()
    openPanel(o) {
      if (panel) api.closePanel();
      const body = h('div', 'panel-body'), head = h('header', 'panel-head', o.lead,
        h('div', 'panel-title', h('h2', '', o.title || ''), o.sub ? h('p', '', o.sub) : null),
        h('div', 'panel-aside'),
        h('button', { class: 'panel-x', 'aria-label': 'Close', onclick: () => api.closePanel() }, icon('close')));
      const box = h('section', { class: 'panel ' + (o.className || ''), role: 'dialog', 'aria-label': o.title || o.id }, head, body);
      const p = { ...o, box, body, head, back: ctx.mode === 'menu' ? 'walk' : ctx.mode };
      root.append(box); panel = p; api.head = head.querySelector('.panel-aside');
      root.classList.add('has-panel');
      if (!o.keepMode) ctx.setMode('menu');
      ev.emit('sfx', { name: 'ui_open' });
      o.render?.(body, api);
      return () => { if (panel === p) api.closePanel(); };
    },
    refresh() {
      if (!panel) return;
      const at = [...panel.body.querySelectorAll('[data-scroll]')].map(e => [e.dataset.scroll, e.scrollTop]), top = panel.body.scrollTop;
      const focus = document.activeElement?.dataset?.focus;
      panel.body.innerHTML = ''; api.head.innerHTML = ''; panel.render?.(panel.body, api);
      panel.body.scrollTop = top; for (const [k, v] of at) { const e = panel.body.querySelector(`[data-scroll="${k}"]`); if (e) e.scrollTop = v; }
      if (focus) panel.body.querySelector(`[data-focus="${focus}"]`)?.focus({ preventScroll: true });
    },
    closePanel(restore = true) {
      if (!panel) return;
      const p = panel; panel = null; api.head = null; root.classList.remove('has-panel');
      p.box.classList.add('out'); setTimeout(() => p.box.remove(), 180);
      if (restore && !p.keepMode && ctx.mode === 'menu') { ctx.setMode(p.back); api.relock(); }
      p.onClose?.();
    },
    relock() { if (!api.touch && PLAY.includes(ctx.mode) && !ctx.input.locked && navigator.userActivation?.isActive) ctx.canvas.requestPointerLock?.()?.catch?.(() => {}); },
    toast(text, kind = '') {
      if (!text) return;
      const old = [...toasts.children].find(t => t.textContent === text && !t.classList.contains('out'));
      old?.remove(); while (toasts.children.length > 2) toasts.firstChild.remove();
      const t = h('div', 'toast ' + (kind || ''), text); toasts.append(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2400 + text.length * 25);
    },
    async fade(fn) {
      api.veil(true); await new Promise(r => setTimeout(r, 420));
      try { return await fn?.(); } finally { setTimeout(() => veil.classList.remove('on'), 60); }
    },
    veil(on) {
      // a fresh veil starts blank; the bar only appears if there turns out to be something to load
      if (on && !veil.classList.contains('on')) { veilText.textContent = 'Reading the tide…'; veilBar.classList.remove('on'); veilFill.style.width = '0'; }
      veil.classList.toggle('on', on);
    },
    openPause: () => openPause(ctx, api), openCooler: () => openCooler(ctx, api), openGuide: id => openGuide(ctx, api, id),
    studio: createStudio(ctx),
    update(dt, t) {
      const i = ctx.input, m = ctx.mode, esc = i.pressed('Escape');
      if (panel) {
        const same = { cooler: ['KeyI'], guide: ['KeyJ', 'KeyL'], pause: ['KeyP'] }[panel.id] || [];
        if (esc || same.some(c => i.pressed(c))) api.closePanel();
      } else if (PLAY.includes(m)) {
        const calm = m !== 'fish';
        if (esc || i.pressed('KeyP')) api.openPause();
        else if (calm && i.pressed('KeyI')) api.openCooler();
        else if (calm && (i.pressed('KeyJ') || i.pressed('KeyL'))) api.openGuide();
      }
      panel?.tick?.(dt, t);
      hud.update(dt, t); card.update(dt, t); title.update(dt, t); touch.update(dt, t);
      relock.classList.toggle('on', !api.touch && (m === 'walk' || m === 'sail') && !i.locked && !panel && !card.open && !ctx.fishing?.busy?.());
      api.studio.update();
    },
  };
  const hud = createHud(ctx, api), card = createCatchCard(ctx, api), title = createTitle(ctx, api), touch = createTouch(ctx, api);
  api.card = card;
  root.append(hud.el, touch.el, card.el, title.el, relock, toasts, veil);

  ev.on('toast', ({ text, kind }) => api.toast(text, kind));
  ev.on('loading:progress', ({ f, text }) => { veilBar.classList.add('on'); veilFill.style.width = `${Math.round(clamp(f) * 100)}%`; if (text) veilText.textContent = text; });
  ev.on('mode', ({ mode }) => {
    root.dataset.mode = mode;
    // someone else moved the game on (a voyage, travel): the open panel has nothing left to restore
    if (panel && !panel.keepMode && mode !== 'menu') api.closePanel(false);
  });
  ev.on('vendor:open', () => openShop(ctx, api));
  ev.on('passage:open', () => openPassage(ctx, api));
  // Esc while the mouse is captured never reaches the page: the browser just lets go of the mouse
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && PLAY.includes(ctx.mode) && !panel && !card.open) setTimeout(() => { if (PLAY.includes(ctx.mode) && !panel && !ctx.input.locked && document.hasFocus()) api.openPause(); }, 60); });
  return api;
}
