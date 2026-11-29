// Runs one track: a Tecmo-style title card, then its three chambers back to back (CHAMBER nn,
// READY/GO, play, CHAMBER CLEAR stamp), a pause menu, a FAILED stamp that retries the chamber
// you fell in (the ones you already cleared stay banked), and a results panel with each
// chamber's score, the track total, rank and best. The minigame itself only plays.
//
// Stage module (stages/*.js) exports default:
//   { id, track, song, name, title, master, blurb, how: [4 short lines], chambers: [3 names],
//     par: [C, B, A, S] (thresholds on the track total), restartSong, make(ctx) }
// make(ctx) plays ONE chamber at difficulty ctx.round (0, 1, 2) and returns
//   { update(dt), draw(g), result, auto?() }; it sets result = { win, score, lines: [] } when
//   the chamber is over. auto() is the test bot: it returns the buttons to hold this frame.
// ctx: { I, A, W, H, song, sfx(name), beat(), songTime(), pressBeat(btn), nextBar(lead),
//        rng, shake(px), flash(k), round, chamber (1..36), total, attempt, bar(g, score, mid) }
import { W, H, P, rect, box, rng, mix } from './gfx.js';
import { text, wrap, measure } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { getSong } from './songs.js';
import { G, save, persist } from './main.js';
import { topBar } from './hud.js';

export const RANKS = ['C', 'B', 'A', 'S'];
export function rankOf(mod, score, win) {
  if (!win) return '-';
  const p = mod.par || [0, 1, 2, 3];
  let r = 'C';
  for (let i = 0; i < 4; i++) if (score >= p[i]) r = RANKS[i];
  return r;
}
export const RANK_COL = { S: P.amber, A: P.cyan, B: P.lime, C: P.s3, '-': P.s2 };
export const chamberNo = (mod, round) => (mod.track - 1) * 3 + round + 1;
const pad2 = n => String(n).padStart(2, '0');
const BTNS = ['up', 'down', 'left', 'right', 'a', 'b'];

