// The six chapters: where everything stands, what counts for the list, and what God does about it.
import { headingOf, dirOf, dist, pick, wrap } from "./sim.js";
const face = (dx, dz) => headingOf(dx, dz), PI = Math.PI, TAU = PI * 2;
const decor = (w, kind, x, z, o = {}) => { (w.decor ||= []).push({ kind, x, z, rot: 0, s: 1, ...o }); const e = { tag: kind, art: w.decor.at(-1) }; if (o.r) w.round(x, z, o.r, o.h ?? 3, e); if (o.w) w.box(x, z, o.w, o.d, o.h ?? 3, e); };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;

// The Hare sees a head-on bonk coming and hops out of the way. He does not see it when he is admiring himself.
const hare = (w, x, z, o = {}) => w.npc("hare", x, z, {
  name: "Hare", ht: 2.5, calm: true, preen: false, clock: 0, ...o,
  dodge(w, n) { if (n.preen || n.state !== "routine") return false; const u = w.turtle, a = Math.atan2(n.x - u.x, n.z - u.z) + (w.rand() < 0.5 ? 1.4 : -1.4); n.hop = [Math.sin(a) * 6, Math.cos(a) * 6]; n.hopT = 0.35; n.vy = w.low ? 2.5 : 6; n.y += 0.02; w.speak(n, pick(w, ["Too slow!", "Ha! Missed!", "Is that your top speed?", "I could do this asleep. I once did."])); w.emit("dodge", { npc: n }); return true; },
  brain(w, n, dt, chase) {
    n.clock += dt; const c = n.clock % 6; n.preen = c > 3; n.act = n.preen ? "preen" : null;
    if (n.hopT > 0) { n.hopT -= dt; n.x += n.hop[0] * dt; n.z += n.hop[1] * dt; w.push(n); if (n.hopT <= 0) n.clock = 1.8; return; }
    const [hx, hz] = n.home; if (!n.preen && Math.hypot(n.x - hx, n.z - hz) > 0.5) chase(hx, hz, 3); else if (n.preen) n.h += wrap(n.face - n.h) * Math.min(1, dt * 6); else { const u = w.turtle; if (dist(n, u) < 6) { n.look = u; n.h += wrap(headingOf(u.x - n.x, u.z - n.z) - n.h) * Math.min(1, dt * 6); } else n.h += wrap(n.face - n.h) * Math.min(1, dt * 4); }
    if (c < dt && dist(n, w.turtle) < 9) w.speak(n, pick(w, n.boasts || ["Good hair day. Every day."]));
  },
});
const own = (n, ...props) => { n.items = props; n.belongings = [...props]; };

