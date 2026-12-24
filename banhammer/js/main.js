import { Sim, NP, TPS, DT, SHIFT, LEGAL, PHANTOM, CHEATS } from './sim.js';
import { B, GROUND, TOWN, ARENA, POSTS } from './world.js';
import { View, BLOCK_COLOR, FACE } from './render.js';
import { itemName, ITEMS, GEAR, SLOTS } from './bags.js';
import { icon } from './icons.js';
import { sfx, wake, setMute, muted } from './audio.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const params = new URLSearchParams(location.search), newSeed = () => (Math.random() * 1e9) | 0;
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
await Promise.allSettled([document.fonts.load('600 20px "Barlow Condensed"'), document.fonts.load('800 20px "Barlow Condensed"')]);
const view = new View($('game'));
let sim, mode = 'title', sel = 0, follow = true, ores = false, acc = 0, evN = 0, review = null, clean = '', banning = false, sure = 0, shown = null, final = null, chatN = [];
const cam = { x: TOWN.x, y: GROUND + 16, z: TOWN.z + 26, yaw: 0, pitch: -.4, oy: .6, op: .42, dist: 7, fx: TOWN.x, fy: GROUND + 2, fz: TOWN.z };
const keys = new Set(); let bag = false, tip = -1; const mouse = { x: innerWidth / 2, y: innerHeight / 2 };

function load(seed) {
  sim = new Sim(seed); view.load(sim); evN = 0; acc = 0; review = null; banning = false; sure = 0; shown = final = null; chatN = []; clean = '';
  $('chat').innerHTML = $('reports').innerHTML = ''; $('reports').innerHTML = '<li class="none">Quiet so far.</li>'; $('end').textContent = 'End shift'; $('end').classList.remove('sure'); $('toast').className = ''; ores = false; follow = true; openBag(false);
}
function setMode(m) {
  mode = m; $('title').hidden = m !== 'title'; $('hud').hidden = !(m === 'play' || m === 'paused'); $('verdict').hidden = m !== 'verdict'; $('paused').hidden = m !== 'paused'; keys.clear();
}
function start(seed) { wake(); load(seed); setMode('play'); pick(0); toast('Click a player to follow them. Drag to look around.'); $('game').focus(); }

// ---- selecting and acting
function pick(id) { sel = id; banning = false; if (review) review = null; if (mode === 'play') { follow = true; clean = ''; panel(); } }
let toastT; function toast(s, bad) { const t = $('toast'); t.textContent = s; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 4200); }
const me = () => sim.players[sel];
const act = {
  clip() { if (!me().online) return toast(`${me().name} is offline.`); sim.clip(sel); sfx.clip(); toast(`Saved the last 10 seconds of ${me().name}.`); },
  review() { if (review) { review = null; return; } if (sim.t < 2) return; follow = true; review = { t0: Math.max(0, sim.t - 10), t1: sim.t, t: Math.max(0, sim.t - 10) }; },
  bait() { const e = sim.bait(sel); if (e) toast(e, true); else toast(`Bait buried near ${me().name}. You'll hear an alarm if anyone digs it up.`); },
  haunt() { const e = sim.haunt(sel); if (e) toast(e, true); else toast(`A phantom is standing behind ${me().name} for 12 seconds.`); },
  freeze() { const p = me(); if (!p.online) return; p.frozen ? sim.unfreeze(sel) : sim.freeze(sel); },
  bags() { openBag(!bag); },
  ask(q) { sim.ask(sel, q); },
  clear() { sim.judge(sel, 'clear'); }, warn() { sim.judge(sel, 'warn'); }, kick() { sim.judge(sel, 'kick'); },
  ban() { banning = !banning; }, cancel() { banning = false; },
  reason(c) { banning = false; if (!me().online && !me().back) return; const id = sel; review = null; follow = true; if (me().online && view.chars[id].g.visible) { sfx.drop(); view.ban(id, () => sfx.slam()); } else sfx.slam(); sim.judge(id, 'ban', c); },
};
function doAct(a, v) { if (mode !== 'play') return; if (me().verdict === 'ban' && a !== 'review' && a !== 'bags') return; sfx.click(); act[a](v); clean = ''; panel(); }

