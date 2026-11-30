// Boot, the title screen, the album runner that walks SEQ (field chapters into battle-swirled
// stages), the field menu (party, items, objective), the track list, the sound test, the ending
// and the credits.
import { W, H, P, rect, px, line, ellipse, poly, sky, stars, skyline, drawStrip, mix, win, hand, canvas, bake, dith } from './gfx.js';
import { text, measure, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { G, go, save, persist } from './main.js';
import { getSong, SONGS, JUKEBOX } from './songs.js';
import { stageScene, rankOf, RANK_COL } from './stage.js';
import { STAGES, ORDER } from './stages/index.js';
import { CHAPTERS, SEQ } from './story.js';
import { worldScene } from './world.js';
import { person, drawPerson, GRENADE, ICONS } from './sprites.js';
import * as PARTY from './party.js';

// ----------------------------------------------------------------- the logo
// Stencil letters: the bitmap font blown up into blocks, red over blood with an ink outline.
function logo(str, k) {
  return bake('logo:' + str + k, measure(str) * k + 8, 7 * k + 8, g => {
    const [t, tg] = canvas(measure(str) + 2, 9);
    text(tg, str, 1, 1, '#fff');
    const d = tg.getImageData(0, 0, t.width, t.height).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < t.width && y < t.height && d[(y * t.width + x) * 4 + 3] > 0;
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (on(x, y)) rect(g, (x - 1) * k + 4 + 2, (y - 1) * k + 4 + 3, k, k, P.ink);
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) {
      if (!on(x, y)) continue;
      const bx = (x - 1) * k + 4, by = (y - 1) * k + 4;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const gy = ((y - 1) * k + j) / (7 * k);
        let c = gy < 0.55 ? P.red : '#b01624';
        if (j === 0 && !on(x, y - 1)) c = '#ff6a5e';
        if (gy > 0.55 && dith(bx + i, by + j, (gy - 0.55) * 1.6)) c = P.blood;
        // Stencil bridges: a thin gap through the middle of each letter.
        if (j === Math.floor(k / 2) && (y === 4) && i > 0 && i < k - 1) c = null;
        if (!c) continue;
        g.fillStyle = c; g.fillRect(bx + i, by + j, 1, 1);
      }
    }
    const od = g.getImageData(0, 0, g.canvas.width, g.canvas.height), w = g.canvas.width, h = g.canvas.height, a = od.data;
    const opq = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 0;
    g.fillStyle = P.ink;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!opq(x, y) && (opq(x - 1, y) || opq(x + 1, y) || opq(x, y - 1) || opq(x, y + 1))) g.fillRect(x, y, 1, 1);
  });
}

// Jingletown at dusk: a burning sky, the city on the horizon, rooftops, antennas, power lines.
const roofs = bake('title:roofs', 512, 70, g => {
  let x = 0, s = 7;
  const r = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
  while (x < 512) {
    const w = 46 + ((r() * 30) | 0), h = 26 + ((r() * 14) | 0), base = 70;
    poly(g, [[x, base - h + 12], [x + w / 2, base - h], [x + w, base - h + 12], [x + w, base], [x, base]], '#120c18');
    rect(g, x + 6, base - h + 16, w - 12, h - 16, '#1a1220');
    for (let i = 0; i < 2; i++) if (r() < 0.6) { const wx = x + 10 + i * (w - 26); rect(g, wx, base - 14, 8, 7, r() < 0.5 ? '#ffb04a' : '#5ad2ff'); rect(g, wx + 3, base - 14, 1, 7, '#1a1220'); }
    // TV antenna.
    const ax = x + w / 2 + 6;
    rect(g, ax, base - h - 14, 1, 14, '#120c18'); for (let i = 0; i < 3; i++) rect(g, ax - 5 + i, base - h - 12 + i * 4, 11 - i * 2, 1, '#120c18');
    x += w + 4;
  }
});
function backdrop(g, t, dim = false) {
  sky(g, 0, 150, [P.ink, P.deep, P.navy, '#4a2a5a', '#a03048', '#e86030', '#ffb04a']);
  stars(g, t, { n: 40, seed: 5, y1: 70, cols: [P.s1, P.s2, P.s4] });
  // The city on the horizon, where everything happens.
  drawStrip(g, skyline(91, 34, '#3a1830', '#ffd88a'), 0, 112);
  drawStrip(g, roofs, t * 4, 128);
  // Power lines sagging between poles.
  for (let i = -1; i < 5; i++) {
    const px0 = ((i * 80 - t * 4) % 400 + 400) % 400 - 80;
    rect(g, px0, 96, 2, 104, '#0c0810'); rect(g, px0 - 8, 100, 18, 2, '#0c0810');
    for (const dy of [0, 6]) for (let x = 0; x < 80; x++) px(g, px0 + x, 101 + dy + Math.round(Math.sin(x / 80 * Math.PI) * 9), '#0c0810');
  }
  rect(g, 0, 196, W, H - 196, '#0c0810');
  if (dim) { g.globalAlpha = 0.6; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1; }
}

