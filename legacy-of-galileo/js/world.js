// The company, the calendar and the cargo. Money is in thousands of scudi, cargo in tonnes, time in seconds from the start of a generation.
import { DAY, MOONS, rng, clamp, wrap, moonAngle, radiation, setEpoch } from "./phys.js";
import { PARK } from "./nav.js";
export const SHIPS = {
  starling: { id: "starling", name: "Starling", kind: "Light tender", dry: 13000, propMax: 34000, hold: 14000, thrust: 300e3, ve: 8830, rcs: 0.22, price: 0, blurb: "One nuclear thermal engine, four legs, no manners. Every tender family starts with one." },
  drover: { id: "drover", name: "Drover", kind: "Stock and crew carrier", dry: 23000, propMax: 62000, hold: 26000, thrust: 560e3, ve: 8830, rcs: 0.2, price: 460, shieldK: 0.6, blurb: "A brine tank with engines. Its water jacket cuts everyone's dose by forty per cent." },
  ox: { id: "ox", name: "Ox", kind: "Heavy tanker", dry: 36000, propMax: 118000, hold: 60000, thrust: 1150e3, ve: 8830, rcs: 0.17, price: 1100, blurb: "Four engines and six legs. Slow to turn, slower to stop, and worth four Starlings." },
};
export const REFITS = [
  { id: "shield", name: "Storm cellar", text: ["Polyethylene and water around the cabin: half the dose.", "Active field coils: a quarter of the dose."], price: [140, 380] },
  { id: "engine", name: "Carbide core", text: ["Hotter reactor fuel. Exhaust at 9.5 km/s.", "Hotter still. 10.4 km/s."], price: [220, 520] },
  { id: "tanks", name: "Stretched tanks", text: ["15% more propellant.", "30% more propellant."], price: [160, 360] },
  { id: "skin", name: "Whipple skin", text: ["Plume grains do half the damage.", "Plume grains do a fifth of the damage."], price: [90, 210] },
  { id: "computer", name: "Hardened computer", text: ["Radiation upsets are four times rarer."], price: [130] },
  { id: "probe", name: "Probe pressure hull", text: ["The Jupiter probe is rated to 300 bar.", "Rated to 900 bar."], price: [150, 420] },
  { id: "antenna", name: "Probe transmitter", text: ["10 dB more signal from inside Jupiter.", "20 dB more."], price: [110, 300] },
];
export function buildSpec(id, up) { const s = { ...SHIPS[id] }, L = (k) => up[k] || 0; s.shield = 0.011 * (s.shieldK ?? 1) * [1, 0.5, 0.25][L("shield")]; s.ve = [8830, 9500, 10400][L("engine")]; s.propMax = Math.round(s.propMax * [1, 1.15, 1.3][L("tanks")]); s.dry += [0, 600, 900][L("shield")] + [0, 300, 700][L("tanks")] + [0, 250, 400][L("skin")]; s.armour = [1, 0.5, 0.2][L("skin")]; s.hardened = !!L("computer"); return s; }

