// Everything printed over the match: score and clock, snowballs, crosshair, warnings, who got whom, banners, results.
//
//   const hud = createHud(uiElement, app)   -> { show(on), update(dt, app), event(e, ctx) }     called by main.js, see its header
//
// Rules of the house: the page is touched only when a value changed (put.* in ui-kit.js remembers), nothing is measured during
// a frame, moving things move by transform alone, and names are other people's text: always text nodes.
import { MATCH, PACK, WALL, ROLL, MOVE, TICK } from './shared/tune.js';
import { gradeOf, windAt } from './shared/physics.js';
import { LEVELS } from './shared/levels/index.js';
import { h, art, put, loadSettings, keyName, clock, store, TEAM_NAME, TEAM_MARK, PIP, BALL, ICON, PLATE, LOOK, lookArt, SNOWCAP } from './ui-kit.js';

const LIVE = { fight: 1, whiteout: 1 }, GRADE = { powder: 'Powder', packed: 'Packed', ice: 'Ice' };
const PHASE = { warmup: 'Warm-up', prep: 'Prep', fight: 'Fight', whiteout: 'Whiteout', roundEnd: 'Round over', matchEnd: 'Match over' };
const PART = { head: 'Head', body: 'Body', legs: 'Legs' };
// Dry, and short enough for a narrow column. Picked by the hit itself, so everybody reads the same verb.
const VERB = {
  far: ['airmailed', 'posted', 'reached out to', 'sent a card to'],
  head: ['unhatted', 'gave brain freeze to', 'rang', 'parted the hair of'],
  legs: ['took the knees off', 'tripped', 'swept', 'grounded'],
  ice: ['iced', 'filed a hard complaint against', 'left a mark on', 'glazed'],
  powder: ['dusted', 'lightly seasoned', 'powdered', 'sugared'],
  packed: ['evicted', 'served', 'rezoned', 'had words with', 'removed', 'benched', 'notified', 'snowed'],
};
const SORRY = {
  head: ['Your hat took most of it.', 'You will hear that for a while.'], body: ['Centre of the coat. Tidy.', 'Straight down the collar.'], legs: ['Below the belt, above the boots.', 'You never liked those knees.'],
};
const pick = (list, n) => list[Math.abs(n | 0) % list.length];
export function verbFor(e) {
  const g = Number.isFinite(e.q) ? gradeOf(e.q) : 'packed', n = (e.ball | 0) * 7 + e.slot * 3 + e.by;
  return pick(VERB[e.dist > 19 ? 'far' : n % 3 && g !== 'packed' ? g : e.part === 'body' ? 'packed' : e.part] || VERB.packed, n >> 1);
}

// Shown one at a time until you have done the thing once. {pack} becomes the key it is bound to; the second text is for glass.
const TIPS = [
  { id: 'move', on: (s, m) => m.alive && s.phase !== 'warmup', text: '{forward}{left}{back}{right} to move, {sprint} to run.', glass: 'Left thumb moves. Push further to run.', pad: 'Left stick moves you, press {sprint} to run.' },
  { id: 'pack', on: (s, m) => m.alive && m.ammo.length < PACK.carry && s.phase !== 'warmup', text: 'Hold {pack} to pack a snowball. Longer makes it harder: powder, packed, ice.', glass: 'Hold the snowball-in-hands button to pack. Longer makes it harder.' },
  { id: 'wall', on: (s, m) => m.alive && s.phase === 'prep' && m.builds > 0, text: 'Hold {build} to put up a snow wall. You get one a round.', glass: 'Hold the wall button to put up a snow wall. One a round.' },
  { id: 'throw', on: (s, m) => m.alive && LIVE[s.phase] && m.ammo.length, text: 'Hold {throw} to wind up, let go to throw. Your feet stay put until it is gone.', glass: 'Hold the big button to wind up, drag to aim, let go to throw.' },
  { id: 'roll', on: (s, m) => m.alive && LIVE[s.phase], text: '{roll} to dodge roll. No magic in it: you are just small and in a hurry.', glass: 'The round arrow is a dodge roll. No magic in it: you are just small.' },
  { id: 'crouch', on: (s, m) => m.alive && LIVE[s.phase], text: 'Hold {crouch} to duck behind things.', glass: 'The double arrow ducks behind things.' },
  { id: 'cancel', on: (s, m) => m.act === 'windup', text: '{aim} calls off a throw. Otherwise it is a steadier aim.', glass: 'Slide onto the cross to call a throw off.' },
  { id: 'view', on: (s, m) => m.alive && s.phase === 'prep', text: '{view} looks through your own eyes. Again to come back.', glass: 'The eye button looks through your own eyes.' },
];

