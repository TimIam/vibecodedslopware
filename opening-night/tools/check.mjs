// node opening-night/tools/check.mjs          rules (perft) and every line: legal, notes, endings
// node opening-night/tools/check.mjs --deep   also looks for blunders with a small search (minutes, all cores but two)
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";
import { Position, START } from "../js/chess.js";
import { OPENINGS, CATEGORIES, load } from "../js/lines.js";

const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
function score(p) {
  let t = 0;
  for (let s = 0; s < 64; s++) {
    const c = p.board[s];
    if (!c) continue;
    const k = c.toLowerCase(), w = c !== k, x = s & 7, y = w ? 7 - (s >> 3) : s >> 3;
    const mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs((s >> 3) - 3.5));
    let v = VAL[k] + (k === "n" ? mid * 12 : k === "b" ? mid * 6 : k === "p" ? (x > 1 && x < 6 ? y * 7 : y * 2) : k === "q" ? mid * 2 : 0);
    if (k === "k") v += y === 0 && (x > 5 || x < 3) ? 40 : -y * 25;
    if ((k === "n" || k === "b") && y === 0) v -= 12;
    t += w ? v : -v;
  }
  return p.turn === "w" ? t : -t;
}
const order = (p, ms) => ms.map((m) => [m, (p.board[m.to] ? VAL[p.board[m.to].toLowerCase()] * 10 - VAL[p.board[m.from].toLowerCase()] : 0) + (m.promo === "q" ? 9000 : 0)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
function quiet(p, a, b, d = 6) {
  const stand = score(p);
  if (stand >= b || !d) return stand;
  a = Math.max(a, stand);
  for (const m of order(p, p.pseudo().filter((x) => p.board[x.to] || x.promo === "q"))) {
    if (p.board[m.to].toLowerCase() === "k") return 30000;
    const v = -quiet(p.play(m), -b, -a, d - 1);
    if (v >= b) return v;
    a = Math.max(a, v);
  }
  return a;
}
function search(p, d, a, b) {
  if (!d) return p.inCheck() ? search(p, 1, a, b) : quiet(p, a, b);
  const ms = p.pseudo();
  if (ms.some((m) => p.board[m.to].toLowerCase() === "k")) return 30000;
  let best = -Infinity;
  for (const m of order(p, ms)) {
    const n = p.play(m);
    if (n.inCheck(p.turn)) continue;
    const v = -search(n, d - 1, -b, -a);
    best = Math.max(best, v); a = Math.max(a, v);
    if (a >= b) break;
  }
  return best === -Infinity ? (p.inCheck() ? -25000 - d : 0) : best;
}

if (!isMainThread) {
  for (const j of workerData) {
    const p = new Position(j.fen), D = 4;
    const mine = -search(p.play(p.find(j.san)), D - 1, -1e9, 1e9);
    let best = mine, alt = j.san;
    for (const m of order(p, p.moves())) { const v = -search(p.play(m), D - 1, -1e9, -best); if (v > best) { best = v; alt = p.san(m); } }
    parentPort.postMessage({ ...j, loss: best - mine, alt, mine });
  }
} else {
  let bad = 0; const fail = (m) => { bad++; console.log("FAIL", m); };
  const perft = (p, d) => (d ? p.moves().reduce((n, m) => n + perft(p.play(m), d - 1), 0) : 1);
  for (const [fen, d, n] of [[START, 4, 197281], ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
    ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 4, 43238], ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62379]]) {
    const got = perft(new Position(fen), d); if (got !== n) fail(`perft ${fen}: ${got}, not ${n}`);
  }
  const jobs = new Map(), ids = new Set(); let lines = 0, plies = 0;
  for (const raw of OPENINGS) {
    if (ids.has(raw.id)) fail(`two openings called ${raw.id}`); ids.add(raw.id);
    if (!CATEGORIES.some((c) => c.id === raw.cat)) fail(`${raw.id}: no category ${raw.cat}`);
    let o; try { o = load(raw.id); } catch (e) { fail(e.message); continue; }
    const seen = new Map(), slugs = new Set();
    for (const [i, l] of o.lines.entries()) {
      lines++; plies += l.plies.length;
      if (slugs.has(l.slug)) fail(`${o.id}: two lines called ${l.slug}`); slugs.add(l.slug);
      if (!l.plies.some((p) => p.note)) fail(`${o.id}/${l.slug}: no notes`);
      if (o.lines.some((k) => k !== l && k.plies.map((p) => p.san).join(" ").startsWith(l.plies.map((p) => p.san).join(" ")))) fail(`${o.id}/${l.slug} is the start of another line`);
      if (/[#]$/.test(l.plies.at(-1).san) !== l.plies.at(-1).after.mate()) fail(`${o.id}/${l.slug}: mate mark`);
      // the same note written twice, differently, for the same moves
      const words = [...raw.lines[i][1].matchAll(/\{([^}]*)\}|(\S+)/g)]; let path = "";
      for (const [, note, w] of words) { if (w) path += " " + w; else { if (seen.has(path) && seen.get(path) !== note) fail(`${o.id}/${l.slug}: second note for${path}`); seen.set(path, note); } }
      for (const [k, p] of l.plies.entries()) if (!p.bad && k > 3) { const fen = p.before.fen(); if (!jobs.has(fen + p.san)) jobs.set(fen + p.san, { fen, san: p.san, at: `${o.id}/${l.slug} ${Math.floor(k / 2) + 1}${k % 2 ? "..." : "."}${p.san}` }); }
    }
  }
  console.log(`${OPENINGS.length} openings, ${lines} lines, ${plies} moves, ${bad} problems`);
  if (process.argv.includes("--deep")) {
    const all = [...jobs.values()], n = Math.max(1, os.cpus().length - 2), out = [];
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((r, x) => {
      const w = new Worker(new URL(import.meta.url), { workerData: all.filter((_, k) => k % n === i), argv: [] });
      w.on("message", (m) => out.push(m)); w.on("exit", r); w.on("error", x);
    })));
    console.log(`${out.length} positions searched. Moves that lose 1.3 pawns or more at a shallow look (gambits belong here):`);
    for (const m of out.filter((m) => m.loss >= 130).sort((a, b) => b.loss - a.loss)) console.log(`  -${(m.loss / 100).toFixed(1)}  ${m.at}   (search likes ${m.alt})`);
  }
  process.exitCode = bad ? 1 : 0;
}
