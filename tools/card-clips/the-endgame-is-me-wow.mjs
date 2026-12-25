// The addon's own Lua, played outside World of Warcraft: the built files in the-endgame-is-me-addon/TheEndgameIsMe
// run under plain Lua 5.1 (in WSL, through the addon's tools/wsl.sh, as its tests do) with a small bot at the controls.
// Every picture is what the addon's Screen holds, the 320x180 squares it colours in the game window. The page only shows them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const addon = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../the-endgame-is-me-addon");
const W = 320, H = 180, SECONDS = 3;
// level, unseen warm-up in seconds, abilities on the bar after the swipe
const SCENES = [[3, 3, "breath beam stomp ice"], [1, 0, "breath beam stomp charge"], [7, 2, "stomp breath beam charge"]];

const LUA = String.raw`
local out, level, warm, frames = arg[1], tonumber(arg[2]), tonumber(arg[3]), tonumber(arg[4])
local bar = { arg[5], arg[6], arg[7], arg[8] }
local ns = { bit = dofile("tools/test/bit.lua") }
local function load(name)
  local f = assert(loadfile("TheEndgameIsMe/" .. name .. ".lua"))
  return f("TheEndgameIsMe", ns)
end
load("rt")
local RT = ns.RT
RT.print, RT.now, RT.perfNow = print, function() return os.time() * 1000 end, function() return os.clock() * 1000 end
for _, f in ipairs({ "canvas", "keys", "game_props", "game_smoke", "game_art", "gfx", "game_levels_forest", "game_levels_clearing", "game_levels_farms",
  "game_levels_village", "game_levels_wall", "game_levels_city", "game_levels_castle", "game_levels_index", "game_world", "game_render", "sprites" }) do load(f) end
local W, R = RT.modules.world, RT.modules.render.createRenderer()
local g = W.createGame(3)
if level > 1 then W.jumpToLevel(g, level) end
g.points = 1e9
for i = 0, W.ABILITIES.length - 1 do
  local a = W.ABILITIES[i]
  if not a.passive then W.buyAbility(g, a.id); W.upgradeAbility(g, a.id) end
end
for i, id in ipairs(bar) do W.setSlot(g, i, id) end
g.points = g.score

local function dist(a, b) return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2) end
local function near(list, b, reach, ok)
  local best, bd
  for i = 0, list.length - 1 do
    local u = list[i]
    local d = dist(u, b)
    if ok(u) and d < reach and (not bd or d < bd) then best, bd = u, d end
  end
  return best
end
local REACH = { swipe = 34, stomp = 38, breath = 72, beam = 165, ice = 46, charge = 80 }
local n = 0
local function step(hold)
  local b = g.boss
  n = n + 1
  if not b.dead and b.hp < b.maxhp * 0.45 then b.hp = b.maxhp * 0.8 end
  local foe = near(g.units, b, 130, function(u) return not u.dead and not u.gone and u.state ~= "climb" end)
  local t = foe or near(g.props, b, 200, function(p) return p.state == "up" end)
  local inp = { mx = b.x + 40, my = b.y, ax = 0, ay = 0, press = {}, hold = {} }
  if t then
    local d = math.max(dist(t, b), 1)
    local k = d < (foe and 24 or 8) and 0.15 or 1
    inp.mx, inp.my, inp.ax, inp.ay = t.x, t.y, (t.x - b.x) / d * k, (t.y - b.y) / d * k
    if foe then -- aim at the thick of them
      local sx, sy, c = 0, 0, 0
      for i = 0, g.units.length - 1 do local u = g.units[i]; if not u.dead and not u.gone and dist(u, b) < 75 then sx, sy, c = sx + u.x, sy + u.y, c + 1 end end
      if c > 0 then inp.mx, inp.my = sx / c, sy / c end
    end
    if not b.act and n % 6 == 0 and not hold then
      for _, s in ipairs({ 1, 2, 3, 4, 0 }) do
        local k = g.slots[s]
        if k and not ((b.cd[k] or 0) > 0) and d < (REACH[k] or 60) + (foe and 0 or 10) then inp.press["slot" .. s] = true; break end
      end
    end
    if n % 40 == 0 then inp.press.shake = true end
  end
  if hold then inp.ax, inp.ay = 0, 0 end
  g.dir.next = g.t + 60 -- no new party, and its banner, during the shot
  W.step(g, inp, 1 / 60)
  RT.setlen(g.events, 0)
  g.store = false
  return inp
end
for _ = 1, warm * 60 do step() end
W.spawnRaid(g, 40)
for i = 1, 1500 do -- the raid is let come close, so the shot opens with a crowd and every ability ready
  local c = 0
  for k = 0, g.units.length - 1 do if dist(g.units[k], g.boss) < 60 then c = c + 1 end end
  if c >= 16 then break end
  step(true)
end
for k in pairs(g.boss.cd) do g.boss.cd[k] = 0 end
g.banner = nil
local floor, char, f = math.floor, string.char, assert(io.open(out, "wb"))
for i = -20, frames - 1 do
  local inp
  if i >= 0 then step(); inp = step() else inp = { mx = g.boss.x, my = g.boss.y } end
  R.render(g, { mx = inp.mx - g.cam.x, my = inp.my - g.cam.y, cursor = true })
  RT.Screen.present(nil)
  if i >= 0 then
    local px, row = RT.Screen.snapshot(), {}
    for y = 0, 179 do
      for x = 1, 320 do local v = px[y * 320 + x]; row[x] = char(floor(v / 65536), floor(v / 256) % 256, v % 256) end
      f:write(table.concat(row))
    end
  end
end
f:close()
print("level " .. g.map.n, "units " .. g.units.length, "kills " .. g.kills)
`;

