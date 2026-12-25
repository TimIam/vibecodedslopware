// The "Buy back" page of a shop counter: what you sold, newest first, each for what you were paid (js/buyback.js).
// ctx: { G, UI, esc, iconCell, tipRow, done } from main.js.
const ago = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
export function render(box, { G, UI, esc, iconCell, tipRow, done }) {
  const B = G.buyback, rows = B.list(), gold = G.char.gold, full = !G.char.bag.slots.some(s => !s);
  const note = B.state === 'lost' ? 'The shopkeeper did not answer. Close this window and try again.' : 'Sold something by mistake? Take it back for what you were paid. The last 12 sales are kept for 7 days.';
  box.innerHTML = `<div class="buyback"><p class="say">${note}</p>${full && rows.length ? '<p class="hint short">Your bag is full. Make room first.</p>' : ''}
    ${rows.length ? `<div class="market-stock"><table class="list">${rows.map(r => {
    const it = r.item, no = gold < r.price || full || G.buying;
    return `<tr data-buyback="${esc(r.id)}"${B.busy === r.id ? ' class="going"' : ''}>${iconCell(it)}<td><span class="r-${it.rarity}">${esc(it.name)}</span>${(it.qty || 1) > 1 ? ` <small>x${it.qty}</small>` : ''}
      <div class="shelf">${it.type === 'gear' ? `Lv ${it.level || 1} &middot; ` : ''}sold ${ago(Date.now() - r.at)}${UI.Compare.chip(G.char, it)}</div></td>
      <td class="num${gold < r.price ? ' short' : ''}">${UI.coins(r.price)}</td><td><button aria-label="Buy back ${esc(it.name)} for ${r.price} gold" ${no ? 'aria-disabled="true"' : ''}>Buy back</button></td></tr>`;
  }).join('')}</table></div>` : '<p class="hint">Nothing here yet. What you sell to a shopkeeper shows up on this page.</p>'}</div>`;
  box.querySelectorAll('[data-buyback]').forEach((tr, i) => {
    const r = rows[i];
    tipRow(tr, r.item, { price: r.price, label: 'Buy back for', tab: 'You sold this' });
    tr.querySelector('button').onclick = async () => {      // too little gold or no room: buy() says so
      const top = box.querySelector('.market-stock')?.scrollTop, wait = G.buyback.buy(r.id);
      done();
      await wait; done();
      const list = box.querySelector('.market-stock'); if (list && top) list.scrollTop = top;
    };
  });
}