// ---- panels
function where(p) {
  if (p.verdict === 'ban') return 'Banned'; if (!p.online) return 'Kicked, rejoining soon'; if (p.dead > 0) return 'Dead, respawning'; if (p.frozen) return 'Frozen';
  if (p.sy < 10) return 'Down in the mine'; if (p.sy < GROUND) return 'On the mine stairs'; if (Math.hypot(p.sx - ARENA.x, p.sz - ARENA.z) < 9) return 'In the mob arena'; if (Math.hypot(p.sx - TOWN.x, p.sz - TOWN.z) < 15) return 'In town';
  const o = POSTS.find(q => Math.hypot(p.sx - q.x, p.sz - q.z) < 5); return o ? 'At ' + o.name : 'Out in the woods';
}
function live() {
  $('clock').textContent = fmt(Math.max(0, SHIFT - sim.t)); $('online').textContent = `${sim.players.filter(p => p.online).length} online`;
  const h = sim.players.map((p, k) => `<li class="${k === sel ? 'sel' : ''}"><button type="button" data-p="${k}" class="${p.online ? '' : 'off'}"><span class="n">${k + 1}</span><i style="background:${p.look.shirt}"></i><span>${esc(p.name)}</span>${p.verdict ? `<span class="mk ${p.verdict}">${{ ban: 'Banned', kick: 'Kicked', warn: 'Warned', clear: 'Cleared' }[p.verdict]}</span>` : sim.reports.some(r => r.about === k) ? '<span class="mk rep">Reported</span>' : '<span></span>'}<span class="ping">${p.online ? p.ping : ''}</span></button></li>`).join('');
  if (h !== live.h) { live.h = h; const f = document.activeElement?.dataset?.p; $('players').innerHTML = h; if (f !== undefined) $('players').querySelector(`[data-p="${f}"]`)?.focus(); }
  $('cam').classList.toggle('on', follow); $('cam').lastElementChild.textContent = follow ? 'Following' : 'Free camera'; $('ore').classList.toggle('on', ores); $('replay').hidden = !review;
  panel(); graph(); bagUi();
}
function panel() {
  const p = me(), s = p.stats, n = sim.clips.filter(c => c.pid === sel).length, banned = p.verdict === 'ban';
  const st = p.role === 'miner' ? [['Stone', s.stone], ['Coal', s.coal], ['Iron', s.iron], ['Diamond', s.diamond]] : p.role === 'fighter' ? [['Kills', s.kills], ['Deaths', s.deaths], ['Swings', s.swings], ['Hits', s.hits]] : [['Metres', Math.floor(s.metres / 10) * 10], ['Ping', p.ping]];
  const sig = [sel, p.name, where(p), p.verdict, banning, n, sim.baits, sim.phantoms, p.frozen, Object.keys(p.asked).length, !!review, bag].join('|');
  if (sig !== clean) {
    clean = sig; const b = (a, t, x = '') => `<button type="button" data-a="${a}" ${x}>${t}</button>`, q = { work: 'What have you been doing?', cheat: 'Are you cheating?', how: 'Explain yourself.' }, focus = document.activeElement?.dataset?.a;
    $('case').innerHTML = `<h2>${esc(p.name)}</h2><p class="where">${where(p)}</p><dl class="stats"></dl><canvas id="graph" width="532" height="140" aria-label="Speed over the last 12 seconds"></canvas><div class="cap"><span>Speed, last 12 seconds</span><span id="spd"></span></div>`
      + `<div class="tools">${b('bags', `<kbd>I</kbd> ${bag ? 'Close inventory' : 'Look in inventory'}`, 'style="grid-column:1/3"')}</div>` + (banned ? `<p>Banned for ${CHEATS[p.reason].toLowerCase()}.</p>` : `<div class="tools">${b('clip', '<kbd>C</kbd> Save clip')}${b('review', `<kbd>R</kbd> ${review ? 'Back to live' : 'Replay 10 s'}`)}${b('bait', `<kbd>B</kbd> Bury bait (${sim.baits})`)}${b('haunt', `<kbd>G</kbd> Phantom (${sim.phantoms})`)}${b('freeze', `<kbd>Z</kbd> ${p.frozen ? 'Unfreeze' : 'Freeze and question'}`, 'style="grid-column:1/3"')}</div>`
      + (p.frozen ? `<div class="ask">${Object.entries(q).map(([k, t]) => p.asked[k] ? `<div><p class="sub">${t}</p><p class="qa">${esc(p.asked[k])}</p></div>` : `<button type="button" data-a="ask" data-v="${k}">${t}</button>`).join('')}</div>` : '')
      + (banning ? `<p class="sub">Ban for what?</p><div class="v r">${Object.entries(CHEATS).map(([k, t]) => `<button type="button" class="ban" data-a="reason" data-v="${k}">${t}</button>`).join('')}${b('cancel', 'Cancel')}</div>` : `<p class="sub">Your call <span>${n ? `${n} clip${n > 1 ? 's' : ''} on file` : ''}</span></p><div class="v">${b('clear', 'Clear')}${b('warn', 'Warn')}${b('kick', 'Kick')}${b('ban', 'Ban', 'class="ban"')}</div>`));
    if (focus) $('case').querySelector(`[data-a="${focus}"]`)?.focus();
  }
  const h = st.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''), d = $('case').querySelector('.stats'); if (d.innerHTML !== h) d.innerHTML = h;
}
// ---- the inventory, laid out the way its owner sees it. They get no hint that you are looking.
const slotEl = k => `<button type="button" class="slot" data-s="${k}" disabled></button>`, range = (a, b) => Array.from({ length: b - a }, (_, k) => slotEl(a + k)).join('');
$('gear').innerHTML = range(GEAR, SLOTS); $('packed').innerHTML = range(9, GEAR); $('hotbar').innerHTML = range(0, 9);
const slots = [...document.querySelectorAll('#bag .slot')].sort((a, b) => a.dataset.s - b.dataset.s), bagT = () => review ? review.t : sim.t;
function openBag(on) { bag = on; tip = -1; $('bag').hidden = !on; $('hud').classList.toggle('bagged', on); if (on) bagUi(); }
function bagUi() {
  if (!bag) return; const p = me(), { s, sel: held } = p.bag.at(bagT()), hp = sim.hpAt(sel, bagT());
  if (bagUi.pid !== sel) { bagUi.pid = sel; tip = -1; }
  $('bagName').textContent = p.name; $('bagNote').textContent = review ? `As it was ${Math.max(0, Math.round(sim.t - review.t))} s ago` : p.online ? '' : 'When they left';
  const hearts = Array.from({ length: 10 }, (_, k) => `<i class="${hp >= k * 2 + 2 ? 'full' : hp > k * 2 ? 'half' : ''}"></i>`).join(''); if (bagUi.hearts !== hearts) { bagUi.hearts = hearts; $('hearts').innerHTML = hearts; $('hearts').setAttribute('aria-label', `Health ${Math.ceil(hp)} of 20`); }
  $('holding').textContent = s[held] ? named(s[held]) : 'Nothing';
  slots.forEach((el, k) => {
    const i = s[k], w = i && i.max && i.left < i.max ? Math.round(i.left / i.max * 100) : 0, key = i ? `${i.id}${i.tier}${i.hat}${p.look.shirt}${i.n}${i.label}${w}` : ''; el.classList.toggle('held', k === held); if (el.key === key) return; el.key = key; el.disabled = !i;
    el.innerHTML = i ? `<img src="${icon(i, p.look, view.mat.map.image, b => FACE[b])}" alt="">${i.n > 1 ? `<b>${i.n}</b>` : ''}${w ? `<u><s style="width:${w}%;background:hsl(${w * 1.2} 75% 52%)"></s></u>` : ''}` : ''; if (i) el.setAttribute('aria-label', about(i)); else el.setAttribute('aria-label', 'Empty');
  });
  $('tip').textContent = tip >= 0 && s[tip] ? about(s[tip]) : 'Point at or tap an item for details.';
}
const named = i => i.label ? `"${i.label}" (${itemName(i).toLowerCase()})` : itemName(i), about = i => `${named(i)}${i.n > 1 ? `, ${i.n}` : ''}${i.max ? `. Durability ${i.left} of ${i.max}` : ''}`;
for (const ev of ['pointerover', 'focusin', 'click']) $('bag').addEventListener(ev, e => { const b = e.target.closest('.slot'); if (b) { tip = +b.dataset.s; bagUi(); } });
$('bagClose').onclick = () => doAct('bags'); addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
function doll() {
  if (!bag || mode !== 'play') return null; const c = $('doll'), r = c.getBoundingClientRect(), k = (v, m) => Math.max(-1, Math.min(1, v / m));
  return { k: sel, canvas: c, yaw: k(mouse.x - r.left - r.width / 2, 420) * 1.1, pitch: k(mouse.y - r.top - r.height * .3, 420) * .55, held: me().bag.heldAt(bagT()) };
}
function graph() {
  const c = $('graph'); if (!c) return; const g = c.getContext('2d'), v = sim.speeds(sel, review ? review.t : sim.t), w = c.width, h = c.height, y = s => h - 6 - Math.min(s, 24) / 24 * (h - 12); g.clearRect(0, 0, w, h);
  v.forEach((s, k) => { g.fillStyle = s > LEGAL + .7 ? '#ff5a36' : '#7f9bd1'; const Y = y(s); g.fillRect(k * w / v.length, Y, w / v.length - 2, h - Y); });
  g.fillStyle = '#ffc93c'; g.fillRect(0, y(LEGAL), w, 3); g.font = '600 25px "Barlow Condensed"'; g.fillText('Legal limit', 8, y(LEGAL) - 8);
  $('spd').textContent = `${v[v.length - 1].toFixed(1)} blocks/s`;
}
function chat(html, cls = '') { const li = document.createElement('li'); li.className = cls; li.innerHTML = html; $('chat').append(li); while ($('chat').children.length > 7) $('chat').firstChild.remove(); }

