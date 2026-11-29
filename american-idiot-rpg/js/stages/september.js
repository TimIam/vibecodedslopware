// WAKE ME UP WHEN SEPTEMBER ENDS / SNOOZE: sleep through a rainy September. The calendar flips a
// day at a time; the alarm clock, the phone, a morning sunbeam, a leak in the roof and the cat
// all try to wake him. Calm each one before it goes off; three wake-ups and the month wins.
// On October 1 the rain stops and he wakes on his own.
//
// The room is painted at half resolution (128x96) and blown up 2x, like a 16-bit close-up;
// prompts and text sit on top at full resolution.
import { W, H, P, RAMP, rect, px, line, ellipse, poly, spr, canvas, mix, win } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, Pops, Particles } from '../hud.js';
import { person } from '../sprites.js';

// ----------------------------------------------------------------- timeline (in beats)
const INTRO = 16;                 // four bars before September 1
const TUT_DAYS = 5, TUT_LEN = 8;  // days 1-5 take two bars each and introduce one thing each
const DAY_LEN = 4;                // days 6-30 take one bar
const OCT = INTRO + TUT_DAYS * TUT_LEN + 25 * DAY_LEN;  // beat 156: October 1
const END = OCT + 13;
function dayStart(d) { return d <= TUT_DAYS ? INTRO + (d - 1) * TUT_LEN : INTRO + TUT_DAYS * TUT_LEN + (d - 6) * DAY_LEN; }
function dayAt(b) {
  if (b < INTRO) return 1;
  if (b < INTRO + TUT_DAYS * TUT_LEN) return 1 + Math.floor((b - INTRO) / TUT_LEN);
  return Math.min(31, 6 + Math.floor((b - INTRO - TUT_DAYS * TUT_LEN) / DAY_LEN));
}

// The five things that wake you, the button that calms each, where its prompt floats (scene px).
const KINDS = {
  alarm: { btn: 'left', glyph: '◀', label: 'ALARM CLOCK', verb: 'SLAP CLOCK', at: [16, 30] },
  phone: { btn: 'right', glyph: '▶', label: 'THE PHONE', verb: 'UNPLUG PHONE', at: [114, 32] },
  sun: { btn: 'up', glyph: '▲', label: 'SUNLIGHT', verb: 'CLOSE BLINDS', at: [26, 26] },
  drip: { btn: 'down', glyph: '▼', label: 'ROOF LEAK', verb: 'MOVE BUCKET', at: [0, 16] },
  cat: { btn: 'a', glyph: 'Ⓐ', label: 'THE CAT', verb: 'PET THE CAT', at: [0, 42] },
};
const TUT = ['alarm', 'phone', 'sun', 'drip', 'cat'];
const DRIPX = [52, 68, 84];
const BTN_KIND = { left: 'alarm', right: 'phone', up: 'sun', down: 'drip', a: 'cat' };
const CHIME = [67, 71, 74, 76, 79, 83, 86];

// ----------------------------------------------------------------- sprites
const CAT = spr(`
.o.o........
.ooo.......o
ogogo.....o.
ooooooooooo.
.oooOoooOoo.
.ooooooooo..
.w.w....w.w.
~
.o.o........
.ooo.......o
ogogo.....o.
ooooooooooo.
.oooOoooOoo.
.ooooooooo..
..w.w..w.w..
~
o...o.........
oo.oo.........
ooooo.oooo....
okkooooOoooo..
ooooOoooOoooo.
.oooooooooooo.
..TTTTTTTTTTw.
`, { o: '#d8863a', O: '#a85a22', T: '#b86a2a', g: '#7ad84a', k: '#5a3014', w: P.cream }, { outline: true, frames: true });
const BUCKET = spr(`
.ssssss.
sSSSSSSs
.sbbbbs.
.sssSss.
.ssssss.
..ssss..
`, { s: '#8a8a98', S: '#2a3a5a', b: '#5a7ab0' }, { outline: true });

const ME = person('jesus');

