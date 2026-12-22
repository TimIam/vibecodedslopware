// The Endgame is We: the page. Title, lobby, the two-player session, the store, the cutscenes and the frame loop. The
// rules are world.js run by session.js; the picture is the 3D game's renderer (render3d.js here), always drawn as this
// page's own player sees it: g.who is only ever anything but 0 inside asMe().
import * as W from './world.js';
import { newWorld, createSession, pack, unpack, DT } from './session.js';
import { createBot, botShop } from './bot.js';
import { duoReady } from './pair.js';
import { lastLevel, CAMPAIGN } from './levels/index.js';
import { openRoom, openQueue, newCode, cleanCode } from './net.js';
import { createAnime, portrait, loadTwin } from './anime.js';
import { createTitle } from './title.js';
import { createTheme } from './theme.js';
import { flat, FONTS } from './looks.js';
import { mine, STYLES, styleName, setPartner, cur } from './partner.js';
import { createRenderer3D } from './render3d.js';
import { loadAssets, prepareStyle } from '/the-endgame-is-3d/js/assets3d.js';
import { style } from '/the-endgame-is-3d/js/style3d.js';
import * as moonHud from '/the-endgame-is-3d/js/hud.js';
import * as storyHud from '/the-endgame-is-3d/js/storybookHud.js';
import { createAudio } from '/the-endgame-is-me/js/audio.js';
import { controls, keyAction, keyName, poll, hit, held, stick, dpad, setMode, bindKey, resetKeys, SLOTS } from '/the-endgame-is-me/js/controls.js';

const $ = id => document.getElementById(id), root = document.documentElement, { W: VW, H: VH } = W;
const q = new URLSearchParams(location.search), F = flat(mine), art = style === 'storybook' ? storyHud : moonHud;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, fmt = n => Math.floor(n).toLocaleString('en-US');
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} };
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONTS; document.head.append(l);
  for (const k of ['ink', 'paper', 'hot', 'a', 'b', 'panel']) root.style.setProperty('--' + k, F[k]); root.style.setProperty('--font', `"${F.font}"`); }

const view = $('view'), hud = $('hud'), film = $('film'), out = hud.getContext('2d'), fc = film.getContext('2d');
let R; try { R = createRenderer3D(view, { quality: q.get('q') || undefined }); } catch (e) { $('nogl').hidden = false; $('load').hidden = true; throw e; }
const audio = createAudio(), theme = createTheme(audio);
const sfx = n => audio.play({ bossdown: 'pinned', smooch: 'coin', lovefull: 'rez', duo: 'roar', duoblast: 'titleBoom', objection: 'horn', gate: 'rise', lamp: 'haste', cage: 'clatter', cowunlock: 'moo', gift: 'loot', retry: 'newmap', won: 'clear', over: 'bossdie', shake: 'shake' }[n] || n);

// ------------------------------------------------------------------------------------------------ who I am

