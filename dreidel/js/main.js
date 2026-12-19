// Nun of Your Business: screens, the spin meter, and the glue between the table host, the network,
// the wallet and the room. Test hooks live on window.__dr.
import { createScene } from './scene.js';
import { simulate } from './physics.js';
import { LETTERS, STAKES, BUYIN_ANTES, SEATS } from './rules.js';
import { TableHost } from './table.js';
import { openLobby, openTable, localTable, hostOf, newCode, cleanName } from './net.js';
import * as wallet from './wallet.js';
import * as audio from './audio.js';
import { CATALOG, KINDS, item } from './catalog.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const G = {
  cid: 'c' + Math.random().toString(36).slice(2, 10),
  name: '', me: null, stake: STAKES[0],
  net: null, host: null, hostTimer: 0, adTimer: 0, online: false, code: null,
  t: null, mySeat: -1, base: 0, pendingState: null, lastSpin: 0, prevShown: null, reconcileTimer: 0,
  spin: 'idle', meterT0: 0, power: 0,
  lobby: null, ads: new Map(), joining: false, members: [],
};
window.__dr = { G, wallet };

try { G.name = cleanName(localStorage.getItem('dreidel-name')) || ''; } catch (e) {}
if (!G.name) G.name = ['Latke', 'Gelt', 'Candle', 'Maccabee', 'Sufgan', 'Menorah', 'Dreidel'][Math.floor(Math.random() * 7)] + ' ' + Math.floor(Math.random() * 900 + 100);

// ---------- boot ----------
let scene;
async function boot() {
  try { await Promise.race([document.fonts.load('700 100px "Frank Ruhl Libre"', 'נגהש'), sleep(2500)]); } catch (e) {}
  scene = createScene($('c'));
  window.__dr.scene = scene;
  scene.onCoin = v => audio.coin(v);
  scene.onFrame = drawOverlay;
  $('loading').hidden = true;
  $('hud').hidden = false;
  $('name').value = G.name;
  buildStakes();
  showLobby();
  G.me = await wallet.signIn(G.name);
  afterWallet();
  if (G.me.bonus) { toast('+1,000 gelt: your Hanukkah gelt for today!'); audio.chime('bonus'); }
  if (G.me.returned) toast(`${fmt(G.me.returned)} gelt came back from your last table.`);
  if (wallet.offline) toast('Playing offline: your gelt is kept in this browser.');
  connectLobby();
}

function afterWallet() {
  const me = G.me;
  $('walletn').textContent = fmt(me.gelt);
  $('lb-gelt').textContent = fmt(me.gelt);
  $('shop-gelt').textContent = fmt(me.gelt);
  const next = new Date(me.next_bonus), hrs = Math.max(0, (next - Date.now()) / 3600000);
  $('lb-note').textContent = `Next 1,000 gelt in ${Math.floor(hrs)}h ${Math.floor((hrs % 1) * 60)}m`;
  $('b-handout').hidden = !me.handout_ok;
  if (!G.t) scene.setLook(me.equip);
  buildStakes();
}

// ---------- toasts, overlay ----------
function toast(text) {
  const d = document.createElement('div'); d.textContent = text; $('toast').appendChild(d);
  setTimeout(() => d.remove(), 4400);
}

const plates = [];
for (let d = 0; d < SEATS; d++) {
  const el = document.createElement('div'); el.className = 'plate'; el.hidden = true;
  el.innerHTML = '<div class="tag"></div><div class="n"></div><div class="s"><span class="coin"></span><span class="v"></span></div>';
  $('plates').appendChild(el); plates.push(el);
}
function drawOverlay() {
  if (!G.t) return;
  for (let d = 0; d < SEATS; d++) {
    const el = plates[d];
    if (el.hidden) continue;
    if (d === 0) { el.style.left = ''; el.style.top = ''; continue; }
    const p = scene.project(d, 0.1);
    const W = $('stage').clientWidth, H = $('stage').clientHeight;
    el.style.left = Math.max(70, Math.min(W - 70, p.x)) + 'px'; el.style.top = Math.max(110, Math.min(H - 120, p.y)) + 'px';
  }
  const pp = scene.projectPot(); const pl = $('potlabel'); pl.style.left = pp.x + 'px'; pl.style.top = pp.y + 'px';
  if (G.spin === 'charging') {
    const v = meterValue();
    $('meter').querySelector('.fill').style.height = `calc(${(v * 100).toFixed(1)}% - 8px)`;
    $('meter').classList.toggle('hot', v > 0.87);
    scene.holdRate = v;
    const step = Math.floor(v * 10); if (step !== G.lastTick) { G.lastTick = step; audio.tick(v); }
  }
}
const seatOf = d => (d + G.base) % SEATS;
const dispOf = s => ((s - G.base) % SEATS + SEATS) % SEATS;

