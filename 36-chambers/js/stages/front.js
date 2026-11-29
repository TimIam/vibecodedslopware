// Track 3, "Clan in da Front": FRONT OF THE STAGE. A push puzzle on a club stage seen from
// above at a slight angle: shove every speaker cabinet onto its taped X at the front of the stage
// before the doors open. Cabinets only push, never pull. Ⓑ undoes a step, holding Ⓐ resets.
//   Chamber 1: two cabinets.  Chamber 2: three.  Chamber 3: four, in a tighter room.
// Every level was checked with the solver below, which also drives the test bot.
import { W, H, P, rect, px, line, poly, ellipse, ring, mix, bake } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { Pops, Particles, banner, beatLamp } from '../hud.js';

// '#' wall, '.' tape mark, '$' cabinet, '*' cabinet on a mark, '@' you.
const LEVELS = [
  { time: 120, rows: ['##########', '#    #   #', '#  $   $ #', '## # @   #', '#    ## ##', '#  .   . #', '##########'] },
  { time: 180, rows: ['###########', '#   #   # #', '# $   $   #', '#  ### #  #', '# $  @    #', '##  #  #  #', '# .  . .  #', '###########'] },
  { time: 240, rows: ['#########', '#  #    #', '# $$  $ #', '#   ##  #', '## $  @ #', '#  # #  #', '#. . .. #', '#########'] },
];
const T = 16, SLIDE = 0.09, RESET_HOLD = 0.8;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const ME = FIGHTERS.disciple, K = 0.45;

function parse(rows) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const wall = new Set(), goal = new Set(), crates = []; let player = -1;
  rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const c = r[x] || '#', i = y * w + x;
      if (c === '#') wall.add(i);
      if (c === '.' || c === '*' || c === '+') goal.add(i);
      if (c === '$' || c === '*') crates.push(i);
      if (c === '@' || c === '+') player = i;
    }
  });
  return { w, h, wall, goal, crates, player };
}

// Squares a cabinet can still reach a mark from (found by pulling back from every mark).
function liveSquares(L) {
  const { w, h, wall, goal } = L, D = [-w, w, -1, 1];
  const floor = i => i >= 0 && i < w * h && !wall.has(i);
  const live = new Set(goal), q = [...goal];
  while (q.length) { const s = q.pop(); for (const d of D) { const a = s - d, b = s - 2 * d; if (floor(a) && floor(b) && !live.has(a)) { live.add(a); q.push(a); } } }
  return live;
}

// Breadth-first search over pushes. Returns a list of steps (grid deltas) or null.
function solve(L, crates0, player0, live, limit = 300000) {
  const { w, h, wall, goal } = L, D = [-w, w, -1, 1];
  const floor = i => i >= 0 && i < w * h && !wall.has(i);
  const reach = (p, cs) => { const seen = new Set([p]), st = [p]; while (st.length) { const s = st.pop(); for (const d of D) { const n = s + d; if (floor(n) && !cs.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } } } return seen; };
  const minOf = s => { let m = 1e9; for (const v of s) if (v < m) m = v; return m; };
  const startC = [...crates0].sort((a, b) => a - b);
  if (startC.every(x => goal.has(x))) return [];
  const k0 = minOf(reach(player0, new Set(startC))) + ':' + startC.join(',');
  const prev = new Map([[k0, null]]);
  let frontier = [{ cs: startC, p: player0, k: k0 }], found = null, n = 0;
  outer: while (frontier.length) {
    const next = [];
    for (const st of frontier) {
      const cset = new Set(st.cs), R = reach(st.p, cset);
      for (const c of st.cs) for (const d of D) {
        const from = c - d, to = c + d;
        if (!R.has(from) || !floor(to) || cset.has(to) || !live.has(to)) continue;
        const ncs = st.cs.map(x => x === c ? to : x).sort((a, b) => a - b);
        const k = minOf(reach(c, new Set(ncs))) + ':' + ncs.join(',');
        if (prev.has(k)) continue;
        prev.set(k, { k: st.k, from, d, c });
        if (++n > limit) return null;
        const ns = { cs: ncs, p: c, k };
        if (ncs.every(x => goal.has(x))) { found = ns; break outer; }
        next.push(ns);
      }
    }
    frontier = next;
  }
  if (!found) return null;
  const pushes = [];
  for (let k = found.k; prev.get(k); k = prev.get(k).k) pushes.push(prev.get(k));
  pushes.reverse();
  const moves = []; let p = player0; const cs = new Set(startC);
  const path = (a, b) => {
    if (a === b) return [];
    const par = new Map([[a, -1]]), q = [a];
    while (q.length) {
      const s = q.shift();
      for (const d of D) {
        const nn = s + d;
        if (!floor(nn) || cs.has(nn) || par.has(nn)) continue;
        par.set(nn, s);
        if (nn === b) { const out = []; for (let x = b; x !== a; x = par.get(x)) out.push(x - par.get(x)); return out.reverse(); }
        q.push(nn);
      }
    }
    return [];
  };
  for (const e of pushes) { moves.push(...path(p, e.from), e.d); cs.delete(e.c); cs.add(e.c + e.d); p = e.c; }
  return moves;
}

