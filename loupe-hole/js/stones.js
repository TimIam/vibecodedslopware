// The stones: what each kind looks like, what the instruments read, and what counts as proof. Everything the game judges comes from here.
import { CUTS, inside, norm, cross, GT } from "./gem.js";

export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.r = (lo, hi) => lo + (hi - lo) * f(); f.i = (lo, hi) => Math.floor(f.r(lo, hi + 1)); f.pick = (l) => l[Math.floor(f() * l.length)]; f.chance = (p) => f() < p; return f; }

export const CLARITY = ["FL", "IF", "VVS1", "VVS2", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"];
export const LAB_GRADES = ["Premium", "Standard", "No assessment"];

// What you can call a feature. `is` says what it means.
export const TAGS = {
  crystal: { name: "Included crystal", is: "A mineral trapped while the stone grew in the earth. Points to natural." },
  pinpoints: { name: "Cloud of pinpoints", is: "Tiny bright specks. Common in natural diamond, and not proof on their own." },
  feather: { name: "Feather", is: "A break inside the stone. It sets the clarity grade. Natural and lab-grown stones both have them." },
  needle: { name: "Needle", is: "A thin crystal. Seen in natural diamond and in moissanite, where they run parallel." },
  metal: { name: "Metallic flux", is: "Leftover iron, nickel or cobalt from an HPHT press. Black in brightfield, shiny under the fiber light." },
  carbon: { name: "Dark carbon specks", is: "Non-diamond carbon from a CVD reactor, often lying along growth layers." },
  drill: { name: "Laser drill hole", is: "A straight tunnel burned from the surface to bleach a dark inclusion." },
  flash: { name: "Filled fracture (flash effect)", is: "Glass hides the break, but tilt it and it flashes orange, then blue." },
  silk: { name: "Intact rutile silk", is: "Fine needles crossing at 60°. Heating dissolves them, so sharp silk means natural and unheated." },
  brokensilk: { name: "Broken, dotted silk", is: "Rutile needles partly dissolved by a furnace. Natural, heated." },
  fingerprint: { name: "Fingerprint", is: "A crack that healed in the earth, leaving rows of tiny fluid droplets." },
  halo: { name: "Discoid fracture", is: "A shiny round stress fracture around a crystal that swelled in the furnace. A sign of heating." },
  bubble: { name: "Gas bubble", is: "Round, bold-rimmed. Gas is trapped in melts: flame-fusion stones, glass and glass fillers." },
  veil: { name: "Flux veil", is: "Wispy, twisted, coarse white netting of leftover flux. Flux-grown." },
  platinum: { name: "Platinum platelet", is: "A bright angular flake off the crucible. Only a lab has a platinum crucible." },
  threephase: { name: "Three-phase inclusion", is: "A jagged pocket holding brine, a gas bubble and a salt cube. Classic Colombian emerald." },
  nailhead: { name: "Nail-head spicule", is: "A cone of fluid capped by a tiny crystal. A strong sign of hydrothermal growth." },
  striae: { name: "Curved striae", is: "Growth lines curved like record grooves. The boule grew drop by drop under a flame. Nature grows straight." },
  zoning: { name: "Straight, angular zoning", is: "Color bands that follow flat crystal faces. Natural corundum grows this way." },
  chevron: { name: "Chevron graining", is: "Zigzag growth lines from a hydrothermal autoclave." },
  grains: { name: "Grain-boundary mosaic", is: "Not one crystal but thousands, fused from powder. Sintered." },
  roiled: { name: "Roiled growth", is: "Oily, treacle-like swirls. Typical of Mogok ruby." },
  swirl: { name: "Swirl marks", is: "Flow lines from stirring a melt. Glass." },
  sectors: { name: "Cross-shaped growth sectors", is: "Cube and octahedron faces grew side by side. Only an HPHT press makes this cross." },
  layers: { name: "Layered growth lines", is: "Fine parallel lines where the CVD reactor laid down carbon in sheets." },
  rings: { name: "Octahedral growth rings", is: "Uneven, nested angular rings, like a tree's. Natural diamond." },
  strainnat: { name: "Mosaic strain", is: "Bright, tangled strain colors from a rough ride up through the mantle. Natural diamond." },
  straincvd: { name: "Banded strain", is: "Columns of gray strain running along the growth direction. Points to CVD." },
  nostrain: { name: "No strain at all", is: "Stays dark however you turn it. In diamond that points to HPHT growth." },
  aggregate: { name: "Aggregate reaction", is: "Grains light up at different angles, so the stone never goes dark. Not a single crystal." },
  doubling: { name: "Doubled facet edges", is: "The back facets split in two when you tilt the stone. Diamond is singly refractive and can't do that." },
  inscription: { name: "Girdle inscription", is: "Laser writing. It tells you what somebody claims, not what the stone is." },
};

export const TESTS = {
  rfi: { name: "Refractometer", min: 3 }, probe: { name: "Diamond probe", min: 2 }, spec: { name: "Spectroscope", min: 4 },
  ftir: { name: "FTIR", min: 8 }, xrf: { name: "EDXRF chemistry", min: 8 },
};
export const LAMPS = {
  day: { name: "Daylight" }, dark: { name: "Darkfield" }, bright: { name: "Brightfield" }, fiber: { name: "Fiber light" }, polar: { name: "Crossed polars" },
  lw: { name: "UV long" }, sw: { name: "UV short" }, dv: { name: "DiamondView", min: 9 },
};

export const SPECIES = { diamond: "Diamond", moissanite: "Moissanite", cz: "Cubic zirconia", ruby: "Ruby", spinel: "Red spinel", glass: "Glass", sapphire: "Sapphire", emerald: "Emerald" };
export const ORIGINS = { natural: "Natural", hpht: "Lab-grown: HPHT", cvd: "Lab-grown: CVD", flame: "Lab-grown: flame fusion", flux: "Lab-grown: flux", hydro: "Lab-grown: hydrothermal", sinter: "Lab-made: sintered powder" };
export const TREATS = { none: "No treatment found", drilled: "Laser drilled", filled: "Fracture filled", heated: "Heated", leadglass: "Lead-glass filled", oil: "Oil in fractures", early: "Early growth, before about 2010", modern: "Modern growth" };
export const originsFor = { diamond: ["natural", "hpht", "cvd"], ruby: ["natural", "flame", "flux", "hydro", "sinter"], sapphire: ["natural", "flame"], emerald: ["natural", "hydro", "flux"] };
export function treatsFor(sp, or) { if (sp === "diamond") return or === "natural" ? ["none", "drilled", "filled"] : ["early", "modern"]; if (or !== "natural") return null; return { ruby: ["none", "heated", "leadglass"], sapphire: ["none", "heated"], emerald: ["none", "oil"] }[sp] || null; }
export const speciesFor = { white: ["diamond", "moissanite", "cz", "glass"], red: ["ruby", "spinel", "glass"], blue: ["sapphire", "glass"], green: ["emerald", "glass"] };

const W = [1, 1, 1], K = { crystal: 1, feather: 2, needle: 3, cloud: 4, silk: 5, finger: 6, bubble: 7, metal: 8, filled: 9, three: 10, plate: 11, halo: 12 };
const DIA = { species: "diamond", family: "white", n: 2.417, bi: 0, soft: 0.004, abs: [0.012, 0.014, 0.022], cut: "round", rfi: "Over the limit (above 1.81). No reading.", probe: "Diamond", xrf: "Carbon only. No metals found." };
const COR = { n: 1.766, bi: 0.008, soft: 0.006, cut: "oval", rfi: "1.762 to 1.770. Doubly refractive, 0.008. Corundum.", probe: "Not diamond", strain: 3, strainAmp: 1 };
const RED = [0.06, 1.25, 1.0], REDLINES = [[694, 3], [692, 3], [668, 2], [659, 1], [476, 2], [475, 2], [468, 2]];
const RUBYSPEC = "Chromium lines: a red doublet near 694 nm and three lines in the blue. Ruby, natural or lab-grown.";
const VAC = { ...COR, species: "ruby", family: "red", abs: RED, absB: [0.1, 1.7, 1.35], spec: RUBYSPEC, lines: REDLINES, lw: { a: [0.95, 0.03, 0.05] }, dv: { t: 3, a: [0.75, 0.02, 0.10], b: [0.35, 0.02, 0.12] } };
const EM = { species: "emerald", family: "green", n: 1.58, bi: 0.006, soft: 0.007, cut: "step", probe: "Not diamond", abs: [1.5, 0.12, 0.72], absB: [1.95, 0.2, 0.95], strain: 3, strainAmp: 1, lines: [[683, 3], [680, 3], [662, 1], [646, 1], [637, 2]], spec: "Chromium lines in the red. Emerald, natural or lab-grown.", lw: { a: [0.07, 0.01, 0.01] }, sw: { a: [0.03, 0.01, 0.01] }, dv: { t: 3, a: [0.45, 0.02, 0.05], b: [0.12, 0.05, 0.2] } };

export const KINDS = {
  dnat: { ...DIA, title: "Natural diamond", origin: "natural", treat: "none", diag: ["crystal", "rings", "strainnat"], proof: ["spec", "ftir"],
    spec: "A sharp line at 415 nm: nitrogen that had a billion years to cluster. Natural.", lines: [[415, 3], [452, 1], [465, 1], [478, 2]], ftir: "Type Ia. Nitrogen in clusters, which takes geological time. Natural.",
    lw: { a: [0.10, 0.28, 0.95] }, sw: { a: [0.03, 0.09, 0.34] }, dv: { t: 10, a: [0.10, 0.28, 1.0], b: [0.02, 0.05, 0.22] }, strain: 1, strainAmp: 0.95, pats: { dv: "rings", polar: "strainnat" },
    how: "Mineral crystals, tangled strain and nitrogen clusters all take the earth, and a very long time.", build: natDiamond },
  dnat2: { ...DIA, title: "Natural diamond, type IIa", origin: "natural", treat: "none", rare: true, diag: ["crystal", "rings", "strainnat"], proof: [],
    spec: "No lines. That fits most lab-grown diamonds, and a few natural ones.", lines: [], ftir: "Type IIa. No nitrogen to measure. Under 2% of natural diamonds, and most colorless lab-grown ones.",
    lw: { a: [0.015, 0.02, 0.06] }, sw: { a: [0.015, 0.02, 0.05] }, dv: { t: 10, a: [0.12, 0.25, 0.75], b: [0.03, 0.06, 0.25] }, strain: 1, strainAmp: 1, pats: { dv: "rings", polar: "strainnat" },
    how: "It tests like a lab stone on paper: no nitrogen, no lines. The growth rings and mosaic strain are what clear it.", build: natDiamond },
  hearly: { ...DIA, title: "Early HPHT diamond (1970s to 1990s)", origin: "hpht", treat: "early", abs: [0.05, 0.16, 0.85], absB: [0.02, 0.05, 0.22], pat: 6, patAmp: 0.10, diag: ["metal", "sectors", "nostrain", "afterglow"], proof: ["spec", "ftir", "xrf"], fancy: true,
    spec: "Smooth absorption in the blue and no 415 nm line. A natural yellow diamond nearly always has that line.", lines: [], blueCut: 480, ftir: "Type Ib. Single, scattered nitrogen atoms. Very rare in nature, normal for early HPHT stones.", xrf: "Iron and nickel. That's the metal bath it grew in.",
    lw: { a: [0.02, 0.03, 0.01] }, sw: { t: 6, a: [0.05, 0.08, 0.01], b: [0.55, 0.85, 0.12] }, ph: [0.16, 0.24, 0.05], dv: { t: 6, a: [0.10, 0.22, 0.05], b: [0.55, 0.95, 0.25] }, strain: 5, strainAmp: 0.2, pats: { dv: "sectors", sw: "sectors", bright: "sectors", polar: "nostrain", off: "afterglow" },
    how: "Early presses couldn't keep nitrogen or metal out, so the stones came out yellow, with bits of the metal bath inside.",
    build(r, p, g) { for (let i = 0, n = r.i(3, 5); i < n; i++) { const b = i ? r.r(0.012, 0.03) : g(0.05); p.add("metal", "metal", p.spot(0.42), [b * r.r(1.2, 2.6), b, b * 0.8], { rgb: [0.95, 0.9, 0.82] }); } p.add("cloud", "metal", p.spot(0.3), [0.2, 0.16, 0.12], { rgb: [0.05, 0.05, 0.05], op: 0.004 }); } },
  hmod: { ...DIA, title: "Modern HPHT diamond", origin: "hpht", treat: "modern", abs: [0.022, 0.015, 0.010], diag: ["metal", "sectors", "nostrain", "afterglow"], proof: ["xrf"],
    spec: "No lines. That fits most lab-grown diamonds, and a few natural ones.", lines: [], ftir: "Type IIa with a trace of boron (IIb). Suspicious in a colorless stone.", xrf: "A faint trace of iron and cobalt.",
    lw: { a: [0.012, 0.014, 0.03] }, sw: { a: [0.05, 0.16, 0.30] }, ph: [0.10, 0.42, 0.75], dv: { t: 6, a: [0.04, 0.16, 0.42], b: [0.25, 0.75, 0.95] }, strain: 5, strainAmp: 0.1, pats: { dv: "sectors", polar: "nostrain", off: "afterglow" },
    how: "Clean and colorless, but the press still leaves its cross-shaped growth, no strain, and a blue afterglow from boron.",
    build(r, p, g) { const b = g(0.012); p.add("metal", "metal", p.spot(0.35), [b * r.r(1.3, 2.2), b, b], { rgb: [0.9, 0.9, 0.95] }); for (let i = 0; i < 2; i++) p.add("metal", "metal", p.spot(0.45), [0.006, 0.005, 0.005], { rgb: [0.9, 0.9, 0.95] }); } },
  cearly: { ...DIA, title: "Early CVD diamond (2003 to about 2010)", origin: "cvd", treat: "early", abs: [0.10, 0.17, 0.27], diag: ["carbon", "layers", "straincvd", "orange"], proof: ["ftir"],
    spec: "No 415 nm line. A faint smudge near 737 nm, which is silicon from the reactor.", lines: [[737, 1]], ftir: "Type IIa, with a hydrogen peak at 3123 cm⁻¹. That peak is a CVD marker.",
    lw: { a: [0.22, 0.07, 0.02] }, sw: { a: [0.85, 0.24, 0.05] }, ph: [0, 0, 0], dv: { t: 4, a: [0.35, 0.05, 0.05], b: [1.0, 0.36, 0.14] }, strain: 2, strainAmp: 1.05, pats: { dv: "layers", polar: "straincvd", sw: "orange" },
    how: "Brownish tint, orange glow, dark carbon and heavy banded strain. Early reactors grew fast and dirty.",
    build(r, p, g) { const b = g(0.02); for (let i = 0; i < 3; i++) p.add("cloud", "carbon", p.spot(0.32), [r.r(0.12, 0.2), r.r(0.1, 0.18), 0.02], { rgb: [0.03, 0.03, 0.03], op: r.r(0.0018, 0.003), tilt: 0.25 }); p.add("metal", "carbon", p.spot(0.3), [b, b * 0.7, b * 0.6], { rgb: [0.2, 0.19, 0.18] }); if (r.chance(0.6)) p.add("feather", "feather", p.spot(0.5), [0.09, 0.06, 0.01], { rgb: [0.85, 0.85, 0.85], op: 0.8 }); } },
  cmod: { ...DIA, title: "Modern CVD diamond", origin: "cvd", treat: "modern", diag: ["layers", "straincvd"], proof: ["ftir", "spec"],
    spec: "No 415 nm line. A weak line at 737 nm, which is silicon from the reactor.", lines: [[737, 2]], ftir: "Type IIa. No hydrogen peak: it was cooked after growth to remove the brown.",
    lw: { a: [0.012, 0.02, 0.018] }, sw: { a: [0.03, 0.11, 0.06] }, ph: [0.01, 0.03, 0.03], dv: { t: 11, a: [0.05, 0.42, 0.36], b: [0.12, 0.10, 0.55] }, strain: 2, strainAmp: 0.62, pats: { dv: "layers", polar: "straincvd" },
    how: "Colorless and nearly spotless. A 10x loupe can't settle it. Banded strain and the layered DiamondView pattern can.",
    build(r, p, g) { const b = g(0.006); for (let i = 0, n = r.i(2, 4); i < n; i++) p.add("metal", "carbon", p.spot(0.4), [b * (i ? 0.7 : 1), b * 0.7, b * 0.7], { rgb: [0.2, 0.2, 0.2] }); } },
  ddrill: { ...DIA, title: "Natural diamond, laser drilled", origin: "natural", treat: "drilled", diag: ["drill", "crystal", "rings", "strainnat"], proof: ["spec", "ftir"],
    spec: "A sharp line at 415 nm: clustered nitrogen. Natural.", lines: [[415, 3], [478, 2]], ftir: "Type Ia. Nitrogen in clusters. Natural.",
    lw: { a: [0.06, 0.16, 0.55] }, sw: { a: [0.02, 0.05, 0.2] }, dv: { t: 10, a: [0.10, 0.28, 1.0], b: [0.02, 0.05, 0.22] }, strain: 1, strainAmp: 0.95, pats: { dv: "rings", polar: "strainnat" },
    how: "A natural stone with a dark crystal someone burned a tunnel to and bleached. It has to be disclosed.",
    build(r, p) { const c = p.spot(0.25, -0.25, 0.0), top = p.top(c); p.add("crystal", "crystal", c, [0.045, 0.04, 0.036], { rgb: [0.8, 0.8, 0.78] }); p.line("needle", "drill", c, [c[0] + r.r(-0.03, 0.03), c[1] + r.r(-0.03, 0.03), top], 0.0075, { rgb: [1, 1, 1] }); if (r.chance(0.5)) { const e = p.spot(0.35, -0.2, 0.05); p.add("crystal", "crystal", e, [0.02, 0.02, 0.018], { rgb: [0.85, 0.8, 0.7] }); p.line("needle", "drill", e, [e[0], e[1] + 0.02, p.top(e)], 0.006, { rgb: [1, 1, 1] }); } p.add("feather", "feather", p.spot(0.55), [0.10, 0.07, 0.02], { rgb: [0.9, 0.9, 0.9] }); } },
  dfill: { ...DIA, title: "Natural diamond, fracture filled", origin: "natural", treat: "filled", diag: ["flash", "crystal", "rings", "strainnat"], proof: ["spec", "ftir", "xrf"], xrf: "Lead and bismuth. There's glass in this stone.",
    spec: "A sharp line at 415 nm: clustered nitrogen. Natural.", lines: [[415, 3], [478, 2]], ftir: "Type Ia. Nitrogen in clusters. Natural.",
    lw: { a: [0.05, 0.13, 0.45] }, sw: { a: [0.02, 0.05, 0.18] }, dv: { t: 10, a: [0.10, 0.28, 1.0], b: [0.02, 0.05, 0.22] }, strain: 1, strainAmp: 0.95, pats: { dv: "rings", polar: "strainnat" },
    how: "The cracks are full of high-index glass. Labs won't grade it, because a jeweler's torch would undo it.",
    build(r, p) { for (let i = 0; i < 3; i++) p.add("filled", "flash", p.spot(0.42, -0.3, 0.08), [r.r(0.17, 0.27), r.r(0.13, 0.2), 0.05], { rgb: W, face: 0.75 }); p.add("crystal", "crystal", p.spot(0.4), [0.028, 0.024, 0.022], { rgb: [0.75, 0.45, 0.4] }); } },
  moiss: { ...DIA, title: "Moissanite", species: "moissanite", origin: null, treat: null, n: 2.65, bi: 0.043, axis: [0.05, 0.03, 0.998], abs: [0.03, 0.014, 0.04], diag: ["doubling", "needle"], proof: ["probe"], probe: "Moissanite (it conducts electricity)", spec: "No lines, just a cutoff below 425 nm.", lines: [], blueCut: 425, ftir: "Silicon carbide. Not diamond.", xrf: "Silicon. Not diamond.",
    lw: { a: [0.04, 0.025, 0.01] }, sw: { a: [0.02, 0.012, 0.01] }, dv: { t: 0, a: [0.05, 0.05, 0.1], b: [0.05, 0.05, 0.1] }, strain: 3, strainAmp: 1, pats: { dark: "doubling", bright: "doubling", fiber: "doubling", day: "doubling" },
    how: "Tilt it and the back facets double. An old thermal probe calls it diamond; one that checks electricity doesn't.",
    build(r, p) { for (let i = 0, n = r.i(5, 8); i < n; i++) { const c = p.spot(0.4, -0.3, 0.1); p.line("needle", "needle", [c[0], c[1], c[2] - 0.09], [c[0] + 0.012, c[1] + 0.008, c[2] + 0.09], 0.0022, { rgb: [0.95, 1, 0.95] }); } } },
  cz: { ...DIA, title: "Cubic zirconia", species: "cz", origin: null, treat: null, n: 2.16, soft: 0.022, abs: [0.004, 0.005, 0.012], diag: ["bubble"], proof: ["probe", "xrf"], probe: "Not diamond (heat hardly moves)", spec: "No lines.", lines: [], ftir: "Not a diamond spectrum.", xrf: "Zirconium and yttrium.",
    lw: { a: [0.10, 0.06, 0.012] }, sw: { a: [0.12, 0.075, 0.02] }, dv: { t: 0, a: [0.2, 0.13, 0.04], b: [0.2, 0.13, 0.04] }, strain: 0, pats: { polar: "nostrain" }, noStrainWeak: true,
    how: "Too clean, soft rounded facet edges, and the probe barely twitches. Diamond carries heat better than copper.",
    build(r, p) { for (let i = 0, n = r.i(2, 4); i < n; i++) { const b = r.r(0.008, 0.02); p.add("bubble", "bubble", p.spot(0.42), [b, b, b], {}); } } },

  rnat: { ...VAC, title: "Natural ruby, unheated", origin: "natural", treat: "none", pat: 3, patAmp: 0.24, diag: ["silk", "crystal", "zoning", "fingerprint"], proof: ["xrf", "ftir"], xrf: "Chromium with vanadium, gallium, titanium and a little iron. That mix comes from the ground.", ftir: "No heat-related peaks.", sw: { a: [0.45, 0.015, 0.03] }, pats: { bright: "zoning", dark: "zoning", dv: "zoning" },
    how: "Sharp silk is the best news a ruby can give you: natural, and never been in a furnace.",
    build(r, p) { p.add("silk", "silk", p.spot(0.2, -0.05, 0.05), [0.34, 0.30, 0.05], { flat: true, rgb: W, op: 0.0018 }); p.add("silk", "silk", p.spot(0.36, -0.3, -0.12), [0.24, 0.2, 0.04], { flat: true, rgb: W, op: 0.0016 }); for (let i = 0, n = r.i(2, 4); i < n; i++) { const b = r.r(0.022, 0.05); p.add("crystal", "crystal", p.spot(0.4), [b, b * 0.85, b * 0.7], { rgb: r.pick([[0.95, 0.95, 0.9], [0.9, 0.85, 0.7]]) }); } p.add("finger", "fingerprint", p.spot(0.4), [0.2, 0.13, 0.05], { rgb: [1, 0.8, 0.8], op: 0.85 }); } },
  rheat: { ...VAC, title: "Natural ruby, heated", origin: "natural", treat: "heated", pat: 3, patAmp: 0.18, diag: ["brokensilk", "halo", "crystal", "zoning", "fingerprint"], proof: ["xrf", "ftir"], xrf: "Chromium, vanadium, gallium, iron. Natural trace elements.", ftir: "A peak at 3309 cm⁻¹. In this kind of ruby it means the furnace.", sw: { t: 3, a: [0.55, 0.03, 0.05], b: [0.55, 0.45, 0.5] }, pats: { bright: "zoning", dark: "zoning", dv: "zoning", sw: "chalky" },
    how: "Still natural, but heat broke up the silk and burst a halo around the crystal.",
    build(r, p) { p.add("silk", "brokensilk", p.spot(0.2, -0.08, 0.04), [0.34, 0.3, 0.05], { flat: true, rgb: [1, 1, 0], op: 0.0026 }); for (let i = 0; i < 2; i++) { const c = p.spot(0.38, -0.3, 0.05), b = r.r(0.018, 0.028); p.add("crystal", "crystal", c, [b, b, b], { rgb: [0.95, 0.95, 0.95] }); p.add("halo", "halo", c, [b * r.r(4, 5.5), b * 4, 0], { rgb: [1, 0.9, 0.88], op: 0.95, face: 0.7 }); } p.add("finger", "fingerprint", p.spot(0.42), [0.18, 0.12, 0.05], { rgb: [1, 0.85, 0.85], op: 0.9 }); } },
  rglass: { ...VAC, title: "Ruby filled with lead glass", origin: "natural", treat: "leadglass", abs: [0.09, 0.95, 0.72], absB: [0.12, 1.2, 0.95], diag: ["flash", "bubble", "crystal"], proof: ["xrf"], xrf: "Lead, and lots of it. Under the glass, natural trace elements.", ftir: "Broad glass bands.", sw: { a: [0.3, 0.05, 0.08] }, pats: {},
    how: "Low-grade ruby held together with lead glass. Lemon juice can etch it. It sells for a few dollars a carat, not thousands.",
    build(r, p) { for (let i = 0; i < 6; i++) p.add("filled", "flash", p.spot(0.45, -0.32, 0.12), [r.r(0.2, 0.36), r.r(0.15, 0.26), 0.06], { rgb: W, face: 0.6 }); for (let i = 0; i < 4; i++) { const b = r.r(0.012, 0.024); p.add("bubble", "bubble", p.spot(0.42), [b * 1.3, b, b * 0.45], {}); } p.add("crystal", "crystal", p.spot(0.4), [0.04, 0.034, 0.03], { rgb: [0.85, 0.8, 0.75] }); } },
  rflame: { ...VAC, title: "Flame-fusion ruby (Verneuil)", origin: "flame", treat: null, abs: [0.03, 1.15, 0.85], absB: [0.05, 1.6, 1.2], pat: 1, patAmp: 0.34, soft: 0.012, diag: ["striae", "bubble"], proof: ["xrf"], xrf: "Chromium and nothing else. Nature is never that tidy.", ftir: "Nothing useful.", lw: { a: [1.25, 0.05, 0.07] }, sw: { t: 1, a: [0.95, 0.05, 0.08], b: [0.6, 0.2, 0.25] }, dv: { t: 1, a: [1.0, 0.03, 0.08], b: [0.45, 0.02, 0.1] }, pats: { bright: "striae", dark: "striae", dv: "striae", sw: "striae" },
    how: "Alumina powder dropped through a flame and piled up as a boule. The curved lines are the pile. It has been fooling people since 1902.",
    build(r, p) { for (let i = 0, n = r.i(5, 8); i < n; i++) { const b = r.r(0.006, 0.018); p.add("bubble", "bubble", p.spot(0.42), [b * (r.chance(0.3) ? 2.2 : 1), b, b], {}); } p.add("cloud", "bubble", p.spot(0.3), [0.12, 0.1, 0.08], { rgb: W, op: 0.004 }); } },
  rflux: { ...VAC, title: "Flux-grown ruby", origin: "flux", treat: null, pat: 3, patAmp: 0.10, diag: ["veil", "platinum"], proof: ["xrf"], xrf: "Platinum and traces of lead flux. No gallium.", ftir: "No water peaks.", lw: { a: [1.1, 0.06, 0.07] }, sw: { a: [0.8, 0.08, 0.08] }, dv: { t: 3, a: [0.95, 0.04, 0.1], b: [0.4, 0.05, 0.35] }, pats: {},
    how: "Grown slowly in molten flux, so it copies nature well. The veils are coarser and whiter than a fingerprint, and nature has no platinum crucible.",
    build(r, p) { for (let i = 0; i < 4; i++) p.add("finger", "veil", p.spot(0.42, -0.3, 0.08), [r.r(0.2, 0.32), r.r(0.13, 0.22), 0.16], { rgb: [1, 0.95, 0.9], op: 1.2, face: 0.55 }); for (let i = 0; i < 3; i++) { const b = r.r(0.02, 0.045); p.add("plate", "platinum", p.spot(0.4), [b, b, 0], { rgb: [0.95, 0.95, 0.9], face: 0.6 }); } } },
  rhydro: { ...VAC, title: "Hydrothermal ruby", origin: "hydro", treat: null, pat: 2, patAmp: 0.36, diag: ["chevron", "platinum"], proof: ["ftir", "xrf"], xrf: "Chromium, nickel and copper, shed by the autoclave.", ftir: "Strong water peaks. It grew in hot water under pressure.", sw: { a: [0.5, 0.04, 0.06] }, dv: { t: 2, a: [0.9, 0.03, 0.08], b: [0.35, 0.02, 0.12] }, pats: { bright: "chevron", dark: "chevron", dv: "chevron" },
    how: "Zigzag graining all through it. Hardly anything else in ruby looks like that.",
    build(r, p) { for (let i = 0; i < 3; i++) { const b = r.r(0.012, 0.024); p.add("plate", "platinum", p.spot(0.4), [b, b, 0], { rgb: [1, 0.72, 0.4], face: 0.5 }); } p.add("cloud", "pinpoints", p.spot(0.35), [0.16, 0.13, 0.08], { rgb: W, op: 0.003 }); } },
  rsinter: { ...VAC, title: "Sintered ruby", origin: "sinter", treat: null, abs: [0.12, 1.05, 0.85], absB: [0.45, 1.6, 1.35], pat: 5, patAmp: 0.42, soft: 0.012, strain: 4, diag: ["grains", "aggregate", "bubble"], proof: ["xrf"], rfi: "One blurry edge near 1.76. Corundum, but no clean double reading.", xrf: "Chromium and a pinch of magnesium, used to help powder fuse. No natural trace elements.", ftir: "Nothing useful.", lw: { a: [1.05, 0.05, 0.06] }, sw: { a: [0.7, 0.06, 0.08] }, dv: { t: 5, a: [0.95, 0.04, 0.1], b: [0.3, 0.02, 0.08] }, pats: { bright: "grains", dark: "grains", dv: "grains", polar: "aggregate" },
    how: "Ruby powder fused solid without ever fully melting. It's corundum, but thousands of grains instead of one crystal, so it's hazy and never goes dark between polars.",
    build(r, p) { for (let i = 0; i < 3; i++) p.add("cloud", "bubble", p.spot(0.3), [0.3, 0.26, 0.14], { rgb: W, op: 0.0045 }); for (let i = 0; i < 4; i++) { const b = r.r(0.007, 0.014); p.add("bubble", "bubble", p.spot(0.4), [b, b * 0.8, b * 0.9], {}); } } },
  spinel: { ...VAC, title: "Natural red spinel", species: "spinel", origin: null, treat: null, n: 1.718, bi: 0, strain: 5, strainAmp: 0.4, abs: [0.07, 1.05, 0.95], diag: ["crystal", "nostrain"], proof: ["rfi", "spec"], rfi: "1.718. Singly refractive. That's spinel.", spec: "A comb of fine red lines, but none of ruby's blue ones. Spinel.", lines: [[685, 3], [676, 2], [665, 1], [656, 1], [648, 1]], xrf: "Magnesium and aluminum, with chromium.", ftir: "Nothing useful.", lw: { a: [0.85, 0.06, 0.06] }, sw: { a: [0.2, 0.02, 0.02] }, dv: { t: 0, a: [0.6, 0.05, 0.1], b: [0.6, 0.05, 0.1] }, pats: { polar: "nostrain" },
    how: "The 'Black Prince's Ruby' in the British crown is one of these. One refractometer reading ends the argument.",
    build(r, p) { for (let i = 0; i < 9; i++) { const b = r.r(0.012, 0.024); p.add("crystal", "crystal", p.spot(0.42), [b, b, b], { rgb: [0.9, 0.85, 0.8], form: 0.35 }); } p.add("finger", "fingerprint", p.spot(0.4), [0.16, 0.1, 0.04], { rgb: [1, 0.85, 0.85], op: 0.8 }); } },
  redglass: { ...VAC, title: "Red glass", species: "glass", origin: null, treat: null, n: 1.62, bi: 0, soft: 0.05, strain: 0, pat: 8, patAmp: 0.20, abs: [0.05, 1.3, 1.1], diag: ["swirl", "bubble"], proof: ["rfi"], rfi: "1.62. Singly refractive. No natural red gem reads that way. Glass.", spec: "A broad smear. No lines.", lines: [], blueCut: 560, xrf: "Silicon and lead. Glass.", ftir: "Glass bands.", lw: { a: [0.03, 0.015, 0.01] }, sw: { a: [0.10, 0.12, 0.08] }, dv: { t: 8, a: [0.12, 0.14, 0.1], b: [0.05, 0.05, 0.05] }, pats: { bright: "swirl", dark: "swirl", polar: "nostrain" }, noStrainWeak: true,
    how: "Swirls, big round bubbles and molded, rounded edges.",
    build(r, p) { for (let i = 0, n = r.i(5, 7); i < n; i++) { const b = r.r(0.014, 0.04); p.add("bubble", "bubble", p.spot(0.42), [b * (r.chance(0.3) ? 1.7 : 1), b, b], {}); } } },

  snat: { ...COR, title: "Natural sapphire, unheated", species: "sapphire", family: "blue", origin: "natural", treat: "none", abs: [0.95, 0.62, 0.13], absB: [2.1, 1.4, 0.34], pat: 3, patAmp: 0.22, diag: ["silk", "zoning", "crystal", "fingerprint"], proof: ["spec", "xrf", "ftir"], spec: "An iron band at 450 nm. Points to natural blue sapphire.", lines: [[450, 3], [460, 1], [470, 1]], xrf: "Iron, titanium, gallium. Natural trace elements.", ftir: "No heat-related peaks.", lw: { a: [0.10, 0.03, 0.02] }, sw: { a: [0.01, 0.01, 0.02] }, dv: { t: 3, a: [0.10, 0.08, 0.35], b: [0.04, 0.03, 0.12] }, pats: { bright: "zoning", dark: "zoning", dv: "zoning" },
    how: "Straight, angular color bands and whole silk. Nature grows flat faces.",
    build(r, p) { p.add("silk", "silk", p.spot(0.22, -0.1, 0.02), [0.36, 0.3, 0.05], { flat: true, rgb: W, op: 0.0016 }); p.add("finger", "fingerprint", p.spot(0.35), [0.24, 0.15, 0.06], { rgb: [0.85, 0.9, 1], op: 0.95 }); for (let i = 0; i < 2; i++) p.add("crystal", "crystal", p.spot(0.42), [0.03, 0.026, 0.02], { rgb: [0.95, 0.95, 0.95] }); } },
  sheat: { ...COR, title: "Natural sapphire, heated", species: "sapphire", family: "blue", origin: "natural", treat: "heated", abs: [1.05, 0.68, 0.14], absB: [1.9, 1.25, 0.3], pat: 3, patAmp: 0.18, diag: ["brokensilk", "halo", "zoning", "crystal", "fingerprint"], proof: ["spec", "xrf"], spec: "A weak iron band at 450 nm. Points to natural blue sapphire.", lines: [[450, 1]], xrf: "Iron, titanium, gallium. Natural trace elements.", ftir: "Nothing conclusive.", lw: { a: [0.06, 0.02, 0.02] }, sw: { t: 3, a: [0.02, 0.03, 0.05], b: [0.30, 0.42, 0.48] }, dv: { t: 3, a: [0.25, 0.32, 0.55], b: [0.05, 0.05, 0.15] }, pats: { bright: "zoning", dark: "zoning", dv: "zoning", sw: "chalky" },
    how: "The furnace dissolved the silk into dots to deepen the blue. Common and accepted, as long as you say so.",
    build(r, p) { p.add("silk", "brokensilk", p.spot(0.2, -0.1, 0.03), [0.36, 0.3, 0.05], { flat: true, rgb: [1, 1, 0], op: 0.0026 }); const c = p.spot(0.35, -0.25, 0.02); p.add("crystal", "crystal", c, [0.024, 0.022, 0.02], { rgb: W }); p.add("halo", "halo", c, [0.12, 0.1, 0], { rgb: [0.95, 0.97, 1], op: 0.95, face: 0.7 }); } },
  sflame: { ...COR, title: "Flame-fusion sapphire (Verneuil)", species: "sapphire", family: "blue", origin: "flame", treat: null, abs: [0.95, 0.55, 0.08], absB: [2.3, 1.5, 0.3], pat: 1, patAmp: 0.30, soft: 0.012, diag: ["striae", "bubble"], proof: ["xrf", "spec"], spec: "No iron band at 450 nm. Suspicious in a blue sapphire.", lines: [], xrf: "Titanium and iron only. No gallium.", ftir: "Nothing useful.", lw: { a: [0.012, 0.012, 0.02] }, sw: { t: 1, a: [0.10, 0.20, 0.20], b: [0.38, 0.55, 0.48] }, dv: { t: 1, a: [0.3, 0.45, 0.6], b: [0.05, 0.08, 0.2] }, pats: { bright: "striae", dark: "striae", dv: "striae", sw: "striae" },
    how: "The color bands curve. Straight means nature, curved means a flame.",
    build(r, p) { for (let i = 0, n = r.i(4, 7); i < n; i++) { const b = r.r(0.006, 0.016); p.add("bubble", "bubble", p.spot(0.42), [b, b, b], {}); } } },
  enat: { ...EM, title: "Natural emerald, oiled", origin: "natural", treat: "oil", pat: 3, patAmp: 0.10, diag: ["threephase", "crystal", "fingerprint", "flash"], proof: ["ftir"], rfi: "1.577 to 1.583. Doubly refractive, 0.006. Fits natural emerald.", xrf: "Chromium, vanadium and iron.", ftir: "Natural water peaks, plus oil in the cracks. Nearly every emerald gets oiled.", lw: { a: [0.05, 0.055, 0.02] }, pats: {},
    how: "A jagged pocket of ancient brine with a bubble and a salt cube inside. Oil in the cracks is normal, but it goes on the report.",
    build(r, p) { for (let i = 0; i < 4; i++) { const b = r.r(0.06, 0.1); p.add("three", "threephase", p.spot(0.4, -0.25, 0.08), [b, b * 0.32, 0.004], { face: 0.85, rgb: W }); } for (let i = 0; i < 2; i++) p.add("filled", "flash", p.spot(0.45, -0.25, 0.05), [r.r(0.18, 0.26), r.r(0.1, 0.15), 0.05], { rgb: W, face: 0.6 }); p.add("finger", "fingerprint", p.spot(0.42), [0.24, 0.14, 0.06], { rgb: [0.85, 1, 0.9], op: 0.9 }); p.add("crystal", "crystal", p.spot(0.42), [0.035, 0.03, 0.03], { rgb: [0.9, 0.95, 0.85] }); } },
  ehydro: { ...EM, title: "Hydrothermal emerald", origin: "hydro", treat: null, pat: 2, patAmp: 0.32, diag: ["chevron", "nailhead"], proof: ["ftir", "xrf"], rfi: "1.571 to 1.577. Doubly refractive, 0.006. Low for a natural emerald.", xrf: "Chromium with nickel, copper and chlorine from the autoclave.", ftir: "Chlorine-related peaks. Hydrothermal.", lw: { a: [0.22, 0.02, 0.02] }, dv: { t: 2, a: [0.6, 0.03, 0.06], b: [0.2, 0.03, 0.05] }, pats: { bright: "chevron", dark: "chevron", dv: "chevron" },
    how: "Chevron graining and nail-head spicules all pointing the same way.",
    build(r, p) { for (let i = 0; i < 5; i++) { const c = p.spot(0.42, -0.2, 0.08), l = r.r(0.05, 0.09); p.line("needle", "nailhead", [c[0] - l, c[1], c[2]], [c[0] + l, c[1] + 0.01, c[2]], 0.011, { rgb: [0.95, 1, 0.95], taper: true }); p.add("crystal", "nailhead", [c[0] + l, c[1] + 0.01, c[2]], [0.013, 0.015, 0.014], { rgb: [0.95, 1, 0.95] }); } } },
  eflux: { ...EM, title: "Flux-grown emerald", origin: "flux", treat: null, diag: ["veil", "platinum"], proof: ["ftir", "rfi"], rfi: "1.561 to 1.564. Doubly refractive, 0.003. Too low for a natural emerald.", xrf: "Chromium with molybdenum and vanadium from the flux.", ftir: "No water at all. Natural emerald always has some.", lw: { a: [0.55, 0.03, 0.03] }, sw: { a: [0.3, 0.02, 0.02] }, dv: { t: 3, a: [0.85, 0.03, 0.06], b: [0.35, 0.03, 0.05] }, pats: {},
    how: "Wispy veils like cigarette smoke, bone dry, and a red glow under long-wave UV.",
    build(r, p) { for (let i = 0; i < 4; i++) p.add("finger", "veil", p.spot(0.42, -0.25, 0.08), [r.r(0.22, 0.36), r.r(0.12, 0.2), 0.16], { rgb: [0.95, 1, 0.95], op: 1.2, face: 0.55 }); for (let i = 0; i < 2; i++) p.add("plate", "platinum", p.spot(0.4), [0.03, 0.03, 0], { rgb: [0.95, 0.95, 0.9], face: 0.6 }); } },
};
Object.assign(TAGS, {
  chalky: { name: "Chalky glow", is: "A dull white-blue film under short-wave UV. Furnaces often leave one." },
  afterglow: { name: "Afterglow", is: "It keeps glowing after the UV goes off. In diamond that points strongly to HPHT growth." },
  orange: { name: "Orange glow", is: "Nitrogen caught next to gaps in the crystal. Common in untreated CVD, very rare in natural stones." },
});

function natDiamond(r, p, g, grade) {
  if (grade <= 1) return;
  const b = g(0.05);
  if (grade <= 3) { for (let i = 0, n = r.i(2, 4); i < n; i++) p.add("crystal", "crystal", p.spot(0.45), [b, b * 0.9, b * 0.8], { rgb: [0.95, 0.95, 0.95], form: 0.4 }); p.add("cloud", "pinpoints", p.spot(0.4), [0.07, 0.06, 0.04], { rgb: W, op: 0.0025 }); return; }
  const col = r.pick([[0.85, 0.25, 0.18], [0.45, 0.72, 0.35], [0.95, 0.95, 0.95], [0.95, 0.95, 0.95]]); // garnet, olivine, diamond
  for (let i = 0, n = r.i(1, 3); i < n; i++) { const k = i ? r.r(0.3, 0.6) : 1; p.add("crystal", "crystal", p.spot(0.42), [b * k, b * k * 0.85, b * k * 0.8], { rgb: col }); }
  p.add("feather", "feather", p.spot(0.5), [b * r.r(1.4, 2.2), b * r.r(0.9, 1.5), 0.02], { rgb: [0.92, 0.94, 0.96], face: 0.5 });
  if (r.chance(0.7)) p.add("cloud", "pinpoints", p.spot(0.35), [0.16, 0.13, 0.09], { rgb: W, op: 0.0028 });
  if (r.chance(0.5)) { const c = p.spot(0.4); p.line("needle", "needle", c, [c[0] + r.r(-0.1, 0.1), c[1] + r.r(-0.1, 0.1), c[2] + 0.05], 0.0025, { rgb: W }); }
}

// How big the grade-setting inclusion is, by clarity grade.
const SIZE = [0, 0, 0.0045, 0.0062, 0.0095, 0.014, 0.024, 0.036, 0.065, 0.10, 0.15];
const NAMES = { white: "RD", red: "OV", blue: "OV", green: "EC" };

export function makeStone(kind, seed, opt = {}) {
  const K0 = KINDS[kind], r = rng(seed * 7919 + 13), cut = CUTS[K0.cut], features = [];
  let grade = null;
  if (K0.species === "diamond") {
    const range = { dnat: [1, 9], dnat2: [2, 6], hearly: [5, 8], hmod: [2, 5], cearly: [4, 7], cmod: [2, 4], ddrill: [7, 8], dfill: [8, 9] }[kind]; grade = opt.grade ?? r.i(...range);
  }
  const quat = (z, roll) => { // turns local z onto the given direction, after a roll about it
    const s = norm(Math.abs(z[2]) > 0.99 ? [1, 0, 0] : cross([0, 0, 1], z)), a = Math.acos(Math.max(-1, Math.min(1, z[2]))) / 2, q = [s[0] * Math.sin(a), s[1] * Math.sin(a), s[2] * Math.sin(a), Math.cos(a)], w = [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)];
    return [q[3] * w[0] + q[0] * w[3] + q[1] * w[2] - q[2] * w[1], q[3] * w[1] - q[0] * w[2] + q[1] * w[3] + q[2] * w[0], q[3] * w[2] + q[0] * w[1] - q[1] * w[0] + q[2] * w[3], q[3] * w[3] - q[0] * w[0] - q[1] * w[1] - q[2] * w[2]];
  };
  const p = {
    spot(rad, lo = -0.32, hi = 0.12) { for (let i = 0; i < 200; i++) { const a = r() * 6.283, q = rad * Math.sqrt(r()) * (i > 100 ? 0.5 : 1), c = [Math.cos(a) * q, Math.sin(a) * q, r.r(lo, hi)]; if (inside(cut, c, 0.07) && !features.some((f) => f.kind !== 5 && f.kind !== 4 && Math.hypot(f.c[0] - c[0], f.c[1] - c[1]) < (i < 60 ? 0.13 : 0.04))) return c; } return [0.05, 0.05, 0]; },
    top(c) { return cut.planes[0][3] - 0.002; },
    add(k, tag, c, s, o = {}) {
      const face = o.face ?? (o.flat ? 1 : 0.35); // 1: lies flat, facing the table
      const z = o.flat ? [0, 0, 1] : norm([r.r(-1, 1) * (1.15 - face), r.r(-1, 1) * (1.15 - face), o.tilt != null ? 1 / Math.max(o.tilt, 0.05) : 0.25 + face]);
      const seedv = o.form != null ? (o.form / 7.31) : r();
      features.push({ kind: K[k], tag, c, s, q: quat(z, o.flat ? 0 : r() * 6.283), seed: seedv, rgb: o.rgb || W, op: o.op ?? 1, name: k });
    },
    line(k, tag, a, b, rad, o = {}) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), x = d.map((v) => v / l), e = norm(Math.abs(x[2]) > 0.9 ? [0, 1, 0] : cross([0, 0, 1], x)); // local x along the line
      const y = norm(cross(cross(x, e), x)), z = cross(x, y), m = [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]], t = m[0][0] + m[1][1] + m[2][2];
      let q; if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
      else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = 2 * Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]); q = [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]; }
      else if (m[1][1] > m[2][2]) { const s = 2 * Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]); q = [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]; }
      else { const s = 2 * Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]); q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]; }
      features.push({ kind: K[k], tag, c: a.map((v, i) => (v + b[i]) / 2), s: [l / 2, rad, rad], q, seed: o.taper ? -1 : 1, rgb: o.rgb || W, op: 1, name: k });
    },
  };
  const g = (d) => (grade == null ? d : SIZE[grade] || 0.004);
  K0.build(r, p, g, grade);
  const ct = Math.round(r.r(0.7, 2.4) * 100) / 100, dens = { diamond: 3.52, moissanite: 3.22, cz: 5.8, ruby: 4, spinel: 3.6, glass: 3.4, sapphire: 4, emerald: 2.72 }[K0.species];
  const dia = 6.45 * Math.cbrt(ct * 3.52 / dens) * (K0.cut === "round" ? 1 : 1.08);
  const st = { ...K0, kind, seed, features, clarity: grade, ct, radius: dia / 2, mm: dia, shape: NAMES[K0.family], serial: String(r.i(2100000000, 2599999999)) };
  if (K0.species === "diamond" && !K0.fancy) st.color = kind === "hmod" ? r.pick(["D", "D", "E", "F"]) : kind === "cmod" ? r.pick(["D", "E", "F", "G"]) : kind === "cearly" ? r.pick(["J", "K", "L"]) : r.pick(["E", "F", "G", "H", "I", "J"]);
  if (K0.fancy) st.color = "Fancy yellow";
  if (st.color && !K0.fancy && K0.origin === "natural") st.abs = K0.abs.map((v, i) => v + "DEFGHIJ".indexOf(st.color) * [0.002, 0.004, 0.012][i]);
  // GIA's own rule since October 2025: Premium needs VVS or better, D color and excellent finish; Standard needs VS and J or better.
  if (K0.species === "diamond" && K0.origin !== "natural") st.lab = K0.fancy ? 2 : grade <= 3 && st.color === "D" ? 0 : grade <= 5 && "DEFGHIJ".includes(st.color) ? 1 : 2;
  if (opt.inscription) st.inscription = opt.inscription === "lab" ? `LABORATORY-GROWN  LG ${st.serial}` : `GIA ${st.serial}`;
  return st;
}

