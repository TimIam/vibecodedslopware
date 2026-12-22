// The Endgame is We: ten levels and one that is not on the list. Each is a rules module of the same shape as the first
// game's (see /the-endgame-is-me/js/levels/index.js), plus:
//   guests          hero classes that turn up in this level's parties (pair.js SPECIALS)
//   goal(g, who)    where a boss should be heading, or null (the AI partner and the edge arrows)
//   plan            in the map: what the ground is made of, for the 3D module (levels3d/land.js)
import * as K from './kit.js';
import { zone, DUO } from '../pair.js';
const { P, TAU, hyp, clamp, waves, plates, gateAt, bothNear, anyNear, gap, living, scatter, post, plateGoal } = K;

const line = (x0, y0, x1, y1, n, f) => { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0; f(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, i); } };
const raidNow = g => g.parties.some(p => p.type === 'raid' && !p.done);

// ------------------------------------------------------------------------------------------------ 1

const w1 = [
  (g, api) => { api.banner(g, 'TWO PARTIES HAVE ZONED IN', 'BOTH HAVE A RESERVATION.', 3.6); api.spawnDungeon(g); api.spawnDungeon(g); },
  (g, api) => api.spawnDungeon(g),
  (g, api) => { api.spawnDungeon(g); api.spawnDungeon(g); },
  (g, api) => { api.spawnRaid(g, 25); api.banner(g, 'A 25-MAN HAS ENTERED', 'IF ONE OF YOU GOES DOWN, STAND CLOSE.', 4); },
];
const booked = {
  n: 1, id: 'booked', name: 'DOUBLE BOOKED', sub: 'TWO RAID BOSSES. ONE CLEARING. NOBODY CHECKED THE CALENDAR.', mode: 'timed', noHeroes: true,
  kinds: K.kinds, critters: K.critters, adds: K.adds,
  build(g, rng) {
    const w = 320, h = 180, ring = [];
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; ring.push({ x: 160 + Math.cos(a) * 132, y: 92 + Math.sin(a) * 62 }); }
    P.addProp(g, 'we_rock', 60, 60); P.addProp(g, 'we_rock', 260, 124);
    for (const t of scatter(rng, 16, 14, 24, w - 14, h - 24, 14, [{ x: 160, y: 92, r: 84 }])) P.addProp(g, 'bush', t.x, t.y);
    return { w, h, start: { x: 100, y: 92, face: 0 }, start2: { x: 220, y: 96, face: Math.PI }, ring,
      plan: { shapes: [{ t: 'disc', m: 'path', x: 160, y: 92, r: 58 }, { t: 'path', m: 'path', w: 9, pts: [[0, 92], [102, 92]] }, { t: 'path', m: 'path', w: 9, pts: [[218, 92], [320, 92]] }] } };
  },
  update(g, dt, api) { if (!g.clear && waves(g, dt, api, w1)) api.endLevel(g, 'THE CLEARING IS FREE', 'FOR TWO.'); },
  hud: g => `PARTIES LEFT ${K.wavesLeft(g, w1.length)}`,
};

// ------------------------------------------------------------------------------------------------ 2

const orchard = {
  n: 2, id: 'orchard', name: 'THE ORCHARD OF FIRST DATES', sub: 'WRECK IT TOGETHER. SIDE BY SIDE COUNTS DOUBLE.', mode: 'chaos', chaosK: 1.45, ptsK: 0.25, guests: ['bard'],
  build(g, rng) {
    const w = 1160, h = 180, open = [{ x: 50, y: 92, r: 42 }];
    for (let x = 120; x < w - 30; x += 26) for (const y of [38, 62, 122, 146]) if (rng() < 0.86) P.addProp(g, 'oak', x + (rng() - 0.5) * 5, y + (rng() - 0.5) * 4);
    for (let x = 150; x < w - 40; x += 62) if (rng() < 0.85) P.addProp(g, 'we_picnic', x + (rng() - 0.5) * 18, 92 + (rng() - 0.5) * 12);
    for (const [x, y] of [[330, 92], [640, 88], [940, 92]]) { P.addProp(g, 'barn', x, y); for (let i = 0; i < 5; i++) P.addProp(g, 'hay', x - 30 + rng() * 60, y + (rng() < 0.5 ? -20 : 20)); }
    for (const t of scatter(rng, 24, 90, 26, w - 14, h - 24, 12, open)) P.addProp(g, 'bush', t.x, t.y);
    for (let i = 0; i < 9; i++) P.addCritter(g, 'chicken', 130 + rng() * 960, 80 + rng() * 26);
    for (let i = 0; i < 6; i++) P.addCritter(g, 'pig', 160 + rng() * 940, 80 + rng() * 26);
    for (let i = 0; i < 6; i++) P.addCritter(g, 'villager', 160 + rng() * 940, 84 + rng() * 20);
    return { w, h, scroll: 'x', start: { x: 46, y: 82, face: 0 }, start2: { x: 46, y: 110, face: 0 },
      plan: { shapes: [{ t: 'path', m: 'path', w: 11, pts: [[0, 92], [200, 94], [420, 90], [660, 93], [900, 90], [1160, 92]] }] } };
  },
  update() {},
};

// ------------------------------------------------------------------------------------------------ 3

