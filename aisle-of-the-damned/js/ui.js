// Aisle of the Damned: 2D UI helpers shared by main.js. Icons live in ui-icons.js (re-exported here); this file
// has the UI scale, the receipt-paper tooltip, coin text and the small bits of chrome that index.html leaves empty.
import * as IC from './ui-icons.js';
import * as Prefs from './ui-prefs.js';
import * as Win from './ui-windows.js';
export * from './ui-icons.js';
// round 2: each piece of the interface lives in its own module; main.js reaches them all through UI.*
export { Prefs, Win };
export * as Plates from './ui-plates.js';
export * as Auras from './ui-auras.js';
export * as Chat from './ui-chat.js';
export * as Map from './ui-map.js';
export * as Settings from './ui-settings.js';
export * as Gfx from './ui-gfx.js';
export * as Pet from './ui-pet.js';
export { Loading } from './ui-settings.js';
// round 3: the front end and game menu, the opening, the handbook tips, toasts and the level-up card, key
// bindings, number formatting, and an event bus other systems can listen on (UI.on('click' | 'open' | 'close' ...))
import * as Ev from './ui-events.js';
import * as Keys from './ui-keys.js';
import * as Menu from './ui-menu.js';
import * as Intro from './ui-intro.js';
import * as Tips from './ui-tutorial.js';
import * as Toasts from './ui-toasts.js';
import * as Cards from './ui-cards.js';   // popups that wait while you fight
import * as Settings_ from './ui-settings.js';
import { num, short, gold, pair, purse } from './ui-format.js';
export { Keys, Menu, Intro, Tips, Toasts, Cards, num, short, pair };
export const fmtGold = gold, fmtPurse = purse;
export const on = Ev.on, off = Ev.off, emit = Ev.emit, automated = Ev.automated;

const esc =s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- scale: the HUD is drawn for 1280x800 and zoomed to fit
let scale = 1;
export function applyScale() {
  scale = Math.max(0.7, Math.min(1.8, Math.min(innerWidth / 1280, innerHeight / 800))) * Math.max(0.7, Math.min(1.4, +Prefs.get('uiScale') || 1));   // fit the window, times the player's own size setting
  Prefs.ui.scale = scale;
  document.documentElement.style.setProperty('--ui', scale.toFixed(3));
  return scale;
}
export const getScale = () => scale;

export function init() {
  IC.ensureDefs();
  applyScale();
  addEventListener('resize', applyScale);
  document.querySelectorAll('[data-ico]').forEach(e => { e.innerHTML = IC.menuIcon(e.dataset.ico); });
  document.querySelectorAll('[data-emo]').forEach(e => { e.innerHTML = IC.emoteIcon(e.dataset.emo); });
  miniTips();
  Win.init();
  Ev.initDom();
  shell();
  const chat = document.querySelector('#chat');
  if (chat) chat.querySelectorAll('.tabs b').forEach(b => { b.onclick = () => { chat.dataset.f = b.dataset.f; chat.querySelectorAll('.tabs b').forEach(x => x.classList.toggle('on', x === b)); }; });
}

