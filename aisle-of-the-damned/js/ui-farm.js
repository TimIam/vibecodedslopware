// Aisle of the Damned: Farming on the screen (docs/FARMING.md). The card over the action bar while you stand at a bed or
// a tree hole, the picker for what goes in, the strip while a whole yard is being worked, the Farming page of the craft
// window, and a quiet word when something ripens. What it all does is js/farm-play.js; the look is css/farm.css.
//
//   const FARMUI = UIFarm.init({ G, UI, confirm });  FARMUI.tick()   ten times a second, from the HUD
//   UIFarm.farmPage(G, UI)   UIFarm.wire(box, G, UI, again)   UIFarm.sig(G)      the page (js/main.js renderCraft)
//   UIFarm.sections.animals = { html(G, UI), wire(el, G, UI, again) }            js/livestock.js puts its part here
import * as I from './items.js';
import * as City from './city.js';
import * as Craft from './crafting.js';
import * as UIFish from './ui-fishing.js';
import { FARM, PLANT_OF, plotState, yardCap, animalState } from './farming.js';
import { waitWords, plantName } from './farm-play.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export const matIcon = (UI, id) => UI.itemIcon({ type: 'mat', id }, { source: I.MATERIALS[id]?.source });
const DROP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5C11 6 12.6 8 12.6 10.4A4.6 4.6 0 0 1 3.4 10.4C3.4 8 5 6 8 1.5Z" fill="#6cc4ee" stroke="#0c2a38" stroke-width="1"/><path d="M5.6 10.4A2.6 2.6 0 0 0 7.6 12.8" stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>';
const SACK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.4 4.4H10.6C13.4 7 14 13.6 12.4 14.4H3.6C2 13.6 2.6 7 5.4 4.4Z" fill="#b08a55" stroke="#2b1c0e" stroke-width="1"/><path d="M5 2.2L6.2 4.4H9.8L11 2.2L8 3Z" fill="#8a6638" stroke="#2b1c0e" stroke-width="1" stroke-linejoin="round"/><path d="M8 7V12M8 9L6 7.6M8 10.4L10.2 9" stroke="#3c7a2a" stroke-width="1.3" stroke-linecap="round"/></svg>';
const DOING = { harvest: 'Harvesting', water: 'Watering', compost: 'Digging in compost', plant: 'Planting' };
const VERB = { plant: 'Plant', water: 'Water', compost: 'Dig in compost', harvest: 'Harvest', learn: 'Learn Farming' };