export function stageScene(mod, { onWin, onQuit, album = false, startRound = 0 } = {}) {
  let phase = 'card', t = 0, inst = null, attempt = 0, shake = 0, menuI = 0, endT = 0, res = null, newBest = false;
  let round = 0, total = 0, trackTotal = 0, track = false;
  const scores = [null, null, null];
  const seed = (Date.now() & 0xffff) || 7;
  const song = getSong(mod.song);
  const ctx = {
    I, A, W, H, song,
    sfx: (n, v) => A.sfx(n, v),
    beat: () => A.beat(), songTime: () => A.songTime(),
    // Exact beat a button went down at (stamped on the key event, not the frame).
    pressBeat: b => A.beatAt(I.when(b)),
    // The first bar line at least `lead` beats from now (chambers start mid-song).
    nextBar: (lead = 2) => Math.ceil((A.beat() + lead) / 4) * 4,
    rng: rng(seed), shake: n => { shake = Math.max(shake, n); }, flash: (k = 0.6) => { G.flash = Math.max(G.flash, k); },
    get attempt() { return attempt; }, get round() { return round; }, get chamber() { return chamberNo(mod, round); }, get total() { return total; },
    // The shared top strip: chamber number and track name left, running score right.
    bar: (g, score = 0, mid = '') => {
      topBar(g, 'CH ' + pad2(chamberNo(mod, round)), total + score);
      const right = W - 4 - measure(String(total + score)) - 10;
      if (mid) text(g, mid, right, 3, P.s3, { align: 'right' });
      let nm = mod.name.toUpperCase(); const lim = (mid ? right - measure(mid) - 8 : right) - 40;
      while (measure(nm) > lim && nm.length > 3) nm = nm.slice(0, -2) + '…';
      text(g, nm, 40, 3, P.cream);
    },
  };
  const ensureSong = () => { const s = A.songInfo(); if (!s || s.id !== mod.song) A.playSong(song); };
  const begin = () => {
    attempt++;
    ctx.rng = rng(seed + attempt * 977 + round * 131);
    total = scores.reduce((a, b, i) => a + (i < round && b ? b : 0), 0);
    inst = mod.make(ctx);
    phase = 'ready'; t = 0; shake = 0; res = null;
    if (mod.restartSong) A.playSong(song); else ensureSong();
  };
  const releaseBot = () => { if (window.__wu && window.__wu.bot) for (const b of BTNS) I.set(b, false); };

  const scene = {
    get inst() { return inst; }, get phase() { return phase; }, get round() { return round; }, mod,
    enter() { if (!mod.restartSong) ensureSong(); else A.stopSong(0.4); },
    exit() {},
    autoPause() { if (phase === 'play') { phase = 'pause'; menuI = 0; A.suspend(); } },
    update(dt) {
      t += dt;
      if (shake > 0) shake = Math.max(0, shake - dt * 30);
      if (phase === 'card') {
        if (t > 0.4 && (I.hit('a') || I.hit('start'))) { A.sfx('gong'); round = Math.max(0, Math.min(2, startRound | 0)); begin(); }
        return;
      }
      if (phase === 'ready') { if (t >= 1.6) { phase = 'play'; t = 0; } return; }
      if (phase === 'pause') {
        if (I.rep('up')) { menuI = (menuI + 2) % 3; A.sfx('move'); }
        if (I.rep('down')) { menuI = (menuI + 1) % 3; A.sfx('move'); }
        if (I.hit('start') || (I.hit('a') && menuI === 0) || I.hit('b')) { A.resume(); phase = 'play'; A.sfx('back'); return; }
        if (I.hit('a') && menuI === 1) { A.resume(); A.sfx('select'); begin(); return; }
        if (I.hit('a') && menuI === 2) { A.resume(); A.sfx('back'); A.stopSong(0.3); onQuit && onQuit(); return; }
        return;
      }
      if (phase === 'play') {
        if (I.hit('start')) { phase = 'pause'; menuI = 0; A.suspend(); return; }
        if (window.__wu && window.__wu.bot && inst.auto) { const want = new Set(inst.auto() || []); for (const b of BTNS) I.set(b, want.has(b)); }
        inst.update(dt);
        if (inst.result) {
          releaseBot();
          res = inst.result; endT = 0;
          if (res.win) {
            scores[round] = res.score;
            const n = chamberNo(mod, round);
            save.ch = save.ch || {};
            if (!save.ch[n] || res.score > save.ch[n]) save.ch[n] = res.score;
            persist();
            if (round < 2) { phase = 'clear'; A.sfx('chime'); return; }
            trackTotal = scores.reduce((a, b) => a + (b || 0), 0);
            track = true; phase = 'end'; A.sfx('win');
            const best = save.best[mod.id] || 0;
            newBest = trackTotal > best;
            if (newBest) save.best[mod.id] = trackTotal;
            const r = rankOf(mod, trackTotal, true), old = save.rank[mod.id];
            if (!old || RANKS.indexOf(r) > RANKS.indexOf(old)) save.rank[mod.id] = r;
            save.cleared[mod.id] = true;
            persist();
          } else { phase = 'end'; track = false; A.sfx('lose'); }
        }
        return;
      }
      if (phase === 'clear') {
        endT += dt;
        if (endT > 0.3 && inst.endUpdate) inst.endUpdate(dt);
        if (endT > 2.0 || (endT > 0.8 && I.hit('a'))) { round++; begin(); }
        return;
      }
      if (phase === 'end') {
        endT += dt;
        if (endT > 0.4 && inst.endUpdate) inst.endUpdate(dt);
        if (endT > 1.6 || (endT > 0.6 && I.hit('a'))) { phase = 'result'; t = 0; menuI = 0; if (res.win) A.stopSong(1.2); }
        return;
      }
      if (phase === 'result') {
        if (t < 0.4) return;
        if (I.rep('up') || I.rep('down') || I.rep('left') || I.rep('right')) { menuI = 1 - menuI; A.sfx('move'); }
        if (I.hit('a')) {
          if (menuI === 0) { A.sfx('select'); if (res.win) { onWin && onWin({ score: trackTotal }); } else begin(); }
          else { A.sfx('back'); if (res.win) { round = 0; scores.fill(null); begin(); } else { A.stopSong(0.3); onQuit && onQuit(); } }
        }
        if (I.hit('b')) { A.sfx('back'); A.stopSong(0.3); onQuit && onQuit(); }
      }
    },
    draw(g) {
      if (phase === 'card') return drawCard(g, mod, t);
      g.save();
      if (shake > 0) g.translate(Math.round(Math.sin(G.t * 90) * shake), Math.round(Math.cos(G.t * 71) * shake));
      inst.draw(g);
      g.restore();
      if (phase === 'ready') drawReady(g, mod, round, t);
      if (phase === 'pause') {
        g.globalAlpha = 0.6; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
        box(g, 70, 70, 116, 76);
        text(g, 'PAUSED', W / 2, 78, P.amber, { align: 'center' });
        ['RESUME', 'RESTART CHAMBER', 'QUIT'].forEach((s, i) => text(g, (menuI === i ? '▶ ' : '  ') + s, 82, 96 + i * 14, menuI === i ? P.white : P.s3));
      }
      if (phase === 'clear') stamp(g, endT, 'CHAMBER ' + pad2(chamberNo(mod, round)) + ' CLEAR', P.deep, P.amber, '+' + res.score);
      if (phase === 'end') stamp(g, endT, res.win ? 'TRACK CLEAR!' : 'FAILED', res.win ? P.deep : P.blood, res.win ? P.amber : P.cream);
      if (phase === 'result') drawResult(g, mod, res, t, menuI, newBest, scores, round, trackTotal, track);
    },
  };
  return scene;
}

