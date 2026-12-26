// What a siege does to the quest log, and the story pages that come up once for each character (docs/SIEGE.md). No DOM.
//   attachSiegePages(G, { reportProgress })     js/game.js, right after attachSiege
// Quests: a keep taken, mended or defended counts for whoever is standing in it (js/quests.js onSiege); so does standing at the flag
// of a keep your side holds already, or on a busy server nobody after the first could ever finish one.
import * as Q from '../quests.js';
import { SIEGE_LORE } from './story.js';
import { DEPTHS, PORTAL, isSiege } from './data.js';

const EVENT = { taken: 'taken', repaired: 'repaired' };
export function attachSiegePages(G, { reportProgress }) {
  const S = G.siege; let wait = 0, open = null;
  const seen = () => (G.char.flags.siegePages ||= {});
  function page(id) {
    const p = SIEGE_LORE[id]; if (!p || !G.char || seen()[id] || G.popup || G.noPages?.()) return;      // one at a time: the next one waits its turn
    seen()[id] = 1; G.popup = { ...p };
  }
  const count = ev => { for (const id of Q.onSiege(G.char.quests, ev)) reportProgress(id); };
  const ours = id => S.held().includes(id), here = id => S.plan?.id === id;
  S.onChange(events => {
    if (!G.char) return;
    for (const e of events || []) {
      if (EVENT[e.type] && here(e.keep) && ours(e.keep)) count({ type: EVENT[e.type], keep: e.keep });
      if (e.type === 'raidOver' && e.won && here(e.keep)) count({ type: 'raidWon', keep: e.keep });
      if (e.type === 'taken' && here(e.keep) && ours(e.keep)) page('first_capture');
      if (e.type === 'lost' && e.from && here(e.keep)) page('first_loss');
    }
  });
  const step = G.step;
  G.step = dt => {
    step(dt);
    if (!G.char || !G.hero || (wait += dt) < 0.5) return; wait = 0;
    if (G.mode !== 'field' || G.char.ghost) return;
    const z = G.zoneId;
    if (isSiege(z)) {
      page('portal'); page(z);
      if (z === DEPTHS.id) { const w = G.zone.siege.wingAt?.(G.hero.x, G.hero.z); if (w) page('wing_' + (w.id || w)); }
      const p = S.plan;
      if (p && ours(p.id) && Math.hypot(p.flag.x - G.hero.x, p.flag.z - G.hero.z) < 5) count({ type: 'held', keep: p.id });
    }
    if (isSiege(z) || z === PORTAL.zone) { const now = S.open(); if (now && open === false) page('depths_open'); open = now; }
  };
  G.siegePage = page;
}