// ---------- lobby ----------
function buildStakes() {
  const box = $('stakes'); box.innerHTML = '';
  const gelt = G.me ? G.me.gelt : 0;
  for (const s of [...STAKES, 1000]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'stake' + (s === G.stake ? ' on' : '');
    b.innerHTML = `<b>${fmt(s)} ante</b><small>bring ${fmt(s * BUYIN_ANTES)}</small>`;
    b.disabled = gelt < s * 5;
    b.onclick = () => { G.stake = s; audio.click(); buildStakes(); };
    box.appendChild(b);
  }
}
function showLobby() {
  hideScreens();
  $('lobby').hidden = false;
  scene.camMode('lobby'); scene.centerDreidel();
  for (const el of plates) el.hidden = true;
  $('potlabel').hidden = true; $('feed').innerHTML = '';
  $('b-leave').hidden = true; $('tableinfo').hidden = true;
  scene.setPiles(0, [0, 0, 0, 0], 1);
  if (G.me) scene.setLook(G.me.equip);
  renderTables();
}
function hideScreens() { for (const id of ['lobby', 'how', 'leaders', 'busted']) $(id).hidden = true; $('shop').hidden = true; }

async function connectLobby() {
  try {
    G.lobby = await openLobby(ad => { if (ad && ad.code) { G.ads.set(ad.code, { ...ad, seen: Date.now() }); renderTables(); } });
  } catch (e) { console.warn(e); $('tables').innerHTML = '<div class="empty">Online play is unavailable right now. The family will still play with you.</div>'; G.lobby = null; }
  setInterval(renderTables, 3000);
}
function openAds() {
  const now = Date.now();
  for (const [k, a] of G.ads) if (now - a.seen > 9000) G.ads.delete(k);
  return [...G.ads.values()].filter(a => a.code !== G.code).sort((a, b) => b.humans - a.humans || a.stake - b.stake);
}
function renderTables() {
  if (!G.lobby || $('lobby').hidden) return;
  const list = openAds(), box = $('tables');
  if (!list.length) { box.innerHTML = '<div class="empty">No tables yet. Play online and yours will show up here for others to join.</div>'; return; }
  box.innerHTML = '';
  for (const a of list) {
    const row = document.createElement('div'); row.className = 't';
    const full = a.humans >= SEATS;
    row.innerHTML = `<span><b>${esc(a.names.join(', ') || a.host)}</b><br><small style="color:var(--dim)">${fmt(a.stake)} ante · ${a.humans} of ${SEATS} people, the rest family</small></span>`;
    const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = full ? 'Full' : 'Join';
    b.disabled = full || !G.me || G.me.gelt < a.stake * 5;
    b.onclick = () => join({ online: true, code: a.code, stake: a.stake });
    row.appendChild(b); box.appendChild(row);
  }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

$('name').addEventListener('change', async () => {
  const n = cleanName($('name').value);
  if (!n) { $('name').value = G.name; return; }
  G.name = n; $('name').value = n;
  try { localStorage.setItem('dreidel-name', n); } catch (e) {}
  try { G.me = await wallet.signIn(n); afterWallet(); } catch (e) {}
});
$('b-handout').onclick = async () => {
  try { G.me = await wallet.handout(); afterWallet(); toast('Bubbe slips you 250 gelt. "Don\'t tell your father."'); audio.chime('bonus'); } catch (e) { toast('Bubbe says: not yet.'); }
};
$('b-family').onclick = () => join({ online: false, stake: G.stake });
$('b-open').onclick = () => join({ online: true, code: newCode(), stake: G.stake, create: true });
$('b-quick').onclick = () => {
  const a = openAds().find(x => x.stake === G.stake && x.humans < SEATS) || openAds().find(x => x.humans < SEATS && G.me && G.me.gelt >= x.stake * 5);
  if (a) join({ online: true, code: a.code, stake: a.stake });
  else join({ online: true, code: newCode(), stake: G.stake, create: true });
};
$('b-how').onclick = () => { $('how').hidden = false; audio.click(); };
$('b-leaders').onclick = async () => {
  audio.click(); $('leaders').hidden = false; const tb = $('lbtable'); tb.innerHTML = '<tr><td>Counting gelt…</td></tr>';
  try {
    const rows = await wallet.leaderboard();
    tb.innerHTML = rows.length ? rows.map((r, i) => `<tr class="${G.me && r.pub === G.me.pub ? 'me' : ''}"><td>${i + 1}.</td><td>${esc(r.name)}</td><td style="color:var(--dim)">${esc(item('dreidel', r.dreidel).name)} dreidel</td><td>${fmt(r.gelt)}</td></tr>`).join('') : '<tr><td>Nobody yet. Be the first!</td></tr>';
  } catch (e) { tb.innerHTML = '<tr><td>Could not load the list.</td></tr>'; }
};
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { b.closest('.screen').hidden = true; audio.click(); };
$('b-mute').onclick = () => { audio.setMuted(!audio.isMuted()); $('b-mute').textContent = audio.isMuted() ? 'Sound off' : 'Sound on'; };
$('b-mute').textContent = audio.isMuted() ? 'Sound off' : 'Sound on';
addEventListener('pointerdown', () => audio.unlock(), { once: false, passive: true });

// ---------- joining and leaving ----------
async function join({ online, code, stake, create }) {
  if (G.joining || G.t) return;
  const err = $('lobby-err'); err.textContent = '';
  audio.unlock(); audio.click();
  const amount = Math.min(G.me.gelt, stake * BUYIN_ANTES);
  if (amount < stake * 5) { err.textContent = `You need at least ${fmt(stake * 5)} gelt for that table.`; return; }
  G.joining = true;
  try {
    G.me = await wallet.buyin(amount); afterWallet();
    wallet.setPending(amount);
    G.stack0 = amount; G.stake = stake; G.online = online; G.code = online ? code : 'FAMILY';
    G.mySeat = -1; G.base = 0; G.lastSpin = 0; G.prevShown = null; G.pendingState = null;
    G.sit = { name: G.name, stack: amount, skin: G.me.equip.dreidel, pub: G.me.pub };
    hideScreens();
    $('waiting').hidden = false; $('waiting').textContent = online ? 'Finding a seat…' : 'Setting the table…';
    if (!online) {
      G.net = localTable();
      G.host = TableHost.create(stake, 'FAMILY', deliver);
      G.host.onMsg(G.cid, 'sit', G.sit);
      startHostLoop();
    } else {
      G.createStake = stake; G.creating = !!create; G.joinedAt = Date.now();
      G.net = await openTable(code, { cid: G.cid, name: G.name, joined: Date.now() }, { members: onMembers, msg: onNet });
      G.helloTimer = setInterval(() => { if (!G.host && (!G.t || G.mySeat < 0)) { G.net.send('hello', {}); G.net.send('sit', G.sit); } }, 2500);
      G.net.send('hello', {}); G.net.send('sit', G.sit);
    }
    $('b-leave').hidden = false;
    $('tableinfo').hidden = false; $('tableinfo').textContent = `${online ? 'Online' : 'Family'} table · ${fmt(stake)} ante`;
  } catch (e) {
    console.error(e);
    err.textContent = e.message || String(e);
    if (G.me && G.me.stake > 0) { try { const r = await wallet.cashout(G.stack0 || 0); G.me = r.me; afterWallet(); } catch (e2) {} }
    teardown();
    showLobby();
  } finally { G.joining = false; }
}

function startHostLoop() {
  stopHostClock(); clearInterval(G.adTimer);
  // A Worker keeps ticking at full speed even when this tab is in the background.
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100);'], { type: 'text/javascript' }));
    G.hostWorker = new Worker(url); URL.revokeObjectURL(url);
    G.hostWorker.onmessage = () => { if (G.host) G.host.tick(); };
  } catch (e) { G.hostTimer = setInterval(() => { if (G.host) G.host.tick(); }, 100); }
  if (G.online) G.adTimer = setInterval(advertise, 3000);
  advertise();
}
function stopHostClock() { clearInterval(G.hostTimer); if (G.hostWorker) { G.hostWorker.terminate(); G.hostWorker = null; } }
function advertise() {
  if (!G.online || !G.host || !G.lobby) return;
  const t = G.host.t, humans = t.seats.filter(s => s && !s.bot);
  G.lobby.ad({ code: t.code, stake: t.stake, host: G.name, humans: humans.length, names: humans.map(s => s.name) });
}

