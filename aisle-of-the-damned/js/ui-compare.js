// Gear beside what you wear: one component for every place that shows a piece of gear (your bag, the bank, shop
// counters, other players' shelves, the buy-back list). A verdict across the top, then the piece you look at and what
// you wear in that place as receipts with the same rows at the same height, so the eye can run straight across.
//   wornFor()      what would come off (pure)
//   compareRows()  the shared rows: what each piece has, and the change (pure)
//   judge()        what the swap does to you, by the fight's own numbers (fight.js gearBonuses)
//   cardHtml()     the markup; css/compare.css draws it
//   place()        beside the window it belongs to, on screen, clear of the row and its button
import * as I from './items.js';
import * as D from './data.js';
import * as F from './fight.js';
import { CLASSES } from './classes.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHORT = { ...I.STAT_NAMES, resist_cc: 'Composure', attack_power: 'Attack power', spell_power: 'Spell power', healing_power: 'Healing power', crit: 'Crit rating', haste: 'Haste rating' };
const ORDER = Object.keys(I.STAT_NAMES);
export const SLOT_NAMES = { head: 'Head', shoulders: 'Shoulders', chest: 'Chest', hands: 'Hands', waist: 'Waist', legs: 'Legs', feet: 'Feet', neck: 'Neck', ring: 'Ring', ring_1: 'First ring', ring_2: 'Second ring', trinket: 'Trinket', main_hand: 'Main hand', off_hand: 'Off hand', ranged: 'Ranged', instrument: 'Instrument' };
const twoHand = it => it?.hands === 2 && it.slot === 'main_hand';

// The slots this class can wear it in; none if it is not theirs.
export const slotsFor = (cls, it) => (it?.type !== 'gear' ? [] : (it.base ? I.fitsSlots(it) : it.slot === 'ring' ? ['ring_1', 'ring_2'] : [it.slot]).filter(s => D.canEquip(cls, it, s)));

// What you wear in the places a piece could go. fits: slotsFor(). It goes where a double-click puts it (game.js
// G.equip): the first empty place, else the first. off: comes off when it goes on. A two-handed weapon takes the off
// hand with it, and nothing goes in the off hand while a two-handed weapon is held. null: it is on already, or it is
// not for you.
export function wornFor(it, equip = {}, fits = []) {
  if (!it || it.type !== 'gear' || !fits.length) return null;
  if (Object.values(equip).some(w => w && (w === it || (w.uid && w.uid === it.uid)))) return null;
  const to = fits.find(s => !equip[s]) || fits[0], both = to === 'main_hand' && it.hands === 2;
  const seen = both ? ['main_hand', 'off_hand'] : to === 'off_hand' && twoHand(equip.main_hand) ? ['main_hand', ...fits.filter(s => s !== 'main_hand')] : fits;
  return seen.filter(s => equip[s]).map(s => ({ slot: s, item: equip[s], off: both || s === to || (to === 'off_hand' && s === 'main_hand' && twoHand(equip[s])) }));
}

const NUMBERS = [
  ['level', 'Item level', it => it.level || 1, 0],
  ['dps', 'Damage a second', it => it.dps || 0, 1],
  ['armor', 'Armor', it => (it.armor || 0) + (it.stats?.armor || 0), 0],      // the piece's own and what is rolled on it: the fight adds them up
];
// The rows both cards print, in one order: { key, label, value, worn: [n, ...], change }. Item level is compared with
// what comes off, or not at all when two pieces do. A piece alone (worn null) has no change.
export function compareRows(it, worn) {
  const list = worn || [], off = list.filter(w => w.off).map(w => w.item), all = [it, ...list.map(w => w.item)];
  const rows = [], add = (key, label, f, digits, always) => {
    if (!always && !all.some(x => f(x))) return;
    const value = f(it) || 0, sum = off.reduce((n, x) => n + (f(x) || 0), 0);
    const change = !worn || (key === 'level' && off.length !== 1) ? null : +(value - sum).toFixed(digits);
    rows.push({ key, label, value, worn: list.map(w => f(w.item) || 0), change });
  };
  for (const [k, l, f, d] of NUMBERS) add(k, l, f, d, k === 'level');
  for (const k of [...ORDER, ...new Set(all.flatMap(x => Object.keys(x.stats || {})))].filter((k, i, a) => k !== 'armor' && a.indexOf(k) === i)) add('s_' + k, SHORT[k] || k, x => x.stats?.[k] || 0, 0);
  return rows;
}

