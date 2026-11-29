// Title, track list (with the 36-chamber grid), sound test, credits, and the album runner that walks SEQ.
import { W, H, P, RAMP, canvas, rect, px, line, sky, stars, skyline, drawStrip, box, rampAt, mix, bake, ball, poly, ellipse, rng } from './gfx.js';
import { text, measure } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { go, save, persist } from './main.js';
import { getSong, SONGS, JUKEBOX } from './songs.js';
import { CINES, SEQ } from './story.js';
import { cineScene, tower, pagoda } from './cine.js';
import { stageScene, chamberNo, RANK_COL } from './stage.js';
import { STAGES, ORDER } from './stages/index.js';
import { fighter, FIGHTERS } from './art.js';

// ----------------------------------------------------------------- the logo
// The 5x7 font blown up into bevelled gold blocks, a ramp per row, with a blood-red drop shadow.
const GOLDR = [P.gold0, P.gold1, P.gold2, P.amber, P.gold3, P.cream];
function chromeText(str, k, ramp = GOLDR, shadow = P.blood) {
  return bake('chrome:' + str + k + ramp[2], measure(str) * k + 8, 7 * k + 8, (g) => {
    const [t, tg] = canvas(measure(str) + 2, 9);
    text(tg, str, 1, 1, '#fff');
    const d = tg.getImageData(0, 0, t.width, t.height).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < t.width && y < t.height && d[(y * t.width + x) * 4 + 3] > 0;
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (on(x, y)) rect(g, (x - 1) * k + 4 + Math.max(2, k >> 2), (y - 1) * k + 4 + Math.max(2, k >> 2), k, k, shadow);
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) {
      if (!on(x, y)) continue;
      const bx = (x - 1) * k + 4, by = (y - 1) * k + 4;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const gy = ((y - 1) * k + j) / (7 * k);
        let v = gy < 0.5 ? 0.95 - gy * 0.9 : 0.25 + (gy - 0.5) * 1.1;
        if (j === 0 && !on(x, y - 1)) v = 1;
        if (i === 0 && !on(x - 1, y)) v += 0.15;
        if (j === k - 1 && !on(x, y + 1)) v = 0.1;
        if (i === k - 1 && !on(x + 1, y)) v -= 0.2;
        g.fillStyle = rampAt(ramp, v, bx + i, by + j);
        g.fillRect(bx + i, by + j, 1, 1);
      }
    }
    const od = g.getImageData(0, 0, g.canvas.width, g.canvas.height);
    const w = g.canvas.width, h = g.canvas.height, a = od.data;
    const opq = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 0;
    g.fillStyle = P.ink;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!opq(x, y) && (opq(x - 1, y) || opq(x + 1, y) || opq(x, y - 1) || opq(x, y + 1))) g.fillRect(x, y, 1, 1);
  });
}

