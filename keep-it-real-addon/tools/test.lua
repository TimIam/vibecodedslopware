-- Runs Keep It Real under plain Lua 5.1 against a small WoW API stub.
-- usage (from keep-it-real-addon/): lua5.1 tools/test.lua

local failures, passes = 0, 0
local function check(cond, what)
  if cond then passes = passes + 1 print("ok   " .. what) else failures = failures + 1 print("FAIL " .. what) end
end

---------------------------------------------------------------------------
-- stub
---------------------------------------------------------------------------
local chat = {}
local clock = 1000                 -- GetTime()
local START = 1764428400           -- a reset moment (15:00 UTC)
local wall = START                 -- time()
local RESET_PHASE = 15 * 3600      -- daily reset at 15:00 UTC
local timers, tickers = {}, {}

local function newObj()
  local o = { scripts = {}, shown = true, text = "" }
  return setmetatable(o, { __index = function(t, k)
    return function(self, ...)
      if k == "SetScript" or k == "HookScript" then local name, fn = ...; self.scripts[name] = fn
      elseif k == "GetScript" then return self.scripts[...]
      elseif k == "Show" then
        local was = self.shown; self.shown = true
        if not was and self.scripts.OnShow then self.scripts.OnShow(self) end
      elseif k == "Hide" then self.shown = false
      elseif k == "IsShown" then return self.shown
      elseif k == "SetText" then self.text = tostring((...) or "")
      elseif k == "GetText" then return self.text
      elseif k == "SetChecked" then self.checked = (...) and true or false
      elseif k == "GetChecked" then return self.checked
      elseif k == "GetWidth" then return 340
      elseif k == "GetCenter" then return 100, 100
      elseif k == "GetEffectiveScale" then return 1
      elseif k == "GetPoint" then return "CENTER", nil, "CENTER", 10, 20
      elseif k == "CreateFontString" or k == "CreateTexture" then return newObj()
      elseif k == "RegisterEvent" then rawset(self, "events", rawget(self, "events") or {}); self.events[...] = true
      end
    end
  end })
end

function CreateFrame(kind, name, parent, template)
  local f = newObj()
  f.kind = kind
  if template == "BackdropTemplate" then f.SetBackdrop = function() end end
  if name then _G[name] = f end
  return f
