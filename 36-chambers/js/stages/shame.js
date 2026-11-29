// Track 2, "Shame on a N***a": FIRST STRIKE. Quick-draw duels on a Shaolin street at night.
// You and a challenger stand frozen; after a random wait the gong sounds and STRIKE! flashes.
// First to press A wins: a white flash, the two of you trade places in one cut, and the loser
// drops. Press before the gong and it's a false start: SHAME!, the whole block laughs, a life.
//   Chamber 4: honest signals, challengers speed up from 0.60 s to 0.42 s.
//   Chamber 5: fakes (a woodblock knock, a pigeon, a piano stab, the neon sign) and quicker hands.
//   Chamber 6: the fastest hands on the island (0.28 s) and nastier fakes: a temple bell,
//              a camera flash in the crowd, a challenger who twitches.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, sky, stars, rng, bake, mix, flat } from '../gfx.js';
import { text, measure } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';
import { tower } from '../cine.js';

const K = 1.15, FLOOR = 192, LX = 70, RX = 186, LIVES = 3;
const CFG = [
  { need: 5, rt: [0.60, 0.42], wait: [1.4, 3.4], fakes: [0, 0], kinds: [] },
  { need: 6, rt: [0.46, 0.36], wait: [1.7, 4.2], fakes: [1, 2], kinds: ['knock', 'pigeon', 'piano', 'sign'] },
  { need: 7, rt: [0.34, 0.28], wait: [1.5, 4.6], fakes: [2, 3], kinds: ['knock', 'pigeon', 'piano', 'sign', 'bell', 'flash', 'twitch', 'flash', 'twitch'] },
];
const ME = FIGHTERS.disciple;
const FOES = [
  ['IRON PALM', { ...FIGHTERS.thug, rim: P.magenta }],
  ['RED LOTUS', { ...FIGHTERS.swordsman }],
  ['STONE MONK', { ...FIGHTERS.monk, rim: P.orange }],
  ['SILVER FOX', { ...FIGHTERS.thug, top: RAMP.steel, head: 'bandana', hair: RAMP.steel, mask: '#67625a', rim: P.ice }],
  ['LONG FIST', { ...FIGHTERS.boxer, rim: P.red }],
  ['NIGHT OWL', { ...FIGHTERS.thug, top: RAMP.night, head: 'hood', mask: '#1c2233', rim: P.cyan }],
  ['MAD HORSE', { ...FIGHTERS.thug, top: RAMP.khaki, pants: RAMP.denim, head: 'cap', hair: RAMP.red, mask: null, rim: P.amber }],
  ['JADE MANTIS', { ...FIGHTERS.swordsman, top: [P.ink, P.forest, P.teal, P.cyan, P.ice], head: 'short', rim: P.lime }],
  ['HUNGRY GHOST', { ...FIGHTERS.thug, top: [P.s1, P.s2, P.s3, P.s4, P.white], pants: [P.s0, P.s1, P.s2, P.s3, P.s4], head: 'wild', hair: [P.s1, P.s2, P.s3, P.s4, P.white], mask: P.s4, rim: P.white }],
  ['BLIND TIGER', { ...FIGHTERS.swordsman, top: [P.ink, P.brown1, P.orange, P.amber, P.cream], head: 'kufi', rim: P.amber }],
];
const strikePose = s => s.weapon ? 'swordSlash' : 'punch';
const stancePose = s => s.weapon ? 'swordReady' : 'guard';