// ----------------------------------------------------------------- the album runner
export function runSeq(i, fx) {
  const item = SEQ[i];
  if (!item) return go(titleScene(), 'title');
  if (i !== save.progress) { save.progress = i; persist(); }
  if (item.chapter) {
    const ch = Object.assign({ id: item.chapter }, CHAPTERS[item.chapter]);
    const next = SEQ[i + 1];
    return go(worldScene(ch, {
      onGoal() {
        if (next && next.stage) { A.sfx('encounter'); A.stopSong(0.3); runSeq(i + 1, 'swirl'); }
        else runSeq(i + 1);
      },
      menu: api => fieldMenu(api, ch),
    }), 'chapter:' + item.chapter, fx);
  }
  if (item.stage) return go(stageScene(STAGES[item.stage], { album: true, onWin: () => runSeq(i + 1), onQuit: () => go(titleScene(), 'title') }), 'stage:' + item.stage, fx);
  if (item.ending) return go(endingScene(() => runSeq(i + 1)), 'ending');
  if (item.credits) { save.finished = true; persist(); return go(creditsScene(() => { save.progress = 0; persist(); go(titleScene(), 'title'); }), 'credits'); }
}

// ----------------------------------------------------------------- boot
export function bootScene() {
  let t = 0;
  const q = new URLSearchParams(location.search);
  return {
    update(dt) {
      t += dt;
      // Dev shortcuts: ?stage=id, ?seq=n, ?chapter=id.
      if (q.get('stage') && STAGES[q.get('stage')]) { const id = q.get('stage'); q.delete('stage'); return go(stageScene(STAGES[id], { onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(trackScene(), 'tracks') }), 'stage:' + id); }
      if (q.get('seq')) { const n = +q.get('seq'); q.delete('seq'); return runSeq(n); }
      if (q.get('chapter')) { const id = q.get('chapter'); q.delete('chapter'); const n = SEQ.findIndex(s => s.chapter === id); if (n >= 0) return runSeq(n); }
      if (t > 3 || (t > 0.3 && (I.hit('a') || I.hit('start')))) go(titleScene(), 'title');
    },
    draw(g) {
      rect(g, 0, 0, W, H, P.ink);
      const a = Math.max(0, Math.min(1, t * 2) * Math.min(1, (3 - t) * 2));
      g.globalAlpha = a;
      text(g, 'VIBE CODED SLOPWARE', W / 2, 92, P.cream, { align: 'center' });
      text(g, 'PRESENTS', W / 2, 106, P.s2, { align: 'center' });
      text(g, "A FAN TRIBUTE TO GREEN DAY'S", W / 2, 140, P.s2, { align: 'center' });
      text(g, 'AMERICAN IDIOT', W / 2, 152, P.red, { align: 'center' });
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
    l.push(['NEW GAME', () => newGame()]);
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
      if (!pressed) { if (t > 0.3 && (I.hit('a') || I.hit('start'))) { pressed = true; A.init(); A.sfx('confirm'); setTimeout(startMusic, 60); } return; }
      if (!A.songInfo() && A.ready()) startMusic();
      const l = items();
      sel = Math.min(sel, l.length - 1);
      if (I.rep('up')) { sel = (sel + l.length - 1) % l.length; A.sfx('cursor'); }
      if (I.rep('down')) { sel = (sel + 1) % l.length; A.sfx('cursor'); }
      if (I.hit('a') || I.hit('start')) { A.sfx('confirm'); l[sel][1](); }
    },
    draw(g) {
      backdrop(g, t);
      const drop = Math.min(1, t * 1.6), e = 1 - (1 - drop) ** 3;
      const l1 = logo('AMERICAN', 4), l2 = logo('IDIOT', 6);
      g.drawImage(l1, Math.round(W / 2 - l1.width / 2), Math.round(-60 + 76 * e));
      g.drawImage(l2, Math.round(W / 2 - l2.width / 2 - 8), Math.round(-40 + 92 * e));
      if (t > 0.9) {
        // The heart grenade: Whatsername's, on the title like a full stop.
        const gy = 70 + Math.round(Math.sin(t * 2) * 2);
        g.drawImage(GRENADE, 0, 0, GRENADE.width, GRENADE.height, W / 2 + l2.width / 2 - 6, gy, GRENADE.width * 2, GRENADE.height * 2);
        text(g, 'A 16-BIT PUNK ROCK OPERA RPG', W / 2, 104, P.amber, { align: 'center', shadow: P.ink });
      }
      if (!pressed) { if ((t * 2 | 0) % 2) text(g, 'PRESS START', W / 2, 168, P.white, { align: 'center', shadow: P.ink }); }
      else {
        const l = items();
        win(g, 82, 122, 92, l.length * 12 + 10);
        l.forEach(([s], i) => text(g, s, 100, 128 + i * 12, sel === i ? P.white : P.s3));
        hand(g, 98, 128 + sel * 12, t);
      }
      text(g, 'FAN TRIBUTE · NOT AFFILIATED · ORIGINAL CHIPTUNES', W / 2, 214, P.s2, { align: 'center' });
    },
  };
}
function newGame() {
  save.progress = 0; save.party = null; save.items = null; save.flags = {}; persist();
  PARTY.state();
  runSeq(0);
}

