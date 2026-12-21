// The Endgame is We: the blind date. A partner for anyone playing alone, and the player the tests use. It reads the
// world and returns the same input a person would; it knows nothing a person could not see. Not part of the rules: only
// its input goes into the game, so it may use what it likes as long as whoever runs it sends that input to both sides.
import { living, gap, duoReady, middle, REVIVE } from './pair.js';
const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const NONE = () => ({ mx: 0, my: 0, ax: 0, ay: 0, press: {}, hold: {} });

export function createBot(skill = 1) {
  const S = { t: 0, wander: 0, path: null, stuck: 0, lx: 0, ly: 0, side: 1, think: 0, last: null };
  return function bot(g, who) {
    const k = g.kits[who], b = k.boss, o = g.kits[1 - who].boss, inp = NONE();
    S.t++;
    if (b.dead || g.scene || k.entering || g.walkoff) return inp;
    const foes = g.units.filter(u => !u.dead && !u.gone && u.state !== 'flee' && !u.wallEntry && u.role !== 'rider');
    for (const c of g.critters) if (/^moo_/.test(c.kind)) foes.push(c);
    for (const u of g.units) if (u.role === 'rider' && !u.dead) { if (u.state === 'climb' && u.tb === who) { if (S.t % 4 === 0) inp.press.space = inp.press.shake = true; } else if (u.state !== 'leave') foes.push(u); }
    const D = u => hyp(u.x - b.x, u.y - b.y);
    let near = null, nd = 1e9; const score = u => D(u) - (u.role === 'healer' ? 14 : 0) - (u.cls === 'chaperone' ? 16 : 0) - (u.hook ? 40 : 0) - (u.stun > 0 ? 10 : 0) + (u.cls === 'officiant' && u.bless > 0 && hyp(o.x - u.x, o.y - u.y) > 60 ? 40 : 0);
    for (const u of foes) { const d = score(u); if (d < nd) { nd = d; near = u; } }
    const goal = g.map.level.goal?.(g, who);
    let tx = b.x, ty = b.y, stop = 3, aim = near || o;

    // what to do, most pressing first
    const n45 = foes.filter(u => D(u) < 40).length;
    const zone = g.zones.find(z => !z.done && z.T - z.t < 1 && hyp(b.x - z.x, b.y - z.y) < z.r + 9);
    const goo = g.goo.find(q => hyp(b.x - q.x, b.y - q.y) < q.r + 7);
    if (o.dead && !(g.chap > g.t && near && D(near) < 60)) { tx = o.x; ty = o.y; stop = (g.map.reviveR || REVIVE.r) * 0.6; }
    else if (near && D(near) < (goal ? 62 : 400)) {
      const a = Math.atan2(b.y - near.y, b.x - near.x); tx = near.x + Math.cos(a) * 17; ty = near.y + Math.sin(a) * 17; stop = 4;
      if (goal && hyp(goal.x - b.x, goal.y - b.y) < 16) { tx = goal.x; ty = goal.y; }
    } else if (goal) { tx = goal.x; ty = goal.y; stop = 4; }
    else if (g.map.mode === 'chaos') {
      if (!S.prop || S.prop.state !== 'up' || S.t % 240 === 0) {
        let best = null, bs = 1e9;
        for (const p of g.props) if (p.state === 'up' && !p.gate && p.maxhp < 1e6) { const s = hyp(p.x - b.x, p.y - b.y) + hyp(p.x - o.x, p.y - o.y) * 0.6 + (p.maxhp > 200 ? 20 : 0) ; if (s < bs) { bs = s; best = p; } }
        S.prop = best;
      }
      if (S.prop) { tx = S.prop.x; ty = S.prop.y; stop = S.prop.w ? S.prop.w / 2 + 8 : S.prop.r + 8; if (S.prop.maxhp <= 1) stop = 0; aim = near && D(near) < 60 ? near : S.prop; }
    } else if (hyp(o.x - b.x, o.y - b.y) > 50) { tx = o.x; ty = o.y; stop = 40; }
    if (zone) { const a = Math.atan2(b.y - zone.y, b.x - zone.x) || S.side; tx = b.x + Math.cos(a) * 30; ty = b.y + Math.sin(a) * 30; stop = 0; }
    else if (goo && !o.dead) { const a = Math.atan2(b.y - goo.y, b.x - goo.x); tx = b.x + Math.cos(a) * 30; ty = b.y + Math.sin(a) * 30; stop = 0; }
    else {   // fire on the floor
      const f = b.hp < b.maxhp * 0.35 && !o.dead && gap(g) > 40 && !goal;
      if (f) { tx = o.x; ty = o.y; stop = 26; }
    }
    let dx = tx - b.x, dy = ty - b.y; const l = hyp(dx, dy);
    if (l > stop && l > 0.5) {
      dx /= l; dy /= l;
      // round whatever is in the way
      if (S.t % 20 === 0) { S.stuck = hyp(b.x - S.lx, b.y - S.ly) < 2.2 ? S.stuck + 1 : Math.max(0, S.stuck - 1); S.lx = b.x; S.ly = b.y; if (S.stuck > 2) { S.det = 55; S.side = -S.side; S.stuck = 0; } }
      if (S.det > 0) { S.det--; const q = S.side; [dx, dy] = [dx * 0.3 - dy * q, dy * 0.3 + dx * q]; }
      inp.ax = Math.round(dx * 8) / 8; inp.ay = Math.round(dy * 8) / 8;
    } else S.stuck = 0;
    if (aim) { inp.mx = aim.x; inp.my = aim.y; } else { inp.mx = b.x + Math.cos(b.face) * 40; inp.my = b.y + Math.sin(b.face) * 40; }

    // claws and the rest
    const ready = id => k.slots.includes(id) && !(b.cd[id] > 0) && !b.act;
    const cast = id => { inp.press['slot' + k.slots.indexOf(id)] = true; };
    const ad = aim ? D(aim) : 999, beside = aim && aim === near;
    if (duoReady(g) && (foes.filter(u => { const m = middle(g); return hyp(u.x - m.x, u.y - m.y) < 100; }).length > 7 || b.hp < b.maxhp * 0.3 || o.hp < o.maxhp * 0.3 || near?.cls === 'officiant' || near?.kind === 'moo_mino')) inp.press.duo = true;
    if (S.t % Math.round(9 / skill) === 0 && !b.act) {
      if (ready('ice') && n45 > 3) cast('ice');
      else if (ready('summon') && near && ad < 90) cast('summon');
      else if (ready('haste') && !near && goal) cast('haste');
      else if (ready('breath') && beside && ad < 60) cast('breath');
      else if (ready('stomp') && (n45 > 1 || (aim && ad < 26))) cast('stomp');
      else if (ready('beam') && near && ad < 120 && foes.length > 4) cast('beam');
      else if (ready('charge') && beside && ad < 50 && !goal) cast('charge');
      else if (ready('tail') && n45 > 2) cast('tail');
      else if (!(b.cd.roar > 0) && n45 > 6 && b.hp < b.maxhp * 0.6) inp.press.space = true;
    }
    if (aim && ad < 34) inp.hold.slot0 = true;
    return inp;
  };
}

// what it buys with its points: [action, id] or null when it is done
const WANT = ['tail', 'fur', 'ice', 'haste', 'swipe', 'stomp', 'breath', 'fur', 'summon', 'swipe', 'stomp', 'charge', 'beam', 'breath', 'tail', 'swipe', 'stomp', 'summon', 'beam', 'ice', 'fur', 'roar'];
export function botShop(W, g, who) {
  const was = g.who; g.who = who;
  try {
    if (g.boss.hp < g.boss.maxhp * 0.8 && W.healOffer(g).afford > 40) return ['heal'];
    for (const id of WANT) {
      const o = W.abilityOffer(g, id);
      if (!o.owned && o.buyCost != null) { if (o.buyCost <= g.points && (o.it.passive || g.slots.includes(null))) return ['buy', id]; continue; }
      if (o.upCost != null && o.upCost <= g.points) return ['up', id];
    }
    return null;
  } finally { g.who = was; }
}
