// Headless check of js/items.js: loot, stat relevance, prices, crafting quality.
// node aisle-of-the-damned/tools/items-check.mjs     (exit 1 on any failure)
import * as I from '../js/items.js';
import { rng } from '../js/rng.js';

let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };
const ok = (cond, msg) => { if (!cond) fail(msg); else console.log('  ok   ' + msg); };
const pct = (n, d) => (d ? (100 * n / d).toFixed(2) : '0.00') + '%';
const RAR = I.RARITIES.map(r => r.id);

// Independent stat rules (not via items.statViolation, so the check can't agree with a bug).
const HEALERS = ['mender', 'greeter', 'shift_lead'];
function violations(item) {
  const out = [];
  const st = Object.keys(item.stats);
  const has = s => st.includes(s);
  const users = I.equippersOf(item);
  if (item.armorType === 'cloth' && (has('str') || has('agi'))) out.push('cloth str/agi');
  if (item.armorType === 'plate' && (has('int') || has('spell_power'))) out.push('plate int/spell_power');
  if ((item.armorType === 'leather' || item.armorType === 'mail') && (has('str') || has('int') || has('spell_power'))) out.push(item.armorType + ' str/int/sp');
  if (has('healing_power') && !users.some(c => HEALERS.includes(c))) out.push('healing_power without a healer equipper');
  if (has('healing_power') && ['bouncer', 'butcher'].includes(item.profile)) out.push('tank/warrior item with healing_power');
  if (has('spell_power') && !(item.armorType === 'cloth' || item.kind === 'jewel' || I.CASTER_WEAPONS.includes(item.weaponType))) out.push('spell_power off cloth/caster/jewelry');
  if (['lute', 'horn', 'drum'].includes(item.weaponType) && !st.every(s => s in I.CLASS_GEAR.greeter.uses)) out.push('instrument non-greeter stat');
  if (!users.some(c => st.every(s => s in I.CLASS_GEAR[c].uses || (s === 'armor' && item.weaponType === 'shield')))) out.push('no single equipper uses every stat');
  if (item.rarity === 'poor' && st.length) out.push('poor item has stats');
  const lib = I.statViolation(item);
  if (lib) out.push('items.statViolation: ' + lib);
  return out;
}

// ---------------------------------------------------------------------------------------------
console.log('\n== Loot simulation ==');
const KILLS = 220000;
const MIX = { normal: 0.85, champion: 0.12, boss: 0.03 };
const sim = {};
let shiftLeadHeal = 0, totalGear = 0;
for (const ruleset of ['pve', 'pvp']) {
  const r = rng(ruleset === 'pve' ? 1234 : 5678);
  const s = sim[ruleset] = { kills: { normal: 0, champion: 0, boss: 0 }, gear: { normal: 0, champion: 0, boss: 0 },
    rar: { normal: {}, champion: {}, boss: {} }, mats: 0, viol: [], fair: 0, vend: 0, worstVendor: 0, bossNoRare: 0, unbound: 0, items: [] };
  for (let k = 0; k < KILLS; k++) {
    const x = r();
    const rank = x < MIX.normal ? 'normal' : x < MIX.normal + MIX.champion ? 'champion' : 'boss';
    const level = 1 + Math.floor(r() * 25);
    const loot = I.rollLoot({ monsterLevel: level, monsterRank: rank, ruleset, rng: r });
    s.kills[rank]++;
    s.gear[rank] += loot.gear.length;
    s.mats += loot.mats.length;
    if (rank === 'boss' && !loot.gear.some(g => ['rare', 'epic', 'legendary'].includes(g.rarity))) s.bossNoRare++;
    for (const g of loot.gear) {
      totalGear++;
      s.rar[rank][g.rarity] = (s.rar[rank][g.rarity] || 0) + 1;
      const v = violations(g);
      if (v.length && s.viol.length < 5) s.viol.push(`${g.name} [${Object.keys(g.stats)}] ${v.join('; ')}`);
      if (v.length) s.violCount = (s.violCount || 0) + 1;
      if (g.armorType === 'plate' && g.stats.healing_power && g.stats.wis) shiftLeadHeal++;
      const f = I.fairPrice(g), vp = I.vendorPrice(g);
      s.fair += f; s.vend += vp;
      if (f >= 20) s.worstVendor = Math.max(s.worstVendor, Math.abs(vp / f - I.VENDOR_RATE));
      if (g.tradable && !g.bound) s.unbound++;
      if (s.items.length < 4000) s.items.push(g);
    }
  }
}
console.log(`  ${totalGear} gear drops from ${KILLS * 2} kills`);

