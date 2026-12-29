// Aisle of the Damned: popups that wait their turn. While you are fighting, nothing may open over the fight: toasts,
// the level-up card, handbook tips, story pages and zone titles become small cards in a column under the unit frames.
//
//   Cards.init({ G, openPanel, showPopup })   once, from main.js
//   Cards.tick()                 from the HUD tick (10 Hz): are we fighting, what fits, what has been up long enough
//   Cards.hold(card)             true: we are fighting and the card has been taken; false: show your popup as usual
//   Cards.toast(t), .story(p)    the same for a toast (ui-toasts.js) and a story page (main.js G.popup)
//   Cards.onFight(fn)            fn runs when a fight begins: tuck away what is open right now
//   Cards.push / get / remove / holding / focus / state
//
// Fighting is the game's own rule (G.inCombat: a blow in the last 5 s, or a PvP fight) plus LINGER, so a pause between
// two monsters does not flip the interface back and forth.
//
// When the fight ends nothing springs open. The cards stay where they are: minor news (a quest accepted, rare loot)
// leaves by itself, one card at a time; a level-up or a finished quest stays much longer; a story page waits until it is
// read or dismissed. Time only counts while it is calm, the card is on screen and the pointer is not on the column.
//
// What stays as it was: the death card, questions the player asked for (confirm boxes), the target, boss and duel
// frames, the PvP warning. Automated runs keep the old behaviour (ui-events.js `automated`); ?fullflow has the cards.
//
// The column is placed by measuring (place()): under the lowest unit frame, clear of the target frame, the chat and
// the tip card. With no room for even one card (a full party in a low window) it folds to a count beside the party
// frames that opens the list on a click.
import * as Prefs from './ui-prefs.js';
import { glyph } from './ui-icons.js';
import { automated } from './ui-events.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const LINGER = 1.5, MAX = 4;
const LIFE = { minor: 7, tip: Infinity, keep: 45, story: Infinity };    // calm seconds on screen before a card leaves (the handbook times its own tip)
const RANK = { minor: 0, tip: 1, keep: 2, story: 3 };                   // who keeps a place when there are too many
const GAP = 0.9, LINES = 12;

// ---------------------------------------------------------------- the queue (no DOM: tools/cards.test.mjs)
// A card: { key?, kind, title, text, sub, icon, cls, weight, open?, drop?, data? }. Cards without a key are grouped by
// kind and title ("Objective complete" three times is one card, x3); a card with a key replaces the one before it.
export class Queue {
  constructor() { this.list = []; this.wait = 0; }
  get size() { return this.list.length; }
  get(key) { return this.list.find(c => c.key === key) || null; }
  push(c) {
    const key = c.key || `${c.kind}|${c.title}`, weight = c.weight || 'minor', line = { text: c.text || '', sub: c.sub || '', cls: c.cls || '', icon: c.icon };
    const old = this.get(key);
    if (!old) { const n = { ...c, key, weight, lines: [line], n: 1, age: 0 }; this.list.push(n); return n; }
    if (c.key) Object.assign(old, c, { weight, lines: [line] });
    else { old.n++; old.lines = [...old.lines, line].slice(-LINES); if (RANK[weight] > RANK[old.weight]) old.weight = weight; }
    old.age = 0;
    return old;
  }
  remove(key) { const c = this.get(key); if (c) this.list = this.list.filter(x => x !== c); return c; }
  clear() { const l = this.list; this.list = []; return l; }
  // Which cards show when `limit` fit: the oldest are at the top and new ones join at the bottom, so nothing moves under
  // the pointer; when there are too many, the oldest of the least important fold away. pinned: keys that keep their place.
  view(limit, pinned = []) {
    if (this.list.length <= limit) return { show: [...this.list], more: 0 };
    const at = new Map(this.list.map((c, i) => [c, i])), pin = new Set(pinned);
    const best = [...this.list].sort((a, b) => pin.has(b.key) - pin.has(a.key) || RANK[b.weight] - RANK[a.weight] || at.get(b) - at.get(a)).slice(0, Math.max(0, limit));
    return { show: best.sort((a, b) => at.get(a) - at.get(b)), more: this.list.length - best.length };
  }
  // dt calm seconds went by with these cards on screen. Returns the one whose time is up (never two at once), removed.
  settle(dt, shown) {
    this.wait = Math.max(0, this.wait - dt);
    for (const c of shown) c.age += dt;
    if (this.wait > 0) return null;
    const c = shown.find(c => c.age >= LIFE[c.weight]);
    if (!c) return null;
    this.wait = GAP;
    return this.remove(c.key);
  }
}