// ---- what happens on the server
function near(x, y, z) { const d = Math.hypot(x - cam.fx, y - cam.fy, z - cam.fz); return Math.max(0, 1 - d / 22) ** 2; }
function events() {
  for (; evN < sim.events.length; evN++) {
    const e = sim.events[evN], n = e.pid >= 0 ? sim.players[e.pid].name : '';
    if (e.type === 'break') { if (!review) { const v = near(e.x, e.y, e.z); if (v > .02) { sfx.dig(v); view.burst(e.x + .5, e.y + .5, e.z + .5, BLOCK_COLOR[e.b] || '#8b8f98', 8); } } }
    else if (e.type === 'place') { const v = near(e.x, e.y, e.z); if (v > .02) sfx.place(v); }
    else if (e.type === 'hit') { if (!review) { const v = near(e.x, e.y, e.z); if (v > .02) { sfx.hit(v * .7); view.burst(e.x, e.y + 1, e.z, e.q >= NP ? '#93b86c' : '#ff6a5a', 5, 2, .1); } } }
    else if (e.type === 'chat') chat(`<b>${esc(sim.players[e.from]?.name || 'Server')}</b> ${esc(e.text)}`);
    else if (e.type === 'owner') { chat(`<b>Owner, to you</b> ${esc(e.text)}`, 'own'); toast(`Message from the owner: ${sim.players[sim.nephew].name} is the nephew.`); }
    else if (e.type === 'kill') chat(`${esc(sim.players[e.q].name)} was flattened by ${esc(n)}`, 'sys');
    else if (e.type === 'join') chat(`${esc(n)} joined the game`, 'sys');
    else if (e.type === 'report') { sfx.report(); const r = e.report, li = document.createElement('li'); li.innerHTML = `<button type="button" data-p="${r.about}">${esc(r.text)}<small>${esc(sim.players[r.by].name)}, ${fmt(r.t)} in</small></button>`; $('reports').querySelector('.none')?.remove(); $('reports').prepend(li); }
    else if (e.type === 'bait') { sfx.alarm(); toast(`${n} dug up your bait. Saved to their file.`, true); }
    else if (e.type === 'phantom') { sfx.alarm(); toast(`${n} hit the phantom. Saved to their file.`, true); }
    else if (e.type === 'phantomEnd') { if (sim.events.slice(Math.max(0, evN - 12), evN).every(k => k.type !== 'phantom')) toast('The phantom faded. Nobody touched it.'); }
    else if (e.type === 'verdict' && (e.verdict === 'ban' || e.verdict === 'kick')) chat(`${esc(n)} was ${e.verdict === 'ban' ? `banned for ${CHEATS[e.reason].toLowerCase()}` : 'kicked by a moderator'}`, 'sys');
    else if (e.type === 'end') finish();
  }
}

