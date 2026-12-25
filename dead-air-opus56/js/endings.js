// Five endings, filed as five tapes, each labeled FINAL EPISODE. They can't all have happened.
import { W, H, P, rect, px, line, ellipse, poly, sky, stars, skyline, drawStrip, win, mix } from './gfx.js';
import { text, wrap } from './font.js';
import * as A from './audio.js';
import { I } from './input.js';
import { go, save, persist } from './main.js';
import { getSong } from './songs.js';
import { person, drawPerson } from './sprites.js';
import { FOES } from './foes.js';
import { titleScene } from './menu.js';

const BARS = ['#d8d8d8', '#d8d020', '#20c8c8', '#20b830', '#c828b8', '#d03028', '#2838c0'];
const rain = (g, t, n = 90) => { for (let i = 0; i < n; i++) rect(g, (i * 97 + t * 40) % 270 - 7, (i * 61 + t * 220) % 240 - 10, 1, 5, '#8aa8c8'); };
const people = (g, t, list, y, walk) => list.forEach(([id, x, dir]) => drawPerson(g, person(id), x, y, dir || 'down', walk ? (t * 6 | 0) % 4 : 0));

export const ENDINGS = {
  bus: { no: 1, title: 'THE 3:10', song: 'night', hint: 'There is a bus stop in town.',
    lines: ['Dot took the bus.', 'It turned out to be a dream, or a gas leak, or somebody else\'s job.', 'She slept until four in the afternoon. The sun was out. It was enormous.', 'There was never any Sponsor. Channel 64 closed in the spring, for ordinary reasons.', 'Anyone who tells you a different ending was not on the bus.'],
    draw(g, t) { sky(g, 0, 150, [P.navy, '#5a4a8c', '#e88a6a', '#ffd89a']); drawStrip(g, skyline(12, 40, '#2c2244', '#ffd88a'), t * 20, 96); rect(g, 0, 136, W, 88, P.asph1); for (let i = 0; i < 8; i++) rect(g, ((i * 40 - t * 90) % 320 + 320) % 320 - 30, 172, 20, 3, P.gold2); const y = 100 + Math.round(Math.sin(t * 9)); rect(g, 50, y, 156, 54, P.ink); rect(g, 52, y + 2, 152, 50, '#1d8f8a'); rect(g, 52, y + 36, 152, 4, P.cream); for (let i = 0; i < 6; i++) rect(g, 60 + i * 23, y + 8, 18, 18, i === 2 ? '#ffe9b0' : '#24404c'); g.save(); g.beginPath(); g.rect(106, y + 8, 18, 18); g.clip(); drawPerson(g, person('dot'), 115, y + 34, 'right', 0, { shadow: false }); g.restore(); for (const x of [82, 176]) { ellipse(g, x, y + 54, 11, 11, P.ink); ellipse(g, x, y + 54, 5, 5, P.s3); } } },
  word: { no: 2, title: 'AND NOW A WORD', song: 'jingle', hint: 'He has a contract. He has a pen.',
    lines: ['Dot signed.', 'The Sponsor won. Not for now. Completely.', 'Every channel became one channel. Every hour became the last thirty seconds before the hour.', 'Night was discontinued. Silence was recalled. Rain is available in three scents.', 'There are no other endings. The others were advertisements for this one.', 'Thank you for watching! You are still watching! THANK YOU!'],
    draw(g, t) { for (let i = 0; i < 7; i++) rect(g, i * 37, 0, 37, H, (t * 2 | 0) % 8 === i ? P.white : BARS[(i + (t | 0)) % 7]); for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) { const x = 6 + i * 50, y = 6 + j * 74; rect(g, x, y, 42, 58, P.ink); g.save(); g.beginPath(); g.rect(x + 2, y + 2, 38, 54); g.clip(); g.translate(x + 21, y + 60); g.scale(0.55, 0.55); FOES.sponsor.draw(g, 0, 0, t + i + j, null); g.restore(); } } },
  rerun: { no: 3, title: 'RERUN', song: 'zero', hint: 'Give the audience everything. Then win.',
    lines: ['They beat him. The ratings were extraordinary.', 'Somebody had to answer the phones. Somebody had to keep the numbers up.', 'Dot only meant to sit in the chair for a minute.', 'It is 3:07. On a little station in another town, every monitor goes to colour bars.', 'Then the colour bars smile. She has a lovely smile.', '"HI THERE," says Dot. "Love the carpet."'],
    draw(g, t) { rect(g, 0, 0, W, H, '#0c1418'); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const x = 6 + i * 42, y = 6 + j * 36; rect(g, x, y, 36, 30, P.ink); for (let k = 0; k < 7; k++) rect(g, x + 2 + k * 4.6, y + 2, 5, 26, mix(BARS[k], P.ink, 0.45)); ellipse(g, x + 18, y + 15, 9, 9, P.cream); rect(g, x + 14, y + 10, 2, 4, P.ink); rect(g, x + 21, y + 10, 2, 4, P.ink); for (let q = -5; q <= 5; q++) px(g, x + 18 + q, y + 20 - Math.round(q * q / 9), P.ink); rect(g, x + 9, y + 4, 18, 3, '#1d8f8a'); } g.drawImage(person('dot').frame('up'), 112, 92, 32, 52); } },
  signoff: { no: 4, title: 'SIGN-OFF', song: 'ending', hint: 'Keep something for yourself, and refuse him.',
    lines: ['Dot played the anthem. Then she reached up and turned off the transmitter.', 'For the first time in forty years there was nothing on.', 'All over Lower Mulch people looked up, and heard the refrigerator, and each other.', 'The clock said 3:08.', 'Gil, Ruth and Dot had pancakes. All three of them were there. All three remember it clearly.', 'Channel 64 came back on Thursday. It was a show about soup. It was a bit slow.'],
    draw(g, t) { const k = Math.min(1, t / 14); sky(g, 0, 160, k < 0.4 ? [P.ink, P.navy, '#3a3a6a'] : ['#2c3c86', '#8a6aa0', '#f0a878', '#ffe0a0']); if (k < 0.4) stars(g, t, { n: 60, y1: 120 }); else ellipse(g, 190, 150 - (k - 0.4) * 60, 14, 14, '#fff0c0'); rect(g, 0, 150, W, 74, '#22402a'); rect(g, 34, 104, 88, 48, P.ink); rect(g, 36, 106, 84, 46, '#d8d0c0'); rect(g, 36, 106, 84, 8, '#5a4a8c'); text(g, 'CHANNEL 64', 78, 118, P.brown1, { align: 'center' }); for (let i = 0; i < 14; i++) { line(g, 78 - (14 - i) / 2, 104 - i * 4, 78 + (14 - i) / 2, 100 - i * 4, P.s2); } people(g, t, [['gil', 150, 'left'], ['dot', 170, 'up'], ['ruth', 190, 'left']], 161); } },
  lowpressure: { no: 5, title: 'LOW PRESSURE', song: 'rain', hint: 'Somebody keeps losing five reels of rain. And then: let go.',
    lines: ['Gil went through the door. He left the ladder.', 'He rented a room over a laundromat, with one good window, and set up a microphone.', 'He used his whole name. There were no jokes on it. He kept waiting to feel bad about that.', 'The record is called LOW PRESSURE SYSTEM. Nine songs. You can hear the window on all of them.', 'At the station they will tell you he never left, that he is up the ladder right now.', 'Nell plays it at three in the morning. Biscuit prefers it to the weather.'],
    draw(g, t) { rect(g, 0, 0, W, H, '#1c2432'); rect(g, 58, 14, 140, 92, '#3a2e2a'); sky(g, 18, 84, ['#26364e', '#44607c', '#7a94a4']); rect(g, 0, 0, 62, 112, '#1c2432'); rect(g, 194, 0, 62, 112, '#1c2432'); g.save(); g.beginPath(); g.rect(62, 18, 132, 84); g.clip(); drawStrip(g, skyline(44, 40, '#22304a', '#ffd88a'), 60, 64); rain(g, t); g.restore(); rect(g, 126, 18, 4, 84, '#3a2e2a'); rect(g, 56, 102, 144, 5, '#5a463a'); rect(g, 0, 140, W, 84, '#3a2a2a'); rect(g, 74, 122, 60, 6, '#7a5a3a'); for (const x of [78, 128]) rect(g, x, 128, 3, 26, '#4e3824'); for (let i = 0; i < 16; i++) rect(g, 78 + i * 3, 118, 2, 4, i % 5 === 2 ? P.ink : P.cream); rect(g, 150, 96, 2, 58, P.s2); rect(g, 142, 154, 18, 2, P.s2); ellipse(g, 150, 94, 4, 5, P.s3); drawPerson(g, person('gil'), 104, 158, 'up'); ellipse(g, 214, 128, 5, 5, P.sodium); g.globalAlpha = 0.12; ellipse(g, 214, 128, 36, 30, P.sodium); g.globalAlpha = 1; } },
};
export const ORDER = Object.keys(ENDINGS);