// a toast as ui-toasts.js makes them -> a card. Click: the window where the thing can be seen; without one it unfolds.
const PANEL = { quest: ['quests', 'Open the quest log'], loot: ['bag', 'Open your bag'], craft: ['craft', 'Open Professions'] };
export function fromToast(t) {
  const p = PANEL[t.kind];
  return { kind: t.kind || 'info', title: t.title || '', text: t.text, sub: t.sub, icon: t.icon, cls: t.cls, panel: p?.[0], hint: p?.[1],
    weight: t.kind === 'questdone' || /legendary|masterwork|epic/.test(t.cls || '') ? 'keep' : 'minor' };
}

// ---------------------------------------------------------------- fighting or not
let G = null, ctx = {}, q = new Queue(), until = 0, was = false, who = null, last = 0;
let box = null, list = null, foot = null, chip = null, live = null;
const els = new Map(), starts = new Set(), open = new Set();       // open: the cards unfolded in place
let all = false, dirty = true, top = 0, lowAt = 0, mode = 'none';
export const enabled = () => !automated;
const clock = () => performance.now() / 1000;
const fighting = () => enabled() && !!G?.hero && !!G.world && !!G.char && !!G.inCombat();
export const holding = () => fighting() || (enabled() && clock() < until);
export const onFight = fn => { starts.add(fn); };
export const get = key => q.get(key);

export function push(c) {
  const r = q.push(c); dirty = true;
  const l = r.lines.at(-1);
  if (live) live.textContent = `${r.title}: ${l.text}${r.n > 1 ? ` (${r.n})` : ''}`;
  return r;
}
export function hold(c) { if (!box || !holding()) return false; push(c); return true; }
export const toast = t => hold(fromToast(t));
// The story page the player opened from its card, while it is still up: one that comes in meanwhile must not take its place.
let page = null;
export const reading = () => (page && !document.querySelector('#popup').classList.contains('hidden') ? page : page = null);
// A story or reward page that opened by itself. One the player opened from its card stays up, fight or no fight.
export function story(p) {
  if (!box || !holding()) { p.asked = false; return false; }
  if (p.asked) return false;
  push({ key: 'story|' + p.title + '|' + p.text, kind: 'story', title: p.kind === 'reward' ? 'Reward' : 'Story', text: p.title, sub: p.text, icon: glyph(p.kind === 'reward' ? 'chalice' : 'tome', p.kind === 'reward' ? 'buff' : 'violet'), weight: 'story', hint: 'Read it',
    open: () => { p.asked = true; page = p; G.popup = p; ctx.showPopup(p); } });
  return true;
}
// done: the thing was achieved, so the card shows a tick on its way out
export function remove(key, done = false) { const c = q.remove(key); if (c) { if (done) els.get(key)?.classList.add('done'); open.delete(key); dirty = true; } return c; }
function dismiss(key) { const c = remove(key); c?.drop?.(); }