// 1 -----------------------------------------------------------------------------------------------------------------
const village = {
  id: "village", title: "The Village Green", place: "Little Dawdling", music: "village",
  verse: ["Seymour the turtle had won a great race,", "and hurried home (slowly) to look at his place", "upon the new statue. He stopped. He grew hot.", "They'd carved it of somebody else. He was NOT."],
  bounds: { x0: -19, x1: 19, z0: -15, z1: 15 }, start: [5, 13], startH: 0, spare: 1,
  water: (x, z) => ((x - 11) / 4.6) ** 2 + ((z - 6) / 3.7) ** 2 < 1,
  shore: (x, z) => { const a = Math.atan2((z - 6) / 3.7, (x - 11) / 4.6); return [11 + Math.cos(a) * 6, 6 + Math.sin(a) * 5]; },
  ground: () => 0,
  build(w) {
    const r = seeded(11);
    decor(w, "church", -14.5, -14, { w: 7, d: 6.5, h: 9 });
    for (const [x, z, rot, c] of [[-4, -16.6, 0, 0], [3.4, -17, 0, 1], [11, -16.8, 0, 2], [-20.4, -4, PI / 2, 3], [-20.8, 4, PI / 2, 1]]) decor(w, "cottage", x, z, { rot, c, w: rot ? 5 : 6, d: rot ? 6 : 5, h: 6 });
    for (const [x, z, s] of [[17.4, -13, 1.25], [17.8, -5, 1.05], [-17.8, 13.6, 1.1], [7.6, -14.4, 0.8], [-8.6, -14.6, 0.9]]) decor(w, "tree", x, z, { s, r: 0.55, c: Math.floor(r() * 3) });
    for (let i = 0; i < 9; i++) decor(w, "bush", 18.6 - r(), -2.4 + i * 2.1, { s: 0.8 + r() * 0.5 });
    for (let i = 0; i < 16; i++) decor(w, "bush", -18 + i * 2.45, 15.2 + r() * 0.5, { s: 0.7 + r() * 0.4, c: 1 });
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; decor(w, i % 3 ? "reeds" : "pebble", 11 + Math.cos(a) * (4.9 + r() * 0.4), 6 + Math.sin(a) * (4 + r() * 0.4), { s: 0.7 + r() * 0.6, rot: r() * 6 }); }
    decor(w, "lily", 12.4, 5.2, {}); decor(w, "lily", 9.8, 7.4, { s: 0.8 }); decor(w, "lily", 13, 7.4, { s: 0.7 });
    decor(w, "bunting", -3, -11.5, { to: [6, -11.9], h0: 4.2 }); decor(w, "bunting", 6, -11.9, { to: [15.5, -11.5], h0: 4.2 }); for (const [x, z] of [[-3, -11.5], [6, -11.9], [15.5, -11.5]]) decor(w, "pole", x, z, { r: 0.15 });
    decor(w, "stall", 10.5, -11.5, { c: 0, w: 3.6, d: 1.4, h: 1.2 }); decor(w, "stall", 1.4, -11.3, { c: 1, w: 3.6, d: 1.4, h: 1.2, goods: "buns" }); decor(w, "signpost", 6.8, 11.6, { r: 0.2 });
    decor(w, "bench", -4.4, 4.6, { rot: 0.4, r: 0.7, h: 0.8 }); decor(w, "lamp", 4.6, -5.4, { r: 0.16 }); decor(w, "lamp", -5.6, 2, { r: 0.16 });
    // the garden
    for (let i = 0; i < 7; i++) { decor(w, i === 3 ? "fencehole" : "fence", -17.6 + i * 1.5, 4.2, {}); if (i < 5) decor(w, "fence", -7.8, 5.6 + i * 1.5 + 1.6, { rot: PI / 2 }); }
    w.box(-16.1, 4.2, 4.4, 0.25, 0.9, { tag: "garden fence" }); w.box(-10, 4.2, 4.6, 0.25, 0.9, { tag: "garden fence" }); w.box(-13.1, 4.2, 1.6, 0.25, 0.9, { tag: "loose board", only: (e) => e !== w.turtle }); // a loose board, turtle-sized
    w.box(-7.8, 10.2, 0.25, 7.4, 0.9, { tag: "garden fence" });
    for (let i = 0; i < 12; i++) decor(w, i % 4 === 3 ? "marrow" : "cabbage", -16.6 + (i % 6) * 1.35, 9.4 + Math.floor(i / 6) * 1.7, { s: 0.8 + r() * 0.3, rot: r() * 6 });
    decor(w, "rocks", 3.2, 9.6, { s: 1 }); decor(w, "rocks", -2.6, 12.6, { s: 0.8 });
    for (let i = 0; i < 60; i++) { const x = -18 + r() * 36, z = -10 + r() * 24; if (!this.water(x, z) && !(x < -7 && z > 3) && Math.hypot(x, z + 1) > 3) decor(w, i % 3 ? "tuft" : "flowers", x, z, { s: 0.7 + r() * 0.6, rot: r() * 6, c: i % 4 }); }

    const statue = w.prop("statue", 0, -2, { name: "statue", fixed: true, r: 1.35, ht: 5, hp: 3, onBonk(w, p, d) { p.fall = d; if (!w.finalOpen && !p.broken) { p.hp = Math.max(p.hp, 1); if (p.hp === 1) p.hp = 2; } if (p.broken) w.tick("statue"); } });
    w.flags.statue = statue;
    for (const [x, z] of [[-11.6, 6], [-9.6, 12.6], [-16.8, 6.4]]) w.prop("gnome", x, z, { name: "gnome", fixed: true, r: 0.32, ht: 1.1, hp: 1, onBonk(w, p) { p.solid = false; p.gone = true; w.tick("gnomes"); } });
    for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0; w.prop("can", 14 + k * 0.62, -9.2, { name: "tin", y: 0.62 * row, r: 0.27, ht: 0.6, mass: 0.35, stack: true, bounce: 0.5, tin: 1, onBonk: spill, onHit: spill }); }
    function spill(w) { for (const p of w.props) if (p.kind === "can" && !p.down) { p.down = true; if (p.asleep) { p.vx = (w.rand() - 0.5) * 9; p.vz = (w.rand() - 0.5) * 9; p.vy = 2 + w.rand() * 5; p.asleep = false; p.spinV = 9; } w.tick("cans"); } }
    w.prop("bell", -8.6, -10.2, { name: "bell", fixed: true, r: 0.7, ht: 3, onBonk(w, p) { p.ring = w.t; w.emit("ring", { x: p.x, z: p.z }); w.tick("bell"); const v = w.npcs.find((n) => n.kind === "vicar"); if (v.state === "routine") w.speak(v, "Is it Sunday already?"); } });
    w.prop("scarecrow", -16.4, 12.4, { name: "scarecrow", fixed: true, r: 0.4, ht: 2.6 });
    w.prop("ball", 7, 0.5, { name: "football", r: 0.42, ht: 0.8, mass: 0.5, bounce: 0.65, drag: 0.8 });
    w.prop("bucket", 4.6, 6.4, { name: "bucket", r: 0.34, mass: 0.7, tin: 1 });
    w.prop("crate", -5, -8.6, { name: "crate", r: 0.55, ht: 0.95, mass: 1.6 });
    const hat = w.prop("hat", 0, 0, { name: "hat", slot: "head", bite: "carry", small: true, r: 0.36, ht: 0.3, mass: 0.3 }), can = w.prop("wateringcan", 0, 0, { name: "wateringcan", slot: "hand", bite: "carry", small: true, r: 0.3, mass: 0.5, tin: 1 });

    const g = w.npc("gardener", -10, 9, { name: "gardener", guards: ["gnome", "wateringcan"], swimLines: ["My wellies are full!", "This is not what I meant by watering."], route: [{ x: 5.6, z: 4.6, t: 5.5, face: face(1, 0.25), act: "work", say: "Fill 'er up." }, { x: -5.6, z: 3, t: 0.1 }, { x: -5.6, z: 13.6, t: 0.1 }, { x: -9.4, z: 14.2, t: 0.1 }, { x: -13, z: 13.4, t: 4, face: face(0, -1), act: "work", say: ["Morning, cabbages.", "Grow, you leafy cowards."] }, { x: -9.4, z: 14.2, t: 0.1 }, { x: -5.6, z: 13.6, t: 0.1 }, { x: -5.6, z: 3, t: 0.1 }] });
    own(g, can); g.x = -4; g.z = 3.6;
    const v = w.npc("vicar", -7, -6, { name: "vicar", route: [{ x: -7, z: -7, t: 4, face: face(1, 1), say: ["Bless you. And you.", "Lovely day for it."] }, { x: -3.6, z: 1, t: 3, face: face(1, -0.6), say: "Handsome animal, the hare." }, { x: 2, z: -8.8, t: 3, face: face(0, -1), say: "One bun. For the poor." }] }); own(v, hat);
    w.npc("baker", 1.6, -9.2, { name: "baker", face: face(0, 1), guards: ["crate"], route: null });
    w.npc("boy", 13, -7, { name: "boy", ht: 1.7, speed: 2.6, route: [{ x: 13.6, z: -6.6, t: 4, face: face(0, -1), act: "cheer", say: ["Three throws for a penny!", "It's rigged."] }, { x: 7, z: -1, t: 2 }, { x: 15.6, z: -0.6, t: 2 }], guards: ["can"], temper: 0.6 });
    w.npc("mayor", 3.2, 0.8, { name: "mayor", temper: 0.8, guards: ["statue"], route: [{ x: 3.2, z: 0.6, t: 6, face: face(-1, -0.8), act: "cheer", say: ["Fastest animal in the parish!", "It cost us the roof fund.", "Second place? Never heard of him."] }, { x: -2.8, z: -5.4, t: 4, face: face(1, 1) }] });

    w.task("rock", "Be mistaken for a rock", { hint: "Annoy somebody, then hold SHELL until they give up." });
    w.task("cans", "Win at tin can alley without paying", { need: 6, hint: "The pyramid of cans, by the striped stall." });
    w.task("gnomes", "Settle a score with three gnomes", { need: 3, hint: "They are in the garden. They know what they did." });
    w.task("pond", "Introduce the gardener to the pond", { hint: "He fills his can at the water's edge. BASH him from behind." });
    w.task("hat", "Give the vicar's hat to the scarecrow", { hint: "Bonk the vicar, BITE the hat, carry it to the garden. There is a hole in the fence just your size." });
    w.task("bell", "Call everybody to church", { hint: "There is a bell on a post beside the church." });
    w.task("statue", "Topple the statue of the Hare", { final: true, hint: "Three good bonks." });
  },
  on(w, e) {
    if (e.type === "rock") w.tick("rock");
    if (e.type === "splash" && e.npc?.kind === "gardener") w.tick("pond");
    if (e.type === "drop" && e.prop.kind === "hat" && near(e.prop, -16.4, 12.4, 2.2)) { e.prop.ghost = true; w.flags.scarehat = true; Object.assign(e.prop, { x: -16.4, z: 12.4, y: 2.45, h: 0.4 }); w.tick("hat"); }
    if (e.type === "break" && e.prop.kind === "statue") for (const n of w.npcs) { n.state = "routine"; n.anger = 0; w.speak(n, pick(w, ["Gosh.", "The Hare!", "Somebody fetch glue.", "That was the roof fund!"]), 4); }
  },
  poses: [[-13, 9], [14, -7], [0, 1]],
  zones: () => [["Scarecrow", -16.4, 12.4, 2.2, "Drop the vicar's hat here."]], // rings for debug mode; the rules above do the work
};

