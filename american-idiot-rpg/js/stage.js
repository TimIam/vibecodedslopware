// Runs one track's minigame, JRPG style: a title card in blue windows, READY/GO, play, a pause
// menu, a CLEAR/FAILED stamp, then the victory window with rank, score and EXP (and level-ups).
// The minigame itself only plays.
//
// Stage module (stages/<id>.js) exports default:
//   { id, track, name, title, blurb, how: [...], par: [C, B, A, S], exp, music, restartSong, make(ctx) }
//   name   the album track ('Holiday'), title the minigame ('Flowers Not Bombs')
//   how    up to 4 short lines, two columns
//   par    score thresholds for ranks C/B/A/S (any win is at least C)
//   exp    EXP for a clear before the rank multiplier (default 100)
//   music  the stage's own song definition (music.js notation); it is registered under the stage id,
//          so getSong(id) / getSong(id, bpm) compile it
//   restartSong  true to restart the song from bar 1 on every attempt (rhythm stages)
// make(ctx) returns { update(dt), draw(g), result, auto?() } and sets result = { win, score, lines: [] }.
//   auto() is the test bot: return the buttons to hold this frame, e.g. ['right', 'a'].
// ctx: { I, A, sfx(name), beat(), songTime(), pressBeat(btn), song, rng(), shake(px), flash(k),
//        attempt, W, H, party: { members(), level(), stats(id) } }
import { W, H, P, rect, rng, mix, win, hand } from './gfx.js';
import { text, wrap, measure } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { getSong } from './songs.js';
import { G, save, persist } from './main.js';
import * as PARTY from './party.js';

export const RANKS = ['C', 'B', 'A', 'S'];
export function rankOf(mod, score, win) {
  if (!win) return '-';
  const p = mod.par || [0, 1, 2, 3];
  let r = 'C';
  for (let i = 0; i < 4; i++) if (score >= p[i]) r = RANKS[i];
  return r;
}
export const RANK_COL = { S: P.amber, A: P.cyan, B: P.lime, C: P.s3, '-': P.s2 };
const BTNS = ['up', 'down', 'left', 'right', 'a', 'b'];