// ---------------------------------------------------------------- the column
export function init(c) {
  ctx = c; G = c.G;
  const hud = document.querySelector('#hud');
  if (!hud || box) return;
  box = document.createElement('section'); box.id = 'cards'; box.hidden = true; box.setAttribute('aria-label', 'Held back while you fight');
  box.innerHTML = `<button class="cq-chip" type="button" aria-expanded="false" hidden><i>${glyph('scroll', 'amber')}</i><b></b></button><ol class="cq-list"></ol><div class="cq-foot"><button class="cq-more" type="button"></button><button class="cq-clear" type="button">Clear all</button></div>`;
  live = document.createElement('div'); live.className = 'cq-live'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
  document.querySelector('#unitframes').after(box, live);
  [chip, list, foot] = box.children;
  box.addEventListener('click', ev => {
    const li = ev.target.closest('.cq'), key = li?._key;
    if (ev.target.closest('.cq-x')) { const kb = !ev.detail; const next = li.nextElementSibling || li.previousElementSibling; dismiss(key); render(); if (kb) (next?.querySelector('.cq-open') || document.activeElement)?.[next ? 'focus' : 'blur'](); }
    else if (ev.target.closest('.cq-open')) press(key);
    else if (ev.target.closest('.cq-clear')) { for (const c of q.clear()) c.drop?.(); open.clear(); all = false; dirty = true; render(); }
    else if (ev.target.closest('.cq-more, .cq-chip')) { all = !all; dirty = true; render(); }
  });
  // Shift+Tab (main.js) brings the keyboard here. The keys below work the column; walking and skills still reach the game.
  box.addEventListener('keydown', ev => {
    const a = document.activeElement, btns = [...box.querySelectorAll('button')].filter(b => b.offsetParent), opens = btns.filter(b => b.classList.contains('cq-open'));
    if (ev.key === 'Escape') a.blur();
    else if (ev.key === 'Delete' || ev.key === 'Backspace') a.closest('.cq')?.querySelector('.cq-x').click();
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const i = opens.indexOf(a.closest('.cq')?.querySelector('.cq-open')); opens[(i + (ev.key === 'ArrowDown' ? 1 : -1) + opens.length) % opens.length]?.focus(); }
    else if (!['Enter', ' ', 'Tab'].includes(ev.key)) return;
    ev.stopPropagation();
    if (!['Enter', ' ', 'Tab'].includes(ev.key)) ev.preventDefault();
  });
}
export function focus() { if (!q.size) return false; if (mode === 'chip' && !all) chip.focus(); else (list.querySelector('.cq-open') || chip).focus(); return true; }

function press(key) {
  const c = q.get(key); if (!c) return;
  // a PvP fight has the whole keyboard and no windows: there a card only unfolds
  if (!G.pvp?.active && (c.open || c.panel)) { remove(key); render(); if (c.open) c.open(); else ctx.openPanel(c.panel); return; }
  if (!open.delete(key)) open.add(key);
  dirty = true; render();
}

function reset() { for (const c of q.clear()) c.gone?.(); q = new Queue(); page = null; open.clear(); all = false; until = 0; was = false; dirty = true; if (live) live.textContent = ''; }
const HOVERS = globalThis.matchMedia?.('(hover: hover)').matches !== false;      // a finger leaves :hover behind where it tapped
export function tick() {
  if (!box) return;
  const now = clock(), dt = Math.min(0.5, now - last); last = now;
  if (who !== G?.char) { who = G?.char; reset(); }                 // another character: not their news
  if (fighting()) until = now + LINGER;
  const h = holding();
  if (h && !was) for (const fn of starts) fn();
  if (h !== was) { was = h; box.classList.toggle('calm', !h); }
  if (!q.size && box.hidden) return;
  if (!h && !box.matches(HOVERS ? ':hover, :focus-within' : ':focus-within') && !document.querySelector('.modal:not(.hidden)')) {
    const c = q.settle(dt, [...els].filter(([k]) => q.get(k)).map(([k]) => q.get(k)));
    if (c) { open.delete(c.key); dirty = true; }
  }
  render();
}

