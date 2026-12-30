// Aisle of the Damned: "what are we doing?" on the screen (the rules are js/group-plan.js). A card where the invitations
// stand, with the choices as buttons, and while one of your group waits for you to come along a small one with "Not now", under the group's frames: at the top it
// would stand on the very one it is about.
// It never takes the keyboard and is not there in a fight. The same choices stand in the social window, on a tab of their own (js/ui-social.js).
//
//   Plan.init({ G })   once, from main.js      Plan.tick()   from the HUD tick
import { classCrest } from './ui-icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ctx = null, el = null, html = '';
export const buttons = options => options.map(o => `<button type="button" data-plan="${esc([o.id, o.n ?? '', o.prof ?? ''].join('|'))}">${esc(o.label)}</button>`).join('');
/** The choice behind a button. */
export function picked(G, b) { const [id, n, prof] = b.dataset.plan.split('|'); return G.plan.choose({ id, ...(n ? { n: +n } : {}), ...(prof ? { prof } : {}) }); }

export function init(c) {
  ctx = c; el = document.createElement('div'); el.id = 'plan'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.querySelector('#hud').append(el);
  el.addEventListener('mousedown', ev => ev.preventDefault());      // a click does not move the keyboard here either
  el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation(); });
  el.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.plan) picked(ctx.G, b); else if (b.dataset.way) ctx.G.plan.clear(b.dataset.way === '1'); else if (b.dataset.shut) ctx.G.plan.shut(); else ctx.G.plan.notNow(); b.blur(); tick(); });
}
export function tick() {
  if (!el) return; const G = ctx.G, P = G.plan, c = G.char && P.card(), L = P.lead;
  let h = '';
  if (document.querySelector('#invites')?.childElementCount) h = '';      // a person comes first
  else if (c) h = `<div class="inv planask"><i>${classCrest(c.cls || 'greeter')}</i><p><b>${esc(c.name)}</b>${c.by === 'you' ? ': what do we do?' : ' asks: what are we doing?'}<small>Now: ${esc(c.now)}</small></p><button type="button" data-shut="1">${c.by === 'you' ? 'Close' : 'Not now'}</button><div class="planopts">${buttons(c.options)}</div><s style="animation-duration:${c.span}s;animation-delay:-${Math.max(0, Math.round(c.span - c.left - 0.5))}s"></s></div>`;
  else if (L?.block?.asked && !L.clear) { const p = G.party.find(p => p.id === L.who); if (p) h = `<div class="inv planlead planway"><i>${classCrest(p.cls)}</i><p><b>${esc(p.name)}</b>: clear the way?<small>${esc(L.block.name)}${L.block.pack.length > 1 ? ` and ${L.block.pack.length - 1} more` : ''}</small></p><div class="planopts"><button type="button" data-way="1">Clear it</button><button type="button" data-way="0">Another way</button></div></div>`; }
  else if (L?.phase === 'wait' && L.told) { const p = G.party.find(p => p.id === L.who); if (p) h = `<div class="inv planlead"><i>${classCrest(p.cls)}</i><p><b>${esc(p.name)}</b> is waiting for you<small>${esc(L.goal.quest || L.goal.name || 'This way')}</small></p><button type="button" data-no="1">Not now</button></div>`; }
  // the time bar runs by itself: only a new card is a new picture
  const key = h.replace(/animation-delay:-\d+s/, ''); if (key !== html) { html = key; el.innerHTML = h; el.classList.toggle('side', h.includes('planlead')); }
}
