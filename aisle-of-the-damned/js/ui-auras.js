// Aisle of the Damned: buff and debuff rows on the unit frames (you, your target, your party: js/ui-group.js).
// Reads straight from the fight world: crowd control with its diminishing-returns state, class buffs and debuffs,
// damage over time, group chants and songs from allies in range, potions, stealth, enrage and evade.
// Each icon has a clockwise duration sweep, a countdown, and a receipt tooltip. Icons are keyed DOM nodes that
// are updated in place, so hovering one while the row changes never flickers.
import * as UI from './ui.js';
import { CLASSES, CC_RULES, hiddenVersion } from './classes.js';
import { aurasOn } from './combat.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- what each aura is
const CC = {
  stun: { name: 'Stunned', glyph: ['bolt', 'cc'], text: 'Cannot move, attack or use skills.' },
  mez: { name: 'Mesmerized', glyph: ['eye', 'cc'], text: 'Cannot act. Any damage breaks it.' },
  root: { name: 'Rooted', glyph: ['rope', 'cc'], text: 'Held in place, but can still attack and cast. Heavy damage breaks it.' },
  snare: { name: 'Snared', glyph: ['boots', 'frost', 'leather'], text: 'Movement slowed.' },
  silence: { name: 'Silenced', glyph: ['bell', 'cc'], text: 'Cannot cast spells.' },
  fear: { name: 'Feared', glyph: ['ghost', 'cc'], text: 'Running in terror. Heavy damage breaks it.' },
};
const SPECIAL = {
  evade: { name: 'Evading', glyph: ['uturn', 'slate'], text: 'Walking back to where it belongs. Takes no damage and ignores crowd control until it gets there.', kind: 'buff' },
  enrage: { name: 'Enraged', glyph: ['flame', 'blood'], text: 'Below 30% health: hits half again as hard.', kind: 'buff' },
  hard_enrage: { name: 'Out of Time', glyph: ['clock', 'blood'], text: 'The fight ran past its timer: five times the damage.', kind: 'buff' },
  stealth: { name: 'Hidden', glyph: ['hood', 'dark', 'dark'], text: 'Unseen until you strike or are struck.', kind: 'buff' },
};
let byKey = null;
function abilityFor(key) {
  if (!byKey) {
    byKey = {};
    for (const [cid, c] of Object.entries(CLASSES)) for (const ab of c.abilities || []) {
      if (ab.buff?.key) byKey[ab.buff.key] = { ab, cid, harmful: false };
      if (ab.debuff?.key) byKey[ab.debuff.key] = { ab, cid, harmful: true };
      const sly = ab.stealthed?.buff && hiddenVersion(ab); if (sly) byKey[sly.buff.key] = { ab: sly, cid, harmful: false };
      if (ab.dot) byKey[ab.id] ||= { ab, cid, harmful: true, dot: true };
    }
  }
  return byKey[key] || null;
}
const pct = v => `${v >= 1 ? '+' : '-'}${Math.round(Math.abs(v - 1) * 100)}%`;
function modLines(m = {}) {
  const out = [];
  if (m.damageDealt != null) out.push(`${pct(m.damageDealt)} damage dealt`);
  if (m.damageTaken != null) out.push(m.damageTaken === 0 ? 'Takes no damage' : `${pct(m.damageTaken)} damage taken`);
  if (m.attackSpeed != null) out.push(`${pct(m.attackSpeed)} attack speed`);
  if (m.speed != null) out.push(`${pct(m.speed)} movement speed`);
  if (m.detect != null) out.push(`Noticed only from ${pct(m.detect).slice(1)} closer`);
  if (m.healTaken != null) out.push(`${pct(m.healTaken)} healing received`);
  if (m.damageVsOthers != null) out.push(`${pct(m.damageVsOthers)} damage to anyone but the one who called it out`);
  if (m.dodge) out.push(`${Math.round(m.dodge * 100)}% chance to dodge`);
  if (m.guard) out.push(`${Math.round(m.guard * 100)}% of damage taken goes to the guardian instead`);
  if (m.redirectToPet) out.push(`${Math.round(m.redirectToPet * 100)}% of damage taken goes to the cart instead`);
  if (m.hpRegen) out.push(`+${m.hpRegen} health per second`);
  if (m.resRegen) out.push(`+${m.resRegen} resource per second`);
  if (m.ccImmune) out.push('Immune to crowd control');
  return out;
}
const DR_BADGE = ['', '½', '¼', 'IMM'];
const drText = (kind, level) => level <= 0 ? '' : level >= CC_RULES.drSteps.length - 1 || CC_RULES.drSteps[level] <= 0 ? `immune to the next ${kind}` : `next ${kind} lasts ${Math.round(CC_RULES.drSteps[level] * 100)}%`;
const seen = new WeakMap();   // aura / cc object -> the longest time left we have seen (the sweep's full circle)
function total(obj, left) { const t = seen.get(obj); if (t == null || left > t) { seen.set(obj, left); return left; } return t; }