// 2 -----------------------------------------------------------------------------------------------------------------
const seaX = (z) => 9.5 + Math.sin(z * 0.45) * 0.7;
const onPier = (x, z) => z > -1.6 && z < 1.6 && x < 19.6;
const wedding = {
  id: "wedding", title: "The Hare's Wedding", place: "Pebblewick-on-Sea", music: "wedding",
  verse: ["The Hare had gone off to be wed by the sea,", "with cake, and a quartet (well, nearly: just three).", "An invite had gone to each creature in town", "but one, who arrived with his eyebrows well down."],
  bounds: { x0: -19, x1: 21, z0: -15, z1: 15 }, start: [-3, 13], startH: 0, spare: 1,
  water: (x, z) => x > seaX(z) && !onPier(x, z), shore: (x, z) => [seaX(z) - 1.6, z],
  ground: () => 0,
  build(w) {
    const r = seeded(5), L = w.level;
    for (let i = 0; i < 6; i++) decor(w, "beachhut", -14 + i * 4.1, -16, { c: i, w: 2.8, d: 2.6, h: 4 });
    for (const [z, c] of [[-10, 2], [-2.8, 0], [4.6, 3], [11.6, 1]]) decor(w, "townhouse", -21, z, { rot: PI / 2, c, w: 4, d: 6.4, h: 8 });
    decor(w, "pier", 14, 0, {}); for (const [x, z] of [[11, 8], [15.5, -9], [18, 9.5], [13.5, 13.5], [19, -5]]) decor(w, "buoy", x, z, { s: 0.7 + r() * 0.5, c: Math.floor(r() * 2) });
    decor(w, "icecream", -14, -9.6, { rot: 0.2, w: 4.6, d: 2.4, h: 3 }); decor(w, "arch", 4.4, -9, { rot: 0 }); for (const x of [2.7, 6.1]) w.round(x, -9, 0.3, 3, { tag: "wedding arch post" });
    for (let i = 0; i < 12; i++) decor(w, "chair", 1.2 + (i % 4) * 1.6 + (i % 4 > 1 ? 0.9 : 0), -4.8 + Math.floor(i / 4) * 1.5, { rot: PI, r: 0.3, h: 0.7 });
    decor(w, "carpet", 4.4, -5, {});
    decor(w, "bandstand", -11.5, 3.6, {}); decor(w, "palm", -8, 10.6, { r: 0.3, s: 1.1 }); decor(w, "palm", -16.6, -5, { r: 0.3 }); decor(w, "palm", 7, 12.6, { r: 0.3, s: 0.9 }); decor(w, "sandcastle", 2.4, 11, { r: 0.8, h: 0.8 }); decor(w, "parasol", -1.6, 7.6, { r: 0.12, c: 0 }); decor(w, "parasol", 5.6, 8.4, { r: 0.12, c: 1 }); decor(w, "towel", -0.8, 8.4, { rot: 0.5 }); decor(w, "towel", 6.4, 9.4, { rot: -0.3, c: 1 });
    decor(w, "table", -7, -10.8, { r: 0.9, h: 1, c: 0 }); decor(w, "table", -11, -12.6, { r: 0.9, h: 1, c: 1 });
    for (let i = 0; i < 40; i++) { const z = -14 + r() * 28; decor(w, i % 3 ? "pebble" : "shellbit", seaX(z) - 0.6 - r() * r() * 9, z, { s: 0.4 + r() * 0.7, rot: r() * 6 }); }
    decor(w, "bunting", -8, 10.6, { to: [-1.6, 7.6], h0: 3.1 });
    w.solids.push({ x: 0, z: 0, w: 0, d: 0, h: -9 });

    w.prop("cake", -5.4, -5.4, { name: "cake", fixed: true, r: 1.15, ht: 4, hp: 1, onBonk(w, p, d) { if (p.fall) return; p.fall = d; w.tick("cake"); for (const n of w.npcs) if (dist(n, p) < 6) w.speak(n, pick(w, ["THE CAKE!", "It was lemon!", "Six months, that took."])); for (let i = 0; i < 7; i++) w.prop("slice", p.x + d[0] * 1.4, p.z + d[1] * 1.4, { name: "cake", y: 1 + i * 0.3, vx: d[0] * 5 + (w.rand() - 0.5) * 6, vz: d[1] * 5 + (w.rand() - 0.5) * 6, vy: 3 + w.rand() * 3, r: 0.28, mass: 0.3, small: true, bite: "eat", asleep: false, c: i % 3, onBite(w, p) { p.gone = true; w.emit("eat", {}); } }); } });
    for (const [x, z, c] of [[2.7, -7.8, 0], [6.1, -7.8, 1], [-3, -9.4, 2], [-8.6, 0.6, 3], [8.6, 2.6, 4]]) w.prop("balloon", x, z, { name: "balloon", fixed: true, solid: false, r: 0.6, ht: 3, c, bite: "pop", onBonk: pop, onBite: pop });
    function pop(w, p) { if (p.gone) return; p.gone = true; w.emit("pop", { x: p.x, z: p.z, y: 2.6, c: p.c }); w.tick("balloons"); }
    const cam = w.prop("camera", -0.4, 2, { name: "camera", fixed: true, r: 0.4, ht: 2, onBonk(w, p) { p.shake = 0.5; } }); w.flags.cam = cam; w.flags.photo = [4.4, 1.6]; decor(w, "photospot", 4.4, 1.6, {}); decor(w, "backdrop", 6.9, 1.7, { rot: -PI / 2, w: 0.3, d: 0.3, h: 1 });
    w.prop("rope", 18, 1.35, { name: "rope", fixed: true, r: 0.3, ht: 0.9, bite: "pull", onBonk: loose, onBite: loose }); w.flags.boat = { x: 17.6, z: 3.5, out: 0, bob: 0 };
    function loose(w, p) { if (p.cut) return; p.cut = true; p.bite = null; w.tick("boat"); w.speak(w.flags.best, "I say! I SAY!", 4); w.emit("snap", { x: p.x, z: p.z }); }
    w.prop("beachball", 3.4, 7, { name: "beachball", r: 0.55, ht: 1.1, mass: 0.35, bounce: 0.75, drag: 0.6 }); w.prop("bucket", 3.8, 12, { name: "bucket", r: 0.34, mass: 0.6, tin: 1, c: 1 });
    const cushion = w.prop("rings", 0, 0, { name: "rings", slot: "hand", bite: "carry", lowSlung: true, small: true, r: 0.3, mass: 0.4 });

    const groom = hare(w, 7.3, -10.6, { face: face(1, 0.1), kind2: "groom", boasts: ["Aren't I lucky? I mean, isn't she?", "I shall now thank myself.", "To me!"], swimLines: ["MY TAIL. Coat and otherwise.", "This was a RENTAL!"] }); w.flags.groom = groom;
    w.npc("bride", 4.4, -10.6, { name: "bride", face: face(0, 1), calm: true, route: null, bonkLines: ["Honestly? Fair."] });
    const page = w.npc("page", 0.4, -8, { name: "pageboy", ht: 1.7, speed: 2, temper: 0.8, route: [{ x: -1, z: -8.4, t: 3, face: face(1, 0) }, { x: -1.4, z: 0, t: 2 }, { x: 0.2, z: 4.6, t: 3, say: "Don't drop them. Don't drop them." }] }); own(page, cushion);
    w.npc("photographer", -1.5, 2, { name: "photographer", face: face(1, 0), act: "work", guards: ["camera"], route: null, temper: 0.6 });
    for (const [x, z, k] of [[-12.6, 2.6, "fiddler"], [-10.4, 2.8, "cellist"], [-11.6, 5, "horn"]]) w.npc("musician", x, z, { name: k, inst: k, play: true, temper: 0.35, face: face(1, 0.3), act: "play", onBonk(w, n) { if (n.play) { n.play = false; n.act = null; w.emit("hush", {}); w.tick("music"); } } });
    w.flags.best = w.npc("bestman", 17.6, 3.5, { name: "bestman", calm: true, fixed: true, brain(w, n) { const b = w.flags.boat; n.x = b.x; n.z = b.z; n.y = 0.05; n.h = face(1, 0.2); } });
    for (const [x, z] of [[2, -2], [6.6, -3.2], [-8.6, -12]]) w.npc("guest", x, z, { name: "guest", c: x, temper: 0.7, route: [{ x, z, t: 5, say: ["Which one is she marrying?", "I'm only here for the buffet.", "They invited everyone but the turtle."] }, { x: x - 2.4, z: z + 1.6, t: 4 }] });

    w.task("cake", "Cut the cake (with head)", { hint: "It is the tall white thing. You cannot miss it. Do not miss it." });
    w.task("music", "Ask the quartet to stop", { need: 3, hint: "There are three of them. Bonk all three." });
    w.task("photo", "Be in the wedding photograph", { hint: "Stand on the taped cross in front of the camera when it flashes." });
    w.task("balloons", "Pop five balloons", { need: 5, hint: "BITE or BASH them at the string." });
    w.task("rings", "Give the rings to the sea", { hint: "The pageboy has them on a cushion. BITE it, and drop it in the water." });
    w.task("boat", "Set the best man adrift", { hint: "BITE the mooring rope at the end of the pier." });
    w.task("groom", "Bonk the Hare into the sea", { final: true, hint: "He dodges if he sees you. Wait until he takes his mirror out." });
  },
  zones: (w) => [["Photograph", ...w.flags.photo, 1.5, "Stand here when the camera flashes."]],
  onFinal(w) { const n = w.flags.groom; n.home = [7.9, 6.4]; n.face = face(1, 0.1); w.speak(n, "A few words. By the water. About me.", 4); },
  update(w, dt) {
    const f = w.flags, b = f.boat, rope = w.props.find((p) => p.kind === "rope"); if (rope.cut) { b.out += dt; b.x = Math.min(20.6, b.x + dt * 0.5); b.z += dt * 0.55; if (b.z > 10) b.z = 10; }
    const c = w.t % 7; f.count = c > 4 ? 7 - c : 0; if (f.lastC !== undefined && c < f.lastC) { w.emit("flash", { x: f.cam.x, z: f.cam.z }); if (near(w.turtle, ...f.photo, 1.5) && f.cam) { f.shot = w.t; w.tick("photo"); w.emit("photo", {}); } } f.lastC = c;
  },
  on(w, e) {
    if (e.type === "splash" && e.prop?.kind === "rings") { e.prop.gone = true; w.tick("rings"); }
    if (e.type === "drop" && e.prop.kind === "rings" && this.water(e.prop.x, e.prop.z)) { e.prop.gone = true; w.tick("rings"); }
    if (e.type === "splash" && e.npc?.kind === "hare") w.tick("groom");
  },
};

