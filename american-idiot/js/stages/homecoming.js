// Track 12, "Homecoming": the second suite. Five movements, five microgames, each on its own
// tune: let St. Jimmy go, survive the office on East 12th St., make the call nobody answers,
// play the drum fill, and drive home by sunrise. Pass three of the five to clear the track.
// The movement scenes live in homecoming-moves.js; this file runs the suite: Tecmo cut cards
// between movements, the PASS/FAIL stamps, the lamps and the final tally.
import { W, H, P, rect, line, ellipse, poly } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, Particles, Pops } from '../hud.js';
import { MAKERS } from './homecoming-moves.js';

const MOVES = [
  { key: 'jimmy', num: 'I', name: 'THE DEATH OF ST. JIMMY', short: 'LET HIM GO', tune: 'home1', how: 'MASH Ⓐ TO PULL FREE · Ⓑ WHEN HE YANKS' },
  { key: 'office', num: 'II', name: 'EAST 12TH ST.', short: 'THE DAY JOB', tune: 'home2', how: 'Ⓐ APPROVE · Ⓑ DENY · FOLLOW THE RULE' },
  { key: 'phone', num: 'III', name: 'NOBODY LIKES YOU', short: 'THE CALL', tune: 'home3', how: 'REMEMBER THE NUMBER · ◀▲▼▶ Ⓐ DIAL' },
  { key: 'drums', num: 'IV', name: 'ROCK AND ROLL GIRLFRIEND', short: 'THE FILL', tune: 'home4', how: 'Ⓐ SNARE · Ⓑ KICK · ON THE RING' },
  { key: 'drive', num: 'V', name: "WE'RE COMING HOME AGAIN", short: 'THE DRIVE', tune: 'home5', how: '◀ ▶ STEER · MAKE IT HOME BY SUNUP' },
];
const CARD = 1.7, OUTRO = 1.7;

// Five lamps: green passed, red failed, amber blinking for the one in play.
function lamps(g, x, y, passed, cur, t) {
  for (let i = 0; i < 5; i++) {
    const c = passed[i] === true ? P.lime : passed[i] === false ? P.red : i === cur ? ((t * 4 | 0) % 2 ? P.amber : P.gold1) : P.s1;
    ellipse(g, x + i * 9, y, 3.5, 3.5, P.ink); ellipse(g, x + i * 9, y, 2.5, 2.5, c);
  }
}