// ----------------------------------------------------------------- the field menu
const SECTIONS = ['PARTY', 'ITEMS', 'TRACKS', 'SAVE', 'TITLE'];
export function fieldMenu(api, ch) {
  let sel = 0, page = null, sub = 0, t = 0, note = '';
  return {
    update(dt) {
      t += dt;
      if (page) {
        if (page === 'ITEMS') { const n = PARTY.bag().length; if (n) { if (I.rep('up')) { sub = (sub + n - 1) % n; A.sfx('cursor'); } if (I.rep('down')) { sub = (sub + 1) % n; A.sfx('cursor'); } } }
        if (I.hit('b') || I.hit('a') || I.hit('start')) { A.sfx('cancel'); page = null; }
        return;
      }
      if (I.rep('up')) { sel = (sel + SECTIONS.length - 1) % SECTIONS.length; A.sfx('cursor'); note = ''; }
      if (I.rep('down')) { sel = (sel + 1) % SECTIONS.length; A.sfx('cursor'); note = ''; }
      if (I.hit('b') || I.hit('start')) { A.sfx('cancel'); return 'close'; }
      if (I.hit('a')) {
        const s = SECTIONS[sel];
        if (s === 'SAVE') { persist(); A.sfx('save'); note = 'Progress saved.'; }
        else if (s === 'TITLE') { A.sfx('confirm'); A.stopSong(0.4); go(titleScene(), 'title'); return 'close'; }
        else { A.sfx('confirm'); page = s; sub = 0; }
      }
    },
    draw(g) {
      g.globalAlpha = 0.45; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
      win(g, 180, 8, 68, SECTIONS.length * 13 + 10);
      SECTIONS.forEach((s, i) => text(g, s, 196, 14 + i * 13, sel === i ? P.white : P.s3));
      if (!page) hand(g, 194, 14 + sel * 13, t);
      // Objective and stats strip.
      win(g, 8, 8, 168, 34);
      text(g, 'NOW', 16, 14, P.amber); text(g, ch.objective || '...', 40, 14, P.white);
      text(g, (ch.place || '').slice(0, 26), 16, 27, P.s3);
      win(g, 180, 86, 68, 30);
      text(g, 'CLEAR', 188, 92, P.s3); text(g, `${ORDER.filter(id => save.cleared[id]).length}/13`, 242, 92, P.white, { align: 'right' });
      text(g, 'LV', 188, 104, P.s3); text(g, String(PARTY.level()), 240, 104, P.white, { align: 'right' });
      if (note) { win(g, 8, 196, 160, 20); text(g, note, 18, 202, P.lime); }
      if (page === 'PARTY') partyPage(g, t);
      if (page === 'ITEMS') itemsPage(g, sub, t);
      if (page === 'TRACKS') tracksPage(g);
    },
  };
}
function partyPage(g, t) {
  const s = PARTY.state(), mem = s.members;
  win(g, 8, 46, 168, 150);
  const nextExp = PARTY.expFor(s.lv + 1);
  mem.forEach((id, i) => {
    const y = 54 + i * 44, st = PARTY.stats(id), m = PARTY.MEMBERS[id];
    drawPerson(g, person(id), 26, y + 30, 'down', ((t * 4) | 0) % 4, { shadow: false });
    text(g, m.name, 42, y + 2, P.white); text(g, 'LV ' + st.lv, 168, y + 2, P.amber, { align: 'right' });
    text(g, m.cls, 42, y + 12, P.s3);
    text(g, `HP ${st.hp}  PUNK ${st.punk}  HEART ${st.heart}`, 42, y + 22, P.s4);
  });
  text(g, `EXP ${s.exp}   NEXT ${Math.max(0, nextExp - s.exp)}`, 16, 184, P.s3);
  const fl = save.flags || {}, gone = [fl.gone_jimmy ? 'ST. JIMMY' : null, fl.gone_whatsername ? 'WHATSERNAME' : null].filter(Boolean);
  if (mem.length === 1 && gone.length) text(g, 'GONE: ' + gone.join(', '), 16, 170, P.s2);
}
function itemsPage(g, sub, t) {
  const b = PARTY.bag();
  win(g, 8, 46, 168, 150);
  if (!b.length) { text(g, 'Nothing but lint.', 18, 56, P.s3); return; }
  b.slice(0, 9).forEach(([id, n], i) => {
    const it = PARTY.ITEMS[id]; if (!it) return;
    const y = 54 + i * 12;
    const ic = it.icon === 'grenade' ? GRENADE : ICONS[it.icon];
    if (ic) g.drawImage(ic, 24 - Math.round(ic.width / 2), y - 1 + Math.round((8 - ic.height) / 2));
    text(g, it.name, 34, y, sub === i ? P.white : P.s4);
    if (it.use !== 'key') text(g, 'x' + n, 166, y, P.s3, { align: 'right' });
  });
  hand(g, 32, 54 + sub * 12, t);
  const it = PARTY.ITEMS[(b[sub] || [])[0]];
  if (it) wrap(it.desc, 150).slice(0, 2).forEach((l, i) => text(g, l, 16, 168 + i * 10, P.cream));
}
function tracksPage(g) {
  win(g, 8, 46, 168, 170);
  ORDER.forEach((id, i) => {
    const m = STAGES[id], y = 52 + i * 12, ok = save.cleared[id];
    text(g, String(m.track).padStart(2, '0'), 16, y, ok ? P.amber : P.s1);
    let nm = ok ? m.name.toUpperCase() : '? ? ?'; while (measure(nm) > 116) nm = nm.slice(0, -2) + '…';
    text(g, nm, 32, y, ok ? P.cream : P.s1);
    const rk = save.rank[id]; if (rk) text(g, rk, 168, y, RANK_COL[rk], { align: 'right' });
  });
}