// ---------------------------------------------------------------- the card, the picker, the strip
export function init({ G, UI, confirm }) {
  const hud = document.querySelector('#hud'), card = el('div', 'hidden'), live = el('div', 'fc-live');
  card.id = 'farmcard'; card.setAttribute('role', 'group'); card.setAttribute('aria-label', 'Your yard'); live.setAttribute('aria-live', 'polite');
  hud.append(card, live);
  const pickBox = el('div', 'fc-pick hidden'), main = el('div', 'fc-main'); pickBox.setAttribute('role', 'listbox'); pickBox.setAttribute('aria-label', 'What to plant'); card.append(pickBox, main);
  let here = null, news = G.farmNews?.id || 0;
  // new words without losing the button that has the keyboard
  const paint = (box, html) => {
    if (box._h === html) return false;
    const a = document.activeElement, key = box.contains(a) ? a.dataset.k : null, top = box.scrollTop;
    box._h = html; box.innerHTML = html; box.scrollTop = top;
    if (key) box.querySelector(`[data-k="${key}"]`)?.focus();
    return true;
  };
  const uproot = P => confirm(`Uproot the ${P.name}?`, P.kind === 'tree' && P.plot.grown ? 'It is full grown and bears again and again. Out of the ground it is firewood, and not even good firewood.' : 'You get nothing back for it, not even the seed.', () => G.farmAct(P.kind, P.slot, 'uproot'), 'Uproot');
  card.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    ev.stopPropagation(); if (ev.detail) b.blur();                // the mouse gives the keyboard back to the game
    const k = b.dataset.k, P = here;
    if (k === 'stop') G.farmStop();
    else if (k === 'page') G.ui = 'farm';
    else if (k === 'shut') { G.farmPick = null; tick(); }
    else if (P && k === 'uproot') uproot(P);
    else if (P && k.startsWith('seed:')) { if (b.getAttribute('aria-disabled') !== 'true') G.farmAct(P.kind, P.slot, 'plant', k.slice(5)); }
    else if (P && k.startsWith('do:')) { G.farmAct(P.kind, P.slot, k.slice(3)); tick(); }
  });
  // in the picker the arrows choose; Escape puts the seeds away
  pickBox.addEventListener('keydown', ev => {
    const list = [...pickBox.querySelectorAll('[data-k^="seed:"]')], i = list.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
    if (d && list.length) { ev.preventDefault(); ev.stopPropagation(); const b = list[(i + d + list.length) % list.length]; b.focus(); if (G.farmPick && b.getAttribute('aria-disabled') !== 'true') G.farmPick.sel = b.dataset.k.slice(5); tick(); }
    else if (ev.key === 'Escape') { ev.stopPropagation(); G.farmPick = null; tick(); }
    else if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation();      // the button's own
  });
  const marks = (p, ripe) => `<span class="fc-marks">${p.watered ? `<em class="w" title="Watered">${DROP}Watered</em>` : ripe ? '' : `<em class="off" title="Not watered yet">${DROP}Dry</em>`}${p.compost ? `<em class="c" title="${FARM.compostBonus} more when you pick it">${SACK}Compost</em>` : ''}</span>`;
  function body(P, key) {
    const { plot, st, plant } = P, act = P.act, btn = (k, words, cls = '', off = false) => `<button type="button" data-k="${k}" class="${cls}"${off ? ' disabled' : ''}>${words}</button>`;
    const place = P.kind === 'tree' ? 'Tree hole' : 'Bed', doing = P.busy ? 'One moment' : null, tree = P.kind === 'tree';
    let title, sub, extra = '';
    if (!plot) { title = `Empty ${place.toLowerCase()}`; sub = act === 'learn' ? 'Farming is free to learn.' : tree ? 'A sapling goes in here.' : 'Roots, seeds and herb seeds go in here.'; }
    else {
      title = esc(P.name);
      sub = st.ready ? `<b class="ripe">Ripe</b>${tree ? '. More will follow' : ''}` : `${tree && plot.grown ? 'Fruit' : tree ? 'First fruit' : 'Ripe'} in <b>${waitWords(st.left)}</b>`;
      extra = marks(plot, st.ready) + btn('uproot', 'Uproot', 'quiet', P.busy);
    }
    const mainAct = act === 'wait' ? '' : btn('do:' + act, `${doing || (tree && act === 'harvest' ? 'Pick' : VERB[act])}${doing ? '' : ` ${key}`}`, 'primary', P.busy);
    return `<i class="fc-ico">${plot ? matIcon(UI, plant.crop) : UI.profIcon('farming')}</i><div class="fc-t"><strong>${title}</strong><small>${sub}</small></div><div class="fc-do">${mainAct}${btn('page', 'Farm', 'quiet', false)}</div>${plot ? `<div class="fc-foot"><div class="fc-bar${st.ready ? ' full' : ''}" role="presentation"><i style="width:${(st.t * 100).toFixed(0)}%"></i></div>${extra}</div>` : ''}`;
  }
  function picker(P) {
    const S = G.farmSeeds(P.kind), sel = G.farmPick.sel, skill = G.char.prof.secondary.farming || 0;
    const rows = S.map(s => `<button type="button" role="option" data-k="seed:${s.id}" aria-selected="${s.id === sel}" aria-disabled="${!s.ok}" class="${s.id === sel ? 'sel' : ''}${s.ok ? '' : ' cannot'}"><i>${matIcon(UI, s.id)}</i><span><b>${esc(s.name)}</b><small>Tier ${s.tier} · ${P.kind === 'tree' ? 'first fruit' : 'ripe'} in ${waitWords(s.ms)}${s.gives !== s.id ? ` · gives ${esc(I.MATERIALS[s.gives].name)}` : ''}</small></span><em>${s.ok ? 'x' + s.qty : `Farming ${s.req}<small>you have ${skill}</small>`}</em></button>`).join('');
    const none = P.kind === 'tree' ? 'No sapling in your bag. Wild fruit trees drop one now and then.' : 'Nothing in your bag will grow. Dig up wild roots: they go in as they are. Seeds turn up with wild crops and herbs.';
    return `<header><b>What goes in?</b><button type="button" data-k="shut" class="quiet" aria-label="Close">&times;</button></header><div class="fc-list">${rows || `<p>${none}</p>`}</div>`;
  }
  function tick() {
    if (G.farmNews && G.farmNews.id !== news) { news = G.farmNews.id; const N = G.farmNews; UI.Toasts.toast({ kind: 'farm', title: 'Ripe in your yard', text: N.names.slice(0, 2).join(', ') + (N.names.length > 2 ? ' and more' : ''), sub: N.n > 1 ? n(N.n, 'plot') : '', icon: matIcon(UI, N.crop), ttl: 3600 }); }
    const R = G.farmRun, P = G.mode === 'yard' && G.hero?.alive && G.farm ? G.farmHere() : null, on = !!(P || R);
    here = P;
    if (card._on !== on) { card._on = on; card.classList.toggle('hidden', !on); hud.classList.toggle('atplot', on); }
    if (!on) { main._h = null; if (pickBox._on) { pickBox._on = false; pickBox.classList.add('hidden'); } return; }
    if (R) paint(main, `<i class="fc-ico">${R.item ? matIcon(UI, R.item) : UI.profIcon('farming')}</i><div class="fc-t"><strong>${DOING[R.what]}${R.item ? ` ${esc(I.MATERIALS[R.item].name)}` : ''}</strong><small>${R.done} of ${R.total}</small></div><div class="fc-do"><button type="button" data-k="stop">Stop</button></div><div class="fc-foot"><div class="fc-bar full"><i style="width:${(100 * R.done / R.total).toFixed(0)}%"></i></div></div>`);
    else { paint(main, body(P, `<kbd>${esc(UI.Keys.label('interact'))}</kbd>`)); const say = P.busy ? '' : P.label; if (live._t !== say) live.textContent = live._t = say; }
    const open = !R && !!P && !!G.farmPick;
    if (open) paint(pickBox, picker(P));
    if (pickBox._on !== open) {
      const had = pickBox.contains(document.activeElement);
      pickBox._on = open; pickBox.classList.toggle('hidden', !open);
      if (open) (pickBox.querySelector('.sel') || pickBox.querySelector('button')).focus({ preventScroll: true }); else { pickBox._h = null; if (had) document.activeElement.blur(); }
    }
  }
  return { tick, card };
}

