// The attack button at the left end of the action bar: your own attack, on and off (Tim: "show some way that it's active when you
// are attacking something, so you can turn off and on attacking"). It keeps no state: it shows G.control.attacking().
import * as Keys from './ui-keys.js';
import * as Layout from './ui-layout.js';
import * as Prefs from './ui-prefs.js';
import { taken } from './ui-meter.js';
import { attackIcon } from './ui-icons.js';

let G = null, btn = null, on = null, tip = null, drawn = '', fitAt = 0, fitted = '', lift = 0;
const POD = 67;      // the quick items two by two, css/hover.css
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
// What fits in the row: the button, the skills and the quick items (js/ui-items.js) between the chat and the menu keys. Else the
// items go under the skills (`stack`), and if that is still too wide the button leaves the bar (`tight`). Worked out from the
// widths of the parts, never from how they stand now, so it cannot flicker between two answers.
function fit() {
  if (Layout.editing()) return;      // it does not change its shape while it is being moved
  const bar = btn.parentElement, skills = document.getElementById('skillbar'), items = document.getElementById('itembar'), raise = document.getElementById('raisebar')?.offsetWidth || 0, b = bar.getBoundingClientRect(), S = skills.getBoundingClientRect(); if (!b.width || !S.width) return;
  const k = S.width / skills.offsetWidth, m = document.querySelector('#menubar .micro')?.getBoundingClientRect(), chat = document.getElementById('chat')?.getBoundingClientRect(), mid = b.left + b.width / 2;
  const beside = r => !!r?.width && r.top < b.bottom && r.bottom > b.top, right = beside(m) ? m.left : innerWidth, left = beside(chat) ? chat.right + taken() * (Prefs.ui.scale || 1) : 0;      // the width the chat gave the meter is not free: the bar would spread into it and push the meter out
  const pad = bar.offsetWidth - bar.clientWidth + parseFloat(getComputedStyle(bar).paddingLeft) * 2, half = (attack, pod) => k * (pad + skills.offsetWidth + (raise && pod ? raise + 9 : 0) + (attack ? btn.offsetWidth + 9 : 0) + (pod ? POD + 9 : 0)) / 2;
  const stack = !!items && (matchMedia('(pointer: coarse)').matches || mid + half(true, true) > right - 4 || mid - half(true, true) < left + 4);
  bar.classList.toggle('stack', stack); bar.classList.toggle('tight', beside(m) && mid + half(true, false) > right);
  const hud = document.getElementById('hud'), row = stack ? items.offsetHeight + 7 : 0; if (row !== lift) { lift = row; hud.classList.toggle('itemrow', !!row); hud.style.setProperty('--itemrow', row + 'px'); }      // what stands over the bar goes up with it
}
/** Once a frame. */
export function sync() {
  if (!btn || !G.hero || !G.char) return;
  const now = performance.now(), size = innerWidth + 'x' + innerHeight + 'x' + (Prefs.ui.scale || 1); if (now > fitAt || size !== fitted) { fitAt = now + 500; fitted = size; fit(); }      // a new window size at once: the meter measures the bar half a second later (js/ui-meter.js)
  const cls = G.char.cls, w = G.char.equip?.[cls === 'stocker' ? 'ranged' : 'main_hand'], sig = [cls, w?.base, w?.level, Keys.label('attack')].join();
  if (sig !== drawn) { drawn = sig; btn.innerHTML = `${attackIcon(cls, w)}<span class="k">${Keys.label('attack')}</span><i class="lit"></i>`; }
  const t = !!G.control.attacking(); if (t === on) return;
  on = t; btn.classList.toggle('on', t); btn.setAttribute('aria-pressed', String(t)); btn.setAttribute('aria-label', t ? 'Attack: on. Press to stop attacking' : 'Attack: off. Press to attack');
}
export const state = () => !!on;