export const GOODS = {
  propellant: { name: "Propellant", unit: "liquid hydrogen from cracked ice", rate: 2.1, box: "propellant" },
  uranium: { name: "Uranium", unit: "reactor fuel, cast and canned on Earth", rate: 6.5, box: "uranium" },
  amenities: { name: "Amenities", unit: "", rate: 4.2, box: "amenities" },
  livestock: { name: "Livestock", unit: "", rate: 7.2, box: "livestock" },
  metals: { name: "Io metals", unit: "sulfur-smelted nickel, titanium and platinum group", rate: 3.6, box: "metals" },
  crew: { name: "Passengers", unit: "", rate: 8.5, box: "crew" },
  supplies: { name: "Supplies", unit: "", rate: 3, box: "amenities" },
};
const HERD = ["bell oxen, 300 kg each, placid and mostly water", "lamp eels, which sing when frightened", "a breeding school of glass krill", "vent calves, eleven weeks old"], NICE = ["coffee seedlings, piano wire and 40 years of mail", "oranges, violins and a crated Vermeer", "vaccines, bicycles and good paper", "a cinema projector and nine thousand films", "wool, whisky and spare teeth"], WHO = ["eight ice drillers off shift", "a surgeon, two nurses and a patient", "a school choir and its chaperone", "six reactor techs", "a wedding party", "geologists who will not stop talking"], STUFF = ["insulin and antibiotics", "drill bits", "greenhouse glass", "yeast, flour and salt", "pump seals nobody else has"];
// What the transport must take home, and what it brings. Tonnes.
export const CALLS = [
  { year: 2210, pilot: "Marina Sagredo", out: { propellant: 34, metals: 14, livestock: 14, crew: 4 }, down: { uranium: { 0: 4, 1: 8, 2: 6 }, amenities: { 0: 3, 1: 6, 2: 9, 3: 4 } } },
  { year: 2232, pilot: "Tomaso Sagredo", out: { propellant: 58, metals: 26, livestock: 26, crew: 8 }, down: { uranium: { 0: 8, 1: 12, 2: 12 }, amenities: { 0: 6, 1: 12, 2: 16, 3: 8 } } },
  { year: 2254, pilot: "Ilse Sagredo", out: { propellant: 104, metals: 50, livestock: 44, crew: 12 }, down: { uranium: { 0: 16, 1: 22, 2: 22 }, amenities: { 0: 12, 1: 20, 2: 30, 3: 16 } } },
];
export const ARRIVE = 16 * DAY, LEAVE = 46 * DAY, FROM = { propellant: [1, 2, 3], metals: [0], livestock: [1], crew: [0, 1, 2, 3] }, FUEL = { 0: 6.5, 1: 1.5, 2: 1.2, 3: 1.2, ship: 6 }, PARTY = 2;
export const callOf = (gen) => { const c = CALLS[Math.min(gen, 2)]; return gen < 3 ? c : { ...c, year: 2210 + 22 * gen, pilot: ["Benedetto", "Livia", "Cosima", "Vincenzo", "Celeste"][(gen - 3) % 5] + " Sagredo" }; };

export function newGame() { return start({ v: 1, gen: 0, money: 260, up: {}, ship: "starling", lost: 0, legacy: [], pop: [900, 6200, 41000, 5300], best: {}, seed: (Math.random() * 1e9) | 0 }); }
export function start(g) { const c = callOf(g.gen); setEpoch(c.year); Object.assign(g, { t: 0.4 * DAY, at: 2, prop: 0, hull: 100, dose: 0, hold: [], sent: { propellant: 0, metals: 0, livestock: 0, crew: 0 }, given: { uranium: { 0: 0, 1: 0, 2: 0, 3: 0 }, amenities: { 0: 0, 1: 0, 2: 0, 3: 0 } }, aboard: { uranium: { ...c.down.uranium }, amenities: { ...c.down.amenities } }, taken: {}, trips: 0, earned: 0, diary: [], phase: "ops" }); g.weather = makeWeather(g.seed + g.gen * 977); return g; }
export const spec = (g) => buildSpec(g.ship, g.up);
export const transportHere = (g, t = g.t) => t > ARRIVE && t < LEAVE;