const LOOK = 'bosshours.look.v1', NAME = 'bosshours.name.v1', SAVE = 'endgamewe.save.v1';   // (the look and the name are the first game's: the same boss)
const cleanName = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 .,!?:\-+/'"()*%#<>=[\]_]/g, '').slice(0, 26);
function cleanLook(l) { const o = {}; for (const k in W.LOOKS) { const n = l?.[k]; o[k] = Number.isInteger(n) && n >= 0 && n < W.LOOKS[k].length ? n : 0; } o.fur = typeof l?.fur === 'string' && /^#[0-9a-f]{6}$/i.test(l.fur) ? l.fur : null; o.cow = l?.cow === true; return o; }
let look = cleanLook(get(LOOK, {})), name = ''; try { name = cleanName(localStorage.getItem(NAME)); } catch {}
const anyName = not => { let n; do n = W.BOSS_NAMES[Math.floor(Math.random() * W.BOSS_NAMES.length)]; while (n === not || n.length > 22); return n; };
if (!name.trim()) { name = anyName(); put(NAME, name); }
let calm = get('bosshours.calm', 0) == 1;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; if (reduced) calm = true;

// ------------------------------------------------------------------------------------------------ state

let mode = 'load', S = null, me = 0, panel = null, room = null, queue = null, link = null, peer = null, botMate = null, drop = 0;
let level = null, levelOk = false, loadingLevel = null, demo = null, wantHold = null, sentSeen = null, paused = false, lastUi = '', said = [], creditsAt = 0;
const keys = new Set(), press = {}, mouse = { x: VW / 2, y: VH / 2, l: false, moved: false }, aim = { x: 0, y: 0 };
const title = createTitle({ styleId: mine, onSound: n => audio.play(n), calm }), anime = createAnime({ R, me: () => me, styleId: mine, onLine: sh => { if (sh.fx === 'impact') audio.play('titleThud'); else if (sh.kiss) setTimeout(() => audio.play('coin'), 1900); else if (sh.cut) audio.play('menuMove'); } });
const G = () => S?.g || null, asMe = f => { const g = G(); if (!g) return; const w = g.who; g.who = me; try { return f(g); } finally { g.who = w; } };
const MUSIC = { booked: 1, orchard: 3, tunnel: 5, lighthouse: 4, wedding: 6, distance: 2, retreat: 4, breakup: 5, merger: 6, altar: 7 };
function music(g) { if (!g) { audio.stopMusic(); return; } g.map.level.secret ? audio.setStage('secret', 5) : audio.setStage(MUSIC[g.map.level.id] || 1, g.map.n); }

let binding = null;   // the action whose new key is being waited for
function show(id) {
  panel = id; binding = null; for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id;
  root.classList.toggle('play', mode === 'play' && !id);
  if (id) { keys.clear(); mouse.l = false; if (id !== 'menu') $(id).querySelector('button:not([hidden]):not(:disabled), input')?.focus({ preventScroll: true }); } else if (mode === 'play') view.focus({ preventScroll: true });
}

// ------------------------------------------------------------------------------------------------ title and its scene

// behind the title: two bots at work on level one, the second in somebody else's graphics
function startDemo() {
  const other = STYLES.filter(s => s !== mine), st = other[Math.floor(Math.random() * other.length)];
  setPartner(st); me = 0;
  const g = newWorld((Math.random() * 1e9) | 0, [look, randomLook()], ['', ''], {}); g.hold = null;
  demo = { g, bot: createBot(1), t: 0 };
}
const randomLook = () => cleanLook(Object.fromEntries(Object.keys(W.LOOKS).map(k => [k, k === 'legs' ? Math.floor(Math.random() * 3) : Math.floor(Math.random() * Math.min(4, W.LOOKS[k].length))])));
function toTitle(fast) {
  end(); mode = 'title'; anime.stop(); wantHold = null; startDemo(); if (fast) title.skip();
  document.title = 'The Endgame is We'; audio.setCombat(false); audio.stopMusic(); theme.play('sweet'); $('mate').hidden = true; $('skip').hidden = true; $('lines').hidden = true; $('touch').hidden = true;
  show(title.done ? 'menu' : null);
}
function end() { S = null; botMate = null; peer = null; link = null; paused = false; level = null; levelOk = false; loadingLevel = null; clearTimeout(drop); drop = 0; if (room) { room.leave(); room = null; } if (queue) { queue.leave(); queue = null; } if (location.search.includes('join=')) history.replaceState(null, '', location.pathname); }

// ------------------------------------------------------------------------------------------------ playing

function begin(g, o) {
  demo = null; mode = 'play'; me = o.me; S = createSession({ g, me, host: o.host, link: o.link, partner: o.partner, onState: () => { lastUi = ''; } });
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__we.S = S;
  audio.unlock(); theme.stop(); said = []; creditsAt = 0; sentSeen = null; wantHold = null; $('mate').hidden = false; $('lines').hidden = false; $('touch').hidden = !matchMedia('(pointer:coarse)').matches; lastUi = ''; askedAt = performance.now() - 1000; show(null);
}
// a saved run is this player's kit first, the partner's second, whichever of them hosted
function save() {
  const g = G(); if (!g || !g.check || g.map.level.secret) return; const c = g.check, k = i => c.kits[i];
  put(SAVE, { v: 1, n: c.n || 6, kits: [k(me), k(1 - me)], score: c.score, ng: g.ng || 0, foundCow: !!g.foundCow, mate: g.kits[1 - me].boss.name });
}
function savedRun() { const s = get(SAVE, null); return s && s.v === 1 && s.n >= 1 && s.n <= lastLevel() && Array.isArray(s.kits) && s.kits.length === 2 && (s.n > 1 || s.ng) ? s : null; }
function world(them, from) {   // the host's: me first, them second
  const kit = k => ({ owned: k.owned, lvl: k.lvl, slots: k.slots, points: k.points, hp: k.hp });
  const g = newWorld((Math.random() * 2 ** 32) >>> 0, [look, them.look], [name, them.name === name ? them.name.slice(0, 22) + ' II' : them.name], from ? { level: from.n, kits: from.kits.map(kit), ng: from.ng, foundCow: from.foundCow } : {});
  if (from) g.score = from.score || 0; return g;
}
function solo(from) {
  const st = STYLES.filter(s => s !== mine), them = { look: randomLook(), name: anyName(name), style: st[Math.floor(Math.random() * st.length)] };
  setPartner(them.style); peer = them; begin(world(them, from), { me: 0, host: true, partner: mate() });
}
function mate() {   // the bot, and what it does when nobody is fighting
  const bot = createBot(1.05), f = (g, who) => { const w = g.who; g.who = who; const i = bot(g, who); g.who = w; return i; };
  let wait = 0;
  f.commands = (g, who) => {
    if (g.hold && !g.hold.ok[who]) return [['seen', g.hold.id]];
    if (g.over && !g.ready[who]) return [['retry']];
    if (!g.store || g.ready[who] || ++wait % 20) return [];
    const w = g.who; g.who = who; const c = botShop(W, g, who); g.who = w; return [c || ['ready']];
  };
  botMate = f; return f;
}

// ---- online

const HI = 1;
function hello() { if (room && link) room.send('hi', { v: HI, look, name, style: mine }, link); }
async function openLobby(code, quick) {
  $('joinErr').textContent = '';
  lobby('Finding the room...', code); 
  let r; try { r = await openRoom(code, name); } catch (e) { toTitle(true); show('joinBox'); $('joinErr').textContent = e.message || 'Could not get online.'; return; }
  if (panel !== 'lobby') { r.leave(); return; }
  room = r; r.quick = quick; const since = performance.now(); let again = 0;
  const seen = () => {
    if (room !== r) return;
    const others = [...r.members.keys()].filter(id => id !== r.me).sort((a, b) => r.members.get(a).jt - r.members.get(b).jt), all = [...r.members.values()].sort((a, b) => a.jt - b.jt);
    if (all.findIndex(m => m.id === r.me) > 1) {   // full: but a player who has just reloaded is counted twice until their old line is let go
      if (performance.now() - since < 8000) { $('lobbyNote').textContent = 'Finding your place...'; clearTimeout(again); again = setTimeout(seen, 500); return; }
      toTitle(true); show('joinBox'); $('joinErr').textContent = 'That room already has two bosses in it.'; return; }
    const id = others[0] || null;
    if (id !== link) { const had = link; link = id; if (id) { if (S && had) away();   /* (back on a new line before the old one was let go: they did leave) */ if (room !== r) return; hello(); if (S) back(); } else if (had) { if (S) away(); else peer = null; } }
    drawLobby();
  };
  r.on('members', seen); r.on('host', seen); r.on('down', () => { if (S) away(); else { toTitle(true); show('joinBox'); $('joinErr').textContent = 'The connection dropped.'; } });
  r.on('msg', (k, d, from) => {
    if (room !== r || from !== link) return;
    if (k === 'hi') {
      const had = peer; peer = { look: cleanLook(d?.look), name: cleanName(d?.name).trim() || 'THE BOSS', style: STYLES.includes(d?.style) ? d.style : 'storybook', v: d?.v };
      setPartner(peer.style); if (!d.re) r.send('hi', { v: HI, look, name, style: mine, re: 1 }, link);
      if (!had) audio.play('rez'); if (S && !S.host) return; if (S && S.away) returned(); drawLobby();
    } else if (k === 'go') {   // (the other one hosts; the world follows)
      if (S && !S.host) return; const g = S ? S.g : null; begin(g, { me: d?.me === 0 ? 0 : 1, host: false, link: lineTo() });
    } else if (k === 'pz') setPause(!!d?.on, true);
    else if (k === 'bye') { peer = null; }
    else S?.receive(k, d);
  });
  seen(); drawLobby();
}
const lineTo = () => ({ fast: (k, d) => { if (room && link) room.fast(k, d, link); }, send: (k, d) => { if (room && link) room.big(k, d, link); } });
function startOnline(from) {
  if (!room || !link || !peer || !room.isHost) return;
  room.send('go', { me: 1 }, link); begin(world(peer, from), { me: 0, host: true, link: lineTo() }); S.needState = true;
}
// the other player's line went: hold everything a moment, then offer a bot
function away() {
  if (!S || S.gone) return; S.gone = true; if (!S.host) { if (!S.g) { toTitle(true); return; } S.takeOver(); S.paused = paused; } S.away = true;
  $('goneHead').textContent = `${G().kits[1 - me].boss.name} has gone`; $('goneNote').textContent = room ? `They can come straight back with the code ${room.code}. The world is waiting for them.` : 'The line dropped.'; show('gone');
}
function back() { /* their hello brings them the world (returned) */ }
function returned() { if (!S) return; S.gone = false; S.host = true; room.send('go', { me: 1 - me }, link); S.peerBack(); lastUi = ''; show(null); }
function useBot() { if (!S) return; const g = G(); if (room) { room.leave(); room = null; } link = null; begin(g, { me, host: true, partner: mate() }); S.away = false; }
const ASIDE = new Set(['paused', 'sound', 'how', 'keys', 'gfx']);   // the pause menu and what opens from it
function setPause(on, theirs) { if (!S || !G()) return; paused = on; if (S.host) S.paused = on; if (!theirs && room && link) room.send('pz', { on }, link); $('pauseNote').textContent = theirs ? 'Your partner needs a minute.' : room ? 'Paused for both of you.' : 'The heroes are also having a sandwich.'; lastUi = ''; if (on) show('paused'); else if (ASIDE.has(panel)) show(null); }

// ------------------------------------------------------------------------------------------------ menus

let lobbyCode = '';
function lobby(note, code) { lobbyCode = code || ''; peer = null; link = null; show('lobby'); $('lobbyNote').textContent = note; drawLobby(); }
function drawLobby() {
  if (panel !== 'lobby') return;
  const host = room?.isHost, sv = savedRun();
  $('lobbyHead').textContent = peer ? 'It is a match' : queue ? 'Looking for somebody' : 'Waiting for your partner';
  $('nameMe').textContent = name; $('styleMe').textContent = styleName(mine); $('nameYou').textContent = peer ? peer.name : '?'; $('styleYou').textContent = peer ? styleName(peer.style) : '';
  const y = flat(peer?.style || 'real').sky; root.style.setProperty('--sa', F.sky[0]); root.style.setProperty('--sb', F.sky[1]); root.style.setProperty('--ya', y[0]); root.style.setProperty('--yb', y[1]);
  $('lobbyHeart').classList.toggle('on', !!peer); $('invite').hidden = !lobbyCode || !!queue || !!peer; $('roomCode').textContent = lobbyCode;
  $('begin').hidden = !(peer && host); $('resume').hidden = !(peer && host && sv); if (sv) $('resume').textContent = `Carry on from episode ${sv.n}`; $('begin').textContent = sv ? 'Start from episode 1' : 'Begin';
  if (room) $('lobbyNote').textContent = !peer ? 'Send them the link, or read them the code.' : peer.v !== HI ? 'One of you has an older copy of the game. Reload both pages.' : host ? 'Ready when you are.' : `Waiting for ${peer.name} to start.`;
}
function stylesUi() {
  $('styles').innerHTML = $('styles2').innerHTML = STYLES.map(s => `<button type="button" role="radio" aria-checked="${s === mine}" data-style="${s}" style="--c1:${flat(s).a};font-family:'${flat(s).font}',sans-serif;color:${flat(s).ink}">${styleName(s)}</button>`).join('');
  const label = { head: 'Head', horns: 'Horns', neck: 'Neck', back: 'Back', tail: 'Tail', limbs: 'Limbs', legs: 'Legs' };
  $('parts').innerHTML = Object.keys(label).map(k => `<div class="part"><b>${label[k]}</b><button type="button" class="quiet" data-part="${k}" data-d="-1" aria-label="Previous ${label[k]}">&lt;</button><span>${W.LOOKS[k][look[k]]}</span><button type="button" class="quiet" data-part="${k}" data-d="1" aria-label="Next ${label[k]}">&gt;</button></div>`).join('');
  $('name').value = name; if (look.fur) $('fur').value = look.fur;
}
function drawStore() {
  asMe(g => {
    const mateI = 1 - me, rd = g.ready[me], heal = W.healOffer(g);
    $('points').textContent = fmt(g.points); $('mateLoot').textContent = `${g.kits[mateI].boss.name} has ${fmt(g.kits[mateI].points)}`;
    $('abils').innerHTML = W.ABILITIES.map(it => { const o = W.abilityOffer(g, it.id), cost = o.owned || it.passive ? o.upCost : o.buyCost, act = o.owned || it.passive ? 'up' : 'buy';
      return `<button type="button" class="abil${o.owned ? ' own' : ''}${cost == null ? ' max' : ''}" data-act="${act}" data-id="${it.id}" ${rd || cost == null || cost > g.points ? 'disabled' : ''}>${art.icon(it.id)}<b>${it.name}${o.lvl ? ' ' + '\u2022'.repeat(o.lvl) : ''}</b><em>${cost == null ? 'Done' : (act === 'buy' ? 'Learn ' : 'Mutate ') + fmt(cost)}</em><span>${o.owned && cost != null ? o.upText : it.desc}</span></button>`; }).join('');
    const own = [...g.owned].filter(id => id !== 'swipe' && id !== 'roar' && !W.ABILITIES.find(a => a.id === id)?.passive);
    $('slots').innerHTML = [1, 2, 3, 4].map(i => `<label>${W.SLOT_KEYS[i]} <select data-slot="${i}" ${rd ? 'disabled' : ''}><option value="">empty</option>${own.map(id => `<option value="${id}" ${g.slots[i] === id ? 'selected' : ''}>${W.ABILITIES.find(a => a.id === id).name}</option>`).join('')}</select></label>`).join('');
    $('heal').disabled = rd || !heal.afford; $('heal').textContent = heal.missing ? `Heal ${fmt(heal.hp)} for ${fmt(heal.cost)}` : 'Full health'; $('gift').disabled = rd || g.points < 1;
    $('ready').textContent = rd ? 'Not ready after all' : g.map.level.secret ? 'Back up the hole' : 'Next level';
    $('storeNote').textContent = rd ? `Waiting for ${g.kits[mateI].boss.name}.` : g.ready[mateI] ? `${g.kits[mateI].boss.name} is ready.` : '';
  });
}
function drawCredits(g) {
  $('credNote').textContent = `${g.kits[0].boss.name} and ${g.kits[1].boss.name}. Clearing Four, noon to forever.`;
  $('stats').innerHTML = [['Score', fmt(g.score)], ['Heroes eaten', fmt(g.stats?.kills ?? g.kills ?? 0)], ['Second tries', g.tries || 0], ['Cow level', g.foundCow ? 'There is one' : 'What cow level']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  $('plus').hidden = !S.host;
}

const on = (id, f) => $(id).addEventListener('click', () => { audio.play('menuGo'); f(); });
on('host', () => openLobby(newCode())); on('join', () => { show('joinBox'); $('code').focus(); }); on('solo', () => { const s = savedRun(); s ? soloAsk(s) : solo(); });
function soloAsk(s) { const m = $('menu'); if (m.querySelector('.again')) return solo(); const b = document.createElement('div'); b.className = 'go again'; b.innerHTML = `<button type="button">Carry on from episode ${s.n}</button><button type="button" class="quiet">Start from episode 1</button>`; b.children[0].onclick = () => { b.remove(); solo(s); }; b.children[1].onclick = () => { b.remove(); solo(); }; m.querySelector('.go').after(b); b.children[0].focus(); }
on('quick', async () => {
  lobby('Anybody else looking right now will do.', ''); $('lobbyHead').textContent = 'Looking for somebody';
  try { const Q = await openQueue(code => { queue = null; openLobby(code, true); }, n => { if (queue) $('lobbyNote').textContent = n > 1 ? `${n} bosses are looking.` : 'Nobody else is looking yet. Keep this open, or go on a blind date with a bot.'; }); if (panel !== 'lobby') Q.leave(); else { queue = Q; drawLobby(); } }
  catch (e) { toTitle(true); show('joinBox'); $('joinErr').textContent = e.message; }
});
on('leave', () => toTitle(true)); on('begin', () => startOnline()); on('resume', () => startOnline(savedRun()));
on('copy', async () => { const u = `${location.origin}${location.pathname}?join=${lobbyCode}`; try { await navigator.clipboard.writeText(u); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = u; } setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 2500); });
$('joinForm').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('code').value); if (c.length < 4) { $('joinErr').textContent = 'The code is five letters and numbers.'; return; } openLobby(c); });
on('openLook', () => { stylesUi(); show('look'); }); const openHow = () => { $('kMove').textContent = ['up', 'left', 'down', 'right'].map(a => keyName(controls.kb[a])).join(' '); $('kAct').textContent = W.SLOT_KEYS.join(', '); $('kRoar').textContent = keyName(controls.kb.space); show('how'); }; on('openHow', openHow); on('pauseHow', openHow);
const ACTS = [['up', 'Walk up'], ['left', 'Walk left'], ['down', 'Walk down'], ['right', 'Walk right'], ['slot1', 'Ability 2'], ['slot2', 'Ability 3'], ['slot3', 'Ability 4'], ['slot4', 'Ability 5'], ['space', 'Roar, shake']];
function drawKeys() { $('keyList').innerHTML = ACTS.map(([a, n]) => `<div><span>${n}</span><button type="button" class="quiet" data-bind="${a}">${binding === a ? 'Press a key' : (a === 'slot1' ? 'Right click / ' : '') + keyName(controls.kb[a])}</button></div>`).join(''); }
const openKeys = () => { $('keyNote').textContent = ''; show('keys'); drawKeys(); $('keyList').querySelector('button').focus({ preventScroll: true }); }; on('openKeys', openKeys); on('pauseKeys', openKeys); on('keysReset', () => { resetKeys(); binding = null; $('keyNote').textContent = 'Back to the usual keys.'; drawKeys(); });
$('keyList').addEventListener('click', e => { const a = e.target.closest('[data-bind]')?.dataset.bind; if (!a) return; binding = a; $('keyNote').textContent = 'Esc to leave it as it was.'; drawKeys(); $('keyList').querySelector(`[data-bind=${a}]`).focus({ preventScroll: true }); });
function bindTo(code) {   // F and the numbers are the WE attack and the four things to say
  const a = binding; if (code !== 'Escape' && (/^(KeyF|Digit[1-4])$/.test(code) || !bindKey(a, code))) { $('keyNote').textContent = `${keyName(code)} is taken by the game. Try another.`; return; }
  binding = null; $('keyNote').textContent = ''; audio.play('menuGo'); drawKeys(); $('keyList').querySelector(`[data-bind=${a}]`).focus({ preventScroll: true });
}
on('pauseGfx', () => { $('gfxNote').textContent = room ? 'The picture reloads and you join your partner again by yourself. It takes a few seconds.' : 'The picture reloads and you carry on from this exact spot.'; stylesUi(); show('gfx'); });
// another style in the middle of a level: the page reloads (each style is its own set of models), and the fight is still there
$('styles2').addEventListener('click', e => {
  const s = e.target.closest('[data-style]')?.dataset.style; if (!s || s === mine || !S || !G()) return;
  const u = new URL(location.href); u.searchParams.set('graphics', s);
  if (room) { const code = room.code; setPause(false); u.searchParams.set('join', code); mode = 'load'; Promise.race([room.leave(), new Promise(r => setTimeout(r, 1200))]).then(() => location.replace(u)); return; }
  else { const g = G(); try { sessionStorage.setItem(BACK, JSON.stringify({ s: pack(g), me, peer })); } catch { return; } u.searchParams.delete('join'); u.searchParams.set('back', '1'); }
  location.replace(u);
});
const BACK = 'endgamewe.back';
function comeBack() { try { const b = JSON.parse(sessionStorage.getItem(BACK)); sessionStorage.removeItem(BACK); const g = unpack(b.s); setPartner(b.peer.style); peer = b.peer; begin(g, { me: b.me, host: true, partner: mate() }); setPause(true); return true; } catch (e) { console.warn('[we] could not carry on', e); return false; } }
const upFrom = () => mode === 'play' ? 'paused' : 'menu', openSound = () => { $('vMusic').value = audio.isMuted('music') ? 0 : audio.level('music'); $('vSfx').value = audio.isMuted('sfx') ? 0 : audio.level('sfx'); $('calm').checked = calm; show('sound'); };
on('openSound', openSound); on('pauseSound', openSound);
for (const [id, k] of [['vMusic', 'music'], ['vSfx', 'sfx']]) $(id).addEventListener('input', e => { audio.setMuted(k, +e.target.value === 0); audio.setLevel(k, +e.target.value); if (k === 'sfx') audio.play('menuMove'); });
$('calm').addEventListener('change', e => { calm = e.target.checked; put('bosshours.calm', calm ? '1' : '0'); });
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', () => { audio.play('menuMove'); show(upFrom()); });
for (const b of document.querySelectorAll('[data-quit]')) b.addEventListener('click', () => toTitle(true));
$('styles').addEventListener('click', e => { const s = e.target.closest('[data-style]')?.dataset.style; if (!s || s === mine) return; keepLook(); const u = new URL(location.href); u.searchParams.set('graphics', s); u.searchParams.set('look', '1'); location.replace(u); });
$('parts').addEventListener('click', e => { const b = e.target.closest('[data-part]'); if (!b) return; const k = b.dataset.part, n = W.LOOKS[k].length; look = { ...look, [k]: (look[k] + +b.dataset.d + n) % n }; audio.play('menuMove'); stylesUi(); });
$('fur').addEventListener('input', e => { look = { ...look, fur: e.target.value }; }); $('furOff').addEventListener('click', () => { look = { ...look, fur: null }; });
$('name').addEventListener('input', e => { name = cleanName(e.target.value); });
function keepLook() { name = name.trim() || anyName(); put(NAME, name); put(LOOK, look); }
on('lookDone', () => { keepLook(); if (demo) demo.g.kits[0].look = look; show('menu'); });
$('abils').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { S?.command(b.dataset.act, b.dataset.id); audio.play('buy'); } });
$('slots').addEventListener('change', e => { if (e.target.value) S?.command('slot', +e.target.dataset.slot, e.target.value); });
on('heal', () => S?.command('heal')); on('gift', () => S?.command('gift')); on('ready', () => S?.command(G().ready[me] ? 'unready' : 'ready')); on('again', () => { S?.command('retry'); $('overNote').textContent = room ? 'Waiting for your partner.' : ''; });
on('unpause', () => setPause(false)); on('goneBot', useBot);
on('plus', () => { const g = G(); if (!g || !S.host) return; const n = newWorld((Math.random() * 2 ** 32) >>> 0, g.kits.map(k => k.look), g.kits.map(k => k.boss.name), { ng: (g.ng || 0) + 1, foundCow: g.foundCow, kits: g.kits.map(k => ({ owned: [...k.owned], lvl: { ...k.lvl }, slots: [...k.slots], points: k.points, hp: 0 })) }); n.tick = g.tick; S.g = n; if (link) S.needState = true; creditsAt = 0; lastUi = ''; show(null); });
on('skip', () => { anime.skip(); });

