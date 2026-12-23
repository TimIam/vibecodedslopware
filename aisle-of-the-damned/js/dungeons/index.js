// The seven dungeons' layout and dressing tables, by world.js dungeon id. The pictures are in <id>-view.js (js/cave-view.js loads them).
import root_cellar from './root_cellar.js';
import fungal_deeps from './fungal_deeps.js';
import bone_pantry from './bone_pantry.js';
import ember_warehouse from './ember_warehouse.js';
import freezer_aisle from './freezer_aisle.js';
import lost_and_found from './lost_and_found.js';
import grand_closing from './grand_closing.js';

export const DUNGEON_SPECS = {
  dun_root_cellar: root_cellar,
  dun_fungal_deeps: fungal_deeps,
  dun_bone_pantry: bone_pantry,
  dun_ember_warehouse: ember_warehouse,
  dun_freezer_aisle: freezer_aisle,
  dun_lost_and_found: lost_and_found,
  raid_grand_closing: grand_closing,
};
