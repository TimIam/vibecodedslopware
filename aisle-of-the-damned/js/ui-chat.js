// Aisle of the Damned: the chat box. The combat/loot log and chat share one scrollback (G.log); this module
// draws it, adds the input line, and runs slash commands. Say, emotes, zone and trade chat go out on the server's Realtime
// channel (js/online.js sendChat / onChat): say and emotes carry NEAR metres, zone chat the zone, trade the whole server.
// Whispers, party and syndicate chat go through the server (js/social.js), which signs them and gives them to nobody else.
// The commands, their names and the emotes are in js/commands.js. A click on a name in the log opens the player's menu (js/ui-social.js).
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { splitName } from './social.js';
import { HELP, parse, closest, complete, emoteText, gestureOf, rollRange, howLong, unquote } from './commands.js';
const NEAR = 45, KEEP = 80;
const CHAN = { say: { label: 'Say', kind: 'say' }, party: { label: 'Party', kind: 'party' }, syndicate: { label: 'Syndicate', kind: 'syndicate' },
  zone: { label: 'Zone', kind: 'zone' }, trade: { label: 'Trade', kind: 'trade' }, whisper: { label: 'Whisper', kind: 'whisper' } };

let ctx = null, box = null, input = null, chanEl = null, logEl = null;
let chan = 'say', history = [], hIdx = -1, sig = '', bubble = null, cleared = new WeakSet(), wipes = 0;      // cleared: the lines /clear put away
let filterBeforeHelp = null;                     // the tab to go back to once the help is read
let away = null, answered = new Map(), born = Date.now(), tabbed = null;      // /afk or /dnd: { kind, text }; who has been told, and when; Tab's place in a list of commands
let to = null, lastFrom = null, talk = [];       // who a whisper goes to; who whispered last; what was said (a fight does not push it out of the Chat tab)
const heard = new Map();                         // player id -> what they just said nearby, for the bubble over their head
const S = () => ctx.S;

const G = () => ctx.G;
const me = () => G().char?.name || 'You';
const sys = msg => G().say(msg, 'sys');
const zoneKey = () => { const g = G(); return g.mode === 'field' ? g.zoneId : g.mode; };

function setChan(c, name = to) { chan = c; if (c === 'whisper') to = name; chanEl.textContent = c === 'whisper' ? 'To ' + to : CHAN[c].label; chanEl.className = 'chan ' + c; }
// Somebody can hear you beyond the ones you see: the live server, or the agents of an agent server
const talks = () => !!(S()?.live || G().agents?.on);
// Tab goes round the channels that would reach somebody
function nextChan() {
  const s = S(), l = ['say', 'party', ...(s?.syndicate ? ['syndicate'] : []), ...(talks() ? ['zone', 'trade'] : []), ...(to && talks() ? ['whisper'] : [])];
  setChan(l[(l.indexOf(chan) + 1) % l.length]);
}
function line(msg, kind) { const g = G(), n = g.log.length, last = g.log.at(-1); g.say(msg, kind); const l = g.log.at(-1); if (l !== last || g.log.length !== n) { talk.push(l); if (talk.length > KEEP) talk.shift(); } }
export function whisper(name) { setChan('whisper', name); open(); }
// The server takes it, then it shows: what is refused (offline, ignored, too fast) says why instead.
async function tellServer(c, body, name = null) {
  const r = await S().send(c, body, name);
  if (!r) { if (c === 'whisper' && chan === 'whisper' && to === name && !S().find(name)) { to = null; setChan('say'); } return; }      // nobody there: the next line is not for them
  if (c === 'whisper') { to = r.to; if (chan === 'whisper') setChan('whisper'); line(`[To] ${r.to}: ${r.text}`, 'whisper'); }
  else line(`[${CHAN[c].label}] ${me()}: ${r.text}`, CHAN[c].kind);
}