// ------------------------------------------------------------------------------------------------ input

const WALK = new Set(['up', 'down', 'left', 'right']);
// Esc: the pause menu from anywhere in a run (a fight, the shop, an episode, a defeat), then back out of it a step at a time
function escape() { if (paused) { if (panel === 'paused') setPause(false); else show('paused'); } else if (!['gone', 'credits'].includes(panel)) setPause(true); }
addEventListener('keydown', e => {
  if (binding) { e.preventDefault(); if (!e.repeat) bindTo(e.code); return; }
  if (e.target.closest?.('input:not([type=range],[type=checkbox]),select') && e.code !== 'Escape') return;
  if (mode === 'title' && !title.done && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { title.skip(); return; }
  if (mode !== 'play') { if (e.code === 'Escape' && panel && !['menu', 'lobby'].includes(panel)) show('menu'); return; }
  if (e.code === 'KeyM' && !e.repeat) { audio.toggleMute(); return; }
  if (['Escape', 'KeyP'].includes(e.code)) { e.preventDefault(); if (!e.repeat) escape(); return; }
  if (panel) return;
  if (anime.on) { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) anime.next(); } return; }
  const a = keyAction(e.code); if (a || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat) { if (a && !WALK.has(a)) press[a] = true; if (e.code === 'KeyF') press.duo = true; const d = /^Digit([1-4])$/.exec(e.code); if (d) S?.command('say', +d[1] - 1); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse.l = false; });
