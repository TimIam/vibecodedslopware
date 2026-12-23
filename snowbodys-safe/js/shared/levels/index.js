// The five arenas, and the draw that picks the next one.
import mapleCourt from './maple-court.js';
import frostmarket from './frostmarket.js';
import blackIce from './black-ice.js';
import lastChair from './last-chair.js';
import stuckFast from './stuck-fast.js';

export const LEVELS = {
  'maple-court': mapleCourt,
  'frostmarket': frostmarket,
  'black-ice': blackIce,
  'last-chair': lastChair,
  'stuck-fast': stuckFast,
};

const IDS = Object.keys(LEVELS);

// rngValue in [0,1). notThisId (optional) is the level just played, so nobody gets the same one twice running.
export function pickLevel(rngValue, notThisId) {
  const ids = IDS.filter(id => id !== notThisId);
  const n = Math.floor(rngValue * ids.length);
  return ids[n >= 0 && n < ids.length ? n : 0];
}