export function endingScene(id, replay = false) {
  const e = ENDINGS[id]; let t = 0, i = 0, lt = 0, done = false;
  return {
    enter() { A.playSong(getSong(e.song)); if (!replay) { save.endings[id] = true; save.slot = null; persist(); } },
    update(dt) {
      t += dt; lt += dt; const full = lt * 42 >= (e.lines[i] || '').length;
      if (t > 1 && I.hit('a')) { if (done) { A.stopSong(0.6); go(titleScene(!replay && ORDER.every(k => save.endings[k])), 'title'); } else if (!full) lt = 99; else { i++; lt = 0; A.sfx('cursor'); if (i >= e.lines.length) done = true; } }
    },
    draw(g) {
      e.draw(g, t);
      if (!done) { win(g, 6, 164, 244, 54); const s = e.lines[i], n = Math.floor(lt * 42); let left = n; wrap(s, 222).forEach((l, k) => { if (left > 0) text(g, l.slice(0, left), 18, 173 + k * 12, P.cream); left -= l.length; }); if (n >= s.length && (t * 3 | 0) % 2) text(g, '▼', 236, 206, P.white); }
      else { win(g, 38, 62, 180, 88); text(g, 'FINAL EPISODE', 128, 72, P.s3, { align: 'center' }); text(g, e.title, 128, 86, P.amber, { align: 'center', scale: e.title.length > 13 ? 1 : 2 }); text(g, `Tape ${e.no} of 5. All five say FINAL.`, 128, 112, P.cream, { align: 'center' }); if ((t * 2 | 0) % 2) text(g, 'Ⓐ EJECT', 128, 130, P.white, { align: 'center' }); }
    },
  };
}
