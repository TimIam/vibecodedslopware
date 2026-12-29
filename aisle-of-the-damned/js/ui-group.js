// Aisle of the Damned: your group on the screen, under your own frame. A small header (how many, Invite, Leave group) and
// a frame for everybody in it: name, class, level, health, resource, the leader's crown, and what is wrong when something
// is (offline, dead, far away, in another zone), and their pet's health. A click selects them, or the pet; a right-click, or the button on the frame, opens the
// menu on a player (js/ui-social.js), which has what you may do with them. Who may do what is js/group.js.
//
//   Group.init({ G, crew, zoneName, portrait })   once, from main.js
//   Group.tick(world, hero)                       from the HUD tick
import * as UI from './ui.js';
import * as Auras from './ui-auras.js';
import * as Social from './ui-social.js';
import { GROUP } from './social.js';
import { WORDS, stateOf } from './group.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CROWN = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 2.5 4.4 6 8 .8 11.6 6 15 2.5 13.6 11.2H2.4Z"/></svg>', DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3" r="1.7"/><circle cx="8" cy="8" r="1.7"/><circle cx="8" cy="13" r="1.7"/></svg>';
let ctx = null, box = null, head = null, told = null;
const frames = new Map();       // key -> element: kept, so that aura rows, portraits and the keyboard's place survive every update

export function init(c) {
  ctx = c; box = document.querySelector('#party'); if (!box) return;
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Your group');
  head = document.createElement('div'); head.className = 'ghead'; head.hidden = true;
  head.innerHTML = `<b>Group</b><span class="gcount"></span><button type="button" class="ginvite">${WORDS.invite}</button><button type="button" class="gleave">${WORDS.leave}</button>`;
  head.querySelector('.ginvite').onclick = () => { Social.show('group'); document.querySelector('#partyboard [data-k="invite"]')?.focus({ preventScroll: true }); };
  head.querySelector('.gleave').onclick = () => ctx.crew.leave();
  box.append(head);
  box.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation(); });      // they press the button, and do not open the chat or jump
}

function make(key) {
  const f = document.createElement('div'); f.className = 'frame';
  f.innerHTML = `<button type="button" class="fsel"></button><i class="mini"></i><div class="fname"><span></span><span></span></div><button type="button" class="fmenu" aria-haspopup="menu" hidden>${DOTS}</button><div class="bar hp"><i></i><span></span></div><div class="bar res" hidden><i></i></div><button type="button" class="fpet" hidden><i></i><span></span></button><div class="auras sm"></div>`;
  const q = s => f.querySelector(s);
  Object.assign(f, { _sel: q('.fsel'), _mini: q('.mini'), _name: q('.fname').firstChild, _sub: q('.fname').lastChild, _menu: q('.fmenu'), _hp: q('.bar.hp i'), _say: q('.bar.hp span'), _res: q('.bar.res'), _pet: q('.fpet'), _au: q('.auras') });
  const menu = at => { const m = f._m.member; if (m) Social.menu({ ...m, agent: m.kind === 'agent', hired: m.kind === 'hired' }, at); };
  f.onclick = ev => { if (ev.target.closest('.fmenu')) return; const m = f._m; if (ev.target.closest('.fpet')) { if (m.pet?.alive) ctx.G.selectTarget(m.pet); return; } if (m.member) ctx.crew.select(m.member.id); else if (m.ent.alive) ctx.G.selectTarget(m.ent); };
  f._menu.onclick = ev => { const r = f._menu.getBoundingClientRect(); menu({ clientX: r.right, clientY: r.top, detail: ev.detail }); };
  // the menu key has no place of its own: beside the frame, and the menu takes the keyboard
  f.oncontextmenu = ev => { if (!f._m.member) return; ev.preventDefault(); const r = f.getBoundingClientRect(); menu(ev.button === 2 ? { clientX: ev.clientX, clientY: ev.clientY, detail: 1 } : { clientX: r.right, clientY: r.top, detail: 0 }); };
  frames.set(key, f);
  return f;
}
const set = (e, k, v) => { const c = e._was ||= {}; if (c[k] === v) return; c[k] = v; if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k === 'width') e.style.width = v; else if (k === 'hidden') e.hidden = v; else e.setAttribute(k, v); };
const part = (n, of) => (of > 0 ? Math.max(0, Math.min(100, 100 * n / of)) : 0).toFixed(0) + '%';

