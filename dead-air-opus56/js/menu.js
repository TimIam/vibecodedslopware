// Boot, title, the tape archive (endings), the sound test, and the in-game menu and shop.
import { W, H, P, rect, ellipse, sky, stars, skyline, drawStrip, win, hand, bake, canvas, line, mix } from './gfx.js';
import { text, measure, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { G, go, save, persist } from './main.js';
import { getSong, SONGS } from './songs.js';
import { person, drawPerson } from './sprites.js';
import { worldScene } from './world.js';
import { endingScene, ENDINGS, ORDER } from './endings.js';
import * as PT from './party.js';

const BARS = ['#d8d8d8', '#d8d020', '#20c8c8', '#20b830', '#c828b8', '#d03028', '#2838c0'];
// The logo: letters cut out of a test card, slipping sideways like a bad tape.
function logo(g, s, x, y, k, t) {
  const w = measure(s), c = bake('l:' + s, w, 7, q => text(q, s, 0, 0, '#fff')), d = bake('lb:' + s + k, w * k, 7 * k, q => { q.imageSmoothingEnabled = false; q.drawImage(c, 0, 0, w * k, 7 * k); q.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 7; i++) rect(q, i * w * k / 7, 0, w * k / 7 + 1, 7 * k, BARS[i]); }), sh = bake('ls:' + s + k, w * k, 7 * k, q => { q.imageSmoothingEnabled = false; q.drawImage(c, 0, 0, w * k, 7 * k); q.globalCompositeOperation = 'source-in'; rect(q, 0, 0, w * k, 7 * k, P.ink); });
  const x0 = Math.round(x - w * k / 2); g.drawImage(sh, x0 + 3, y + 3);
  for (let j = 0; j < 7 * k; j++) { const tear = Math.abs(((t * 34) % 160) - j - 20) < 4 ? Math.round(Math.sin(t * 40 + j) * 9) : 0; g.drawImage(d, 0, j, w * k, 1, x0 + tear, y + j, w * k, 1); }
}
function backdrop(g, t, dim) {
  sky(g, 0, 150, [P.ink, '#101c34', '#1c3a4c', '#2c6a68']); stars(g, t, { n: 60, seed: 9, y1: 110 });
  drawStrip(g, skyline(33, 30, '#0c1c24', '#ffd88a'), 0, 126); rect(g, 0, 156, W, 68, '#0a1218');
  // The mast, blinking.
  for (let i = 0; i < 22; i++) { const a = (22 - i) / 2; line(g, 206 - a, 156 - i * 4, 206 + a, 152 - i * 4, '#33505a'); line(g, 206 + a, 156 - i * 4, 206 - a, 152 - i * 4, '#33505a'); }
  if ((t | 0) % 2) { ellipse(g, 206, 66, 2, 2, P.red); g.globalAlpha = 0.2; ellipse(g, 206, 66, 9, 9, P.red); g.globalAlpha = 1; }
  if (dim) { g.globalAlpha = 0.65; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1; }
}
const begin = () => { PT.newSlot(); go(worldScene(), 'field:station'); };
const resume = () => go(worldScene(), 'field:' + save.slot.map);

