// Turn-based battles with timed presses. Every hero picks a command, a ring closes on the target,
// and A on the ring hits harder. When a foe swings, the ring closes on the hero: A then blocks half.
// battleScene(groupId, done) calls done('win' | 'title' | 'sign').
import { W, H, P, rect, px, line, ellipse, ring, poly, sky, stars, mix, win, hand, flat, bake, dith } from './gfx.js';
import { text, measure, wrap } from './font.js';
import { Pops, Particles } from './hud.js';
import { person } from './sprites.js';
import * as A from './audio.js';
import { I } from './input.js';
import { getSong } from './songs.js';
import * as PT from './party.js';
import { FOES, GROUPS } from './foes.js';

const RING = 0.62, PERF = 0.07, GOOD = 0.15;

function backdrop(g, kind, t) {
  if (kind === 'kitchen') { rect(g, 0, 0, W, 80, '#c89a6a'); for (let x = 0; x < W; x += 16) rect(g, x, 0, 1, 80, '#a87848'); rect(g, 0, 20, W, 3, '#6a4428'); for (let i = 0; i < 9; i++) { const x = 14 + i * 29; rect(g, x, 23, 2, 8, P.s1); ellipse(g, x, 36 + (i % 3) * 3, 8, 6, i % 2 ? '#a05030' : P.s2); } floor(g, '#e8dcc0', '#c05a48'); }
  else if (kind === 'weather') { sky(g, 0, 90, ['#1c3c78', '#3c78b0', '#80b8d8', '#d0e8e8']); for (let i = 0; i < 5; i++) { const x = (i * 71 + t * 8) % 320 - 30; ellipse(g, x, 24 + i * 9 % 40, 22, 7, P.white); ellipse(g, x + 8, 19 + i * 9 % 40, 12, 7, P.white); } floor(g, '#6ab870', '#5aa862'); for (let i = 0; i < 3; i++) for (let x = 0; x < W; x += 2) px(g, x, 100 + i * 20 + Math.sin(x / 26 + i) * 6, P.cream); }
  else if (kind === 'mall') { rect(g, 0, 0, W, 80, '#3a2a5a'); for (let i = 0; i < 6; i++) { rect(g, 4 + i * 43, 14, 36, 54, P.ink); rect(g, 6 + i * 43, 16, 32, 50, i % 2 ? '#d88ab0' : '#7ac0c8'); rect(g, 6 + i * 43, 16, 32, 8, (t * 2 + i | 0) % 3 ? P.magenta : P.amber); for (let k = 0; k < 6; k++) rect(g, 10 + i * 43 + (k % 3) * 9, 32 + (k / 3 | 0) * 16, 6, 9, [P.red, P.amber, P.white][k % 3]); } floor(g, '#d8c8d8', '#b8a0c0'); }
  else if (kind === 'zero') { rect(g, 0, 0, W, 160, P.ink); const c = ['#686868', '#686418', '#186060', '#185820', '#601858', '#641c18', '#1c2060']; for (let i = 0; i < 7; i++) rect(g, i * 37, 0, 37, 84, c[i]); for (let i = 0; i < 260; i++) { const n = (i * 7919 + (t * 24 | 0) * 104729) % 40960; rect(g, n % 256, 84 + (n / 256 | 0) % 78, 2, 1, i % 3 ? P.s1 : P.s2); } }
  else { rect(g, 0, 0, W, 80, '#24303a'); for (let i = 0; i < 5; i++) { rect(g, 8 + i * 50, 12, 38, 30, P.ink); rect(g, 10 + i * 50, 14, 34, 26, '#1d5a5a'); for (let k = 0; k < 10; k++) rect(g, 10 + i * 50 + (k * 13 + (t * 20 | 0) * 7 + i * 5) % 32, 15 + (k * 5) % 24, 2, 1, '#5ab8a8'); } rect(g, 0, 54, W, 3, '#141c24'); floor(g, '#5a5868', '#4c4a5a'); }
}
function floor(g, a, b) { for (let j = 0; j < 5; j++) { const y = 80 + j * j * 4 + j * 2, h = 18 + j * 6; for (let i = -1; i < 9; i++) { const s = 26 + j * 5; rect(g, 128 + (i - 4) * s, y, s, h, (i + j) & 1 ? a : b); } } }