function back() { if (away) { away = null; answered.clear(); sys('You are back.'); } }
// Whoever whispers to somebody away or busy is told once in a while. An answer like that never gets one itself.
const AUTO = /^\[(Away|Busy)\]/;
function answerFor(from, text) {
  if (!away || AUTO.test(text) || Date.now() - (answered.get(from) || 0) < 120e3) return;
  answered.set(from, Date.now()); S().send('whisper', `[${away.kind === 'afk' ? 'Away' : 'Busy'}] ${away.text}`.slice(0, 200), from);
}
// Somebody near by a name, or by its beginning when only one fits: players first, then whoever else stands here
function near(name) {
  const l = [...ctx.peers(), ...ctx.folk()], low = unquote(name).toLowerCase(); if (!low) return null;
  const starts = l.filter(o => o.name.toLowerCase().startsWith(low));
  return l.find(o => o.name.toLowerCase() === low) || (new Set(starts.map(o => o.name)).size === 1 ? starts[0] : null) || l.find(o => o.name.toLowerCase().split(' ').includes(low)) || null;
}
// The player picked with a click or /target, while they are still in view
const picked = () => { const p = G().picked; return p && ctx.peers().find(o => o.id === p.id) || null; };
function act(id, rest) {
  const g = G(), h = g.hero, name = unquote(rest);
  let at = null;
  if (name) { if (name.toLowerCase() !== me().toLowerCase()) { at = near(name); if (!at) { sys(`Nobody called ${name} is near you.`); return 'who?'; } } }
  else at = picked() || (g.target?.alive && g.target !== h ? g.target : null);
  const text = emoteText(id, at?.name);
  if (at && h?.alive && !h.moving && !g.pvp?.active) h.face = Math.atan2(at.x - h.x, at.z - h.z);
  say2(text); ctx.gesture?.(null, gestureOf(text));
  return 'emote';
}
function say2(text) { line(`${me()} ${text}`, 'emote'); try { ctx.Net?.sendChat?.(text, 'emote', zoneKey(), G().hero); } catch { } G().agents?.hear('emote', text); }

