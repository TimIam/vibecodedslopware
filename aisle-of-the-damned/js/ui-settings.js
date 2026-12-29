// Aisle of the Damned: the settings window (the Graphics page is js/ui-gfx.js; camera shake and hit pause strength, UI scale,
// nameplates, tutorial tips, volume, key bindings) and the loading screen / zone-transition fade with gameplay
// tips. Settings live in js/ui-prefs.js, key bindings in js/ui-keys.js.
import * as Prefs from './ui-prefs.js';
import * as Win from './ui-windows.js';
import * as Keys from './ui-keys.js';
import * as Tips from './ui-tutorial.js';
import * as Gfx from './ui-gfx.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ctx = { env: null, rescale: null, feel: null }, byKey = false;   // byKey: the last thing touched was the keyboard
let tab = 'general', listen = null, notice = null;   // which page is showing; the key button waiting for a press; the last rebind message

const PLATES = [['smart', 'Smart', 'Names fade with distance; far monsters at full health are hidden.'], ['all', 'All', 'Every nameplate in range, stacked so none overlap.'], ['minimal', 'Minimal', 'Only your target, bosses, and what is fighting you.']];
const TABS = [['general', 'Game'], ['graphics', 'Graphics'], ['sound', 'Sound'], ['keys', 'Keys']];
// the current key list, as [what, [keys], note] rows (the handbook prints the same list)
export const keyRows = () => [...Keys.ACTIONS.map(a => [a.label, Keys.keysOf(a.id).map(Keys.pretty), '']), ...Keys.FIXED];