const GATES3 = [250, 520, 800, 1060];
const tunnel = {
  n: 3, id: 'tunnel', name: 'THE TUNNEL OF LOVE', sub: 'TWO HEARTS, TWO PLATES, ONE GATE.', mode: 'timed', noHeroes: true, guests: ['engineer'],
  build(g, rng) {
    const w = 1300, h = 180;
    g.water = P.makeWater(w, h, 6);
    P.setWater(g.water, 0, 0, w, 30); P.setWater(g.water, 0, 150, w, h);
    // a canal down the middle of some rooms: a plate either side of it
    for (const x of [310, 860]) P.setWater(g.water, x, 80, x + 130, 100);
    const plates = GATES3.map((x, i) => { gateAt(g, 'g' + i, x, 36, 150); return { id: 'g' + i, a: { x: x - 30, y: 56 }, b: { x: x - 30, y: 128 } }; });
    for (const x of [90, 170, 345, 450, 600, 700, 890, 980, 1140, 1230]) for (const y of [42, 143]) P.addProp(g, 'we_banner', x, y);
    for (let i = 0; i < 26; i++) { const x = 80 + rng() * 1180, y = rng() < 0.5 ? 46 + rng() * 14 : 122 + rng() * 14; if (!plates.some(q => hyp(x - q.a.x, y - q.a.y) < 22 || hyp(x - q.b.x, y - q.b.y) < 22) && !GATES3.some(X => Math.abs(X - x) < 14)) P.addProp(g, rng() < 0.6 ? 'crate' : 'barrel', x, y); }
    return { w, h, scroll: 'x', edges: [0, 1], sideBand: [56, 134], start: { x: 40, y: 72, face: 0 }, start2: { x: 40, y: 112, face: 0 }, plates, rooms: 0,
      plan: { base: 'stone', shapes: [{ t: 'rect', m: 'path', x0: 0, y0: 84, x1: w, y1: 98 }] } };
  },
  update(g, dt, api) {
    const m = g.map;
    if (!m.staffed) {
      m.staffed = true;
      post(api, g, 200, 92, ['warrior', 'priest', 'engineer', 'mage', 'rogue']);
      post(api, g, 400, 60, ['warrior', 'engineer', 'hunter', 'druid', 'berserker']); post(api, g, 400, 126, ['paladin', 'mage', 'priest']);
      post(api, g, 640, 92, ['warrior', 'engineer', 'engineer', 'priest', 'warlock', 'rogue']); post(api, g, 730, 92, ['mage', 'mage', 'druid', 'berserker', 'berserker']);
      post(api, g, 930, 58, ['warrior', 'engineer', 'priest', 'mage', 'rogue']); post(api, g, 930, 128, ['warrior', 'engineer', 'druid', 'hunter', 'berserker']);
    }
    plates(g, dt, api);
    const at = Math.max(g.kits[0].boss.x, g.kits[1].boss.x);
    if (!m.last && m.plates[3].open && at > 1090) { m.last = true; api.spawnRaid(g, 25); api.banner(g, 'THE RIDE IS OVER', 'THE NEXT CUSTOMERS ARE A 25-MAN.', 4); }
    if (m.last && !raidNow(g) && !g.clear) api.endLevel(g, 'OUT THE OTHER SIDE', 'YOU SHOULD SEE THE PHOTO THEY TOOK.');
  },
  goal: (g, who) => plateGoal(g, who) || (!g.map.last ? { x: 1180, y: who ? 110 : 74 } : null),
  hud: g => `GATES ${g.map.plates.filter(q => q.open).length}/4`,
};

// ------------------------------------------------------------------------------------------------ 4