// What putting it on does to a character of this class and level: { power, hp, taken } (power and damage taken as
// fractions, health in points) and a verdict: up | down | mixed | same.
export function judge(cls, level, equip, it, worn) {
  const slot = (slotsFor(cls, it).find(s => !equip[s]) || slotsFor(cls, it)[0]);
  const after = { ...equip }; for (const w of worn || []) if (w.off) delete after[w.slot];
  after[slot] = it;
  const a = F.gearBonuses(cls, level, equip), b = F.gearBonuses(cls, level, after), hp = g => Math.round(CLASSES[cls].hp * F.levelScale(level) * g.toughness);
  const power = b.power / a.power - 1, dhp = hp(b) - hp(a), taken = (1 - b.mitigation) / (1 - a.mitigation) - 1;
  const attack = Math.log(b.power / a.power), defence = Math.log(hp(b) / hp(a)) - Math.log(1 + taken), total = attack + defence;
  const EPS = 0.0004, plus = attack > EPS || defence > EPS, minus = attack < -EPS || defence < -EPS;
  const lost = (worn || []).filter(w => w.off && w.item.legendary && w.item.legendary !== it.legendary).map(w => w.item);
  const verdict = lost.length && !it.legendary ? 'mixed' : plus && minus ? 'mixed' : plus ? 'up' : minus ? 'down' : 'same';
  return { power, hp: dhp, taken, total, verdict, lost, slot };
}
const pct = v => `${v > 0 ? '+' : '\u2212'}${Math.abs(v * 100) < 9.95 ? Math.abs(v * 100).toFixed(1) : Math.round(Math.abs(v * 100))}%`;
const effects = j => [
  Math.abs(j.power) >= 0.0005 && { t: 'Damage and healing', v: pct(j.power), good: j.power > 0 },
  j.hp && { t: 'Health', v: `${j.hp > 0 ? '+' : '\u2212'}${Math.abs(j.hp)}`, good: j.hp > 0 },
  Math.abs(j.taken) >= 0.0005 && { t: 'Damage taken', v: pct(j.taken), good: j.taken < 0 },
].filter(Boolean);