// ---- the verdict
function finish() {
  final = sim.results(); sfx.end(); setMode('verdict'); review = null;
  $('grade').textContent = final.grade; $('sum').textContent = final.caught === final.cheaters ? `You caught all ${final.cheaters} cheaters` : `You caught ${final.caught} of ${final.cheaters} cheaters`; $('score').textContent = `${final.score} of ${final.max} points`; $('owner').textContent = final.owner;
  const best = +localStorage.getItem('banhammer.best') || -9999; if (final.score / final.max > best / 100 || best === -9999) { localStorage.setItem('banhammer.best', Math.round(final.score / final.max * 100)); localStorage.setItem('banhammer.grade', final.grade); }
  $('rows').innerHTML = final.rows.map((r, k) => `<li class="${r.p.cheat ? 'guilty' : 'fine'}"><button type="button" data-r="${k}"><i style="background:${r.p.look.shirt}"></i><b>${esc(r.p.name)}</b><span class="t">${r.truth}</span><small>${r.p.verdict ? { ban: `You banned them for ${(CHEATS[r.p.reason] || '').toLowerCase()}. `, kick: '', warn: '', clear: '' }[r.p.verdict] : ''}${r.note} ${r.pts > 0 ? '+' : ''}${r.pts}</small></button></li>`).join('');
  show(final.rows.findIndex(r => r.p.cheat && r.p.verdict !== 'ban') >= 0 ? final.rows.findIndex(r => r.p.cheat && r.p.verdict !== 'ban') : final.rows.findIndex(r => r.p.cheat));
}
function show(k) {
  const p = sim.players[k], b = sim.best(k); sel = k; shown = { ...b, t: b.t0, pid: k, role: p.role, hits: sim.events.filter(e => e.type === 'hit' && e.pid === k) };
  [...$('rows').children].forEach((li, j) => li.classList.toggle('sel', j === k)); ores = p.role === 'miner'; cam.op = ores ? .95 : .5; cam.dist = ores ? 17 : p.role === 'fighter' ? 7 : 11; cam.snap = true;
  $('caption').textContent = { xray: 'They tunneled straight to diamonds they had no way of seeing.', aura: 'Red lines are hits on something they weren\'t facing. Blue is where they were looking.', speed: 'Nine blocks a second, all the way. The legal limit is 5.6.' }[p.cheat] || { lucky: 'Straight lines, even branches. The seam was just there.', pro: 'Every hit lands in front of them. They are simply good.', laggy: 'They stop, then jump to catch up. Their average speed is legal.' }[p.trait] || { miner: 'An honest tunnel, one branch at a time.', fighter: 'They face everything they hit.', runner: 'A legal run, start to finish.' }[p.role];
}

