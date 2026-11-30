// WHATSERNAME / FACE IN THE CROWD: years later, back in Jingletown. Find her in the plaza crowd
// from what you remember. Five rounds, morning to night; every round the memory card fades a
// little more (the picture dithers away, words drop out) and the decoys get closer. In the last
// round she is only a silhouette crossing the square, and then she's gone.
import { W, H, P, RAMP, rect, px, line, ellipse, ring, canvas, flat, mix, win, hand, dith, rng } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, hearts, Pops, Particles } from '../hud.js';
import { person, townie, drawPerson, CAST } from '../sprites.js';

const PX0 = 0, PX1 = 176, PY0 = 13, PY1 = 224;   // the plaza (left); the memory panel is on the right
const BX0 = 12, BX1 = 164, BY0 = 62, BY1 = 214;  // where feet may wander
const ROUNDS = 5;
const TIME = [20, 18, 16, 14, 12];
const CROWD = [26, 29, 32, 35, 30];
const HER = CAST.whatsername;
const CLUES = [
  ['DARK BOB', 'RED STREAK', 'RED PLAID', 'BLACK BOOTS', '♥ GRENADE'],
  ['DARK BOB', 'RED STR?AK', 'RED PL?ID', '♥ GRENADE'],
  ['DA?K B?B', '?ED ...', '...PLAID?'],
  ['DARK...', '...RED?'],
  ['...', 'what was', 'her name?'],
];
const SKY = ['MORNING', 'NOON', 'AFTERNOON', 'DUSK', 'NIGHT'];

// Decoys: her spec with one or two things wrong.
const BROWN = ['#5a3420', '#8a5a34', '#2b1710'], BLONDE = ['#e0a92e', '#ffe9a0', '#9c6a17'];
const NO_STREAK = ['#1a1420', '#3c3c58', '#0a080c'];
const DECOYS = [
  // [spec overrides, how many features it shares]
  () => ({ ...HER, outfit: 'plain', p: ['#3a5aa8', '#24386a'], f: '#e8e4dc' }),          // her hair, jeans
  () => ({ ...HER, h: NO_STREAK }),                                                        // no red streak
  () => ({ ...HER, h: ['#5a3420', '#d02038', '#2b1710'] }),                               // brown bob, streak
  () => ({ ...HER, z: ['#2a3a7a', '#141c44'] }),                                          // navy skirt
  () => ({ ...HER, hair: 'long', h: NO_STREAK }),                                         // long dark hair, red skirt
  () => ({ ...HER, hair: 'mohawk', h: ['#d02038', '#ff6a7a', '#7a0e18'] }),                // red mohawk, red skirt
  () => ({ ...HER, h: BLONDE }),                                                          // blonde bob
  () => ({ ...HER, c: ['#d8d8dc', '#9d9da8'], x: '#9d9da8' }),                            // white top
  () => ({ ...HER, outfit: 'plain', h: NO_STREAK, p: ['#2c2030', '#1a121e'] }),            // dark bob, black jeans
];
const HARD = [0, 1, 3, 7, 8];     // differ by one thing
const EASY = [2, 4, 5, 6];        // differ by more