// Messages from the host, to everyone (this page included).
function deliver(k, d, to) {
  if (!to || to === G.cid) onMsg(k, d);
  if (G.online && G.net) G.net.send(k, d, to);
}
function toHost(k, d) {
  if (G.host) G.host.onMsg(G.cid, k, d);
  else if (G.net) G.net.send(k, d);
}
function onNet({ k, f, d }) {
  if (k === 'state' || k === 'spin') { if (!G.host) onMsg(k, d); return; }
  if (G.host) G.host.onMsg(f, k, d);
}
function onMembers(list) {
  G.members = list;
  const h = hostOf(list);
  if (!h) return;
  if (h.cid !== G.cid && G.host) {
    // Someone who was here first is present after all: hand the table back and sit at theirs.
    G.host = null; stopHostClock(); clearInterval(G.adTimer);
    G.t = null; G.prevShown = null; G.mySeat = -1;
    G.net.send('hello', {}); G.net.send('sit', G.sit);
    return;
  }
  if (h.cid === G.cid && !G.host) {
    // Joining someone else's table, presence can list only us at first. Give the others a moment
    // to show up before deciding the table is ours.
    const wait = G.creating ? 0 : 3500 - (Date.now() - G.joinedAt);
    if (wait > 0 && !G.t) { clearTimeout(G.memberRecheck); G.memberRecheck = setTimeout(() => onMembers(G.members), wait); return; }
    // Our turn to run the table: carry on from the last state we saw, or set up a new one.
    if (G.t && G.t.code === G.code) G.host = new TableHost(JSON.parse(JSON.stringify(G.t)), deliver);
    else G.host = TableHost.create(G.createStake, G.code, deliver);
    G.host.onMsg(G.cid, 'sit', G.sit);
    startHostLoop();
  }
  if (G.host) G.host.members(list.map(m => m.cid));
}

