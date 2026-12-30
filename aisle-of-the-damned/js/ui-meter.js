// The damage and healing meter (Tim: "a DPS and a heal per second meter, and you can swap between the two on a tab", "to the
// right of your chat and to the left of your action bar"). What it shows is counted in js/meter.js; here is the panel and its place.
//
// Its place (place(), twice a second):  slot   between the chat and the action bar, standing on the same line. Where they nearly
//                                              touch, the chat gives up some of its width (never under CHAT.least).
//                                       over   no room for that: on top of the chat's right end, as many rows as fit
//                                       free   where the player dragged it, by its head (js/ui-layout.js keeps the place)
// Folded it is only its head. On a phone it starts folded, and is not there at all when even the head has no room.
// The tab, folded or not, and the switch in Settings are remembered (js/ui-prefs.js).
import * as Prefs from './ui-prefs.js';
import * as Layout from './ui-layout.js';
import { short } from './ui-format.js';

const WIDE = { least: 132, good: 150, most: 190, over: 160, folded: 88 }, CHAT = { least: 280, good: 350 }, GAP = 6, ROWS = 6, FOOT = 10;      // interface pixels, as css/meter.css has them
const TABS = [['damage', 'DPS', 'Damage per second'], ['healing', 'HPS', 'Healing per second']], INDOORS = new Set(['shop', 'visit', 'loft', 'yard', 'title']);
// what it keeps clear of when it stands on the chat
const BLOCKS = '#me, #me-auras, #party, #shopbar, #pvp-warning, #pvp-nearby, #targetframe, #target-auras, #questarrow, #encounter, #dunjobs, #tracker, #topright, #tipcard, #actionbar, #btn-attack, #petbar, #menubar, #btn-orders';
const media = q => globalThis.matchMedia?.(q) || { matches: false }, small = media('(max-width: 680px), (max-height: 510px)'), touch = media('(pointer: coarse)');      // tests load this without a browser
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rate = n => (n == null ? '–' : !n ? '0' : n >= 1000 ? short(Math.round(n)) : n >= 100 ? String(Math.round(n)) : n.toFixed(1)), clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let G = null, o = null, box = null, head = null, body = null, time = null, foldBtn = null, tabs = [], rows = [], list = [];
let drawn = '', drawAt = 0, placeAt = 0, take = 0, room = 0, mode = '', latch = '', seen = '', tipKey = null, draws = 0;

/** init({ G, showTip, hideTip }) */
export function init(opts) {
  o = opts; ({ G } = o);
  box = document.createElement('section'); box.id = 'meter'; box.hidden = true; box.setAttribute('aria-label', 'Damage and healing');
  box.innerHTML = `<div class="mhead"><div role="tablist">${TABS.map(([id, name, long]) => `<button type="button" role="tab" data-tab="${id}" aria-label="${long}">${name}</button>`).join('')}</div><span class="mtime"></span><button type="button" class="mfold"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 3h9M1.5 6h6.5M1.5 9h4"/></svg><b>Meter</b></button></div><div class="mrows"></div>`;
  document.getElementById('chat').after(box);
  [head, body] = box.children; time = head.querySelector('.mtime'); foldBtn = head.querySelector('.mfold'); tabs = [...head.querySelectorAll('[data-tab]')];
  for (const b of tabs) { b.onclick = ev => { if (ev.detail) b.blur(); Prefs.set('meterTab', b.dataset.tab); refresh(); }; b.onpointerenter = ev => ev.pointerType !== 'touch' && o.showTip?.(ev, about(b.dataset.tab), { foot: 'meter' }); b.onpointerleave = () => o.hideTip?.(); }
  foldBtn.onclick = ev => { if (ev.detail) foldBtn.blur(); Prefs.set(openKey(), !open()); latch = ''; refresh(); };
  Prefs.onChange(k => { if (k === 'meter') refresh(); }); Layout.onChange(id => { if (box.hidden && !Prefs.get('meter')) return; if (id === null || id === 'meter') { latch = ''; if (!box.hidden) place(); } });
  handle();
}
// Its head is the handle: a press that moves more than a few pixels drags it, any other is still a click on what is there.
function handle() {
  let d = null, dragged = false;
  head.addEventListener('pointerdown', ev => { if (ev.button !== 0) return; const r = box.getBoundingClientRect(); dragged = false; d = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, l: r.left, t: r.top }; });
  addEventListener('pointermove', ev => {
    if (!d || ev.pointerId !== d.id) return; const dx = ev.clientX - d.x, dy = ev.clientY - d.y; if (!dragged && Math.hypot(dx, dy) < 5) return;
    if (!dragged) { dragged = true; box.classList.add('dragging'); o.hideTip?.(); try { head.setPointerCapture(d.id); } catch { } }
    const s = Prefs.ui.scale || 1, r = box.getBoundingClientRect(), W = innerWidth, H = innerHeight; Layout.set('meter', { x: Layout.inside((d.l + dx) / s, r.width / s, W / s) / (W / s), y: Layout.inside((d.t + dy) / s, r.height / s, H / s) / (H / s) });
  });
  const end = ev => { if (d && ev.pointerId === d.id) { d = null; box.classList.remove('dragging'); setTimeout(() => { dragged = false; }); } }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  head.addEventListener('click', ev => { if (dragged) { ev.stopPropagation(); ev.preventDefault(); } }, true);
}
const openKey = () => (small.matches ? 'meterOpenSmall' : 'meterOpen'), open = () => !!Prefs.get(openKey()), tab = () => (Prefs.get('meterTab') === 'healing' ? 'healing' : 'damage');
function refresh() { drawn = ''; drawAt = placeAt = 0; sync(); }

