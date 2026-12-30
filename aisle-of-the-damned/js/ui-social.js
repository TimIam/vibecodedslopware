// Aisle of the Damned: the social window (#panel-party, key U), the cards that ask whether to join a group or a
// syndicate, and the menu on a player's name. The state and every action are js/social.js; this file draws and clicks.
//
//   Social.init({ G, Net, S, openPanel, confirm, zoneName })    once, from main.js
//   Social.render(force)      from renderPanels while the window is open (only touches the DOM when something changed)
//   Social.tick()             from the HUD tick: invite cards
//   Social.menu(player, at)   the menu on a player; at: { clientX, clientY }
import * as Prefs from './ui-prefs.js';
import * as Cards from './ui-cards.js';
import * as Chat from './ui-chat.js';
import { classCrest, glyph } from './ui-icons.js';
import { GROUP, RANKS } from './social.js';
import { WORDS, stateOf } from './group.js';
import * as Plan from './ui-plan.js';      // what the group does next
import { NERVE } from './group-plan.js';
import { menuWords } from './ui-commission.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABS = [['group', 'Group'], ['plan', 'Group plan'], ['online', 'Players'], ['friends', 'Friends'], ['syndicate', 'Syndicate']];
let ctx = null, box = null, tab = 'group', html = '', menuEl = null, invEl = null, busy = false;
const held = new Set();                 // invites that wait as a card because they came in a fight
const S = () => ctx.S, G = () => ctx.G;
const cls = id => G().classes[id]?.name || id || '';
const crest = c => `<td class="ic"><div class="itag sm has">${classCrest(c)}</div></td>`;
const where = p => (p.zone && !['shop', 'visit', 'loft', 'yard', 'dungeon', 'duel'].includes(p.zone) ? ctx.zoneName(p.zone) : p.zone === 'yard' ? 'In their yard' : p.zone ? 'Indoors' : '');
// a name you can click, with the player behind it
const who = (p, extra = '') => `<button type="button" class="pname" data-who="${esc(p.id)}">${esc(p.name)}</button>${extra}`;
const mineRow = p => `<b class="pname me">${esc(p.name)}</b>`;
const tiny = (what, id, label, more = '') => `<button type="button" data-do="${what}"${id == null ? '' : ` data-id="${esc(id)}"`}${more}>${label}</button>`;

export function init(c) {
  ctx = c; box = document.querySelector('#partyboard');
  if (!box) return;
  box.addEventListener('click', onClick);
  // the words follow the knob; the page is drawn anew when it is let go, and the keyboard goes back to the game unless it moved the knob
  let byKey = false; box.addEventListener('keydown', () => { byKey = true; }); box.addEventListener('pointerdown', () => { byKey = false; });
  box.addEventListener('input', ev => { if (ev.target.dataset.nerve) box.querySelector('.nervetext').innerHTML = nerveWords(+ev.target.value); });
  box.addEventListener('change', ev => { if (!ev.target.dataset.nerve) return; if (!byKey) ev.target.blur(); Prefs.set('partyNerve', +ev.target.value); render(true); });
  box.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); ev.target.closest('.sform')?.querySelector('button:not(:disabled)')?.click(); } });
  menuEl = document.createElement('div'); menuEl.id = 'pmenu'; menuEl.hidden = true; menuEl.setAttribute('role', 'menu');
  invEl = document.createElement('div'); invEl.id = 'invites'; invEl.setAttribute('role', 'status'); invEl.setAttribute('aria-live', 'polite');
  document.body.append(menuEl); document.querySelector('#hud').append(invEl);
  menuEl.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const f = menuEl._do[+b.dataset.i]; close(); f(); });
  menuEl.addEventListener('keydown', ev => {
    const l = [...menuEl.querySelectorAll('button')], i = l.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    ev.stopPropagation();
    if (d) { ev.preventDefault(); l[(i + d + l.length) % l.length].focus(); }
  });
  // Esc closes the menu and nothing behind it, whoever has the keyboard
  addEventListener('keydown', ev => { if (ev.key === 'Escape' && !menuEl.hidden) { ev.stopImmediatePropagation(); ev.preventDefault(); close(); } }, true);
  addEventListener('mousedown', ev => { if (!menuEl.hidden && !menuEl.contains(ev.target)) close(); }, true);
  invEl.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.wait) { G().trade.cancel(); return draw(); } const i = invites().find(x => key(x) === b.dataset.key); if (i) answer(i, b.dataset.yes === '1'); });
  Cards.onFight(() => { for (const i of invites()) hold(i); });
}
export function show(t) { if (t) tab = t; ctx.openPanel('party'); }