// ----------------------------------------------------------------- art
const wallKind = (x, y, L) => {
  if (y === 0) return 'back';
  if (y === L.h - 1) return 'lip';
  if (x === 0 || x === L.w - 1) return 'curtain';
  return ['amp', 'case', 'drum'][(x * 7 + y * 13) % 3];
};
// Raised props are 16 wide and 22 tall: a 16px top face that starts 6px above the tile and a
// 6px front face, so rows lower on screen overlap the ones above, as in a 3/4 view.
function propSprite(kind) {
  return bake('front:' + kind, T, 22, g => {
    if (kind === 'amp') {
      rect(g, 0, 0, 16, 16, '#2a2622'); rect(g, 0, 0, 16, 1, P.s2); rect(g, 1, 2, 14, 3, P.s1); for (let i = 0; i < 4; i++) px(g, 3 + i * 3, 3, P.s3); rect(g, 4, 8, 8, 2, P.s0); rect(g, 4, 8, 8, 1, P.s2);
      rect(g, 0, 16, 16, 6, P.ink); for (let x = 1; x < 15; x += 2) rect(g, x, 17, 1, 4, '#1f1c19'); rect(g, 12, 17, 2, 1, P.red);
    } else if (kind === 'case') {
      rect(g, 0, 0, 16, 16, P.s1); rect(g, 0, 0, 16, 1, P.s3); rect(g, 2, 2, 12, 12, '#2c2a27');
      for (const [x, y] of [[0, 0], [13, 0], [0, 13], [13, 13]]) { rect(g, x, y, 3, 3, P.s3); px(g, x + 1, y + 1, P.s4); }
      rect(g, 5, 7, 6, 2, P.s2); rect(g, 0, 16, 16, 6, P.s0); rect(g, 3, 18, 10, 1, P.s2); rect(g, 0, 16, 16, 1, P.s1);
    } else if (kind === 'drum') {
      // A floor tom from the kit: red shell, white head, chrome lugs.
      rect(g, 1, 8, 14, 12, P.blood); rect(g, 2, 8, 3, 12, P.red); rect(g, 12, 8, 2, 12, '#3a0806');
      for (let x = 2; x < 15; x += 4) { rect(g, x, 11, 1, 3, P.s4); rect(g, x, 16, 1, 3, P.s3); }
      ellipse(g, 8, 8, 7.5, 5, P.s2); ellipse(g, 8, 8, 6.5, 4, P.cream); ellipse(g, 7, 7, 3, 1.5, P.white);
      rect(g, 1, 19, 14, 3, P.ink);
    } else if (kind === 'back') {
      rect(g, 0, 0, 16, 22, '#1a1210'); for (let x = 0; x < 16; x += 4) rect(g, x, 0, 2, 22, '#24160f');
      rect(g, 0, 18, 16, 4, P.ink);
    } else if (kind === 'curtain') {
      for (let x = 0; x < 16; x++) { const v = Math.sin(x * 0.8) * 0.5 + 0.5; rect(g, x, 0, 1, 22, mix(P.blood, P.red, v * 0.7)); }
      rect(g, 0, 0, 16, 2, P.gold1);
    } else if (kind === 'lip') {
      rect(g, 0, 6, 16, 10, '#1c1410'); rect(g, 0, 6, 16, 1, P.gold2); rect(g, 0, 7, 16, 1, P.gold1); rect(g, 0, 16, 16, 6, P.ink);
      rect(g, 7, 10, 2, 2, P.amber);
    } else if (kind === 'cab' || kind === 'cabOn') {
      // A speaker cabinet: black top, grille front with a cone. Lit when it sits on its mark.
      const on = kind === 'cabOn';
      rect(g, 0, 0, 16, 8, P.brown2); rect(g, 0, 0, 16, 1, P.tan); rect(g, 1, 1, 14, 1, P.brown3);
      for (const [x, y] of [[0, 0], [14, 0], [0, 6], [14, 6]]) rect(g, x, y, 2, 2, on ? P.gold3 : P.gold1);
      rect(g, 0, 8, 16, 14, P.brown1); rect(g, 1, 9, 14, 12, '#1a1210'); rect(g, 0, 8, 16, 1, P.brown3);
      for (let y = 10; y < 21; y += 2) for (let x = 2; x < 15; x += 2) px(g, x, y, '#2a1c14');
      ellipse(g, 8, 15, 5.5, 5.5, on ? P.gold3 : P.gold1); ellipse(g, 8, 15, 4.5, 4.5, P.ink); ellipse(g, 8, 15, 3, 3, P.s1); ellipse(g, 8, 15, 1.5, 1.5, P.s0); px(g, 6, 13, P.s3);
      rect(g, 11, 3, 3, 2, on ? P.lime : P.red); if (on) px(g, 11, 3, P.white);
    }
  });
}
function floorLayer(L, x0, y0, key) {
  return bake('front:floor:' + key, W, H, g => {
    // The club behind the stage: dark brick, a banner.
    rect(g, 0, 0, W, H, '#0d0a08');
    for (let y = 0; y < y0; y += 4) for (let x = (y / 4 % 2) * 6; x < W; x += 12) rect(g, x, y, 11, 3, '#17100c');
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
      const i = ty * L.w + tx, x = x0 + tx * T, y = y0 + ty * T;
      if (L.wall.has(i)) continue;
      // Stage boards.
      rect(g, x, y, T, T, (tx + ty) % 2 ? '#4a2c18' : '#52321c');
      for (let k = 3; k < T; k += 5) rect(g, x, y + k, T, 1, '#3a2213');
      if ((tx * 5 + ty) % 4 === 0) rect(g, x + ((tx * 3) % 10), y + 1, 4, 1, '#6a4428');
      if (L.goal.has(i)) {
        for (let k = 0; k < 12; k++) { px(g, x + 2 + k, y + 2 + k, P.cream); px(g, x + 3 + k, y + 2 + k, P.amber); px(g, x + 13 - k, y + 2 + k, P.cream); px(g, x + 12 - k, y + 2 + k, P.amber); }
      }
    }
    // Shadows cast down from raised props onto the boards.
    g.globalAlpha = 0.35;
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) if (L.wall.has(ty * L.w + tx) && !L.wall.has((ty + 1) * L.w + tx) && ty + 1 < L.h) rect(g, x0 + tx * T, y0 + (ty + 1) * T, T, 3, P.ink);
    g.globalAlpha = 1;
    // The floor in front of the stage, where the crowd will stand, and the doors.
    const yb = y0 + L.h * T;
    rect(g, 0, yb, W, H - yb, '#141012');
    for (let y = yb + 2; y < H; y += 6) for (let x = (y % 12) ? 0 : 6; x < W; x += 12) rect(g, x, y, 6, 3, '#1b1517');
  });
}

