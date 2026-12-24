// Aisle of the Damned: the chat box. The combat/loot log and chat share one scrollback (G.log); this module
// draws it, adds the input line, and runs slash commands. Say, emotes, zone and trade chat go out on the server's Realtime
// channel (js/online.js sendChat / onChat): say and emotes carry NEAR metres, zone chat the zone, trade the whole server.
// Whispers, party and syndicate chat go through the server (js/social.js), which signs them and gives them to nobody else.
// The commands are in HELP below. A click on a name in the log opens the player's menu (js/ui-social.js).
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { splitName } from './social.js';
const NEAR = 45, KEEP = 80;
const CHAN = { say: { label: 'Say', kind: 'say' }, party: { label: 'Party', kind: 'party' }, syndicate: { label: 'Syndicate', kind: 'syndicate' },
  zone: { label: 'Zone', kind: 'zone' }, trade: { label: 'Trade', kind: 'trade' }, whisper: { label: 'Whisper', kind: 'whisper' } };
const HELP = [
  'Chat commands',
  '/say (/s)  ·  Talk to nearby players.   /zone (/z)  ·  Your zone.   /trade (/t)  ·  The whole server.',
  '/party (/p)  ·  Your group.   /syndicate (/sy)  ·  Your syndicate. Type your text after the command.',
  '/w <name> <text>  ·  Whisper to one player.   /r <text>  ·  Answer the last whisper.',
  '/invite <name>, /accept, /decline, /leave, /kick <name>, /lead <name>  ·  Your group.',
  '/friend <name>, /unfriend <name>, /ignore <name>, /unignore <name>, /friends  ·  Your lists.',
  '/who  ·  Who is on this server. Click any name for more. U opens the social window.',
  '/emote <text>  ·  Act something out. Also /e or /me.   /roll [max]  ·  Roll a die.',
  '/loc  ·  Where you are.   /clear  ·  Empty the chat box.   /help  ·  Show this list.',
  'Enter starts typing. Tab changes channel. ↑ and ↓ recall messages. PageUp and PageDown scroll. Esc closes chat.',
];

let ctx = null, box = null, input = null, chanEl = null, logEl = null;
let chan = 'say', history = [], hIdx = -1, sig = '', bubble = null, cleared = new WeakSet(), wipes = 0;      // cleared: the lines /clear put away
let filterBeforeHelp = null;                     // the tab to go back to once the help is read
let to = null, lastFrom = null, talk = [];       // who a whisper goes to; who whispered last; what was said (a fight does not push it out of the Chat tab)
const heard = new Map();                         // player id -> what they just said nearby, for the bubble over their head
const S = () => ctx.S;

const G = () => ctx.G;
const me = () => G().char?.name || 'You';
const sys = msg => G().say(msg, 'sys');
const zoneKey = () => { const g = G(); return g.mode === 'field' ? g.zoneId : g.mode; };