export default {
  id: 'september', track: 11, name: 'Wake Me Up When September Ends', title: 'Snooze',
  blurb: 'It rains all month. Sleep through it. Calm every alarm, ring, sunbeam, leak and cat before it wakes you, until October comes.',
  how: ['◀ SLAP CLOCK', '▶ UNPLUG PHONE', '▲ CLOSE BLINDS', '▼ BUCKET  Ⓐ CAT'],
  par: [1500, 2800, 4000, 4900], exp: 170, restartSong: true,
  music: {
    title: 'Snooze', bpm: 105, key: 'G', mode: 'major',
    ins: { lead: 'flute', lead2: 'choir', arp: 'acou', bass: 'bassP', pad: 'strings' },
    oct: { lead: 4, lead2: 4, arp: 4, bass: 2, pad: 3, gtr: 2 },
    vol: { arp: 0.95, lead: 0.75, pad: 0.55, lead2: 0.45, gtr: 0.55 },
    parts: {
      in: { chords: '1 1 6m 6m', arp: '1.3.8.3.2.3.8.3.', bass: 'R---------------' },
      A: {
        chords: '1 4 6m 5 | 1 4 2m 5', bars: 8, arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R.......',
        lead: '5 - - - - - - - 3 - - - 2 - 1 - | 1 - - - - - - - . . . . 6, - 1 - | 2 - - - 3 - - - 5 - - - 3 - 2 - | 2 - - - - - - - - - - - . . . .',
      },
      B: {
        chords: '4 5 6m 6m | 4 5 1 1', bars: 8, pad: true, arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R...3...',
        drums: { B: 'x.........x.....', r: 'x...x...x...x...' },
        lead: "6 - - - 5 - - - 4 - - - 3 - - - | 2 - - - 3 - 4 - 5 - - - - - - - | 6 - - - 1' - - - 7 - - - 6 - - - | 5 - - - - - - - - - - - . . . .",
      },
      C: {
        chords: '1 3m 4 5 | 6m 4 1 5', bars: 8, pad: true, gtr: 'o-------o-------', arp: '1.3.8.3.2.3.8.3.', bass: 'R...R...R...R.5.',
        drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead2: '3 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 4 - - - - - - - - - - - - - - - | 5 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 4 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 2 - - - - - - - - - - - - - - -',
      },
      C2: {
        chords: '1 3m 4 5 | 6m 4 1 5', bars: 8, pad: true, gtr: 'o---o---o---o---', arp: '1.3.8.3.2.3.8.3.', bass: 'R...R...R...R.5.',
        drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: "5 - - - 1' - - - 7 - 5 - 3 - - - | 3 - - - 5 - - - 7 - - - 5 - - - | 6 - - - 5 - 4 - 3 - - - 1 - - - | 2 - - - - - - - - - - - - - - -",
      },
      D: {
        chords: '4 5 5', bars: 3, pad: true, gtr: 'x---x---x---x---', arp: '1.3.8.3.2.3.8.3.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x...x...x...x...', S: '....x...x.x.xxxx', h: 'x.x.x.x.x.x.x.x.' },
        lead: "1 - 2 - 3 - 4 - 5 - - - 6 - - - | 7 - - - - - - - 1' - - - 2' - - - | 2' - - - - - - - - - - - - - - -",
      },
      E: {
        chords: '1 4 1 5', pad: true, ins: { lead: 'fmBell' }, arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R.......',
        drums: { y: 'x...............', r: 'x...x...x...x...' },
        lead: "5 - 3 - 1 - 3 - 5 - - - 1' - - - | 6 - 4 - 1 - 4 - 6 - - - 1' - - - | 5 - 3 - 1 - 3 - 5 - 1' - 3' - - - | 2' - - - - - - - 7 - - - - - - -",
      },
      end: { chords: '1 1 4 1', pad: true, arp: '1...3...8.......', bass: 'R---------------' },
    },
    order: ['in', 'A', 'B', 'C', 'C2', 'D', 'E', 'end'], loop: 7,
  },

  make(ctx) {
    const { I, A } = ctx;
    const R = ctx.rng;
    const [scn, sg] = canvas(128, 96);
    const pops = Pops(), parts = Particles();

    // ---- the schedule: what goes off when
    const evs = [];
    const lastEnd = { alarm: -99, phone: -99, sun: -99, drip: -99, cat: -99 };
    const mk = (kind, start, w, day) => {
      const e = { kind, start, w, day, state: 'wait', botAt: 0.3 + R() * 0.25, x: 0 };
      if (kind === 'drip') e.x = DRIPX[(R() * DRIPX.length) | 0];
      lastEnd[kind] = start + w + (kind === 'cat' ? 3 : 0.5);
      evs.push(e);
    };
    TUT.forEach((k, i) => mk(k, dayStart(i + 1) + 2, 4.5, i + 1));
    for (let d = 6; d <= 30; d++) {
      const f = (d - 6) / 24, w = 3.3 - 1.35 * f;
      const n = d < 10 ? 1 : d < 17 ? (R() < 0.6 ? 2 : 1) : d < 25 ? 2 : (R() < 0.5 ? 3 : 2);
      const used = [];
      for (let i = 0; i < n; i++) {
        let off, tries = 0;
        do { off = Math.floor(R() * 8) / 2; tries++; } while (tries < 30 && used.some(u => Math.abs(u - off) < 1));
        used.push(off);
        const s = dayStart(d) + off;
        if (s + w > OCT - 0.5) continue;
        const free = Object.keys(KINDS).filter(k => lastEnd[k] <= s);
        if (!free.length) continue;
        mk(free[(R() * free.length) | 0], s, w, d);
      }
    }
    evs.sort((a, b) => a.start - b.start);
    const total = evs.length;

    // ---- state
    let t = 0, score = 0, wakes = 0, stir = 0, calmed = 0, reactSum = 0;
    let curDay = 1, flipT = 1, prevDay = 0, dayDirty = false, cleanDays = 0;
    let wakeT = 0, stirT = 0, failT = -1, done = false;
    let blinds = 0.55, blindsHold = 0, bucketX = 30, bucketTo = 30;
    let slapT = 0, unplugT = 0, phoneOff = 0;
    let cat = { x: 130, state: 'away', t: 0, ev: null };
    let flash = 0, nextBolt = 6 + R() * 8, zT = 0, leafT = 0;
    const zs = [], rain = [], leaves = [], drops = [];
    for (let i = 0; i < 26; i++) rain.push({ x: R() * 40, y: R() * 40, v: 70 + R() * 40 });
    let botFrame = -9, frame = 0;
    const result = { win: false, score: 0, lines: [] };
    const inst = { result: null };

    const live = () => evs.filter(e => e.state === 'live');
    const chime = (k = 0) => { A.noteNow('fmBell', CHIME[Math.min(CHIME.length - 1, k)] + 12, 0.35, 0.55); };

    function wake(why, ev) {
      wakes++; wakeT = 1.6; dayDirty = true; stir = 0;
      ctx.shake(3); ctx.flash(0.25);
      pops.add(why, 128, 104, P.red, 1.2);
      if (wakes >= 3 && failT < 0) failT = 0;
      void ev;
    }
    function goOff(e) {
      e.state = 'off';
      const k = e.kind;
      if (k === 'alarm') { ctx.sfx('alarm'); wake('BRRRING!'); }
      else if (k === 'phone') { ctx.sfx('radio'); ctx.sfx('radio', 0.8); wake('RING RING!'); }
      else if (k === 'sun') { ctx.sfx('whoosh'); wake('TOO BRIGHT!'); }
      else if (k === 'drip') { ctx.sfx('miss'); drops.push({ x: e.x, y: 4, v: 0, land: false }); wake('PLINK!'); }
      else if (k === 'cat') { A.noteNow('voxBlip', 88, 0.18, 1); ctx.sfx('bump'); cat.state = 'face'; cat.t = 0; wake('MRROW!'); }
    }
    function calm(e, b) {
      e.state = 'calm';
      const react = Math.max(0, b - e.start), f = Math.max(0, Math.min(1, 1 - react / e.w));
      const pts = 40 + Math.round(60 * f);
      score += pts; calmed++; reactSum += react;
      const [ax, ay] = anchor(e);
      pops.add('+' + pts, ax, ay - 14, f > 0.6 ? P.amber : P.cream);
      chime(Math.round(f * 6));
      const k = e.kind;
      if (k === 'alarm') { slapT = 0.5; ctx.sfx('bump'); }
      else if (k === 'phone') { unplugT = 0.4; phoneOff = 3; ctx.sfx('tick'); }
      else if (k === 'sun') { blinds = Math.min(blinds, 0.3); blindsHold = 3.5; ctx.sfx('flip'); }
      else if (k === 'drip') { bucketTo = e.x - 4; drops.push({ x: e.x, y: 4, v: 0, land: false, into: true }); ctx.sfx('whoosh', 0.4); }
      else if (k === 'cat') { cat.state = 'curl'; cat.t = 0; A.noteNow('vibes', 79, 0.4, 0.6); parts.burst(cat.x * 2, 14 + 54 * 2, 6, [P.pink, P.red], 30, 0.9, -20); }
    }
    function wrong() {
      stir++; stirT = 0.6; dayDirty = true;
      ctx.sfx('bump', 0.6);
      pops.add('...?', 84, 110, P.s3, 0.7);
      if (stir >= 3) { stir = 0; wake('HUH?! WHO...'); }
    }
    function anchor(e) {
      const k = KINDS[e.kind];
      let x = k.at[0], y = k.at[1];
      if (e.kind === 'drip') x = e.x;
      if (e.kind === 'cat') x = cat.x + 6;
      return [x * 2, 14 + y * 2];
    }

    inst.update = function (dt) {
      t += dt; frame++;
      const b = ctx.beat();
      // Days.
      const d = dayAt(b);
      if (d !== curDay) {
        if (curDay <= 30 && b >= INTRO) { if (!dayDirty) { cleanDays++; score += 20; } }
        prevDay = curDay; curDay = d; flipT = 0; dayDirty = false; stir = Math.max(0, stir - 1);
        ctx.sfx('flip', 0.5);
        if (d === 31) { ctx.sfx('heal'); }
      }
      flipT = Math.min(1, flipT + dt * 3);
      // Events.
      if (failT < 0) for (const e of evs) {
        if (e.state === 'wait' && b >= e.start) {
          e.state = 'live';
          ctx.sfx('tick', 0.5);
          if (e.kind === 'cat') { cat.state = 'walk'; cat.ev = e; cat.x = 104; }
        }
        if (e.state === 'live' && b >= e.start + e.w) goOff(e);
      }
      // Input.
      if (failT < 0 && b >= INTRO - 0.5 && b < OCT) {
        for (const btn of ['left', 'right', 'up', 'down', 'a']) {
          if (!I.hit(btn)) continue;
          const kind = BTN_KIND[btn];
          const e = evs.find(x => x.state === 'live' && x.kind === kind);
          if (e) calm(e, b); else wrong();
        }
      }
      // The room.
      if (wakeT > 0) wakeT = Math.max(0, wakeT - dt);
      if (stirT > 0) stirT = Math.max(0, stirT - dt);
      if (slapT > 0) slapT = Math.max(0, slapT - dt);
      if (unplugT > 0) unplugT = Math.max(0, unplugT - dt);
      if (phoneOff > 0) phoneOff = Math.max(0, phoneOff - dt);
      if (blindsHold > 0) { blindsHold -= dt; blinds += (0 - blinds) * Math.min(1, dt * 10); }
      else blinds += ((b >= OCT ? 1 : 0.55) - blinds) * Math.min(1, dt * 1.5);
      bucketX += (bucketTo - bucketX) * Math.min(1, dt * 12);
      // Cat.
      cat.t += dt;
      if (cat.state === 'walk' && cat.ev) { const f = Math.min(1, (b - cat.ev.start) / cat.ev.w); cat.x = 104 - f * 54; }
      if (cat.state === 'curl' && cat.t > 2.6) { cat.state = 'leave'; cat.t = 0; }
      if (cat.state === 'face' && cat.t > 1.4) { cat.state = 'leave'; cat.t = 0; }
      if (cat.state === 'leave') { cat.x += dt * 40; if (cat.x > 132) { cat.state = 'away'; cat.ev = null; } }
      // Drops.
      for (const dr of drops) {
        if (dr.land) { dr.t = (dr.t || 0) + dt; continue; }
        dr.v += 260 * dt; dr.y += dr.v * dt;
        const floorY = dr.into ? 82 : 88;
        if (dr.y >= floorY) {
          dr.land = true; dr.y = floorY;
          if (dr.into) ctx.A.noteNow('fmBell', 96, 0.1, 0.25);
          else parts.burst(dr.x * 2, 14 + floorY * 2, 8, ['#8ab0e8', P.ice], 50, 0.5, 200);
        }
      }
      for (let i = drops.length - 1; i >= 0; i--) if (drops[i].land && drops[i].t > 0.6) drops.splice(i, 1);
      // Weather.
      const sunny = b >= OCT;
      for (const r of rain) { r.y += r.v * dt; r.x -= r.v * 0.25 * dt; if (r.y > 40) { if (sunny) { r.y = 999; continue; } r.y -= 44; r.x = R() * 46; } }
      nextBolt -= dt;
      if (nextBolt <= 0 && !sunny) { flash = 1; nextBolt = 7 + R() * 12; setTimeout(() => {}, 0); }
      flash = Math.max(0, flash - dt * 4);
      leafT -= dt;
      const lf = Math.min(1, (curDay - 1) / 29);
      if (leafT <= 0 && !sunny) { leafT = 1.6 - lf * 1.1; leaves.push({ x: 18 + R() * 22, y: 10, vx: -4 - R() * 6, ph: R() * 6, c: leafCol(lf + R() * 0.2) }); }
      for (const l of leaves) { l.y += dt * 9; l.x += Math.sin(t * 2 + l.ph) * dt * 10 + l.vx * dt * 0.3; }
      for (let i = leaves.length - 1; i >= 0; i--) if (leaves[i].y > 44) leaves.splice(i, 1);
      // Snores.
      zT -= dt;
      if (zT <= 0 && wakeT <= 0 && b < OCT + 2 && failT < 0) { zT = 1.3; zs.push({ x: 82, y: 98, t: 0 }); }
      for (const z of zs) { z.t += dt; z.y -= dt * 12; z.x += Math.sin(z.t * 3) * dt * 8; }
      for (let i = zs.length - 1; i >= 0; i--) if (zs[i].t > 2.2) zs.splice(i, 1);
      pops.update(dt); parts.update(dt);
      // Endings.
      if (failT >= 0) {
        failT += dt;
        if (failT > 2.6 && !done) {
          done = true;
          result.win = false; result.score = score;
          result.lines = [`Awake on SEPTEMBER ${Math.min(30, curDay)}.`, 'Not yet. Not yet.', `CALMED ${calmed}/${total}`];
          inst.result = result;
        }
      } else if (b >= END && !done) {
        done = true;
        if (wakes === 0) score += 150;
        result.win = true; result.score = score;
        const avg = calmed ? (reactSum / calmed) * (60 / 105) : 0;
        result.lines = [`DAYS SLEPT CLEAN  ${cleanDays}/30`, `CALMED  ${calmed}/${total}`, `WAKE-UPS  ${wakes}`, `AVG REACTION  ${avg.toFixed(2)}s`, wakes === 0 ? 'SLEPT IT ALL OFF  +150' : 'October came anyway.'];
        inst.result = result;
      }
    };

    function leafCol(f) {
      const ramp = ['#3a8a3a', '#7aa83a', '#d8b83a', '#d8842a', '#c0482a', '#8a2a1a'];
      return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(f * (ramp.length - 1) + 0.3)))];
    }

    // ----------------------------------------------------------------- drawing
    function paintRoom(b) {
      const g = sg;
      const day = Math.min(30, curDay), mf = (day - 1) / 29, sunny = b >= OCT;
      const sunAmt = sunny ? Math.min(1, (b - OCT) / 4) : 0;
      // Wall and wallpaper.
      const wall = sunny ? mix('#262c50', '#7a6458', sunAmt) : mix('#262c50', '#1a1e38', mf);
      rect(g, 0, 0, 128, 72, wall);
      for (let x = 2; x < 128; x += 8) rect(g, x, 3, 1, 67, mix(wall, '#ffffff', 0.05));
      rect(g, 0, 0, 128, 3, mix(wall, '#000000', 0.35));
      rect(g, 0, 69, 128, 3, '#2e2024');
      // Floor.
      rect(g, 0, 72, 128, 24, sunny ? mix('#3a2820', '#7a5034', sunAmt) : '#33241e');
      for (let y = 74; y < 96; y += 4) { rect(g, 0, y, 128, 1, '#22160f'); for (let x = ((y / 4) % 2) * 12; x < 128; x += 24) rect(g, x, y + 1, 1, 3, '#22160f'); }
      // Window.
      rect(g, 8, 8, 36, 36, '#5a5468'); rect(g, 9, 9, 34, 34, '#7a748a');
      const gx = 10, gy = 10, gw = 32, gh = 32;
      if (sunny) {
        for (let y = 0; y < gh; y++) rect(g, gx, gy + y, gw, 1, mix('#8ac8f0', '#ffe0a0', y / gh * sunAmt + (1 - sunAmt) * 0.1));
        ellipse(g, gx + 8, gy + 25, 4, 4, mix('#ffd070', '#ffe9a0', sunAmt));
      } else {
        for (let y = 0; y < gh; y++) rect(g, gx, gy + y, gw, 1, mix('#080c20', '#1c2448', y / gh));
        if (flash > 0) { g.globalAlpha = flash * 0.8; rect(g, gx, gy, gw, gh, '#d8e0ff'); g.globalAlpha = 1; }
      }
      // The tree outside: one branch, leaves turning and thinning through the month.
      g.fillStyle = sunny ? '#4a3424' : '#141018';
      line(g, gx + gw - 1, gy + 2, gx + 14, gy + 14, g.fillStyle); line(g, gx + 22, gy + 8, gx + 20, gy + 2, g.fillStyle); line(g, gx + 16, gy + 13, gx + 10, gy + 18, g.fillStyle);
      const nLeaves = Math.max(3, Math.round(16 - mf * 13));
      const spots = [[30, 3], [27, 5], [24, 7], [21, 3], [19, 9], [17, 12], [14, 14], [11, 17], [26, 10], [29, 7], [22, 12], [20, 1], [12, 20], [16, 16], [25, 2], [9, 19]];
      for (let i = 0; i < nLeaves; i++) { const [lx, ly] = spots[i]; rect(g, gx + lx - 1, gy + ly, 2, 2, leafCol(mf + (i % 3) * 0.07)); }
      for (const l of leaves) if (l.x > gx && l.x < gx + gw - 1 && l.y > gy && l.y < gy + gh - 1) rect(g, l.x, l.y, 1, 1, l.c);
      if (!sunny || sunAmt < 1) for (const r of rain) if (r.y < 40) { const rx = gx + r.x, ry = gy + r.y; if (rx > gx && rx < gx + gw && ry > gy && ry < gy + gh - 2) { px(g, rx, ry, '#6a7ab0'); px(g, rx - 0.3, ry + 1, '#4a5a90'); } }
      // Blinds: eight slats, thicker as they close.
      const sunEv = evs.find(e => e.kind === 'sun' && e.state === 'live');
      const th = 1 + Math.round((1 - blinds) * 3);
      for (let i = 0; i < 8; i++) { rect(g, gx, gy + i * 4, gw, th, sunny ? '#e8dcc0' : '#8a8494'); rect(g, gx, gy + i * 4 + th - 1, gw, 1, sunny ? '#c8b898' : '#6a6478'); }
      rect(g, gx + gw - 3, gy, 1, gh + 6, '#c8c0a8');
      rect(g, 8, 44, 36, 2, '#4a4458');
      // A sunbeam that creeps toward his face.
      if (sunEv || sunny) {
        const f = sunny ? 0.35 * sunAmt : Math.min(1, (b - sunEv.start) / sunEv.w);
        g.globalAlpha = 0.12 + f * 0.4;
        poly(g, [[gx + 4, gy + 4], [gx + gw, gy + 2], [56, 66], [30, 66]], '#ffd27a');
        g.globalAlpha = 1;
        if (sunEv) { g.globalAlpha = f * 0.6; rect(g, gx, gy, gw, gh, '#ffe6a0'); g.globalAlpha = 1; }
      }
      // Poster: a band flyer with a red bolt.
      rect(g, 54, 10, 22, 28, '#16141c'); rect(g, 55, 11, 20, 26, '#22202a');
      poly(g, [[68, 13], [60, 25], [65, 25], [61, 35], [71, 21], [66, 21], [70, 13]], P.red);
      rect(g, 57, 33, 8, 1, '#9d9da8'); rect(g, 57, 13, 6, 1, '#9d9da8');
      // Calendar (the date is drawn on top at full resolution).
      rect(g, 104, 5, 1, 3, '#9d9da8');
      rect(g, 90, 8, 30, 32, '#e8e0d0'); rect(g, 90, 8, 30, 7, curDay > 30 ? P.orange : P.red);
      rect(g, 91, 39, 29, 1, '#a8a090');
      if (flipT < 1) { const h = Math.round(32 * (1 - flipT)); rect(g, 90, 8, 30, h, '#f4ecdc'); rect(g, 90, 8 + h - 1, 30, 1, '#a8a090'); }
      // His guitar hangs on the wall between the poster and the calendar.
      rect(g, 82, 7, 2, 2, '#9d9da8');
      rect(g, 81, 9, 4, 4, '#2a1a10'); rect(g, 82, 13, 2, 16, '#8a5a34');
      for (let y = 15; y < 28; y += 3) rect(g, 82, y, 2, 1, '#c8b890');
      ellipse(g, 83, 34, 5, 6, '#1a1a22'); ellipse(g, 83, 35, 3, 4, P.red); rect(g, 82, 31, 2, 7, '#1a1a22'); rect(g, 80, 37, 6, 1, '#9d9da8');
      // Nightstand and the alarm clock.
      rect(g, 6, 50, 20, 22, '#4e2c1c'); rect(g, 6, 50, 20, 2, '#7a4a2c'); rect(g, 8, 56, 16, 1, '#2b1710'); rect(g, 15, 58, 2, 1, '#a8703f');
      const al = evs.find(e => e.kind === 'alarm' && e.state === 'live');
      const af = al ? Math.min(1, (b - al.start) / al.w) : 0;
      const shake = al && af > 0.25 ? Math.round(Math.sin(t * 60) * (af > 0.7 ? 1.4 : 0.7)) : 0;
      const cx = 16 + shake, cy = 45 + (slapT > 0 ? 1 : 0);
      ellipse(g, cx - 4, cy - 5, 2, 2, '#c8c0a8'); ellipse(g, cx + 4, cy - 5, 2, 2, '#c8c0a8');
      if (al && af > 0.5) { rect(g, cx - 1 + (Math.sin(t * 50) > 0 ? -2 : 2), cy - 7, 2, 2, '#e8e0c8'); }
      ellipse(g, cx, cy, 5, 5, '#b8302a'); ellipse(g, cx, cy, 4, 4, '#f0e8d0');
      line(g, cx, cy, cx, cy - 3, P.ink); line(g, cx, cy, cx + 2, cy, P.ink);
      rect(g, cx - 4, cy + 4, 1, 2, '#5a1a14'); rect(g, cx + 3, cy + 4, 1, 2, '#5a1a14');
      if (al && af > 0.4) { g.globalAlpha = 0.6; for (const s of [-1, 1]) { line(g, cx + s * 8, cy - 4, cx + s * 10, cy - 6, P.amber); line(g, cx + s * 8, cy, cx + s * 11, cy, P.amber); } g.globalAlpha = 1; }
      // Bed.
      rect(g, 28, 46, 4, 26, '#3a2418'); rect(g, 28, 46, 4, 2, '#5a3a24');
      rect(g, 93, 54, 4, 18, '#3a2418'); rect(g, 93, 54, 4, 2, '#5a3a24');
      rect(g, 31, 66, 63, 6, '#1a1014');
      rect(g, 31, 59, 63, 8, '#cfc6b4'); rect(g, 31, 59, 63, 1, '#e8e0d0');
      rect(g, 31, 54, 13, 6, '#e8e4dc'); rect(g, 31, 59, 13, 1, '#b8b0a0');
    }
    function paintSleeper(b) {
      const g = sg;
      const sunny = b >= OCT, wakeUp = sunny && b > OCT + 3;
      const up = wakeT > 0 || failT >= 0 || wakeUp;
      if (up) {
        // Sitting up in bed, blanket on his legs.
        const s = wakeUp ? ME.pose('sit', 'left') : ME.pose('hurt', 'down');
        g.drawImage(s, 34 + (wakeT > 1.2 ? Math.round(Math.sin(t * 40)) : 0), 37);
      } else {
        const lie = ME.pose('lie');
        const roll = stirT > 0 ? Math.round(Math.sin(t * 30)) : 0;
        g.drawImage(lie, 31 + roll, 46);
      }
      // Blanket over everything below the shoulders; it breathes.
      const br = up ? 0 : (Math.sin(b * Math.PI / 2) > 0.3 ? 1 : 0);
      const top = up ? 56 : 49 - br, x0 = up ? 36 : 45;
      poly(g, [[x0, top], [70, top], [93, 56], [93, 67], [x0, 67]], '#7a1e2a');
      line(g, x0, top, 70, top, '#a83040'); line(g, 70, top, 93, 56, '#a83040');
      rect(g, x0, top, 2, 67 - top, '#a83040');
      for (let x = 54; x < 92; x += 9) { const y0 = x < 70 ? top + 3 : top + 3 + Math.round((x - 70) * (56 - top) / 23); rect(g, x, y0, 1, Math.max(2, 64 - y0), '#5a1420'); }
    }
    function paintProps(b) {
      const g = sg;
      // Phone on its table, cord to the wall jack.
      rect(g, 104, 52, 20, 3, '#5a3a24'); rect(g, 106, 55, 2, 17, '#3a2418'); rect(g, 120, 55, 2, 17, '#3a2418');
      const ph = evs.find(e => e.kind === 'phone' && e.state === 'live');
      const pf = ph ? Math.min(1, (b - ph.start) / ph.w) : 0;
      const jit = ph && pf > 0.3 ? Math.round(Math.sin(t * 70) * (pf > 0.7 ? 1 : 0.6)) : 0;
      const px0 = 109 + jit, py0 = 46;
      poly(g, [[px0, py0 + 6], [px0 + 10, py0 + 6], [px0 + 8, py0 + 1], [px0 + 2, py0 + 1]], '#d8c8a0');
      rect(g, px0 + 3, py0 + 2, 4, 3, '#a89870'); ellipse(g, px0 + 5, py0 + 3, 1, 1, '#5a4a30');
      rect(g, px0, py0 - (ph && pf > 0.5 && Math.sin(t * 40) > 0 ? 1 : 0), 10, 2, '#c8b890');
      rect(g, 125, 60, 2, 3, '#e8e0d0');
      if (phoneOff > 0 || unplugT > 0) { line(g, px0 + 10, py0 + 5, 119, 62, '#2a2a2a'); line(g, 119, 62, 118, 70, '#2a2a2a'); rect(g, 117, 70, 2, 2, '#e8e0d0'); }
      else { line(g, px0 + 10, py0 + 5, 125, 61, '#2a2a2a'); }
      if (ph && pf > 0.35) { g.globalAlpha = 0.7; for (let i = 0; i < 2; i++) { const r = 4 + i * 3 + ((t * 8) % 3); line(g, px0 - r + 4, py0 - r + 2, px0 - r + 2, py0 - r + 4, P.amber); line(g, px0 + 6 + r, py0 - r + 2, px0 + 8 + r, py0 - r + 4, P.amber); } g.globalAlpha = 1; }
      // Ceiling crack and the forming drop.
      for (const e of evs) {
        if (e.kind !== 'drip') continue;
        if (e.state === 'live') {
          const f = Math.min(1, (b - e.start) / e.w);
          line(g, e.x - 3, 3, e.x + 2, 4, '#0e0c18'); line(g, e.x, 3, e.x + 1, 5, '#0e0c18');
          const r = 1 + f * 1.6;
          ellipse(g, e.x, 4 + r, r * 0.8, r, '#8ab0e8'); px(g, e.x - 0.5, 3 + r, P.white);
        }
      }
      for (const dr of drops) {
        if (!dr.land) { rect(g, dr.x - 1, dr.y - 2, 2, 3, '#8ab0e8'); px(g, dr.x - 1, dr.y - 2, P.white); }
        else if (dr.into) { const r = 1 + dr.t * 6; g.globalAlpha = Math.max(0, 1 - dr.t * 1.8); ellipse(g, dr.x, 84, r, 0.6, '#bdeaf4'); g.globalAlpha = 1; }
        else { g.globalAlpha = Math.max(0, 1 - dr.t * 1.5); ellipse(g, dr.x, 89, 4, 1, '#5a7ab0'); g.globalAlpha = 1; }
      }
      // Bucket on the floor.
      g.drawImage(BUCKET, Math.round(bucketX) - 1, 81);
      // The cat.
      if (cat.state !== 'away') {
        const curl = cat.state === 'curl';
        const fr = curl ? CAT[2] : CAT[(t * 6 | 0) % 2];
        const cy = cat.state === 'face' ? 46 : curl ? 51 : 49;
        const cxx = cat.state === 'face' ? 34 : cat.x;
        if (cat.state === 'leave') { g.save(); g.translate(Math.round(cxx) + 14, 0); g.scale(-1, 1); g.drawImage(fr, 0, cy); g.restore(); }
        else g.drawImage(fr, Math.round(cxx), cy);
      }
    }

    inst.draw = function (g) {
      const b = ctx.beat();
      paintRoom(b);
      paintSleeper(b);
      paintProps(b);
      // Darkness deepens through the month; October comes in warm.
      const sunny = b >= OCT;
      const mf = (Math.min(30, curDay) - 1) / 29;
      if (!sunny) { sg.globalAlpha = 0.08 + mf * 0.22; rect(sg, 0, 0, 128, 96, '#05060f'); sg.globalAlpha = 1; }
      else { sg.globalAlpha = Math.min(0.2, (b - OCT) * 0.05); rect(sg, 0, 0, 128, 96, '#ffcc66'); sg.globalAlpha = 1; }
      if (flash > 0) { sg.globalAlpha = flash * 0.12; rect(sg, 0, 0, 128, 96, '#e0e8ff'); sg.globalAlpha = 1; }
      g.imageSmoothingEnabled = false;
      g.drawImage(scn, 0, 0, 128, 96, 0, 13, 256, 192);

      // Calendar text at full resolution.
      const oct = curDay > 30;
      text(g, oct ? 'OCTOBER' : 'SEPTEMBER', 210, 33, P.cream, { align: 'center' });
      if (flipT > 0.5 || prevDay === 0) {
        const n = oct ? 1 : Math.min(30, curDay);
        text(g, String(n), 210, 49, oct ? P.orange : '#2a2028', { align: 'center', scale: 3 });
      }
      // Snores.
      for (const z of zs) { g.globalAlpha = Math.max(0, 1 - z.t / 2.2); text(g, z.t > 1 ? 'Z' : 'z', z.x, z.y, P.ice, { shadow: P.ink }); }
      g.globalAlpha = 1;
      // Prompts: a little window over each live disturbance, a fuse under it.
      for (const e of evs) {
        if (e.state !== 'live') continue;
        const k = KINDS[e.kind], [ax, ay] = anchor(e);
        const f = Math.min(1, (b - e.start) / e.w), late = f > 0.7;
        const bx = Math.round(ax - 9), by = Math.round(ay - 8 + (late ? Math.round(Math.sin(t * 30)) : 0));
        win(g, bx, by, 18, 16, late ? { ramp: RAMP.red } : undefined);
        text(g, k.glyph, ax, by + 5, P.white, { align: 'center' });
        rect(g, bx + 1, by + 17, 16, 3, P.ink);
        rect(g, bx + 2, by + 18, Math.round(14 * (1 - f)), 1, late ? P.red : f > 0.45 ? P.amber : P.lime);
      }
      parts.draw(g); pops.draw(g);

      // HUD.
      const dateStr = curDay > 30 ? 'OCTOBER 1' : b < INTRO ? 'SEPTEMBER' : `SEPT ${Math.min(30, curDay)}`;
      topBar(g, 'SNOOZE', score, dateStr);
      rect(g, 0, 205, W, 19, P.ink); rect(g, 0, 205, W, 1, P.s0);
      text(g, 'SLEEP', 6, 211, P.s3);
      for (let i = 0; i < 3; i++) text(g, 'Z', 40 + i * 9, 211, i < 3 - wakes ? P.ice : P.s1, { shadow: i < 3 - wakes ? P.navy : null });
      text(g, 'STIR', 76, 211, P.s3);
      for (let i = 0; i < 3; i++) rect(g, 100 + i * 6, 212, 4, 5, i < stir ? P.amber : P.s1);
      // Tutorial line: name the new thing on each of the first five days.
      let hint = '';
      if (b < INTRO) hint = 'Sleep until October.';
      else if (curDay <= TUT_DAYS && b < dayStart(curDay) + 7.5) { const k = KINDS[TUT[curDay - 1]]; hint = `NEW: ${k.glyph} ${k.verb}`; }
      else if (curDay > 30) hint = 'The rain stopped.';
      else hint = `CALMED ${calmed}`;
      text(g, hint, W - 6, 211, curDay <= TUT_DAYS && b >= INTRO ? P.amber : P.s3, { align: 'right' });

      // Intro card and the endings.
      if (b < INTRO - 1) {
        const a = Math.min(1, b / 2) * Math.min(1, (INTRO - 1 - b) / 2);
        if (a > 0) { win(g, 58, 92, 140, 34, { alpha: a }); g.globalAlpha = a; text(g, 'SEPTEMBER.', W / 2, 100, P.white, { align: 'center' }); text(g, 'Sleep through the rain.', W / 2, 112, P.s4, { align: 'center' }); g.globalAlpha = 1; }
      }
      if (b >= OCT + 5) {
        const a = Math.min(1, (b - OCT - 5) / 2);
        win(g, 66, 150, 124, 34, { alpha: a }); g.globalAlpha = a;
        text(g, 'OCTOBER 1.', W / 2, 158, P.amber, { align: 'center' });
        text(g, '...morning.', W / 2, 170, P.cream, { align: 'center' });
        g.globalAlpha = 1;
      }
      if (failT >= 0) {
        const a = Math.min(1, failT * 1.5);
        win(g, 62, 150, 132, 34, { alpha: a, ramp: RAMP.red }); g.globalAlpha = a;
        text(g, 'WIDE AWAKE.', W / 2, 158, P.white, { align: 'center' });
        text(g, `It's still September.`, W / 2, 170, P.cream, { align: 'center' });
        g.globalAlpha = 1;
      }
    };

    // Bot: waits a beat or so, then calms the oldest live thing; never presses blind.
    inst.auto = function () {
      const b = ctx.beat();
      if (frame - botFrame < 2) return [];
      const l = live().sort((a, c) => a.start - c.start);
      for (const e of l) {
        if ((b - e.start) / e.w >= e.botAt) { botFrame = frame; return [KINDS[e.kind].btn]; }
      }
      return [];
    };
    return inst;
  },
};
