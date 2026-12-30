// Ratings from blind votes: a Bradley-Terry fit, the usual way to rank from "A or B?" answers. It weighs who was
// beaten, so an entry cannot climb by meeting only weak ones. Shared by the page and the tests.
//
// pairs: [[lo, hi, loWins, hiWins], ...]. 1000 is average; 400 points more means ten wins to one.
const PRIOR = 1; // everyone starts with one win and one loss against an average bust, which keeps early scores calm

export function standings(ids, pairs) {
  const at = new Map(ids.map((id, i) => [id, i])), n = ids.length;
  const wins = new Array(n).fill(0), games = new Array(n).fill(0), met = ids.map(() => []);
  for (const [lo, hi, w, l] of pairs) {
    const a = at.get(lo), b = at.get(hi);
    if (a == null || b == null) continue; // a bust that has been taken down
    wins[a] += w; wins[b] += l; games[a] += w + l; games[b] += w + l;
    met[a].push([b, w + l]); met[b].push([a, w + l]);
  }
  let s = new Array(n).fill(1);
  for (let it = 0; it < 500; it++) {
    const next = s.map((si, i) => (wins[i] + PRIOR) / (met[i].reduce((d, [j, k]) => d + k / (si + s[j]), 0) + 2 * PRIOR / (si + 1)));
    const mean = Math.exp(next.reduce((t, x) => t + Math.log(x), 0) / (n || 1));
    const done = next.every((x, i) => Math.abs(x / mean - s[i]) < 1e-9);
    s = next.map((x) => x / mean);
    if (done) break;
  }
  const rows = ids.map((id, i) => {
    const p = (j) => s[i] / (s[i] + s[j]);
    const info = met[i].reduce((t, [j, k]) => t + k * p(j) * (1 - p(j)), 0) + 2 * PRIOR * (s[i] / (s[i] + 1)) * (1 / (s[i] + 1));
    return { id, wins: wins[i], losses: games[i] - wins[i], votes: games[i],
      score: Math.round(1000 + 400 * Math.log10(s[i])), give: Math.round(1.96 / Math.sqrt(info) * 400 / Math.LN10) };
  });
  // Busts nobody has judged yet come last, without a place.
  return rows.sort((a, b) => !a.votes - !b.votes || b.score - a.score || b.votes - a.votes || a.id.localeCompare(b.id));
}
