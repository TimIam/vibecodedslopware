// Numbers and names of the Open Blue. Pure data and rules: tools/sea-sim.mjs runs this in node.
export const MATS = { wood: { name: 'Timber', price: 90 }, metal: { name: 'Metal', price: 130 }, cloth: { name: 'Canvas', price: 110 }, plastic: { name: 'Plastic', price: 100 } };

// Hull stages in order. `need` = modules that must be fitted before the next hull can be laid down.
export const HULLS = [
  { id: 'raft', name: 'Raft', title: 'Lashed Raft', speed: 6.5, need: [], cost: {}, blurb: 'Six logs and a great deal of trust.' },
  { id: 'deck', name: 'Decked Boat', title: 'Decked Drifter', speed: 7.5, need: ['sail', 'livewell'], cost: { money: 1250, wood: 14, plastic: 5 }, blurb: 'A real deck, real rails, and the first dry socks in weeks.' },
  { id: 'sloop', name: 'Sloop', title: 'Bluewater Sloop', speed: 10, need: ['rod_holders', 'galley'], cost: { money: 3300, wood: 24, metal: 8, cloth: 12 }, blurb: 'She leans, she sings, she goes where you point her.' },
  { id: 'trawler_own', name: 'Trawler', title: 'Deep-Sea Trawler', speed: 11.5, need: ['engine', 'fish_finder', 'cabin'], cost: { money: 4200, wood: 28, metal: 28, cloth: 6, plastic: 8 }, blurb: 'Steel, diesel and a wheelhouse with your name on it.' },
  { id: 'flagship', name: 'Flagship', title: 'Flagship', speed: 14, need: ['engine2', 'cold_hold', 'crane'], cost: { money: 7500, wood: 44, metal: 38, cloth: 18, plastic: 14 }, blurb: 'You washed ashore with nothing. Look at you.' },
];
export const HULL_INDEX = Object.fromEntries(HULLS.map((h, i) => [h.id, i]));

// at = first hull that can carry it
const m = (id, name, at, cost, perk) => ({ id, name, at, cost, perk });
export const MODULES = [
  m('sail', 'Sail', 0, { money: 250, wood: 6, cloth: 5 }, 'Two metres a second faster'),
  m('livewell', 'Livewell', 0, { money: 400, wood: 4, plastic: 5 }, '16 more spaces in the cooler'),
  m('lanterns', 'Lanterns', 0, { money: 350, metal: 3, cloth: 2 }, 'Fish come to the light: bites 10% sooner'),
  m('rod_holders', 'Rod Holders', 1, { money: 650, wood: 4, metal: 5 }, 'Lines fish by themselves over a fishing ground'),
  m('galley', 'Galley', 1, { money: 850, wood: 7, metal: 6 }, 'Hunger falls half as fast'),
  m('outriggers', 'Outriggers', 1, { money: 1350, wood: 5, metal: 8 }, 'Better odds of rare fish on every ground'),
  m('engine', 'Diesel Engine', 2, { money: 1600, metal: 16, plastic: 6 }, 'Three metres a second faster'),
  m('fish_finder', 'Fish Finder', 2, { money: 1200, metal: 8, plastic: 9 }, 'Shows every ground, and calls out feeding frenzies'),
  m('cabin', 'Cabin', 2, { money: 1400, wood: 20, cloth: 8 }, 'Sleep through a passage: wake up at your chart mark'),
  m('fighting_chair', 'Fighting Chair', 3, { money: 1800, wood: 8, metal: 12, cloth: 6 }, 'Hold bigger fish without breaking the line'),
  m('cold_hold', 'Cold Hold', 3, { money: 1800, wood: 10, metal: 16, plastic: 14 }, '30 more spaces in the cooler'),
  m('crane', 'Salvage Crane', 3, { money: 2000, wood: 6, metal: 18 }, 'Lifts flotsam aboard as you sail past'),
  m('engine2', 'Second Engine', 3, { money: 2000, metal: 20, plastic: 10 }, 'Three metres a second faster again'),
  m('trophy_mast', 'Trophy Mast', 4, { money: 1800, wood: 14, cloth: 12 }, 'Harbours pay 10% more for a famous catch'),
  m('figurehead', 'Figurehead', 4, { money: 2150, wood: 20, metal: 8 }, 'Pure pride. Also one metre a second'),
];
export const MODULE_BY_ID = Object.fromEntries(MODULES.map(x => [x.id, x]));