function stamp(g, endT, s, bg, fg, sub = '') {
  const k = Math.min(1, endT * 4);
  rect(g, 0, 88, W * k, 42, bg);
  rect(g, 0, 88, W * k, 1, P.amber); rect(g, 0, 129, W * k, 1, P.amber);
  if (k >= 1) {
    const sc = measure(s, 2) <= 240 ? 2 : 1;
    text(g, s, W / 2, sub ? 95 : 101, fg, { align: 'center', scale: sc, shadow: P.ink });
    if (sub && endT > 0.35) text(g, sub, W / 2, 116, P.cream, { align: 'center', shadow: P.ink });
  }
}

// CHAMBER nn slides in over the opening frame of the chamber, then READY, then GO!
function drawReady(g, mod, round, t) {
  const n = chamberNo(mod, round);
  const k = Math.min(1, t * 4);
  g.globalAlpha = 0.5; rect(g, 0, 70, W, 78, P.ink); g.globalAlpha = 1;
  rect(g, 0, 74, W * k, 30, P.blood); rect(g, 0, 74, W * k, 1, P.red); rect(g, 0, 103, W * k, 1, P.ink);
  if (k >= 1) {
    text(g, 'CHAMBER ' + pad2(n), W / 2, 80, P.amber, { align: 'center', scale: 2, shadow: P.ink });
    const nm = (mod.chambers && mod.chambers[round]) || '';
    if (nm) text(g, nm.toUpperCase(), W / 2, 96, P.cream, { align: 'center' });
  }
  const go = t > 1.1;
  if (t > 0.45) {
    rect(g, 0, 112, W, 26, P.ink); rect(g, 0, 112, W, 1, P.amber); rect(g, 0, 137, W, 1, P.amber);
    text(g, go ? 'GO!' : 'READY', W / 2, 118, go ? P.amber : P.cream, { align: 'center', scale: 2, shadow: P.blood });
  }
  // Three pips: which chamber of the track this is.
  for (let i = 0; i < 3; i++) { const x = W / 2 - 16 + i * 12; rect(g, x, 142, 8, 4, P.ink); rect(g, x + 1, 143, 6, 2, i < round ? P.amber : i === round ? P.white : P.s1); }
}

function stripes(g, t, c1) {
  for (let y = 0; y < H; y += 2) { const off = ((y * 3 + t * 60) % 64); for (let x = -64; x < W; x += 64) rect(g, x + off, y, 32, 1, c1); }
}