export default {
  id: 'homecoming', track: 12, song: 'home1', name: 'Homecoming', title: 'THE LONG WAY HOME',
  blurb: 'Five parts, five microgames: let Jimmy go, survive the day job, make the call, play the fill, and drive home by sunrise. Pass three of five to clear.',
  how: ['MASH Ⓐ, BRACE Ⓑ', 'Ⓐ OK  Ⓑ DENY', '◀▲▼▶ Ⓐ TO DIAL', '◀▶ DRIVE HOME'],
  par: [3500, 5500, 7500, 10000],
  restartSong: true,
  make(ctx) {
    const fx = { parts: Particles(), pops: Pops() };
    let mi = 0, phase = 'card', pt = 0, total = 0, game = null, songLen = 0, clock = 0, outro = null;
    const passed = [null, null, null, null, null], scores = [0, 0, 0, 0, 0];
    const tune = id => { const c = ctx.music(id, { loop: false }); songLen = c.len; return c; };
    // Movement I's tune starts under READY and its cut card; the rest start when play does.
    tune('home1');
    // Dev: ?hcmove=N starts at movement N (0-4).
    const jump = +(new URLSearchParams(location.search).get('hcmove') || 0);
    if (jump > 0 && jump < 5) mi = jump;
    const api = {
      fx,
      remain: () => songLen + 0.3 - ctx.songTime(),
      get songLen() { return songLen; },
    };
    function startMove() {
      const m = MOVES[mi];
      if (mi > 0) tune(m.tune);
      game = MAKERS[m.key](ctx, api);
      phase = 'play'; pt = 0;
    }
    function endMove(res) {
      passed[mi] = !!res.pass;
      scores[mi] = Math.max(0, Math.round(res.score));
      total += scores[mi];
      outro = res; phase = 'outro'; pt = 0;
      ctx.sfx(res.pass ? 'perfect' : 'miss');
      if (res.pass) ctx.flash(0.35);
    }
    function finish() {
      const n = passed.filter(Boolean).length;
      if (n === 5) total += 1000;
      const lines = MOVES.map((m, i) => `${m.num}. ${m.short}: ${passed[i] ? 'PASS' : 'FAIL'}`);
      lines.push(n === 5 ? 'ALL FIVE! +1000' : `${n} OF 5 PASSED`);
      inst.result = { win: n >= 3, score: total, lines };
    }

    const inst = {
      result: null,
      // For tests.
      get mi() { return mi; }, get phase() { return phase; }, get game() { return game; }, get passed() { return passed; },
      update(dt) {
        clock += dt; pt += dt;
        fx.parts.update(dt); fx.pops.update(dt);
        if (inst.result) return;
        if (phase === 'card') {
          if (pt > CARD || (pt > 0.7 && ctx.I.hit('a'))) startMove();
          return;
        }
        game.update(dt);
        if (phase === 'play' && game.over) endMove(game.over);
        else if (phase === 'outro' && pt > OUTRO) {
          if (mi < 4) { mi++; phase = 'card'; pt = 0; ctx.A.stopSong(0.25); ctx.sfx('crash'); }
          else finish();
        }
      },
      draw(g) {
        if (phase === 'card') return drawCard(g);
        game.draw(g);
        fx.parts.draw(g); fx.pops.draw(g);
        // Movement strip under the top bar: name, lamps, time left.
        const m = MOVES[mi];
        rect(g, 0, 13, W, 10, P.ink); rect(g, 0, 23, W, 1, P.s0);
        text(g, m.num + '. ' + m.name, 4, 14, P.amber);
        lamps(g, 210, 18, passed, mi, clock);
        const frac = phase === 'play' ? Math.max(0, Math.min(1, api.remain() / Math.max(1, songLen))) : 0;
        rect(g, 0, 23, Math.round(W * frac), 1, frac < 0.25 ? P.red : P.cyan);
        topBar(g, 'TRACK 12  HOMECOMING', total + (phase === 'play' ? Math.max(0, Math.round(game.score || 0)) : 0));
        if (phase === 'outro') drawStamp(g);
      },
      auto() { return phase === 'play' && game && game.auto ? game.auto() : []; },
    };

    // The Tecmo cut card: a red band slams across, the numeral slides in from the left and
    // the title from the right; lamps underneath show the suite so far.
    function drawCard(g) {
      const m = MOVES[mi], k = Math.min(1, pt * 5), k2 = Math.min(1, Math.max(0, pt - 0.12) * 5);
      rect(g, 0, 0, W, H, P.ink);
      for (let i = 0; i < 16; i++) { g.globalAlpha = 0.2; rect(g, 0, 30 + i * 11 + ((clock * 20) % 11), W, 1, i % 2 ? P.blood : P.deep); g.globalAlpha = 1; }
      poly(g, [[0, 78], [W * k, 70], [W * k, 122], [0, 130]], P.blood);
      poly(g, [[0, 78], [W * k, 70], [W * k, 72], [0, 80]], P.red);
      poly(g, [[0, 128], [W * k, 120], [W * k, 122], [0, 130]], P.ink);
      text(g, 'HOMECOMING', 12, 52, P.s3);
      text(g, 'PART ' + (mi + 1) + ' OF 5', W - 12, 52, P.s3, { align: 'right' });
      const nx = -80 + 96 * (1 - (1 - k) ** 3);
      text(g, m.num + '.', nx, 82, P.amber, { scale: 3, shadow: P.ink });
      const big = measure(m.name, 2) <= 200;
      const tx = W + 120 - (W + 120 - (W - 14)) * (1 - (1 - k2) ** 3);
      text(g, m.name, tx, big ? 104 : 108, P.white, { align: 'right', scale: big ? 2 : 1, shadow: P.ink });
      text(g, m.how, W / 2, 146, P.cream, { align: 'center' });
      lamps(g, W / 2 - 18, 170, passed, mi, clock);
      if (mi > 0 && passed[mi - 1] != null) text(g, `${MOVES[mi - 1].num}. ${passed[mi - 1] ? 'PASSED' : 'FAILED'}  +${scores[mi - 1]}`, W / 2, 184, passed[mi - 1] ? P.lime : P.red, { align: 'center' });
      text(g, 'PASS 3 OF 5 TO CLEAR', W / 2, 204, P.s2, { align: 'center' });
      topBar(g, 'TRACK 12  HOMECOMING', total);
    }

    // PASS / FAIL stamped over the scene with the movement's last word.
    function drawStamp(g) {
      const k = Math.min(1, pt * 6), ok = outro.pass;
      const w = Math.round(150 * (1.6 - 0.6 * k)), h = 28, x = W / 2 - w / 2, y = 84;
      g.globalAlpha = 0.85; rect(g, 0, y - 6, W, h + 26, P.ink); g.globalAlpha = 1;
      rect(g, x, y, w, h, ok ? P.forest : P.blood); rect(g, x, y, w, 2, ok ? P.lime : P.red); rect(g, x, y + h - 2, w, 2, ok ? P.lime : P.red);
      if (k >= 1) {
        text(g, ok ? 'PASS' : 'FAIL', W / 2, y + 7, ok ? P.lime : P.cream, { align: 'center', scale: 2, shadow: P.ink });
        if (outro.msg) text(g, outro.msg, W / 2, y + h + 6, P.cream, { align: 'center' });
      }
      line(g, 0, y - 6, W, y - 6, ok ? P.lime : P.red);
    }
    return inst;
  },
};