for (const rs of ['pve', 'pvp']) {
  const s = sim[rs];
  console.log(`\n  ${rs.toUpperCase()} rarity by monster rank (gear per kill):`);
  console.log('  rank      per-kill  ' + RAR.map(x => x.padStart(10)).join(''));
  for (const rank of ['normal', 'champion', 'boss']) {
    const n = s.gear[rank];
    console.log(`  ${rank.padEnd(9)} ${(n / s.kills[rank]).toFixed(3).padStart(8)}  ` + RAR.map(x => pct(s.rar[rank][x] || 0, n).padStart(10)).join(''));
  }
}

console.log('\n== Assertions ==');
ok(totalGear >= 100000, `generated at least 100k gear drops (${totalGear})`);
for (const rs of ['pve', 'pvp']) {
  const s = sim[rs];
  ok(!s.violCount, `${rs}: stat relevance never violated` + (s.violCount ? ` (${s.violCount} bad, e.g. ${s.viol.join(' | ')})` : ''));
  const ratio = s.vend / s.fair;
  ok(Math.abs(ratio - 0.15) < 0.005, `${rs}: vendor pays ${(ratio * 100).toFixed(2)}% of fair overall (want ~15%)`);
  ok(s.worstVendor < 0.03, `${rs}: every item worth 20+ sells to the vendor within 3 points of 15% (worst off by ${(s.worstVendor * 100).toFixed(2)})`);
  const allGear = Object.values(s.gear).reduce((a, b) => a + b, 0);
  ok(s.unbound === allGear, `${rs}: every drop is tradable and unbound`);
  ok(s.bossNoRare === 0, `${rs}: every boss dropped at least one rare or better (${s.kills.boss} bosses)`);
  const mw = Object.values(s.rar).reduce((a, x) => a + (x.masterwork || 0), 0);
  ok(mw === 0, `${rs}: masterwork never drops (crafted only)`);
}
ok(shiftLeadHeal > 0, `shift_lead plate shows up with wis + a little healing_power (${shiftLeadHeal} pieces)`);

const perKill = s => Object.values(s.gear).reduce((a, b) => a + b, 0) / KILLS;
const dropRatio = perKill(sim.pvp) / perKill(sim.pve);
ok(dropRatio > 1.25 && dropRatio < 1.35, `PvP gear drop rate is ${dropRatio.toFixed(3)}x PvE (want ~1.3)`);
for (const rank of ['normal', 'champion', 'boss']) {
  const rr = (sim.pvp.gear[rank] / sim.pvp.kills[rank]) / (sim.pve.gear[rank] / sim.pve.kills[rank]);
  ok(rr > 1.2 && rr < 1.4, `  ${rank}: PvP/PvE gear per kill ${rr.toFixed(3)}`);
}
const matRatio = (sim.pvp.mats) / (sim.pve.mats);
ok(matRatio > 1.15 && matRatio < 1.35, `PvP material drops ${matRatio.toFixed(3)}x PvE`);

const rareUp = (s, rank) => ['rare', 'epic', 'legendary'].reduce((a, x) => a + (s.rar[rank][x] || 0), 0) / s.gear[rank];
const nPve = sim.pve.rar.normal, nN = sim.pve.gear.normal;
ok(((nPve.poor || 0) + (nPve.common || 0)) / nN > 0.6, `PvE normal mobs: gray+white are most drops (${pct((nPve.poor || 0) + (nPve.common || 0), nN)})`);
ok(rareUp(sim.pve, 'normal') < 0.1, `PvE normal mobs: rare+ under 10% (${(rareUp(sim.pve, 'normal') * 100).toFixed(2)}%)`);
ok((nPve.legendary || 0) / nN < 0.005 && (nPve.legendary || 0) > 0, `PvE normal mobs: legendary exists but under 0.5% (${pct(nPve.legendary || 0, nN)})`);
for (const rank of ['normal', 'champion', 'boss']) {
  ok(rareUp(sim.pvp, rank) > rareUp(sim.pve, rank), `${rank}: PvP rare+ share ${(rareUp(sim.pvp, rank) * 100).toFixed(1)}% > PvE ${(rareUp(sim.pve, rank) * 100).toFixed(1)}%`);
}
ok(rareUp(sim.pve, 'champion') > rareUp(sim.pve, 'normal') && rareUp(sim.pve, 'boss') > rareUp(sim.pve, 'champion'), 'rarity climbs normal < champion < boss');