async function leave() {
  if (!G.t && !G.net) return;
  audio.click();
  const mine = G.t && G.mySeat >= 0 ? G.t.seats[G.mySeat] : null;
  const amount = mine ? mine.stack : (G.stack0 || 0);
  toHost('leave', {});
  teardown();
  try { const r = await wallet.cashout(amount); G.me = r.me; afterWallet(); if (r.credited) toast(`${fmt(r.credited)} gelt back in your wallet.`); } catch (e) { toast('Could not reach the bank; your gelt will be returned next visit.'); }
  showLobby();
}
function teardown() {
  stopHostClock(); clearInterval(G.adTimer); clearInterval(G.helloTimer); clearTimeout(G.reconcileTimer); clearTimeout(G.memberRecheck);
  if (G.net) G.net.close();
  G.net = null; G.host = null; G.t = null; G.mySeat = -1; G.code = null; G.pendingState = null; G.prevShown = null;
  setSpin('off');
  $('waiting').hidden = true; $('result').hidden = true; $('busted').hidden = true;
  audio.whirStop();
}
$('b-leave').onclick = leave;
$('b-bleave').onclick = leave;
$('b-rebuy').onclick = async () => {
  const st = G.t ? G.t.stake : G.stake, amount = Math.min(G.me.gelt, st * BUYIN_ANTES);
  if (amount < st) { $('busted-err').textContent = 'Not enough gelt in your wallet.'; return; }
  try { G.me = await wallet.buyin(amount); afterWallet(); toHost('rebuy', { stack: amount }); $('busted').hidden = true; G.stack0 = amount; wallet.setPending(amount); }
  catch (e) { $('busted-err').textContent = e.message; }
};
addEventListener('pagehide', () => {
  if (!G.t || G.mySeat < 0) return;
  wallet.cashoutOnExit(G.t.seats[G.mySeat].stack);
  if (G.net) { try { toHost('leave', {}); } catch (e) {} }
});