function about(what) {
  const M = G.meter, state = M.on ? 'This fight' : M.secs() ? 'The last fight' : 'No fight yet';
  return [{ text: TABS.find(t => t[0] === what)[2], color: '#ffd36b' }, { text: `${state}${M.secs() ? ' · ' + clock(M.secs(what)) : ''}`, color: '#ccc' },
    { text: what === 'healing' ? 'Health really given back; what goes over the top is left out.' : 'Every blow and burn as you see it over the enemy.', cls: 'desc' }, { text: 'Pets count for their owner. A fight is over 5 s after the last blow and stays here until the next one.', cls: 'dim' }];
}
function tell(ev, key) {
  const M = G.meter, one = what => M.list(what).find(r => r.key === key), d = one('damage'), h = one('healing'); if (!d) return;
  tipKey = key;
  const line = r => (r.total == null ? 'not known' : `${short(Math.round(r.total))} · ${rate(r.per)} a second · ${Math.round(r.part * 100)}%`);
  o.showTip?.(ev, [{ text: d.name, color: '#ffd36b' }, { row: ['Damage', line(d)] }, { row: ['Healing', line(h)] }, ...(d.total == null ? [{ text: 'Their game only tells yours what they do inside a dungeon you share.', cls: 'dim' }] : [])], { foot: M.on ? 'this fight' : 'last fight' });
}

