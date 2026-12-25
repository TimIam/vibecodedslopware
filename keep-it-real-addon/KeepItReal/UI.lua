-- Keep It Real window (Today / Dungeons / Alts) and minimap button.
local _, ns = ...

local W, H, ROW_H = 390, 470, 17
local GOLD, GREY, WHITE, GREEN = "|cffe6b422", "|cff8f8f8f", "|cffffffff", "|cff7fdc6a"
local ICON_DONE = "Interface\\Buttons\\UI-CheckBox-Check"
local ICON_MAYBE = "Interface\\Icons\\INV_Misc_QuestionMark"
local ICON_COIN = "Interface\\Icons\\INV_Misc_Coin_17"
local ICON_OPEN, ICON_SHUT = "Interface\\Buttons\\UI-MinusButton-Up", "Interface\\Buttons\\UI-PlusButton-Up"

local win, child, scroll, money, clock, tabButtons
local rows = {}
local tab = "today"
local expanded = {}       -- dungeon key -> true/false (nil: open if you are in it)
local lastFull = 0

local function coin() return ns.DB().icon or ICON_COIN end
local function military() return ns.Military() end

local function classColor(class)
  local c = class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[class]
  if c then return ("|cff%02x%02x%02x"):format(c.r * 255, c.g * 255, c.b * 255) end
  return WHITE
end

local function ago(t)
  if not t then return "never" end
  local s = time() - t
  if s < 120 then return "just now" end
  return ns.Duration(s) .. " ago"
end

---------------------------------------------------------------------------
-- rows: a pool of buttons, each { text, right, indent, icon, header, onClick, tip }
---------------------------------------------------------------------------
local function rowAt(i)
  local r = rows[i]
  if r then return r end
  r = CreateFrame("Button", nil, child)
  r:SetHeight(ROW_H)
  r.icon = r:CreateTexture(nil, "ARTWORK")
  r.icon:SetSize(14, 14)
  r.text = r:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  r.text:SetJustifyH("LEFT")
  r.right = r:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  r.right:SetJustifyH("RIGHT")
  r.right:SetPoint("RIGHT", -2, 0)
  r.text:SetPoint("RIGHT", r.right, "LEFT", -6, 0)
  r.hl = r:CreateTexture(nil, "HIGHLIGHT")
  r.hl:SetAllPoints()
  r.hl:SetColorTexture(1, 0.85, 0.3, 0.08)
  r:SetScript("OnClick", function(self) if self.spec and self.spec.onClick then ns.Try(self.spec.onClick) end end)
  r:SetScript("OnEnter", function(self)
    local tip = self.spec and self.spec.tip
    if not tip then return end
    GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
    for i, line in ipairs(type(tip) == "function" and tip() or tip) do
      if i == 1 then GameTooltip:SetText(line) else GameTooltip:AddLine(line, 1, 1, 1, true) end
    end
    GameTooltip:Show()
  end)
  r:SetScript("OnLeave", function() GameTooltip:Hide() end)
  rows[i] = r
  return r
end

