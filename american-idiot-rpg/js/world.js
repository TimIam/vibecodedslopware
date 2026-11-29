// The field: a tile map you walk around in, JRPG style. Grid movement (hold B to run), people who
// wander and turn to face you, party members trailing behind in a line, chests, signs, and a goal
// marker that starts the chapter's track. Cut-scenes are little scripts (see run()).
//
// worldScene(chapter, { onGoal, menu }) where chapter (story.js) is:
//   { id, map, at: [x, y], face, tint: 'day'|'dusk'|'night'|'rain', music, place,
//     npcs: [{ id, ch, at, dir, wander, talk, name }], events: [{ at, kind, ... }],
//     intro: [script], goal: { at, label, pre: [script], step: bool }, objective }
// Script commands: ['say', who, text], ['walk', who, 'udlr…'], ['face', who, dir], ['wait', s],
//   ['emote', who, '!'], ['join', id], ['leave', id], ['give', item], ['music', id], ['stop'],
//   ['sfx', name], ['tint', mode], ['title', text, sub], ['spawn', npc], ['remove', who],
//   ['shake', px], ['flash'], ['fn', w => ...], ['goal'] (fire the goal now)
import { W, H, P, rect, px, ellipse, ring, mix, win, hand, canvas } from './gfx.js';
import { text, measure, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { G, save, persist } from './main.js';
import { person, townie, drawPerson, CAST, ICONS } from './sprites.js';
import { bakeMap, solidAt } from './tiles.js';
import { MAPS } from './maps.js';
import { Dialog } from './dialog.js';
import { getSong } from './songs.js';
import * as PARTY from './party.js';

const T = 16, WALK = 0.2, RUN = 0.11;
const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEY = { u: 'up', d: 'down', l: 'left', r: 'right' };
const bakes = new Map();

function actor(o) {
  const spr = o.sprite || (typeof o.ch === 'number' ? townie(o.ch) : person(o.ch || 'jesus'));
  return Object.assign({ x: 0, y: 0, px: 0, py: 0, dir: 'down', step: 0, moving: false, t: 0, fx: 0, fy: 0, path: [], wander: 0, home: null, wt: 1 + Math.random() * 2, solid: true, visible: true, emote: null, emoteT: 0, alpha: 1 }, o, { sprite: spr, name: o.name || (typeof o.ch === 'string' && CAST[o.ch] ? CAST[o.ch].name : 'TOWNIE') });
}

export function worldScene(ch, hooks = {}) {
  const map = MAPS[ch.map];
  if (!map) throw new Error('no map ' + ch.map);
  let tint = ch.tint || map.tint || 'day';
  const key = ch.map + ':' + (tint === 'day' ? 'd' : 'n');
  let baked = bakes.get(key);
  if (!baked) { baked = bakeMap(map, { night: tint !== 'day', lit: tint !== 'day' }); bakes.set(key, baked); }
  const MW = baked.w, MH = baked.h;
  const dialog = Dialog();
  let t = 0, menu = null, banner = { text: ch.place || map.place || '', t: 0 }, title = null, script = null, goalFired = false, msgBox = null;
  let cam = { x: 0, y: 0 };
  const flags = save.flags || (save.flags = {});

  // ------------------------------------------------------------ actors
  const player = actor({ id: 'jesus', ch: 'jesus', x: ch.at[0], y: ch.at[1], dir: ch.face || 'down', solid: false });
  const followers = [];
  const npcs = [];
  const snap = a => { a.px = a.x * T + 8; a.py = a.y * T + 15; };
  snap(player);
  function addFollower(id) {
    if (followers.some(f => f.id === id)) return;
    const last = followers[followers.length - 1] || player;
    const f = actor({ id, ch: id, x: last.x, y: last.y, dir: last.dir, solid: false });
    snap(f); followers.push(f);
  }
  for (const id of PARTY.members()) if (id !== 'jesus' && !(ch.noFollow || []).includes(id)) addFollower(id);
  // Followers start stacked behind the leader, facing the way in.
  function spawnNpc(n) {
    const a = actor(Object.assign({ x: n.at[0], y: n.at[1], home: [n.at[0], n.at[1]] }, n));
    snap(a); npcs.push(a); return a;
  }
  for (const n of ch.npcs || []) if (!n.flag || !flags[n.flag]) spawnNpc(n);
  const events = (ch.events || []).map(e => Object.assign({ done: !!(e.once !== false && e.kind === 'chest' && flags[ch.id + ':' + e.id]) }, e));
  const find = who => who === 'jesus' || who === 'player' ? player : followers.find(f => f.id === who) || npcs.find(n => n.id === who);

  const occupied = (x, y, self) => {
    if (npcs.some(n => n !== self && n.visible && n.solid && ((n.x === x && n.y === y) || (n.moving && n.tx === x && n.ty === y)))) return true;
    if (self !== player && player.x === x && player.y === y) return true;
    if (events.some(e => e.solid !== false && (e.kind === 'chest' || e.kind === 'object') && e.at[0] === x && e.at[1] === y)) return true;
    return false;
  };
  const blocked = (x, y, self) => solidAt(map, x, y) || occupied(x, y, self) || (map.block && map.block(x, y));

  function startMove(a, dir, speed = WALK, ghost = false) {
    a.dir = dir;
    const [dx, dy] = DV[dir], nx = a.x + dx, ny = a.y + dy;
    if (!ghost && blocked(nx, ny, a)) return false;
    a.moving = true; a.t = 0; a.dur = speed; a.fx = a.x; a.fy = a.y; a.tx = nx; a.ty = ny;
    return true;
  }
  function stepActor(a, dt) {
    if (a.emoteT > 0) a.emoteT -= dt;
    if (!a.moving) {
      if (a.path.length) { const d = a.path.shift(); startMove(a, d, a.pathSpeed || WALK, a.ghost); }
      return;
    }
    a.t += dt;
    const k = Math.min(1, a.t / a.dur);
    a.px = (a.fx + (a.tx - a.fx) * k) * T + 8; a.py = (a.fy + (a.ty - a.fy) * k) * T + 15;
    a.step = k < 0.5 ? (a.stepParity ? 1 : 3) : 0;
    if (k >= 1) {
      a.x = a.tx; a.y = a.ty; a.moving = false; a.stepParity = !a.stepParity; snap(a);
      if (a.path.length) { const d = a.path.shift(); startMove(a, d, a.pathSpeed || WALK, a.ghost); }
    }
  }
  // Followers walk into the tile the one ahead just left.
  function pullFollowers(speed) {
    let lead = player, from = [player.fx, player.fy];
    for (const f of followers) {
      const prev = [f.x, f.y];
      if (f.x !== from[0] || f.y !== from[1]) {
        const dx = from[0] - f.x, dy = from[1] - f.y;
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        if (Math.abs(dx) + Math.abs(dy) === 1) startMove(f, dir, speed, true);
        else { f.x = from[0]; f.y = from[1]; snap(f); f.dir = lead.dir; }
      }
      lead = f; from = prev;
    }
  }

  // ------------------------------------------------------------ scripts
  function run(cmds, done) { script = { cmds: [...cmds], busy: null, done }; advance(); }
  function advance() {
    while (script && !script.busy) {
      const c = script.cmds.shift();
      if (!c) { const d = script.done; script = null; d && d(); return; }
      script.busy = exec(c);
    }
  }
  const nameOf = who => { if (who === '') return ''; const a = find(who); if (a) return a.name; if (PARTY.MEMBERS[who]) return PARTY.MEMBERS[who].name; return who; };
  function exec(c) {
    const [op, a1, a2, a3] = c;
    switch (op) {
      case 'say': { let open = true; dialog.open([{ who: nameOf(a1), text: a2, col: a3 }], () => { open = false; }); return () => open; }
      case 'walk': { const a = find(a1); if (!a) return null; a.path = [...a2].map(k => KEY[k]).filter(Boolean); a.ghost = !!a3; a.pathSpeed = WALK; return () => a.moving || a.path.length; }
      case 'face': { const a = find(a1); if (a) a.dir = a2 === 'player' ? faceToward(a, player) : a2; return null; }
      case 'wait': { let w = a1; return dt => (w -= dt) > 0; }
      case 'emote': { const a = find(a1); if (!a) return null; a.emote = a2; a.emoteT = 0.9; A.sfx(a2 === '!' ? 'select' : 'cursor'); return () => a.emoteT > 0; }
      case 'join': { PARTY.join(a1); addFollower(a1); A.sfx('join'); return box(`${PARTY.MEMBERS[a1].name} joined the party!`, P.amber, 2.6); }
      case 'leave': { PARTY.leave(a1); flags['gone_' + a1] = true; persist(); const i = followers.findIndex(f => f.id === a1); if (i >= 0) { const f = followers[i]; followers.splice(i, 1); f.solid = false; npcs.push(f); f.fading = 1; } A.sfx('leave'); return box(`${PARTY.MEMBERS[a1].name} left the party.`, P.s3, 3); }
      case 'give': { PARTY.give(a1); A.sfx('item'); return box(`Got the ${PARTY.ITEMS[a1].name}!`, P.lime, 2); }
      case 'music': { const s = A.songInfo(); if (!s || s.id !== a1) A.playSong(getSong(a1)); return null; }
      case 'stop': { A.stopSong(a1 ?? 0.8); return null; }
      case 'sfx': { A.sfx(a1); return null; }
      case 'tint': { tint = a1; return null; }
      case 'title': { title = { text: a1, sub: a2 || '', t: 0, dur: a3 || 3 }; return () => title && title.t < title.dur; }
      case 'spawn': { spawnNpc(a1); return null; }
      case 'remove': { const i = npcs.findIndex(n => n.id === a1); if (i >= 0) npcs.splice(i, 1); return null; }
      case 'hide': { const a = find(a1); if (a) a.visible = false; return null; }
      case 'show': { const a = find(a1); if (a) a.visible = true; return null; }
      case 'warp': { const a = find(a1); if (a) { a.x = a2[0]; a.y = a2[1]; a.moving = false; a.path = []; snap(a); if (a === player) for (const f of followers) { f.x = a.x; f.y = a.y; snap(f); } } return null; }
      case 'shake': { shakeT = 0.4; shakeA = a1 || 3; return null; }
      case 'flash': { G.flash = Math.max(G.flash, a1 || 0.7); return null; }
      case 'fn': { const r = a1(api); return typeof r === 'function' ? r : null; }
      case 'goal': { fireGoal(); return () => true; }
      default: return null;
    }
  }
  function box(s, col, dur) { msgBox = { s, col, t: 0, dur }; return () => { const going = !!msgBox && (msgBox.t < 0.4 || (msgBox.t < msgBox.dur && !I.hit('a'))); if (!going) msgBox = null; return going; }; }
  let shakeT = 0, shakeA = 0, lockT = 0;
  const faceToward = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); };

  function fireGoal() {
    if (goalFired) return;
    goalFired = true;
    hooks.onGoal && hooks.onGoal(ch.goal);
  }

  // ------------------------------------------------------------ interaction
  function interact() {
    const [dx, dy] = DV[player.dir], x = player.x + dx, y = player.y + dy;
    const g = ch.goal;
    if (g && !g.step && g.at[0] === x && g.at[1] === y) return triggerGoal();
    const n = npcs.find(a => a.visible && a.x === x && a.y === y && !a.moving);
    if (n && n.talk) {
      if (!n.still) n.dir = faceToward(n, player);
      const lines = typeof n.talk === 'function' ? n.talk(api) : n.talk;
      run(lines.map(l => typeof l === 'string' ? ['say', n.id, l] : l));
      return;
    }
    const f = followers.find(a => a.x === x && a.y === y);
    if (f && ch.partyTalk && ch.partyTalk[f.id]) { f.dir = faceToward(f, player); run(ch.partyTalk[f.id].map(l => typeof l === 'string' ? ['say', f.id, l] : l)); return; }
    const e = events.find(ev => ev.at[0] === x && ev.at[1] === y && ev.kind !== 'touch');
    if (e) {
      if (e.kind === 'chest') {
        if (e.done) return run([['say', '', 'Empty. You already took everything worth taking.']]);
        e.done = true; flags[ch.id + ':' + e.id] = true; persist();
        A.sfx('chest');
        return run([['wait', 0.3], ['give', e.item], ...(e.after || []).map(l => typeof l === 'string' ? ['say', '', l] : l)]);
      }
      const lines = e.lines || [];
      return run(lines.map(l => typeof l === 'string' ? ['say', '', l] : l));
    }
  }
  function triggerGoal() {
    const g = ch.goal;
    if (g.require && !PARTY.has(g.require)) return run((g.missing || []).map(l => typeof l === 'string' ? ['say', '', l] : l));
    run([...(g.pre || [])], () => fireGoal());
  }
  function onArrive() {
    const g = ch.goal;
    if (g && g.step && player.x === g.at[0] && player.y === g.at[1]) return triggerGoal();
    const e = events.find(ev => ev.kind === 'touch' && !ev.done && ev.at[0] === player.x && ev.at[1] === player.y);
    if (e) { if (e.once !== false) e.done = true; run(e.lines.map(l => typeof l === 'string' ? ['say', '', l] : l)); }
    // Map edges that lead nowhere this chapter.
    if (map.edgeMsg && (player.x === 0 || player.y === 0 || player.x === MW - 1 || player.y === MH - 1)) run([['say', '', map.edgeMsg]]);
  }

  // ------------------------------------------------------------ bot (test hook)
  // Walks a BFS path to the goal, talking through anything on the way.
  let botPath = null, botTick = 0, botWait = 0, botCool = 0;
  function botStep() {
    const pulse = () => (botTick++ % 8) < 3 ? ['a'] : [];
    if (botCool > 0) { botCool--; return []; }
    if (dialog.active || msgBox || script || menu || lockT > 0) return pulse();
    const g = ch.goal; if (!g) return [];
    if (player.moving) return ['b'];
    // A goal that needs an item first: go and talk to whoever has it.
    let at = g.at, adj = !g.step;
    if (g.require && !PARTY.has(g.require) && g.via) { const n = find(g.via); if (n) { at = [n.x, n.y]; adj = true; } }
    if (!botPath) botPath = bfs([player.x, player.y], at, adj);
    if (window.__air.botDbg) window.__air.botDbg.push([player.x, player.y, player.dir, botPath ? botPath.join('').replace(/up/g,'u').replace(/down/g,'d').replace(/left/g,'l').replace(/right/g,'r') : 'X', at.join()].join(' '));
    if (!botPath || !botPath.length) {
      botPath = null;
      const dx = at[0] - player.x, dy = at[1] - player.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) { const want = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'; if (player.dir !== want) { botCool = 5; return [want]; } return pulse(); }
      botWait = (botWait || 0) + 1; if (botWait > 30) { botWait = 0; return [['up', 'down', 'left', 'right'][(Math.random() * 4) | 0]]; }
      return [];
    }
    if (player.moving) return ['b'];
    const d = botPath[0];
    const [ddx, ddy] = DV[d];
    if (blocked(player.x + ddx, player.y + ddy, player)) { botPath = null; return []; }
    botPath.shift();
    return [d, 'b'];
  }
  function bfs(from, to, adjacent) {
    const k = (x, y) => x + ',' + y, seen = new Map([[k(...from), null]]), q = [from];
    while (q.length) {
      const [x, y] = q.shift();
      const done = adjacent ? Math.abs(x - to[0]) + Math.abs(y - to[1]) === 1 : x === to[0] && y === to[1];
      if (done) { const out = []; let c = k(x, y); while (seen.get(c)) { const [d, p] = seen.get(c); out.unshift(d); c = p; } return out; }
      for (const d of ['up', 'down', 'left', 'right']) {
        const nx = x + DV[d][0], ny = y + DV[d][1], kk = k(nx, ny);
        if (seen.has(kk)) continue;
        if (solidAt(map, nx, ny) || (map.block && map.block(nx, ny))) continue;
        if (!(nx === to[0] && ny === to[1]) && npcs.some(n => n.visible && n.solid && !n.patrol && n.x === nx && n.y === ny)) continue;
        if (!(nx === to[0] && ny === to[1]) && events.some(e => (e.kind === 'chest' || e.kind === 'object') && e.at[0] === nx && e.at[1] === ny)) continue;
        seen.set(kk, [d, k(x, y)]); q.push([nx, ny]);
      }
    }
    return null;
  }

  // ------------------------------------------------------------ update
  const api = {
    get player() { return player; }, npcs, followers, find, run, flags, ch, save,
    say: (who, s) => ['say', who, s],
    get tint() { return tint; },
  };

  const scene = {
    api, get busy() { return !!script || dialog.active; },
    enter() {
      if (ch.music) { const s = A.songInfo(); if (!s || s.id !== ch.music) A.playSong(getSong(ch.music)); }
      else if (ch.music === null) A.stopSong(0.6);
      banner.t = 0;
      if (ch.intro && !(ch.introOnce && flags['intro:' + ch.id])) { flags['intro:' + ch.id] = true; run(ch.intro); }
    },
    update(dt) {
      t += dt; banner.t += dt;
      if (title) { title.t += dt; if (title.t > title.dur) title = null; }
      if (msgBox) { msgBox.t += dt; }
      if (shakeT > 0) shakeT -= dt;
      if (menu) { const r = menu.update(dt); if (r === 'close') menu = null; return; }
      const bot = window.__air && window.__air.bot;
      if (bot) { const want = new Set(botStep()); for (const b of ['up', 'down', 'left', 'right', 'a', 'b']) I.set(b, want.has(b)); }
      if (dialog.active) dialog.update(dt, I);
      const wasBusy = !!script || dialog.active;
      if (script && script.busy && !script.busy(dt)) { script.busy = null; advance(); }
      if (wasBusy && !script && !dialog.active) lockT = 0.2;
      if (lockT > 0) { lockT -= dt; }
      // Everyone moves.
      for (const a of [player, ...followers, ...npcs]) stepActor(a, dt);
      for (const n of npcs) if (n.fading) { n.fading -= dt * 0.6; n.alpha = Math.max(0, n.fading); if (n.fading <= 0) n.visible = false; }
      // Wanderers.
      if (!script) for (const n of npcs) {
        if (n.patrol && !n.moving && !n.path.length && !dialog.active) { n.path = [...n.patrol].map(k => KEY[k]); n.pathSpeed = WALK * 1.5; continue; }
        if (!n.wander || n.moving || dialog.active) continue;
        n.wt -= dt;
        if (n.wt <= 0) {
          n.wt = 1.2 + Math.random() * 2.5;
          const d = ['up', 'down', 'left', 'right'][(Math.random() * 4) | 0], [dx, dy] = DV[d];
          if (Math.abs(n.x + dx - n.home[0]) <= n.wander && Math.abs(n.y + dy - n.home[1]) <= n.wander) startMove(n, d, WALK * 1.6); else n.dir = d;
        }
      }
      if (script || dialog.active || msgBox || lockT > 0) return;
      if (I.hit('start')) { if (hooks.menu) { menu = hooks.menu(api); A.sfx('confirm'); } return; }
      // The player.
      if (!player.moving) {
        let dir = null;
        for (const d of ['up', 'down', 'left', 'right']) if (I.down(d)) { dir = d; break; }
        if (dir) {
          const speed = I.down('b') ? RUN : WALK;
          if (startMove(player, dir, speed)) { pullFollowers(speed); player.arrived = false; }
          else { if (player.bumpT === undefined || t - player.bumpT > 0.3) { A.sfx('bump'); player.bumpT = t; } }
        } else if (I.hit('a')) interact();
      }
      if (!player.moving && !player.arrived) { player.arrived = true; onArrive(); }
    },
    draw(g) {
      // Camera follows the player, clamped to the map.
      const mw = MW * T, mh = MH * T;
      cam.x = mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, player.px - W / 2));
      cam.y = mh <= H ? (mh - H) / 2 : Math.max(0, Math.min(mh - H, player.py - 8 - H / 2));
      let cx = Math.round(cam.x), cy = Math.round(cam.y);
      if (shakeT > 0) { cx += Math.round(Math.sin(t * 80) * shakeA); cy += Math.round(Math.cos(t * 67) * shakeA); }
      rect(g, 0, 0, W, H, P.ink);
      g.drawImage(baked.base, -cx, -cy);
      if (map.anim) map.anim(g, cx, cy, t, tint);
      // Chests and objects.
      for (const e of events) if (e.kind === 'chest') drawChest(g, e.at[0] * T - cx, e.at[1] * T - cy, e.done);
      // Sprites, back to front.
      const list = [player, ...followers, ...npcs].filter(a => a.visible);
      list.sort((a, b) => a.py - b.py);
      for (const a of list) {
        const sx = a.px - cx, sy = a.py - cy;
        if (sx < -20 || sx > W + 20 || sy < -10 || sy > H + 40) continue;
        drawPerson(g, a.sprite, sx, sy, a.dir, a.moving ? a.step : 0, { pose: a.pose, alpha: a.alpha });
      }
      g.drawImage(baked.over, -cx, -cy);
      if (map.animOver) map.animOver(g, cx, cy, t, tint);
      light(g, cx, cy);
      if (tint === 'rain') rain(g, t);
      // Goal marker: a bouncing ! bubble.
      if (ch.goal && !goalFired) {
        const gx = ch.goal.at[0] * T + 8 - cx, gy = ch.goal.at[1] * T - cy - 6 + Math.round(Math.sin(t * 5) * 2);
        for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.57; px(g, gx + Math.cos(a) * 9, gy + 12 + Math.sin(a) * 4, i % 2 ? P.amber : P.white); }
        win(g, gx - 6, gy - 12, 13, 14); text(g, '!', gx, gy - 8, P.red, { align: 'center' });
      }
      for (const a of list) if (a.emoteT > 0) emote(g, a.px - cx, a.py - cy - 30, a.emote, a.emoteT);
      // Off-screen goal pointer.
      if (ch.goal && !goalFired && !script && !dialog.active) pointer(g, ch.goal.at[0] * T + 8 - cx, ch.goal.at[1] * T + 8 - cy, t);
      // Location banner.
      if (banner.text && banner.t < 3.2) {
        const a = Math.min(1, banner.t * 3, (3.2 - banner.t) * 3), w = measure(banner.text) + 20;
        g.globalAlpha = a; win(g, 8, 8, w, 19); text(g, banner.text, 18, 14, P.white); g.globalAlpha = 1;
      }
      if (title) {
        const a = Math.min(1, title.t * 2, (title.dur - title.t) * 2);
        g.globalAlpha = Math.max(0, a) * 0.7; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = Math.max(0, a);
        text(g, title.text, W / 2, 92, P.red, { align: 'center', scale: 2, shadow: P.ink });
        if (title.sub) text(g, title.sub, W / 2, 116, P.cream, { align: 'center', shadow: P.ink });
        g.globalAlpha = 1;
      }
      if (msgBox) { const w = Math.min(236, measure(msgBox.s) + 24); win(g, W / 2 - w / 2, 96, w, 22); text(g, msgBox.s, W / 2, 103, msgBox.col || P.white, { align: 'center' }); }
      dialog.draw(g);
      if (menu) menu.draw(g);
    },
  };

  // ------------------------------------------------------------ lighting
  const [lb, lg] = canvas(W, H);
  const AMB = { day: null, dusk: '#ffc8a0', night: '#46508e', rain: '#3e4870', dawn: '#e0c8d0' };
  function light(g, cx, cy) {
    const amb = AMB[tint];
    if (!amb) return;
    lg.globalCompositeOperation = 'source-over';
    lg.fillStyle = amb; lg.fillRect(0, 0, W, H);
    if (tint !== 'dusk' && tint !== 'dawn') {
      lg.globalCompositeOperation = 'lighten';
      const fl = 0.92 + Math.sin(t * 13) * 0.04;
      for (const L of baked.lights.concat(map.lightsAt ? map.lightsAt(t) : [])) {
        const x = L.x - cx, y = L.y - cy;
        if (x < -L.r || x > W + L.r || y < -L.r || y > H + L.r) continue;
        ellipse(lg, x, y + L.r * 0.15, L.r * fl, L.r * 0.75 * fl, mix(amb, L.col, 0.45));
        ellipse(lg, x, y + L.r * 0.15, L.r * 0.66 * fl, L.r * 0.5 * fl, mix(amb, L.col, 0.75));
        ellipse(lg, x, y + L.r * 0.1, L.r * 0.33, L.r * 0.25, mix('#ffffff', L.col, 0.5));
      }
    }
    g.globalCompositeOperation = 'multiply';
    g.drawImage(lb, 0, 0);
    g.globalCompositeOperation = 'source-over';
  }
  return scene;
}