// ----------------------------------------------------------------- track list
export function trackScene() {
  let t = 0, sel = 0;
  const open = id => save.cleared[id] || save.finished || SEQ.findIndex(s => s.stage === id) <= (save.progress || 0);
  return {
    update(dt) {
      t += dt;
      if (I.rep('up')) { sel = (sel + ORDER.length - 1) % ORDER.length; A.sfx('cursor'); }
      if (I.rep('down')) { sel = (sel + 1) % ORDER.length; A.sfx('cursor'); }
      if (I.hit('b')) { A.sfx('cancel'); return go(titleScene(), 'title'); }
      if (I.hit('a') || I.hit('start')) {
        const id = ORDER[sel];
        if (!open(id)) { A.sfx('buzz'); return; }
        A.sfx('encounter');
        go(stageScene(STAGES[id], { onWin: () => go(trackScene(), 'tracks'), onQuit: () => go(trackScene(), 'tracks') }), 'stage:' + id, 'swirl');
      }
    },
    draw(g) {
      backdrop(g, t, true);
      text(g, 'TRACK LIST', W / 2, 8, P.red, { align: 'center', scale: 2, shadow: P.ink });
      win(g, 10, 28, 236, 176);
      ORDER.forEach((id, i) => {
        const m = STAGES[id], y = 36 + i * 13, on = i === sel, ok = open(id);
        text(g, String(m.track).padStart(2, '0'), 30, y, ok ? P.amber : P.s1);
        let s = ok ? m.name.toUpperCase() : '? ? ? ? ?'; while (measure(s) > 150) s = s.slice(0, -2) + '…';
        text(g, s, 46, y, ok ? (on ? P.white : P.cream) : P.s1);
        const rk = save.rank[id];
        if (rk) text(g, rk, 236, y, RANK_COL[rk], { align: 'right' });
        if (save.best[id]) text(g, String(save.best[id]), 222, y, P.s3, { align: 'right' });
      });
      hand(g, 28, 36 + sel * 13, t);
      text(g, 'Ⓐ PLAY   Ⓑ BACK', W / 2, 210, P.s3, { align: 'center' });
    },
  };
}