function street() {
  return bake('shame:street', W, H, g => {
    sky(g, 0, 90, [P.ink, P.deep, P.navy, P.indigo]);
    stars(g, 0, { n: 30, seed: 22, y0: 14, y1: 60 });
    g.drawImage(tower(66, 150, 21), -6, 18);
    g.drawImage(tower(62, 140, 22, { brick: '#5a2a18' }), 200, 28);
    // The block in the middle: brick, a fire escape, the bodega.
    rect(g, 60, 40, 140, 126, '#3a1e12');
    for (let y = 40; y < 166; y += 3) for (let x = 60 + (y / 3 % 2) * 3; x < 200; x += 6) px(g, x, y, P.brown0);
    for (let wy = 50; wy < 104; wy += 18) for (let wx = 70; wx < 196; wx += 22) { rect(g, wx, wy, 12, 12, ((wx + wy) % 5) < 2 ? P.amber : '#140e0a'); rect(g, wx, wy + 5, 12, 1, P.brown1); }
    for (let y = 58; y < 120; y += 18) { rect(g, 150, y, 36, 1, P.s1); for (let x = 150; x < 186; x += 4) rect(g, x, y - 6, 1, 6, P.s0); }
    rect(g, 70, 124, 120, 42, P.ink); rect(g, 74, 132, 70, 32, '#24321e'); rect(g, 150, 132, 34, 34, '#1a1410');
    for (let i = 0; i < 8; i++) rect(g, 77 + i * 8, 140, 6, 12, [P.red, P.amber, P.lime, P.cyan, P.orange, P.cream, P.pink, P.amber][i]);
    // The door the knock comes from.
    rect(g, 22, 140, 22, 30, P.brown1); rect(g, 24, 142, 18, 28, P.brown2); px(g, 39, 156, P.gold3);
    // Pavement and kerb.
    rect(g, 0, 166, W, H - 166, '#1a1816');
    for (let x = 0; x < W; x += 26) rect(g, x, 168, 1, H - 168, '#24211d');
    rect(g, 0, 166, W, 2, P.s1); rect(g, 0, 206, W, 2, P.s2); rect(g, 0, 208, W, H - 208, '#121110');
  });
}