// Stat lines match rarity for drops.
const badLines = sim.pve.items.filter(g => Object.keys(g.stats).length !== I.RARITY[g.rarity].lines).length;
ok(badLines === 0, 'dropped items carry exactly their rarity\'s number of stat lines');

// Determinism.
const a = JSON.stringify(I.rollLoot({ monsterLevel: 20, monsterRank: 'boss', ruleset: 'pvp', rng: rng(99) }));
const b = JSON.stringify(I.rollLoot({ monsterLevel: 20, monsterRank: 'boss', ruleset: 'pvp', rng: rng(99) }));
ok(a === b, 'same seed gives the same loot');

// Equip rules from SHARED-IDS.
ok(I.slotsForClass('butcher').includes('main_hand') && !I.slotsForClass('butcher').includes('off_hand'), 'butcher: 2h main hand, no off hand');
ok(I.slotsForClass('greeter').includes('instrument') && !I.slotsForClass('bouncer').includes('instrument'), 'only the greeter has an instrument slot');
for (const c of I.CLASS_IDS) {
  const bad = sim.pve.items.filter(g => I.canEquip(c, g) && g.armorType && g.armorType !== I.CLASS_GEAR[c].armor);
  if (bad.length) fail(`${c} can equip foreign armor`);
}
const dagger = I.makeItem(rng(3), { base: 'dagger', level: 5, rarity: 'common' });
ok(I.canEquip('shoplifter', dagger, 'off_hand') && !I.canEquip('stocker', dagger, 'off_hand') && I.canEquip('stocker', dagger, 'main_hand'), 'off-hand daggers only for the shoplifter');

// ---------------------------------------------------------------------------------------------
console.log('\n== Crafting ==');
{
  const r = rng(777);
  let viol = 0, made = 0, sample = '';
  const cr = I.newCrafter('Checker');
  for (const rec of I.RECIPES) {
    if (I.isCooking(rec)) cr.secondary.cooking = I.MAX_GATHER_SKILL; else I.setPrimary(cr, rec.profession);     // cooking is a secondary: no primary to switch
    for (const cls of rec.output.kind === 'gear' ? I.equippersOf(I.BASE[rec.output.base]) : [null]) {
      for (let k = 0; k < 6; k++) {
        cr.primarySkill = I.MAX_CRAFT_SKILL;
        const res = I.craft(rec, cr, r, { forClass: cls });
        if (!res.ok) { fail(`craft ${rec.id} failed: ${res.reason}`); continue; }
        made++;
        if (res.item.type === 'gear') {
          const v = violations(res.item);
          if (v.length) { viol++; if (!sample) sample = `${res.item.name}: ${v}`; }
          if (res.item.rarity !== I.QUALITY[res.quality].rarity) fail(`${rec.id} rarity ${res.item.rarity} vs quality ${res.quality}`);
        }
      }
    }
  }
  ok(viol === 0, `${made} crafted items across ${I.RECIPES.length} recipes, stat relevance never violated ${sample}`);
  const known = new Set(Object.keys(I.MATERIALS));
  ok(I.RECIPES.every(rc => rc.mats.every(m => known.has(m.id))), 'every recipe material exists');
  const byProf = {};
  for (const rc of I.RECIPES) byProf[rc.profession] = (byProf[rc.profession] || 0) + 1;
  console.log('  recipes per profession: ' + Object.entries(byProf).map(([k, v]) => `${k} ${v}`).join(', '));

  // One primary at a time.
  const t = I.newCrafter('Swapper');
  I.setPrimary(t, 'tailor'); t.primarySkill = 300;
  I.setPrimary(t, 'jeweler');
  ok(t.primary === 'jeweler' && t.primarySkill === 0, 'switching primary profession resets skill (one speciality at a time)');
  ok(!I.craft('tailor:cloth_chest:1', t, r).ok, 'cannot craft another profession\'s recipe');
  ok(!I.craft('jeweler:ring:25', t, r).ok, 'cannot craft above your skill');
}