export function run(text) {
  text = String(text || '').trim();
  if (!text) return null;
  const p = parse(text), cmd = p?.cmd ?? null, rest = p ? p.rest : text;
  const g = G();
  const speak = (c, body) => {
    if (!body) { setChan(c); return 'chan:' + c; }
    if (away?.kind === 'afk') back();
    const s = S();
    if (c === 'party' && (g.party?.length || 0) < 2) { sys('You are not in a group. Press U to find one, or type /invite and a name.'); return 'noparty'; }
    if (c === 'syndicate' && !s?.syndicate) { sys('You are not in a syndicate. Press U to found or join one.'); return 'nosyndicate'; }
    setChan(c);
    if (c === 'whisper' || c === 'syndicate' || (c === 'party' && s?.members().length)) { tellServer(c, body, to); if (c === 'party') g.agents?.hear(c, body); return c; }
    if ((c === 'zone' || c === 'trade') && !talks()) { sys('You are playing offline: nobody else can hear that.'); return 'offline'; }
    line(`[${CHAN[c].label}] ${me()}: ${body}`, CHAN[c].kind); g.agents?.hear(c, body);
    if (c === 'zone' || c === 'trade') { try { ctx.Net.sendChat(body, c, c === 'zone' ? zoneKey() : null); } catch { } return c; }
    if (c === 'say') bubble = { text: body.length > 60 ? body.slice(0, 58) + '...' : body, until: performance.now() + 4500 };
    if (c === 'say') { try { ctx.Net?.sendChat?.(body, c, zoneKey(), g.hero); } catch { } }
    return c;
  };
  if (cmd == null) return speak(chan, rest);
  const s = S();
  // a command about one player. here: they have to be online (an invite), else the server looks the name up (a list)
  const about = (what, f) => { if (!rest) { sys(`Whom? /${cmd} and a name.`); return 'who?'; } f(rest.replace(/^"|"$/g, '').trim()); return what; };
  const here = f => name => { const p = s.find(name); if (p) f(p); else sys(`Nobody called ${name} is online.`); };
  const inCrew = n => g.crew.list().find(p => p.name.toLowerCase() === String(n).toLowerCase());
  // whoever wants to trade waits only a minute, so they are answered first
  const asks = g.trade?.asks[0] || s.data.invites[0] || s.data.offers[0], id = p.id, reply = (i, yes) => (g.trade?.asks.includes(i) ? g.trade.answer(i, yes) : s.answer(i, yes));
  if (id == null) {
    const m = closest(cmd);
    sys(`There is no command "/${cmd.slice(0, 24)}". ${m ? `Did you mean /${m}?` : 'Type /help for the list.'} Nothing was sent.`); return 'unknown';
  }
  if (id.startsWith('emote:')) {
    if (asks && !rest && (id === 'emote:yes' || id === 'emote:no')) { reply(asks, id === 'emote:yes'); return id === 'emote:yes' ? 'accept' : 'decline'; }
    return act(id.slice(6), rest);
  }
  if (g.pvp?.active && ['target', 'targetnearest', 'cleartarget', 'assist'].includes(id)) { sys('Not while you fight a player: whoever is in it is your target.'); return id; }
  switch (id) {
    case 'say': return speak('say', rest);
    case 'party': return speak('party', rest);
    case 'syndicate': return speak('syndicate', rest);
    case 'zone': return speak('zone', rest);
    case 'tradechat': return speak('trade', rest);
    // always the trade window, never the chat: what follows is a name and nothing else. Trade chat is /t.
    case 'trade': {
      const name = unquote(rest), all = ctx.peers();
      if (!name) {
        const t = g.target?.alive ? g.target : null, id = picked()?.id ?? t?.agentId ?? (t?.kind === 'ally' ? t.partyId : null), p = id != null && (all.find(o => o.id === id) || (t?.name && { id, name: t.name }));
        if (p) g.trade?.request(s?.find(p.name) || p); else sys('Trade with whom? Click a player first, or type /trade and a name. Trade chat is /t.');
        return 'trade';
      }
      if (name.toLowerCase() === me().toLowerCase()) { sys('You trade with yourself. It is a fair deal.'); return 'trade'; }
      const o = near(name), p = s?.find(name) || (o && all.some(x => x.id === o.id) ? s?.find(o.name) || o : null);
      if (p) g.trade?.request(p);
      else if (o) sys(`You can only trade with players and agents. ${o.name} is neither.`);
      else sys(`Nobody called ${name.slice(0, 24)} is here. /trade takes a name; to talk in trade chat type /t ${name.length > 24 ? 'and your text' : name}`);
      return 'trade';
    }
    case 'whisper': {
      const [name, body] = splitName(rest, s?.known());
      if (!name) { sys('Whom? /w and a name, then your text.'); return 'who?'; }
      const p = s?.find(name); setChan('whisper', p?.name || name);
      if (body) tellServer('whisper', body, to);
      return 'whisper';
    }
    case 'reply':
      if (!lastFrom) { sys('Nobody has whispered to you yet.'); return 'noreply'; }
      setChan('whisper', lastFrom); if (rest) tellServer('whisper', rest, to); return 'whisper';
    case 'invite': return about('invite', here(p => s.invite(p)));
    case 'accept': { const i = asks; if (i) reply(i, true); else sys('Nobody has invited you.'); return 'accept'; }
    case 'decline': { const i = asks; if (i) reply(i, false); else sys('Nobody has invited you.'); return 'decline'; }
    // typed out in full they are meant: no question first (js/group.js)
    case 'leave': g.crew.quit(); return 'leave';
    case 'kick': return about('kick', n => { const p = inCrew(n); if (!p) sys(`${n} is not in your group.`); else if (p.kind === 'player') g.crew.kick(p); else g.crew.remove(p.id); });
    case 'lead': return about('lead', n => { const p = inCrew(n); if (!p) sys(`${n} is not in your group.`); else g.crew.lead(p.id); });
    case 'friend': return about('friend', n => s.contact(n, 'friend'));
    case 'ignore': return about('ignore', n => s.contact(n, 'ignore'));
    case 'unfriend': return about('drop', n => s.contact(n, null));
    case 'friends': ctx.social?.(cmd === 'syndicates' ? 'syndicate' : cmd === 'friends' ? 'friends' : null); return 'social';
    case 'emote': if (rest) { say2(rest); ctx.gesture?.(null, gestureOf(rest)); } else sys('Say what you do: /me looks at the sky.'); return 'emote';
    case 'emotes': sys(HELP.find(l => l.startsWith('EMOTES'))); sys('Add a name to do it to somebody: /wave Bob.'); return 'emotes';
    case 'follow': {
      const F = ctx.follow, name = unquote(rest);
      if (!name) {
        const p = picked() || (g.target?.real ? ctx.peers().find(o => o.id === g.target.partyId) : null);
        if (p) F.start(p); else if (F.on) sys(`You are following ${F.name}. /unfollow stops it.`); else sys('Follow whom? Click a player first, or type /follow and a name.');
        return 'follow';
      }
      if (name.toLowerCase() === me().toLowerCase()) { sys('You are already very close to yourself.'); return 'follow'; }
      const o = near(name);
      if (o && ctx.peers().some(p => p.id === o.id)) F.start(o);
      else if (o?.partyId && !o.real) sys(`${o.name} is following you already.`);
      else if (o) sys(`You can only follow players. ${o.name} is not one.`);
      else sys(`Nobody called ${name} is close enough to follow.`);      // hidden, indoors, far off, not there: all the same answer
      return 'follow';
    }
    case 'unfollow': if (!ctx.follow.on) sys('You are not following anybody.'); else ctx.follow.stop(`You stopped following ${ctx.follow.name}.`); return 'unfollow';
    case 'target': {
      if (!rest) { sys('Target whom? /target and a name.'); return 'who?'; }
      const o = near(rest);
      if (!o) { sys(`Nobody called ${unquote(rest)} is near you.`); return 'target'; }
      if (ctx.peers().some(p => p.id === o.id)) { g.selectTarget(null); g.picked = { id: o.id, name: o.name }; sys(`You picked ${o.name}. Now /follow, /wave and the like go to them.`); }
      else { g.selectTarget(o); sys(`Your target is ${o.name}.`); }
      return 'target';
    }
    case 'cleartarget': g.selectTarget(null); return 'cleartarget';
    case 'targetnearest': { const e = ctx.nearestFoe(); if (e) { g.selectTarget(e, { keep: true }); sys(`Your target is ${e.name}.`); } else sys('There is no enemy near you.'); return 'targetnearest'; }
    case 'startattack': {
      if (g.pvp?.active || (picked() && !g.target)) { sys('Right-click a player to attack them.'); return 'startattack'; }
      const e = g.target?.alive && g.target.team !== g.hero.team ? g.target : ctx.nearestFoe();
      if (e) g.attack(e); else sys('There is no enemy near you.');
      return 'startattack';
    }
    case 'stopattack': sys(g.pvp?.active ? 'A fight with a player ends when one of you gets away.' : g.stopAttack() ? 'You stop attacking.' : 'You are not attacking anything.'); return 'stopattack';
    case 'assist': {
      const t = g.target?.alive && g.target.kind === 'ally' ? g.target : null, p = rest ? near(rest) : t || picked();
      if (!p) { sys(rest ? `Nobody called ${unquote(rest)} is near you.` : 'Assist whom? Click a group member first, or type /assist and a name.'); return 'assist'; }
      const e = p.kind === 'ally' ? g.world.byId(p.autoTarget) : null;
      if (p.kind !== 'ally') sys(ctx.peers().some(o => o.id === p.id) ? `Out here the game is not told what ${p.name} is fighting. It works for companions, and for players in a dungeon you share.` : `${p.name} is not in your group.`);
      else if (!e?.alive || e.team === g.hero.team) sys(`${p.name} is not fighting anything.`);
      else { g.selectTarget(e, { keep: true }); sys(`Your target is ${e.name}, like ${p.name}'s.`); }
      return 'assist';
    }
    case 'mark': case 'gather': case 'fallback': case 'defend': return g.orders.command(id, rest);      // js/orders.js
    case 'plan': g.plan.command(rest); return 'plan';      // js/group-plan.js
    case 'time': sys(`It is ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} where you are.`); return 'time';
    case 'played': sys(`You have been playing for ${howLong((Date.now() - born) / 1000)} since you opened the game. ${me()} is level ${g.char.level}.`); return 'played';
    case 'afk': case 'dnd':
      if (away?.kind === id && !rest) { back(); return id; }
      if (!s?.live) { sys('You are playing offline: nobody can whisper to you.'); return 'offline'; }
      away = { kind: id, text: rest.slice(0, 150) || (id === 'afk' ? 'I am away from the keyboard.' : 'I am busy right now.') }; answered.clear();
      sys(id === 'afk' ? 'You are away. Whoever whispers to you is told. Walk or talk and you are back.' : 'You are busy. Whoever whispers to you is told. Type /dnd again when you are done.'); return id;
    case 'who': {
      const cls = id => g.classes?.[id]?.name || id || '';
      const near = [...g.others || [], ...g.agents?.near() || []].map(o => `${o.name} (${cls(o.cls)}${o.agent ? ', agent' : ''})`);
      const grp = (g.party || []).filter(p => !p.me).map(p => `${p.name} (${cls(p.cls)} L${p.level})`);
      const srv = g.server;
      sys(`${srv?.name || 'This server'}: ${srv?.pop ?? 1} of ${srv?.cap ?? 128} players${g.agents?.on ? ` and ${g.agents.count()} agents` : ''}${srv?.online ? '' : ' (local world)'}. You: ${me()}, level ${g.char.level} ${cls(g.char.cls)}.`);
      sys(near.length ? `Nearby: ${near.join(', ')}.` : 'Nobody else is nearby.');
      const all = s?.live ? ctx.Net.players({ agents: false }).filter(p => !s.ignores(p.id)) : [];
      if (all.length) sys(`Online: ${all.slice(0, 30).map(p => `${p.name} (${cls(p.cls)} L${p.level}${p.zone ? ', ' + g.zoneName(p.zone) : ''})`).join(', ')}${all.length > 30 ? ` and ${all.length - 30} more` : ''}.`);
      if (grp.length) sys(`Your group: ${grp.join(', ')}.`);
      return 'who';
    }
    case 'roll': {
      const r = rollRange(rest); if (!r) { sys('Roll like this: /roll, /roll 20 or /roll 5-10.'); return 'roll'; }
      const said = `rolls ${r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1))} (${r[0]}-${r[1]}).`;
      if (s?.live && s.members().length) tellServer('party', said); else say2(said);      // to your group, or to whoever is near
      return 'roll';
    }
    case 'loc': { const h = g.hero; sys(`${ctx.where?.() || g.mode}${h ? ` at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}` : ''}.`); return 'loc'; }
    case 'clear': for (const l of [...g.log, ...talk]) cleared.add(l); wipes++; return 'clear';
    case 'help': for (const l of HELP) sys(l); return 'help';
  }
}