// ---------------------------------------------------------------- the window
const sform = (name, ph, what, label, more = '') => `<div class="sform"><input data-k="${name}" placeholder="${ph}" aria-label="${ph}" autocomplete="off" spellcheck="false" ${more}><button type="button" data-do="${what}">${label}</button></div>`;
const KIND = { hired: 'computer companion', agent: 'agent', player: '' };
function mateRow(m) {
  const may = G().crew.may(m), st = stateOf(m, ctx.zoneName).text;
  return `<tr class="${m.online ? '' : 'off'}">${crest(m.cls)}<td>${m.kind === 'hired' ? esc(m.name) : who(m)}${m.leader ? '<span class="crown">leader</span>' : ''}<small>${[KIND[m.kind], st].filter(Boolean).map(esc).join(' · ')}</small></td><td>${esc(cls(m.cls))} L${m.level}</td><td>${may.lead ? tiny('lead', m.id, WORDS.lead) : ''}${may.remove ? `<button type="button" data-rm="${esc(m.id)}">${WORDS.remove}</button>` : ''}</td></tr>`;
}
function groupPage() {
  const s = S(), g = G(), crew = g.crew, lead = s.leads(), all = crew.list(), real = all.filter(m => m.kind === 'player');
  const me = g.party.find(p => p.me) || {}, free = g.party.length < GROUP;
  const rows = [`<tr>${crest(me.cls)}<td>${mineRow(me)}${s.group && s.group.leader_id === s.me() ? '<span class="crown">leader</span>' : ''}</td><td>${esc(cls(me.cls))} L${me.level}</td><td>you</td></tr>`, ...all.map(mateRow)];
  const spare = ctx.Net.companions().filter(o => !g.party.some(p => p.id === o.id));
  return `<div class="grow"><h4>Your group (${g.party.length}/${GROUP})</h4>${crew.on ? tiny('leave', null, WORDS.leave) : ''}</div><table class="list">${rows.join('')}</table>
    ${s.live || g.agents?.on ? (lead ? sform('invite', "Player's name", 'invite', WORDS.invite, 'maxlength="16"') : '<p class="snote">Only the leader can invite.</p>') : '<p class="snote">You are playing offline: only computer companions can join you here.</p>'}
    ${real.length ? `<p class="snote">Talk with /p. Out in the fields each of you fights your own monsters. A dungeon you share: when one of you goes in, the others get a card to join, and you all fight the same monsters and bosses.</p>` : ''}
    <h4>Computer companions</h4><table class="list">${spare.map(o => `<tr>${crest(o.cls)}<td>${esc(o.name)}</td><td>${esc(cls(o.cls))} L${g.growth.levelOf(o.id, g.char.level)}</td><td><button type="button" data-inv="${esc(o.id)}"${free ? '' : ' disabled'}>Invite</button></td></tr>`).join('') || '<tr><td>All of them are with you.</td></tr>'}</table>
    <p class="snote">Companions fight beside you in the fields and in dungeons. A dungeon wants a tank, a healer and damage: nobody clears one alone at its level.</p>`;
}
// how bold whoever leads is (js/group-plan.js NERVE)
const nerveWords = n => `<b>${NERVE[n].name}</b> ${NERVE[n].text}`;
const nerveBar = () => { const n = Prefs.get('partyNerve'); return `<h4>How bold they lead</h4><label class="nerve"><span>Careful</span><input type="range" data-nerve="1" min="0" max="${NERVE.length - 1}" step="1" value="${n}" aria-label="How bold they lead" aria-valuetext="${NERVE[n].name}"><span>Reckless</span></label><p class="snote nervetext">${nerveWords(n)}</p>`; };
// "what are we doing?": the same choices as on the card (js/ui-plan.js)
function planPage() {
  const P = G().plan;
  if (!P.can()) return '<h4>What we are doing</h4><p class="snote">Nobody to plan with yet. Invite a computer companion or an agent in the Group tab, and choose here what you do together.</p>';
  return `<div class="planrow"><h4>What we are doing: ${esc(P.text())}</h4>${P.mine() ? `<p class="snote">Choose what the group does next. One of them leads the way.</p><div class="planopts">${Plan.buttons(P.options())}</div>${nerveBar()}` : '<p class="snote">The group leader makes the plan.</p>'}</div>`;
}
const line = (p, act) => `<tr class="${p.online ? '' : 'off'}">${crest(p.cls || p.class)}<td>${who(p)}</td><td>${esc(cls(p.cls || p.class))} L${p.level}<small>${p.online ? esc(where(p)) || 'online' : 'offline'}</small></td><td>${act}</td></tr>`;
const agentLine = p => `<tr>${crest(p.cls)}<td>${who(p)}<small>agent</small></td><td>${esc(cls(p.cls))} L${p.level}<small>${esc(where(p)) || 'online'}</small></td><td>${tiny('whisper', p.id, 'Whisper')}${G().party.some(q => q.id === p.id) ? '' : tiny('ask', p.id, 'Invite')}</td></tr>`;
const quick = p => `${tiny('whisper', p.id, 'Whisper')}${S().inGroup(p.id) || !S().leads() ? '' : tiny('ask', p.id, 'Invite')}`;
function onlinePage() {
  const s = S(), l = ctx.Net.players().filter(p => !s.ignores(p.id)).sort((a, b) => a.name.localeCompare(b.name)), all = l.filter(p => !p.agent), g = G();
  // agents: the ones about your level first, for a group
  const ag = l.filter(p => p.agent).sort((a, b) => Math.abs(a.level - g.char.level) - Math.abs(b.level - g.char.level) || a.level - b.level);
  const agents = ag.length ? `<h4>Agents (${ag.length})</h4><p class="snote">Computer players, run by the game. They hunt, chat and join a group like anybody else. The ones about your level come first.</p><table class="list">${ag.map(agentLine).join('')}</table>` : '';
  if (!s.live && agents) return agents;
  if (!s.live) return '<p class="snote">You are playing offline. Join the live server to see who is about.</p>';
  return `<h4>On ${esc(G().server?.name || 'this server')} now (${all.length + 1})</h4><table class="list">${all.map(p => line({ ...p, online: true }, quick(p))).join('') || '<tr><td>Nobody else right now. Your computer companions are in the Group tab.</td></tr>'}</table>${agents}`;
}
function friendsPage() {
  const s = S(), d = s.data;
  if (!s.live) return '<p class="snote">Friends are kept on the live server.</p>';
  const f = d.friends.map(p => ({ ...p, online: s.online(p) })).sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
  return `<h4>Friends (${f.filter(p => p.online).length} of ${f.length} online)</h4><table class="list">${f.map(p => line(p, p.online ? quick(p) : tiny('drop', p.name, 'Remove'))).join('') || '<tr><td>Nobody yet. Add a name below, or click any player.</td></tr>'}</table>
    ${sform('friend', "Player's name", 'friend', 'Add friend', 'maxlength="16"')}
    ${d.ignored.length ? `<h4>Ignored</h4><table class="list">${d.ignored.map(p => `<tr><td>${esc(p.name)}</td><td>${tiny('drop', p.name, 'Stop ignoring')}</td></tr>`).join('')}</table>` : ''}`;
}
function syndicatePage() {
  const s = S(), y = s.syndicate, rank = s.rank(), d = s.data;
  if (!s.live) return '<p class="snote">Syndicates are kept on the live server.</p>';
  const offers = d.offers.map(o => `<div class="soffer"><span><b>${esc(o.from)}</b> asks you to join <b>${esc(o.name)}</b> &lt;${esc(o.tag)}&gt;, ${o.size} member${o.size === 1 ? '' : 's'}.</span>${tiny('offer', o.syndicate_id, 'Join', ' data-yes="1"')}${tiny('offer', o.syndicate_id, 'Decline')}</div>`).join('');
  if (!y) return `${offers}<h4>Found a syndicate</h4><p class="snote">A company of players with its own chat, ranks and a shared treasury. Its tag shows next to your name. Up to 50 members.</p>
    <div class="sform found"><input data-k="sname" placeholder="Name, such as Salted Earth" aria-label="Syndicate name" maxlength="24" autocomplete="off" spellcheck="false"><input data-k="stag" class="tag" placeholder="TAG" aria-label="Tag, 2 to 5 letters" maxlength="5" autocomplete="off" spellcheck="false"><button type="button" data-do="found"${G().char.gold >= d.cost ? '' : ' disabled'}>Found it for ${d.cost}g</button></div>
    ${G().char.gold >= d.cost ? '' : `<p class="snote">You have ${G().char.gold}g. It costs ${d.cost}g.</p>`}`;
  const mem = y.members.map(m => ({ ...m, online: m.id === s.me() || s.online(m) }));
  const acts = m => {
    if (m.id === s.me()) return 'you';
    const o = [];
    if (rank === 2) o.push(tiny('rank', m.id, m.rank ? 'Demote' : 'Promote', ` data-rank="${m.rank ? 0 : 1}"`), tiny('chair', m.id, 'Make Chair'));
    if (rank > m.rank && rank > 0) o.push(tiny('fire', m.id, 'Remove'));
    return o.join('');
  };
  return `<div class="syhead"><b>${esc(y.name)}</b><span>&lt;${esc(y.tag)}&gt;</span></div>
    <p class="notice">${y.notice ? esc(y.notice) : '<i>No notice.</i>'}</p>
    ${rank > 0 ? sform('notice', 'Write a notice for the members', 'notice', 'Post', 'maxlength="200"') : ''}
    <h4>Members (${mem.filter(m => m.online).length} of ${mem.length} online)</h4>
    <table class="list smem">${mem.map(m => `<tr class="${m.online ? '' : 'off'}">${crest(m.class)}<td>${m.id === s.me() ? mineRow(m) : who(m)}<small>${RANKS[m.rank]}</small></td><td>L${m.level}<small>${m.online ? esc(where(m)) || 'online' : 'offline'}</small></td><td>${acts(m)}</td></tr>`).join('')}</table>
    ${rank > 0 ? sform('recruit', "Player's name", 'recruit', 'Invite', 'maxlength="16"') : ''}
    <h4>Treasury: ${y.treasury}g</h4>
    <div class="sform"><input data-k="amount" inputmode="numeric" placeholder="Gold" aria-label="Gold" maxlength="9" autocomplete="off"><button type="button" data-do="pay">Pay in</button>${rank === 2 ? '<button type="button" data-do="take">Take out</button>' : ''}</div>
    ${y.ledger.length ? `<ul class="sledger">${y.ledger.map(l => `<li><span>${esc(l.who)}</span><b class="${l.amount > 0 ? 'in' : 'out'}">${l.amount > 0 ? '+' : ''}${l.amount}g</b></li>`).join('')}</ul>` : ''}
    <p class="snote">Anyone can pay in. Only the Chair takes gold out. Talk with /sy.</p>${tiny('quit', null, mem.length === 1 ? 'Close the syndicate' : 'Leave the syndicate')}`;
}
const PAGE = { group: groupPage, plan: planPage, online: onlinePage, friends: friendsPage, syndicate: syndicatePage };
export function render(force) {
  if (!box) return;
  const s = S(), n = { group: s.data.invites.length, syndicate: s.data.offers.length };
  const h = `<div class="stabs" role="tablist">${TABS.map(([id, l]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${tab === id}" class="${tab === id ? 'on' : ''}">${l}${n[id] ? ` (${n[id]})` : ''}</button>`).join('')}</div><div class="spage" role="tabpanel">${PAGE[tab]()}</div>`;
  if (h === html && !force) return;
  if (h === html && box.childElementCount) return;
  html = h;
  // what is being typed survives the redraw, and so does the keyboard's place
  const kept = new Map([...box.querySelectorAll('input[data-k]')].map(i => [i.dataset.k, i])), a = document.activeElement, at = box.contains(a) ? a : null;
  const path = at && (at.dataset.k ? `[data-k="${at.dataset.k}"]` : at.dataset.nerve ? '[data-nerve]' : at.dataset.tab ? `[data-tab="${at.dataset.tab}"]` : null), sel = at?.dataset.k ? [at.selectionStart, at.selectionEnd] : null;
  box.innerHTML = h;
  for (const i of box.querySelectorAll('input[data-k]')) if (kept.has(i.dataset.k)) i.value = kept.get(i.dataset.k).value;
  if (path) { const e = box.querySelector(path); e?.focus({ preventScroll: true }); if (sel) try { e?.setSelectionRange(...sel); } catch { } }
}
const field = k => box.querySelector(`[data-k="${k}"]`);
const val = k => (field(k)?.value || '').trim();
const wipe = k => { const f = field(k); if (f) f.value = ''; };
function person(id) {
  const s = S();
  return [...ctx.Net.players(), ...s.members(), ...(s.syndicate?.members || []), ...s.data.friends, ...(G().others || []).filter(o => o.real)].find(p => p.id === id) || null;
}
function onClick(ev) {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  const g = G(), s = S();
  if (b.dataset.tab) { tab = b.dataset.tab; render(); return; }
  if (b.dataset.inv) { g.invite(ctx.Net.companions().find(o => o.id === b.dataset.inv)); render(true); return; }
  if (b.dataset.plan) { Plan.picked(g, b); render(true); return; }
  if (b.dataset.rm) { g.crew.remove(b.dataset.rm); render(true); return; }
  if (b.dataset.who) { const p = person(b.dataset.who); if (p) menu(p, ev); return; }
  const p = b.dataset.id && person(b.dataset.id), what = b.dataset.do;
  const once = async f => { if (busy) return; busy = true; box.classList.add('busy'); try { return await f(); } finally { busy = false; box.classList.remove('busy'); render(true); } };
  // by the name in a field: found on the server list, or the player is told so
  const named = (k, f) => { const n = val(k), q = s.find(n); if (!n) field(k).focus(); else if (!q) g.say(`Nobody called ${n} is online.`, 'warn'); else once(async () => { if (await f(q)) wipe(k); }); };
  switch (what) {
    case 'invite': return named('invite', s.invite);
    case 'recruit': return named('recruit', s.recruit);
    case 'ask': return p && once(() => s.invite(p));
    case 'whisper': return p && Chat.whisper(p.name);
    case 'lead': return once(() => g.crew.lead(b.dataset.id));
    case 'leave': return g.crew.leave();
    case 'friend': return val('friend') ? once(async () => { if (await s.contact(val('friend'), 'friend')) wipe('friend'); }) : field('friend').focus();
    case 'drop': return once(() => s.contact(b.dataset.id, null));
    case 'offer': { const o = s.data.offers.find(o => String(o.syndicate_id) === b.dataset.id); return o && once(() => s.answer(o, !!b.dataset.yes)); }
    case 'found': return once(async () => { await s.found(val('sname'), val('stag')); });
    case 'notice': return once(async () => { if (await s.notice(val('notice'))) wipe('notice'); });
    case 'rank': return p && once(() => s.setRank(p, +b.dataset.rank));
    case 'chair': return p && ctx.confirm(`Make ${p.name} the Chair?`, `${p.name} will run ${s.syndicate.name} and be the only one who can take gold out of the treasury. You become a Partner.`, () => once(() => s.setRank(p, 2)), 'Hand it over');
    case 'fire': return p && ctx.confirm(`Remove ${p.name}?`, `${p.name} leaves ${s.syndicate.name}. Gold they paid in stays in the treasury.`, () => once(() => s.quit(p)), 'Remove');
    case 'pay': case 'take': {
      const n = Math.floor(+val('amount').replace(/[ ,g]/gi, '')); if (!(n > 0)) return field('amount').focus();
      return once(async () => { if (await s.bank(what === 'pay' ? n : -n)) wipe('amount'); });
    }
    case 'quit': {
      const y = s.syndicate, last = y.members.length === 1;
      return ctx.confirm(last ? `Close ${y.name}?` : `Leave ${y.name}?`, last ? `You are the last member, so it ends here.${y.treasury ? ` The ${y.treasury}g in the treasury comes to you.` : ''} The founding fee is not paid back.`
        : `${s.rank() === 2 ? 'The next in rank becomes Chair and holds the treasury. ' : ''}Gold you paid in stays with the syndicate.`, () => once(() => s.quit()), last ? 'Close it' : 'Leave');
    }
  }
}

// ---------------------------------------------------------------- the menu on a player
export function menu(p, at) {
  if (!menuEl || !p) return;
  const s = S(), items = [], add = (l, f, note = '') => items.push([l, f, note]);
  const run = f => () => { Promise.resolve(f()).then(() => render(true)); };
  const c = p.cls || p.class, friend = s.isFriend(p.id), ignored = s.ignores(p.id), mate = G().crew.get(p.id), may = mate && G().crew.may(mate);
  if (mate) add(WORDS.target, () => G().crew.select(p.id));
  if (p.agent) {
    const g = G();
    if (!ignored) { add(WORDS.whisper, () => Chat.whisper(p.name)); add('Trade', () => g.trade.request(p), g.trade.tooFar(p)); for (const o of g.commissions.from(p.id)) add(menuWords(o, g.commissions), () => ctx.openOrder(o.key), `${o.pay}g`); }
    if (!mate && !ignored && g.party.length < GROUP) add('Invite to group', run(() => s.invite(p)));
    if (g.agents.canAttack(p.id)) add('Attack', () => g.agents.attack(p.id));
    add(ignored ? 'Stop ignoring' : 'Ignore', run(() => s.contact(p.name, ignored ? null : 'ignore')));
  } else if (s.live && !p.hired) {
    if (!ignored && (!mate || may.whisper)) add(WORDS.whisper, () => Chat.whisper(p.name));
    if (!ignored) add('Trade', () => G().trade.request(p), G().trade.tooFar(p));
    if (!mate && !ignored && s.leads() && s.members().length < GROUP - 1) add('Invite to group', run(() => s.invite(p)));
    if (!ignored && s.rank() > 0 && !s.syndicate.members.some(m => m.id === p.id)) add(`Invite to ${s.syndicate.name}`, run(() => s.recruit(p)));
    add(friend ? 'Remove friend' : 'Add friend', run(() => s.contact(p.name, friend ? null : 'friend')));
    add(ignored ? 'Stop ignoring' : 'Ignore', run(() => s.contact(p.name, ignored ? null : 'ignore')));
  }
  if (ctx.follow?.near(p.id)) add(ctx.follow.id === p.id ? WORDS.unfollow : WORDS.follow, () => ctx.follow.toggle(p));
  if (may?.lead) add(WORDS.lead, run(() => G().crew.lead(p.id)));
  if (may?.remove) add(WORDS.remove, run(() => G().crew.remove(p.id)));
  add('Open the social window', () => show());
  menuEl._do = items.map(i => i[1]);
  menuEl.innerHTML = `<div class="pm-head"><i>${classCrest(c)}</i><span><b>${esc(p.name)}</b><small>${esc(cls(c))}${p.level ? ` · level ${p.level}` : ''}${p.agent ? ' · agent' : p.hired ? ' · companion' : ''}</small></span></div>` + items.map(([l, , note], i) => `<button type="button" role="menuitem" data-i="${i}">${esc(l)}${note ? `<small>${esc(note)}</small>` : ''}</button>`).join('');
  menuEl.hidden = false;
  waiting(p.agent && !G().trade.tooFar(p) ? p.id : null);
  const ui = Prefs.ui.scale || 1, r = menuEl.getBoundingClientRect();
  menuEl.style.left = Math.max(6, Math.min(at.clientX + 4, innerWidth - r.width - 6)) / ui + 'px';
  menuEl.style.top = Math.max(6, Math.min(at.clientY + 4, innerHeight - r.height - 6)) / ui + 'px';
  menuEl._from = at.detail ? null : document.activeElement; if (!at.detail) menuEl.querySelector('button').focus({ preventScroll: true });      // opened from the keyboard
}
const close = () => { const held = menuEl.contains(document.activeElement); if (held) document.activeElement.blur(); menuEl.hidden = true; waiting(null); if (held && menuEl._from?.isConnected) menuEl._from.focus({ preventScroll: true }); };      // the keyboard goes back to where it came from
// an agent next to you waits while you read its menu
let waits = null;
function waiting(id) { if (waits && waits !== id && G()?.trade?.on?.who.id !== waits) G().agents?.hold(waits, false); waits = id; if (id) G().agents.hold(id, true); }
export const menuOpen = () => !!menuEl && !menuEl.hidden;

// ---------------------------------------------------------------- "Bob invites you"
// The dungeons your group has open are cards of the same kind (js/dungeon-share.js), and so is somebody who wants to trade (js/trade.js).
const runs = () => (G()?.mode === 'field' || G()?.mode === 'town' ? G().share?.offers() || [] : []);
const trades = () => (G()?.trade?.asks || []).map(a => ({ trade: a, id: a.id, left: a.left, class: a.who.cls }));
const invites = () => [...trades(), ...(S().live ? [...S().data.invites, ...S().data.offers] : []), ...runs()];
const answer = (i, yes) => i.trade ? G().trade.answer(i.trade, yes) : i.run ? (yes ? G().share.join(i.run) : G().share.dismiss(i.run), draw()) : S().answer(i, yes);
const key = i => i.trade ? 'trade|' + i.id : i.run ? 'run|' + i.run : 'invite|' + (i.group_id ? 'g' + i.group_id : 's' + i.syndicate_id);
const text = i => i.trade ? `<b>${esc(i.trade.who.name)}</b> wants to trade<small>${esc(cls(i.trade.who.cls))}, level ${i.trade.who.level}${i.trade.who.agent ? ' &middot; agent' : ''}</small>` : i.run ? `<b>${esc(i.name)}</b> opened <b>${esc(G().share.where(i))}</b><small>${i.n} of ${GROUP} inside. You fight the same monsters.${i.fin ? ' Its last boss is down.' : ''}</small>` : (i.group_id ? `<b>${esc(i.from)}</b> invites you to ${i.size > 1 ? `a group of ${i.size}` : 'a group'}<small>${esc(cls(i.class))}, level ${i.level}</small>`
  : `<b>${esc(i.from)}</b> invites you to join <b>${esc(i.name)}</b><small>&lt;${esc(i.tag)}&gt;, a syndicate of ${i.size}</small>`);
const known = new Set();
// while fighting it is a card in the column like every other popup (js/ui-cards.js); a click on that brings it up
function hold(i) {
  const k = key(i); if (held.has(k)) return;
  held.add(k);
  if (i.run) return Cards.push({ key: k, kind: 'invite', title: 'Dungeon open', text: `${i.name}: ${G().share.where(i)}`, icon: glyph('person', 'navy'), weight: 'story', hint: 'Join them', open: () => { held.delete(k); draw(); }, drop: () => answer(i, false) });
  if (i.trade) return Cards.push({ key: k, kind: 'invite', title: 'Trade request', text: i.trade.who.name, icon: glyph('person', 'navy'), weight: 'story', hint: 'Answer it', open: () => { held.delete(k); draw(); }, drop: () => answer(i, false) });
  Cards.push({ key: k, kind: 'invite', title: i.group_id ? 'Group invite' : 'Syndicate invite', text: i.from, sub: i.name || '', icon: glyph('person', 'navy'), weight: 'story', hint: 'Answer it', open: () => { held.delete(k); draw(); }, drop: () => S().answer(i, false) });
}
export function tick() {
  if (!invEl || !G()?.char) return;
  const l = invites(), keys = new Set(l.map(key));
  for (const k of known) if (!keys.has(k)) { known.delete(k); if (held.delete(k)) Cards.remove(k); }
  for (const i of l) if (!known.has(key(i))) { known.add(key(i)); if (!i.run) G().say(i.trade ? `${i.trade.who.name} wants to trade with you. /accept or /decline.` : i.group_id ? `${i.from} invites you to a group. /accept or /decline.` : `${i.from} invites you to join ${i.name}. /accept or /decline.`, 'sys'); if (Cards.holding()) hold(i); }
  draw();
}
const span = i => (i.trade ? 60 : i.group_id ? 120 : 600);
let invHtml = '';
function draw() {
  const l = invites().filter(i => !held.has(key(i))).slice(0, 3);
  const w = G().trade?.on, wait = w?.status === 'asked' && w.kind === 'player' ? `<div class="inv"><i>${classCrest(w.who.cls || 'greeter')}</i><p>You asked <b>${esc(w.who.name)}</b> to trade<small>Waiting for an answer</small></p><span></span><button type="button" data-wait="1">Cancel</button><s style="animation-duration:60s"></s></div>` : '';
  const h = wait + l.map(i => `<div class="inv"><i>${classCrest(i.class || 'greeter')}</i><p>${text(i)}</p><button type="button" class="primary" data-key="${key(i)}" data-yes="1">${i.run ? 'Join' : 'Accept'}</button><button type="button" data-key="${key(i)}">${i.run ? 'Not now' : 'Decline'}</button>${i.run ? '' : `<s style="animation-duration:${span(i)}s;animation-delay:-${Math.max(0, span(i) - i.left)}s"></s>`}</div>`).join('');
  if (h !== invHtml) { invHtml = h; invEl.innerHTML = h; }
}
