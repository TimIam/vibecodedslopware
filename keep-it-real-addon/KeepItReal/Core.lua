-- Keep It Real core: noticing Reals, working out which boss paid them, the reset clock, chat lines, slash commands.
local addonName, ns = ...

local db, me
local recent = {}         -- bosses killed lately: { gt, id, names = {...}, ids = { [creatureID] = true }, inst, map, entry }
local lastLoot            -- the last loot window with a Real in it: { gt, ids = {...}, names = {...} }
local lastQuest           -- the last quest handed in: { gt, title }
local lastCredit          -- the last gain written down: { gt, entry }, so a payment in pieces stays one entry
local guidNames, guidOrder = {}, {} -- creature GUID -> name, from target, mouseover and boss frames (the last 60)
local notReals = {}       -- currency IDs already known not to be Reals
local lastQty             -- Reals held, as last seen
local lastFrom            -- start of the lockout window last time we looked, to notice a reset while online
local lastHere            -- the instance last announced
local errorsSeen = {}

local GOLD = "|cffe6b422"
local function say(msg) DEFAULT_CHAT_FRAME:AddMessage(GOLD .. "Keep It Real|r " .. msg) end
ns.Say = say

---------------------------------------------------------------------------
-- secret values: Forever hands some values back as secrets that throw on any use. Drop them.
---------------------------------------------------------------------------
local function plain(v)
  if issecretvalue and issecretvalue(v) then return nil end
  return v
end
ns.Plain = plain

-- fn(...)'s first eight results with secrets dropped, or nothing if it throws
local function safe(fn, ...)
  if not fn then return nil end
  local ok, a, b, c, d, e, f, g, h = pcall(fn, ...)
  if not ok then return nil end
  return plain(a), plain(b), plain(c), plain(d), plain(e), plain(f), plain(g), plain(h)
end
ns.Safe = safe

local function str(v)
  v = plain(v)
  if type(v) == "string" and v ~= "" then return v end
end

-- name and instance ID of the instance you are in, or nothing outside one
local function where()
  local inside = safe(IsInInstance)
  if not inside then return nil end
  local name, _, _, _, _, _, _, id = safe(GetInstanceInfo)
  return str(name), type(id) == "number" and id or nil
end
ns.Where = where