// Everything the card says about one piece for one character. { state, mark, title, worn, rows, effects, notes }
// state: up | down | mixed | same | on (you wear it) | no (not for your class)
const WORDS = { up: ['\u25B2', 'Upgrade'], down: ['\u25BC', 'Weaker than yours'], mixed: ['\u25C6', 'A trade-off'], same: ['=', 'Same as yours'], on: ['\u2713', 'You are wearing this'], no: ['\u2715', 'Not for your class'] };
export function study(ch, it) {
  const { cls, level = 1, equip = {} } = ch, fits = slotsFor(cls, it), worn = wornFor(it, equip, fits), notes = [];
  const on = !!fits.length && !worn, state0 = !fits.length ? 'no' : on ? 'on' : null;
  const j = state0 ? null : judge(cls, level, equip, it, worn), state = state0 || j.verdict;
  let [mark, title] = WORDS[state];
  const off = (worn || []).filter(w => w.off), need = it.reqLevel || 1, early = fits.length && need > level;
  if (j && !off.length) title = state === 'down' ? 'Weaker than an empty slot' : 'Fills an empty slot';
  if (early && state === 'up') title += ` at level ${need}`;
  if (early) notes.push({ cls: 'bad', text: `You need level ${need} to wear it. You are level ${level}.` });
  if (j) {
    if (off.length === 2) notes.push({ text: 'Two-handed: both of these come off.' });
    else if (it.slot === 'off_hand' && twoHand(off[0]?.item)) notes.push({ cls: 'bad', text: `Your ${off[0].item.name} needs both hands. Take it off first.` });
    else if (it.slot === 'main_hand' && it.hands !== 2 && twoHand(off[0]?.item)) notes.push({ text: 'One-handed: your off hand would be free.' });
    else if (twoHand(it) && !equip.off_hand) notes.push({ text: 'Two-handed: nothing fits in your off hand beside it.' });
    if (fits.length > 1 && fits.every(s => equip[s])) {      // two rings (or two daggers) worn: the other one may be the better swap
      const other = fits.find(s => s !== j.slot), swap = { ...equip, [j.slot]: equip[other], [other]: equip[j.slot] };
      const k = judge(cls, level, swap, it, wornFor(it, swap, fits));
      if (k.total > j.total + 0.0005) notes.push({ cls: 'ok', text: `Better in place of ${equip[other].name}: drag it onto that slot.` });
    }
    for (const l of j.lost) notes.push({ cls: 'bad', text: `You would lose the power of ${l.name}.` });
  }
  if (state === 'no') {
    const who = it.base ? I.equippersOf(it).map(c => CLASSES[c]?.name || c) : [];
    notes.push({ cls: 'bad', text: who.length ? `Worn by: ${who.join(', ')}.` : 'Your class cannot use it.' });
  }
  return { state, mark, title, early: !!early, worn: worn || [], compared: !!worn, rows: compareRows(it, worn), effects: j ? effects(j) : [], notes };
}
// The small mark beside a name in a shop list: nothing for what is not gear or already on you.
export function chip(ch, it) {
  if (it?.type !== 'gear') return '';
  const s = study(ch, it);
  if (s.state === 'on' || s.state === 'no') return '';
  const text = { up: s.worn.some(w => w.off) ? 'Upgrade' : 'Empty slot', down: 'Weaker', mixed: 'Trade-off', same: 'Same' }[s.state];
  return `<span class="cmpchip ${s.state}${s.early ? ' early' : ''}"><i>${s.mark}</i>${text}${s.early ? ` at level ${it.reqLevel}` : ''}</span>`;
}

