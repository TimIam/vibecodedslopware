// The addon's own preview (what "/php demo" and "/php demo raid" show in the game), run outside World of Warcraft.
// Its Lua files run unchanged under plain Lua 5.1 (in WSL, with the Endgame addon's tools/wsl.sh) on a small stand-in for
// the game's frames, which notes every texture, mask, line and number the addon asks for. The page draws that list with the
// addon's own textures. The plain background is the recorder's. The Prayer of Mending icon is the game's art, so it is off.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ADDON = "party-health-pie-addon/forever/PartyHealthPie";
// what to type after /php, the preview's clock at the start, seconds, and screen pixels per game unit
const SCENES = [["demo", 9.4, 5.5, 1.62], ["demo raid", 40, 3.5, 0.72]];

const LUA = String.raw`
local dir, out, command, start, frames = arg[1], arg[2], arg[3], tonumber(arg[4]), tonumber(arg[5])
local now, all = start, {}
local LAYERS = { BACKGROUND = 0, BORDER = 1, ARTWORK = 2, OVERLAY = 3, HIGHLIGHT = 4 }
local M = {}
local meta = { __index = function(_, k) return M[k] or (type(k) == "string" and k:match("^%u") and function() end) or nil end }
local function new(kind, parent, layer, sub)
  local o = setmetatable({ kind = kind, parent = parent, layer = LAYERS[layer or "ARTWORK"], sub = sub or 0, shown = true, alpha = 1, color = { 1, 1, 1, 1 },
    points = {}, masks = {}, scripts = {}, attr = {}, w = 0, h = 0, level = parent and parent.level or 0, seq = #all }, meta)
  all[#all + 1] = o
  return o
end
function CreateFrame(kind, name, parent)
  local f = new(kind, parent)
  f.level = parent and parent.level + 1 or 0
  if name then _G[name] = f end
  return f
end
function M:CreateTexture(_, layer, _, sub) return new("texture", self, layer, sub) end
function M:CreateMaskTexture() return new("mask", self) end
function M:CreateLine(_, layer, _, sub) return new("line", self, layer, sub) end
function M:CreateFontString(_, layer) return new("text", self, layer) end
function M:AddMaskTexture(m) self.masks[#self.masks + 1] = m end
function M:SetTexture(f) self.file = f end
function M:SetSize(w, h) self.w, self.h = w, h end
function M:SetPoint(p, rel, relp, x, y) self.points[p] = { rel, relp, x or 0, y or 0 } end
function M:SetAllPoints(o) self.all = o end
function M:ClearAllPoints() self.points = {} end
function M:Show() self.shown = true end
function M:Hide() self.shown = false end
function M:IsShown() return self.shown end
function M:SetAlpha(a) self.alpha = math.max(0, math.min(1, a)) end
function M:SetAlphaFromBoolean(b, yes, no) self:SetAlpha(b and yes or no) end
function M:SetVertexColor(r, g, b, a) self.color = { r, g, b, a or 1 } end
M.SetTextColor = M.SetVertexColor
function M:SetSpriteSheetCell(c) self.cell = c end
function M:GetTexCoord() return self.cell % 8 / 8, math.floor(self.cell / 8) / 8 end
function M:SetRotation(r) self.rot = r end
function M:SetThickness(t) self.thick = t end
function M:SetStartPoint(_, rel, x, y) self.from = { rel, x, y } end
function M:SetEndPoint(_, rel, x, y) self.to = { rel, x, y } end
function M:SetFont(_, size) self.font = size end
function M:SetText(t) self.text = t end
function M:SetFormattedText(f, ...) self.text = f:format(...) end
function M:SetDrawLayer(l, s) self.layer, self.sub = LAYERS[l], s or 0 end
function M:SetFrameLevel(l) self.level = l end
function M:GetFrameLevel() return self.level end
function M:GetEffectiveScale() return 1 end
function M:SetScript(k, f) self.scripts[k] = f end
function M:SetAttribute(k, v) self.attr[k] = v end
function M:GetAttribute(k) return self.attr[k] end
function M:SetStatusBarTexture() self.fill = new("fill", self) end
function M:GetStatusBarTexture() return self.fill end
function M:SetOrientation(o) self.vertical = o == "VERTICAL" end
function M:SetReverseFill(r) self.reverse = r end
function M:SetMinMaxValues(a, b) self.min, self.max = a, b end
function M:SetValue(v) self.value = v end
function M:IsProtected() return false end

-- left, right, bottom, top of a region, from its anchors
local function rect(o)
  if o.kind == "fill" then
    local b = o.parent
    local l, r, d, u = rect(b)
    local k = b.max > b.min and math.max(0, math.min(1, (b.value - b.min) / (b.max - b.min))) or 0
    if b.vertical then if b.reverse then d = u - (u - d) * k else u = d + (u - d) * k end
    elseif b.reverse then l = r - (r - l) * k else r = l + (r - l) * k end
    return l, r, d, u
  end
  if o == UIParent then return 0, 0, 0, 0 end
  if o.all then return rect(o.all) end
  local l, r, d, u, cx, cy
  for p, a in pairs(o.points) do
    local L, R, D, U = rect(a[1])
    local x = (a[2]:find("LEFT") and L or a[2]:find("RIGHT") and R or (L + R) / 2) + a[3]
    local y = (a[2]:find("TOP") and U or a[2]:find("BOTTOM") and D or (D + U) / 2) + a[4]
    if p:find("LEFT") then l = x elseif p:find("RIGHT") then r = x else cx = x end
    if p:find("TOP") then u = y elseif p:find("BOTTOM") then d = y else cy = y end
  end
  if not (l and r) then if l then r = l + o.w elseif r then l = r - o.w else l, r = (cx or 0) - o.w / 2, (cx or 0) + o.w / 2 end end
  if not (d and u) then if u then d = u - o.h elseif d then u = d + o.h else d, u = (cy or 0) - o.h / 2, (cy or 0) + o.h / 2 end end
  return l, r, d, u
end

UIParent = CreateFrame("Frame")
STANDARD_TEXT_FONT, SlashCmdList, RAID_CLASS_COLORS, GameTooltip = "font", {}, nil, CreateFrame("Frame")
Enum = { LuaCurveType = { Step = 1, Linear = 2 }, UnitAuraSortRule = {} }
function CreateColor(...) return { ... } end
C_CurveUtil = {}
function C_CurveUtil.CreateCurve()
  local c = { p = {} }
  function c:SetType(t) self.type = t end
  function c:AddPoint(x, y) self.p[#self.p + 1] = { x, y } end
  function c:Evaluate(x)
    local a = self.p[1]
    for i = 2, #self.p do
      local b = self.p[i]
      if x < b[1] then return self.type == 1 and a[2] or a[2] + (b[2] - a[2]) * math.max(0, x - a[1]) / (b[1] - a[1]) end
      a = b
    end
    return a[2]
  end
  return c
end
C_CurveUtil.CreateColorCurve = C_CurveUtil.CreateCurve
function GetTime() return now end
function GetPhysicalScreenSize() return 1920, 1080 end
function InCombatLockdown() return false end
function GetBindingAction() return "" end
function IsInRaid() return false end
function UnitExists() return false end
function UnitGUID() end
function UnitClass() end
function UnitPowerType() end
function UnitIsConnected() return true end
function UnitIsDeadOrGhost() return false end
function RegisterAttributeDriver() end
function UnregisterAttributeDriver() end

PartyHealthPieDB = { mendingIcon = false, gameMouseoverSet = true }
local ns = { CreateOptions = function() end, demo = true }
for _, f in ipairs({ "Config", "Pie", "Party" }) do assert(loadfile(dir .. "/" .. f .. ".lua"))("PartyHealthPie", ns) end
for _, o in ipairs(all) do if o.scripts.OnEvent then o.scripts.OnEvent(o, "ADDON_LOADED", "PartyHealthPie") end end
ns.SetDemo(false)
SlashCmdList.PARTYHEALTHPIE(command)

local function num(v) return ("%.3f"):format(v) end
local function name(f) return f:match("([^\\]+)$") end
local f = assert(io.open(out, "w"))
for _ = 1, frames do
  now = now + 1 / 30
  ns.root.scripts.OnUpdate(ns.root, 1 / 30)
  local list = {}
  for _, o in ipairs(all) do
    local a, p = o.alpha * o.color[4], o
    while p do if not p.shown then a = 0 end; p = p.parent; if p then a = a * p.alpha end end
    if a > 0 and ((o.kind == "texture" and o.file) or o.kind == "line" or (o.kind == "text" and (o.text or "") ~= "")) then list[#list + 1] = { o, a } end
  end
  table.sort(list, function(x, y)
    x, y = x[1], y[1]
    if x.level ~= y.level then return x.level < y.level end
    if x.layer ~= y.layer then return x.layer < y.layer end
    if x.sub ~= y.sub then return x.sub < y.sub end
    return x.seq < y.seq
  end)
  local L, R, D, U = rect(ns.root)
  local cx, cy = (L + R) / 2, (D + U) / 2
  local function box(o) local l, r, d, u = rect(o); return ("%s,%s,%s,%s"):format(num(l - cx), num(cy - u), num(r - l), num(u - d)) end
  local rows = {}
  for i, e in ipairs(list) do
    local o, a = e[1], e[2]
    local head = ('{"c":[%s,%s,%s],"a":%s'):format(num(o.color[1]), num(o.color[2]), num(o.color[3]), num(a))
    if o.kind == "line" then
      local l, r, d, u = rect(o.from[1])
      local x, y = (l + r) / 2 - cx, cy - (d + u) / 2
      rows[i] = head .. (',"l":[%s,%s,%s,%s],"t":%s}'):format(num(x + o.from[2]), num(y - o.from[3]), num(x + o.to[2]), num(y - o.to[3]), num(o.thick))
    elseif o.kind == "text" then
      rows[i] = head .. (',"r":[%s],"s":%q,"f":%s,"left":%s}'):format(box(o), o.text, num(o.font), o.points.TOPLEFT and "true" or "false")
    else
      local masks = {}
      for n, m in ipairs(o.masks) do masks[n] = ('["%s",%s]'):format(name(m.file), box(m)) end
      rows[i] = head .. (',"i":"%s","r":[%s],"m":[%s]%s}'):format(name(o.file), box(o), table.concat(masks, ","), o.cell and ',"n":' .. o.cell or "")
    end
  end
  f:write("[", table.concat(rows, ","), "]\n")
end
f:close()
`;

