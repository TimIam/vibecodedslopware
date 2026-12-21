// Aisle of the Damned: the pet bar, WoW style. A small row over the action bar while the hero has a live,
// controllable pet (the Wrangler's Cart Golem; combat.js petOf). Hidden otherwise.
//   [pet frame: name + health]  Attack  Follow  Stay  | the pet's own skills |  Aggressive  Defensive  Passive | Cart
// Cart (the Wrangler's golem only, js/cart.js) opens the bag window at the golem's basket; its badge counts stacks.
// Left-click gives the order or stance (or uses the skill); right-click on a pet skill switches its autocast,
// shown as a turning ring. Keys: the 'pet*' actions of js/ui-keys.js (Shift+1..7 unless rebound).
// The rules (what each stance and order does) are in combat.js (petCommand, petPick, stepPet).
// The stance and autocast choices are remembered between sessions (localStorage) and given to every new pet.
import * as Keys from './ui-keys.js';
import { petIcon } from './ui-icons.js';
import { pair } from './ui-format.js';

const SAVE = 'aotd.pet.v1';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const ORDERS = [
  { id: 'attack', key: 'petAttack', name: 'Attack', text: 'Send your pet at your target. It keeps at it until the target drops or you call it back, whatever its stance.' },
  { id: 'follow', key: 'petFollow', name: 'Follow', text: 'Your pet drops the fight, comes back to you and follows. For 4 s it picks no new fight on its own.' },
  { id: 'stay', key: 'petStay', name: 'Stay', text: 'Your pet holds this spot. It hits what its stance picks only when it is in reach, and leaves the spot only for an Attack order.' },
];
export const STANCES = [
  { id: 'aggressive', key: 'petAggressive', name: 'Aggressive', text: 'Your pet goes for any enemy within 12 m of itself, as well as what you fight.' },
  { id: 'defensive', key: 'petDefensive', name: 'Defensive', text: 'Your pet attacks what you attack and whatever is attacking you or it. The default.' },
  { id: 'passive', key: 'petPassive', name: 'Passive', text: 'Your pet never attacks on its own. Only an order sends it in: Attack, or Sic \'Em.' },
];

