// Everything that is not the match: title, who you are, ways in, the line, settings, how to play, the pause sheet.
//
//   const menu = createMenu(uiElement, app)   -> { show(screen, message?), hide(), update(dt, app) }     called by main.js, see its header
//   screens: 'main' 'private' 'how' 'settings' 'wait' 'pause'.   ?join=CODE in the address opens 'private' with the code filled in.
//
// Behind the menu the bots play on. The menu puts the camera on the snow among them (app.freeCam) and stands the look you picked in front
// of it: the real character in the real light, so there is no second renderer and nothing to compile.
//
// Practising while you wait: the online session is set aside (it keeps its place in line by itself), a solo match is played, and when the
// line gets to you the online session is handed back to main.js as if it had just been made. See park() and adopt().
import { LOOKS } from './shared/sim.js';
import { MAX_ROOMS, MATCH } from './shared/tune.js';
import { cleanText } from './shared/protocol.js';
import { h, art, put, loadSettings, saveSetting, store, keyName, roomLink, copyText, splat, MARK, PLATE, TRAIL, ICON, SNOWCAP, LOOK, lookArt } from './ui-kit.js';

const NAMES = ['Cold Carl', 'Slush Gordon', 'Chilly Phil', 'Flurry Murray', 'Sleet Pete', 'Frost Bert', 'Gail Force', 'Snow Joe', 'Igloo Lou', 'Parka Mark', 'Polar Barb', 'Winter Walter', 'Icy Lucy', 'Brrnadette', 'Mitten Mick', 'Shovel Sue'];
const LETTERS = 'BCDFGHJKMNPQRSTVWXZ23456789';          // the matchmaker's alphabet without vowels: no code spells anything
const makeCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => LETTERS[n % LETTERS.length]).join('');
const tidyCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const any = l => l[Math.floor(Math.random() * l.length)];