function setChan(c, name = to) { chan = c; if (c === 'whisper') to = name; chanEl.textContent = c === 'whisper' ? 'To ' + to : CHAN[c].label; chanEl.className = 'chan ' + c; }
// Tab goes round the channels that would reach somebody
function nextChan() {
  const s = S(), l = ['say', 'party', ...(s?.syndicate ? ['syndicate'] : []), ...(s?.live ? ['zone', 'trade'] : []), ...(to && s?.live ? ['whisper'] : [])];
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

export function run(text) {
  text = String(text || '').trim();
  if (!text) return null;
  let cmd = null, rest = text;
  if (text[0] === '/') { const m = /^\/(\S*)\s*([\s\S]*)$/.exec(text); cmd = m[1].toLowerCase(); rest = m[2].trim(); }
  const g = G();
  const speak = (c, body) => {
    if (!body) { setChan(c); return 'chan:' + c; }
    const s = S();
    if (c === 'party' && (g.party?.length || 0) < 2) { sys('You are not in a group. Press U to find one, or type /invite and a name.'); return 'noparty'; }
    if (c === 'syndicate' && !s?.syndicate) { sys('You are not in a syndicate. Press U to found or join one.'); return 'nosyndicate'; }
    setChan(c);
    if (c === 'whisper' || c === 'syndicate' || (c === 'party' && s?.members().length)) { tellServer(c, body, to); return c; }
    if ((c === 'zone' || c === 'trade') && !s?.live) { sys('You are playing offline: nobody else can hear that.'); return 'offline'; }
    line(`[${CHAN[c].label}] ${me()}: ${body}`, CHAN[c].kind);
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
  const asked = () => s.data.invites[0] || s.data.offers[0];
  switch (cmd) {
    case 's': case 'say': return speak('say', rest);
    case 'p': case 'party': case 'g': case 'group': return speak('party', rest);
    case 'sy': case 'syn': case 'gu': case 'guild': return speak('syndicate', rest);
    case 'z': case 'zone': case '1': return speak('zone', rest);
    case 't': case 'trade': case '2': return speak('trade', rest);
    case 'w': case 'whisper': case 'tell': case 'pm': case 'msg': {
      const [name, body] = splitName(rest, s?.known());
      if (!name) { sys('Whom? /w and a name, then your text.'); return 'who?'; }
      const p = s?.find(name); setChan('whisper', p?.name || name);
      if (body) tellServer('whisper', body, to);
      return 'whisper';
    }
    case 'r': case 'reply':
      if (!lastFrom) { sys('Nobody has whispered to you yet.'); return 'noreply'; }
      setChan('whisper', lastFrom); if (rest) tellServer('whisper', rest, to); return 'whisper';
    case 'inv': case 'invite': return about('invite', here(p => s.invite(p)));
    case 'accept': case 'yes': { const i = asked(); if (i) s.answer(i, true); else sys('Nobody has invited you.'); return 'accept'; }
    case 'decline': case 'no': { const i = asked(); if (i) s.answer(i, false); else sys('Nobody has invited you.'); return 'decline'; }
    case 'leave': case 'leaveparty': if (s?.group) s.leave(); else sys('You are not in a group with other players.'); return 'leave';
    case 'kick': case 'remove': return about('kick', here(p => s.kick(p)));
    case 'lead': case 'promote': return about('lead', here(p => s.lead(p)));
    case 'friend': case 'addfriend': return about('friend', n => s.contact(n, 'friend'));
    case 'ignore': case 'block': case 'mute': return about('ignore', n => s.contact(n, 'ignore'));
    case 'unfriend': case 'removefriend': case 'unignore': case 'unblock': case 'unmute': return about('drop', n => s.contact(n, null));
    case 'friends': case 'social': case 'syndicate': case 'syndicates': ctx.social?.(cmd === 'syndicate' || cmd === 'syndicates' ? 'syndicate' : cmd === 'friends' ? 'friends' : null); return 'social';
    case 'e': case 'em': case 'me': case 'emote': if (rest) { line(`${me()} ${rest}`, 'emote'); try { ctx.Net?.sendChat?.(rest, 'emote', zoneKey(), g.hero); } catch { } } return 'emote';
    case 'who': {
      const cls = id => g.classes?.[id]?.name || id || '';
      const near = (g.others || []).map(o => `${o.name} (${cls(o.cls)})`);
      const grp = (g.party || []).filter(p => !p.me).map(p => `${p.name} (${cls(p.cls)} L${p.level})`);
      const srv = g.server;
      sys(`${srv?.name || 'This server'}: ${srv?.pop ?? 1} of ${srv?.cap ?? 128} players${srv?.online ? '' : ' (local world)'}. You: ${me()}, level ${g.char.level} ${cls(g.char.cls)}.`);
      sys(near.length ? `Nearby: ${near.join(', ')}.` : 'Nobody else is nearby.');
      const all = s?.live ? ctx.Net.players().filter(p => !s.ignores(p.id)) : [];
      if (all.length) sys(`Online: ${all.slice(0, 30).map(p => `${p.name} (${cls(p.cls)} L${p.level}${p.zone ? ', ' + g.zoneName(p.zone) : ''})`).join(', ')}${all.length > 30 ? ` and ${all.length - 30} more` : ''}.`);
      if (grp.length) sys(`Your group: ${grp.join(', ')}.`);
      return 'who';
    }
    case 'roll': case 'random': { const max = Math.max(2, Math.min(1e6, parseInt(rest, 10) || 100)); g.say(`${me()} rolls ${1 + Math.floor(Math.random() * max)} (1-${max}).`, 'emote'); return 'roll'; }
    case 'loc': case 'where': { const h = g.hero; sys(`${ctx.where?.() || g.mode}${h ? ` at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}` : ''}.`); return 'loc'; }
    case 'clear': for (const l of [...g.log, ...talk]) cleared.add(l); wipes++; return 'clear';
    case 'help': case 'h': case '?': case '': for (const l of HELP) sys(l); return 'help';
    default: sys(`Unknown command "/${cmd}". Type /help for the list.`); return 'unknown';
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
    else if (ev.key === 'Tab') { ev.preventDefault(); nextChan(); }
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
  logEl.addEventListener('mousedown', ev => { const n = ev.target.closest('b[data-name]')?.dataset.name; if (!n) return; ev.preventDefault(); ev.stopPropagation(); ctx.onName?.(n, ev); });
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
    if (m.chan === 'say' && m.id) { if (heard.size > 60) heard.clear(); heard.set(m.id, { text: short(String(m.text || '')), until: performance.now() + 4500 }); } const from = String(m.from || 'Someone').slice(0, 20), text = String(m.text || '').slice(0, 200); if (m.chan === 'emote') line(`${from} ${text}`, 'emote'); else line(`[${CHAN[m.chan]?.label || 'Say'}] ${from}: ${text}`, CHAN[m.chan]?.kind || 'say'); }); } catch { }
}

// Draw the scrollback. Called from the HUD tick; only touches the DOM when the log changed.
const NAME = /^(\[(?:Say|Party|Syndicate|Zone|Trade|Whisper|To)\] )([^:]{1,24})(:)/;
export function render(log) {
  if (!logEl) logEl = document.querySelector('#log');
  if (!logEl) return;
  const only = box?.dataset.f === 'chat';
  if (only) log = [...new Set([...talk, ...log.filter(l => l.kind === 'sys')])].sort((a, b) => a.t - b.t);
  const last = log.at(-1), s = log.length + ':' + (last ? last.t + last.msg + last.msg.length : 0) + ':' + wipes + only;
  if (s === sig) return;
  sig = s;
  const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 6;
  logEl.innerHTML = log.filter(l => !cleared.has(l)).slice(-60).map(l => `<div class="${esc(l.kind)}${l.kind === 'sys' && l.msg === HELP[0] ? ' command' : ''}">${esc(l.msg).replace(NAME, (_, c, n, e) => `<i>${c}</i><b${n === esc(me()) ? '' : ` data-name="${n}"`}>${n}${e}</b>`)}</div>`).join('');
  if (stick || !box?.classList.contains('active')) logEl.scrollTop = logEl.scrollHeight;
}