function rain(g, t) {
  g.fillStyle = '#8a9ac8';
  for (let i = 0; i < 110; i++) { const x = (i * 97 + t * 60) % 270 - 7, y = (i * 61 + t * 300) % 240 - 10; g.fillRect(x | 0, y | 0, 1, 5); }
  g.fillStyle = '#c8d4f0';
  for (let i = 0; i < 12; i++) { const x = (i * 53 + ((t * 7) | 0) * 31) % W, y = (i * 89 + ((t * 7) | 0) * 47) % H; g.fillRect(x, y, 2, 1); }
}

function emote(g, x, y, s, k) {
  const bob = k > 0.75 ? Math.round((k - 0.75) * 20) : 0;
  win(g, x - 7, y - 10 - bob, 14, 14);
  text(g, s, x, y - 6 - bob, s === '♥' ? P.red : s === '!' ? P.amber : P.white, { align: 'center' });
}

function drawChest(g, x, y, open) {
  rect(g, x + 2, y + 5, 12, 10, P.ink); rect(g, x + 3, y + 6, 10, 8, '#7a4a2c'); rect(g, x + 3, y + 10, 10, 1, '#4e2c1c');
  if (!open) { rect(g, x + 2, y + 3, 12, 4, P.ink); rect(g, x + 3, y + 4, 10, 3, '#a8703f'); rect(g, x + 7, y + 6, 2, 3, P.gold2); }
  else { rect(g, x + 3, y + 1, 10, 4, '#4e2c1c'); rect(g, x + 4, y + 6, 8, 2, P.ink); }
}

// An arrow at the screen edge pointing toward an off-screen goal.
function pointer(g, gx, gy, t) {
  if (gx > 8 && gx < W - 8 && gy > 8 && gy < H - 8) return;
  const cx = W / 2, cy = H / 2, dx = gx - cx, dy = gy - cy;
  const s = Math.min((W / 2 - 14) / Math.abs(dx || 1e-6), (H / 2 - 14) / Math.abs(dy || 1e-6));
  const x = cx + dx * s, y = cy + dy * s;
  const ch = Math.abs(dx) * (H / W) > Math.abs(dy) ? (dx > 0 ? '▶' : '◀') : (dy > 0 ? '▼' : '▲');
  if ((t * 3 | 0) % 3 === 2) return;
  win(g, x - 7, y - 7, 15, 15); text(g, ch, x, y - 3, P.amber, { align: 'center' });
}