const toView = e => { const r = view.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * VW; mouse.y = (e.clientY - r.top) / r.height * VH; mouse.moved = true; };
addEventListener('pointermove', e => { if (e.pointerType === 'touch' && e.target.closest?.('#touch')) return; toView(e); if (e.pointerType === 'mouse' && Math.hypot(e.movementX, e.movementY) > 4) setMode('keyboard'); });
$('stage').addEventListener('pointerdown', e => {
  if (e.target.closest('button,input,select,.card,#touch')) return;
  if (mode === 'title' && !title.done) { title.skip(); return; }
  if (anime.on && !panel) { anime.next(); return; }
  if (mode !== 'play' || panel) return;
  toView(e); setMode('keyboard'); view.focus({ preventScroll: true });
  if (mouse.y >= 155 && mouse.x >= 109 && mouse.x < 211) { const i = Math.floor((mouse.x - 109) / 17); press[i === 5 ? 'space' : 'slot' + i] = true; return; }
  if (e.button === 0) { press.slot0 = true; mouse.l = true; } if (e.button === 2) press.slot1 = true;
});
addEventListener('pointerup', e => { if (e.button === 0) mouse.l = false; });
addEventListener('contextmenu', e => { if (!e.target.closest?.('input')) e.preventDefault(); });
const pad = { id: null, x: 0, y: 0 };
{ const el = $('pad'), mv = e => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } pad.x = x; pad.y = y; el.firstElementChild.style.transform = `translate(${x * 80}%,${y * 80}%)`; }, up = () => { pad.id = null; pad.x = pad.y = 0; el.firstElementChild.style.transform = ''; };
  el.addEventListener('pointerdown', e => { pad.id = e.pointerId; el.setPointerCapture(e.pointerId); mv(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === pad.id) mv(e); }); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  $('tDuo').addEventListener('click', () => { press.duo = true; }); $('tPause').addEventListener('click', () => setPause(true)); }

