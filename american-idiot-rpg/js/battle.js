// The JRPG battle engine, used by the two boss tracks. Turn based, but every action is a timing
// command played to the music, Super Mario RPG style:
//   ROCK  a meter sweeps to the downbeat two beats ahead; hit A on it for a critical
//   RIFF  costs AMP: a run of arrows to play in time, one power chord per arrow
//   ITEM  soda from the bag
//   BLOCK there is no block command: when the foe attacks, press A as each hit lands
// Foe attacks are lists of hits that land exactly on song beats, so the song tells you when.
//
// battle(ctx, cfg) returns a stage instance ({ update, draw, result, auto }).
// cfg: {
//   hero: party member id, foe: { name, hp, atk, x, y, draw(g, b) },
//   bg(g, b), intro: ['line', ...], attacks: { key: ATTACK }, pick(b) -> attack key,
//   commands(b) -> ['ROCK', 'RIFF', 'ITEM', 'RUN'], custom: { NAME(b) }, runMsg,
//   onFoeDown(b) -> true ends the battle as a win (default), false keeps it going,
//   riffLen, endMsg, hurtMult(b) -> damage multiplier for the foe (0: blows pass through),
//   custom phase: a custom command may set b.phase = 'custom'; cfg.customUpdate(b, dt) runs it,
//   cfg.customAuto(b) is its bot, and it ends with b.toMenu(), b.foeTurn() or b.win().
//   botCommand(b) -> the command the bot should pick, update(b, dt), drawOver(g, b)
// }
// ATTACK: { name, msg, hits: [beats after launch], dmg: fraction of max HP per hit,
//           proj: 'paper'|'beam'|'static'|'fist'|'note'|'spit', status?: 'confused'|'hypno',
//           mash?: { need, beats } (mash A to resist instead of blocking), heal?: fraction }
import { W, H, P, rect, px, line, ellipse, ring, poly, mix, win, hand, flat } from './gfx.js';
import { text, measure, wrap } from './font.js';
import { Pops, Particles } from './hud.js';
import { person } from './sprites.js';
import { MEMBERS, ITEMS, bag, take } from './party.js';

const DIRS = ['up', 'down', 'left', 'right'];
const ARW = { up: '▲', down: '▼', left: '◀', right: '▶' };
// Timing windows in seconds.
const PERFECT = 0.07, GOOD = 0.14, OK = 0.24;

