// Farm goods wherever items appear: words, icons, models, shelves, suppliers, the cooking list (js/ui-goods.js, js/farm-goods.js):
//   node --test aisle-of-the-damned/tools/goods.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const load = f => import('../js/' + f), I = await load('items.js'), D = await load('data.js'), Shop = await load('shop.js'), Craft = await load('crafting.js'), G = await load('ui-goods.js'), UI = await load('ui.js');
const { FARM, PLANTS, growMs, regrowMs } = await load('farming.js'), { hasGood, FARM_GOODS } = await load('farm-goods.js'), { DISH_MODELS } = await load('dish-models.js'), { FARM_PICTURES } = await load('ui-icons-food.js'), { rng } = await load('rng.js');
const { yardDay } = await import('./farm-econ.mjs');

const NEW = Object.keys(I.MATERIALS).filter(id => /^(crop|seed|sapling|farm)_/.test(id) || ['hay_bale', 'livestock_lead', 'trade_wool_blanket'].includes(id));
const says = id => G.goodsLines(I.makeMat(id, 1)).map(l => l.text).join(' ');

test('every new good has a model, a picture and an icon of its own', () => {
  assert.equal(NEW.length, 36);
  for (const id of NEW) { assert.ok(hasGood(id) && FARM_GOODS.includes(id), id + ' model'); assert.ok(FARM_PICTURES.includes(id), id + ' picture'); }
  for (const id of NEW) assert.match(UI.itemIcon(I.makeMat(id, 1)), /farm\.webp/, id);
  const icons = NEW.map(id => UI.itemIcon(I.makeMat(id, 1)));
  assert.equal(new Set(icons).size, NEW.length);
  for (const d of Object.keys(I.DISHES)) { assert.ok(DISH_MODELS[d.slice(5)], d + ' model'); assert.match(UI.itemIcon(I.makeDish(d)), /dishes\.webp/, d + ' icon'); }
  assert.notEqual(UI.profIcon('farming'), UI.profIcon('lumberjacking'));
});
test('a tooltip says what it is for, with the numbers of farming.js', () => {
  for (const id of NEW) assert.ok(says(id).length > 40 && !/undefined|NaN|null/.test(says(id)), id + ': ' + says(id));
  for (const [id, p] of Object.entries(PLANTS)) { const t = says(id); assert.ok(t.includes(G.span(growMs(p))), t); if (p.kind === 'tree') assert.ok(t.includes(G.span(regrowMs(p))) && /tree hole/.test(t), t); else assert.match(t, /bed in your yard/); if (p.req) assert.ok(t.includes('Farming ' + p.req), t); }
  assert.ok(says('hay_bale').includes(FARM.feedHours + ' hours')); assert.match(says('farm_wool'), /tailor/i); assert.match(says('trade_wool_blanket'), /36g/);
  for (const m of Object.values(I.MATERIALS).filter(m => m.source === 'lumberjacking')) assert.match(says(m.id), /Lumberjacking/);
  for (const id of ['iron_ore', 'thread', 'fish_cellar_carp']) if (I.MATERIALS[id]) assert.equal(G.goodsLines(I.makeMat(id, 1)), null, id);
});
test('each goes on the right kind of shelf', () => {
  for (const id of NEW) assert.equal(D.itemKind(I.makeMat(id, 1)), /^(crop|seed|sapling)_/.test(id) ? 'produce' : id === 'farm_milk' ? 'chilled' : 'dry', id);
});
test('suppliers sell hay and leads, every supply in exactly one group', () => {
  const ids = Craft.SUPPLIES.map(m => m.id), html = G.suppliesHtml(Craft.SUPPLIES, UI);
  assert.ok(ids.includes('hay_bale') && ids.includes('livestock_lead'));
  for (const id of ids) assert.equal(html.split('data-buy="' + id + '"').length, 2, id);
  assert.match(html, /Hay feeds a cow/); assert.match(G.suppliesHtml(Craft.SUPPLIES, UI, 'kitchen'), /^<div class="supgroup" data-supplies="kitchen"/);
  const rows = Craft.SUPPLIES.map(m => ({ key: m.id, item: I.makeMat(m.id), price: m.fair })), out = G.vendorGroups(rows);
  assert.deepEqual(out.map(r => r.key).sort(), rows.map(r => r.key).sort()); assert.equal(out.filter(r => r.head).length, 4);
  const other = [{ key: 'x', item: { id: 'x' }, price: 1 }]; assert.equal(G.vendorGroups(other), other);
});
test('the cooking list keeps every recipe, under a heading for its kind', () => {
  const cooking = I.RECIPES.filter(r => r.profession === 'cooking'), html = G.dishHeads(cooking, r => '[' + r.id + ']');
  for (const r of cooking) assert.equal(html.split('[' + r.id + ']').length, 2, r.id);
  for (const h of ['Roasts', 'Crumbles and puddings', 'Trade Orders']) assert.ok(html.includes(h), h);
  const blanket = I.RECIPE['tailor:wool_blanket:4']; assert.match(G.tradeNote(blanket, 9), /your own sheep/); assert.match(G.tradeNote(I.RECIPES.find(r => r.trade && r !== blanket), 9), /any supplier/);
});
test('neighbours stock what grows at their level', () => {
  const r = rng(7), seen = new Set();
  for (let t = 1; t <= 5; t++) for (let k = 0; k < 40; k++) for (const it of Shop.farmStock(t, r)) { seen.add(it.id); assert.ok(I.isFarmGood(it.id) && it.qty > 0); const m = I.MATERIALS[it.id]; assert.ok(!PLANTS[it.id] || m.tier === t); }
  assert.ok(seen.size > 25, String(seen.size));
});
test('a yard pays more at a better tier and in a bigger yard', () => {
  for (let t = 1; t <= 5; t++) { const [a, b, c] = [[8, 8], [27, 19], [48, 34]].map(g => yardDay(g, t).cooked); assert.ok(a < b && b < c); if (t > 1) assert.ok(a > yardDay([8, 8], t - 1).cooked); }
});