// ---------------------------------------------------------------- the Farming page of the craft window
export const sections = {
  animals: {
    html(G, UI) {
      const now = G.farmNow(), A = G.farm?.animals || [];
      if (!A.length) return `<p class="trade-note">None yet. Buy a Livestock Lead (${I.MATERIALS.livestock_lead.fair}g) from any supplier, walk up to a calm cow or sheep in Furrowfield or Millbrook Downs, and bring it home. The next monster it meets will not mind who it belongs to.</p>`;
      return `<div class="farmrows">${A.map(a => { const K = FARM.animals[a.kind], st = animalState(a, now); return `<div><i>${matIcon(UI, K.makes)}</i><span><b>${esc(a.name || K.name)}</b><small>${a.state === 'led' ? 'On the lead' : a.resting ? 'Resting until you have a bigger yard' : st.ready ? `${esc(I.MATERIALS[K.makes].name)} is ready` : st.hungry ? 'Hungry, and looking at you' : `${esc(I.MATERIALS[K.makes].name)} in ${waitWords(st.left)}`}</small></span></div>`; }).join('')}</div>`;
    },
  },
};
export const sig = G => [G.farmRev, G.farmError, G.mode === 'yard', Math.floor(G.farmNow() / 20e3), G.farm?.plots.filter(p => p.ready_at <= G.farmNow()).length, G.farmRun?.done].join();
const capWords = c => `${n(c.beds, 'bed')}, ${n(c.trees, 'tree hole')} and room for ${n(c.animals, 'animal')}`;
function yardWords(G) {
  const y = G.farm.yard, c = yardCap(y.grid), plot = City.plotById(y.property), at = plot?.name || (y.grid[0] * y.grid[1] <= 64 ? 'your studio flat' : 'your store');
  const next = City.TIER_ORDER.map(t => City.TIERS[t]).find(t => yardCap(t.grid).beds > c.beds);
  return `<p class="farmyard">Behind ${esc(at)}: <b>${capWords(c)}</b>.${next ? ` Next size up, a ${esc(next.label.toLowerCase())}: about ${capWords(yardCap(next.grid))}.` : ' There is no bigger one. Do not let it go to your head.'}</p>`;
}
function growing(G, UI) {
  const now = G.farmNow(), by = new Map(), rest = G.farm.plots.filter(p => p.resting).length;
  for (const p of G.farm.plots) if (!p.resting && PLANT_OF[p.crop]) { const g = by.get(p.crop) || { crop: p.crop, kind: p.kind, n: 0, ripe: 0, dry: 0, next: Infinity, t: 0 }, st = plotState(p, now); by.set(p.crop, g); g.n++; if (st.ready) g.ripe++; else { if (!p.watered) g.dry++; if (st.left < g.next) { g.next = st.left; g.t = st.t; } } }
  const rows = [...by.values()].sort((a, b) => b.ripe - a.ripe || a.next - b.next).map(g => `<div${g.ripe ? ' class="ripe"' : ''}><i>${matIcon(UI, g.crop)}</i><span><b>${esc(plantName(g.crop))}</b><small>${n(g.n, g.kind === 'tree' ? 'tree' : 'bed')}${g.dry ? ` · ${g.dry} dry` : ''}</small></span><u><s style="width:${g.next === Infinity ? 100 : (g.t * 100).toFixed(0)}%"></s></u><em>${g.ripe ? `${g.ripe === g.n ? 'Ripe' : g.ripe + ' ripe'}` : ''}${g.next < Infinity ? `<small>${g.ripe ? 'next' : g.n > 1 ? 'first' : ''} in ${waitWords(g.next)}</small>` : ''}</em></div>`).join('');
  return `${rows ? `<div class="farmrows grow">${rows}</div>` : '<p class="trade-note">Nothing is growing. The soil is patient, but it has noticed.</p>'}${rest ? `<p class="trade-note">${n(rest, 'plot')} ${rest === 1 ? 'is' : 'are'} resting: this yard is too small for all you have. Nothing is lost; they carry on when you have the room.</p>` : ''}`;
}
function work(G, UI) {
  const home = G.mode === 'yard', R = G.farmRun, jobs = w => G.farmJobs(w).length, off = c => (home && c && !R ? '' : ' disabled');
  const b = (what, words) => { const c = jobs(what); return `<button data-farmall="${what}"${off(c)}${what === 'harvest' ? ' class="primary"' : ''}>${words}${c ? ` <em>${c}</em>` : ''}</button>`; };
  const seeds = [...G.farmSeeds('bed'), ...G.farmSeeds('tree')];
  const chip = s => { const c = s.ok ? G.farmJobs('plant', s.id).length : 0; return `<button data-farmplant="${s.id}"${off(c)} title="${s.ok ? `${s.plant.kind === 'tree' ? 'First fruit' : 'Ripe'} in ${waitWords(s.ms)}` : `Needs Farming ${s.req}`}"><i>${matIcon(UI, s.id)}</i><span>${esc(s.name)} <em>x${s.qty}</em><small>${s.ok ? waitWords(s.ms) : `Farming ${s.req}`}</small></span></button>`; };
  return `${R ? `<div class="farmrun"><span>${DOING[R.what]}: ${R.done} of ${R.total}</span><div class="bar"><i style="width:${(100 * R.done / R.total).toFixed(0)}%"></i></div><button data-farmstop>Stop</button></div>`
    : `<div class="farmdo">${b('harvest', 'Harvest all ripe')}${b('water', 'Water all')}${G.counts().farm_compost ? b('compost', 'Compost all') : ''}</div>`}
    <h4>Plant all with</h4><div class="supplies farmseeds">${seeds.map(chip).join('') || '<small>Nothing in your bag will grow. Wild roots go in as they are; seeds and saplings turn up with what you pick.</small>'}</div>
    ${home ? '' : '<p class="trade-note">To work the yard you have to be in it: out of the back door of your store or your studio flat.</p>'}`;
}
export function farmPage(G, UI) {
  const p = G.char.prof, knows = id => Craft.knows(p, id);
  const learn = (id, words) => `<div class="learnbox"><i>${UI.profIcon(id)}</i><div><p>${words}</p><button class="primary" data-sec="${id}">Learn ${I.PROFESSIONS[id].name}</button></div></div>`;
  const farming = knows('farming') ? UIFish.skillBar('Farming', p.secondary.farming || 0) : learn('farming', 'Dig up wild roots, pick wild crops and fruit, and grow them again in the yard behind your building. Plants grow by the real clock, whether you watch or not. Free to learn.');
  const wood = knows('lumberjacking') ? UIFish.skillBar('Lumberjacking', p.secondary.lumberjacking || 0) : learn('lumberjacking', 'Fell the marked trees in any field for wood. The harder the zone, the better the wood. The axe is included; nobody has asked for it back. Free to learn.');
  if (!G.farm) return `<div class="farmpage">${farming}${wood}<p class="trade-note">${esc(G.farmError || 'Looking over the fence...')}</p><button data-farmload>Look again</button></div>`;
  return `<div class="farmpage"><div class="farmskills">${farming}${wood}</div>${G.farmError ? `<p class="fishneed">${esc(G.farmError)}</p>` : ''}
    <div class="fishcols"><div><h4>Growing</h4>${growing(G, UI)}<h4>Your yard</h4>${yardWords(G)}</div>
    <div>${knows('farming') ? `<h4>Work the yard</h4>${work(G, UI)}` : ''}<h4>Animals</h4><section id="farm-animals">${sections.animals.html(G, UI)}</section></div></div></div>`;
}
// The window is painted anew when something changes: the button that had the keyboard has it again afterwards.
const ATTRS = ['farmall', 'farmplant', 'farmstop', 'farmload'];
let held = null;
export const hold = () => { const a = document.activeElement, k = a?.closest('.farmpage') && ATTRS.find(x => x in a.dataset); held = k ? `[data-${k}="${a.dataset[k]}"]` : null; };
export function wire(box, G, UI, again) {
  if (!box.querySelector('.farmpage')) return;
  const on = (sel, fn) => box.querySelectorAll(sel).forEach(b => { b.onclick = () => { fn(b); again(); }; });
  on('[data-farmall]', b => { G.farmAll(b.dataset.farmall); });
  on('[data-farmplant]', b => { G.farmAll('plant', b.dataset.farmplant); });
  on('[data-farmstop]', () => G.farmStop());
  on('[data-farmload]', () => { G.farmLoad().then(again); });
  const a = box.querySelector('#farm-animals'); if (a) sections.animals.wire?.(a, G, UI, again);
  if (held) { (box.querySelector(held + ':not(:disabled)') || box.querySelector('[data-farmstop]'))?.focus({ preventScroll: true }); held = null; }
}
