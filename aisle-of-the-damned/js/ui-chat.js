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
  'Chat commands',
  '/say <text>  ·  Talk to nearby players. Also /s.',
  '/party <text>  ·  Talk to your group. Also /p, /g or /group.',
  '/who  ·  See nearby players and server population.',
  '/emote <text>  ·  Act something out. Also /e, /em or /me.',
  '/roll [max]  ·  Roll a die. Also /random.',
  '/loc  ·  Show your location. Also /where.',
  '/clear  ·  Clear your chat history.',
  '/help  ·  Show these commands. Also /h or /?.',
  'Tab changes channel. ↑ and ↓ recall messages. Esc closes chat.',
];

let ctx = null, box = null, input = null, chanEl = null, logEl = null;
let chan = 'say', history = [], hIdx = -1, lastDrawn = null, bubble = null, cleared = null;
let filterBeforeHelp = null;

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
    case 'clear': cleared = g.log.at(-1); lastDrawn = null; return 'clear';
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
    else if (ev.key === 'Tab') { ev.preventDefault(); setChan(chan === 'say' ? 'party' : 'say'); }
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
  // Several messages can arrive on the same tick, including after /clear.
  const last = log.at(-1);
  if (last === lastDrawn) return;
  lastDrawn = last;
  const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 6;
  const start = Math.max(log.length - 60, cleared ? log.indexOf(cleared) + 1 : 0);
  logEl.innerHTML = log.slice(start).map(l => `<div class="${esc(l.kind)}${l.kind === 'sys' && l.msg === HELP[0] ? ' command' : ''}">${esc(l.msg).replace(NAME, '<i>$1</i><b>$2</b>')}</div>`).join('');
  if (stick || !box?.classList.contains('active')) logEl.scrollTop = logEl.scrollHeight;
}