export default {
  id: 'shame', track: 2, song: 'shame', name: 'Shame on a N***a', title: 'FIRST STRIKE', master: "OL' DIRTY BASTARD",
  chambers: ['The Gong', 'False Starts', 'Fastest Hands'],
  blurb: 'Quick-draw duels under the streetlight. Wait for the gong, then strike before the other guy does. Jump the gun and the whole block gets to laugh at you.',
  how: ['WAIT FOR THE GONG', 'Ⓐ STRIKE FIRST', 'EARLY = SHAME', 'FAKES ARE NOT GONGS'],
  par: [8000, 13000, 17000, 19700],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = CFG[ctx.round], pops = Pops(), parts = Particles();
    const order = FOES.map((f, i) => i).sort(() => R() - 0.5);
    const sizeK = fighterSize(K);
    let lives = LIVES, wins = 0, duel = 0, score = 0, t = 0, best = 9, shames = 0, losses = 0;
    let phase = 'enter', pt = 0, signalAt = 0, sigT = 0, outcome = null, rt = 0, fakes = [], fx = {}, crowdJump = 0, laugh = 0, hush = 0;
    let botPressed = false, lastPts = 0;
    const foe = () => FOES[order[duel % order.length]];
    const foeRt = () => cfg.rt[0] + (cfg.rt[1] - cfg.rt[0]) * Math.min(1, wins / Math.max(1, cfg.need - 1));

    function startDuel() {
      phase = 'enter'; pt = 0; outcome = null; sigT = 0; botPressed = false;
      signalAt = cfg.wait[0] + R() * (cfg.wait[1] - cfg.wait[0]);
      // Fakes: spread through the wait, never right on top of the gong.
      fakes = [];
      const n = cfg.fakes[0] + Math.floor(R() * (cfg.fakes[1] - cfg.fakes[0] + 1));
      const gap = ctx.round === 2 ? 0.3 : 0.55;
      for (let i = 0; i < n; i++) {
        const at = 0.5 + R() * Math.max(0.1, signalAt - gap - 0.5);
        if (fakes.some(f => Math.abs(f.at - at) < 0.45)) continue;
        fakes.push({ at, kind: cfg.kinds[(R() * cfg.kinds.length) | 0], done: false });
      }
      fakes.sort((a, b) => a.at - b.at);
      fx = {};
    }
    function fire(f) {
      f.done = true; fx[f.kind] = 0.01;
      switch (f.kind) {
        case 'knock': ctx.sfx('block'); setTimeoutFree(() => ctx.sfx('block'), 0.12); pops.add('KNOCK', 33, 128, P.tan); break;
        case 'pigeon': ctx.sfx('whoosh', 0.7); ctx.sfx('flip'); break;
        case 'piano': ctx.A.noteNow('piano', 69, 0.35, 1.4); ctx.A.noteNow('piano', 70, 0.35, 1.2); ctx.A.noteNow('piano', 57, 0.35, 1.2); pops.add('♪', 108, 64, P.cream); break;
        case 'sign': ctx.sfx('radio'); break;
        case 'bell': ctx.sfx('bell'); pops.add('DING', 128, 34, P.amber); break;
        case 'flash': ctx.flash(0.45); ctx.sfx('tick'); break;
        case 'twitch': ctx.sfx('move'); break;
      }
    }
    // Tiny frame-driven delay queue (no wall-clock timers, so headless stepping stays exact).
    const later = [];
    function setTimeoutFree(fn, s) { later.push({ fn, at: t + s }); }

    function resolve(kind) {
      phase = 'resolve'; pt = 0; outcome = kind;
      if (kind === 'win') {
        wins++; best = Math.min(best, rt);
        const pts = 200 + Math.round(Math.max(0, 0.6 - rt) * 2000);
        score += pts;
        ctx.sfx('slash'); ctx.sfx('punch'); ctx.flash(0.9); ctx.shake(3);
        lastPts = pts;
        crowdJump = 1;
      } else if (kind === 'lose') {
        lives--; losses++;
        ctx.sfx('slash'); ctx.sfx('hurt'); ctx.flash(0.9); ctx.shake(4);
        pops.add('TOO SLOW', W / 2, 100, P.red, 1.2);
      } else {
        lives--; shames++;
        ctx.sfx('shame'); ctx.shake(2); laugh = 1.6; crowdJump = 1;
      }
    }

    startDuel();
    const inst = {
      result: null,
      get phase() { return phase; }, get signalAt() { return signalAt; }, fakes: () => fakes,
      update(dt) {
        t += dt; pt += dt;
        for (let i = later.length - 1; i >= 0; i--) if (t >= later[i].at) { later[i].fn(); later.splice(i, 1); }
        crowdJump = Math.max(0, crowdJump - dt * 2); laugh = Math.max(0, laugh - dt); hush = Math.max(0, hush - dt);
        for (const k in fx) fx[k] += dt;
        if (laugh > 0 && (t * 5 | 0) % 3 === 0 && R() < 0.25) pops.add(R() < 0.5 ? 'HA!' : 'HA HA', 20 + R() * 216, 150 + R() * 10, P.s3, 0.6);
        const pressed = !inst.result && ctx.I.hit('a');
        if (phase === 'enter') {
          if (pt >= 1.1) { phase = 'wait'; pt = 0; }
        } else if (phase === 'wait') {
          for (const f of fakes) if (!f.done && pt >= f.at) fire(f);
          if (pressed) resolve('shame');
          else if (pt >= signalAt) { phase = 'signal'; pt = 0; sigT = 0; ctx.sfx('gong'); ctx.flash(0.35); hush = 0.6; }
        } else if (phase === 'signal') {
          sigT += dt;
          if (pressed) { rt = sigT; resolve('win'); }
          else if (sigT >= foeRt()) resolve('lose');
        } else if (phase === 'resolve') {
          if (pt > 0.55 && !fx.drop) { fx.drop = 0.01; ctx.sfx('drop', 0.8); parts.burst(outcome === 'win' ? LX : outcome === 'lose' ? RX : LX + 10, FLOOR - 4, 10, [P.s2, P.s3], 50, 0.5, 80); }
          if (pt > 1.7) {
            if (lives <= 0) {
              inst.result = { win: false, score, lines: [outcome === 'shame' ? 'SHAMED OFF THE BLOCK' : 'CUT DOWN', `DUELS WON ${wins} / ${cfg.need}`, `FALSE STARTS ${shames}`, `BEST ${best < 9 ? best.toFixed(3) + ' S' : '-'}`] };
              return;
            }
            if (wins >= cfg.need) {
              const bonus = lives * 300; score += bonus;
              inst.result = { win: true, score, lines: [`${wins} DUELS WON`, `BEST REACTION ${best.toFixed(3)} S`, `FALSE STARTS ${shames}`, `LIFE BONUS ${bonus}`] };
              return;
            }
            if (outcome === 'win') duel++;
            startDuel();
          }
        }
        pops.update(dt); parts.update(dt);
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); t += dt; },
      draw(g) {
        g.drawImage(street(), 0, 0);
        // The neon sign: flares on the 'sign' fake.
        const signHot = fx.sign != null && (fx.sign < 0.3 || (fx.sign < 0.6 && (fx.sign * 20 | 0) % 2 === 0));
        rect(g, 70, 114, 120, 11, signHot ? P.white : P.red);
        text(g, 'BODEGA  24 HRS', 130, 116, signHot ? P.red : P.cream, { align: 'center' });
        for (let x = 70; x < 190; x += 6) poly(g, [[x, 125], [x + 6, 125], [x + 3, 129]], x % 12 ? P.red : P.cream);
        if (signHot) { g.globalAlpha = 0.25; rect(g, 50, 100, 160, 70, P.pink); g.globalAlpha = 1; }
        // Door shakes on the knock.
        if (fx.knock != null && fx.knock < 0.3) { rect(g, 22 + ((fx.knock * 40 | 0) % 2), 140, 22, 30, P.brown2); px(g, 39, 156, P.gold3); }
        // The wind bell under the eave.
        const bs = fx.bell != null ? Math.sin(fx.bell * 18) * Math.max(0, 1 - fx.bell) * 4 : 0;
        line(g, 128, 18, 128 + bs * 0.3, 28, P.s2); ellipse(g, 128 + bs, 32, 4, 5, P.gold1); rect(g, 124 + bs, 35, 9, 2, P.gold2);
        // Streetlamp.
        rect(g, 236, 60, 3, 106, P.s0); rect(g, 226, 58, 14, 3, P.s1); rect(g, 228, 61, 8, 2, P.cream);
        g.globalAlpha = 0.14; poly(g, [[228, 62], [236, 62], [262, 166], [198, 166]], P.amber); g.globalAlpha = 1;
        // The pigeon on the lamp: flaps off on its fake.
        if (fx.pigeon == null) { ellipse(g, 232, 54, 3, 2, P.s3); px(g, 234, 52, P.s4); px(g, 235, 52, P.orange); }
        else if (fx.pigeon < 1.4) { const k = fx.pigeon, x = 232 - k * 80, y = 54 - k * 50, up = (k * 14 | 0) % 2; ellipse(g, x, y, 3, 2, P.s3); line(g, x - 4, y - (up ? 3 : -1), x + 4, y - (up ? 3 : -1), P.s4); }
        // The crowd on the far kerb.
        const r = rng(9);
        for (let i = 0; i < 26; i++) {
          const x = 8 + i * 9.6 + r() * 4, s = 4 + r() * 3, ph = r() * 6.28;
          const jump = Math.max(0, Math.sin(t * (laugh > 0 ? 14 : 3) + ph)) * (0.6 + crowdJump * 5 + (laugh > 0 ? 2 : 0)) * (hush > 0 ? 0 : 1);
          const c = [P.ink, '#0f0c0a', P.deep][(r() * 3) | 0], y = 170 - jump;
          ellipse(g, x, y - s * 1.6, s * 0.55, s * 0.6, c);
          poly(g, [[x - s, y + 4], [x - s * 0.8, y - s], [x + s * 0.8, y - s], [x + s, y + 4]], c);
          if (laugh > 0 && i % 3 === 0) rect(g, x + s * 0.4, y - s * 2.6, 2, s, c);
        }
        if (fx.flash != null && fx.flash < 0.25) { ellipse(g, 60 + (duel * 37) % 140, 158, 4, 4, P.white); }
        // The duellists.
        const [fname, fspec] = foe();
        const win = outcome === 'win', lose = outcome === 'lose', sh = outcome === 'shame';
        let mx = LX, ox = RX, mPose = 'guard', oPose = stancePose(fspec), mFace = 1, oFace = -1;
        if (phase === 'enter') { ox = RX + Math.max(0, 1 - pt * 2.2) ** 2 * 90; oPose = pt < 0.45 ? 'walk' + (1 + ((t * 8 | 0) % 2)) : stancePose(fspec); if (pt < 0.45) oPose = 'run' + (1 + ((t * 8 | 0) % 2)); mPose = 'guard'; }
        if (phase === 'wait' && fx.twitch != null && fx.twitch < 0.22) oPose = 'crouch';
        if (phase === 'resolve') {
          if (win) { mx = RX + 6; ox = LX - 6; mPose = 'punch'; oPose = pt > 0.55 ? 'ko' : 'hit'; mFace = 1; oFace = -1; if (pt > 1.1) mPose = 'bow'; }
          else if (lose) { mx = RX + 6; ox = LX - 6; mPose = pt > 0.55 ? 'ko' : 'hit'; oPose = strikePose(fspec); mFace = 1; oFace = -1; }
          else { mx = LX + Math.min(1, pt * 5) * 18; mPose = pt < 0.3 ? 'punch' : pt > 0.55 ? 'ko' : 'hit'; }
        }
        const shadow = x => { g.globalAlpha = 0.4; ellipse(g, x, FLOOR + 1, 15, 3, P.ink); g.globalAlpha = 1; };
        shadow(mx); shadow(ox);
        const draw = (spec, pose, x, face, hurt) => {
          let s = fighter(spec, pose, K);
          if (hurt) s = flat(s, P.white);
          const y = FLOOR - sizeK.feet;
          if (face < 0) { g.save(); g.translate(Math.round(x), 0); g.scale(-1, 1); g.drawImage(s, -Math.round(s.width / 2), y); g.restore(); }
          else g.drawImage(s, Math.round(x - s.width / 2), y);
        };
        const cut = phase === 'resolve' && !sh && pt < 0.08;
        draw(fspec, oPose, ox, oFace, cut && win);
        draw(ME, mPose, mx, mFace, cut && lose);
        // The cut: a streak across the street.
        if (phase === 'resolve' && !sh && pt < 0.3) {
          const a = 1 - pt / 0.3;
          g.globalAlpha = a; rect(g, LX - 20, FLOOR - 42, RX - LX + 40, 2, P.white); rect(g, LX, FLOOR - 40, RX - LX, 1, P.amber); g.globalAlpha = 1;
        }
        // Eyes glint when the gong goes.
        if (phase === 'signal' && sigT < 0.2) { rect(g, ox - 10, FLOOR - 64, 3, 1, P.white); }
        parts.draw(g); pops.draw(g);
        // Banners and prompts.
        if (phase === 'enter' && pt > 0.15) {
          banner(g, 'DUEL ' + (wins + 1) + ' OF ' + cfg.need, 40, P.amber, P.blood);
          text(g, 'VS. ' + fname, W / 2, 62, P.cream, { align: 'center', shadow: P.ink });
          text(g, 'HANDS ' + foeRt().toFixed(2) + ' S', W / 2, 72, P.s3, { align: 'center', shadow: P.ink });
        }
        if (phase === 'wait') {
          g.globalAlpha = 0.6; rect(g, 64, 48, 128, 13, P.ink); g.globalAlpha = 1;
          if ((t * 1.5 | 0) % 2) text(g, 'WAIT FOR THE GONG...', W / 2, 51, P.s3, { align: 'center' });
          // A heartbeat that quickens as the wait drags on.
          const hb = Math.sin(t * (6 + pt * 2)) > 0.85;
          if (hb) { rect(g, W / 2 - 2, 64, 5, 1, P.red); }
        }
        if (phase === 'signal' || (phase === 'resolve' && outcome !== 'shame' && pt < 0.4)) {
          const k = Math.min(1, (phase === 'signal' ? sigT : 1) * 10);
          const s = 'STRIKE!', w = measure(s, 3) + 20;
          rect(g, W / 2 - w / 2 * k, 40, w * k, 30, P.blood); rect(g, W / 2 - w / 2 * k, 40, w * k, 1, P.amber); rect(g, W / 2 - w / 2 * k, 69, w * k, 1, P.amber);
          if (k >= 1) text(g, s, W / 2, 45, P.amber, { align: 'center', scale: 3, shadow: P.ink });
        }
        if (phase === 'resolve' && win && pt > 0.25) {
          g.globalAlpha = 0.7; rect(g, 78, 74, 100, 24, P.ink); g.globalAlpha = 1;
          text(g, rt.toFixed(3) + ' S', W / 2, 77, P.amber, { align: 'center' }); text(g, '+' + lastPts, W / 2, 88, P.cream, { align: 'center' });
        }
        if (phase === 'resolve' && sh) {
          const bounce = Math.max(0, 1 - pt * 3) * 10;
          rect(g, 0, 40 - bounce, W, 32, P.blood); rect(g, 0, 40 - bounce, W, 1, P.red); rect(g, 0, 71 - bounce, W, 1, P.red);
          text(g, 'SHAME!', W / 2, 45 - bounce, P.cream, { align: 'center', scale: 3, shadow: P.ink });
        }
        ctx.bar(g, score, wins + '/' + cfg.need);
        hearts(g, lives, LIVES, 6, 17);
        text(g, best < 9 ? 'BEST ' + best.toFixed(3) : '', 250, 18, P.amber, { align: 'right', shadow: P.ink });
        void mix;
      },
      // Bot: strike 0.15 s after the real gong, never on a fake.
      auto() {
        if (phase === 'signal' && sigT >= 0.15 && !botPressed) { botPressed = true; return ['a']; }
        return [];
      },
    };
    return inst;
  },
};