export default {
  id: 'whatsername', track: 13, name: 'Whatsername', title: 'Face in the Crowd',
  blurb: 'Years later, back in Jingletown. You could swear she is here. Find her in the crowd from what you still remember, before even that fades.',
  how: ['◀▶▲▼ MOVE HAND', 'Ⓐ THAT\'S HER!', 'WRONG FACE -3s', 'FIVE ROUNDS'],
  par: [700, 1500, 2400, 3150], exp: 200, restartSong: true,
  music: {
    title: 'Face in the Crowd', bpm: 108, key: 'A', mode: 'major',
    ins: { lead: 'sqSoft', lead2: 'gtrLead', arp: 'acou', bass: 'bassP', pad: 'strings' },
    oct: { lead: 5, lead2: 4, arp: 4, bass: 2, pad: 3, gtr: 2 },
    vol: { arp: 0.95, lead: 0.8, lead2: 0.6, pad: 0.55, gtr: 0.8 },
    parts: {
      in: { chords: '1 1 4 4', arp: '1.3.8.3.2.3.8.3.' },
      A: {
        chords: '1 5 6m 4 | 1 5 4 4', bars: 8, arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R...R...',
        lead: '3 - - - 2 - 1 - 5, - - - - - - - | 2 - - - 1 - 7, - 5, - - - - - - - | 1 - - - 3 - - - 6 - 5 - 3 - - - | 4 - - - 3 - 2 - 2 - - - - - - -',
      },
      B: {
        chords: '6m 4 1 5 | 6m 4 5 5', bars: 8, pad: true, arp: '1.3.8.3.2.3.8.3.', bass: 'R...R...R...R.5.',
        drums: { B: 'x.........x.....', S: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
        lead: "1 - - - 1 - 2 - 3 - - - 1 - - - | 6 - - - 5 - 4 - 3 - - - - - - - | 5 - - - 3 - 5 - 1' - - - 7 - 6 - | 5 - - - - - - - - - - - . . . .",
      },
      C: {
        chords: '1 5 6m 4 | 1 5 4 5', bars: 8, pad: true, gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............' },
        lead2: "5 - - - 6 - 5 - 3 - - - 1 - 2 - | 3 - - - - - 2 - 2 - - - - - - - | 6 - - - 1' - 7 - 6 - 5 - 3 - - - | 4 - - - - - - - 5 - - - - - - -",
      },
      D: {
        chords: '4 4m 1 1', pad: true, gtr: 'o-------o-------', arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R.......',
        drums: { B: 'x.........x.....', S: '........x.......', r: 'x...x...x...x...' },
        lead: "1' - - - 6 - 4 - 6 - - - - - - - | b6 - - - 4 - 2 - 1 - - - - - - - | 3 - - - - - - - 2 - - - 1 - - - | 1 - - - - - - - - - - - - - - -",
      },
      E: {
        chords: '6m 4 1 5 | 6m 4 5 5', bars: 8, pad: true, gtr: 'X---x.x.X---x.x.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead2: "1' - - - - - 7 - 6 - - - 5 - - - | 4 - - - 5 - 6 - 1' - - - - - - - | 3' - - - 2' - 1' - 5 - - - 6 - 7 - | 1' - - - - - - - 7 - - - - - - -",
        lead: '5 - - - - - - - 5 - - - - - - - | 4 - - - - - - - 4 - - - - - - - | 3 - - - - - - - 3 - - - - - - - | 2 - - - - - - - 2 - - - - - - -',
      },
    },
    order: ['in', 'A', 'B', 'C', 'D', 'E', 'C', 'D'], loop: 3,
  },

  make(ctx) {
    const { I } = ctx;
    const R = ctx.rng;
    const pops = Pops(), parts = Particles();
    const plaza = paintPlaza();
    const portraits = [0, 1, 2, 3, 4].map(r => portrait(r));

    let round = 0, phase = 'intro', pt = 0, timer = TIME[0], t = 0, score = 0;
    let lives = 3, found = 0, firstTries = 0, wrongs = 0, timeLeftSum = 0, missThisRound = 0;
    let cx = 88, cy = 130, cvx = 0, cvy = 0, hover = null;
    let agents = [], her = null, endT = 0, done = false;
    let botWait = 0, botFrame = 0, frame = 0;
    const inst = { result: null };

    function setupRound(r) {
      agents = [];
      const n = CROWD[r];
      const nDecoy = 3 + r;
      const rr = rng(1000 + r * 77 + ((R() * 9999) | 0));
      const spot = () => [BX0 + rr() * (BX1 - BX0), BY0 + rr() * (BY1 - BY0)];
      const add = (s, kind) => { const [x, y] = spot(); const a = { s, x, y, tx: x, ty: y, wait: rr() * 2, dir: ['down', 'left', 'right', 'up'][(rr() * 4) | 0], step: 0, st: 0, kind, sp: 12 + rr() * 10, conf: 0, fade: 1, heart: false }; agents.push(a); return a; };
      // Decoys: early rounds lean easy, late rounds hard.
      for (let i = 0; i < nDecoy; i++) {
        const pool = r === 0 ? EASY : r >= 3 ? HARD : (i % 2 ? HARD : EASY);
        const d = add(person(DECOYS[pool[(rr() * pool.length) | 0]]()), 'decoy');
        d.heart = r >= 2 && rr() < 0.35;
      }
      for (let i = 0; i < n - nDecoy - 1; i++) add(townie(r * 100 + i * 7 + ((rr() * 50) | 0) + 3), 'townie');
      her = add(person('whatsername'), 'her');
      her.heart = true;
      her.sp = 14;
      if (r === ROUNDS - 1) {
        // Last round: she crosses the square once, steady, and doesn't stop.
        const fromLeft = rr() < 0.5;
        her.x = fromLeft ? -6 : PX1 + 6; her.y = BY0 + 40 + rr() * 90;
        her.tx = fromLeft ? PX1 + 30 : -30; her.ty = her.y + (rr() - 0.5) * 30; her.wait = 1.2; her.cross = true; her.sp = 15;
        // Two strangers with her shape, to keep you honest.
        for (const a of agents) if (a.kind === 'decoy' && rr() < 0.5) a.s = person({ ...HER, h: NO_STREAK });
      }
      timer = TIME[r]; missThisRound = 0; hover = null;
    }
    setupRound(0);

    function pick() {
      let best = null;
      for (const a of agents) {
        if (a.fade < 0.5) continue;
        if (cx >= a.x - 7 && cx <= a.x + 7 && cy >= a.y - 24 && cy <= a.y + 1 && (!best || a.y > best.y)) best = a;
      }
      return best;
    }

    function stepAgents(dt) {
      for (const a of agents) {
        if (a.conf > 0) { a.conf -= dt; a.dir = 'down'; continue; }
        if (a.leave) { a.fade = Math.max(0, a.fade - dt * 0.9); a.y -= dt * 10; a.dir = 'up'; a.st += dt; a.step = (a.st * 6 | 0) % 4; continue; }
        if (a.wait > 0) { a.wait -= dt; a.step = 0; continue; }
        const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
        if (d < 2) {
          if (a.cross) { a.fade = 0; continue; }
          a.wait = 0.4 + R() * 2.6;
          a.tx = BX0 + R() * (BX1 - BX0); a.ty = BY0 + R() * (BY1 - BY0);
          // She drifts toward other people, so she ends up half-hidden behind them.
          if (a.kind === 'her' && R() < 0.6) { const o = agents[(R() * agents.length) | 0]; if (o !== a) { a.tx = o.x + (R() - 0.5) * 10; a.ty = o.y - 3 - R() * 4; } }
          a.tx = Math.max(BX0, Math.min(BX1, a.tx)); a.ty = Math.max(BY0, Math.min(BY1, a.ty));
          continue;
        }
        const v = Math.min(d, a.sp * dt);
        a.x += dx / d * v; a.y += dy / d * v;
        a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        a.st += dt; a.step = (a.st * 7 | 0) % 4;
      }
    }

    inst.update = function (dt) {
      t += dt; pt += dt; frame++;
      pops.update(dt); parts.update(dt);
      if (phase !== 'intro') stepAgents(dt);
      // The hand: eases up to speed so small corrections are easy.
      const [ax, ay] = I.axis();
      const acc = 900, max = 120;
      cvx = ax ? Math.max(-max, Math.min(max, cvx + ax * acc * dt)) : 0;
      cvy = ay ? Math.max(-max, Math.min(max, cvy + ay * acc * dt)) : 0;
      if (phase === 'search' || phase === 'intro') { cx = Math.max(PX0 + 4, Math.min(PX1 - 4, cx + cvx * dt)); cy = Math.max(PY0 + 30, Math.min(PY1 - 4, cy + cvy * dt)); }
      if (phase === 'intro') {
        if (pt > 2.2) { phase = 'search'; pt = 0; ctx.sfx('confirm'); }
        return;
      }
      if (phase === 'search') {
        timer -= dt;
        hover = pick();
        if (I.hit('a')) {
          const a = hover;
          if (a && a.kind === 'her') {
            const left = Math.max(0, timer);
            const pts = 200 + Math.round(left * 20) + (missThisRound === 0 ? 100 : 0);
            score += pts; found++; timeLeftSum += left; if (missThisRound === 0) firstTries++;
            pops.add('+' + pts, a.x, a.y - 34, P.amber, 1.2);
            parts.burst(a.x, a.y - 14, 14, [P.red, P.pink, P.white], 50, 0.9, 40);
            ctx.sfx('perfect'); ctx.sfx('heart');
            a.conf = 0.9; a.wait = 99;
            phase = 'found'; pt = 0;
          } else if (a) {
            a.conf = 1.2; wrongs++; missThisRound++;
            timer -= 3;
            pops.add('-3s', a.x, a.y - 32, P.red);
            ctx.sfx('buzz'); ctx.shake(1);
          } else ctx.sfx('cancel', 0.5);
        }
        if (timer <= 0) {
          timer = 0; phase = 'lost'; pt = 0;
          if (round < ROUNDS - 1) { lives--; ctx.sfx('miss'); }
          her.leave = true;
        }
        return;
      }
      if (phase === 'found') {
        if (pt > 0.9 && !her.leave) { her.leave = true; her.conf = 0; ctx.sfx('whoosh', 0.5); }
        if (pt > 2.3) next();
        return;
      }
      if (phase === 'lost') {
        if (pt > 2.0) { if (lives <= 0) finish(false); else next(); }
        return;
      }
      if (phase === 'end') {
        endT += dt;
        for (const a of agents) if (!a.leave) { a.tx = a.x < 88 ? -30 : PX1 + 30; a.ty = a.y; a.wait = 0; a.cross = true; }
        if (endT > 4.2) finish(true);
      }
    };
    function next() {
      round++;
      if (round >= ROUNDS) { phase = 'end'; pt = 0; endT = 0; return; }
      setupRound(round);
      phase = 'intro'; pt = 0;
      ctx.sfx('flip');
    }
    function finish(win) {
      if (done) return; done = true;
      if (win && lives === 3) score += 150;
      inst.result = {
        win, score,
        lines: win
          ? [`FOUND HER  ${found}/${ROUNDS}`, `FIRST LOOK  ${firstTries}`, `TIME TO SPARE  ${Math.round(timeLeftSum)}s`, `WRONG FACES  ${wrongs}`, lives === 3 ? 'NEVER LOST HER  +150' : 'You still can\'t place her name.']
          : ['She slipped away.', `FOUND HER  ${found}/${round + 1}`, `WRONG FACES  ${wrongs}`],
      };
    }

    // ----------------------------------------------------------------- drawing
    inst.draw = function (g) {
      g.drawImage(plaza, 0, PY0);
      const night = round >= 4 || phase === 'end';
      // People and lampposts, back to front.
      const list = agents.filter(a => a.fade > 0).slice().sort((a, b) => a.y - b.y);
      const lamps = [[38, 108], [138, 108], [38, 196], [138, 196]];
      const items = list.map(a => ({ y: a.y, a })).concat(lamps.map(([x, y]) => ({ y, lamp: [x, y] }))).sort((a, b) => a.y - b.y);
      for (const it of items) {
        if (it.lamp) { drawLamp(g, it.lamp[0], it.lamp[1], night); continue; }
        const a = it.a;
        const sil = night;
        const img = a.conf > 0 ? a.s.frame('down', 0) : a.s.frame(a.dir, a.step);
        const x = Math.round(a.x), y = Math.round(a.y);
        g.globalAlpha = 0.3 * a.fade; rect(g, x - 5, y - 1, 10, 2, P.ink); g.globalAlpha = a.fade;
        if (sil) g.drawImage(flat(img, '#0c0a1a'), x - 8, y - 25);
        else g.drawImage(img, x - 8, y - 25);
        if (a.heart && !sil) { const hx = x + (a.dir === 'left' ? -5 : 4), hy = y - 11; px(g, hx, hy, P.red); px(g, hx + 2, hy, P.red); rect(g, hx, hy + 1, 3, 1, P.red); px(g, hx + 1, hy + 2, P.red); px(g, hx + 1, hy - 1, P.gold2); }
        g.globalAlpha = 1;
        if (a.conf > 0 && a.kind !== 'her') text(g, '?', x + 6, y - 32, P.white, { shadow: P.ink });
        if (a.kind === 'her' && phase === 'found' && pt < 1) text(g, '!', x + 6, y - 32, P.amber, { shadow: P.ink });
      }
      // Time of day.
      tint(g);
      // Hover marker and the hand.
      if (phase === 'search' && hover) { const bob = Math.sin(t * 8) > 0 ? 1 : 0; text(g, '▼', Math.round(hover.x), Math.round(hover.y) - 34 + bob, P.amber, { align: 'center', shadow: P.ink }); }
      if (phase === 'search' || phase === 'intro') {
        ring(g, cx, cy, 4, P.ink, 1); ring(g, cx, cy, 3, P.white, 1); px(g, cx, cy, P.white);
        hand(g, cx - 3, cy - 3, t);
      }
      parts.draw(g); pops.draw(g);
      // Panel and HUD.
      drawPanel(g);
      topBar(g, 'WHATSERNAME', score, phase === 'end' ? '' : `ROUND ${Math.min(ROUNDS, round + 1)}/${ROUNDS}`);
      // Round banners.
      if (phase === 'intro') {
        const a = Math.min(1, pt * 4);
        win(g, 22, 80, 132, 44, { alpha: a });
        g.globalAlpha = a;
        text(g, `ROUND ${round + 1}  ·  ${SKY[round]}`, 88, 89, P.amber, { align: 'center' });
        text(g, round === ROUNDS - 1 ? 'Was that her?' : 'Where are you?', 88, 103, P.white, { align: 'center' });
        g.globalAlpha = 1;
      }
      if (phase === 'found' && pt > 1.0) { win(g, 34, 92, 108, 22); text(g, round === ROUNDS - 1 ? 'Gone again.' : 'There you are.', 88, 99, P.cream, { align: 'center' }); }
      if (phase === 'lost') { win(g, 34, 92, 108, 22, { ramp: RAMP.red }); text(g, '...gone.', 88, 99, P.white, { align: 'center' }); }
      if (phase === 'end') {
        const a = Math.min(1, endT / 1.2);
        win(g, 14, 84, 148, 48, { alpha: a }); g.globalAlpha = a;
        text(g, 'She was here.', 88, 93, P.cream, { align: 'center' });
        text(g, 'You were sure of it.', 88, 105, P.cream, { align: 'center' });
        if (endT > 2) text(g, 'What was her name?', 88, 117, P.amber, { align: 'center' });
        g.globalAlpha = 1;
      }
    };

    function tint(g) {
      const r = phase === 'end' ? 4 : round;
      const T = [[null, 0], ['#fff6e0', 0.06], ['#ffb050', 0.12], ['#c04a2a', 0.2], ['#06081c', 0.5]][r];
      if (T[0]) { g.globalAlpha = T[1]; rect(g, PX0, PY0, PX1 - PX0, PY1 - PY0, T[0]); g.globalAlpha = 1; }
      if (r === 3) { g.globalAlpha = 0.15; rect(g, PX0, PY0, PX1 - PX0, PY1 - PY0, '#2a1a5a'); g.globalAlpha = 1; }
      if (r === 4) {
        // Pools of lamplight on the paving.
        g.globalAlpha = 0.18;
        for (const [x, y] of [[38, 108], [138, 108], [38, 196], [138, 196]]) { ellipse(g, x, y + 2, 30, 14, '#ffc870'); ellipse(g, x, y + 2, 18, 8, '#ffe0a0'); }
        g.globalAlpha = 1;
      }
    }

    function drawLamp(g, x, y, lit) {
      rect(g, x - 1, y - 30, 2, 30, '#2a2a34'); rect(g, x - 3, y - 2, 6, 2, '#2a2a34');
      rect(g, x - 3, y - 34, 6, 4, lit ? '#ffe0a0' : '#c8c8d0'); rect(g, x - 4, y - 35, 8, 1, '#2a2a34');
      if (lit) { g.globalAlpha = 0.25; ellipse(g, x, y - 32, 8, 6, '#ffd080'); g.globalAlpha = 1; }
    }

    function drawPanel(g) {
      win(g, 178, 14, 76, 208);
      text(g, 'MEMORY', 216, 21, P.amber, { align: 'center' });
      const r = phase === 'end' ? 4 : round;
      // Portrait: the last memory crossfades into the next one during the intro.
      const cur = portraits[r];
      g.drawImage(cur, 200, 32);
      if (phase === 'intro' && r > 0 && pt < 1.2) { g.globalAlpha = 1 - pt / 1.2; g.drawImage(portraits[r - 1], 200, 32); g.globalAlpha = 1; }
      const lines = CLUES[r];
      lines.forEach((l, i) => text(g, l, 216, 96 + i * 11, r >= 3 ? P.s3 : P.cream, { align: 'center' }));
      // Timer and chances.
      text(g, 'TIME', 186, 160, P.s3);
      const over = phase === 'end';
      const tf = over ? 0 : Math.max(0, timer / TIME[Math.min(ROUNDS - 1, round)]);
      rect(g, 185, 170, 62, 6, P.ink); rect(g, 186, 171, Math.round(60 * tf), 4, tf < 0.3 ? P.red : tf < 0.6 ? P.amber : P.lime);
      text(g, over ? '--' : String(Math.ceil(Math.max(0, timer))), 246, 160, P.white, { align: 'right' });
      text(g, 'HEART', 186, 184, P.s3);
      hearts(g, lives, 3, 188, 196);
    }

    // Bot: waits a beat, then glides the hand onto her and points.
    inst.auto = function () {
      if (phase !== 'search') { botWait = 0.9 + R() * 0.6; return []; }
      if (botWait > 0) { botWait -= 1 / 60; return []; }
      const tx = her.x, ty = her.y - 12;
      const out = [];
      if (tx > cx + 3) out.push('right'); else if (tx < cx - 3) out.push('left');
      if (ty > cy + 3) out.push('down'); else if (ty < cy - 3) out.push('up');
      const h = pick();
      if (h === her && frame - botFrame > 2) { botFrame = frame; out.length = 0; out.push('a'); }
      return out;
    };
    return inst;
  },
};

// ----------------------------------------------------------------- the square
function paintPlaza() {
  const [c, g] = canvas(PX1 - PX0, PY1 - PY0);
  const w = c.width, h = c.height;
  // Paving: big square slabs with worn edges.
  rect(g, 0, 0, w, h, '#9a98a0');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x % 16, sy = (y + 4) % 16;
    if (sx === 0 || sy === 0) { g.fillStyle = '#7a7882'; g.fillRect(x, y, 1, 1); }
    else if (sx === 1 || sy === 1) { g.fillStyle = '#b0aeb6'; g.fillRect(x, y, 1, 1); }
    else if (dith(x, y, 0.08) && ((x * 7 + y * 13) % 11 === 0)) { g.fillStyle = '#8a8890'; g.fillRect(x, y, 1, 1); }
  }
  // A brick compass rose in the middle of the square.
  const mx = w / 2, my = 120;
  ellipse(g, mx, my, 34, 20, '#8a3a2c'); ellipse(g, mx, my, 32, 18, '#a8503a');
  for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; line(g, mx, my, mx + Math.cos(ang) * 30, my + Math.sin(ang) * 17, '#7a2e22'); }
  ellipse(g, mx, my, 10, 6, '#c8b890'); ellipse(g, mx, my, 8, 4, '#d8c8a0');
  // Back edge: grass, a low wall, trees, the town sign.
  rect(g, 0, 0, w, 30, '#2e6a2c');
  for (let x = 0; x < w; x += 3) for (let y = 0; y < 30; y += 4) if ((x * 5 + y * 3) % 7 === 0) rect(g, x, y, 1, 2, '#4c9a3a');
  rect(g, 0, 30, w, 6, '#7a7480'); rect(g, 0, 30, w, 1, '#b8b2bc'); rect(g, 0, 35, w, 1, '#4a4450');
  for (let x = 0; x < w; x += 12) rect(g, x, 31, 1, 4, '#5a5460');
  for (const tx of [18, 70, 122, 160]) { ellipse(g, tx, 14, 12, 11, '#1f4a2a'); ellipse(g, tx - 2, 11, 9, 8, '#2e6a2c'); ellipse(g, tx - 4, 8, 4, 3, '#4c9a3a'); rect(g, tx - 1, 22, 3, 8, '#4e2c1c'); }
  rect(g, 42, 4, 60, 13, '#2b1710'); rect(g, 43, 5, 58, 11, '#e8e0c8');
  text(g, 'JINGLETOWN', 72, 7, '#7a0e18', { align: 'center' });
  // Benches along the back wall.
  for (const bx of [10, 108]) { rect(g, bx, 40, 26, 3, '#7a4a2c'); rect(g, bx, 43, 26, 1, '#4e2c1c'); rect(g, bx + 2, 44, 2, 3, '#2b1710'); rect(g, bx + 22, 44, 2, 3, '#2b1710'); }
  // Planters at the front corners.
  for (const px0 of [2, w - 22]) { rect(g, px0, h - 14, 20, 12, '#6a5a50'); rect(g, px0 + 1, h - 13, 18, 4, '#2e6a2c'); ellipse(g, px0 + 6, h - 14, 4, 3, '#d23c7a'); ellipse(g, px0 + 14, h - 15, 4, 3, '#ffc44d'); }
  return c;
}

