// Aisle of the Damned: the jobs of a dungeon on the screen. The card with who asks for what when you come in, their
// lines in the objectives panel and the quest log, and the word when every one is done (rules: js/dungeon-quests.js).
//   init({ G })   tick() every HUD tick   tracker() -> html   log() -> html   show() the card again   close()
import { glyph } from './ui-icons.js';
import * as Cards from './ui-cards.js';
import * as Toasts from './ui-toasts.js';
import { SWEPT } from './dungeon-quests-run.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = { free: ['lock', 'forest'], gather: ['magnifier', 'sand'], light: ['flame', 'rust'], hunt: ['skull', 'rust'], carry: ['box', 'sand'], wreck: ['anvil', 'slate'], switch: ['gear', 'navy'], return: ['scroll', 'amber'], wave: ['bell', 'violet'], hidden: ['door', 'dark'] };
const SHOWN = 16000;
let G, card, timer = 0, run = null, swept = false, noteT = 0, from = null;

export function init(o) {
  G = o.G;
  card = document.createElement('section'); card.id = 'dunjobs'; card.className = 'hidden'; card.setAttribute('aria-label', 'Jobs in this dungeon');
  (document.querySelector('#hud') || document.body).appendChild(card);
  card.addEventListener('click', ev => { if (ev.target.closest('.dj-x')) close(); });
  Cards.onFight(() => { if (!card.classList.contains('hidden')) { const again = card.dataset.kind === 'jobs'; close(true); if (again) Cards.push({ key: 'dunjobs', kind: 'quest', title: 'Jobs in this dungeon', text: G.inst?.name || '', icon: glyph('scroll', 'amber'), weight: 'keep', hint: 'Read the jobs', open: show }); } });
}
const icon = k => { const [n, p] = ICON[k] || ['scroll', 'amber']; try { return glyph(n, p); } catch { return glyph('scroll', 'amber'); } };
function put(html, kind, ms) { clearTimeout(timer); card.dataset.kind = kind; card.innerHTML = html; card.classList.remove('hidden', 'out'); timer = setTimeout(close, ms); }
export function show(ms = SHOWN) {
  const rows = G.dq?.rows() || []; if (!rows.length) return false; Cards.remove('dunjobs');
  put(`<button type="button" class="dj-x" aria-label="Close">&#10005;</button><small>${esc(G.inst.name)}</small><h3>${rows.length === 3 ? 'Three' : 'Two'} jobs while you are down there</h3>
    <ol>${rows.map(q => `<li class="${q.done ? 'done' : ''}"><i>${icon(q.kind)}</i><div><b>${esc(q.name)}</b><em>${esc(q.giver)}</em><p>${esc(q.done ? q.end : q.story)}</p><span>${esc(q.done ? 'Done' : q.text)}</span></div></li>`).join('')}</ol>`, 'jobs', typeof ms === 'number' ? ms : SHOWN);
  return true;
}
export function close(now = false) { if (!card || card.classList.contains('hidden')) return; clearTimeout(timer); if (now === true) { card.classList.add('hidden'); return; } card.classList.add('out'); timer = setTimeout(() => { card.classList.add('hidden'); card.classList.remove('out'); }, 300); }

export function tick() {
  if (!G?.dq || !card) return;
  const r = G.mode === 'dungeon' ? G.dq.run() : null;
  if (r !== run) { run = r; swept = false; noteT = 0; close(true); Cards.remove('dunjobs'); if (r && Cards.enabled()) show(); }
  if (!r) return;
  if (card.dataset.kind === 'jobs' && !card.classList.contains('hidden') && !card.classList.contains('out')) {      // read, and on the way: out of the way of what comes next
    const at = [G.hero.x, G.hero.z, G.dq.quests().reduce((n, q) => n + (q.state.have || 0) + (q.state.done ? 9 : 0), 0)]; from ||= at;
    if (Math.hypot(at[0] - from[0], at[1] - from[1]) > 14 || at[2] !== from[2]) close();
  } else from = null;
  if (r.note && r.note.t !== noteT) { noteT = r.note.t; put(`<button type="button" class="dj-x" aria-label="Close">&#10005;</button><small>${esc(r.note.title)}</small><p class="dj-note">${esc(r.note.text)}</p>`, 'note', 12000); }
  if (r.bonus && !swept) { swept = true; if (Cards.enabled() && !r.bonus.opened) Toasts.toast({ kind: 'questdone', title: SWEPT, text: 'All the jobs are done', sub: 'A chest has been left for you', icon: glyph('chalice', 'buff'), ttl: 7000 }); }
}
/** The dungeon's block in the objectives panel, above the quests from outside. */
export function tracker() {
  const rows = G?.mode === 'dungeon' && G.dq ? G.dq.rows() : []; if (!rows.length) return '';
  const left = rows.filter(q => !q.done).length, b = G.dq.bonus();
  return `<button type="button" class="dj-head" data-dunjobs="1" title="Read the jobs again"><span>${esc(G.inst.name)}</span><em>${left ? rows.length - left + '/' + rows.length : SWEPT}</em></button>${rows.map(q =>
    `<button type="button" class="quest-pin dj" data-dunpin="${esc(q.id)}" aria-pressed="${q.pinned}" title="${esc(q.name)}: point the arrow at this one"><span class="t">${esc(q.name)}</span><span class="s${q.done ? ' done' : ''}">${esc(q.text)}${q.count ? ` <b>${q.count}</b>` : ''}</span>${q.hint ? `<span class="dj-hint">${esc(q.hint)}</span>` : ''}</button>`).join('')}${b && !b.opened ? '<span class="s dj-last">Open the chest that was left for you</span>' : ''}`;
}
/** A click in the objectives panel; true when it was one of ours. */
export function click(ev) {
  if (ev.target.closest('[data-dunjobs]')) { show(); return true; }
  const p = ev.target.closest('[data-dunpin]'); return !!p && G.dq.pin(p.dataset.dunpin);
}
export function log() {
  const rows = G?.mode === 'dungeon' && G.dq ? G.dq.rows() : [];
  return rows.map(q => `<div class="qline story${q.done ? ' ready' : ''}"><b>${esc(q.name)}</b><small>${esc(G.inst.name)} · for ${esc(q.giver)} · this visit only</small><small style="display:block">${esc(q.done ? q.end : q.story)}</small><div class="obj ${q.done ? 'ok' : ''}">${esc(q.text)}${q.count ? ` <b>${q.count}</b>` : ''}</div></div>`).join('');
}
