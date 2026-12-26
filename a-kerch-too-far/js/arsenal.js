// Weapon data. Masses, sizes, speeds and warheads are rounded published figures; hp, rcs, noise and start points are game values.
// type: boat | sub | wing (cruise missiles, propeller drones) | ballistic | quad
export const ARSENAL = {
  seababy: { name: "Sea Baby", type: "boat", tag: "SBU naval drone", mass: 3000, L: 6, B: 2, H: 1.1, vmax: 25, thrust: 11500, turn: 0.32, W: 850, hp: 90, rcs: 0.6, start: 2300,
    text: "Six metres, about 49 knots, up to 850 kg of explosive. Heavy enough to hurt a pier, and heavy enough to tear a light boom." },
  magura: { name: "Magura V5", type: "boat", tag: "HUR naval drone", mass: 1000, L: 5.5, B: 1.5, H: 0.8, vmax: 21.6, thrust: 5200, turn: 0.5, W: 320, hp: 36, rcs: 0.3, start: 2300,
    text: "42 knots, 320 kg. Too light to trouble a pier alone. Blow one up on the boom and the next boat has a gap." },
  sub: { name: "Sub Sea Baby", type: "sub", tag: "underwater drone", mass: 4200, L: 7, B: 1.2, H: 1.2, vmax: 6, thrust: 5200, turn: 0.16, W: 1000, hp: 30, rcs: 0, start: 1000,
    text: "Slow and nearly blind, but it can pass under the nets. Speed makes noise. Published details are thin, so its size, speed and charge are guesses." },
  storm: { name: "Storm Shadow", type: "wing", tag: "air-launched cruise missile", mass: 1230, S: 1.6, span: 3, L: 5.1, B: 0.6, cla: 5.2, cd0: 0.035, k: 0.09, vmax: 275, v0: 265, nmax: 5, bank: 1.25, W: 450, hp: 10, rcs: 0.03, h0: 45, start: 12000,
    text: "Mach 0.8, 450 kg warhead, low radar signature. Keep it low until the last kilometre." },
  neptune: { name: "Neptune", type: "wing", tag: "sea-skimming missile", mass: 780, S: 0.9, span: 1.3, L: 5, B: 0.38, cla: 5, cd0: 0.045, k: 0.1, vmax: 250, v0: 245, nmax: 6, bank: 1.25, W: 150, hp: 9, rcs: 0.1, h0: 12, start: 12000,
    text: "900 km/h a few metres off the waves, where radar struggles. 150 kg warhead." },
  flamingo: { name: "FP-5 Flamingo", type: "wing", tag: "heavy cruise missile", mass: 4800, S: 5.4, span: 6, L: 12, B: 1, cla: 5, cd0: 0.034, k: 0.07, vmax: 240, v0: 235, nmax: 2.8, bank: 1.0, W: 1150, hp: 26, rcs: 1.4, h0: 60, start: 12000,
    text: "Six tonnes, six-metre wings, 1,150 kg warhead. One hit can drop a span. Every radar in the strait will see it coming." },
  atacms: { name: "ATACMS", type: "ballistic", tag: "ballistic missile", mass: 900, S: 0.29, L: 4, B: 0.61, cd0: 0.3, nmax: 14, W: 227, hp: 14, rcs: 0.25, start: 15000, h0: 21000, v0: 1150,
    text: "Comes down at over three times the speed of sound. You move the aim point, not the missile. Jamming pulls it off target." },
  liutyi: { name: "An-196 Liutyi", type: "wing", tag: "long-range propeller drone", mass: 280, S: 3.6, span: 6.7, L: 4.4, B: 0.6, cla: 5.2, cd0: 0.034, k: 0.055, vmax: 56, v0: 50, nmax: 3, bank: 0.95, W: 75, hp: 8, rcs: 0.15, h0: 80, start: 4200,
    text: "Cheap, slow, 75 kg. Its real job is making the launchers spend missiles before the expensive ones arrive." },
  fpv: { name: "Fibre-optic FPV", type: "quad", tag: "first-person drone", mass: 4.6, vmax: 34, tilt: 0.85, twr: 2.6, B: 0.4, L: 0.4, W: 2.4, hp: 1.5, rcs: 0.0002, h0: 25, start: 1500,
    text: "Flown off a boat on a glass thread, so jamming does nothing. It scratches a bridge, but kills guns, jammers and launchers." },
  vampire: { name: "Vampire", type: "quad", tag: "heavy bomber drone", mass: 45, vmax: 19, tilt: 0.45, twr: 1.9, B: 1, L: 1, W: 0, bombs: 4, bombW: 9, hp: 6, rcs: 0.004, h0: 120, start: 1300,
    text: "Six rotors and four free-fall bombs. Allow for wind and your own speed. Radio controlled, so jammers bite." },
};
export const ORDER = Object.keys(ARSENAL);

export const SEAS = [["Flat calm", 0.1], ["Light chop", 0.4], ["Moderate", 1.0], ["Rough", 1.9]];
export const LEVELS = ["Undefended", "Thin", "Layered", "Fortress"];

// goal: how many of the two crossings (road, rail) must be cut
export const OPS = [
  { id: "range", name: "Proving range", goal: 0, level: 0, sea: 1, wind: 4, night: false, stock: null, text: "Every weapon, no limit, nobody shooting. The nets are still up." },
  { id: "babies", name: "Sea Babies", goal: 1, level: 1, sea: 1, wind: 4, night: true, stock: { seababy: 8, magura: 7, fpv: 4 }, text: "Boats against booms, nets and barges. Cut either crossing." },
  { id: "under", name: "Under the net", goal: 1, level: 2, sea: 0, wind: 2, night: true, stock: { sub: 7, magura: 4, fpv: 4 }, text: "The surface is well guarded. Go beneath it. Cut either crossing." },
  { id: "rain", name: "Iron rain", goal: 2, level: 2, sea: 2, wind: 8, night: false, stock: { storm: 4, neptune: 4, atacms: 4, liutyi: 6 }, text: "Air defence against missiles. Decoys first. Cut both the road and the railway." },
  { id: "all", name: "Everything at once", goal: 2, level: 3, sea: 2, wind: 7, night: true, stock: { seababy: 6, magura: 6, sub: 3, storm: 4, neptune: 3, flamingo: 2, atacms: 3, liutyi: 6, fpv: 6, vampire: 2 }, text: "The full arsenal against the full defence. Cut both the road and the railway." },
];