const lighthouse = {
  n: 4, id: 'lighthouse', name: 'THE LIGHTHOUSE', sub: 'IT IS VERY DARK. LIGHT EVERY LAMP ON THE WAY UP.', mode: 'timed', noHeroes: true, guests: ['alchemist'],
  build(g, rng) {
    const w = 360, h = 640, lamps = [[70, 520], [290, 430], [80, 330], [280, 230], [180, 150]].map(([x, y], i) => ({ x, y, i, k: 0, lit: false }));
    g.water = P.makeWater(w, h, 6);
    P.setWater(g.water, 0, 0, 24, h); P.setWater(g.water, w - 24, 0, w, h); P.setWater(g.water, 0, 0, w, 30);
    for (const l of lamps) P.addProp(g, 'we_brazier', l.x, l.y);
    P.addProp(g, 'we_lighthouse', 180, 70);
    const clear = lamps.map(l => ({ ...l, r: 30 })).concat([{ x: 180, y: 580, r: 50 }, { x: 180, y: 70, r: 46 }]);
    for (const t of scatter(rng, 9, 44, 120, w - 44, h - 60, 50, clear)) P.addProp(g, 'we_rock', t.x, t.y);
    for (const t of scatter(rng, 36, 36, 60, w - 36, h - 30, 15, clear)) P.addProp(g, rng() < 0.5 ? 'pine' : 'bush', t.x, t.y);
    return { w, h, scroll: 'xy', edges: [3], start: { x: 160, y: 590, face: -Math.PI / 2 }, start2: { x: 200, y: 590, face: -Math.PI / 2 }, lamps, beam: null, dark: 1,
      plan: { base: 'sand', shapes: [{ t: 'path', m: 'path', w: 10, pts: [[180, 640], [180, 580], [70, 520], [290, 430], [80, 330], [280, 230], [180, 150], [180, 90]] }] } };
  },
  update(g, dt, api) {
    const m = g.map;
    if (!m.staffed) { m.staffed = true; post(api, g, 180, 470, ['warrior', 'alchemist', 'priest', 'rogue', 'mage']); }
    m.lamps.forEach((l, i) => {
      if (l.lit || (i && !m.lamps[i - 1].lit)) return;
      const n = g.kits.filter(k => !k.boss.dead && hyp(k.boss.x - l.x, k.boss.y - l.y) < 30).length;
      l.n = n;
      l.k = clamp(l.k + (n ? dt * (n === 2 ? 0.55 : 0.16) : -dt * 0.05), 0, 1);
      if (n && g.rng() < 0.4) api.part(g, l.x + (g.rng() - 0.5) * 6, l.y - 8, (g.rng() - 0.5) * 8, -18, 0.6, '#ffb040');
      if (l.k < 1) return;
      l.lit = true; m.dark = 1 - (i + 1) * 0.12; g.love = Math.min(1, g.love + 0.08);
      g.shake = 0.2; g.events.push('lamp'); api.text(g, l.x, l.y - 18, `LAMP ${i + 1} OF 5`, 'gold', 1.6);
      const next = m.lamps[i + 1];
      if (next) post(api, g, (l.x + next.x) / 2, (l.y + next.y) / 2, [['warrior', 'alchemist', 'priest', 'hunter', 'mage'], ['warrior', 'alchemist', 'alchemist', 'druid', 'berserker'], ['paladin', 'warrior', 'alchemist', 'priest', 'mage', 'rogue'], ['warrior', 'alchemist', 'alchemist', 'priest', 'mage', 'berserker']][i], { guard: 85 });
      if (i >= 1 && i < 4) api.spawnDungeon(g);
      if (i === 4) { m.beam = { a: 0, t: 0 }; m.dark = 0.25; api.spawnRaid(g, 25); api.banner(g, 'THE LIGHT IS ON', 'EVERY RAID FOR MILES CAN SEE YOU NOW.', 4.5); }
    });
    if (m.beam) {   // the great light goes round, and nobody it lands on can see a thing
      m.beam.t += dt; m.beam.a = (m.beam.a + dt * 0.55) % TAU;
      for (const u of g.units) {
        if (u.dead || u.role === 'rider' || (u.blindT || 0) > g.t) continue;
        const dx = u.x - 180, dy = u.y - 70; let d = (Math.atan2(dy, dx) - m.beam.a + TAU * 2) % TAU; if (d > Math.PI) d -= TAU;
        if (Math.abs(d) < 0.09) { u.blindT = g.t + 6; u.stun = Math.max(u.stun || 0, 1.5); u.cast = 0; if (g.rng() < 0.2) api.bark(g, u, 'MY EYES'); }
      }
      if (m.beam.t > 4 && !raidNow(g) && !g.clear) api.endLevel(g, 'THE LAMP IS LIT', 'SOMEBODY ALWAYS LEFT IT ON FOR YOU.');
    }
  },
  goal(g, who) { const l = g.map.lamps.find(l => !l.lit); return l ? { x: l.x + (who ? 13 : -13), y: l.y + 12 } : null; },
  hud: g => `LAMPS ${g.map.lamps.filter(l => l.lit).length}/5`,
};

// ------------------------------------------------------------------------------------------------ 5

const wedding = {
  n: 5, id: 'wedding', name: 'THE WEDDING CRASH', sub: 'NOBODY INVITED YOU. EAT THE CAKE.', mode: 'chaos', chaosK: 1.35, ptsK: 0.5, guests: ['duelist'],
  build(g, rng) {
    const w = 560, h = 300, cx = 280;
    P.addProp(g, 'we_arch', cx, 48); P.addProp(g, 'we_cake', 420, 90);
    for (let r = 0; r < 6; r++) for (const s of [-1, 1]) P.addProp(g, 'we_pew', cx + s * 26, 82 + r * 16);
    for (const [x, y] of [[90, 70], [140, 120], [80, 170], [150, 210], [90, 250], [420, 140], [480, 80], [490, 180], [410, 205], [470, 250], [230, 240], [330, 240]]) {
      P.addProp(g, 'we_table', x, y);
      for (let i = 0; i < 4; i++) P.addProp(g, 'we_chair', x + (i % 2 ? 11 : -11), y + (i < 2 ? -5 : 6));
    }
    for (const [x, y] of [[40, 110], [520, 130], [40, 220], [520, 220]]) P.addProp(g, 'city_tent', x, y);
    line(cx - 44, 74, cx - 44, 180, 6, (x, y) => P.addProp(g, 'we_banner', x, y)); line(cx + 44, 74, cx + 44, 180, 6, (x, y) => P.addProp(g, 'we_banner', x, y));
    for (const t of scatter(rng, 26, 14, 24, w - 14, h - 24, 16, [{ x: cx, y: 120, r: 100 }, { x: 110, y: 160, r: 90 }, { x: 450, y: 160, r: 90 }])) P.addProp(g, rng() < 0.4 ? 'oak' : 'bush', t.x, t.y);
    for (let i = 0; i < 26; i++) P.addCritter(g, i % 3 ? 'city_folk' : 'villager', 80 + rng() * 400, 70 + rng() * 170);
    // somebody's plus one. Nobody at this wedding knows the cow
    const cow = P.addCritter(g, 'plus_one', 522, 48);
    return { w, h, scroll: 'xy', start: { x: 262, y: 262, face: -Math.PI / 2 }, start2: { x: 298, y: 262, face: -Math.PI / 2 }, cow: { id: cow.id, k: 0 },
      plan: { shapes: [{ t: 'rect', m: 'carpet', x0: cx - 9, y0: 40, x1: cx + 9, y1: 300 }, { t: 'disc', m: 'path', x: cx, y: 46, r: 26 }, { t: 'disc', m: 'path', x: 110, y: 160, r: 74 }, { t: 'disc', m: 'path', x: 450, y: 160, r: 74 }] } };
  },
  critters: { plus_one: { r: 3.5, hp: 90, spd: 2, flee: 0, fear: 0, noCorpse: true, trample: false, cry: 'moo', value: { pts: 5, venge: 0, chaos: 0 } } },
  // the way to the next cow level: leave her be, wait until nobody else is looking, and both of you ask her to dance
  update(g, dt, api) {
    const m = g.map, c = g.critters.find(c => c.id === m.cow.id);
    if (!c) return;
    const alone = !g.units.some(u => !u.dead && !u.gone && u.state !== 'flee' && hyp(u.x - c.x, u.y - c.y) < 120);
    if (alone && bothNear(g, c.x, c.y, 32) && !g.scene && !g.clear && !g.won) {
      m.cow.k += dt / 4;
      if (g.rng() < 0.5) api.part(g, c.x + (g.rng() - 0.5) * 10, c.y - 6, (g.rng() - 0.5) * 10, -18, 1, '#ff7ab8');
      if (!m.cow.said) { m.cow.said = true; api.text(g, c.x, c.y - 14, 'MOO?', 'cream', 1.8); g.events.push('moo'); }
      if (m.cow.k >= 1) { m.cow.k = -99; api.scene(g, 'cow', c.x, c.y); }
    } else if (m.cow.k > 0) m.cow.k = Math.max(0, m.cow.k - dt / 2);
  },
};