// ---------------------------------------------------------------- the shell: keyboard focus, modal keys, HUD tooltips
// Tooltips for the fixed parts of the HUD (the changing ones are refreshed by hudTick).
const HUD_TIPS = {
  '#me .bar.hp': 'Your health', '#me .bar.xp, #xpbar': 'Experience toward your next level', '.mapring': 'Compass. North is marked N. Red dots are monsters, blue are champions, big white ones are rares, white are roads out; arrows point at landmarks.',
  '#zone': 'Where you are', '#chat .tabs b[data-f="all"]': 'Everything', '#chat .tabs b[data-f="loot"]': 'Loot and gold only',
  '#chat .tabs b[data-f="quest"]': 'Quest progress only', '#chat .tabs b[data-f="warn"]': 'Warnings only', '#chat .tabs b[data-f="chat"]': 'What people say', '#btn-open': 'Let customers in, or lock up',
  '#btn-hire': 'The job board: hire a cashier', '#btn-ledger': 'What customers\' faces taught you about prices',
};
function shell() {
  for (const [sel, tip] of Object.entries(HUD_TIPS)) document.querySelectorAll(sel).forEach(e => { if (!e.title && !e.dataset.tip) e.dataset.tip = tip; });
  // a mouse click does not leave keyboard focus behind (Space or Enter would press the same button again later);
  // focus that came from the keyboard stays, and shows its ring
  document.addEventListener('click', ev => { if (!ev.detail) return; const a = document.activeElement; if (a && a !== document.body && a.matches('button, [role="button"], [tabindex]') && !a.matches('input, textarea, select')) a.blur(); });
  // anything that acts like a button answers to Enter and Space
  document.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role="button"], [role="tab"]') && !ev.target.matches('button')) { ev.preventDefault(); ev.target.click(); } });
  // a modal that opens takes the keyboard: Enter confirms a story page, and a destructive question starts on Cancel
  Ev.on('open', e => { if (!e.modal || e.id === 'intro' || e.id === 'sysmenu') return; requestAnimationFrame(() => document.querySelector(`#${e.id} #confirm-no, #${e.id} button`)?.focus({ preventScroll: true })); });
  Keys.onChange(keycaps); keycaps();
}
// the keycaps printed on the micro menu follow the bindings
const MICRO = { bag: 'Bag', char: 'Character', quests: 'Quest log', map: 'World map and travel', craft: 'Professions and crafting', party: 'Social: group, friends, syndicate', help: 'Handbook: tips, keys and rules', settings: 'Settings' };
function keycaps() {
  document.querySelectorAll('#menubar button[data-panel]').forEach(b => {
    const id = b.dataset.panel, k = Keys.label(id), cap = b.querySelector('kbd');
    if (cap) cap.textContent = k;
    b.removeAttribute('title'); b.dataset.tip = `${MICRO[id] || id} (${k})`; b.setAttribute('aria-label', MICRO[id] || id);
  });
}
// main.js's key handler asks this first. True: the key belonged to a modal, the game menu, the opening or a key
// that is being rebound, and the game must not act on it.
export function modalKeys(ev) {
  if (Settings_.listening()) return true;
  if (Intro.active()) { if (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); Intro.skip(); } return true; }
  const m = document.querySelector('.modal:not(.hidden)');
  if (!m) return false;
  // Allow spaces, selection and editing in the deletion confirmation. Require an
  // explicit press of the delete button, even after typing the full name.
  if (m.contains(ev.target) && ev.target.tagName === 'INPUT' && ev.key !== 'Escape' && ev.key !== 'Tab') {
    ev.stopImmediatePropagation();
    return true;
  }
  const btns = [...m.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent !== null), i = btns.indexOf(document.activeElement);
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Tab: ev.shiftKey ? -1 : 1 }[ev.key];
  ev.stopImmediatePropagation();                 // the front end's own key handler must not also act on it (Esc there means "back")
  if (ev.key === 'Escape') { ev.preventDefault(); if (m.id === 'sysmenu') Menu.toggleSys(false); else (m.querySelector('#confirm-no') || btns.at(-1))?.click(); }
  else if (step && btns.length) { ev.preventDefault(); btns[(i < 0 ? (step > 0 ? 0 : btns.length - 1) : i + step + btns.length) % btns.length].focus(); }
  else if ((ev.key === 'Enter' || ev.key === ' ') && i < 0) { ev.preventDefault(); (m.querySelector('.primary, #popup-ok, #death-ok, #confirm-no') || btns[0])?.click(); }
  return true;
}
// keyboard focus is on something in a window or menu (Tab then walks the interface instead of picking an enemy)
export function focusInUi() { const a = document.activeElement; return !!a && a !== document.body && !!a.closest('.panel, .modal, #title') && a.matches(':focus-visible'); }
// put the keyboard on the front window's first control; false when no window is open
export function focusFrontWindow() { const f = Win.top()?.querySelector('button:not(:disabled), input, select, [tabindex="0"]'); if (f) f.focus(); return !!f; }
// once per HUD tick (main.js renderHud): toasts, tips, and the tooltips whose text changes
let tipSig = '';
export function hudTick(G, ql) {
  Cards.tick(); Toasts.watch(ql); Tips.tick();
  const c = G.char, h = G.hero, need = G.xpToNext(c.level), s = `${c.xp}|${c.level}|${c.gold}|${G.server?.pop}|${Math.round(h.res.max)}`;
  if (s === tipSig) return;
  tipSig = s;
  const set = (sel, t) => document.querySelectorAll(sel).forEach(e => { e.removeAttribute('title'); e.dataset.tip = t; });
  set('#me .bar.xp, #xpbar', isFinite(need) ? `Level ${c.level}: ${num(c.xp)} of ${num(need)} experience (${Math.floor(100 * c.xp / need)}%)` : `Level ${c.level}: the cap`);
  set('.register', `${num(c.gold)} gold`);
  set('#me .bar.res', `${h.resName || 'Resource'}: your skills spend it`);
  set('#server', `${G.server?.name || 'Server'}: ${G.server?.pop ?? '?'} of ${G.server?.cap ?? 128} players. ${c.ruleset === 'pvp' ? 'PvP: players can attack you outside town.' : 'PvE: players cannot attack you.'}`);
}