// ---------- game messages ----------
function onMsg(k, d) {
  if (!G.code) return;
  if (k === 'state') {
    if (!G.code || d.code !== G.code) return;
    if (scene.spinning) { G.pendingState = d; return; }
    applyState(d);
  } else if (k === 'spin') {
    if (d.id <= G.lastSpin && G.t && G.t.spin && G.t.spin.id >= d.id) return;
    startSpin(d);
  }
}

function applyState(t) {
  const first = !G.t;
  G.t = JSON.parse(JSON.stringify(t));
  G.mySeat = t.seats.findIndex(s => s && s.id === G.cid);
  const newBase = G.mySeat >= 0 ? G.mySeat : 0;
  const ids = t.seats.map(s => s && s.id);
  const prev = G.prevShown;
  $('waiting').hidden = G.mySeat >= 0;
  if (G.mySeat < 0) $('waiting').textContent = 'Waiting for a seat…';
  // Coins: animate what moved, then snap the piles to the truth.
  const stacks = d => (t.seats[seatOf(d)] || {}).stack || 0;
  if (newBase !== G.base) G.base = newBase;
  if (prev && prev.base === G.base && prev.ids.join() === ids.join() && prev.stake === t.stake) {
    const potGain = t.pot - prev.pot;
    let delay = 0;
    for (let s = 0; s < SEATS; s++) {
      const dlt = (t.seats[s] ? t.seats[s].stack : 0) - prev.stacks[s];
      if (!dlt) continue;
      if (dlt < 0) scene.transfer(dispOf(s), 'pot', -dlt, t.stake, delay); else scene.transfer('pot', dispOf(s), dlt, t.stake, delay);
      delay += 90;
      flashDelta(dispOf(s), dlt);
    }
    void potGain;
    clearTimeout(G.reconcileTimer);
    G.reconcileTimer = setTimeout(() => G.t && scene.setPiles(G.t.pot, [0, 1, 2, 3].map(d => (G.t.seats[seatOf(d)] || {}).stack || 0), G.t.stake), 2200);
  } else {
    scene.setPiles(t.pot, [0, 1, 2, 3].map(stacks), t.stake);
  }
  G.prevShown = { base: G.base, ids, pot: t.pot, stacks: t.seats.map(s => (s ? s.stack : 0)), stake: t.stake };
  if (first) { scene.camMode('overview'); scene.setLook({ menorah: G.me.equip.menorah, table: G.me.equip.table }); }
  // Plates
  for (let d = 0; d < SEATS; d++) {
    const s = t.seats[seatOf(d)], el = plates[d];
    el.hidden = !s;
    if (!s) continue;
    el.querySelector('.n').textContent = s.name;
    el.querySelector('.v').textContent = fmt(s.stack);
    el.querySelector('.tag').textContent = s.out ? 'out of gelt' : s.bot ? 'family' : 'player';
    el.classList.toggle('turn', (t.phase === 'turn' && t.await === seatOf(d)) || (t.phase === 'spinning' && t.spin && t.spin.seat === seatOf(d)));
    el.classList.toggle('out', !!s.out);
    el.classList.toggle('me', s.id === G.cid);
  }
  $('potlabel').hidden = false; $('potlabel').textContent = `Pot ${fmt(t.pot)}`;
  // Feed
  const lines = t.log.slice(-5);
  $('feed').innerHTML = lines.map(l => `<div class="${l.kind}">${esc(l.text)}</div>`).join('');
  // Whose turn
  const mine = G.mySeat >= 0 ? t.seats[G.mySeat] : null;
  if (mine) wallet.setPending(mine.stack);
  if (t.phase === 'turn' && t.await >= 0) {
    const s = t.seats[t.await];
    if (t.await === G.mySeat) { if (G.spin === 'off' || G.spin === 'sent') setSpin('ready'); scene.hold(G.me.equip.dreidel); }
    else { setSpin('off'); scene.hold(s.skin); showHint(`${s.name} is spinning…`); }
  } else if (t.phase !== 'spinning') { setSpin('off'); scene.rest(); }
  $('busted').hidden = !(mine && mine.out);
  if (mine && mine.out) $('busted-msg').textContent = `Buy back in with up to ${fmt(t.stake * BUYIN_ANTES)} gelt from your wallet (you have ${fmt(G.me.gelt)}), or head back to the lobby.`;
  if (G.host) advertiseSoon();
}
let adSoon = 0;
function advertiseSoon() { clearTimeout(adSoon); adSoon = setTimeout(advertise, 200); }