export function createHud(ui, app) {
  loadSettings(app);
  const cap = c => h('kbd', null, c);

  // ---------------------------------------------------------------------------------------------- what is on the glass
  const side = () => { const el = h('div.side'), mark = h('i.mark'), name = h('b.team'), score = h('b.score'), pips = Array.from({ length: 8 }, () => h('i.pip', null, art(PIP))); el.append(h('div.tab', null, mark, name, score), h('div.pips', null, pips)); return { el, mark, name, score, pips }; };
  const L = side(), R = side(); L.el.classList.add('own'); R.el.classList.add('foe');
  const phase = h('div.phase'), time = h('div.time'), round = h('div.round');
  const arrow = h('i.arrow', null, art(ICON.wind)), gust = h('b'), wind = h('div.wind', { title: 'Wind' }, arrow, gust, h('span', null, 'm/s'));
  const top = h('div.h-top', null, L.el, h('div.clock', null, phase, time, round), R.el, wind);

  const ping = h('span.ping'), room = h('span.room'), corner = h('div.h-corner', null, room, ping);
  const feed = h('ol.h-feed', { 'aria-live': 'off' });
  const cross = h('div.h-cross', null, art('<svg viewBox="-50 -50 100 100"><g class="ink"><path d="M0-19V-10M0 19V10M-19 0H-10M19 0H10"/><circle r="1.600"/></g><g class="pen"><path d="M0-19V-10M0 19V10M-19 0H-10M19 0H10"/><circle r="1.600"/></g><circle class="rail" r="31"/><circle class="charge" r="31" pathLength="100" transform="rotate(-90)"/><path class="got" d="M-15-15l8 8M15-15l-8 8M-15 15l8-8M15 15l-8-8"/></svg>'));
  const ring = cross.querySelector('.charge'), call = h('div.h-call'), edge = h('div.h-edge', { 'aria-hidden': 'true' }), names = h('div.h-names', { 'aria-hidden': 'true' });
  const chevrons = Array.from({ length: 4 }, () => { const el = h('i', { hidden: true }, art(ICON.incoming)); edge.append(el); return el; });

  const workFill = h('i.fill'), workName = h('b'), workSteps = [PACK.powder, PACK.packed, PACK.ice].map(s => h('i.step', { style: `left:${(s / PACK.ice * 100).toFixed(1)}%` }));
  const work = h('div.h-work', { hidden: true }, workName, h('div.gauge', null, workFill, workSteps));
  const slots = Array.from({ length: PACK.carry }, () => h('i.ball')), grade = h('b.grade'), breath = h('i'), rollFill = h('i.cool'), rollBox = h('div.tool.rollbox', null, art(ICON.roll), rollFill, h('kbd')), wallBox = h('div.tool.wallbox', null, art(ICON.wall), h('kbd'));
  const kit = h('div.h-kit', null, rollBox, h('div.rack', null, h('div.balls', null, slots), h('div.breath', null, breath)), wallBox, grade);

  const tip = h('div.h-tip', { hidden: true, role: 'status' }), manners = h('div.h-manners', { hidden: true });
  const outWho = h('b.who'), outFacts = h('dl'), outLine = h('p');
  const out = h('section.h-out', { hidden: true }, h('header', null, 'Notice of removal'), h('p.by', null, 'Removed from play by'), outWho, outFacts, outLine, h('div.stamp', null, 'Out'));
  const watchName = h('b'), watchHint = h('span'), watch = h('div.h-watch', { hidden: true }, h('span.eye', null, 'Watching'), watchName, watchHint);
  const bigText = h('b'), bigSub = h('span'), banner = h('div.h-banner', { hidden: true, role: 'status' }, h('div.tape', null, bigText), bigSub);
  const notice = h('div.h-notice', { hidden: true, role: 'status' });

  const board = h('section.h-board', { hidden: true }), boardHead = h('header'), boardCols = [0, 1].map(() => boardColumn()); board.append(boardHead, h('div.cols', null, boardCols.map(c => c.el)));
  const end = h('section.h-end', { hidden: true });
  const root = h('div.hud', { hidden: true }, names, edge, top, corner, feed, cross, call, work, kit, tip, manners, out, watch, banner, notice, board, end);
  ui.append(root);

  function boardColumn() {
    const title = h('b'), score = h('b'), mark = h('i.mark'), rows = Array.from({ length: 8 }, () => { const face = h('i.face'), name = h('span.name'), hits = h('span.n'), outs = h('span.n'), rolls = h('span.n'), el = h('li', null, face, name, hits, outs, rolls); return { el, face, name, hits, outs, rolls }; });
    return { el: h('div.col', null, h('div.head', null, mark, title, score), h('div.legend', null, h('span'), h('span.n', null, 'Hits'), h('span.n', null, 'Out'), h('span.n', null, 'Rolls')), h('ol', null, rows.map(r => r.el))), title, score, mark, rows };
  }

  // ---------------------------------------------------------------------------------------------- memory
  let W = 1, H = 1; const size = () => { W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight; };
  new ResizeObserver(size).observe(root);
  let session = null, offs = [], slow = 0, slower = 0, wx = 0, wz = 0, myTeam = -1, stood = [8, 8], t = 0, bannerEnd = 0, noticeEnd = 0, callEnd = 0, outAt = -1e9, gotAt = -1e9, lastCount = 0, seenMatch = '', touchSide = '';
  let hitsNow = new Map(), grudges = new Map(), feedRows = [], tipOn = null, tipSig = '', buildAt = 0, tipT = 0, moved = 0, lastX = 0, lastZ = 0, firstWas = null, watched = -2, sight = 0, boardOn = false, again = false, haveEnd = false, moving = false;
  const seenEnemy = new Uint8Array(16), learnt = new Set((store.get('sbs.tips', '') || '').split(',').filter(Boolean)), spent = {}, sees = { x: 0, y: 0, z: 0 };
  const learn = id => { if (learnt.has(id)) return; learnt.add(id); store.set('sbs.tips', [...learnt].join(',')); if (tipOn === id) { tipOn = null; tipT = 0; put.show(tip, false); } };
  const say = (text, sub = '', tone = '', secs = 2) => { put.text(bigText, text); put.text(bigSub, sub); again = !again; banner.className = `h-banner ${again ? 'a' : 'b'} ${tone}`; banner.style.setProperty('--for', secs + 's'); put.show(bigSub, !!sub); banner.hidden = false; bannerEnd = t + secs; };      // a and b are the same animation twice: changing the name restarts it
  const tell = (text, secs = 4) => { notice.textContent = text; notice.hidden = false; noticeEnd = t + secs; };
  const shout = (text, tone = '') => { call.textContent = text; call.className = 'h-call on ' + tone; callEnd = t + 1.5; };
  const nameOf = s => app.state?.players?.[s]?.name || 'Somebody', teamOf = s => app.state?.players?.[s]?.team ?? 0;

  function reset() {
    for (const f of offs) f(); offs = []; session = app.session; feedRows.forEach(r => r.el.remove()); feedRows = []; hitsNow.clear(); grudges.clear(); stood = [8, 8]; seenMatch = ''; myTeam = -1; watched = -2; lastCount = 0; moved = 0; firstWas = null; tipOn = null; boardOn = haveEnd = moving = false;
    banner.hidden = notice.hidden = true; for (const el of [out, end, board, tip, work, watch]) put.show(el, false); call.className = 'h-call'; bannerEnd = noticeEnd = 0; outAt = gotAt = -1e9;
    if (session?.on) offs.push(session.on('notice', x => tell(x, 6)));
  }

  // ---------------------------------------------------------------------------------------------- every frame
  function update(dt) {
    const st = app.state, me = app.myView; t += dt; if (app.session !== session) reset(); if (!st?.players) return;
    const mine = st.players[app.me], live = !!LIVE[st.phase], over = st.phase === 'matchEnd', alive = !!me?.alive, left = Math.max(0, (st.phaseEnd - st.tick) / TICK);
    const key = st.matchNo + st.levelId; if (key !== seenMatch) { const first = !seenMatch; seenMatch = key; newMatch(st, first); }
    if (mine && mine.team !== myTeam) { myTeam = mine.team; dressSides(); }

    // clock
    put.text(time, clock(left)); put.cls(top, 'late', live && left < 10.05 || st.phase === 'prep' && left < 5.05);
    const secs = Math.ceil(left); if (st.phase === 'prep' && secs <= 3 && secs > 0 && secs !== lastCount && left > .05) { lastCount = secs; say(String(secs), '', 'count', .95); } else if (st.phase !== 'prep') lastCount = 0;

    // crosshair
    const act = me?.act || 'free', winding = act === 'windup', gone = !alive || over;
    put.show(cross, !gone); if (!gone) {
      const c = winding ? me.charge : act === 'release' ? 1 : 0;
      put.css(ring, 'stroke-dashoffset', String(100 - Math.round(c * 100))); put.cls(cross, 'winding', winding || act === 'release'); put.cls(cross, 'full', c >= .995);
      put.cls(cross, 'fixed', act === 'release' || act === 'follow'); put.cls(cross, 'empty', live && !me.ammo.length && act !== 'follow'); put.cls(cross, 'hit', t - gotAt < .45);
    }
    // packing and building: the same gauge, the first with its grades marked at the seconds they take
    const packing = alive && act === 'pack', building = alive && act === 'build'; put.show(work, packing || building);
    if (packing || building) {
      const k = Math.min(1, me.actT / (packing ? PACK.ice : WALL.build)); put.css(workFill, 'transform', `scaleX(${k.toFixed(3)})`); put.cls(work, 'packing', packing);
      const g = me.actT >= PACK.ice - .01 ? 3 : me.actT >= PACK.packed ? 2 : me.actT >= PACK.powder ? 1 : 0; put.attr(work, 'data-grade', packing ? String(g) : '');
      put.text(workName, building ? 'Snow wall' : g ? Object.values(GRADE)[g - 1] : 'Scooping');
    }
    // asked for something that cannot be had just now: say why, or it looks broken
    if (alive && st.phase === 'prep' && !app.paused && app.input) {
      if (app.input.tapped('throw')) shout('No throwing until the line drops', 'bad');
      if (app.input.tapped('build')) buildAt = me.builds > 0 && act !== 'build' ? t : 0; else if (act === 'build' || !app.input.held('build')) buildAt = 0;
      if (buildAt && t - buildAt > .3 && act === 'free') { buildAt = 0; shout('No room for a wall here', 'bad'); }
    } else buildAt = 0;
    // hands and legs
    put.show(kit, alive && !over); if (alive && !over) {
      const next = act === 'windup' || act === 'release' ? me.q : me.ammo[0];
      for (let i = 0; i < slots.length; i++) { const q = me.ammo[i], g = q === undefined ? 'none' : gradeOf(q), s = slots[i]; if (s.dataset.g !== g) { s.dataset.g = g; s.replaceChildren(art(BALL[g])); } }
      put.text(grade, me.ammo.length ? GRADE[gradeOf(next ?? me.ammo[0])] : app.input?.device === 'touch' ? 'Empty. Pack one.' : `Empty. Hold ${keyName(app, 'pack')}`); put.cls(kit, 'none', !me.ammo.length);
      put.css(breath, 'transform', `scaleX(${(Math.round(me.stamina / MOVE.stamina * 60) / 60).toFixed(3)})`); put.cls(kit, 'winded', me.stamina < MOVE.staminaBack * .6);
      put.css(rollFill, 'transform', `scaleY(${(Math.round(Math.min(1, me.cool / ROLL.cooldown) * 30) / 30).toFixed(3)})`); put.cls(rollBox, 'busy', me.cool > 0);
      put.show(wallBox, st.phase === 'prep' || st.phase === 'warmup'); put.cls(wallBox, 'busy', !(me.builds > 0));
    }
    incoming(live && alive ? me : null); tags(st, me);
    if (alive) { const d = Math.hypot(me.x - lastX, me.z - lastZ); if (d < 1) moved += d; lastX = me.x; lastZ = me.z; if (moved > 5) learn('move'); if (me.crouch) learn('crouch'); }
    if (app.input) { if (firstWas !== null && firstWas !== app.input.first) learn('view'); firstWas = app.input.first; }

    if (bannerEnd && t > bannerEnd) { bannerEnd = 0; banner.hidden = true; } if (noticeEnd && bannerEnd && H < 560) noticeEnd += dt; if (noticeEnd && t > noticeEnd) { noticeEnd = 0; notice.hidden = true; } if (callEnd && t > callEnd) { callEnd = 0; call.className = 'h-call'; }
    while (feedRows.length && t - feedRows[0].at > 6.5) feedRows.shift().el.remove();
    const wantBoard = !!(over ? !haveEnd : app.input?.scores || tabDown); if (wantBoard !== boardOn) { boardOn = wantBoard; put.show(board, wantBoard); put.cls(root, 'boarding', wantBoard); slower = 0; }

    if ((slow -= dt) <= 0) { slow = .1; tenth(st, me, live, over, left); }
    if ((slower -= dt) <= 0) { slower = .25; quarter(st); }
  }

  // ten times a second
  function tenth(st, me, live, over, left) {
    put.text(phase, PHASE[st.phase] || ''); put.attr(top, 'data-phase', st.phase); put.text(round, `Round ${st.round}`);
    const alive = [0, 0]; for (const p of st.players) if (p.on !== false && p.alive) alive[p.team]++;
    for (const [s, team] of [[L, sideTeam(0)], [R, sideTeam(1)]]) {
      put.text(s.score, st.score[team]); let k = 0;
      for (const p of st.players) if (p.team === team && k < 8) { const pip = s.pips[k++]; put.cls(pip, 'down', !p.alive); put.cls(pip, 'me', p.slot === app.me); }
      for (; k < 8; k++) put.cls(s.pips[k], 'down', true);
    }
    if (live && me) {
      const own = me.team; if (alive[own] === 1 && stood[own] > 1 && me.alive) say('Last one standing', pick(['No pressure.', 'They are all watching from the bench.', 'Everybody is counting on you. Sorry.'], st.round), 'alone', 2.6);
      else if (alive[1 - own] === 1 && stood[1 - own] > 1 && alive[own] > 0) { const p = st.players.find(p => p.team !== own && p.alive); if (p) tell(`One left on their side. ${p.name}, probably behind something.`, 3.5); }
    }
    stood = alive;
    // wind, felt a few metres ahead of you
    const w = windNow, v = me || app.views?.[app.watching]; if (v && app.level) {
      windAt(app.level, st.tick, v.x + Math.sin(v.yaw) * 7, v.y + 2, v.z + Math.cos(v.yaw) * 7, st.storm || 0, w); wx += (w.x - wx) * .16; wz += (w.z - wz) * .16;
      const yaw = me?.alive && app.input ? app.input.yaw : v.yaw, s = Math.sin(yaw), c = Math.cos(yaw), a = Math.atan2(-wx * c + wz * s, wx * s + wz * c), f = Math.hypot(wx, wz);
      put.css(arrow, 'transform', `rotate(${Math.round(a * 57.3 / 4) * 4}deg)`); if (slowGust-- <= 0) { slowGust = 4; put.text(gust, f.toFixed(f < 9.95 ? 1 : 0)); put.cls(wind, 'strong', f > 5); }
    }
    // out: the slip first, then the bench
    const outNow = !!me && !me.alive && !over, since = t - outAt; put.show(out, outNow && since < 5.2 && since >= 0); put.show(watch, outNow && (since > 1.2 || since < 0) && st.phase !== 'roundEnd');
    if (outNow) { const s = app.watching, p = s >= 0 && s !== app.me ? st.players[s] : null; if (s !== watched) { watched = s; } put.text(watchName, p ? p.name : 'the snow'); put.attr(watch, 'data-team', p ? String(p.team) : ''); put.text(watchHint, app.input?.device === 'touch' ? 'Tap for the next one. Back next round.' : `${keyName(app, 'throw')} for the next one. Back next round.`); }
    // manners: only when there is time for them
    const idle = !over && (st.phase === 'warmup' || outNow || (st.phase === 'roundEnd')) && app.input?.device !== 'touch'; put.show(manners, idle);
    if (idle) { const k = ['emote1', 'emote2', 'emote3', 'emote4'].map(a => keyName(app, a)), sig = k.join(); if (manners.dataset.k !== sig) { manners.dataset.k = sig; manners.replaceChildren(...['Wave', 'Taunt', 'Dance', 'Snow angel'].map((n, i) => h('span', null, cap(k[i]), n))); } }
    tips(st, me, over);
    if (over) { const el = end.querySelector('.next b'); if (el) put.text(el, Math.ceil(left)); }
  }
  let slowGust = 0; const windNow = { x: 0, y: 0, z: 0 };
  const sideTeam = k => (myTeam === 1 ? 1 - k : k);

  function quarter(st) {
    const s = app.session, on = s?.mode === 'online'; put.show(ping, on); if (on) { put.text(ping, s.isHost ? 'Hosting' : `${s.rtt} ms`); put.cls(ping, 'bad', s.rtt > 140); }
    const code = on && s.room?.private ? s.room.code : ''; put.show(room, !!code); if (code) put.text(room, `Room ${code}`);
    const side = app.input?.device === 'touch' ? 'glass' : ''; if (side !== touchSide) { touchSide = side; put.cls(root, 'glass', !!side); }
    put.text(rollBox.lastChild, keyName(app, 'roll')); put.text(wallBox.lastChild, keyName(app, 'build'));
    if (boardOn) fillBoard(st);
    const lost = s?.status === 'moving'; if (lost !== moving) { moving = lost; if (lost) tell('The host went home. Finding somebody to carry on.', 20); else notice.hidden = true; }
  }

  function dressSides() { for (const [s, team] of [[L, sideTeam(0)], [R, sideTeam(1)]]) { s.el.dataset.team = team; s.mark.replaceChildren(art(TEAM_MARK[team])); put.text(s.name, TEAM_NAME[team]); } root.dataset.mine = myTeam; }

  function newMatch(st, first) {
    put.show(end, false); hitsNow.clear(); grudges.clear(); stood = [8, 8]; outAt = -1e9; haveEnd = false; const lv = LEVELS[st.levelId], p = st.players[app.me];
    if (st.phase === 'warmup' || first) say(lv?.name || 'Outside', p ? `${lv?.tagline || ''} You are ${TEAM_NAME[p.team]}.` : lv?.tagline || '', 'place', 3.6);
  }

  // A ball that will pass close by and is not in front of your eyes: say where from.
  function incoming(me) {
    let n = 0; if (me && app.session) {
      const cam = app.engine.camera, yaw = app.input ? app.input.yaw : me.yaw, s = Math.sin(yaw), c = Math.cos(yaw), wide = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) * .92;
      for (const b of app.session.balls(app.now) || []) {
        if (b.team === me.team || n >= chevrons.length) continue; const x = b.x - me.x, y = b.y - me.y - 1, z = b.z - me.z, vv = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz; if (vv < 4) continue;
        const k = -(x * b.vx + y * b.vy + z * b.vz) / vv; if (k < 0 || k > 1.25) continue; const mx = x + b.vx * k, my = y + b.vy * k - 4.9 * k * k, mz = z + b.vz * k; if (mx * mx + mz * mz > 2.6 || Math.abs(my) > 2.2) continue;
        const a = Math.atan2(-x * c + z * s, x * s + z * c); if (Math.abs(a) < wide) continue;
        const el = chevrons[n++], px = Math.sin(a) * W * .36, py = -Math.cos(a) * H * .34; el.style.transform = `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px) rotate(${(a * 57.3).toFixed(0)}deg) scale(${(1.35 - k * .5).toFixed(2)})`;
      }
    }
    for (let i = 0; i < chevrons.length; i++) put.show(chevrons[i], i < n);
  }

  // Names over your own side; with the colour-blind marks on, a shape over everybody who can be seen.
  const tag = Array.from({ length: 16 }, () => { const mark = h('i.mark'), name = h('span'), el = h('div.tag', { hidden: true }, name, mark); names.append(el); return { el, mark, name, team: -1 }; });
  function tags(st, me) {
    const cam = app.engine.camera, set = app.settings, m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements, eye = cam.matrixWorld.elements, team = me ? me.team : -1, look = app.watching; sight = (sight + 1) & 15;
    const show = st.phase !== 'matchEnd' && !app.freeCam && !boardOn;
    for (let i = 0; i < 16; i++) {
      const v = app.views[i], g = tag[i], own = v && v.team === team; let on = show && v && v.alive && i !== app.me && i !== look && (own ? set.names || set.marks : set.marks);
      if (on && !own) { if (i === sight || i === (sight ^ 8)) { const w = app.world; seenEnemy[i] = !w || !w.ray(eye[12], eye[13], eye[14], v.x, v.y + (v.height || 1.7) * .8, v.z) ? 1 : 0; } on = !!seenEnemy[i]; }
      if (on) {
        const x = v.x, y = v.y + (v.height || 1.74) + .38, z = v.z, cz = m[2] * x + m[6] * y + m[10] * z + m[14]; if (cz > -.6) on = false; else {
          const nx = p[0] * (m[0] * x + m[4] * y + m[8] * z + m[12]) / -cz, ny = p[5] * (m[1] * x + m[5] * y + m[9] * z + m[13]) / -cz; if (Math.abs(nx) > 1.05 || Math.abs(ny) > 1.05) on = false;
          else { g.el.style.transform = `translate(${((nx * .5 + .5) * W).toFixed(1)}px, ${((.5 - ny * .5) * H).toFixed(1)}px) translate(-50%, -100%)`; put.css(g.el, 'opacity', (Math.round(Math.max(.35, 1.15 + cz / 34) * 10) / 10).toFixed(1)); }
        }
      }
      put.show(g.el, on); if (!on) continue; put.text(g.name, own && set.names ? v.name : ''); put.show(g.mark, set.marks);
      if (g.team !== v.team) { g.team = v.team; g.el.dataset.team = v.team; g.mark.replaceChildren(art(TEAM_MARK[v.team])); }
    }
  }

  // ---------------------------------------------------------------------------------------------- lessons
  function tips(st, me, over) {
    if (tipOn) { spent[tipOn] = (spent[tipOn] || 0) + .1; if (spent[tipOn] > 14) learn(tipOn); }
    const want = !me || over || app.paused || t < 1 ? null : TIPS.find(x => !learnt.has(x.id) && x.on(st, me));
    if ((want?.id || null) !== tipOn) { tipOn = want?.id || null; tipSig = ''; put.show(tip, !!want); } if (!want) return;
    const glass = app.input?.device === 'touch', pad = app.input?.device === 'pad', set = app.input?.settings || {}; let text = glass ? want.glass : pad && want.pad || want.text; if (want.id === 'crouch' && (pad || set.toggleCrouch)) text = text.replace('Hold', 'Press');
    const sig = text.replace(/\{(\w+)\}/g, (_, a) => keyName(app, a)); if (sig === tipSig) return; tipSig = sig;              // another device or another key while it is up: say so
    tip.replaceChildren(...text.split(/(\{\w+\})/).filter(Boolean).map(x => (x[0] === '{' ? cap(keyName(app, x.slice(1, -1))) : document.createTextNode(x))));
  }

  // ---------------------------------------------------------------------------------------------- what just happened
  function event(e) {
    const me = app.me, st = app.state; if (!st) return; const mineTeam = teamOf(me);
    switch (e.type) {
      case 'phase':
        if (e.phase === 'prep') { hitsNow.clear(); stood = [8, 8]; outAt = -1e9; say('Prep', st.round > 1 || e.round > 1 ? `Round ${e.round}. ${pick(['Pack. Build. Hide.', 'Same again, but angrier.', 'New snow. Old grudges.', 'Forgive nobody.'], e.round - 1)}` : 'Pack. Build. Hide.', 'prep', 2.2); }
        else if (e.phase === 'fight') say('Fight', 'Stay on your own side of the line.', 'fight', 1.9);
        else if (e.phase === 'whiteout') say('Whiteout', 'The line is open. Go and get them.', 'whiteout', 2.8);
        break;
      case 'hit': {
        const q = verbFor(e), own = e.slot === me || e.by === me; row(own, e.by, q, e.slot, `${Math.round(e.dist)} m`); hitsNow.set(e.by, (hitsNow.get(e.by) || 0) + 1);
        if (e.by === me && e.slot !== me) { gotAt = t; shout(`${nameOf(e.slot)} is out. ${Math.round(e.dist)} m`, 'good'); }
        if (e.slot === me) slip(e); break;
      }
      case 'friendly': if (e.by === me && LIVE[st.phase]) shout(`That was ${nameOf(e.slot)}. Your side.`, 'bad'); else if (e.slot === me && LIVE[st.phase]) shout(`${nameOf(e.by)} says sorry.`, ''); break;
      case 'near': if (e.slot === me && e.rolled) shout('Rolled clear', 'good'); break;
      case 'packed': if (e.slot === me) learn('pack'); break;
      case 'wallUp': if (e.wall?.slot === me) learn('wall'); break;
      case 'throw': if ((e.slot ?? e.ball?.owner) === me) learn('throw'); break;
      case 'roll': if (e.slot === me) learn('roll'); break;
      case 'empty': if (e.slot === me) shout('Nothing to throw', 'bad'); break;
      case 'join': if (e.slot !== me) tell(`${e.name} came outside.`, 3); break;
      case 'leave': tell(`${e.name} went in to get warm.`, 3); break;
      case 'roundWon': {
        const won = e.team === mineTeam, n = e.mvp >= 0 ? hitsNow.get(e.mvp) || 0 : 0, best = e.mvp >= 0 && n ? `${nameOf(e.mvp)}: ${n} ${n === 1 ? 'hit' : 'hits'}.` : '';
        if (e.team < 0) say('Draw', 'Nobody won. Everybody has to do it again.', 'draw', 4.6); else say(`Round to ${TEAM_NAME[e.team]}`, `${won ? pick(['That will be all over the street by morning.', 'Try to look modest.', 'Bring that indoors.'], e.score[0] + e.score[1]) : pick(['They will be unbearable now.', 'Cold comfort: there is another one.', 'Write that down.'], e.score[0] + e.score[1])} ${best}`, `team${e.team}`, 4.8);
        break;
      }
      case 'matchWon': results(e); break;
    }
  }

  function row(own, by, verb, slot, tail) {
    const li = h('li' + (own ? '.own' : ''), null, h('b', { 'data-team': teamOf(by) }, nameOf(by)), h('span', null, verb), h('b', { 'data-team': teamOf(slot) }, nameOf(slot)), h('em', null, tail));
    feed.append(li); feedRows.push({ el: li, at: t }); while (feedRows.length > 5) feedRows.shift().el.remove();
  }

  function slip(e) {
    outAt = t; const n = (grudges.get(e.by) || 0) + 1, name = nameOf(e.by); grudges.set(e.by, n); put.text(outWho, name); outWho.dataset.team = teamOf(e.by);
    const facts = [['Distance', `${e.dist.toFixed(1)} m`], ['Speed', `${Math.round(e.speed * 3.6)} km/h`], ['Where', PART[e.part] || 'Somewhere']]; if (Number.isFinite(e.q)) facts.push(['Exhibit', GRADE[gradeOf(e.q)]]);
    outFacts.replaceChildren(...facts.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))); put.text(outLine, n > 1 ? `That is ${n} times now. Consider moving house.` : pick(SORRY[e.part] || SORRY.body, e.ball | 0));
  }

  // ---------------------------------------------------------------------------------------------- lists
  function fillBoard(st) {
    const lv = LEVELS[st.levelId], s = app.session; put.text(boardHead, `${lv?.name || ''} · Round ${st.round} · First to ${MATCH.winRounds}${s?.room?.private ? ` · Room ${s.room.code}` : ''}`);
    for (let k = 0; k < 2; k++) {
      const team = sideTeam(k), c = boardCols[k], list = st.players.filter(p => p.team === team).sort((a, b) => b.hits - a.hits || a.outs - b.outs || a.slot - b.slot);
      put.attr(c.el, 'data-team', String(team)); put.text(c.title, TEAM_NAME[team]); put.text(c.score, st.score[team]); if (c.team !== team) { c.team = team; c.mark.replaceChildren(art(TEAM_MARK[team])); }
      c.rows.forEach((r, i) => {
        const p = list[i]; put.show(r.el, !!p); if (!p) return; if (r.look !== p.look) { r.look = p.look; r.face.replaceChildren(art(lookArt(p.look))); }
        put.text(r.name, p.name); put.text(r.hits, p.hits); put.text(r.outs, p.outs); put.text(r.rolls, p.rollsDodged); put.cls(r.el, 'me', p.slot === app.me); put.cls(r.el, 'down', !p.alive); put.cls(r.el, 'bot', p.bot);
      });
    }
  }

  function results(e) {
    const st = app.state, me = st.players[app.me], won = me && me.team === e.team, lv = LEVELS[st.levelId], look = s => st.players[s]?.look;
    const card = (a, big) => h('li' + (big ? '.mvp' : ''), { 'data-team': teamOf(a.slot) }, h('i.face', null, art(lookArt(look(a.slot)))), h('div', null, h('b.title', null, a.title), h('b.name', null, a.name + (a.slot === app.me ? ' (you)' : '')), h('p', null, a.line)));
    const list = Array.isArray(e.awards) ? e.awards : [], mvp = list.find(a => a.id === 'mvp') || list[0];
    end.replaceChildren(art(SNOWCAP, 'cap'), h('header', null, h('b.verdict', null, !me ? `${TEAM_NAME[e.team]} win` : won ? 'You won' : 'You lost'), h('p', null, `${TEAM_NAME[e.team]} take ${lv?.name || 'it'}, `, h('b', null, `${Math.max(...e.score)} to ${Math.min(...e.score)}`), `. ${won ? 'The association congratulates itself.' : 'An appeal may be filed in snow.'}`), art(PLATE[won ? 'cheer' : 'sit'], 'fig')),
      h('ol', null, mvp && card(mvp, true), list.filter(a => a !== mvp).slice(0, 4).map(a => card(a))),
      h('footer', null, me ? h('span', null, 'You: ', h('b', null, `${me.hits} ${me.hits === 1 ? 'hit' : 'hits'}`), `, out ${me.outs} ${me.outs === 1 ? 'time' : 'times'}, ${me.rollsDodged} rolled under.`) : null, h('span.next', null, 'Next match in ', h('b', null, String(MATCH.matchEnd)))));
    end.dataset.won = won ? '1' : '0'; end.dataset.team = e.team; for (const x of [board, banner, tip]) put.show(x, false); boardOn = false; banner.hidden = notice.hidden = true; bannerEnd = noticeEnd = 0; haveEnd = true; put.show(end, true);
  }

  // ---------------------------------------------------------------------------------------------- without input.js the scoreboard still opens
  let tabDown = false; const onTab = e => { if (e.code !== 'Tab' || app.input) return; if (app.playing && !app.paused) e.preventDefault(); tabDown = e.type === 'keydown' && app.playing; };
  addEventListener('keydown', onTab); addEventListener('keyup', onTab);

  return { show(on) { if (on) { reset(); root.hidden = false; size(); } else root.hidden = true; }, update, event, root, say, tell };
}
