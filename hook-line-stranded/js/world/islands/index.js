// Location builders, imported on demand so one broken island does not take the others down.
import { ISLAND_BY_ID } from '../../data/islands.js';
import { stubLocation } from './_stub.js';
const lazy = (id, path) => async (ctx) => {
  try { return await (await import(path)).build(ctx); }
  catch (e) { console.error(`[location ${id}]`, e); ctx.errors.push(`location ${id}: ${e?.stack || e}`); return stubLocation(ctx, ISLAND_BY_ID[id] || ISLAND_BY_ID.castaway); }
};
export const BUILDERS = {
  castaway: lazy('castaway', './castaway.js'),
  mangrove: lazy('mangrove', './mangrove.js'),
  frostfang: lazy('frostfang', './frostfang.js'),
  lantern: lazy('lantern', './lantern.js'),
  ember: lazy('ember', './ember.js'),
  open: lazy('open', '../../sea/openworld.js'),
};
