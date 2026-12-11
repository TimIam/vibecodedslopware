-- Everything drawn on screen: the wedges, the metal, and how they are placed at a given size.
--
-- A pie is a circle of wedges with its own hover areas. A party is one pie of five. A raid is either
-- one five-wedge pie per raid group, or one raid pie with a wedge for everyone. All pies sit in one
-- frame, so dragging any of them moves the lot.
--
-- Nothing here may read back an alpha, texture coordinate or colour once it has been set, because
-- those can hold secret values during play.
local _, ns = ...

local TEX = ns.TEX
local GROUP_WEDGES = 5 -- the party and group pies; their sector masks are baked for exactly this
local RAID_WEDGES_MIN, RAID_WEDGES_MAX = 5, 40 -- the raid pie's wedges are cut from rotated half disks
local RESOURCE_SHARE = 2 / 5 -- the resource band's share of the radius; sheet_health is baked to match
local POWER_BAND = 0.16 -- its share when it runs round the outside edge instead; sheet_power is baked to match
local PET_SHARE = 0.33 -- the pet's share of a wedge's arc; the sector masks are baked to match
local SHIELD_HOLE = 0.38 -- mask_hole_shield's hole radius as a share of its half width
local HEAL_MASK_FILL = 256 / 254 -- mask_disk's disk stops 2 texels short of the texture edge
local RAD = math.pi / 180
local GRID, CELL_PAD_HEALTH, CELL_HALF_HEALTH = 8, 2, 64
local CELL_PAD_RES, CELL_HALF_RES = 2, 32
local RING_PX, LOW_RING_PX = 4, 8 -- at LINE_FULL_SIZE and up; smaller pies get thinner lines
local LINE_FULL_SIZE = 200
local HOLE_FRACTION = 0.5 -- mask_hole's hole radius as a share of its half width
local METAL_FILL = 256 / 254 -- metal_disk's disk stops 2 texels short of the texture edge
local DISK_FILL = 128 / 126
local ROLE_GLOW_SCALE = 2.3 -- the halo's width as a multiple of the symbol's
local ROLE_TIMER_SIZE, ROLE_TIMER_MIN = 0.085, 9 -- share of the pie's diameter, and a floor that stays readable
local ROLE_DISTANCE, ROLE_SIZE = 0.62, 0.15 -- shares of the radius and the diameter; a 72 degree wedge balances at 0.62
local MENDING_DISTANCE, MENDING_SIZE = 0.9, 0.17 -- the Prayer of Mending icon sits on the rim, past the role symbol, and a little over it
local MENDING_FIT = 0.92 -- in a narrow wedge it shrinks to this share of the wedge's width out there
local MENDING_COUNT = 0.75 -- the charges, in the icon's middle, as a share of the icon's height
local PIE_GAP = 0.1 -- space between group pies, as a share of a pie's size
local DEBUFF_CROP = 0.07 -- trims the game's border off a debuff icon, as its own buttons do
local XMAS_SCALE = 512 / 400 -- the Christmas trim's width as a multiple of the pie's: its art has the rim 200 texels out in a 512 texel square
local XMAS_REACH = 0.2 -- how far the trim sticks out past the rim, as a share of the radius
local TWINKLE_SECONDS = 1.8 -- the lights' two glows trade places and back in this long
local NARROW_SPOKE_FROM = 0.12 -- a raid pie's spokes start this share of the radius out, so the center isn't solid metal

ns.slots = {} -- the wedges of the pies on screen, in order; Party.lua refreshes these
ns.pies = {} -- every pie built so far
ns.shownPies = {} -- the pies on screen, in layout order

-- The frame the player drags and whose position is saved. It holds the pies.
-- Protected from the start, because the hover areas' secure code needs a handle to it to move it in
-- combat. Out of combat it drags like any frame.
local anchor = CreateFrame("Frame", "PartyHealthPieFrame", UIParent, "SecureFrameTemplate")
anchor:SetClampedToScreen(true)
anchor:SetMovable(true)
anchor:EnableMouse(false) -- the hover areas take the mouse, so empty space stays click-through
ns.root = anchor