const TURN = 3.4, AIM = 40;
function readInput(g) {
  const b = g.kits[me].boss; let ax = pad.x, ay = pad.y, slot0 = mouse.l;
  for (const c of keys) { const a = keyAction(c); if (a === 'right') ax++; else if (a === 'left') ax--; else if (a === 'down') ay++; else if (a === 'up') ay--; else if (a === 'slot0') slot0 = true; }
  let mx = aim.x, my = aim.y;
  if (controls.gamepad.connected) {
    let turn = 0, face = null;
    for (const s of ['left', 'right']) { const [x, y] = stick(s), role = controls.sticks[s]; if (role === 'move') { ax += x; ay += y; } else if (role === 'tank') { turn += x; ax -= Math.cos(b.face) * y; ay -= Math.sin(b.face) * y; } else if (role === 'aim' && (x || y)) face = Math.atan2(y, x); }
    const [px, py] = dpad(); ax += px; ay += py;
    if (controls.mode === 'pad') { const an = face ?? (Math.hypot(ax, ay) > .3 && !turn ? Math.atan2(ay, ax) : b.face + clamp(turn, -1, 1) * TURN * DT); mx = b.x + Math.cos(an) * AIM; my = b.y + Math.sin(an) * AIM; }
    if (held(controls.pad.slot0)) slot0 = true;
  } else if (pad.id != null) { mx = b.x + pad.x * AIM; my = b.y + pad.y * AIM; }
  const l = Math.hypot(ax, ay); if (l > 1) { ax /= l; ay /= l; }
  return { mx, my, ax, ay, press: { ...press }, hold: { slot0 } };
}
function padMenus() {
  if (!controls.gamepad.connected) return;
  if (mode === 'title' && !title.done && (hit(0) || hit(9))) { title.skip(); return; }
  if (mode === 'play' && hit(controls.pad.pause)) { escape(); return; }
  if (mode === 'play' && !panel && !anime.on) { for (const s of [...SLOTS, 'space']) if (hit(controls.pad[s])) press[s] = true; if (hit(3)) press.duo = true; return; }
  if (anime.on && !panel) { if (hit(0)) anime.next(); if (hit(1)) anime.skip(); return; }
  if (!panel) return;
  const L = [...$(panel).querySelectorAll('button:not([hidden]):not(:disabled),select,input')].filter(e => e.offsetParent), i = L.indexOf(document.activeElement);
  if (hit(13) || hit(15)) { L[(i + 1) % L.length]?.focus(); audio.play('menuMove'); } if (hit(12) || hit(14)) { L[(i - 1 + L.length) % L.length]?.focus(); audio.play('menuMove'); }
  if (hit(0)) { if (i < 0) L[0]?.focus(); else L[i].click(); } if (hit(1)) $(panel).querySelector('[data-back],#unpause,#lookDone')?.click();
}

