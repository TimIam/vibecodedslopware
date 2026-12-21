// The field: walk a tile map, talk to people, open chests, dodge or fight patches of interference.
// Story scenes are async functions that get this scene's api (w): await w.say('gil', '...'),
// await w.ask('Well?', ['YES', 'NO']) -> index, await w.battle('casserole'), await w.travel(...).
//
// A place (story.js PLACES[id]) is { music, tint, enter(w), people(): [...], things(): [...] }.
//   people: { id, ch, at, dir, wander, talk: [lines] | async w => {} }
//   things: { at, kind: 'chest'|'look'|'exit'|'foe', ... }
import { W, H, P, rect, px, ellipse, ring, mix, win, hand, canvas } from './gfx.js';
import { text, measure, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { G, go, persist } from './main.js';
import { person, drawPerson, CAST } from './sprites.js';
import { bakeMap, solidAt } from './tiles.js';
import { MAPS } from './maps.js';
import { Dialog } from './dialog.js';
import { getSong } from './songs.js';
import { PLACES } from './story.js';
import { battleScene } from './battle.js';
import { fieldMenu, titleScene } from './menu.js';
import { endingScene } from './endings.js';
import * as PT from './party.js';

const T = 16, WALK = 0.19, RUN = 0.1;
const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, DIRS = Object.keys(DV);
const bakes = new Map();

export function worldScene() {
  const S = PT.S(), id = S.map, map = MAPS[id], place = PLACES[id], tint = map.tint || null;
  if (!bakes.has(id)) bakes.set(id, bakeMap(map, { night: true, lit: true }));
  const baked = bakes.get(id), MW = baked.w * T, MH = baked.h * T, dialog = Dialog();
  let t = 0, busy = 0, menu = null, ask = null, toast = null, card = null, shakeT = 0, dead = false, safe = 1;
  const actor = o => { const a = { dir: 'down', step: 0, moving: false, t: 0, wt: 1 + Math.random() * 2, alpha: 1, ...o }; a.spr = o.ch ? person(o.ch) : null; snap(a); return a; };
  const snap = a => { a.px = a.x * T + 8; a.py = a.y * T + 15; };
  const player = actor({ id: 'dot', ch: 'dot', x: S.at[0], y: S.at[1], dir: S.face });
  let followers = [], people = [], things = [];
  const syncParty = () => { for (const m of S.members) if (m !== 'dot' && !followers.some(f => f.id === m)) { const l = followers[followers.length - 1] || player; followers.push(actor({ id: m, ch: m, x: l.x, y: l.y, dir: l.dir })); } };
  // Rebuild who and what is here; called on entry and whenever the story moves.
  function refresh() {
    syncParty();
    const old = new Map(people.map(p => [p.id, p]));
    people = place.people(w).map(p => { const o = old.get(p.id); if (o && o.home[0] === p.at[0] && o.home[1] === p.at[1]) return Object.assign(o, p); return actor({ ...p, x: p.at[0], y: p.at[1], home: p.at }); });
    const gone = new Set(things.filter(o => o.gone).map(o => o.key));
    things = place.things(w).map(o => { const key = o.kind + o.at.join(); const prev = things.find(q => q.key === key); return prev || Object.assign(actor({ ...o, x: o.at[0], y: o.at[1], home: o.at }), { key, gone: gone.has(key) }); });
  }
  const solidThing = o => o.kind === 'chest';
  const blocked = (x, y, self) => solidAt(map, x, y) || people.some(p => p !== self && ((p.x === x && p.y === y) || (p.moving && p.tx === x && p.ty === y))) || things.some(o => !o.gone && solidThing(o) && o.x === x && o.y === y) || (self !== player && player.x === x && player.y === y && !(self && self.kind === 'foe'));
  function move(a, dir, dur, ghost) { a.dir = dir; const [dx, dy] = DV[dir], x = a.x + dx, y = a.y + dy; if (!ghost && blocked(x, y, a)) return false; Object.assign(a, { moving: true, t: 0, dur, fx: a.x, fy: a.y, tx: x, ty: y }); return true; }
  function stepA(a, dt) { if (!a.moving) return; a.t += dt; const k = Math.min(1, a.t / a.dur); a.px = (a.fx + (a.tx - a.fx) * k) * T + 8; a.py = (a.fy + (a.ty - a.fy) * k) * T + 15; a.step = k < 0.5 ? (a.odd ? 1 : 3) : 0; if (k >= 1) { a.x = a.tx; a.y = a.ty; a.moving = false; a.odd = !a.odd; snap(a); } }
  function trail(dur) { let to = [player.fx, player.fy]; for (const f of followers) { const was = [f.x, f.y], dx = to[0] - f.x, dy = to[1] - f.y; if (Math.abs(dx) + Math.abs(dy) === 1) move(f, dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', dur, true); else if (dx || dy) { f.x = to[0]; f.y = to[1]; snap(f); } to = was; } }
  const toward = (a, b) => Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? (b.x > a.x ? 'right' : 'left') : (b.y > a.y ? 'down' : 'up');
  const nameOf = who => who ? (CAST[who] ? CAST[who].name : who) : '';

  const waiters = [];
  const w = {
    S, flag: PT.flag, player, get people() { return people; }, get things() { return things; }, refresh, map: id,
    set(k, v = true) { PT.setFlag(k, v); refresh(); },
    say: (who, ...lines) => new Promise(r => dialog.open(lines.map(l => ({ who: nameOf(who), text: l, col: who === 'SPONSOR' || who === 'THE SPONSOR' ? P.pink : P.amber })), r)),
    ask: (q, opts) => new Promise(r => { ask = { q, opts, i: 0, r, t: 0 }; }),
    wait: s => new Promise(r => waiters.push({ s, r })),
    card: (a, b, dur = 2.8) => new Promise(r => { card = { a, b, t: 0, dur, r }; }),
    toast: (s, c = P.lime) => new Promise(r => { toast = { s, c, t: 0, r }; }),
    face(who, dir) { const a = who === 'dot' ? player : followers.find(f => f.id === who) || people.find(p => p.id === who); if (a) a.dir = dir; },
    music(m) { A.playSong(getSong(m)); }, hush(f = 0.6) { A.stopSong(f); }, sfx: n => A.sfx(n), shake() { shakeT = 0.5; A.sfx('boom'); }, flash() { G.flash = 0.8; },
    async give(k, n = 1) { PT.give(k, n); A.sfx('item'); await w.toast('Got ' + PT.ITEMS[k].name + '!'); },
    async join(m) { PT.join(m); syncParty(); A.sfx('join'); await w.toast(PT.MEMBERS[m].name + ' joined the crew!', P.amber); refresh(); },
    battle: gid => new Promise(r => { A.stopSong(0.3); A.sfx('encounter'); go(battleScene(gid, res => { if (res === 'title') { dead = true; persist(); go(titleScene(), 'title'); return; } G.resume = true; go(scene, 'field:' + id); r(res); }), 'battle:' + gid, 'swirl'); }),
    travel(to, at, face = 'down') { dead = true; S.map = to; S.at = at; S.face = face; persist(); A.sfx('door'); go(worldScene(), 'field:' + to); return new Promise(() => {}); },
    ending(e) { dead = true; go(endingScene(e), 'ending:' + e); return new Promise(() => {}); },
    shop() { return new Promise(r => { menu = fieldMenu(w, 'shop', r); }); },
  };
  async function run(fn) { busy++; try { await fn(w); } catch (e) { console.error(e); throw e; } finally { busy--; safe = Math.max(safe, 0.25); } }
  const talkFn = p => typeof p.talk === 'function' ? p.talk : async w => { const k = 'talk:' + p.id, n = S.flags[k] || 0; S.flags[k] = n + 1; await w.say(p.ch, p.talk[n % p.talk.length]); };
  function interact() {
    const [dx, dy] = DV[player.dir], x = player.x + dx, y = player.y + dy;
    const p = people.find(q => q.x === x && q.y === y && !q.moving);
    if (p) { p.dir = toward(p, player); return run(talkFn(p)); }
    const o = things.find(q => !q.gone && q.x === x && q.y === y && (q.kind === 'chest' || q.kind === 'look'));
    if (!o) return;
    if (o.kind === 'look') return run(typeof o.act === 'function' ? o.act : async w => { await w.say('', ...o.act); });
    if (S.flags['c:' + o.id]) return run(async w => { await w.say('', 'Empty. It has the decency to look embarrassed.'); });
    run(async w => { S.flags['c:' + o.id] = true; A.sfx('chest'); if (o.cash) { S.cash += o.cash; await w.toast('Found $' + o.cash + '!'); } else await w.give(o.item, o.n || 1); if (o.line) await w.say('', o.line); persist(); });
  }
  function arrive() {
    S.at = [player.x, player.y]; S.face = player.dir;
    const o = things.find(q => q.kind === 'exit' && q.x === player.x && q.y === player.y);
    if (o) run(o.act);
  }
  function meet(o) { o.gone = true; run(async w => { await w.battle(o.group); }); }

  // ------------------------------------------------------------ test hooks: walk to a tile, act on it
  let goal = null;
  function path(to, adj) { const K = (x, y) => x + ',' + y, seen = new Map([[K(player.x, player.y), null]]), q = [[player.x, player.y]]; while (q.length) { const [x, y] = q.shift(); if (adj ? Math.abs(x - to[0]) + Math.abs(y - to[1]) === 1 : x === to[0] && y === to[1]) { const out = []; let c = K(x, y); while (seen.get(c)) { out.unshift(seen.get(c)[0]); c = seen.get(c)[1]; } return out; } for (const d of DIRS) { const nx = x + DV[d][0], ny = y + DV[d][1], k = K(nx, ny); if (seen.has(k) || blocked(nx, ny, player)) continue; if (things.some(o => o.kind === 'exit' && o.x === nx && o.y === ny) && !(nx === to[0] && ny === to[1])) continue; seen.set(k, [d, K(x, y)]); q.push([nx, ny]); } } return null; }

  const scene = {
    w, dialog, path, get busy() { return busy > 0 || !!ask || dialog.active || !!menu; }, get ask() { return ask; }, get menu() { return menu; }, get goal() { return goal; }, set goal(v) { goal = v; },
    enter() {
      refresh();
      const s = A.songInfo(); if (!s || s.id !== place.music) A.playSong(getSong(place.music));
      if (G.resume) { G.resume = false; safe = 1.2; return; }
      if (place.enter) run(place.enter);
    },
    update(dt) {
      t += dt; S.time += dt; if (shakeT > 0) shakeT -= dt; if (safe > 0) safe -= dt;
      if (dead) return;
      for (let i = waiters.length - 1; i >= 0; i--) if ((waiters[i].s -= dt) <= 0) waiters.splice(i, 1)[0].r();
      if (card) { card.t += dt; if (card.t > card.dur) { const r = card.r; card = null; r(); } return; }
      if (toast) { toast.t += dt; if (toast.t > 1.8 || (toast.t > 0.35 && I.hit('a'))) { const r = toast.r; toast = null; r(); } return; }
      if (menu) { if (menu.update(dt) === 'close') { const m = menu; menu = null; safe = 0.25; if (m.done) m.done(); } return; }
      if (ask) { ask.t += dt; const n = ask.opts.length; if (I.rep('up')) { ask.i = (ask.i + n - 1) % n; A.sfx('cursor'); } if (I.rep('down')) { ask.i = (ask.i + 1) % n; A.sfx('cursor'); } if (ask.t > 0.25 && I.hit('a')) { const a = ask; ask = null; A.sfx('confirm'); a.r(a.i); } return; }
      if (dialog.active) { dialog.update(dt, I); return; }
      for (const a of [player, ...followers, ...people, ...things]) stepA(a, dt);
      if (busy) return;
      for (const p of people) if (p.wander && !p.moving && (p.wt -= dt) <= 0) { p.wt = 1.5 + Math.random() * 2.5; const d = DIRS[(Math.random() * 4) | 0], [dx, dy] = DV[d]; if (Math.abs(p.x + dx - p.home[0]) <= p.wander && Math.abs(p.y + dy - p.home[1]) <= p.wander) move(p, d, WALK * 1.6); }
      for (const o of things) if (o.kind === 'foe' && !o.gone) {
        if (safe <= 0 && Math.abs(o.px - player.px) + Math.abs(o.py - player.py) < 13) return meet(o);
        if (o.moving || (o.wt -= dt) > 0) continue;
        const far = Math.abs(o.x - player.x) + Math.abs(o.y - player.y), d = far < 5 && Math.random() < 0.65 ? toward(o, player) : DIRS[(Math.random() * 4) | 0], [dx, dy] = DV[d];
        o.wt = 0.25 + Math.random() * 0.5; if (Math.abs(o.x + dx - o.home[0]) <= 3 && Math.abs(o.y + dy - o.home[1]) <= 3) move(o, d, 0.34);
      }
      if (player.moving) return;
      if (!player.arrived) { player.arrived = true; arrive(); if (busy) return; }
      if (goal) { // bot walking
        const p = path(goal.at, goal.adj); if (!p) { goal.fail = true; return; }
        if (!p.length) { if (goal.adj) { player.dir = toward(player, { x: goal.at[0], y: goal.at[1] }); interact(); } goal = null; return; }
        if (move(player, p[0], RUN)) { player.arrived = false; trail(RUN); } return;
      }
      if (I.hit('start')) { A.sfx('confirm'); menu = fieldMenu(w, 'main'); return; }
      const d = DIRS.find(k => I.down(k));
      if (d) { const sp = I.down('b') ? RUN : WALK; if (move(player, d, sp)) { player.arrived = false; trail(sp); } }
      else if (I.hit('a')) interact();
    },
    draw(g) {
      const cx = Math.round((MW <= W ? (MW - W) / 2 : Math.max(0, Math.min(MW - W, player.px - W / 2))) + (shakeT > 0 ? Math.sin(t * 80) * 4 : 0)), cy = Math.round(MH <= H ? (MH - H) / 2 : Math.max(0, Math.min(MH - H, player.py - 8 - H / 2)));
      rect(g, 0, 0, W, H, id === 'weather' ? '#3c78b0' : P.ink); g.drawImage(baked.base, -cx, -cy);
      for (const o of things) if (o.kind === 'chest') chest(g, o.x * T - cx, o.y * T - cy, S.flags['c:' + o.id]); else if (o.kind === 'exit' && o.show !== false) { const x = o.x * T - cx, y = o.y * T - cy; for (let i = 0; i < 18; i++) rect(g, x + (i * 37 + (t * 20 | 0) * 11) % 15, y + (i * 23 + (t * 20 | 0) * 7) % 16, 2, 1, i % 2 ? P.white : P.cyan); }
      const list = [player, ...followers, ...people, ...things.filter(o => o.kind === 'foe' && !o.gone)].sort((a, b) => a.py - b.py || (a === player ? 1 : -1));
      for (const a of list) { const x = a.px - cx, y = a.py - cy; if (a.kind === 'foe') fuzz(g, x, y, t, a.x * 7 + a.y); else if (a.draw) a.draw(g, x, y, t); else drawPerson(g, a.spr, x, y, a.dir, a.moving ? a.step : 0, { pose: a.pose }); }
      g.drawImage(baked.over, -cx, -cy);
      if (tint) light(g, cx, cy);
      for (const p of people) if (p.mark) { const y = p.py - cy - 34 + Math.round(Math.sin(t * 5) * 2); win(g, p.px - cx - 6, y - 4, 13, 14); text(g, '!', p.px - cx, y, P.amber, { align: 'center' }); }
      if (t < 3 && !card) { const s = map.place, a = Math.min(1, t * 3, (3 - t) * 3), wd = measure(s) + 20; g.globalAlpha = a; win(g, 8, 8, wd, 19); text(g, s, 18, 14, P.white); g.globalAlpha = 1; }
      if (toast) { const wd = measure(toast.s) + 24; win(g, W / 2 - wd / 2, 96, wd, 22); text(g, toast.s, W / 2, 103, toast.c, { align: 'center' }); }
      dialog.draw(g);
      if (ask) { const q = wrap(ask.q, 210), h = q.length * 11 + ask.opts.length * 13 + 14, y = 216 - h; win(g, 12, y, 232, h); q.forEach((l, i) => text(g, l, 24, y + 8 + i * 11, P.cream)); ask.opts.forEach((o, i) => text(g, o, 40, y + 11 + q.length * 11 + i * 13, ask.i === i ? P.white : P.s3)); hand(g, 38, y + 11 + q.length * 11 + ask.i * 13, t); }
      if (card) { const a = Math.min(1, card.t * 2, (card.dur - card.t) * 2); g.globalAlpha = 1; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = Math.max(0, a); wrap(card.a, 124).forEach((l, i, L) => text(g, l, W / 2, 96 - L.length * 9 + i * 18, P.amber, { align: 'center', scale: 2 })); wrap(card.b || '', 220).forEach((l, i) => text(g, l, W / 2, 116 + i * 12, P.cream, { align: 'center' })); g.globalAlpha = 1; }
      if (menu) menu.draw(g);
    },
  };
  const [lb, lg] = canvas(W, H);
  function light(g, cx, cy) {
    const amb = '#56609a'; lg.globalCompositeOperation = 'source-over'; lg.fillStyle = amb; lg.fillRect(0, 0, W, H); lg.globalCompositeOperation = 'lighten';
    for (const L of baked.lights) { const x = L.x - cx, y = L.y - cy; ellipse(lg, x, y + 5, L.r, L.r * 0.75, mix(amb, L.col, 0.45)); ellipse(lg, x, y + 4, L.r * 0.6, L.r * 0.45, mix(amb, L.col, 0.8)); }
    g.globalCompositeOperation = 'multiply'; g.drawImage(lb, 0, 0); g.globalCompositeOperation = 'source-over';
  }
  return scene;
}
// Interference: a torn-off square of static with two worried eyes.
function fuzz(g, x, y, t, s) {
  const f = (t * 14 | 0) + s, b = Math.round(Math.sin(t * 5 + s) * 2); g.globalAlpha = 0.35; ellipse(g, x, y, 7, 2, P.ink); g.globalAlpha = 1;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const n = (i * 73 + j * 151 + f * 97) % 11; if (n < 2 && (i % 7 === 0 || j % 7 === 0)) continue; rect(g, x - 8 + i * 2, y - 18 + b + j * 2, 2, 2, [P.ink, P.s1, P.s2, P.s3, P.white][n % 5]); }
  for (const d of [-4, 2]) { rect(g, x + d - 1, y - 13 + b, 4, 5, P.ink); rect(g, x + d, y - 12 + b, 2, 3, P.red); }
}
function chest(g, x, y, open) { rect(g, x + 1, y + 4, 14, 11, P.ink); rect(g, x + 2, y + 5, 12, 9, '#5a4a8c'); rect(g, x + 2, y + 10, 12, 1, '#382c60'); if (open) rect(g, x + 3, y + 5, 10, 4, P.ink); else { rect(g, x + 2, y + 5, 12, 2, '#8a7ac0'); rect(g, x + 6, y + 8, 4, 4, P.gold2); } }