// ---- camera
function camera(dt) {
  const C = view.cam, tf = shown ? shown.t * TPS : review ? review.t * TPS : sim.tick - 1 + acc / DT;
  if (mode === 'title') { const a = performance.now() / 1000 * (reduced ? 0 : .06) + .6; C.position.set(TOWN.x + Math.cos(a) * 33, GROUND + 19, TOWN.z + Math.sin(a) * 33); C.lookAt(TOWN.x, GROUND + 1, TOWN.z); cam.fx = TOWN.x; cam.fz = TOWN.z; return tf; }
  if (follow || shown) {
    const c = view.chars[sel], p = c.g.position; if (c.g.visible || cam.snap) { const k = cam.snap ? 1 : 1 - Math.exp(-dt * 9); cam.fx += (p.x - cam.fx) * k; cam.fy += (p.y + 1.2 - cam.fy) * k; cam.fz += (p.z - cam.fz) * k; cam.snap = false; }
    if (shown && !reduced) cam.oy += dt * .12;
    const h = Math.cos(cam.op) * cam.dist; cam.x = cam.fx + Math.sin(cam.oy) * h; cam.z = cam.fz + Math.cos(cam.oy) * h; cam.y = cam.fy + Math.sin(cam.op) * cam.dist; cam.yaw = cam.oy + Math.PI; cam.pitch = -cam.op;
  } else {
    const v = (keys.has('ShiftLeft') ? 34 : 14) * dt, f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), u = (keys.has('Space') || keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0), cp = Math.cos(cam.pitch);
    cam.x += (Math.sin(cam.yaw) * cp * f - Math.cos(cam.yaw) * r) * v; cam.z += (Math.cos(cam.yaw) * cp * f + Math.sin(cam.yaw) * r) * v; cam.y += (Math.sin(cam.pitch) * f + u) * v; cam.x = Math.max(-20, Math.min(116, cam.x)); cam.z = Math.max(-20, Math.min(116, cam.z)); cam.y = Math.max(2, Math.min(80, cam.y)); cam.fx = cam.x; cam.fy = cam.y; cam.fz = cam.z;
  }
  C.position.set(cam.x, cam.y, cam.z); const cp = Math.cos(cam.pitch); C.lookAt(cam.x + Math.sin(cam.yaw) * cp, cam.y + Math.sin(cam.pitch), cam.z + Math.cos(cam.yaw) * cp);
  // keep the subject clear of the side panels
  const wide = innerWidth > 820, W = innerWidth, H = innerHeight - 52, ox = shown && wide ? -235 : bag && mode !== 'verdict' && W >= 1100 ? 249 : 0, oy = wide ? 0 : shown ? H * .31 : H * .18; ox || oy ? C.setViewOffset(W, H, ox, oy, W, H) : C.clearViewOffset(); return tf;
}
function free() { if (follow) { follow = false; clean = ''; } }