export function battle(ctx, cfg) {
  const heroId = cfg.hero || 'jesus';
  const st = ctx.party.stats(heroId);
  const pops = Pops(), parts = Particles();
  const bd = () => ctx.song.beatDur;
  const hero = { id: heroId, name: MEMBERS[heroId].name, hp: st.hp, max: st.hp, amp: 3, ampMax: 9, punk: st.punk, sprite: person(heroId), x: 200, y: 150, dx: 0, hurt: 0, swing: 0, status: null, statusT: 0 };
  const foe = Object.assign({ x: 70, y: 112, hurt: 0, shake: 0, dead: 0, flash: 0 }, cfg.foe);
  foe.max = foe.hp;
  const b = {
    ctx, hero, foe, cfg, t: 0, turn: 0, pops, parts,
    stats: { perfect: 0, good: 0, ok: 0, miss: 0, blockP: 0, blockG: 0, hitsTaken: 0, riffs: 0, dmg: 0, items: 0 },
    flags: {}, phase: 'intro', msg: '', msgT: 0, banner: '', bannerT: 0,
    say(s, dur = 1.4) { b.msg = s; b.msgT = dur; },
    show(s, dur = 1.6) { b.banner = s; b.bannerT = dur; },
    damageFoe, healFoe, damageHero,
  };
  let menuI = 0, subI = 0, queue = [...(cfg.intro || [])], introT = 0;
  let act = null; // the running action or attack
  let result = null;

  function damageFoe(n, crit = false) {
    const m = cfg.hurtMult ? cfg.hurtMult(b) : 1;
    if (m <= 0) { pops.add('NO EFFECT', foe.x, foe.y - 40, P.s3, 0.8); foe.flash = 0.06; ctx.sfx('miss'); return; }
    n = Math.max(1, Math.round(n * m));
    foe.hp = Math.max(0, foe.hp - n); foe.hurt = 0.35; foe.shake = crit ? 5 : 3; foe.flash = 0.12;
    b.stats.dmg += n;
    pops.add(String(n), foe.x + (ctx.rng() * 16 - 8), foe.y - 30, crit ? P.amber : P.white, 0.9);
    parts.burst(foe.x, foe.y - 10, crit ? 18 : 8, crit ? [P.amber, P.white, P.red] : [P.white, P.s3], crit ? 90 : 60, 0.5);
    ctx.sfx(crit ? 'crit' : 'hit'); if (crit) ctx.shake(4);
  }
  function healFoe(n) { n = Math.round(n); foe.hp = Math.min(foe.max, foe.hp + n); pops.add('+' + n, foe.x, foe.y - 34, P.lime, 1); ctx.sfx('heal'); }
  function damageHero(n, quiet = false) {
    n = Math.max(0, Math.round(n));
    if (!n) return;
    hero.hp = Math.max(0, hero.hp - n); hero.hurt = 0.4;
    b.stats.hitsTaken++;
    pops.add(String(n), hero.x, hero.y - 50, P.red, 0.9);
    if (!quiet) { ctx.sfx('hurt'); ctx.shake(3); }
  }

  const commands = () => (cfg.commands ? cfg.commands(b) : ['ROCK', 'RIFF', 'ITEM', 'RUN']);
  const items = () => bag().filter(([id]) => ITEMS[id] && ITEMS[id].use === 'battle');
  const nextBeat = (ahead = 1) => Math.ceil(ctx.beat() + 0.25) + ahead - 1;

  function toMenu() {
    if (foe.hp <= 0) return foeDown();
    if (hero.hp <= 0) return lose();
    if (hero.status === 'hypno') { hero.status = null; b.say(hero.name + ' is zoned out! Turn lost.'); b.phase = 'wait'; act = { t: 0, then: foeTurn }; return; }
    b.phase = 'menu'; b.turn++;
    hero.amp = Math.min(hero.ampMax, hero.amp + 1);
  }
  function foeDown() {
    const end = cfg.onFoeDown ? cfg.onFoeDown(b) : true;
    if (end === false) { b.phase = 'wait'; act = { t: 0, dur: 1.2, then: toMenu }; return; }
    b.phase = 'won'; act = { t: 0 }; foe.dead = 0.001; ctx.sfx('boom'); ctx.flash(0.8);
  }
  function lose() { b.phase = 'lost'; act = { t: 0 }; ctx.sfx('lose'); }
  b.toMenu = () => toMenu();
  b.foeTurn = () => foeTurn();
  b.win = () => { b.phase = 'won'; act = { t: 0 }; foe.dead = 0.001; };
  b.lose = () => lose();

  // ------------------------------------------------------------ hero actions
  function startRock() {
    const target = nextBeat(3);
    act = { kind: 'rock', start: target - 2, target, judged: false, t: 0 };
    b.phase = 'rock'; hero.dx = 0;
    b.show('ROCK');
  }
  function judge(pressBeat, target) {
    const e = Math.abs(pressBeat - target) * bd();
    return e <= PERFECT ? 'perfect' : e <= GOOD ? 'good' : e <= OK ? 'ok' : 'miss';
  }
  function finishRock(j) {
    act.judged = true; act.j = j; act.t = 0;
    b.stats[j]++;
    const mult = { perfect: 2, good: 1.4, ok: 1, miss: 0.5 }[j];
    hero.swing = 0.3;
    const dmg = hero.punk * 3 * mult * (0.9 + ctx.rng() * 0.2) * (cfg.foe.def || 1);
    damageFoe(dmg, j === 'perfect');
    pops.add({ perfect: 'PERFECT!', good: 'GOOD', ok: 'OK', miss: 'WEAK...' }[j], hero.x - 10, hero.y - 66, j === 'perfect' ? P.amber : j === 'miss' ? P.s3 : P.cyan, 0.8);
    if (j === 'perfect') hero.amp = Math.min(hero.ampMax, hero.amp + 1);
  }
  function startRiff() {
    const n = cfg.riffLen || 5;
    const seq = []; for (let i = 0; i < n; i++) seq.push(DIRS[(ctx.rng() * 4) | 0]);
    hero.amp -= 3;
    const t0 = nextBeat(2);
    act = { kind: 'riff', seq, i: 0, ok: 0, t0, deadline: t0 + n + 2, broke: false, t: 0, done: false };
    b.phase = 'riff'; b.stats.riffs++;
    b.show('RIFF');
  }
  function riffInput(dir) {
    if (act.done) return;
    if (ctx.beat() < act.t0 - 1.5) return;
    if (dir === act.seq[act.i]) {
      act.ok++; act.i++;
      ctx.A.noteNow('gtr', 40 + [0, 5, 7, 10, 12, 3, 7][act.i % 7], 0.18, 1);
      damageFoe(hero.punk * 1.15 * (cfg.foe.def || 1) * (0.9 + ctx.rng() * 0.2), false);
      hero.swing = 0.15;
      if (act.i >= act.seq.length) { act.done = true; act.t = 0; const bonus = hero.punk * 2 * (cfg.foe.def || 1); damageFoe(bonus, true); b.stats.perfect++; }
    } else { act.done = true; act.broke = true; act.t = 0; ctx.sfx('buzz'); pops.add('FLUB!', hero.x, hero.y - 66, P.s3, 0.8); }
  }

  // ------------------------------------------------------------ foe turn
  function foeTurn() {
    if (foe.hp <= 0) return foeDown();
    const key = cfg.pick(b), atk = cfg.attacks[key];
    const launch = nextBeat(2);
    act = { kind: 'foe', atk, key, launch, hits: (atk.hits || []).map(h => ({ beat: launch + 1 + h, judged: false, res: null })), mashN: 0, t: 0, lock: 0, over: false };
    b.phase = 'foe';
    b.show(atk.name);
    if (atk.msg) b.say(atk.msg, 1.6);
    if (atk.heal) { healFoe(foe.max * atk.heal); }
  }
  function blockPress(pb) {
    if (act.lock > 0) return;
    let best = null, be = 9;
    for (const h of act.hits) { if (h.judged) continue; const e = Math.abs(pb - h.beat) * bd(); if (e < be) { be = e; best = h; } }
    if (best && be <= GOOD) {
      best.judged = true; best.res = be <= PERFECT ? 'perfect' : 'good';
      if (best.res === 'perfect') { b.stats.blockP++; ctx.sfx('perfect'); pops.add('BLOCK!', hero.x, hero.y - 60, P.amber, 0.6); hero.amp = Math.min(hero.ampMax, hero.amp + 0.5); }
      else { b.stats.blockG++; ctx.sfx('good'); damageHero(foe.atk * act.atk.dmg * hero.max * 0.4, true); pops.add('GUARD', hero.x, hero.y - 60, P.cyan, 0.6); }
      hero.guard = 0.2;
    } else act.lock = 0.3;
  }
  function landHit(h) {
    h.judged = true; h.res = 'hit';
    damageHero(foe.atk * act.atk.dmg * hero.max);
    parts.burst(hero.x, hero.y - 20, 8, [P.red, P.white], 60, 0.4);
    if (act.atk.status && !hero.status && ctx.rng() < 0.6) { hero.status = act.atk.status; pops.add(act.atk.status === 'confused' ? 'CONFUSED' : 'ZONED OUT', hero.x, hero.y - 72, P.pink, 1.2); }
  }

  // ------------------------------------------------------------ bot
  let botPlan = null, botTick = 0;
  function auto() {
    const beat = ctx.beat(), out = [];
    if (b.phase === 'menu') {
      const cmds = commands();
      let want = 'ROCK';
      if (hero.hp < hero.max * 0.35 && items().length) want = 'ITEM';
      else if (cfg.botCommand) want = cfg.botCommand(b) || want;
      else if (hero.amp >= 3 && cmds.includes('RIFF')) want = 'RIFF';
      const i = cmds.indexOf(want);
      if (botPlan && botPlan.t > 0) { botPlan.t--; return []; }
      const conf = hero.status === 'confused';
      if (menuI !== i) { botPlan = { t: 2 }; return [(menuI < i) !== conf ? 'down' : 'up']; }
      botPlan = { t: 2 }; return ['a'];
    }
    if (b.phase === 'items') { botPlan = null; return subI === 0 ? ['a'] : ['up']; }
    if (b.phase === 'rock' && !act.judged) { if (Math.abs(beat - act.target) * bd() < 0.02) out.push('a'); return out; }
    if (b.phase === 'riff' && !act.done && beat >= act.t0 - 1) {
      if (botPlan && botPlan.t > 0) { botPlan.t--; return []; }
      botPlan = { t: 3 };
      return [act.seq[act.i]];
    }
    if (b.phase === 'foe') {
      if (act.atk.mash) return (++botTick) % 4 < 2 ? ['a'] : [];
      for (const h of act.hits) if (!h.judged && Math.abs(beat - h.beat) * bd() < 0.02) return ['a'];
      return [];
    }
    if (b.phase === 'intro') return (++botTick) % 30 === 0 ? ['a'] : [];
    if (b.phase === 'custom' && cfg.customAuto) return cfg.customAuto(b) || [];
    return out;
  }

  // ------------------------------------------------------------ update
  const I = ctx.I;
  function update(dt) {
    b.t += dt;
    if (b.msgT > 0) b.msgT -= dt;
    if (b.bannerT > 0) b.bannerT -= dt;
    pops.update(dt); parts.update(dt);
    for (const o of [hero, foe]) { if (o.hurt > 0) o.hurt -= dt; if (o.swing > 0) o.swing -= dt; if (o.guard > 0) o.guard -= dt; if (o.shake > 0) o.shake = Math.max(0, o.shake - dt * 20); if (o.flash > 0) o.flash -= dt; }
    if (cfg.update) cfg.update(b, dt);
    const beat = ctx.beat();

    switch (b.phase) {
      case 'intro': {
        introT += dt;
        if (!queue.length) { toMenu(); break; }
        if (introT > 0.3 && (I.hit('a') || introT > 2.6)) { queue.shift(); introT = 0; if (!queue.length) toMenu(); }
        break;
      }
      case 'msg': {
        act.t += dt;
        if (act.t > 0.3 && (I.hit('a') || act.t > (act.dur || 2.2))) { b.phase = 'wait'; act = { t: 0, dur: 0.01, then: act.then }; }
        break;
      }
      case 'wait': {
        act.t += dt;
        if (act.t >= (act.dur ?? 1)) act.then();
        break;
      }
      case 'menu': {
        const cmds = commands();
        const conf = hero.status === 'confused';
        if (I.rep('up')) { menuI = (menuI + (conf ? 1 : cmds.length - 1)) % cmds.length; ctx.sfx('cursor'); }
        if (I.rep('down')) { menuI = (menuI + (conf ? cmds.length - 1 : 1)) % cmds.length; ctx.sfx('cursor'); }
        menuI = Math.min(menuI, cmds.length - 1);
        if (I.hit('a')) {
          const c = cmds[menuI];
          if (c === 'ROCK') { ctx.sfx('confirm'); startRock(); }
          else if (c === 'RIFF') { if (hero.amp >= 3) { ctx.sfx('confirm'); startRiff(); } else { ctx.sfx('buzz'); b.say('Not enough AMP. ROCK or BLOCK to build it.'); } }
          else if (c === 'ITEM') { if (items().length) { ctx.sfx('confirm'); b.phase = 'items'; subI = 0; } else { ctx.sfx('buzz'); b.say('The bag is empty.'); } }
          else if (c === 'RUN') { ctx.sfx('buzz'); b.say(cfg.runMsg || "Can't run!"); }
          else if (cfg.custom && cfg.custom[c]) { ctx.sfx('confirm'); cfg.custom[c](b, (next) => { b.phase = 'wait'; act = { t: 0, dur: 0.6, then: next || foeTurn }; }); }
        }
        break;
      }
      case 'items': {
        const list = items();
        if (I.rep('up')) { subI = (subI + list.length - 1) % list.length; ctx.sfx('cursor'); }
        if (I.rep('down')) { subI = (subI + 1) % list.length; ctx.sfx('cursor'); }
        if (I.hit('b')) { ctx.sfx('cancel'); b.phase = 'menu'; break; }
        if (I.hit('a') && list[subI]) {
          const [id] = list[subI], it = ITEMS[id];
          take(id); b.stats.items++;
          const n = Math.min(hero.max - hero.hp, it.heal);
          hero.hp += n; ctx.sfx('heal'); pops.add('+' + n, hero.x, hero.y - 56, P.lime, 1);
          hero.status = null;
          b.say(hero.name + ' drinks the ' + it.name + '.');
          b.phase = 'wait'; act = { t: 0, dur: 1.1, then: foeTurn };
        }
        break;
      }
      case 'rock': {
        if (!act.judged) {
          if (I.hit('a')) finishRock(judge(ctx.pressBeat('a'), act.target));
          else if (beat > act.target + 0.6) finishRock('miss');
        } else { act.t += dt; if (act.t > 0.8) { b.phase = 'wait'; act = { t: 0, dur: 0.2, then: foeTurn }; } }
        hero.dx = act.judged ? Math.max(0, 1 - act.t * 2) * -46 : Math.min(1, Math.max(0, (beat - act.start + 1) / 1.5)) * -46;
        break;
      }
      case 'riff': {
        if (!act.done) {
          for (const d of DIRS) if (I.hit(d)) riffInput(d);
          if (beat > act.deadline) { act.done = true; act.t = 0; pops.add('TOO SLOW', hero.x, hero.y - 66, P.s3, 0.8); }
        } else { act.t += dt; if (act.t > 0.9) { b.phase = 'wait'; act = { t: 0, dur: 0.2, then: foeTurn }; } }
        hero.dx = -30;
        break;
      }
      case 'foe': {
        act.t += dt;
        if (act.lock > 0) act.lock -= dt;
        const atk = act.atk;
        if (atk.mash) {
          const end = act.launch + 1 + atk.mash.beats;
          if (beat > act.launch + 1 && beat < end && I.hit('a')) { act.mashN++; ctx.sfx('tick'); }
          if (beat >= end && !act.over) {
            act.over = true;
            if (act.mashN >= atk.mash.need) { pops.add('SNAPPED OUT!', hero.x, hero.y - 60, P.amber, 1); ctx.sfx('perfect'); b.stats.blockP++; }
            else { damageHero(foe.atk * atk.dmg * hero.max); if (atk.status) { hero.status = atk.status; pops.add('ZONED OUT', hero.x, hero.y - 72, P.pink, 1.2); } }
            act.overT = 0;
          }
        } else {
          if (I.hit('a')) blockPress(ctx.pressBeat('a'));
          for (const h of act.hits) if (!h.judged && beat > h.beat + GOOD / bd()) landHit(h);
          if (act.hits.every(h => h.judged) && !act.over) { act.over = true; act.overT = 0; }
        }
        if (act.over) { act.overT += dt; if (act.overT > 0.6) toMenu(); }
        break;
      }
      case 'won': {
        act.t += dt; foe.dead = act.t;
        if (act.t < 1.6 && ((act.t * 20) | 0) % 3 === 0) parts.burst(foe.x + (ctx.rng() - 0.5) * 50, foe.y - 30 + (ctx.rng() - 0.5) * 40, 5, [P.white, P.amber, P.s3], 70, 0.6);
        if (act.t > 2.4 && !result) finish(true);
        break;
      }
      case 'lost': { act.t += dt; if (act.t > 2 && !result) finish(false); break; }
      case 'custom': { if (cfg.customUpdate) cfg.customUpdate(b, dt); break; }
    }
  }

  function finish(winBattle) {
    const s = b.stats;
    const hpPct = hero.hp / hero.max;
    const score = winBattle ? Math.round((b.bonus || 0) + s.perfect * 60 + s.good * 25 + s.ok * 10 + s.blockP * 50 + s.blockG * 20 + hpPct * 400 + Math.max(0, 14 - b.turn) * 30) : 0;
    result = {
      win: winBattle, score,
      lines: [
        `TURNS ${b.turn}   DAMAGE ${s.dmg}`,
        `PERFECT HITS ${s.perfect}   GOOD ${s.good}`,
        `BLOCKS ${s.blockP + s.blockG} (${s.blockP} PERFECT)`,
        `HP LEFT ${hero.hp}/${hero.max}`,
      ],
    };
    inst.result = result;
  }

  // ------------------------------------------------------------ draw
  function drawHero(g) {
    const s = hero.sprite;
    const img = hero.hp <= 0 ? s.pose('hurt', 'left') : hero.hurt > 0 ? s.pose('hurt', 'left') : hero.swing > 0 ? s.pose('guitar', 'left') : s.frame('left', b.phase === 'rock' && !act.judged ? ((b.t * 8) | 0) % 4 : 0);
    const x = hero.x + hero.dx + (hero.hurt > 0 ? Math.round(Math.sin(b.t * 60) * 2) : 0), y = hero.y;
    g.globalAlpha = 0.4; ellipse(g, x, y + 1, 16, 4, P.ink); g.globalAlpha = 1;
    const im = hero.hurt > 0.25 ? flat(img, P.white) : img;
    g.drawImage(im, Math.round(x - img.width), Math.round(y - img.height * 2 + 2), img.width * 2, img.height * 2);
    if (hero.guard > 0) ring(g, x - 8, y - 26, 26 - hero.guard * 30, P.cyan, 2);
    if (hero.status === 'confused') for (let i = 0; i < 3; i++) { const a = b.t * 4 + i * 2.1; px(g, x + Math.cos(a) * 12, y - 56 + Math.sin(a) * 4, P.amber); px(g, x + Math.cos(a) * 12 + 1, y - 56 + Math.sin(a) * 4, P.amber); }
  }

  function drawFoe(g) {
    if (foe.dead > 2.2) return;
    g.save();
    if (foe.shake > 0) g.translate(Math.round(Math.sin(b.t * 80) * foe.shake), 0);
    if (foe.dead > 0) { g.globalAlpha = Math.max(0, 1 - foe.dead / 2.2); }
    foe.draw(g, b);
    g.restore();
  }

  function drawProjectiles(g) {
    if (b.phase !== 'foe' || act.atk.mash) return;
    const beat = ctx.beat();
    for (const h of act.hits) {
      if (h.judged) continue;
      const k = 1 - (h.beat - beat); // 0 at launch, 1 at impact
      if (k < 0 || k > 1.2) continue;
      const sx = foe.x + 20, sy = foe.y - 30, ex = hero.x - 6, ey = hero.y - 28;
      const x = sx + (ex - sx) * k, y = sy + (ey - sy) * k - Math.sin(Math.min(1, k) * Math.PI) * (act.atk.arc || 0);
      projectile(g, act.atk.proj, x, y, k, b.t);
    }
    // Impact markers ring the hero on the beat.
    for (const h of act.hits) { if (h.judged) continue; const k = h.beat - beat; if (k > 0 && k < 1) ring(g, hero.x - 8, hero.y - 26, 8 + k * 30, mix(P.white, P.red, k), 1); }
  }

  function drawUI(g) {
    // Party status window (bottom right) and the command window (bottom left).
    win(g, 104, 162, 150, 60);
    text(g, hero.name, 114, 170, hero.hp < hero.max * 0.25 ? P.amber : P.white);
    text(g, 'LV ' + st.lv, 244, 170, P.s3, { align: 'right' });
    text(g, 'HP', 114, 184, P.s3);
    text(g, `${hero.hp}/${hero.max}`, 244, 184, hero.hp < hero.max * 0.25 ? P.red : P.white, { align: 'right' });
    rect(g, 130, 194, 114, 4, P.ink); rect(g, 131, 195, Math.round(112 * hero.hp / hero.max), 2, hero.hp < hero.max * 0.25 ? P.red : P.lime);
    text(g, 'AMP', 114, 203, P.s3);
    for (let i = 0; i < hero.ampMax; i++) rect(g, 136 + i * 12, 203, 10, 6, i < Math.floor(hero.amp) ? (i < 3 ? P.amber : P.orange) : P.win0);
    if (hero.status) text(g, hero.status === 'confused' ? '?CONFUSED' : 'ZONED', 244, 213, P.pink, { align: 'right' });
    win(g, 2, 162, 100, 60);
    if (b.phase === 'menu') {
      commands().forEach((c, i) => {
        const dis = (c === 'RIFF' && hero.amp < 3) || (c === 'ITEM' && !items().length);
        text(g, c, 22, 170 + i * 12, dis ? P.s2 : menuI === i ? P.white : P.s4);
      });
      hand(g, 20, 170 + menuI * 12, b.t);
    } else if (b.phase === 'items') {
      const list = items();
      list.forEach(([id, n], i) => { text(g, ITEMS[id].name.slice(0, 9), 22, 170 + i * 12, subI === i ? P.white : P.s4); text(g, 'x' + n, 96, 170 + i * 12, P.s3, { align: 'right' }); });
      hand(g, 20, 170 + subI * 12, b.t);
    } else {
      text(g, foe.name, 10, 170, P.s4);
      rect(g, 10, 182, 84, 4, P.ink); rect(g, 11, 183, Math.round(82 * foe.hp / foe.max), 2, P.red);
      text(g, 'TURN ' + Math.max(1, b.turn), 10, 194, P.s3);
    }
    // Banner (action name) and message window at the top.
    if (b.bannerT > 0) { const w = measure(b.banner) + 24; win(g, W / 2 - w / 2, 4, w, 19); text(g, b.banner, W / 2, 10, P.white, { align: 'center' }); }
    const msg = b.phase === 'intro' ? queue[0] : b.msgT > 0 ? b.msg : '';
    if (msg) { const lines = wrap(msg, 220); win(g, 10, 26, 236, 12 + lines.length * 10); lines.forEach((l, i) => text(g, l, 20, 32 + i * 10, P.white)); }
  }

  function drawCommandOverlay(g) {
    const beat = ctx.beat();
    if (b.phase === 'rock' && !act.judged) {
      // A meter sweeping toward the downbeat, with tick marks on each beat.
      const x0 = 64, w = 128, y = 132;
      win(g, x0 - 8, y - 8, w + 16, 22);
      const k = (beat - act.start) / 2;
      for (let i = 0; i <= 2; i++) rect(g, x0 + (w * i) / 2.4, y, 1, 6, P.s3);
      const tx = x0 + w / 1.2;
      rect(g, tx - 3, y - 1, 7, 8, P.amber); rect(g, tx - 1, y - 1, 3, 8, P.white);
      const cx = x0 + Math.max(0, Math.min(1.25, k)) * (w / 1.2);
      rect(g, Math.round(cx) - 1, y - 3, 3, 12, P.red);
      text(g, 'Ⓐ ON THE BEAT', W / 2, y + 18, P.white, { align: 'center', shadow: P.ink });
    }
    if (b.phase === 'riff') {
      const n = act.seq.length, w = n * 22 + 16, x0 = W / 2 - w / 2;
      win(g, x0, 124, w, 28);
      act.seq.forEach((d, i) => {
        const done = i < act.i, cur = i === act.i && !act.done;
        const col = done ? P.amber : act.broke && i >= act.i ? P.s2 : cur ? P.white : P.s3;
        text(g, ARW[d], x0 + 14 + i * 22, 131, col, { scale: 2 });
      });
      if (beat < act.t0 - 0.5) text(g, 'GET READY…', W / 2, 156, P.cyan, { align: 'center', shadow: P.ink });
      else if (!act.done) { const left = Math.max(0, act.deadline - beat); rect(g, x0 + 8, 148, Math.round((w - 16) * Math.min(1, left / (n + 2))), 2, P.amber); }
    }
    if (b.phase === 'foe') {
      if (act.atk.mash) {
        const need = act.atk.mash.need;
        win(g, 72, 124, 112, 28);
        text(g, 'MASH Ⓐ!', W / 2, 130, P.white, { align: 'center' });
        rect(g, 84, 142, 88, 4, P.ink); rect(g, 85, 143, Math.round(86 * Math.min(1, act.mashN / need)), 2, act.mashN >= need ? P.lime : P.amber);
      } else if (b.t % 1 < 0.7 && !act.over) text(g, 'Ⓐ AS IT HITS', hero.x - 8, hero.y + 4, P.cyan, { align: 'center', shadow: P.ink });
    }
  }

  const inst = {
    result: null, b,
    update,
    draw(g) {
      cfg.bg(g, b);
      drawFoe(g);
      drawHero(g);
      drawProjectiles(g);
      parts.draw(g); pops.draw(g);
      drawCommandOverlay(g);
      drawUI(g);
      if (b.phase === 'lost') { g.globalAlpha = Math.min(0.6, act.t * 0.5); rect(g, 0, 0, W, 160, P.blood); g.globalAlpha = 1; }
      if (cfg.drawOver) cfg.drawOver(g, b);
    },
    auto,
  };
  return inst;
}