// ---- weather ---- radiation storms, eruptions, quakes. `p` is what the forecast says; `real` is what happens; `lead` is when anyone finds out.
export function makeWeather(seed) {
  const r = rng(seed), out = [], END = 60 * DAY, H = 3600; let t = (3 + r() * 3) * DAY;
  while (t < END) { const sudden = r() < 0.3, p = 0.4 + r() * 0.55; out.push({ kind: "storm", t0: t, t1: t + (9 + r() * 30) * H, k: 3 + r() * 7, p, real: sudden || r() < p, lead: sudden ? 0.4 * H : (30 + r() * 40) * H, sudden }); t += (4 + r() * 6) * DAY; }
  // Europa's plumes answer to the tide: strongest near apojove, once an orbit
  for (let n = 0; n < 17; n++) { const c = (1.3 + n * 3.551) * DAY, sudden = r() < 0.2, p = 0.45 + r() * 0.5; out.push({ kind: "plume", moon: 1, t0: c - (5 + r() * 6) * H, t1: c + (5 + r() * 8) * H, off: (r() < 0.5 ? -1 : 1) * (0.05 + r() * 0.4), height: (90 + r() * 110) * 1e3, width: (18 + r() * 22) * 1e3, power: 0.35 + r() * 0.65, p, real: sudden || r() < p, lead: sudden ? 0.2 * H : 60 * H, sudden, name: "Ice plume" }); }
  t = r() * DAY; while (t < END) { const names = ["Pele", "Loki", "Tvashtar", "Pillan", "Amirani"], sudden = r() < 0.35, p = 0.5 + r() * 0.45; out.push({ kind: "plume", moon: 0, t0: t, t1: t + (14 + r() * 40) * H, off: (r() < 0.5 ? -1 : 1) * (0.06 + r() * 0.5), height: (110 + r() * 230) * 1e3, width: (30 + r() * 50) * 1e3, power: 0.5 + r() * 0.8, p, real: sudden || r() < p, lead: sudden ? 0.2 * H : 48 * H, sudden, name: names[(r() * 5) | 0] }); t += (1.5 + r() * 3) * DAY; }
  t = (6 + r() * 6) * DAY; const why = [["lava within a kilometre", "sulfur snow a metre deep"], ["a fracture across the apron", "ice quake, magnitude 5"], ["a tanker leaking on the apron", "a brine vent under the pad"], ["loose containers after a quake", "a crane down across the pad"]];
  while (t < END) { const m = (r() * 4) | 0, sudden = r() < 0.55; out.push({ kind: "pad", moon: m, t0: t, t1: t + (5 + r() * 16) * H, why: why[m][(r() * 2) | 0], p: sudden ? 1 : 0.6, real: sudden || r() < 0.6, lead: sudden ? 0 : 30 * H, sudden }); t += (6 + r() * 8) * DAY; }
  return out.sort((a, b) => a.t0 - b.t0);
}
export const forecast = (g, t = g.t, ahead = 9 * DAY) => g.weather.filter((w) => w.t1 > t && w.t0 < t + ahead && t >= w.t0 - w.lead && (w.t0 > t || w.real));
export function envOf(g) { const W = g.weather.filter((w) => w.real), on = (w, t) => t > w.t0 && t < w.t1; return { storm: (t) => { let k = 1; for (const w of W) if (w.kind === "storm" && on(w, t)) k = Math.max(k, 1 + (w.k - 1) * Math.min(1, (t - w.t0) / 5400, (w.t1 - t) / 5400)); return k; }, plumes: (t, m) => W.filter((w) => w.kind === "plume" && w.moon === m && on(w, t)), padClosed: (t, m) => W.find((w) => w.kind === "pad" && w.moon === m && on(w, t))?.why }; }