// Everything currently on entity e, most urgent first: crowd control, harmful effects, then buffs.
export function list(w, e) {
  if (!w || !e) return [];
  const out = [], t = w.t, nameOf = id => (w.byId ? w.byId(id) : null)?.name;
  for (const kind of CC_RULES.kinds) {
    const c = e.cc?.[kind], d = e.dr?.[kind];
    const active = c && c.until > t;
    const drLive = d && t - d.lastAt < CC_RULES.drReset ? d.level : 0;
    const info = CC[kind];
    if (active) {
      const left = c.until - t;
      out.push({ id: 'cc:' + kind, type: 'cc', name: c.sleep ? 'Asleep' : info.name, glyph: info.glyph, left, total: total(c, left), badge: DR_BADGE[Math.min(3, Math.max(0, drLive - 1))] || '',
        lines: [kind === 'snare' && c.slow ? `Movement slowed by ${Math.round(c.slow * 100)}%.` : info.text, nameOf(c.src) && `From ${nameOf(c.src)}.`], dr: drLive ? `Diminishing returns: ${drText(kind, drLive)}.` : '' });
    } else if (drLive > 0) {
      const left = CC_RULES.drReset - (t - d.lastAt);
      out.push({ id: 'dr:' + kind, type: 'dr', name: `${kind[0].toUpperCase() + kind.slice(1)} resistance`, glyph: info.glyph, left, total: CC_RULES.drReset, badge: DR_BADGE[Math.min(3, drLive)],
        lines: [`Diminishing returns: ${drText(kind, drLive)}.`, 'Resets when the timer runs out.'] });
    }
  }
  let auras = [];
  try { auras = aurasOn(w, e); } catch { auras = e.auras || []; }
  const rows = [];
  for (const a of auras) {
    const sp = SPECIAL[a.key], hit = abilityFor(a.key);
    const harmful = a.harmful ?? (sp ? false : hit?.harmful ?? false);
    const left = a.until - t, perm = !isFinite(a.until);
    const potion = /potion|elixir|tonic|draught|soda|food|well_fed/.test(a.key);
    const name = a.name || sp?.name || (hit ? hit.ab.name : a.key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
    const lines = [];
    if (sp) lines.push(sp.text); else if (a.text) lines.push(a.text); else if (hit?.ab.description) lines.push(hit.ab.description);
    if (a.dot) lines.push(`${a.dot.damage} ${a.dot.school || ''} damage every ${a.dot.interval}s.`.replace('  ', ' '));
    lines.push(...modLines(a.mods));
    if (a.radius) lines.push(`Group ${a.group || 'aura'}: reaches allies within ${a.radius} m.`);
    const from = nameOf(a.src); if (from && a.src !== e.id) lines.push(`From ${from}.`);
    rows.push({ id: 'a:' + a.key + ':' + a.src, type: harmful ? 'debuff' : 'buff', name, left: perm ? Infinity : left, until: a.ground ? 'you step off it' : '', total: perm ? Infinity : total(a, left), lines,
      icon: a.wellFed ? UI.itemIcon({ type: 'consumable', id: a.key }) : hit ? UI.abilityIcon(hit.ab, hit.cid) : null, glyph: sp?.glyph || (a.glyph ? [a.glyph, a.pal || 'slate'] : null) || (potion ? ['potion', 'heal', 'green'] : harmful ? ['skull', 'blood'] : ['heart', 'buff']), badge: a.stacks > 1 ? String(a.stacks) : '' });
  }
  if (e.stealthed) rows.push({ id: 'stealth', type: 'buff', name: SPECIAL.stealth.name, left: Infinity, total: Infinity, lines: [SPECIAL.stealth.text], glyph: SPECIAL.stealth.glyph, badge: '' });
  rows.sort((a, b) => (a.type === b.type ? 0 : a.type === 'debuff' ? -1 : 1) || a.left - b.left);
  return out.concat(rows);
}

// ---------------------------------------------------------------- the row
// What fits in a row of `max`: when there are more, the last place says how many, and what a healer or you can act on stays
// (crowd control and harm before what is good, spent resistances last). The order in the row does not change.
const RANK = { cc: 0, debuff: 1, buff: 2, dr: 3 };
export function fit(items, max) {
  if (items.length <= max) return items;
  const keep = new Set(items.map((it, i) => [RANK[it.type], i, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max - 1).map(r => r[2])), rest = items.filter(it => !keep.has(it));
  return [...items.filter(it => keep.has(it)), { id: 'more', type: 'more', name: `${rest.length} more`, count: '+' + rest.length, left: Infinity, total: Infinity, badge: '', lines: rest.map(it => it.name) }];
}
const TYPE_LABEL = { cc: 'Crowd control', dr: 'Diminishing returns', debuff: 'Harmful effect', buff: 'Buff' }, TYPE_COL = { cc: '#e9a0ff', dr: '#b8a0d8', debuff: '#ff8a7a', buff: '#ffd36b' };
const fmt = s => !isFinite(s) ? '' : s >= 90 ? Math.ceil(s / 60) + 'm' : s >= 9.5 ? String(Math.round(s)) : s.toFixed(1);
let hover = null;   // { el, item } the icon under the pointer: its tooltip is refreshed as the timer runs
function tipLines(it) {
  if (it.type === 'more') return [{ text: it.name, color: '#ffd36b' }, ...it.lines.map(text => ({ text, cls: 'fine' }))];
  return [{ text: it.name, color: TYPE_COL[it.type] }, { text: TYPE_LABEL[it.type], color: '#ccc' }, ...it.lines.filter(Boolean).map((text, i) => ({ text, cls: i ? 'fine' : 'desc' })),
    it.dr && { text: it.dr, cls: 'gold' }, { rule: true }, { row: ['Time left', isFinite(it.left) ? fmt(it.left) + (it.left >= 90 ? '' : 's') : 'until ' + (it.until || 'cancelled')] }].filter(Boolean);
}
const iconOf = it => it.count ? `<span class="cnt">${it.count}</span>` : it.icon || UI.glyph(it.glyph[0], it.glyph[1], it.glyph[2]);
export function sync(box, w, e, { max = +box?.dataset.max || 12 } = {}) {
  if (!box) return 0;
  const items = e ? fit(list(w, e), max) : [];
  const have = box._a || (box._a = new Map());
  const keep = new Set();
  let prev = null;
  for (const it of items) {
    keep.add(it.id);
    let el = have.get(it.id);
    if (!el) {
      el = document.createElement('i'); el.className = 'aura'; el.innerHTML = `<span class="ai"></span><span class="sw"></span><b></b><em></em>`;
      el.onmouseenter = ev => { hover = { el, box }; UI.showTip(ev, tipLines(el._it), { icon: iconOf(el._it), foot: 'effects' }); };
      el.onmousemove = ev => UI.moveTip(ev);
      el.onmouseleave = () => { if (hover?.el === el) hover = null; UI.hideTip(); };
      have.set(it.id, el);
    }
    const ik = it.count || (it.icon ? 'i' + it.name : it.glyph.join());
    if (el._ik !== ik) { el._ik = ik; el.firstChild.innerHTML = iconOf(it); }
    const cls = 'aura ' + it.type + (isFinite(it.left) && it.left < 3 ? ' ending' : '');
    if (el.className !== cls) el.className = cls;
    el.children[1].style.setProperty('--p', isFinite(it.total) && it.total > 0 ? (1 - Math.max(0, Math.min(1, it.left / it.total))).toFixed(3) : '0');
    const ft = fmt(it.left); if (el.children[2].textContent !== ft) el.children[2].textContent = ft;
    if (el.children[3].textContent !== it.badge) el.children[3].textContent = it.badge;
    el._it = it;
    const want = prev ? prev.nextSibling : box.firstChild;
    if (want !== el) box.insertBefore(el, want);
    prev = el;
  }
  for (const [id, el] of have) if (!keep.has(id)) { if (hover?.el === el) { hover = null; UI.hideTip(); } el.remove(); have.delete(id); }
  if (hover && hover.box === box && hover.el._it) UI.refreshTip(tipLines(hover.el._it), { icon: iconOf(hover.el._it), foot: 'effects' });
  return items.length;
}