// ------------------------------------------------------------------------------------------------ 6

const LD = [230, 430, 640, 850, 1040];
const distance = {
  n: 6, id: 'distance', name: 'LONG DISTANCE', sub: 'ONE BANK EACH. YOUR LEVERS OPEN THEIR GATES.', mode: 'timed', noHeroes: true, guests: ['harpooner'],
  build(g, rng) {
    const w = 1300, h = 190;
    g.water = P.makeWater(w, h, 6);
    P.setWater(g.water, 0, 84, 1130, 108);
    const plates = LD.map((x, i) => {
      const north = i % 2 === 0;   // whose plate it is; the gate is across the water
      gateAt(g, 'd' + i, x, north ? 114 : 18, north ? 170 : 84);
      return { id: 'd' + i, a: { x: x - 34, y: north ? 52 : 140 }, for: north ? 0 : 1, one: true };
    });
    for (const t of scatter(rng, 40, 60, 24, 1120, 78, 20, LD.map(x => ({ x: x - 34, y: 52, r: 24 })).concat(LD.map(x => ({ x, y: 52, r: 16 }))))) P.addProp(g, rng() < 0.5 ? 'pine' : 'bush', t.x, t.y);
    for (const t of scatter(rng, 40, 60, 116, 1120, 166, 20, LD.map(x => ({ x: x - 34, y: 140, r: 24 })).concat(LD.map(x => ({ x, y: 140, r: 16 }))))) P.addProp(g, rng() < 0.5 ? 'oak' : 'bush', t.x, t.y);
    return { w, h, scroll: 'x', edges: [1], sideBand: [60, 130], start: { x: 40, y: 52, face: 0 }, start2: { x: 40, y: 140, face: 0 }, plates, reviveR: 74,
      plan: { shapes: [{ t: 'path', m: 'path', w: 8, pts: [[0, 52], [300, 48], [700, 56], [1130, 50], [1180, 92], [1300, 96]] }, { t: 'path', m: 'path', w: 8, pts: [[0, 140], [300, 144], [700, 136], [1130, 142], [1180, 100]] }] } };
  },
  update(g, dt, api) {
    const m = g.map;
    if (!m.staffed) {
      m.staffed = true;
      const A = ['warrior', 'harpooner', 'priest', 'mage'], B = ['paladin', 'harpooner', 'druid', 'hunter'], C = ['warrior', 'harpooner', 'berserker', 'priest', 'rogue'];
      [[150, 0], [330, 1], [330, 0], [540, 1], [540, 0], [745, 0], [745, 1], [950, 1], [950, 0]].forEach(([x, s], i) => post(api, g, x, s ? 142 : 50, [A, B, C][i % 3], { guard: 74 }));
    }
    plates(g, dt, api);
    if (!m.met && g.kits.every(k => k.boss.x > 1140) && gap(g) < 60 && living(g).length === 2) {
      m.met = true; g.love = 1; g.events.push('smooch');
      const c = g.kits.map(k => k.boss); api.text(g, (c[0].x + c[1].x) / 2, (c[0].y + c[1].y) / 2 - 22, 'HI', 'pink', 2.4);
      api.spawnRaid(g, 25); api.banner(g, 'REUNITED', 'A 25-MAN WOULD LIKE A WORD.', 4);
    }
    if (m.met && !raidNow(g) && !g.clear) api.endLevel(g, 'NO MORE LONG DISTANCE', 'ONE OF YOU HAS TO MOVE, THOUGH.');
  },
  goal(g, who) {
    const q = g.map.plates.find(q => !q.open);
    if (q) return q.for === who ? q.a : { x: q.a.x - 6, y: who ? 140 : 52 };
    return g.map.met ? null : { x: 1185, y: who ? 108 : 84 };
  },
  hud: g => `GATES ${g.map.plates.filter(q => q.open).length}/5`,
};

// ------------------------------------------------------------------------------------------------ 7