// 3 -----------------------------------------------------------------------------------------------------------------
const space = {
  id: "space", title: "The Space Centre", place: "Cape Lettuce", music: "space",
  verse: ["The Hare, being soggy, had made a decision:", "he'd be the first hare on a lunar mission.", "The turtle looked up at the moon, cold and high,", "and thought, very slowly: well, why shouldn't I?"],
  bounds: { x0: -20, x1: 20, z0: -14.5, z1: 14.5 }, start: [15, 12.6], startH: -0.7, spare: 1, exit: [16, 12],
  build(w) {
    const wall = (x, z, wd, d, tall) => { (w.decor ||= []).push({ kind: "wall", x, z, rot: 0, s: 1, wd, d, tall }); w.box(x, z, wd, d, tall ? 5 : 1.6, { tag: "wall", art: w.decor.at(-1) }); };
    wall(-13, -15, 15, 0.5, 1); wall(-20.6, 0, 0.5, 30, 1); wall(-5.4, -11.5, 0.5, 6.5); wall(-5.4, -2.2, 0.5, 5); wall(-5.4, 5, 0.5, 3); wall(-5.4, 12.6, 0.5, 4); wall(-16.5, 0, 8, 0.5); wall(-8, 0, 4.8, 0.5); wall(-13, 14.8, 15, 0.5);
    for (let i = 0; i < 6; i++) decor(w, "locker", -18.6 + i * 1.7 + (i > 2 ? 1.9 : 0), -14, { c: i, w: 1.6, d: 1.1, h: 3.4 });
    decor(w, "bench2", -15.5, -9.2, { w: 4, d: 0.8, h: 0.6 }); decor(w, "mirror", -19.9, -6.4, { rot: PI / 2 }); decor(w, "shower", -18.6, -2, { w: 2, d: 2, h: 3 });
    decor(w, "bigscreen", -20.2, 7.4, { rot: PI / 2 }); decor(w, "console", -14.6, 4.6, { rot: PI / 2, w: 1.4, d: 4.2, h: 1.4 }); decor(w, "console", -14.6, 11, { rot: PI / 2, w: 1.4, d: 4.2, h: 1.4, c: 1 }); decor(w, "console", -10.4, 11.6, { rot: PI / 2, w: 1.4, d: 3, h: 1.4, c: 2 });
    decor(w, "launchpad", 11.5, -7, {}); decor(w, "rocket", 11.5, -7, {}); w.round(11.5, -7, 1.7, 9, { tag: "rocket" }); decor(w, "gantry", 15.6, -10.4, { w: 2, d: 2, h: 9 }); decor(w, "tank", 2.6, -13, { r: 1.5 }); decor(w, "tank", 6.4, -13.2, { r: 1.5, c: 1 }); decor(w, "radar", -1.6, -12.6, { r: 1.2 });
    decor(w, "gate", 18.6, 9, { r: 0.4 }); decor(w, "hut", 18.8, 5.6, { w: 2.2, d: 2.4, h: 3 }); for (const [x, z] of [[17.4, 0], [6, 13.8], [-1.6, 13.6]]) decor(w, "cone", x, z, { r: 0.25, h: 0.7 }); decor(w, "lamp", 2.6, 2.6, { r: 0.16 }); decor(w, "palm", 19, -13.4, { r: 0.3, s: 1.2 }); decor(w, "palm", 19, 13.6, { r: 0.3 });
    decor(w, "lavatory", 5.5, 9.6, { rot: 0 }); for (const [x, z, a, b] of [[5.5, 8.7, 2.3, 0.3], [4.4, 9.6, 0.3, 2], [6.6, 9.6, 0.3, 2]]) w.box(x, z, a, b, 3, { tag: "lavatory wall" }); w.flags.loo = { x: 5.5, z: 9.6, shut: 0 }; w.flags.looDoor = w.box(5.5, 10.6, 2.3, 0.3, 3, { tag: "lavatory door", off: true });
    decor(w, "queue", 5.5, 12.6, {});

    w.prop("mylocker", -13.5, -14, { name: "locker", fixed: true, r: 0.75, ht: 1.6, onBonk(w, p) { if (p.open) return; p.open = true; w.emit("open", { x: p.x, z: p.z }); w.prop("suit", -13.5, -12.5, { name: "spacesuit", fixed: true, solid: false, r: 0.6, bite: "wear", onBite(w, p) { p.gone = true; w.turtle.suit = true; w.emit("dress", {}); w.tick("suit"); } }); } });
    w.prop("alarm", 0.4, -5.4, { name: "alarm", fixed: true, r: 0.4, ht: 1.8, onBonk(w, p) { p.on1 = w.t; w.flags.alarm = w.t; w.emit("alarm", {}); w.tick("alarm"); for (const n of w.npcs) if (n.state === "routine") w.speak(n, pick(w, ["Is this a drill?", "I'll get my coat.", "Not on a Tuesday!"])); } });
    for (let i = 0; i < 3; i++) w.prop("dummy", 0.6 + i * 2.2, -1.4, { name: "dummy", fixed: true, r: 0.45, ht: 2, hp: 1, onBonk(w, p, d) { if (p.fall) return; p.fall = d; p.solid = false; w.tick("dummies"); } });
    w.prop("shredder", -8, 3, { name: "shredder", fixed: true, r: 0.7, ht: 1.4 }); const mug = w.prop("mug", 0, 0, { name: "coffee", slot: "hand", bite: "carry", small: true, r: 0.24, mass: 0.35 });
    w.prop("carrot", -9.4, -11.6, { name: "carrot", bite: "carry", small: true, r: 0.3, y: 0.0, mass: 0.4 }); decor(w, "vanity", -7.6, -12.9, { w: 2, d: 1, h: 1.3 });
    w.prop("ball", 9, 3, { name: "football", r: 0.42, ht: 0.8, mass: 0.5, bounce: 0.65, drag: 0.8 }); w.prop("crate", 2, 5.6, { name: "crate", r: 0.55, ht: 0.95, mass: 1.6 }); w.prop("crate", 3.1, 4.8, { name: "crate", r: 0.55, ht: 0.95, mass: 1.6 }); w.prop("cone", 13, 6, { name: "cone", r: 0.3, mass: 0.4 }); w.prop("cone", 10, 7, { name: "cone", r: 0.3, mass: 0.4 }); w.prop("cone", 14.6, 2.6, { name: "cone", r: 0.3, mass: 0.4 });
    for (const [x, z] of [[-12.3, 3.4], [-12.3, 9.8]]) w.prop("chair2", x, z, { name: "chair", r: 0.4, mass: 0.8, drag: 0.9 });

    const h = hare(w, 5.5, 11.9, { face: face(0, 1), boasts: ["First hare in space! First at everything.", "Is somebody IN there?", "Do these boots say hero?"], suitUp: true, onBonk(w, n) { const L = w.flags.loo, v = Math.hypot(n.vx, n.vz) || 1, dx = L.x - n.x, dz = L.z - n.z, d = Math.hypot(dx, dz) || 1; if (d < 4.5 && (n.vx * dx + n.vz * dz) / v / d > 0.3) { n.vx = dx / d * 9; n.vz = dz / d * 9; n.locked = true; } }, bonkLines: ["I say!"] }); w.flags.hare = h;
    const prof = w.npc("professor", -11, 7.6, { name: "professor", route: [{ x: -12.5, z: 7.8, t: 4.5, face: face(-1, 0), say: ["All readings nominal. Mmm, coffee.", "Keep liquids away from the console. Not me. You."] }, { x: -7.4, z: 7.6, t: 0.2 }, { x: -2.6, z: 8, t: 2, face: face(1, 0) }, { x: -7.4, z: 7.6, t: 0.2 }] }); own(prof, mug);
    w.npc("guard", 14, 8, { name: "guard", sight: 9, quick: 1.02, temper: 1.2, guards: ["alarm", "crate", "cone"], route: [{ x: 14.4, z: 8.6, t: 3, face: face(1, 1), say: ["Nobody gets past me.", "Papers? No? It's a rock, then."] }, { x: 14, z: -1, t: 2 }, { x: 5, z: 2.2, t: 2 }] });
    w.npc("engineer", 1, -3.4, { name: "engineer", guards: ["dummy"], route: [{ x: 3, z: -3.8, t: 5, face: face(0, 1), act: "work", say: ["Dummies are fine. Very calm.", "One hour to launch."] }, { x: 7.6, z: -4, t: 3, face: face(1, -0.6), act: "work" }] });
    w.npc("engineer", -8, -6, { name: "steward", c: 1, guards: ["carrot", "mylocker"], route: [{ x: -8.6, z: -10, t: 4, face: face(0, -1), act: "work", say: "One lucky carrot. Polished." }, { x: -11, z: -5, t: 3 }, { x: -17, z: -5.6, t: 3 }], temper: 0.8 });

    w.task("suit", "Find something to wear in the locker room", { must: true, hint: "One locker is much smaller than the others. BASH it open, then BITE the suit." });
    w.task("coffee", "Give Mission Control some coffee", { hint: "Get the professor's mug onto a console, any way you like." });
    w.task("dummies", "Fail the crash test", { need: 3, hint: "Three dummies in the yard. Wear nothing. Hit everything." });
    w.task("alarm", "Raise a false alarm", { hint: "The red box on a post in the yard." });
    w.task("carrot", "Shred the lucky carrot", { hint: "From the Hare's dressing table to the shredder in Mission Control." });
    w.task("loo", "Lock the Hare in the lavatory", { hint: "He is waiting for it. BASH him in while he looks in his mirror." });
    w.task("rocket", "Borrow the rocket", { final: true, hint: "Walk up to the ramp. You are dressed for it.", test: (w) => w.turtle.suit && near(w.turtle, 11.5, -4.2, 1.3) && w.turtle.state !== "held" });
  },
  zones: () => [["Rocket ramp", 11.5, -4.2, 1.3, "Walk here in the suit to borrow the rocket."], ["Lavatory", 5.5, 9.6, 1.1, "Bash the Hare in here."], ["Shredder", -8, 3, 1.35, "Drop the lucky carrot here."], ...[[-14.6, 4.6], [-14.6, 11], [-10.4, 11.6]].map(([x, z]) => ["Console", x, z, 3.1, "Get the coffee here."])],
  update(w, dt) {
    const h = w.flags.hare, L = w.flags.loo;
    if (h.locked && !L.shut && near(h, L.x, L.z, 1.1)) { L.shut = w.t; h.gone = true; w.flags.looDoor.off = false; w.tick("loo"); w.emit("slam", { x: L.x, z: L.z }); }
    const m = w.props.find((p) => p.kind === "mug"); if (!m.gone && !m.on && w.turtle.carry !== m && m.y < 1.5 && ([[-14.6, 4.6], [-14.6, 11], [-10.4, 11.6]].some(([x, z]) => near(m, x, z, 3.1)))) { m.gone = true; w.flags.fizz = w.t; w.emit("fizz", { x: -14.6, z: 4.6 }); w.tick("coffee"); for (const n of w.npcs) if (n.x < -5) w.speak(n, "NOT THE CONSOLE!"); }
    const c = w.props.find((p) => p.kind === "carrot"); if (!c.gone && near(c, -8, 3, 1.35) && (w.turtle.carry !== c)) { c.gone = true; w.flags.shred = w.t; w.emit("shred", { x: -8, z: 3 }); w.tick("carrot"); }
  },
  on(w, e) { if (e.type === "bonk" && e.npc?.kind === "professor" && e.npc.x < -10) { const m = w.props.find((p) => p.kind === "mug"); if (!m.gone && !m.on) { m.vx = (-14 - m.x) * 1.2; m.vz = (m.z < 7.8 ? 5 : 10.6) - m.z; } } },
};

