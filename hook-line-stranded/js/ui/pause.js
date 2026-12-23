// Pause and settings.
import { h, key } from './dom.js';
export function openPause(ctx, ui) {
  const s = ctx.state.data.settings, title = ctx.mode === 'title'; let sure = false;
  const slider = (label, k, min, max, fmt) => {
    const out = h('output', '', fmt(s[k])), inp = h('input', { type: 'range', min: String(min), max: String(max), step: '0.05', 'aria-label': label });
    inp.value = s[k]; const paint = () => inp.style.setProperty('--at', `${(inp.value - min) / (max - min) * 100}%`); paint();
    inp.addEventListener('input', () => { s[k] = +inp.value; out.textContent = fmt(s[k]); paint(); ctx.events.emit('settings', { ...s }); ctx.state.save(); });
    return h('label', 'set', h('span', '', label), inp, out);
  };
  const pct = v => `${Math.round(v * 100)}%`;
  ui.openPanel({
    id: 'pause', title: title ? 'Settings' : 'Paused', className: 'p-pause', keepMode: title,
    render(body) {
      const q = v => h('button', { class: s.quality === v ? 'on' : '', 'aria-pressed': String(s.quality === v), onclick() { s.quality = v; ctx.pipeline?.setQuality?.(v); ctx.events.emit('settings', { ...s }); ctx.state.save(); ui.refresh(); } }, v === 'high' ? 'Beautiful' : 'Fast');
      const keys = [['W A S D', 'Walk (Shift to run)'], ['Mouse', 'Look, hold to cast and reel'], ['A / D', 'Lean the rod in a fight'], ['Q', 'Reel in'], ['E', 'Talk, use'], ['R', 'Change bait'], ['I', 'Cooler and tackle'], ['J', 'Field guide']];
      if (ctx.state.data.phase === 2) keys.push(['B', 'Shipyard'], ['M', 'Chart'], ['T', 'Tournaments']);
      body.append(
        h('div', 'sets', slider('Sound', 'volume', 0, 1, pct), slider('Music', 'music', 0, 1, pct), slider('Look speed', 'sens', 0.2, 2.5, v => `${(+v).toFixed(2)}×`),
          h('div', 'set', h('span', '', 'Picture'), h('div', 'seg', q('high'), q('low')))),
        ui.touch ? '' : h('dl', 'keys', keys.map(([k, t]) => h('div', '', h('dt', '', k.length > 3 && k.includes(' ') && k !== 'A / D' ? k.split(' ').map(key) : key(k)), h('dd', '', t)))),
        h('div', 'pause-foot',
          title ? null : h('button', { class: 'btn primary', onclick: () => ui.closePanel() }, 'Back to fishing'),
          title ? null : h('button', { class: 'btn', onclick() { ctx.state.save(); ui.closePanel(false); ctx.fishing?.cancel?.(); ctx.events.emit('game:title'); } }, 'Title screen'),
          h('button', { class: 'btn ' + (sure ? 'danger' : 'quiet'), onclick() { if (!sure) { sure = true; ui.refresh(); return; } ctx.state.reset(); ui.closePanel(false); ctx.fishing?.cancel?.(); ctx.events.emit('game:title'); if (title) { ctx.mode = ''; ctx.setMode('title'); } ui.toast('Save erased'); } }, sure ? 'Really erase everything?' : 'Erase save')));
    },
  });
}