-- center: the frame a shape is centered on. That is the pie's own for the pie's rim, and the wedge's
-- for everything a wedge draws, so a wedge can be pushed out from the middle with all its parts.
local function NewMask(center, parent, file)
	local mask = parent:CreateMaskTexture()
	mask:SetTexture(TEX .. file, "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	mask:SetPoint("CENTER", center, "CENTER")
	return mask
end

-- masks: a list of mask textures, each of which cuts the texture further.
local function NewTexture(center, parent, layer, sub, file, masks)
	local tex = parent:CreateTexture(nil, layer, nil, sub)
	tex:SetTexture(TEX .. file)
	tex:SetPoint("CENTER", center, "CENTER")
	for _, mask in ipairs(masks or {}) do tex:AddMaskTexture(mask) end
	return tex
end

local function Join(...)
	local out = {}
	for i = 1, select("#", ...) do
		for _, mask in ipairs((select(i, ...))) do out[#out + 1] = mask end
	end
	return out
end

local function NewLine(parent, layer, sub)
	local line = parent:CreateLine(nil, layer, nil, sub)
	line:SetColorTexture(1, 1, 1, 1)
	return line
end

-- theta: degrees clockwise from 12 o'clock. side: sideways shift in UI units, for parallel lines.
local function PlaceLine(center, line, thickness, r0, r1, theta, side)
	local s, c = math.sin(theta * RAD), math.cos(theta * RAD)
	local nx, ny = c * side, -s * side
	line:SetThickness(thickness)
	line:SetStartPoint("CENTER", center, s * r0 + nx, c * r0 + ny)
	line:SetEndPoint("CENTER", center, s * r1 + nx, c * r1 + ny)
end

-- A spoke is two lines side by side, one lit and one shaded, which is what reads as metal.
local function NewSpoke(parent)
	return { lit = NewLine(parent, "ARTWORK", 1), shade = NewLine(parent, "ARTWORK", 1) }
end

-- shift moves the whole spoke sideways, clockwise when positive, to keep it inside one wedge.
local function PlaceSpoke(center, spoke, width, r0, r1, theta, shift)
	local half = width / 2
	shift = shift or 0
	PlaceLine(center, spoke.lit, half, r0, r1, theta, shift - half / 2)
	PlaceLine(center, spoke.shade, half, r0, r1, theta, shift + half / 2)
end

local function TintSpoke(spoke, metal)
	spoke.lit:SetVertexColor(metal.hi[1], metal.hi[2], metal.hi[3])
	spoke.shade:SetVertexColor(metal.lo[1], metal.lo[2], metal.lo[3])
end

-- ---- Sectors: a wedge's shape ------------------------------------------------------------------

-- Party and group pies use masks baked for their five positions. A raid pie can have any number of
-- wedges, so each sector there is two half-disk masks turned to its edges: one keeps the half that
-- starts at the sector's first edge, the other the half that ends at its last, and only the sector is
-- in both. That needs the sector to be at most half the circle, which RAID_WEDGES_MIN guarantees.
local function NewSector(center, parent, baked)
	if baked then return { NewMask(center, parent, baked) } end
	return { NewMask(center, parent, "mask_half"), NewMask(center, parent, "mask_half") }
end

-- from and to in degrees clockwise from 12 o'clock. SetRotation turns counterclockwise, hence the sign.
local function PlaceSector(sector, size, from, to)
	for _, mask in ipairs(sector) do mask:SetSize(size, size) end
	if sector[2] then
		sector[1]:SetRotation(-from * RAD)
		sector[2]:SetRotation(-(to - 180) * RAD)
	end
end

-- ---- Hidden status bars ------------------------------------------------------------------------

-- A shield amount is secret and has no percent API, so Lua cannot size anything from it. A StatusBar
-- can: its fill edge lands where the secret value says. Four invisible bars, one per side, pin the
-- edges of a round hole mask, so the hole closes in from the rim's side as the shield grows.
local function NewHiddenBar(parent, orientation, reverse)
	local bar = CreateFrame("StatusBar", nil, parent)
	bar:SetStatusBarTexture(TEX .. "disk")
	bar:SetStatusBarColor(1, 1, 1, 0) -- vertex alpha, so the engine still lays the fill out
	bar:SetOrientation(orientation)
	bar:SetReverseFill(reverse)
	bar:SetMinMaxValues(0, 1)
	bar:SetValue(0)
	return bar
end

local function NewShieldHole(parent, bars)
	local mask = parent:CreateMaskTexture()
	mask:SetTexture(TEX .. "mask_hole_shield", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	mask:SetPoint("RIGHT", bars.right:GetStatusBarTexture(), "LEFT")
	mask:SetPoint("LEFT", bars.left:GetStatusBarTexture(), "RIGHT")
	mask:SetPoint("TOP", bars.top:GetStatusBarTexture(), "BOTTOM")
	mask:SetPoint("BOTTOM", bars.bottom:GetStatusBarTexture(), "TOP")
	return mask
end

-- An incoming heal starts where health ends, and one secret cannot be added to another. So each side
-- has a health bar with a heal bar anchored to the end of its fill, and the engine does the adding.
local function NewHealChain(parent, orientation, reverse, startPoint, endPoint)
	local health = NewHiddenBar(parent, orientation, reverse)
	local heal = NewHiddenBar(parent, orientation, reverse)
	heal:SetPoint(startPoint, health:GetStatusBarTexture(), endPoint)
	-- reverse, startPoint and endPoint are how the chain runs when health drains from the outside in.
	return { health = health, heal = heal, tip = heal:GetStatusBarTexture(),
		reverse = reverse, startPoint = startPoint, endPoint = endPoint }
end

local function NewHealMask(parent, chains)
	local mask = parent:CreateMaskTexture()
	mask:SetTexture(TEX .. "mask_disk", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	mask:SetPoint("RIGHT", chains.right.tip, "RIGHT")
	mask:SetPoint("LEFT", chains.left.tip, "LEFT")
	mask:SetPoint("TOP", chains.top.tip, "TOP")
	mask:SetPoint("BOTTOM", chains.bottom.tip, "BOTTOM")
	return mask
end

-- ---- One wedge ---------------------------------------------------------------------------------

local function NewSlot(pie, i)
	local colorLayer, borderLayer = pie.colorLayer, pie.borderLayer
	-- The wedge's own middle. It sits on the pie's until "Space between wedges" pushes it outward.
	local center = CreateFrame("Frame", nil, pie.root)
	center:SetSize(1, 1)
	center:SetPoint("CENTER", pie.root, "CENTER")
	local baked = pie.kind ~= "raid"
	local full = NewSector(center, colorLayer, baked and ("mask_full_" .. i))
	local class = NewSector(center, colorLayer, baked and ("mask_class_" .. i))
	local pet = NewSector(center, colorLayer, baked and ("mask_pet_" .. i))
	local low = NewSector(center, borderLayer, baked and ("mask_full_" .. i))
	local petOutline = NewSector(center, borderLayer, baked and ("mask_pet_" .. i))
	-- The wedge's own copies of the pie's rim holes, so its outlines follow it when it moves out.
	local holeOuter = NewMask(center, borderLayer, "mask_hole")
	local holeLow = NewMask(center, borderLayer, "mask_hole")

	local shieldBars = {
		right = NewHiddenBar(colorLayer, "HORIZONTAL", true),
		left = NewHiddenBar(colorLayer, "HORIZONTAL", false),
		top = NewHiddenBar(colorLayer, "VERTICAL", true),
		bottom = NewHiddenBar(colorLayer, "VERTICAL", false),
	}
	local shieldHole = NewShieldHole(colorLayer, shieldBars)

	local healChains = {
		right = NewHealChain(colorLayer, "HORIZONTAL", false, "LEFT", "RIGHT"),
		left = NewHealChain(colorLayer, "HORIZONTAL", true, "RIGHT", "LEFT"),
		top = NewHealChain(colorLayer, "VERTICAL", false, "BOTTOM", "TOP"),
		bottom = NewHealChain(colorLayer, "VERTICAL", true, "TOP", "BOTTOM"),
	}
	local healMask = NewHealMask(colorLayer, healChains)

	local slot = {
		index = i,
		pie = pie,
		center = center,
		holeOuter = holeOuter,
		holeLow = holeLow,
		healMask = healMask,
		dx = 0, dy = 0, -- how far the wedge is pushed out from the pie's middle
		sectors = { full = full, class = class, pet = pet, low = low, petOutline = petOutline },
		healChains = healChains,
		-- Under the health fill, which covers everything but the part beyond current health.
		healWhole = NewTexture(center, colorLayer, "ARTWORK", -1, "ring_health", Join(full, { healMask })),
		healClass = NewTexture(center, colorLayer, "ARTWORK", -1, "ring_health", Join(class, { healMask })),
		shieldBars = shieldBars,
		shieldHole = shieldHole,
		shieldWhole = NewTexture(center, colorLayer, "ARTWORK", 1, "disk_stripes", Join(full, { shieldHole })),
		shieldClass = NewTexture(center, colorLayer, "ARTWORK", 1, "disk_stripes", Join(class, { shieldHole })),
		backing = NewTexture(center, colorLayer, "BACKGROUND", 0, "disk", full),
		-- Over every band but under the role icon: grays the whole wedge while the member is out of range.
		range = NewTexture(center, colorLayer, "ARTWORK", 3, "disk", full),
		healthWhole = NewTexture(center, colorLayer, "ARTWORK", 0, "sheet_health", full),
		healthClass = NewTexture(center, colorLayer, "ARTWORK", 0, "sheet_health", class),
		-- The pet always runs from the center to the rim and takes that arc from the resource band.
		pet = NewTexture(center, colorLayer, "ARTWORK", 0, "sheet_health_full", pet),
		resourceWhole = NewTexture(center, colorLayer, "ARTWORK", 0, "sheet_resource", full),
		resourceClass = NewTexture(center, colorLayer, "ARTWORK", 0, "sheet_resource", class),
		lowArc = NewTexture(center, borderLayer, "OVERLAY", 0, "disk", Join(low, { holeLow })),
		lowLeft = NewLine(borderLayer, "OVERLAY", 1),
		lowRight = NewLine(borderLayer, "OVERLAY", 1),
		-- Border-width and above the low-health outline, so a selected low member shows both colors.
		targetParts = {
			NewTexture(center, borderLayer, "OVERLAY", 2, "disk", Join(low, { holeOuter })),
			NewLine(borderLayer, "OVERLAY", 3),
			NewLine(borderLayer, "OVERLAY", 3),
		},
		petTargetParts = {
			NewTexture(center, borderLayer, "OVERLAY", 2, "disk", Join(petOutline, { holeOuter })),
			NewLine(borderLayer, "OVERLAY", 3),
			NewLine(borderLayer, "OVERLAY", 3),
		},
		-- Above every band of the wedge, and it fades with them under Player color opacity.
		role = colorLayer:CreateTexture(nil, "OVERLAY"),
		roleTint = colorLayer:CreateTexture(nil, "OVERLAY", nil, 1),
		roleGlow = NewTexture(center, colorLayer, "OVERLAY", -1, "role_glow"),
		roleTimer = colorLayer:CreateFontString(nil, "OVERLAY"),
		roleMinutes = colorLayer:CreateFontString(nil, "OVERLAY"), -- takes over from the seconds on long debuffs
		-- The picture of the debuff the symbol is colored for, laid over the symbol.
		debuff = colorLayer:CreateTexture(nil, "OVERLAY", nil, 1),
		-- Your Prayer of Mending, with its charges left, on whoever has it now.
		mending = colorLayer:CreateTexture(nil, "OVERLAY", nil, 3),
		mendingCount = colorLayer:CreateFontString(nil, "OVERLAY"),
		-- The wedge's own rim and sides, drawn in place of the pie's while the wedges are apart.
		rim = NewTexture(center, borderLayer, "ARTWORK", 0, "metal_disk", Join(low, { holeOuter })),
		sides = { NewSpoke(borderLayer), NewSpoke(borderLayer) },
	}
	slot.debuff:SetTexCoord(DEBUFF_CROP, 1 - DEBUFF_CROP, DEBUFF_CROP, 1 - DEBUFF_CROP)
	slot.debuff:SetAlpha(0)
	slot.mending:SetDesaturated(true) -- gray, so the tint in SetMending gives it one color of its own
	slot.mending:SetAlpha(0)
	slot.mendingCount:SetPoint("CENTER", slot.mending, "CENTER", 0, 0)
	slot.mendingCount:SetDrawLayer("OVERLAY", 4)
	slot.mendingCount:SetFont(STANDARD_TEXT_FONT, ROLE_TIMER_MIN, "OUTLINE")
	slot.mendingCount:SetTextColor(1, 1, 1)
	slot.mendingCount:SetAlpha(0)
	slot.range:SetVertexColor(ns.RANGE_COLOR[1], ns.RANGE_COLOR[2], ns.RANGE_COLOR[3])
	slot.range:SetAlpha(0)
	for _, text in ipairs({ slot.roleTimer, slot.roleMinutes }) do
		text:SetDrawLayer("OVERLAY", 2)
		text:SetFont(STANDARD_TEXT_FONT, ROLE_TIMER_MIN, "OUTLINE") -- text set before a font is an error
		text:SetTextColor(1, 1, 1)
		text:SetAlpha(0)
	end
	return slot
end

-- ---- One pie -----------------------------------------------------------------------------------

-- kind: "party" for the party pie, which also shows the first raid group; "group" for the other raid
-- groups; "raid" for the pie with a wedge for everyone. Builds secure frames, so never in combat.
local function NewPie(kind)
	local pie = { id = #ns.pies + 1, kind = kind, slots = {}, hitButtons = {}, hitUsed = 0, spokes = {} }
	pie.wedges = kind == "raid" and RAID_WEDGES_MIN or GROUP_WEDGES
	pie.maxWedges = kind == "raid" and RAID_WEDGES_MAX or GROUP_WEDGES

	local root = CreateFrame("Frame", nil, anchor)
	root:EnableMouse(false)
	pie.root = root
	-- Player colours and metal live on separate frames so each has its own transparency.
	pie.colorLayer = CreateFrame("Frame", nil, root)
	pie.colorLayer:SetAllPoints(root)
	pie.borderLayer = CreateFrame("Frame", nil, root)
	pie.borderLayer:SetAllPoints(root)
	pie.borderLayer:SetFrameLevel(pie.colorLayer:GetFrameLevel() + 2)

	-- The hole mask is oversized so white reaches past the disk it cuts: only the hole's edge matters.
	pie.holeOuter = NewMask(root, pie.borderLayer, "mask_hole")
	pie.ring = NewTexture(root, pie.borderLayer, "ARTWORK", 0, "metal_disk", { pie.holeOuter })
	for i = 1, pie.maxWedges do pie.spokes[i] = NewSpoke(pie.borderLayer) end
	for i = 1, pie.maxWedges do pie.slots[i] = NewSlot(pie, i) end

	-- "Group 3" over a group pie in a raid.
	pie.label = pie.borderLayer:CreateFontString(nil, "OVERLAY")
	pie.label:SetFont(STANDARD_TEXT_FONT, 11, "OUTLINE")
	pie.label:SetPoint("TOPLEFT", root, "TOPLEFT", 0, 0)
	pie.label:SetTextColor(1, 0.82, 0)
	pie.label:SetText("")

	ns.pies[#ns.pies + 1] = pie
	return pie
end

-- The party pie always exists; the others are built the first time a raid needs them.
local partyPie = NewPie("party")
ns.partyPie = partyPie
ns.hitButtons = partyPie.hitButtons
ns.shownPies = { partyPie }
for i = 1, GROUP_WEDGES do ns.slots[i] = partyPie.slots[i] end
local groupPies, raidPie = { partyPie }, nil

-- A raid's pies are made when the raid first needs them, which is after the settings were last
-- applied, so each is given the border's tint, the target color and the opacities as it is made.
function ns.GroupPie(n)
	if not groupPies[n] then
		groupPies[n] = NewPie("group")
		ns.ApplyLook()
	end
	return groupPies[n]
end

function ns.RaidPie()
	if not raidPie then
		raidPie = NewPie("raid")
		ns.ApplyLook()
	end
	return raidPie
end

-- ---- Sprite sheet addressing ------------------------------------------------------------------

-- The API's cell numbering is undocumented, so read it off a throwaway texture using plain numbers.
local cellBase, rowMajor = 0, true
local hasSheetCells = false
do
	local probe = partyPie.colorLayer:CreateTexture()
	probe:SetTexture(TEX .. "sheet_resource")
	if probe.SetSpriteSheetCell then
		hasSheetCells = true
		local function CornerOf(cell)
			probe:SetSpriteSheetCell(cell, GRID, GRID)
			local x, y = probe:GetTexCoord()
			return x, y
		end
		local ok, x1, y1 = pcall(CornerOf, 1)
		local ok2, x2, y2 = pcall(CornerOf, 2)
		if ok and ok2 and type(x1) == "number" and type(x2) == "number" and x2 ~= x1 then
			rowMajor = true
			cellBase = 1 - math.floor(x1 * GRID + 0.5)
		elseif ok and ok2 and type(y1) == "number" and type(y2) == "number" and y2 ~= y1 then
			rowMajor = false
			cellBase = 1 - math.floor(y1 * GRID + 0.5)
		end
	end
	probe:Hide()
end

-- Turns a sheet index (0-63, row-major, as baked) into the number the API wants.
function ns.ApiCell(index)
	if rowMajor then return index + cellBase end
	local row, col = math.floor(index / GRID), index % GRID
	return col * GRID + row + cellBase
end

function ns.SetCell(tex, cell)
	if hasSheetCells then
		tex:SetSpriteSheetCell(cell, GRID, GRID)
		return
	end
	-- Only reachable on a client without the API, where values are plain numbers.
	local index = cell - cellBase
	local col, row = index % GRID, math.floor(index / GRID)
	tex:SetTexCoord(col / GRID, (col + 1) / GRID, row / GRID, (row + 1) / GRID)
end

-- ---- Hover areas -------------------------------------------------------------------------------

-- A secure button can only be a rectangle, so each circle is tiled with thin horizontal strips, each
-- belonging to the wedge under it. They carry the unit that makes [@mouseover] work. Everything here
-- is locked during combat.
local HIT_ROW = 3 -- a hover can only land on the wrong side of an edge within half of this

local function Arc(pie) return 360 / pie.wedges end

-- Which wedge of a pie is at a point, and whether it is in that wedge's pet arc. With the wedges
-- pushed apart by gap, a point in the space between them, or past a wedge's rim, is in none.
-- A wedge moved out along its own middle stays inside the angle it had, so the wedge the angle
-- around the pie's middle names is the only one that can hold the point.
local function SlotAt(pie, x, y, radius, gap)
	local arc = Arc(pie)
	local around = (math.atan2(x, y) / RAD + arc / 2) % 360
	local index = math.floor(around / arc) % pie.wedges + 1
	if not gap or gap <= 0 then return index, around % arc >= arc * (1 - PET_SHARE) end
	local middle = (index - 1) * arc * RAD
	local lx, ly = x - math.sin(middle) * gap, y - math.cos(middle) * gap
	if lx * lx + ly * ly > radius * radius then return nil end
	local into = (math.atan2(lx, ly) / RAD - (index - 1) * arc + arc / 2) % 360
	if into >= arc then return nil end
	return index, into >= arc * (1 - PET_SHARE)
end

-- The same tooltip Blizzard's unit frames show. UpdateTooltip keeps it current while the pointer rests.
-- The aura pop-up goes with it; preview wedges have no tooltip but still get a sample pop-up.
local function ShowUnitTooltip(button)
	local slot = button.pie and button.pie.slots[button.slot]
	local unit = button:GetAttribute("unit1")
	if unit then
		GameTooltip_SetDefaultAnchor(GameTooltip, button)
		button.UpdateTooltip = GameTooltip:SetUnit(unit) and ShowUnitTooltip or nil
	end
	if not button.isPet then ns.ShowAuraPopup(button, unit, slot) end
end

local function HideUnitTooltip(button)
	button.UpdateTooltip = nil
	GameTooltip:Hide()
	ns.HideAuraPopup()
end

-- Addon code can't move a frame holding hover areas in combat, but the game's secure snippets can,
-- and they can place a frame relative to the cursor. So in combat a left press over the pie notes
-- where on it the cursor grabbed, and the release puts that spot under the cursor. The release only
-- moves it if the cursor travelled, so a plain click stays a click. The client sends no release to a
-- frame once a drag has begun, so the hover areas stop taking drags while combat lasts.
local GRAB_SNIPPET = [[
	grabX, grabY, dropped = nil, nil, nil
	if button ~= "LeftButton" or not PlayerInCombat() then return end
	local anchor = self:GetFrameRef("anchor")
	if not anchor or not anchor:GetAttribute("moveincombat") then return end
	local x, y = anchor:GetMousePosition()
	if not x then return end
	local _, _, w, h = anchor:GetRect()
	grabX, grabY = x * w, y * h
]]
local DROP_SNIPPET = [[
	if button ~= "LeftButton" or not grabX then return end
	local gx, gy = grabX, grabY
	grabX, grabY = nil, nil
	local anchor = self:GetFrameRef("anchor")
	if not anchor then return end
	local x, y = anchor:GetMousePosition()
	if x then
		local _, _, w, h = anchor:GetRect()
		local dx, dy = x * w - gx, y * h - gy
		if dx * dx + dy * dy < 25 then return end
	end
	anchor:ClearAllPoints()
	anchor:SetPoint("BOTTOMLEFT", "$cursor", -gx, -gy)
	dropped = true
]]
-- The grabbed spot lands back under the cursor, so a drop would also count as a click on that wedge.
-- This stops it targeting anyone, whether the client sends the click before or after the release.
local CLICK_GUARD = [[
	if button ~= "LeftButton" then return end
	if dropped then
		dropped = nil
		return false
	end
	if not grabX then return end
	local anchor = self:GetFrameRef("anchor")
	local x, y = anchor:GetMousePosition()
	if not x then return false end
	local _, _, w, h = anchor:GetRect()
	local dx, dy = x * w - grabX, y * h - grabY
	if dx * dx + dy * dy >= 25 then return false end
]]

local function PressForGhost(_, mouseButton)
	if mouseButton == "LeftButton" and InCombatLockdown() and anchor:GetAttribute("moveincombat") then ns.StartGhost() end
end

local function HitButton(pie, index)
	local button = pie.hitButtons[index]
	if not button then
		button = CreateFrame("Button", nil, pie.root, "SecureUnitButtonTemplate,SecureHandlerMouseUpDownTemplate")
		button.pie = pie
		button:SetFrameRef("anchor", anchor)
		button:SetAttribute("_onmousedown", GRAB_SNIPPET)
		button:SetAttribute("_onmouseup", DROP_SNIPPET)
		button:WrapScript(button, "OnClick", CLICK_GUARD)
		button:HookScript("OnMouseDown", PressForGhost)
		button:HookScript("OnMouseUp", function() ns.StopGhost() end)
		button:SetFrameLevel(pie.borderLayer:GetFrameLevel() + 2)
		button:EnableMouse(true)
		-- The extra mouse buttons act on press, as they do when bound to a spell away from the wedge.
		button:RegisterForClicks("LeftButtonUp", "RightButtonUp", "MiddleButtonDown", "Button4Down", "Button5Down")
		button:SetAttribute("type1", "target") -- left-click selects whoever "unit1" names
		button.drivers = {}
		button.aimed = {} -- the attribute values last set, so unchanged ones aren't written again
		button.clicks = {}
		button:RegisterForDrag("LeftButton")
		button:SetScript("OnDragStart", function() ns.StartDrag() end)
		button:SetScript("OnDragStop", function() ns.StopDrag() end)
		button:SetScript("OnEnter", ShowUnitTooltip)
		button:SetScript("OnLeave", HideUnitTooltip)
		pie.hitButtons[index] = button
	end
	return button
end

local function PlaceStrip(pie, left, right, top, slot, isPet)
	if right - left < 1 then return end
	pie.hitUsed = pie.hitUsed + 1
	local button = HitButton(pie, pie.hitUsed)
	button:ClearAllPoints()
	button:SetPoint("TOPLEFT", pie.root, "CENTER", left, top)
	button:SetSize(right - left, HIT_ROW)
	button:Show()
	button.slot, button.isPet = slot, isPet
end

-- gap: how far each wedge is pushed out. The strips then cover a circle that much wider, and leave
-- out the space between the wedges, so the pointer there hovers nobody.
local function LayoutHitAreas(pie, radius, gap)
	pie.hitUsed = 0
	local reach = radius + gap
	for row = 1, math.ceil(reach * 2 / HIT_ROW) do
		local top = reach - (row - 1) * HIT_ROW
		local y = top - HIT_ROW / 2
		local half = math.sqrt(math.max(0, reach * reach - y * y))
		local left = -half
		local current, currentPet = SlotAt(pie, -half + 0.5, y, radius, gap)
		for x = -half + 1, half - 1 do
			local slot, isPet = SlotAt(pie, x + 0.5, y, radius, gap)
			if slot ~= current or isPet ~= currentPet then
				if current then PlaceStrip(pie, left, x, top, current, currentPet) end
				left, current, currentPet = x, slot, isPet
			end
		end
		if current then PlaceStrip(pie, left, half, top, current, currentPet) end
	end
	for i = pie.hitUsed + 1, #pie.hitButtons do pie.hitButtons[i]:Hide() end
end

-- Attribute writes are the costly part of re-aiming, and most re-aims change nothing, so only a
-- changed value is written. A driver leaves its last value behind, so dropping one always writes.
local DRIVEN = {}
local function Aim(button, attribute, unit, driver)
	local drivers = button.drivers
	if driver ~= drivers[attribute] then
		if drivers[attribute] then UnregisterAttributeDriver(button, attribute) end
		if driver then RegisterAttributeDriver(button, attribute, driver) end
		drivers[attribute] = driver
		button.aimed[attribute] = DRIVEN
	end
	if not driver and button.aimed[attribute] ~= unit then
		button:SetAttribute(attribute, unit)
		button.aimed[attribute] = unit
	end
end

-- A frame under the pointer swallows every mouse button, so a key binding on the middle or side
-- buttons never fires over a wedge. Each strip runs that binding itself. The modifiers are in the
-- order that key names and secure attribute names both use.
local MODIFIERS = { "", "SHIFT-", "CTRL-", "CTRL-SHIFT-", "ALT-", "ALT-SHIFT-", "ALT-CTRL-", "ALT-CTRL-SHIFT-" }
local MULTI_BARS = { "MultiBarBottomLeft", "MultiBarBottomRight", "MultiBarRight", "MultiBarLeft", "MultiBar5", "MultiBar6", "MultiBar7" }

local function BarButton(action)
	local index = action:match("^ACTIONBUTTON(%d+)$")
	if index then return "ActionButton" .. index end
	local bar, slot = action:match("^MULTIACTIONBAR(%d+)BUTTON(%d+)$")
	local name = bar and MULTI_BARS[tonumber(bar)]
	return name and (name .. "Button" .. slot)
end

-- A button acts on the press or the release depending on how it was set up, so it is sent both.
local function ClickText(name, mouseButton)
	return ("/click %s %s 1\n/click %s %s"):format(name, mouseButton, name, mouseButton)
end

-- Which macro attribute runs a binding, and its value. Other bindings, such as autorun, can't be run from here.
local function BindingCommand(action)
	local button = BarButton(action)
	if button then return "macrotext", ClickText(button, "LeftButton") end
	local kind, rest = action:match("^(%u+) (.+)$")
	if kind == "SPELL" then return "macrotext", "/cast [@mouseover,help][] " .. rest end
	if kind == "ITEM" then return "macrotext", "/use [@mouseover,help][] " .. rest end
	if kind == "MACRO" then return "macro", rest end
	if kind == "CLICK" then
		local name, mouseButton = rest:match("^([^:]+):(.+)$")
		return "macrotext", ClickText(name or rest, mouseButton or "LeftButton")
	end
end

local function BoundAction(key)
	local action = GetBindingAction(key, true)
	if action and action ~= "" then return action end
end

-- The game falls back to the plain binding when a modified one isn't set, so this does too.
local function MouseBindingAttributes()
	local attributes = {}
	for number = 3, 5 do
		local key = "BUTTON" .. number
		for _, modifiers in ipairs(MODIFIERS) do
			local action = BoundAction(modifiers .. key) or BoundAction(key)
			local field, value
			if action then field, value = BindingCommand(action) end
			if field then
				local prefix = modifiers:lower()
				attributes[prefix .. "type" .. number] = "macro"
				attributes[prefix .. field .. number] = value
			end
		end
	end
	return attributes
end

local function AimClicks(button, attributes)
	local previous = button.clicks
	for name in pairs(previous) do
		if attributes[name] == nil then button:SetAttribute(name, nil) end
	end
	for name, value in pairs(attributes) do
		if previous[name] ~= value then button:SetAttribute(name, value) end
	end
	button.clicks = attributes
end

-- Points the hover areas at whoever each wedge is drawing. Preview wedges are nobody, so they get no unit.
-- A pet can appear or die in combat, when attributes are locked, so pet arcs use a secure driver
-- that follows the same rule the drawing does. A dead owner comes first, so resurrection still lands.
-- "unit" is the mouseover aim and "unit1" the left-click aim, so clicks survive the mouseover toggle.
function ns.SyncHover()
	if InCombatLockdown() then return end
	local hover = ns.db.mouseover
	local mouseBindings = MouseBindingAttributes()
	for _, slot in ipairs(ns.slots) do slot.hoverPet = ns.PetEnabled(slot.class) end
	for _, pie in ipairs(ns.shownPies) do
		for i = 1, pie.hitUsed do
			local button = pie.hitButtons[i]
			local slot = pie.slots[button.slot]
			local unit = (not ns.demo) and slot.unit or nil
			local driver
			if unit and button.isPet and slot.hoverPet then
				local pet = slot.petUnit
				driver = ("[@%s,dead] %s; [@%s,exists,nodead] %s; %s"):format(unit, unit, pet, pet, unit)
			end
			Aim(button, "unit1", unit, driver)
			Aim(button, "unit", hover and unit or nil, hover and driver or nil)
			AimClicks(button, mouseBindings)
		end
	end
end

-- ---- Which pies are on screen --------------------------------------------------------------------

local function ShowIf(region, shown)
	if shown then region:Show() else region:Hide() end
end

-- Wedges past a raid pie's count, and every wedge of a pie that is put away, draw nothing.
local function Blank(slot)
	ns.SetMode(slot, "empty")
	ns.SetRole(slot, nil, false)
	ns.SetRoleTint(slot, nil, false)
	ns.ClearDispel(slot)
	ns.SetTargetOutline(slot, false, false)
	slot.unit, slot.guid, slot.petUnit, slot.demo = nil, nil, nil, nil
end

-- list: the pies to show, in layout order. wedges: the raid pie's wedge count, if it is in the list.
-- labels: text over each pie, or nil. Moves secure frames, so only out of combat. Laying out hover
-- areas is the slow part, so nothing happens when the pies, labels and wedge count are as they were.
local shownKey
function ns.UsePies(list, wedges, labels)
	local key = {}
	for n, pie in ipairs(list) do key[n] = pie.id .. ":" .. (labels and labels[n] or "") end
	key = table.concat(key, ",") .. "/" .. tostring(wedges)
	if key == shownKey then return end
	shownKey = key

	local using = {}
	for _, pie in ipairs(list) do using[pie] = true end
	for _, pie in ipairs(ns.pies) do
		if not using[pie] then
			for _, slot in ipairs(pie.slots) do Blank(slot) end
			pie.root:Hide()
		end
	end
	if raidPie and using[raidPie] then
		raidPie.wedges = math.max(RAID_WEDGES_MIN, math.min(RAID_WEDGES_MAX, wedges or RAID_WEDGES_MIN))
		for i = raidPie.wedges + 1, raidPie.maxWedges do Blank(raidPie.slots[i]) end
	end
	ns.shownPies = list
	ns.slots = {}
	for n, pie in ipairs(list) do
		pie.root:Show()
		pie.label:SetText(labels and labels[n] or "")
		for i = 1, pie.wedges do ns.slots[#ns.slots + 1] = pie.slots[i] end
	end
	ns.Layout()
	ns.laidOut = true
end

-- ---- Layout ------------------------------------------------------------------------------------

local function PixelSize()
	local _, height = GetPhysicalScreenSize()
	if not height or height == 0 then return 1 end
	return 768 / height / anchor:GetEffectiveScale()
end

local function PieSize(pie)
	return pie.kind == "raid" and ns.db.raidSize or ns.db.size
end

-- How far each wedge is pushed out from the middle: "Space between wedges", a share of the radius.
local function PieGap(pie)
	local share = math.max(0, math.min(ns.GAP_MAX, tonumber(ns.db.sliceGap) or 0))
	return PieSize(pie) / 2 * share
end

-- Christmas mode: a string of lights round every pie, a wreath in place of its border, or both.
local function TrimLights() return ns.db.christmas == true and ns.db.christmasTrim ~= "wreath" end
local function TrimWreath() return ns.db.christmas == true and ns.db.christmasTrim ~= "lights" end

-- The room the trim needs past the wedges, so pies side by side don't wear each other's.
local function TrimReach(pie)
	if not (TrimLights() or TrimWreath()) then return 0 end
	return (PieSize(pie) / 2 + PieGap(pie)) * XMAS_REACH
end

-- The width the pie takes up, its wedges pushed out and any trim included.
local function PieSpan(pie)
	return PieSize(pie) + 2 * PieGap(pie) + 2 * TrimReach(pie)
end

-- ---- Where the bands sit -----------------------------------------------------------------------

-- "Mana and energy sit": in the middle of the pie, as they always have, or in a band round the
-- outside edge that fills sideways. That band is baked for a 72 degree wedge, so the big raid pie,
-- whose wedges are any width, keeps its resources in the middle.
local function PowerOutside(pie) return ns.db.powerPlace == "outside" and pie.kind ~= "raid" end

-- "A shield starts from": the outside edge of the health, growing inward, or its inside edge, growing out.
local function ShieldFromMiddle() return ns.db.shieldFrom == "middle" end

-- The health band of a wedge, as shares of the radius: where it starts and how far out it reaches.
local function BandOf(slot)
	if slot.showsResource == false then return 0, 1 end
	if slot.powerOutside then return 0, 1 - POWER_BAND end
	return RESOURCE_SHARE, 1
end

-- From the outside, a full shield reaches the resource line, at any class setting, so the same %
-- always looks the same. reach is the health band's outer edge, which is where the shield begins.
-- From the middle the bars run the other way, from the band's start to its outer edge, and a round
-- mask's edge rides their far ends, as an incoming heal's does.
local function PlaceShieldBars(center, bars, radius, start, reach, fromMiddle)
	local length, offset
	if fromMiddle then
		length = radius * (reach - start) * HEAL_MASK_FILL
		offset = radius * start * HEAL_MASK_FILL + length / 2
	else
		length = radius * reach * (1 - RESOURCE_SHARE) / SHIELD_HOLE
		offset = radius * reach / SHIELD_HOLE - length / 2
	end
	bars.right:SetSize(length, 2)
	bars.right:SetPoint("CENTER", center, "CENTER", offset, 0)
	bars.left:SetSize(length, 2)
	bars.left:SetPoint("CENTER", center, "CENTER", -offset, 0)
	bars.top:SetSize(2, length)
	bars.top:SetPoint("CENTER", center, "CENTER", 0, offset)
	bars.bottom:SetSize(2, length)
	bars.bottom:SetPoint("CENTER", center, "CENTER", 0, -offset)
end

local SHIELD_SIDES = { right = "RIGHT", left = "LEFT", top = "TOP", bottom = "BOTTOM" }
local SHIELD_REVERSE = { right = true, left = false, top = true, bottom = false } -- as the bars are built

-- Turns a wedge's shield round. Growing in from the outside it is a hole that closes; growing out
-- from the middle it is a disk that opens, so the bars fill the other way and the mask is swapped.
-- A wedge keeps the mask it was built with until the setting is first changed.
local function AimShield(slot, fromMiddle)
	if (slot.shieldFromMiddle or false) == fromMiddle then return end
	slot.shieldFromMiddle = fromMiddle
	local mask = slot.shieldHole
	mask:ClearAllPoints()
	if fromMiddle then
		mask:SetTexture(TEX .. "mask_disk", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	else
		mask:SetTexture(TEX .. "mask_hole_shield", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	end
	for side, point in pairs(SHIELD_SIDES) do
		local bar = slot.shieldBars[side]
		bar:SetReverseFill(SHIELD_REVERSE[side] ~= fromMiddle)
		-- The hole's edge sits on the near end of each fill, the disk's on the far end.
		local fillPoint = point
		if not fromMiddle then fillPoint = (point == "RIGHT" and "LEFT") or (point == "LEFT" and "RIGHT") or (point == "TOP" and "BOTTOM") or "TOP" end
		mask:SetPoint(point, bar:GetStatusBarTexture(), fillPoint)
	end
end

-- ---- How lost health looks ---------------------------------------------------------------------

-- "Lost health drains from": the rim inward, as a wedge always has, or the middle outward.
local function DrainsInside() return ns.db.healthDrain == "inside" end

-- "Lost health looks": a clean edge that moves, or round bites eaten out of the wedge. The bites are
-- baked for a 72 degree wedge, so the big raid pie, whose wedges are any width, keeps the clean edge.
local function HasBites(pie) return ns.db.healthStyle == "bites" and pie.kind ~= "raid" end

-- The sheet a wedge's health is cut from. All of them are numbered alike: cell 0 empty, cell 63 full.
local function HealthSheet(pie, showsResource)
	local name = HasBites(pie) and "sheet_bites" or "sheet_health"
	-- With the resource round the outside, health runs from the middle, on the same sheet drawn smaller.
	if not showsResource or PowerOutside(pie) then name = name .. "_full" end
	if DrainsInside() then name = name .. "_in" end
	return TEX .. name
end

-- A pet's arc is too thin for bites, so it only follows the direction.
local function PetSheet()
	return TEX .. (DrainsInside() and "sheet_health_full_in" or "sheet_health_full")
end

local function LookKey()
	return tostring(ns.db.healthStyle) .. "/" .. tostring(ns.db.healthDrain) .. "/" .. tostring(ns.db.powerPlace) .. "/" .. tostring(ns.db.shieldFrom)
end

local HEAL_SIDES = { right = "RIGHT", left = "LEFT", top = "TOP", bottom = "BOTTOM" }
local OPPOSITE = { RIGHT = "LEFT", LEFT = "RIGHT", TOP = "BOTTOM", BOTTOM = "TOP" }
local HEAL_AXIS = { right = { 1, 0 }, left = { -1, 0 }, top = { 0, 1 }, bottom = { 0, -1 } }

-- An incoming heal is drawn next to the health it will add to. Draining from the outside in, that
-- is just beyond the fill, and a round mask's edge rides the far end of the heal bars. Draining from
-- the inside out the fill hugs the rim, so the bars fill from the rim's end and the mask is turned
-- inside out: a black disk whose edge rides the heal bars' inner end, white everywhere beyond it.
-- A wedge keeps the anchors it was built with until the setting is first changed.
local function AimHeal(slot, inside)
	if (slot.healInside or false) == inside then return end
	slot.healInside = inside
	for _, chain in pairs(slot.healChains) do
		chain.health:SetReverseFill(chain.reverse ~= inside)
		chain.heal:SetReverseFill(chain.reverse ~= inside)
		chain.heal:ClearAllPoints()
		if not inside then chain.heal:SetPoint(chain.startPoint, chain.health:GetStatusBarTexture(), chain.endPoint) end
	end
	local mask = slot.healMask
	mask:ClearAllPoints()
	if inside then
		-- White beyond the mask's own square. The art is white at its edges too, so a client that
		-- won't take that wrap mode gets the same picture from a plain clamp.
		if not pcall(mask.SetTexture, mask, TEX .. "mask_disk_out", "CLAMPTOWHITE", "CLAMPTOWHITE") then
			mask:SetTexture(TEX .. "mask_disk_out", "CLAMP", "CLAMP")
		end
	else
		mask:SetTexture(TEX .. "mask_disk", "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
	end
	for side, point in pairs(HEAL_SIDES) do
		mask:SetPoint(point, slot.healChains[side].tip, inside and OPPOSITE[point] or point)
	end
end

-- The health bars cover the same radial span as the health band, scaled to the round mask's edge.
-- from and to: where the band starts and ends, out from the middle.
-- inside: health drains from the inside out. A heal bar then spans exactly the health that is
-- missing, from the fill's inner end to where the band starts, so however large the heal, its edge
-- stops at the band's start and never crosses the middle.
local function PlaceHealBars(center, chains, from, to, inside)
	local start = from * HEAL_MASK_FILL
	local length = to * HEAL_MASK_FILL - start
	for side, chain in pairs(chains) do
		local across = side == "right" or side == "left"
		chain.health:SetSize(across and length or 2, across and 2 or length)
		chain.heal:SetSize(across and length or 2, across and 2 or length)
	end
	chains.right.health:SetPoint("LEFT", center, "CENTER", start, 0)
	chains.left.health:SetPoint("RIGHT", center, "CENTER", -start, 0)
	chains.top.health:SetPoint("BOTTOM", center, "CENTER", 0, start)
	chains.bottom.health:SetPoint("TOP", center, "CENTER", 0, -start)
	if not inside then return end
	for side, chain in pairs(chains) do
		local axis = HEAL_AXIS[side]
		chain.heal:ClearAllPoints()
		chain.heal:SetPoint(chain.endPoint, chain.health:GetStatusBarTexture(), chain.startPoint)
		chain.heal:SetPoint(chain.startPoint, center, "CENTER", axis[1] * start, axis[2] * start)
	end
end

-- Sizes everything that depends on where a wedge's bands sit: the health and what is drawn over it
-- stop at the health band's outer edge, and the resource is either the middle disk or the outer band.
local function SizeBands(slot)
	local size = PieSize(slot.pie)
	local radius = size / 2
	local start, reach = BandOf(slot)
	local healthQuad = size * CELL_HALF_HEALTH / (CELL_HALF_HEALTH - CELL_PAD_HEALTH)
	local resourceQuad = radius * RESOURCE_SHARE * 2 * CELL_HALF_RES / (CELL_HALF_RES - CELL_PAD_RES)
	if slot.powerOutside then resourceQuad = healthQuad end
	local disk = size * DISK_FILL * reach
	slot.healthWhole:SetSize(healthQuad * reach, healthQuad * reach)
	slot.healthClass:SetSize(healthQuad * reach, healthQuad * reach)
	slot.resourceWhole:SetSize(resourceQuad, resourceQuad)
	slot.resourceClass:SetSize(resourceQuad, resourceQuad)
	slot.shieldWhole:SetSize(disk, disk)
	slot.shieldClass:SetSize(disk, disk)
	PlaceShieldBars(slot.center, slot.shieldBars, radius, start, reach, slot.shieldFromMiddle)
	slot.healWhole:SetSize(disk, disk)
	slot.healClass:SetSize(disk, disk)
	PlaceHealBars(slot.center, slot.healChains, radius * start, radius * reach, slot.healInside)
end

-- How much smaller than a party wedge's a symbol must be to fit a wedge of this arc.
local function RoleScale(pie)
	return math.min(1, math.sin(Arc(pie) / 2 * RAD) / math.sin(36 * RAD))
end

-- Out by the rim, in the middle of the member's part of the wedge, or of the pet's slice while the
-- pet holds it. Without a pet slice it stays on the member's wedge even for the pet.
local function MendingSpot(slot, onPet)
	local pie = slot.pie
	local wedge = Arc(pie)
	local from = (slot.index - 1) * wedge - wedge / 2
	local to = from + wedge
	if slot.showsPet then
		local split = from + wedge * (1 - PET_SHARE)
		if onPet then from = split else to = split end
	end
	local theta = (from + to) / 2 * RAD
	local out = PieSize(pie) / 2 * MENDING_DISTANCE
	return slot.dx + math.sin(theta) * out, slot.dy + math.cos(theta) * out
end
ns.MendingSpot = MendingSpot -- offsets from the pie's centre; the game's own aura frame is put there too

-- A share of the pie's width, or as wide as the member's part of the wedge is out at the rim if
-- that is less: a forty wedge raid pie has room for a smaller one only.
local function MendingSize(slot)
	local pie = slot.pie
	local size = PieSize(pie)
	local arc = math.min(180, Arc(pie) * (slot.showsPet and (1 - PET_SHARE) or 1))
	local room = size * MENDING_DISTANCE * math.sin(arc / 2 * RAD)
	return math.min(size * MENDING_SIZE, room * MENDING_FIT)
end

local function PlaceMending(slot)
	local x, y = MendingSpot(slot, slot.mendingOnPet)
	local size = MendingSize(slot)
	slot.mending:ClearAllPoints()
	slot.mending:SetPoint("CENTER", slot.pie.root, "CENTER", x, y)
	slot.mending:SetSize(size, size)
	local font = math.max(ROLE_TIMER_MIN, size * MENDING_COUNT)
	if slot.mendingFont ~= font then
		slot.mendingFont = font
		slot.mendingCount:SetFont(STANDARD_TEXT_FONT, font, "OUTLINE")
	end
	ns.mendingMoved = true -- the game's own aura frames are moved to match at the next look
end

-- Centered on the member's own part of the wedge, so a pet's slice never sits under it.
local function PlaceRole(slot)
	local pie = slot.pie
	local wedge = Arc(pie)
	local arc = slot.showsPet and wedge * (1 - PET_SHARE) or wedge
	local theta = ((slot.index - 1) * wedge - wedge / 2 + arc / 2) * RAD
	local distance = PieSize(pie) / 2 * ROLE_DISTANCE
	local x, y = math.sin(theta) * distance, math.cos(theta) * distance
	for _, part in ipairs({ slot.role, slot.roleTint, slot.roleGlow, slot.roleTimer, slot.roleMinutes, slot.debuff }) do
		part:SetPoint("CENTER", slot.center, "CENTER", x, y)
	end
	PlaceMending(slot)
end

-- Returns whether anything moved. The client often reports a scale or display change at login that
-- changes nothing, and a pie whose size, pixel scale and wedge count are as before is left alone.
local function LayoutPie(pie, px)
	local size = PieSize(pie)
	local gap = PieGap(pie)
	local span = PieSpan(pie)
	local key = size .. "/" .. px .. "/" .. pie.wedges .. "/" .. gap .. "/" .. span
	if pie.layoutKey == key then return false end
	pie.layoutKey = key
	local radius = size / 2
	local wedge = Arc(pie)
	pie.gap = gap
	pie.root:SetSize(span, span)

	local healthQuad = size * CELL_HALF_HEALTH / (CELL_HALF_HEALTH - CELL_PAD_HEALTH)

	-- Outlines keep the share of a wedge's width they have on a full-size party wedge, so a small pie
	-- or a narrow raid wedge looks like a big one scaled down. The rim follows the pie's size alone.
	-- Raid spokes stop short of the center. Whole pixels stay crisp.
	local narrow = pie.wedges > GROUP_WEDGES
	local shrink = math.min(1, size / LINE_FULL_SIZE)
	local thin = math.min(1, size * wedge / (LINE_FULL_SIZE * 72))
	local function Pixels(n) return math.max(1, math.floor(n + 0.5)) * px end
	local outline, lowOutline = Pixels(RING_PX * thin), Pixels(LOW_RING_PX * thin)
	local ringWidth = Pixels(RING_PX * shrink)

	pie.ring:SetSize(size * METAL_FILL, size * METAL_FILL)
	local holeSize = (radius - ringWidth) * 2 / HOLE_FRACTION
	pie.holeOuter:SetSize(holeSize, holeSize)
	local lowHoleSize = (radius - lowOutline) * 2 / HOLE_FRACTION

	local spokeWidth = math.max(2 * px, outline) -- a lit and a shaded half, a pixel each at least
	local spokeStart = narrow and radius * NARROW_SPOKE_FROM or 0
	for i, spoke in ipairs(pie.spokes) do
		if i <= pie.wedges then PlaceSpoke(pie.root, spoke, spokeWidth, spokeStart, radius, (i - 1) * wedge - wedge / 2) end
	end

	local symbol = size * ROLE_SIZE * RoleScale(pie)
	local timerFont = math.max(ROLE_TIMER_MIN, size * ROLE_TIMER_SIZE * RoleScale(pie))
	for i = 1, pie.wedges do
		local slot = pie.slots[i]
		local start = (i - 1) * wedge - wedge / 2
		local petStart = start + wedge * (1 - PET_SHARE)
		local s = slot.sectors
		-- Out along the wedge's own middle, so every wedge moves the same distance from the others.
		local middle = (i - 1) * wedge * RAD
		slot.dx, slot.dy = math.sin(middle) * gap, math.cos(middle) * gap
		local center = slot.center
		center:ClearAllPoints()
		center:SetPoint("CENTER", pie.root, "CENTER", slot.dx, slot.dy)
		slot.holeOuter:SetSize(holeSize, holeSize)
		slot.holeLow:SetSize(lowHoleSize, lowHoleSize)
		slot.rim:SetSize(size * METAL_FILL, size * METAL_FILL)
		-- Each side sits just inside the wedge, so two wedges apart each keep a whole edge.
		PlaceSpoke(center, slot.sides[1], spokeWidth, spokeStart, radius, start, spokeWidth / 2)
		PlaceSpoke(center, slot.sides[2], spokeWidth, spokeStart, radius, start + wedge, -spokeWidth / 2)
		PlaceSector(s.full, size, start, start + wedge)
		PlaceSector(s.class, size, start, petStart)
		PlaceSector(s.pet, size, petStart, start + wedge)
		PlaceSector(s.low, size, start, start + wedge)
		PlaceSector(s.petOutline, size, petStart, start + wedge)
		slot.backing:SetSize(size * DISK_FILL, size * DISK_FILL)
		slot.range:SetSize(size * DISK_FILL, size * DISK_FILL)
		slot.pet:SetSize(healthQuad, healthQuad)
		SizeBands(slot)
		slot.lowArc:SetSize(size * DISK_FILL, size * DISK_FILL)
		PlaceLine(center, slot.lowLeft, lowOutline, 0, radius, start, 0)
		PlaceLine(center, slot.lowRight, lowOutline, 0, radius, start + wedge, 0)
		slot.targetParts[1]:SetSize(size * DISK_FILL, size * DISK_FILL)
		PlaceLine(center, slot.targetParts[2], outline, 0, radius, start, 0)
		PlaceLine(center, slot.targetParts[3], outline, 0, radius, start + wedge, 0)
		slot.petTargetParts[1]:SetSize(size * DISK_FILL, size * DISK_FILL)
		PlaceLine(center, slot.petTargetParts[2], outline, 0, radius, petStart, 0)
		PlaceLine(center, slot.petTargetParts[3], outline, 0, radius, start + wedge, 0)
		slot.role:SetSize(symbol, symbol)
		slot.roleTint:SetSize(symbol, symbol)
		slot.debuff:SetSize(symbol, symbol)
		slot.roleGlow:SetSize(symbol * ROLE_GLOW_SCALE, symbol * ROLE_GLOW_SCALE)
		slot.roleTimer:SetFont(STANDARD_TEXT_FONT, timerFont, "OUTLINE")
		slot.roleMinutes:SetFont(STANDARD_TEXT_FONT, timerFont, "OUTLINE")
		PlaceRole(slot)
	end
	ns.ShowMetal(pie)
	return true
end

-- Group pies wrap after "Pies per row". The raid pie and the party pie are alone.
local function Arrange()
	local columns = math.max(1, ns.db.groupColumns or 4)
	local width, height = 0, 0
	for n, pie in ipairs(ns.shownPies) do
		local size = PieSpan(pie)
		local step = size * (1 + PIE_GAP)
		local col, row = (n - 1) % columns, math.floor((n - 1) / columns)
		pie.root:ClearAllPoints()
		pie.root:SetPoint("TOPLEFT", anchor, "TOPLEFT", col * step, -row * step)
		width = math.max(width, col * step + size)
		height = math.max(height, row * step + size)
	end
	anchor:SetSize(math.max(width, 1), math.max(height, 1))
end

-- Fixed-pixel lines mean this reruns when the size or the UI scale changes.
function ns.Layout()
	if InCombatLockdown() and anchor:IsProtected() then
		ns.layoutPending = true
		return
	end
	local px = PixelSize()
	for _, pie in ipairs(ns.shownPies) do LayoutPie(pie, px) end
	Arrange()

	if InCombatLockdown() then
		ns.layoutPending = true
	else
		-- Hover strips depend only on the radius and the wedges, not the pixel scale.
		for _, pie in ipairs(ns.shownPies) do
			local radius, gap = PieSize(pie) / 2, PieGap(pie)
			local key = radius .. "/" .. pie.wedges .. "/" .. gap
			if pie.hitKey ~= key then
				pie.hitKey = key
				LayoutHitAreas(pie, radius, gap)
			end
		end
		ns.SyncHover()
	end
end

-- The trim's textures are only made for a pie once Christmas mode is first switched on.
local function Trim(pie)
	if not pie.trim then
		local layer = pie.borderLayer
		local trim = {
			wreath = NewTexture(pie.root, layer, "ARTWORK", 2, "xmas_wreath"),
			lights = NewTexture(pie.root, layer, "ARTWORK", 3, "xmas_lights"),
			glows = {
				NewTexture(pie.root, layer, "ARTWORK", 4, "xmas_glow_a"),
				NewTexture(pie.root, layer, "ARTWORK", 4, "xmas_glow_b"),
			},
		}
		for _, glow in ipairs(trim.glows) do glow:SetBlendMode("ADD") end
		pie.trim = trim
	end
	return pie.trim
end

-- One circle of trim for the whole pie, sized from the circle its wedges reach, so it still goes
-- round them when they are pushed apart.
local function ShowTrim(pie)
	local lights, wreath = TrimLights(), TrimWreath()
	if not (lights or wreath or pie.trim) then return end
	local trim = Trim(pie)
	local width = (PieSize(pie) + 2 * PieGap(pie)) * XMAS_SCALE
	for _, tex in ipairs({ trim.wreath, trim.lights, trim.glows[1], trim.glows[2] }) do tex:SetSize(width, width) end
	ShowIf(trim.wreath, wreath)
	ShowIf(trim.lights, lights)
	for _, glow in ipairs(trim.glows) do ShowIf(glow, lights) end
end

-- Every other bulb brightens as its neighbours dim, and back.
function ns.Twinkle(now)
	if not TrimLights() then return end
	local phase = 0.5 + 0.5 * math.sin(now * 2 * math.pi / TWINKLE_SECONDS)
	for _, pie in ipairs(ns.shownPies) do
		local trim = pie.trim
		if trim then
			trim.glows[1]:SetAlpha(phase)
			trim.glows[2]:SetAlpha(1 - phase)
		end
	end
end

-- The rim unless the metal is None, and the dividers unless it is None or Outline. While the wedges
-- are pushed apart, each wedge draws its own piece of rim and its own two sides instead. A Christmas
-- wreath takes the rim's place, whatever the metal.
function ns.ShowMetal(pie)
	local metal = ns.Metal()
	local apart = (pie.gap or 0) > 0
	ShowTrim(pie)
	local rim = not metal.none and not TrimWreath()
	local dividers = not (metal.none or metal.outline)
	ShowIf(pie.ring, rim and not apart)
	for i, spoke in ipairs(pie.spokes) do
		local shown = dividers and not apart and i <= pie.wedges
		ShowIf(spoke.lit, shown)
		ShowIf(spoke.shade, shown)
	end
	for i, slot in ipairs(pie.slots) do
		local used = apart and i <= pie.wedges
		ShowIf(slot.rim, rim and used)
		for _, side in ipairs(slot.sides) do
			ShowIf(side.lit, dividers and used)
			ShowIf(side.shade, dividers and used)
		end
	end
end

-- Metal colours and both transparency settings.
function ns.ApplyLook()
	local metal = ns.Metal()
	local target = ns.db.targetColor
	for _, pie in ipairs(ns.pies) do
		ns.ShowMetal(pie)
		-- Outline is flat white; the metals are shaded. Both textures have the same disk edge.
		local ringFile = TEX .. (metal.outline and "disk" or "metal_disk")
		pie.ring:SetTexture(ringFile)
		pie.ring:SetVertexColor(metal.hi[1], metal.hi[2], metal.hi[3])
		for _, spoke in ipairs(pie.spokes) do TintSpoke(spoke, metal) end
		for _, slot in ipairs(pie.slots) do
			slot.rim:SetTexture(ringFile)
			slot.rim:SetVertexColor(metal.hi[1], metal.hi[2], metal.hi[3])
			for _, side in ipairs(slot.sides) do TintSpoke(side, metal) end
			for _, parts in ipairs({ slot.targetParts, slot.petTargetParts }) do
				for _, part in ipairs(parts) do part:SetVertexColor(target[1], target[2], target[3]) end
			end
		end
		pie.colorLayer:SetAlpha(ns.db.playerAlpha)
		pie.borderLayer:SetAlpha(ns.db.borderAlpha)
	end
	-- A wedge shaped before the health look was changed takes the new sheets. The caller fills them again.
	local look = LookKey()
	for _, pie in ipairs(ns.pies) do
		for _, slot in ipairs(pie.slots) do
			if slot.showsResource ~= nil and slot.lookKey ~= look then
				ns.SetShape(slot, slot.showsResource, slot.showsPet)
			end
		end
	end
end

-- Picks which textures this wedge uses. Only ever called with plain facts about the member.
-- A texture given a new sheet has no cell until the next fill, which every caller does next.
function ns.SetShape(slot, showsResource, showsPet)
	local sheet = HealthSheet(slot.pie, showsResource)
	slot.healthWhole:SetTexture(sheet)
	slot.healthClass:SetTexture(sheet)
	slot.pet:SetTexture(PetSheet())
	slot.lookKey = LookKey()
	slot.showsResource = showsResource
	slot.showsPet = showsPet
	slot.powerOutside = showsResource and PowerOutside(slot.pie)
	slot.fill = showsPet and slot.healthClass or slot.healthWhole
	-- Round the outside the band is swept across the member's own arc, so a pet's share has its own sheet.
	slot.resourceWhole:SetTexture(TEX .. (slot.powerOutside and "sheet_power" or "sheet_resource"))
	slot.resourceClass:SetTexture(TEX .. (slot.powerOutside and "sheet_power_class" or "sheet_resource"))
	slot.resource = showsPet and slot.resourceClass or slot.resourceWhole
	-- A shield growing out from the resource line must not start over the resource.
	local fromMiddle = ShieldFromMiddle()
	local stripes = TEX .. ((fromMiddle and BandOf(slot) > 0) and "ring_stripes" or "disk_stripes")
	slot.shieldWhole:SetTexture(stripes)
	slot.shieldClass:SetTexture(stripes)
	slot.shield = showsPet and slot.shieldClass or slot.shieldWhole
	AimShield(slot, fromMiddle)
	local band = TEX .. (BandOf(slot) > 0 and "ring_health" or "disk")
	slot.healWhole:SetTexture(band)
	slot.healClass:SetTexture(band)
	slot.heal = showsPet and slot.healClass or slot.healWhole
	AimHeal(slot, DrainsInside())
	SizeBands(slot)
	PlaceRole(slot)
end

-- mode: "live" draws the bands, "flat" one solid wedge, "empty" nothing at all.
function ns.SetMode(slot, mode)
	local live = mode == "live"
	ShowIf(slot.backing, mode ~= "empty")
	ShowIf(slot.healthWhole, live and slot.fill == slot.healthWhole)
	ShowIf(slot.healthClass, live and slot.fill == slot.healthClass)
	ShowIf(slot.pet, live and slot.showsPet)
	ShowIf(slot.resourceWhole, live and slot.showsResource and slot.resource == slot.resourceWhole)
	ShowIf(slot.resourceClass, live and slot.showsResource and slot.resource == slot.resourceClass)
	ShowIf(slot.shieldWhole, live and slot.shield == slot.shieldWhole)
	ShowIf(slot.shieldClass, live and slot.shield == slot.shieldClass)
	ShowIf(slot.healWhole, live and slot.heal == slot.healWhole)
	ShowIf(slot.healClass, live and slot.heal == slot.healClass)
	if not live then ns.SetLowAlpha(slot, 0) end
	slot.mode = mode
end

-- inRange is true, false, or a secret boolean the client won't let Lua read; nil means don't gray.
function ns.SetRange(slot, inRange)
	if inRange == nil then
		slot.range:SetAlpha(0)
	else
		slot.range:SetAlphaFromBoolean(inRange, 0, ns.RANGE_ALPHA)
	end
end

function ns.SetBacking(slot, color, alpha)
	slot.backing:SetVertexColor(color[1], color[2], color[3], alpha)
end

-- max and amount may be secret, so these only pass them along. SetAlpha clamps to 0-1, which makes
-- any real shield opaque and no shield invisible without ever comparing the number.
function ns.SetShield(slot, max, amount)
	local c = ns.db.shieldColor
	slot.shield:SetVertexColor(c[1], c[2], c[3], ns.SHIELD_ALPHA)
	slot.shield:SetAlpha(amount)
	for _, bar in pairs(slot.shieldBars) do
		bar:SetMinMaxValues(0, max)
		bar:SetValue(amount)
	end
end

-- Both answers may be secret booleans, which only SetAlphaFromBoolean can use. Never test them in Lua.
function ns.SetTargetOutline(slot, onMember, onPet)
	for _, part in ipairs(slot.targetParts) do part:SetAlphaFromBoolean(onMember, 1, 0) end
	for _, part in ipairs(slot.petTargetParts) do part:SetAlphaFromBoolean(onPet, 1, 0) end
end

-- Both may be secret where the game hides who is who. The texture accepts a secret path, and the
-- flag must never be tested in Lua.
function ns.SetRole(slot, texture, show)
	slot.role:SetTexture(texture)
	slot.role:SetAlphaFromBoolean(show, 1, 0)
end

-- The white copy of the symbol that takes the debuff's color. Same secret rules as SetRole.
function ns.SetRoleTint(slot, texture, show)
	slot.roleTint:SetTexture(texture)
	slot.roleTint:SetAlphaFromBoolean(show, 1, 0)
end

-- Every value may be secret, so each goes straight to a call that accepts one. The seconds and the
-- minutes are both always set; their alphas decide which one shows.
function ns.SetDispel(slot, r, g, b, glow, seconds, secondsAlpha, minutes, minutesAlpha)
	slot.roleTint:SetVertexColor(r, g, b)
	slot.roleGlow:SetVertexColor(r, g, b)
	slot.roleGlow:SetAlpha(glow)
	slot.roleTimer:SetFormattedText("%.0f", seconds)
	slot.roleTimer:SetAlpha(secondsAlpha)
	slot.roleMinutes:SetFormattedText("%.0fm", minutes)
	slot.roleMinutes:SetAlpha(minutesAlpha)
end

-- icon and charges may be secret: the texture and the font string take them as they are.
-- onPet moves it to the pet's slice.
function ns.SetMending(slot, icon, charges, onPet)
	onPet = onPet == true
	if slot.mendingOnPet ~= onPet then
		slot.mendingOnPet = onPet
		PlaceMending(slot)
	end
	local c = ns.db.mendingColor
	slot.mending:SetTexture(icon)
	slot.mending:SetVertexColor(c[1], c[2], c[3])
	slot.mendingCount:SetText(charges)
	if not slot.mendingShown then
		slot.mendingShown = true
		slot.mending:SetAlpha(1)
		slot.mendingCount:SetAlpha(1)
	end
end

-- Asked of every wedge at every look, so it does nothing where there is nothing to clear.
function ns.ClearMending(slot)
	if slot.mendingShown == false then return end
	slot.mendingShown = false
	slot.mending:SetAlpha(0)
	slot.mendingCount:SetAlpha(0)
end

-- The debuff's own picture over the symbol. icon may be secret: the texture takes it as it is.
-- id is the aura's plain ID, so the same debuff isn't handed to the texture again at every look.
function ns.SetDebuffIcon(slot, icon, id)
	if id == nil or slot.debuffID ~= id then
		slot.debuff:SetTexture(icon)
		slot.debuffID = id
	end
	slot.debuff:SetAlpha(1)
end

function ns.ClearDebuffIcon(slot)
	slot.debuff:SetAlpha(0)
	slot.debuffID = nil
end

function ns.ClearDispel(slot)
	ns.ClearDebuffIcon(slot)
	slot.roleTint:SetAlpha(0)
	slot.roleGlow:SetAlpha(0)
	slot.roleTimer:SetAlpha(0)
	slot.roleMinutes:SetAlpha(0)
end

-- Every number may be secret, so they are only passed along. room is the health that is missing
-- (or max again, on a client that won't say): draining from the inside out, a heal bar is as long
-- as the missing health, so the heal is measured against that and stops when the wedge is full.
function ns.SetHeal(slot, max, health, amount, room)
	local c = ns.db.healColor
	slot.heal:SetVertexColor(c[1], c[2], c[3], ns.HEAL_ALPHA)
	slot.heal:SetAlpha(amount)
	local healMax = max
	if slot.healInside then healMax = room end
	for _, chain in pairs(slot.healChains) do
		chain.health:SetMinMaxValues(0, max)
		chain.health:SetValue(health)
		chain.heal:SetMinMaxValues(0, healMax)
		chain.heal:SetValue(amount)
	end
end

-- alpha may be secret, so this passes it along and never looks at it.
function ns.SetLowAlpha(slot, alpha)
	slot.lowArc:SetAlpha(alpha)
	slot.lowLeft:SetAlpha(alpha)
	slot.lowRight:SetAlpha(alpha)
end

function ns.TintLowOutlines(r, g, b)
	for _, slot in ipairs(ns.slots) do
		slot.lowArc:SetVertexColor(r, g, b)
		slot.lowLeft:SetVertexColor(r, g, b)
		slot.lowRight:SetVertexColor(r, g, b)
	end
end

-- ---- Moving in combat --------------------------------------------------------------------------

-- The secure snippets read this, so it can only change out of combat.
function ns.SyncMoveSetting()
	if InCombatLockdown() then
		ns.moveSettingPending = true
		return
	end
	ns.moveSettingPending = false
	local on = ns.db.moveInCombat and true or false
	if anchor:GetAttribute("moveincombat") ~= on then anchor:SetAttribute("moveincombat", on) end
end

-- Called just before combat locks the frames, and once it ends. While moving in combat is on, the hover
-- areas give up drags for the fight so the release reaches their snippets.
function ns.SetCombatDrag(fighting)
	local off = fighting and anchor:GetAttribute("moveincombat")
	for _, pie in ipairs(ns.pies) do
		for _, button in ipairs(pie.hitButtons) do
			if off then button:RegisterForDrag() else button:RegisterForDrag("LeftButton") end
		end
	end
end

-- In combat the pies can't follow the cursor, so faint discs do, showing where they will land. They
-- appear once the cursor has travelled as far as the snippets need to treat the press as a move.
local ghost

local function CursorXY()
	local x, y = GetCursorPosition()
	local scale = anchor:GetEffectiveScale()
	return x / scale, y / scale
end

local function FollowCursor(self)
	if not IsMouseButtonDown("LeftButton") then
		ns.StopGhost()
		return
	end
	local x, y = CursorXY()
	if not self.moved then
		local dx, dy = x - self.startX, y - self.startY
		if dx * dx + dy * dy < 25 then return end
		self.moved = true
		self:SetAlpha(1)
	end
	self:ClearAllPoints()
	self:SetPoint("BOTTOMLEFT", UIParent, "BOTTOMLEFT", x - self.grabX, y - self.grabY)
end

function ns.StartGhost()
	local left, bottom, width, height = anchor:GetRect()
	if not left then return false end
	if not ghost then
		ghost = CreateFrame("Frame", nil, UIParent)
		ghost:SetClampedToScreen(true)
		ghost:SetFrameStrata("HIGH")
		ghost:SetScript("OnUpdate", FollowCursor)
		ghost.discs = {}
	end
	local x, y = CursorXY()
	ghost.startX, ghost.startY = x, y
	ghost.grabX, ghost.grabY = x - left, y - bottom
	ghost.moved = false
	ghost:SetAlpha(0)
	ghost:ClearAllPoints()
	ghost:SetPoint("BOTTOMLEFT", UIParent, "BOTTOMLEFT", left, bottom)
	ghost:SetSize(width, height)
	for n, pie in ipairs(ns.shownPies) do
		local disc = ghost.discs[n]
		if not disc then
			disc = ghost:CreateTexture(nil, "ARTWORK")
			disc:SetTexture(TEX .. "disk")
			disc:SetVertexColor(1, 1, 1, 0.3)
			ghost.discs[n] = disc
		end
		local l, b, w, h = pie.root:GetRect()
		disc:ClearAllPoints()
		disc:SetPoint("BOTTOMLEFT", ghost, "BOTTOMLEFT", l - left, b - bottom)
		disc:SetSize(w, h)
		disc:Show()
	end
	for n = #ns.shownPies + 1, #ghost.discs do ghost.discs[n]:Hide() end
	ghost:Show()
	return true
end

function ns.StopGhost()
	if ghost and ghost:IsShown() then
		ghost:Hide()
		-- The snippet has moved the pies by now, or left them if the press was a click; either way
		-- what is there gets saved when combat ends.
		if ghost.moved then ns.positionUnsaved = true end
	end
end
