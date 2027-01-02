import test from "node:test";
import assert from "node:assert/strict";
import { parse, inline, plain, encode, decode, onlyEmoji } from "../public/js/markdown.js";

const is = (src, want) => assert.deepEqual(inline(src), want, src);

test("inline marks", () => {
  is("a **b** c", ["a ", { t: "b", c: ["b"] }, " c"]);
  is("*i* _i_", [{ t: "i", c: ["i"] }, " ", { t: "i", c: ["i"] }]);
  is("***x***", [{ t: "b", c: [{ t: "i", c: ["x"] }] }]);
  is("**a *b* c**", [{ t: "b", c: ["a ", { t: "i", c: ["b"] }, " c"] }]);
  is("||secret||", [{ t: "spoiler", c: ["secret"] }]);
  is("~~no~~ __under__", [{ t: "s", c: ["no"] }, " ", { t: "u", c: ["under"] }]);
});
test("things that only look like marks", () => {
  for (const s of ["snake_case_name", "2 * 3 * 4", "a ** b", "**", "****", "_", "* not", "a_b", "||", "5*4", "~"]) is(s, [s]);
  is("\\*not\\*", ["*not*"]);
  is("`**raw**`", [{ t: "code", text: "**raw**" }]);
  is("``a ` b``", [{ t: "code", text: "a ` b" }]);
});
test("links", () => {
  const a = (u, c = [u]) => ({ t: "a", href: u, c });
  is("see https://x.com/a_b_c.", ["see ", a("https://x.com/a_b_c"), "."]);
  is("(https://en.wikipedia.org/wiki/Cord_(x))", ["(", a("https://en.wikipedia.org/wiki/Cord_(x)"), ")"]);
  is("[hi](https://x.com)", [a("https://x.com", ["hi"])]);
  is("[hi](javascript:alert(1))", ["[hi](javascript:alert(1))"]);
  is("<https://x.com>", [a("https://x.com")]);
});
test("tokens", () => {
  is("<@ab-1> <#c> <:blob:f1>", [{ t: "user", id: "ab-1" }, " ", { t: "channel", id: "c" }, " ", { t: "emoji", name: "blob", id: "f1" }]);
  is("@everyone me@here.com", [{ t: "everyone", text: "@everyone" }, " me@here.com"]);
  is("<script>", ["<script>"]);
});
test("blocks", () => {
  assert.deepEqual(parse("# T\n> a\n> b\n- one\n  - two\n3. three\nend"), [
    { t: "h1", c: ["T"] }, { t: "quote", c: ["a\nb"] }, { t: "li", depth: 0, n: undefined, c: ["one"] },
    { t: "li", depth: 1, n: undefined, c: ["two"] }, { t: "li", depth: 0, n: "3", c: ["three"] }, { t: "p", c: ["end"] }]);
  assert.deepEqual(parse("x\n```js\nlet a = `1`;\n\n# no\n```\ny"), [{ t: "p", c: ["x"] }, { t: "pre", lang: "js", text: "let a = `1`;\n\n# no" }, { t: "p", c: ["y"] }]);
  assert.deepEqual(parse("```one line```"), [{ t: "pre", lang: "", text: "one line" }]);
  assert.deepEqual(parse("``` never closed"), [{ t: "p", c: ["``` never closed"] }]);
});
test("typed and stored forms", () => {
  const find = { user: (n) => ({ ann: "A", "bob.b": "B" })[n], channel: (n) => ({ general: "G" })[n], emoji: (n) => ({ blob: "<:blob:F>", smile: "😄" })[n] };
  assert.equal(encode("hi @ann. @bob.b, @nobody #general :blob: :smile: :nah:", find), "hi <@A>. <@B>, @nobody <#G> <:blob:F> 😄 :nah:");
  assert.equal(encode("`@ann` a@ann.com ```\n:blob:```", find), "`@ann` a@ann.com ```\n:blob:```");
  assert.equal(encode("<:blob:F> at 10:30:15", find), "<:blob:F> at 10:30:15");
  const name = { user: (i) => ({ A: "ann" })[i], channel: (i) => ({ G: "general" })[i], emoji: (n) => ({ blob: "F" })[n] };
  assert.equal(decode("<@A> <@Z> <#G> <:blob:F> <:blob:other>", name), "@ann <@Z> #general :blob: <:blob:other>");
});
test("previews hide spoilers; emoji-only is spotted", () => {
  assert.equal(plain("**hi** <@A> ||ending||\n- x", { user: () => "Ann" }), "hi @Ann ▇▇▇ x");
  assert.ok(onlyEmoji(parse("😀 👩‍🚀 <:blob:F>")));
  for (const s of ["hi 😀", "1", "", "#"]) assert.ok(!onlyEmoji(parse(s)), s);
});
test("hostile input stays quick", () => {
  for (const s of ["**", "*a", "_", "||", "`", "[", "``` ", "```", "> ", "<", "h", "https://a(", "**a", "* ", "**_~~||"]) {
    const t = performance.now();
    parse(s.repeat(Math.floor(20_000 / s.length)));
    const ms = performance.now() - t;
    assert.ok(ms < 400, `${JSON.stringify(s)} took ${ms.toFixed()} ms`);
  }
});
