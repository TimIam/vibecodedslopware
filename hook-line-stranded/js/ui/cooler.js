// Cooler (what you caught) and tackle box (what you fish with).
import { h, icon } from './dom.js';
import { GEAR, GEAR_BY_ID } from '../data/gear.js';
import { FISH, RARITY } from '../data/fish.js';
import { clamp, fmtMoney, fmtKg, fmtLen } from '../core/util.js';

export const foodValue = c => Math.round(18 + clamp(c.kg * 12, 0, 62));
export const STATS = { rod: [['cast', 'Cast', v => `${v} m`, 45], ['strength', 'Strength', v => `${Math.round(v * 100)}`, 1]], reel: [['speed', 'Speed', v => `${v.toFixed(1)} m/s`, 6.2], ['drag', 'Drag', v => `${Math.round(v * 100)}`, 1]], bait: [['bite', 'Bites', v => `×${v.toFixed(2)}`, 1.45], ['luck', 'Rare fish', v => `+${Math.round(v * 100)}%`, 0.7]] };
export const picture = (ui, c, w = 220, hh = 124) => c.kind === 'fish' ? ui.studio.thumb('fish', c.id, { w, h: hh }) : ui.studio.thumb('junk', c.id, { w, h: hh });
// which fish here want this bait; names only for species you have met
export function tempts(ctx, bait, where) {
  const all = FISH.filter(f => f.baits.includes(bait) && f.island === where), known = all.filter(f => ctx.state.data.log[f.id]);
  const rest = all.length - known.length;
  if (!all.length) return 'Nothing here is fond of it';
  return 'Tempts ' + [...known.map(f => f.name), rest ? known.length ? `${rest} unmet` : `${rest} ${rest === 1 ? 'fish' : 'kinds'} you have not met` : null].filter(Boolean).join(', ');
}

export function openCooler(ctx, ui) {
  let sel = 0;
  ui.openPanel({
    id: 'cooler', title: 'Cooler', className: 'p-cooler',
    render(body) {
      const st = ctx.state, d = st.data, cap = st.coolerCap(); sel = Math.min(sel, Math.max(0, d.cooler.length - 1));
      ui.head.append(h('span', 'head-stat', `${d.cooler.length} of ${cap}`), h('span', 'head-stat money', `worth ${fmtMoney(st.coolerValue())}`));
      const cells = d.cooler.map((c, i) => h('button', { class: 'cell' + (i === sel ? ' on' : ''), 'data-focus': 'c' + i, style: `--r:${RARITY[c.rarity]?.color}`, 'aria-label': `${c.name}, ${fmtKg(c.kg)}`, onclick() { sel = i; ui.refresh(); } }, picture(ui, c), h('span', '', fmtMoney(c.value))));
      for (let i = d.cooler.length; i < cap; i++) cells.push(h('i', 'cell empty'));
      const c = d.cooler[sel];
      const detail = c ? h('div', 'cooler-sel', h('div', 'grow', h('b', '', c.name), h('small', '', `${fmtKg(c.kg)}, ${fmtLen(c.m)}. A vendor pays ${fmtMoney(c.value)}.`)),
        c.kind === 'fish' ? h('button', { class: 'btn', disabled: d.hunger >= 99, onclick() { st.eat(sel); ui.refresh(); } }, icon('food'), `Eat, +${foodValue(c)} food`) : null)
        : h('div', 'cooler-sel empty-note', 'Empty. Everything you keep lands in here.');
      const tackle = ['rod', 'reel', 'bait'].map(kind => h('div', 'box-row', h('h3', '', { rod: 'Rod', reel: 'Reel', bait: 'Bait' }[kind]),
        h('div', 'box-items', GEAR.filter(g => g.kind === kind && st.owns(g.id)).reverse().map(g => h('button', { class: 'box-item' + (d.equipped[kind] === g.id ? ' on' : ''), 'data-focus': g.id, 'aria-pressed': String(d.equipped[kind] === g.id), onclick() { st.equip(g.id); ui.refresh(); } },
          ui.studio.thumb('gear', g.id, { w: 200, h: 100 }), h('b', '', g.name), h('small', '', STATS[kind].map(([k, l, f]) => `${l} ${f(g.stats[k])}`).join(' · ')))))));
      const mats = Object.entries(d.materials);
      body.append(h('div', 'cooler-main', h('div', { class: 'cells', 'data-scroll': 'cells' }, cells), detail),
        h('div', { class: 'box', 'data-scroll': 'box' }, tackle, h('p', 'box-tip', tempts(ctx, d.equipped.bait, d.island) + '.'),
          d.phase === 2 || mats.some(m => m[1]) ? h('div', 'mats', h('h3', '', 'Salvage'), h('div', '', mats.map(([k, n]) => h('span', '', icon(k), h('b', '', String(n)), ` ${k}`)))) : null));
    },
  });
}
export { GEAR_BY_ID };
