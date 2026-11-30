// ARE WE THE WAITING / KEEP IT LIT: a rooftop at night over a blacked-out city. You hold a
// lighter up like at a show, and the melody is yours to carry: notes scroll in along the lane
// at the top, tap the short ones and HOLD Ⓐ through the long ones, letting go at the end.
// The chart is read off the song's own lead line, which is muted so only your lighter plays it.
// Every phrase you carry lights a block of the skyline. Misses, early let-gos and holding Ⓐ with
// nothing to play burn the FLAME gauge; if it goes out, the city stays dark.
import { W, H, P, rect, px, line, ellipse, ring, sky, stars, mix, bake, rng as mkrng, ditherRect } from '../gfx.js';
import { text } from '../font.js';
import { topBar, Pops, Particles, banner, bar } from '../hud.js';
import { person } from '../sprites.js';

const LANE_Y = 30, HIT_X = 40, PXB = 34;
const PERFECT = 0.12, GOOD = 0.26;           // start windows, beats
const REL_PERFECT = 0.2, REL_GOOD = 0.42;     // release windows, beats
const BLOCKS = 8, ROOF_Y = 174;
const FIRST_NOTE_HINT = 'TAP SHORT NOTES · HOLD Ⓐ THROUGH LONG ONES';

// ----------------------------------------------------------------- the song
// Stadium half-time in E major: chiming FM bells, toms that build, a wall of strums in the
// choruses. The lead line is the chart; the player's lighter voices it on a singing guitar.
const BELL = '1.3.5.3.8.5.3.5.';
const HALF = { B: 'x.........x.....', S: '........x.......', r: 'x...x...x...x...' };
const music = {
  title: 'Keep It Lit', bpm: 104, key: 'E', mode: 'major',
  ins: { lead: 'sqLead', arp: 'fmBell', bass: 'bassP', pad: 'strings' }, oct: { lead: 5, arp: 5, bass: 2, pad: 3 }, vol: { arp: 0.65, pad: 0.75 },
  parts: {
    in: {
      chords: '1 1', arp: BELL, pad: true,
      drums: { T: '................x.......x...x.x.', M: '........................x.x.x.x.', y: 'x...............................' },
    },
    A: {
      chords: '1 5 6 4', arp: BELL, bass: 'R-------R---5---', drums: HALF,
      lead: '5 - - - - - - - 3 - - - - - - - | 2 - - - 3 - - - 5 - - - - - - - | 6 - - - - - - - 5 - 6 - 5 - - - | 3 - - - - - - - - - - - . . . .',
    },
    A2: {
      chords: '1 5 6 4', arp: BELL, bass: 'R-------R---5---',
      drums: { ...HALF, T: '.'.repeat(56) + 'x.x.x.x.', M: '.'.repeat(56) + '.x.x.x.x' },
      lead: '5 - - - - - - - 3 - - - - - - - | 2 - - - 1 - - - 2 - - - - - - - | 6, - - - 1 - - - 2 - - - 3 - - - | 2 - - - - - - - - - - - . . . .',
    },
    B: {
      chords: '4 1 5 6', gtr: 'x-------x---x---', pad: true, arp: BELL, bass: 'R---R---R---R---',
      drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............................................................' },
      lead: "1' - - - - - - - - - - - 7 - 6 - | 5 - - - - - - - 6 - - - 5 - - - | 4 - - - - - - - 5 - - - 6 - - - | 5 - - - - - - - - - - - - - . .",
    },
    C: {
      chords: '6 4 1 5', arp: BELL, bass: 'R.......R.......',
      drums: { B: 'x.........x.....', S: '........x.......', T: 'x..x..x.........', M: '..........x..x..' },
      lead: '3 . 3 . 5 . 3 . 2 - - - - - - - | 1 . 1 . 3 . 1 . 6, - - - - - - - | 4 . 4 . 6 . 4 . 3 - - - 2 - - - | 5 - - - - - - - - - - - - - - -',
    },
    B2: {
      chords: '4 5 1 1', gtr: 'x.x.x.x.x-------', pad: true, arp: BELL, bass: 'R.R.R.R.R---R---',
      drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............', T: '.'.repeat(60) + 'x.xx', M: '.'.repeat(60) + '.x..' },
      lead: "1' - - - - - - - 2' - - - 3' - - - | 2' - - - - - - - 1' - - - 7 - - - | 6 - - - 7 - - - 1' - - - 2' - - - | 1' - - - - - - - - - - - - - - -",
    },
    out: {
      chords: '1 1', gtr: 'x' + '-'.repeat(31), pad: true, arp: BELL,
      drums: { y: 'x...............................', T: '........x.x.x.x.................' },
    },
  },
  order: ['in', 'A', 'A2', 'B', 'C', 'A', 'A2', 'B', 'B2', 'out'], loop: 9,
};

