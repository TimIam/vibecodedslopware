// Aisle of the Damned: what the opening scene (js/opening.js) shows: a card that says what to do next, a pointer over the
// shelf or the till, what the customer says, and the trade itself, both things side by side.
//   init({ G, UI, tile, shopToWorld })    frame(label)  every drawn frame    wanted()  should a new character get the scene?
import * as D from './data.js';
import * as Shop from './shop.js';
import { emit, automated, flag } from './ui-events.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WHY = { str: 'hit harder', agi: 'hit harder', int: 'cast harder', wis: 'heal better' };
export const wanted = () => !automated && !flag('noopening') || flag('opening');
let G, UI, tile, toWorld, clear, card, box, shown = null;

export function init(c) {
  ({ G, UI, tile, clear, shopToWorld: toWorld } = c);
  card = document.createElement('div'); card.id = 'opencard'; card.className = 'hidden'; card.setAttribute('role', 'status'); document.querySelector('#hud').append(card);
  box = document.createElement('div'); box.id = 'opentrade'; box.className = 'modal hidden'; document.body.append(box);
  card.addEventListener('click', ev => { if (ev.target.closest('.oc-skip')) G.opening.trade(); });
}
const className = () => G.classes[G.char.cls]?.name || 'adventurer';
const statName = () => D.STAT_NAMES[G.opening.stat];
const STEPS = ['shelf', 'open', 'come', 'till', 'leave'];
function text(O) {
  const good = `<b>${esc(O.good.name)}</b>`;
  return {
    shelf: ['Your own little shop', `You own this place, and there is one thing left to sell: ${good}. <b>Click the shelf</b> to see it. The yellow tag is the price; change it if you like.`],
    open: ['Open the doors', 'Nobody can buy while you are closed. Press <b>Open doors</b> on the Store panel at the left.'],
    come: ['A customer!', 'Customers walk in, look at your shelves and judge the price.'],
    look: ['A customer!', 'Customers walk in, look at your shelves and judge the price. Their faces tell you what they think of it.'],
    till: ['Work the register', `${esc(O.who.name)} is taking it to the register. <b>Stand at the register</b> to serve them.`],
    leave: ['Ready for the road', `Most customers pay the price on the tag, and the gold is yours. Bring back what you find and put it on the shelf. Now <b>go out by the front door</b>: there is work outside.`],
  }[O.stage === 'trade' || O.stage === 'bye' ? 'leave' : O.stage];
}
export function frame(label) {
  const O = G?.opening; if (!card) return;
  const on = !!O?.stage && G.mode === 'shop' && O.stage !== 'trade', key = on ? O.stage : null;
  if (key !== shown) {
    if (key === 'come') clear();                                   // the shelf and the bag shut, so you see who comes in
    shown = key; card.classList.toggle('hidden', !on);
    if (on) { const [title, body] = text(O), n = Math.max(0, STEPS.indexOf({ look: 'come', bye: 'leave' }[O.stage] || O.stage)); card.innerHTML = `<small>Your first sale</small><b>${title}</b><p>${body}</p><div class="oc-foot"><span>${STEPS.map((s, i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>${O.running() && O.stage !== 'bye' ? '<button class="oc-skip" type="button">Skip</button>' : ''}</div>`; }
    document.body.classList.toggle('opening-doors', O?.stage === 'open');
  }
  const trading = O?.stage === 'trade' && G.mode === 'shop';
  if (trading && box.classList.contains('hidden')) openTrade(O);
  else if (!trading && !box.classList.contains('hidden')) { box.classList.add('hidden'); emit('close', { id: 'opentrade', modal: true }); }
  if (!on) return;
  const at = f => { const q = Shop.footprint(f.type, f.rot), [x, z] = toWorld(f.x + q.w / 2, f.z + q.d / 2); return [x, z]; };
  const f = O.stage === 'shelf' ? G.shop.fixtures.find(f => D.FIXTURES[f.type].slots) : O.stage === 'till' ? Shop.checkouts(G.shop)[0] : null;
  if (f) { const [x, z] = at(f); label('opening', O.stage === 'shelf' ? '&#9660; Click here' : '&#9660; Stand here', x, 2.5, z, 'opening'); }
  if (O.stage === 'leave') { const [x, z] = toWorld(G.shop.door + 0.5, G.shop.d - 0.5); label('opening', '&#9660; The way out', x, 2.6, z, 'opening'); }
  const c = O.customer(); if (c?.say) { const [x, z] = toWorld(c.x, c.z); label('openingsay', esc(c.say), x, 2.9, z, 'bubble'); }
}
function openTrade(O) {
  const w = G.char.equip.main_hand, gear = { ...w, name: O.payName(), stats: { [O.stat]: 1 } }, good = { ...D.makeGood(O.who.good, 1) };
  box.innerHTML = `<div class="card"><h2>${esc(O.who.name)}, ${esc(O.who.job)}</h2>
    <p class="say">"${esc(O.who.ask)} But ${UI.num(O.price)} gold? I have not got it. Take my old ${esc(gear.name.split(' ').at(-1).toLowerCase())} for it. It is worth more than that, and you look like you will need it."</p>
    <div class="ot-swap"><div><small>You give</small><div class="itag has">${tile(good)}</div><b>${esc(good.name)}</b></div><i>&#8644;</i>
      <div><small>You get</small><div class="itag has">${tile(gear)}</div><b>${esc(gear.name)}</b><em>+1 ${esc(statName())}</em></div></div>
    <p class="ot-why"><b>${esc(statName())}</b> is what a ${esc(className())} wants most: it makes you ${WHY[O.stat]}. Look for it on everything you find.</p>
    <div class="btnrow"><button class="primary" type="button">Make the trade</button></div></div>`;
  box.querySelector('button').onclick = async ev => { const b = ev.currentTarget; b.disabled = true; if (!await O.trade()) b.disabled = false; };
  box.classList.remove('hidden'); emit('open', { id: 'opentrade', modal: true });
}