// camera shake and hit pause strength go straight to the effects (js/vfx.js setFeel): 0 = off, 1 = as tuned, 1.5 = the most
function applyFeel() { try { ctx.feel?.({ shake: +Prefs.get('shakeAmt'), hitstop: +Prefs.get('hitstop') }); } catch (e) { console.warn('settings: feel', e); } }
const DRAGGED = new Set(['volume', 'music', 'sfx', 'ambience', 'uiVol', 'shakeAmt', 'hitstop']);   // sliders that apply while they move (the window is not redrawn under the pointer)
export function init(c) {
  ctx = { ...ctx, ...c };
  Gfx.init({ env: ctx.env, redraw: () => { if (tab === 'graphics') render(); } });
  applyFeel();
  Prefs.onChange(k => { if (k === 'uiScale') ctx.rescale?.(); if (k === 'shakeAmt' || k === 'hitstop') applyFeel(); if (k === 'gfxAuto' || (tab === 'graphics' && k === 'gfxCustom' && Prefs.get('gfx') !== 'custom')) return; if (!DRAGGED.has(k)) render(); });
  Keys.onChange(() => render());
  const box = document.querySelector('#settings');
  if (!box) return;
  addEventListener('keydown', () => { byKey = true; }, true); addEventListener('pointerdown', () => { byKey = false; }, true);
  // The keyboard inside the window: Tab walks it, the arrows walk a row of choices, Enter and Space press. None of
  // those reach the game while the focus is here (Enter would open the chat, the arrows would walk the hero).
  box.addEventListener('keydown', ev => {
    if (listen || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const b = ev.target.closest('.seg button, .set-tabs button'), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (b && step) { const all = [...b.parentElement.children].filter(x => !x.disabled); all[(all.indexOf(b) + step + all.length) % all.length].focus(); ev.preventDefault(); ev.stopPropagation(); }
    else if (ev.key === 'Enter' || (ev.key === ' ' && ev.target.matches('button'))) ev.stopPropagation();
  });
  box.addEventListener('click', ev => {
    if (Gfx.click(ev)) return;
    const kb = ev.target.closest('[data-kb]');
    if (kb) { const [id, slot] = kb.dataset.kb.split(':'); listen = listen && listen.id === id && listen.slot === +slot ? null : { id, slot: +slot }; notice = null; render(); return; }
    const t = ev.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; listen = null; render(); return; }
    const b = ev.target.closest('[data-set]');
    if (b) { const [k, v] = b.dataset.set.split('='); Prefs.set(k, v === 'true' ? true : v === 'false' ? false : v); return; }
    const a = ev.target.closest('[data-act]');
    if (a?.dataset.act === 'wins') { Win.resetAll(); flash(a, 'Windows reset'); }
    if (a?.dataset.act === 'tips') { Tips.reset(); flash(a, 'Tips will show again'); }
    if (a?.dataset.act === 'defaults') { Prefs.reset(); Win.resetAll(); render(); }
    if (a?.dataset.act === 'keys') { Keys.reset(); notice = { text: 'Every key is back where it started.' }; render(); }
  });
  box.addEventListener('input', ev => { if (Gfx.slide(ev, false)) return; const s = ev.target.closest('input[type=range]'); if (!s) return; const v = +s.value / 100; s.parentElement.querySelector('output').textContent = s.value + (s.dataset.u ?? '%'); s.style.setProperty('--v', pct(s)); if (s.dataset.k !== 'uiScale') Prefs.set(s.dataset.k, v); });
  box.addEventListener('change', ev => { if (Gfx.slide(ev, true)) return; const s = ev.target.closest('input[type=range]'); if (s) { if (!byKey) s.blur(); Prefs.set(s.dataset.k, +s.value / 100); if (s.dataset.k === 'music' && Prefs.get('musicMute') === true) Prefs.set('musicMute', false); } });   // the UI scale applies on release, so the slider does not move under the pointer; moving the music slider unmutes it
  // rebinding: the next key pressed anywhere goes to the waiting button, and to nothing else
  addEventListener('keydown', ev => {
    if (!listen) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const k = Keys.chord(ev) || Keys.norm(ev), { id, slot } = listen;   // Shift+1 binds as a chord
    if (['shift', 'control', 'alt', 'altgraph', 'meta'].includes(k)) return;            // wait for the key itself
    if (k === 'escape') { listen = null; notice = null; render(); return; }
    if (k === 'backspace' || k === 'delete') { Keys.clear(id, slot); listen = null; notice = { text: `"${Keys.name(id)}" lost that key.`, warn: !Keys.keysOf(id).length }; render(); return; }
    const r = Keys.set(id, slot, k);
    listen = null;
    notice = !r.ok ? { text: r.reason, warn: true }
      : r.displaced ? { text: `${Keys.pretty(k)} now does "${Keys.name(id)}". It was taken from "${Keys.name(r.displaced)}"${Keys.keysOf(r.displaced).length ? '.' : ', which has no key now.'}`, warn: !Keys.keysOf(r.displaced).length }
        : { text: `${Keys.pretty(k)} now does "${Keys.name(id)}".` };
    render();
  }, true);
  addEventListener('pointerdown', ev => { if (listen && !ev.target.closest?.('[data-kb]')) { listen = null; render(); } }, true);
  render();
}
export const listening = () => !!listen;
function flash(b, text) { const old = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = old; }, 1400); }
const pct = s => ((+s.value - +s.min) / Math.max(1, +s.max - +s.min) * 100).toFixed(1) + '%';
const seg = (key, list) => `<div class="seg">${list.map(([v, label, tip]) => `<button data-set="${key}=${v}" class="${String(Prefs.get(key)) === String(v) ? 'on' : ''}" title="${esc(tip)}">${esc(label)}</button>`).join('')}</div>`;
const toggle = (key, label, hint, extra = '') => `<div class="srow"><div><b>${esc(label)}</b><small>${esc(hint)}</small></div><div class="sctl">${extra}<button class="tog ${Prefs.get(key) ? 'on' : ''}" data-set="${key}=${!Prefs.get(key)}" aria-pressed="${!!Prefs.get(key)}">${Prefs.get(key) ? 'On' : 'Off'}</button></div></div>`;
const slider = (key, label, hint, min, max, step, extra = '', cls = '') => { const v = Math.round(Prefs.get(key) * 100); return `<div class="srow"><div><b>${esc(label)}</b><small>${esc(hint)}</small></div><div class="sctl">${extra}<label class="slide${cls}"><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${((v - min) / Math.max(1, max - min) * 100).toFixed(1)}%" aria-label="${esc(label)}"><output>${v}%</output></label></div></div>`; };
// the music row's mute: the slider keeps its level, so unmuting brings the same volume back (also the N key in game)
const muteBtn = () => { const m = Prefs.get('musicMute') === true; return `<button class="tog mute ${m ? 'on' : ''}" data-set="musicMute=${!m}" aria-pressed="${m}" title="${m ? 'Turn the music back on' : 'Silence the music only'} (N)">${m ? 'Muted' : 'Mute'}</button>`; };

