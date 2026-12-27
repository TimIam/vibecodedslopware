// Aisle of the Damned: the trade window (#panel-trade). What is on the table and every rule are js/trade.js; this file draws
// both sides, your bag to pick from and, with an agent, what it has with it. Closing the window calls the trade off.
//   UITrade.init({ G, tile, rarity, crest, coins, tipRow, hideTip, confirm, open, isOpen, className })     once, from main.js
//   UITrade.tick(force)                                                                            from renderPanels
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ctx = null, box = null, html = '', shown = null, goldT = 0, tips = [];
const T = () => ctx.G.trade;
const touch = globalThis.matchMedia?.('(pointer: coarse)') || { matches: false };      // a tap on the bag moves the thing; its tip comes with a tap on the table

export function init(c) {
  ctx = c; box = document.querySelector('#trade'); if (!box) return;
  T().onOpen = () => { html = ''; ctx.open(); };
  T().onClose = () => { ctx.close(); ctx.hideTip(); };
  box.addEventListener('click', onClick);
  box.addEventListener('input', ev => { if (ev.target.dataset.k !== 'gold') return; clearTimeout(goldT); goldT = setTimeout(putGold, 600); });
  box.addEventListener('change', ev => { const e = ev.target; if (e.dataset.k === 'gold') putGold(); else if (e.dataset.n) amount(+e.dataset.n, +e.value); });
  box.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' || ev.key === ' ') {      // Enter anywhere else starts typing in the chat
      ev.stopPropagation();
      if (ev.target.matches('input')) { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } }
      else if (ev.target.matches('[role="button"]')) { ev.preventDefault(); if (!ev.repeat) ev.target.click(); }
      return;
    }
    // the bag with the arrow keys
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 'down', ArrowUp: 'up' }[ev.key], at = ev.target.closest('.tr-bag .islot'); if (!d || !at) return;
    ev.preventDefault(); ev.stopPropagation(); const l = [...box.querySelectorAll('.tr-bag .islot')], i = l.indexOf(at), row = l.filter(x => x.offsetTop === l[0].offsetTop).length;
    l[Math.max(0, Math.min(l.length - 1, i + (d === 'down' ? row : d === 'up' ? -row : d)))]?.focus();
  });
}
const putGold = () => { clearTimeout(goldT); const e = box.querySelector('[data-k="gold"]'); if (e) T().setGold(+e.value.replace(/[^\d]/g, '')); };
const slotOf = netId => ctx.G.char.bag.slots.findIndex(x => x?.netId === netId);
const amount = (netId, n) => { const i = slotOf(netId); if (i < 0) return; if (n < 1) T().takeBack(netId); else T().put(i, n); };
function onClick(ev) {
  const b = ev.target.closest('[data-do]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
  const t = T(), o = t.on, id = +b.dataset.id; if (!o) return;
  if (touch.matches) ctx.hideTip();
  switch (b.dataset.do) {
    case 'bag': { const it = ctx.G.char.bag.slots[id]; if (!it) return; if (t.offered(it)) t.takeBack(it.netId); else t.put(id); break; }
    case 'less': amount(id, t.offered({ netId: id }) - 1); break;
    case 'more': amount(id, t.offered({ netId: id }) + 1); break;
    case 'back': t.takeBack(id); break;
    case 'want': t.want(b.dataset.key); break;
    case 'need': t.setGold(o.says?.n || 0); break;
    case 'cancel': t.cancel(); break;
    case 'accept': {
      if (o.mine.ok) { t.unaccept(); break; }
      const rev = shown;
      if (t.isGift()) { const what = [...o.mine.items.map(i => `${i.name}${i.qty > 1 ? ` x${i.qty}` : ''}`), ...(o.mine.gold ? [`${o.mine.gold}g`] : [])].join(', '); ctx.confirm('Give it away?', `${o.who.name} gives you nothing for ${what}.`, () => { t.accept(rev); tick(true); }, 'Give it away'); return; }
      t.accept(rev); break;
    }
  }
  tick(true);
}

const icon = it => `<div class="itag sm has${ctx.rarity(it)}">${ctx.tile({ ...it, qty: 1 })}</div>`;
const tipped = (it, o) => { tips.push([it, o]); return ` data-row="${tips.length - 1}"`; };
const qtyOf = it => ((it.qty || 1) > 1 ? ` <small>x${it.qty}</small>` : '');
function mineRow(x) {
  const have = ctx.G.char.bag.slots[slotOf(x.netId)]?.qty || x.qty, it = x.item, n = x.netId;
  return `<div class="tr-row"${tipped({ ...it, qty: x.qty }, { tab: 'You give' })}>${icon(it)}<span class="r-${it.rarity}">${esc(it.name)}</span>${have > 1 ? `<div class="tr-n"><button type="button" data-do="less" data-id="${n}" data-f="l${n}" aria-label="One less">&minus;</button><input data-n="${n}" data-f="n${n}" inputmode="numeric" maxlength="3" value="${x.qty}" aria-label="How many ${esc(it.name)}, of ${have}"><button type="button" data-do="more" data-id="${n}" data-f="m${n}" aria-label="One more"${x.qty >= have ? ' disabled' : ''}>+</button></div>` : ''}<button type="button" class="tr-x" data-do="back" data-id="${n}" data-f="b${n}" aria-label="Take back ${esc(it.name)}">&times;</button></div>`;
}
const theirRow = it => `<div class="tr-row" tabindex="0"${tipped(it, { tab: 'You get' })}>${icon(it)}<span class="r-${it.rarity}">${esc(it.name)}${qtyOf(it)}</span></div>`;
const lamp = (ok, yes, no) => `<div class="tr-lamp${ok ? ' on' : ''}">${ok ? yes : no}</div>`;
function draw(o) {
  const t = T(), G = ctx.G, w = o.who, agent = o.kind === 'agent', purse = t.purse(), first = esc(w.name.split(' ')[0]); tips = [];
  const changed = !agent && t.calm() > 0 && o.rev > 0, can = t.canAccept();
  const word = o.busy ? 'One moment...' : o.mine.ok ? 'Take it back' : changed ? 'Look again' : 'Accept trade';
  const say = agent ? `<p class="tr-say"><b>${esc(w.name)}:</b> ${esc(o.line || '')}${o.says && !o.says.ok && ['short', 'over'].includes(o.says.code) && o.says.n <= purse ? ` <button type="button" data-do="need" data-f="need">Put in ${o.says.n}g</button>` : ''}</p>`
    : `<p class="tr-say${o.note || changed ? ' warn' : ''}">${o.note ? esc(o.note) : changed ? `${first} changed the offer.` : o.mine.ok ? `Waiting for ${first} to accept.` : o.theirs.ok ? `${first} has accepted. Your turn.` : 'Both of you accept, then it all changes hands. A change takes both accepts back.'}</p>`;
  const stock = agent ? `<h4>What ${esc(w.name)} has</h4><div class="tr-stock">${o.terms.stock.map(s => { const on = o.want.includes(s.key); return `<button type="button" data-do="want" data-key="${esc(s.key)}" data-f="${esc(s.key)}" aria-pressed="${on}" class="tr-ware${on ? ' picked' : ''}"${s.sold ? ' disabled' : ''}${tipped(s.item, { price: s.price, label: 'Asks', tab: `${w.name} has this` })}>${icon(s.item)}<span><b class="r-${s.item.rarity}">${esc(s.item.name)}${qtyOf(s.item)}</b><small>${s.sold ? 'you have had this today' : on ? 'on the table' : 'asks'}${s.sold || on ? '' : ` ${ctx.coins(s.price)}`}</small></span></button>`; }).join('')}</div>` : '';
  const slots = G.char.bag.slots.map((it, i) => (it ? [it, i] : null)).filter(Boolean);
  const bag = slots.map(([it, i]) => { const n = t.offered(it); return `<div class="islot has${ctx.rarity(it)}${n ? ' given' : ''}" role="button" tabindex="0" data-do="bag" data-id="${i}" data-f="i${i}" aria-pressed="${!!n}" aria-label="${esc(it.name)}${(it.qty || 1) > 1 ? `, ${it.qty}` : ''}"${tipped(it, { tab: 'In your bag', hint: n ? 'Click to take it back' : 'Click to offer it' })}>${ctx.tile(it)}</div>`; }).join('');
  return `<div class="tr-top"><i>${ctx.crest(w.cls)}</i><span><b>${esc(w.name)}</b><small>${esc(ctx.className(w.cls))}${w.level ? `, level ${w.level}` : ''}${agent ? ' &middot; agent, a computer player' : ''}</small></span>${agent ? `<em>Purse<b>${ctx.coins(Math.min(o.terms.purse, o.terms.gold_left))}</b></em>` : ''}</div>
    <div class="tr-cols"><section class="tr-side${o.mine.ok ? ' ok' : ''}" aria-label="You give"><h4>You give</h4><div class="tr-list">${o.mine.items.map(mineRow).join('') || '<p class="tr-none">Pick things from your bag below.</p>'}</div>
      <label class="tr-gold"><span>Gold</span><input data-k="gold" data-f="gold" inputmode="numeric" maxlength="13" autocomplete="off" value="${o.mine.gold || ''}" placeholder="0" aria-label="Gold you give, of ${purse}"><small>of ${ctx.coins(purse)}</small></label>${agent ? '' : lamp(o.mine.ok, 'You accept', 'Not accepted yet')}</section>
    <section class="tr-side theirs${o.theirs.ok ? ' ok' : ''}${changed ? ' changed' : ''}" aria-label="${esc(w.name)} gives" aria-live="polite"><h4>You get</h4><div class="tr-list">${o.theirs.items.map(theirRow).join('') || `<p class="tr-none">${agent ? 'Pick from what they have, or offer something for gold.' : 'Nothing yet.'}</p>`}</div>
      <div class="tr-gold"><span>Gold</span><b>${ctx.coins(o.theirs.gold || 0)}</b></div>${lamp(o.theirs.ok, agent ? `${first} agrees` : `${first} accepts`, agent ? (o.says ? 'No deal like this' : o.mine.items.length + o.want.length + o.mine.gold ? 'Thinking...' : 'Waiting for an offer') : 'Not accepted yet')}</section></div>
    ${say}${stock}<h4>Your bag</h4><div class="tr-bag">${bag || '<p class="tr-none">Your bag is empty.</p>'}</div>
    <div class="tr-foot"><button type="button" data-do="cancel" data-f="cancel">Cancel</button><button type="button" class="primary" data-do="accept" data-f="accept"${o.mine.ok && !o.busy || can ? '' : ' disabled'}>${word}</button></div>`;
}
export function tick(force) {
  if (!box) return;
  const o = T()?.on;
  if (o?.status !== 'open') { if (ctx.isOpen()) ctx.close(); html = ''; return; }
  if (!ctx.isOpen()) { if (html) { html = ''; T().cancel(); } else ctx.open(); return; }      // its window was closed: so is the trade
  const h = draw(o); shown = o.rev;
  if (h === html) return;
  html = h;
  const a = document.activeElement, at = box.contains(a) ? a : null, f = at?.dataset.f, sel = at?.matches('input') ? [at.value, at.selectionStart, at.selectionEnd] : null, was = box.querySelector('.tr-bag')?.scrollTop, top = box.closest('.panel')?.scrollTop;
  box.innerHTML = h;
  for (const e of box.querySelectorAll('[data-row]')) { const [it, tip] = tips[+e.dataset.row]; if (touch.matches && e.dataset.do) continue; ctx.tipRow(e, it, tip); }
  const bag = box.querySelector('.tr-bag'); if (bag && was) bag.scrollTop = was; if (top) box.closest('.panel').scrollTop = top;
  if (f) { const e = box.querySelector(`[data-f="${CSS.escape(f)}"]`) || box.querySelector('[data-do="cancel"]'); e?.focus({ preventScroll: true }); if (sel && e?.dataset.f === f) { e.value = sel[0]; try { e.setSelectionRange(sel[1], sel[2]); } catch { } } }
}
