-- Keep It Real: pure Lua (no game calls) so tools/test.lua can drive it. Boss matching, lockout days, summaries.
local _, ns = ...

local DAY = 86400
ns.DAY = DAY

---------------------------------------------------------------------------
-- names
---------------------------------------------------------------------------
-- "Jammal'an the Prophet" -> "jammalan the prophet"
function ns.Norm(s)
  if type(s) ~= "string" then return nil end
  s = s:lower():gsub("[^%w ]", ""):gsub("%s+", " "):gsub("^ ", ""):gsub(" $", "")
  if s == "" then return nil end
  return s
end

-- words that start or end many boss names, so never enough alone ("Lord" is not Lord Incendius)
local TITLES = {}
for w in ("the lord lady king guard baron baroness prince princess general captain magister warchief overlord highlord " ..
  "emperor doctor instructor darkmaster lorekeeper archivist postmaster magistrate elder shaman shadow hunter master " ..
  "war high cannon golem pyroguard quartermaster stomper"):gmatch("%S+") do TITLES[w] = true end

-- short is a whole-word start or end of long: "jammalan" in "jammalan the prophet", "rend blackhand" in
-- "warchief rend blackhand"
local function wordEnd(long, short)
  if #short < 4 or #long <= #short or TITLES[short] then return false end
  return long:sub(1, #short + 1) == short .. " " or long:sub(-(#short + 1)) == " " .. short
end

-- Every boss gets a key ("scholo:13"), its dungeon and the names it may go by: its own, each half of a pair
-- ("Morphaz & Hazzas", "Izha'Rel and Tor'Rel") and any listed aliases.
function ns.BuildIndex()
  ns.bosses = {}
  for _, d in ipairs(ns.DUNGEONS) do
    d.list = {}
    for i, b in ipairs(d.bosses) do
      local boss = { key = d.key .. ":" .. i, name = b[1], count = b[2], dungeon = d, aliases = {} }
      local seen = {}
      local function add(n)
        n = ns.Norm(n)
        if n and not seen[n] then seen[n] = true; boss.aliases[#boss.aliases + 1] = n end
      end
      add(b[1])
      local split = b[1]:gsub(" and ", "&"):gsub(" & ", "&")
      for part in split:gmatch("[^&]+") do add(part) end
      for _, a in ipairs(b[3] or {}) do add(a) end
      d.list[i] = boss
      ns.bosses[boss.key] = boss
    end
  end
end

-- The dungeons an instance can be, by its ID or its name. Dire Maul is three, Stratholme and Blackrock Spire two.
function ns.DungeonsAt(instName, mapID)
  local out, n = {}, ns.Norm(instName)
  for _, d in ipairs(ns.DUNGEONS) do
    local yes = mapID ~= nil and d.map == mapID
    if not yes and n then
      for _, nm in ipairs(d.names) do if ns.Norm(nm) == n then yes = true break end end
      if ns.Norm(d.name) == n then yes = true end
    end
    if yes then out[#out + 1] = d end
  end
  return out
end

-- The known boss behind any of these names (encounter name first, then the creatures in it). Exact names win over
-- partial ones, and the dungeon you are in wins over the rest.
function ns.FindBoss(names, instName, mapID)
  local function pass(dungeons, fuzzy)
    for _, raw in ipairs(names) do
      local c = ns.Norm(raw)
      if c then
        for _, d in ipairs(dungeons) do
          for _, b in ipairs(d.list) do
            for _, a in ipairs(b.aliases) do
              if c == a or (fuzzy and (wordEnd(c, a) or wordEnd(a, c))) then return b end
            end
          end
        end
      end
    end
  end
  local here = ns.DungeonsAt(instName, mapID)
  return pass(here, false) or pass(here, true) or pass(ns.DUNGEONS, false) or pass(ns.DUNGEONS, true)
end

-- The key a boss that is not on the list is saved under
function ns.LearnedKey(instName, bossName)
  return "L:" .. (ns.Norm(instName) or "?") .. ":" .. (ns.Norm(bossName) or "?")
end

---------------------------------------------------------------------------
-- lockout days
---------------------------------------------------------------------------
-- The game says how long until the daily reset. Resets fall on the quarter hour, so rounding there hides the second
-- or two of drift between calls and gives the same day every time.
function ns.NextReset(now, secondsLeft)
  return math.floor((now + secondsLeft + 450) / 900) * 900
end

-- The window bosses are locked for, and the one before it ("yesterday").
-- daily: since the last reset. rolling: the last 24 hours (each boss frees up a day after you looted it).
function ns.Window(mode, now, secondsLeft)
  if mode == "rolling" then
    return { from = now - DAY, to = now + 1, rolling = true }
  end
  local nextReset = ns.NextReset(now, secondsLeft)
  return { from = nextReset - DAY, to = nextReset, nextReset = nextReset }
end

-- The newest boss loot (or manual mark) for a key inside the window
function ns.LootFor(log, key, w)
  for i = #log, 1, -1 do
    local e = log[i]
    if e.t < w.from then return nil end
    if e.k == key and e.kind ~= "quest" and e.kind ~= "other" then return e end
  end
end

-- When a looted boss drops Reals again
function ns.FreeAt(e, w)
  if w.rolling then return e.t + DAY end
  return w.nextReset
end

-- Entries from..to (newest last), grouped by place in the order you went. Quest and other gains go in their own
-- groups at the end so a day's trail reads like a route.
function ns.Trail(log, from, to)
  local places, byPlace, total, bosses = {}, {}, 0, 0
  for _, e in ipairs(log) do
    if e.t >= from and e.t < to then
      local place = (e.kind == "quest" and "Quests") or (e.kind == "other" and "Other") or e.i or "Somewhere"
      local p = byPlace[place]
      if not p then
        p = { place = place, first = e.t, last = e.t, total = 0, entries = {}, side = e.kind == "quest" or e.kind == "other" }
        byPlace[place] = p
        places[#places + 1] = p
      end
      p.last = e.t
      p.total = p.total + (e.n or 0)
      p.entries[#p.entries + 1] = e
      total = total + (e.n or 0)
      if e.kind == "boss" or e.kind == "manual" then bosses = bosses + 1 end
    end
  end
  table.sort(places, function(a, b)
    if a.side ~= b.side then return not a.side end
    return a.first < b.first
  end)
  return places, total, bosses
end

-- One line per earlier day, newest first, skipping empty days: { from, total, places = { "Scholomance", ... } }.
-- Day 1 is yesterday (the window before this one), day 2 the one before that, and so on.
function ns.Days(log, w, first, last)
  local out = {}
  for i = first, last do
    local to = w.from - (i - 1) * DAY
    local from = to - DAY
    local places, total = ns.Trail(log, from, to)
    if total > 0 or #places > 0 then
      local names = {}
      for _, p in ipairs(places) do if not p.side then names[#names + 1] = p.place end end
      out[#out + 1] = { from = from, total = total, places = names }
    end
  end
  return out
end

-- How a dungeon stands in the window: looted bosses, bosses left, Reals still to get (unconfirmed bosses count 0)
function ns.Progress(d, log, w)
  local done, left, reals, unsure = 0, 0, 0, 0
  for _, b in ipairs(d.list) do
    if ns.LootFor(log, b.key, w) then done = done + 1
    else
      left = left + 1
      if b.count then reals = reals + b.count else unsure = unsure + 1 end
    end
  end
  return done, #d.list, reals, unsure
end

-- The most Reals a day can pay: every listed boss's count, plus bosses learned since, and how many listed bosses
-- are still unconfirmed (counted as 0, so the true most is higher)
function ns.DailyMax(learned)
  local total, unsure = 0, 0
  for _, d in ipairs(ns.DUNGEONS) do
    for _, b in ipairs(d.bosses) do
      if b[2] then total = total + b[2] else unsure = unsure + 1 end
    end
  end
  for _, place in pairs(learned or {}) do
    for _, b in pairs(place.bosses or {}) do total = total + (tonumber(b.n) or 0) end
  end
  return total, unsure
end

-- Reals got in the window up to and including entry e, so two quick drops each get their own running total
function ns.TotalThrough(log, w, e)
  local total = 0
  for _, x in ipairs(log) do
    if x.t >= w.from and x.t < w.to then total = total + (x.n or 0) end
    if x == e then break end
  end
  return total
end

-- Drop entries older than keepDays
function ns.Prune(log, now, keepDays)
  local cut, keep = now - keepDays * DAY, {}
  for _, e in ipairs(log) do if e.t >= cut then keep[#keep + 1] = e end end
  for i = #log, 1, -1 do log[i] = nil end
  for i, e in ipairs(keep) do log[i] = e end
end

---------------------------------------------------------------------------
-- personal records: kept apart from the log, so they outlive the 35 days the log keeps
---------------------------------------------------------------------------
-- Records always count by the daily reset (even in 24h mode), so a "day" means the same thing everywhere.
-- rec = { since, reals, bosses, days, places = { [dungeon] = Reals }, best = { n, from }, lastDay, dayTotal,
--   streak, bestStreak, told (the last day a new best was reported) }

-- the start of the reset-to-reset day holding t, given the start of today's
function ns.DayOf(t, today)
  return today + math.floor((t - today) / DAY) * DAY
end

local function counts(e) return e.kind ~= "manual" and (e.n or 0) > 0 end

-- one gain of n Reals in entry e, on the day starting today. new: e is a new entry (false: more of one already
-- counted, a payment in pieces). Returns true the first time in a day it sets a new best day (not on day one).
function ns.AddRecord(rec, e, n, today, new)
  if e.kind == "manual" or (n or 0) <= 0 then return false end
  rec.reals = rec.reals + n
  if new and e.kind == "boss" then rec.bosses = rec.bosses + 1 end
  if e.kind == "boss" and e.i then rec.places[e.i] = (rec.places[e.i] or 0) + n end
  if rec.lastDay ~= today then
    rec.streak = (rec.lastDay == today - DAY) and rec.streak + 1 or 1
    rec.bestStreak = math.max(rec.bestStreak, rec.streak)
    rec.days = rec.days + 1
    rec.lastDay, rec.dayTotal = today, 0
  end
  rec.dayTotal = rec.dayTotal + n
  if rec.dayTotal > rec.best.n then
    local was, told = rec.best.n, rec.told
    rec.best = { n = rec.dayTotal, from = today }
    rec.told = today
    return was > 0 and told ~= today
  end
  return false
end

-- records rebuilt from a log (oldest first), for a character that has none yet
function ns.NewRecords(log, today, now)
  local rec = { since = now, reals = 0, bosses = 0, days = 0, places = {}, best = { n = 0 }, dayTotal = 0, streak = 0, bestStreak = 0 }
  for _, e in ipairs(log or {}) do
    if counts(e) then
      if e.t < rec.since then rec.since = e.t end
      ns.AddRecord(rec, e, e.n, ns.DayOf(e.t, today), true)
    end
  end
  return rec
end

-- The days in a row with Reals, still running (today or yesterday counts), and the dungeons by Reals, most first
function ns.Streak(rec, today)
  if rec.lastDay and rec.lastDay >= today - DAY then return rec.streak end
  return 0
end

function ns.TopPlaces(rec, n)
  local out = {}
  for name, reals in pairs(rec.places) do out[#out + 1] = { name = name, reals = reals } end
  table.sort(out, function(a, b) if a.reals ~= b.reals then return a.reals > b.reals end return a.name < b.name end)
  for i = #out, (n or #out) + 1, -1 do out[i] = nil end
  return out
end

---------------------------------------------------------------------------
-- text
---------------------------------------------------------------------------
function ns.Duration(s)
  s = math.max(0, math.floor(s))
  local d, h, m = math.floor(s / DAY), math.floor(s % DAY / 3600), math.floor(s % 3600 / 60)
  if d > 0 then return ("%dd %dh"):format(d, h) end
  if h > 0 then return ("%dh %02dm"):format(h, m) end
  if m > 0 then return ("%dm %02ds"):format(m, s % 60) end
  return ("%ds"):format(s)
end

-- 24-hour clock if the player set the game's clock that way
function ns.Clock(t, military)
  if military then return date("%H:%M", t) end
  local s = date("%I:%M %p", t)
  return (s:gsub("^0", ""))
end

function ns.DayName(t)
  return date("%a %d %b", t)
end

function ns.Plural(n, one, many)
  return n .. " " .. (n == 1 and one or (many or one .. "s"))
end

ns.GROUP_TAG = "[Keep It Real addon]"

-- The line your party or raid sees when you pick up Reals, kept short since it comes with every Real:
-- "[Keep It Real addon] +1 Real from Lord Incendius. Today: 5/86+. Reset in 6h 12m."
-- It names the addon so others can find it. The dungeon is left out: the group is in it too.
-- e: the log entry; today: Reals got this window through e; max, unsure: from DailyMax; w: the window
function ns.GroupLine(e, today, max, unsure, w, now)
  local n = e.n or 0
  local from = ""
  if e.kind == "quest" then from = " from a quest"
  elseif e.kind == "boss" or e.kind == nil then
    if e.b and e.b ~= "Unknown boss" then from = " from " .. e.b
    elseif e.i then from = " in " .. e.i end
  end
  local day = ("%s: %d/%d%s."):format(w.rolling and "Last 24h" or "Today", today, max, unsure > 0 and "+" or "")
  local reset = w.rolling and "Bosses reset 24h after looting." or ("Reset in %s."):format(ns.Duration(w.nextReset - now))
  local msg = ("%s +%s%s. %s %s"):format(ns.GROUP_TAG, ns.Plural(n, "Real"), from, day, reset)
  -- chat refuses a bare "|" and anything past 255 bytes (cut on a whole UTF-8 character)
  msg = msg:gsub("|", "/")
  if #msg > 255 then msg = msg:sub(1, 255):gsub("[\192-\255][\128-\191]*$", "") end
  return msg
end

-- The creature ID inside a creature GUID ("Creature-0-1-2-3-12345-0000ABCDEF" -> 12345)
function ns.CreatureID(guid)
  if type(guid) ~= "string" then return nil end
  local kind, id = guid:match("^(%a+)%-%d+%-%d+%-%d+%-%d+%-(%d+)%-")
  if kind == "Creature" or kind == "Vehicle" then return tonumber(id) end
end
