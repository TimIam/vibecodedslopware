// The attack button at the left end of the action bar: your own attack, on and off (Tim: "show some way that it's active when you
// are attacking something, so you can turn off and on attacking"). It keeps no state: it shows G.control.attacking().
import * as Keys from './ui-keys.js';
import { attackIcon } from './ui-icons.js';

let G = null, btn = null, on = null, tip = null, drawn = '', fitAt = 0;
export function init(o) {
  ({ G } = o); tip = o.showTip;
  btn = document.createElement('button'); btn.id = 'btn-attack'; btn.type = 'button';
  document.getElementById('skillbar')?.before(btn);
  btn.onclick = () => { G.control.toggle(); sync(); };
  btn.onpointerenter = ev => ev.pointerType !== 'touch' && tip?.(ev, lines(), { icon: btn.querySelector('svg')?.outerHTML, foot: 'action bar' }); btn.onpointerleave = () => o.hideTip?.();
}
function lines() {
  const b = G.hero?.basic || {}, melee = (b.range || 3) < 5;
  return [{ text: 'Attack', color: '#ffd36b' }, { text: `${b.name || 'Your weapon'} · ${Keys.pretty(Keys.keysOf('attack')[0]) || 'no key'}`, color: '#ccc' },
    { text: `Turns your own attack on and off. On: you go for the enemy you selected, or for the nearest one, ${melee ? 'run up to it and stay on it' : 'from where your weapon reaches'}. Off: you stop, and it stays selected.`, cls: 'desc' },
    { text: 'Right-click on an enemy does the same. Crowd control on it turns this off.', cls: 'dim' }];
}
/** Would the bar with the button in it run under the menu keys? */
function fit() {
  const bar = btn.parentElement, b = bar.getBoundingClientRect(), m = document.querySelector('#menubar .micro')?.getBoundingClientRect(); if (!m || !b.width) return;
  const full = b.width + (bar.classList.contains('tight') ? btn.getBoundingClientRect().width * 1.16 : 0);
  bar.classList.toggle('tight', m.top < b.bottom && m.bottom > b.top && b.left + (b.width + full) / 2 > m.left);
}
/** Once a frame. */
export function sync() {
  if (!btn || !G.hero || !G.char) return;
  const now = performance.now(); if (now > fitAt) { fitAt = now + 500; fit(); }
  const cls = G.char.cls, w = G.char.equip?.[cls === 'stocker' ? 'ranged' : 'main_hand'], sig = [cls, w?.base, w?.level, Keys.label('attack')].join();
  if (sig !== drawn) { drawn = sig; btn.innerHTML = `${attackIcon(cls, w)}<span class="k">${Keys.label('attack')}</span><i class="lit"></i>`; }
  const t = !!G.control.attacking(); if (t === on) return;
  on = t; btn.classList.toggle('on', t); btn.setAttribute('aria-pressed', String(t)); btn.setAttribute('aria-label', t ? 'Attack: on. Press to stop attacking' : 'Attack: off. Press to attack');
}
export const state = () => !!on;