let last = performance.now(), ui = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; tickFrame(dt);
}
function tickFrame(dt) {
  if (mode === 'play') { acc += dt; while (acc >= DT && mode === 'play') { acc -= DT; sim.step(); if (sim.events.length > evN) events(); } if (review) { review.t += dt * .5; if (review.t >= review.t1) { review = null; clean = ''; } } }
  else if (mode === 'title') { acc += dt; while (acc >= DT) { acc -= DT; if (sim.t < SHIFT - 1) sim.step(); } evN = sim.events.length; }
  if (shown) { shown.t += dt * (shown.role === 'fighter' ? .45 : .8); if (shown.t > shown.t1 + .4) { shown.t = shown.t0; cam.snap = true; } }
  const tf = camera(dt), paused = mode === 'paused';
  view.draw(Math.max(0, tf), paused ? 0 : dt, { sel: mode === 'title' ? -1 : sel, ores: ores && mode !== 'title', focus: { x: cam.fx, z: cam.fz }, clean: mode === 'title', still: false, proof: shown, doll: doll() });
  if ((ui -= dt) <= 0 && mode === 'play') { ui = .12; live(); }
}

// ---- input
let drag = null; const G = $('game');
G.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, far: 0 }; G.setPointerCapture(e.pointerId); wake(); });
G.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy); if (drag.far < 5) return; if (follow || shown) { cam.oy -= dx * .006; cam.op = Math.max(-.5, Math.min(1.5, cam.op + dy * .005)); } else { cam.yaw -= dx * .004; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch - dy * .004)); } });
G.addEventListener('pointerup', e => { if (drag && drag.far < 5 && mode === 'play') { const r = G.getBoundingClientRect(), k = view.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (k >= 0) { sfx.click(); pick(k); } } drag = null; });
G.addEventListener('pointercancel', () => drag = null);
G.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(2.5, Math.min(40, cam.dist * Math.exp(e.deltaY * .001))); }, { passive: false });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.a) doAct(b.dataset.a, b.dataset.v); else if (b.dataset.p !== undefined) { sfx.click(); pick(+b.dataset.p); live(); } else if (b.dataset.r !== undefined) show(+b.dataset.r);
});
const pause = on => { if (on && mode === 'play') setMode('paused'); else if (!on && mode === 'paused') setMode('play'); };
let guidePaused = false; const guide = on => { if (on && mode === 'play') { pause(true); guidePaused = true; } $('guide').hidden = !on; if (on) $('closeGuide').focus(); else if (guidePaused) { guidePaused = false; pause(false); } };
$('start').onclick = () => start(params.has('seed') ? +params.get('seed') : newSeed()); $('again').onclick = () => start(newSeed()); $('same').onclick = () => start(sim.seed);
$('openGuide').onclick = $('help').onclick = () => guide(true); $('closeGuide').onclick = () => guide(false); $('pause').onclick = () => pause(true); $('resume').onclick = () => pause(false);
$('end').onclick = () => { if (performance.now() - sure < 3500 && sure) { sim.end(); events(); return; } sure = performance.now(); $('end').textContent = 'Really end it?'; $('end').classList.add('sure'); setTimeout(() => { sure = 0; $('end').textContent = 'End shift'; $('end').classList.remove('sure'); }, 3500); };
const toggleFollow = () => { if (follow) free(); else { follow = true; } live(); }, toggleOre = () => { ores = !ores; if (ores && follow) { cam.dist = Math.max(cam.dist, 13); cam.op = Math.max(cam.op, .7); } live(); };
$('cam').onclick = toggleFollow; $('ore').onclick = toggleOre; $('unreplay').onclick = () => { review = null; live(); };
const muteUi = () => $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').onclick = () => { wake(); setMute(!muted); muteUi(); }; muteUi();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('guide').hidden) { if (e.code === 'Escape') guide(false); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'paused') pause(false); else if (review) review = null; else if (bag) doAct('bags'); else if (banning) { banning = false; panel(); } else pause(true); return; }
  if (mode !== 'play') return;
  if (/^(Key[WASDQE]|Space|ShiftLeft)$/.test(e.code)) { if (e.code === 'Space' && e.target.closest?.('button')) return; if (/Key[WASDQE]|Space/.test(e.code)) free(); keys.add(e.code); e.preventDefault(); return; }
  if (e.repeat) return; const d = /^Digit([1-8])$/.exec(e.code); if (d) { sfx.click(); pick(+d[1] - 1); live(); return; }
  const k = { KeyC: 'clip', KeyR: 'review', KeyB: 'bait', KeyG: 'haunt', KeyZ: 'freeze', KeyI: 'bags' }[e.code]; if (k) doAct(k); else if (e.code === 'KeyF') toggleFollow(); else if (e.code === 'KeyX') toggleOre();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); addEventListener('resize', () => view.resize());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---- the logo, one block at a time
{
  const rows = { B: ['1110', '1001', '1110', '1001', '1001', '1110'], A: ['0110', '1001', '1001', '1111', '1001', '1001'], N: ['1001', '1101', '1101', '1011', '1011', '1001'], H: ['1001', '1001', '1111', '1111', '1001', '1001'], M: ['10001', '11011', '11111', '10101', '10001', '10001'], E: ['1111', '1000', '1110', '1000', '1000', '1111'], R: ['1110', '1001', '1001', '1110', '1010', '1001'] };
  const word = 'BANHAMMER', S = 18, c = $('logo'), g = c.getContext('2d'), w = [...word].reduce((s, l) => s + rows[l][0].length + 1, -1); c.width = w * S + 12; c.height = 6 * S + 22;
  for (const pass of [0, 1]) { let x0 = 0; [...word].forEach((l, n) => { rows[l].forEach((r, y) => [...r].forEach((b, x) => { if (b !== '1') return; const X = (x0 + x) * S + 2, Y = y * S + 2, hot = n > 2; if (!pass) { g.fillStyle = '#141a26'; g.fillRect(X - 2, Y - 2, S + 12, S + 20); g.fillStyle = hot ? '#a82e14' : '#8f97a8'; g.fillRect(X, Y, S + 6, S + 12); } else { g.fillStyle = hot ? '#ff5a36' : '#f3f1e8'; g.fillRect(X, Y, S, S); g.fillStyle = hot ? '#ff8262' : '#ffffff'; g.fillRect(X, Y, S, 4); g.fillStyle = '#0000001c'; g.fillRect(X + S - 2, Y, 2, S); } })); x0 += rows[l][0].length + 1; }); }
}
$('record').textContent = localStorage.getItem('banhammer.grade') ? `Best shift: ${localStorage.getItem('banhammer.grade')}` : '';
load(params.has('seed') ? +params.get('seed') : newSeed()); view.resize(); setMode('title'); requestAnimationFrame(frame);
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__ban = { get sim() { return sim; }, view, cam, start, pick, doAct, show, get mode() { return mode; }, skip(s) { for (let k = 0; k < s * TPS && !sim.over; k++) sim.step(); events(); while (view.editN < sim.edits.length || view.dirty.size) view.edits(); if (mode === 'play') live(); }, frame: tickFrame };