const retreat = {
  n: 7, id: 'retreat', name: "THE COUPLE'S RETREAT", sub: 'FOUR HOT SPRINGS. SOAK IN EACH ONE, TOGETHER.', mode: 'timed', noHeroes: true, guests: ['alchemist', 'bard', 'harpooner'],
  build(g, rng) {
    const w = 620, h = 330, springs = [[110, 90], [500, 100], [120, 250], [500, 250]].map(([x, y]) => ({ x, y, r: 27, k: 0, done: false }));
    const keep = springs.map(s => ({ ...s, r: 46 })).concat([{ x: 310, y: 170, r: 46 }]);
    for (const [x, y] of [[250, 70], [370, 74], [250, 268], [372, 262]]) P.addProp(g, 'cottage', x, y);
    for (const t of scatter(rng, 70, 14, 24, w - 14, h - 26, 17, keep.concat([[250, 70], [370, 74], [250, 268], [372, 262]].map(([x, y]) => ({ x, y, r: 26 }))))) P.addProp(g, 'pine', t.x, t.y);
    for (const t of scatter(rng, 14, 50, 50, w - 50, h - 50, 30, keep)) P.addProp(g, 'we_snowman', t.x, t.y);
    return { w, h, scroll: 'xy', start: { x: 294, y: 170, face: 0 }, start2: { x: 330, y: 176, face: Math.PI }, springs,
      plan: { base: 'snow', shapes: springs.map(s => ({ t: 'path', m: 'path', w: 7, pts: [[310, 170], [s.x, s.y]] })).concat(springs.map(s => ({ t: 'disc', m: 'spring', x: s.x, y: s.y, r: s.r }))) } };
  },
  update(g, dt, api) {
    const m = g.map;
    m.nextT = (m.nextT ?? 4) - dt;
    const done = m.springs.filter(s => s.done).length;
    for (const s of m.springs) {
      if (s.done) continue;
      s.in = g.kits.filter(k => !k.boss.dead && hyp(k.boss.x - s.x, k.boss.y - s.y) < s.r).length;
      if (s.in === 2) {
        s.k = Math.min(1, s.k + dt / 11);
        for (const k of g.kits) k.boss.hp = Math.min(k.boss.maxhp, k.boss.hp + k.boss.maxhp * 0.06 * dt);
        if (g.rng() < 0.5) api.part(g, s.x + (g.rng() - 0.5) * s.r * 1.6, s.y + (g.rng() - 0.5) * s.r, 0, -14, 1.1, g.rng() < 0.3 ? '#ff7ab8' : '#eef6ff');
        if (s.k >= 1) {
          s.done = true; g.love = Math.min(1, g.love + 0.25); g.events.push('lamp'); m.nextT = Math.min(m.nextT, 1.5);
          api.text(g, s.x, s.y - 20, ['BLISS', 'SO WARM', 'FIVE MORE MINUTES', 'NEVER LEAVING'][done], 'pink', 1.8);
        }
      }
    }
    if (done < 4 && m.nextT <= 0 && g.units.length < 16) { m.nextT = 26 - done * 1.5; api.spawnDungeon(g); }
    if (done === 4 && !m.last) { m.last = true; api.spawnRaid(g, 40); api.banner(g, 'THE 40-MAN HAS BOOKED THE SPA', 'THEY BROUGHT THEIR OWN TOWELS.', 4.5); }
    if (m.last && !raidNow(g) && !g.clear) api.endLevel(g, 'FULLY RELAXED', 'YOU ARE BOTH PRUNES.');
  },
  goal(g, who) { const b = g.kits[0].boss, L = g.map.springs.filter(s => !s.done).sort((a, c) => (c.k > 0) - (a.k > 0) || hyp(a.x - b.x, a.y - b.y) - hyp(c.x - b.x, c.y - b.y))[0]; return L ? { x: L.x + (who ? 11 : -11), y: L.y } : null; },
  hud: g => `SPRINGS ${g.map.springs.filter(s => s.done).length}/4`,
};

// ------------------------------------------------------------------------------------------------ 8