export function bootScene() {
  let t = 0; const q = new URLSearchParams(location.search);
  return { update(dt) { t += dt; const e = q.get('ending'); if (e && ENDINGS[e]) { q.delete('ending'); return go(endingScene(e, true), 'ending:' + e); } if (t > 2.6 || (t > 0.3 && (I.hit('a') || I.hit('start')))) go(titleScene(), 'title'); },
    draw(g) { rect(g, 0, 0, W, H, P.ink); g.globalAlpha = Math.max(0, Math.min(1, t * 2, (2.6 - t) * 2)); text(g, 'VIBE CODED SLOPWARE', W / 2, 98, P.cream, { align: 'center' }); text(g, 'WILL RETURN AFTER THIS', W / 2, 112, P.s2, { align: 'center' }); g.globalAlpha = 1; } };
}
export function titleScene(all = false) {
  let t = 0, sel = 0, awake = false, sure = false;
  const items = () => [...(save.slot ? [['CONTINUE', resume]] : []), [sure ? 'ERASE & START?' : 'NEW GAME', () => { if (save.slot && !sure) { sure = true; return; } begin(); }], ['TAPE ARCHIVE', () => go(archive(), 'archive')], ['SOUND TEST', () => go(sound(), 'sound')]];
  const music = () => { const s = A.songInfo(); if (!s || s.id !== 'title') A.playSong(getSong('title')); };
  return {
    enter() { if (A.ready()) { awake = true; music(); } },
    update(dt) {
      t += dt;
      if (!awake) { if (t > 0.3 && (I.hit('a') || I.hit('start'))) { awake = true; A.init(); A.sfx('confirm'); setTimeout(music, 60); } return; }
      const l = items(); if (I.rep('up')) { sel = (sel + l.length - 1) % l.length; sure = false; A.sfx('cursor'); } if (I.rep('down')) { sel = (sel + 1) % l.length; sure = false; A.sfx('cursor'); }
      if (I.hit('a') || I.hit('start')) { A.sfx('confirm'); l[sel][1](); }
    },
    draw(g) {
      backdrop(g, t); logo(g, 'DEAD AIR', 112, 28, 4, t); text(g, 'A PUBLIC ACCESS RPG', 112, 66, P.amber, { align: 'center', shadow: P.ink });
      ['gil', 'dot', 'ruth'].forEach((m, i) => { const s = person(m).frame('down', 0); g.drawImage(s, 18 + i * 36, 150, 32, 52); });
      if (!awake) { if ((t * 2 | 0) % 2) text(g, 'PRESS Ⓐ (Z) TO TUNE IN', W / 2, 112, P.white, { align: 'center', shadow: P.ink }); }
      else { const l = items(); win(g, 136, 158, 112, l.length * 12 + 11); l.forEach(([s], i) => text(g, s, 156, 164 + i * 12, sel === i ? P.white : P.s3)); hand(g, 154, 164 + sel * 12, t); }
      if (all) text(g, 'ALL FIVE FINAL EPISODES FOUND. PICK ONE.', W / 2, 212, P.lime, { align: 'center' }); else text(g, `ENDINGS ${ORDER.filter(k => save.endings[k]).length}/5`, 12, 212, P.s3);
    },
  };
}
function archive() {
  let t = 0, sel = 0;
  return { update(dt) { t += dt; if (I.rep('up')) { sel = (sel + 4) % 5; A.sfx('cursor'); } if (I.rep('down')) { sel = (sel + 1) % 5; A.sfx('cursor'); } if (I.hit('b')) { A.sfx('cancel'); go(titleScene(), 'title'); } if (I.hit('a')) { const k = ORDER[sel]; if (save.endings[k]) go(endingScene(k, true), 'ending:' + k); else A.sfx('buzz'); } },
    draw(g) { backdrop(g, t, true); text(g, 'TAPE ARCHIVE', W / 2, 12, P.amber, { align: 'center', scale: 2, shadow: P.ink }); ORDER.forEach((k, i) => { const e = ENDINGS[k], y = 38 + i * 28, ok = save.endings[k]; rect(g, 30, y, 208, 23, P.ink); rect(g, 31, y + 1, 206, 21, sel === i ? '#3a3a4a' : '#22222c'); rect(g, 40, y + 4, 188, 15, ok ? P.cream : P.s1); text(g, ok ? e.title : '? ? ?', 46, y + 8, ok ? P.brown1 : P.s2); text(g, 'FINAL EPISODE', 222, y + 8, ok ? P.red : P.s2, { align: 'right' }); }); hand(g, 27, 45 + sel * 28, t); const e = ENDINGS[ORDER[sel]]; wrap(save.endings[ORDER[sel]] ? 'Ⓐ watch it again' : 'Hint: ' + e.hint, 236).forEach((l, i) => text(g, l, W / 2, 184 + i * 11, P.cream, { align: 'center' })); text(g, 'Ⓑ BACK', W / 2, 212, P.s3, { align: 'center' }); } };
}
function sound() {
  const l = Object.keys(SONGS); let t = 0, sel = 0;
  return { update(dt) { t += dt; if (I.rep('up')) { sel = (sel + l.length - 1) % l.length; A.sfx('cursor'); } if (I.rep('down')) { sel = (sel + 1) % l.length; A.sfx('cursor'); } if (I.hit('a')) A.playSong(getSong(l[sel])); if (I.hit('b') || I.hit('start')) { A.sfx('cancel'); go(titleScene(), 'title'); } },
    draw(g) { backdrop(g, t, true); text(g, 'SOUND TEST', W / 2, 8, P.amber, { align: 'center', scale: 2, shadow: P.ink }); win(g, 30, 28, 196, l.length * 12 + 12); const s = A.songInfo(); l.forEach((k, i) => text(g, (s && s.id === k ? '♪ ' : '') + SONGS[k].title, 56, 35 + i * 12, sel === i ? P.white : P.s3)); hand(g, 52, 35 + sel * 12, t); text(g, 'Ⓐ PLAY   Ⓑ BACK', W / 2, 212, P.s3, { align: 'center' }); } };
}