// ----------------------------------------------------------------- sound test
export function jukeScene() {
  let t = 0, sel = 0, playing = null;
  const list = [...JUKEBOX.slice(0, 1), ...ORDER.flatMap(id => [id, ...Object.keys(SONGS).filter(k => k.startsWith(id + '-'))]), ...JUKEBOX.slice(1)];
  return {
    update(dt) {
      t += dt;
      if (I.rep('up')) { sel = (sel + list.length - 1) % list.length; A.sfx('cursor'); }
      if (I.rep('down')) { sel = (sel + 1) % list.length; A.sfx('cursor'); }
      if (I.hit('a')) { playing = list[sel]; A.playSong(getSong(playing)); }
      if (I.hit('b')) { if (playing) { playing = null; A.stopSong(0.4); } else { A.sfx('cancel'); go(titleScene(), 'title'); } }
      if (I.hit('start')) { A.sfx('cancel'); go(titleScene(), 'title'); }
    },
    draw(g) {
      backdrop(g, t, true);
      text(g, 'SOUND TEST', W / 2, 8, P.red, { align: 'center', scale: 2, shadow: P.ink });
      win(g, 10, 28, 236, 128);
      const top = Math.max(0, Math.min(list.length - 10, sel - 5));
      for (let k = 0; k < 10; k++) {
        const id = list[top + k]; if (!id) break;
        const y = 36 + k * 12, on = top + k === sel;
        let s = (SONGS[id].title || id).toUpperCase(); while (measure(s) > 190) s = s.slice(0, -2) + '…';
        text(g, (playing === id ? '♪ ' : '  ') + s, 30, y, on ? P.white : P.s3);
      }
      hand(g, 28, 36 + (sel - top) * 12, t);
      win(g, 10, 160, 236, 40);
      const info = A.songInfo();
      if (info) {
        const b = A.beat();
        text(g, `${info.bpm} BPM   BAR ${Math.floor(b / 4) + 1}`, 20, 166, P.s3);
        for (let i = 0; i < 26; i++) { const h = Math.abs(Math.sin(b * Math.PI * 0.5 + i * 0.7) * Math.sin(b * 0.31 + i)) * 16 * (1 - (b % 1) * 0.5); rect(g, 22 + i * 8, 194 - h, 6, h, i % 3 ? P.red : P.amber); }
      } else text(g, 'Ⓐ PLAY   Ⓑ STOP / BACK', 20, 172, P.s3);
    },
  };
}

