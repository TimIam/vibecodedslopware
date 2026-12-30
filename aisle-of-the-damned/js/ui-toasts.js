// Aisle of the Damned: toasts and the level-up card. The moments the chat log used to be the only witness of:
// a quest accepted, an objective finished, a quest handed in, a new ability, a rare drop, a masterwork.
//
//   Toasts.init({ G })                 once, from main.js
//   Toasts.watch(questLog)             from the HUD tick: reads what is new in G.log and which objectives just finished
//   Toasts.toast({ kind, title, text, sub, icon })
//   Toasts.levelUp(from)               the card: new level, what grew, new skills, what the level opens
//
// Toasts sit in the top-centre column under the target frame (and under the boss frame when there is one), three
// at a time, each for a few seconds. Nothing here takes input except a click to dismiss the level card.
// Automated runs keep the old centre banner for a level-up and get no toasts (see ui-events.js `automated`).
import * as W from './world.js';
import { LEGENDARIES } from './story.js';
import * as Keys from './ui-keys.js';
import { glyph, abilityIcon, legendaryIcon } from './ui-icons.js';
import { short } from './ui-format.js';
import { emit, automated } from './ui-events.js';
import * as Cards from './ui-cards.js';   // in a fight, toasts and the level-up card wait at the left

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MAX = 3, RARE = new Set(['rare', 'epic', 'legendary', 'masterwork']);
let G = null, lane = null, card = null, cardT = 0, lastLine = null, primed = false, live = [], queue = [];
const doneQuests = new Map();
let snap = null;       // hero numbers at the current level, to show what a level-up added
export const enabled = () => !automated;

export function init(c) {
  G = c.G;
  const top = document.querySelector('#topcenter'), hud = document.querySelector('#hud');
  if (top && !lane) { lane = document.createElement('div'); lane.id = 'toasts'; lane.setAttribute('aria-live', 'polite'); top.appendChild(lane); }
  if (hud && !card) { card = document.createElement('div'); card.id = 'levelcard'; card.className = 'hidden'; hud.appendChild(card); card.addEventListener('click', () => closeCard()); Cards.onFight(tuck); }
}

// ---------------------------------------------------------------- toasts
// a fight begins: what is up goes to the column at the left
let up = null;
function tuck() {
  for (const el of live) { el.remove(); Cards.toast(el._t); }
  for (const t of queue) Cards.toast(t);
  live = []; queue = [];
  if (cardOpen() && up) { clearTimeout(cardT); card.classList.add('hidden'); Cards.push(up); }
}
export function toast(t) {
  if (!lane) return null;
  if (Cards.toast(t)) { emit('toast', { kind: t.kind || 'info', title: t.title, text: t.text }); return null; }
  if (live.length >= MAX) { if (queue.length < 6) queue.push(t); return null; }
  const el = document.createElement('div');
  el.className = `toast t-${t.kind || 'info'}`;
  el.innerHTML = `<i class="ti">${t.icon || glyph('bell', 'amber')}</i><div class="tt"><small>${esc(t.title || '')}</small><b${t.cls ? ` class="${esc(t.cls)}"` : ''}>${esc(t.text || '')}</b>${t.sub ? `<span>${esc(t.sub)}</span>` : ''}</div>`;
  el._t = t; lane.appendChild(el); live.push(el);
  emit('toast', { kind: t.kind || 'info', title: t.title, text: t.text });
  const drop = () => { el.classList.add('out'); setTimeout(() => { el.remove(); live = live.filter(x => x !== el); const n = queue.shift(); if (n) toast(n); }, 280); };
  setTimeout(drop, t.ttl || 4600);
  return el;
}
export const count = () => live.length;

