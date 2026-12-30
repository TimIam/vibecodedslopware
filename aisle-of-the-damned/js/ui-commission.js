// Aisle of the Damned: the Crafting orders page of the professions window (#panel-craft): what the agents want made and what they pay.
// The rules are js/commission.js, taking and handing over js/commission-play.js; this file draws and clicks.
//   tab(G, page, UI)                    the tab, after the others (js/ui-fishing.js tabsHtml); nothing where there are no agents
//   page(G, UI, icon)                   icon: a recipe's icon, from main.js
//   wire(box, { G, craft, confirm, redraw, pin, buy })
//   sig(G)                              changes when there is something new to draw
import * as I from './items.js';
import * as Craft from './crafting.js';
import { thing, maker } from './commission.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let sel = null, all = false;      // sel: the order a line of chat or a menu opened
export const open = key => { sel = key; };
export const left = s => (s >= 5400 ? `${Math.round(s / 3600)} h` : s >= 60 ? `${Math.round(s / 60)} min` : 'a moment');

export function tab(G, page, UI) {
  if (!G.commissions.on) return '';
  const n = G.commissions.jobs().length;
  return `<button role="tab" data-page="orders" aria-selected="${page === 'orders'}" class="${page === 'orders' ? 'cur' : ''}"><i>${UI.menuIcon('quests')}</i>Crafting orders${n ? ` <em>${n}</em>` : ''}</button>`;
}
export const sig = G => { const C = G.commissions; return [C.rev, C.busy, Math.floor(C.now() / 30), sel, all, ...C.jobs().map(j => C.place(j) + (j.who?.id || '')), G.char.flags.questPin || ''].join(); };