export function stageScene(mod, { onWin, onQuit, album = false } = {}) {
  let phase = 'card', t = 0, inst = null, attempt = 0, shake = 0, menuI = 0, endT = 0, res = null, newBest = false, gained = null;
  const seed = (Date.now() & 0xffff) || 7;
  const song = getSong(mod.song || mod.id);
  const ctx = {
    I, A, W, H, song,
    sfx: (n, v) => A.sfx(n, v),
    beat: () => A.beat(), songTime: () => A.songTime(),
    pressBeat: b => A.beatAt(I.when(b)),
    rng: rng(seed), shake: n => { shake = Math.max(shake, n); }, flash: (k = 0.6) => { G.flash = Math.max(G.flash, k); },
    get attempt() { return attempt; },
    party: { members: PARTY.members, level: PARTY.level, stats: PARTY.stats, inParty: PARTY.inParty },
    album,
  };
  const ensureSong = () => { const s = A.songInfo(); if (!s || s.id !== (mod.song || mod.id)) A.playSong(song); };
  const begin = () => {
    attempt++;
    ctx.rng = rng(seed + attempt * 977);
    inst = mod.make(ctx);
    phase = 'ready'; t = 0; shake = 0; res = null; gained = null;
    if (mod.restartSong) A.playSong(song); else ensureSong();
  };
  const bot = () => window.__air && window.__air.bot;

  const scene = {
    get inst() { return inst; }, get phase() { return phase; }, mod,
    enter() { if (!mod.restartSong) ensureSong(); else A.stopSong(0.4); },
    exit() {},
    autoPause() { if (phase === 'play') { phase = 'pause'; menuI = 0; A.suspend(); } },
    update(dt) {
      t += dt;
      if (shake > 0) shake = Math.max(0, shake - dt * 30);
      if (phase === 'card') {
        if (t > 0.4 && (I.hit('a') || I.hit('start'))) { A.sfx('confirm'); begin(); }
        return;
      }
      if (phase === 'ready') { if (t >= 1.5) { phase = 'play'; t = 0; } return; }
      if (phase === 'pause') {
        if (I.rep('up')) { menuI = (menuI + 2) % 3; A.sfx('cursor'); }
        if (I.rep('down')) { menuI = (menuI + 1) % 3; A.sfx('cursor'); }
        if (I.hit('start') || (I.hit('a') && menuI === 0) || I.hit('b')) { A.resume(); phase = 'play'; A.sfx('cancel'); return; }
        if (I.hit('a') && menuI === 1) { A.resume(); A.sfx('confirm'); begin(); return; }
        if (I.hit('a') && menuI === 2) { A.resume(); A.sfx('cancel'); A.stopSong(0.3); onQuit && onQuit(); return; }
        return;
      }
      if (phase === 'play') {
        if (I.hit('start')) { phase = 'pause'; menuI = 0; A.suspend(); return; }
        if (bot() && inst.auto) { const want = new Set(inst.auto() || []); for (const b of BTNS) I.set(b, want.has(b)); }
        inst.update(dt);
        if (inst.result && bot() && inst.auto) for (const b of BTNS) I.set(b, false);
        if (inst.result) {
          res = inst.result; phase = 'end'; endT = 0;
          A.sfx(res.win ? 'win' : 'lose');
          if (res.win) {
            const best = save.best[mod.id] || 0;
            newBest = res.score > best;
            if (newBest) save.best[mod.id] = res.score;
            const r = rankOf(mod, res.score, true), old = save.rank[mod.id];
            if (!old || RANKS.indexOf(r) > RANKS.indexOf(old)) save.rank[mod.id] = r;
            save.cleared[mod.id] = true;
            const exp = Math.round((mod.exp || 100) * (PARTY.RANK_EXP[r] || 1) * (album ? 1 : 0.5));
            gained = { exp, lines: PARTY.gainExp(exp) };
            persist();
          }
        }
        return;
      }
      if (phase === 'end') {
        endT += dt;
        if (endT > 0.4 && inst.endUpdate) inst.endUpdate(dt);
        if (endT > 1.6 || (endT > 0.6 && I.hit('a'))) {
          phase = 'result'; t = 0; menuI = 0;
          if (res.win) { A.stopSong(1.2); if (gained && gained.lines.length) setTimeout(() => A.sfx('levelup'), 500); }
        }
        return;
      }
      if (phase === 'result') {
        if (t < 0.5) return;
        if (I.rep('left') || I.rep('right') || I.rep('up') || I.rep('down')) { menuI = 1 - menuI; A.sfx('cursor'); }
        if (I.hit('a')) {
          if (menuI === 0) { A.sfx('confirm'); if (res.win) { onWin && onWin(res); } else begin(); }
          else { A.sfx('cancel'); if (res.win) begin(); else { A.stopSong(0.3); onQuit && onQuit(); } }
        }
        if (I.hit('b') && !album) { A.sfx('cancel'); A.stopSong(0.3); onQuit && onQuit(); }
      }
    },
    draw(g) {
      if (phase === 'card') return drawCard(g, mod, t);
      rect(g, 0, 0, W, H, P.ink);
      g.save();
      if (shake > 0) g.translate(Math.round(Math.sin(G.t * 90) * shake), Math.round(Math.cos(G.t * 71) * shake));
      inst.draw(g);
      g.restore();
      if (phase === 'ready') {
        const go = t > 1.0;
        win(g, 70, 92, 116, 32);
        text(g, go ? 'GO!' : 'READY', W / 2, 101, go ? P.amber : P.white, { align: 'center', scale: 2, shadow: P.ink });
      }
      if (phase === 'pause') {
        g.globalAlpha = 0.6; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
        win(g, 82, 70, 92, 70);
        text(g, 'PAUSE', W / 2, 79, P.amber, { align: 'center' });
        ['RESUME', 'RESTART', 'QUIT'].forEach((s, i) => text(g, s, 106, 96 + i * 13, menuI === i ? P.white : P.s3));
        hand(g, 104, 96 + menuI * 13, G.t);
      }
      if (phase === 'end') {
        const k = Math.min(1, endT * 4);
        const s = res.win ? 'CLEAR!' : 'FAILED';
        rect(g, 0, 92, W * k, 34, res.win ? P.win1 : P.blood);
        rect(g, 0, 92, W * k, 1, P.white); rect(g, 0, 125, W * k, 1, P.white);
        if (k >= 1) text(g, s, W / 2, 101, res.win ? P.white : P.cream, { align: 'center', scale: 2, shadow: P.ink });
      }
      if (phase === 'result') drawResult(g, mod, res, t, menuI, newBest, gained, album);
    },
  };
  return scene;
}