const wslPath = (p) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d) => `/mnt/${d.toLowerCase()}`);
const scenes = [];

export default {
  path: "/party-health-pie/", viewport: [640, 360], poster: 0.3, crf: 24,
  async setup(page) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "heal-pie-"));
    try {
      const script = path.join(tmp, "preview.lua");
      fs.writeFileSync(script, LUA);
      for (const [i, [command, start, seconds]] of SCENES.entries()) {
        const file = path.join(tmp, `${i}.json`);
        const lua = ["lua5.1", script, path.join(root, ADDON), file, command, start, Math.round(seconds * 30)].map((x) => (/[\\/]/.test(x) ? wslPath(String(x)) : String(x)));
        const [cmd, args] = process.platform === "win32" ? ["wsl.exe", ["-e", "bash", "tools/wsl.sh", ...lua]] : [lua[0], lua.slice(1)];
        const r = spawnSync(cmd, args, { cwd: path.join(root, "the-endgame-is-me-addon"), encoding: "utf8", windowsHide: true });
        if (r.status) throw new Error(`addon run failed: ${r.stderr || r.stdout || r.error}`);
        scenes.push(fs.readFileSync(file, "utf8").trim().split("\n"));
      }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    const names = fs.readdirSync(path.join(root, ADDON, "Textures")).map((f) => f.replace(".tga", ""));
    await page.evaluate(async ([dir, names]) => {
      const tex = {}, mk = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
      await Promise.all(names.map(async (n) => {
        const b = new Uint8Array(await (await fetch(`${dir}/${n}.tga`)).arrayBuffer()), w = b[12] | b[13] << 8, h = b[14] | b[15] << 8, c = tex[n] = mk(w, h), im = new ImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = 18 + ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4; im.data[d] = b[s + 2]; im.data[d + 1] = b[s + 1]; im.data[d + 2] = b[s]; im.data[d + 3] = b[s + 3]; }
        c.getContext("2d").putImageData(im, 0, 0);
      }));
      const K = 2, W = 640 * K, H = 360 * K;
      document.body.innerHTML = `<canvas width="${W}" height="${H}" style="position:fixed;inset:0;width:100vw;height:100vh;background:radial-gradient(circle at 50% 45%,#46584c,#1a221d 75%)"></canvas>`;
      const g = document.querySelector("canvas").getContext("2d"), css = (c) => `rgb(${c.map((v) => Math.round(v * 255))})`;
      const tmp = mk(W, H), t = tmp.getContext("2d");
      window.__draw = (rows, scale) => {
        const S = scale * K;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(S, 0, 0, S, W / 2, H / 2);
        for (const o of rows) {
          g.globalAlpha = o.a;
          if (o.l) { g.strokeStyle = css(o.c); g.lineWidth = o.t; g.beginPath(); g.moveTo(o.l[0], o.l[1]); g.lineTo(o.l[2], o.l[3]); g.stroke(); continue; }
          const [x, y, w, h] = o.r;
          if (o.s) {
            g.font = `700 ${o.f}px Arial Narrow, Arial, sans-serif`; g.textAlign = o.left ? "left" : "center"; g.textBaseline = o.left ? "top" : "middle";
            g.lineJoin = "round"; g.lineWidth = o.f / 5; g.strokeStyle = "#000"; g.fillStyle = css(o.c);
            g.strokeText(o.s, x + w / 2, y + h / 2); g.fillText(o.s, x + w / 2, y + h / 2); continue;
          }
          // the texture times its colour, cut by its masks, on a scratch canvas the size of the part on screen
          const pw = Math.ceil(w * S) + 4, ph = Math.ceil(h * S) + 4, im = tex[o.i], cw = o.n === undefined ? im.width : im.width / 8;
          const put = () => t.drawImage(im, o.n === undefined ? 0 : (o.n % 8) * cw, o.n === undefined ? 0 : Math.floor(o.n / 8) * cw, cw, o.n === undefined ? im.height : cw, x, y, w, h);
          t.save(); t.beginPath(); t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, pw + 2, ph + 2); t.rect(0, 0, pw, ph); t.clip();
          t.setTransform(S, 0, 0, S, 2 - x * S, 2 - y * S);
          put(); t.globalCompositeOperation = "multiply"; t.fillStyle = css(o.c); t.fillRect(x, y, w, h);
          t.globalCompositeOperation = "destination-in"; put();
          for (const [n, mx, my, mw, mh] of o.m) t.drawImage(tex[n], mx, my, mw, mh);
          t.restore();
          g.drawImage(tmp, 0, 0, pw, ph, x - 2 / S, y - 2 / S, pw / S, ph / S);
        }
      };
    }, [`/${ADDON}/Textures`, names]);
  },
  async play(page, clip) {
    for (const [i, [, , seconds, scale]] of SCENES.entries()) await clip.run(seconds, (f) => page.evaluate(([r, s]) => window.__draw(JSON.parse(r), s), [scenes[i][f], scale]));
  },
};