function submit() {
  const text = input.value;
  input.value = '';
  if (text.trim()) { history.push(text); if (history.length > 30) history.shift(); }
  hIdx = -1;
  if (run(text) === 'help') {
    // Filters such as Loot hide system lines. Show help from its first line,
    // even if a small screen cannot fit the whole list at once.
    if (box.dataset.f !== 'chat' && box.dataset.f !== 'all') {
      filterBeforeHelp = box.querySelector('.tabs .on');
      box.querySelector('[data-f="chat"]').click();
    }
    box.style.removeProperty('--chat-height');
    render(G().log);
    const first = logEl.children[logEl.children.length - HELP.length];
    if (first) logEl.scrollTop = first.offsetTop - logEl.offsetTop;
    return;
  }
  blur();
}
export function open(prefill = '') { if (!input || !G().char) return; box.classList.add('active'); input.value = prefill; input.focus(); input.setSelectionRange(prefill.length, prefill.length); logEl.scrollTop = logEl.scrollHeight; }
function blur() { input.blur(); box.classList.remove('active'); logEl.scrollTop = logEl.scrollHeight; }
export const active = () => !!box?.classList.contains('active');
// what the hero just said out loud, for a speech bubble over their head (null once it has faded)
export function saying() { if (bubble && performance.now() > bubble.until) bubble = null; return bubble?.text || null; }
export function sayingOf(id) { const b = heard.get(id); if (b && performance.now() > b.until) heard.delete(id); return heard.get(id)?.text || null; }
const short = t => (t.length > 60 ? t.slice(0, 58) + '...' : t);
// a private line, from js/social.js
export function receive({ from, text, chan: c }) {
  if (!CHAN[c] || !text) return;
  if (c === 'whisper') { lastFrom = from; if (!to) to = from; }
  line(`[${CHAN[c].label}] ${from}: ${text}`, CHAN[c].kind);
  if (c === 'whisper') answerFor(from, text);
  if (c === 'whisper' && !['all', 'chat'].includes(box.dataset.f)) box.querySelector('.tabs b[data-f="chat"]').classList.add('unread');
}

