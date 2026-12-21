// The Endgame is We: the other player's graphics. Their boss (and only their boss) is built by a second copy of the
// 3D game's boss, material and outline code that believes the page is in their style, with their style's model file.
import { SHARED, loadFiles, models } from '/the-endgame-is-3d/js/assets3d.js';
import { graphics, graphicsNames } from '/the-endgame-is-3d/js/style3d.js';

export const mine = graphics();
export const STYLES = Object.keys(graphicsNames);
export const styleName = id => ({ ...graphicsNames, pixel: 'Classic pixels' })[id] || 'Storybook';
const packs = new Map();
export const cur = { style: null, pack: null, n: 0 };   // what boss.js draws the partner with; n counts changes

// (their style's code and model; the promise of it never fails: at worst they are drawn in this page's style)
export function loadStyle(id) {
  if (!STYLES.includes(id)) id = 'storybook';
  if (!packs.has(id)) packs.set(id, (async () => {
    try {
      if (id === mine) { await loadFiles(['boss.glb']); return { id, boss: await import('/the-endgame-is-3d/js/boss3d.js?orig'), shared: SHARED, models }; }
      const [boss, assets] = await Promise.all([import(`/the-endgame-is-3d/js/boss3d.js?p=${id}`), import(`/the-endgame-is-3d/js/assets3d.js?p=${id}`)]);
      await assets.loadFiles(['boss.glb']);
      if (!assets.models.boss) throw new Error('no model');
      return { id, boss, shared: assets.SHARED, models: assets.models };
    } catch (e) { console.warn('[we] style', id, e); return null; }
  })());
  return packs.get(id);
}
export async function setPartner(id) {
  cur.style = id;
  const p = await loadStyle(id);
  if (cur.style === id) { cur.pack = p; cur.n++; }
}
// weather and time run in step for every copy
export function tick() {
  const s = cur.pack?.shared;
  if (!s || s === SHARED) return;
  s.uTime.value = SHARED.uTime.value; s.uCloud.value = SHARED.uCloud.value; s.uWind.value.copy(SHARED.uWind.value);
}