// Read the chart off the compiled lead line. Long notes become holds that end a little before
// the next note, so there is always a moment to let go.
function buildChart(c) {
  const lead = c.events.filter(e => e.ch === 'lead').sort((a, b) => a.t - b.t);
  const passSteps = c.steps;
  const notes = [];
  const phraseOf = s => { let k = 0; c.marks.forEach((m, i) => { if (s >= m.step && s < m.step + m.len) k = i; }); return k; };
  for (let i = 0; i < lead.length; i++) {
    const e = lead[i];
    if (e.s >= passSteps) break;
    const beat = e.t / c.beatDur, len = e.dur / 4;
    const nx = lead[i + 1];
    const gap = nx ? nx.t / c.beatDur - (beat + len) : 99;
    const mark = phraseOf(e.s);
    if (len >= 1.5) notes.push({ beat, end: beat + len - (gap < 0.25 ? 0.5 : 0.25), hold: true, m: e.m, phrase: mark });
    else notes.push({ beat, end: beat, hold: false, m: e.m, phrase: mark });
  }
  return notes;
}

// ----------------------------------------------------------------- art
const SKY = () => bake('wait:sky', W, 140, g => sky(g, 0, 140, [P.ink, P.deep, P.deep, P.navy, P.indigo, '#3a3060']));

// The skyline: eight blocks of two or three buildings, every window remembered so it can
// switch on later.
function makeCity() {
  const r = mkrng(505);
  const blocks = [];
  for (let b = 0; b < BLOCKS; b++) {
    const x0 = b * 32, bl = { x0, bldgs: [], wins: [], lit: -1, roofs: [] };
    let x = x0 + (r() * 3 | 0);
    while (x < x0 + 30) {
      const w = 8 + (r() * 10 | 0), h = 30 + (r() * 66 | 0) * (b === 3 || b === 4 ? 1.15 : 1);
      const ww = Math.min(w, x0 + 32 - x);
      if (ww < 6) break;
      const top = ROOF_Y - h;
      bl.bldgs.push({ x, w: ww, top, tone: r() < 0.5 ? '#14121f' : '#1a1828', spire: r() < 0.18 });
      for (let wy = top + 4; wy < ROOF_Y - 4; wy += 5) for (let wx = x + 2; wx < x + ww - 2; wx += 3) {
        if (r() < 0.72) bl.wins.push({ x: wx, y: wy, d: r() * 0.9, c: r() < 0.12 ? P.cyan : r() < 0.4 ? P.cream : P.amber, flick: r() < 0.06 });
      }
      bl.roofs.push({ x: x + 2 + (r() * Math.max(1, ww - 4) | 0), y: top - 1 });
      x += ww + (r() < 0.3 ? 1 : 0);
    }
    blocks.push(bl);
  }
  return blocks;
}

