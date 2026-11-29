-- Keep It Real: which WoW Forever dungeon bosses drop Tarnished Undermine Reals, and how many.
--
-- Taken from Method.gg's "Tarnished Undermine Reals in WoW Forever" guide (27 Nov 2026), which calls itself a work in
-- progress. Bosses it lists as dropping none are left out. A count of nil means the guide marks the boss
-- "Unconfirmed" (shown as "?"). The addon does not rely on this list to notice a drop: any boss it sees you get Reals
-- from is recorded, and one that is not here is learned and added under its dungeon.
local _, ns = ...

ns.CURRENCY_ID = 3469          -- wowhead.com/forever/currency=3469; the name is checked too, in case it differs
ns.CURRENCY_NAME = "Tarnished Undermine Real"

-- key: saved with each loot, so never rename one
-- map: the instance ID GetInstanceInfo() gives (8th return), where known; names: what GetInstanceInfo() may call it
-- Dungeons that share one instance (Dire Maul's wings, the two halves of Stratholme and of Blackrock Spire) share a map
ns.DUNGEONS = {
  { key = "bmh", name = "Blackmaw Hold", names = { "Blackmaw Hold" }, bosses = {
    { "Impaan the Imprisoner", 1 }, { "Bonesnout the Unbroken", 1 }, { "Withermaw", 1 },
    { "Elder Shaman Bloodmane", 1 }, { "Blackmaw Behemoth", 1 }, { "Unbound Spirit", 1 }, { "Varrox Bleakhoof", 1 },
  } },
  { key = "brd", name = "Blackrock Depths", map = 230, names = { "Blackrock Depths" }, bosses = {
    { "Fineous Darkvire", 1 }, { "Lord Incendius", 1 }, { "Bael'Gar", 1 }, { "General Angerforge", 1 },
    { "Golem Lord Argelmach", 1 }, { "Hurley Blackbreath", 1 }, { "Phalanx", 1 }, { "Ambassador Flamelash", 1 },
    { "The Seven", nil, { "Seven Dwarves", "Doom'rel", "Dope'rel", "Gloom'rel", "Vile'rel", "Hate'rel", "Seeth'rel", "Anger'rel" } },
    { "Magmus", 1 }, { "Emperor Dagran Thaurissan", 2 },
  } },
  { key = "lbrs", name = "Lower Blackrock Spire", map = 229, names = { "Blackrock Spire", "Lower Blackrock Spire" }, bosses = {
    { "Highlord Omokk", 1 }, { "Shadow Hunter Vosh'gajin", 1 }, { "War Master Voone", 1 }, { "Mother Smolderweb", 1 },
    { "Urok Doomhowl", 1 }, { "Quartermaster Zigris", nil }, { "Halycon", 1 }, { "Gizrul the Slavener", 1 },
    { "Overlord Wyrmthalak", 3 },
  } },
  { key = "ubrs", name = "Upper Blackrock Spire", map = 229, names = { "Blackrock Spire", "Upper Blackrock Spire" }, bosses = {
    { "Pyroguard Emberseer", 1 }, { "Solakar Flamewreath", nil }, { "Goraluk Anvilcrack", nil }, { "Gyth", nil },
    { "Warchief Rend Blackhand", 1 }, { "The Beast", 1 }, { "General Drakkisath", 3 },
  } },
  { key = "dme", name = "Dire Maul East", map = 429, names = { "Dire Maul" }, bosses = {
    { "Pusillin", 1 }, { "Zevrim Thornhoof", 1 }, { "Hydrospawn", 1 }, { "Lethtendris", 1 }, { "Alzzin the Wildshaper", 1 },
  } },
  { key = "dmn", name = "Dire Maul North", map = 429, names = { "Dire Maul" }, bosses = {
    { "Guard Mol'dar", nil }, { "Stomper Kreeg", nil }, { "Guard Fengus", nil }, { "Guard Slip'kik", nil },
    { "Captain Kromcrush", nil }, { "Cho'Rush the Observer", nil }, { "King Gordok", 3 },
  } },
  { key = "dmw", name = "Dire Maul West", map = 429, names = { "Dire Maul" }, bosses = {
    { "Tendris Warpwood", 1 }, { "Magister Kalendris", 1 }, { "Illyana Ravenoak", 1 }, { "Immol'thar", 1 },
    { "Prince Tortheldrin", 1 },
  } },
  { key = "scholo", name = "Scholomance", map = 289, names = { "Scholomance" }, bosses = {
    { "Kirtonos the Herald", 1 }, { "Jandice Barov", 1 }, { "Rattlegore", 1 }, { "Marduk Blackpool", 1 }, { "Vectus", 1 },
    { "Ras Frostwhisper", 1 }, { "Instructor Malicia", 1 }, { "Doctor Theolen Krastinov", 1 }, { "Lorekeeper Polkelt", 1 },
    { "The Ravenian", 1 }, { "Lord Alexei Barov", 1 }, { "Lady Illucia Barov", 1 }, { "Darkmaster Gandling", 1 },
  } },
  { key = "shaper", name = "Shaper's Terrace", names = { "Shaper's Terrace" }, bosses = {
    { "Titanosaur", 1 }, { "Venomridge", 1 }, { "Thunderhoof", 1 }, { "Direhorn Matriarch", 1 },
    { "Izha'Rel and Tor'Rel", 1 }, { "Nanaya", 1 },
  } },
  { key = "stratl", name = "Stratholme (Living)", map = 329, names = { "Stratholme" }, bosses = {
    { "The Unforgiven", 1 }, { "Timmy the Cruel", 1 }, { "Malor the Zealous", 1 }, { "Postmaster Malown", 1 },
    { "Ezra Grimm", 1 }, { "Cannon Master Willey", 1 }, { "Archivist Galford", 1 }, { "Balnazzar", nil },
  } },
  { key = "stratu", name = "Stratholme (Undead)", map = 329, names = { "Stratholme" }, bosses = {
    { "Nerub'enkan", 1 }, { "Baroness Anastari", 1 }, { "Maleki the Pallid", 1 }, { "Magistrate Barthilas", 1 },
    { "Ramstein the Gorger", 1 }, { "Baron Rivendare", 2 },
  } },
  { key = "st", name = "Sunken Temple", map = 109, names = { "Sunken Temple", "The Temple of Atal'Hakkar", "Temple of Atal'Hakkar" }, bosses = {
    { "Atal'alarion", 1 }, { "Morphaz & Hazzas", 1 }, { "Jammal'an & Ogom", 1 }, { "Dreamscythe & Weaver", 1 },
    { "Shade of Eranikus", 1 }, { "Avatar of Hakkar", 1 },
  } },
}