end
UIParent, Minimap = newObj(), newObj()
UISpecialFrames = {}
DEFAULT_CHAT_FRAME = { AddMessage = function(_, m) chat[#chat + 1] = m end }
local tipLines = {}
GameTooltip = newObj()
GameTooltip.SetText = function(_, t) tipLines = { t } end
GameTooltip.AddLine = function(_, t) tipLines[#tipLines + 1] = t end
function tinsert(t, v) t[#t + 1] = v end
function GetTime() return clock end
function time() return wall end
date = os.date
RAID_CLASS_COLORS = { MAGE = { r = 0.25, g = 0.78, b = 0.92 }, WARRIOR = { r = 0.78, g = 0.61, b = 0.43 } }
SlashCmdList = {}
function debugstack() return "" end
function GetCVarBool() return false end
function GetCursorPosition() return 150, 100 end
local settings = {} -- the game's settings window: the page added to it, and the page last opened
Settings = {
  RegisterCanvasLayoutCategory = function(panel, name) return { panel = panel, name = name, GetID = function() return 77 end } end,
  RegisterAddOnCategory = function(c) settings.added = c end,
  OpenToCategory = function(id) settings.opened = id end,
}

-- a value the game is hiding from addons: any use of it throws, like the client
local SECRET = setmetatable({}, { __tostring = function() error("secret used") end,
  __concat = function() error("secret used") end, __eq = function() error("secret used") end,
  __index = function() error("secret used") end, __lt = function() error("secret used") end })
function issecretvalue(v) return rawequal(v, SECRET) end

C_Timer = {
  After = function(s, fn) timers[#timers + 1] = { at = clock + s, fn = fn } end,
  NewTicker = function(s, fn) tickers[#tickers + 1] = { every = s, next = clock + s, fn = fn } end,
}
local function advance(seconds) -- move both clocks on, firing timers and tickers in order
  local stop = clock + seconds
  while true do
    local nextAt, which, kind = stop + 1
    for i, t in ipairs(timers) do if t.at < nextAt then nextAt, which, kind = t.at, i, "t" end end
    for i, t in ipairs(tickers) do if t.next < nextAt then nextAt, which, kind = t.next, i, "k" end end
    if nextAt > stop then break end
    wall = wall + (nextAt - clock); clock = nextAt
    if kind == "t" then local t = table.remove(timers, which); t.fn()
    else local t = tickers[which]; t.next = t.next + t.every; t.fn() end
  end
  wall = wall + (stop - clock); clock = stop
end

local function untilReset()
  local into = (wall - RESET_PHASE) % 86400
  return 86400 - into
end
C_DateAndTime = { GetSecondsUntilDailyReset = function() return untilReset() end }
function GetQuestResetTime() return untilReset() end

-- currencies: Reals are ID 3469 unless a test moves them
local realsID, reals, otherCoins = 3469, 40, 7
C_CurrencyInfo = {
  GetCurrencyInfo = function(id)
    if id == realsID then return { name = "Tarnished Undermine Real", quantity = reals, maxQuantity = 165, iconFileID = 4555 } end
    if id == 1 then return { name = "Honor Coin", quantity = otherCoins, maxQuantity = 0, iconFileID = 1 } end
  end,
  GetCurrencyListSize = function() return 2 end,
  GetCurrencyListInfo = function(i)
    if i == 1 then return { name = "Honor Coin", currencyID = 1 } end
    return { name = "Tarnished Undermine Real", currencyID = realsID }
  end,
}
C_QuestLog = { GetTitleForQuestID = function(id) return id == 96076 and "In Demand - Ancient Elven Curiosities" or nil end }
C_AddOns = { GetAddOnMetadata = function(_, field) if field == "Version" then return "1.0.0" end end }

local instance -- { name, map } or nil when outside
function IsInInstance() if instance then return true, "party" end return false, "none" end
function GetInstanceInfo()
  if not instance then return "Eastern Kingdoms", "none", 0, "", 0, 0, false, 0 end
  return instance[1], "party", 1, "Normal", 5, 0, false, instance[2]
end

local units = {}  -- token -> { name, guid, dead, player }
local playerName = "Tester"
function UnitName(u) if u == "player" then return playerName end local x = units[u]; return x and x.name end
function UnitGUID(u) local x = units[u]; return x and x.guid end
function UnitExists(u) return u == "player" or units[u] ~= nil end
function UnitIsPlayer(u) if u == "player" then return true end local x = units[u]; return x and x.player or false end
function UnitIsDead(u) local x = units[u]; return x and x.dead or false end
function UnitClass(u) return "Mage", "MAGE", 8 end
function UnitLevel() return 60 end
function GetRealmName() return "Doomhowl" end

-- groups and chat: group is nil (alone), "party", "raid" or "finder" (a dungeon finder group, no home group)
local group, inCombat, sent = nil, false, {}
LE_PARTY_CATEGORY_HOME, LE_PARTY_CATEGORY_INSTANCE = 1, 2
function IsInGroup(cat)
  if cat == 2 then return group == "finder" end
  if cat == 1 then return group == "party" or group == "raid" end
  return group ~= nil
end
function IsInRaid() return group == "raid" end
function InCombatLockdown() return inCombat end
C_ChatInfo = { SendChatMessage = function(msg, channel)
  assert(#msg <= 255 and not msg:find("|"), "chat would refuse: " .. msg)
  sent[#sent + 1] = { msg = msg, channel = channel }
end }

local loot = {} -- slots: { name, qty, currencyID, { guid, n, guid, n, ... } }
function GetNumLootItems() return #loot end
function GetLootSlotInfo(i) local s = loot[i]; return 133784, s[1], s[2], s[3], 1, false end
function GetLootSourceInfo(i) return unpack(loot[i][4]) end

---------------------------------------------------------------------------
-- load the addon like the client does
---------------------------------------------------------------------------
local ns = {}
for line in io.lines("KeepItReal/KeepItReal.toc") do
  if line:match("%.lua$") then assert(loadfile("KeepItReal/" .. line))("KeepItReal", ns) end
end
local events = ns.events
local function fire(e, ...) events.scripts.OnEvent(events, e, ...) end
local function said(pattern)
  for i = #chat, 1, -1 do if chat[i]:find(pattern) then return chat[i] end end
end
local function clearChat() for i = #chat, 1, -1 do chat[i] = nil end end
local function enter(name, map) instance = name and { name, map } or nil; fire("ZONE_CHANGED_NEW_AREA"); advance(4) end
local function guid(npc, spawn) return ("Creature-0-4372-0-1234-%d-%010X"):format(npc, spawn or 1) end
local function kill(encName, npcs) -- npcs: { { id, name }, ... }
  local status = {}
  for _, n in ipairs(npcs or {}) do status[#status + 1] = { creatureID = n[1], creatureName = n[2], remainingHealthPercent = 0 } end
  fire("ENCOUNTER_END", 1000 + #encName, encName, 1, 5, 1, status)
end
local function pay(n) reals = reals + n; fire("CURRENCY_DISPLAY_UPDATE", realsID, reals, n, 1); advance(2) end
local function log() return ns.MyLog() end
local function last() local l = log(); return l[#l] end
local function rowsText()
  local out = {}
  for _, s in ipairs(ns.lastSpecs or {}) do out[#out + 1] = (s.text or "") .. " | " .. (s.right or "") end
  return table.concat(out, "\n")
end

fire("ADDON_LOADED", "KeepItReal")
check(KeepItRealDB and KeepItRealDB.opts.mode == "daily" and KeepItRealDB.opts.announce, "saved variables made with defaults")
-- the client refreshes the currency list while loading in, before PLAYER_LOGIN (seen in game: Core.lua:138)
fire("CURRENCY_DISPLAY_UPDATE")
fire("CURRENCY_DISPLAY_UPDATE", realsID, reals, 0, 1)
check(#KeepItRealDB.errors == 0 and not said("error"), "currency refresh before login: no error")
fire("PLAYER_LOGIN")
fire("PLAYER_ENTERING_WORLD")
advance(5)
check(ns.Me() == "Tester - Doomhowl", "character key is name - realm")
check(ns.Char().reals == 40 and ns.Char().max == 165, "currency read at login (40 / 165)")
check(said("40/165 Reals") and said("Yesterday: nothing") and said("Daily reset in"), "login line: Reals, yesterday, reset")
check(SlashCmdList.KEEPITREAL ~= nil and SLASH_KEEPITREAL1 == "/reals", "/reals registered")

---------------------------------------------------------------------------
-- pure logic
---------------------------------------------------------------------------
check(ns.Norm("Jammal'an the Prophet") == "jammalan the prophet", "names normalise")
local function find(names, inst, map) local b = ns.FindBoss(names, inst, map); return b and b.key end
check(find({ "Jammal'an the Prophet" }, "Sunken Temple", 109) == "st:3", "Jammal'an the Prophet is the Jammal'an & Ogom row")
check(find({ "Hazzas" }, "The Temple of Atal'Hakkar") == "st:2", "half of a pair matches, by the other instance name")
check(find({ "Rend Blackhand" }, "Blackrock Spire", 229) == "ubrs:5", "Rend Blackhand is Warchief Rend Blackhand")
check(find({ "King Gordok" }, "Dire Maul", 429) == "dmn:7", "King Gordok in Dire Maul North")
check(find({ "Tor'Rel" }, "Shaper's Terrace") == "shaper:5", "Tor'Rel matches Izha'Rel and Tor'Rel")
check(find({ "Baron Rivendare" }, nil, nil) == "stratu:6", "found with no instance at all")
check(find({ "Dope'rel" }, "Blackrock Depths", 230) == "brd:9", "an alias finds The Seven")
check(find({ "Hogger" }, "Scholomance", 289) == nil, "a stranger is not matched")
check(find({ "Lord" }, "Blackrock Depths", 230) == nil, "a lone short word does not match a longer name")
check(ns.NextReset(START + 10, 86400 - 9) == START + 86400, "next reset rounds to the quarter hour")
check(ns.Duration(3 * 3600 + 5 * 60) == "3h 05m" and ns.Duration(59) == "59s" and ns.Duration(90061) == "1d 1h", "durations read well")
check(ns.CreatureID(guid(10508)) == 10508 and ns.CreatureID("Player-1-00000001") == nil, "creature ID from a GUID")
check(ns.Clock(0, true):match("^%d%d:%d%d$") and not ns.Clock(0, false):match("^0"), "12 and 24 hour clocks")
local pl = { { t = 1 }, { t = 5 }, { t = 10 } }
ns.Prune(pl, 10 + 86400 * 2 - 6, 2)
check(#pl == 2 and pl[1].t == 5, "prune keeps the newest days")

---------------------------------------------------------------------------
-- a Scholomance run
---------------------------------------------------------------------------
clearChat()
enter("Scholomance", 289)
check(said("Scholomance: nothing looted today%. 13 Reals to get"), "entering says what is left (13)")
advance(600)
kill("Kirtonos the Herald", { { 10506, "Kirtonos the Herald" } })
advance(20)
pay(1)
check(last() and last().k == "scholo:1" and last().n == 1 and last().i == "Scholomance", "kill then Real: credited to Kirtonos")
check(said("%+1 from Kirtonos the Herald %(Scholomance%)"), "chat line for the drop")
check(ns.Char().reals == 41, "Reals held updated")

-- two bosses down, then the first one looted: the loot window's corpse decides
advance(300)
kill("Jandice Barov", { { 10503, "Jandice Barov" } })
advance(40)
kill("Rattlegore", { { 11622, "Rattlegore" } })
advance(30)
loot = { { "Tarnished Undermine Real", 1, realsID, { guid(10503), 1 } } }
fire("LOOT_READY")
pay(1)
check(last().k == "scholo:2", "loot window source picks Jandice, not the newer Rattlegore")
loot = {}
advance(30)
pay(1)
check(last().k == "scholo:3", "the next Real goes to the boss that has not paid (Rattlegore)")

-- the game says nothing about this boss: the dead target names it
advance(200)
units.target = { name = "Marduk Blackpool", guid = guid(10433), dead = true }
pay(1)
check(last().k == "scholo:4", "no boss event: the dead target is used (Marduk)")
units.target = nil

-- boss event lands just after the currency
advance(200)
reals = reals + 1
fire("CURRENCY_DISPLAY_UPDATE", realsID, reals, 1, 1)
advance(0.5)
kill("Vectus", { { 10432, "Vectus" } })
advance(2)
check(last().k == "scholo:5", "a boss event a moment after the Real still counts")

-- no boss event at all, but its nameplate was seen and its corpse looted
advance(200)
units.nameplate3 = { name = "Ras Frostwhisper", guid = guid(10508, 7) }
fire("NAME_PLATE_UNIT_ADDED", "nameplate3")
units.nameplate3 = nil
loot = { { "Tarnished Undermine Real", 1, realsID, { guid(10508, 7), 1 } } }
fire("LOOT_OPENED")
pay(1)
loot = {}
check(last().k == "scholo:6", "nameplate name + looted corpse: Ras Frostwhisper")

-- a Real from a boss that is not on the list
advance(200)
kill("Doctor Theolen Krastinov's Pet", { { 99999, "Gravy the Ghoul" } })
pay(2)
check(last().k:match("^L:scholomance:") and last().b == "Doctor Theolen Krastinov's Pet" and last().n == 2, "unlisted boss learned")
check(KeepItRealDB.learned.scholomance and next(KeepItRealDB.learned.scholomance.bosses), "learned list saved")

-- a payment in pieces stays one entry
advance(200)
kill("Darkmaster Gandling", { { 1853, "Darkmaster Gandling" } })
pay(1); advance(1); pay(1)
check(last().k == "scholo:13" and last().n == 2, "two quick payments merge into one entry")

-- the same boss again inside one day is called out
advance(200)
kill("Kirtonos the Herald", { { 10506, "Kirtonos the Herald" } })
clearChat()
pay(1)
check(said("paid Reals again") and KeepItRealDB.repeats == 1, "a second drop in one day is reported")

-- secret values everywhere do not break anything
advance(300)
kill(SECRET, { { SECRET, SECRET } })
fire("ENCOUNTER_END", SECRET, SECRET, SECRET, SECRET, 1, SECRET)
units.target = { name = SECRET, guid = SECRET, dead = true }
clearChat()
pay(1)
check(last().b == "Unknown boss" and last().i == "Scholomance" and not said("error"), "secret names: Unknown boss, no error")
units.target = nil

-- what the window shows
ns.Show("today")
local text = rowsText()
check(text:find("Here: Scholomance") and text:find("Kirtonos the Herald") and text:find("Today"), "Today tab: here and today")
check(text:find("Jandice Barov") and text:find("%+1"), "Today tab lists the bosses that paid")
clearChat()
SlashCmdList.KEEPITREAL("here")
check(said("Scholomance: %d+ of 13 bosses looted today"), "/reals here")

---------------------------------------------------------------------------
-- telling the party or raid
---------------------------------------------------------------------------
advance(5) -- let the last drop's line come due while still alone
check(#sent == 0, "alone: nothing goes to group chat")
local base, unsure = ns.DailyMax({})
check(base == 86 and unsure == 12, "a day pays at most 86 Reals from listed bosses, 12 unconfirmed")
local max = ns.DailyMax(KeepItRealDB.learned)
check(max == 88, "learned bosses add to the day's most (the pet paid 2)")
local function today() local tw = ns.CurrentWindow(); return select(2, ns.Trail(log(), tw.from, tw.to)) end

group = "party"
advance(200)
kill("Instructor Malicia", { { 10505, "Instructor Malicia" } })
pay(1)
check(#sent == 0, "the group line waits a moment after the drop")
advance(4)
local msg = sent[1] and sent[1].msg or ""
check(#sent == 1 and sent[1].channel == "PARTY", "party: one line in PARTY chat")
check(msg:find("^%[Keep It Real addon%] %+1 Real from Instructor Malicia%. ") and not msg:find("Scholomance"),
  "the line names the addon, the Real and the boss (not the dungeon: the group is in it)")
check(msg:find(("Today: %d/88%%+%%."):format(today())), "the line says today's Reals out of the day's most")
check(msg:find("Reset in %d+h %d%dm%.$"), "the line says when the daily reset is")
check(#msg <= 90, "the line is short (" .. #msg .. " characters)")
print("     " .. msg)

-- a payment in pieces goes out once, with the whole amount
sent = {}
advance(200)
kill("Doctor Theolen Krastinov", { { 11261, "Doctor Theolen Krastinov" } })
pay(1); advance(1); pay(1); advance(4)
check(#sent == 1 and sent[1].msg:find("%+2 Reals from Doctor Theolen Krastinov%."), "pieces: one line with 2 Reals")

-- raid, dungeon finder
sent = {}
group = "raid"
advance(200)
kill("Lorekeeper Polkelt", { { 10901, "Lorekeeper Polkelt" } })
pay(1); advance(4)
check(#sent == 1 and sent[1].channel == "RAID", "raid: RAID chat")
sent = {}
group = "finder"
advance(200)
kill("The Ravenian", { { 10507, "The Ravenian" } })
pay(1); advance(4)
check(#sent == 1 and sent[1].channel == "INSTANCE_CHAT", "dungeon finder group: INSTANCE_CHAT")

-- in combat it waits for combat to end
sent = {}
group = "party"
inCombat = true
advance(200)
kill("Lord Alexei Barov", { { 10504, "Lord Alexei Barov" } })
pay(1); advance(4)
check(#sent == 0, "in combat: held back")
inCombat = false
fire("PLAYER_REGEN_ENABLED")
check(#sent == 1 and sent[1].msg:find("Lord Alexei Barov"), "out of combat: sent")

-- switched off
sent = {}
clearChat()
SlashCmdList.KEEPITREAL("group off")
check(KeepItRealDB.opts.group == false and said("No more Reals lines"), "/reals group off")
advance(200)
kill("Lady Illucia Barov", { { 10502, "Lady Illucia Barov" } })
pay(1); advance(4)
check(#sent == 0, "group lines off: nothing sent")
SlashCmdList.KEEPITREAL("group on")
check(KeepItRealDB.opts.group == true, "/reals group on")

-- the checkbox in the game's settings: no pickup lines for you or the group, but the Reals still count
local box = _G.KeepItRealPickupsCheck
local function click() box:SetChecked(not box:GetChecked()); box.scripts.OnClick(box) end -- the client flips it first
check(settings.added and settings.added.name == "Keep It Real", "a page in the game's AddOns settings")
check(box:GetChecked() == true, "pickup checkbox ticked by default")
SlashCmdList.KEEPITREAL("settings")
check(settings.opened == 77, "/reals settings opens the page")
enter("Stratholme", 329)
clearChat()
sent = {}
click()
check(KeepItRealDB.opts.pickups == false, "unticking it is saved")
advance(200)
kill("Maleki the Pallid", { { 10438, "Maleki the Pallid" } })
local held = #log()
pay(1); advance(4)
check(#sent == 0 and #chat == 0, "unticked: nothing in your chat or the group's")
check(#log() == held + 1 and last().b == "Maleki the Pallid", "unticked: the Real is still counted")
SlashCmdList.KEEPITREAL("group on")
check(said("Pickup announcements are unticked"), "unticked: /reals group on says why the group hears nothing")
click()
-- unticked while a line waits for combat to end: that line is dropped too
inCombat = true
advance(200)
kill("Nerub'enkan", { { 10437, "Nerub'enkan" } })
clearChat()
pay(1); advance(4)
check(said("%+1 from Nerub'enkan"), "ticked again: the pickup line is back")
click()
inCombat = false
fire("PLAYER_REGEN_ENABLED")
check(#sent == 0, "unticked in combat: the waiting group line is dropped")
click()
fire("PLAYER_REGEN_ENABLED")
check(#sent == 0 and KeepItRealDB.opts.pickups == true, "ticked again: the dropped line does not come back")
-- the same checkbox at the bottom of the window the minimap coin opens
local wbox = _G.KeepItRealWindowPickups
if _G.KeepItRealFrame:IsShown() then ns.Toggle() end
_G.KeepItRealMinimapButton.scripts.OnClick(_G.KeepItRealMinimapButton, "LeftButton")
check(_G.KeepItRealFrame:IsShown() and wbox:GetChecked() == true, "minimap click opens the window with its checkbox ticked")
wbox:SetChecked(false); wbox.scripts.OnClick(wbox)
check(KeepItRealDB.opts.pickups == false and box:GetChecked() == false, "unticking it in the window unticks the settings page too")
clearChat()
sent = {}
advance(200)
kill("Magistrate Barthilas", { { 10435, "Magistrate Barthilas" } })
pay(1); advance(4)
check(#sent == 0 and #chat == 0, "unticked in the window: nothing in your chat or the group's")
click()
check(KeepItRealDB.opts.pickups == true and wbox:GetChecked() == true, "ticking the settings page ticks the window too")
ns.Toggle()
group = nil

-- the line for other kinds of gain, the 24h mode, and a very long name
local wd = { from = 0, to = 86400, nextReset = 86400 }
local function line(e, w) return ns.GroupLine(e, 3, 86, 12, w or wd, 86400 - 3 * 3600 - 300) end
check(line({ n = 3, kind = "quest", b = "In Demand" }) == "[Keep It Real addon] +3 Reals from a quest. Today: 3/86+. Reset in 3h 05m.",
  "quest line (the title is left out to keep it short)")
check(line({ n = 1, kind = "boss", b = "Unknown boss", i = "Scholomance" }):find("%+1 Real in Scholomance%."), "unknown boss: where, not who")
check(line({ n = 1, kind = "other", b = "Other" }):find("%] %+1 Real%. Today"), "other gain: no source")
check(ns.GroupLine({ n = 1, kind = "boss", b = "X", i = "Y" }, 2, 86, 0, { rolling = true }, 0)
  :find("Last 24h: 2/86%. Bosses reset 24h after looting%.$"), "24h mode line, no + when all are confirmed")
local long = line({ n = 1, kind = "boss", b = ("Ä"):rep(200) })
check(#long <= 255 and not long:find("[\192-\255]$"), "a long line is cut to 255 bytes on a whole character")

---------------------------------------------------------------------------
-- quests, other gains, other currencies
---------------------------------------------------------------------------
enter(nil)
advance(100)
fire("QUEST_TURNED_IN", 96076, 0, 0)
pay(3)
check(last().kind == "quest" and last().b:find("In Demand"), "quest reward is a quest, not a boss")
advance(100)
local before = #log()
otherCoins = otherCoins + 5
fire("CURRENCY_DISPLAY_UPDATE", 1, otherCoins, 5, 1)
advance(2)
check(#log() == before, "another currency is ignored")
pay(1)
check(last().kind == "other", "Reals outside a dungeon with nothing to explain them are 'Other'")

---------------------------------------------------------------------------
-- the reset: today becomes yesterday
---------------------------------------------------------------------------
local w = ns.CurrentWindow()
local todayBosses = select(3, ns.Trail(log(), w.from, w.to))
clearChat()
advance(untilReset() + 5)
check(said("Daily reset: every boss drops Reals again"), "reset noticed while online")
local w2 = ns.CurrentWindow()
check(w2.from == w.to, "the new day starts at the old reset")
check(select(3, ns.Trail(log(), w2.from, w2.to)) == 0, "nothing looted in the new day")
check(select(3, ns.Trail(log(), w2.from - ns.DAY, w2.from)) == todayBosses, "yesterday holds the old day's bosses")
ns.Show("today")
text = rowsText()
check(text:find("Yesterday") and text:find("Scholomance") and text:find("Kirtonos"), "Today tab shows where you went yesterday")
clearChat()
SlashCmdList.KEEPITREAL("yesterday")
check(said("Yesterday: %d+ Reals from %d+ bosses%. Scholomance %+%d+"), "/reals yesterday names the route")
enter("Scholomance", 289)
check(said("Scholomance: nothing looted today"), "after the reset Scholomance is fresh again")

-- marking by hand
local kirt = ns.bosses["scholo:1"]
ns.ToggleMark(kirt)
check(last().kind == "manual" and ns.LootFor(log(), "scholo:1", ns.CurrentWindow()), "click marks a boss looted")
ns.ToggleMark(kirt)
check(not ns.LootFor(log(), "scholo:1", ns.CurrentWindow()), "second click clears the mark")
ns.ToggleMark(kirt)
kill("Kirtonos the Herald", { { 10506, "Kirtonos the Herald" } })
clearChat()
pay(1)
local manual = 0
for _, x in ipairs(log()) do if x.kind == "manual" and x.k == "scholo:1" then manual = manual + 1 end end
check(not said("paid Reals again") and last().kind == "boss" and manual == 0, "a real drop replaces a manual mark without a warning")
check(ns.LootFor(log(), "scholo:1", ns.CurrentWindow()).kind == "boss", "the boss is now a real loot")

---------------------------------------------------------------------------
-- rolling 24 hour mode
---------------------------------------------------------------------------
SlashCmdList.KEEPITREAL("mode 24h")
check(KeepItRealDB.opts.mode == "rolling", "/reals mode 24h")
local wr = ns.CurrentWindow()
local e = ns.LootFor(log(), "scholo:1", wr)
check(e and ns.FreeAt(e, wr) == e.t + 86400, "rolling: a boss frees up a day after its loot")
check(ns.ResetText():find("24 hours"), "rolling reset text")
SlashCmdList.KEEPITREAL("mode daily")
check(KeepItRealDB.opts.mode == "daily", "/reals mode daily")

---------------------------------------------------------------------------
-- other tabs, alts, other commands
---------------------------------------------------------------------------
KeepItRealDB.chars["Altie - Doomhowl"] = { name = "Altie", realm = "Doomhowl", class = "WARRIOR", level = 58, reals = 12, max = 165, seen = wall - 3600,
  log = { { t = ns.CurrentWindow().from + 60, n = 3, k = "lbrs:9", b = "Overlord Wyrmthalak", i = "Lower Blackrock Spire", kind = "boss" } } }
ns.Show("alts")
text = rowsText()
check(text:find("Tester %- Doomhowl") and text:find("Altie %- Doomhowl") and text:find("Lower Blackrock Spire"), "Characters tab lists alts and their day")
ns.Show("dungeons")
text = rowsText()
check(text:find("Scholomance") and text:find("Kirtonos the Herald") and text:find("Blackmaw Hold") and text:find("learned"), "Dungeons tab: list, open here, learned")
local spec
for _, s in ipairs(ns.lastSpecs) do if s.text == "Blackmaw Hold" then spec = s end end
spec.onClick()
check(rowsText():find("Impaan the Imprisoner"), "clicking a dungeon opens it")
for _, s in ipairs(ns.lastSpecs) do if s.text == "Impaan the Imprisoner" then spec = s end end
local lines = spec.tip()
check(lines[1] == "Impaan the Imprisoner" and table.concat(lines, " "):find("Not looted since the reset"), "boss tooltip")
spec.onClick()
check(ns.LootFor(log(), "bmh:1", ns.CurrentWindow()), "clicking a boss row marks it")
SlashCmdList.KEEPITREAL("forget Altie")
check(KeepItRealDB.chars["Altie - Doomhowl"] == nil, "/reals forget")
SlashCmdList.KEEPITREAL("announce off")
check(KeepItRealDB.opts.announce == false, "/reals announce off")
SlashCmdList.KEEPITREAL("announce on")
SlashCmdList.KEEPITREAL("minimap")
check(KeepItRealDB.opts.minimap == false, "/reals minimap hides the button")
SlashCmdList.KEEPITREAL("minimap")
clearChat()
SlashCmdList.KEEPITREAL("help")
check(said("v1%.0%.0") and said("/reals mode"), "help lists the commands with the version")
ns.Toggle(); ns.Toggle()
local mini = _G.KeepItRealMinimapButton
mini.scripts.OnEnter(mini)
check(tipLines[1] == "Keep It Real" and table.concat(tipLines, " "):find("Yesterday"), "minimap tooltip")
mini.scripts.OnDragStart(mini); mini.scripts.OnUpdate(mini); mini.scripts.OnDragStop(mini)
check(math.abs(KeepItRealDB.opts.minimapAngle) < 1, "dragging the minimap button saves its angle")

---------------------------------------------------------------------------
-- the currency under another ID is found by name; the cap warning
---------------------------------------------------------------------------
realsID = 4000
KeepItRealDB.currencyID = nil
ns.RefreshCurrency()
check(ns.CurrencyID() == 4000, "Reals found by name when the ID differs")
enter("Stratholme", 329)
kill("Baron Rivendare", { { 10440, "Baron Rivendare" } })
clearChat()
reals = 161
fire("CURRENCY_DISPLAY_UPDATE", realsID, reals, 2, 1)
advance(2)
check(last().k == "stratu:6" and said("at the cap"), "Stratholme: Rivendare credited, cap warning")
-- a currency event with no change in it: worked out from the quantity
advance(200)
kill("Ramstein the Gorger", { { 10439, "Ramstein the Gorger" } })
reals = reals + 1
fire("CURRENCY_DISPLAY_UPDATE", realsID, reals, nil, nil)
advance(2)
check(last().k == "stratu:5" and last().n == 1, "gain worked out from the quantity when the event has no change")

-- an error inside a handler goes to chat and the saved log, once
local oldFind = ns.FindBoss
ns.FindBoss = function() error("boom") end
clearChat()
kill("Magistrate Barthilas", { { 10435, "Magistrate Barthilas" } })
pay(1)
ns.FindBoss = oldFind
check(said("error.*boom") and KeepItRealDB.errors[1]:find("boom"), "errors are shown and saved")

---------------------------------------------------------------------------
-- personal records
---------------------------------------------------------------------------
local D = ns.DAY
local T0 = 1000 * D
local r = ns.NewRecords({
  { t = T0 + 10, n = 2, kind = "boss", b = "A", i = "Scholomance" }, { t = T0 + 99, n = 1, kind = "boss", b = "B", i = "Stratholme" },
  { t = T0 + 50, n = 0, kind = "manual", b = "C", i = "Stratholme" },
  { t = T0 + D + 5, n = 3, kind = "boss", b = "D", i = "Stratholme" }, { t = T0 + D + 9, n = 2, kind = "quest", b = "Q" },
  { t = T0 + 3 * D + 1, n = 2, kind = "boss", b = "E", i = "Scholomance" } }, T0 + 3 * D, T0 + 4 * D)
check(r.reals == 10 and r.bosses == 4 and r.days == 3 and r.since == T0 + 10, "records from a log: Reals, bosses, days, since (marks and quests are not bosses)")
check(r.best.n == 5 and r.best.from == T0 + D, "records: best day is the biggest reset-to-reset day")
check(ns.Streak(r, T0 + 3 * D) == 1 and r.bestStreak == 2 and ns.Streak(r, T0 + 5 * D) == 0, "records: streak runs today or yesterday, best streak kept")
local top = ns.TopPlaces(r)
check(#top == 2 and top[1].name == "Scholomance" and top[2].name == "Stratholme" and top[2].reals == 4, "records: favourite dungeons by Reals, ties by name")
check(not ns.AddRecord(r, { kind = "boss", i = "X" }, 3, T0 + 3 * D, true) and ns.AddRecord(r, { kind = "boss", i = "X" }, 1, T0 + 3 * D, true)
  and not ns.AddRecord(r, { kind = "boss", i = "X" }, 1, T0 + 3 * D, true), "a new best day is reported once, when it is passed")

-- kept as Reals come in, they match the log they came from
local mine = ns.Records()
local again = ns.NewRecords(log(), ns.Today(), wall)
check(mine.reals > 20 and mine.reals == again.reals and mine.bosses == again.bosses and mine.days == again.days
  and mine.best.n == again.best.n and mine.places.Scholomance == again.places.Scholomance,
  ("records kept on the way match the log (%d Reals, %d bosses, %d days)"):format(mine.reals, mine.bosses, mine.days))
-- beat the best day: one line, once
mine.best = { n = mine.dayTotal, from = ns.Today() }
advance(200)
clearChat()
kill("Baroness Anastari", { { 10436, "Baroness Anastari" } })
pay(1)
check(said("New best day: %d+ Reals!"), "beating the best day says so")
advance(200)
clearChat()
kill("Archivist Galford", { { 10811, "Archivist Galford" } })
pay(1)
check(not said("New best day") and mine.best.n == mine.dayTotal, "only once a day, but the record keeps climbing")
-- the tab, an alt with no records yet, the chat line
KeepItRealDB.chars["Altie - Doomhowl"] = { name = "Altie", class = "WARRIOR", seen = wall,
  log = { { t = ns.Today() + 60, n = 99, k = "lbrs:9", b = "Overlord Wyrmthalak", i = "Lower Blackrock Spire", kind = "boss" } } }
ns.Show("stats")
text = rowsText()
check(text:find("Best day") and text:find("Streak") and text:find("Favourite dungeons") and text:find("Scholomance"), "Records tab")
check(text:find("All characters") and text:find("Best day: .*Altie") and KeepItRealDB.chars["Altie - Doomhowl"].rec.reals == 99,
  "Records tab: every character together, and who holds the best day")
KeepItRealDB.chars["Altie - Doomhowl"] = nil
clearChat()
SlashCmdList.KEEPITREAL("stats")
check(said("Since .*Reals from .*Best day %d+") and said("Favourite: "), "/reals stats")
local kept = mine.reals
-- prune on next login drops old days
local n0 = #log()
log()[1].t = wall - 40 * 86400
fire("PLAYER_LOGIN")
check(#log() == n0 - 1, "entries older than 35 days are pruned at login")
check(ns.Records().reals == kept, "records outlive pruning")

print(("\n%d passed, %d failed"):format(passes, failures))
os.exit(failures == 0 and 0 or 1)
