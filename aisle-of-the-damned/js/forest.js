// Aisle of the Damned: every ordinary tree of a field can be felled, not only the stands of lumber js/zone.js plants.
// The trees are the ones the zone's plan already has (js/solids.js groundPlan: the scenery draws them, the walls know their
// trunks); here each real one is a node like any other, made when somebody comes near. No DOM, no three.js.
//
//   forestOf(zone, people) -> { near(x, z, r), nearest(x, z, r, ok), byId(id), down, count }     the same object for the same zone
//       a node: { id 'wild:<n>', kind 'tree', plain: true, tree (the plan's own tree), mat, tier, prof, name, x, z }
//       its wood is that of the nearest lumber tree: what this part of the zone grows
//       down: the nodes felled here (js/wild-view.js draws their stumps and stands them up again)
import { MATERIALS } from './items.js';
import { groundPlan } from './solids.js';

// What each looks like is what it is called (the models' own names are older: tools/art/nature.py). Real trees only: no giant mushrooms, coral, cactus, crystal or ice
export const REAL_TREES = { tree_oak: 'Oak', tree_oak_b: 'Old Oak', tree_birch: 'Birch', tree_willow: 'Willow', tree_pine: 'Spruce', tree_pine_b: 'Blue Spruce', tree_pine_snow: 'Snowy Spruce', tree_apple: 'Apple Tree', tree_thorn: 'Acacia', tree_dead: 'Dead Tree', tree_burnt: 'Burnt Tree' };
const CELL = 16, key = (i, j) => i * 4096 + j;

const FORESTS = new WeakMap();
export function forestOf(zone, people) {
  let F = FORESTS.get(zone); if (F) return F;
  const trees = groundPlan(zone, people).trees, lumber = zone.nodes.filter(n => n.kind === 'tree'), grid = new Map(), made = new Map();
  let count = 0;
  if (lumber.length) trees.forEach((t, i) => { if (!REAL_TREES[t.name]) return; count++; const k = key(Math.floor(t.x / CELL), Math.floor(t.z / CELL)), a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); });
  const node = i => {
    let n = made.get(i); if (n) return n;
    const t = trees[i]; let best = lumber[0], bd = Infinity;
    for (const l of lumber) { const d = (l.x - t.x) ** 2 + (l.z - t.z) ** 2; if (d < bd) { bd = d; best = l; } }
    made.set(i, n = { id: 'wild:' + i, kind: 'tree', plain: true, tree: t, mat: best.mat, tier: MATERIALS[best.mat].tier, prof: 'lumberjacking', name: REAL_TREES[t.name], x: t.x, z: t.z });
    return n;
  };
  const near = (x, z, r) => {
    const out = [];
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
      for (const k of grid.get(key(i, j)) || []) if ((trees[k].x - x) ** 2 + (trees[k].z - z) ** 2 <= r * r) out.push(node(k));
    return out;
  };
  FORESTS.set(zone, F = {
    near, count, down: new Set(),
    nearest(x, z, r, ok = () => true) { let best = null, bd = Infinity; for (const n of near(x, z, r)) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd && ok(n)) { bd = d; best = n; } } return best; },
    byId(id) { const i = /^wild:(\d+)$/.exec(id)?.[1]; return i != null && lumber.length && REAL_TREES[trees[i]?.name] ? node(+i) : null; },
  });
  return F;
}