const CAMS = [['classic', 'Above', 'From above, as always.'], ['third', 'Third person', 'Behind your hero, with the world round you.'], ['first', 'First person', 'Through your hero\'s own eyes.']];
function general() {
  return `<h4>Camera</h4>
    <div class="srow"><div><b>View</b><small>${esc(CAMS.find(c => c[0] === Prefs.get('camMode'))?.[2] || '')} ${esc(Keys.label('camera'))} changes it in the game. Shops are always seen from above.</small></div>${seg('camMode', CAMS)}</div>
    ${slider('camSens', 'Mouse sensitivity', 'How far the camera turns when you hold Alt, the middle button or a right drag and move the mouse.', 20, 300, 10)}
    ${slider('camFov', 'Field of view', 'How much you see at once in third and first person.', 50, 100, 1).replace(/%<\/output>/, '\u00b0</output>').replace('<input ', '<input data-u="\u00b0" ')}
    ${toggle('camInvert', 'Invert look', 'Mouse up looks down.')}
    ${toggle('camLook', 'Always mouse look', 'In third and first person the mouse turns the camera without a button. Click the world to start; Esc or any window gives the pointer back. Left click selects and right click attacks what the crosshair is on.')}
    ${toggle('camDrift', 'Camera turns by itself', 'Behind you, it comes round after you as you walk to a click, and keeps a boss in the picture. Your own turning always comes first.')}
    ${slider('camBob', 'Head bob', 'The nod of your steps in first person. 0% switches it off.', 0, 150, 10)}
    ${slider('shakeAmt', 'Camera shake', 'How hard the camera kicks on big hits, boss stomps and your own death. 0% switches it off.', 0, 150, 10)}
    ${slider('hitstop', 'Hit pause', 'The split-second freeze when a heavy blow lands. 0% switches it off.', 0, 150, 10)}
    ${toggle('fade', 'Loading screens', 'Cover a new place until everything in it is ready.')}
    <h4>Interface</h4>
    ${slider('uiScale', 'Interface size', 'Scales every frame, window and nameplate.', 80, 130, 5)}
    <div class="srow"><div><b>Nameplates</b><small>${esc(PLATES.find(p => p[0] === Prefs.get('plates'))?.[2] || '')}</small></div>${seg('plates', PLATES)}</div>
    ${toggle('tips', 'Handbook tips', 'A short tip the first time something matters. All of them are in the Handbook.', '<button data-act="tips" title="Forget which tips you have seen">Show again</button>')}
    ${toggle('meter', 'Damage and healing meter', 'Who does how much a second in a fight, beside the action bar. DPS and HPS on it change what it shows.')}
    ${toggle('questArrow', 'Quest arrow', 'Points to your next quest objective, hand-in or a quest for your level, and marks it on the minimap. Click it to run there. J turns it on and off.')}
    ${toggle('partyLead', 'Group takes the lead', 'When you stand about, a computer-run member of your group shows you the way to your quest, starts the fight when you come along, and asks what to do when there is nothing. Off: they wait for you to say it.')}
    <div class="srow"><div><b>Windows</b><small>Drag a window by its title bar; it reopens where you left it. Double-click the bar to put one back.</small></div><button data-act="wins">Reset positions</button></div>
    <div class="sfoot"><button data-act="defaults">Restore defaults</button></div>`;
}
function soundPage() {
  return `<h4>Sound</h4>
    ${slider('volume', 'Master volume', 'Everything you hear.', 0, 100, 5)}
    ${slider('music', 'Music', 'The store radio and the zone themes.', 0, 100, 5, muteBtn(), Prefs.get('musicMute') === true ? ' muted' : '')}
    ${slider('sfx', 'Effects', 'Fights, footsteps, loot and the till.', 0, 100, 5)}
    ${slider('ambience', 'Ambience', 'Wind, birds, crickets, water, the hum of the shop.', 0, 100, 5)}
    ${slider('uiVol', 'Interface', 'Clicks, windows and alerts.', 0, 100, 5)}`;
}
function keysPage() {
  const groups = [...new Set(Keys.ACTIONS.map(a => a.group))], lone = Keys.unbound();
  const key = (a, slot, k) => { const on = listen && listen.id === a.id && listen.slot === slot; return `<button class="kb${on ? ' listening' : ''}${k ? '' : ' none'}" data-kb="${a.id}:${slot}" title="${on ? 'Press a key. Esc cancels, Backspace clears.' : `Change the ${slot ? 'second' : 'first'} key for ${esc(a.label)}`}">${on ? 'Press a key' : k ? esc(Keys.pretty(k)) : '&ndash;'}</button>`; };
  return `<p class="hint kb-help">Click a key, then press the new one. <kbd>Esc</kbd> cancels, <kbd>Bksp</kbd> clears. A key does one thing at a time: giving it to a new action takes it from the old one.</p>
    <div class="kb-note${notice ? (notice.warn ? ' warn' : ' ok') : ''}" role="status">${notice ? esc(notice.text) : lone.length ? `No key: ${lone.map(id => esc(Keys.name(id))).join(', ')}.` : '&nbsp;'}</div>
    <div class="kbcols">${groups.map(gr => `<div class="kbgroup"><h4>${esc(gr)}</h4>${Keys.ACTIONS.filter(a => a.group === gr).map(a => { const s = Keys.slots(a.id); return `<div class="kbrow${s[0] || s[1] ? '' : ' unbound'}"><span>${esc(a.label)}</span>${key(a, 0, s[0])}${key(a, 1, s[1])}</div>`; }).join('')}</div>`).join('')}
    <div class="kbgroup"><h4>Always</h4>${Keys.FIXED.map(([what, ks, note]) => `<div class="kbrow fixed"><span>${esc(what)}${note ? `<small>${esc(note)}</small>` : ''}</span><i>${ks.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</i></div>`).join('')}</div></div>
    <div class="sfoot"><button data-act="keys" ${Keys.isDefault() ? 'disabled' : ''}>Reset keys</button></div>`;
}
export function show(which) { if (which && which !== tab) { tab = which; listen = null; render(); } }
export function render() {
  const box = document.querySelector('#settings'); if (!box) return;
  const top = box.parentElement?.scrollTop || 0, all = () => [...box.querySelectorAll('button, input')], at = box.contains(document.activeElement) ? all().indexOf(document.activeElement) : -1;
  box.innerHTML = `<div class="set-tabs" role="tablist">${TABS.map(([id, label]) => `<button data-tab="${id}" role="tab" aria-selected="${tab === id}" class="${tab === id ? 'on' : ''}">${label}</button>`).join('')}</div>${tab === 'keys' ? keysPage() : tab === 'graphics' ? Gfx.page() : tab === 'sound' ? soundPage() : general()}`;
  if (at >= 0) all()[at]?.focus({ preventScroll: true });        // the page is new, the keyboard is where it was
  if (box.parentElement) box.parentElement.scrollTop = top;
}

// ---------------------------------------------------------------- loading screen and zone fade
export const TIPS = [
  'Right-click a bag slot to lock it. Six locked slots come back with you when a player kills you.',
  'Crowd control wears thin: a second stun lasts half as long, a third a quarter, and the fourth does nothing for 15 seconds.',
  'Crowd control lasts two and a half times as long on monsters as it does on players.',
  'The pawnbroker pays about 15% of what your own shelf would get. He is for emergencies.',
  'Customers show what they think of a price on their faces. The ledger remembers what it learned.',
  'Hire a cashier and your store keeps selling while you are in a dungeon.',
  'Tab picks the nearest enemy. Esc lets go of it.',
  'Left-click selects an enemy, right-click attacks it. Select one first to send only your pet in.',
  'A mesmerized or sleeping monster wakes up the moment anything hits it. Do not hit it.',
  'Dungeons want a tank, a healer and three or four damage dealers. None of them can be soloed at their level.',
  'You can learn every gathering skill, but only one primary craft at a time. Switching throws the old skill away.',
  'Crafted gear rolls a quality from 94 to 101. Only a maxed crafter can roll a 101.',
  'Quests pay gold and goods. Killing monsters is how you level.',
  'Finish a townsperson\'s work and they start shopping at your store.',
  'On a PvP server, contested zones are open war. In exchange: about 30% more loot.',
  'Grubb walks between Rock and Other Rock. He was doing it before you got here.',
  'A red X on the map marks a contested zone. A red ring means it is far too dangerous for you.',
  'Songs and chants reach every ally within range for as long as the singer keeps singing.',
  'Interrupt a cast bar that says so. A monster that finishes its cast usually makes you regret it.',
  'Herbs, ore and skinnable corpses are worked with E. Higher zones need more skill.',
  'Drag a window by its title bar. It will be where you left it next time.',
];
let ld = null, tipNo = Math.floor(Math.random() * TIPS.length), hideT = 0, token = 0;
export const Loading = {
  force: false, hold: 0, last: null,   // tests: force the fade on, and hold it this many ms longer
  get auto() { return !this.force && typeof navigator !== 'undefined' && navigator.webdriver; },   // automated runs skip the fade unless asked (screenshots stay clean)
  el() { if (!ld) { ld = document.querySelector('#loading'); const art = ld && document.querySelector('#title .title-bg'); if (art) ld.insertBefore(art.cloneNode(true), ld.firstChild); } return ld; },   // the aisle from the title screen, dimmed, behind the tip
  show(title, sub = '', { tip = true } = {}) {
    const e = this.el(); if (!e || this.auto) return false;
    clearTimeout(hideT); token++;
    e.querySelector('h2').textContent = title; e.querySelector('.sub').textContent = sub;
    if (tip) { tipNo = (tipNo + 1) % TIPS.length; e.querySelector('.tip').textContent = TIPS[tipNo]; }
    e.classList.remove('hidden', 'out');
    return true;
  },
  done(hold = 350) {
    const e = this.el(); if (!e || e.classList.contains('hidden')) return;
    clearTimeout(hideT);
    // wait until the new scene has really been drawn a few times (the first frames compile shaders and can take a while), then hold, then fade
    const mine = ++token; let frames = 0;
    const tick = () => { if (mine !== token) return; if (++frames < 3) { requestAnimationFrame(tick); return; } hideT = setTimeout(() => { e.classList.add('out'); hideT = setTimeout(() => e.classList.add('hidden'), 650); }, hold + this.hold); };
    requestAnimationFrame(tick);
  },
  /** How far along it is, 0 to 1 (js/zone-cover.js). It never goes back. */
  progress(f) { const e = this.el(); if (!e) return; let b = e.querySelector('.ld-bar'); if (!b) { b = document.createElement('div'); b.className = 'ld-bar'; b.innerHTML = '<i></i>'; e.querySelector('.ld-top').append(b); } b.classList.toggle('on', true); this.at = f ? Math.max(this.at || 0, f) : 0; b.firstChild.style.transform = `scaleX(${this.at})`; },
  // a zone change: straight to black with the new zone's name, then fade the world back in once it has drawn
  zone(title) {
    if (title === this.last) return;                 // the same place rebuilt (a townsperson arrived): no fade
    this.last = title;
    if (!Prefs.get('fade') || !title) return;
    const m = /^(.*?)\s*\((.*?)\)\s*(?:-\s*(.*))?$/.exec(title);
    if (this.show(m ? m[1] : title, m ? [/^\d+-\d+$/.test(m[2]) ? 'Levels ' + m[2] : m[2], m[3]].filter(Boolean).join(' · ') : '')) this.done(420);
  },
  get wanted() { return !!Prefs.get('fade'); },
  visible() { const e = this.el(); return !!e && !e.classList.contains('hidden'); },
};
