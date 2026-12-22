// Direction: grain, seams, fur and folds that have one run up and down V on srf_ (Blender Z on srfw_): bark, bark_birch,
// copper (standing seams), fur, feather, scales, cloth, thatch, shingles. timber and planks run along U.
//
// The surfaces a model can name (docs/ART-2.md): what js/surfaces.js needs to dress a material, and what
// tools/art/surfaces.paint.js paints. No imports, so the painter, the game and any tool can read it.
//   size   metres one tile covers [along U, along V]. V = 0 is always a course line, so a wall whose V starts at 0
//          starts on a whole course; `course` is the height of one course (row, board), where there is one.
//   nrm    how hard the bumps lean the light       metal  metalness
//   under  [colour, roughness, metalness]: what shows where the tile wears through (verdigris, bare steel, moss)
//   drift  how far the slow change of tone across a whole wall or roof goes (0..1)
export const SURFACES = {
  stone_block:   { size: [2.4, 2.4], course: 0.4, nrm: 1, drift: 0.8, under: ['#5d6b3a', 0.95, 0] },
  stone_rubble:  { size: [2.4, 2.4], nrm: 1, drift: 0.8, under: ['#5d6b3a', 0.95, 0] },
  stone_smooth:  { size: [2.4, 2.4], nrm: 1, drift: 0.8 },
  cobble:        { size: [2.4, 2.4], nrm: 1, drift: 0.8 },
  brick:         { size: [2.0, 1.8], course: 0.15, nrm: 1, drift: 0.8 },
  plaster:       { size: [3.0, 3.0], nrm: 1, drift: 1 },
  timber:        { size: [2.4, 1.2], nrm: 1, drift: 0.6 },
  planks:        { size: [2.4, 1.6], course: 0.2, nrm: 1, drift: 0.7 },
  bark:          { size: [1.2, 1.8], nrm: 1, drift: 0.7, under: ['#66783c', 0.95, 0] },
  bark_birch:    { size: [1.2, 1.8], nrm: 1, drift: 0.6 },
  leaf:          { size: [1.4, 1.4], nrm: 1, drift: 0.9 },
  moss:          { size: [1.4, 1.4], nrm: 1, drift: 0.9 },
  thatch:        { size: [1.8, 1.8], course: 0.6, nrm: 1, drift: 1 },
  shingle_wood:  { size: [2.4, 2.4], course: 0.3, nrm: 1, drift: 1 },
  shingle_slate: { size: [2.4, 2.4], course: 0.3, nrm: 1, drift: 0.9 },
  tile_clay:     { size: [2.0, 2.0], course: 0.4, nrm: 1, drift: 0.9 },
  copper:        { size: [1.8, 1.8], nrm: 1, metal: 0.55, drift: 0.6, under: ['#5fae93', 0.85, 0] },
  iron:          { size: [1.2, 1.2], nrm: 1, metal: 0.5, drift: 0.5, under: ['#7a4a2c', 0.95, 0] },
  brass:         { size: [1.2, 1.2], nrm: 1, metal: 0.6, drift: 0.4 },
  gold:          { size: [0.9, 0.9], nrm: 1, metal: 0.65, drift: 0.3 },
  rust:          { size: [1.4, 1.4], nrm: 1, metal: 0.15, drift: 0.7 },
  cloth:         { size: [0.8, 0.8], nrm: 1, drift: 0.5 },
  canvas:        { size: [1.2, 1.2], nrm: 1, drift: 0.6 },
  leather:       { size: [0.8, 0.8], nrm: 1, drift: 0.5 },
  hide:          { size: [1.4, 1.4], nrm: 1, drift: 0.6 },
  fur:           { size: [0.9, 0.9], nrm: 1, drift: 0.6 },
  scales:        { size: [0.8, 0.8], nrm: 1, drift: 0.5 },
  feather:       { size: [1.0, 1.0], nrm: 1, drift: 0.5 },
  bone:          { size: [1.0, 1.0], nrm: 1, drift: 0.5 },
  chitin:        { size: [1.0, 1.0], nrm: 1, drift: 0.4 },
  skin:          { size: [0.8, 0.8], nrm: 1, drift: 0.4 },
  meat:          { size: [0.9, 1.1], nrm: 1.1, drift: 0.4, under: ['#efc695', 0.4, 0] },      // muscle, its fibres along V, veined with fat
  mushroom_cap:  { size: [1.4, 1.4], nrm: 1, drift: 0.6 },
  mushroom_gill: { size: [0.8, 1.2], nrm: 1, drift: 0.4 },
  crystal:       { size: [1.4, 1.4], nrm: 1, drift: 0.4 },
  ice:           { size: [2.0, 2.0], nrm: 1, drift: 0.5 },
  snow:          { size: [2.4, 2.4], nrm: 1, drift: 0.5 },
  paper:         { size: [0.8, 0.8], nrm: 1, drift: 0.4 },
  glass:         { size: [1.2, 1.2], nrm: 1, drift: 0.3 },
  wax:           { size: [0.8, 0.8], nrm: 1, drift: 0.4 },
  paint_worn:    { size: [1.4, 1.4], nrm: 1, metal: 0.1, drift: 0.4, under: ['#8d9196', 0.42, 0.7] },
  rubber:        { size: [0.8, 0.8], nrm: 1, drift: 0.4 },
};
// The ground (js/scenery-detail.js): tiles the terrain and the paving are laid with, not for models. Sizes in metres.
export const GROUND = {
  gnd_grass: { size: [3.6, 3.6] }, gnd_meadow: { size: [3.6, 3.6] }, gnd_moss: { size: [3.6, 3.6] }, gnd_soil: { size: [3.4, 3.4] }, gnd_earth: { size: [4.4, 4.4] }, gnd_gravel: { size: [3.2, 3.2] },
  gnd_sand: { size: [4.2, 4.2] }, gnd_snow: { size: [5.0, 5.0] }, gnd_asphalt: { size: [4.4, 4.4] }, gnd_rock: { size: [5.2, 5.2] }, gnd_litter: { size: [5.4, 5.4] },
  pave_cobble: { size: [4.0, 4.0] }, pave_flag: { size: [4.96, 4.96] }, pave_plank: { size: [4.0, 3.2] }, pave_band: { size: [2.4, 0.5] },
};
