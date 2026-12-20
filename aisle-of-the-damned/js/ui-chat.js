// Aisle of the Damned: the chat box. The combat/loot log and chat share one scrollback (G.log); this module
// draws it, adds the input line, and runs slash commands. /say and emotes go out on the server's Realtime channel
// when there is one (js/online.js sendChat / onChat) and are heard by players in the same zone; party chat stays
// on this client until groups are networked. Everything is echoed locally.
//   Enter       start typing (Esc cancels)        /            start a command
//   /say /s     talk to everyone nearby           /party /p    talk to your group
//   /who        who is around                     /help /?     list the commands
//   /e text     emote      /roll [max]   /loc   /clear
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CHAN = { say: { label: 'Say', kind: 'say' }, party: { label: 'Party', kind: 'party' } };
const HELP = [
  '/say (/s) <text> - talk to everyone nearby. Plain text does the same.',
  '/party (/p) <text> - talk to your group.',
  '/who - list the players around you and the server population.',
  '/e <text> - emote. /roll [max] - roll a die. /loc - where you are. /clear - empty the chat box.',
  'Keys: Enter starts typing, Esc cancels, Up/Down recall what you typed before.',
];

let ctx = null, box = null, input = null, chanEl = null, logEl = null;
let chan = 'say', history = [], hIdx = -1, sig = '', bubble = null, cleared = 0;

const G = () => ctx.G;
const me = () => G().char?.name || 'You';
const sys = msg => G().say(msg, 'sys');
const zoneKey = () => { const g = G(); return g.mode === 'field' ? g.zoneId : g.mode; };

function setChan(c) { chan = c; chanEl.textContent = CHAN[c].label; chanEl.className = 'chan ' + c; }

export function run(text) {
  text = String(text || '').trim();
  if (!text) return null;
  let cmd = null, rest = text;
  if (text[0] === '/') { const m = /^\/(\S*)\s*([\s\S]*)$/.exec(text); cmd = m[1].toLowerCase(); rest = m[2].trim(); }
  const g = G();
  const speak = (c, body) => {
    if (!body) { setChan(c); return 'chan:' + c; }
    if (c === 'party' && (g.party?.length || 0) < 2) { sys('You are not in a group. Find one at the guild hall in Brindlemarket.'); return 'noparty'; }
    setChan(c);
    g.say(`[${CHAN[c].label}] ${me()}: ${body}`, CHAN[c].kind);
    if (c === 'say') bubble = { text: body.length > 60 ? body.slice(0, 58) + '...' : body, until: performance.now() + 4500 };
    if (c === 'say') { try { ctx.Net?.sendChat?.(body, c, zoneKey()); } catch { } }
    return c;
  };
  if (cmd == null) return speak(chan, rest);
  switch (cmd) {
    case 's': case 'say': return speak('say', rest);
    case 'p': case 'party': case 'g': case 'group': return speak('party', rest);
    case 'e': case 'em': case 'me': case 'emote': if (rest) { g.say(`${me()} ${rest}`, 'emote'); try { ctx.Net?.sendChat?.(rest, 'emote', zoneKey()); } catch { } } return 'emote';
    case 'who': {
      const cls = id => g.classes?.[id]?.name || id || '';
      const near = (g.others || []).map(o => `${o.name} (${cls(o.cls)})`);
      const grp = (g.party || []).filter(p => !p.me).map(p => `${p.name} (${cls(p.cls)} L${p.level})`);
      const srv = g.server;
      sys(`${srv?.name || 'This server'}: ${srv?.pop ?? 1} of ${srv?.cap ?? 128} players${srv?.online ? '' : ' (local world)'}. You: ${me()}, level ${g.char.level} ${cls(g.char.cls)}.`);
      sys(near.length ? `Nearby: ${near.join(', ')}.` : 'Nobody else is nearby.');
      if (grp.length) sys(`Your group: ${grp.join(', ')}.`);
      return 'who';
    }
    case 'roll': case 'random': { const max = Math.max(2, Math.min(1e6, parseInt(rest, 10) || 100)); g.say(`${me()} rolls ${1 + Math.floor(Math.random() * max)} (1-${max}).`, 'emote'); return 'roll'; }
    case 'loc': case 'where': { const h = g.hero; sys(`${ctx.where?.() || g.mode}${h ? ` at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}` : ''}.`); return 'loc'; }
    case 'clear': cleared = g.log.length ? g.log.at(-1).t + 1e-6 : 0; sig = ''; return 'clear';
    case 'help': case 'h': case '?': case '': for (const l of HELP) sys(l); return 'help';
    default: sys(`Unknown command "/${cmd}". Type /help for the list.`); return 'unknown';
  }
}