// ------------------------------------------------------------------------------------------------ over the picture

const faceT = {};
function face(id, lk, who, yaw, o, every = 66) { const now = performance.now(), cv = $(id); if (faceT[id]?.k === lk && now - faceT[id].t < every) return; if (portrait(cv, lk, who, me, yaw, o)) faceT[id] = { t: now, k: lk }; }

function text(c, s, x, y, size, col, a = 1, font = F.font) { c.globalAlpha = a; c.font = `${/Cinzel/.test(font) ? 700 : 400} ${size}px "${font}", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * .24; c.strokeStyle = F.ink; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); c.globalAlpha = 1; }
let dark = null;
function darkness(c, g, w, h) {   // the lighthouse level: only what somebody is holding a light to
  const d = g.map.dark; if (!(d > 0)) return;
  dark ||= Object.assign(document.createElement('canvas'), { width: 320, height: 180 }); const k = dark.getContext('2d'); k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, 320, 180); k.fillStyle = `rgba(5,7,24,${.84 * d})`; k.fillRect(0, 0, 320, 180); k.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a = 1) => { const p = R.project(x, 4, y), e = R.project(x + r, 4, y), q2 = Math.abs(e.x - p.x); if (p.z >= 1 || q2 < 1) return; k.save(); k.translate(p.x, p.y); k.scale(1, .72); const gr = k.createRadialGradient(0, 0, q2 * .25, 0, 0, q2); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(.6, `rgba(0,0,0,${a * .7})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = gr; k.fillRect(-q2, -q2, q2 * 2, q2 * 2); k.restore(); };
  g.kits.forEach((kt, i) => hole(kt.boss.x, kt.boss.y, i === me ? 78 : 60)); for (const l of g.map.lamps || []) hole(l.x, l.y, l.lit ? 95 : 16, l.lit ? 1 : .6); for (const f of (g.fires || []).slice(0, 24)) hole(f.x, f.y, 34, .8); for (const p of g.parties) for (const u of g.units.filter(u => u.party === p && !u.dead).slice(0, 1)) hole(u.x, u.y, 30, .7);
  c.imageSmoothingEnabled = true; c.drawImage(dark, 0, 0, w, h);
}
function over(c, g, w, h, t) {
  const s = w / VW, my = g.kits[me].boss, th = g.kits[1 - me].boss, p = R.project(th.x, th.dead ? 6 : 21, th.y), on = p.z < 1 && p.x > 4 && p.x < VW - 4 && p.y > 12 && p.y < VH - 22, F2 = flat(cur.style || mine);
  if (on) text(c, th.dead ? (Math.sin(t * 5) > 0 ? 'STAND CLOSE' : th.name) : th.name, p.x * s, (p.y - 2) * s, h * .021, th.dead ? F.hot : F2.a, th.dead ? 1 : .85);
  else { const a = Math.atan2(th.y - my.y, th.x - my.x), x = clamp(VW / 2 + Math.cos(a) * 200, 74, VW - 12), y = clamp(VH / 2 + Math.sin(a) * 130, 40, VH - 34); c.save(); c.translate(x * s, y * s); c.rotate(a); c.fillStyle = th.dead ? F.hot : F2.a; c.strokeStyle = F.ink; c.lineWidth = h * .006; c.beginPath(); c.moveTo(h * .034, 0); c.lineTo(-h * .012, h * .024); c.lineTo(-h * .004, 0); c.lineTo(-h * .012, -h * .024); c.closePath(); c.stroke(); c.fill(); c.restore(); text(c, `${Math.round(Math.hypot(th.x - my.x, th.y - my.y) / 10)} yd`, x * s, (y + 8) * s, h * .02, F.paper); }
  if (asMe(duoReady)) { const m = R.project((my.x + th.x) / 2, 30, (my.y + th.y) / 2); text(c, controls.mode === 'pad' ? 'Y: WE' : 'F: WE', clamp(m.x, 60, VW - 60) * s, clamp(m.y - 6, 50, 130) * s, h * (.055 + .006 * Math.sin(t * 8)), F.hot); }
  if (my.dead) text(c, 'YOU ARE DOWN. THEY CAN BRING YOU ROUND.', w / 2, h * .62, h * .036, F.paper);
  if (g.duo && g.duo.t > .8 && g.duo.t < 1.5) { const k = (g.duo.t - .8) / .7; text(c, 'WE', w / 2, h * .42, h * (.3 + .25 * k), F.hot, 1 - k); }
}
function mateCard(g, now) {
  const th = g.kits[1 - me], b = th.boss; face('mateFace', th.look, 1 - me, Math.PI - .75, { bust: true, clip: 'idle' }, 160);
  $('mate').classList.toggle('down', !!b.dead); const st = b.dead ? `down ${b.rev > 0 ? Math.round(b.rev * 100) + '%' : ''}` : botMate ? 'bot' : '';
  if ($('mateName').textContent !== b.name) { $('mateName').textContent = b.name; const y = flat(cur.style || mine).sky; root.style.setProperty('--ya', y[0]); root.style.setProperty('--yb', y[1]); }
  if ($('mateState').textContent !== st) $('mateState').textContent = st;
  const f = b.hp / b.maxhp; $('mateHp').style.width = clamp(f, 0, 1) * 100 + '%'; $('mateHp').style.background = f > .6 ? '#5ccf4a' : f > .3 ? '#f0d040' : '#e8402a';
  $('bond').style.width = g.love * 100 + '%'; $('bondBar').classList.toggle('full', g.love >= 1 && !calm); const s = g.love >= 1 ? (asMe(duoReady) ? 'F: WE attack' : 'Get together') : 'Bond'; if ($('bondText').textContent !== s) $('bondText').textContent = s;
}