// 4 -----------------------------------------------------------------------------------------------------------------
const CRATERS = [[-9, 6, 4.2, 1.5], [8, -9, 3.2, 1.2], [10, 9, 2.2, 0.9], [-12, -8, 2.6, 1], [1, 14, 2, 0.7]];
const moonY = (x, z) => { let y = 0; for (const [cx, cz, r, d] of CRATERS) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1) y -= d * (1 - q * q) ** 1.2; else if (q < 1.45) y += 0.25 * Math.sin((q - 1) / 0.45 * PI); } const h = Math.hypot(x - 14.5, z + 1.5); if (h < 0.75) y -= 0.6; return y; };
const moon = {
  id: "moon", title: "The Moon", place: "Sea of Mild Annoyance", music: "moon", g: 5.2, suit: true, calm: false,
  verse: ["The moon was all silence, and silver, and cold.", "The suit was a good one, if possibly old.", "But who leaves a suit in a small turtle's size?", "He thought about that. And he narrowed his eyes."],
  bounds: { r: 19 }, start: [6, 15], startH: 0, spare: 1, slope: true, sky: "space",
  ground: moonY,
  build(w) {
    const r = seeded(23);
    decor(w, "lander", 3, -15, { r: 1.9 }); decor(w, "dome", -4, -13.4, { r: 2.6 }); decor(w, "solar", -10.4, -13.6, { r: 0.3 }); decor(w, "solar", 9.6, -15, { r: 0.3 }); decor(w, "dish", 15, -9.6, { r: 0.9 }); decor(w, "turtlerocket", 9.2, 14.2, { r: 1.1 });
    for (let i = 0; i < 34; i++) { const a = r() * TAU, d = 6 + r() * 12, x = Math.cos(a) * d, z = Math.sin(a) * d; if (moonY(x, z) > -0.05 && Math.hypot(x + 15, z - 2) > 3 && Math.hypot(x - 14, z) > 4) decor(w, "moonrock", x, z, { s: 0.3 + r() * 0.5, rot: r() * 6 }); }
    decor(w, "golfsign", 15.6, -2.6, {}); decor(w, "earth", -17, -17, {});
    w.prop("flag", 0, -6, { name: "flag", fixed: true, r: 0.3, ht: 3.5, bite: "carry", onBite(w, p) { p.fixed = false; p.taken = true; w.tick("flag"); w.speak(w.flags.hare, "That's MINE! I was here first!", 4); }, onBonk(w, p) { p.shake = 0.6; } });
    w.prop("golf", 7, 1.6, { name: "golfball", r: 0.3, ht: 0.6, mass: 0.4, bounce: 0.35, drag: 1.1, lift: 1.4, aim: 0.75, onBonk() {} });
    w.prop("rover", -1, 5.4, { name: "rover", r: 0.95, ht: 1.6, mass: 2.6, bounce: 0.2, drag: 0.7, lift: 1, onBonk() {} });
    for (const [x, z] of [[-14.4, 1], [-15.8, 3.2], [-13.6, 3.4]]) w.prop("cheese", x, z, { name: "cheese", fixed: true, r: 0.6, ht: 0.9, bite: "eat", onBite(w, p) { p.gone = true; w.emit("eat", { x: p.x, z: p.z }); w.tick("cheese"); if (w.tasks.find((k) => k.id === "cheese").done) w.emit("note", { text: "It is cheese. A mild one." }); } });
    w.prop("hatch", -12, -8, { name: "front door", fixed: true, r: 0.8, ht: 0.6, y: -0.9, hp: 3, onBonk(w, p) { if (p.broken && !p.up) { p.up = w.t; w.tick("alien"); w.emit("alien", {}); } else w.emit("knock", {}); } });
    w.prop("portal", 0, 1, { name: "doorway", fixed: true, r: 0, solid: false, ghost: true });
    const orbit = { fly: 9, onBonk(w, n) { if (!n.orbited) { n.orbited = true; w.tick("orbit"); } n.vy = 9.5; }, bonkLines: ["Wheeeee!", "Houston, I am the problem.", "I can see my house!"], temper: 0.7 };
    w.npc("astronaut", -3, -9, { name: "astronaut", route: [{ x: -3, z: -9, t: 4, act: "work", say: ["Rock sample 412. A rock.", "Nothing alive up here."] }, { x: 4, z: -3, t: 4, act: "work" }, { x: -6, z: -1.6, t: 3 }], ...orbit });
    w.npc("astronaut", 11, -1, { name: "golfer", c: 1, guards: ["golf"], route: [{ x: 9, z: 3, t: 4, face: face(1, -0.4), act: "work", say: ["Fore! ...teen metres per second.", "Lovely lie."] }, { x: 12, z: -5, t: 3 }, { x: 4, z: 6.4, t: 3 }], ...orbit });
    w.npc("astronaut", 2, 9, { name: "driver", c: 2, guards: ["rover"], route: [{ x: 1.4, z: 5.8, t: 5, face: face(-1, 0), act: "work", say: "Handbrake: on. Probably." }, { x: 6, z: 10, t: 3 }], ...orbit });
    w.flags.hare = hare(w, 2.6, -11.6, { face: face(0, 1), suitUp: true, boasts: ["I came by an earlier rocket. Obviously.", "One small hop for a hare.", "I name this moon Hare."], onBonk(w, n) { n.vy = 9; } });

    w.task("flag", "Take down the Hare's flag", { hint: "BITE it off the pole's end. It is only a flag." });
    w.task("orbit", "Put two astronauts into orbit", { need: 2, hint: "Everything flies further up here. BASH two different ones." });
    w.task("golf", "Get a hole in one (bonk)", { hint: "The ball by the crater. The little hole with the pennant. Nobody is counting." });
    w.task("rover", "Park the rover in a crater", { hint: "It takes several bonks. The big crater is downhill once you start." });
    w.task("cheese", "Check whether it is cheese", { need: 3, hint: "BITE the yellow outcrops on the left." });
    w.task("alien", "Wake the landlord", { hint: "There is a round front door in a crater. Knock three times." });
    w.task("portal", "Step through the peculiar doorway", { final: true, hint: "It was not there a minute ago.", test: (w) => near(w.turtle, 0, 1, 1.1) && w.turtle.state !== "held" });
  },
  zones: () => [["Doorway", 0, 1, 1.1, "Step through here, once it has risen."], ["Golf hole", 14.5, -1.5, 0.75, "The ball goes in here."]],
  onFinal(w) { w.flags.portal = w.t; w.emit("portal", {}); },
  update(w) {
    const g = w.props.find((p) => p.kind === "golf"), r = w.props.find((p) => p.kind === "rover");
    if (!g.gone && w.turtle.carry !== g && near(g, 14.5, -1.5, 0.75) && g.y < 0.35) { g.gone = true; w.emit("hole", { x: 14.5, z: -1.5 }); w.tick("golf"); }
    if (!r.parked && r.y < -0.5 && Math.hypot(r.vx, r.vz) < 3) { r.parked = true; w.tick("rover"); }
    // the green runs gently towards the hole
    if (!g.asleep && !g.gone) { const dx = 14.5 - g.x, dz = -1.5 - g.z, d = Math.hypot(dx, dz); if (d < 4) { g.vx += dx / d * 0.12; g.vz += dz / d * 0.12; } }
  },
};