export function battleScene(gid, done) {
  const grp = GROUPS[gid], pops = Pops(), parts = Particles();
  let t = 0, foes, heroes, turn, order, phase, sel, act, msg, msgT, preheat, shake = 0, flash = 0, round = 0, reward = null, over = 0, memo = {};
  const start = () => {
    foes = grp.foes.map((id, i) => ({ id, ...FOES[id], max: FOES[id].hp, x: grp.foes.length > 1 ? 48 + i * 62 : 74, y: grp.foes.length > 1 ? 128 + (i % 2) * 18 : 146, hurt: 0, stun: 0, gone: 0 }));
    const S = PT.S();
    heroes = S.members.map((id, i) => ({ id, name: PT.MEMBERS[id].name, st: PT.stats(id), spr: person(id), x: 196 + i * 18, y: 110 + i * 23, hurt: 0, act: 0, guard: false }));
    turn = -1; round = 0; preheat = 0; phase = 'intro'; msg = grp.intro || foes.map(f => f.name).join(' and ') + (foes.length > 1 ? ' block the way!' : ' blocks the way!'); msgT = 1.4; order = []; act = null; reward = null; sel = 0; over = 0;
  };
  const S = () => PT.S(), hp = h => S().hp[h.id], alive = h => hp(h) > 0;
  const liveF = () => foes.filter(f => f.hp > 0), liveH = () => heroes.filter(alive);
  const say = (s, d = 1.1) => { msg = s; msgT = d; };
  function next() {
    if (!liveF().length) return victory();
    if (!liveH().length) { phase = 'lost'; sel = 0; over = 0; A.stopSong(0.4); A.sfx('lose'); return; }
    if (!order.length) { round++; if (preheat > 0) preheat--; order = [...heroes, ...foes]; }
    const who = order.shift();
    if (who.st) { if (!alive(who)) return next(); who.guard = false; S().air[who.id] = Math.min(who.st.air, S().air[who.id] + 1); turn = heroes.indexOf(who); phase = 'cmd'; sel = memo[who.id] || 0; return; }
    if (who.hp <= 0) return next();
    if (who.stun > 0) { who.stun--; say(who.name + ' is paused.'); phase = 'wait'; act = { t: 0, dur: 0.9 }; return; }
    foeTurn(who);
  }
  function victory() {
    const exp = foes.reduce((a, f) => a + f.exp, 0), cash = foes.reduce((a, f) => a + f.cash, 0);
    for (const h of heroes) if (!alive(h)) S().hp[h.id] = 1;
    S().cash += cash; const up = PT.gainExp(exp);
    reward = { exp, cash, up }; phase = 'won'; over = 0; A.stopSong(0.3); A.sfx('win'); if (up) setTimeout(() => A.sfx('levelup'), 900);
  }
  function hurtFoe(f, n, crit) {
    n = Math.max(1, Math.round(n * (0.92 + Math.random() * 0.16))); const before = f.hp;
    f.hp = Math.max(0, f.hp - n); f.hurt = 0.35; pops.add(String(n), f.x, f.y - f.h - 4, crit ? P.amber : P.white, 0.9);
    parts.burst(f.x, f.y - f.h / 2, crit ? 16 : 8, [P.white, P.amber, P.cyan], 80, 0.5); A.sfx(crit ? 'crit' : 'hit'); shake = crit ? 4 : 2;
    if (f.lines && before > f.max / 2 && f.hp <= f.max / 2 && f.hp > 0) say(f.lines.half, 1.8);
    if (f.hp <= 0) A.sfx('boom');
  }
  function heal(id, n) { const st = PT.stats(id), h = heroes.find(x => x.id === id); n = Math.round(Math.min(n, st.hp - S().hp[id])); S().hp[id] += n; pops.add('+' + n, h.x, h.y - 56, P.lime, 1); }
  function begin(kind, h, target, sk) { act = { kind, h, target, sk, t: 0, judged: null }; phase = 'act'; h.act = 1; }
  function resolve(j) {
    const { h, sk, target, kind } = act, mult = { perfect: 1.5, good: 1.2, miss: 1 }[j], pow = h.st.atk * mult * (preheat > 0 ? 1.35 : 1);
    act.judged = j; act.t = 0;
    if (j !== 'miss') pops.add(j === 'perfect' ? 'PERFECT!' : 'GOOD', h.x - 26, h.y - 54, j === 'perfect' ? P.amber : P.cyan, 0.7);
    if (kind === 'fight') return hurtFoe(target, pow, j === 'perfect');
    if (sk.kind === 'all') for (const f of liveF()) hurtFoe(f, pow * sk.pow, j === 'perfect');
    else if (sk.kind === 'hit' || sk.kind === 'stun') { hurtFoe(target, pow * sk.pow, j === 'perfect'); if (sk.kind === 'stun') target.stun = target.boss ? (Math.random() < 0.5 ? 1 : 0) : 1; if (sk.self) { S().hp[h.id] = Math.max(1, S().hp[h.id] - Math.round(h.st.hp * sk.self)); h.hurt = 0.4; } }
    else if (sk.kind === 'buff') { preheat = 4; A.sfx('power'); }
    else { A.sfx('heal'); for (const id of sk.kind === 'healAll' ? liveH().map(x => x.id) : [target.id]) heal(id, PT.stats(id).hp * sk.pow * mult); }
  }
  function foeTurn(f) {
    let mv = f.moves[(Math.random() * f.moves.length) | 0];
    if (mv[2] === 'mend' && f.hp > f.max * 0.8) mv = f.moves[0];
    say(f.name + ': ' + mv[0], 1.2);
    if (mv[2] === 'mend') { const n = Math.round(f.max * 0.07); f.hp = Math.min(f.max, f.hp + n); pops.add('+' + n, f.x, f.y - f.h, P.lime, 1); A.sfx('heal'); phase = 'wait'; act = { t: 0, dur: 1 }; return; }
    const lh = liveH(), tg = mv[2] === 'all' ? lh : [lh[(Math.random() * lh.length) | 0]];
    phase = 'foe'; act = { f, mv, tg, t: 0, judged: null, lock: false, delay: 0.35 + Math.random() * 0.4 };
  }
  function land(j) {
    act.judged = j; act.t = 0;
    for (const h of act.tg) {
      const n = Math.max(1, Math.round(act.f.atk * act.mv[1] * (0.9 + Math.random() * 0.2) * { perfect: 0.35, good: 0.6, miss: 1 }[j] * (h.guard ? 0.5 : 1)));
      S().hp[h.id] = Math.max(0, S().hp[h.id] - n); h.hurt = 0.4; pops.add(String(n), h.x, h.y - 54, P.red, 0.9);
    }
    if (j === 'miss') { A.sfx('hurt'); shake = 4; } else { A.sfx(j === 'perfect' ? 'perfect' : 'good'); pops.add(j === 'perfect' ? 'BLOCK!' : 'GUARD', act.tg[0].x - 24, act.tg[0].y - 40, P.cyan, 0.7); }
  }
  const judge = e => Math.abs(e) <= PERF ? 'perfect' : Math.abs(e) <= GOOD ? 'good' : 'miss';
  const CMDS = ['FIGHT', 'SKILL', 'ITEM', 'GUARD'];
  let tgt = null; // { list, i, pick }
  const choose = (list, pick) => { tgt = { list, i: 0, pick, back: phase }; phase = 'target'; };
  const lost = () => grp.final ? ['ROLL IT AGAIN', 'SIGN THE CONTRACT', 'TITLE SCREEN'] : ['ROLL IT AGAIN', 'TITLE SCREEN'];
  const nav = n => { if (I.rep('up')) { sel = (sel + n - 1) % n; A.sfx('cursor'); } if (I.rep('down')) { sel = (sel + 1) % n; A.sfx('cursor'); } sel = Math.min(sel, n - 1); };

  // The test bot: sensible commands and well-timed presses.
  let tick = 0, plan = null;
  function bot() {
    for (const b of ['up', 'down', 'left', 'right', 'a', 'b']) I.set(b, false);
    const press = b => I.set(b, true);
    if (phase === 'act' && act.judged === null) { if (act.t >= RING - 0.02) press('a'); return; }
    if (phase === 'foe' && act.judged === null) { if (act.t - act.delay >= RING - 0.02) press('a'); return; }
    if (++tick % 8) return;
    const h = heroes[turn], sk = h && PT.MEMBERS[h.id].skills;
    if (phase === 'cmd') {
      const air = S().air[h.id], low = liveH().find(x => hp(x) < x.st.hp * 0.4), dead = heroes.find(x => !alive(x));
      const want = (dead && h.id === 'ruth' && air >= 6) ? 1 : low && h.id === 'dot' && air >= 6 ? 1 : low && h.id === 'ruth' && air >= 6 ? 1 : low && h.id === 'gil' && air >= 9 ? 2 : low && S().items.coffee ? -2 : h.id === 'ruth' && air >= 4 ? 0 : h.id === 'gil' && air >= 3 && hp(h) > h.st.hp * 0.5 ? 0 : -1;
      plan = { want, tgt: dead && h.id === 'ruth' ? dead : low };
      const c = want === -1 ? 0 : want === -2 ? 2 : 1; return press(sel === c ? 'a' : 'down');
    }
    if (phase === 'skill') return press(sel === Math.max(0, plan.want) ? 'a' : 'down');
    if (phase === 'item') return press('a');
    if (phase === 'target') { const i = plan && plan.tgt ? tgt.list.indexOf(plan.tgt) : 0; return press(i > 0 && tgt.i !== i ? 'down' : 'a'); }
    if (phase === 'won' || phase === 'lost') press('a');
  }
  start();
  return {
    get state() { return { phase, foes, heroes, round }; },
    enter() { A.playSong(getSong(grp.final ? 'final' : grp.boss ? 'boss' : 'battle')); },
    update(dt) {
      t += dt; pops.update(dt); parts.update(dt); if (shake > 0) shake = Math.max(0, shake - dt * 18);
      for (const o of [...foes, ...heroes]) { if (o.hurt > 0) o.hurt -= dt; if (o.act > 0 && phase !== 'act') o.act = Math.max(0, o.act - dt * 4); }
      for (const f of foes) if (f.hp <= 0) f.gone += dt;
      if (window.__da && window.__da.bot) bot();
      if (msgT > 0) msgT -= dt;
      const h = heroes[turn], sk = h && PT.MEMBERS[h.id].skills;
      switch (phase) {
        case 'intro': if (msgT <= 0 || I.hit('a')) { msgT = 0; next(); } break;
        case 'wait': act.t += dt; if (act.t > act.dur) next(); break;
        case 'cmd':
          nav(4);
          if (I.hit('a')) {
            memo[h.id] = sel; A.sfx('confirm');
            if (sel === 0) choose(liveF(), f => begin('fight', h, f));
            else if (sel === 1) { phase = 'skill'; sel = 0; }
            else if (sel === 2) { if (PT.usable().length) { phase = 'item'; sel = 0; } else { A.sfx('buzz'); say('The bag is empty.'); } }
            else { h.guard = true; S().air[h.id] = Math.min(h.st.air, S().air[h.id] + 3); pops.add('+3 AIR', h.x, h.y - 54, P.cyan); phase = 'wait'; act = { t: 0, dur: 0.5 }; }
          }
          break;
        case 'skill':
          nav(sk.length);
          if (I.hit('b')) { A.sfx('cancel'); phase = 'cmd'; sel = 1; break; }
          if (I.hit('a')) {
            const s = PT.SKILLS[sk[sel]];
            if (S().air[h.id] < s.cost) { A.sfx('buzz'); say('Not enough AIR. GUARD gets some back.'); break; }
            A.sfx('confirm');
            const go = x => { S().air[h.id] -= s.cost; begin('skill', h, x, s); };
            if (s.kind === 'hit' || s.kind === 'stun') choose(liveF(), go); else if (s.kind === 'heal') choose(heroes.filter(x => s.revive || alive(x)), go); else go(null);
          }
          break;
        case 'item': {
          const l = PT.usable(); nav(l.length);
          if (I.hit('b')) { A.sfx('cancel'); phase = 'cmd'; sel = 2; break; }
          if (I.hit('a')) { const id = l[sel]; A.sfx('confirm'); choose(heroes, x => { if (PT.useItem(id, x.id)) { A.sfx('heal'); say(x.name + ' takes the ' + PT.ITEMS[id].name + '.'); pops.add('♥', x.x, x.y - 56, P.lime); phase = 'wait'; act = { t: 0, dur: 0.9 }; } else { A.sfx('buzz'); say('That would do nothing.'); phase = 'item'; } }); }
          break;
        }
        case 'target':
          if (I.rep('up') || I.rep('left')) { tgt.i = (tgt.i + tgt.list.length - 1) % tgt.list.length; A.sfx('cursor'); }
          if (I.rep('down') || I.rep('right')) { tgt.i = (tgt.i + 1) % tgt.list.length; A.sfx('cursor'); }
          if (I.hit('b')) { A.sfx('cancel'); phase = tgt.back; } else if (I.hit('a')) { A.sfx('confirm'); tgt.pick(tgt.list[tgt.i]); }
          break;
        case 'act':
          act.t += dt;
          if (act.judged === null) { if (act.t > 0.12 && I.hit('a')) resolve(judge(act.t - RING)); else if (act.t > RING + GOOD) resolve('miss'); }
          else if (act.t > 0.75) next();
          break;
        case 'foe': {
          act.t += dt; const k = act.t - act.delay;
          if (act.judged === null) { if (I.hit('a') && !act.lock && k > 0) { const j = judge(k - RING); if (j === 'miss') act.lock = true; else { land(j); break; } } if (k > RING + (act.lock ? 0 : GOOD)) land('miss'); }
          else if (act.t > 0.7) next();
          break;
        }
        case 'won': over += dt; if (over > 0.8 && I.hit('a')) { phase = 'done'; done('win'); } break;
        case 'lost': over += dt; if (over < 0.7) break; nav(lost().length);
          if (I.hit('a')) { const c = lost()[sel]; A.sfx('confirm'); if (c === 'ROLL IT AGAIN') { PT.healAll(); start(); this.enter(); } else { phase = 'done'; PT.healAll(); done(c === 'TITLE SCREEN' ? 'title' : 'sign'); } }
          break;
      }
    },
    draw(g) {
      g.save(); if (shake > 0) g.translate(Math.round(Math.sin(t * 90) * shake), 0);
      backdrop(g, grp.bg, t);
      for (const f of foes) {
        if (f.gone > 0.7) continue;
        if (f.gone > 0 && (f.gone * 24 | 0) % 2) continue;
        g.globalAlpha = 0.35; ellipse(g, f.x, f.y + 1, f.boss ? 34 : 17, 5, P.ink); g.globalAlpha = 1;
        const lunge = phase === 'foe' && act.f === f && act.judged === null ? Math.max(0, act.t - act.delay) * 22 : 0;
        f.draw(g, f.x + lunge + (f.hurt > 0 ? Math.round(Math.sin(t * 70) * 3) : 0), f.y, f.stun > 0 ? 0 : t, f);
        if (f.stun > 0) text(g, 'II', f.x, f.y - f.h - 12, P.cyan, { align: 'center', scale: 2, shadow: P.ink });
      }
      heroes.forEach((h, i) => {
        const down = !alive(h), img = down || h.hurt > 0 ? h.spr.pose('hurt', 'left') : phase === 'won' ? h.spr.pose('cheer', 'down') : h.spr.frame('left', h.act > 0 && phase === 'act' ? (t * 10 | 0) % 4 : 0);
        const x = h.x - Math.round(h.act * 26), y = h.y + (down ? 10 : 0);
        g.globalAlpha = 0.35; ellipse(g, x, h.y + 1, 13, 4, P.ink); g.globalAlpha = down ? 0.5 : 1;
        g.drawImage(h.hurt > 0.3 ? flat(img, P.white) : img, x - img.width, y - img.height * 2 + 2, img.width * 2, img.height * 2); g.globalAlpha = 1;
        if (h.guard) ring(g, x - 2, y - 26, 26, P.cyan);
        if (i === turn && ['cmd', 'skill', 'item'].includes(phase)) text(g, '▼', x, h.y - 60 + (t * 4 | 0) % 2, P.amber, { align: 'center', shadow: P.ink });
      });
      parts.draw(g); pops.draw(g);
      const ringAt = (x, y, k, c) => { ring(g, x, y, 11, P.white, 2); if (k < 1.25) ring(g, x, y, Math.max(3, 11 + (1 - k) * 34), c, 2); };
      if (phase === 'act' && act.judged === null) { const o = act.target || act.h, y = o.h ? o.y - o.h / 2 : o.y - 26; ringAt(act.sk && act.sk.kind === 'all' ? 80 : o.x, act.sk && act.sk.kind === 'all' ? 104 : y, act.t / RING, P.amber); }
      if (phase === 'foe' && act.judged === null) for (const h of act.tg) ringAt(h.x, h.y - 26, Math.max(0, act.t - act.delay) / RING, act.lock ? P.s2 : P.red);
      if (phase === 'target') { const o = tgt.list[tgt.i], y = o.h ? o.y - o.h : o.y - 54; hand(g, o.x - (o.h ? 14 : 12), y + 8, t); if (o.max) { const w = measure(o.name) + 16; win(g, 80 - w / 2, 4, w, 18); text(g, o.name, 80, 9, P.white, { align: 'center' }); } }
      g.restore();
      ui(g);
    },
  };
  function ui(g) {
    win(g, 0, 166, 96, 58); win(g, 96, 166, 160, 58);
    heroes.forEach((h, i) => { const y = 173 + i * 16, v = hp(h), c = v <= 0 ? P.s2 : v < h.st.hp * 0.3 ? P.red : P.white; text(g, h.name, 106, y, i === turn && phase !== 'foe' ? P.amber : P.white); text(g, `${v}`, 166, y, c, { align: 'right' }); rect(g, 170, y + 2, 38, 4, P.ink); rect(g, 171, y + 3, Math.round(36 * v / h.st.hp), 2, v < h.st.hp * 0.3 ? P.red : P.lime); text(g, String(S().air[h.id]), 248, y, P.cyan, { align: 'right' }); rect(g, 212, y + 2, 20, 4, P.ink); rect(g, 213, y + 3, Math.round(18 * S().air[h.id] / h.st.air), 2, P.cyan); });
    const h = heroes[turn];
    if (phase === 'cmd') { CMDS.forEach((c, i) => text(g, c, 22, 173 + i * 12, sel === i ? P.white : P.s3)); hand(g, 20, 173 + sel * 12, t); }
    else if (phase === 'skill') { PT.MEMBERS[h.id].skills.forEach((id, i) => { const s = PT.SKILLS[id]; text(g, s.name.slice(0, 11), 18, 173 + i * 14, S().air[h.id] < s.cost ? P.s2 : sel === i ? P.white : P.s3); }); hand(g, 16, 173 + sel * 14, t); const s = PT.SKILLS[PT.MEMBERS[h.id].skills[sel]]; note(g, `${s.desc} (${s.cost} AIR)`); }
    else if (phase === 'item') { PT.usable().forEach((id, i) => { text(g, PT.ITEMS[id].name.slice(0, 10), 18, 173 + i * 12, sel === i ? P.white : P.s3); text(g, String(S().items[id]), 90, 173 + i * 12, P.s3, { align: 'right' }); }); hand(g, 16, 173 + sel * 12, t); const id = PT.usable()[sel]; if (id) note(g, PT.ITEMS[id].desc); }
    else liveF().slice(0, 2).forEach((f, i) => { let n = f.name; while (measure(n) > 80) n = n.slice(0, -1); text(g, n, 9, 173 + i * 22, P.s4); rect(g, 9, 183 + i * 22, 78, 4, P.ink); rect(g, 10, 184 + i * 22, Math.round(76 * f.hp / f.max), 2, P.red); });
    if (preheat > 0) text(g, 'PREHEATED', 176, 158, P.orange, { align: 'center', shadow: P.ink });
    if (msgT > 0) note(g, msg);
    if (phase === 'foe' && act.judged === null) text(g, 'Ⓐ BLOCK', 150, 156, P.cyan, { align: 'center', shadow: P.ink });
    if (phase === 'act' && act.judged === null) text(g, 'Ⓐ NOW', 150, 156, P.amber, { align: 'center', shadow: P.ink });
    if (phase === 'won') { win(g, 48, 40, 160, reward.up ? 72 : 58); text(g, "THAT'S A WRAP!", 128, 49, P.amber, { align: 'center' }); text(g, `EXP +${reward.exp}`, 128, 65, P.white, { align: 'center' }); text(g, `CASH +$${reward.cash}`, 128, 78, P.white, { align: 'center' }); if (reward.up) text(g, `LEVEL UP! NOW LV ${S().lv}`, 128, 94, P.lime, { align: 'center' }); }
    if (phase === 'lost') { g.globalAlpha = 0.6; rect(g, 0, 0, W, 166, P.ink); g.globalAlpha = 1; text(g, 'PLEASE STAND BY', 128, 44, P.red, { align: 'center', scale: 2, shadow: P.ink }); const l = lost(); win(g, 56, 74, 144, l.length * 14 + 12); l.forEach((s, i) => text(g, s, 80, 82 + i * 14, sel === i ? P.white : P.s3)); hand(g, 78, 82 + sel * 14, t); }
  }
  function note(g, s) { const l = wrap(s, 222); win(g, 10, 4, 236, 10 + l.length * 10); l.forEach((x, i) => text(g, x, 18, 10 + i * 10, P.white)); }
}
