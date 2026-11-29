// LETTERBOMB / RETURN TO SENDER: a bullet-hell made of a goodbye letter.
// Whatsername's envelope sits at the top of the screen and bursts open; its words fly at you
// as glyphs. Steer a small heart through them: aimed bursts, spirals, walls of words with a
// gap, a rain of commas, a ring that closes in when the band drops out. Hold B to focus
// (slow, and the tiny hitbox shows). Grazing letters scores. Three hearts. Survive to the end
// and the envelope seals itself and rides off on the night bus.
import { W, H, P, rect, line, ellipse, ring, poly, mix, canvas } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, hearts, Pops, Particles, banner } from '../hud.js';
import { HEART } from '../sprites.js';
import { KIT } from '../songs.js';

const BPM = 170, BARS = 64, END = BARS * 4;
const ENV_X = 128, ENV_Y = 34, MOUTH_Y = 46;
const PX0 = 6, PX1 = W - 6, PY0 = 60, PY1 = H - 8;
// Sections, by bar.
const SECT = [
  [0, 'in', 'A LETTER, LEFT ON THE MATTRESS.'],
  [4, 'A', 'IT SAYS SHE TOOK THE NIGHT BUS.'],
  [12, 'B', "IT SAYS SHE'S SORRY. MOSTLY."],
  [20, 'C', 'IT SAYS GOODBYE. A LOT.'],
  [28, 'D', 'THE INK IS RUNNING.'],
  [36, 'A2', "IT SAYS JIMMY ISN'T REAL."],
  [44, 'E', 'P.S.'],
  [48, 'F', "DON'T COME AFTER ME."],
  [60, 'out', 'RETURN TO SENDER.'],
];
const sectAt = bar => { let s = SECT[0]; for (const x of SECT) if (bar >= x[0]) s = x; return s; };