local function render(specs)
  local width = scroll:GetWidth()
  if not width or width < 50 then width = W - 50 end
  child:SetWidth(width)
  for i, s in ipairs(specs) do
    local r = rowAt(i)
    r.spec = s
    r:ClearAllPoints()
    r:SetPoint("TOPLEFT", child, "TOPLEFT", 0, -(i - 1) * ROW_H)
    r:SetPoint("RIGHT", child, "RIGHT", 0, 0)
    local x = 2 + (s.indent or 0) * 14
    r.icon:ClearAllPoints()
    r.icon:SetPoint("LEFT", x, 0)
    if s.icon then
      r.icon:SetTexture(s.icon)
      r.icon:Show()
      x = x + 17
    else
      r.icon:Hide()
    end
    r.text:ClearAllPoints()
    r.text:SetPoint("LEFT", x, 0)
    r.text:SetPoint("RIGHT", r.right, "LEFT", -6, 0)
    r.text:SetFontObject(s.header and "GameFontNormal" or "GameFontHighlightSmall")
    r.text:SetText(s.text or "")
    r.right:SetText(s.right or "")
    r:EnableMouse(s.onClick ~= nil or s.tip ~= nil)
    r:Show()
  end
  for i = #specs + 1, #rows do rows[i]:Hide(); rows[i].spec = nil end
  child:SetHeight(math.max(1, #specs * ROW_H))
end

---------------------------------------------------------------------------
-- what goes in the rows
---------------------------------------------------------------------------
local function entryRight(e)
  if e.kind == "manual" then return GREY .. "marked" .. "|r" end
  return ("+%d  %s"):format(e.n or 0, GREY .. ns.Clock(e.t, military()) .. "|r")
end

-- a boss on the checklist: looted (with when) or still to get (with how many it drops)
local function bossRow(boss, log, w, indent)
  local e = ns.LootFor(log, boss.key, w)
  local spec = { indent = indent }
  if e then
    spec.icon = ICON_DONE
    spec.text = GREY .. boss.name .. "|r"
    spec.right = entryRight(e)
  else
    spec.icon = boss.count and coin() or ICON_MAYBE
    spec.text = boss.name
    spec.right = boss.count and (GOLD .. boss.count .. "|r") or (GREY .. "?|r")
  end
  spec.onClick = function() ns.ToggleMark(boss) end
  spec.tip = function()
    local now = ns.LootFor(log, boss.key, ns.CurrentWindow())
    local lines = { boss.name, (boss.dungeon and boss.dungeon.name) or boss.inst or "" }
    if boss.count then lines[#lines + 1] = ("Drops %s (Method's guide)."):format(ns.Plural(boss.count, "Real"))
    elseif boss.learned then lines[#lines + 1] = ("Paid you %s once; not on Method's list."):format(ns.Plural(boss.learned, "Real"))
    else lines[#lines + 1] = "Not confirmed to drop Reals yet." end
    if now then
      local free = ns.FreeAt(now, ns.CurrentWindow())
      lines[#lines + 1] = (now.kind == "manual" and "Marked as looted at %s." or "Looted at %s."):format(ns.Clock(now.t, military()))
      lines[#lines + 1] = ("Drops again at %s (in %s)."):format(ns.Clock(free, military()), ns.Duration(free - time()))
      if now.kind == "manual" then lines[#lines + 1] = GREY .. "Click to clear the mark.|r" end
    else
      lines[#lines + 1] = GREEN .. "Not looted since the reset.|r"
      lines[#lines + 1] = GREY .. "Click to mark it looted (for kills before you had the addon).|r"
    end
    return lines
  end
  return spec
end

local function learnedBosses(inst)
  local place = ns.DB().learned[ns.Norm(inst) or "?"]
  local out = {}
  if not place then return out end
  for _, b in pairs(place.bosses) do
    out[#out + 1] = { key = b.key, name = b.name, learned = b.n, inst = place.name }
  end
  table.sort(out, function(a, b) return a.name < b.name end)
  return out
end

local function addTrail(specs, log, from, to)
  local places = ns.Trail(log, from, to)
  for _, p in ipairs(places) do
    local span = ns.Clock(p.first, military())
    if p.last - p.first >= 120 then span = span .. "-" .. ns.Clock(p.last, military()) end
    specs[#specs + 1] = { indent = 1, text = WHITE .. p.place .. "|r", right = ("%s+%d|r  %s"):format(GOLD, p.total, GREY .. span .. "|r") }
    for _, e in ipairs(p.entries) do
      specs[#specs + 1] = { indent = 2, text = e.b or "?", right = entryRight(e) }
    end
  end
  return #places
end

local build = {}

function build.today(specs)
  local log, w = ns.MyLog(), ns.CurrentWindow()
  -- where you are
  local inst, map = ns.Where()
  local here = inst and ns.DungeonsAt(inst, map) or {}
  local learned = inst and learnedBosses(inst) or {}
  if #here > 0 or #learned > 0 then
    specs[#specs + 1] = { header = true, text = "Here: " .. inst }
    for _, d in ipairs(here) do
      local done, all, reals, unsure = ns.Progress(d, log, w)
      if #here > 1 then
        specs[#specs + 1] = { indent = 0, text = WHITE .. d.name .. "|r",
          right = ("%d/%d  %s%d%s left|r"):format(done, all, GOLD, reals, unsure > 0 and "+?" or "") }
      end
      for _, b in ipairs(d.list) do specs[#specs + 1] = bossRow(b, log, w, #here > 1 and 1 or 0) end
    end
    for _, b in ipairs(learned) do specs[#specs + 1] = bossRow(b, log, w, 0) end
    specs[#specs + 1] = { text = "" }
  end
  -- today
  local _, total, bosses = ns.Trail(log, w.from, w.to)
  specs[#specs + 1] = { header = true, text = w.rolling and "Last 24 hours" or "Today",
    right = ("%s from %s"):format(ns.Plural(total, "Real"), ns.Plural(bosses, "boss", "bosses")) }
  if addTrail(specs, log, w.from, w.to) == 0 then specs[#specs + 1] = { indent = 1, text = GREY .. "Nothing yet.|r" } end
  specs[#specs + 1] = { text = "" }
  -- yesterday: the point of the whole addon
  local _, ytotal = ns.Trail(log, w.from - ns.DAY, w.from)
  specs[#specs + 1] = { header = true, text = w.rolling and "The 24 hours before" or "Yesterday", right = ns.Plural(ytotal, "Real") }
  if addTrail(specs, log, w.from - ns.DAY, w.from) == 0 then specs[#specs + 1] = { indent = 1, text = GREY .. "Nothing.|r" } end
  -- earlier days, one line each
  local days = ns.Days(log, w, 2, 7)
  if #days > 0 then
    specs[#specs + 1] = { text = "" }
    specs[#specs + 1] = { header = true, text = "Earlier" }
    for _, d in ipairs(days) do
      local places = #d.places > 0 and table.concat(d.places, ", ") or "quests"
      specs[#specs + 1] = { indent = 1, text = WHITE .. ns.DayName(d.from) .. "|r  " .. GREY .. places .. "|r",
        right = GOLD .. "+" .. d.total .. "|r", tip = { ns.DayName(d.from), places, ns.Plural(d.total, "Real") } }
    end
  end
end

function build.dungeons(specs)
  local log, w = ns.MyLog(), ns.CurrentWindow()
  local inst, map = ns.Where()
  local hereKeys = {}
  for _, d in ipairs(inst and ns.DungeonsAt(inst, map) or {}) do hereKeys[d.key] = true end
  for _, d in ipairs(ns.DUNGEONS) do
    local done, all, reals, unsure = ns.Progress(d, log, w)
    local open = expanded[d.key]
    if open == nil then open = hereKeys[d.key] or false end
    specs[#specs + 1] = { header = true, icon = open and ICON_OPEN or ICON_SHUT, text = d.name,
      right = (done == all and GREEN or WHITE) .. done .. "/" .. all .. "|r  " .. GOLD .. reals .. (unsure > 0 and "+?" or "") .. " left|r",
      onClick = function() expanded[d.key] = not open; ns.Redraw() end }
    if open then for _, b in ipairs(d.list) do specs[#specs + 1] = bossRow(b, log, w, 1) end end
  end
  -- bosses that paid you but are not on the list, by where they were
  local places = {}
  for _, p in pairs(ns.DB().learned) do places[#places + 1] = p end
  table.sort(places, function(a, b) return (a.name or "") < (b.name or "") end)
  for _, p in ipairs(places) do
    local key = "L:" .. (p.name or "")
    local open = expanded[key] ~= false
    specs[#specs + 1] = { header = true, icon = open and ICON_OPEN or ICON_SHUT, text = (p.name or "?") .. GREY .. " (learned)|r",
      onClick = function() expanded[key] = not open; ns.Redraw() end }
    if open then for _, b in ipairs(learnedBosses(p.name)) do specs[#specs + 1] = bossRow(b, log, w, 1) end end
  end
  specs[#specs + 1] = { text = "" }
  specs[#specs + 1] = { text = GREY .. "Counts are from Method's guide (a work in progress); ? is unconfirmed.|r" }
  specs[#specs + 1] = { text = GREY .. "Click a boss to mark it looted by hand.|r" }
end

function build.alts(specs)
  local db, w, me = ns.DB(), ns.CurrentWindow(), ns.Me()
  local keys = {}
  for key in pairs(db.chars) do keys[#keys + 1] = key end
  table.sort(keys, function(a, b)
    if a == me then return true elseif b == me then return false end
    return (db.chars[a].seen or 0) > (db.chars[b].seen or 0)
  end)
  for _, key in ipairs(keys) do
    local c = db.chars[key]
    local have = c.reals and (c.max and (c.reals .. "/" .. c.max) or tostring(c.reals)) or "?"
    specs[#specs + 1] = { header = true, text = classColor(c.class) .. key .. "|r", right = GOLD .. have .. "|r",
      tip = { key, ("Level %s"):format(c.level or "?"), key == me and "Playing now" or ("Last seen " .. ago(c.seen)),
        key ~= me and (GREY .. "/reals forget " .. (c.name or key) .. " to drop it.|r") or nil } }
    for _, part in ipairs({ { "Today", w.from, w.to }, { "Yesterday", w.from - ns.DAY, w.from } }) do
      local places, total, bosses = ns.Trail(c.log or {}, part[2], part[3])
      local names = {}
      for _, p in ipairs(places) do names[#names + 1] = p.place end
      specs[#specs + 1] = { indent = 1, text = part[1] .. ": " .. (#places > 0 and (GREY .. table.concat(names, ", ") .. "|r") or (GREY .. "nothing|r")),
        right = #places > 0 and (("%s+%d|r  %s"):format(GOLD, total, GREY .. ns.Plural(bosses, "boss", "bosses") .. "|r")) or "" }
    end
  end
end

function build.stats(specs)
  local db, me, today = ns.DB(), ns.Me(), ns.Today()
  local rec = ns.Records()
  local function row(text, right, tip) specs[#specs + 1] = { indent = 1, text = text, right = right, tip = tip } end
  specs[#specs + 1] = { header = true, text = "Records", right = GREY .. "since " .. ns.DayName(rec.since) .. "|r" }
  if rec.reals == 0 then
    row(GREY .. "No Reals yet. Your records start with the first one.|r", "")
    return
  end
  row("Reals picked up", GOLD .. rec.reals .. "|r")
  row("Bosses that paid", WHITE .. rec.bosses .. "|r")
  row("Days out", WHITE .. rec.days .. "|r", { "Days out", "Reset-to-reset days you picked up any Reals." })
  row("Average day", ("%s%.1f|r"):format(GOLD, rec.reals / math.max(1, rec.days)))
  row("Best day", ("%s%d|r  %s"):format(GOLD, rec.best.n, GREY .. ns.DayName(rec.best.from) .. "|r"))
  local streak = ns.Streak(rec, today)
  row("Streak", WHITE .. ns.Plural(streak, "day") .. "|r", { "Streak",
    "Days in a row with Reals. It keeps going if you pick some up before the next reset.",
    ("Best: %s."):format(ns.Plural(rec.bestStreak, "day")) })
  row("Best streak", WHITE .. ns.Plural(rec.bestStreak, "day") .. "|r")
  local top = ns.TopPlaces(rec, 5)
  if #top > 0 then
    specs[#specs + 1] = { text = "" }
    specs[#specs + 1] = { header = true, text = "Favourite dungeons" }
    for i, p in ipairs(top) do row(("%d. %s"):format(i, p.name), GOLD .. "+" .. p.reals .. "|r") end
  end
  -- every character together, and who holds the best day
  local n, total, holder, best = 0, 0, nil, nil
  for key, c in pairs(db.chars) do
    local r = ns.Records(key)
    n, total = n + 1, total + r.reals
    if r.best.n > 0 and (not best or r.best.n > best.n) then holder, best = key, r.best end
  end
  if n > 1 then
    specs[#specs + 1] = { text = "" }
    specs[#specs + 1] = { header = true, text = "All characters", right = GOLD .. total .. "|r" }
    if holder then
      row("Best day: " .. classColor(db.chars[holder].class) .. (db.chars[holder].name or holder) .. "|r",
        ("%s%d|r  %s"):format(GOLD, best.n, GREY .. ns.DayName(best.from) .. "|r"))
    end
  end
  specs[#specs + 1] = { text = "" }
  specs[#specs + 1] = { text = GREY .. "Counted from your first Real with the addon, by the daily reset.|r" }
  if me then specs[#specs + 1] = { text = GREY .. "/reals stats puts them in chat.|r" } end
end

---------------------------------------------------------------------------
-- the "announce my pickups" checkbox: one in the window, one in the game's settings, always in step
---------------------------------------------------------------------------
local pickupBoxes = {}

local function refreshPickups()
  for _, box in ipairs(pickupBoxes) do box:SetChecked(ns.DB().opts.pickups) end
end

local function pickupBox(name, parent, size, font)
  local box = CreateFrame("CheckButton", name, parent, "UICheckButtonTemplate")
  box:SetSize(size, size)
  box:SetScript("OnClick", function(self)
    ns.DB().opts.pickups = self:GetChecked() and true or false
    refreshPickups()
  end)
  local label = box:CreateFontString(nil, "ARTWORK", font)
  label:SetPoint("LEFT", box, "RIGHT", 4, 0)
  label:SetText("Announce the Reals I pick up in chat")
  pickupBoxes[#pickupBoxes + 1] = box
  refreshPickups()
  return box
end

---------------------------------------------------------------------------
-- the window
---------------------------------------------------------------------------
local function header()
  local c = ns.Char()
  local have = c and c.reals or "?"
  money:SetText(("|T%s:16|t %s%s|r%s Tarnished Undermine Reals"):format(coin(), WHITE, have, c and c.max and (" / " .. c.max) or ""))
  clock:SetText(ns.ResetText())
end

function ns.Redraw()
  if not win or not win:IsShown() then return end
  header()
  for name, b in pairs(tabButtons) do
    if name == tab then b:LockHighlight() else b:UnlockHighlight() end
  end
  local specs = {}
  build[tab](specs)
  render(specs)
  ns.lastSpecs = specs -- for tools/test.lua
  lastFull = GetTime()
end

function ns.TickUI()
  if not win or not win:IsShown() then return end
  header()
  if GetTime() - lastFull >= 10 then ns.Redraw() end -- times like "drops again in" and "just now" age
end

function ns.Toggle()
  if not win then ns.BuildUI() end
  if win:IsShown() then win:Hide() else win:Show() end
end

function ns.Show(which)
  if which then tab = which end
  if not win then ns.BuildUI() end
  win:Show()
  ns.Redraw()
end

local function buildWindow()
  win = CreateFrame("Frame", "KeepItRealFrame", UIParent, "BackdropTemplate")
  win:SetSize(W, H)
  win:SetPoint("CENTER")
  if win.SetBackdrop then
    win:SetBackdrop({ bgFile = "Interface\\Tooltips\\UI-Tooltip-Background",
      edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border", edgeSize = 16,
      insets = { left = 4, right = 4, top = 4, bottom = 4 } })
    win:SetBackdropColor(0.05, 0.05, 0.06, 0.95)
    win:SetBackdropBorderColor(0.9, 0.7, 0.14, 1)
  end
  win:SetFrameStrata("HIGH")
  win:SetMovable(true)
  win:EnableMouse(true)
  win:RegisterForDrag("LeftButton")
  win:SetClampedToScreen(true)
  win:SetScript("OnDragStart", win.StartMoving)
  win:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local point, _, rel, x, y = self:GetPoint()
    ns.DB().opts.pos = { point, rel, x, y }
  end)
  local pos = ns.DB().opts.pos
  if type(pos) == "table" and pos[1] then
    win:ClearAllPoints()
    win:SetPoint(pos[1], UIParent, pos[2] or pos[1], pos[3] or 0, pos[4] or 0)
  end
  win:Hide()
  tinsert(UISpecialFrames, "KeepItRealFrame")

  local bar = win:CreateTexture(nil, "ARTWORK")
  bar:SetPoint("TOPLEFT", 4, -4)
  bar:SetPoint("TOPRIGHT", -4, -4)
  bar:SetHeight(22)
  bar:SetColorTexture(0.55, 0.4, 0.06, 0.9)
  local title = win:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  title:SetPoint("TOP", 0, -9)
  title:SetText("Keep It Real")
  local close = CreateFrame("Button", nil, win, "UIPanelButtonTemplate")
  close:SetSize(22, 18)
  close:SetText("X")
  close:SetPoint("TOPRIGHT", -6, -6)
  close:SetScript("OnClick", function() win:Hide() end)

  money = win:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  money:SetPoint("TOPLEFT", 14, -36)
  clock = win:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  clock:SetPoint("TOPLEFT", 14, -56)

  tabButtons = {}
  local x = 12
  for _, t in ipairs({ { "today", "Today", 72 }, { "dungeons", "Dungeons", 84 }, { "alts", "Characters", 94 },
    { "stats", "Records", 80 } }) do
    local b = CreateFrame("Button", nil, win, "UIPanelButtonTemplate")
    b:SetSize(t[3], 22)
    b:SetText(t[2])
    b:SetPoint("TOPLEFT", x, -74)
    x = x + t[3] + 4
    b:SetScript("OnClick", function() tab = t[1]; ns.Redraw() end)
    tabButtons[t[1]] = b
  end

  scroll = CreateFrame("ScrollFrame", "KeepItRealScroll", win, "UIPanelScrollFrameTemplate")
  scroll:SetPoint("TOPLEFT", 12, -102)
  scroll:SetPoint("BOTTOMRIGHT", -32, 36) -- the checkbox sits below it
  child = CreateFrame("Frame", nil, scroll)
  child:SetSize(W - 50, 10)
  scroll:SetScrollChild(child)
  local box = pickupBox("KeepItRealWindowPickups", win, 22, "GameFontHighlightSmall")
  box:SetPoint("BOTTOMLEFT", 10, 9)
  box:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_TOP")
    GameTooltip:SetText("Announce pickups")
    GameTooltip:AddLine("Untick it and neither you nor your party or raid gets a line when you pick up Reals. They are still counted.", 1, 1, 1, true)
    GameTooltip:Show()
  end)
  box:SetScript("OnLeave", function() GameTooltip:Hide() end)
  win:SetScript("OnShow", function() ns.Try(ns.Redraw) end)
end

---------------------------------------------------------------------------
-- minimap button: click opens the window, drag moves it round the rim
---------------------------------------------------------------------------
local mini

local function placeMini()
  local a = math.rad(ns.DB().opts.minimapAngle or 215)
  mini:ClearAllPoints()
  mini:SetPoint("CENTER", Minimap, "CENTER", math.cos(a) * 80, math.sin(a) * 80)
end

local function buildMinimap()
  if not Minimap then return end
  mini = CreateFrame("Button", "KeepItRealMinimapButton", Minimap)
  mini:SetSize(31, 31)
  mini:SetFrameStrata("MEDIUM")
  mini:SetFrameLevel(8)
  mini:RegisterForClicks("LeftButtonUp", "RightButtonUp")
  mini:RegisterForDrag("LeftButton")
  mini:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
  local icon = mini:CreateTexture(nil, "BACKGROUND")
  icon:SetSize(20, 20)
  icon:SetPoint("TOPLEFT", 7, -5)
  icon:SetTexture(coin())
  mini.icon = icon
  local border = mini:CreateTexture(nil, "OVERLAY")
  border:SetSize(53, 53)
  border:SetPoint("TOPLEFT")
  border:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")
  mini:SetScript("OnClick", function(_, button)
    if button == "RightButton" then ns.SayDay("yesterday") else ns.Toggle() end
  end)
  mini:SetScript("OnDragStart", function(self)
    self:SetScript("OnUpdate", function()
      local mx, my = Minimap:GetCenter()
      local cx, cy = GetCursorPosition()
      local s = Minimap:GetEffectiveScale()
      ns.DB().opts.minimapAngle = math.deg(math.atan2(cy / s - my, cx / s - mx))
      placeMini()
    end)
  end)
  mini:SetScript("OnDragStop", function(self) self:SetScript("OnUpdate", nil) end)
  mini:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    GameTooltip:SetText("Keep It Real")
    local c, log, w = ns.Char(), ns.MyLog(), ns.CurrentWindow()
    local _, total, bosses = ns.Trail(log, w.from, w.to)
    local yplaces, ytotal = ns.Trail(log, w.from - ns.DAY, w.from)
    GameTooltip:AddLine(("%s Reals"):format(c.reals and (c.max and (c.reals .. " / " .. c.max) or c.reals) or "?"), 1, 1, 1)
    GameTooltip:AddLine(("Today: %d from %s"):format(total, ns.Plural(bosses, "boss", "bosses")), 1, 1, 1)
    local names = {}
    for _, p in ipairs(yplaces) do names[#names + 1] = p.place end
    GameTooltip:AddLine(("Yesterday: %s"):format(#names > 0 and (table.concat(names, ", ") .. " (+" .. ytotal .. ")") or "nothing"), 1, 1, 1, true)
    GameTooltip:AddLine(ns.ResetText(), 1, 0.82, 0)
    GameTooltip:AddLine("Click: window. Right-click: yesterday in chat. Drag: move.", 0.6, 0.6, 0.6, true)
    GameTooltip:Show()
  end)
  mini:SetScript("OnLeave", function() GameTooltip:Hide() end)
  placeMini()
end

function ns.ShowMinimap()
  if not mini then return end
  if mini.icon then mini.icon:SetTexture(coin()) end
  if ns.DB().opts.minimap then mini:Show() else mini:Hide() end
end

---------------------------------------------------------------------------
-- the page in the game's own settings: Options > AddOns > Keep It Real
---------------------------------------------------------------------------
local category

local function buildSettings()
  if not (Settings and Settings.RegisterCanvasLayoutCategory) then return end
  local panel = CreateFrame("Frame", "KeepItRealSettings")
  panel.name = "Keep It Real"
  local title = panel:CreateFontString(nil, "ARTWORK", "GameFontNormalLarge")
  title:SetPoint("TOPLEFT", 16, -16)
  title:SetText("Keep It Real")
  pickupBox("KeepItRealPickupsCheck", panel, 26, "GameFontHighlight"):SetPoint("TOPLEFT", 14, -46)
  local note = panel:CreateFontString(nil, "ARTWORK", "GameFontDisableSmall")
  note:SetPoint("TOPLEFT", 46, -76)
  note:SetJustifyH("LEFT")
  note:SetText("Untick it and neither you nor your party or raid gets a line when you pick up Reals.\nThey are still counted.")
  panel:SetScript("OnShow", refreshPickups)
  category = Settings.RegisterCanvasLayoutCategory(panel, panel.name)
  Settings.RegisterAddOnCategory(category)
end

function ns.OpenSettings()
  if not category then return ns.Say("The settings page is not available in this client.") end
  Settings.OpenToCategory(category:GetID())
end

function ns.BuildUI()
  if win then return end
  buildWindow()
  ns.Try(buildSettings)
  ns.Try(buildMinimap)
  ns.ShowMinimap()
end