// what the log says -> a toast. Each rule: [pattern, (match) => toast | null]
const itemRarity = name => { for (const it of G.char.bag.slots) if (it && it.name === name) return it.rarity; return null; };
const LEGENDARY = new Set(Object.values(LEGENDARIES).map(l => l.name));
export const toastFor = msg => { for (const [re, make] of RULES) { const m = re.exec(msg); if (m) return make(m); } return null; };
const RULES = [
  [/^You lie down for a bit\./, () => ({ kind: 'info', title: 'Rested', text: 'The bed is lumpy, but it is yours.', sub: 'You are back to full health', icon: glyph('heart', 'forest') })],
  [/^Quest accepted: (.+?) - /, m => ({ kind: 'quest', title: 'Quest accepted', text: m[1], icon: glyph('scroll', 'amber') })],
  [/^Quest complete: (.+?)\. (.*?)\.?$/, m => ({ kind: 'questdone', title: 'Quest complete', text: m[1], sub: m[2].replace(/\+(\d+)g/, (x, n) => `+${short(+n)} gold`), icon: glyph('scroll', 'buff'), ttl: 5600 })],
  [/^Accepted: (.+?) \((.+)\)\.$/, m => ({ kind: 'quest', title: 'Legendary chain', text: m[1], sub: m[2], icon: legendaryIcon(m[2]) || glyph('gem', 'rust', 'blue'), cls: 'r-legendary' })],
  [/^New chapter: (.+)\.$/, m => ({ kind: 'quest', title: 'New chapter', text: m[1], icon: glyph('tome', 'violet') })],
  [/^Learned (.+)\.$/, m => ({ kind: 'craft', title: 'New skill learned', text: m[1], icon: glyph(m[1] === 'Fishing' || m[1] === 'Cooking' ? m[1].toLowerCase() : 'pick', 'forest') })],
  [/^You are now an? (.+?)\./, m => ({ kind: 'craft', title: 'New profession', text: m[1], icon: glyph('anvil', 'rust') })],
  [/^Crafted (.+?): quality (\d+) - MASTERWORK/, m => ({ kind: 'loot', title: 'Masterwork', text: m[1], sub: `Quality ${m[2]}`, icon: glyph('anvil', 'buff'), cls: 'r-masterwork', ttl: 5600 })],
  [/^Hired (.+?)\. /, m => ({ kind: 'info', title: 'Staff hired', text: m[1], sub: 'Your till is covered while you delve', icon: glyph('person', 'navy') })],
  [/^Reward: (.+)\.$/, m => ({ kind: 'loot', title: 'Reward', text: m[1], icon: legendaryIcon(m[1]) || glyph('chalice', 'buff'), cls: 'r-' + (itemRarity(m[1]) || 'common') })],
  [/^(.+?) is yours\. /, m => (LEGENDARY.has(m[1]) ? { kind: 'loot', title: 'Legendary', text: m[1], icon: legendaryIcon(m[1]) || glyph('gem', 'rust', 'blue'), cls: 'r-legendary', ttl: 6500 } : null)],
  [/^(.+?) joined your group\.$/, m => ({ kind: 'info', title: 'Group', text: `${m[1]} joined`, icon: glyph('person', 'forest') })],
  [/^Picked up (.+?)(?: x\d+)?\.$/, m => { const r = itemRarity(m[1]); return RARE.has(r) ? { kind: 'loot', title: `${r[0].toUpperCase() + r.slice(1)} loot`, text: m[1], icon: legendaryIcon(m[1]) || glyph('crate', 'crate'), cls: 'r-' + r } : null; }],
];
// Called every HUD tick with the quest log main.js already built.
export function watch(ql) {
  if (!G?.char || !G.hero) return;
  const log = G.log, last = log.at(-1) || null;
  // objectives that just finished ("go and hand it in")
  const now = new Set();
  for (const q of ql?.quests || []) {
    const id = q.quest?.id; if (!id) continue;
    now.add(id);
    if (primed && q.done && doneQuests.get(id) === false && enabled()) toast({ kind: 'quest', title: 'Objective complete', text: q.quest.title, sub: q.turnIn ? `Hand it in to ${q.turnIn}` : '', icon: glyph('scroll', 'forest') });
    doneQuests.set(id, !!q.done);
  }
  for (const id of doneQuests.keys()) if (!now.has(id)) doneQuests.delete(id);
  // the hero's numbers, for the level-up card
  const h = G.hero;
  if (!snap || snap.level === G.char.level) snap = { level: G.char.level, hp: h.maxHp, res: h.res.max, power: h.power, mit: h.mitigation };
  if (!primed) { primed = true; lastLine = last; return; }     // what was said before the HUD came up is old news
  if (last === lastLine) return;
  let i = log.lastIndexOf(lastLine);
  i = i < 0 ? Math.max(0, log.length - 4) : i + 1;
  lastLine = last;
  if (!enabled()) return;
  for (; i < log.length; i++) {
    const l = log[i];
    if (l.kind === 'warn' && /full|Not enough|can't|cannot|in combat/i.test(l.msg)) emit('error', { text: l.msg });
    const t = toastFor(l.msg); if (t) toast(t);
  }
}

// ---------------------------------------------------------------- level-up card
function closeCard() { if (!card || card.classList.contains('hidden')) return; clearTimeout(cardT); card.classList.add('out'); cardT = setTimeout(() => { card.classList.add('hidden'); card.classList.remove('out'); }, 300); }
export const cardOpen = () => !!card && !card.classList.contains('hidden');
// from: the level before. Reads the new numbers off G.hero and what the level opens from js/world.js.
export function levelUp(from, opts = {}) {
  if (!card || !G?.hero) return false;
  const real = from, waiting = Cards.remove('level')?.data;     // a level-up still waiting as a card: one card for both
  if (waiting) ({ from, snap } = waiting);
  const lv = G.char.level, h = G.hero, cls = G.char.cls;
  const list = G.abilityList();
  const skills = list.map((a, i) => ({ a, i })).filter(x => x.a.unlock > from && x.a.unlock <= lv);
  const next = list.filter(a => a.unlock > lv).sort((a, b) => a.unlock - b.unlock)[0];
  const was = snap && snap.level === from ? snap : null;
  const stats = [];
  const add = (label, a, b, fmt = v => short(Math.round(v))) => { if (was && b - a > 0.004) stats.push(`<span>${esc(label)} <b>+${fmt(b - a)}</b></span>`); };
  add('Health', was?.hp, h.maxHp); add(h.resName || 'Resource', was?.res, h.res.max); add('Power', was?.power, h.power, v => v.toFixed(2)); add('Mitigation', was?.mit, h.mitigation, v => (v * 100).toFixed(1) + '%');
  const opens = [];
  for (const d of W.DUNGEONS) if (d.level > from && d.level <= lv) opens.push(`<li><i>${glyph('door', 'dark')}</i><span><b>${esc(d.name)}</b> is open to you: a dungeon for a group of six.</span></li>`);
  for (const z of W.ZONES) if (z.levels[0] > Math.max(1, from) && z.levels[0] <= lv) opens.push(`<li><i>${glyph('map', 'sand')}</i><span><b>${esc(z.name)}</b> (levels ${z.levels.join('-')}) is within your reach.</span></li>`);
  if (lv >= W.MAX_LEVEL) opens.unshift(`<li><i>${glyph('door', 'dark')}</i><span><b>The Mouth of Receiving</b> lets you through: a portal in the Middling Wood, by the road to Brindlemarket. Four keeps are behind it.</span></li>`);
  if (lv >= W.MAX_LEVEL) opens.push(`<li><i>${glyph('gem', 'buff', 'pink')}</i><span><b>Level cap.</b> Overtime dungeons, daily work and your class's legendary chain start here.</span></li>`);
  else if (next) opens.push(`<li class="dim"><i>${abilityIcon(next, cls)}</i><span>Next skill at level ${next.unlock}: <b>${esc(next.name)}</b></span></li>`);
  const html = `<div class="lc-burst"></div><small>${lv - from > 1 ? `${lv - from} levels up` : 'Level up'}</small><h2>Level ${lv}</h2>
    ${stats.length ? `<div class="lc-stats">${stats.join('')}</div>` : ''}
    ${skills.map(({ a, i }) => `<div class="lc-skill"><i>${abilityIcon(a, cls)}</i><div><b>${esc(a.name)}</b><small>New skill &middot; key <kbd>${esc(Keys.label(a.key || 'skill' + (i + 1)))}</kbd></small><p>${esc(a.description || '')}</p></div></div>`).join('')}
    ${opens.length ? `<ul class="lc-opens">${opens.slice(0, 4).join('')}</ul>` : ''}<em>click to dismiss</em>`;
  const show = () => {
    card.innerHTML = html; card.classList.remove('hidden', 'out');
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    clearTimeout(cardT); cardT = setTimeout(closeCard, opts.ttl || (skills.length ? 11000 : 7000));
  };
  up = { key: 'level', kind: 'level', title: lv - from > 1 ? `${lv - from} levels up` : 'Level up', text: `Level ${lv}${skills.length ? ': ' + skills.map(s => s.a.name).join(', ') : ''}`, icon: `<span class="cq-lv">${lv}</span>`, weight: 'keep', hint: 'See what you gained', open: show, data: { from, snap: was } };
  const held = Cards.hold(up);
  if (!held) show();
  snap = { level: lv, hp: h.maxHp, res: h.res.max, power: h.power, mit: h.mitigation };
  emit('levelup', { level: lv, skills: skills.map(s => s.a.id) });
  for (const { a, i } of skills) {
    if (a.unlock <= real) continue;
    if (enabled() && !held) toast({ kind: 'ability', title: 'New ability', text: a.name, sub: `Key ${Keys.label(a.key || 'skill' + (i + 1))}`, icon: abilityIcon(a, cls), ttl: 6000 });
    const slot = document.querySelectorAll('#skillbar .slot, #raisebar .slot')[i];
    if (slot) { slot.classList.remove('fresh'); void slot.offsetWidth; slot.classList.add('fresh'); setTimeout(() => slot.classList.remove('fresh'), 6000); }
  }
  return true;
}
export const state = () => ({ toasts: live.length, queued: queue.length, card: cardOpen(), enabled: enabled() });