// ----------------------------------------------------------------- in-game menu and vending machine
const TALK = {
  dot: () => PT.tapes() === 3 ? 'Channel zero. Three notches past where the dial stops.' : !PT.flag('ruth') ? 'Start with channel 12. Ruth will know what to do. Ruth always knows what to do.' : 'We need the masters from 12, 7 and 33. Then we find out what he is.',
  gil: () => PT.reels() >= 5 ? 'You found all five reels. You LISTENED to them? ...All the way through?' : PT.reels() ? `You found ${PT.reels()} of my rain reels. It is only a hobby. It is only the best part of my week.` : 'If you see any tape reels lying about, they are not mine. If they are good, they are mine.',
  ruth: () => PT.aired() > 1 ? 'You are feeding him, dear. I know what over-feeding looks like.' : 'A thing on a shelf is not wasted. Ask any jar of jam.',
};
export function fieldMenu(w, kind, done) {
  let t = 0, sel = 0, page = kind === 'shop' ? 'SHOP' : null, sub = 0, who = null, note = '';
  const M = ['CREW', 'ITEMS', 'TALK', 'SAVE', 'QUIT'], S = PT.S(), goods = Object.keys(PT.ITEMS).filter(k => PT.ITEMS[k].price);
  const bag = () => Object.keys(PT.ITEMS).filter(k => S.items[k]);
  const nav = (n, v) => { if (!n) return 0; if (I.rep('up')) { v = (v + n - 1) % n; A.sfx('cursor'); note = ''; } if (I.rep('down')) { v = (v + 1) % n; A.sfx('cursor'); note = ''; } return Math.min(v, n - 1); };
  return {
    done, get page() { return page; },
    update(dt) {
      t += dt; if (t < 0.12) return;
      if (page === 'SHOP') { sub = nav(goods.length, sub); if (I.hit('b') || I.hit('start')) { A.sfx('cancel'); persist(); return 'close'; } if (I.hit('a')) { const it = PT.ITEMS[goods[sub]]; if (S.cash >= it.price) { S.cash -= it.price; PT.give(goods[sub]); A.sfx('coin'); note = 'It drops with a thud.'; } else { A.sfx('buzz'); note = 'It keeps your eye contact, and your dollar.'; } } return; }
      if (who !== null) { who = nav(S.members.length, who); if (I.hit('b')) who = null; else if (I.hit('a')) { const id = bag()[sub]; if (PT.useItem(id, S.members[who])) { A.sfx('heal'); if (!S.items[id]) who = null; } else { A.sfx('buzz'); note = 'That would do nothing.'; } } return; }
      if (page) { const n = page === 'ITEMS' ? bag().length : S.members.length; sub = nav(n, sub); if (I.hit('b') || I.hit('start')) { A.sfx('cancel'); page = null; note = ''; } else if (I.hit('a') && page === 'ITEMS' && n) { if (PT.ITEMS[bag()[sub]].key) { A.sfx('buzz'); note = 'Keep hold of that.'; } else who = 0; } return; }
      sel = nav(M.length, sel);
      if (I.hit('b') || I.hit('start')) { A.sfx('cancel'); return 'close'; }
      if (I.hit('a')) { A.sfx('confirm'); if (M[sel] === 'SAVE') { persist(); A.sfx('save'); note = 'Taped over the old one. Saved.'; } else if (M[sel] === 'QUIT') { persist(); A.stopSong(0.4); go(titleScene(), 'title'); return 'close'; } else { page = M[sel]; sub = 0; } }
    },
    draw(g) {
      g.globalAlpha = 0.5; rect(g, 0, 0, W, H, P.ink); g.globalAlpha = 1;
      if (page === 'SHOP') { win(g, 34, 24, 188, 124); text(g, 'VENDING MACHINE', 128, 33, P.amber, { align: 'center' }); goods.forEach((k, i) => { text(g, PT.ITEMS[k].name, 62, 52 + i * 15, sub === i ? P.white : P.s3); text(g, '$' + PT.ITEMS[k].price, 208, 52 + i * 15, P.lime, { align: 'right' }); }); hand(g, 58, 52 + sub * 15, t); text(g, `CASH $${S.cash}    HAVE ${S.items[goods[sub]] || 0}`, 62, 130, P.cream); foot(g, note || PT.ITEMS[goods[sub]].desc); return; }
      win(g, 180, 8, 68, 76); M.forEach((s, i) => text(g, s, 200, 15 + i * 13, sel === i ? P.white : P.s3)); if (!page) hand(g, 197, 15 + sel * 13, t);
      win(g, 180, 86, 68, 58); [['LV', S.lv], ['CASH', '$' + S.cash], ['TAPES', PT.tapes() + '/3'], ['REELS', PT.reels() + '/5']].forEach(([a, b], i) => { text(g, a, 188, 93 + i * 12, P.s3); text(g, String(b), 242, 93 + i * 12, P.white, { align: 'right' }); });
      win(g, 8, 8, 170, 176);
      if (page === 'ITEMS') { const b = bag(); if (!b.length) text(g, 'Lint, and a paper clip.', 20, 18, P.s3); b.forEach((k, i) => { text(g, PT.ITEMS[k].name, 32, 17 + i * 14, sub === i ? P.white : PT.ITEMS[k].key ? P.amber : P.s3); text(g, 'x' + S.items[k], 168, 17 + i * 14, P.s3, { align: 'right' }); }); if (b.length) { hand(g, 29, 17 + sub * 14, t); foot(g, note || PT.ITEMS[b[sub]].desc); } if (who !== null) { win(g, 40, 100, 130, S.members.length * 14 + 12); S.members.forEach((m, i) => { text(g, PT.MEMBERS[m].name, 64, 108 + i * 14, who === i ? P.white : P.s3); text(g, `${S.hp[m]}/${PT.stats(m).hp}`, 162, 108 + i * 14, P.cream, { align: 'right' }); }); hand(g, 61, 108 + who * 14, t); } return; }
      S.members.forEach((m, i) => { const y = 18 + i * 54, s = PT.stats(m), M0 = PT.MEMBERS[m]; drawPerson(g, person(m), 26, y + 30, 'down', page && sub === i ? (t * 5 | 0) % 4 : 0, { shadow: false }); text(g, M0.name, 44, y, page && sub === i ? P.amber : P.white); text(g, M0.cls, 44, y + 11, P.s3); text(g, `HP ${S.hp[m]}/${s.hp}  AIR ${S.air[m]}/${s.air}`, 44, y + 22, P.cream); text(g, `ATK ${s.atk}   NEXT LV ${Math.max(0, PT.expFor(S.lv + 1) - S.exp)}`, 44, y + 33, P.s3); });
      if (page === 'CREW') foot(g, PT.MEMBERS[S.members[sub]].desc); else if (page === 'TALK') foot(g, PT.MEMBERS[S.members[sub]].name + ': ' + TALK[S.members[sub]]()); else if (note) foot(g, note);
    },
  };
  function foot(g, s) { const l = wrap(s, 220); win(g, 8, 218 - l.length * 11 - 8, 240, l.length * 11 + 12); l.forEach((x, i) => text(g, x, 18, 218 - l.length * 11 - 1 + i * 11, P.cream)); }
}
