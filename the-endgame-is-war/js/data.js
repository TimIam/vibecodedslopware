// Units, factions, the tech tree, buildings and goods. All the numbers that decide balance are here; tools/sim.mjs measures them.
// ------------------------------------------------------------------ units
// cls: inf, spear, pike, bow, gun, cav, hcav, horsebow, beast, art. size: soldiers at the normal setting. hp/atk/def/arm/dmg: per soldier.
// ap: how much of its damage ignores armour. rng in battle units (a soldier is 6.5 tall). mis: missile damage, rate: seconds between shots.
const U = {}; const unit = (id, name, cls, o) => U[id] = { id, name, cls, size: 48, hp: 10, atk: 20, def: 20, arm: 4, dmg: 5, ap: 0.2, chg: 4, spd: 8.5, run: 16, mor: 50, cost: 300, up: 45, turns: 1, tier: 1, ...o };
unit('levy', 'Levy', 'inf', { atk: 15, def: 15, arm: 1, mor: 36, cost: 170, up: 22, bld: 'muster', lv: 0, txt: 'Farmers with pitchforks. Cheap, brave until something happens.' });
unit('spear', 'Spearmen', 'spear', { atk: 17, def: 25, arm: 5, dmg: 4.5, chg: 2, vsCav: 2.1, mor: 50, cost: 290, up: 40, bld: 'barracks', lv: 1, txt: 'A wall of shields. Holds a line and ruins a cavalry charge.' });
unit('sword', 'Swordsmen', 'inf', { atk: 33, def: 28, arm: 9, dmg: 7, chg: 7, mor: 62, cost: 420, up: 58, bld: 'barracks', lv: 2, tech: 'steel', tier: 2, txt: 'Mail and a good blade. The troops that win the middle.' });
unit('pike', 'Pikemen', 'pike', { atk: 27, def: 32, arm: 6, dmg: 6.5, ap: 0.4, chg: 1, vsCav: 3, spd: 7.5, run: 12, mor: 60, reach: 15, cost: 420, up: 57, bld: 'barracks', lv: 2, tech: 'pikes', tier: 2, txt: 'Eighteen feet of ash. Nothing gets through the front; everything gets round the side.' });
unit('archer', 'Archers', 'bow', { size: 40, hp: 9, atk: 14, def: 13, arm: 2, dmg: 4, mor: 42, rng: 250, mis: 4.0, rate: 4.6, ammo: 26, arc: true, cost: 320, up: 45, bld: 'range', lv: 1, txt: 'Shoot over your own line, set light to nerves, avoid company.' });
unit('crossbow', 'Crossbowmen', 'bow', { size: 40, atk: 16, def: 17, arm: 5, dmg: 4, mor: 48, rng: 235, mis: 7.6, ap: 0.6, rate: 7.4, ammo: 20, cost: 420, up: 56, bld: 'range', lv: 2, tech: 'crossbow', tier: 2, txt: 'Slow to wind, flat to shoot, and not much impressed by armour.' });
unit('gunner', 'Handgunners', 'gun', { size: 40, atk: 16, def: 15, arm: 4, dmg: 4, mor: 50, rng: 200, mis: 13, ap: 0.85, rate: 9.5, ammo: 18, fear: 5, cost: 540, up: 70, bld: 'range', lv: 3, tech: 'handgun', tier: 4, txt: 'Smoke, noise and a ball that ignores whatever you paid for your breastplate.' });
unit('lightcav', 'Outriders', 'cav', { size: 30, hp: 15, atk: 23, def: 20, arm: 4, dmg: 6, chg: 16, spd: 17, run: 40, mor: 50, mass: 2.5, cost: 430, up: 62, bld: 'stables', lv: 1, txt: 'Fast horses. Run down archers, chase the beaten, never stop for spears.' });
unit('horsearcher', 'Horse Archers', 'horsebow', { size: 28, hp: 14, atk: 16, def: 16, arm: 3, dmg: 5, chg: 6, spd: 17, run: 42, mor: 48, mass: 2.3, rng: 190, mis: 4.0, rate: 4.8, ammo: 30, arc: true, cost: 520, up: 72, bld: 'stables', lv: 2, tech: 'horsebow', tier: 2, txt: 'Ride up, shoot, ride away. Loose them on anything slower than they are.' });
unit('knight', 'Knights', 'hcav', { size: 30, hp: 20, atk: 33, def: 27, arm: 12, dmg: 8.5, ap: 0.35, chg: 30, spd: 15, run: 35, mor: 68, mass: 3.4, fear: 3, cost: 840, up: 115, bld: 'stables', lv: 3, tech: 'chivalry', tier: 3, txt: 'The charge is the whole idea. Pull them out and do it again.' });
unit('ram', 'Battering Ram', 'art', { size: 14, eng: 1, kind: 'ram', hp: 14, atk: 12, def: 12, arm: 5, shield: 0.72, spd: 7.5, run: 10, mor: 74, cost: 260, up: 30, bld: 'workshop', lv: 1, tech: 'siege', tier: 2, txt: 'A tree with an opinion about your gate.' });
unit('catapult', 'Catapults', 'art', { size: 15, eng: 3, kind: 'catapult', atk: 10, def: 10, arm: 2, spd: 5, run: 6.5, mor: 46, rng: 560, min: 110, mis: 34, blast: 15, wall: 34, rate: 13, ammo: 22, arc: true, spread: 0.065, cost: 620, up: 80, bld: 'workshop', lv: 1, tech: 'catapult', tier: 3, txt: 'Three engines. Boulders for walls, or for anyone standing in a neat square.' });
unit('trebuchet', 'Trebuchets', 'art', { size: 16, eng: 2, kind: 'trebuchet', atk: 10, def: 10, arm: 2, spd: 3, run: 4, mor: 46, rng: 860, min: 220, mis: 70, blast: 20, wall: 95, rate: 21, ammo: 16, arc: true, spread: 0.055, cost: 820, up: 100, bld: 'workshop', lv: 2, tech: 'trebuchet', tier: 3, txt: 'Two great slings. They take the corner off a castle from the next field.' });
unit('bombard', 'Bombard', 'art', { size: 14, eng: 1, kind: 'bombard', atk: 10, def: 10, arm: 3, spd: 3, run: 4, mor: 48, rng: 700, min: 60, mis: 120, blast: 24, wall: 260, rate: 24, ammo: 14, arc: true, spread: 0.05, fear: 8, cost: 980, up: 115, bld: 'foundry', lv: 1, tech: 'powder', tier: 4, txt: 'One enormous iron mouth. Walls are a suggestion to it.' });
unit('cannon', 'Cannons', 'art', { size: 15, eng: 3, kind: 'cannon', atk: 12, def: 12, arm: 4, spd: 5.5, run: 7.5, mor: 54, rng: 820, min: 20, mis: 40, blast: 7, pierce: 4, wall: 80, rate: 13, ammo: 30, spread: 0.02, fear: 7, cost: 1250, up: 150, bld: 'foundry', lv: 2, tech: 'cannon', tier: 5, txt: 'Three field guns. Round shot goes through the first rank, and the second, and keeps going.' });
// ---- what only one people can raise
unit('halberd', 'Gate Halberdiers', 'spear', { only: 'crown', atk: 29, def: 24, arm: 9, dmg: 8, ap: 0.55, chg: 5, vsCav: 2, mor: 62, cost: 560, up: 74, bld: 'barracks', lv: 2, tech: 'c_gate', tier: 3, txt: 'They held the castle gate the night the beast came. They would like another go.' });
unit('guard', 'King’s Guard', 'inf', { only: 'crown', hp: 13, atk: 36, def: 32, arm: 13, dmg: 10, ap: 0.5, chg: 7, mor: 80, cost: 880, up: 118, bld: 'barracks', lv: 3, tech: 'c_guard', tier: 4, txt: 'Plate, hammers and a job for life. They do not run.' });
unit('risen', 'The Risen', 'inf', { only: 'barrow', size: 56, hp: 8, atk: 16, def: 13, arm: 0, mor: 200, undead: true, cost: 210, up: 20, bld: 'muster', lv: 0, tech: 'b_raise', tier: 2, txt: 'Last year’s armies, up again. They crumble but they never, ever run.' });
unit('graveguard', 'Grave Wardens', 'inf', { only: 'barrow', hp: 13, atk: 33, def: 30, arm: 12, dmg: 9, ap: 0.5, chg: 4, mor: 200, undead: true, fear: 6, spd: 7.5, run: 13, cost: 860, up: 100, bld: 'barracks', lv: 3, tech: 'b_warden', tier: 4, txt: 'They guarded the old kings. Nobody told them the old kings had died.' });
unit('mino', 'Minotaurs', 'beast', { only: 'fen', size: 18, hp: 52, atk: 33, def: 20, arm: 5, dmg: 20, ap: 0.45, chg: 24, spd: 11, run: 27, mor: 72, mass: 5, fear: 9, cost: 840, up: 112, bld: 'barracks', lv: 3, tech: 'f_mino', tier: 3, txt: 'Cousins of the beast that flattened the castle. They are a touch proud of it.' });
unit('powdersteer', 'Powder Steers', 'beast', { only: 'fen', size: 9, hp: 20, atk: 6, def: 8, arm: 0, dmg: 3, chg: 0, spd: 13, run: 36, mor: 200, mass: 3, bomb: 46, blast: 30, wall: 190, oneUse: true, cost: 470, up: 40, bld: 'workshop', lv: 1, tech: 'f_steer', tier: 4, txt: 'A barrel, a fuse and an animal with no idea. Point it at a gate.' });
unit('longbow', 'Greenwood Longbows', 'bow', { only: 'green', size: 44, hp: 10, atk: 20, def: 18, arm: 3, dmg: 5, mor: 56, rng: 315, mis: 5.3, ap: 0.38, rate: 4.5, ammo: 32, arc: true, stealth: true, cost: 560, up: 72, bld: 'range', lv: 2, tech: 'g_longbow', tier: 3, txt: 'They start practising at seven. By twenty they can hit you from the next parish.' });
unit('hounds', 'War Hounds', 'beast', { only: 'green', size: 36, hp: 8, atk: 28, def: 17, arm: 1, dmg: 6.5, chg: 11, spd: 14, run: 38, mor: 50, mass: 1, cost: 260, up: 29, bld: 'stables', lv: 1, tech: 'g_hounds', tier: 2, txt: 'Good dogs, pointed at bad people. Nothing catches a running man faster.' });
unit('wild', 'Wildmen', 'inf', { only: 'green', hp: 14, atk: 39, def: 18, arm: 4, dmg: 9, ap: 0.4, chg: 15, run: 19, mor: 78, stealth: true, fear: 4, cost: 600, up: 74, bld: 'barracks', lv: 2, tech: 'g_wild', tier: 3, txt: 'They live up there on purpose. Out of the trees, axe first.' });
unit('hawks', 'Steppe Hawks', 'horsebow', { only: 'riders', size: 30, hp: 15, atk: 21, def: 20, arm: 4, dmg: 6, chg: 9, spd: 18, run: 46, mor: 60, mass: 2.3, rng: 225, mis: 4.7, ap: 0.35, rate: 4.0, ammo: 38, arc: true, cost: 680, up: 88, bld: 'stables', lv: 2, tech: 'r_hawks', tier: 3, txt: 'Born on a horse, and not about to get off one for you.' });
unit('lancer', 'Long Lances', 'hcav', { only: 'riders', size: 32, hp: 20, atk: 35, def: 23, arm: 9, dmg: 9, ap: 0.4, chg: 38, spd: 17, run: 43, mor: 70, mass: 3.1, fear: 4, cost: 900, up: 118, bld: 'stables', lv: 3, tech: 'r_lance', tier: 4, txt: 'A whole clan, at the gallop, in a line. You hear it first.' });
unit('pavise', 'Pavise Company', 'bow', { only: 'guild', size: 44, hp: 11, atk: 20, def: 26, arm: 10, dmg: 5, mor: 58, rng: 245, mis: 7.4, ap: 0.6, rate: 7.3, ammo: 24, shield: 0.42, cost: 590, up: 72, bld: 'range', lv: 2, tech: 'm_pavise', tier: 3, txt: 'Crossbows behind doors they carry themselves. Arrows mostly hit the door.' });
unit('freelance', 'Free Lances', 'hcav', { only: 'guild', size: 30, hp: 19, atk: 32, def: 30, arm: 13, dmg: 8, ap: 0.35, chg: 26, spd: 15, run: 35, mor: 62, mass: 3.4, cost: 720, up: 150, bld: 'muster', lv: 0, tech: 'm_free', tier: 3, txt: 'Professionals. They will ride anywhere and invoice monthly.' });
unit('militia', 'Town Militia', 'spear', { atk: 15, def: 20, arm: 3, mor: 44, vsCav: 1.6, cost: 0, up: 0, garrison: true, txt: 'The baker, the smith and the smith’s large sons.' });
unit('general', 'General’s Escort', 'hcav', { size: 12, hp: 32, atk: 38, def: 36, arm: 14, dmg: 10, ap: 0.4, chg: 26, spd: 16, run: 38, mor: 90, mass: 3.4, cost: 0, up: 0, lead: true, txt: 'Keep them close to the line: everyone nearby fights better. Lose them and everyone notices.' });
export const UNITS = U, ART = ['ram', 'catapult', 'trebuchet', 'bombard', 'cannon'];