const breakup = {
  n: 8, id: 'breakup', name: 'THE BREAKUP', sub: 'THEY HAVE PUT ONE OF YOU IN A CAGE.', mode: 'timed', noHeroes: true, guests: ['chaperone', 'duelist'],
  build(g, rng) {
    const w = 490, h = 210, cages = [{ x: 380, y: 104 }, { x: 110, y: 104 }];
    for (const c of cages) P.addProp(g, 'we_cage', c.x, c.y);
    for (const x of [60, 200, 290, 430]) for (const y of [50, 158]) P.addProp(g, 'we_column', x, y);
    for (let i = 0; i < 14; i++) P.addProp(g, 'we_banner', 36 + i * 32, i % 2 ? 26 : 184);
    for (const t of scatter(rng, 20, 30, 34, w - 30, h - 36, 24, cages.concat([{ x: 245, y: 104 }]).map(c => ({ ...c, r: 32 })))) P.addProp(g, rng() < 0.5 ? 'crate' : 'barrel', t.x, t.y);
    return { w, h, scroll: 'xy', start: { x: 170, y: 104, face: 0 }, start2: { x: 380, y: 104, face: Math.PI }, cages, act: 0, held: 1, at: 0, k: 0,
      plan: { base: 'stone', shapes: [{ t: 'rect', m: 'carpet', x0: 0, y0: 96, x1: w, y1: 113 }] } };
  },
  update(g, dt, api) {
    const m = g.map;
    m.t = (m.t || 0) + dt;
    const lock = (who, cage) => {
      m.held = who; m.at = cage; m.k = 0; const c = m.cages[cage], b = g.kits[who].boss;
      if (b.dead) { b.dead = false; b.hp = b.maxhp * 0.5; }
      b.x = c.x; b.y = c.y; b.act = null; g.love = 0; g.events.push('cage');
      const far = cage ? -1 : 1;
      m.guards = [post(api, g, c.x - far * 34, c.y - 34, ['warrior', 'chaperone', 'priest', 'mage', 'rogue'], { guard: 100 }), post(api, g, c.x - far * 34, c.y + 34, ['paladin', 'duelist', 'druid', 'hunter', 'berserker'], { guard: 100 }), post(api, g, 245, 70, ['warrior', 'duelist', 'priest', 'mage', 'warlock'], { guard: 90 })];
    };
    if (m.act === 0) { m.act = 1; lock(1, 0); }
    if (m.held != null) {
      const c = m.cages[m.at], b = g.kits[m.held].boss, o = g.kits[1 - m.held].boss, d = hyp(b.x - c.x, b.y - c.y);
      if (d > 5) { b.x = c.x + (b.x - c.x) / d * 5; b.y = c.y + (b.y - c.y) / d * 5; }
      // whoever is caged cannot be killed in there: they are the bait
      if (b.dead) { b.dead = false; b.hp = b.maxhp * 0.05; }
      // and if the rescuer drops, the guards throw them back out and take it out on the one in the cage
      if (o.dead && o.deadT > 5) {
        b.hp -= b.maxhp * 0.3; b.flash = 0.3;
        if (b.hp <= 0) { b.hp = 0; b.dead = true; b.deadT = 0; g.events.push('bossdie'); return; }
        o.dead = false; o.deadT = 0; o.hp = o.maxhp * 0.6; o.x = m.cages[1 - m.at].x; o.y = c.y;
        for (const p of m.guards) if (!p.done) for (const u of p.units) if (!u.dead) { u.x += (u.post.x - u.x) * 0.8; u.y += (u.post.y - u.y) * 0.8; }
        api.banner(g, 'GET UP. THEY NEED YOU.', 'THE CAGE TOOK SOME OF THAT FOR YOU.', 3); g.events.push('rez');
      }
      const free = m.guards.every(p => p.done || p.fleeing || !p.units.some(u => !u.dead && !u.gone));
      m.free = free;
      if (hyp(o.x - c.x, o.y - c.y) < 34 && !o.dead) m.k = Math.min(1, m.k + dt * (free ? 0.6 : 0.035)); else m.k = Math.max(0, m.k - dt * 0.05);
      if (m.k >= 1) {
        const who = m.held; m.held = null; m.open = m.at; g.love = Math.min(1, g.love + 0.5); g.shake = 0.4; g.events.push('smooch'); api.sound(g, 'collapse');
        for (const p of g.props) if (p.kind === 'we_cage' && hyp(p.x - c.x, p.y - c.y) < 3) { p.state = 'gone'; g.propsDirty = true; }
        api.text(g, c.x, c.y - 24, 'YOU CAME BACK', 'pink', 2);
        m.nextT = m.t + 5; m.was = who;
      }
    } else if (m.act === 1 && m.t > m.nextT) { m.act = 2; api.banner(g, 'IT WAS A TRAP', 'NOW THEY HAVE THE OTHER ONE.', 3.6); lock(1 - m.was, 1); }
    else if (m.act === 2 && m.t > m.nextT) { m.act = 3; api.spawnRaid(g, 40); api.banner(g, 'THEY HAVE GIVEN UP ON SUBTLE', 'FORTY OF THEM. TWO OF YOU. FINE.', 4); }
    else if (m.act === 3 && m.t > m.nextT + 3 && !raidNow(g) && !g.clear) api.endLevel(g, 'BACK TOGETHER', 'YOU BOTH SAID SOME THINGS.');
  },
  goal(g, who) { const m = g.map; if (m.held == null || who === m.held) return null; const c = m.cages[m.at]; return { x: c.x + (m.at ? 24 : -24), y: c.y }; },
  hud: g => g.map.held != null ? (g.map.free ? 'OPEN THE CAGE' : 'BEAT THE GUARDS') : g.map.act < 3 ? 'TOGETHER AGAIN' : 'THE LAST RAID',
};

// ------------------------------------------------------------------------------------------------ 9

const w9 = [
  (g, api) => { api.spawnRaid(g, 25); api.spawnRaid(g, 25); api.banner(g, 'TWO GUILDS HAVE ENTERED', 'THEY ARE ARGUING ABOUT THE NEW NAME.', 4.5); },
  (g, api) => { api.spawnDungeon(g); api.spawnDungeon(g); api.spawnDungeon(g); },
  (g, api) => { api.spawnRaid(g, 40); api.banner(g, 'THE MERGER IS COMPLETE', 'ONE GUILD. FORTY STRONG. NO LOOT RULES.', 4.5); },
];
const merger = {
  n: 9, id: 'merger', name: 'THE GUILD MERGER', sub: 'TWO GUILDS BECOME ONE. RELATABLE.', mode: 'timed', noHeroes: true, guests: ['bard', 'engineer', 'harpooner', 'alchemist', 'duelist', 'chaperone'],
  build(g, rng) {
    const w = 480, h = 240;
    for (const [x, y] of [[60, 60], [110, 44], [60, 180], [110, 196], [420, 60], [370, 44], [420, 180], [370, 196]]) P.addProp(g, 'city_tent', x, y);
    for (const [x, y] of [[240, 44], [240, 196]]) P.addProp(g, 'city_stall', x, y);
    P.addProp(g, 'city_fountain', 240, 118);
    line(24, 26, w - 24, 26, 12, (x, y) => P.addProp(g, 'we_banner', x, y)); line(24, h - 24, w - 24, h - 24, 12, (x, y) => P.addProp(g, 'we_banner', x, y));
    for (const t of scatter(rng, 22, 30, 40, w - 30, h - 40, 24, [{ x: 240, y: 118, r: 60 }])) P.addProp(g, rng() < 0.5 ? 'crate' : 'barrel', t.x, t.y);
    return { w, h, scroll: 'xy', start: { x: 200, y: 124, face: Math.PI }, start2: { x: 280, y: 124, face: 0 }, plan: { base: 'stone', shapes: [{ t: 'disc', m: 'path', x: 240, y: 118, r: 60 }] } };
  },
  update(g, dt, api) { if (!g.clear && waves(g, dt, api, w9, 95)) api.endLevel(g, 'THE GUILD HAS DISBANDED', 'IT WAS NEVER GOING TO WORK. YOU TWO, THOUGH.'); },
  hud: g => `RAIDS LEFT ${K.wavesLeft(g, w9.length)}`,
};