function submit() {
  const text = input.value;
  input.value = '';
  if (text.trim()) { history.push(text); if (history.length > 30) history.shift(); }
  hIdx = -1;
  run(text);
  blur();
}
export function open(prefill = '') { if (!input || !G().char) return; box.classList.add('active'); input.value = prefill; input.focus(); input.setSelectionRange(prefill.length, prefill.length); logEl.scrollTop = logEl.scrollHeight; }
function blur() { input.blur(); box.classList.remove('active'); logEl.scrollTop = logEl.scrollHeight; }
export const active = () => document.activeElement === input;
// what the hero just said out loud, for a speech bubble over their head (null once it has faded)
export function saying() { if (bubble && performance.now() > bubble.until) bubble = null; return bubble?.text || null; }

export function init(c) {
  ctx = c;
  box = document.querySelector('#chat'); input = document.querySelector('#chatin'); chanEl = document.querySelector('#chatbar .chan'); logEl = document.querySelector('#log');
  if (!box || !input) return;
  setChan('say');
  input.addEventListener('keydown', ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') { ev.preventDefault(); submit(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); input.value = ''; blur(); }
    else if (ev.key === 'ArrowUp' && history.length) { ev.preventDefault(); hIdx = hIdx < 0 ? history.length - 1 : Math.max(0, hIdx - 1); input.value = history[hIdx]; }
    else if (ev.key === 'ArrowDown' && hIdx >= 0) { ev.preventDefault(); hIdx++; if (hIdx >= history.length) { hIdx = -1; input.value = ''; } else input.value = history[hIdx]; }
    else if (ev.key === 'Tab') { ev.preventDefault(); setChan(chan === 'say' ? 'party' : 'say'); }
  });
  input.addEventListener('keyup', ev => ev.stopPropagation());
  input.addEventListener('focus', () => box.classList.add('active'));
  input.addEventListener('blur', () => box.classList.remove('active'));
  chanEl.addEventListener('click', () => { setChan(chan === 'say' ? 'party' : 'say'); input.focus(); });
  addEventListener('keydown', ev => {
    if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!G().char || !document.querySelector('#title')?.classList.contains('hidden')) return;
    if (document.querySelector('.modal:not(.hidden)')) return;
    if (ev.key === 'Enter') { ev.preventDefault(); open(); }
    else if (ev.key === '/') { ev.preventDefault(); open('/'); }
  });
  try { ctx.Net?.onChat?.(m => { if (!G().char || (m.zone != null && m.zone !== zoneKey()) || m.chan === 'party') return; const from = String(m.from || 'Someone').slice(0, 20), text = String(m.text || '').slice(0, 200); if (m.chan === 'emote') G().say(`${from} ${text}`, 'emote'); else G().say(`[${CHAN[m.chan]?.label || 'Say'}] ${from}: ${text}`, CHAN[m.chan]?.kind || 'say'); }); } catch { }
}

// Draw the scrollback. Called from the HUD tick; only touches the DOM when the log changed.
const NAME = /^(\[(?:Say|Party)\] )([^:]{1,24}:)/;
export function render(log) {
  if (!logEl) logEl = document.querySelector('#log');
  if (!logEl) return;
  const last = log.at(-1), s = log.length + ':' + (last ? last.t + last.msg.length : 0) + ':' + cleared;
  if (s === sig) return;
  sig = s;
  const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 6;
  logEl.innerHTML = log.filter(l => l.t >= cleared).slice(-60).map(l => `<div class="${esc(l.kind)}">${esc(l.msg).replace(NAME, '<i>$1</i><b>$2</b>')}</div>`).join('');
  if (stick || !box?.classList.contains('active')) logEl.scrollTop = logEl.scrollHeight;
}