export function truth(st) { return { species: st.species, origin: st.origin, treat: st.treat, clarity: st.species !== "diamond" ? null : st.origin === "natural" ? (st.treat === "filled" ? null : CLARITY[st.clarity]) : LAB_GRADES[st.lab] }; }
export function needs(sp, or, tr) { return { origin: !!originsFor[sp], treat: !!(originsFor[sp] && or && treatsFor(sp, or)), clarity: sp === "diamond" && or && !(or === "natural" && (!tr || tr === "filled")) ? (or === "natural" ? CLARITY : LAB_GRADES) : null }; }

// ans: {species, origin, treat, clarity}; notes: tags called on real features [{tag, truth}]; tests: ids run.
export function score(st, ans, notes, tests, need = 2) { // need: solid findings wanted, fewer when the shift's tools can't show two
  const t = truth(st), rows = [], lab = !!t.origin, put = (label, you, was, pts, max) => rows.push({ label, you, was, pts, max });
  const okS = ans.species === t.species, clar = t.clarity != null;
  put("Stone", SPECIES[ans.species], SPECIES[t.species], okS ? (lab ? 20 : 75) : 0, lab ? 20 : 75);
  if (lab) {
    const okO = okS && ans.origin === t.origin, half = okS && ans.origin && ans.origin !== "natural" && t.origin !== "natural" && !okO, m = clar || !t.treat ? 35 : 40, mo = t.treat ? m : 55;
    put("Origin", ORIGINS[ans.origin] || "None given", ORIGINS[t.origin], okO ? mo : half ? Math.round(mo * 0.4) : 0, mo);
    if (t.treat) { const mt = clar ? 15 : 15, ok = okO && ans.treat === t.treat; put(t.origin === "natural" ? "Treatment" : "Era", TREATS[ans.treat] || "None given", TREATS[t.treat], ok ? mt : 0, mt); }
    if (clar) { const L = t.origin === "natural" ? CLARITY : LAB_GRADES, d = okO ? Math.abs(L.indexOf(ans.clarity) - L.indexOf(t.clarity)) : 9; put(t.origin === "natural" ? "Clarity" : "Quality", ans.clarity || "None given", t.clarity, d === 0 ? 15 : d === 1 && L === CLARITY ? 10 : 0, 15); }
  }
  const have = rows.reduce((s, r) => s + r.max, 0), max = 100 - have;
  const good = new Set(notes.filter((n) => n.tag === n.truth && st.diag.includes(n.tag)).map((n) => n.tag)), proofs = tests.filter((x) => st.proof.includes(x)), ev = good.size + proofs.length, wrong = notes.filter((n) => n.tag !== n.truth).length;
  rows.push({ label: "Evidence", you: `${ev} solid finding${ev === 1 ? "" : "s"}${wrong ? `, ${wrong} misread` : ""}`, was: `${need} needed`, pts: Math.max(0, Math.round(max * Math.min(1, ev / need)) - wrong * 3), max });
  return { rows, total: rows.reduce((s, r) => s + r.pts, 0), good: [...good], proofs };
}