export function tick(w, hero) {
  if (!box || !ctx.G.char) return;
  const G = ctx.G, crew = ctx.crew, list = crew.list(), mine = new Set(list.map(m => m.ent).filter(Boolean)), rows = list.map(m => ({ key: 'm' + m.id, member: m, ent: m.ent, pet: petOf(w, m) }));
  // your pet, the boss who fights beside you, and what your groupmates brought into a dungeon: frames, but not members
  for (const e of w?.ents || []) if (e.alive && !mine.has(e) && (e.kind === 'ally' || (e.kind === 'pet' && e.ownerId === hero.id) || (e.grubb && e.team === hero.team))) rows.push({ key: 'e' + e.id, member: null, ent: e });
  set(head, 'hidden', !crew.on);
  if (crew.on) {
    set(head.querySelector('.gcount'), 'text', `${crew.size}/${GROUP}`); set(head.querySelector('.gcount'), 'aria-label', `${crew.size} of ${GROUP} places taken`);
    set(head.querySelector('.ginvite'), 'hidden', !crew.canInvite());
  }
  const own = document.querySelector('#me-auras'); if (!rows.length) delete own.dataset.max; else if (!own.dataset.max) own.dataset.max = 9;      // one row of a fixed height above the group, so that nothing below it moves
  let prev = head;
  for (const r of rows) {
    const f = frames.get(r.key) || make(r.key); f._m = r;
    if (prev.nextSibling !== f) box.insertBefore(f, prev.nextSibling); prev = f;
    draw(f, r, w, G, crew);
  }
  const keep = new Set(rows.map(r => r.key));
  for (const [k, f] of frames) if (!keep.has(k)) { f.remove(); frames.delete(k); }
  // how far down the frames reach, and the note under them: what stands below them goes by it (css/group.css)
  const note = document.querySelector('#combat-info'), top = box.parentElement.offsetTop, end = top + box.offsetTop + box.offsetHeight, below = Math.max(end + (crew.on ? 36 : 0), note.offsetHeight ? top + note.offsetTop + note.offsetHeight : 0), hud = box._hud ||= document.querySelector('#hud');
  if (end !== box._end) { box._end = end; hud.style.setProperty('--frames', end + 'px'); } if (below !== box._below) { box._below = below; hud.style.setProperty('--below', below + 'px'); }
  // sent away: more than a line in the chat
  const S = G.social, gone = S?.removed; if (gone && gone !== told) { told = gone; UI.Toasts.toast({ kind: 'info', title: 'Group', text: gone.text, icon: UI.glyph('person', 'navy') }); }
}
// What walks with a member. In a shared dungeon the pets of a player's companions come in under the player's name (js/dungeon-share.js).
const summons = m => ctx.G.classes[m.cls]?.abilities.some(a => a.summon && !a.summon.stationary);
const petOf = (w, m) => (m.ent?.alive && w && (!m.ent.real || summons(m)) ? w.ents.find(e => e.isPet && e.alive && !e.stationary && e.ownerId === m.ent.id) : null) || null;
function draw(f, { member: m, ent: e, pet }, w, G, crew) {
  const o = m || { name: e.name, hp: e.hp, max: e.maxHp, cls: e.classId, level: e.level }, cls = G.classes[o.cls]?.name || '';
  const st = m ? stateOf(m, ctx.zoneName) : { key: 'here', text: '' }, full = m || e.kind === 'ally', name = o.name + (!m && e.kind === 'pet' ? ' (pet)' : !m && e.grubb ? ' (fighting beside you)' : '');
  set(f._name, 'html', (o.leader ? `<i class="gcrown" title="Group leader">${CROWN}</i>` : '') + esc(name)); set(f._sub, 'text', full ? `${cls} L${o.level}` : '');
  const on = m ? (m.ent ? G.target === m.ent : false) || G.picked?.id === m.id : G.target === e, known = !['offline', 'away', 'waiting', 'dead'].includes(st.key);
  set(f._sel, 'aria-label', [`Target ${name}`, full && `${cls} level ${o.level}`, o.leader && 'group leader', m?.kind === 'agent' && 'agent', st.text, known && `health ${part(o.hp, o.max)}`].filter(Boolean).join(', ')); set(f._sel, 'aria-pressed', String(on));
  set(f._menu, 'hidden', !m); if (m) set(f._menu, 'aria-label', `What you can do with ${name}`);
  if (m && !f._room) f._room = !!pet || !!summons(m);      // the place of a pet's bar is kept while it is dead or away: a frame never changes its height
  const c = `frame st-${st.key}${m ? ' member k-' + m.kind : ''}${f._room ? ' petroom' : ''}${on ? ' on' : ''}${m?.kind === 'player' ? ' friend' : ''}${known && o.hp < o.max * 0.3 ? ' low' : ''}${['offline', 'away', 'waiting'].includes(st.key) ? ' away' : ''}`;
  if (f.className !== c) f.className = c;
  set(f._hp, 'width', st.key === 'dead' ? '0%' : part(o.hp, o.max)); set(f._say, 'text', st.text);
  const type = G.classes[o.cls]?.resource, res = m && known && type && m.resMax > 0; set(f._res, 'hidden', !res);
  if (res) { const k = 'bar res ' + type; if (f._res.className !== k) f._res.className = k; set(f._res.firstChild, 'width', part(m.res, m.resMax)); }
  set(f._pet, 'hidden', !pet);
  if (pet) { const at = part(pet.hp, pet.maxHp); set(f._pet.firstChild, 'width', at); set(f._pet.lastChild, 'text', pet.name); set(f._pet, 'aria-label', `Target ${pet.name}, the pet of ${name}, health ${at}`); set(f._pet, 'aria-pressed', String(G.target === pet)); f._pet.classList.toggle('low', pet.hp < pet.maxHp * 0.3); }
  if (f._ic !== (e?.id ?? o.cls)) { f._ic = e?.id ?? o.cls; const live = f._mini.querySelector('canvas'); f._mini.querySelector('span')?.remove(); const s = document.createElement('span'); s.innerHTML = UI.mobIcon(e || { kind: 'ally', classId: o.cls }); f._mini.insertBefore(s, live); }
  Auras.sync(f._au, w, e || null, { max: 7 });
  ctx.portrait(f._mini, e?.alive ? e : null);
}
