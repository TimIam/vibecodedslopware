// Turns the movetext in openings.js into positions the trainer can use.
import { Position, START } from "./chess.js";
import { OPENINGS, CATEGORIES } from "./openings.js";

export const slugOf = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function parse(text, where) {
  const plies = [];
  let pos = new Position(START);
  for (const [, note, word] of text.matchAll(/\{([^}]*)\}|(\S+)/g)) {
    if (note !== undefined) { plies.at(-1).note = note; continue; }
    const san = word.replace("?", ""), move = pos.find(san);
    if (!move) throw new Error(`${where}: ${san} is not a legal move at ply ${plies.length + 1} (${pos.fen()})`);
    const next = pos.play(move);
    plies.push({ san, move, bad: word.endsWith("?"), before: pos, after: next, note: "" });
    pos = next;
  }
  return plies;
}

const ready = new Map();
export function load(id) {
  if (ready.has(id)) return ready.get(id);
  const o = OPENINGS.find((x) => x.id === id);
  if (!o) return null;
  const lines = o.lines.map(([name, text]) => ({ name, slug: slugOf(name), plies: parse(text, `${o.name} / ${name}`) }));
  // The same moves carry the same note in every line of the opening.
  const notes = new Map(), key = (l, i) => l.plies.slice(0, i + 1).map((p) => p.san).join(" ");
  for (const l of lines) l.plies.forEach((p, i) => { if (p.note && !notes.has(key(l, i))) notes.set(key(l, i), p.note); });
  for (const l of lines) l.plies.forEach((p, i) => { p.note ||= notes.get(key(l, i)) || ""; });
  let shared = 0;
  while (lines.every((l) => l.plies[shared + 1] && l.plies[shared].san === lines[0].plies[shared].san)) shared++;
  const out = { ...o, lines, thumb: lines[0].plies[Math.max(1, o.thumb ?? shared) - 1], shared };
  ready.set(id, out);
  return out;
}
export const numbered = (sans) => sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}.${s}`)).join(" ");
export { OPENINGS, CATEGORIES };