export function createMenu(ui, app) {
  loadSettings(app);
  const Q = app.Q || new URLSearchParams(location.search), sound = (n, o) => { try { app.audio?.play?.(n, o); } catch { /* silence is fine */ } };
  let name = cleanText(store.get('sbs.name', '')) || any(NAMES), look = LOOKS.includes(Q.get('look')) ? Q.get('look') : LOOKS.includes(store.get('sbs.look')) ? store.get('sbs.look') : any(LOOKS);
  let screen = '', trail = [], open = false, tab = 'aim'; app.look = look;

  // ---------------------------------------------------------------------------------------------- pieces
  const sign = (cls, mark, big, small, go) => h('button.sign' + cls, { type: 'button', onclick: () => { sound('click'); go(); } }, h('span.face', null, mark && art(mark, 'trail'), h('span.words', null, h('b', null, big), small && h('small', null, small))));
  const plain = (text, go, cls = '') => h('button.plain' + cls, { type: 'button', onclick: () => { sound('click'); go(); } }, text);
  const sheet = (cls, title, form, ...kids) => h('section.sheet' + cls, { 'aria-label': title }, art(SNOWCAP, 'cap'), h('header', null, h('button.back', { type: 'button', 'aria-label': 'Back', onclick: () => { sound('back'); back(); } }, art(ICON.back)), h('h2', null, title), h('span.formno', null, form)), kids);

  // ---- the title: a ski-area board, a road sign, and one snowball that got there first
  const brand = h('div.brand', null, art(SNOWCAP, 'cap'), h('h2', { 'aria-label': "Snowbody's Safe" }, h('span.one', { 'aria-hidden': 'true' }, "SNOWBODY'S"), h('span.two', { 'aria-hidden': 'true' }, 'SAFE')), h('p', null, '8 against 8. ', h('br'), 'One hit and ', h('br'), 'you are out.'), art(MARK, 'mark'), art(splat(12), 'splat'));
  const slipText = h('p'), slip = h('div.slip', { role: 'status', hidden: true }, h('b', null, 'Note'), slipText);
  const outside = h('div.outside', { hidden: true });

  // ---- who you are
  const nameBox = h('input', { type: 'text', id: 'sbs-name', maxlength: 16, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Your name' }); nameBox.value = name;
  nameBox.addEventListener('input', () => { name = cleanText(nameBox.value); store.set('sbs.name', name); });
  nameBox.addEventListener('focus', () => nameBox.select()); nameBox.addEventListener('blur', () => { if (!name) { name = any(NAMES); store.set('sbs.name', name); } nameBox.value = name; }); nameBox.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameBox.blur(); first()?.focus(); } });
  const lookName = h('b'), lookLine = h('p'), tiles = LOOKS.map(id => h('button.look', { type: 'button', 'aria-label': LOOK[id].name, title: LOOK[id].name, onclick: () => wear(id) }, art(lookArt(id))));
  const step = d => wear(LOOKS[(LOOKS.indexOf(look) + d + LOOKS.length) % LOOKS.length]);
  const resident = h('form.resident', { onsubmit: e => e.preventDefault(), autocomplete: 'off' }, h('i.tape'), h('header', null, h('b', null, 'Resident'), h('span', null, 'Form 8v8')), h('label', { for: 'sbs-name' }, h('span', null, 'Name'), nameBox),
    h('div.who', { 'aria-live': 'polite' }, h('button.turn', { type: 'button', 'aria-label': 'Previous look', onclick: () => step(-1) }, '‹'), h('div', null, lookName, lookLine), h('button.turn', { type: 'button', 'aria-label': 'Next look', onclick: () => step(1) }, '›')), h('div.looks', { role: 'group', 'aria-label': 'Your look' }, tiles));
  function wear(id, quiet) {
    if (!quiet) { sound('click'); store.set('sbs.look', id); } look = app.look = id; put.text(lookName, LOOK[id].name); put.text(lookLine, LOOK[id].line);
    tiles.forEach((b, i) => { put.cls(b, 'on', LOOKS[i] === id); b.setAttribute('aria-pressed', LOOKS[i] === id); }); if (!quiet) hero.wave = 1;
  }

  // ---- ways in
  const signs = h('nav.signs', { 'aria-label': 'Play' }, h('i.post'),
    sign('.play', TRAIL.expert, 'Play', 'Online, 8 against 8, starts at once', () => start({ mode: 'online' })),
    sign('.private', TRAIL.medium, 'Private match', 'Friends only, five-letter code', () => go('private')),
    sign('.practice', TRAIL.easy, 'Practice', 'You and fifteen bots', () => start({ mode: 'solo' })),
    h('div.pair', null, sign('.small', null, 'How to play', '', () => go('how')), sign('.small', null, 'Settings', '', () => go('settings'))));

  // ---- a room of your own
  const codeBox = h('input.code', { type: 'text', id: 'sbs-code', maxlength: 7, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', placeholder: '·····', 'aria-label': 'Room code, five letters' });
  codeBox.addEventListener('input', () => { const c = tidyCode(codeBox.value); if (c !== codeBox.value) codeBox.value = c; joinBtn.disabled = c.length !== 5; });
  codeBox.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!joinBtn.disabled) joinBtn.click(); } });
  const joinBtn = sign('.join', TRAIL.medium, 'Join', '', () => start({ mode: 'online', code: tidyCode(codeBox.value) })); joinBtn.disabled = true;
  const summons = h('p.summons', { hidden: true }, 'You have been summoned. The code is already in the box.');
  const openRoom = () => { const code = makeCode(); copyText(roomLink(code)).then(ok => { copied = ok; }); start({ mode: 'online', private: true, code }); };
  let copied = false;
  const privateSheet = sheet('.privately', 'Private match', 'Form 2: guest list', summons, h('div.halves', null,
    h('div', null, h('h3', null, 'Somebody sent you a code'), h('div.codeline', null, codeBox, joinBtn), h('p', null, 'Five letters. Capitals or not, we are not that kind of association.')),
    h('div', null, h('h3', null, 'Start your own'), sign('.host', TRAIL.expert, 'Open a room', 'and copy the invite link', openRoom), h('p', null, 'Up to sixteen people. Bots take the empty places and give them back when friends arrive. The code stays on screen, for reading out loud.'))));

  // ---- how to play, in pictures
  const LESSON = [
    ['pack', 'Pack', () => ['Hold ', cap('pack'), '. Longer is denser: powder, packed, ice. Carry five.']], ['wall', 'Build', () => ['Hold ', cap('build'), ' before the fight. One snow wall each a round.']],
    ['throw', 'Throw', () => ['Hold ', cap('throw'), ', let go. Your feet stay put until the ball has gone.']], ['roll', 'Roll', () => [cap('roll'), ' to dodge. Small and fast, not invincible.']],
    ['hit', 'One hit', () => ['And you are out until the next round. Nobody can catch anything.']], ['storm', 'Whiteout', () => [`After ${MATCH.fight} seconds the line opens and the storm comes in.`]],
  ];
  const plates = LESSON.map(([p, t], i) => { const text = h('p'); return { text, el: h('figure', null, h('div.pic', null, art(PLATE[p])), h('figcaption', null, h('b', null, h('i', null, String(i + 1)), t), text)) }; }), keyline = h('p.keyline');
  const cap = a => h('kbd', null, keyName(app, a) || { pack: 'the snowball button', build: 'the wall button', throw: 'the big button', roll: 'The round arrow' }[a] || a);
  const howSheet = sheet('.how', 'How to play', 'Notice 14: conduct in snow', h('div.plates', null, plates.map(p => p.el)), keyline);
  function fillHow() {
    LESSON.forEach(([, , f], i) => plates[i].text.replaceChildren(...f())); const glass = app.input?.device === 'touch';
    keyline.replaceChildren(h('b', null, `Last side standing takes the round. ${['', 'One', 'Two', 'Three', 'Four', 'Five'][MATCH.winRounds] || MATCH.winRounds} rounds take the match.`), ...(glass ? [] : [' ', cap('sprint'), ' run  ', cap('crouch'), ' duck  ', cap('view'), ' first person  ', cap('shoulder'), ' other shoulder  ', cap('scores'), ' scores']));
  }

  // ---- settings
  const pages = { aim: 'Aim', picture: 'Picture', sound: 'Sound', keys: 'Keys' }, tabs = Object.entries(pages).map(([id, t]) => h('button', { type: 'button', role: 'tab', onclick: () => { sound('click'); tab = id; fillSettings(); } }, t)), page = h('div.page', { role: 'tabpanel' });
  const settingsSheet = sheet('.settings', 'Settings', 'Form 22: adjustments', h('div.tabs', { role: 'tablist' }, tabs), page);
  const line = (label, hint, ...c) => h('label.line', null, h('span.label', null, label, hint && h('small', null, hint)), ...c);
  function slide(label, hint, { min, max, step = .01, value, show = v => v, set, log }) {
    const to = v => (log ? Math.log(v) : v), from = v => (log ? Math.exp(v) : +v), out = h('output', null, show(value)), el = h('input', { type: 'range', min: to(min), max: to(max), step: log ? .01 : step, 'aria-label': label }); el.value = to(value);
    const fill = () => el.style.setProperty('--at', ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%'); fill(); el.addEventListener('input', () => { const v = from(el.value); out.textContent = show(v); fill(); set(v); }); return line(label, hint, el, out);
  }
  const flip = (label, hint, value, set) => { const el = h('input', { type: 'checkbox', role: 'switch' }); el.checked = !!value; el.addEventListener('change', () => { sound('toggle'); set(el.checked); }); return line(label, hint, h('span.flip', null, el, h('i'))); };
  const times = v => (+v).toFixed(2) + '×', degrees = v => Math.round(v) + '°', percent = v => Math.round(v * 100) + '%';
  function fillSettings() {
    tabs.forEach((b, i) => { const on = Object.keys(pages)[i] === tab; b.setAttribute('aria-selected', on); b.tabIndex = 0; put.cls(b, 'on', on); });
    const inp = app.input, s = inp?.settings, set = k => v => inp.set(k, v), S = (k, l, t, o) => slide(l, t, { value: s[k], set: set(k), ...o }), F = (k, l, t) => flip(l, t, s[k], set(k)), mine = (k, l, t) => flip(l, t, app.settings[k], v => { saveSetting(app, k, v); if (k === 'calm' && inp) { inp.set('motion', v ? 0 : 1); } });
    const nothing = h('p', null, 'The controls are still under the snow. Try again in a moment.'); let list = [];
    if (tab === 'aim') list = !s ? [nothing] : [S('sens', 'Mouse speed', '', { min: .1, max: 5, log: true, show: times }), S('aimSens', 'While aiming', 'times mouse speed', { min: .2, max: 1.5, show: times }), S('padSens', 'Gamepad speed', '', { min: .2, max: 3, log: true, show: times }), S('touchSens', 'Touch speed', '', { min: .2, max: 3, log: true, show: times }),
      F('invertY', 'Invert up and down'), F('arc', 'Show the arc', 'while aiming'), F('toggleAim', 'Aim: press, not hold'), F('toggleCrouch', 'Crouch: press, not hold'), F('toggleSprint', 'Run: press, not hold'), F('friction', 'Slow down over people', 'gamepad and touch'), F('rumble', 'Rumble'),
      h('div.line.end', null, plain('Put it all back', () => { inp.resetSettings(); fillSettings(); }))];
    if (tab === 'picture') {
      const now = store.get('sbs.quality', 'auto'), choice = ['auto', 'low', 'medium', 'high', 'ultra'].map(q => h('button', { type: 'button', 'aria-pressed': String(q === now), class: q === now ? 'on' : null, onclick: () => { sound('click'); app.setQuality(q); fillSettings(); } }, q[0].toUpperCase() + q.slice(1)));
      list = [h('div.line.wide', null, h('span.label', null, 'Quality', now === 'auto' && h('small', null, `now ${app.engine?.quality || ''}`)), h('div.choice', { role: 'group', 'aria-label': 'Quality' }, choice)),
        ...(s ? [S('fov', 'Field of view', 'over the shoulder', { min: 45, max: 80, step: 1, show: degrees }), S('fovFirst', 'Field of view', 'first person', { min: 55, max: 100, step: 1, show: degrees }), S('motion', 'Camera movement', 'lean and bump', { min: 0, max: 1, show: percent })] : []),
        mine('marks', 'Team shapes', 'triangle for Ember, star for Frost, over everybody in sight'), mine('names', 'Names over your team'), mine('calm', 'Reduced motion', 'no swinging, sliding or shaking'), h('div.line.end', null, plain('Full screen', () => inp?.fullscreen?.()))];
    }
    if (tab === 'sound') { const a = app.audio, V = (b, l, t) => slide(l, t, { min: 0, max: 1, value: a.getVolume(b), show: percent, set: v => a.setVolume(b, v) }); list = !a ? [h('p', null, 'It is very quiet out here. Sound has not loaded.')] : [V('master', 'Everything'), V('effects', 'Snow and boots'), V('voices', 'People', 'mostly complaining'), V('music', 'Music'), flip('Mute', '', a.muted, v => a.setMuted(v))]; }
    if (tab === 'keys') list = !s ? [nothing] : [h('p.hint', null, 'Pick a box, then press what you want there. Esc leaves it alone, Delete empties it. Blue is the gamepad.'), ...inp.ACTIONS.filter(a => !a.fixed).map(a => h('div.line.bind', null, h('span.label', null, a.label), [0, 1, 2].map(i => bindBox(a, i)))), h('div.line.end', null, plain('Put the keys back', () => { inp.resetBinds(); fillSettings(); }))];
    page.className = 'page ' + tab; page.replaceChildren(...list); page.scrollTop = 0;
  }
  function bindBox(a, i) {
    const inp = app.input, pad = i === 2, code = () => inp.binds[a.id][i], text = () => inp.label(code()) || '–', b = h('button.bind', { type: 'button', 'aria-label': `${a.label}, ${pad ? 'gamepad' : i ? 'second key' : 'key'}: ${text()}` }, text()); if (pad) b.classList.add('pad');
    const redo = from => { const top = page.scrollTop, at = [...page.querySelectorAll('.bind button')].indexOf(b); fillSettings(); page.scrollTop = top; page.querySelectorAll('.bind button')[at]?.focus({ preventScroll: true }); if (from) note(`That used to be: ${inp.ACTIONS.find(x => x.id === from)?.label}. It needs a new one.`); };
    // Pressing another button of ours means a change of mind, not "put the left mouse button here"
    const other = e => { if (b.classList.contains('wait') && b.isConnected) { if (e.button || e.target === b || !e.target.closest?.('.menu button, .menu input')) return; inp.capture(null); b.classList.remove('wait'); b.textContent = text(); } window.removeEventListener('mousedown', other, true); };
    b.addEventListener('click', () => { b.textContent = 'Press…'; b.classList.add('wait'); window.addEventListener('mousedown', other, true); inp.capture(c => { if (c === 'Delete' || c === 'Backspace') inp.unbind(a.id, i); const from = c && c !== 'Delete' && c !== 'Backspace' ? inp.bind(a.id, i, c) : null; redo(from); }, pad ? 'pad' : 'keys'); });
    b.addEventListener('blur', () => { if (b.classList.contains('wait') && b.isConnected) { inp.capture(null); b.classList.remove('wait'); b.textContent = text(); } }); return b;
  }

  // ---- the line
  const number = h('b.number'), waitTitle = h('h2'), waitText = h('p'), games = h('b'), others = h('b'), waitFacts = h('dl', null, h('div', null, h('dt', null, 'Games running'), h('dd', null, games)), h('div', null, h('dt', null, 'People waiting'), h('dd', null, others))), waitPic = h('i.pic', null, art(PLATE.pack));
  const practise = sign('.practice', TRAIL.easy, 'Practise meanwhile', 'You keep your place', () => park()), leaveLine = plain('Go back in', () => { sound('back'); app.leave(); });
  const ticket = h('section.ticket', { 'aria-live': 'polite' }, h('div.stub', null, waitTitle, number, waitPic, waitText, waitFacts), h('div.after', null, practise, leaveLine));
  function fillWait() {
    const s = app.session, q = s?.queue, line = !!q; put.cls(ticket, 'queued', line); put.show(number, line); put.show(waitFacts, line); put.show(practise, line); put.show(waitPic, !line);
    if (line) { put.text(waitTitle, 'Your number'); put.text(number, String(q.place)); put.text(waitText, q.place === 1 ? 'You are next. Stay warm.' : `${q.place - 1} ahead of you. The moment a place is free, it is yours.`); put.text(games, `${q.rooms} of ${q.max ?? MAX_ROOMS}`); put.text(others, q.waiting); }
    else { const solo = pending?.mode === 'solo'; put.text(waitTitle, solo ? 'Practice' : pending?.code && !pending.private ? `Room ${pending.code}` : pending?.private ? 'Your own room' : 'Finding you a side'); put.text(waitText, solo ? 'Waking up fifteen bots.' : s?.status === 'moving' ? 'The host left. Somebody else is picking it up.' : pending?.private ? `${copied ? 'The invite link is on your clipboard. ' : ''}Shovelling out a street.` : 'Putting your boots on.'); }
  }

  // ---- time out
  const pauseTitle = h('h2'), pauseText = h('p'), roomCode = h('b'), copyBtn = h('button.plain', { type: 'button', onclick: async () => { const ok = await copyText(roomLink(app.session.room.code)); sound(ok ? 'click' : 'error'); put.text(copyBtn, ok ? 'Link copied' : 'Copy the code by hand'); setTimeout(() => put.text(copyBtn, 'Copy invite link'), 2200); } }, 'Copy invite link'), roomBox = h('div.roombox', { hidden: true }, h('span', null, 'Room code'), roomCode, copyBtn);
  const pauseSheet = h('section.sheet.pausing', { 'aria-label': 'Paused' }, art(SNOWCAP, 'cap'), pauseTitle, pauseText, roomBox, h('nav.signs', null, sign('.play', null, 'Back out there', '', () => resume()), h('div.pair', null, sign('.small', null, 'Settings', '', () => go('settings')), sign('.small', null, 'How to play', '', () => go('how'))), sign('.leave', null, 'Leave the match', '', () => { sound('back'); app.leave(); })));
  function fillPause() { const s = app.session, solo = s?.mode !== 'online', code = s?.room?.private ? s.room.code : ''; put.text(pauseTitle, solo ? 'Time out' : 'Still snowing'); put.text(pauseText, solo ? 'Everybody is standing very still.' : 'The match goes on without you. Be quick.'); put.show(roomBox, !!code); if (code) { put.text(roomCode, code); put.text(copyBtn, 'Copy invite link'); } }

  const chip = h('div.parked', { hidden: true });
  const root = h('div.menu', { hidden: true }, brand, slip, signs, resident, outside, privateSheet, howSheet, settingsSheet, ticket, pauseSheet); ui.append(chip, root);
  const views = { main: [brand, signs, resident, outside], private: [brand, privateSheet], how: [howSheet], settings: [settingsSheet], wait: [brand, ticket], pause: [pauseSheet] }, everything = [...new Set(Object.values(views).flat())];

  // ---------------------------------------------------------------------------------------------- moving about
  const first = () => ({ main: signs.querySelector('.play'), private: joinBtn.disabled ? codeBox : joinBtn, how: howSheet.querySelector('.back'), settings: tabs[Object.keys(pages).indexOf(tab)], wait: leaveLine, pause: pauseSheet.querySelector('.sign') }[screen]);
  function show(id) {
    if (!views[id]) id = 'main'; screen = id; open = true; root.hidden = false; root.dataset.screen = id; root.classList.toggle('over', !!app.playing);
    for (const el of everything) put.show(el, views[id].includes(el)); if (id === 'how') fillHow(); if (id === 'settings') fillSettings(); if (id === 'wait') fillWait(); if (id === 'pause') fillPause(); if (id === 'main') askAround();
    clearInterval(poll); poll = id === 'wait' ? setInterval(fillWait, 200) : 0;
    if (app.input?.device !== 'touch') setTimeout(() => { if (open && screen === id) first()?.focus({ preventScroll: true }); }, 30);
  }
  let poll = 0, pending = null;
  function go(id) { trail.push(screen); note(''); show(id); }
  function back() { app.input?.capture?.(null); if (screen === 'pause') return resume(); if (screen === 'wait') return app.leave(); if (screen === 'main') return; show(trail.pop() || (app.playing ? 'pause' : 'main')); }
  function resume() { hide(); app.paused = false; document.querySelector('#view')?.focus({ preventScroll: true }); }
  function hide() { open = false; screen = ''; trail = []; root.hidden = true; clearInterval(poll); note(''); hero.leave(); }
  function note(text) { put.text(slipText, text || ''); put.show(slip, !!text); clearTimeout(noteT); if (text) noteT = setTimeout(() => put.show(slip, false), 9000); }
  let noteT = 0;
  function start(opts) { pending = opts; trail = []; note(''); if (!opts.private) copied = false; app.play({ ...opts, name, look }); if (!app.playing) show('wait'); }

  document.addEventListener('keydown', e => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') { if (open) { e.preventDefault(); sound('back'); if (document.activeElement === nameBox && screen === 'main') nameBox.blur(); else back(); } else if (app.playing) { e.preventDefault(); sound('open'); app.paused = true; trail = []; show('pause'); } return; }
    if (!open || !/^Arrow/.test(e.key)) return; const f = document.activeElement, typing = f?.matches?.('input[type=text]'), slider = f?.type === 'range', side = /Left|Right/.test(e.key); if (side && (typing || slider)) return;
    const next = neighbour(f, e.key); if (next) { e.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest' }); sound('hover'); } else if (slider || !typing) e.preventDefault();
  });
  // The nearest control in the direction of the arrow.
  function neighbour(f, key) {
    const list = [...root.querySelectorAll('button, input')].filter(x => !x.disabled && x.getClientRects().length), mid = r => [r.left + r.width / 2, r.top + r.height / 2]; if (!list.includes(f)) return first(); if (!list.length) return null;
    const x = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0, y = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0, [ax, ay] = mid(f.getBoundingClientRect()); let best = null, score = Infinity;
    for (const o of list) { if (o === f) continue; const [bx, by] = mid(o.getBoundingClientRect()), dx = bx - ax, dy = by - ay, on = dx * x + dy * y, off = Math.abs(dx * y) + Math.abs(dy * x); if (on < 4) continue; const s = on + off * 2.2; if (s < score) { score = s; best = o; } } return best;
  }
  root.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest('.sign') && !e.relatedTarget?.closest?.('.sign')) sound('hover'); });

  // ---- how busy it is outside. Never asks the live matchmaker from a developer's machine.
  let asked = -1e9;
  async function askAround() {
    const local = Q.get('net') === 'local'; if ((app.LOCAL && !local) || document.hidden || performance.now() - asked < 12000) return; asked = performance.now();
    try { const s = await (await import('./net.js')).status({ local }); if (!s || !Number.isFinite(s.rooms)) return; outside.replaceChildren(h('b', null, `${s.rooms} of ${s.max ?? MAX_ROOMS}`), ' games running, ', h('b', null, String(s.players)), s.players === 1 ? ' person out in it' : ' people out in it', s.waiting ? `, ${s.waiting} in line` : ''); outside.classList.add('known'); } catch { /* the buttons work without it */ }
  }
  setInterval(() => { if (open && screen === 'main') askAround(); }, 15000);

  // ---------------------------------------------------------------------------------------------- practising in line
  let parked = null, parkOffs = [], parkT = 0;
  const lineText = () => { const q = parked?.queue; put.text(chip, q ? (q.place === 1 ? 'You are next in line' : `Number ${q.place} in line`) : 'Your place is ready'); };
  function park() {
    if (!app.session?.queue) return; parked = app.session; app.session = null;               // main.js forgets it, so it will not be closed
    parkOffs = [parked.on('queue', lineText), parked.on('close', why => { unpark(); if (app.playing) app.hud?.tell?.(why, 6); })];
    parkT = setInterval(() => { if (parked?.state?.levelId) adopt(); }, 250); lineText(); chip.hidden = false; start({ mode: 'solo' });
  }
  function unpark() { for (const f of parkOffs) f(); parkOffs = []; clearInterval(parkT); chip.hidden = true; const p = parked; parked = null; return p; }
  function adopt() {
    const p = unpark(); if (!p) return false; sound('queue-found'); pending = { mode: 'online' };
    // A stand-in with its own identity: main.js hooks itself up to a session once, and has already done so with this one.
    const again = new Proxy(p, { get(o, k) { const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; }, set: (o, k, v) => Reflect.set(o, k, v, o) });
    const real = app.mods.session; app.mods.session = { ...real, createSession: async () => again }; app.play({ mode: 'online', name, look }); app.mods.session = real; return true;
  }
  addEventListener('pagehide', () => parked?.leave());

  // ---------------------------------------------------------------------------------------------- you, on the snow
  const hero = { char: null, coming: null, look: '', spot: null, level: null, t: 0, wave: 0, cam: [0, 2, 0, 0, 1, 1, 40], view: null,
    leave() { this.char?.dispose(); this.coming?.dispose(); this.char = this.coming = null; this.look = ''; this.level = null; if (app.freeCam === this.cam) app.freeCam = null; } };
  // Somewhere with room to stand, a clear view past you over the court, and the sun not straight behind you.
  function findSpot(level, world) {
    const { w, l } = level.size, sun = app.engine.sun, sx = sun ? sun.position.x - (sun.target?.position.x || 0) : 0, sz = sun ? sun.position.z - (sun.target?.position.z || 0) : 0, sl = Math.hypot(sx, sz) || 1; let best = null, top = -1e9;
    const free = (x0, y0, z0, x1, y1, z1, r) => { const hit = world?.sweep(x0, y0, z0, x1, y1, z1, r); return hit ? hit.t : 1; };
    for (const side of [-1, 1]) for (let ix = -4; ix <= 4; ix++) for (const back of [3, 4.5, 6.5, 9]) {
      const x = ix / 4 * (w / 2 - 3), z = side * (l / 2 - back), y = world ? world.ground(x, z) : level.height(x, z), foot = level.height(x, z); if (Math.abs(y - foot) > .3) continue;
      let room = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; room += free(x, y + .7, z, x + Math.sin(a) * 1.3, y + .7, z + Math.cos(a) * 1.3, .3); } if (room < 7.9) continue;
      for (let k = -3; k <= 3; k++) {
        const a = (side < 0 ? 0 : Math.PI) + k * .22 - Math.sign(x) * side * .001, dx = Math.sin(a), dz = Math.cos(a), cx = x - dx * 4.2, cz = z - dz * 4.2; if (Math.abs(cx) > w / 2 - .4 || Math.abs(cz) > l / 2 + 1.5) continue; const cy = level.height(cx, cz) + 1.35;
        if (free(cx, cy, cz, x, y + 1.1, z, .3) < 1) continue; let far = 0; for (let j = -4; j <= 4; j++) { const b = a + j * .11; far += free(cx, cy + .1, cz, cx + Math.sin(b) * 34, cy + 1.2, cz + Math.cos(b) * 34, .08); }
        const lit = -(dx * sx + dz * sz) / sl, score = far + (lit > -.35 && lit < .8 ? 2.2 : 0) + lit * .8 - Math.abs(k) * .05; if (score > top) { top = score; best = { x, y, z, a }; }
      }
    }
    return best || { x: 0, y: level.height(0, -l / 2 + 5), z: -l / 2 + 5, a: 0 };
  }
  const heroView = { slot: 0, team: 0, me: true, name: '', x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, act: 'free', actT: 0, charge: 0, crouch: 0, rollX: 0, rollZ: 1, alive: true, surface: 'snow', emote: 0, emoteT: 0, hit: null, bench: null, ammoQ: .7, height: 1.74, view: 0 };
  function update(dt) {
    if (!open || !app.level || app.playing || (app.freeCam && app.freeCam !== hero.cam)) return; hero.t += dt; const lv = app.level;
    if (hero.level !== lv) { hero.level = lv; hero.spot = findSpot(lv, app.world); hero.turn = 0; }
    const make = app.mods?.rig?.createCharacter;
    if (make && hero.look !== look) {            // the old one stays until the new one has arrived
      hero.look = look; hero.coming?.dispose(); const c = hero.coming = make(look, 0, app.engine); c.group.userData.keep = true; c.group.visible = false; app.engine.scene.add(c.group); c.setGround?.((x, z) => app.stage?.snow?.heightAt?.(x, z) ?? app.world?.ground(x, z) ?? lv.height(x, z));
      Promise.resolve(c.ready).then(() => { if (hero.coming !== c) return; hero.char?.dispose(); hero.char = c; hero.coming = null; c.group.visible = true; }, () => { });
    }
    const s = hero.spot, v = heroView, w = innerWidth, hgt = innerHeight, tall = hgt > w * 1.05, calm = app.settings.calm, sway = calm ? 0 : 1, sheetUp = screen === 'how' || screen === 'settings';
    // The camera drifts on a short arc around you; you stand right of the middle, where the paper is not.
    const swing = s.a + Math.sin(hero.t * .11) * .085 * sway, d = (tall ? 6.4 : 4.75) + Math.sin(hero.t * .073) * .16 * sway, cx = s.x - Math.sin(swing) * d, cz = s.z - Math.cos(swing) * d, cy = Math.max(lv.height(cx, cz), s.y - .3) + (tall ? 1.7 : 1.32) + Math.sin(hero.t * .16) * .05 * sway;
    const off = tall || sheetUp ? 0 : (screen === 'private' || screen === 'wait' ? -.21 : -.1) * Math.min(1.35, w / hgt / 1.6), aim = swing - off, up = tall ? -.62 : -.42; c7(hero.cam, cx, cy, cz, cx + Math.sin(aim) * 10, cy + up * 1.6, cz + Math.cos(aim) * 10, tall ? 46 : 36); app.freeCam = hero.cam;
    v.x = s.x; v.y = s.y; v.z = s.z; v.yaw = s.a + Math.PI - .22; v.pitch = 0; v.actT += dt; v.surface = lv.surface ? lv.surface(s.x, s.z) : 'snow';
    const c = hero.char; if (!c) return; c.group.visible = !sheetUp; if (sheetUp) return; if (hero.wave && !hero.coming && hero.look === look) { hero.wave = 0; c.emote?.(any([1, 1, 2])); hero.next = hero.t + 14; } else if (hero.t > (hero.next ||= hero.t + 9) && !calm) { hero.next = hero.t + 12 + Math.random() * 10; c.emote?.(any([1, 2, 3])); }
    c.update(dt, v);
  }
  const c7 = (a, ...v) => { for (let i = 0; i < 7; i++) a[i] = v[i]; };

  // ---------------------------------------------------------------------------------------------- for main.js
  wear(look, true); const invited = tidyCode(Q.get('join')); let greeted = false;
  return {
    root, get screen() { return screen; }, park, adopt, get parked() { return parked; }, hero,
    show(id = 'main', message) {
      trail = []; app.paused = false; if (parked && id === 'main') { if (parked.queue || parked.state) { adopt(); show('wait'); return; } unpark()?.leave(); }
      if (!greeted && id === 'main') { greeted = true; if (invited.length === 5) { codeBox.value = invited; joinBtn.disabled = false; summons.hidden = false; show('private'); return; } }
      const again = id === 'main' && message && pending?.code && !pending.private; pending = null;                 // a code that did not work: back to the box, not to the street
      show(again ? 'private' : views[id] ? id : 'main'); note(message);
    },
    hide, update,
  };
}
