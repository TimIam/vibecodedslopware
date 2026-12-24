// A small LOGO: enough of the language to run the escape flourishes (and the ones on the title page).
// run(src) is a generator of steps: {cmd, x, y, h, pen, color}, y up, h clockwise degrees from north.
const ALIAS = { FORWARD: "FD", BACK: "BK", RIGHT: "RT", LEFT: "LT", PENUP: "PU", PENDOWN: "PD", SETPENCOLOR: "SETPC" };
const lex = (s) => s.toUpperCase().match(/\[|\]|[-+*/()]|:[A-Z]+|"[A-Z]+|[A-Z]+|\d*\.?\d+/g) || [];
export function* run(src, s = { x: 0, y: 0, h: 0, pen: true, color: 0 }, procs = {}) {
  const tk = lex(src);
  yield* block(tk, 0, tk.length, {});
  function close(i) { let d = 1; while (d) { i++; if (tk[i] === "[") d++; else if (tk[i] === "]") d--; if (i > tk.length) throw new Error("LOGO: missing ]"); } return i; }
  function num(i, v) { // left to right, * and / before + and -
    const atom = (i) => { const t = tk[i]; if (t === "-") { const [a, j] = atom(i + 1); return [-a, j]; } if (t === "(") { const [a, j] = num(i + 1, v); return [a, j + 1]; } if (t === "REPCOUNT") return [v.rep || 0, i + 1]; if (t[0] === ":") return [v[t] ?? 0, i + 1]; if (isNaN(+t)) throw new Error(`LOGO: not a number: ${t}`); return [+t, i + 1]; };
    const term = (i) => { let [a, j] = atom(i); while (tk[j] === "*" || tk[j] === "/") { const o = tk[j], [b, k] = atom(j + 1); a = o === "*" ? a * b : a / b; j = k; } return [a, j]; };
    let [a, j] = term(i); while (tk[j] === "+" || (tk[j] === "-" && tk[j + 1] !== undefined)) { const o = tk[j], [b, k] = term(j + 1); a = o === "+" ? a + b : a - b; j = k; } return [a, j];
  }
  function* block(tk, i, end, v) {
    while (i < end) {
      let c = tk[i++]; c = ALIAS[c] || c;
      if (c === "REPEAT") { const [n, j] = num(i, v), e = close(j); for (let k = 1; k <= n; k++) yield* block(tk, j + 1, e, { ...v, rep: k }); i = e + 1; }
      else if (c === "TO") { const name = tk[i++], args = []; while (tk[i]?.[0] === ":") args.push(tk[i++]); const a = i; while (tk[i] !== "END") i++; procs[name] = { args, a, e: i }; i++; }
      else if (procs[c]) { const p = procs[c], w = {}; for (const a of p.args) { const [n, j] = num(i, v); w[a] = n; i = j; } yield* block(tk, p.a, p.e, w); }
      else if (["FD", "BK", "RT", "LT", "SETPC"].includes(c)) {
        const [n, j] = num(i, v); i = j;
        if (c === "RT") s.h += n; else if (c === "LT") s.h -= n; else if (c === "SETPC") s.color = n;
        else { const a = s.h * Math.PI / 180, d = c === "FD" ? n : -n; s.x += Math.sin(a) * d; s.y += Math.cos(a) * d; }
        yield { cmd: `${c} ${Math.round(n * 10) / 10}`, move: c === "FD" || c === "BK", ...s };
      } else if (c === "PU" || c === "PD") { s.pen = c === "PD"; yield { cmd: c, ...s }; }
      else if (c === "HOME") { s.x = s.y = s.h = 0; yield { cmd: c, move: true, ...s }; }
      else throw new Error(`I DON'T KNOW HOW TO ${c}`);
    }
  }
}
// One flourish for each chapter, as Seymour would type it. Sizes are in paces.
export const FLOURISH = [
  { name: "rosette", src: "REPEAT 12 [SETPC REPCOUNT REPEAT 4 [FD 4 RT 90] RT 30]" },
  { name: "sea star", src: "REPEAT 18 [SETPC REPCOUNT FD 7.5 RT 160]" },
  { name: "lift-off", src: "REPEAT 34 [SETPC REPCOUNT FD REPCOUNT * 0.24 RT 89]" },
  { name: "moonflower", src: "REPEAT 8 [SETPC REPCOUNT * 2 REPEAT 2 [REPEAT 9 [FD 0.75 RT 10] RT 90] RT 45]" },
  { name: "choir", src: "REPEAT 24 [SETPC REPCOUNT REPEAT 3 [FD 5 RT 120] RT 15]" },
  { name: "tortoise", src: "REPEAT 6 [SETPC REPCOUNT REPEAT 6 [FD 2.6 LT 60] RT 60] REPEAT 6 [SETPC 12 + REPCOUNT PU FD 5.2 PD REPEAT 8 [FD 0.6 RT 45] PU BK 5.2 PD RT 60]" },
];
