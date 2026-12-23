// Title screen over the live island.
import { h } from './dom.js';
import { logo } from './logo.js';
import { locationInfo } from '../data/islands.js';
import { fmtMoney } from '../core/util.js';

export function createTitle(ctx, ui) {
  const el = h('div', 'title'); let asking = false;
  const start = async fresh => {
    ui.veil(true); await new Promise(r => setTimeout(r, 420));
    const off = ctx.events.on('game:started', () => { off(); show(false); setTimeout(() => ui.veil(false), 450); ui.relock(); });
    ctx.events.emit('game:start', { fresh });
  };
  const item = (label, sub, fn, cls = '') => h('button', { class: 'title-item ' + cls, onclick: () => { ctx.events.emit('sfx', { name: 'ui_click' }); fn(); } }, h('b', '', label), sub ? h('small', '', sub) : null);
  function draw() {
    const d = ctx.state.data, has = ctx.state.hasSave;
    el.innerHTML = '';
    const menu = asking
      ? h('nav', 'title-menu', h('p', 'title-ask', 'Start over? Your catch, tackle and money go back to the sea.'),
        item('Keep my save', '', () => { asking = false; draw(); }, 'first'), item('Start over', '', () => start(true)))
      : h('nav', 'title-menu',
        has ? item('Continue', `${locationInfo(d.island).name}, ${fmtMoney(d.money)}, ${Object.keys(d.log).length} species logged`, () => start(false), 'first') : item('Wash ashore', 'Start a new game', () => start(true), 'first'),
        has ? item('New game', '', () => { asking = true; draw(); }) : null,
        item('Field guide', '', () => ui.openGuide()),
        item('Settings', '', () => ui.openPause()));
    el.append(h('div', 'title-scrim'), h('div', 'title-col', h('div', { class: 'title-logo', html: logo() }), h('p', 'title-line', 'One bent pole. Five islands. A very large ocean.'), menu));
  }
  // slide the island out from behind the lettering
  let framed = '';
  function frame(on) {
    const c = ctx.camera, w = ctx.canvas.clientWidth, hh = ctx.canvas.clientHeight, k = on && w > hh * 1.1 ? `${w}x${hh}` : '';
    if (k === framed) return; framed = k;
    if (k) c.setViewOffset(w, hh, Math.round(-w * 0.17), 0, w, hh); else c.clearViewOffset();
  }
  function show(on) { el.classList.toggle('on', on); if (on) { asking = false; draw(); } }
  ctx.events.on('mode', ({ mode, prev }) => { if (mode === 'title') show(true); else if (prev === 'title') show(false); });
  return { el, update() { frame(ctx.mode === 'title' || (ui.panelOpen && el.classList.contains('on'))); } };
}