// ------------------------------------------------------------------ goods
export const GOODS = { grain: ['Grain', 26], timber: ['Timber', 30], iron: ['Iron', 40], stone: ['Stone', 32], salt: ['Salt', 34], cloth: ['Cloth', 42], wine: ['Wine', 44], furs: ['Furs', 38], cattle: ['Cattle', 30], horses: ['Horses', 42], silver: ['Silver', 58] };

// ------------------------------------------------------------------ buildings. cost and turns by level; fx by level (added to the town's own numbers)
export const BUILDINGS = {
  farm: { name: 'Farms', lv: ['Ploughland', 'Manor Farms', 'Drained Fields'], cost: [350, 750, 1400], turns: [1, 2, 3], tech: [null, 'rotation', 'mills'], fx: [{ gold: 45, growth: 1 }, { gold: 100, growth: 2 }, { gold: 180, growth: 3 }], txt: 'Income, and more people to tax and recruit.' },
  market: { name: 'Market', lv: ['Market Square', 'Trading House', 'Exchange'], cost: [450, 950, 1900], turns: [1, 2, 3], tech: [null, 'coin', 'banking'], fx: [{ gold: 50, trade: 0.1 }, { gold: 115, trade: 0.2 }, { gold: 210, trade: 0.35 }], txt: 'Income, and every trade pact pays more.' },
  works: { name: 'Works', lv: ['Diggings', 'Workings', 'Great Works'], cost: [400, 850, 1600], turns: [1, 2, 3], tech: [null, 'guilds', 'mills'], fx: [{ good: 1 }, { good: 2.2 }, { good: 3.6 }], txt: 'Multiplies what the land gives: iron, wine, silver and so on.' },
  barracks: { name: 'Barracks', lv: ['Drill Yard', 'Barracks', 'Hall of Arms'], cost: [400, 900, 1700], turns: [1, 2, 3], tech: [null, 'drill', 'muster2'], fx: [{}, { order: 2 }, { order: 4 }], txt: 'Trains spearmen, then swords and pikes, then the best you have.' },
  range: { name: 'Archery Range', lv: ['Butts', 'Archery Range', 'Shooting Gallery'], cost: [400, 850, 1600], turns: [1, 2, 2], tech: [null, 'fletching', 'handgun'], fx: [{}, {}, {}], txt: 'Trains archers, then crossbows, then handgunners.' },
  stables: { name: 'Stables', lv: ['Paddock', 'Stables', 'Tiltyard'], cost: [500, 1000, 1900], turns: [1, 2, 3], tech: [null, 'horsebow', 'chivalry'], fx: [{}, {}, {}], txt: 'Trains outriders, then horse archers, then knights.' },
  workshop: { name: 'Siege Workshop', lv: ['Wheelwrights', 'Siege Workshop'], cost: [700, 1500], turns: [2, 3], tech: ['siege', 'trebuchet'], fx: [{}, {}], min: 'town', txt: 'Builds rams and catapults, then trebuchets.' },
  foundry: { name: 'Foundry', lv: ['Bell Foundry', 'Cannon Foundry'], cost: [1400, 2600], turns: [3, 3], tech: ['powder', 'cannon'], fx: [{}, {}], min: 'town', txt: 'Casts the bombard, then cannons.' },
  walls: { name: 'Walls', lv: ['Palisade', 'Stone Walls'], cost: [600, 1900], turns: [2, 4], tech: [null, 'masonry'], fx: [{ order: 3 }, { order: 6 }], min: 'town', txt: 'A garrison that has to be dug out. Attackers must break the gate or the wall.' },
  chapel: { name: 'Chapel', lv: ['Chapel', 'Abbey'], cost: [350, 900], turns: [1, 2], tech: [null, 'law'], fx: [{ order: 9 }, { order: 17, study: 4 }], txt: 'Keeps people calm, especially newly conquered ones.' },
  school: { name: 'School', lv: ['School', 'College', 'University'], cost: [500, 1100, 2200], turns: [2, 2, 3], tech: [null, 'scribes', 'print'], fx: [{ study: 7 }, { study: 15 }, { study: 27 }], txt: 'Study: faster research.' },
};
export const SLOTS = { city: 8, town: 6, village: 4 };