export const hullOf = d => HULLS[Math.max(0, HULL_INDEX[d.boat] ?? 0)];
export const nextHull = d => HULLS[(HULL_INDEX[d.boat] ?? 0) + 1] || null;
export function topSpeed(d) { const h = d.modules.includes.bind(d.modules); return hullOf(d).speed + (h('sail') ? 2 : 0) + (h('engine') ? 3 : 0) + (h('engine2') ? 3 : 0) + (h('figurehead') ? 1 : 0); }
export function lacking(d, cost) { const out = {}; for (const [k, n] of Object.entries(cost)) { const have = k === 'money' ? d.money : d.materials[k]; if (have < n) out[k] = n - have; } return out; }
export const canPay = (d, cost) => !Object.keys(lacking(d, cost)).length;
// what the ship is working toward: fittings the next hull asks for, then the hull, then the rest
export function nextGoal(d) {
  const nh = nextHull(d), at = HULL_INDEX[d.boat] ?? 0;
  if (nh) { const q = nh.need.find(id => !d.modules.includes(id)); if (q) return { type: 'module', ...MODULE_BY_ID[q] }; return { type: 'hull', ...nh }; }
  const rest = MODULES.find(x => x.at <= at && !d.modules.includes(x.id)); return rest ? { type: 'module', ...rest } : null;
}
export function status(d, thing) { // why it cannot be bought yet, in words; '' when it can
  if (thing.type === 'hull') { const miss = thing.need.filter(id => !d.modules.includes(id)); if (miss.length) return `Fit the ${miss.map(i => MODULE_BY_ID[i].name).join(' and the ')} first`; }
  else if (thing.at > (HULL_INDEX[d.boat] ?? 0)) return `Needs the ${HULLS[thing.at].name}`;
  return canPay(d, thing.cost) ? '' : 'Not enough yet';
}

// The chart. x/z in metres from the middle of the Open Blue; isles face the middle.
export const ISLES = [
  { id: 'castaway', x: -330, z: -430 }, { id: 'mangrove', x: -590, z: 20 }, { id: 'frostfang', x: -230, z: 620 }, { id: 'lantern', x: 400, z: 500 }, { id: 'ember', x: 600, z: -170 },
];
export const LANDMARKS = [
  { kind: 'wreck', x: -205, z: 165, yaw: 0.9 }, { kind: 'arch', x: 75, z: 345, yaw: 0.25 }, { kind: 'lighthouse', x: 130, z: -330, yaw: 2.6 },
];
// Fishing grounds: `favour` multiplies the odds of a species, `luck` adds to bait luck, `known` = on the chart without a fish finder.
export const GROUNDS = [
  { id: 'silver', name: 'Silver Run', x: 105, z: 95, r: 48, luck: 0.05, known: true, favour: { flying_fish: 2, skipjack: 2.6 }, blurb: 'Skipjack chasing flying fish. Busy, quick, honest money.' },
  { id: 'wreck', name: 'Broken Mast', x: -172, z: 142, r: 46, luck: 0.12, known: true, favour: { giant_grouper: 4.5 }, blurb: 'Something large has moved into the wreck.' },
  { id: 'moon', name: 'Moon Deep', x: 250, z: -110, r: 50, luck: 0.15, known: true, favour: { opah: 4.5, ocean_sunfish: 1.6 }, blurb: 'Red moons rise from the dark here.' },
  { id: 'drowsy', name: 'Drowsy Shelf', x: -150, z: -235, r: 50, luck: 0.18, known: false, favour: { ocean_sunfish: 5 }, blurb: 'Ocean sunfish, lying about on their sides.' },
  { id: 'keel', name: 'Keel-Scratch Arch', x: 100, z: 308, r: 46, luck: 0.22, known: false, favour: { mako_shark: 5 }, blurb: 'Makos patrol the arch. Keep your fingers aboard.' },
  { id: 'ledge', name: 'Lantern Ledge', x: 415, z: 190, r: 50, luck: 0.26, known: false, favour: { swordfish: 5 }, blurb: 'A cliff under the water. Swordfish climb it.' },
  { id: 'road', name: 'The Old Road', x: -440, z: 340, r: 52, luck: 0.32, known: false, favour: { bluefin_tuna: 9, skipjack: 1.4 }, blurb: 'Bluefin have used this road for ten thousand years.' },
];