// Shaolin at night, full screen: moon, the city of gold across the water, the temple on its hill.
function backdrop(g, t, { dim = false } = {}) {
  sky(g, 0, 150, [P.ink, P.deep, P.navy, P.indigo, P.violet, P.magenta]);
  stars(g, t, { n: 60, seed: 1, y1: 100 });
  ball(g, 210, 40, 16, 16, [P.s2, P.s3, P.s4, P.cream, P.white]);
  g.globalAlpha = 0.1; ellipse(g, 210, 40, 34, 34, P.cream); g.globalAlpha = 1;
  drawStrip(g, skyline(51, 46, '#120f1a', P.gold3, { tall: 1.3 }), t * 2, 96);
  // The Iron Label tower and its spinning gold record.
  const x = 30, base = 142, h = 70;
  rect(g, x - 10, base - h, 20, h, '#0f0d0b');
  for (let y = base - h + 6; y < base; y += 4) for (let i = -7; i <= 6; i += 3) if (((y * 7 + i * 13) % 5) < 3) px(g, x + i, y, P.gold2);
  poly(g, [[x - 10, base - h], [x, base - h - 12], [x + 10, base - h]], '#0f0d0b');
  const k = Math.abs(Math.cos(t * 1.4));
  ellipse(g, x, base - h - 22, Math.max(1, 9 * k), 9, P.gold2); ellipse(g, x, base - h - 22, Math.max(1, 2 * k), 2, P.ink);
  // Water.
  rect(g, 0, 140, W, 30, P.ink);
  const r = rng(4);
  for (let i = 0; i < 70; i++) { const yy = 142 + r() * 26, xx = (r() * W + t * (6 + r() * 8)) % (W + 20) - 10; rect(g, xx, yy, 4 + r() * 10, 1, i % 3 ? P.navy : P.gold1); }
  // The hill and temple.
  g.fillStyle = P.ink;
  for (let xx = 0; xx < W; xx++) { const hh = 150 - Math.max(0, 46 - Math.abs(xx - 190) * 0.5) - Math.sin(xx * 0.05) * 3; g.fillRect(xx, hh, 1, H - hh); }
  pagoda(g, 190, 108, 52, 3, P.ink, P.red);
  for (const [tx, w, hh, s] of [[2, 34, 70, 1], [40, 26, 54, 2], [222, 34, 62, 3]]) g.drawImage(tower(w, hh, s), tx, H - hh);
  if (dim) { g.globalAlpha = 0.6; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1; }
}

// ----------------------------------------------------------------- album flow
export function runSeq(i) {
  const item = SEQ[i];
  if (!item) return go(titleScene(), 'title');
  if (i > (save.progress || 0)) { save.progress = i; persist(); }
  if (item.cine) return go(cineScene(CINES[item.cine], () => runSeq(i + 1)), 'cine:' + item.cine);
  if (item.stage) return go(stageScene(STAGES[item.stage], { album: true, onWin: () => runSeq(i + 1), onQuit: () => go(titleScene(), 'title') }), 'stage:' + item.stage);
  if (item.credits) { save.finished = true; persist(); return go(creditsScene(() => go(titleScene(), 'title')), 'credits'); }
}

// ----------------------------------------------------------------- boot
export function bootScene() {
  let t = 0;
  const q = new URLSearchParams(location.search);
  return {
    update(dt) {
      t += dt;
      // Dev shortcuts: ?stage=id (&round=n), ?cine=id, ?seq=n, ?menu=tracks|sound|credits.
      if (q.get('stage') && STAGES[q.get('stage')]) { const id = q.get('stage'); const rd = +(q.get('round') || 0); q.delete('stage'); return go(stageScene(STAGES[id], { startRound: rd, onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(titleScene(), 'title') }), 'stage:' + id); }
      if (q.get('cine') && CINES[q.get('cine')]) { const id = q.get('cine'); q.delete('cine'); return go(cineScene(CINES[id], () => go(titleScene(), 'title')), 'cine:' + id); }
      if (q.get('seq')) { const n = +q.get('seq'); q.delete('seq'); return runSeq(n); }
      if (q.get('menu')) { const m = q.get('menu'); q.delete('menu'); return go(m === 'tracks' ? trackScene() : m === 'sound' ? jukeScene() : m === 'credits' ? creditsScene(() => go(titleScene(), 'title')) : titleScene(), m); }
      if (t > 2.6 || (t > 0.3 && (I.hit('a') || I.hit('start')))) go(titleScene(), 'title');
    },
    draw(g) {
      rect(g, 0, 0, W, H, P.ink);
      const a = Math.min(1, t * 2) * Math.min(1, (2.6 - t) * 2);
      g.globalAlpha = Math.max(0, a);
      text(g, 'VIBE CODED SLOPWARE', W / 2, 92, P.cream, { align: 'center' });
      text(g, 'PRESENTS', W / 2, 106, P.s2, { align: 'center' });
      text(g, 'A FAN TRIBUTE TO', W / 2, 136, P.s2, { align: 'center' });
      text(g, 'ENTER THE WU-TANG (36 CHAMBERS)', W / 2, 148, P.amber, { align: 'center' });
      g.globalAlpha = 1;
    },
  };
}