// 5 -----------------------------------------------------------------------------------------------------------------
const ISLES = [[9, 12, 5], [1, 4.4, 5], [11.6, 1.4, 3.6], [-9, 9.6, 4.3], [-11, -1, 4.2], [4.4, -7.6, 4.8], [-6, -9.6, 5.4]];
const cloudY = (x, z) => ISLES.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) || (Math.abs((x + 1.2) - (z + 9) * 0.0) < 3.4 && z < -7 && z > -10.5) ? 0 : null;
const clouds = {
  id: "clouds", title: "Among the Clouds", place: "Upstairs", music: "clouds", g: 5.2, suit: true, sky: "cloud",
  verse: ["The doorway went up, and the up went on more,", "to clouds with a gate and a queue at the door.", "“Please take off your shelmet,” a sign said, “inside.”", "He read it twice slowly. He kept it on. Pride."],
  bounds: { r: 22 }, start: [10, 13], startH: -0.4, spare: 1, exit: [9, 12],
  ground: cloudY, edge: (x, z) => !ISLES.some(([a, b, r]) => Math.hypot(x - a, z - b) < r - 0.7),
  build(w) {
    const r = seeded(31); w.isles = ISLES;
    decor(w, "queuesign", 11.6, 9.8, { r: 0.2 }); decor(w, "shelmetsign", 4.2, 5.8, { r: 0.2 });
    decor(w, "column", -9.6, -12.6, { r: 0.6 }); decor(w, "column", -3, -13.4, { r: 0.6 }); decor(w, "column", -10.6, -8, { r: 0.6 }); decor(w, "stairs", -6.4, -14.4, {}); decor(w, "vase", 7.4, -10.4, { r: 0.4, h: 1 }); decor(w, "lectern", 0.4, 1.6, { r: 0.5, h: 1.4 }); decor(w, "sofa", -11.2, 11.4, { r: 1, h: 0.9 });
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = 12 + r() * 9; decor(w, "farcloud", Math.cos(a) * d * 1.3, Math.sin(a) * d * 1.3, { s: 0.6 + r(), y: -5 - r() * 4 }); }
    w.flags.gate = w.prop("gate", -0.9, -8.8, { name: "pearly gates", fixed: true, r: 1.5, ht: 4, hp: 3, onBonk(w, p) { if (p.broken) { p.solid = false; p.open = w.t; for (const s of w.flags.gateWalls) s.off = true; w.tick("gates"); } else w.emit("knock", {}); } }); w.flags.gateWalls = [w.box(-0.9, -8.8, 0.5, 3.6, 9, { tag: "pearly gates, shut" })];
    w.prop("list", 0.4, 1.6, { name: "list", fixed: true, solid: false, r: 0.7, y: 0, bite: "tear", onBite(w, p) { p.torn = true; p.bite = null; w.emit("tear", {}); w.tick("list"); w.speak(w.flags.keeper, "That was ALPHABETICAL!", 4); } });
    const angel = (x, z, o) => { const n = w.npc("angel", x, z, { name: "angel", temper: 0.7, fly: 6, chaseLines: ["Gently! GENTLY!", "Forgive you. Forgive you. Forgive... right."], bonkLines: ["Oh, mercy!", "Heavens!", "My halo!"], ...o }); own(n, w.prop("halo", 0, 0, { name: "halo", slot: "head", bite: "eat", small: true, r: 0.34, mass: 0.2, bounce: 0.6, onBite(w, p) { p.gone = true; w.turtle.halos++; w.emit("halo", {}); w.tick("halos"); } })); return n; };
    angel(-9, 8, { route: [{ x: -8, z: 7.4, t: 5, act: "play", say: "Mm-mm-mm, hallelu..." }, { x: -10.6, z: 9, t: 4 }] }); angel(-10, -1, { face: face(1, 0.4), act: "play", route: null }); angel(6, -7, { route: [{ x: 5.6, z: -9, t: 4, say: "Lovely up here. No animals." }, { x: 3.6, z: -5.6, t: 4 }] }); angel(11, 1, { route: [{ x: 11.6, z: 0, t: 5 }, { x: 10.4, z: 2.6, t: 4 }] });
    for (const [x, z] of [[-7.4, 11], [-12.4, -2]]) w.prop("harp", x, z, { name: "harp", fixed: true, r: 0.5, ht: 2.4, hp: 1, onBonk(w, p, d) { if (p.fall) return; p.fall = d; p.solid = false; w.emit("harp", {}); w.tick("harps"); } });
    w.npc("cherub", 13.2, -0.4, { name: "cherub", ht: 1.4, fly: 11, temper: 0.4, calm: true, goneAfter: true, face: face(-1, 1), bonkLines: ["Wheeee...", "Tell Mum..."], swimLines: [], brain(w, n, dt, go) { const u = w.turtle; n.look = u; n.h = face(u.x - n.x, u.z - n.z); if (dist(n, w.turtle) > 0) { const a = w.t * 0.5; go(12.4 + Math.cos(a) * 1.7, 0.8 + Math.sin(a) * 1.7, 1.2); } } });
    w.flags.keeper = w.npc("keeper", -0.8, 1.2, { name: "gatekeeper", face: face(1, 1), calm: true, fixed: true, sturdy: true, route: null, onBonk(w, n) { w.speak(n, "Young man. I have a LIST."); } });
    w.prop("harpball", 2.6, 7, { kind: "ball", name: "football", r: 0.42, ht: 0.8, mass: 0.5, bounce: 0.65, drag: 0.8 });

    w.task("shelmet", "Remove shelmet at the gate, please", { hint: "The gatekeeper will ask. Go and hear him out." });
    w.task("halos", "Confiscate three halos", { need: 3, hint: "BASH an angel, then BITE the halo." });
    w.task("harps", "Retune the harps", { need: 2, hint: "Head first. There are two." });
    w.task("list", "Correct the Naughty List", { hint: "It is on the lectern. Correct it with your mouth." });
    w.task("cherub", "Teach the cherub to fly", { hint: "BASH him off the edge. He has wings. He will be fine." });
    w.task("gates", "Knock at the Pearly Gates", { must: true, hint: "Three times. With your head." });
    w.task("stairs", "Speak to whoever is responsible", { final: true, hint: "Through the gates and up the stairs.", test: (w) => near(w.turtle, -6.4, -12.3, 1.5) });
  },
  zones: (w) => [["Stairs", -6.4, -12.3, 1.5, "Go up to finish the chapter."], ["Gatekeeper", w.flags.keeper.x, w.flags.keeper.z, 4.2, "Come this close and the gatekeeper asks about the shelmet."]],
  update(w, dt) {
    const k = w.flags.keeper, u = w.turtle, f = w.flags; if (!f.asked && dist(k, u) < 4.2 && u.y < 1) { f.asked = w.t; w.speak(k, "Shelmet off at the gate, if you'd be so kind.", 3.4); u.refuse = w.t + 1.6; }
    if (f.asked && !f.refused && w.t > f.asked + 3.2) { f.refused = true; const q = w.tasks.find((q) => q.id === "shelmet"); q.no = true; w.tick("shelmet"); w.speak(k, "No? ...I'll put “declined”.", 3); }
  },
  on(w, e) { if (e.type === "overboard" && e.npc?.kind === "cherub") { w.tick("cherub"); w.emit("note", { text: "He flew. Mostly down." }); } },
};