function card(o, G, UI, icon, job) {
  const C = G.commissions, r = I.RECIPE[o.recipe], reach = C.reach(o), skill = C.skill(o), p = job && C.pick(o), ready = job && p.have >= o.qty, at = job && C.place(o), who = o.who, first = esc(who?.name || 'Somebody');
  const st = Craft.recipeState(G.char.prof, r, G.counts()), crafts = Math.ceil((o.qty - (p?.have || 0)) / (r.yields || 1)) || 0, t = (job ? o.due : o.end) - C.now();
  const mats = reach === 'other' || ready ? '' : `<div class="co-mats">${r.mats.map(m => { const need = m.qty * Math.max(1, crafts), have = st.mats.find(x => x.id === m.id).have; return `<span class="${have >= need ? 'have' : 'miss'}"><i>${UI.itemIcon({ type: 'mat', id: m.id }, { source: I.MATERIALS[m.id]?.source })}</i>${esc(I.MATERIALS[m.id].name)} <b>${have}/${need}</b></span>`; }).join('')}</div>`;
  const b = (what, label, more = '') => `<button type="button" data-co="${what}" data-key="${esc(o.key)}"${more}>${label}</button>`, off = C.busy ? ' disabled' : '';
  const canCraft = st.skillOk && st.matsOk, pinned = G.char.flags.questPin === C.pinId(o.key);
  const acts = !job ? (reach === 'can' || reach === 'soon' ? b('take', 'Take the order', ` class="primary"${off}`) : '')
    : `${ready ? b('give', at === 'buyer' ? `Hand it to ${first}` : at ? 'Leave it here' : 'Hand it over', ` class="primary"${at && !C.busy ? '' : ' disabled'}`) : b('craft', o.prof === 'cooking' ? 'Cook' : 'Craft', ` class="primary"${canCraft && !C.busy ? '' : ' disabled'}`)}${b('pin', pinned ? 'Stop showing' : 'Show the way', ` aria-pressed="${pinned}"`)}${b('drop', 'Give back', off)}`;
  const state = !job ? '' : ready ? `<p class="co-note ok">${at === 'buyer' ? `${first} is right here.` : at ? `The supplier passes it on to ${first}.` : `Ready. Take it to ${first}, or leave it with any crafting supplier.`} ${p.pay > o.pay ? `Your work is better than asked: they pay ${p.pay}g.` : ''}</p>` : `<p class="co-note">${p.have}/${o.qty} made${o.kind === 'dish' ? ' (only what you cooked yourself counts)' : ''}</p>`;
  return `<div class="co${job ? ' job' : ''}${ready ? ' ready' : ''}${sel === o.key ? ' sel' : ''}" data-order-key="${esc(o.key)}"><i class="co-ic">${icon(r)}</i><div class="co-what"><b>${esc(thing(o))}</b><small>${first}${who ? `, ${esc(G.classes[who.cls]?.name || '')} level ${who.level}, agent` : ''} &middot; ${esc(I.PROFESSIONS[o.prof].name)} <span class="${reach === 'can' ? 'have' : 'miss'}">${skill == null ? o.skill : `${skill}/${o.skill}`}</span></small></div>
    <div class="co-pay">${UI.coins(o.pay)}<small>${left(t)} left</small></div>${mats}${state}${acts ? `<div class="co-acts">${acts}</div>` : ''}</div>`;
}
export function page(G, UI, icon) {
  const C = G.commissions, d = C.board?.day;
  if (C.missing) return '<p>Nobody takes crafting orders on this server yet.</p>';
  if (!d) { C.refresh(); return '<p>Asking around...</p>'; }
  const jobs = C.jobs(), l = C.list(), of = k => l.filter(o => C.reach(o) === k).sort((a, b) => (b.key === sel) - (a.key === sel) || b.skill - a.skill || b.pay - a.pay), can = of('can'), soon = [...of('soon'), ...of('later').slice(-1)], other = of('other').sort((a, b) => a.prof.localeCompare(b.prof) || a.skill - b.skill);
  const row = (o, job) => card(o, G, UI, icon, job), sect = (t, rows, none = '') => (rows.length ? `<h4>${t}</h4><div class="colist">${rows.join('')}</div>` : none);
  const day = `<p class="co-day">Today: <b>${d.most - d.left} of ${d.most}</b> orders filled${d.left && d.gold_left ? `, and up to <b>${d.gold_left}g</b> still to earn` : '. That is all the work there is for one day'}. You bring the materials; it has to be your own work.</p>`;
  const works = G.char.prof.primary || Craft.knows(G.char.prof, 'cooking');
  return `${day}${sect('Your orders', jobs.map(o => row(o, true)))}
    ${!works ? '<p>Pick a primary craft on the first page, or learn Cooking, and the agents have work for you, from the first day on.</p>' : sect('For your professions', can.map(o => row(o)), soon.length ? '' : '<p>You have filled everything they want from you for now. New orders come in all day.</p>')}
    ${sect('Soon, with a little more skill', soon.map(o => row(o)))}
    <button type="button" class="co-more" data-co="more" aria-expanded="${all}">${all ? 'Hide' : 'Show'} the orders for other professions (${other.length})</button>${all ? `<div class="colist">${other.map(o => row(o)).join('')}</div>` : ''}`;
}
export function wire(box, { G, craft, confirm, redraw, pin }) {
  const C = G.commissions;
  box.querySelectorAll('[data-co]').forEach(b => b.onclick = async () => {
    const key = b.dataset.key, o = key && C.find(key);
    switch (b.dataset.co) {
      case 'more': all = !all; break;
      case 'take': await C.take(key); break;
      case 'drop': confirm('Give the order back?', `${thing(o)} for ${o.who?.name}. You can take it again while it stands.`, async () => { await C.drop(key); redraw(); }, 'Give it back'); return;
      case 'pin': pin(C.pinId(key)); break;
      case 'craft': craft(o.recipe, o.cls || undefined); break;
      case 'give': { const p = C.pick(o); if (!p.items.length) break; confirm('Hand it over?', `${p.items.map(({ it, qty }) => `${qty > 1 ? qty + ' x ' : ''}${it.name}${it.quality ? ` (quality ${it.quality})` : ''}`).join(', ')} for ${p.pay}g.`, async () => { await C.deliver(key); redraw(); }, 'Hand it over'); return; }
    }
    redraw();
  });
  const at = sel && box.querySelector(`[data-order-key="${CSS.escape(sel)}"]`); if (at && wire.shown !== sel) { wire.shown = sel; at.scrollIntoView({ block: 'nearest' }); }
}
/** The words on an agent's menu (js/ui-social.js). */
export const menuWords = (o, C) => (C.job(o.key) ? C.pick(o).have >= o.qty ? `Hand over: ${thing(o)}` : `Your order: ${thing(o)}` : `Wants ${maker(o.prof)}: ${thing(o)}`);
