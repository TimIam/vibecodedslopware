// Role name -> surface id: the realistic look's own table (the-endgame-is-3d/js/look3d.js), copied so the tool needs no browser.
export const SURF = {
  generic: 0, stone: 1, wood: 2, leaf: 3, cloth: 4, metal: 5, gold: 6, skin: 7, fur: 8, bone: 9, thatch: 10,
  plaster: 11, roof: 12, leather: 13, gloss: 14, ground: 15, glow: 16,
};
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
