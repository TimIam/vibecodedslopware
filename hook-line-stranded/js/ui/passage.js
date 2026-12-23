// The boat at the end of the dock.
import { h, icon } from './dom.js';
import { ISLAND_BY_ID, OPEN_SEA } from '../data/islands.js';
import { fmtMoney, clamp } from '../core/util.js';
import { watch } from './shop.js';

export function openPassage(ctx, ui) {
  const st = ctx.state, here = ctx.world.current?.id || st.data.island, isl = ISLAND_BY_ID[here];
  if (!isl) return;
  ui.openPanel({
    id: 'passage', title: isl.passage.boat, className: 'p-passage side', tick: watch(ctx, ctx.world.current?.mooring, 0.5, 4.5),
    render(body) {
      const d = st.data, p = st.passageStatus(here), dest = ISLAND_BY_ID[p.to] || OPEN_SEA;
      ui.head.append(h('span', 'head-stat money big', fmtMoney(d.money)));
      if (p.done) {
        const places = d.unlocked.filter(id => id !== here).map(id => ISLAND_BY_ID[id] || OPEN_SEA).sort((a, b) => b.index - a.index);
        body.append(h('p', 'lead', 'Fuel is in, ropes are coiled. Where to?'), h('div', 'places', places.map(l => h('button', { class: 'place' + (l.id === p.to ? ' next' : ''), onclick() { ui.closePanel(); if (l.id === p.to) st.buyPassage(); else ctx.events.emit('passage:bought', { to: l.id, boat: isl.passage.boat }); } }, h('span', '', h('b', '', l.name), h('small', '', l.subtitle)), icon('right')))));
        return;
      }
      const price = h('li', p.affordable ? 'ok' : '', icon(p.affordable ? 'check' : 'boat'), h('span', '', h('b', '', p.boat), h('small', '', p.affordable ? 'You can pay for it' : `${fmtMoney(p.price - d.money)} short`)), h('strong', '', fmtMoney(p.price)));
      body.append(
        h('div', 'dest', h('small', '', 'Next stop'), h('h3', '', dest.name), h('p', '', dest.subtitle)),
        h('p', 'lead', p.missing.length ? `${isl.vendorName} will not send anyone out to sea with second-rate tackle. Get the best of the three first.` : p.affordable ? 'Good tackle, enough money and a fair wind.' : 'You have the tackle. Now for the boat itself.'),
        h('ul', 'checks', p.needs.map(g => { const own = !p.missing.includes(g); return h('li', own ? 'ok' : '', icon(own ? 'check' : g.kind), h('span', '', h('b', '', g.name), h('small', '', own ? 'Owned' : `At ${isl.vendorName}'s stall`)), h('strong', '', own ? '' : fmtMoney(g.price))); }), price),
        h('button', { class: 'btn wide big' + (p.ready ? ' primary' : ''), disabled: !p.ready, onclick() { const r = st.buyPassage(); if (!r.ok) ui.toast(r.reason, 'bad'); else ui.closePanel(); } }, p.ready ? `Buy it and sail to ${dest.name.replace(/^The /, 'the ')}` : 'Not yet'));
    },
  });
}
export const passageMoney = (d, p) => { const need = p.missing.reduce((a, g) => a + g.price, 0) + p.price; return { need, at: clamp(d.money / need) }; };