// The Tecmo-style title card: track number slides in, big title, its three chambers, how to play.
export function drawCard(g, mod, t) {
  rect(g, 0, 0, W, H, P.ink);
  g.globalAlpha = 0.35; stripes(g, t, P.deep); g.globalAlpha = 1;
  const k = Math.min(1, t * 3.5);
  const x = -220 + 232 * k;
  rect(g, 0, 14, W, 36, P.blood); rect(g, 0, 14, W, 1, P.red); rect(g, 0, 49, W, 1, P.ink);
  text(g, 'TRACK ' + pad2(mod.track), x, 18, P.amber, { shadow: P.ink });
  const nm = mod.name.toUpperCase();
  if (measure(nm, 2) <= 236) text(g, nm, x, 30, P.white, { scale: 2, shadow: P.ink });
  else wrap(nm, 236).slice(0, 2).forEach((l, i) => text(g, l, x, 29 + i * 9, P.white, { shadow: P.ink }));
  const tx = W + 220 - 232 * k;
  text(g, mod.title, tx - 12, 55, P.cyan, { align: 'right', shadow: P.ink });
  if (mod.master) text(g, 'MASTER ' + mod.master, 12, 192, P.s3);
  // The three chambers.
  for (let i = 0; i < 3; i++) {
    const bx = 12 + i * 79, by = 67, n = chamberNo(mod, i), done = save.ch && save.ch[n];
    box(g, bx, by, 75, 22, done ? P.navy : P.deep, P.s1, done ? P.amber : P.s2);
    text(g, pad2(n), bx + 4, by + 4, done ? P.amber : P.s3, { scale: 2 });
    let s = ((mod.chambers && mod.chambers[i]) || '').toUpperCase();
    const lines = wrap(s, 46);
    lines.slice(0, 2).forEach((l, j) => text(g, l, bx + 27, by + (lines.length > 1 ? 4 : 8) + j * 8, done ? P.cream : P.s3));
  }
  wrap(mod.blurb, 230).slice(0, 4).forEach((l, i) => text(g, l, 13, 96 + i * 10, P.cream));
  box(g, 12, 140, 232, 46, P.deep, P.s1, P.s2);
  text(g, 'HOW TO PLAY', 20, 145, P.amber);
  mod.how.forEach((h, i) => text(g, h, 20 + (i % 2) * 112, 158 + Math.floor(i / 2) * 11, P.s4));
  const best = save.best[mod.id], rank = save.rank[mod.id];
  if (best) text(g, `BEST ${best} · ${rank || '-'}`, W - 12, 192, P.amber, { align: 'right' });
  if (t > 0.4 && (t * 2.5 | 0) % 2) text(g, 'PRESS Ⓐ', W / 2, 206, P.white, { align: 'center' });
}

function drawResult(g, mod, res, t, menuI, newBest, scores, round, total, track) {
  g.globalAlpha = 0.78; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
  box(g, 24, 24, 208, 172);
  text(g, track ? 'TRACK CLEAR' : 'CHAMBER ' + pad2(chamberNo(mod, round)) + ' FAILED', W / 2, 32, track ? P.amber : P.red, { align: 'center' });
  text(g, mod.name.toUpperCase(), W / 2, 44, P.s3, { align: 'center' });
  for (let i = 0; i < 3; i++) {
    const y = 60 + i * 11, sc = scores[i], cur = !track && i === round;
    text(g, 'CHAMBER ' + pad2(chamberNo(mod, i)), 36, y, sc != null ? P.cream : cur ? P.red : P.s1);
    text(g, sc != null ? String(sc) : cur ? 'FAILED' : '-', 150, y, sc != null ? P.white : cur ? P.red : P.s1, { align: 'right' });
  }
  rect(g, 36, 95, 116, 1, P.s1);
  (res.lines || []).slice(0, 4).forEach((l, i) => text(g, l, 36, 101 + i * 10, P.s3));
  const sum = scores.reduce((a, b) => a + (b || 0), 0);
  text(g, 'TOTAL', 36, 146, P.s3); text(g, String(track ? total : sum), 150, 146, P.white, { align: 'right' });
  if (newBest && track && (t * 3 | 0) % 2) text(g, 'NEW BEST!', 36, 157, P.amber);
  const r = rankOf(mod, total, track);
  text(g, 'RANK', 190, 66, P.s3, { align: 'center' });
  text(g, r, 190, 80, RANK_COL[r], { align: 'center', scale: 3, shadow: P.ink });
  const opts = track ? ['CONTINUE', 'PLAY AGAIN'] : ['RETRY CHAMBER', 'QUIT'];
  opts.forEach((s, i) => text(g, (menuI === i ? '▶ ' : '  ') + s, 40 + i * 96, 176, menuI === i ? P.white : P.s2));
  void mix;
}
