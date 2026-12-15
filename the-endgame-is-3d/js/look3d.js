// The Endgame is 3D: which look the renderer draws in.
//
//   toon  the storybook look the game shipped with: 4-step toon shading, ink outlines, flat painted colour.
//   real  stylized realism: physically based materials with procedural surface detail by role, image-based light
//         from the sky, soft shadows, ambient occlusion, bloom, filmic tone mapping, no outlines. Models come from
//         assets-real/ where one exists and from assets/ where not, so the whole game runs in this look from the day
//         the first model is redone (docs/SPEC-REAL.md).
//
// Chosen once per page load. The player picks it in the Graphics chooser (the-endgame-is-me/js/graphics.js), where it
// is the option `real`, "Realism", beside the 2D game and the seven toon styles of js/style3d.js: the chooser loads
// the page again with `?graphics=real`, and the choice is kept under the same key as a style, `bosshours.style3d`.
// So: `?look=real` or `?look=toon` (the tools: nothing is kept), else `?graphics=<id>` (real: this look, and kept;
// any other id: toon, and style3d.js keeps it), else `window.__EG_LOOK`, else the kept choice, else toon.
// The real look is drawn on the Storybook style: while it is on, style3d.js holds the style at `storybook`.
//
// No imports: style3d.js, assets3d.js, render3d.js and the rest read LOOK / REAL from here.

export const STYLE_KEY = 'bosshours.style3d';
function pick() {
  if (globalThis.slopDesktop?.hasRemastered === false) return 'toon';
  try {
    const q = new URLSearchParams(location.search);
    const look = q.get('look');
    if (look === 'real' || look === 'toon') return look;
    const gfx = q.get('graphics');
    if (gfx === 'real') { try { localStorage.setItem(STYLE_KEY, 'real'); } catch {} return 'real'; }
    if (gfx) return 'toon';
    if (typeof window !== 'undefined' && (window.__EG_LOOK === 'real' || window.__EG_LOOK === 'toon')) return window.__EG_LOOK;
    if (localStorage.getItem(STYLE_KEY) === 'real') return 'real';
  } catch {}
  return 'toon';
}
export const LOOK = pick();
export const REAL = LOOK === 'real';

// ------------------------------------------------------------------------------------------------ surfaces
//
// Every material has a role name (`stone`, `cloth_main`, `fur_dark` …: the name its Blender script gave it). In the
// real look a role maps to a surface: how rough, how metallic, and which procedural grain its shader carries. The ids
// are the numbers the shader switches on (GLSL_SURFACE in assets3d.js): keep the two in step.
export const SURF = {
  generic: 0, stone: 1, wood: 2, leaf: 3, cloth: 4, metal: 5, gold: 6, skin: 7, fur: 8, bone: 9, thatch: 10,
  plaster: 11, roof: 12, leather: 13, gloss: 14, ground: 15, glow: 16,
};
// first match wins, so the special cases stand before the families they would fall into
const RULES = [
  [/^(glow|flame|ember|spark|torch|lamp|window_lit|void_glow|frost_core|staff_tip|glint|eye_hi|shadow_core)/, 'glow'],
  [/^(eye|pupil|sclera|gem|water|lily_pad|frost|ice|void|nose|tongue|lip|mouth|window|socket|shadow)/, 'gloss'],
  // (the boss's look parts keep their toon names: a bone club, a chitin sting, the mushroom's cap, dots and stem)
  [/^(club|sting)$/, 'bone'],
  [/^(cap|cap_dot|stem)$/, 'leaf'],
  [/^(gold|brass|bronze|crown)/, 'gold'],
  [/^(metal|steel|iron|armou?r|blade|tool|bomb|spike|sting)/, 'metal'],
  [/^(stone|rock|cobble|brick|grit|crack|ash|char|shell|roof_slate)/, 'stone'],
  [/^(roof)/, 'roof'],
  [/^(thatch|hay|wheat|straw|load_hay|reed|bulrush|sedge|basket|rope)/, 'thatch'],
  [/^(bark|wood|root|club|splinter|staff|fuse|load_barrels|stem|mushroom_stem)/, 'wood'],
  [/^(leaf|grass|moss|lichen|fern|cabbage|lily|petal|flower|fruit|apple|goods|bush|litter|mushroom)/, 'leaf'],
  [/^(fur|hair|mane|wool|ermine|feather|tail_tip|belly|cotton|frill)/, 'fur'],
  [/^(bone|plate|horn|claw|tooth|teeth|talon|hoof|beak|wing_bone|comb)/, 'bone'],
  [/^(skin|hand|ear|snout|muzzle|blush|tentacle|wing)/, 'skin'],
  [/^(leather|boots|shoe|strap|belt|saddle|sock)/, 'leather'],
  [/^(plaster|painted|paint|interior)/, 'plaster'],
  [/^(cloth|robe|cape|awning|hat|cap|banner|flag|sail|load_sacks)/, 'cloth'],
  [/^(mud|soil|ground|shade|hole)/, 'ground'],
];
const memo = new Map();
export function surfaceOf(role) {
  const r = String(role || '').toLowerCase();
  let s = memo.get(r);
  if (s === undefined) {
    s = SURF.generic;
    for (const [re, name] of RULES) if (re.test(r)) { s = SURF[name]; break; }
    memo.set(r, s);
  }
  return s;
}
// roughness and metalness per surface id (the shader has the same table: these are for materials that are not
// patched, and for tools)
export const SURF_PBR = [
  [0.8, 0], [0.92, 0], [0.86, 0], [0.62, 0], [0.96, 0], [0.38, 0.9], [0.3, 0.95], [0.58, 0], [0.9, 0], [0.42, 0],
  [0.95, 0], [0.9, 0], [0.8, 0], [0.62, 0], [0.1, 0], [0.96, 0], [0.8, 0],
];
