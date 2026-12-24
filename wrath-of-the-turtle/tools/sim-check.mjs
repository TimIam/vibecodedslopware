// The bot plays every chapter from start to finish, with several dice.  node wrath-of-the-turtle/tools/sim-check.mjs [chapter] [-v]
import { World } from "../js/sim.js"; import { LEVELS } from "../js/levels.js"; import { Bot } from "../js/bot.js"; import { run, FLOURISH } from "../js/logo.js";
const only = process.argv[2] && !process.argv[2].startsWith("-") ? process.argv[2] : null, V = process.argv.includes("-v"); let bad = 0;
for (const f of FLOURISH) { let n = 0, m = 0; for (const s of run(f.src)) { n++; m = Math.max(m, Math.hypot(s.x, s.y)); } const ok = n > 20 && m < 12; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} LOGO ${f.name}: ${n} steps, reaches ${m.toFixed(1)}`); }
for (const L of LEVELS) { if (only && L.id !== only) continue;
  for (const seed of [7, 99, 1234]) {
    const w = new World(L, { seed }), b = new Bot(w), got = {}; let nan = false;
    while (!w.done && w.t < 1500) { w.step(1 / 60, b.next()); for (const e of w.events) if (e.type === "task") { got[e.task.id] = Math.round(w.t); if (V) console.log("   ", e.task.id, w.t.toFixed(0)); } w.events.length = 0; if (!Number.isFinite(w.turtle.x + w.turtle.y)) { nan = true; break; } }
    const miss = w.tasks.filter((k) => !k.done).map((k) => `${k.id} ${k.n}/${k.need}`), ok = w.done && !miss.length && !nan; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${L.id} seed ${seed}: ${w.t.toFixed(0)}s, bonks ${w.stats.bonks}, bites ${w.stats.bites}, caught ${w.stats.caught}, ${w.logomo.lines.length} lines of LOGO${miss.length ? `; not done: ${miss.join(", ")}` : ""}${nan ? " NaN!" : ""}`);
  } }
process.exit(bad ? 1 : 0);
