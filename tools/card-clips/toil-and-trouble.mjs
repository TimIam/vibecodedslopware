// Plans a run on the game's own headless simulation (like tools/bot.mjs), then plays those buttons in the real game.
import { createWorld, step } from "../../toil-and-trouble/js/world.js";
import { allLevels } from "../../toil-and-trouble/js/worlds.js";
const K = 8, LEVELS = allLevels();
const MOVES = [{ right: 1, act: 1 }, { right: 1, act: 1, jump: 1 }, { right: 1 }, { right: 1, jump: 1 }, { right: 1, act: 2 }, { right: 1, act: 2, jump: 1 }, { jump: 1 }, {}, { left: 1 }];
const input = (a, i) => ({ left: a.left || 0, right: a.right || 0, up: 0, down: 0, act: a.act === 2 ? (i < 2 ? 1 : 0) : a.act || 0, jump: a.jump || 0, tag: 0, pause: 0 });
function clone(g) { const { def, press, rel, map, ...rest } = g, c = structuredClone({ ...rest, map: { ...map, chars: null, spawns: null } }); c.def = def; c.map.chars = map.chars; c.map.spawns = map.spawns; return c; }
function plan(id, frames) {
  const L = LEVELS.find((l) => l.id === id), foes = (g) => g.ents.filter((e) => e.type === "enemy" && !e.dead).length;
  let beam = [{ g: createWorld(L, { lives: 5, cards: 0, letters: {} }, { nofx: true, party: ["mags", "pip"] }), path: [] }];
  for (let n = 0; n < frames; n += K) {
    const next = new Map();
    for (const b of beam) for (const a of MOVES) {
      const g = clone(b.g); let ok = true;
      for (let i = 0; i < K && ok; i++) { step(g, input(a, i)); g.ev.length = 0; ok = g.p.state !== "dead" && g.state !== "clear"; }
      if (!ok) continue;
      const s = g.p.x + g.run.cards * 14 + (g.partner ? 80 : 0) - foes(g) * 30 + (g.p.y > 190 ? -20 : 0);
      const k = [g.p.x >> 3, g.p.y >> 3, Math.round(g.p.vy), g.run.cards].join();
      if (!next.has(k) || next.get(k).s < s) next.set(k, { g, path: [...b.path, a], s });
    }
    if (!next.size) break;
    beam = [...next.values()].sort((x, y) => y.s - x.s).slice(0, 14);
  }
  return { list: beam[0].path.flatMap((a) => Array.from({ length: K }, (_, i) => input(a, i))), x: beam[0].g.p.x };
}
const CUTS = [["hallo1", 200, 3.2], ["hallo5", 260, 2.8], ["xmas1", 200, 3]];
const plans = CUTS.map(([id, from, secs]) => plan(id, from + secs * 60));
export default {
  viewport: [960, 540], poster: 1.6, crf: 29,
  css: "#wrap{position:fixed!important;inset:0!important}#wrap canvas,canvas{box-shadow:none!important}",
  async setup(page) { await page.waitForFunction("window.__tt&&__tt.st.t>0.2"); await page.evaluate("dispatchEvent(new Event('resize'))"); },
  async play(page, clip) {
    for (let c = 0; c < CUTS.length; c++) {
      const [id, from, secs] = CUTS[c], { list, x } = plans[c];
      await page.evaluate(([id, pre]) => { __tt.freeze(true); __tt.start(id); for (const i of pre) __tt.step(1, i); }, [id, list.slice(0, from)]);
      await clip.run(secs, (f) => page.evaluate((two) => { for (const i of two) __tt.step(1, i); }, list.slice(from + f * 2, from + f * 2 + 2)));
      console.log(id, "planned x", Math.round(x), "played x", await page.evaluate("Math.round(__tt.g.p.x)"));
    }
  },
};