// ---------------------------------------------------------------- markup
export const slotWord = it => (it.slot || '').replace(/_\d$/, '').replaceAll('_', ' ');
const num = v => (v % 1 ? v.toFixed(1) : String(v));
const change = v => (v == null ? '' : !v ? '<em class="eq">=</em>' : `<em class="${v > 0 ? 'up' : 'down'}"><i>${v > 0 ? '\u25B2' : '\u25BC'}</i>${v > 0 ? '+' : '\u2212'}${num(Math.abs(v))}</em>`);
const kindOf = it => { const b = it.base && I.BASE[it.base]; return !b ? `${it.armorType || ''} ${(SLOT_NAMES[it.slot] || '').toLowerCase()}`.trim() : b.kind === 'armor' ? `${it.armorType} ${b.slot}` : b.kind === 'jewel' ? b.jewel : `${twoHand(it) ? 'two-hand ' : it.slot === 'main_hand' ? 'one-hand ' : ''}${it.weaponType.replace('_', ' ').replace(/^great /, '')}`; };
const head = (it, icon) => `<div class="rc-head" style="--q:${D.RARITY[it.rarity]?.color || '#fff'}"><i class="rc-ic">${icon}</i><div class="rc-t"><b>${esc(it.name)}</b><span>${esc(D.RARITY[it.rarity]?.name || '')} \u00b7 ${esc(kindOf(it))}</span></div></div>`;
function extras(it) {
  const out = [];
  if (it.damage) out.push(`<div class="rc-l">Hits for ${it.damage.min}\u2013${it.damage.max} every ${it.damage.speed} s</div>`);
  if (it.legendary && it.effect) out.push(`<div class="rc-l gold">${esc(it.effect)}</div>`);
  if (it.legendary && it.effectPvp) out.push(`<div class="rc-l fine">Against players: ${esc(it.effectPvp)}</div>`);
  if (it.crafted && it.quality) out.push(`<div class="rc-l gold">Quality ${it.quality}${it.crafter ? `, made by ${esc(it.crafter)}` : ''}</div>`);
  return out.join('');
}
// o: { icon: item -> svg, tab: what the first card is called, foot: rows under it [[label, value, class]], hint }
export function cardHtml(ch, it, o) {
  const s = study(ch, it), n = s.worn.length;
  const verdict = `<div class="cmp-verdict ${s.state}${s.early ? ' early' : ''}"><i>${s.mark}</i><b>${esc(s.title)}</b>${s.effects.length ? `<span>${s.effects.map(e => `<em class="${e.good ? 'good' : 'poor'}">${e.t} <u>${e.v}</u></em>`).join('')}</span>` : ''}</div>`;
  const row = (r, v, c) => `<div class="cmp-row${v ? '' : ' none'}"><span>${esc(r.label)}</span><b>${v ? num(v) : '\u2013'}</b>${c ?? ''}</div>`;
  const main = `<section class="rc cmp-card this"><div class="rc-tab">${esc(o.tab || 'This one')}</div>${head(it, o.icon(it))}<div class="cmp-rows">${s.rows.map(r => row(r, r.value, s.compared ? change(r.change) || '<em></em>' : '')).join('')}</div>
    <div class="cmp-more">${extras(it)}${s.notes.map(x => `<div class="rc-l ${x.cls || 'fine'}">${esc(x.text)}</div>`).join('')}${o.hint ? `<div class="rc-l fine">${esc(o.hint)}</div>` : ''}</div>
    <div class="cmp-foot">${(o.foot || []).map(([l, v, c]) => `<div class="rc-row ${c || ''}"><span>${esc(l)}</span><i></i><b>${esc(v)}</b></div>`).join('')}</div></section>`;
  const beside = s.worn.map((w, k) => `<section class="rc cmp-card worn${w.off ? '' : ' stays'}"><div class="rc-tab">You wear${n > 1 ? ` \u00b7 ${w.off ? 'comes off' : 'stays on'}` : ''}</div>${head(w.item, o.icon(w.item))}<div class="cmp-rows">${s.rows.map(r => row(r, r.worn[k])).join('')}</div><div class="cmp-more">${extras(w.item)}</div><div class="cmp-foot"><small>${esc(SLOT_NAMES[w.slot] || w.slot)}</small></div></section>`).join('');
  return `<div class="cmp n${n}">${verdict}${main}${beside}</div>`;
}

// ---------------------------------------------------------------- where it stands
// row: the thing pointed at, win: the window it is in, box: the tip's size; all in screen pixels. It goes beside the
// window, else above or below the row, and never over the row itself while there is any room that is not. Returns [x, y].
export function spot(row, win, box, view, gap = 10) {
  const M = 6, X = x => Math.max(M, Math.min(view.w - box.width - M, x)), Y = y => Math.max(M, Math.min(view.h - box.height - M, y));
  const over = (x, y, r) => Math.max(0, Math.min(x + box.width, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + box.height, r.bottom) - Math.max(y, r.top));
  const y0 = Y(row.top - 24), tries = [[win.left - box.width - gap, y0], [win.right + gap, y0], [X(win.left), row.bottom + gap], [X(win.left), row.top - box.height - gap], [X(win.right - box.width), row.top - box.height - gap]];
  let best = null, least = Infinity;
  tries.forEach(([x, y], i) => {
    const cx = X(x), cy = Y(y), bad = over(cx, cy, row) * 1000 + over(cx, cy, win) + i * 0.01;
    if (bad < least) { least = bad; best = [cx, cy]; }
  });
  return best;
}