const wslPath = (p) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d) => `/mnt/${d.toLowerCase()}`);
let shots = [];

export default {
  path: "/the-endgame-is-me-wow/", viewport: [640, 360], poster: 4, crf: 28,
  async setup(page) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "endgame-wow-"));
    try {
      const script = path.join(tmp, "play.lua");
      fs.writeFileSync(script, LUA);
      shots = SCENES.map(([level, warm, bar], i) => {
        const file = path.join(tmp, `${i}.rgb`), lua = ["lua5.1", wslPath(script), wslPath(file), level, warm, SECONDS * 30, ...bar.split(" ")].map(String);
        const [cmd, args] = process.platform === "win32" ? ["wsl.exe", ["-e", "bash", "tools/wsl.sh", ...lua]] : [lua[0], lua.slice(1)];
        const r = spawnSync(cmd, args, { cwd: addon, encoding: "utf8", windowsHide: true });
        if (r.status) throw new Error(`addon run failed: ${r.stderr || r.stdout || r.error}`);
        console.log(r.stdout.trim());
        return fs.readFileSync(file);
      });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    await page.evaluate(([w, h]) => {
      document.body.innerHTML = `<canvas width="${w}" height="${h}" style="position:fixed;inset:0;width:100vw;height:100vh;image-rendering:pixelated"></canvas>`;
      const c = document.querySelector("canvas").getContext("2d"), im = c.createImageData(w, h);
      window.__show = (b64) => { const s = atob(b64); for (let i = 0, o = 0; i < s.length; i += 3, o += 4) { im.data[o] = s.charCodeAt(i); im.data[o + 1] = s.charCodeAt(i + 1); im.data[o + 2] = s.charCodeAt(i + 2); im.data[o + 3] = 255; } c.putImageData(im, 0, 0); };
    }, [W, H]);
  },
  async play(page, clip) {
    const size = W * H * 3;
    for (const s of shots) await clip.run(SECONDS, (i) => page.evaluate((b) => window.__show(b), s.subarray(i * size, (i + 1) * size).toString("base64")));
  },
};