function draw() {
  const M = G.meter, what = tab(), isOpen = !box.classList.contains('folded');
  draws++;
  for (const b of tabs) { const on = b.dataset.tab === what; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  box.dataset.tab = what; box.classList.toggle('live', M.on);
  const t = M.secs(what) ? clock(M.secs(what)) : ''; if (time.textContent !== t) time.textContent = t;
  foldBtn.setAttribute('aria-expanded', String(isOpen)); foldBtn.dataset.tip = isOpen ? 'Fold the meter away' : 'Damage and healing per second'; foldBtn.setAttribute('aria-label', foldBtn.dataset.tip);
  if (!isOpen) return;
  list = M.list(what); const n = Math.min(list.length, room), show = list.slice(0, n), mine = list.find(r => r.me);
  if (n && mine && !show.includes(mine)) show[n - 1] = mine;             // your own row is always there
  while (rows.length < n) {
    const e = document.createElement('div'); e.className = 'mrow'; e.innerHTML = '<i></i><span></span><small></small><b></b>'; body.append(e); const r = { e, bar: e.children[0], name: e.children[1], total: e.children[2], per: e.children[3], was: {} };
    e.onpointerenter = ev => tell(ev, r.key); e.onpointerleave = () => { tipKey = null; o.hideTip?.(); }; rows.push(r);
  }
  const top = show[0]?.total || 0;
  rows.forEach((r, i) => {
    const s = show[i]; if (r.e.hidden !== !s) r.e.hidden = !s; if (!s) return;
    const w = r.was, set = (k, v, f) => { if (w[k] !== v) { w[k] = v; f(v); } }; r.key = s.key;
    set('name', s.name, v => { r.name.textContent = v; }); set('per', rate(s.per), v => { r.per.textContent = v; }); set('total', s.total ? short(Math.round(s.total)) : '', v => { r.total.textContent = v; });
    set('bar', top && s.total ? (100 * s.total / top).toFixed(1) : '0', v => { r.bar.style.width = v + '%'; }); set('me', s.me, v => r.e.classList.toggle('me', v)); set('none', s.total == null, v => r.e.classList.toggle('none', v));
  });
}

// ---------------------------------------------------------------- where it stands
function chatGives(n) {
  if (n === take) return; take = n;
  const hud = document.getElementById('hud'), log = document.getElementById('log'); hud.classList.toggle('metered', n > 0); hud.style.setProperty('--metertake', n + 'px'); if (log) log.scrollTop = log.scrollHeight;
}
const touches = (a, b) => a.right + 4 > b.left && a.left - 4 < b.right && a.bottom + 4 > b.top && a.top - 4 < b.bottom;
function hide(yes) { if (box.hidden !== yes) box.hidden = yes; }
function stand(m, left, bottom, width, n, folded) {
  hide(false); room = n; mode = m;
  const s = `${m}|${Math.round(left)}|${Math.round(bottom)}|${Math.round(width)}|${folded}|${n}`; if (s === box._at) return; box._at = s; drawn = '';
  box.style.left = Math.round(left) + 'px'; box.style.bottom = Math.round(bottom) + 'px'; box.style.width = folded ? '' : Math.round(width) + 'px';
  box.classList.toggle('folded', folded); box.classList.toggle('thin', width < WIDE.over);
}
function place() {
  const ui = Prefs.ui.scale || 1, W = innerWidth / ui, H = innerHeight / ui, HEAD = touch.matches ? 38 : 25, ROW = touch.matches ? 21 : 18, PAD = 5;
  const rect = e => { const r = e?.getBoundingClientRect(); return r && r.width > 2 && r.height > 2 ? { l: r.left / ui, r: r.right / ui, t: r.top / ui, b: r.bottom / ui } : null; }, one = s => rect(document.querySelector(s));
  const chat = one('#chat'), bar = one('#actionbar'); if (!chat || !bar || bar.r - bar.l < 100) { chatGives(0); return hide(true); }
  const spot = Layout.at('meter');
  if (spot) {      // it stands where it was put; the rows go down from its head, and it moves up when they would leave the screen
    const fold = !open(), n = fold ? 0 : Math.max(1, Math.min(ROWS, G.meter.list().length, Math.floor((H - HEAD - PAD - 2 * Layout.EDGE) / ROW))), w = fold ? WIDE.folded : WIDE.most, h = fold ? HEAD : HEAD + PAD + n * ROW - 2;
    chatGives(0); latch = ''; return stand('free', Layout.inside(spot.x * W, w, W), H - h - Layout.inside(spot.y * H, h, H), w, n, fold);
  }
  const isOpen = open(), size = [innerWidth, innerHeight, ui].join(), pet = one('#petbar'), key = size + !!pet, n = Math.min(ROWS, Math.max(1, G.meter.list().length));
  if (seen !== size) { seen = size; latch = mode = ''; chatGives(0); return hide(true); }      // the window changed: the bar settles first (ui-attack.js), half a second
  if (!small.matches && chat.b > bar.t && !Layout.moved('chat') && !Layout.moved('bar')) {
    const full = chat.r - chat.l + take, free = bar.l - chat.l - 2 * GAP; let w = Math.min(WIDE.most, free - full);
    if (!isOpen) { if (w >= WIDE.folded) { chatGives(0); return stand('slot', chat.l + full + GAP, FOOT, WIDE.folded, 0, true); } }
    else if (latch !== key) {
      if (w < WIDE.good) w = Math.min(WIDE.good, Math.max(WIDE.least, free - CHAT.good));
      const left = Math.min(full, free - w), x = chat.l + left + GAP, high = pet && pet.l < x + w + GAP ? H - pet.b - GAP - FOOT : 400, fit = Math.min(n, Math.floor((high - HEAD - PAD) / ROW));
      if (left >= CHAT.least - (mode === 'slot' ? 8 : 0) && fit >= 1) { chatGives(Math.ceil(full - left)); return stand('slot', x, FOOT, w, fit, false); }
      latch = key;      // the bar may spread out when the chat gives way, and then there is no room after all: settled for this window size, or the two would take turns
    }
  }
  chatGives(0);
  const blocks = [...document.querySelectorAll(BLOCKS)].map(rect).filter(Boolean), up = parseFloat(getComputedStyle(document.getElementById('hud')).getPropertyValue('--itemrow')) || 0, cast = one('#castbar'), c = one('#chat') || chat;
  blocks.push({ l: W / 2 - 170, r: W / 2 + 170, t: Math.min(cast ? cast.t - 44 : H, H - (document.querySelector('#hud.haspet') ? (small.matches ? 232 : 214) : 164) - up), b: H });      // the cast bar and the prompt come and go here
  const party = one('#party'), w = isOpen ? WIDE.over : WIDE.folded; let best = null;
  for (const x of [c.r - w, party ? Math.max(c.r - w, party.r + GAP) : c.r - w]) {
    if (x < GAP || x + w > W - GAP) continue;
    const near = blocks.filter(b => b.l < x + w + 2 && b.r > x - 2); let y = c.t - GAP;
    for (let i = 0; i < 4; i++) for (const b of near) if (b.t < y + 2 && b.b > y - HEAD) y = b.t - GAP;
    if (y < c.t - 200) continue;      // large letters and a full group: it may stand higher, above the cast bar's place
    const high = y - Math.max(0, ...near.filter(b => b.b <= y - HEAD + 1).map(b => b.b)) - GAP, fit = isOpen ? Math.min(n, Math.floor((high - HEAD - PAD) / ROW)) : 0;
    if (high >= HEAD && (!best || fit > best.fit)) best = { x, y, fit };
  }
  if (!best && Layout.moved('chat') && c.b + GAP + HEAD + PAD + ROW * n < H) best = { x: Math.max(GAP, c.r - w), y: c.b + GAP + HEAD + (isOpen ? PAD + ROW * n : 0), fit: isOpen ? n : 0 };      // the chat stands at the top: under it
  if (!best) return hide(true);
  const folded = best.fit < 1; stand('over', folded ? best.x + w - WIDE.folded : best.x, H - best.y, folded ? WIDE.folded : w, folded ? 0 : best.fit, folded);
}

/** Called with the HUD (10 times a second). It draws only when a number changed, twice a second at the most. */
export function sync(now = performance.now()) {
  if (!box || !G.meter) return;
  if (!Prefs.get('meter') || !G.hero || !G.char || INDOORS.has(G.mode) || G.pvp?.active || document.getElementById('hud').classList.contains('hidden')) { if (!box.hidden) { hide(true); chatGives(0); placeAt = 0; } return; }
  const chat = document.getElementById('chat');
  if (chat.classList.contains('active')) {                 // the open chat is wider and taller: whatever stands there makes way
    if (!box.hidden && touches(chat.getBoundingClientRect(), box.getBoundingClientRect())) { hide(true); placeAt = 0; }
    if (box.hidden) return;
  } else if (now >= placeAt) { placeAt = now + 500; place(); }
  if (box.hidden) return;
  const sig = `${G.meter.rev}|${G.meter.on}|${tab()}|${G.party.map(p => p.id + p.name).join()}`;
  if (sig === drawn || (now < drawAt && drawn && G.meter.on)) return;
  drawn = sig; drawAt = now + 500; draw();
}
/** How much of its width the chat gives up for it, in interface pixels. */
export const taken = () => take;
/** For tests: what it shows. */
export const state = () => ({ shown: !box.hidden, mode, tab: tab(), folded: box.classList.contains('folded'), take, draws, time: time.textContent, live: box.classList.contains('live'), rows: rows.filter(r => !r.e.hidden).map(r => ({ name: r.name.textContent, per: r.per.textContent, total: r.total.textContent, bar: parseFloat(r.bar.style.width) || 0 })) });
