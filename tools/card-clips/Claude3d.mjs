// The office itself, unpacked from the zip this page offers and run in the browser: down the hallway, into a project room,
// then a chess game at the arcade. There is no Claude Code session behind it here, so the sessions and seats are sample data
// in the exact form the mod sends; the chess moves go through the mod's own rules module.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const zip = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../Claude3d/agent-office-3d-0.6.0.zip");
const worker = (key, name, kind, state, light, hand = null) => ({ key, name, kind, kindLabel: kind, detail: "", state, stateLabel: { working: "working", idle: "idle", completed: "done", "needs-user": "needs you" }[state], light, evidence: "", hand, canSend: true, noSendReason: null });

export default {
  viewport: [800, 450],
  crf: 28,
  poster: 4.4,
  async setup(page, clip) {
    const dir = this.dir = fs.mkdtempSync(path.join(os.tmpdir(), "clip-office-"));
    const r = spawnSync("python", ["-m", "zipfile", "-e", zip, dir]);
    if (r.status) throw new Error("could not unpack the zip");
    const game = path.join(dir, "agent-office-3d", "game"), rules = path.join(dir, "agent-office-3d", "src", "arcade");
    const C = await import(pathToFileURL(path.join(rules, "chess.ts")).href);
    const mods = { connect4: "connect4.ts", checkers: "checkers.ts", bones: "bones.ts" }, others = {};
    for (const [k, f] of Object.entries(mods)) others[k] = (await import(pathToFileURL(path.join(rules, f)).href)).GAME;
    const seat = (name) => ({ kind: "agent", model: "sample", effort: "high", name });
    const base = (title, sides) => ({ id: 1, seats: { a: seat("Agent 1"), b: seat("Agent 2") }, moves: [], history: [], turn: "a", status: "playing", result: null, winner: null, thinking: null, lastReply: null, error: null, attempts: 0, updatedAt: 0, title, sides, models: [], efforts: [], legal: [], lastMove: null });
    const chess = (sans) => {
      let s = C.initialState(), last = null;
      for (const x of sans) { const m = C.parseMove(s, x); if (!m) throw new Error("illegal " + x); last = C.toUci(m); s = C.play(s, m); }
      return { ...base("Chess", { a: "White", b: "Black" }), kind: "chess", board: s.board, turn: s.turn === "w" ? "a" : "b", inCheck: C.isInCheck(s), lastMove: last, history: sans };
    };
    this.state = (n) => {
      const arcade = { chess: chess("e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6".split(" ").slice(0, n)), tictactoe: { ...base("Tic-tac-toe", { a: "X", b: "O" }), kind: "tictactoe", cells: Array(9).fill(null) } };
      for (const [k, G] of Object.entries(others)) { const mv = G.seedMove ? ["seed:7"] : []; arcade[k] = { ...base(G.title, G.sides), kind: k, ...G.out(G.replay(mv)) }; }
      return {
        v: 1, mode: "live", notice: null, inspect: null, design: null, kanban: null, escape: null, arcade,
        sessions: [
          { id: "s1", project: "slopware", label: "This session", isSelf: true, lead: "main", agents: ["agent:a", "agent:b", "agent:c", "agent:d"] },
          { id: "s2", project: "slopware", label: "Art session", isSelf: false, lead: "peer:s2", agents: ["peer:s2:agent:a", "peer:s2:agent:b"] },
          { id: "s3", project: "screensavers", label: "Koi pond", isSelf: false, lead: "peer:s3", agents: ["peer:s3:agent:a"] },
        ],
        workers: [
          worker("main", "Lead", "main", "working", "green"), worker("agent:a", "Explorer", "subagent", "working", "green"), worker("agent:b", "Tester", "subagent", "needs-user", "yellow", { kind: "question", text: "Which one?" }),
          worker("agent:c", "Reviewer", "subagent", "working", "green"), worker("agent:d", "Writer", "subagent", "idle", "yellow"),
          worker("peer:s2", "Art session", "peer", "working", "green"), worker("peer:s2:agent:a", "Painter", "subagent", "working", "green"), worker("peer:s2:agent:b", "Sculptor", "subagent", "completed", "green"),
          worker("peer:s3", "Koi pond", "peer", "working", "green"), worker("peer:s3:agent:a", "Fish", "subagent", "working", "green"),
        ],
      };
    };
    await page.route("**/office/**", (route) => {
      const f = path.join(game, new URL(route.request().url()).pathname.replace(/^\/office\/?/, "") || "index.html");
      if (!fs.existsSync(f)) return route.fulfill({ status: 404 });
      return route.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8" });
    });
    await page.route("**/cmd?*", (route) => route.fulfill({ body: "{}" }));
    await page.addInitScript(() => { window.EventSource = class { constructor() { window.office = this; setTimeout(() => this.onopen?.(), 50); } addEventListener() {} close() {} }; });
    await page.goto(`${clip.origin}/office/index.html?t=clip&shot=2,2,-90,-3`, { waitUntil: "load" });
    await page.addStyleTag({ content: "#hints,#target,#convo,#notice,#crosshair,#arcade,#overlay,#status{display:none!important}" });
    await page.waitForFunction(() => window.office?.onmessage && window.__office, null, { timeout: 30000 });
    this.push = (n) => page.evaluate((s) => window.office.onmessage({ data: s }), JSON.stringify(this.state(n)));
    await this.push(6);
    await page.waitForTimeout(3500);
    console.log("  tables", JSON.stringify(await page.evaluate(() => [...window.__office.arcadeTables].map(([k, t]) => [k, t.seats.a.pos, t.seats.a.yaw]))));
    console.log("  desks", JSON.stringify(await page.evaluate(() => [...window.__office.deskObjects.values()].map((d) => [d.key, d.group.position.x, d.group.position.z]))));
  },
  async play(page, clip) {
    const go = (s, from, to, each) => clip.run(s, async (f, t) => {
      await each?.(f, t);
      const k = Math.min(1, t / s), e = k * k * (3 - 2 * k), [x, z, yaw, pitch] = from.map((v, i) => v + (to[i] - v) * e);
      await page.evaluate(([x, z, yaw, pitch]) => { const p = window.__office.player; p.pos.set(x, 0, z); p.vel.set(0, 0, 0); p.yaw = yaw * Math.PI / 180; p.pitch = pitch * Math.PI / 180; }, [x, z, yaw, pitch]);
    });
    this.go = go;
    const desk = await page.evaluate(() => { const g = [...window.__office.deskObjects.values()].find((d) => d.key === "main").group.position; return [g.x, g.z]; });
    const seat = await page.evaluate(() => { const s = window.__office.arcadeTables.get("chess").seats.a; return [s.pos.x, s.pos.z, s.yaw * 180 / Math.PI]; });
    await go(2.6, [3, 2, -90, -3], [16, 2, -90, -3]);
    await go(3.2, [desk[0], 2.4, 180, -4], [desk[0] - 1.6, desk[1] - 2.6, 200, -8]);
    let n = 6;
    await go(3, [seat[0], seat[1], seat[2], -38], [seat[0] + 0.25, seat[1], seat[2] + 8, -42], async (f) => { if (f % 12 === 6 && n < 18) await this.push(++n); });
    fs.rmSync(this.dir, { recursive: true, force: true });
  },
};