// ------------------------------------------------------------------ the tech tree. branch, tier, needs, effects
// effects are "key": number, added together (js/campaign.js mod()). Army keys take a class group: all, foot, spear, bow, gun, horse, art, horsebow
export const BRANCH = { war: 'Arms', fire: 'Engines & Fire', land: 'Land & Trade', rule: 'Crown & Law' };
const T = {}; const tech = (id, name, b, tier, need, fx, txt, o = {}) => T[id] = { id, name, b, tier, need, fx, txt, cost: [0, 50, 100, 170, 260, 360][tier], ...o };
tech('drill', 'Drill', 'war', 1, [], { 'mor.foot': 5 }, 'Foot hold longer. Allows the second barracks.');
tech('fletching', 'Fletching', 'war', 1, [], { 'mis.bow': 0.1 }, 'Bows hit 10% harder. Allows the second range.');
tech('steel', 'Good Steel', 'war', 2, ['drill'], { 'atk.foot': 2 }, 'Swordsmen.');
tech('pikes', 'The Pike Square', 'war', 2, ['drill'], { 'def.spear': 2 }, 'Pikemen.');
tech('crossbow', 'Crossbows', 'war', 2, ['fletching'], {}, 'Crossbowmen.');
tech('horsebow', 'Horse Archery', 'war', 2, [], { 'mor.horse': 3 }, 'Horse archers. Allows the second stables.');
tech('muster2', 'Standing Army', 'war', 3, ['steel', 'pikes'], { upkeep: -0.08 }, 'Troops cost 8% less to keep. Allows the third barracks.');
tech('chivalry', 'Chivalry', 'war', 3, ['horsebow', 'steel'], { 'chg.horse': 3 }, 'Knights. Allows the third stables.');
tech('plate', 'Plate Armour', 'war', 4, ['muster2'], { 'arm.foot': 2, 'arm.horse': 2 }, 'Everyone in the line wears more metal.');
tech('tactics', 'Combined Arms', 'war', 5, ['plate', 'chivalry'], { 'mor.all': 8, 'atk.all': 3 }, 'Horse, foot and shot working together at last.');
tech('siege', 'Siegecraft', 'fire', 1, [], { siege: 1 }, 'Rams and the siege workshop. Sieges bite a turn sooner.');
tech('masonry', 'Masonry', 'fire', 2, ['siege'], { 'build': -0.1 }, 'Stone walls for towns. Buildings cost 10% less.');
tech('catapult', 'Catapults', 'fire', 2, ['siege'], {}, 'Catapults.');
tech('trebuchet', 'Counterweights', 'fire', 3, ['catapult', 'masonry'], { 'mis.art': 0.1 }, 'Trebuchets. Engines hit 10% harder.');
tech('powder', 'Black Powder', 'fire', 4, ['trebuchet'], {}, 'The bombard, and the bell foundry to cast it.', { cost: 300 });
tech('handgun', 'Handguns', 'fire', 4, ['crossbow', 'powder'], {}, 'Handgunners. Allows the third range.');
tech('cannon', 'Cannons', 'fire', 5, ['powder'], { 'mis.art': 0.1 }, 'Field cannons. The end of the age of castles.', { cost: 450 });
tech('rotation', 'Crop Rotation', 'land', 1, [], { farm: 0.15 }, 'Farms pay 15% more. Allows the second farm.');
tech('coin', 'Good Coin', 'land', 1, [], { market: 0.15 }, 'Markets pay 15% more. Allows the second market.');
tech('roads', 'Made Roads', 'land', 2, ['rotation'], { move: 3 }, 'Armies march further each turn.');
tech('guilds', 'Craft Guilds', 'land', 2, ['coin'], { good: 0.15 }, 'The land’s goods pay 15% more. Allows the second works.');
tech('mills', 'Mills & Dykes', 'land', 3, ['roads', 'guilds'], { farm: 0.15, good: 0.15 }, 'Farms and goods pay 15% more. Allows the third farm and works.');
tech('banking', 'Banking', 'land', 4, ['mills'], { trade: 0.25, market: 0.2 }, 'Trade pays 25% more. Allows the third market.');
tech('scribes', 'Scribes', 'rule', 1, [], { study: 0.1 }, 'Research 10% faster. Allows the second school.');
tech('law', 'Common Law', 'rule', 2, ['scribes'], { order: 5 }, 'Every town is calmer. Allows the abbey.');
tech('envoys', 'Envoys', 'rule', 2, ['scribes'], { envoy: 15 }, 'Others think better of you. Independent towns can be talked round for less.');
tech('muster3', 'Quartermasters', 'rule', 3, ['law'], { recruit: -0.12 }, 'Recruiting costs 12% less.');
tech('print', 'The Press', 'rule', 4, ['muster3', 'envoys'], { study: 0.2, tax: 0.1 }, 'Research 20% faster, taxes 10% higher. Allows the university.');
tech('crown', 'One Realm', 'rule', 5, ['print'], { tax: 0.15, order: 8 }, 'A kingdom that runs itself. Mostly.');
// ---- four of each people's own
tech('c_gate', 'The Gate Oath', 'war', 3, ['pikes'], { 'def.foot': 1 }, 'Gate Halberdiers.', { only: 'crown' });
tech('c_guard', 'King’s Guard', 'war', 4, ['c_gate', 'muster2'], {}, 'The King’s Guard.', { only: 'crown' });
tech('c_rebuild', 'Rebuild the Castle', 'rule', 2, ['scribes'], { build: -0.15, order: 4 }, 'Everything is built 15% cheaper. The King points at things.', { only: 'crown' });
tech('c_foundry', 'Royal Foundry', 'fire', 5, ['powder'], { 'mis.art': 0.2, 'rate.art': 0.1 }, 'Engines hit 20% harder and load 10% faster.', { only: 'crown' });
tech('b_raise', 'Turn the Soil', 'war', 2, ['drill'], { raise: 0.1 }, 'The Risen. After a win, a tenth of your fallen get back up.', { only: 'barrow' });
tech('b_warden', 'Wake the Wardens', 'war', 4, ['b_raise', 'muster2'], {}, 'Grave Wardens.', { only: 'barrow' });
tech('b_toll', 'The Ferryman’s Toll', 'land', 3, ['coin'], { tax: 0.12, upkeep: -0.06 }, 'Taxes rise 12%: nobody is excused any more. Upkeep falls 6%.', { only: 'barrow' });
tech('b_dread', 'Dread', 'rule', 4, ['law'], { dread: 5, order: 6 }, 'Enemies near your troops lose heart faster.', { only: 'barrow' });
tech('f_steer', 'Powder Steers', 'fire', 3, ['siege'], {}, 'Powder Steers. Nobody asked the steers.', { only: 'fen' });
tech('f_mino', 'The Big Cousins', 'war', 3, ['steel'], {}, 'Minotaurs.', { only: 'fen' });
tech('f_marsh', 'Marsh Ways', 'land', 2, ['rotation'], { fenmove: 1, farm: 0.15 }, 'Fen and forest no longer slow your armies. Farms pay 15% more.', { only: 'fen' });
tech('f_herd', 'The Great Herd', 'war', 5, ['f_mino', 'chivalry'], { 'chg.horse': 6, 'mor.horse': 8, 'chg.beast': 8 }, 'Everything with horns charges much harder.', { only: 'fen' });
tech('g_hounds', 'Hound Masters', 'war', 2, ['fletching'], {}, 'War Hounds.', { only: 'green' });
tech('g_longbow', 'The Longbow', 'war', 3, ['g_hounds'], {}, 'Greenwood Longbows.', { only: 'green' });
tech('g_wild', 'Call the Wildmen', 'war', 3, ['steel'], { 'chg.foot': 2 }, 'Wildmen.', { only: 'green' });
tech('g_charter', 'Forest Charter', 'rule', 4, ['law'], { order: 8, good: 0.2, 'rng.bow': 0.08 }, 'Calm towns, richer woods, and bows that reach 8% further.', { only: 'green' });
tech('r_hawks', 'Steppe Hawks', 'war', 3, ['horsebow'], {}, 'Steppe Hawks.', { only: 'riders' });
tech('r_lance', 'The Long Lance', 'war', 4, ['r_hawks', 'chivalry'], {}, 'Long Lances.', { only: 'riders' });
tech('r_remount', 'Remounts', 'land', 2, ['rotation'], { move: 4, 'run.horse': 0.05 }, 'Armies march much further, and horses gallop faster.', { only: 'riders' });
tech('r_khan', 'The Gathering', 'rule', 4, ['envoys'], { recruit: -0.12, 'mor.horse': 6 }, 'Every clan sends riders: troops cost 12% less.', { only: 'riders' });
tech('m_pavise', 'The Pavise', 'war', 3, ['crossbow'], {}, 'The Pavise Company.', { only: 'guild' });
tech('m_free', 'Letters of Marque', 'rule', 3, ['envoys'], {}, 'Free Lances, hired in any town you hold.', { only: 'guild' });
tech('m_ledger', 'Double-Entry', 'land', 2, ['coin'], { market: 0.1, trade: 0.1 }, 'Markets and trade both pay 10% more.', { only: 'guild' });
tech('m_arsenal', 'The Arsenal', 'fire', 5, ['handgun'], { 'rate.gun': 0.15, 'mis.gun': 0.12, recruit: -0.06 }, 'Handguns load 15% faster and hit 12% harder.', { only: 'guild' });
export const TECHS = T;