// ----------------------------------------------------------------- ending
// The name-entry screen every JRPG opens with, at the end, for the one name you never got.
export function endingScene(onDone) {
  let t = 0, phase = 'dark', name = [], sel = 0, tries = 0, fadeAt = [], pt = 0;
  const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['DEL', 'END']);
  const JES = person('jesus');
  const lines = { dark: ['You never found her again.', 'Some people are a whole chapter. Some are a whole book.'] };
  return {
    enter() { A.stopSong(1); },
    update(dt) {
      t += dt; pt += dt;
      const bot = window.__air && window.__air.bot;
      if (phase === 'dark') { if (pt > 5 || (pt > 1 && I.hit('a'))) { phase = 'name'; pt = 0; A.playSong(getSong('night')); } return; }
      if (phase === 'name') {
        // Letters you type fade after a few seconds, like the name itself.
        for (let i = name.length - 1; i >= 0; i--) if (t - fadeAt[i] > 2.6) { name.splice(i, 1); fadeAt.splice(i, 1); }
        if (I.rep('left')) { sel = (sel + KEYS.length - 1) % KEYS.length; A.sfx('cursor'); }
        if (I.rep('right')) { sel = (sel + 1) % KEYS.length; A.sfx('cursor'); }
        if (I.rep('up')) { sel = (sel + KEYS.length - 7) % KEYS.length; A.sfx('cursor'); }
        if (I.rep('down')) { sel = (sel + 7) % KEYS.length; A.sfx('cursor'); }
        if (I.hit('a')) {
          const k = KEYS[sel];
          if (k === 'DEL') { name.pop(); fadeAt.pop(); A.sfx('cancel'); }
          else if (k === 'END') { tries++; A.sfx('buzz'); name = []; fadeAt = []; }
          else if (name.length < 8) { name.push(k); fadeAt.push(t); A.sfx('cursor'); }
        }
        if (tries >= 2 || pt > 26 || (bot && pt > 3)) { phase = 'okay'; pt = 0; }
        return;
      }
      if (phase === 'okay') { if (pt > 6 || (pt > 1.5 && I.hit('a'))) { phase = 'end'; pt = 0; A.playSong(getSong('ending')); } return; }
      if (phase === 'end') { if (pt > 7 || (pt > 2 && I.hit('a'))) onDone(); }
    },
    draw(g) {
      rect(g, 0, 0, W, H, P.ink);
      if (phase === 'dark') {
        lines.dark.forEach((l, i) => { const a = Math.max(0, Math.min(1, (pt - i * 1.5) * 1.5)); g.globalAlpha = a; text(g, l, W / 2, 96 + i * 16, P.cream, { align: 'center' }); });
        g.globalAlpha = 1;
      }
      if (phase === 'name') {
        win(g, 28, 18, 200, 30); text(g, 'WHAT WAS HER NAME?', W / 2, 29, P.white, { align: 'center' });
        win(g, 52, 56, 152, 26);
        for (let i = 0; i < 8; i++) {
          rect(g, 66 + i * 16, 75, 10, 1, P.s3);
          if (name[i]) { const a = Math.max(0, 1 - (t - fadeAt[i]) / 2.6); g.globalAlpha = a; text(g, name[i], 71 + i * 16, 64, P.white, { align: 'center' }); g.globalAlpha = 1; }
        }
        win(g, 28, 92, 200, 96);
        KEYS.forEach((k, i) => { const x = 46 + (i % 7) * 26, y = 102 + Math.floor(i / 7) * 20; text(g, k, x, y, sel === i ? P.white : P.s3); });
        hand(g, 44 + (sel % 7) * 26, 102 + Math.floor(sel / 7) * 20, t);
        if (tries) text(g, 'That doesn\'t sound right.', W / 2, 198, P.s3, { align: 'center' });
      }
      if (phase === 'okay') {
        ['...It\'s okay.', 'You don\'t remember her name.', 'You remember everything else.'].forEach((l, i) => { const a = Math.max(0, Math.min(1, (pt - i * 1.6) * 1.5)); g.globalAlpha = a; text(g, l, W / 2, 86 + i * 16, i === 2 ? P.amber : P.cream, { align: 'center' }); });
        g.globalAlpha = 1;
      }
      if (phase === 'end') {
        backdrop(g, t, false);
        g.globalAlpha = 0.15; rect(g, 0, 0, W, H, '#ffc8a0'); g.globalAlpha = 1;
        const x = Math.min(W / 2, 20 + pt * 30);
        drawPerson(g, JES, x, 200, 'right', ((t * 6) | 0) % 4);
        const a = Math.min(1, Math.max(0, pt - 1.5));
        g.globalAlpha = a;
        const l = logo('THE END', 3);
        g.drawImage(l, Math.round(W / 2 - l.width / 2), 70);
        text(g, 'Jesus of Suburbia, home.', W / 2, 108, P.white, { align: 'center', outline: P.ink });
        g.globalAlpha = 1;
      }
    },
  };
}