const ROOF = () => bake('wait:roof', W, H - ROOF_Y, g => {
  const h = H - ROOF_Y;
  // Parapet.
  rect(g, 0, 0, W, 7, '#4a4658'); rect(g, 0, 0, W, 1, '#7a7690'); rect(g, 0, 6, W, 1, '#24222e');
  for (let x = 0; x < W; x += 12) rect(g, x, 1, 1, 5, '#3a3848');
  // Tar roof, dithered gravel.
  rect(g, 0, 7, W, h - 7, '#1c1b24');
  const r = mkrng(77);
  for (let i = 0; i < 260; i++) px(g, r() * W, 8 + r() * (h - 8), r() < 0.5 ? '#2a2834' : '#121118');
  // An AC unit and a vent stack on the right.
  rect(g, 188, 14, 44, 26, '#3a3a48'); rect(g, 188, 14, 44, 1, '#6a6a7a'); rect(g, 190, 18, 18, 18, '#24242e');
  ring(g, 199, 27, 7, '#4a4a5a'); line(g, 193, 27, 205, 27, '#5a5a6a'); line(g, 199, 21, 199, 33, '#5a5a6a');
  for (let y = 18; y < 36; y += 3) rect(g, 212, y, 16, 1, '#24242e');
  rect(g, 236, 4, 6, 30, '#2e2e3a'); rect(g, 234, 2, 10, 3, '#4a4a5a');
  // An antenna mast.
  rect(g, 24, -40, 1, 48, '#3a3848');
});

// The hero from behind, 2x, right arm up with the lighter.
const HERO = person('jesus');
function drawHero(g, x, feetY, armUp, t) {
  const s = HERO.frame('up', 0);
  const w = s.width * 2, h = s.height * 2;
  const x0 = Math.round(x - w / 2), y0 = Math.round(feetY - h);
  g.drawImage(s, x0, y0, w, h);
  // Raised arm: shoulder at the right edge of the torso.
  const sx = x0 + 24, sy = y0 + 30;
  const hx = sx + 6, hy = sy - 26 - armUp * 2;
  for (let i = 0; i <= 10; i++) {
    const k = i / 10, ax = Math.round(sx + (hx - sx) * k), ay = Math.round(sy + (hy - sy) * k);
    rect(g, ax - 2, ay - 1, 5, 3, P.ink);
  }
  for (let i = 0; i <= 10; i++) {
    const k = i / 10, ax = Math.round(sx + (hx - sx) * k), ay = Math.round(sy + (hy - sy) * k);
    rect(g, ax - 1, ay, 3, 2, k > 0.85 ? '#efc29a' : '#30303e');
  }
  // Fist and lighter.
  rect(g, hx - 3, hy - 3, 7, 6, P.ink); rect(g, hx - 2, hy - 2, 5, 4, '#efc29a'); rect(g, hx - 2, hy, 5, 1, '#c58c66');
  rect(g, hx - 1, hy - 8, 4, 6, P.ink); rect(g, hx, hy - 7, 2, 4, P.red); rect(g, hx, hy - 7, 1, 4, '#ff6a5e');
  rect(g, hx, hy - 9, 2, 2, '#9d9da8');
  void t;
  return [hx + 1, hy - 10];
}

// A flame: layered ellipses that lick and flicker. k scales it, 0 is out.
function flame(g, x, y, k, t, hot = false) {
  if (k <= 0.02) { // a thin curl of smoke
    for (let i = 0; i < 5; i++) px(g, x + Math.round(Math.sin(t * 3 + i) * 1.5), y - i * 2, '#5f5f6b');
    return;
  }
  const f = 1 + Math.sin(t * 23) * 0.08 + Math.sin(t * 37) * 0.06;
  const hh = (5 + 9 * k) * f * (hot ? 1.25 : 1), ww = (2 + 2.5 * k) * (hot ? 1.2 : 1);
  const sway = Math.round(Math.sin(t * 7) * k);
  g.globalAlpha = 0.18 + 0.12 * k; ellipse(g, x, y - hh * 0.45, ww * 3.2, hh * 1.1, P.orange); g.globalAlpha = 1;
  ellipse(g, x + sway * 0.5, y - hh * 0.45, ww, hh * 0.55, P.red);
  ellipse(g, x + sway * 0.6, y - hh * 0.42, ww * 0.75, hh * 0.45, P.orange);
  ellipse(g, x + sway * 0.7, y - hh * 0.36, ww * 0.5, hh * 0.32, P.amber);
  ellipse(g, x + sway * 0.4, y - hh * 0.25, Math.max(1, ww * 0.3), hh * 0.2, P.cream);
  px(g, x, y, '#4fc8e0');
}