export function init(c) {
  ctx = c;
  box = document.querySelector('#chat'); input = document.querySelector('#chatin'); chanEl = document.querySelector('#chatbar .chan'); logEl = document.querySelector('#log');
  if (!box || !input) return;
  setChan('say');
  input.addEventListener('keydown', ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') { ev.preventDefault(); submit(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); input.value = ''; blur(); }
    else if (ev.key === 'PageUp' || ev.key === 'PageDown') {
      ev.preventDefault();
      logEl.scrollTop += (ev.key === 'PageUp' ? -1 : 1) * logEl.clientHeight * .85;
    }
    else if (ev.key === 'ArrowUp' && history.length) { ev.preventDefault(); hIdx = hIdx < 0 ? history.length - 1 : Math.max(0, hIdx - 1); input.value = history[hIdx]; }
    else if (ev.key === 'ArrowDown' && hIdx >= 0) { ev.preventDefault(); hIdx++; if (hIdx >= history.length) { hIdx = -1; input.value = ''; } else input.value = history[hIdx]; }
    else if (ev.key === 'Tab') {
      ev.preventDefault();
      const half = /^\/(\S+)$/.exec(input.value);
      if (tabbed && input.value === tabbed.shown) tabbed.i++;                       // again: the next one that fits
      else if (half) tabbed = { list: complete(half[1]), i: 0 };
      else { tabbed = null; nextChan(); return; }
      if (!tabbed.list.length) { tabbed = null; return; }
      input.value = tabbed.shown = '/' + tabbed.list[tabbed.i % tabbed.list.length] + ' ';
    }
  });
  input.addEventListener('keyup', ev => ev.stopPropagation());
  const grip = document.querySelector('#chat-grip');
  box.addEventListener('focusin', () => box.classList.add('active'));
  box.addEventListener('focusout', ev => {
    if (box.contains(ev.relatedTarget)) return;
    box.classList.remove('active');
    if (filterBeforeHelp && box.dataset.f === 'chat') filterBeforeHelp.click();
    filterBeforeHelp = null;
    logEl.scrollTop = logEl.scrollHeight;
  });
  box.querySelector('.tabs').addEventListener('pointerdown', ev => ev.preventDefault());
  box.addEventListener('keydown', ev => {
    if (ev.target === input) return;
    ev.stopPropagation();
    if (ev.key === 'Escape') { ev.target.blur(); input.value = ''; }
    if (ev.key === 'Enter' && ev.target === logEl) input.focus();
  });
  function resize(height) {
    const atEnd = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 6;
    if (height == null) box.style.removeProperty('--chat-height');
    else box.style.setProperty('--chat-height', Math.max(110, Math.min(box.clientHeight, height)) + 'px');
    if (atEnd) logEl.scrollTop = logEl.scrollHeight;
  }
  let drag;
  grip.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    grip.setPointerCapture(ev.pointerId);
    drag = { y: ev.clientY, height: logEl.offsetHeight, scale: box.getBoundingClientRect().height / box.offsetHeight };
  });
  grip.addEventListener('pointermove', ev => {
    if (drag && grip.hasPointerCapture(ev.pointerId)) resize(drag.height + (drag.y - ev.clientY) / drag.scale);
  });
  grip.addEventListener('lostpointercapture', () => { drag = null; });
  grip.addEventListener('click', ev => { if (ev.detail === 0 || ev.detail === 2) resize(); });
  grip.addEventListener('keydown', ev => {
    if (!['ArrowUp','ArrowDown'].includes(ev.key)) return;
    ev.preventDefault();
    resize(logEl.offsetHeight + (ev.key === 'ArrowUp' ? 40 : -40));
  });
  chanEl.addEventListener('click', () => { nextChan(); input.focus(); });
  // mousedown, not click: pressing moves the keyboard out of the input, and the log shrinks under the pointer
  logEl.addEventListener('click', ev => { const k = !ev.target.closest('b[data-name]') && ev.target.closest('div[data-job]')?.dataset.job; if (k) ctx.onOrder?.(k); });      // somebody wants something made
  logEl.addEventListener('mousedown', ev => { const n = ev.target.closest('b[data-name]')?.dataset.name; if (!n) { if (ev.target.closest('div[data-job]')) { ev.preventDefault(); ev.stopPropagation(); } return; } ev.preventDefault(); ev.stopPropagation(); ctx.onName?.(n, ev); });
  box.querySelector('.tabs').addEventListener('click', ev => { if (['all', 'chat'].includes(ev.target.dataset?.f)) box.querySelector('.unread')?.classList.remove('unread'); });
  addEventListener('keydown', ev => {
    if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!G().char || !document.querySelector('#title')?.classList.contains('hidden')) return;
    if (document.querySelector('.modal:not(.hidden)')) return;
    if (ev.key === 'Enter') { ev.preventDefault(); open(); }
    else if (ev.key === '/') { ev.preventDefault(); open('/'); }
  });
  try { ctx.Net?.onChat?.(m => { if (!G().char || (m.zone != null && m.zone !== zoneKey()) || m.chan === 'party' || m.chan === 'whisper' || m.chan === 'syndicate' || S()?.ignores(m.id)) return;
    const h = G().hero, near = m.chan === 'say' || m.chan === 'emote'; if (near && h && Number.isFinite(m.x) && Number.isFinite(m.z) && Math.hypot(m.x - h.x, m.z - h.z) > NEAR) return;
    if (m.chan === 'say' && m.id) { if (heard.size > 60) heard.clear(); heard.set(m.id, { text: short(String(m.text || '')), until: performance.now() + 4500 }); } const from = String(m.from || 'Someone').slice(0, 20), text = String(m.text || '').slice(0, 200); if (m.chan === 'emote') { line(`${from} ${text}`, 'emote'); const act = gestureOf(text); if (act) ctx.gesture?.(m.id, act); } else line(`[${CHAN[m.chan]?.label || 'Say'}] ${from}: ${text}`, CHAN[m.chan]?.kind || 'say'); }); } catch { }
}