// ---------------------------------------------------------------- banners: zone names and level-ups, centre screen, then gone
let bannerEl = null;
export function banner(title, sub = '', cls = '') {
  const hud = document.querySelector('#hud'); if (!hud) return;
  if (!bannerEl) { bannerEl = document.createElement('div'); bannerEl.id = 'banner'; hud.appendChild(bannerEl); }
  bannerEl.className = cls;
  bannerEl.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
  bannerEl.style.animation = 'none'; void bannerEl.offsetWidth; bannerEl.style.animation = '';
}
// "Gillshade Glen (1-5) - contested" -> title "Gillshade Glen", subtitle "Levels 1-5 · contested"
export function zoneBanner(text) {
  const m = /^(.*?)\s*\((.*?)\)\s*(?:-\s*(.*))?$/.exec(text);
  if (!m) return banner(text);
  if (Cards.hold({ key: 'place', kind: 'place', title: 'Now entering', text: m[1], sub: [m[2], m[3]].filter(Boolean).join(' · '), icon: IC.glyph('map', 'forest'), panel: 'map', hint: 'Open the map' })) return;
  const sub = [/^\d+-\d+$/.test(m[2]) ? 'Levels ' + m[2] : m[2], m[3]].filter(Boolean).join(' · ');
  banner(m[1], sub);
}

// ---------------------------------------------------------------- hover tips: [title] becomes a small in-world tip
function miniTips() {
  const tipEl = document.createElement('div'); tipEl.id = 'tipmini'; tipEl.className = 'hidden'; document.body.appendChild(tipEl);
  let cur = null;
  const hide = () => { cur = null; tipEl.classList.add('hidden'); };
  document.addEventListener('mouseover', ev => {
    const t = ev.target.closest?.('[title], [data-tip]');
    if (!t) return;
    if (t.title) { t.dataset.tip = t.title; t.removeAttribute('title'); }
    if (!t.dataset.tip) return;
    cur = t; tipEl.textContent = t.dataset.tip; tipEl.classList.remove('hidden');
    const r = t.getBoundingClientRect(), b = tipEl.getBoundingClientRect();
    let x = r.left + r.width / 2 - b.width / 2, y = r.top - b.height - 8;
    if (y < 4) y = r.bottom + 8;
    x = Math.max(4, Math.min(innerWidth - b.width - 4, x));
    tipEl.style.left = (x / scale) + 'px'; tipEl.style.top = (y / scale) + 'px';
  });
  document.addEventListener('mouseout', ev => { if (cur && !cur.contains(ev.relatedTarget)) hide(); });
  document.addEventListener('mousedown', hide);
}

// ---------------------------------------------------------------- money
// exact up to 9,999, compact above ("12.3k"), with the exact figure on hover once it is compact
export const coins = (n, suffix = '') => (typeof n === 'number' && isFinite(n) ? `<span class="g"${Math.abs(n) >= 10000 ? ` title="${num(n)} gold"` : ''}>${gold(n)}<i></i>${suffix}</span>` : `<span class="g">${esc(n)}<i></i>${suffix}</span>`);

// ---------------------------------------------------------------- receipt tooltip
// lines: [{ text, color }] as before, plus optional { row: [label, value] }, { rule: true }, { cls }.
// The first line is the printed header (its color is the rarity color); a grey second line becomes the subtitle.
const INK = {
  '#1eff00': 'stat', '#9eff9e': 'ok', '#9effa0': 'ok', '#ff6a5a': 'bad', '#ff8a7a': 'bad', '#ffd100': 'gold', '#ffd84a': 'gold', '#ffd36b': 'gold',
  '#aaa': 'fine', '#888': 'fine', '#999': 'fine', '#ccc': 'fine',
};
export function receipt(lines, o = {}) {
  const head = lines[0] || { text: '' };
  let i = 1, sub = o.sub;
  if (sub == null && lines[1] && !lines[1].row && !lines[1].rule && INK[lines[1].color] === 'fine') { sub = lines[1].text; i = 2; }
  const body = lines.slice(i).filter(l => l && (l.row || l.rule || l.text)).map(l => {
    if (l.rule) return '<div class="rc-rule"></div>';
    if (l.row) return `<div class="rc-row ${l.cls || ''}"><span>${esc(l.row[0])}</span><i></i><b>${esc(l.row[1])}</b></div>`;
    return `<div class="rc-l ${l.cls || INK[l.color] || ''}">${esc(l.text)}</div>`;
  }).join('');
  return `<div class="rc${o.tab ? ' worn' : ''}">${o.tab ? `<div class="rc-tab">${esc(o.tab)}</div>` : ''}<div class="rc-head" style="--q:${esc(head.color || '#fff')}">${o.icon ? `<i class="rc-ic">${o.icon}</i>` : ''}<div class="rc-t"><b>${esc(head.text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div><div class="rc-body">${body}</div><div class="rc-foot"><i class="barcode"></i><span>${esc(o.foot || 'thank you for delving')}</span></div></div>`;
}
// put the tooltip beside the pointer, inside the window (the tooltip element is zoomed by --ui)
export function placeTip(tip, ev) {
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 18, y = ev.clientY + 18;
  if (x + r.width > innerWidth - 6) x = ev.clientX - r.width - 14;
  if (y + r.height > innerHeight - 6) y = ev.clientY - r.height - 16 > 4 ? ev.clientY - r.height - 16 : innerHeight - r.height - 6;
  tip.style.left = (Math.max(4, x) / scale) + 'px';
  tip.style.top = (Math.max(4, y) / scale) + 'px';
}

