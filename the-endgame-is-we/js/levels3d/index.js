// The Endgame is We: the 3D side of the eleven levels. One module makes them all: land.js reads the ground out of each
// map's plan, and the table below says what stands beyond the edges, which files a level needs and how it is lit.
import { land } from './land.js';
import generic from '/the-endgame-is-3d/js/levels3d/generic.js';

const WOODS = ['pine_1', 'pine_2', 'oak_1', 'oak_2', 'oak_3'], GREEN = ['env_forest.glb'];
export const TABLE = {
  booked: { assets: GREEN, ring: WOODS, bits: ['fern_1', 'fern_2', 'flowers_1', 'flowers_2', 'mushrooms_1'] },
  orchard: { assets: [...GREEN, 'env_farms.glb', 'critter_pig.glb', 'critter_chicken.glb', 'critter_villager.glb'], ring: ['we_blossom_1', 'we_blossom_2', 'oak_2'], bits: ['flowers_1', 'flowers_2', 'flowers_3'], blossom: true, mood: ['#ffd9e6', 0.25] },
  tunnel: { assets: ['env_village.glb'], ring: ['we_rock_1', 'we_rock_2', 'we_column'], bits: [], cave: true, mood: ['#ff7ab0', 0.3], dim: 0.8 },
  lighthouse: { assets: GREEN, ring: ['we_rock_1', 'we_rock_2', 'pine_1', 'pine_2'], bits: ['grass_tuft_1', 'fern_1'], mood: ['#6d86d8', 0.45], dim: 0.5, sea: true, shade: [0.5, 0.6, 0.86] },
  wedding: { assets: [...GREEN, 'env_city.glb', 'critter_city_folk.glb', 'critter_villager.glb', 'critter_evil_cow.glb', 'critter_cow.glb'], ring: ['oak_1', 'oak_2', 'we_blossom_1', 'bush_1'], bits: ['flowers_1', 'flowers_2', 'flowers_3'], mood: ['#ffe6c0', 0.2] },
  distance: { assets: GREEN, ring: WOODS, bits: ['fern_1', 'fern_3', 'flowers_2'], mood: ['#ffc08a', 0.2] },
  retreat: { assets: [...GREEN, 'env_village.glb'], ring: ['pine_1', 'pine_2', 'pine_3'], bits: [], mood: ['#cfe2ff', 0.35] },
  breakup: { assets: ['env_village.glb'], ring: ['we_column', 'we_rock_2'], bits: [], mood: ['#7f7ac0', 0.35], dim: 0.75, cave: true },
  merger: { assets: ['env_village.glb', 'env_city.glb'], ring: ['city_tent_1', 'city_tent_2', 'city_tent_3', 'city_tent_4', 'we_banner'], bits: [], mood: ['#ffb070', 0.25] },
  altar: { assets: ['hero_king.glb'], ring: ['we_column', 'we_column', 'we_banner'], bits: [], mood: ['#ff9a70', 0.4], dim: 0.85, cave: true },
  moo: { assets: ['critter_evil_cow.glb', 'critter_fen_mino.glb', 'env_fen.glb'], ring: ['we_stone', 'we_stone', 'we_rock_1', 'bush_1'], bits: [], mood: ['#7d8cff', 0.4], dim: 0.6, sea: true, shade: [0.66, 0.68, 0.95], moon: true },
};
export const LEVELS3D = {};
for (const id in TABLE) LEVELS3D[id] = land(id, TABLE[id]);
export const LEVEL_IDS = Object.keys(TABLE);
export const GENERIC = generic;
export const levelsReady = Promise.resolve(LEVELS3D);
export function registerLevel3D(mod) { if (mod?.id) LEVELS3D[mod.id] = mod; return mod; }
export const level3dFor = m => LEVELS3D[typeof m === 'string' ? m : m?.level?.id] || generic;
