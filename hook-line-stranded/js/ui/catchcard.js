// The catch: a paper tag along a measuring board, under the fish you are holding.
import { h, icon, key } from './dom.js';
import { RARITY, JUNK_BY_ID } from '../data/fish.js';
import { fmtMoney, fmtKg, fmtLen, clamp } from '../core/util.js';
import { foodValue } from './cooler.js';

// tick spacing that keeps a sardine and an oarfish readable
export function ruler(m, { best } = {}) {
  const max = m * 1.18, step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].find(s => max / s <= 60) || 1, big = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2].find(s => max / s <= 9 && Math.abs(s / step - Math.round(s / step)) < 1e-6) || 2;
  let out = '';
  for (let i = 0; i * step <= max + 1e-9; i++) { const v = i * step, x = v / max * 100, b = Math.abs(v / big - Math.round(v / big)) < 1e-6; out += `<i style="left:${x}%" class="${b ? 'b' : ''}">${b && i && x < 97 ? `<span>${Math.round(v * 100)}</span>` : ''}</i>`; }
  return h('div', { class: 'ruler', html: out + (best ? `<u style="left:${clamp(best / max) * 100}%"><span>best</span></u>` : '') + `<b style="--x:${m / max * 100}%"></b>` });
}

export function createCatchCard(ctx, ui) {
  const el = h('div', 'catch'); let cur = null, wait = 0, up = 0, num = null;
  const act = a => {
    if (!cur || !up) return;
    if (a === 'keep' && ctx.state.data.cooler.length >= ctx.state.coolerCap()) { ui.toast('Cooler is full. Eat it or let it go.', 'bad'); return; }
    if (a === 'eat' && cur.catch.kind !== 'fish') return;
    cur = null; up = 0; el.classList.remove('on'); ctx.events.emit('catch:resolve', { action: a });
  };
  function draw({ catch: c, newSpecies, record }) {
    const r = RARITY[c.rarity] || RARITY.common, full = ctx.state.data.cooler.length >= ctx.state.coolerCap(), junk = c.kind !== 'fish', K = k => ui.touch ? '' : key(k);
    const prev = ctx.state.data.log[c.id];
    const mats = Object.entries(c.materials || {});
    el.innerHTML = ''; el.className = 'catch ' + (junk ? 'junk' : 'r-' + c.rarity); el.style.setProperty('--r', r.color);
    num = { kg: h('b'), m: h('b'), c };
    el.append(h('div', 'tag',
      newSpecies ? h('span', 'stamp', 'New species') : record ? h('span', 'stamp', 'Personal best') : null,
      h('div', 'tag-main',
        h('div', 'tag-name', h('h2', '', c.name), h('p', '', junk ? null : h('i', '', c.sci || ''), junk ? c.blurb || JUNK_BY_ID[c.id]?.blurb : h('em', '', r.label), junk || !c.quality ? null : h('span', '', c.quality + ' one'))),
        h('dl', 'tag-nums', junk ? null : h('div', '', h('dt', '', 'Weight'), h('dd', '', num.kg)), junk ? null : h('div', '', h('dt', '', 'Length'), h('dd', '', num.m)), h('div', '', h('dt', '', 'Worth'), h('dd', '', h('b', '', fmtMoney(c.value)))))),
      junk ? (mats.length ? h('p', 'tag-mats', 'Salvaged ', mats.map(([k, n]) => h('span', '', icon(k), `${n} ${k}`))) : null) : ruler(c.m, { best: !newSpecies && !record && prev?.m > c.m && prev.m / (c.m * 1.18) < 1 ? prev.m : 0 }),
      junk ? null : h('p', 'tag-blurb', c.blurb || '')),
      h('div', 'acts',
        h('button', { class: 'btn primary', disabled: full, onclick: () => act('keep') }, K('E'), full ? 'Cooler full' : junk ? 'Keep it' : 'Keep'),
        junk ? null : h('button', { class: 'btn', onclick: () => act('eat') }, K('F'), `Eat, +${foodValue(c)} food`),
        h('button', { class: 'btn', onclick: () => act('release') }, K('R'), junk ? 'Throw it back' : 'Let it go')));
  }
  ctx.events.on('fishing:landed', p => { cur = p; wait = p.catch.rarity === 'legendary' ? 1.9 : 1.2; up = 0; });
  ctx.events.on('catch:refused', ({ catch: c }) => { if (ctx.mode === 'catch') { cur = { catch: c }; up = 0; wait = 0.05; } });
  ctx.events.on('mode', ({ mode, prev }) => { if (prev === 'catch' && mode !== 'menu') { cur = null; up = 0; el.classList.remove('on'); } });
  return {
    el, get open() { return up > 0; },
    update(dt) {
      if (!cur) return;
      if (!up) {
        if ((wait -= dt) > 0) return;
        if (ctx.mode !== 'catch') { cur = null; return; }
        draw(cur); up = 1e-4; void el.offsetWidth; el.classList.add('on'); return;
      }
      up += dt; const k = 1 - Math.pow(1 - clamp((up - 0.25) / 0.9), 3);
      num.kg.textContent = fmtKg(num.c.kg * k); num.m.textContent = fmtLen(num.c.m * k);
      const i = ctx.input; if (up > 0.35 && !ui.panelOpen) { if (i.pressed('KeyE') || i.pressed('Enter')) act('keep'); else if (i.pressed('KeyF')) act('eat'); else if (i.pressed('KeyR')) act('release'); }
    },
  };
}