export default {
  id: 'front', track: 3, song: 'front', name: 'Clan in da Front', title: 'FRONT OF THE STAGE', master: 'GZA',
  chambers: ['Sound Check', 'Load-In', 'Sold Out'],
  blurb: 'The show starts soon and the stage is a mess. Push every speaker cabinet onto its tape mark. They only push, never pull: shove one into a corner and it stays there.',
  how: ['◀▲▼▶ WALK / PUSH', 'Ⓑ UNDO A STEP', 'HOLD Ⓐ: RESET', 'BEAT THE DOORS'],
  par: [8000, 10500, 12500, 14000],
  restartSong: false,
  make(ctx) {
    const lv = LEVELS[ctx.round], L = parse(lv.rows), live = liveSquares(L);
    const x0 = Math.round((W - L.w * T) / 2), y0 = Math.max(24, Math.round(104 - L.h * T / 2));
    const pops = Pops(), parts = Particles();
    let player = L.player, crates = [...L.crates], face = 1, moves = 0, pushes = 0, undos = 0, resets = 0;
    let timeLeft = lv.time, t = 0, hold = 0, lastSec = Math.ceil(timeLeft), cheer = 0, flood = 0;
    // The step in flight: { from, to, crate (index or -1), cFrom, cTo, k }.
    let slide = null, pushing = 0;
    const history = [];
    let plan = solve(L, crates, player, live) || [], planAt = 0, planState = null, botWait = 0;
    const parMoves = plan.length;
    const stateKey = () => player + '|' + [...crates].sort((a, b) => a - b).join(',');
    planState = stateKey();
    const onGoal = () => crates.filter(c => L.goal.has(c)).length;
    const stuck = () => crates.some(c => !L.goal.has(c) && !live.has(c));
    const floor = i => !L.wall.has(i);

    function tryMove(dx, dy, fresh = true) {
      const d = dy * L.w + dx, to = player + d;
      if (dx) face = dx;
      if (!floor(to)) { if (fresh) ctx.sfx('step', 0.4); return false; }
      const ci = crates.indexOf(to);
      if (ci >= 0) {
        const beyond = to + d;
        if (!floor(beyond) || crates.includes(beyond)) { if (fresh) { ctx.sfx('block', 0.5); ctx.shake(1); } return false; }
        history.push({ player, crates: [...crates], face });
        slide = { from: player, to, crate: ci, cFrom: to, cTo: beyond, k: 0 };
        crates[ci] = beyond; player = to; moves++; pushes++; pushing = 0.18;
        ctx.sfx('drop', 0.5);
        if (L.goal.has(beyond)) { ctx.sfx('chime', 0.7); const [bx, by] = tileXY(beyond); parts.burst(bx + 8, by + 6, 10, [P.amber, P.cream, P.lime], 50, 0.5, 40); pops.add('ON THE MARK', bx + 8, by - 8, P.amber); }
        return true;
      }
      history.push({ player, crates: [...crates], face });
      slide = { from: player, to, crate: -1, k: 0 };
      player = to; moves++;
      ctx.sfx('step', 0.5);
      return true;
    }
    const tileXY = i => [x0 + (i % L.w) * T, y0 + Math.floor(i / L.w) * T];
    function reset() {
      if (player === L.player && crates.every((c, i) => c === L.crates[i])) return;
      history.length = 0; player = L.player; crates = [...L.crates]; slide = null; resets++;
      ctx.sfx('whoosh'); pops.add('RESET', W / 2, y0 + 20, P.cream);
    }

    const inst = {
      result: null,
      level: L, get plan() { return plan; },
      update(dt) {
        t += dt;
        const I = ctx.I;
        if (!inst.result) {
          timeLeft = Math.max(0, timeLeft - dt);
          const sec = Math.ceil(timeLeft);
          if (sec !== lastSec) { lastSec = sec; if (sec <= 10 && sec > 0) ctx.sfx('tick'); }
        }
        if (slide) { slide.k += dt / SLIDE; if (slide.k >= 1) slide = null; }
        pushing = Math.max(0, pushing - dt);
        cheer = Math.max(0, cheer - dt);
        if (!inst.result) {
          // Hold A to reset the whole stage.
          if (I.down('a')) { hold += dt; if (hold >= RESET_HOLD) { hold = 0; reset(); } } else hold = 0;
          if (I.hit('b') && history.length && !slide) {
            const h = history.pop(); player = h.player; crates = h.crates; face = h.face; undos++; moves++;
            ctx.sfx('back', 0.7);
          }
          if (!slide) {
            for (const b of ['up', 'down', 'left', 'right']) {
              const fresh = I.hit(b);
              if (fresh || I.down(b)) { tryMove(...DIRS[b], fresh); break; }
            }
          }
          if (onGoal() === crates.length && !slide) {
            const timeBonus = Math.round(timeLeft * 10), eff = Math.max(0, 1500 - Math.max(0, moves - parMoves) * 15);
            const score = 2000 + timeBonus + eff;
            cheer = 2; ctx.sfx('crowd');
            inst.result = { win: true, score, lines: ['STAGE IS SET', `MOVES ${moves}  PAR ${parMoves}`, `PUSHES ${pushes}  UNDOS ${undos}`, `TIME BONUS ${timeBonus}`] };
          } else if (timeLeft <= 0) {
            flood = 0.01; ctx.sfx('crowd'); ctx.shake(3);
            inst.result = { win: false, score: 0, lines: ['THE DOORS OPENED', `${onGoal()} OF ${crates.length} ON THEIR MARKS`, `MOVES ${moves}`] };
          }
        }
        pops.update(dt); parts.update(dt);
      },
      endUpdate(dt) { if (flood) flood = Math.min(1, flood + dt * 0.8); cheer = Math.max(cheer, 0.5); pops.update(dt); parts.update(dt); },
      draw(g) {
        const b = ctx.beat();
        g.drawImage(floorLayer(L, x0, y0, ctx.round), 0, 0);
        // Lights over the stage.
        for (let i = 0; i < 3; i++) { const lx = 50 + i * 78, sw = Math.sin(b * Math.PI / 2 + i) * 20; g.globalAlpha = 0.07; poly(g, [[lx, 13], [lx + sw - 26, y0 + L.h * T], [lx + sw + 26, y0 + L.h * T]], [P.amber, P.red, P.cyan][i]); g.globalAlpha = 1; }
        const k = slide ? Math.min(1, slide.k) : 1;
        const lerp = (a, bb) => { const [ax, ay] = tileXY(a), [bx, by] = tileXY(bb); return [ax + (bx - ax) * k, ay + (by - ay) * k]; };
        // Row by row, so lower things overlap the ones behind them.
        const [pxp, pyp] = slide ? lerp(slide.from, slide.to) : tileXY(player);
        const pRow = Math.round((pyp - y0) / T);
        for (let ty = 0; ty < L.h; ty++) {
          for (let tx = 0; tx < L.w; tx++) {
            const i = ty * L.w + tx;
            if (L.wall.has(i)) g.drawImage(propSprite(wallKind(tx, ty, L)), x0 + tx * T, y0 + ty * T - 6);
          }
          crates.forEach((c, ci) => {
            const moving = slide && slide.crate === ci;
            const [cx, cy] = moving ? lerp(slide.cFrom, slide.cTo) : tileXY(c);
            if (Math.round((cy - y0) / T) !== ty) return;
            const on = L.goal.has(c) && !moving;
            const bump = on && (b % 1) < 0.12 ? 1 : 0;
            g.drawImage(propSprite(on ? 'cabOn' : 'cab'), Math.round(cx), Math.round(cy) - 6 - bump);
            if (!on && !moving && !live.has(c) && (t * 3 | 0) % 2) { g.globalAlpha = 0.5; rect(g, Math.round(cx), Math.round(cy) - 6, T, 22, P.red); g.globalAlpha = 1; }
          });
          if (ty === pRow) {
            const pose = slide ? (pushing > 0 ? 'cross' : (t * 10 | 0) % 2 ? 'walk1' : 'walk2') : pushing > 0 ? 'cross' : (b * 2 | 0) % 2 ? 'stand' : 'guard';
            const spr = fighter(ME, pose, K), sz = fighterSize(K);
            const fx = Math.round(pxp + T / 2), fy = Math.round(pyp + 14 - sz.feet);
            g.globalAlpha = 0.4; ellipse(g, fx, pyp + 14, 6, 2, P.ink); g.globalAlpha = 1;
            if (face < 0) { g.save(); g.translate(fx, 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(sz.w / 2), fy); g.restore(); }
            else g.drawImage(spr, fx - Math.round(sz.w / 2), fy);
          }
        }
        // The crowd behind the rope, getting restless as the clock runs down.
        const yb = y0 + L.h * T + 4, nerves = 1 - timeLeft / lv.time;
        rect(g, 0, yb + 8, W, 1, P.red); for (let x = 8; x < W; x += 40) { rect(g, x, yb + 4, 3, 10, P.gold1); px(g, x + 1, yb + 3, P.gold3); }
        for (let i = 0; i < 26; i++) {
          const x = 6 + i * 9.6 + Math.sin(i * 3.7) * 3, ph = i * 1.7;
          const jump = cheer > 0 ? Math.max(0, Math.sin(t * 12 + ph)) * 4 : Math.max(0, Math.sin(b * Math.PI * (1 + nerves) + ph)) * (1 + nerves * 2);
          const yy = yb + 18 + (i % 3) * 3 - jump - flood * 30;
          const c = ['#0b0809', '#160f12', '#1f1418'][i % 3];
          ellipse(g, x, yy, 3.5, 4, c); rect(g, x - 5, yy + 3, 10, 12, c);
          if (cheer > 0 && i % 2) rect(g, x + 3, yy - 8, 2, 7, c);
        }
        parts.draw(g); pops.draw(g);
        // HUD strip.
        rect(g, 0, 200, W, 24, P.ink); rect(g, 0, 200, W, 1, P.s1);
        const sec = Math.ceil(timeLeft), mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
        const low = timeLeft < 15;
        text(g, 'DOORS', 6, 204, P.s3); text(g, `${mm}:${ss}`, 6, 213, low && (t * 4 | 0) % 2 ? P.red : P.cream);
        text(g, 'MOVES ' + moves, 56, 204, P.s3); text(g, 'PAR ' + parMoves, 56, 213, P.s2);
        text(g, `MARKS ${onGoal()}/${crates.length}`, 128, 204, P.amber);
        text(g, 'Ⓑ UNDO', 250, 204, P.s3, { align: 'right' }); text(g, 'HOLD Ⓐ RESET', 250, 213, P.s3, { align: 'right' });
        if (hold > 0) { const a = hold / RESET_HOLD; ring(g, W / 2, y0 + L.h * T / 2, 14, P.s1, 3); for (let i = 0; i < 40 * a; i++) { const an = -Math.PI / 2 + i / 40 * Math.PI * 2; px(g, W / 2 + Math.cos(an) * 13, y0 + L.h * T / 2 + Math.sin(an) * 13, P.amber); px(g, W / 2 + Math.cos(an) * 12, y0 + L.h * T / 2 + Math.sin(an) * 12, P.amber); } }
        if (!inst.result && stuck() && (t * 2 | 0) % 2) banner(g, 'STUCK! Ⓑ UNDO', 150, P.red, P.ink);
        if (low && !inst.result && sec <= 10 && (t * 2 | 0) % 2) text(g, 'THE DOORS ARE OPENING!', W / 2, 190, P.red, { align: 'center', shadow: P.ink });
        ctx.bar(g, 0, '');
        beatLamp(g, 246, 20, b, P.amber);
      },
      // Bot: replay the solver's plan one step at a time, re-solving if the board drifted.
      auto() {
        if (inst.result || slide) return [];
        if (botWait > 0) { botWait--; return []; }
        if (stateKey() !== planState) { plan = solve(L, crates, player, live) || []; planAt = 0; }
        if (planAt >= plan.length) return [];
        const d = plan[planAt++];
        const dir = d === -L.w ? 'up' : d === L.w ? 'down' : d === -1 ? 'left' : 'right';
        // Predict the state after this step, so the next call can tell the plan still holds.
        const to = player + d, ci = crates.indexOf(to), cs = [...crates];
        if (ci >= 0) cs[ci] = to + d;
        planState = to + '|' + cs.sort((a, b) => a - b).join(',');
        botWait = 1;
        return [dir];
      },
    };
    return inst;
  },
};