// ------------------------------------------------------------------------------------------------ 10

const altar = {
  n: 10, id: 'altar', name: 'TIL DEATH DO US PART', sub: 'HIT HIM TOGETHER OR DO NOT BOTHER.', mode: 'timed', noHeroes: true, guests: ['chaperone', 'bard', 'duelist'],
  build(g, rng) {
    const w = 420, h = 260;
    for (let r = 0; r < 5; r++) for (const s of [-1, 1]) for (const k of [44, 74]) P.addProp(g, 'we_pew', 210 + s * k, 120 + r * 22);
    for (const x of [40, 110, 310, 380]) for (const y of [52, 128, 204]) P.addProp(g, 'we_column', x, y);
    P.addProp(g, 'we_arch', 210, 40);
    for (const x of [150, 180, 240, 270]) P.addProp(g, 'we_brazier', x, 38);
    return { w, h, scroll: 'xy', start: { x: 194, y: 222, face: -Math.PI / 2 }, start2: { x: 226, y: 222, face: -Math.PI / 2 }, act: 0, noLoot: true,
      plan: { base: 'stone', shapes: [{ t: 'rect', m: 'carpet', x0: 200, y0: 30, x1: 220, y1: 260 }, { t: 'disc', m: 'path', x: 210, y: 60, r: 34 }] } };
  },
  update(g, dt, api) {
    const m = g.map;
    if (m.act === 0) {
      m.act = 1;
      const p = api.garrison(g, { x: 210, y: 64, comp: ['officiant'], size: 5, guard: 105, pets: false });
      const o = p.units[0]; o.bless = 1; m.boss = o.id; m.fatherT = 20;
      post(api, g, 150, 96, ['warrior', 'chaperone', 'priest', 'mage', 'rogue'], { guard: 90 }); post(api, g, 270, 96, ['paladin', 'duelist', 'bard', 'hunter', 'berserker'], { guard: 90 });
    }
    const o = g.units.find(u => u.id === m.boss && !u.dead);
    m.father = o ? { hp: o.hp, maxhp: o.maxhp, bless: o.bless > 0, open: o.open || 0 } : null;
    if (o && o.state === 'fight') {
      m.fatherT -= dt;
      if (m.fatherT <= 0) { m.fatherT = o.hp < o.maxhp * 0.5 ? 26 : 32; if (g.units.length < 24) { api.spawnDungeon(g); api.bark(g, o, 'USHERS'); } }
      if (o.hp < o.maxhp * 0.5 && !m.half) { m.half = true; api.banner(g, 'HE IS SKIPPING TO THE GOOD PART', 'THE CIRCLES HURT. THE LOVE HURTS THEM MORE.', 3.6); g.love = 1; }
    }
    if (!o && !g.won) api.win(g, 'NOW KISS', 'HE HAS PRONOUNCED YOU. WITH HIS LAST BREATH.');
  },
  hud: g => { const f = g.map.father; return f ? (f.bless ? 'BLESSED: STRIKE TOGETHER' : `WIDE OPEN ${Math.ceil(f.open)}`) : ''; },
};

// ------------------------------------------------------------------------------------------------ ??

