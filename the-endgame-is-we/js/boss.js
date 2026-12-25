// The Endgame is We: boss3d.js as the renderer sees it here. Two bosses stand behind the one: this page's own player,
// drawn by the 3D game's boss code in this page's style, and the partner, drawn by partner.js's copy in theirs.
// g.who is this page's player while a frame is drawn (we.js sees to it).
import * as orig from '/the-endgame-is-3d/js/boss3d.js?orig';
import { cur, tick } from './partner.js';
export const { bossHook, BOSS_HIT, bossPortrait } = orig;

const views = new WeakMap();
// g as the other player has it
export function theirs(g) {
  let v = views.get(g);
  if (!v) { v = Object.create(g); views.set(g, v); }
  v.who = 1 - g.who;
  return v;
}
export const side = { other: false };   // fx.js sets this while it draws the partner's effects

// a shader built for one style must never be taken for another's
function keyed(root, id) {
  root.traverse(o => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.userData.weKey === id) continue;
      const was = m.customProgramCacheKey;
      m.customProgramCacheKey = function () { return was.call(this) + '|' + id; };
      m.userData.weKey = id; m.needsUpdate = true;
    }
  });
}

export function createBoss3D(ctx) {
  const A = orig.createBoss3D(ctx);
  let B = null, n = -1, who = 0;
  const pick = g => (g ? g.who !== who : side.other) && B ? B : A;
  return {
    sync(g, dt, t) {
      who = g.who;
      A.sync(g, dt, t);
      if (n !== cur.n) { n = cur.n; B?.reset(); B = (cur.pack?.boss || orig).createBoss3D(ctx); }
      B.sync(theirs(g), dt, t);
      tick();
      const r = B.view()?.root;
      if (r && cur.pack && cur.pack.boss !== orig) keyed(r, cur.pack.id);
    },
    view: () => pick().view(), object: () => pick().object(), stacks: () => pick().stacks?.() ?? null,
    mouth: g => pick(g).mouth(g),
    onBack: (...a) => A.onBack(...a), backTop: () => A.backTop(),
    reset() { A.reset(); B?.reset(); },
    other: () => B,
  };
}