// ------------------------------------------------------------------------------------------------ what should be on screen

function ui(g) {
  // the level's own files
  const id = g.map.level.id;
  if (level !== id) {
    level = id; levelOk = R.levelReady(id); if (!levelOk) { const mineId = loadingLevel = id; R.ensureLevel(id).catch(() => {}).then(() => { if (loadingLevel === mineId) levelOk = true; }); }
    document.title = `${g.map.level.name}: The Endgame is We`; if (!g.map.level.secret) save(); if (!g.hold) music(g);
    const nx = CAMPAIGN[g.map.n]?.id; if (nx) setTimeout(() => R.preloadLevel?.(nx), 9000);
  }
  // the episode
  if (g.hold && !g.hold.ok[me] && levelOk) {
    if (wantHold !== g.hold.id) { wantHold = g.hold.id; if (panel && !paused) show(null); if (anime.start(g, g.hold.id)) { audio.setCombat(false); audio.stopMusic(); theme.play(anime.mood); } else S.command('seen', g.hold.id); }
  }
  if (anime.on && anime.done && sentSeen !== wantHold) { sentSeen = wantHold; S.command('seen', wantHold); }
  if (!g.hold && (anime.on || wantHold)) { anime.stop(); theme.stop(); wantHold = sentSeen = null; if (!g.credits) music(g); if (panel === null) show(null); }
  const sk = !(anime.on && !anime.done) || paused; if ($('skip').hidden !== sk) $('skip').hidden = sk;
  // the panels
  const want = S.gone ? 'gone' : paused ? (ASIDE.has(panel) ? panel : 'paused') : g.credits ? 'credits' : g.over ? 'over' : g.store && !g.scene ? 'store' : null;
  const key = JSON.stringify([want, g.store && [g.kits.map(k => [Math.floor(k.points), k.boss.hp | 0, k.slots, [...k.owned].length, k.lvl]), g.ready], g.map.n]);
  if (key !== lastUi) {
    if (want === 'store') { const f = document.activeElement, k = f?.dataset?.id || f?.id; drawStore(); if (panel === 'store' && k) ($('abils').querySelector(`[data-id="${k}"]`) || $(k))?.focus({ preventScroll: true }); }
    if (want === 'over') $('overNote').textContent = '', $('overBy').textContent = g.overBy || ['Romantic, in a way.', 'They are already arguing about the loot.', 'At least you were together.'][(g.tries || 0) % 3];
    if (want === 'credits' && !creditsAt) { creditsAt = 1; drawCredits(g); theme.play('wedding'); put(SAVE, { ...(get(SAVE, {}) || {}), v: 1, n: 1, ng: (g.ng || 0) + 1, foundCow: !!g.foundCow, kits: [me, 1 - me].map(i => { const k = g.kits[i]; return { owned: [...k.owned], lvl: { ...k.lvl }, slots: [...k.slots], points: k.points, hp: 0 }; }) }); }
    lastUi = key; if (panel !== want) show(want);
  }
  $('mate').hidden = anime.on; $('lines').hidden = anime.on || !!panel;
}

// ------------------------------------------------------------------------------------------------ the loop

function fit() {
  const bar = document.querySelector('.site-topbar') ? 52 : 0, k = Math.min(innerWidth / 16, (innerHeight - bar) / 9), w = Math.max(160, Math.floor(k * 16)), h = Math.floor(w * 9 / 16), dpr = devicePixelRatio || 1, st = $('stage').style;
  st.width = w + 'px'; st.height = h + 'px'; root.style.setProperty('--ch', h + 'px'); root.style.setProperty('--cw', w + 'px'); root.style.setProperty('--u', w / VW);
  R.setSize(w, h, dpr); hud.width = Math.min(1920, Math.max(960, Math.round(w * dpr))); hud.height = Math.round(hud.width * 9 / 16); out.setTransform(hud.width / VW, 0, 0, hud.height / VH, 0, 0); out.imageSmoothingEnabled = false;
  film.width = Math.min(1600, Math.round(w * dpr)); film.height = Math.round(film.width * 9 / 16);
}
addEventListener('resize', fit); fit();