// One shared receipt tooltip (#tooltip) for everything that is not drawn by main.js: auras, the map, compare.
const tipEl = () => document.querySelector('#tooltip');
let tipAt = null;
export function showTip(ev, lines, o) { const t = tipEl(); if (!t) return; t.innerHTML = receipt(lines, o); t.classList.remove('hidden'); tipAt = ev; placeTip(t, ev); }
export function moveTip(ev) { const t = tipEl(); if (t) { tipAt = ev; placeTip(t, ev); } }
export function refreshTip(lines, o) { const t = tipEl(); if (!t || t.classList.contains('hidden')) return; const h = receipt(lines, o); if (t._rh !== h) { t._rh = h; t.innerHTML = h; if (tipAt) placeTip(t, tipAt); } }
export function hideTip() { tipEl()?.classList.add('hidden'); }

// ---------------------------------------------------------------- comparing gear with what you wear
// What you wear in the places a piece could go. fits: the slots this class can put it in (items.js fitsSlots).
// It goes where a double-click puts it (game.js G.equip): the first empty place, else the first. off: comes off when
// it goes on, which for a two-handed weapon is the off hand as well. null: it is on already, or it is not for you.
export function wornFor(it, equip = {}, fits = []) {
  if (!it || it.type !== 'gear' || !fits.length) return null;
  if (Object.values(equip).some(w => w && (w === it || (w.uid && w.uid === it.uid)))) return null;
  const to = fits.find(s => !equip[s]) || fits[0], both = to === 'main_hand' && it.hands === 2;
  const seen = both ? ['main_hand', 'off_hand'] : fits;
  return seen.filter(s => equip[s]).map(s => ({ slot: s, item: equip[s], off: both || s === to }));
}
// Extra tooltip lines for it: the change in every number if you put it on. names: stat id -> label.
export function compareLines(it, worn, names = {}) {
  if (!worn) return [];
  const off = worn.filter(w => w.off).map(w => w.item), out = [{ rule: true }];
  if (!off.length) { out.push({ text: 'Nothing in that slot: all of it is a gain.', cls: 'ok' }); return out; }
  out.push({ text: `If you swap out ${off.map(w => w.name).join(' and ')}:`, cls: 'fine' });
  const d = [], sum = f => off.reduce((n, w) => n + (f(w) || 0), 0);
  const num = (label, a, b, digits = 0) => { const v = +(a - b).toFixed(digits); if (v) d.push([label, v]); };
  num('Armor', it.armor || 0, sum(w => w.armor));
  num('Damage per second', it.dps || 0, sum(w => w.dps), 1);
  for (const k of new Set([it, ...off].flatMap(w => Object.keys(w.stats || {})))) num(names[k] || k, it.stats?.[k] || 0, sum(w => w.stats?.[k]));
  if (!d.length) out.push({ text: 'No change.', cls: 'fine' });
  for (const [label, v] of d) out.push({ row: [label, (v > 0 ? '+' : '') + v], cls: v > 0 ? 'up' : 'down' });
  return out;
}

// ---------------------------------------------------------------- small pieces of markup
export const kbd = k => `<kbd>${esc(k)}</kbd>`;
export const rarityClass = it => (it ? ` q-${it.rarity || 'common'}` : '');
// an item in a square frame: icon, stack count, rarity border (used by the bag, shelves, vendor rows, recipes)
export function itemTile(it, meta) {
  if (!it) return '';
  return `<span class="ii">${IC.itemIcon(it, meta)}</span>${(it.qty || 1) > 1 ? `<span class="q">${it.qty}</span>` : ''}`;
}
