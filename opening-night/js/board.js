// The board: 64 real buttons for pointer, touch and keyboard, with the pieces sliding above them.
import { nameOf, colorOf } from "./chess.js";
import { pieceSvg, PIECE_NAMES } from "./pieces.js";

export class Board {
  constructor(root, onMove) {
    this.root = root; this.onMove = onMove; this.side = "w"; this.pos = null; this.active = false; this.picked = -1; this.men = new Map(); this.cursor = 52;
    root.innerHTML = '<div class="squares" role="grid" aria-label="Chessboard"></div><div class="men"></div><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="promo" hidden></div>';
    [this.grid, this.layer, this.arrows, this.promo] = root.children;
    this.squares = [];
    for (let i = 0; i < 64; i++) {
      const b = document.createElement("button");
      b.type = "button"; b.tabIndex = -1;
      this.squares.push(b); this.grid.append(b);
    }
    this.grid.addEventListener("keydown", (e) => this.key(e));
    this.grid.addEventListener("click", (e) => { if (e.detail === 0) this.tap(+e.target.dataset.sq); });
    this.grid.addEventListener("pointerdown", (e) => this.down(e));
    root.addEventListener("contextmenu", (e) => e.preventDefault());
    this.orient("w");
  }
  spot(s) { const x = s & 7, y = s >> 3; return this.side === "w" ? [x, y] : [7 - x, 7 - y]; }
  orient(side) {
    this.side = side;
    this.squares.forEach((b, i) => {
      const s = side === "w" ? i : 63 - i, y = i >> 3, x = i & 7;
      b.dataset.sq = s;
      b.className = (x + y) % 2 ? "dk" : "lt";
      b.dataset.rank = x === 0 ? nameOf(s)[1] : ""; b.dataset.file = y === 7 ? nameOf(s)[0] : "";
    });
    if (this.pos) this.set(this.pos, this.last);
  }
  button(s) { return this.squares[this.side === "w" ? s : 63 - s]; }
  place(el, s) { const [x, y] = this.spot(s); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  put(p, s) {
    const el = document.createElement("div");
    el.className = "man"; el.innerHTML = pieceSvg(p); el.dataset.p = p;
    this.place(el, s); this.layer.append(el); this.men.set(s, el);
  }
  // Show a position. With `slide`, the pieces of that move travel; otherwise the board is simply laid out.
  set(pos, last = null, slide = false) {
    this.pos = pos; this.last = last; this.pick(-1); this.promo.hidden = true;
    if (slide && last) {
      const go = (from, to) => { const el = this.men.get(from); if (!el) return; this.men.delete(from); this.men.get(to)?.remove(); this.men.set(to, el); this.place(el, to); };
      if (last.passant !== undefined) { this.men.get(last.passant)?.remove(); this.men.delete(last.passant); }
      go(last.from, last.to);
      if (last.rook) go(...last.rook);
    }
    let ok = slide;
    if (ok) for (let s = 0; s < 64; s++) if ((this.men.get(s)?.dataset.p || "") !== pos.board[s]) { ok = false; break; }
    if (!ok) { this.layer.replaceChildren(); this.men.clear(); pos.board.forEach((p, s) => p && this.put(p, s)); }
    const check = pos.inCheck() ? pos.board.indexOf(pos.turn === "w" ? "K" : "k") : -1;
    this.squares.forEach((b) => {
      const s = +b.dataset.sq, p = pos.board[s];
      b.setAttribute("aria-label", nameOf(s) + (p ? `, ${colorOf(p) === "w" ? "white" : "black"} ${PIECE_NAMES[p.toLowerCase()]}` : ""));
      b.classList.toggle("last", !!last && (s === last.from || s === last.to));
      b.classList.toggle("check", s === check);
      b.tabIndex = s === this.cursor ? 0 : -1;
    });
  }
  enable(on) { this.active = on; this.root.classList.toggle("live", on); if (!on) this.pick(-1); }
  pick(s) {
    this.picked = s;
    const to = new Set(s < 0 ? [] : this.pos.moves().filter((m) => m.from === s).map((m) => m.to));
    this.squares.forEach((b) => { const q = +b.dataset.sq; b.classList.toggle("picked", q === s); b.classList.toggle("can", to.has(q)); });
  }
  mine(s) { return this.active && this.pos && colorOf(this.pos.board[s]) === this.pos.turn; }
  tap(s) {
    if (!this.active) return;
    if (this.picked >= 0 && s !== this.picked && !this.mine(s)) return this.attempt(this.picked, s);
    this.pick(this.mine(s) && s !== this.picked ? s : -1);
  }
  attempt(from, to) {
    const found = this.pos.moves().filter((m) => m.from === from && m.to === to);
    this.pick(-1);
    if (!found.length) return false;
    if (found.length === 1) { this.onMove(found[0]); return true; }
    this.promo.innerHTML = "<span>Promote to</span>";
    for (const m of found) {
      const b = document.createElement("button"), p = this.pos.turn === "w" ? m.promo.toUpperCase() : m.promo;
      b.type = "button"; b.innerHTML = pieceSvg(p); b.setAttribute("aria-label", PIECE_NAMES[m.promo]);
      b.onclick = () => { this.promo.hidden = true; this.onMove(m); };
      this.promo.append(b);
    }
    this.promo.hidden = false; this.promo.querySelector("button").focus();
    return true;
  }
  down(e) {
    const b = e.target.closest("button");
    if (!b || !this.active || e.button) return;
    const s = +b.dataset.sq;
    if (!this.mine(s)) { if (this.picked >= 0) this.attempt(this.picked, s); return; }
    const was = this.picked === s, el = this.men.get(s), box = this.root.getBoundingClientRect(), cell = box.width / 8, x0 = e.clientX, y0 = e.clientY;
    this.pick(s);
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      moved = true; el.classList.add("held");
      el.style.transform = `translate(${ev.clientX - box.left - cell / 2}px,${ev.clientY - box.top - cell / 2}px)`;
    };
    const end = (ev) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      if (!moved) { if (was) this.pick(-1); return; }
      const x = Math.floor((ev.clientX - box.left) / cell), y = Math.floor((ev.clientY - box.top) / cell);
      const inside = ev.type === "pointerup" && x >= 0 && x < 8 && y >= 0 && y < 8;
      const to = inside ? +this.squares[y * 8 + x].dataset.sq : s;
      this.place(el, s);
      if (to !== s && this.active) this.attempt(s, to); else this.pick(-1);
      requestAnimationFrame(() => el.classList.remove("held"));
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }
  key(e) {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (e.key === "Escape") return this.pick(-1);
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const i = this.squares.indexOf(e.target), j = i + d;
    if (j < 0 || j > 63 || (Math.abs(d) === 1 && i >> 3 !== j >> 3)) return;
    this.squares[i].tabIndex = -1; this.squares[j].tabIndex = 0; this.squares[j].focus();
    this.cursor = +this.squares[j].dataset.sq;
  }
  arrow(move) {
    if (!move) return this.arrows.replaceChildren();
    const [x1, y1] = this.spot(move.from).map((v) => v + 0.5), [x2, y2] = this.spot(move.to).map((v) => v + 0.5);
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, w = 0.09, h = 0.24, tip = len - 0.12, neck = tip - 0.42;
    const pt = (a, b) => `${(x1 + ux * a - uy * b).toFixed(3)},${(y1 + uy * a + ux * b).toFixed(3)}`;
    this.arrows.innerHTML = `<polygon points="${[pt(0.3, w), pt(neck, w), pt(neck, h), pt(tip, 0), pt(neck, -h), pt(neck, -w), pt(0.3, -w)].join(" ")}"/>`;
  }
  mark(s) { this.squares.forEach((b) => b.classList.toggle("hint", +b.dataset.sq === s)); }
  shake() { this.root.classList.remove("no"); void this.root.offsetWidth; this.root.classList.add("no"); }
}