// A punk flyer behind the title card: red and black diagonal hazard stripes drifting.
function flyer(g, t) {
  rect(g, 0, 0, W, H, P.ink);
  for (let y = 0; y < H; y++) {
    const off = Math.floor(t * 20 + y) % 32;
    for (let x = -32 + off; x < W; x += 32) rect(g, x, y, 12, 1, '#1a0a0e');
  }
}

function drawCard(g, mod, t) {
  flyer(g, t);
  const k = Math.min(1, t * 3.5), e = 1 - (1 - k) ** 3;
  // Track number tab and name window slide in from the left; the rest pops in.
  const x = Math.round(-240 + 252 * e);
  win(g, x, 14, 232, 44);
  text(g, 'TRACK ' + String(mod.track).padStart(2, '0'), x + 10, 21, P.amber, { shadow: P.ink });
  const nm = mod.name.toUpperCase();
  if (measure(nm, 2) <= 212) text(g, nm, x + 10, 33, P.white, { scale: 2, shadow: P.ink });
  else wrap(nm, 212).slice(0, 2).forEach((l, i) => text(g, l, x + 10, 32 + i * 9, P.white, { shadow: P.ink }));
  if (t < 0.25) return;
  text(g, '"' + mod.title.toUpperCase() + '"', W - 14, 64, P.red, { align: 'right', shadow: P.ink });
  const lines = wrap(mod.blurb, 212);
  win(g, 12, 76, 232, 16 + lines.length * 10);
  lines.forEach((l, i) => text(g, l, 22, 84 + i * 10, P.cream));
  const hy = 98 + lines.length * 10;
  const how = mod.how || [];
  win(g, 12, hy, 232, 22 + Math.ceil(how.length / 2) * 11);
  text(g, 'HOW TO PLAY', 22, hy + 7, P.amber);
  how.forEach((h, i) => text(g, h, 22 + (i % 2) * 112, hy + 20 + Math.floor(i / 2) * 11, P.s4));
  const best = save.best[mod.id], rank = save.rank[mod.id];
  if (best) text(g, `BEST ${best}  RANK ${rank || '-'}`, W - 14, 196, P.s3, { align: 'right' });
  if (t > 0.4 && (t * 2.5 | 0) % 2) text(g, 'PRESS Ⓐ', W / 2, 208, P.white, { align: 'center' });
}

function drawResult(g, mod, res, t, menuI, newBest, gained, album) {
  g.globalAlpha = 0.7; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
  win(g, 20, 16, 216, 192);
  text(g, res.win ? 'VICTORY!' : 'GAME OVER?', W / 2, 26, res.win ? P.amber : P.red, { align: 'center', scale: 2, shadow: P.ink });
  text(g, mod.name.toUpperCase(), W / 2, 46, P.s3, { align: 'center' });
  (res.lines || []).slice(0, 5).forEach((l, i) => text(g, l, 34, 62 + i * 11, P.cream));
  text(g, 'SCORE', 34, 122, P.s3); text(g, String(res.score), 150, 122, P.white, { align: 'right' });
  if (newBest && res.win && (t * 3 | 0) % 2) text(g, 'NEW BEST!', 34, 133, P.amber);
  const r = rankOf(mod, res.score, res.win);
  text(g, 'RANK', 190, 104, P.s3, { align: 'center' });
  text(g, r, 190, 116, RANK_COL[r], { align: 'center', scale: 3, shadow: P.ink });
  if (gained) {
    text(g, `EXP +${gained.exp}${album ? '' : ' (REPLAY)'}`, 34, 146, P.lime);
    if (t > 0.5) gained.lines.slice(0, 2).forEach((l, i) => text(g, l, 34, 157 + i * 10, i === 0 ? P.amber : P.s4));
  } else if (!res.win) text(g, 'Even punks get back up.', 34, 146, P.s3);
  const opts = res.win ? ['CONTINUE', 'PLAY AGAIN'] : ['RETRY', 'QUIT'];
  opts.forEach((s, i) => text(g, s, 66 + i * 80, 186, menuI === i ? P.white : P.s2));
  hand(g, 64 + menuI * 80, 186, G.t);
}