// ----------------------------------------------------------------- the song
// D minor, 170 BPM: palm-muted punk chug, a shouted square-wave lead doubled an octave down
// like a gang of girls on a corner, the band dropping out to drums before the last chorus.
const VERSE = "1' . 1' . 1' . 7 . 1' - - - . . . . | 6 . 6 . 6 . 5 . 6 - - - . . . . | 4 . 4 . 5 . 6 . 7 - 6 - 5 - . . | 5 - - - - - - - . . . . . . . . | 1' . 1' . 1' . 7 . 1' - - - 3' - . . | 2' . 2' . 1' . 7 . 6 - - - . . . . | 4 . 5 . 6 . 7 . 1' - 7 - 6 - 5 - | 5 - - - #7 - - - 5 - - - . . . .";
const CHORUS = "3' - - - 3' - 2' - 1' - - - 7 - - - | 1' - - - 2' - 3' - 4' - - - 3' - - - | 3' - - - 3' - 2' - 1' - - - 7 - 6 - | 5 - - - - - - - #7 - - - - - - - | 3' - - - 3' - 2' - 1' - - - 7 - - - | 1' - - - 2' - 3' - 5' - - - 4' - 3' - | 2' - - - 1' - 7 - 1' - - - 2' - - - | #7 - - - - - - - . . . . . . . .";
const music = {
  title: 'Return to Sender', bpm: BPM, key: 'D', mode: 'minor',
  ins: { lead: 'sqLead', lead2: 'sqThin', bass: 'bassP', pad: 'strings' },
  oct: { lead: 5, lead2: 4, bass: 2, gtr: 2, pad: 3 },
  vol: { lead2: 0.7, pad: 0.5 },
  parts: {
    in: { chords: '1 1 1 1', gtr: 'm.m.m.m.m.m.m.m.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x...x...x...x...', h: 'x.x.x.x.x.x.x.x.', S: '............x.x.' } },
    A: { chords: '1 1 6 7 | 1 1 4 5', gtr: 'x.m.m.x.m.m.x.m.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk2, lead: VERSE, lead2: VERSE },
    B: { chords: '6 7 1 1 | 6 7 5M 5M', gtr: 'X-x.x.x.X-x.x.x.', bass: 'R.R.R.R.R.R.R.R.', pad: true, drums: { ...KIT.drive, y: 'x...............' }, lead: CHORUS, lead2: CHORUS },
    C: { chords: '1 1 6 7 | 1 1 4 5', gtr: 'o-------x.m.x.m.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk, lead: VERSE },
    D: { chords: '6 7 1 1 | 6 7 5M 5M', gtr: 'X-x.x.x.X-x.x.x.', bass: 'R.R.R.R.R.R.R.R.', pad: true, drums: { ...KIT.drive, y: 'x...............' }, lead: CHORUS, lead2: CHORUS },
    A2: { chords: '1 1 6 7 | 1 1 4 5', gtr: 'x.m.m.x.m.m.x.m.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk2, lead: VERSE, lead2: VERSE },
    E: { bars: 4, drums: { B: 'x.......x.......', S: '....x.......x...', T: '..x.......x...x.', M: '..........x.....' } },
    F: { chords: '6 7 1 1 | 6 7 5M 5M | 6 7 1 1', gtr: 'X-x.x.x.X-x.x.x.', bass: 'R.R.R.R.R.R.R.R.', pad: true, drums: { ...KIT.drive, y: 'x.......x.......' }, lead: CHORUS, lead2: CHORUS },
    out: { chords: '1 1 1 1', gtr: 'x---------------', bass: 'R---------------', drums: { B: 'x...............', y: 'x...............' } },
  },
  order: ['in', 'A', 'B', 'C', 'D', 'A2', 'E', 'F', 'out'], loop: 0,
};

// ----------------------------------------------------------------- glyph bullets
const PUNCT = ',.\'';
const glyphs = new Map();
// Punctuation is drawn double size so a comma reads as a bullet.
function glyph(ch, col) {
  const k = ch + col;
  let c = glyphs.get(k);
  if (!c) {
    const s = PUNCT.includes(ch) ? 2 : 1;
    const w = Math.max(1, measure(ch, s));
    const [cv, cg] = canvas(w + 2 * s, 9 * s);
    text(cg, ch, s, s, col, { outline: P.ink, scale: s });
    // Centre on the inked pixels, so a comma's hit point is where the comma is.
    const d = cg.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    for (let yy = 0; yy < cv.height; yy++) for (let xx = 0; xx < cv.width; xx++) if (d[(yy * cv.width + xx) * 4 + 3] > 0) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
    c = { cv, ox: x1 >= 0 ? (x0 + x1 + 1) / 2 : cv.width / 2, oy: y1 >= 0 ? (y0 + y1 + 1) / 2 : cv.height / 2 };
    glyphs.set(k, c);
  }
  return c;
}
const COL = { aim: P.amber, spiral: P.pink, wall: P.cream, rain: P.cyan, ring: P.red, word: P.white };

// ----------------------------------------------------------------- set pieces
function drawEnvelope(g, x, y, open, s = 1, pulse = 0) {
  const w = Math.round(56 * s + pulse * 2), h = Math.round(34 * s + pulse);
  const x0 = Math.round(x - w / 2), y0 = Math.round(y - h / 2);
  // Open flap behind the body, pointing up.
  if (open > 0) {
    const fy = y0 - Math.round(18 * s * open);
    poly(g, [[x0 - 1, y0], [x0 + w + 1, y0], [x, fy - 1]], P.ink);
    poly(g, [[x0 + 1, y0], [x0 + w - 1, y0], [x, fy + 1]], mix(P.cream, P.tan, 0.5));
    rect(g, x0 + 2, y0, w - 4, 4, P.brown1); // the dark inside
  }
  rect(g, x0 - 1, y0 - 1, w + 2, h + 2, P.ink);
  rect(g, x0, y0, w, h, P.cream);
  rect(g, x0, y0 + h - 2, w, 2, P.tan);
  // Fold lines from the bottom corners.
  line(g, x0, y0 + h - 1, x - 2, y0 + h * 0.45, mix(P.cream, P.tan, 0.7));
  line(g, x0 + w - 1, y0 + h - 1, x + 2, y0 + h * 0.45, mix(P.cream, P.tan, 0.7));
  if (open <= 0) {
    // Closed flap and a heart seal.
    poly(g, [[x0, y0], [x0 + w, y0], [x, y0 + h * 0.58]], mix(P.cream, P.tan, 0.35));
    line(g, x0, y0, x, y0 + h * 0.58, P.tan); line(g, x0 + w - 1, y0, x, y0 + h * 0.58, P.tan);
    g.drawImage(HEART, Math.round(x - 4), Math.round(y0 + h * 0.58 - 5));
  }
}
function drawBus(g, x, y) {
  x = Math.round(x); y = Math.round(y);
  rect(g, x - 1, y - 1, 66, 25, P.ink);
  rect(g, x, y, 64, 23, P.cream); rect(g, x, y + 12, 64, 8, P.red); rect(g, x, y, 64, 2, P.white);
  for (let i = 0; i < 6; i++) { rect(g, x + 4 + i * 10, y + 3, 8, 7, P.navy); rect(g, x + 4 + i * 10, y + 3, 8, 2, P.cyan); }
  rect(g, x + 58, y + 3, 4, 16, P.navy);
  text(g, 'NIGHT BUS', x + 6, y + 13, P.cream);
  ellipse(g, x + 13, y + 23, 5, 5, P.ink); ellipse(g, x + 13, y + 23, 2, 2, P.s2);
  ellipse(g, x + 51, y + 23, 5, 5, P.ink); ellipse(g, x + 51, y + 23, 2, 2, P.s2);
}

export default {
  id: 'letterbomb', track: 10, name: 'Letterbomb', title: 'Return to Sender',
  blurb: 'You wake up to an envelope on the mattress, and the squat is very quiet. She is gone. The letter does not go down easy: its words come at you one at a time.',
  how: ['D-PAD: STEER', 'Ⓑ HOLD: FOCUS', 'BRUSH PAST: GRAZE', 'SURVIVE THE LETTER'],
  par: [2000, 4500, 7000, 10500], exp: 170,
  music, restartSong: true,
  make(ctx) {
    const I = ctx.I;
    const pops = Pops(), parts = Particles();
    let bullets = [], walls = [], ringSet = null;
    let x = 128, y = 190, lives = 3, inv = 0, hits = 0, grazes = 0, score = 0, t = 0, ended = false;
    let lastQ = -1, spiralB = 0, spiralA = 0, wordI = 0, gapX = 128, flash = 0, grazeSnd = 0, sectShown = -1, sectT = 0;
    let botDir = [0, 0], cleared = 0, botWait = 0, botLast = [], pick = null;
    const rnd = ctx.rng;
    const nextCh = word => { const ch = word[wordI++ % word.length]; return ch === ' ' ? nextCh(word) : ch; };

    function add(bx, by, vx, vy, ch, kind, o = {}) {
      const p = PUNCT.includes(ch);
      bullets.push({ x: bx, y: by, vx, vy, ax: o.ax || 0, ay: o.ay || 0, ch, col: o.col || COL[kind], r: p ? 2.0 : 2.4, kind, grazed: false, age: 0, wall: o.wall });
    }
    const aimAt = (bx, by) => Math.atan2(y - by, x - bx);
    function fan(n, spread, speed, word, kind = 'aim') {
      const a0 = aimAt(ENV_X, MOUTH_Y);
      for (let i = 0; i < n; i++) { const a = a0 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0); add(ENV_X, MOUTH_Y, Math.cos(a) * speed, Math.sin(a) * speed, nextCh(word), kind); }
    }
    // A whole word flying as a group: letters side by side along the direction of travel's normal.
    function wordShot(word, speed) {
      const a = aimAt(ENV_X, MOUTH_Y), nx = Math.sin(a), ny = -Math.cos(a);
      const n = word.length;
      for (let i = 0; i < n; i++) { const off = (i - (n - 1) / 2) * 7; add(ENV_X + nx * off, MOUTH_Y + ny * off, Math.cos(a) * speed, Math.sin(a) * speed, word[i], 'word'); }
    }
    // A wall of letters with a gap: down the screen (row) or across it (column).
    function row(speed, gapW = 3) {
      gapX = Math.max(34, Math.min(W - 34, gapX + (rnd() - 0.5) * 80));
      const id = { kind: 'row', gap: gapX, pos: 46, v: speed };
      walls.push(id);
      const word = 'GOODBYE ';
      let k = 0;
      for (let bx = 8; bx <= W - 8; bx += 8) {
        if (Math.abs(bx - gapX) < gapW * 4.5) continue;
        const ch = word[k++ % word.length];
        add(bx, 46, 0, speed, ch === ' ' ? '-' : ch, 'wall', { wall: id });
      }
    }
    function column(fromLeft, speed) {
      const gy = PY0 + 20 + rnd() * (PY1 - PY0 - 40);
      const id = { kind: 'col', gap: gy, pos: fromLeft ? -4 : W + 4, v: fromLeft ? speed : -speed };
      walls.push(id);
      const word = 'LEAVING ';
      let k = 0;
      for (let by = 40; by <= H; by += 9) {
        if (Math.abs(by - gy) < 14) continue;
        const ch = word[k++ % word.length];
        add(id.pos, by, id.v, 0, ch === ' ' ? '|' : ch, 'wall', { wall: id });
      }
    }
    function spiral(arms, speed, step, word, dir = 1, second = false) {
      let a0;
      if (second) a0 = spiralB += step * dir; else a0 = spiralA += step * dir;
      for (let i = 0; i < arms; i++) { const a = a0 + i * Math.PI * 2 / arms; add(ENV_X, MOUTH_Y, Math.cos(a) * speed, Math.sin(a) * speed, nextCh(word), 'spiral'); }
    }
    function rain(n) {
      for (let i = 0; i < n; i++) add(8 + rnd() * (W - 16), 40, (rnd() - 0.5) * 18, 58 + rnd() * 32, PUNCT[(rnd() * 3) | 0], 'rain');
    }
    function startRing() {
      const n = 30, word = 'GOODBYE';
      ringSet = { cx: 128, cy: 132, r: 110, a: 0, list: [] };
      const gap1 = rnd() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        const d1 = Math.abs(((a - gap1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), d2 = Math.abs(((a - gap1 + Math.PI * 2) % (Math.PI * 2)) - Math.PI);
        if (d1 < 0.32 || d2 < 0.32) continue;
        const b = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, ch: word[i % word.length], col: COL.ring, r: 2.6, kind: 'ring', grazed: false, age: 0, ra: a };
        ringSet.list.push(b); bullets.push(b);
      }
    }
    function burstRing() {
      if (!ringSet) return;
      for (const b of ringSet.list) { const a = Math.atan2(b.y - ringSet.cy, b.x - ringSet.cx); b.kind = 'spiral'; b.vx = Math.cos(a) * 78; b.vy = Math.sin(a) * 78; }
      ringSet = null; ctx.sfx('boom'); ctx.shake(3);
    }

    // One sixteenth-note tick of the letter: what gets fired, by section.
    function tick(q) {
      const bar = Math.floor(q / 16), s = q % 16, beat = s % 4 === 0, sec = sectAt(bar)[1];
      if (sec === 'in') {
        if (bar >= 2 && beat && bar < 3) fan(1, 0, 52, 'RAED'); // fired backwards so it reads DEAR top-down
        if (bar === 3 && s === 0) { ctx.sfx('whoosh'); flash = 0.4; }
        if (bar === 3 && (s === 8 || s === 12)) fan(3, 0.5, 58, 'HI');
      } else if (sec === 'A') {
        if (beat) fan(3, 0.5, 66, 'NO BUS BYE');
        if (s === 0 && bar % 2 === 1) wordShot('BYE', 84);
        if (bar >= 8 && s % 4 === 2) add(16 + rnd() * (W - 32), 42, 0, 52, nextCh('BUSBYE'), 'rain', { col: P.amber });
      } else if (sec === 'B') {
        spiral(2, 54, 0.27, 'SORRY', bar < 16 ? 1 : -1);
        if (s === 8 && bar % 2 === 0) fan(1, 0, 82, 'NO');
      } else if (sec === 'C') {
        if (bar < 24) { if (s === 0 || (s === 8 && bar % 2 === 1)) row(44, 4); }
        else { if (s === 0 && bar % 2 === 0) column(bar % 4 === 0, 46); if (s === 8) fan(2, 0.4, 70, 'BYE'); }
      } else if (sec === 'D') {
        rain(rnd() < 0.25 ? 2 : 1);
        if (s === 0 && bar % 1 === 0) wordShot('NO', 80);
      } else if (sec === 'A2') {
        if (s % 2 === 0) spiral(3, 46, 0.33, 'NOT REAL');
        if (s === 0 && bar % 2 === 1) row(38, 4);
      } else if (sec === 'E') {
        if (bar === 44 && s === 0) startRing();
        if (bar === 45 && s === 0) pick = { x: ENV_X, y: MOUTH_Y + 6, t: 0 };
        if (beat && s === 4) { const a = aimAt(ENV_X, MOUTH_Y); add(ENV_X, MOUTH_Y, Math.cos(a) * 40, Math.sin(a) * 40, '.', 'rain'); }
      } else if (sec === 'F') {
        if (bar === 48 && s === 0) burstRing();
        const hard = bar >= 56;
        if (hard || s % 2 === 0) { spiral(1, 58, 0.31, 'GOODBYE', 1); spiral(1, 58, 0.31, 'GOODBYE', -1, true); }
        if (hard ? beat && s !== 0 : s === 4 || s === 12) fan(3, 0.55, 74, 'NO');
        if (s === 0 && bar % 4 === 1) row(44, 4);
      } else if (sec === 'out') {
        if (bar === 60 && s === 0) {
          for (const b of bullets) parts.burst(b.x, b.y, 2, [P.pink, P.red, P.cream], 40, 0.7, 30);
          cleared = bullets.length; bullets = []; walls = []; ringSet = null; flash = 0.6; ctx.sfx('heal');
          score += cleared * 2; if (cleared) pops.add('+' + cleared * 2, x, y - 12, P.lime, 1.2);
        }
      }
    }

    function hurt() {
      lives--; hits++; inv = 2.0; ctx.shake(5); ctx.flash(0.35); ctx.sfx('hurt');
      parts.burst(x, y, 16, [P.red, P.pink, P.white], 90, 0.6, 40);
      // Mercy: the letters closest to you crumple.
      bullets = bullets.filter(b => { const d = Math.hypot(b.x - x, b.y - y); if (d < 34 && b.kind !== 'ring') { parts.burst(b.x, b.y, 2, [P.cream], 30, 0.4, 30); return false; } return true; });
      if (lives <= 0) {
        ended = true;
        inst.result = { win: false, score, lines: ['The letter got through.', `GRAZES ${grazes}`, `MADE IT TO BAR ${Math.floor(ctx.beat() / 4) + 1} OF ${BARS}`] };
      }
    }

    const inst = {
      result: null,
      update(dt) {
        t += dt;
        const b = ctx.beat();
        // Fire everything due since last frame, on the sixteenths of the song.
        const q = Math.floor(b * 4);
        if (q > lastQ) { for (let k = Math.max(0, lastQ + 1); k <= q && k < END * 4; k++) tick(k); lastQ = q; }
        const bar = Math.floor(b / 4), si = SECT.indexOf(sectAt(bar));
        if (si !== sectShown) { sectShown = si; sectT = 0; }
        sectT += dt;
        // Move the heart.
        const focus = I.down('b');
        let [ax, ay] = I.axis();
        const len = Math.hypot(ax, ay) || 1;
        const sp = focus ? 50 : 112;
        x = Math.max(PX0, Math.min(PX1, x + ax / len * sp * dt));
        y = Math.max(PY0, Math.min(PY1, y + ay / len * sp * dt));
        if (inv > 0) inv -= dt;
        if (pick) {
          pick.t += dt; pick.y += 26 * dt; pick.x = ENV_X + Math.sin(pick.t * 1.6) * 60;
          if (Math.hypot(pick.x - x, pick.y - y) < 9) {
            if (lives < 3) { lives++; pops.add('+1 ♥', x, y - 12, P.pink, 1.2); } else { score += 500; pops.add('+500', x, y - 12, P.pink, 1.2); }
            ctx.sfx('heart'); parts.burst(x, y, 12, [P.pink, P.red, P.white], 60, 0.6, 20); pick = null;
          } else if (pick.y > H + 10) pick = null;
        }
        // The ring in the drop: rotates and closes in.
        if (ringSet) {
          ringSet.a += dt * 0.32;
          ringSet.r = Math.max(24, ringSet.r - dt * 14.5);
          for (const r of ringSet.list) {
            const nx = ringSet.cx + Math.cos(r.ra + ringSet.a) * ringSet.r, ny = ringSet.cy + Math.sin(r.ra + ringSet.a) * ringSet.r;
            if (r.age > 0) { r.vx = (nx - r.x) / dt; r.vy = (ny - r.y) / dt; }
            r.x = nx; r.y = ny;
          }
        }
        // Move letters, graze, collide.
        grazeSnd -= dt;
        for (const bl of bullets) {
          bl.age += dt;
          if (bl.kind !== 'ring') { bl.vx += bl.ax * dt; bl.vy += bl.ay * dt; bl.x += bl.vx * dt; bl.y += bl.vy * dt; }
          const d = Math.hypot(bl.x - x, bl.y - y);
          if (d < bl.r + 1.5 && inv <= 0 && !ended) { hurt(); break; }
          if (!bl.grazed && d < bl.r + 10) {
            bl.grazed = true; grazes++; score += focus ? 25 : 20;
            parts.burst(bl.x, bl.y, 2, [P.white, P.gold3], 25, 0.25, 0);
            if (grazeSnd <= 0) { ctx.A.noteNow('sqThin', 96 + (grazes % 3) * 2, 0.02, 0.35); grazeSnd = 0.06; }
          }
        }
        bullets = bullets.filter(bl => bl.kind === 'ring' || (bl.x > -20 && bl.x < W + 20 && bl.y > -20 && bl.y < H + 20 && bl.age < 25));
        for (const w of walls) w.pos += w.v * dt;
        walls = walls.filter(w => w.kind === 'row' ? w.pos < H + 10 : w.pos > -10 && w.pos < W + 10);
        if (flash > 0) flash -= dt;
        pops.update(dt); parts.update(dt);
        // Survival points on every beat.
        if (!ended && Math.floor(b) > Math.floor(b - dt / (60 / BPM)) && b < END - 16) score += 5;
        if (!ended && b >= END) {
          ended = true;
          const nohit = hits === 0 ? 3000 : 0;
          score += lives * 1000 + nohit;
          inst.result = { win: true, score, lines: [`GRAZES ${grazes}`, `HEARTS LEFT ${lives} x 1000`, nohit ? 'NO-HIT BONUS +3000' : `HITS TAKEN ${hits}`, `LETTERS CLEARED ${cleared}`, 'She is on the bus.'] };
        }
      },
      draw(g) {
        const b = ctx.beat(), bar = Math.floor(b / 4), sec = sectAt(bar)[1];
        // The letter paper, dark: ruled lines drifting down, a red margin.
        const drop = sec === 'E';
        rect(g, 0, 0, W, H, drop ? P.ink : '#0c0e22');
        const off = (b * 3) % 12;
        const kick = (b % 1) < 0.12 && drop ? 0.4 : 0;
        for (let ly = -12 + off; ly < H; ly += 12) rect(g, 0, Math.round(ly), W, 1, mix(drop ? P.ink : '#0c0e22', P.indigo, 0.45 + kick));
        rect(g, 22, 0, 1, H, mix('#0c0e22', P.red, 0.45));
        // A faint vignette of her handwriting: scribble marks in the margin.
        for (let i = 0; i < 6; i++) { const yy = ((i * 41 + b * 3) % (H + 20)) - 10; rect(g, 6, Math.round(yy), 10, 1, '#1c1e3a'); rect(g, 8, Math.round(yy) + 3, 7, 1, '#1c1e3a'); }

        // The envelope, then the bus at the end.
        let ex = ENV_X, ey = ENV_Y, es = 1, open = Math.max(0, Math.min(1, (b - 11) / 1));
        const pulse = (b % 1) < 0.15 && sec !== 'out' && open >= 1 ? 1 : 0;
        if (b < 4) ey = ENV_Y - 50 + Math.min(1, b / 3) * 50;
        let busX = -80;
        if (sec === 'out') {
          const k = b - 240; // 0..16 beats
          open = Math.max(0, 1 - k / 2);
          busX = k < 6 ? -70 + (k / 6) * 230 : k < 11 ? 160 : 160 + (k - 11) * 30;
          if (k > 4) { const f = Math.min(1, (k - 4) / 5), tx = busX + 34, ty = 188; ex = ENV_X + (tx - ENV_X) * f; ey = ENV_Y + (ty - ENV_Y) * f - Math.sin(f * Math.PI) * 30; es = 1 - f * 0.75; }
          if (k > 9.5) es = 0;
          // The road.
          rect(g, 0, 210, W, 14, P.asph1); for (let rx = (k * 20) % 24; rx < W; rx += 24) rect(g, rx, 216, 10, 1, P.amber);
          drawBus(g, busX, 188);
        }
        if (es > 0) drawEnvelope(g, ex, ey, open, es, pulse);
        if (sec !== 'out' && open > 0 && open < 1) parts.burst(ENV_X, MOUTH_Y, 1, [P.cream], 40, 0.5, 30);

        // Letters.
        for (const bl of bullets) {
          const gl = glyph(bl.ch, bl.col);
          g.drawImage(gl.cv, Math.round(bl.x - gl.ox), Math.round(bl.y - gl.oy));
        }
        if (pick) {
          const k = (Math.sin(t * 10) + 1) / 2;
          ring(g, pick.x, pick.y, 7 + k * 2, mix(P.pink, P.white, k));
          g.drawImage(HEART, Math.round(pick.x - 4.5), Math.round(pick.y - 4.5));
        }
        parts.draw(g);
        // The heart.
        if (!(inv > 0 && ((t * 20) | 0) % 2)) {
          if (!ended || inst.result.win) g.drawImage(HEART, Math.round(x - 4.5), Math.round(y - 4.5));
        }
        if (I.down('b') && !ended) {
          ring(g, x, y, 10, mix(P.ink, P.white, 0.25 + 0.15 * Math.sin(t * 12)));
          rect(g, Math.round(x) - 2, Math.round(y) - 2, 4, 4, P.ink); rect(g, Math.round(x) - 1, Math.round(y) - 1, 2, 2, P.white);
        }
        pops.draw(g);
        if (flash > 0) { g.globalAlpha = Math.min(0.6, flash); rect(g, 0, 0, W, H, P.cream); g.globalAlpha = 1; }

        // The letter, read aloud: one line per section.
        const st = sectAt(bar);
        if (sectT < 3.2 && !ended) {
          const a = Math.min(1, sectT * 4) * Math.min(1, (3.2 - sectT) * 2);
          g.globalAlpha = a;
          const w = measure(st[2]) + 14;
          rect(g, W / 2 - w / 2, 54, w, 13, P.ink); rect(g, W / 2 - w / 2, 54, w, 1, P.red);
          text(g, st[2], W / 2, 57, st[1] === 'E' ? P.pink : P.cream, { align: 'center' });
          g.globalAlpha = 1;
        }
        topBar(g, 'RETURN TO SENDER', score, 'GRAZE ' + grazes);
        hearts(g, lives, 3, 4, 16);
        // Progress: how much letter is left.
        rect(g, 0, 12, Math.round(W * Math.min(1, b / END)), 1, P.red);
        if (b < 6 && !ended) { const a = Math.min(1, (6 - b) / 2); g.globalAlpha = a; text(g, 'Ⓑ HOLD TO FOCUS', W / 2, 150, P.s3, { align: 'center', shadow: P.ink }); g.globalAlpha = 1; }
      },
      // The bot: try 17 moves, look ahead half a second, take the safest; walls pull it to their gap.
      // (window.__lbSkill < 1 makes it a slower, short-sighted player, for tuning.)
      auto() {
        const skill = window.__lbSkill ?? 1;
        if (skill < 1 && (botWait = (botWait || 0) - 1) > 0) return botLast;
        const T = skill < 1 ? [0.06, 0.13, 0.2] : [0.06, 0.13, 0.22, 0.32, 0.45], dirs = [[0, 0]];
        for (let i = 0; i < 8; i++) dirs.push([Math.round(Math.cos(i * Math.PI / 4) * 100) / 100, Math.round(Math.sin(i * Math.PI / 4) * 100) / 100]);
        const b = ctx.beat(), sec = sectAt(Math.floor(b / 4))[1];
        const home = sec === 'E' ? [128, 132] : sec === 'C' || sec === 'D' ? [128, 196] : [128, 186];
        const near = bullets.filter(bl => Math.abs(bl.x - x) < 90 && Math.abs(bl.y - y) < 90);
        let best = null, bc = 1e18;
        for (const foc of [false, true]) for (const [dx, dy] of dirs) {
          if (foc && dx === 0 && dy === 0) continue;
          const sp = foc ? 50 : 112, l = Math.hypot(dx, dy) || 1;
          let c = 0;
          for (const tt of T) {
            const px = Math.max(PX0, Math.min(PX1, x + dx / l * sp * tt)), py = Math.max(PY0, Math.min(PY1, y + dy / l * sp * tt));
            const wgt = 1.4 - tt;
            for (const bl of near) {
              const bx = bl.x + bl.vx * tt + 0.5 * bl.ax * tt * tt, by = bl.y + bl.vy * tt + 0.5 * bl.ay * tt * tt;
              const d = Math.hypot(bx - px, by - py);
              if (d < bl.r + 4) c += 4000 * wgt;
              else if (d < 13) c += (13 - d) * (13 - d) * 1.2 * wgt;
            }
            if (tt === T[T.length - 1]) {
              c += Math.hypot(px - home[0], py - home[1]) * 0.25;
              for (const w of walls) {
                if (w.kind === 'row' && w.pos < py && w.pos > py - 150) c += Math.abs(px - w.gap) * 3;
                if (w.kind === 'col' && Math.abs(w.pos - px) < 150 && Math.sign(px - w.pos) === Math.sign(w.v)) c += Math.abs(py - w.gap) * 3;
              }
              if (pick && pick.y < py + 40) c += Math.hypot(px - pick.x, py - pick.y) * 0.6;
              if (sec === 'E' && ringSet) { const rd = Math.hypot(px - ringSet.cx, py - ringSet.cy); if (rd > ringSet.r - 14) c += (rd - ringSet.r + 14) * 40; }
              if (px <= PX0 + 2 || px >= PX1 - 2 || py <= PY0 + 2 || py >= PY1 - 2) c += 300;
            }
          }
          if (dx === botDir[0] && dy === botDir[1]) c -= 2;
          if (c < bc) { bc = c; best = [dx, dy, foc]; }
        }
        botDir = [best[0], best[1]];
        const out = [];
        if (best[0] > 0.3) out.push('right'); if (best[0] < -0.3) out.push('left');
        if (best[1] > 0.3) out.push('down'); if (best[1] < -0.3) out.push('up');
        if (best[2]) out.push('b');
        if (skill < 1) { botWait = Math.round(2 + (1 - skill) * 14); botLast = out; }
        return out;
      },
    };
    return inst;
  },
};