// The next cow level. A beach, a very large moon, and a herd on its honeymoon. The happy couple share everything:
// knock one down and the other brings it round, unless they go down together
const chase = (g, c, dt, spd, stop) => {
  const b = nearLiving(g, c.x, c.y), dx = b.x - c.x, dy = b.y - c.y, d = hyp(dx, dy) || 1;
  if (d > stop) { const ox = c.x; c.x += dx / d * spd * dt; c.y += dy / d * spd * dt; c.walk += spd * dt * 0.5; c.moving = true; c.face = Math.atan2(dy, dx); if (Math.abs(c.x - ox) > 0.005) c.fx = c.x > ox ? 1 : -1; } else c.moving = false;
  return { b, d };
};
const nearLiving = (g, x, y) => { const L = living(g); if (!L.length) return g.kits[0].boss; return L.map(i => g.kits[i].boss).reduce((a, b) => hyp(a.x - x, a.y - y) <= hyp(b.x - x, b.y - y) ? a : b); };
let API = null;
const hurtNear = (g, b, n) => { if (!API) return; const i = g.kits.findIndex(k => k.boss === b), was = g.who; g.who = i; API.hurtBoss(g, n); g.who = was; };
const moo = {
  n: 0, id: 'moo', secret: true, name: 'MOO HONEYMOON', sub: 'THERE IS A COW LEVEL. THERE ARE TWO MINOTAURS. THEY ARE VERY HAPPY.', mode: 'timed', noHeroes: true,
  critters: {
    moo_cow: { r: 3.5, hp: 150, spd: 0, flee: 0, fear: 0, noCorpse: true, trample: false, bits: 'blood', cry: 'moo', value: { pts: 220, venge: 0.05, chaos: 0 }, ai(g, c, dt) {
      const { b, d } = chase(g, c, dt, 17 + c.seed % 9, 13); c.atk = (c.atk || 0) - dt;
      for (const o of g.critters) if (o !== c && !o.dead) { const dx = c.x - o.x, dy = c.y - o.y, l = hyp(dx, dy); if (l < 7 && l > 0.01) { c.x += dx / l * (7 - l) * 0.5; c.y += dy / l * (7 - l) * 0.5; } }
      if (d < 16 && c.atk <= 0) { c.atk = 1.1; c.swing = 0.3; hurtNear(g, b, 26); if (g.rng() < 0.1) API?.text(g, c.x, c.y - 10, 'MOO', 'cream', 0.9); }
    } },
    moo_mino: { r: 9, hp: 9500, spd: 0, flee: 0, fear: 0, noCorpse: true, trample: false, bits: 'blood', cry: 'minohurt', value: { pts: 12000, venge: 1, chaos: 0 }, ai(g, c, dt) {
      c.rest = (c.rest ?? 2) - dt;
      if (c.down > 0) { c.moving = false; return; }
      if (c.windT > 0) { c.windT -= dt; c.moving = false; return; }
      const { b, d } = chase(g, c, dt, 18, 24);
      if (c.rest <= 0 && d < 90) {
        c.rest = 4.2 + g.rng(); c.windT = 1.1; c.swing = 1.1; c.swingT = g.t;
        if (g.rng() < 0.5) for (let i = 1; i <= 4; i++) zone(g, c.x + (b.x - c.x) / d * i * 26, c.y + (b.y - c.y) / d * i * 26, 15, 0.8 + i * 0.15, 330, 'slam');
        else zone(g, b.x, b.y, 30, 1.15, 420, 'slam');
        g.events.push('minoroar');
      }
    }, onDie: (g, c) => { (g.map.fallen ||= []).push({ x: c.x, y: c.y, t: g.t, who: c.half }); } },
  },
  build(g, rng) {
    const w = 460, h = 280;
    g.water = P.makeWater(w, h, 6); P.setWater(g.water, 0, 0, w, 46);
    for (const [x, y] of [[90, 110], [360, 120], [120, 220], [340, 226]]) P.addProp(g, 'we_picnic', x, y);
    for (const t of scatter(rng, 16, 20, 80, w - 20, h - 26, 24, [{ x: 230, y: 170, r: 90 }])) P.addProp(g, 'bush', t.x, t.y);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; P.addCritter(g, 'moo_cow', 230 + Math.cos(a) * 170, 165 + Math.sin(a) * 84); }
    return { w, h, scroll: 'xy', start: { x: 212, y: 170, face: 0 }, start2: { x: 248, y: 170, face: Math.PI }, act: 0,
      plan: { base: 'cow', shapes: [] } };
  },
  update(g, dt, api) {
    API = api;
    const m = g.map, cows = g.critters.filter(c => c.kind === 'moo_cow').length, minos = g.critters.filter(c => c.kind === 'moo_mino');
    m.t = (m.t || 0) + dt;
    const herd = n => { for (let i = 0; i < n; i++) { const a = g.rng() * TAU; P.addCritter(g, 'moo_cow', clamp(230 + Math.cos(a) * 230, 8, 452), clamp(165 + Math.sin(a) * 130, 54, 262)); } };
    if (m.act === 0 && cows < 4) { m.act = 1; herd(20); api.banner(g, 'THE REST OF THE WEDDING PARTY', 'MOO. MOO MOO. MOO.', 3.4); }
    else if (m.act === 1 && cows < 4) {
      m.act = 2; api.banner(g, 'THE NEWLYWEDS', 'THEY DO EVERYTHING TOGETHER. SO MUST YOU.', 4.5); g.love = 1;
      for (let i = 0; i < 2; i++) { const c = P.addCritter(g, 'moo_mino', i ? 330 : 130, 90); c.half = i; }
    } else if (m.act === 2) {
      const f = m.fallen || [];
      if (f.length && minos.length && g.t - f[0].t > 9 + 3 * (m.back || 0)) {
        const o = f.shift(), c = P.addCritter(g, 'moo_mino', o.x, o.y); c.half = o.who; c.hp = c.maxhp * 0.45 * 0.7 ** (m.back || 0); m.back = (m.back || 0) + 1; c.rest = 2;
        api.text(g, o.x, o.y - 20, 'SMOOCH', 'pink', 1.8); g.events.push('smooch'); api.banner(g, 'LOVE BROUGHT IT BACK', 'DROP THEM BOTH, TOGETHER.', 3.2);
      }
      if (!minos.length && f.length >= 2) { m.act = 3; m.endT = 3.2; api.addScore(g, 30000); api.banner(g, 'THE HONEYMOON IS OVER', '+30000. THE COWS WILL REMEMBER THIS.', 5); g.events.push('clear'); for (const c of [...g.critters]) if (c.kind === 'moo_cow') api.hurtCritter(g, c, 999, 'fire'); }
      if (cows < 3 && m.t > (m.herdT || 0)) { m.herdT = m.t + 14; herd(6); }
    } else if (m.act === 3) {
      m.endT -= dt;
      const f = m.fallen[1] || { x: 230, y: 165 };
      if (m.endT <= 0 && !g.scene && living(g).length) api.scene(g, 'mino', f.x, f.y);
    }
  },
  hud: g => g.map.act < 2 ? `COWS ${g.critters.length}` : 'THE NEWLYWEDS',
};

export const CAMPAIGN = [booked, orchard, tunnel, lighthouse, wedding, distance, retreat, breakup, merger, altar];
export const SECRET = moo;
export const LEVELS = [...CAMPAIGN, moo];
export const levelFor = n => CAMPAIGN[Math.max(1, Math.min(n, CAMPAIGN.length)) - 1];
export const lastLevel = () => CAMPAIGN.length;
export const byId = id => LEVELS.find(l => l.id === id);