// ------------------------------------------------------------ projectiles
function projectile(g, kind, x, y, k, t) {
  x = Math.round(x); y = Math.round(y);
  switch (kind) {
    case 'paper': // a rolled-up newspaper of breaking news
      rect(g, x - 6, y - 3, 12, 6, P.cream); rect(g, x - 6, y - 3, 12, 1, P.white); rect(g, x - 4, y - 1, 8, 1, P.s2); rect(g, x - 4, y + 1, 6, 1, P.s2); rect(g, x - 7, y - 3, 1, 6, P.ink); rect(g, x + 6, y - 3, 1, 6, P.ink);
      break;
    case 'beam': // a cathode-ray bolt
      for (let i = 0; i < 4; i++) rect(g, x - 10 + i * 4, y - 1 + ((t * 40 + i) % 3 | 0) - 1, 4, 2, i % 2 ? P.cyan : P.white);
      ring(g, x + 4, y, 3, P.ice);
      break;
    case 'static': // a fizzing ball of static
      for (let i = 0; i < 14; i++) { const a = i * 2.4 + t * 9, r = 2 + ((i * 7) % 5); px(g, x + Math.cos(a) * r, y + Math.sin(a) * r, i % 3 ? P.s3 : P.white); }
      break;
    case 'note':
      rect(g, x, y - 7, 1, 8, P.amber); rect(g, x - 3, y, 4, 3, P.amber); rect(g, x + 1, y - 7, 3, 2, P.amber);
      break;
    case 'spit':
      ellipse(g, x, y, 3, 2, P.lime); px(g, x - 3, y, P.green);
      break;
    case 'fist':
    default:
      ellipse(g, x, y, 5, 4, P.s4); rect(g, x - 2, y - 2, 4, 1, P.s2); ring(g, x, y, 6 + (t * 20) % 3, P.white);
  }
}
