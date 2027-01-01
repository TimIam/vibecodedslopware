// Plays whole campaigns with every people run by the computer and prints how they did. node tools/sim.mjs [games] [turns] [firstSeed]
import { newGame, rivals, autoplay, autoresolve, placesOf, FIDS, study, income, has, armiesOf, graft } from '../js/campaign.js';
import { UNITS } from '../js/data.js';
const [N = 12, T = 80, S0 = 1] = process.argv.slice(2).map(Number), sum = Object.fromEntries(FIDS.map(f => [f, { pl: 0, win: 0, dead: 0, top: 0, inc: 0, gr: 0, gn: 0, gm: 0, q: [] }])); let t0 = Date.now(), wins = [], cann = [], batt = 0, free = 0, used = {};
for (let g = 0; g < N; g++) {
  const S = newGame({ player: FIDS[g % 6], level: 1, seed: S0 + g }); let first = 0;
  const drain = it => { let r = it.next(); while (!r.done) { let a; if (r.value.type === 'battle') { batt++; a = autoresolve(S, r.value.B); } if (r.value.type === 'offer') a = Math.random() < 0.7; r = it.next(a); } };
  while (S.turn <= T && !S.over) { drain(autoplay(S)); drain(rivals(S)); if (!first && FIDS.some(f => has(S, f, 'cannon'))) first = S.turn; if (S.turn === 20 || S.turn === 40) for (const f of FIDS) sum[f].q.push(S.turn === 20 ? placesOf(S, f).length : 0); for (const f of FIDS) if (S.facs[f].alive) { const q = graft(S, f); sum[f].gr += q; sum[f].gn++; sum[f].gm = Math.max(sum[f].gm, q); } S.over && S.over.win === null && (S.over = null, S.player = FIDS.find(f => S.facs[f].alive)); }
  for (const f of FIDS) { const n = placesOf(S, f).length; sum[f].pl += n; sum[f].inc += income(S, f).gross; if (!S.facs[f].alive) sum[f].dead++; for (const a of armiesOf(S, f)) for (const u of a.units) used[u.t] = (used[u.t] || 0) + 1; } const b = FIDS.slice().sort((a, b) => placesOf(S, b).length - placesOf(S, a).length)[0]; sum[b].top++; if (S.over) { sum[S.over.win].win++; wins.push(S.over.turn); } cann.push(first); free += placesOf(S, null).length;
  if (process.env.V) console.log(g, S.over ? 'won by ' + S.over.win + ' t' + S.over.turn : 'open', FIDS.map(f => f + ':' + placesOf(S, f).length + (S.facs[f].alive ? '' : 'x')).join(' '));
}
console.log(`${N} games of ${T} turns in ${((Date.now() - t0) / 1000).toFixed(1)}s; battles/game ${(batt / N).toFixed(0)}; wins at ${wins.join(',')}; first cannon tech ${cann.join(',')}; free towns left ${(free / N).toFixed(1)}`);
for (const f of FIDS) console.log(f.padEnd(7), 'places', (sum[f].pl / N).toFixed(1), ' t20', (sum[f].q.filter(Boolean).reduce((a, b) => a + b, 0) / N).toFixed(1), ' top', sum[f].top, ' won', sum[f].win, ' dead', sum[f].dead, ' gross', (sum[f].inc / N).toFixed(0), ' graft%', (sum[f].gr / sum[f].gn * 100).toFixed(1), ' worst', (sum[f].gm * 100).toFixed(0));
console.log(Object.entries(used).sort((a, b) => b[1] - a[1]).map(q => q.join(' ')).join(', '));
