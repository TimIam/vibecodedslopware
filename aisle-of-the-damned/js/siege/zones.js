// What is particular to the four siege zones (docs/SIEGE.md). js/zone.js lays them out like any other field; it asks this
// file how much of everything there is, what the places are called, and for the few big things no other zone has: the
// keep's ground, the road to its gate, where a warband gathers and the rounds of the two that are too big to live anywhere.
// Pure: no DOM. Nothing here is asked for the thirty zones of levels 1-25.
import { SIEGE_ZONE_IDS } from './data.js';
import { keepPlan, KEEP_CLEAR } from './keep-plan.js';

// Per km² of field, like DENSITY in js/zone.js, but these are packs of elites: few, and each is a fight. road, gaps: metres
// between packs along a road, and between those that fill the wilds. wild: how much of the usual wood, crops and fruit.
export const SIEGE_DENSITY = { camps: 62, nodes: 52, decor: 210, champions: 10, fill: 52, road: 85, roadGap: 34, gaps: [62, 52, 44, 37], pack: [2.1, 0.7], wild: 0.45, sets: 2.6 };
export const PORTAL_AT = { x: 0, z: -14, rot: 0 }, ARRIVE = [0, 4];

const P = (id, name, kind, text) => ({ id, name, kind, text });
export const SIEGE_LAYOUT = {
  siege_broiler: { theme: 'ash', ponds: 0, fences: 2, fence: 'fence_stone', ground: '#43332d', lava: true, stone: ['burnt_frame', 'chimney_stack', 'rock_spire'],
    set: { burnt_frame: 6, slag_heap: 8, rock_spire: 9, chimney_stack: 4, boiler: 3, pipe_vent: 7, bones: 4, crates: 2 } },
  siege_greens: { theme: 'downs', ponds: 5, fences: 5, fence: 'fence', ground: '#5f9a4a', stone: ['standing_stone', 'haystack', 'mound'],
    set: { log: 8, stump: 7, standing_stone: 6, hay_bale: 6, haystack: 3, windmill: 1, cart: 2, scarecrow: 3, mound: 3 } },
  siege_bestby: { theme: 'shadow', ponds: 0, fences: 5, fence: 'fence_stone', ground: '#6e6d70', stone: ['gravestone', 'ruin_column', 'crypt'],
    set: { gravestone: 16, crypt: 3, ruin_wall: 7, ruin_column: 7, ruin_arch: 3, bones: 8, mound: 5, lamp_post_shadow: 5, shadow_house: 2 } },
  siege_freezer: { theme: 'glacier', ponds: 2, fences: 2, fence: 'fence_chain', ground: '#d3e0ea', stone: ['ice_spike', 'freezer_chest', 'ice_chunk'],
    set: { ice_spike: 13, ice_chunk: 9, ice_arch: 5, frost_banner: 6, freezer_chest: 8, snow_cairn: 6, frozen_crate: 8, snowman: 2 } },
};
// The places. ids are for the quests (js/siege/story.js): change a name freely, never an id.
export const SIEGE_POIS = {
  siege_broiler: [
    P('sb_preheat', 'The Preheat', 'burnt', 'A valley kept at two hundred and twenty degrees. The light says it is ready. The light has always said that.'),
    P('sb_drip_tray', 'The Drip Tray', 'mine', 'Everything the mountain loses ends up here. It is never emptied, only levelled.'),
    P('sb_rotisserie', 'Rotisserie Ridge', 'spires', 'Forty spits, turning. Nobody is turning them.'),
    P('sb_smoke_alarm', 'The Smoke Alarm', 'tollfort', 'It has been chirping since the founding. Someone was sent to change the battery.'),
    P('sb_grease_trap', 'The Grease Trap', 'works', 'Do not strike a light. Do not strike anything.'),
    P('sb_char_house', 'The Char House', 'burnt', 'Well done, says the sign. It does not say to whom.'),
    P('sb_spice_rack', 'The Hot Spice Rack', 'saltworks', 'Alphabetical, floor to summit. Expeditions rarely get past Cayenne.'),
    P('sb_burner_four', 'Burner Four', 'crystal', 'The other three were turned off. Burner Four was asked.'),
    P('sb_apron_camp', 'Camp Apron', 'camp', 'The last kitchen brigade to go up. The aprons are still on their hooks, and so is some of the brigade.'),
    P('sb_ash_tip', 'The Ash Tip', 'graveyard', 'Where the briquettes are laid to rest. They glow a little at night, out of habit.'),
    P('sb_fire_exit', 'The Fire Exit', 'ruin', 'A door in a wall in a field of lava. It is propped open, which is a violation.'),
    P('sb_extractor', 'The Great Extractor', 'works', 'It pulls the smoke out of the sky and puts it somewhere worse.'),
  ],
  siege_greens: [
    P('sg_misting_hour', 'The Misting Hour', 'pond', 'Every eleven minutes there is thunder, a fine cool mist, and one fewer hiker.'),
    P('sg_loose_leaf', 'Loose Leaf Wood', 'grove', 'Sold by weight. The wood does the weighing.'),
    P('sg_ripeness', 'The Ripeness Stones', 'shrine', 'Pilgrims press them gently with a thumb. The stones have begun pressing back.'),
    P('sg_heirloom', 'Heirloom Farm', 'farmstead', 'In the family for nine generations. The tomatoes, that is. The family are staff.'),
    P('sg_bruised', 'The Bruised Field', 'barrow', 'Reduced to clear, and then cleared.'),
    P('sg_cider_mill', 'Press Mill', 'mill', 'It will press anything that is brought in. It has stopped waiting for things to be brought in.'),
    P('sg_locally_grown', 'Locally Grown', 'farmstead', 'The sign does not say what is grown, and the locals do not say anything.'),
    P('sg_salad_bar', 'The Salad Bar', 'market', 'Help yourself. You will need to.'),
    P('sg_pit', 'The Avocado Pit', 'mine', 'Two hundred metres deep. It was perfect for one afternoon in spring.'),
    P('sg_twist_tie', 'Camp Twist-Tie', 'camp', 'Poachers of the rarer greens. They have all been neatly bundled.'),
    P('sg_compost', 'The Long Compost', 'barrow', 'Warm, patient, and further along than you would think.'),
    P('sg_seedless', 'The Seedless Orchard', 'grove', 'No one planted it. It is not clear how there came to be more of it.'),
    P('sg_scales', 'The Hanging Scales', 'tollfort', 'Everybody who passes is weighed. The receipt is posted to the next of kin.'),
  ],
  siege_bestby: [
    P('sx_sell_by', 'Sell-By Cemetery', 'graveyard', 'Name, date, and a small yellow sticker.'),
    P('sx_back_shelf', 'The Back of the Shelf', 'shadow', 'Pushed here by newer things. They remember every hand that reached past them.'),
    P('sx_tin_ossuary', 'The Tin Ossuary', 'barrow', 'Dented, unlabelled, stacked to the roof. Something inside each one is still settling.'),
    P('sx_sniff_test', 'The Sniff Test', 'shrine', 'The old way of telling. The old ways did not have a second step.'),
    P('sx_returns', 'Returns Without Receipt', 'ruin', 'A queue of nine hundred. The desk closed in the reign of somebody or other.'),
    P('sx_mould_line', 'The Mould Line', 'crystal', 'A surveyed boundary. It is surveyed again each morning, from further back.'),
    P('sx_wake', 'The Employee Wake', 'camp', 'Attendance is mandatory, and has been excellent.'),
    P('sx_stale_mile', 'The Stale Mile', 'market', 'Bread, once. Bricks now. Several cottages are built from it and nobody complains.'),
    P('sx_use_within', 'Use Within Three Days', 'graveyard', 'Three days of what, the stone does not say. Most have managed two.'),
    P('sx_lidless', 'The Lidless Crypts', 'shadow', 'The lids were recalled. The contents were informed by letter.'),
    P('sx_write_off', 'Write-Off Hill', 'spires', 'For accounting purposes this hill is not here, nor is anyone on it.'),
    P('sx_night_shift', 'The Last Night Shift', 'warehouse', 'They clocked on. There is no record of the other thing.'),
  ],
  siege_freezer: [
    P('sf_aisle_end', 'The End of the Aisle', 'icefield', 'So the marker says. Behind the marker there is more aisle.'),
    P('sf_peas', 'The Pea Fields', 'depot', 'Garden peas, frozen within the hour, along with the gardeners.'),
    P('sf_frostbite', 'Camp Frostbite', 'camp', 'Second expedition. Warm words were found in the log, and used for kindling.'),
    P('sf_defrost', 'The Defrost Pan', 'pools', 'The one place the ice gives. What it gives back is not always yours.'),
    P('sf_fish_fingers', 'Fish Finger Cairn', 'barrow', 'Stacked by hand. Not by a hand that had fingers to spare.'),
    P('sf_glass_door', 'The Glass Door', 'crystal', 'Please keep closed. There are palm prints, all on the inside.'),
    P('sf_compressor', 'The Compressor', 'works', 'The hum you have been hearing since you arrived. It is best not to be here when it stops.'),
    P('sf_family_tub', 'Family Tub Lake', 'icefield', 'Serves eight. Has served eleven.'),
    P('sf_cold_calls', 'The Cold Call Tower', 'tollfort', 'It rings on the hour. The voice is very polite and knows how warm you are.'),
    P('sf_ice_market', 'The Loose Ice Market', 'market', 'Everything on the stalls is ice. The stallholders are, too, but trading.'),
    P('sf_mammoth', 'Mammoth, Reduced', 'spires', 'One left in stock. Best eaten before the last age.'),
    P('sf_lost_glove', 'The Shrine of the Lost Glove', 'shrine', 'Pilgrims leave its pair. It has never once been the right pair.'),
    P('sf_bottom_drawer', 'The Bottom Drawer', 'depot', 'Nobody knows what is in it. It has been moved between four fortresses without being opened.'),
  ],
};
export const isSiegeZone = id => SIEGE_ZONE_IDS.includes(id);
// The ground nothing else may use: round the keep, and where the warbands gather. shut(x, z, pad)
export function grounds(id) {
  // wide: how far off the roads go round it. A keep without a moat stands on a hill of its own (tools/gen-land.mjs), whose way up is before the gate: front
  const plan = keepPlan(id), R = plan.r + KEEP_CLEAR, up = !plan.moat, g = { plan, R, x: plan.x, z: plan.z, spawn: null, wide: up ? plan.r + 57 : R + 10, front: up ? { x: plan.x + Math.sin(plan.rot) * 50, z: plan.z + Math.cos(plan.rot) * 50, r: 82 } : null };
  g.shut = (x, z, pad = 0) => Math.hypot(x - plan.x, z - plan.z) < R + pad || up && Math.hypot(x - g.front.x, z - g.front.z) < g.front.r + pad || !!g.spawn && Math.hypot(x - g.spawn[0], z - g.spawn[1]) < 20 + pad;
  return g;
}
const away = (g, p, R) => { const dx = p[0] - g.x, dz = p[1] - g.z, d = Math.hypot(dx, dz) || 1; return d >= R ? p : [g.x + dx / d * R, g.z + dz / d * R]; };
/** A road from a to b that goes round the keep: draw(a, b) makes the ordinary one. */
export function skirt(g, a, b, draw) {
  const R = g.wide, dx = b[0] - a[0], dz = b[1] - a[1], ll = dx * dx + dz * dz || 1, t = ((g.x - a[0]) * dx + (g.z - a[1]) * dz) / ll, q = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(q[0] - g.x, q[1] - g.z);
  let pts;
  if (t > 0 && t < 1 && d < R + 25) { const l = Math.sqrt(ll), k = d > 1 ? [(q[0] - g.x) / d, (q[1] - g.z) / d] : [-dz / l, dx / l], m = [g.x + k[0] * (R + 30), g.z + k[1] * (R + 30)]; pts = [...draw(a, m), ...draw(m, b).slice(1)]; }
  else pts = draw(a, b);
  if (!pts.some(p => Math.hypot(p[0] - g.x, p[1] - g.z) < R) && t <= 0) return pts;
  for (let s = 0; s < 14; s++) pts = pts.map((p, i) => { if (!i || i === pts.length - 1) return p; const [u, v] = [pts[i - 1], pts[i + 1]]; return away(g, [(u[0] + 2 * p[0] + v[0]) / 4, (u[1] + 2 * p[1] + v[1]) / 4], R); });
  return pts;
}
/** The road to the gate: up to the keep's ground like any road, then straight at the gate and through it. */
export function gateRoad(g, from, draw) {
  const { doors: { gate }, gateIn } = g.plan, ux = Math.sin(gate.rot), uz = Math.cos(gate.rot), far = g.wide + 12 - Math.hypot(gate.x - g.x, gate.z - g.z), E = [gate.x + ux * far, gate.z + uz * far];
  const pts = skirt(g, from, E, draw), n = Math.ceil(far / 4);
  for (let i = 1; i <= n; i++) pts.push([E[0] - ux * far * i / n, E[1] - uz * far * i / n]);
  pts.push([(gate.x + gateIn[0]) / 2, (gate.z + gateIn[1]) / 2], gateIn);
  return pts;
}
const cum = pts => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; };
const thin = (pts, step) => { const out = [pts[0]]; let s = 0; for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s >= step || i === pts.length - 1) { out.push(pts[i]); s = 0; } } return out; };
/** Where on that road the warband gathers: far enough that the gate has time to be shut. */
export function muster(g, road) { const s = cum(road.pts), want = s.at(-1) - 330; g.spawn = road.pts[s.findIndex(v => v >= want)]; return g.spawn; }
/** Its way from there to the gate, once the bridges are in the road. */
export function warPath(g, road) {
  let i = 0, bd = Infinity; road.pts.forEach((p, k) => { const d = Math.hypot(p[0] - g.spawn[0], p[1] - g.spawn[1]); if (d < bd) { bd = d; i = k; } });
  const { gate } = g.plan.doors, to = road.pts.slice(i).filter(p => (p[0] - gate.x) * Math.sin(gate.rot) + (p[1] - gate.z) * Math.cos(gate.rot) > 3.5);
  g.spawn = to[0]; return thin(to, 8);
}
/** The rounds of the two big ones: from a far place back along its road and the road that one leaves, and out again. Roads have bridges and no cliffs. */
export function rounds(g, roads, pois, n) {
  const all = roads.filter(r => r.pts.length > 2 && /^(poi:|keep)/.test(r.to)), out = [];
  const back = road => {      // from the place toward the middle, over the roads it hangs on
    let pts = [...road.pts].reverse(), cur = road;
    for (let hop = 0; hop < 6; hop++) {
      const e = pts.at(-1); let best = null, bd = 3;
      for (const r of all) if (r !== cur) r.pts.forEach((p, i) => { const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (i > 2 && d < bd) { bd = d; best = [r, i]; } });
      if (!best || Math.hypot(...e) < 40) break;
      cur = best[0]; pts = pts.concat(cur.pts.slice(0, best[1]).reverse());
    }
    const s = cum(pts), end = pts.findIndex((p, i) => s[i] > 620 || Math.hypot(...p) < 260 || g.shut(p[0], p[1], 30));
    return pts.slice(0, end < 0 ? pts.length : end);
  };
  const ways = all.filter(r => r.to !== 'keep').map(r => ({ pts: back(r) })).filter(w => w.pts.length > 8).map(w => ({ ...w, l: cum(w.pts).at(-1) })).sort((a, b) => b.l - a.l);
  for (const w of ways) {
    if (out.length >= n) break;
    if (out.some(o => o.some(p => w.pts.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 120)))) continue;
    out.push(w.pts);
  }
  for (const w of ways) if (out.length < n && !out.includes(w.pts)) out.push(w.pts);
  return out.map(p => { const t = thin(p, 9); return [...t, ...t.slice(1, -1).reverse()]; });
}
// Big things of a kind no other zone has, put up before the ordinary set dressing. put(name, x, z, rot, s) says whether there was room.
export const FEATURES = {
  // chimneys and burnt frames twice the height of a house, along the ridges
  siege_broiler: (put, r, H) => { for (let i = 0; i < 70; i++) put(['chimney_stack', 'rock_spire', 'rock_spire', 'burnt_frame'][i % 4], (r() * 2 - 1) * (H - 60), (r() * 2 - 1) * (H - 60), r() * 6.28, 1.8 + r() * 1.6); },
  // rings of standing stones, and hay as big as barns
  siege_greens: (put, r, H) => { for (let i = 0; i < 14; i++) { const x = (r() * 2 - 1) * (H - 90), z = (r() * 2 - 1) * (H - 90), R = 9 + r() * 8, n = 7 + Math.floor(r() * 5); for (let k = 0; k < n; k++) { const a = k / n * 6.283; put('standing_stone', x + Math.cos(a) * R, z + Math.sin(a) * R, Math.PI / 2 - a, 1.6 + r() * 0.9); } }
    for (let i = 0; i < 26; i++) put('haystack', (r() * 2 - 1) * (H - 60), (r() * 2 - 1) * (H - 60), r() * 6.28, 1.8 + r()); },
  // graves in rows, by date
  siege_bestby: (put, r, H) => { for (let i = 0; i < 24; i++) { const x = (r() * 2 - 1) * (H - 90), z = (r() * 2 - 1) * (H - 90), a = r() * 3.14, c = Math.cos(a), s = Math.sin(a), n = 5 + Math.floor(r() * 5); for (let u = 0; u < n; u++) for (let v = 0; v < 4; v++) put('gravestone', x + (u * c + v * 1.6 * s) * 4, z + (v * 1.6 * c - u * s) * 4, a, 1.2 + r() * 0.5); }
    for (let i = 0; i < 40; i++) put('ruin_column', (r() * 2 - 1) * (H - 60), (r() * 2 - 1) * (H - 60), r() * 6.28, 1.7 + r() * 1.3); },
  // the aisle itself: two rows of freezers as big as houses, from one side of the zone to the other
  siege_freezer: (put, r, H) => { for (let u = 80 - H; u < H - 80; u += 13) for (const v of [-1, 1]) { const bend = Math.sin(u / 260) * 45; put('freezer_chest', u, -330 + bend + v * 15, v > 0 ? Math.PI : 0, 4.2); }
    for (let i = 0; i < 60; i++) put('ice_spike', (r() * 2 - 1) * (H - 60), (r() * 2 - 1) * (H - 60), r() * 6.28, 2 + r() * 1.8); },
};
