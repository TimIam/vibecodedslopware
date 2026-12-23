// Each dungeon's look (js/dungeons/<name>-view.js), fetched the first time it is needed. Browser only.
// dungeonView(id) -> a promise of the pack; once it is in, .pack holds it and nothing has to wait.
const LOAD = {
  dun_root_cellar: () => import('./root_cellar-view.js'), dun_fungal_deeps: () => import('./fungal_deeps-view.js'), dun_bone_pantry: () => import('./bone_pantry-view.js'),
  dun_ember_warehouse: () => import('./ember_warehouse-view.js'), dun_freezer_aisle: () => import('./freezer_aisle-view.js'), dun_lost_and_found: () => import('./lost_and_found-view.js'),
  raid_grand_closing: () => import('./grand_closing-view.js'),
};
const got = new Map();
export function dungeonView(id) {
  if (!LOAD[id]) id = 'dun_root_cellar';
  let p = got.get(id); if (!p) { got.set(id, p = LOAD[id]().then(m => (p.pack = m.default))); p.catch(() => got.delete(id)); }
  return p;
}