// ----------------------------------------------------------------- credits
export function creditsScene(onDone) {
  let t = 0;
  const lines = [
    ['AMERICAN IDIOT RPG', P.red, 2], ['', null], ['A 16-BIT PUNK ROCK OPERA RPG', P.cream], ['', null],
    ['A FAN TRIBUTE TO THE ALBUM', P.s3], ['AMERICAN IDIOT (2004)', P.white], ['BY GREEN DAY', P.white], ['', null],
    ['BILLIE JOE ARMSTRONG', P.cream], ['MIKE DIRNT', P.cream], ['TRE COOL', P.cream], ['', null],
    ['NOT AFFILIATED WITH OR ENDORSED', P.s2], ['BY THE BAND OR THEIR LABELS.', P.s2], ['', null],
    ['ALL MUSIC IN THIS GAME IS ORIGINAL', P.s3], ['CHIPTUNE WRITTEN FOR IT, ONE PIECE', P.s3], ['PER TRACK, AFTER THE FEEL OF EACH', P.s3], ['SONG. NO SAMPLES, NO LYRICS.', P.s3], ['', null],
    ['STARRING', P.amber], ['JESUS OF SUBURBIA', P.white], ['ST. JIMMY', P.white], ['WHATSERNAME', P.white], ['MOM', P.white], ['THE TELEVISION', P.white], ['', null],
    ['STORY, CODE, PIXELS AND SOUND CHIP', P.s3], ['VIBE CODED SLOPWARE', P.white], ['', null], ['', null],
    ['GO LISTEN TO THE RECORD.', P.amber], ['LOUD.', P.red],
  ];
  const total = lines.length * 14 + H;
  return {
    enter() { const s = A.songInfo(); if (!s || s.id !== 'ending') A.playSong(getSong('ending')); },
    update(dt) {
      t += dt * (I.down('a') ? 4 : 1) * (window.__air && window.__air.bot ? 8 : 1);
      if (I.hit('start') || I.hit('b') || t * 16 > total) { A.stopSong(0.6); onDone(); }
    },
    draw(g) {
      backdrop(g, t * 0.3, true);
      const y0 = H - t * 16;
      lines.forEach(([s, c, k], i) => { if (s) text(g, s, W / 2, y0 + i * 14, c, { align: 'center', scale: k || 1, shadow: P.ink }); });
    },
  };
}
