// node loupe-hole/tools/check.mjs [seeds]: every kind of stone, many seeds. A perfect examiner must score 100 and every feature must be reachable.
import assert from "node:assert/strict";
import * as G from "../js/gem.js"; import * as S from "../js/stones.js";
const N = +process.argv[2] || 60; let far = 0, total = 0;
for (const [k, c] of Object.entries(G.CUTS)) { const f = G.facets(c); console.log(k, c.planes.length, "planes,", f.length, "faces"); assert(c.planes.length <= 60 && f.length >= 49); }
for (const kind of Object.keys(S.KINDS)) {
  let worst = 0;
  for (let s = 1; s <= N; s++) {
    const st = S.makeStone(kind, s), cut = G.CUTS[st.cut], t = S.truth(st);
    assert(st.features.length <= 64);
    for (const f of st.features) { assert(S.TAGS[f.tag], f.tag); assert([...f.c, ...f.s, ...f.q].every(Number.isFinite), kind); assert(G.inside(cut, f.c, 0), `${kind} ${f.tag} outside`);
      const a = G.aim(cut, G.I3, f.c, st.n, 1); total++; worst = Math.max(worst, a.err); if (a.err > 0.03) far++; }
    for (const g of [...st.diag, ...Object.values(st.pats)]) assert(S.TAGS[g], g);
    const seen = new Set([...st.features.map((f) => f.tag), ...Object.values(st.pats)]);
    const notes = st.diag.filter((x) => seen.has(x)).map((x) => ({ tag: x, truth: x })); assert(notes.length + st.proof.length >= 2, kind);
    const n = S.needs(t.species, t.origin, t.treat); assert.equal(!!t.origin, n.origin); assert.equal(!!t.treat, n.treat, kind); assert.equal(t.clarity != null, !!n.clarity, kind); if (n.clarity) assert(n.clarity.includes(t.clarity));
    if (t.origin) assert(S.originsFor[t.species].includes(t.origin)); if (t.treat) assert(S.treatsFor(t.species, t.origin).includes(t.treat)); assert(S.speciesFor[st.family].includes(t.species));
    const r = S.score(st, t, notes, st.proof); assert.equal(r.total, 100, kind + JSON.stringify(r.rows)); assert.equal(r.rows.reduce((a, b) => a + b.max, 0), 100);
    const bad = S.score(st, { species: S.speciesFor[st.family].find((x) => x !== t.species) }, [], []); assert(bad.total <= 5);
  }
  console.log(kind.padEnd(9), "ok, worst aim", worst.toFixed(3));
}
console.log(`${far} of ${total} features can't be centered face up`);