// 6 -----------------------------------------------------------------------------------------------------------------
const R = 10.5, GOD = { x: -9.5, z: -9.5 };
export const godHit = (w) => { const b = w.flags.b; b.hurt = w.t; w.emit("godhit", {}); };
const boss = {
  id: "god", title: "The Complaint", place: "Head Office", music: "god", g: 6, suit: true, sky: "gold", spare: 0, boss: true,
  verse: ["At the top of the stairs, where the light was all gold,", "sat Somebody large, and exceedingly old.", "“WELL?” said the voice, and it shook every wall.", "And Seymour, not blinking, unrolled the whole scroll."],
  bounds: { r: R }, start: [4.5, 4.5], startH: 0, ground: () => 0,
  build(w) {
    w.isles = [[0, 0, R + 0.6]]; const r = seeded(3); for (let i = 0; i < 14; i++) { const a = r() * TAU, d = 15 + r() * 9; decor(w, "farcloud", Math.cos(a) * d, Math.sin(a) * d, { s: 0.7 + r(), y: -4 - r() * 4 }); }
    for (const [x, z] of [[-9.4, 4.6], [4.6, -9.4], [-6, 8.6], [8.6, -6]]) decor(w, "column", x, z, { r: 0.6 });
    w.flags.b = { phase: 0, t: 0, wait: 2.4, hp: 5, bolts: [], beam: null, hand: null, beard: 0, hits: 0, hurt: -9, mood: "stern" };
    w.task("bolts", "Return his lightning to him", { need: 3, hint: "Stand your ground. Hold SHELL as the ring closes, and it bounces back." });
    w.task("tablets", "Return his commandments", { need: 3, hint: "BASH a stone tablet towards him." });
    w.task("fingers", "Bite the hand that made you", { need: 3, hint: "Dodge the hand, then BITE a finger while it rests." });
    w.task("beard", "Finish the complaint", { final: true, hint: "He is leaning in. BITE the beard." });
  },
  say(w, text, t = 3.2) { w.emit("god", { text, t }); },
  retry(w) { const b = w.flags.b; b.hp = 5; b.bolts = []; b.beam = null; b.hand = null; b.wait = 2.5; for (const p of w.props) if (p.kind === "tablet") p.gone = true; const u = w.turtle; u.x = 4; u.z = 4; u.y = 5; u.vx = u.vz = 0; this.say(w, "UP YOU GET. FROM THE TOP OF THIS PART.", 3); w.logomo.jump(w); },
  update(w, dt) {
    const b = w.flags.b, u = w.turtle; b.t += dt; b.wait -= dt; if (w.done) return;
    const done = (id) => w.tasks.find((k) => k.id === id).done, phase = !done("bolts") ? 0 : !done("tablets") ? 1 : !done("fingers") ? 2 : 3;
    if (phase !== b.phase) { b.phase = phase; b.bolts = []; b.beam = null; b.wait = 3.2; b.hp = 5; for (const p of w.props) if (p.kind === "tablet") p.gone = true; this.say(w, ["", "TEN RULES. I WROTE THEM DOWN. HEAVILY.", "ENOUGH PAPERWORK. COME HERE.", "HOLD STILL. LET ME LOOK AT YOU PROPERLY."][phase], 3.6); w.emit("phase", { phase }); }
    const ouch = (x, z) => { const d = Math.hypot(u.x - x, u.z - z) || 1; if (w.hurt((u.x - x) / d, (u.z - z) / d)) { b.hp--; if (b.hp <= 0) { w.emit("defeat", {}); this.retry(w); } } };
    if (!b.hello && b.t > 0.6) { b.hello = 1; this.say(w, "WHO BONKS AT MY GATES?", 2.6); } if (b.hello === 1 && b.t > 3.6) { b.hello = 2; this.say(w, "A TURTLE. SHELMET OFF, PLEASE.", 2.8); u.refuse = w.t + 1.4; b.wait = 3; }
    // lightning: a ring closes on where you stand; a shell sends it home
    if (phase === 0 && b.wait <= 0 && b.hello === 2) { b.n = (b.n || 0) + 1; b.bolts.push({ x: u.x, z: u.z, t: 0, dur: 1.25, follow: 0.55 }); if (b.n % 3 === 0) { const a = w.rand() * TAU; b.bolts.push({ x: u.x + Math.cos(a) * 3, z: u.z + Math.sin(a) * 3, t: -0.25, dur: 1.25, follow: 0 }); } b.wait = 2.5; w.emit("charge", {}); }
    for (const q of b.bolts) {
      q.t += dt; if (q.t < q.follow) { q.x += (u.x - q.x) * Math.min(1, dt * 7); q.z += (u.z - q.z) * Math.min(1, dt * 7); }
      if (q.t >= q.dur && !q.hit) { q.hit = true; const d = Math.hypot(u.x - q.x, u.z - q.z); if (d < 1.5 && u.state === "shell") { q.back = true; w.emit("reflect", { x: u.x, z: u.z }); godHit(w); w.tick("bolts"); this.say(w, pick(w, ["OW.", "THAT WAS MINE.", "WHO GAVE YOU A SHELL? ...OH."]), 1.8); } else { w.emit("bolt", { x: q.x, z: q.z }); if (d < 1.35) ouch(q.x, q.z); } }
    }
    b.bolts = b.bolts.filter((q) => q.t < q.dur + 0.5);
    // tablets: they fall, they land, they go back
    if (phase === 1) {
      const live = w.props.filter((p) => p.kind === "tablet" && !p.gone);
      if (b.wait <= 0 && live.length < 4) { const a = w.rand() * TAU, d = w.rand() * 1.5; w.prop("tablet", Math.max(-6, Math.min(7, u.x + Math.cos(a) * d)), Math.max(-6, Math.min(7, u.z + Math.sin(a) * d)), { name: "commandment", y: 15, vy: -3, r: 0.62, ht: 1.5, mass: 1.1, drag: 0.9, bounce: 0.1, asleep: false, falling: true, c: Math.floor(w.rand() * 10), lift: 3.4, onBonk(w, p, d) { if (p.falling) return true; const gx = GOD.x - p.x, gz = GOD.z - p.z, q = Math.hypot(gx, gz); if ((d[0] * gx + d[1] * gz) / q > 0.35) { p.sent = true; p.vx = gx / q * 15; p.vz = gz / q * 15; p.vy = 6; p.asleep = false; p.ghost = true; p.fly = 0; p.spinV = 14; p.from = [p.x, p.z]; return true; } } }); b.wait = 2.1; }
      for (const p of live) {
        if (p.falling && p.y < 0.7 && Math.hypot(p.x - u.x, p.z - u.z) < 1.15 && u.y < 1.5) ouch(p.x, p.z);
        if (p.falling && p.y <= 0.02) { p.falling = false; w.emit("slab", { x: p.x, z: p.z }); }
        if (p.sent) { p.fly += dt * 1.5; const k = Math.min(1, p.fly); p.x = p.from[0] + (GOD.x - p.from[0]) * k; p.z = p.from[1] + (GOD.z - p.from[1]) * k; p.y = 6 * k + Math.sin(k * PI) * 2; if (k >= 1) { p.gone = true; godHit(w); w.emit("smash", { x: GOD.x, z: GOD.z, y: 6 }); w.tick("tablets"); this.say(w, pick(w, ["THOU SHALT NOT!", "THAT ONE WAS ABOUT NOT DOING THAT.", "MY OWN HANDWRITING."]), 2); } }
      }
    }
    // the hand: it slams, and then it is a hand with fingers
    if (phase === 2) {
      const h = b.hand; if (!h && b.wait <= 0) b.hand = { x: u.x, z: u.z, t: 0, y: 9 };
      if (h) {
        h.t += dt; if (h.t < 1) { h.x += (u.x - h.x) * Math.min(1, dt * 5); h.z += (u.z - h.z) * Math.min(1, dt * 5); const d = Math.hypot(h.x, h.z); if (d > 8) { h.x *= 8 / d; h.z *= 8 / d; } h.y = 7; }
        else if (h.t < 1.35) h.y = 7; else if (h.t < 1.5) h.y = 7 * (1 - (h.t - 1.35) / 0.15);
        else { if (!h.down) { h.down = true; h.y = 0; w.emit("slam", { x: h.x, z: h.z, big: true }); if (Math.hypot(u.x - h.x, u.z - h.z) < 2.1 && u.y < 1.6) ouch(h.x, h.z); w.prop("finger", h.x, h.z, { name: "hand of god", fixed: true, solid: false, r: 1.9, ht: 1.2, bite: "nip", onBite(w, p) { if (p.bitten) return; p.bitten = true; p.gone = true; b.hand.t = 9; godHit(w); w.tick("fingers"); boss.say(w, pick(w, ["AH! IT BITES! ...WHY DID I MAKE IT BITE?", "NOBODY HAS DONE THAT SINCE THE GEESE.", "THAT IS MY SMITING FINGER."]), 2.4); }, onBonk(w) { w.emit("knock", {}); } }); } if (h.t > 4.2) { h.y += dt * 12; for (const p of w.props) if (p.kind === "finger") p.gone = true; if (h.y > 9) { b.hand = null; b.wait = 0.9; } } }
      }
    } else b.hand = null;
    if (phase === 3) { b.beard = Math.min(1, b.beard + dt * 0.6); if (b.beard >= 1 && !b.tuft) { b.tuft = w.prop("beard", -4.6, -4.6, { name: "beard", fixed: true, solid: false, r: 1.6, ht: 3, bite: "yank", onBite(w, p) { p.gone = true; godHit(w); b.yank = w.t; w.tick("beard"); w.emit("yank", {}); }, onBonk(w) { w.emit("knock", {}); } }); } }
  },
};
export const GODPOS = GOD;
export const LEVELS = [village, wedding, space, moon, clouds, boss];