function flashDelta(d, v) {
  const el = plates[d]; if (el.hidden) return;
  const f = document.createElement('div'); f.className = 'delta'; f.style.color = v > 0 ? 'var(--win)' : 'var(--lose)'; f.textContent = (v > 0 ? '+' : '−') + fmt(Math.abs(v));
  el.appendChild(f); setTimeout(() => f.remove(), 1700);
}

function startSpin(sp) {
  G.lastSpin = sp.id;
  $('result').hidden = true;
  if (sp.seat === G.mySeat) setSpin('off'); else setSpin('off');
  showHint('');
  const t = G.t, who = t && t.seats[sp.seat] ? t.seats[sp.seat].name : 'Someone';
  for (let d = 0; d < SEATS; d++) plates[d].classList.toggle('turn', seatOf(d) === sp.seat);
  const sim = simulate(sp.seed, sp.power);
  const look = item('dreidel', sp.skin).look;
  audio.whirStart();
  scene.onSpinFrame = (rate, phase) => audio.whirSet(rate, phase);
  scene.spin({
    sim, letter: sp.letter, skin: sp.skin,
    onImpact: im => audio.knock(im.kind, im.v, look.kind),
    onDone: () => {
      audio.whirStop(); scene.onSpinFrame = null;
      if (!G.code || G.lastSpin !== sp.id) return;
      const L = LETTERS[sp.letter];
      const r = $('result'); r.hidden = false;
      r.innerHTML = `<div class="he">${L.he}</div><div class="nm">${L.name}!</div><div class="what">${esc(who)} ${L.say}.</div>`;
      r.style.animation = 'none'; void r.offsetWidth; r.style.animation = '';
      audio.chime(L.id);
      setTimeout(() => { if (G.lastSpin === sp.id) r.hidden = true; }, 2300);
      if (G.pendingState) { const s = G.pendingState; G.pendingState = null; applyState(s); }
    },
  });
}

// ---------- the spin meter ----------
function setSpin(s) {
  G.spin = s;
  $('spinbox').hidden = !(s === 'ready' || s === 'charging');
  $('meter').hidden = s !== 'charging';
  $('spinbtn').classList.toggle('charging', s === 'charging');
  $('spinbtn').textContent = s === 'charging' ? 'LET GO' : 'SPIN';
  if (s === 'ready') showHint('Your turn! Click SPIN to twist the dreidel.');
  else if (s === 'charging') showHint('Click again to let go. Higher on the meter = faster spin.');
  else if (s === 'off') { showHint(''); scene && (scene.holdRate = 0); }
}
function showHint(text) { $('spinhint').hidden = !text; $('spinhint').textContent = text; }
// Up and down in 1.2 s, lingering less near the top so MAX takes a good click.
function meterValue() { const x = ((performance.now() - G.meterT0) / 600) % 2, v = x < 1 ? x : 2 - x; return Math.pow(v, 1.5); }
function spinPress() {
  if (G.spin === 'ready') { audio.unlock(); G.meterT0 = performance.now(); setSpin('charging'); }
  else if (G.spin === 'charging') {
    G.power = meterValue(); setSpin('sent');
    if (G.power > 0.93) toast('MAX twist!');
    toHost('spin', { power: G.power });
  }
}
$('spinbtn').addEventListener('click', spinPress);
addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && (G.spin === 'ready' || G.spin === 'charging') && !e.repeat && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); spinPress(); } });

