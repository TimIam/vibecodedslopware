// A visitor's ballot. picks: [[id, stars, placed], ...], best first. Stars and order always agree: stars put a bust in
// its place, and dragging it somewhere else gives it the stars that fit there. `placed` marks a bust put there by hand.
// Stars are the tiers too: 5 is S, 1 is D, and 0 is the one below.
export const TIERS = ["Crime against humanity", "D", "C", "B", "A", "S"];
const without = (picks, id) => picks.filter((p) => p[0] !== id);

export function rate(picks, id, stars) {
  const rest = without(picks, id);
  if (stars == null) return rest;
  let at = rest.findIndex((p) => p[1] < stars); if (at < 0) at = rest.length;
  return [...rest.slice(0, at), [id, stars, false], ...rest.slice(at)];
}
export function move(picks, id, to) {
  const mine = picks.find((p) => p[0] === id), rest = without(picks, id);
  if (!mine) return picks;
  const stars = Math.min(rest[to - 1]?.[1] ?? 5, Math.max(rest[to]?.[1] ?? 0, mine[1]));
  return [...rest.slice(0, to), [id, stars, true], ...rest.slice(to)];
}
export function place(picks, id, stars, nth) {
  const rest = without(picks, id), above = rest.filter((p) => p[1] > stars).length, same = rest.filter((p) => p[1] === stars).length;
  const at = above + Math.max(0, Math.min(same, nth));
  return [...rest.slice(0, at), [id, stars, true], ...rest.slice(at)];
}
export const crown = (picks, id) => [[id, 5, true], ...without(picks, id)];

// The knockout: who is still in, next pair first. The loser is out, the winner goes to the back of the line.
export function standing(order, duels) {
  let line = [...order];
  for (const [win, lose] of duels) line = [...line.filter((id) => id !== win && id !== lose), win];
  // A bust that joined after the last match stands behind the winner.
  return line.length === 2 && duels.length && line[1] === duels.at(-1)[0] ? line.reverse() : line;
}