// ---------------------------------------------------------------- where it goes
const W_CARD = 236, H_CARD = 42, H_FOOT = 22, SPACE = 4;          // UI pixels, as css/cards.css has them
const FRAMES = '#me, #me-auras, #party, #pvp-warning, #pvp-nearby, #combat-info, #shopbar';
const BLOCKS = '#questarrow, #targetframe, #target-auras, #encounter, #toasts, #chat, #meter, #tipcard, #actionbar, #petbar, #tracker, #topright, .duel-score, .duel-card, .duel-tray';
function rects(sel, ui) {
  const out = [];
  for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2) out.push({ l: r.left / ui, r: r.right / ui, t: r.top / ui, b: r.bottom / ui }); }
  return out;
}
// A column at x, starting at y or lower: pushed below whatever is in the way at its head, ending above what is next.
export function column(x, y, w, blocks, floor) {
  const hit = blocks.filter(r => r.l < x + w + SPACE && r.r > x - SPACE).sort((a, b) => a.t - b.t);
  for (const r of hit) if (r.t < y + H_CARD && r.b + SPACE > y) y = r.b + 6;
  for (const r of hit) if (r.t >= y) floor = Math.min(floor, r.t);
  return { top: y, room: Math.max(0, floor - 6 - y) };
}
// how many of n cards fit in `room`, keeping a line for "+N more" when they do not all fit
export function fits(n, room, max = MAX) {
  const f = h => Math.max(0, Math.floor((h + SPACE) / (H_CARD + SPACE)));
  return n <= max && n <= f(room) ? n : Math.min(max, f(room - H_FOOT - SPACE));
}
function place(now) {
  const ui = Prefs.ui.scale || 1, w = innerWidth / ui, h = innerHeight / ui;
  const frames = rects(FRAMES, ui), me = rects('#me', ui)[0];
  if (!me) return { top, room: 0 };
  const blocks = rects(BLOCKS, ui);
  // the cast bar and the interact prompt come and go in this strip: keep out of it all the time
  blocks.push({ l: w / 2 - 170, r: w / 2 + 170, t: h - (document.querySelector('#hud.haspet') ? 214 : 164), b: h });
  // one row of buffs is always allowed for, so the column does not hop as they come and go
  const c = column(me.l, Math.max(me.b + 45, ...frames.map(r => r.b)) + 5, W_CARD, blocks, h);
  // down at once (nothing may be covered), up only once the space has been free for a while
  if (c.top >= top - 1 || box.hidden) lowAt = now;
  if (c.top < top && now - lowAt < 1.5) { c.room -= top - c.top; c.top = top; } else { top = c.top; lowAt = now; }
  if (c.room >= H_CARD + (q.size > 1 ? H_FOOT + SPACE : 0)) return { ...c, left: me.l, mode: 'list' };
  const party = rects('#party, #pvp-warning, #pvp-nearby, #shopbar', ui)[0], left = me.l + 246, at = party ? party.t : me.b + 5;
  const f = column(left + 48, at, W_CARD, blocks, h);
  return { left, top: at, mode: 'chip', room: f.room, dy: f.top - at };
}