// ---------- shop ----------
let shopKind = 'dreidel', shopSel = null;
function openShop() {
  if (G.t) return;
  audio.click(); hideScreens();
  $('shop').hidden = false; shopKind = 'dreidel';
  if (innerWidth > 700) scene.setShift($('shop').offsetWidth / 2, 0); else scene.setShift(0, $('shop').offsetHeight / 2); shopSel = G.me.equip.dreidel;
  renderShop();
}
function previewKind() {
  if (shopKind === 'dreidel') { scene.camMode('shop-dreidel'); scene.centerDreidel(); scene.previewSpin(true); scene.setDreidelSkin(shopSel); }
  else if (shopKind === 'menorah') { scene.camMode('shop-menorah'); scene.previewSpin(false); scene.buildMenorah(shopSel); }
  else { scene.camMode('shop-table'); scene.previewSpin(false); scene.setTable(shopSel); }
}
function renderShop() {
  $('shop-gelt').textContent = fmt(G.me.gelt);
  $('shoptabs').innerHTML = '';
  for (const [k, label] of KINDS) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = k === shopKind ? 'on' : '';
    b.onclick = () => { shopKind = k; shopSel = G.me.equip[k]; scene.setLook(G.me.equip); renderShop(); audio.click(); };
    $('shoptabs').appendChild(b);
  }
  const box = $('shopitems'); box.innerHTML = '';
  for (const it of CATALOG[shopKind]) {
    const full = shopKind + ':' + it.id, owned = G.me.owned.includes(full), on = G.me.equip[shopKind] === it.id;
    const el = document.createElement('div'); el.className = 'item' + (shopSel === it.id ? ' sel' : '');
    el.innerHTML = `<span class="nm">${esc(it.name)}</span><span class="pr">${owned ? `<span class="own">${on ? 'In use' : 'Owned'}</span>` : `<span class="coin"></span>${it.price ? fmt(it.price) : 'Free'}`}</span><span class="bl">${esc(it.blurb)}</span>`;
    el.onclick = () => { shopSel = it.id; previewKind(); renderShop(); };
    if (shopSel === it.id && !on) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn gold act';
      b.textContent = owned ? 'Use this one' : `Buy for ${fmt(it.price)}`;
      b.disabled = !owned && G.me.gelt < it.price;
      if (b.disabled) b.textContent = `Need ${fmt(it.price - G.me.gelt)} more gelt`;
      b.onclick = async e => {
        e.stopPropagation(); b.disabled = true;
        try { G.me = owned ? await wallet.equip(full) : await wallet.buy(full); afterWallet(); if (!owned) { audio.chime('gimel'); toast(`${it.name}: yours!`); } renderShop(); }
        catch (err) { toast(err.message); b.disabled = false; }
      };
      el.appendChild(b);
    }
    box.appendChild(el);
  }
  previewKind();
}
$('b-shop').onclick = openShop;
$('b-shopclose').onclick = () => { scene.previewSpin(false); scene.setShift(0); scene.setLook(G.me.equip); showLobby(); };

// ---------- test hooks ----------
Object.assign(window.__dr, {
  join, leave, spinPress, meterValue, setSpin, openShop,
  host: () => G.host,
  forceSpin: power => toHost('spin', { power }),
});

boot().catch(e => { console.error(e); $('loading').textContent = 'Something went wrong: ' + e.message; });
