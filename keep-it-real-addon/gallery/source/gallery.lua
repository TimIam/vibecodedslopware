-- Stages Keep It Real for the CurseForge gallery: the real addon, run against the WoW stub from tools/test.lua,
-- through a believable week of dungeon runs. Writes what the window, chat and minimap tooltip show to a JS file
-- that page.html draws. Nothing here is typed by hand: every line on the pictures is the addon's own output.
-- usage (from keep-it-real-addon/, with TZ set so clocks read like a player's): lua5.1 gallery/source/gallery.lua out.js

KIR_OUT = arg[1] or "gallery/out/data.js" -- a global: the staged chunk below cannot see this file's locals

-- the stub and the addon load from the top of tools/test.lua, up to where the tests begin
local f = assert(io.open("tools/test.lua"))
local src = f:read("*a")
f:close()
local cut = src:find("%-%-%-+\n%-%- pure logic")
src = src:sub(1, cut - 1)
local function swap(a, b)
  local n
  src, n = src:gsub(a, b)
  assert(n > 0, "not found in tools/test.lua: " .. a)
end
swap("local START = 1764428400", "local START = 1796482800") -- the daily reset, Sat 5 Dec 2026 08:00 MST
swap('local playerName = "Tester"', 'local playerName = "Sparkfizz"')
swap('return "Doomhowl"', 'return "Stonewake"')
swap('"Tester %- Doomhowl"', '"Sparkfizz - Stonewake"')       -- the stub's login check, with the new name
swap('print%("ok   " %.%. what%)', "")                        -- keep the stub's own checks quiet

local staging = [==[
-- times are minutes past 8:00 AM on a day counted from Sat 5 Dec (0) back
local function at(day, hour, min) return START + day * 86400 + (hour - 8) * 3600 + (min or 0) * 60 end
local function entry(key, t)
  local b = ns.bosses[key]
  return { t = t, n = b.count or 1, k = key, b = b.name, i = b.dungeon.name, kind = "boss" }
end
-- a run: each boss a few minutes after the last
local function run(list, dkey, t, which, gap)
  for _, i in ipairs(which) do list[#list + 1] = entry(dkey .. ":" .. i, t); t = t + (gap or 7) * 60 end
end
local function sortLog(l) table.sort(l, function(a, b) return a.t < b.t end) end

-- Sparkfizz's week before today
local mine = ns.MyLog()
run(mine, "st", at(-5, 19, 15), { 1, 2, 3, 4, 5, 6 }, 8)                -- Mon 30 Nov
run(mine, "lbrs", at(-3, 20, 2), { 1, 2, 3, 4, 5, 7, 8, 9 }, 9)          -- Wed 2 Dec
run(mine, "scholo", at(-2, 19, 2), { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 }, 4) -- Thu 3 Dec
run(mine, "stratu", at(-2, 20, 25), { 1, 2, 3, 4, 5, 6 }, 6)
run(mine, "dmw", at(-1, 18, 41), { 1, 2, 3, 4, 5 }, 8)                  -- yesterday
sortLog(mine)

-- two alts
RAID_CLASS_COLORS.PRIEST = { r = 1, g = 1, b = 1 }
local function alt(name, class, level, held, seen, build)
  local l = {}
  build(l)
  sortLog(l)
  KeepItRealDB.chars[name .. " - Stonewake"] = { name = name, realm = "Stonewake", class = class, level = level,
    reals = held, max = 165, seen = seen, log = l }
end
alt("Thornbrew", "WARRIOR", 60, 61, at(0, 16, 48), function(l)
  run(l, "ubrs", at(0, 15, 20), { 1, 5, 6, 7 }, 11)
  run(l, "brd", at(-1, 18, 0), { 1, 2, 3, 4, 5, 6, 7, 8, 10, 11 }, 6)
end)
alt("Dawnmere", "PRIEST", 58, 14, at(-1, 21, 30), function(l)
  run(l, "st", at(-1, 20, 5), { 1, 2, 3, 4, 5, 6 }, 9)
end)

-- tonight: into Blackrock Depths with a party
reals = 118
ns.RefreshCurrency()
advance(at(0, 20, 3) - wall)
group = "party"
clearChat(); sent = {}
local heard, told = {}, {}
local function grab()
  for _, m in ipairs(chat) do heard[#heard + 1] = m end
  for _, s in ipairs(sent) do told[#told + 1] = s end
  clearChat(); sent = {}
end
enter("Blackrock Depths", 230)
grab()
local feed = {} -- the chat window, in order: { kind = "addon" | "party", text }
for _, m in ipairs(heard) do feed[#feed + 1] = { kind = "addon", text = m } end
local route = {
  { 11, 9017, "Lord Incendius" }, { 9, 9016, "Bael'Gar" }, { 8, 9056, "Fineous Darkvire" },
  { 8, 9033, "General Angerforge" }, { 7, 8983, "Golem Lord Argelmach" },
}
for _, r in ipairs(route) do
  advance(r[1] * 60)
  kill(r[3], { { r[2], r[3] } })
  advance(25)
  pay(1)           -- the Real, then the addon's own line 1.5 s later
  for _, m in ipairs(chat) do feed[#feed + 1] = { kind = "addon", text = m } end
  clearChat()
  advance(4)       -- the group line
  for _, s in ipairs(sent) do feed[#feed + 1] = { kind = "party", text = s.msg, channel = s.channel } end
  sent = {}
end

local function windowNow(tabName)
  ns.Show(tabName)
  local c = ns.Char()
  local rows = {}
  for i, s in ipairs(ns.lastSpecs) do
    rows[i] = { text = s.text or "", right = s.right or "", indent = s.indent or 0, header = s.header or false,
      icon = s.icon and tostring(s.icon) or false }
  end
  return { tab = tabName, money = ("%s / %s Tarnished Undermine Reals"):format(c.reals, c.max), clock = ns.ResetText(),
    rows = rows, clockTime = ns.Clock(time(), false) }
end

advance(3 * 60)
local inside = windowNow("today")

-- back outside: the trail, the checklist, the characters
enter(nil)
advance(6 * 60)
local hero = windowNow("today")
ns.Show("dungeons")
for _, s in ipairs(ns.lastSpecs) do if s.header and s.text == "Blackrock Depths" then s.onClick() end end
local dungeons = windowNow("dungeons")
local alts = windowNow("alts")
local mini = _G.KeepItRealMinimapButton
mini.scripts.OnEnter(mini)
local tooltip = {}
for i, l in ipairs(tipLines) do tooltip[i] = l end

-- the next login line, as chat shows it
clearChat()
fire("PLAYER_LOGIN")
advance(5)
local login = chat[#chat]

-- the addon's own check of what a day can pay
local dayMax, unsure = ns.DailyMax(KeepItRealDB.learned)

local function json(v)
  local t = type(v)
  if t == "table" then
    if #v > 0 or next(v) == nil then
      local out = {}
      for i, x in ipairs(v) do out[i] = json(x) end
      return "[" .. table.concat(out, ",") .. "]"
    end
    local keys, out = {}, {}
    for k in pairs(v) do keys[#keys + 1] = k end
    table.sort(keys)
    for _, k in ipairs(keys) do out[#out + 1] = ("%q:%s"):format(k, json(v[k])) end
    return "{" .. table.concat(out, ",") .. "}"
  elseif t == "string" then
    return '"' .. v:gsub('[%c"\\]', function(c) return ("\\u%04x"):format(c:byte()) end) .. '"'
  elseif t == "number" or t == "boolean" then return tostring(v) end
  return "null"
end
local o = assert(io.open(KIR_OUT, "w"))
o:write("window.KIR = ", json({ inside = inside, hero = hero, dungeons = dungeons, alts = alts, feed = feed,
  tooltip = tooltip, login = login, dayMax = dayMax, unsure = unsure }), ";\n")
o:close()
local partyLines = 0
for _, x in ipairs(feed) do if x.kind == "party" then partyLines = partyLines + 1 end end
print(("wrote %s: %d chat lines, %d of them to the party; a day pays %d+ (%d unconfirmed)"):format(KIR_OUT, #feed, partyLines, dayMax, unsure))
]==]

assert(loadstring(src .. staging, "=gallery"))()