let last = performance.now(), hiddenLast = last, askedAt = 0;
function sim(dt) {   // the shared world moves on whether or not anybody is looking at this tab
  if (mode !== 'play' || !S) return 0;
  const g = G(); if (g && !document.hidden) { if (!panel && !anime.on && levelOk) { S.input(window.__we.auto ? asMe(() => window.__we.auto(g, me)) : readInput(g)); } else S.input({ mx: aim.x, my: aim.y, press: {} }); }
  for (const k in press) delete press[k];
  const n = S.run(dt); const h = G();
  if (!h && link && performance.now() - askedAt > 1200) { askedAt = performance.now(); lineTo().send('want', {}); }   // (the world can overtake the word to start: ask again)
  if (h) { for (const e of h.events.splice(0)) if (!document.hidden) sfx(e); if (room && (S.heard || 0) > 12 && !S.gone) away(); }
  return n;
}
// (a hidden tab's timers crawl; a worker's do not, and the other player is still playing)
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); w.onmessage = () => { const n = performance.now(); if (document.hidden && room) { sim(Math.min(.25, (n - hiddenLast) / 1000)); last = n; } hiddenLast = n; }; } catch {}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  poll(); padMenus();
  if (window.__we.frozen) return;
  try { draw(now, dt); } catch (e) { if (!draw.told) { draw.told = true; console.error('[we]', e); } }
}
function draw(now, dt) {
  const w = film.width, h = film.height, t = now / 1000; fc.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'title') {
    if (demo) { const g = demo.g; demo.t += dt; demo.acc = Math.min(.1, (demo.acc || 0) + dt); while (demo.acc >= DT) { demo.acc -= DT; W.step(g, [0, 1].map(i => { g.who = i; const r = demo.bot(g, i); g.who = 0; return r; }), DT); g.events.length = 0; for (const k of g.kits) k.boss.hp = Math.max(k.boss.hp, k.boss.maxhp * .4); } if (demo.t > 70 || g.store || g.over || g.scene || g.clear) startDemo();
      const [A, B] = demo.g.kits.map(k => k.boss), y = (A.y + B.y) / 2; R.debugCam = { x: (A.x + B.x) / 2, y: y - 6, dist: 128, pitch: .46, yaw: Math.sin(t * .1) * .25, h: 13 }; R.render(demo.g, { bare: true, calm }); }
    fc.clearRect(0, 0, w, h); const g2 = fc.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, F.ink + 'b8'); g2.addColorStop(.6, F.ink + '30'); g2.addColorStop(1, F.ink + '90'); fc.fillStyle = g2; fc.fillRect(0, 0, w, h); out.clearRect(0, 0, VW, VH);
    title.update(dt); if (!panel || panel === 'menu') title.draw(fc, w, h);
    if (title.done && !panel) show('menu');
    if (panel === 'look') face('lookView', look, 0, t * .7, {}, 30);
    if (panel === 'lobby') { face('faceMe', look, 0, .7, { bust: true, clip: 'idle' }, 50); if (peer && cur.pack) face('faceYou', peer.look, 1, Math.PI - .7, { bust: true, clip: 'idle' }, 50); else if (!peer) { $('faceYou').getContext('2d').clearRect(0, 0, 420, 420); delete faceT.faceYou; } }
    return;
  }
  if (mode !== 'play') return;
  { const r = view.getBoundingClientRect(), p = R.pick(r.left + mouse.x / VW * r.width, r.top + mouse.y / VH * r.height);   // (the picker wants page px, the mouse is kept in overlay px)
    if (p && Number.isFinite(p.x)) { aim.x = p.x; aim.y = p.y; } }
  sim(dt); if (mode !== 'play' || !S) return;
  const g = G(); $('load').hidden = !!g && levelOk; if (!g) { fc.clearRect(0, 0, w, h); return; }
  ui(g); if (mode !== 'play') return;
  if (!levelOk) { fc.fillStyle = F.ink; fc.fillRect(0, 0, w, h); $('load').querySelector('i').style.width = '60%'; return; }
  out.clearRect(0, 0, VW, VH);
  if (anime.on) {
    if (!paused) anime.update(dt); g.who = me; try { anime.world({ calm }); } finally { g.who = 0; } anime.draw(fc, w, h);
    if (anime.done && g.hold && room) text(fc, `WAITING FOR ${g.kits[1 - me].boss.name}`, w / 2, h * .5, h * .04, F.paper); return;
  }
  R.debugCam = null; fc.clearRect(0, 0, w, h);
  asMe(() => {
    const playing = !panel, b = g.boss, usePad = controls.mode === 'pad', ax = usePad ? b.x + Math.cos(b.face) * AIM : aim.x, ay = usePad ? b.y + Math.sin(b.face) * AIM : aim.y;
    R.render(g, { cursor: playing, mx: ax, my: ay, calm, muted: audio.muted });
    darkness(fc, g, w, h); art.drawWorldText(out, g, R.project, g.look); art.drawBlood(out, g);
    if (panel !== 'store') { art.drawHud(out, g, { muted: audio.muted, portrait: R.bossPortrait }); over(fc, g, w, h, t); mateCard(g, now); }
    if (playing) { let cx = mouse.x, cy = mouse.y; if (usePad || !mouse.moved) { const p = R.project(ax, 0, ay); cx = p.x; cy = p.y; } art.drawCursor(out, cx, cy, g); }
  });
  audio.setCombat(g.parties.some(p => p.engaged));
}

// ------------------------------------------------------------------------------------------------ starting up

async function soundBlocked() { const AC = window.AudioContext || window.webkitAudioContext; if (!AC || navigator.webdriver) return false; const p = new AC(), ok = await Promise.race([p.resume().then(() => true, () => false), new Promise(r => setTimeout(r, 300, false))]), run = ok && p.state === 'running'; p.close().catch(() => {}); return !run; }
window.__we = { auto: null, createBot, get G() { return G(); }, get S() { return this._S; }, set S(v) { this._S = v; }, frozen: false, get mode() { return mode; }, get panel() { return panel; }, title, anime, R, get me() { return me; }, get room() { return room; }, get peer() { return peer; }, get stats() { return S?.stats; }, solo, draw: dt => draw(performance.now(), dt), get levelOk() { return levelOk; } };
(async () => {
  requestAnimationFrame(frame);
  const quick = q.has('look') || q.has('back') || q.get('skip') === '1';
  const files = (async () => { await prepareStyle?.(style); await loadAssets((n, of) => { $('load').querySelector('i').style.width = Math.round(n / Math.max(1, of) * 90) + '%'; }); await R.ensureLevel('booked'); })();
  loadTwin();
  if (!quick) { if (await soundBlocked()) { $('load').hidden = true; $('gate').hidden = false; await new Promise(r => { const go = e => { if (e.type === 'keydown' && /^(Escape|Tab|Shift|Control|Alt|Meta|F\d+)$/.test(e.key)) return; removeEventListener('pointerup', go); removeEventListener('keydown', go); r(); }; addEventListener('pointerup', go); addEventListener('keydown', go); }); $('gate').hidden = true; audio.arm(); } $('load').hidden = true; await window.SlopwareSplash?.start(); $('load').hidden = false; }
  await files.catch(e => console.warn('[we] files', e)); await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]);
  $('load').hidden = true; last = performance.now(); audio.unlock();
  const code = cleanCode(q.get('join')); if (q.has('look') || q.has('back')) { const u = new URL(location.href); u.searchParams.delete('look'); u.searchParams.delete('back'); history.replaceState(null, '', u); }
  toTitle(quick || !!code);
  if (code) openLobby(code); else if (q.has('back')) comeBack(); else if (q.has('look')) { stylesUi(); show('look'); }
  window.READY = true;
})();
