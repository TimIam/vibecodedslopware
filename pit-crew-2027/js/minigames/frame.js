import { layout, stop, spots, X, E, CY, BAULK, D, R } from './billiards.js';

let high = 0;
export function frame(versus = false) {
  const balls = layout(),
    white = balls[0];
  const f = {
    balls,
    white,
    versus,
    player: 0,
    scores: [0, 0],
    run: 0,
    high,
    on: 'red',
    finished: false,
    hand: true,
    shots: 0,
  };
  const free = (b, x, y) => balls.every((p) => p === b || !p.on || Math.hypot(x - p.x, y - p.y) >= 2 * R);
  function place(x, y) {
    if (x > BAULK || Math.hypot(x - BAULK, y - CY) > D || !free(white, x, y)) return false;
    Object.assign(white, { x, y, on: true });
    stop(white);
    return true;
  }
  function inHand() {
    f.hand = true;
    if (place(BAULK - 15, CY + 14)) return;
    for (let x = BAULK; x > BAULK - D; x--) for (let y = CY - D; y < CY + D; y++) if (place(x, y)) return;
  }
  function respot(b) {
    stop(b);
    b.on = true;
    const own = spots[b.k];
    for (const [x, y] of [own, ...Object.values(spots).reverse()]) {
      if (free(b, x, y)) {
        b.x = x;
        b.y = y;
        return;
      }
    }
    for (const sign of [1, -1])
      for (let x = own[0]; x >= X + R && x <= E - R; x += sign * 0.2) {
        if (free(b, x, own[1])) {
          b.x = x;
          b.y = own[1];
          return;
        }
      }
  }
  function judge({ pots, first }) {
    const colours = pots.filter((b) => b.value > 1).sort((a, b) => b.value - a.value);
    const reds = pots.filter((b) => b.k === 'red');
    const left = balls.some((b) => b.on && b.k === 'red');
    const choice = f.on === 'colour';
    const legal = (b) => (choice ? b.value > 1 : b.k === f.on);
    let reason = '';
    if (!white.on) reason = 'IN-OFF';
    else if (!first) reason = 'NO CONTACT';
    else if (!legal(first)) reason = first.k.toUpperCase() + ' FIRST';
    else if (pots.some((b) => !legal(b) || (choice && b !== first))) reason = 'WRONG BALL POTTED';
    const end = f.on === 'black' && (reason || pots.length);
    const opponent = 1 - f.player;
    let msg = '';
    if (reason) {
      const onValue = balls.find((b) => b.k === f.on)?.value || 0;
      const penalty = Math.max(4, onValue, first?.value || 0, ...pots.map((p) => p.value));
      if (versus) f.scores[opponent] += penalty;
      msg = 'FOUL  /  ' + reason + (versus ? '   +' + penalty + ' TO P' + (opponent + 1) : '');
      if (!white.on) inHand();
    } else if (pots.length) {
      const points = pots.reduce((s, b) => s + b.value, 0);
      f.run += points;
      f.scores[f.player] += points;
      high = Math.max(high, f.run);
      f.high = high;
      msg = '+' + points + '   ' + pots[0].k.toUpperCase() + (reds.length > 1 ? 'S' : '');
    }
    if (reason || !pots.length) {
      if (!reason && f.run) msg = 'BREAK ENDS ON ' + f.run;
      f.run = 0;
      if (versus) f.player = opponent;
    }
    if (end) {
      if (versus && f.scores[0] === f.scores[1]) {
        respot(balls[7]);
        inHand();
        f.on = 'black';
        return 'TIED  /  RE-SPOTTED BLACK';
      }
      f.finished = true;
      return versus
        ? 'FRAME TO PLAYER ' + (f.scores[0] > f.scores[1] ? 1 : 2)
        : 'FRAME COMPLETE   /   ' + f.scores[0] + ' POINTS';
    }
    if (reason || choice) for (const b of colours) respot(b);
    if (!reason && reds.length) f.on = 'colour';
    else f.on = left ? 'red' : balls.find((b) => b.value > 1 && b.on).k;
    return msg;
  }
  return Object.assign(f, { place, judge });
}
