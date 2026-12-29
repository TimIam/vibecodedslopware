// The four quick items at the right end of the action bar, two by two beside the skills (Tim: "kind of like League of Legends
// has"): what a key drinks or throws, how many are left, how long until the next. They were only to be seen in the bag before.
// It keeps no state: it shows G.quickSlots(), uses G.useQuick() and G.setQuick(). Where there is no room beside the skills
// they stand in a row under them (the class `stack`, given by fit() in js/ui-attack.js).
import * as Keys from './ui-keys.js';
import * as I from './items.js';
import { itemIcon } from './ui-icons.js';

let G = null, o = null, box = null, cells = [], next = 0, open = null;
const inBag = id => { let best = null; for (const it of G.char.bag.slots) if (it?.type === 'consumable' && it.id === id && (!best || (it.potency || 0) > (best.potency || 0))) best = it; return best; };      // the one the key would use (consumableIdx in js/game.js)
const held = () => { const it = o.dragged?.(); return it?.type === 'consumable' ? it : null; };

/** init({ G, showTip, hideTip, dragged() -> the bag's item under way, changed() }) */
export function init(opts) {
  o = opts; ({ G } = o);
  box = document.createElement('div'); box.id = 'itembar'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Quick items');
  cells = [0, 1, 2, 3].map(i => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.quick = i; b.innerHTML = '<span class="pic"></span><i class="cd"></i><span class="cdn"></span><span class="k"></span><span class="n"></span>';
    b.onclick = ev => { if (ev.detail) b.blur(); G.useQuick(i); o.changed?.(); next = 0; sync(); };      // (a button left in focus would drink another at the next Space)
    b.onpointerenter = ev => { if (ev.pointerType === 'touch') return; open = { i, ev }; tell(); };
    b.onpointerleave = () => { open = null; o.hideTip?.(); };
    b.ondragover = ev => { if (held()) { ev.preventDefault(); b.classList.add('over'); } };
    b.ondragleave = () => b.classList.remove('over');
    b.ondrop = ev => { ev.preventDefault(); b.classList.remove('over'); const it = held(); if (it) G.setQuick(i, it.id); o.hideTip?.(); o.changed?.(); next = 0; sync(); };
    box.append(b);
    return { b, pic: b.children[0], cd: b.children[1], cdn: b.children[2], k: b.children[3], n: b.children[4], was: {} };
  });
  document.getElementById('skillbar')?.after(box);
}
const WHAT = { heal: 'Heals you at once.', buff: 'Makes you stronger for a while.', poison: 'Poisons your weapon for a while.', damage: 'Thrown at enemies: hurts everybody it bursts over.', meal: 'Eaten sitting still, out of combat.' };
function tell() {
  const q = open && G.quickSlots()[open.i]; if (!q) return;
  const it = inBag(q.id), key = Keys.pretty(Keys.keysOf('quick' + q.slot)[0]);
  const lines = it ? I.itemTooltip(it).filter(l => !/^Fair price /.test(l.text)) : [{ text: q.name, color: '#ffd36b' }, { text: WHAT[q.effect] || '', cls: 'desc' }, { text: 'None in your bag.', color: '#ff9a8a' }];
  o.showTip?.(open.ev, [...lines, { text: `${key ? 'Key ' + key : 'No key'} · ${q.count} in your bag${q.cooldown ? ` · ${q.cooldown} s between uses` : ''}`, color: '#ccc' },
    { text: 'Drag a potion, flask, elixir, poison or dish here from your bag to change it.', cls: 'dim' }], { icon: picture(q, it), foot: 'quick item' });
}
const picture = (q, it) => itemIcon(it || { type: 'consumable', rarity: 'common', ...I.CONSUMABLES[q.id], id: q.id });

/** Once a frame; looks ten times a second. */
export function sync(now = performance.now()) {
  if (!box || !G.hero || !G.char || now < next) return; next = now + 100;
  const carry = held(); box.classList.toggle('take', !!carry);
  for (const q of G.quickSlots()) {
    const c = cells[q.slot], w = c.was, it = inBag(q.id), pic = q.id + '|' + (it?.rarity || ''), key = Keys.label('quick' + q.slot), left = q.left > 0 ? Math.ceil(q.left) : 0;
    if (w.pic !== pic) { w.pic = pic; c.pic.innerHTML = picture(q, it); }
    if (w.key !== key) { w.key = key; c.k.textContent = key; }
    if (w.n !== q.count) { w.n = q.count; c.n.textContent = q.count > 99 ? '99+' : q.count; c.b.classList.toggle('none', !q.count); }
    c.cd.style.setProperty('--p', q.left > 0 ? Math.min(1, q.left / Math.max(0.01, q.cooldown)).toFixed(3) : '0');
    if (w.left !== left) { if (w.left && !left && q.count) { c.b.classList.remove('back'); void c.b.offsetWidth; c.b.classList.add('back'); } w.left = left; c.cdn.textContent = left || ''; c.b.classList.toggle('wait', !!left); }
    const say = `${q.name}, ${q.count} in your bag${key ? `, key ${key}` : ''}${left ? ', not ready' : ''}`; if (w.say !== say) { w.say = say; c.b.setAttribute('aria-label', say); if (open?.i === q.slot && !carry) tell(); }
  }
}
export const state = () => cells.map(c => ({ name: c.b.getAttribute('aria-label'), n: c.n.textContent, cd: c.cdn.textContent, key: c.k.textContent, none: c.b.classList.contains('none') }));