// ------------------------------------------------------------------ the six peoples
// look: unit id -> soldier model. trait effects use the same keys as techs.
const MEN = { levy: 'levy', spear: 'spear', sword: 'sword', pike: 'pike', archer: 'archer', crossbow: 'crossbow', gunner: 'gunner', lightcav: 'lightcav', horsearcher: 'horsearcher', knight: 'knight', general: 'captain', crew: 'crew', militia: 'spear', halberd: 'halberd', guard: 'guard', longbow: 'longbow', hounds: 'houndman', wild: 'wild', hawks: 'horsearcher', lancer: 'knight', pavise: 'crossbow', freelance: 'captain', mino: 'f_mino', powdersteer: 'f_bomb', risen: 'b_levy', graveguard: 'b_guard' };
const BONE = { ...MEN, levy: 'b_levy', spear: 'b_spear', sword: 'b_sword', pike: 'b_pike', archer: 'b_archer', crossbow: 'b_crossbow', gunner: 'b_gunner', lightcav: 'b_lightcav', horsearcher: 'b_horsearcher', knight: 'b_knight', general: 'b_general', crew: 'b_archer', militia: 'b_spear' };
const FEN = { ...MEN, lightcav: 'f_lightcav', horsearcher: 'f_horsearcher', knight: 'f_knight', general: 'f_knight' };
export const FACTIONS = {
  crown: { id: 'crown', name: 'The Crown', short: 'Crown', adj: 'royal', c1: '#2c4f9e', c2: '#d9b04a', look: { ...MEN, general: 'general' }, cap: 'kingsrest', leader: 'the King', start: ['general', 'spear', 'spear', 'archer', 'lightcav', 'levy'], trait: 'Divine Right', fx: { order: 6, 'mor.foot': 3 }, traitTxt: 'Towns are calmer and foot soldiers steadier. People still bow, out of habit.', txt: 'The beast flattened his castle. Everyone stopped paying rent the same afternoon. The King would like a word with all of them.', hard: 'Central, surrounded, solid', names: ['Sir Aldous', 'Lady Maren', 'Sir Corwin', 'Dame Isolde', 'Sir Percival Tuck', 'Lady Ansel', 'Sir Hob', 'Dame Orla'] },
  barrow: { id: 'barrow', name: 'The Barrow Court', short: 'Barrow', adj: 'barrow', c1: '#6a3f78', c2: '#a9c26a', look: BONE, cap: 'barrowmere', leader: 'the Bone King', start: ['general', 'levy', 'spear', 'spear', 'archer', 'sword'], trait: 'Long Dead', fx: { upkeep: -0.16, 'mor.all': 6, growth: -1 }, traitTxt: 'Troops cost 16% less to keep and are harder to frighten. Towns grow slowly, for obvious reasons.', txt: 'They had this kingdom first. They have waited eight hundred years for everyone else to make a mess of it.', hard: 'Slow, cheap, never runs', names: ['Lord Femur', 'Lady Ashgrave', 'Old Vertebrand', 'The Pale Steward', 'Countess Marrow', 'Lord Ossian', 'Dame Cairn', 'Sir Tibald'] },
  fen: { id: 'fen', name: 'The Fen Herd', short: 'Herd', adj: 'fen', c1: '#7a4a26', c2: '#d8c08a', look: FEN, cap: 'moorsedge', leader: 'the Herdmother', start: ['general', 'levy', 'levy', 'spear', 'lightcav', 'lightcav'], trait: 'Cattle Country', fx: { farm: 0.35, 'chg.horse': 3, order: 3 }, traitTxt: 'Farms pay 35% more, towns are a little calmer and mounted charges hit harder. The mounts have horns.', txt: 'The beast that broke the castle was one of theirs. It had been a long day. Now the whole herd is up, and it turns out there is a lot of it.', hard: 'Big hits, soft belly', names: ['Mother Udderby', 'Big Hesper', 'Drover Kell', 'Old Brisket', 'Marl Oxley', 'Ma Tussock', 'Long Bram', 'Hettie Byre'] },
  green: { id: 'green', name: 'The Greenwood', short: 'Greenwood', adj: 'greenwood', c1: '#3f6b2f', c2: '#c8a24a', look: { ...MEN, levy: 'levy' }, cap: 'hollowoak', leader: 'the Elder', start: ['general', 'archer', 'archer', 'spear', 'spear', 'levy'], trait: 'Woodcraft', fx: { 'mis.bow': 0.08, woodmove: 1, good: 0.35, recruit: -0.06 }, traitTxt: 'Bows hit 8% harder, forests do not slow your armies, and the land’s goods pay 35% more.', txt: 'Nobody has collected taxes in the Greenwood for a generation. The last collector is believed to be doing very well up there.', hard: 'Wins at a distance', names: ['Rowan Thatch', 'Widow Bracken', 'Jack Alder', 'Sorrel Finch', 'The Elder Yew', 'Nan Hazel', 'Tam Birch', 'Wren Oakley'] },
  guild: { id: 'guild', name: 'The Free Guilds', short: 'Guilds', adj: 'guild', c1: '#a8392f', c2: '#e6dcc2', look: MEN, cap: 'tallgate', leader: 'the Treasurer', start: ['general', 'spear', 'spear', 'archer', 'crossbow', 'levy'], trait: 'Good Credit', fx: { trade: 0.1, envoy: 5 }, traitTxt: 'Trade pays 10% more, and neighbours start out friendlier.', txt: 'They lent the King the money for the castle. They would like it back, or failing that, the kingdom.', hard: 'Rich, patient, hires help', names: ['Master Pennywhistle', 'Dame Florin', 'Captain Vesper', 'Aldo Ledger', 'Signora Tally', 'Master Crispin', 'Captain Roche', 'Dame Ducat'] },
  riders: { id: 'riders', name: 'The Long Riders', short: 'Riders', adj: 'rider', c1: '#c9963a', c2: '#5a2f22', look: MEN, cap: 'longsaddle', leader: 'the Great Rider', start: ['general', 'lightcav', 'lightcav', 'horsearcher', 'levy', 'levy'], trait: 'Born in the Saddle', fx: { move: 3, horsecost: -0.2, horseup: -0.2, farm: 0.25 }, traitTxt: 'Armies march further, mounted troops cost 20% less to raise and keep, and grazing pays 25% more.', txt: 'They came for the grass. They stayed because nobody down here can turn round quickly.', hard: 'Fast, sharp, hates walls', names: ['Temur Graymane', 'Saran Windward', 'Old Barley', 'Juna Stirrup', 'Khal the Early', 'Mira Longstride', 'Dashi Roan', 'Ulla Farreach'] },
};
export const FREE = { id: null, name: 'Independent', short: 'Free', c1: '#8b8678', c2: '#d8d0bc', look: MEN, adj: 'free', fx: {} };
export const fac = id => FACTIONS[id] || FREE;
export const TRAITS = { bold: ['Bold', { 'atk.all': 2 }], steady: ['Steady', { 'mor.all': 6 }], swift: ['Swift', { move: 3 }], horse: ['Horse master', { 'chg.horse': 5 }], shot: ['Marksman', { 'mis.bow': 0.1, 'mis.gun': 0.1 }], siege: ['Engineer', { 'mis.art': 0.2, siege: 1 }], thrifty: ['Thrifty', { armyupkeep: -0.1 }], cruel: ['Feared', { dread: 4 }] };
export const KINDPOP = { city: [3200, 9000], town: [1700, 5200], village: [700, 2400] };
export const TAX = [['Low', 0.75, 9], ['Fair', 1, 0], ['High', 1.28, -11]];
export const LEVELS = [['Easy', { ai: 0.8, aiFight: 0.85 }], ['Normal', { ai: 1, aiFight: 1 }], ['Hard', { ai: 1.25, aiFight: 1.12 }]];
// how good a company is for its money, measured by tools/duels.sh (1 = fair). Used when a battle is settled on paper.
export const FORM = { levy: 0.85, spear: 1.05, sword: 1.1, pike: 1.15, archer: 0.92, crossbow: 0.95, gunner: 1.08, lightcav: 0.88, horsearcher: 1.03, knight: 1.02, ram: 0.5, catapult: 0.95, trebuchet: 0.8, bombard: 0.85, cannon: 1.05, halberd: 1.14, guard: 1.24, risen: 1.06, graveguard: 1.16, mino: 1.12, powdersteer: 0.9, longbow: 1.04, hounds: 0.9, wild: 1.05, hawks: 1.1, lancer: 1.06, pavise: 1.18, freelance: 1, militia: 1, general: 1 };
// which effect groups a unit listens to
export const groupsOf = u => ({ inf: ['foot'], spear: ['foot', 'spear'], pike: ['foot', 'spear'], bow: ['bow'], gun: ['gun'], cav: ['horse'], hcav: ['horse'], horsebow: ['horse', 'bow'], beast: ['beast'], art: ['art'] })[u.cls];
// a unit's numbers once its people's learning, its general and its years are counted
export function tuned(id, fx = {}, xp = 0) {
  const u = U[id], g = ['all', ...groupsOf(u)], s = k => g.reduce((a, q) => a + (fx[k + '.' + q] || 0), 0), o = { ...u };
  o.atk += s('atk') + xp * 1.5; o.def += s('def') + xp * 1.5; o.arm += s('arm'); o.mor += s('mor') + xp * 3; o.chg += s('chg'); o.run *= 1 + s('run');
  if (o.mis) o.mis *= 1 + s('mis') + xp * 0.03; if (o.rng) o.rng *= 1 + s('rng'); if (o.rate) o.rate /= 1 + s('rate'); o.fear = (o.fear || 0) + (fx.dread || 0); return o;
}