// ----------------------------------------------------------------- title
export function titleScene() {
  let t = 0, pressed = false, sel = 0;
  const items = () => {
    const l = [];
    if ((save.progress || 0) > 0) l.push(['CONTINUE', () => runSeq(save.progress)]);
    l.push(['NEW GAME', () => { save.progress = 0; persist(); runSeq(0); }]);
    l.push(['TRACK LIST', () => go(trackScene(), 'tracks')]);
    l.push(['SOUND TEST', () => go(jukeScene(), 'sound')]);
    l.push(['CREDITS', () => go(creditsScene(() => go(titleScene(), 'title')), 'credits')]);
    return l;
  };
  const startMusic = () => { const s = A.songInfo(); if (!s || s.id !== 'title') A.playSong(getSong('title')); };
  return {
    enter() { if (A.ready()) { pressed = true; startMusic(); } },
    update(dt) {
      t += dt;
      if (!pressed) { if (t > 0.3 && (I.hit('a') || I.hit('start'))) { pressed = true; A.init(); A.sfx('gong'); setTimeout(startMusic, 60); } return; }
      if (!A.songInfo() && A.ready()) startMusic();
      const l = items();
      sel = Math.min(sel, l.length - 1);
      if (I.rep('up')) { sel = (sel + l.length - 1) % l.length; A.sfx('move'); }
      if (I.rep('down')) { sel = (sel + 1) % l.length; A.sfx('move'); }
      if (I.hit('a') || I.hit('start')) { A.sfx('select'); l[sel][1](); }
    },
    draw(g) {
      backdrop(g, t);
      const big = chromeText('36', 8), sub = chromeText('CHAMBERS', 3);
      const drop = Math.min(1, t * 1.8), ease = 1 - (1 - drop) ** 3;
      g.drawImage(big, Math.round(W / 2 - big.width / 2), Math.round(-80 + 92 * ease));
      if (t > 0.35) { const k = Math.min(1, (t - 0.35) * 3); g.globalAlpha = k; g.drawImage(sub, Math.round(W / 2 - sub.width / 2), 74); g.globalAlpha = 1; }
      // A swordsman on either side of the logo.
      if (t > 0.6) {
        const f = fighter({ ...FIGHTERS.clan, weapon: 'sword', rim: P.amber }, 'swordReady', 1);
        g.drawImage(f, 40 - 21, 206 - 55);
        g.save(); g.translate(216, 0); g.scale(-1, 1); g.drawImage(fighter({ ...FIGHTERS.clan, weapon: 'sword', rim: P.red }, 'swordHigh', 1), -21, 206 - 55); g.restore();
      }
      if (t > 0.8) text(g, 'A 16-BIT ALBUM GAME', W / 2, 100, P.cream, { align: 'center', shadow: P.ink });
      const nCh = Object.keys(save.ch || {}).length;
      if (t > 0.8 && nCh) text(g, nCh + ' OF 36 CHAMBERS CLEARED', W / 2, 111, P.amber, { align: 'center', shadow: P.ink });
      if (!pressed) {
        if ((t * 2 | 0) % 2) text(g, 'PRESS START', W / 2, 168, P.white, { align: 'center', shadow: P.ink });
      } else {
        const l = items();
        box(g, 76, 150 - (l.length - 4) * 6, 104, l.length * 11 + 10, P.deep, P.s1, P.gold1);
        l.forEach(([s], i) => text(g, (sel === i ? '▶ ' : '  ') + s, 88, 156 - (l.length - 4) * 6 + i * 11, sel === i ? P.white : P.s3));
      }
      text(g, 'FAN TRIBUTE · NOT AFFILIATED · ORIGINAL CHIPTUNES', W / 2, 214, P.s2, { align: 'center', shadow: P.ink });
    },
  };
}