// ---- loads ----
const far = (a, b) => { const A = a === "ship" ? 3 : a, B = b === "ship" ? 3 : b; return 1 + Math.abs(A - B) * 0.55 + (A === 0 || B === 0 ? 0.9 : 0); };
export const pay = (kind, t, a, b) => Math.round(GOODS[kind].rate * t * far(a, b) * 1.75);
export function offers(g) {
  const at = g.at, c = callOf(g.gen), out = [], day = Math.floor(g.t / DAY / 2), r = rng(g.seed + g.gen * 71 + day * 13 + (at === "ship" ? 9 : at) * 101), cap = spec(g).hold / 1000, size = [14, 26, 60][["starling", "drover", "ox"].indexOf(g.ship)];
  const add = (o) => { if (!g.taken[o.id] && o.t > 0.4) out.push({ ...o, t: +o.t.toFixed(1), from: at, pay: Math.round(pay(o.kind, o.t, at, o.to) * (o.k || 1)) }); };
  if (at === "ship") { for (const kind of ["uranium", "amenities"]) for (const m of [0, 1, 2, 3]) { const left = g.aboard[kind][m] || 0; if (left > 0) add({ id: `d${kind}${m}${left}`, kind, t: Math.min(left, cap * 0.6), to: m, down: true, text: kind === "uranium" ? `for the reactors at ${["Prometheus", "Conamara", "Medici"][m]}` : NICE[(m + g.gen) % 5] }); } }
  else for (const kind of ["livestock", "metals", "crew", "propellant"]) { const left = c.out[kind] - g.sent[kind] - g.hold.filter((h) => h.out && h.kind === kind).reduce((s, h) => s + h.t, 0); if (left <= 0 || !FROM[kind].includes(at) || g.t > LEAVE || (at === 3 && kind !== "propellant" && !transportHere(g)) || (kind === "crew" && at === 3)) continue; if (at === 3 && !transportHere(g)) continue; add({ id: `o${kind}${at}${left.toFixed(1)}`, kind, t: Math.min(left, kind === "crew" ? PARTY : kind === "livestock" ? Math.min(10, cap * 0.7) : cap * 0.85), to: transportHere(g) ? "ship" : 3, out: true, k: at === 3 ? 1 : 1.15, text: kind === "livestock" ? HERD[(g.gen + Math.floor(left)) % 4] : kind === "crew" ? "going home to a planet they have never seen" : kind === "propellant" ? "for the transport's tanks" : GOODS.metals.unit }); }
  // Everyday work, new every two days
  const to = [0, 1, 2, 3].filter((k) => k !== at); if (at !== "ship") for (let i = 0; i < 4; i++) { const b = to[(r() * 3) | 0], roll = r(), kind = roll < 0.34 ? "crew" : roll < 0.6 && at !== 0 ? "propellant" : roll < 0.6 ? "metals" : "supplies"; if (kind === "propellant" && b !== 0) { add({ id: `x${day}${at}${i}`, kind: "supplies", t: 1.5 + r() * 3, to: b, text: STUFF[(r() * 5) | 0], due: g.t + (8 + r() * 6) * DAY, k: 1.3 }); continue; } add({ id: `x${day}${at}${i}`, kind, t: kind === "crew" ? PARTY : kind === "propellant" ? size * (0.4 + r() * 0.3) : kind === "metals" ? size * (0.25 + r() * 0.3) : 1.5 + r() * 4, to: b, k: kind === "propellant" ? 1.7 : 1.1 + r() * 0.5, due: kind === "crew" || kind === "supplies" ? g.t + (8 + r() * 6) * DAY : 0, text: kind === "crew" ? WHO[(r() * 6) | 0] : kind === "propellant" ? "Io has no ice to crack" : kind === "metals" ? "ingots for the shipyard" : STUFF[(r() * 5) | 0] }); }
  return out;
}
export const loadT = (g) => g.hold.reduce((s, h) => s + h.t, 0);
export function take(g, o) { if (loadT(g) + o.t > spec(g).hold / 1000 + 1e-6) return "That will not fit in the hold."; g.taken[o.id] = 1; g.hold.push({ ...o, at: g.t, stress: 0 }); if (o.down) g.aboard[o.kind][o.to] = Math.max(0, +(g.aboard[o.kind][o.to] - o.t).toFixed(2)); return null; }
export function putBack(g, i) { const h = g.hold[i]; if (h.from !== g.at) return; delete g.taken[h.id]; if (h.down) g.aboard[h.kind][h.to] = +(g.aboard[h.kind][h.to] + h.t).toFixed(2); g.hold.splice(i, 1); }
const accepts = (h, at) => h.to === at || (h.out && (at === 3 || at === "ship"));
// Arriving somewhere: hand over what belongs here. `trip` = {dose Sv, stress 0..100, hand 0..1}
export function unload(g, trip) {
  const rows = []; for (const h of g.hold.filter((h) => accepts(h, g.at))) {
    let k = 1; const notes = []; if (h.kind === "livestock") { const s = Math.min(1, trip.stress / 100 + Math.max(0, (g.t - h.at) / DAY - 11) * 0.12); if (s > 0.15) { k *= 1 - s * 0.9; notes.push(s > 0.8 ? "most of the tank is dead" : s > 0.4 ? "badly shaken, some lost" : "a little seasick"); } else notes.push("in good voice"); }
    if (h.kind === "crew") { if (trip.dose > 0.15) { k *= trip.dose > 0.5 ? 0.25 : 0.6; notes.push(`${Math.round(trip.dose * 1000)} mSv each, over the 150 limit`); } if (trip.hard) { k *= 0.85; notes.push("hard landing"); } } if (h.due && g.t > h.due) { k *= 0.5; notes.push("late"); }
    if (h.out && g.t > LEAVE + DAY) { k *= 0.4; notes.push("the transport has gone"); } const bonus = trip.hand > 0.5 ? 1.15 : 1; if (bonus > 1) notes.push("hand-flown, 15% extra"); const sum = Math.round(h.pay * k * bonus), good = k < 0.45 ? h.t * k : h.t; if (h.out && g.t <= LEAVE + DAY) g.sent[h.kind] += good; if (h.down) g.given[h.kind][h.to] += h.t; g.money += sum; g.earned += sum; rows.push({ ...h, sum, notes, k });
  } g.hold = g.hold.filter((h) => !accepts(h, g.at)); return rows;
}
export const CREDIT = 200; // how far into the red the company lets a pilot buy fuel
export const fuelPrice = (g) => FUEL[g.at];
export function refuel(g, to) { const s = spec(g), want = clamp(to, 0, s.propMax) - g.prop, afford = want > 0 ? Math.min(want, Math.max(0, g.money + CREDIT) / fuelPrice(g) * 1000) : want; g.prop += afford; g.money -= Math.max(0, afford) / 1000 * fuelPrice(g); return afford; }
export const repairCost = (g) => Math.ceil((100 - g.hull) * 0.9);
export function repair(g) { const c = Math.max(0, Math.min(repairCost(g), g.money)); g.hull = Math.min(100, g.hull + c / 0.9); g.money -= c; }
export function refit(g, id) { const R = REFITS.find((r) => r.id === id), l = g.up[id] || 0; if (l >= R.price.length || g.money < R.price[l]) return false; g.money -= R.price[l]; g.up[id] = l + 1; return true; }
export function buyShip(g, id) { const net = SHIPS[id].price - SHIPS[g.ship].price * 0.6; if (g.money < net || id === g.ship || loadT(g) * 1000 > SHIPS[id].hold) return false; g.money -= net; g.ship = id; g.prop = Math.min(g.prop, spec(g).propMax); g.hull = 100; return true; }
export const DOSE_LIMIT = 1; // Sv in a career before the doctors ground you
export function clinic(g) { if (g.dose < DOSE_LIMIT) return 0; g.dose = 0.35; g.t += 6 * DAY; g.money = Math.max(0, g.money - 60); return 6; }
export function loseShip(g) { g.lost++; g.hold = []; g.ship = "starling"; g.hull = 100; g.prop = 0; g.dose = 0; g.money = Math.round(Math.max(90, g.money * 0.65)); g.t += 7 * DAY; g.at = 2; }
// How the call went, 0..1 for each side.
export function score(g) { const c = callOf(g.gen), W = { propellant: 1, metals: 1, livestock: 1.2, crew: 0.8 }; let a = 0, w = 0; for (const k in c.out) { a += Math.min(1, g.sent[k] / c.out[k]) * W[k]; w += W[k]; } let d = 0, n = 0; const moons = [0, 1, 2, 3].map((m) => { let s = 0, q = 0; for (const k of ["uranium", "amenities"]) { const need = c.down[k][m] || 0; if (!need) continue; const f = Math.min(1, g.given[k][m] / need); s += f; q++; d += f; n++; } return q ? s / q : 1; }); return { out: a / w, down: d / n, moons, total: (a / w + d / n) / 2 }; }
// Twenty-two years go by.
export function nextGeneration(g, dive) { const s = score(g), rec = { gen: g.gen, year: callOf(g.gen).year, pilot: callOf(g.gen).pilot, out: s.out, down: s.down, total: s.total, bar: dive?.bar || 0, trips: g.trips, earned: Math.round(g.earned), lost: g.lost }; g.legacy.push(rec); g.pop = g.pop.map((p, i) => Math.round(p * (0.82 + s.moons[i] * 0.75 + s.total * 0.35))); const old = SHIPS[g.ship].price * 0.5; g.money = Math.round(old + g.money * 0.7 + 150 + s.total * 350 + (dive?.data || 0) * 0.6); g.gen++; g.ship = "starling"; g.lost = 0; return start(g); }
export const save = (g) => { try { localStorage.setItem("legacy-of-galileo", JSON.stringify(g)); } catch {} }, load = () => { try { const g = JSON.parse(localStorage.getItem("legacy-of-galileo")); if (g?.v !== 1) return null; setEpoch(callOf(g.gen).year); return g; } catch { return null; } }, wipe = () => { try { localStorage.removeItem("legacy-of-galileo"); } catch {} };