console.log('\n  Quality distribution (50k crafts per row, % per quality):');
console.log('  recipe  skill  ' + [94, 95, 96, 97, 98, 99, 100, 101].map(q => String(q).padStart(7)).join('') + '    mean');
const rows = [
  ['plate_chest:1', 0], ['plate_chest:1', 100], ['plate_chest:1', 250], ['plate_chest:1', 499], ['plate_chest:1', 500],
  ['plate_chest:13', 180], ['plate_chest:13', 300], ['plate_chest:13', 500],
  ['plate_chest:25', 360], ['plate_chest:25', 400], ['plate_chest:25', 450], ['plate_chest:25', 499], ['plate_chest:25', 500],
];
{
  const r = rng(2026);
  const means = {};
  for (const [rid, skill] of rows) {
    const rec = I.RECIPE['armorsmith:' + rid];
    const cr = I.newCrafter('Q'); I.setPrimary(cr, 'armorsmith');
    const counts = {}; let sum = 0; const N = 50000;
    for (let i = 0; i < N; i++) {
      cr.primarySkill = skill;
      const q = I.rollQuality(r, skill, rec.reqSkill);
      counts[q] = (counts[q] || 0) + 1; sum += q;
    }
    // A few full crafts too, so craft() itself is covered at this skill.
    for (let i = 0; i < 300; i++) { cr.primarySkill = skill; const res = I.craft(rec, cr, r); if (res.quality === 101 && skill < I.MAX_CRAFT_SKILL) counts.bad = (counts.bad || 0) + 1; }
    const mean = sum / N;
    (means[rid] = means[rid] || []).push(mean);
    console.log(`  L${String(rec.level).padEnd(3)} ${String(skill).padStart(5)}  ` + [94, 95, 96, 97, 98, 99, 100, 101].map(q => (100 * (counts[q] || 0) / N).toFixed(1).padStart(7)).join('') + `  ${mean.toFixed(2).padStart(6)}`);
    if (skill < I.MAX_CRAFT_SKILL && (counts[101] || counts.bad)) fail(`quality 101 rolled at skill ${skill}`);
    if (skill >= I.MAX_CRAFT_SKILL && !counts[101]) fail('max-skill crafter never rolled 101');
    const odds = I.qualityOdds(skill, rec.reqSkill);
    for (const q of Object.keys(odds)) if (Math.abs((counts[q] || 0) / N - odds[q]) > 0.01) fail(`quality ${q} at skill ${skill}: sample off from qualityOdds`);
  }
  ok(true, 'quality 101 only at max skill (500), and always reachable there');
  ok(Object.values(means).every(m => m.every((x, i) => i === 0 || x >= m[i - 1] - 0.02)), 'mean quality rises with skill for every recipe level');
}

// ---------------------------------------------------------------------------------------------
console.log('\n== Gathering and salvage feed every craft ==');
{
  const r = rng(31337);
  const seen = new Set();
  for (const p of I.GATHERING) for (let t = 1; t <= 5; t++) for (let i = 0; i < 400; i++) {
    const g = I.gather(p, { tier: t, skill: I.gatherSkill(t), rng: r });
    if (!g.ok) fail(`gather ${p} t${t}`); else g.mats.forEach(m => seen.add(m.id));
  }
  ok(!I.gather('mining', { tier: 5, skill: 10, rng: r }).ok, 'gathering above your skill fails');
  for (const it of [...sim.pve.items, ...sim.pvp.items]) {
    const s = I.salvage(it, { skill: I.MAX_GATHER_SKILL, rng: r });
    if (!s.ok) fail('salvage failed on ' + it.name); else s.mats.forEach(m => seen.add(m.id));
  }
  for (const id of Object.keys(I.GOOD_REAGENTS)) I.salvage({ type: 'good', id, qty: 3 }, { skill: I.MAX_GATHER_SKILL, rng: r }).mats.forEach(m => seen.add(m.id));
  for (let i = 0; i < 4000; i++) I.rollLoot({ monsterLevel: 1 + (i % 25), monsterRank: 'champion', ruleset: 'pve', rng: r }).mats.forEach(m => seen.add(m.id));
  // the farm's: every wild plant, and what a cow and a sheep make
  for (const m of Object.values(I.MATERIALS)) if (m.source === 'livestock') seen.add(m.id);
  for (const m of Object.values(I.MATERIALS)) if (m.source === 'understock') seen.add(m.id);      // js/siege/loot.js
    else if (m.source === 'farming') for (let i = 0; i < 60; i++) I.gather('farming', { tier: m.tier, skill: I.MAX_GATHER_SKILL, rng: r, mat: m.id }).mats.forEach(x => seen.add(x.id));
  // the kitchen's: a line in every water, and mushrooms picked and identified
  for (let t = 1; t <= 5; t++) for (let i = 0; i < 600; i++) {
    const c = I.catchFish({ tier: t, water: i % 2 ? 'river' : 'lake', skill: I.gatherSkill(t), rng: r });
    if (!c.ok) fail(`fish t${t}: ${c.reason}`); else seen.add(c.mat.id);
    seen.add(I.rollMushroomKind(t, r));
  }
  ok(!I.catchFish({ tier: 5, skill: 10, rng: r }).ok, 'fishing above your skill fails');
  const need = new Set(I.RECIPES.flatMap(rc => rc.mats.map(m => m.id)));
  const missing = [...need].filter(id => !seen.has(id) && I.MATERIALS[id].source !== 'vendor');
  ok(missing.length === 0, `every recipe material can be gathered, caught, picked, salvaged or looted${missing.length ? ' (missing ' + missing + ')' : ''}`);
}

