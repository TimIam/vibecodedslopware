// Lumberjacking's clock, for whoever draws it, plays it or counts it (no imports, so anything may read it).
//   HITS   when the axe is in the wood, in seconds from the start (js/wild.js says it with G.hero.chopping.hits; this is the stand-in)
//   FELL   the fall of the tree: how long it takes, and at what part of it (0..1) the crown hits the ground
export const HITS = [0.45, 1.1, 1.75, 2.4];
export const FELL = { secs: 1.6, hit: 0.62 };