// The memory card's picture of her: clear at first, then dithered away, then a silhouette, then nothing.
function portrait(r) {
  const [c, g] = canvas(32, 56);
  const src = person('whatsername').frame('down', 0);
  const [b, bg] = canvas(32, 52);
  bg.imageSmoothingEnabled = false; bg.drawImage(src, 0, 0, 32, 52);
  if (r === 4) { text(g, '?', 16, 20, '#9d9da8', { align: 'center', scale: 3 }); return c; }
  if (r === 2) {
    // Blur: pixelate into 4x4 blocks.
    const [s, sg] = canvas(8, 13); sg.imageSmoothingEnabled = false; sg.drawImage(src, 0, 0, 8, 13);
    bg.clearRect(0, 0, 32, 52); bg.drawImage(s, 0, 0, 32, 52);
  }
  const img = r === 3 ? flat(b, '#2c2640') : b;
  g.drawImage(img, 0, 2);
  // Fade: knock out pixels in a dither pattern, more each round.
  const drop = [0, 0.3, 0.45, 0.55][r];
  if (drop > 0) {
    const rr = rng(77 + r);
    const d = g.getImageData(0, 0, 32, 56);
    for (let y = 0; y < 56; y++) for (let x = 0; x < 32; x++) if (dith(x, y, drop) || rr() < drop * 0.3) d.data[(y * 32 + x) * 4 + 3] = 0;
    g.putImageData(d, 0, 0);
  }
  return c;
}