export default {
  id: 'waiting', track: 5, name: 'Are We the Waiting', title: 'Keep It Lit',
  blurb: 'The city is blacked out and somebody has to start. Hold your lighter up and carry the melody: every phrase you play right switches on another block.',
  how: ['Ⓐ TAP SHORT NOTES', 'HOLD Ⓐ ON LONG ONES', 'LET GO AT THE END', "DON'T WASTE FUEL"],
  par: [0, 26000, 38000, 47500],
  exp: 140,
  music,
  restartSong: true,
  make(ctx) {
    const c = ctx.song;
    const notes = buildChart(c);
    const quiet = Object.assign({}, c, { events: c.events.filter(e => e.ch !== 'lead') });
    quiet.loopIndex = Math.max(0, quiet.events.findIndex(e => e.s >= c.loopStep));
    let swapped = false;
    const city = makeCity();
    const phrases = new Map();
    for (const n of notes) { if (!phrases.has(n.phrase)) phrases.set(n.phrase, { notes: [], done: false }); phrases.get(n.phrase).notes.push(n); }
    const phraseList = [...phrases.values()];
    // Blocks light in a fixed, pleasing order: middle out.
    const lightOrder = [3, 4, 2, 5, 1, 6, 0, 7];
    let litCount = 0;
    const lastBeat = notes[notes.length - 1].end;
    // The bot is good, not perfect: a little human wobble on every note.
    const br = mkrng(4242 + ctx.attempt);
    for (const n of notes) { n.botIn = (br() - 0.5) * 0.36; n.botOut = (br() - 0.5) * 0.5; }

    let flameV = 100, score = 0, combo = 0, maxCombo = 0, perfect = 0, good = 0, miss = 0, early = 0;
    let t = 0, phase = 'play', endT = 0, held = null, wasDown = false, waste = 0, wasteMsg = 0;
    let markerHot = 0, lastPress = -9, outT = 0;
    const pops = Pops(), parts = Particles(), sparks = Particles();
    const credit = n => n.credit || 0;

    const add = (pts) => { const m = 1 + Math.min(combo, 30) / 60; score += Math.round(pts * m); };
    const pop = (s, col) => pops.add(s, 160, 62, col, 0.7);
    const voice = (n, beats) => ctx.A.noteNow('gtrLead', n.m - 12, Math.max(0.12, beats * c.beatDur), 0.9);

    function missNote(n, why = 'MISS') {
      n.state = 'done'; n.judge = 'miss'; n.credit = 0;
      miss++; combo = 0; flameV -= n.hold ? 14 : 10;
      pop(why, P.red); ctx.sfx('miss');
    }
    function press(pb) {
      lastPress = pb;
      let best = null, bd = 1e9;
      for (const n of notes) {
        if (n.state) continue;
        const d = Math.abs(n.beat - pb);
        if (d < bd) { bd = d; best = n; }
        if (n.beat > pb + 1) break;
      }
      if (!best || bd > GOOD) { flameV -= 3; pop('?', P.s3); return; }
      const pf = bd <= PERFECT;
      if (pf) perfect++; else good++;
      combo++; maxCombo = Math.max(maxCombo, combo);
      flameV = Math.min(100, flameV + (pf ? 4 : 2));
      markerHot = 1;
      sparks.burst(HIT_X, LANE_Y, pf ? 10 : 5, [P.amber, P.cream, P.orange], 50, 0.4, 60);
      if (best.hold) {
        best.state = 'holding'; best.startCredit = pf ? 1 : 0.75; add(pf ? 150 : 80);
        pop(pf ? 'PERFECT' : 'GOOD', pf ? P.amber : P.lime);
        voice(best, best.end - pb + 0.2);
        held = best;
      } else {
        best.state = 'done'; best.judge = pf ? 'perfect' : 'good'; best.credit = pf ? 1 : 0.75;
        add(pf ? 300 : 150);
        pop(pf ? 'PERFECT' : 'GOOD', pf ? P.amber : P.lime);
        voice(best, 0.5);
      }
    }
    function release(rb) {
      const n = held; held = null;
      if (!n) return;
      const d = n.end - rb; // positive = let go early
      const heldFrac = Math.max(0, Math.min(1, (rb - n.beat) / Math.max(0.01, n.end - n.beat)));
      add(60 * (n.end - n.beat) * heldFrac);
      n.state = 'done';
      if (Math.abs(d) <= REL_PERFECT) { n.credit = n.startCredit; add(200); pop('NICE HOLD', P.amber); ctx.sfx('perfect'); sparks.burst(HIT_X, LANE_Y, 14, [P.amber, P.cream, P.white], 70, 0.5, 40); }
      else if (Math.abs(d) <= REL_GOOD) { n.credit = n.startCredit * 0.85; add(100); pop('OK', P.lime); ctx.sfx('good'); }
      else if (d > 0) { n.credit = n.startCredit * heldFrac * 0.6; early++; combo = 0; flameV -= 6; pop('TOO SOON', P.orange); ctx.sfx('miss', 0.6); }
    }
    function lateRelease(n) {
      held = null; n.state = 'done'; n.credit = n.startCredit * 0.7;
      add(60 * (n.end - n.beat) + 60); pop('LATE', P.s4);
    }
    function lightBlock() {
      if (litCount >= BLOCKS) return;
      const bi = lightOrder[litCount++];
      city[bi].lit = t;
      add(250);
      ctx.sfx('chord');
      parts.burst(city[bi].x0 + 16, 120, 16, [P.amber, P.cream], 40, 0.8, -10);
    }

    return {
      result: null,
      update(dt) {
        t += dt;
        if (!swapped) { swapped = true; ctx.A.playSong(quiet, { at: ctx.A.songTime() }); }
        const b = ctx.beat();
        pops.update(dt); parts.update(dt); sparks.update(dt);
        markerHot = Math.max(0, markerHot - dt * 3);
        if (phase === 'play') {
          const I = ctx.I;
          const down = I.down('a');
          if (I.hit('a')) press(ctx.pressBeat('a'));
          if (held && !down && wasDown) release(b);
          else if (held && b > held.end + REL_GOOD) lateRelease(held);
          if (held) { flameV = Math.min(100, flameV + 5 * dt); if (Math.random() < 0.4) sparks.burst(HIT_X, LANE_Y - 2, 1, [P.amber, P.orange], 30, 0.3, -40); }
          // Holding Ⓐ with nothing to play burns fuel.
          if (down && !held && b - lastPress > 0.45) {
            let near = false;
            for (const n of notes) { if (n.state) continue; if (n.beat - b < GOOD) near = true; break; }
            if (!near) { flameV -= 22 * dt; waste += dt; wasteMsg = 0.6; }
          }
          wasteMsg = Math.max(0, wasteMsg - dt);
          wasDown = down;
          for (const n of notes) { if (n.state) continue; if (b > n.beat + GOOD) missNote(n); else break; }
          // Phrase results.
          for (const ph of phraseList) {
            if (ph.done || ph.notes.some(n => n.state !== 'done')) continue;
            ph.done = true;
            const k = ph.notes.reduce((a, n) => a + credit(n), 0) / ph.notes.length;
            if (k >= 0.6) lightBlock(); else { pops.add('THE BLOCK STAYS DARK', W / 2, 92, P.s3, 1.2); }
          }
          flameV = Math.max(0, Math.min(100, flameV));
          if (flameV <= 0) { phase = 'out'; outT = 0; held = null; ctx.sfx('lose'); ctx.A.stopSong(1.5); }
          else if (b > lastBeat + 2 && notes.every(n => n.state === 'done')) {
            phase = 'end'; endT = 0;
            if (litCount >= BLOCKS) { add(1000); ctx.sfx('crowd'); ctx.flash(0.5); }
          }
        } else if (phase === 'end') {
          endT += dt;
          if (endT > 2.6 && !this.result) {
            const lines = [`PERFECT ${perfect}   GOOD ${good}`, `MISSED ${miss}   TOO SOON ${early}`, `BLOCKS LIT ${litCount}/${BLOCKS}`, `MAX COMBO ${maxCombo}`];
            if (litCount >= BLOCKS) lines.push('THE WHOLE CITY ANSWERED');
            this.result = { win: true, score, lines };
          }
        } else if (phase === 'out') {
          outT += dt;
          if (outT > 2.2 && !this.result) this.result = { win: false, score, lines: ['THE FLAME WENT OUT', `BLOCKS LIT ${litCount}/${BLOCKS}`, `PERFECT ${perfect}   MISSED ${miss}`] };
        }
      },
      auto() {
        if (phase !== 'play') return [];
        const b = ctx.beat(), fr = 1 / 60 / c.beatDur;
        if (held) return b < held.end + held.botOut - fr ? ['a'] : [];
        for (const n of notes) {
          if (n.state) continue;
          const at = n.beat + n.botIn;
          if (b >= at - fr * 0.5 && b < n.beat + GOOD * 0.8) return ['a'];
          break;
        }
        return [];
      },
      draw(g) {
        const b = ctx.beat();
        // Sky, stars, moon.
        g.drawImage(SKY(), 0, 44);
        stars(g, t, { n: 50, seed: 9, y0: 46, y1: 120 });
        ellipse(g, 214, 72, 11, 11, '#d8d4c0'); ellipse(g, 218, 69, 9, 9, '#16141f');
        // Glow over lit blocks.
        for (const bl of city) if (bl.lit >= 0) { const k = Math.min(1, (t - bl.lit) / 1.2); g.globalAlpha = 0.16 * k; ditherRect(g, bl.x0, 100, 32, 74, P.amber, 0.5); g.globalAlpha = 1; }
        // The skyline.
        for (const bl of city) {
          for (const bd of bl.bldgs) {
            rect(g, bd.x, bd.top, bd.w, ROOF_Y - bd.top, bd.tone);
            rect(g, bd.x, bd.top, bd.w, 1, '#2c2a40');
            if (bd.spire) rect(g, bd.x + (bd.w >> 1), bd.top - 8, 1, 8, bd.tone);
          }
          const on = bl.lit >= 0 ? t - bl.lit : -1;
          for (const w of bl.wins) {
            const lit = on >= w.d && !(w.flick && Math.sin(t * 9 + w.x) > 0.7);
            rect(g, w.x, w.y, 1, 2, lit ? w.c : '#202440');
          }
          // Other rooftops answer with their own lighters.
          if (on > 0.6) for (const rf of bl.roofs) { const fl = Math.sin(t * 20 + rf.x * 3) > -0.6; px(g, rf.x, rf.y - 1, fl ? P.amber : P.orange); if (fl) px(g, rf.x, rf.y - 2, P.cream); }
        }
        g.drawImage(ROOF(), 0, ROOF_Y);
        // The hero.
        const armUp = held ? 1 : 0;
        const [fx, fy] = drawHero(g, 72, 222, armUp, t);
        flame(g, fx, fy, phase === 'out' ? 0 : flameV / 100, t, !!held);
        parts.draw(g);

        // The lane.
        rect(g, 0, 13, W, 32, P.ink); rect(g, 0, 16, W, 1, P.s1); rect(g, 0, 44, W, 1, P.s1);
        for (let k = Math.ceil(b); k < b + 8; k++) { const x = HIT_X + (k - b) * PXB; if (x > W) break; rect(g, Math.round(x), 18, 1, 25, k % 4 === 0 ? '#2c2a40' : '#1a1826'); }
        rect(g, HIT_X - 1, 17, 3, 27, mix(P.amber, P.ink, 0.5 - markerHot * 0.4));
        for (const n of notes) {
          const x0 = HIT_X + (n.beat - b) * PXB;
          if (x0 > W + 6) break;
          if (n.state === 'done' && n.judge !== 'miss' && !n.hold) continue;
          const x1 = HIT_X + (n.end - b) * PXB;
          if (x1 < -8) continue;
          const dead = n.judge === 'miss' || (n.state === 'done' && n.hold && n.credit < 0.5);
          if (n.hold) {
            const from = n.state === 'holding' || (n.state === 'done' && !dead) ? Math.max(HIT_X, x0) : x0;
            if (n.state === 'done' && !dead) continue;
            const col = dead ? P.s1 : n.state === 'holding' ? P.cream : P.orange;
            rect(g, Math.round(from), LANE_Y - 4, Math.max(1, Math.round(x1 - from)), 8, P.ink);
            rect(g, Math.round(from), LANE_Y - 3, Math.max(1, Math.round(x1 - from)), 6, col);
            rect(g, Math.round(from), LANE_Y - 3, Math.max(1, Math.round(x1 - from)), 1, dead ? P.s2 : P.cream);
            ellipse(g, x1, LANE_Y, 4, 4, P.ink); ellipse(g, x1, LANE_Y, 3, 3, dead ? P.s2 : P.amber);
            if (n.state !== 'holding') { ellipse(g, x0, LANE_Y, 7, 7, P.ink); ellipse(g, x0, LANE_Y, 6, 6, dead ? P.s1 : P.red); ellipse(g, x0 - 1, LANE_Y - 1, 3, 3, dead ? P.s2 : '#ff6a5e'); }
          } else {
            ellipse(g, x0, LANE_Y, 6, 6, P.ink); ellipse(g, x0, LANE_Y, 5, 5, dead ? P.s1 : P.amber); ellipse(g, x0 - 1, LANE_Y - 1, 2, 2, dead ? P.s2 : P.cream);
          }
        }
        // The hit marker: a little lighter flame of its own.
        g.save(); g.beginPath(); g.rect(0, 17, W, 27); g.clip();
        flame(g, HIT_X, LANE_Y + 6, 0.35 + markerHot * 0.5 + (held ? 0.5 : 0), t, !!held);
        sparks.draw(g);
        g.restore();
        ring(g, HIT_X, LANE_Y, 8, held ? P.cream : P.s2);

        // HUD under the lane.
        bar(g, 58, 49, 74, flameV / 100, flameV > 50 ? P.amber : flameV > 25 ? P.orange : P.red, 'FLAME');
        text(g, `LIT ${litCount}/${BLOCKS}`, 250, 48, litCount >= BLOCKS ? P.amber : P.cream, { align: 'right', shadow: P.ink });
        if (combo >= 5) text(g, `COMBO ${combo}`, 250, 58, combo >= 20 ? P.amber : P.s4, { align: 'right', shadow: P.ink });
        if (wasteMsg > 0 && (t * 8 | 0) % 2) text(g, 'WASTING FUEL!', 96, 60, P.orange, { align: 'center', shadow: P.ink });
        pops.draw(g);

        const first = notes[0].beat;
        if (phase === 'play' && b < first - 0.5) {
          const n = Math.ceil(first - b);
          text(g, FIRST_NOTE_HINT, W / 2, 72, P.cream, { align: 'center', shadow: P.ink });
          if (n <= 4) text(g, String(n), W / 2, 86, P.amber, { align: 'center', scale: 2, shadow: P.ink });
        }
        if (phase === 'end') banner(g, litCount >= BLOCKS ? 'THE CITY IS LIT' : 'SET COMPLETE', 136, P.amber);
        if (phase === 'out') banner(g, 'THE FLAME WENT OUT', 136, P.red);
        topBar(g, 'ARE WE THE WAITING', score);
      },
    };
  },
};