// Draw the scrollback. Called from the HUD tick; only touches the DOM when the log changed.
const NAME = /^(\[(?:Say|Party|Syndicate|Zone|Trade|Whisper|To)\] )([^:]{1,24})(:)/;
const jobIn = l => { const k = (l.kind === 'trade' || l.kind === 'say') && ctx.orderOf?.(l.msg); return k ? ` data-job="${esc(k)}"` : ''; };
export function render(log) {
  if (away?.kind === 'afk' && G().hero?.moving && !ctx.follow?.on) back();
  if (!logEl) logEl = document.querySelector('#log');
  if (!logEl) return;
  const only = box?.dataset.f === 'chat';
  if (only) log = [...new Set([...talk, ...log.filter(l => l.kind === 'sys')])].sort((a, b) => a.t - b.t);
  const last = log.at(-1), s = log.length + ':' + (last ? last.t + last.msg + last.msg.length : 0) + ':' + wipes + only;
  if (s === sig) return;
  sig = s;
  const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 6;
  logEl.innerHTML = log.filter(l => !cleared.has(l)).slice(-60).map(l => `<div class="${esc(l.kind)}${l.kind === 'sys' && l.msg === HELP[0] ? ' command' : ''}"${jobIn(l)}>${esc(l.msg).replace(NAME, (_, c, n, e) => `<i>${c}</i><b${n === esc(me()) ? '' : ` data-name="${n}"`}>${n}${e}</b>`)}</div>`).join('');
  if (stick || !box?.classList.contains('active')) logEl.scrollTop = logEl.scrollHeight;
}
