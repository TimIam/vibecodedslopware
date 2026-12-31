// node loudpad/tools/check.mjs : encodings and sentence cutting.
import assert from "node:assert/strict";
import { decode, encode, pieces, lineCol, ENCODINGS, EOLS, MAX_PIECE } from "../text.js";
const sample = "Héllo “world” – 5€\nsecond line\n\nend";
for (const enc of Object.keys(ENCODINGS)) for (const eol of Object.keys(EOLS)) {
  const back = decode(encode(sample, enc, eol));
  assert.deepEqual(back, { text: sample, enc, eol }, `${enc} ${eol}`);
}
assert.equal(encode("日本", "ansi", "lf"), null);
assert.deepEqual(decode(new Uint8Array()), { text: "", enc: "utf8", eol: "crlf" });
const all = new Uint8Array(256).map((_, i) => i).filter((b) => b !== 13 && b !== 10);
assert.deepEqual([...encode(decode(all).text, "ansi", "lf")], [...all], "every ANSI byte survives");
const t = "First one. Second one!\n\n-----\n* Item\nA wrapped line that\ncarries on here. Done?";
const p = pieces(t);
assert.deepEqual(p.map((x) => x.say), ["First one.", "Second one!", "* Item", "A wrapped line that carries on here.", "Done?"]);
for (const x of p) assert.equal(t.slice(x.start, x.end).replace(/\n/g, " "), x.say);
assert.deepEqual(pieces(t, 11, 22).map((x) => [x.start, x.say]), [[11, "Second one!"]]);
for (const long of ["word ".repeat(400), "x".repeat(2000), "😀a".repeat(500)]) {
  const q = pieces(long); assert(q.every((x) => x.say.length <= MAX_PIECE && long.slice(x.start, x.end) === x.say));
  assert.equal(q.map((x) => x.say).join("").replace(/ /g, ""), long.replace(/ /g, ""));
}
assert.deepEqual([lineCol("ab\ncd", 0), lineCol("ab\ncd", 2), lineCol("ab\ncd", 3), lineCol("ab\ncd", 5)], [{ line: 1, col: 1 }, { line: 1, col: 3 }, { line: 2, col: 1 }, { line: 2, col: 3 }]);
const big = "This is a sentence of ordinary length. ".repeat(26000), at = performance.now(); assert.equal(pieces(big).length, 26000);
console.log(`ok (1 MB cut in ${Math.round(performance.now() - at)} ms)`);