let G = null, tip = null, untip = null, bar = null, lastPet = null, lastSkills = '', openCart = null;
let saved = load();
function load() { try { const v = JSON.parse(globalThis.localStorage?.getItem(SAVE) || 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
function store() { try { globalThis.localStorage?.setItem(SAVE, JSON.stringify(saved)); } catch { } }

export function init(o) {
  ({ G } = o); tip = o.showTip; untip = o.hideTip; openCart = o.openCart;
  bar = document.createElement('div');
  bar.id = 'petbar'; bar.hidden = true;
  bar.innerHTML = `<div class="petframe" role="button" title="Your pet: click to target it"><div class="pname"></div><div class="bar hp"><i></i><span></span></div></div><div class="pslots"></div>`;
  document.getElementById('actionbar')?.appendChild(bar);
  bar.querySelector('.petframe').onclick = () => { const p = G.pet(); if (p) G.selectTarget(p); };
  bar.addEventListener('click', ev => { const b = ev.target.closest('[data-pet]'); if (b) press(b.dataset.pet); });
  bar.addEventListener('contextmenu', ev => {
    const b = ev.target.closest('[data-pet^="skill:"]'); ev.preventDefault(); if (!b) return;
    toggleAuto(b.dataset.pet.slice(6));
  });
  Keys.onChange(() => { lastSkills = ''; });
}

// a key from main.js: 'petAttack' ... 'petPassive', 'petSkill1'
export function action(act) {
  const o = [...ORDERS, ...STANCES].find(x => x.key === act);
  if (o) return press(o.id);
  const m = act.match(/^petSkill(\d)$/), k = m && G.pet()?.petSkills[+m[1] - 1];
  return k ? press('skill:' + k.id) : null;
}

function press(id) {
  if (id === 'cart') { openCart?.(); return { ok: true }; }
  if (!G.pet()) return G.petCommand(id);       // says "no pet"
  if (id.startsWith('skill:')) return G.petSkill(id.slice(6));
  const r = G.petCommand(id);
  if (r.ok && STANCES.some(s => s.id === id)) { saved.stance = id; store(); }
  sync();
  return r;
}
function toggleAuto(id) {
  const on = G.petAutocast(id);
  if (on == null) return;
  (saved.autocast ||= {})[id] = on; store();
  G.say?.(`${G.pet().petSkills.find(k => k.id === id).name}: autocast ${on ? 'on' : 'off'}.`);
  sync();
}

function slotHtml(id, icon, keyId) {
  return `<button class="pslot" data-pet="${esc(id)}"><span class="k">${esc(keyId ? Keys.label(keyId) : '')}</span>${icon}<div class="cd"></div><i class="ring"></i></button>`;
}
function build(p) {
  const sk = p.petSkills.map((k, i) => slotHtml('skill:' + k.id, petIcon(k.id), i < 1 ? 'petSkill' + (i + 1) : null)).join('');
  bar.querySelector('.pslots').innerHTML = ORDERS.map(o => slotHtml(o.id, petIcon(o.id), o.key)).join('')
    + (sk ? `<i class="sep"></i>${sk}<i class="sep"></i>` : '<i class="sep"></i>') + STANCES.map(s => slotHtml(s.id, petIcon(s.id), s.key)).join('')
    + (G.char?.cart ? `<i class="sep"></i>${slotHtml('cart', petIcon('cart'), 'bag')}` : '');
  bar.querySelector('[data-pet="cart"]')?.insertAdjacentHTML('beforeend', '<b class="n"></b>');
  for (const b of bar.querySelectorAll('[data-pet]')) {
    b.onmouseenter = ev => tip?.(ev, lines(b.dataset.pet), { icon: b.querySelector('svg')?.outerHTML, foot: 'pet bar' });
    b.onmouseleave = () => untip?.();
  }
}
function lines(id) {
  const p = G.pet();
  if (id === 'cart') {
    const c = G.char.cart, n = c.slots.filter(Boolean).length;
    return [{ text: 'Cart', color: '#ffd36b' }, { text: `${n} of ${c.slots.length} slots used`, color: '#ccc' },
      { text: 'Extra bag space while the golem is out. Drag items in and out in the bag window, or Ctrl-click them. When the bag is full, loot goes in the cart. If the golem dies, everything in it falls on the ground; dismissed or left behind, it keeps it all.', cls: 'desc' }];
  }
  if (id.startsWith('skill:')) {
    const k = p?.petSkills.find(x => x.id === id.slice(6)); if (!k) return [];
    return [{ text: k.name, color: '#ffd36b' }, { text: `pet skill · ${k.range} m`, color: '#ccc' }, { text: k.description || '', cls: 'desc' }, { rule: true },
      { row: ['Cooldown', `${k.cooldown}s`] }, { row: ['Autocast', p.autocast[k.id] ? 'on' : 'off'] }, { text: 'Right-click: autocast on / off', cls: 'dim' }];
  }
  const o = [...ORDERS, ...STANCES].find(x => x.id === id);
  const kind = ORDERS.includes(o) ? 'pet order' : 'pet stance';
  return [{ text: o.name, color: '#ffd36b' }, { text: `${kind} · ${Keys.pretty(Keys.keysOf(o.key)[0]) || 'no key'}`, color: '#ccc' }, { text: o.text, cls: 'desc' }];
}

/** Called with the HUD (10 times a second): show or hide, and light the current stance, order and autocast. */
export function sync() {
  if (!bar || !G) return;
  const h = G.hero;
  if (h && !h._petPrefs) {                                   // stance and autocast for the next pet summoned
    h._petPrefs = true;
    if (saved.stance) h.petStance = saved.stance;
    if (saved.autocast) h.petAutocast = { ...saved.autocast };
  }
  const p = G.pet?.() || null;
  bar.hidden = !p;
  document.getElementById('hud')?.classList.toggle('haspet', !!p);
  if (!p) { lastPet = null; return; }
  if (p !== lastPet) {                                       // a pet already out when the prefs loaded
    lastPet = p;
    if (saved.stance && p.stance !== saved.stance) G.petCommand(saved.stance, true);
    for (const [id, on] of Object.entries(saved.autocast || {})) if (p.autocast[id] != null && p.autocast[id] !== on) G.petAutocast(id, on);
  }
  const sig = p.id + ':' + p.petSkills.map(k => k.id).join(',');
  if (sig !== lastSkills) { lastSkills = sig; build(p); }
  bar.querySelector('.pname').textContent = p.name;
  const hb = bar.querySelector('.bar.hp');
  hb.querySelector('i').style.width = (100 * Math.max(0, p.hp) / Math.max(1, p.maxHp)).toFixed(1) + '%';
  hb.querySelector('span').textContent = pair(Math.round(p.hp), Math.round(p.maxHp));
  hb.classList.toggle('low', p.hp < p.maxHp * 0.3);
  const w = G.world;
  for (const b of bar.querySelectorAll('[data-pet]')) {
    const id = b.dataset.pet;
    let on = false, cd = 0, total = 1, auto = false;
    if (id === 'cart') { const n = G.char.cart.slots.filter(Boolean).length; b.querySelector('.n').textContent = n ? n : ''; continue; }
    if (id.startsWith('skill:')) {
      const k = p.petSkills.find(x => x.id === id.slice(6));
      auto = !!p.autocast[k.id];
      cd = Math.max(0, (p.cooldowns[k.id] || 0) - w.t); total = k.cooldown || 1;
    } else if (id === 'attack') on = p.orderTarget != null;
    else if (id === 'follow') on = p.order !== 'stay' && p.orderTarget == null;
    else if (id === 'stay') on = p.order === 'stay';
    else on = p.stance === id;
    b.classList.toggle('on', on);
    b.classList.toggle('auto', auto);
    b.querySelector('.cd').style.setProperty('--p', Math.min(1, cd / total).toFixed(3));
  }
}

/** For tests: what the bar shows. */
export function state() {
  if (!bar) return null;
  return { shown: !bar.hidden, buttons: [...bar.querySelectorAll('[data-pet]')].map(b => ({ id: b.dataset.pet, on: b.classList.contains('on'), auto: b.classList.contains('auto'), key: b.querySelector('.k').textContent })) };
}