// ----------------------------------------------------------------- track list
export function trackScene() {
  let t = 0, sel = 0;
  const rows = ORDER.map(id => ({ stage: STAGES[id], i: SEQ.findIndex(s => s.stage === id) }));
  const open = r => r.i <= (save.progress || 0) || save.finished || save.cleared[r.stage.id];
  return {
    update(dt) {
      t += dt;
      if (I.rep('up')) { sel = (sel + rows.length - 1) % rows.length; A.sfx('move'); }
      if (I.rep('down')) { sel = (sel + 1) % rows.length; A.sfx('move'); }
      if (I.hit('b')) { A.sfx('back'); return go(titleScene(), 'title'); }
      if (I.hit('a') || I.hit('start')) {
        const r = rows[sel];
        if (!open(r)) { A.sfx('miss'); return; }
        A.sfx('select');
        go(stageScene(r.stage, { onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(trackScene(), 'tracks') }), 'stage:' + r.stage.id);
      }
    },
    draw(g) {
      backdrop(g, t, { dim: true });
      text(g, 'TRACK LIST', 12, 8, P.amber, { scale: 2, shadow: P.blood });
      const nCh = Object.keys(save.ch || {}).length;
      text(g, nCh + '/36', W - 12, 8, P.cream, { align: 'right' });
      text(g, 'CHAMBERS', W - 12, 17, P.s3, { align: 'right' });
      box(g, 8, 28, 240, 170, P.deep, P.s1, P.gold1);
      rows.forEach((r, k) => {
        const y = 33 + k * 13.5 | 0, on = k === sel, ok = open(r), m = r.stage;
        if (on) rect(g, 10, y - 2, 236, 12, P.navy);
        text(g, String(m.track).padStart(2, '0'), 14, y + 1, ok ? P.amber : P.s1);
        let s = ok ? m.name.toUpperCase() : '? ? ? ? ?';
        while (measure(s) > 130) s = s.slice(0, -2) + '…';
        text(g, s, 30, y + 1, ok ? (on ? P.white : P.cream) : P.s1);
        // The track's three chambers.
        for (let c = 0; c < 3; c++) {
          const n = chamberNo(m, c), done = save.ch && save.ch[n], cx = 166 + c * 17;
          rect(g, cx, y - 1, 15, 10, P.ink);
          rect(g, cx + 1, y, 13, 8, done ? P.gold2 : P.s0);
          if (done) rect(g, cx + 1, y, 13, 1, P.gold3);
          text(g, String(n).padStart(2, '0'), cx + 2, y + 1, done ? P.ink : P.s1);
        }
        const rk = save.rank[m.id];
        if (rk) text(g, rk, 240, y + 1, RANK_COL[rk], { align: 'right' });
      });
      const r = rows[sel];
      if (open(r)) text(g, r.stage.title + (save.best[r.stage.id] ? '   BEST ' + save.best[r.stage.id] : ''), W / 2, 202, P.cyan, { align: 'center' });
      text(g, 'Ⓐ PLAY   Ⓑ BACK', W / 2, 213, P.s3, { align: 'center' });
    },
  };
}

