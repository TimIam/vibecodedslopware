// The rules of chess, small and complete: legal moves, SAN in and out, FEN.
// Squares are 0..63 from a8 (0) to h1 (63). Pieces are FEN letters, "" for an empty square.
export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const sq = (name) => name.charCodeAt(0) - 97 + (8 - +name[1]) * 8;
export const nameOf = (s) => "abcdefgh"[s & 7] + (8 - (s >> 3));
export const colorOf = (p) => (p ? (p < "a" ? "w" : "b") : "");

const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const RAYS = { b: DIAG, r: ORTH, q: [...DIAG, ...ORTH], k: [...DIAG, ...ORTH], n: KNIGHT };
const step = (s, [dx, dy]) => {
  const x = (s & 7) + dx, y = (s >> 3) + dy;
  return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : y * 8 + x;
};

export class Position {
  constructor(fen = START) {
    const [rows, turn, castle, ep, half, full] = fen.split(" ");
    this.board = [];
    for (const c of rows.replaceAll("/", "")) +c ? this.board.push(...Array(+c).fill("")) : this.board.push(c);
    this.turn = turn; this.castle = castle === "-" ? "" : castle;
    this.ep = ep === "-" ? -1 : sq(ep); this.half = +half || 0; this.full = +full || 1;
  }
  clone() {
    const p = Object.create(Position.prototype);
    return Object.assign(p, this, { board: this.board.slice() });
  }
  fen() {
    let out = "";
    for (let y = 0; y < 8; y++) {
      let gap = 0;
      for (let x = 0; x < 8; x++) {
        const p = this.board[y * 8 + x];
        if (!p) { gap++; continue; }
        if (gap) out += gap;
        gap = 0; out += p;
      }
      if (gap) out += gap;
      if (y < 7) out += "/";
    }
    return `${out} ${this.turn} ${this.castle || "-"} ${this.ep < 0 ? "-" : nameOf(this.ep)} ${this.half} ${this.full}`;
  }
  attacked(s, by) {
    const b = this.board, is = (t, kinds) => t >= 0 && b[t] && colorOf(b[t]) === by && kinds.includes(b[t].toLowerCase());
    const dy = by === "w" ? 1 : -1;
    if (is(step(s, [1, dy]), "p") || is(step(s, [-1, dy]), "p")) return true;
    if (KNIGHT.some((d) => is(step(s, d), "n")) || RAYS.k.some((d) => is(step(s, d), "k"))) return true;
    for (const [dirs, kinds] of [[DIAG, "bq"], [ORTH, "rq"]]) for (const d of dirs) {
      let t = step(s, d);
      while (t >= 0 && !b[t]) t = step(t, d);
      if (is(t, kinds)) return true;
    }
    return false;
  }
  inCheck(side = this.turn) {
    return this.attacked(this.board.indexOf(side === "w" ? "K" : "k"), side === "w" ? "b" : "w");
  }
  pseudo() {
    const out = [], b = this.board, me = this.turn, foe = me === "w" ? "b" : "w";
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || colorOf(p) !== me) continue;
      const kind = p.toLowerCase();
      if (kind === "p") {
        const dy = me === "w" ? -1 : 1, last = me === "w" ? 0 : 7, home = me === "w" ? 6 : 1;
        const add = (to, extra) => (to >> 3 === last ? "qrbn".split("").forEach((promo) => out.push({ from: s, to, promo })) : out.push({ from: s, to, ...extra }));
        const one = step(s, [0, dy]);
        if (one >= 0 && !b[one]) {
          add(one);
          const two = step(one, [0, dy]);
          if (s >> 3 === home && !b[two]) out.push({ from: s, to: two, double: one });
        }
        for (const dx of [-1, 1]) {
          const t = step(s, [dx, dy]);
          if (t < 0) continue;
          if (b[t] && colorOf(b[t]) === foe) add(t);
          else if (t === this.ep) out.push({ from: s, to: t, passant: t - dy * 8 });
        }
        continue;
      }
      for (const d of RAYS[kind]) {
        let t = step(s, d);
        while (t >= 0) {
          if (b[t]) { if (colorOf(b[t]) === foe) out.push({ from: s, to: t }); break; }
          out.push({ from: s, to: t });
          if (kind === "n" || kind === "k") break;
          t = step(t, d);
        }
      }
      if (kind === "k" && !this.attacked(s, foe)) {
        const K = me === "w" ? "K" : "k", Q = me === "w" ? "Q" : "q";
        if (this.castle.includes(K) && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, foe)) out.push({ from: s, to: s + 2, rook: [s + 3, s + 1] });
        if (this.castle.includes(Q) && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, foe)) out.push({ from: s, to: s - 2, rook: [s - 4, s - 1] });
      }
    }
    return out;
  }
  play(m) {
    const n = this.clone(), b = n.board, p = b[m.from], me = this.turn;
    n.half = p.toLowerCase() === "p" || b[m.to] ? 0 : this.half + 1;
    b[m.to] = m.promo ? (me === "w" ? m.promo.toUpperCase() : m.promo) : p;
    b[m.from] = "";
    if (m.passant !== undefined) b[m.passant] = "";
    if (m.rook) { b[m.rook[1]] = b[m.rook[0]]; b[m.rook[0]] = ""; }
    if (n.castle) {
      const gone = { 60: "KQ", 4: "kq", 63: "K", 56: "Q", 7: "k", 0: "q" };
      for (const s of [m.from, m.to]) for (const c of gone[s] || "") n.castle = n.castle.replace(c, "");
    }
    n.ep = m.double ?? -1;
    n.turn = me === "w" ? "b" : "w";
    if (me === "b") n.full++;
    return n;
  }
  moves() { return this.pseudo().filter((m) => !this.play(m).inCheck(this.turn)); }
  mate() { return this.inCheck() && !this.moves().length; }
  san(m) {
    const p = this.board[m.from].toUpperCase(), to = nameOf(m.to);
    const takes = this.board[m.to] || m.passant !== undefined ? "x" : "";
    let s;
    if (m.rook) s = m.to > m.from ? "O-O" : "O-O-O";
    else if (p === "P") s = (takes ? nameOf(m.from)[0] + "x" : "") + to + (m.promo ? "=" + m.promo.toUpperCase() : "");
    else {
      const rivals = this.moves().filter((o) => o.to === m.to && o.from !== m.from && this.board[o.from] === this.board[m.from]);
      let tell = "";
      if (rivals.length) {
        const file = (x) => x.from & 7, rank = (x) => x.from >> 3, me = nameOf(m.from);
        tell = !rivals.some((o) => file(o) === file(m)) ? me[0] : !rivals.some((o) => rank(o) === rank(m)) ? me[1] : me;
      }
      s = p + tell + takes + to;
    }
    const next = this.play(m);
    return s + (next.inCheck() ? (next.moves().length ? "+" : "#") : "");
  }
  find(san) { return this.moves().find((m) => this.san(m) === san); }
}
