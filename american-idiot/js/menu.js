// Title, track list, sound test, credits, and the album runner that walks SEQ.
import { W, H, P, RAMP, canvas, rect, px, line, sky, stars, skyline, houses, powerLines, drawStrip, box, rampAt, mix, bake, ball, poly, ellipse, rng } from './gfx.js';
import { JESUS } from './art.js';
import { text, measure, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { G, go, save, persist } from './main.js';
import { getSong, SONGS, JUKEBOX } from './songs.js';
import { CINES, SEQ } from './story.js';
import { cineScene } from './cine.js';
import { stageScene, rankOf } from './stage.js';
import { STAGES } from './stages/index.js';

// ----------------------------------------------------------------- the logo
// The 5x7 font blown up into bevelled blocks with a ramp per row: dirty chrome for AMERICAN,
// blood red for IDIOT.
const CHROME = [P.s0, P.s1, P.s2, P.s3, P.s4, P.white];
const BLOOD = ['#2a0610', P.blood, '#a8141e', P.red, '#ff6a5e', P.pink];
function chromeText(str, k, ramp = CHROME, shadow = P.blood) {
  return bake('chrome:' + str + k + ramp[2], measure(str) * k + 8, 7 * k + 8, (g) => {
    const [t, tg] = canvas(measure(str) + 2, 9);
    text(tg, str, 1, 1, '#fff');
    const d = tg.getImageData(0, 0, t.width, t.height).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < t.width && y < t.height && d[(y * t.width + x) * 4 + 3] > 0;
    // Shadow first.
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (on(x, y)) rect(g, (x - 1) * k + 4 + 3, (y - 1) * k + 4 + 3, k, k, shadow);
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
    // Outline.
    const od = g.getImageData(0, 0, g.canvas.width, g.canvas.height);
    const w = g.canvas.width, h = g.canvas.height, a = od.data;
    const opq = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 0;
    g.fillStyle = P.ink;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!opq(x, y) && (opq(x - 1, y) || opq(x + 1, y) || opq(x, y - 1) || opq(x, y + 1))) g.fillRect(x, y, 1, 1);
  });
}

// Jingletown at dusk under a burning sky: rooftops, aerials, TV-blue windows, power lines,
// one streetlight, and the kid on the curb.
function backdrop(g, t, { dim = false, kid = false } = {}) {
  sky(g, 0, 180, [P.ink, P.deep, P.blood, P.red, P.orange, P.amber, P.amber]);
  stars(g, t, { n: 40, seed: 1, y1: 50 });
  // Low sun, striped.
  for (let y = -26; y < 26; y++) { if (y > 2 && (y % 5) < (y - 2) / 6) continue; const hw = Math.sqrt(676 - y * y); rect(g, 196 - hw, 132 + y, hw * 2, 1, y < 0 ? P.amber : P.cream); }
  drawStrip(g, houses(51, 56, '#1a0c14', P.teal, { roof: P.ink, dark: 0.4 }), t * 2, 98);
  drawStrip(g, houses(52, 70, P.ink, P.cyan, { roof: P.ink, dark: 0.15 }), t * 5, 110);
  const k = Math.max(0, Math.sin(t * 7) * Math.sin(t * 2.3));
  g.globalAlpha = k; drawStrip(g, houses(52, 70, P.ink, P.ice, { roof: P.ink, dark: 0.15 }), t * 5, 110); g.globalAlpha = 1;
  powerLines(g, t * 5, 70, P.ink, 128);
  rect(g, 0, 180, W, 4, P.s0); rect(g, 0, 184, W, H - 184, P.ink);
  for (let x = ((-t * 20) % 32 + 32) % 32 - 32; x < W; x += 32) rect(g, x, 202, 14, 2, P.s1);
  // Streetlight and its pool of orange.
  rect(g, 40, 120, 2, 62, P.ink); rect(g, 40, 120, 14, 2, P.ink); ellipse(g, 53, 123, 3, 2, P.amber);
  g.globalAlpha = 0.18; poly(g, [[50, 124], [56, 124], [80, 184], [26, 184]], P.amber); g.globalAlpha = 1;
  if (kid) {
    g.globalAlpha = 0.5; poly(g, [[209, 180], [217, 180], [252, 186], [238, 186]], P.ink); g.globalAlpha = 1;
    g.drawImage(JESUS[0], 206, 162);
  }
  if (dim) { g.globalAlpha = 0.55; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1; }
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
      // Dev shortcuts: ?stage=id, ?cine=id, ?seq=n.
      if (q.get('stage') && STAGES[q.get('stage')]) { const id = q.get('stage'); q.delete('stage'); return go(stageScene(STAGES[id], { onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(titleScene(), 'title') }), 'stage:' + id); }
      if (q.get('cine') && CINES[q.get('cine')]) { const id = q.get('cine'); q.delete('cine'); return go(cineScene(CINES[id], () => go(titleScene(), 'title')), 'cine:' + id); }
      if (q.get('seq')) { const n = +q.get('seq'); q.delete('seq'); return runSeq(n); }
      if (t > 2.4 || (t > 0.3 && (I.hit('a') || I.hit('start')))) go(titleScene(), 'title');
    },
    draw(g) {
      rect(g, 0, 0, W, H, P.ink);
      const a = Math.min(1, t * 2) * Math.min(1, (2.4 - t) * 2);
      g.globalAlpha = Math.max(0, a);
      text(g, 'VIBE CODED SLOPWARE', W / 2, 96, P.cream, { align: 'center' });
      text(g, 'PRESENTS', W / 2, 110, P.s2, { align: 'center' });
      text(g, 'A FAN TRIBUTE TO AMERICAN IDIOT', W / 2, 140, P.s1, { align: 'center' });
      g.globalAlpha = 1;
    },
  };
}