// ---------------------------------------------------------------------------------------------
console.log('\n== Fishing and Cooking ==');
{
  const r = rng(4242);
  ok(I.FISH.length === 25 && I.FISH.every((id, k) => I.fishOf(1 + Math.floor(k / 5), I.FISH_CLASS_IDS[k % 5]) === id && I.isFish(id) && I.MATERIALS[id].tier === 1 + Math.floor(k / 5)), '25 fish: five catches a tier');
  ok(new Set([...I.FISH, ...Object.keys(I.DISHES)]).size === 65 && new Set([...I.FISH.map(id => I.MATERIALS[id].name), ...Object.values(I.DISHES).map(d => d.name)]).size === 65, 'every fish and dish has its own id and name');
  let odd = '';
  for (let t = 1; t <= 5; t++) for (const water of ['river', 'lake']) {
    const poor = I.fishOdds(t, water, I.gatherSkill(t)), good = I.fishOdds(t, water, I.gatherSkill(t) + 60), far = I.fishOdds(t, water, 300);
    if (!(good.junk < poor.junk && good.prize > poor.prize && good.trophy > poor.trophy) || (water in poor) !== true || (water === 'river' ? 'lake' : 'river') in poor || far.trophy > I.FISH_CLASSES.trophy.w[1]) odd ||= `${water} t${t}`;
    const n = {}, N = 8000, sum = Object.values(poor).reduce((a, b) => a + b, 0);
    for (let i = 0; i < N; i++) { const c = I.catchFish({ tier: t, water, skill: I.gatherSkill(t), rng: r }); n[c.cls] = (n[c.cls] || 0) + 1; }
    if (Object.entries(poor).some(([c, w]) => Math.abs((n[c] || 0) / N - w / sum) > 0.025)) odd ||= `${water} t${t} rolls ${JSON.stringify(n)}`;
  }
  ok(!odd, `skill means less junk and more prizes, each water has its own fish, and catches land at their odds ${odd}`);
  const dishes = I.RECIPES.filter(x => x.output.kind === 'dish'), cook = I.newCrafter('Cook');
  cook.secondary.cooking = I.MAX_GATHER_SKILL;
  ok(dishes.length === 40 && dishes.every(x => x.reqSkill < I.MAX_GATHER_SKILL), '40 dishes, all within Cooking\'s 300');
  ok(dishes.every(x => { const o = I.craft(x, cook, r); return o.ok && !o.quality && !o.item.quality && o.item.id === x.output.id && o.item.potency === I.DISHES[x.output.id].base && I.fairPrice(o.item) === I.DISHES[x.output.id].fair; }), 'a dish has no quality: every one is the same');
  ok(cook.primary === null && cook.secondary.cooking === I.MAX_GATHER_SKILL, 'cooking takes no primary, and stops at 300');
  const steps = dishes.map(x => x.reqSkill).concat(I.RECIPES.filter(x => x.trade && I.isCooking(x)).map(x => x.reqSkill)).sort((a, b) => a - b);
  ok(steps[0] === 0 && steps.every((s, i) => !i || I.gatherSkillUpChance(s - 1, steps[i - 1]) > 0.2), 'a cook can always reach the next recipe (no dead zone)');
  const cost = x => x.mats.reduce((n, m) => n + I.MATERIALS[m.id].fair * m.qty, 0);
  ok(dishes.every(x => I.DISHES[x.output.id].fair > cost(x) && I.vendorPrice(I.makeDish(x.output.id)) < cost(x)), 'a dish is worth more than its ingredients, and a vendor pays less than they cost');
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nall item checks passed');
process.exit(failures ? 1 : 0);