---------------------------------------------------------------------------
-- saved data
---------------------------------------------------------------------------
-- pickups: say what you just picked up, to you and to the group (the checkbox in the window and the game's settings).
-- announce: all of the addon's own chat lines. group: the party or raid line.
local DEFAULTS = { mode = "daily", pickups = true, announce = true, group = true, minimap = true, minimapAngle = 215, keepDays = 35 }

local function initDB()
  KeepItRealDB = type(KeepItRealDB) == "table" and KeepItRealDB or {}
  db = KeepItRealDB
  db.opts = type(db.opts) == "table" and db.opts or {}
  for k, v in pairs(DEFAULTS) do if db.opts[k] == nil then db.opts[k] = v end end
  db.chars = db.chars or {}
  db.learned = db.learned or {}
  db.errors = db.errors or {}
end

function ns.DB() return db end
function ns.Me() return me end
function ns.Char(key) return db.chars[key or me] end
function ns.MyLog() return db.chars[me].log end
function ns.Version()
  local get = (C_AddOns and C_AddOns.GetAddOnMetadata) or GetAddOnMetadata
  return safe(get, addonName, "Version") or "?"
end

---------------------------------------------------------------------------
-- the reset clock
---------------------------------------------------------------------------
function ns.SecondsToReset()
  local s = C_DateAndTime and safe(C_DateAndTime.GetSecondsUntilDailyReset)
  if type(s) ~= "number" or s <= 0 then s = safe(GetQuestResetTime) end
  if type(s) == "number" and s > 0 then
    db.nextReset = ns.NextReset(time(), s)
    return s
  end
  -- the game would not say: count on from the last reset it did tell us about
  local n, now = db.nextReset, time()
  if not n then return ns.DAY end
  while n <= now do n = n + ns.DAY end
  return n - now
end

function ns.CurrentWindow()
  return ns.Window(db.opts.mode, time(), ns.SecondsToReset())
end

-- the start of today by the daily reset, whatever the mode (records count by it)
function ns.Today()
  return ns.Window("daily", time(), ns.SecondsToReset()).from
end

-- this character's records, made from its log the first time
function ns.Records(key)
  local c = db.chars[key or me]
  if not c then return nil end
  if not c.rec then c.rec = ns.NewRecords(c.log, ns.Today(), time()) end
  return c.rec
end

---------------------------------------------------------------------------
-- the currency
---------------------------------------------------------------------------
local function currencyID() return db.currencyID or ns.CURRENCY_ID end
ns.CurrencyID = currencyID

local function infoFor(id)
  local info = C_CurrencyInfo and safe(C_CurrencyInfo.GetCurrencyInfo, id)
  if type(info) == "table" and str(info.name) then return info end
end

-- If the known ID is not a currency on this client, look for the Reals by name in the currency list
local function findByName()
  if not (C_CurrencyInfo and C_CurrencyInfo.GetCurrencyListSize) then return nil end
  for i = 1, safe(C_CurrencyInfo.GetCurrencyListSize) or 0 do
    local info = safe(C_CurrencyInfo.GetCurrencyListInfo, i)
    if type(info) == "table" and plain(info.name) == ns.CURRENCY_NAME then
      local id = plain(info.currencyID)
      if type(id) == "number" and id > 0 then return id end
    end
  end
end

local function isReals(id)
  if type(id) ~= "number" or notReals[id] then return false end
  if id == currencyID() then return true end
  local info = infoFor(id)
  if info and plain(info.name) == ns.CURRENCY_NAME then db.currencyID = id return true end
  notReals[id] = true
  return false
end

function ns.RefreshCurrency()
  local info = infoFor(currencyID())
  if not info then
    local id = findByName()
    if id then db.currencyID = id; info = infoFor(id) end
  end
  local c = me and db.chars[me]
  if not c then return nil end
  if info then
    local q, m = plain(info.quantity), plain(info.maxQuantity)
    c.reals = type(q) == "number" and q or c.reals
    c.max = type(m) == "number" and m > 0 and m or nil
    local icon = plain(info.iconFileID)
    if icon then db.icon = icon end
  end
  return c.reals, c.max
end

---------------------------------------------------------------------------
-- who paid: bosses killed, loot windows, quests
---------------------------------------------------------------------------
local function remember(unit)
  if type(unit) ~= "string" or safe(UnitIsPlayer, unit) then return end
  local guid, name = str(safe(UnitGUID, unit)), str(safe(UnitName, unit))
  if guid and name and not guidNames[guid] then
    guidNames[guid] = name
    guidOrder[#guidOrder + 1] = guid
    if #guidOrder > 60 then guidNames[table.remove(guidOrder, 1)] = nil end
  end
end

local function bossKilled(id, name, units)
  local r = { gt = GetTime(), id = plain(id), names = {}, ids = {} }
  r.inst, r.map = where()
  local n = str(name)
  if n then r.names[1] = n end
  units = plain(units)
  if type(units) == "table" then
    for _, u in ipairs(units) do
      if type(u) == "table" then
        local cid, cname = plain(u.creatureID), str(u.creatureName)
        if type(cid) == "number" then r.ids[cid] = true end
        if cname then r.names[#r.names + 1] = cname end
      end
    end
  end
  -- ENCOUNTER_END and BOSS_KILL can both come for one kill: fold them together
  for _, o in ipairs(recent) do
    if o.id and o.id == r.id and r.gt - o.gt < 15 then
      for cid in pairs(r.ids) do o.ids[cid] = true end
      for _, nm in ipairs(r.names) do o.names[#o.names + 1] = nm end
      return
    end
  end
  recent[#recent + 1] = r
  if #recent > 12 then table.remove(recent, 1) end
end
ns.BossKilled = bossKilled

local function lootOpened()
  for slot = 1, safe(GetNumLootItems) or 0 do
    local _, itemName, _, curID = safe(GetLootSlotInfo, slot)
    if isReals(curID) or itemName == ns.CURRENCY_NAME then
      local l = { gt = GetTime(), ids = {}, names = {} }
      local src = { safe(GetLootSourceInfo, slot) }  -- guid, count, guid, count, ...
      for i = 1, 7, 2 do
        local guid = str(src[i])
        if guid then
          local cid = ns.CreatureID(guid)
          if cid then l.ids[cid] = true end
          local nm = guidNames[guid]
          if nm then l.names[#l.names + 1] = nm end
        end
      end
      lastLoot = l
      return
    end
  end
end

-- the name of the dead creature you are targeting, if any (a fallback for bosses the game does not announce)
local function deadTarget()
  if safe(UnitExists, "target") and not safe(UnitIsPlayer, "target") and safe(UnitIsDead, "target") then
    return str(safe(UnitName, "target"))
  end
end

local function learn(inst, map, name, n)
  local ik = ns.Norm(inst) or "?"
  local place = db.learned[ik] or { name = inst or "Somewhere", map = map, bosses = {} }
  db.learned[ik] = place
  local bk = ns.Norm(name)
  if bk and not place.bosses[bk] then place.bosses[bk] = { name = name, n = n, key = ns.LearnedKey(inst, name) } end
end

local function sameInst(r, g)
  return r.map == g.map or (r.inst and r.inst == g.inst) or (not r.inst and not g.inst)
end

local function removeEntry(log, e)
  for i = #log, 1, -1 do if log[i] == e then table.remove(log, i) return end end
end

---------------------------------------------------------------------------
-- telling your party or raid
---------------------------------------------------------------------------
local tells, tellToken = {}, 0  -- entries waiting to be told, newest last

-- The chat your group talks in, or nothing when alone. A dungeon finder group with no home group is INSTANCE_CHAT.
local function groupChannel()
  local home, inst = LE_PARTY_CATEGORY_HOME, LE_PARTY_CATEGORY_INSTANCE
  if inst and safe(IsInGroup, inst) and not (home and safe(IsInGroup, home)) then return "INSTANCE_CHAT" end
  if safe(IsInRaid) then return "RAID" end
  if safe(IsInGroup) then return "PARTY" end
end
ns.GroupChannel = groupChannel

local function tellGroup()
  if #tells == 0 then return end
  local channel = db.opts.pickups and db.opts.group and groupChannel()
  if not channel then tells = {} return end
  if safe(InCombatLockdown) then return end -- chat from addons can be blocked in combat: PLAYER_REGEN_ENABLED retries
  local send = (C_ChatInfo and C_ChatInfo.SendChatMessage) or SendChatMessage
  local log, w, now = ns.MyLog(), ns.CurrentWindow(), time()
  local max, unsure = ns.DailyMax(db.learned)
  for _, e in ipairs(tells) do
    if (e.n or 0) > 0 then pcall(send, ns.GroupLine(e, ns.TotalThrough(log, w, e), max, unsure, w, now), channel) end
  end
  tells = {}
end
ns.TellGroup = tellGroup

-- A payment in pieces merges while each piece lands within 5 s of the last (see credit). So every gain holds the
-- line back, and it goes out 3.5 s after the newest credit (5 s after its gain): one line with the full amount.
local function holdTell() tellToken = tellToken + 1 end

local function queueTell(entry)
  if not (db.opts.pickups and db.opts.group) then return end
  local have = false
  for _, e in ipairs(tells) do if e == entry then have = true end end
  if not have then tells[#tells + 1] = entry end
  holdTell()
  local mine = tellToken
  C_Timer.After(3.5, function() if mine == tellToken then ns.Try(tellGroup) end end)
end

-- count a gain in the records; a new best day gets a line in chat
local function record(entry, n, new)
  local rec = db.chars[me].rec
  if not rec then return ns.Records() end -- made from the log, which already holds this gain
  if ns.AddRecord(rec, entry, n, ns.Today(), new) and db.opts.announce and db.opts.pickups then
    say(("New best day: %s! /reals stats for your records."):format(ns.Plural(rec.best.n, "Real")))
  end
end

-- Write down a gain of g.n Reals, made at g.gt, with whatever explains it best
local function credit(g)
  local log = ns.MyLog()
  -- 0. a payment in pieces: more within five seconds, with no new kill or loot window since that could explain it
  local newKill = false
  if lastCredit then
    for _, r in ipairs(recent) do if r.gt > lastCredit.gt and not r.entry then newKill = true end end
  end
  if lastCredit and g.gt - lastCredit.gt < 5 and lastCredit.entry.kind ~= "other" and not newKill
    and not (lastLoot and lastLoot.gt > lastCredit.gt) then
    lastCredit.entry.n = lastCredit.entry.n + g.n
    record(lastCredit.entry, g.n, false)
    lastCredit.gt = g.gt
    queueTell(lastCredit.entry)
    ns.Redraw()
    return lastCredit.entry
  end
  local enc, names, kind
  -- 1. a loot window holding a Real just before: its corpse says which boss
  if lastLoot and g.gt - lastLoot.gt < 15 then
    for i = #recent, 1, -1 do
      for cid in pairs(lastLoot.ids) do if recent[i].ids[cid] then enc = recent[i] break end end
      if enc then break end
    end
    if not enc and #lastLoot.names > 0 then names = lastLoot.names end
  end
  -- 2. the newest boss killed here in the last ten minutes that has not paid yet
  if not enc and not names then
    for i = #recent, 1, -1 do
      local r = recent[i]
      if not r.entry and g.gt - r.gt < 600 and r.gt - g.gt < 3 and sameInst(r, g) then enc = r break end
    end
  end
  -- 3. a quest handed in just now
  if not enc and not names and lastQuest and math.abs(g.gt - lastQuest.gt) < 5 then kind = "quest" end

  local entry
  if kind == "quest" then
    entry = { t = g.t, n = g.n, kind = "quest", b = lastQuest.title or "A quest" }
  elseif enc or names or g.inst then
    local cands = (enc and enc.names) or names or { g.target }
    local inst, map = g.inst, g.map
    if enc and (enc.inst or enc.map) then inst, map = enc.inst, enc.map end
    local boss = ns.FindBoss(cands, inst, map)
    if boss then
      entry = { k = boss.key, b = boss.name, i = boss.dungeon.name }
    else
      local bname = cands[1]
      entry = { k = ns.LearnedKey(inst, bname or "unknown boss"), b = bname or "Unknown boss", i = inst or "Somewhere" }
      if bname then learn(inst, map, bname, g.n) end
    end
    entry.t, entry.n, entry.kind = g.t, g.n, "boss"
  else
    entry = { t = g.t, n = g.n, kind = "other", b = "Other" }
  end

  if entry.kind == "boss" and entry.b ~= "Unknown boss" then
    local w = ns.CurrentWindow()
    local before = ns.LootFor(log, entry.k, w)
    if before and before.kind == "manual" then removeEntry(log, before)
    elseif before then
      db.repeats = (db.repeats or 0) + 1
      say(("%s paid Reals again (first at %s). Either the lockout is not once per day, or I named the wrong boss.")
        :format(entry.b, ns.Clock(before.t, ns.Military())))
    end
  end
  log[#log + 1] = entry
  record(entry, entry.n, true)
  if enc then enc.entry = entry end
  lastCredit = { gt = g.gt, entry = entry }

  local have, max = ns.RefreshCurrency()
  if db.opts.announce and db.opts.pickups then
    local where = entry.i and (" (" .. entry.i .. ")") or ""
    say(("+%d from %s%s."):format(entry.n, entry.b, where))
  end
  if have and max and have >= max - 5 then
    say(("%d of %d Reals: you are at the cap. Spend some at Pix Xizzix in Booty Bay, or the next ones are lost."):format(have, max))
  end
  queueTell(entry)
  ns.Redraw()
  return entry
end
ns.Credit = credit

local function gained(n)
  local g = { gt = GetTime(), t = time(), n = n, target = deadTarget() }
  g.inst, g.map = where()
  holdTell()
  -- the boss-kill event can land just after the currency: give it a moment
  C_Timer.After(1.5, function() ns.Try(credit, g) end)
end

local function currencyChanged(ctype, qty, change)
  ctype, qty, change = plain(ctype), plain(qty), plain(change)
  if ctype == nil then -- the whole list refreshed
    ns.RefreshCurrency()
    lastQty = db.chars[me].reals
    return ns.Redraw()
  end
  if not isReals(ctype) then return end
  if type(change) ~= "number" and type(qty) == "number" and lastQty then change = qty - lastQty end
  ns.RefreshCurrency()
  lastQty = db.chars[me].reals or (type(qty) == "number" and qty) or lastQty
  if type(change) == "number" and change > 0 then gained(change) end
  ns.Redraw()
end

---------------------------------------------------------------------------
-- marking by hand (bosses done before the addon was installed, or that it missed)
---------------------------------------------------------------------------
function ns.ToggleMark(boss)
  local log, w = ns.MyLog(), ns.CurrentWindow()
  local e = ns.LootFor(log, boss.key, w)
  if e and e.kind == "manual" then removeEntry(log, e)
  elseif not e then
    log[#log + 1] = { t = time(), n = 0, k = boss.key, b = boss.name, i = boss.dungeon and boss.dungeon.name or boss.inst, kind = "manual" }
  end
  ns.Redraw()
end

---------------------------------------------------------------------------
-- chat summaries
---------------------------------------------------------------------------
function ns.Military()
  return GetCVarBool and safe(GetCVarBool, "timeMgrUseMilitaryTime") or false
end

function ns.ResetText()
  local w = ns.CurrentWindow()
  if w.rolling then return "Each boss frees up 24 hours after you loot it." end
  return ("Daily reset in %s (%s)."):format(ns.Duration(w.nextReset - time()), ns.Clock(w.nextReset, ns.Military()))
end

local function trailLine(places)
  local parts = {}
  for _, p in ipairs(places) do parts[#parts + 1] = ("%s +%d"):format(p.place, p.total) end
  return table.concat(parts, ", ")
end

function ns.SayDay(which)
  local log, w = ns.MyLog(), ns.CurrentWindow()
  local from, to, label = w.from, w.to, "Today"
  if which == "yesterday" then from, to, label = w.from - ns.DAY, w.from, "Yesterday" end
  local places, total, bosses = ns.Trail(log, from, to)
  if #places == 0 then return say(label .. ": no Reals.") end
  say(("%s: %s from %s. %s"):format(label, ns.Plural(total, "Real"), ns.Plural(bosses, "boss", "bosses"), trailLine(places)))
end

function ns.SayRecords()
  local rec, today = ns.Records(), ns.Today()
  if rec.reals == 0 then return say("No Reals yet, so no records yet.") end
  local top = ns.TopPlaces(rec, 1)[1]
  say(("Since %s: %s from %s over %s. Best day %d (%s). Streak %s, best %s.%s"):format(ns.DayName(rec.since),
    ns.Plural(rec.reals, "Real"), ns.Plural(rec.bosses, "boss", "bosses"), ns.Plural(rec.days, "day"), rec.best.n,
    ns.DayName(rec.best.from), ns.Plural(ns.Streak(rec, today), "day"), ns.Plural(rec.bestStreak, "day"),
    top and (" Favourite: " .. top.name .. " (" .. top.reals .. ").") or ""))
end

local function sayLogin()
  if not db.opts.announce then return end
  local c, log, w = db.chars[me], ns.MyLog(), ns.CurrentWindow()
  local _, total, bosses = ns.Trail(log, w.from, w.to)
  local yplaces, ytotal = ns.Trail(log, w.from - ns.DAY, w.from)
  local have = c.reals and ((c.max and ("%d/%d"):format(c.reals, c.max)) or tostring(c.reals)) or "?"
  local y = #yplaces > 0 and ("Yesterday: %s (%d)."):format(trailLine(yplaces), ytotal) or "Yesterday: nothing."
  say(("%s Reals. Today: %d from %s. %s %s /reals to open."):format(have, total, ns.Plural(bosses, "boss", "bosses"), y, ns.ResetText()))
end

-- On entering a dungeon on the list: what is already looted there today
local function sayHere()
  local inst, map = where()
  if inst == lastHere then return end
  lastHere = inst
  if not inst or not db.opts.announce then return end
  local log, w = ns.MyLog(), ns.CurrentWindow()
  for _, d in ipairs(ns.DungeonsAt(inst, map)) do
    local done, all, reals, unsure = ns.Progress(d, log, w)
    local left = reals .. (unsure > 0 and "+?" or "")
    if done == 0 then say(("%s: nothing looted today. %s Reals to get."):format(d.name, left))
    else
      local names = {}
      for _, b in ipairs(d.list) do if ns.LootFor(log, b.key, w) then names[#names + 1] = b.name end end
      say(("%s: %d of %d bosses looted today (%s). %s Reals left."):format(d.name, done, all, table.concat(names, ", "), left))
    end
  end
end
ns.SayHere = function() lastHere = nil; sayHere() end

---------------------------------------------------------------------------
-- errors: the client may hide Lua errors, so they go to chat (once each) and to the saved log
---------------------------------------------------------------------------
local function onError(e)
  e = tostring(e)
  if debugstack then e = e .. "\n" .. (debugstack(3, 4, 0) or "") end
  return e
end

function ns.Try(fn, ...)
  local n, args = select("#", ...), { ... }
  local ok, err = xpcall(function() return fn(unpack(args, 1, n)) end, onError)
  if not ok then
    local first = err:match("^[^\n]*")
    if db and db.errors then
      table.insert(db.errors, 1, date("%Y-%m-%d %H:%M ") .. err)
      while #db.errors > 20 do table.remove(db.errors) end
    end
    if not errorsSeen[first] then
      errorsSeen[first] = true
      say("|cffff5555error|r " .. first .. " (/reals errors shows more)")
    end
  end
  return ok
end

---------------------------------------------------------------------------
-- events
---------------------------------------------------------------------------
local frame = CreateFrame("Frame")
ns.events = frame
local on = {}

on.ADDON_LOADED = function(name)
  if name ~= addonName then return end
  initDB()
  ns.BuildIndex()
end

on.PLAYER_LOGIN = function()
  local name, realm = safe(UnitName, "player"), str(safe(GetRealmName))
  me = (name or "Unknown") .. " - " .. (realm or "?")
  local c = db.chars[me] or { log = {} }
  db.chars[me] = c
  c.log = c.log or {}
  c.name, c.realm = name, realm
  local _, class = safe(UnitClass, "player")
  c.class, c.level = class, safe(UnitLevel, "player")
  c.seen = time()
  ns.Records() -- before pruning, so a first build sees all of the log
  ns.Prune(c.log, time(), db.opts.keepDays)
  ns.RefreshCurrency()
  lastQty = c.reals
  lastFrom = ns.CurrentWindow().from
  ns.BuildUI()
  C_Timer.After(4, function() ns.Try(sayLogin) end)
  C_Timer.NewTicker(1, function() ns.Try(ns.Tick) end)
end

on.PLAYER_LOGOUT = function()
  if me and db.chars[me] then db.chars[me].seen = time() end
end

on.PLAYER_LEVEL_UP = function(level) if me then db.chars[me].level = plain(level) end end

on.CURRENCY_DISPLAY_UPDATE = currencyChanged
on.ENCOUNTER_END = function(id, name, _, _, success, units)
  if plain(success) == 1 then bossKilled(id, name, units) end
end
on.BOSS_KILL = function(id, name) bossKilled(id, name, nil) end
on.LOOT_READY = lootOpened
on.LOOT_OPENED = lootOpened
on.QUEST_TURNED_IN = function(questID)
  local title = C_QuestLog and str(safe(C_QuestLog.GetTitleForQuestID, plain(questID)))
  lastQuest = { gt = GetTime(), title = title }
end
on.PLAYER_TARGET_CHANGED = function() remember("target") end
on.UPDATE_MOUSEOVER_UNIT = function() remember("mouseover") end
on.INSTANCE_ENCOUNTER_ENGAGE_UNIT = function() for i = 1, 5 do remember("boss" .. i) end end
on.NAME_PLATE_UNIT_ADDED = function(unit) if where() then remember(plain(unit)) end end
on.PLAYER_ENTERING_WORLD = function() C_Timer.After(3, function() ns.Try(sayHere); ns.Redraw() end) end
on.ZONE_CHANGED_NEW_AREA = on.PLAYER_ENTERING_WORLD
on.PLAYER_REGEN_ENABLED = function() tellGroup() end

-- Before PLAYER_LOGIN there is no character to write to, yet the client already refreshes the
-- currency list while loading in (and on /reload). Login reads the currency itself, so those wait.
local beforeLogin = { ADDON_LOADED = true, PLAYER_LOGIN = true }
frame:SetScript("OnEvent", function(_, event, ...)
  if not me and not beforeLogin[event] then return end
  ns.Try(on[event], ...)
end)
-- named one by one so tools/addon-watch can see which game events the addon depends on
for _, event in ipairs({ "ADDON_LOADED", "PLAYER_LOGIN", "PLAYER_LOGOUT", "PLAYER_LEVEL_UP", "CURRENCY_DISPLAY_UPDATE",
  "ENCOUNTER_END", "BOSS_KILL", "LOOT_READY", "LOOT_OPENED", "QUEST_TURNED_IN", "PLAYER_TARGET_CHANGED",
  "UPDATE_MOUSEOVER_UNIT", "INSTANCE_ENCOUNTER_ENGAGE_UNIT", "NAME_PLATE_UNIT_ADDED", "PLAYER_ENTERING_WORLD",
  "ZONE_CHANGED_NEW_AREA", "PLAYER_REGEN_ENABLED" }) do
  assert(on[event], event)
  frame:RegisterEvent(event)
end
ns.handlers = on

-- every second: notice the reset, keep the window's clock moving
function ns.Tick()
  if not me then return end
  local w = ns.CurrentWindow()
  if lastFrom and not w.rolling and w.from > lastFrom + 60 then
    say("Daily reset: every boss drops Reals again.")
    ns.Redraw()
  end
  lastFrom = w.from
  ns.TickUI()
end

---------------------------------------------------------------------------
-- slash commands
---------------------------------------------------------------------------
local HELP = {
  "/reals - open or close the window",
  "/reals today, /reals yesterday - where your Reals came from",
  "/reals stats - your records: best day, streak, favourite dungeons",
  "/reals here - what is looted in the dungeon you are in",
  "/reals mode daily|24h - lockout ends at the daily reset (default) or 24 hours after each loot",
  "/reals announce on|off - chat lines on login, entering a dungeon and each drop",
  "/reals group on|off - tell your party or raid each time you pick up Reals",
  "/reals settings - the checkbox that stops it announcing what you pick up",
  "/reals minimap - show or hide the minimap button",
  "/reals forget <name> - drop a character you no longer play",
  "/reals errors - the last errors, if any",
}

SLASH_KEEPITREAL1, SLASH_KEEPITREAL2 = "/reals", "/keepitreal"
SlashCmdList.KEEPITREAL = function(msg)
  ns.Try(function()
    local cmd, rest = (msg or ""):match("^%s*(%S*)%s*(.-)%s*$")
    cmd = cmd:lower()
    if cmd == "" or cmd == "show" then ns.Toggle()
    elseif cmd == "today" or cmd == "yesterday" then ns.SayDay(cmd)
    elseif cmd == "here" then ns.SayHere()
    elseif cmd == "stats" or cmd == "records" then ns.SayRecords()
    elseif cmd == "mode" then
      local m = rest:lower()
      if m == "24h" or m == "rolling" then db.opts.mode = "rolling"
      elseif m == "daily" then db.opts.mode = "daily"
      else return say("Mode is " .. (db.opts.mode == "rolling" and "24h" or "daily") .. ". /reals mode daily|24h") end
      say(db.opts.mode == "rolling" and "Each boss now frees up 24 hours after you loot it." or "Bosses now free up at the daily reset.")
      lastFrom = nil
      ns.Redraw()
    elseif cmd == "announce" then
      db.opts.announce = rest:lower() ~= "off"
      say("Chat lines " .. (db.opts.announce and "on." or "off."))
    elseif cmd == "group" or cmd == "party" or cmd == "raid" then
      local v = rest:lower()
      if v == "on" then db.opts.group = true
      elseif v == "off" then db.opts.group = false
      else db.opts.group = not db.opts.group end
      if not db.opts.group then tells = {} end
      if db.opts.group and not db.opts.pickups then
        return say("Pickup announcements are unticked (bottom of the /reals window), so your group hears nothing until you tick them.")
      end
      say(db.opts.group and "Your party or raid hears each time you pick up Reals." or "No more Reals lines in party or raid chat.")
    elseif cmd == "settings" or cmd == "options" or cmd == "config" then ns.OpenSettings()
    elseif cmd == "minimap" then
      db.opts.minimap = not db.opts.minimap
      ns.ShowMinimap()
    elseif cmd == "forget" then
      local want = ns.Norm(rest)
      for key, c in pairs(db.chars) do
        if key ~= me and want and (ns.Norm(key) == want or ns.Norm(c.name) == want) then
          db.chars[key] = nil
          ns.Redraw()
          return say("Forgot " .. key .. ".")
        end
      end
      say("No other character called " .. rest .. ".")
    elseif cmd == "errors" then
      if #db.errors == 0 then return say("No errors.") end
      for i = math.min(#db.errors, 5), 1, -1 do say(db.errors[i]) end
    else
      say("v" .. ns.Version())
      for _, line in ipairs(HELP) do say(line) end
    end
  end)
end