// ----------------------------------------------------------------- title
const SLAM = 0.85;   // when IDIOT lands on the title
export function titleScene() {
  let t = 0, pressed = false, sel = 0, slammed = false;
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
      if (!slammed && t > SLAM) { slammed = true; G.flash = Math.max(G.flash, 0.55); A.sfx('chord', 1); A.sfx('crash'); }
      if (!pressed) { if (t > 0.3 && (I.hit('a') || I.hit('start'))) { pressed = true; A.init(); A.sfx('start'); setTimeout(startMusic, 60); } return; }
      if (!A.songInfo() && A.ready()) startMusic();
      const l = items();
      sel = Math.min(sel, l.length - 1);
      if (I.rep('up')) { sel = (sel + l.length - 1) % l.length; A.sfx('move'); }
      if (I.rep('down')) { sel = (sel + 1) % l.length; A.sfx('move'); }
      if (I.hit('a') || I.hit('start')) { A.sfx('select'); l[sel][1](); }
    },
    draw(g) {
      backdrop(g, t, { kid: true });
      // AMERICAN slides in from the left, then IDIOT slams down on it.
      const a1 = chromeText('AMERICAN', 4), a2 = chromeText('IDIOT', 7, BLOOD, P.ink);
      const k1 = Math.min(1, t * 2.2), x1 = -a1.width + (W / 2 + a1.width / 2) * (1 - (1 - k1) ** 3);
      g.drawImage(a1, Math.round(x1), 10);
      if (t > SLAM - 0.33) {
        const k2 = Math.min(1, (t - SLAM + 0.33) * 3), y2 = -64 + 106 * k2 * k2;
        g.drawImage(a2, Math.round(W / 2 - a2.width / 2), Math.round(y2));
      }
      if (t > SLAM + 0.2) text(g, 'A 16-BIT ROCK OPERA', W / 2, 104, P.amber, { align: 'center', shadow: P.ink });
      if (!pressed) {
        if ((t * 2 | 0) % 2) text(g, 'PRESS START', W / 2, 150, P.white, { align: 'center', shadow: P.ink });
      } else {
        const l = items();
        box(g, 70, 122, 116, l.length * 11 + 10, P.deep, P.s1, P.s2);
        l.forEach(([s], i) => text(g, (sel === i ? '▶ ' : '  ') + s, 84, 128 + i * 11, sel === i ? P.white : P.s3));
      }
      text(g, 'A FAN TRIBUTE · NOT AFFILIATED WITH THE BAND', W / 2, 213, P.s1, { align: 'center' });
    },
  };
}