// ----------------------------------------------------------------- sound test
export function jukeScene() {
  let t = 0, sel = 0, playing = null;
  return {
    update(dt) {
      t += dt;
      if (I.rep('up')) { sel = (sel + JUKEBOX.length - 1) % JUKEBOX.length; A.sfx('move'); }
      if (I.rep('down')) { sel = (sel + 1) % JUKEBOX.length; A.sfx('move'); }
      if (I.hit('a')) { playing = JUKEBOX[sel]; A.playSong(getSong(playing)); }
      if (I.hit('b')) { if (playing) { playing = null; A.stopSong(0.4); } else { A.sfx('back'); go(titleScene(), 'title'); } }
      if (I.hit('start')) { A.sfx('back'); go(titleScene(), 'title'); }
    },
    draw(g) {
      backdrop(g, t, { dim: true });
      text(g, 'SOUND TEST', W / 2, 10, P.amber, { align: 'center', scale: 2, shadow: P.blood });
      box(g, 12, 32, 232, 120, P.deep, P.s1, P.gold1);
      const top = Math.max(0, Math.min(JUKEBOX.length - 9, sel - 4));
      for (let k = 0; k < 9; k++) {
        const id = JUKEBOX[top + k]; if (!id) break;
        const y = 38 + k * 12, on = top + k === sel;
        if (on) rect(g, 14, y - 2, 228, 11, P.navy);
        let s = SONGS[id].title.toUpperCase(); while (measure(s) > 196) s = s.slice(0, -2) + '…';
        text(g, (playing === id ? '♪ ' : '  ') + s, 22, y, on ? P.white : P.s3);
      }
      box(g, 12, 160, 232, 36, P.ink, P.s1, P.s2);
      const info = A.songInfo();
      if (info) {
        const b = A.beat();
        text(g, `${info.bpm} BPM  BAR ${Math.floor(b / 4) + 1}`, 20, 164, P.s3);
        for (let i = 0; i < 28; i++) { const h = Math.abs(Math.sin(b * Math.PI * 0.5 + i * 0.7) * Math.sin(b * 0.31 + i)) * 16 * (1 - (b % 1) * 0.5); rect(g, 20 + i * 8, 192 - h, 6, h, rampAt(RAMP.fire, i / 28, i, 0)); }
      } else text(g, 'ORIGINAL CHIPTUNES, ONE PER TRACK', 128, 172, P.s2, { align: 'center' });
      text(g, 'Ⓐ PLAY  Ⓑ STOP/BACK', W / 2, 206, P.s3, { align: 'center' });
    },
  };
}

// ----------------------------------------------------------------- credits
export function creditsScene(onDone) {
  let t = 0;
  const lines = [
    ['36 CHAMBERS', P.amber, 2], ['', null], ['A 16-BIT ALBUM GAME', P.cream], ['', null],
    ['A FAN TRIBUTE TO THE ALBUM', P.s3], ['ENTER THE WU-TANG (36 CHAMBERS)', P.white], ['WU-TANG CLAN, 1993', P.s3], ['', null],
    ['RZA', P.cream], ['GZA', P.cream], ["OL' DIRTY BASTARD", P.cream], ['INSPECTAH DECK', P.cream], ['RAEKWON', P.cream],
    ['U-GOD', P.cream], ['GHOSTFACE KILLAH', P.cream], ['METHOD MAN', P.cream], ['MASTA KILLA', P.cream], ['', null],
    ["IN MEMORY OF OL' DIRTY BASTARD", P.amber], ['1968 - 2004', P.s3], ['', null],
    ['NOT AFFILIATED WITH OR ENDORSED', P.s2], ['BY THE ARTISTS OR THEIR LABELS.', P.s2], ['', null],
    ['ALL MUSIC IN THIS GAME IS ORIGINAL', P.s3], ['CHIPTUNE WRITTEN FOR IT, ONE PIECE', P.s3], ['PER TRACK, AFTER THE FEEL OF EACH', P.s3], ['SONG. NO SAMPLES, NO LYRICS.', P.s3], ['', null],
    ['THE STORY IS MADE UP: A KUNG FU', P.s3], ['MOVIE IN THE SPIRIT OF THE RECORD', P.s3], ['AND THE FILMS IT LOVED.', P.s3], ['', null],
    ['STORY, CODE, PIXELS AND SOUND CHIP', P.s3], ['VIBE CODED SLOPWARE', P.white], ['', null], ['', null],
    ['GO LISTEN TO THE RECORD.', P.amber], ['', null], ['THE 36TH CHAMBER IS OPEN.', P.cream],
  ];
  const total = lines.length * 14 + H;
  return {
    enter() { const s = A.songInfo(); if (!s || s.id !== 'conclusion') A.playSong(getSong('conclusion')); },
    update(dt) {
      t += dt * (I.down('a') ? 4 : 1);
      if (I.hit('start') || I.hit('b') || t * 16 > total) { A.stopSong(0.6); onDone(); }
    },
    draw(g) {
      backdrop(g, t * 0.3, { dim: true });
      const y0 = H - t * 16;
      lines.forEach(([s, c, k], i) => { if (s) text(g, s, W / 2, y0 + i * 14, c, { align: 'center', scale: k || 1, shadow: P.ink }); });
    },
  };
}
void line; void mix; void px;