// ---------------------------------------------------------------- drawing
function paint(li, c) {
  const l = c.lines.at(-1), un = open.has(c.key), many = c.n > 1;
  const sig = [c.title, c.n, l.text, l.sub, l.cls, un, c.weight].join('|');
  if (li._sig === sig) return;
  if (li._sig && li._n !== c.n) { li.classList.remove('bump'); void li.offsetWidth; li.classList.add('bump'); }
  li._sig = sig; li._n = c.n;
  li.className = `cq k-${c.kind} w-${c.weight}${un ? ' un' : ''}${li.classList.contains('bump') ? ' bump' : ''}`;
  const btn = li.querySelector('.cq-open'), name = `${c.title}${many ? ` (${c.n})` : ''}: ${l.text}`;
  btn.innerHTML = `<i class="cq-ic">${l.icon || glyph('bell', 'amber')}</i><span class="cq-t"><small>${esc(c.title)}${many ? ` <u>&times;${c.n}</u>` : ''}</small><b${l.cls ? ` class="${esc(l.cls)}"` : ''}>${esc(l.text)}</b></span>` +
    (un ? `<span class="cq-all">${c.lines.map(x => `${many ? `<b${x.cls ? ` class="${esc(x.cls)}"` : ''}>${esc(x.text)}</b>` : ''}${x.sub ? `<em>${esc(x.sub)}</em>` : ''}`).join('') || esc(l.text)}</span>` : '');
  btn.setAttribute('aria-label', `${name}. ${c.open || c.panel ? c.hint || 'Open' : un ? 'Fold' : 'Show all of it'}`);
  btn.dataset.tip = c.open || c.panel ? c.hint || 'Open' : un ? 'Fold' : 'Show all of it';
  if (c.open || c.panel) btn.removeAttribute('aria-expanded'); else btn.setAttribute('aria-expanded', un);
  li.querySelector('.cq-x').setAttribute('aria-label', `Dismiss ${name}`);
}
function leave(key, li) {
  els.delete(key); li._key = null; li.inert = true;
  const tick = li.classList.contains('done') ? 700 : 0;
  setTimeout(() => li.classList.add('out'), tick);
  setTimeout(() => li.remove(), tick + 190);
}
function render() {
  if (!box) return;
  if (!q.size) {
    all = false;
    for (const [k, li] of els) leave(k, li);
    if (!list.children.length) { box.hidden = true; mode = 'none'; top = 0; }
    foot.hidden = chip.hidden = true;
    return;
  }
  const p = place(clock());
  if (box.hidden) { box.hidden = false; dirty = true; }
  mode = p.mode;
  const pos = `${Math.round(p.left)}|${Math.round(p.top)}|${Math.round(p.room)}|${mode}|${Math.round(p.dy || 0)}`;
  if (!dirty && box._pos === pos) return;
  dirty = false; box._pos = pos;
  box.style.left = p.left + 'px'; box.style.top = p.top + 'px';
  box.classList.toggle('chip', mode === 'chip'); box.classList.toggle('all', all);
  box.style.setProperty('--room', Math.max(H_CARD, p.room - (mode === 'chip' || q.size > 1 ? H_FOOT + SPACE : 0)) + 'px');
  box.style.setProperty('--dy', (p.dy || 0) + 'px');
  chip.hidden = mode !== 'chip';
  chip.querySelector('b').textContent = q.size;
  chip.setAttribute('aria-expanded', all); chip.setAttribute('aria-label', `${q.size} held back while you fight. ${all ? 'Hide them' : 'Show them'}`);
  chip.dataset.tip = all ? 'Hide them' : 'Popups held back while you fight';
  const hover = box.matches(':hover');
  const v = mode === 'chip' && !all ? { show: [], more: q.size } : q.view(all ? Infinity : fits(q.size, p.room), hover ? [...els.keys()] : []);
  const want = new Set(v.show.map(c => c.key));
  for (const [k, li] of els) if (!want.has(k)) { if (mode === 'chip' && !all) { li.remove(); els.delete(k); } else leave(k, li); }
  let prev = null;
  for (const c of v.show) {
    let li = els.get(c.key);
    if (!li) {
      li = document.createElement('li'); li._key = c.key;
      li.innerHTML = '<button class="cq-open" type="button"></button><button class="cq-x" type="button">&times;</button>';
      els.set(c.key, li);
    }
    paint(li, c);
    const next = prev ? prev.nextSibling : list.firstChild;
    if (li.parentNode !== list || (next !== li && !next?.inert)) list.insertBefore(li, next);
    prev = li;
  }
  const more = foot.querySelector('.cq-more');
  more.hidden = mode === 'chip' || (!v.more && !all); more.textContent = all ? 'Show fewer' : `+${v.more} more`; more.setAttribute('aria-expanded', all);
  foot.hidden = q.size < 2 || (mode === 'chip' && !all);
}
// for tests: what waits, what shows, where
export const state = () => ({ enabled: enabled(), holding: holding(), mode, all, cards: q.list.map(c => ({ key: c.key, kind: c.kind, title: c.title, text: c.lines.at(-1).text, n: c.n, weight: c.weight, age: +c.age.toFixed(1) })), shown: [...els.keys()] });