// ----------------------------------------------------------------- track list
// The album's 21 tracks. Songs are stages; skits replay their cinema scene.
function trackRows() {
  const rows = [];
  SEQ.forEach((it, i) => {
    if (it.stage) { const m = STAGES[it.stage]; rows.push({ n: m.track, name: m.name, i, stage: m }); }
    else if (it.cine && CINES[it.cine].track) { const c = CINES[it.cine]; rows.push({ n: c.track, name: c.title, i, cine: it.cine }); }
  });
  return rows.sort((a, b) => a.n - b.n);
}
export function trackScene() {
  let t = 0, sel = 0, top = 0;
  const rows = trackRows();
  const open = r => r.i <= (save.progress || 0) || save.finished;
  return {
    update(dt) {
      t += dt;
      if (I.rep('up')) { sel = (sel + rows.length - 1) % rows.length; A.sfx('move'); }
      if (I.rep('down')) { sel = (sel + 1) % rows.length; A.sfx('move'); }
      if (sel < top) top = sel; if (sel > top + 11) top = sel - 11;
      if (I.hit('b')) { A.sfx('back'); return go(titleScene(), 'title'); }
      if (I.hit('a') || I.hit('start')) {
        const r = rows[sel];
        if (!open(r)) { A.sfx('miss'); return; }
        A.sfx('select');
        if (r.stage) go(stageScene(r.stage, { onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(trackScene(), 'tracks') }), 'stage:' + r.stage.id);
        else go(cineScene(CINES[r.cine], () => go(trackScene(), 'tracks')), 'cine:' + r.cine);
      }
    },
    draw(g) {
      backdrop(g, t, { dim: true });
      text(g, 'TRACK LIST', W / 2, 10, P.amber, { align: 'center', scale: 2, shadow: P.blood });
      box(g, 12, 32, 232, 168, P.deep, P.s1, P.s2);
      for (let k = 0; k < 12 && top + k < rows.length; k++) {
        const r = rows[top + k], y = 38 + k * 13, on = top + k === sel, ok = open(r);
        if (on) rect(g, 14, y - 2, 228, 11, P.navy);
        text(g, String(r.n).padStart(2, '0'), 20, y, ok ? P.amber : P.s1);
        const nm = ok ? r.name.toUpperCase() : '? ? ? ? ?';
        let s = nm; while (measure(s) > 150) s = s.slice(0, -2) + '…';
        text(g, s, 36, y, ok ? (on ? P.white : r.stage ? P.cream : P.s3) : P.s1);
        if (r.stage && ok) {
          const rk = save.rank[r.stage.id];
          if (rk) text(g, rk, 236, y, { S: P.amber, A: P.cyan, B: P.lime, C: P.s3 }[rk], { align: 'right' });
          if (save.best[r.stage.id]) text(g, String(save.best[r.stage.id]), 222, y, P.s2, { align: 'right' });
        } else if (ok) text(g, 'SKIT', 236, y, P.s1, { align: 'right' });
      }
      text(g, 'Ⓐ PLAY   Ⓑ BACK', W / 2, 208, P.s3, { align: 'center' });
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
      box(g, 12, 32, 232, 120, P.deep, P.s1, P.s2);
      const top = Math.max(0, Math.min(JUKEBOX.length - 9, sel - 4));
      for (let k = 0; k < 9; k++) {
        const id = JUKEBOX[top + k]; if (!id) break;
        const y = 38 + k * 12, on = top + k === sel;
        if (on) rect(g, 14, y - 2, 228, 11, P.navy);
        let s = SONGS[id].title.toUpperCase(); while (measure(s) > 196) s = s.slice(0, -2) + '…';
        text(g, (playing === id ? '♪ ' : '  ') + s, 22, y, on ? P.white : P.s3);
      }
      // Visualiser: bars per channel from the live beat.
      box(g, 12, 160, 232, 36, P.ink, P.s1, P.s2);
      const info = A.songInfo();
      if (info) {
        const b = A.beat();
        text(g, `${info.bpm} BPM  BAR ${Math.floor(b / 4) + 1}`, 20, 164, P.s3);
        for (let i = 0; i < 28; i++) { const h = Math.abs(Math.sin(b * Math.PI * 0.5 + i * 0.7) * Math.sin(b * 0.31 + i)) * 16 * (1 - (b % 1) * 0.5); rect(g, 20 + i * 8, 192 - h, 6, h, rampAt(RAMP.neon, i / 28, i, 0)); }
      }
      text(g, 'Ⓐ PLAY  Ⓑ STOP/BACK', W / 2, 206, P.s3, { align: 'center' });
    },
  };
}

// ----------------------------------------------------------------- credits
export function creditsScene(onDone) {
  let t = 0;
  const lines = [
    ['AMERICAN IDIOT', P.red, 2], ['A 16-BIT ROCK OPERA', P.cream], ['', null], ['', null],
    ['A FAN TRIBUTE TO THE ALBUM', P.s3], ['AMERICAN IDIOT (2004)', P.white], ['BY GREEN DAY', P.white], ['', null],
    ['BILLIE JOE ARMSTRONG', P.cream], ['MIKE DIRNT', P.cream], ['TRE COOL', P.cream], ['', null],
    ['NOT AFFILIATED WITH OR ENDORSED', P.s2], ['BY THE BAND OR THEIR LABEL.', P.s2], ['', null],
    ['ALL MUSIC IN THIS GAME IS ORIGINAL', P.s3], ['CHIPTUNE WRITTEN FOR IT, ONE PIECE', P.s3], ['PER TRACK, AFTER THE FEEL OF EACH', P.s3], ['SONG. NO SAMPLES, NO LYRICS.', P.s3], ['', null],
    ['STORY, CODE, PIXELS AND SOUND CHIP', P.s3], ['VIBE CODED SLOPWARE', P.white], ['', null], ['', null],
    ['GO LISTEN TO THE RECORD. LOUD.', P.amber], ['', null], ['SEE YOU IN JINGLETOWN.', P.cream],
  ];
  const total = lines.length * 14 + H;
  return {
    enter() { const s = A.songInfo(); if (!s || s.id !== 'ending') A.playSong(getSong('ending')); },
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
