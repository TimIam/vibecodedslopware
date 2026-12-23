// The surfaces a model can name, and what surfaces.js needs to dress each. No imports: the painter (in a worker), the
// game and any tool can read it. The order is the layer order in the texture arrays.
//   size   metres one tile covers [along U, along V]        nrm    how hard the bumps lean the light
//   metal  metalness                                        drift  slow change of tone across a wall or roof (0..1)
//   sheen  soft fibre glow at the rim                       micro  strength of the fine grain seen under 2 m
//   dust   how much frost settles on its upper faces        under  [colour, roughness, metalness] where the tile wears through
//   tone   the colour used when a model brings no colour of its own (only grey shading, or none)
//   own    grey vertex colours on this one are only shading: put `tone` under them (white wood means nobody chose a colour)
//   soft   [r, g, b] light that leaks round the edge of day: skin red, needles green
//   box    the pattern has a direction: on a prop, srfw_ is unwrapped onto real UVs when dressed (2: also when it had UVs), so it
//          survives being turned and merged. The others are projected in the shader
//   run    with box: u or v follows the longest side of each loose part
//   sleeve the tile turns on the arms of a skinned body, so ribs and baffles go round a sleeve
export const SURFACES = {
  snow:        { size: [1.6, 1.6], nrm: 1, drift: 0.12, tone: '#ffffff' },
  ice:         { soft: [0.25, 0.5, 0.6], size: [2.4, 2.4], nrm: 1, drift: 0.5, own: 1, tone: '#9cc8dc', under: ['#eaf6ff', 0.5, 0] },
  wood:        { size: [1.2, 0.6], nrm: 1, drift: 0.5, micro: 0.5, dust: 0.5, run: 'u', box: 2, own: 1, tone: '#8a6244' },
  planks:      { size: [1.92, 1.28], nrm: 1, drift: 0.6, micro: 0.5, dust: 0.5, run: 'u', box: 2, own: 1, tone: '#85603f' },
  bark:        { size: [0.9, 0.9], nrm: 1, drift: 0.6, micro: 0.6, dust: 0.6, run: 'v', box: 1, own: 1, tone: '#6b5140', under: ['#8d9a7c', 0.95, 0] },
  leaf:        { soft: [0.3, 0.4, 0.1], size: [0.7, 0.7], nrm: 1, drift: 0.8, dust: 0.7, own: 1, tone: '#49683a' },
  needle:      { soft: [0.18, 0.28, 0.12], size: [0.7, 0.7], nrm: 1, drift: 0.8, dust: 0.7, own: 1, tone: '#2f5a45' },
  plaster:     { size: [2.0, 2.0], nrm: 1, drift: 0.7, micro: 0.6, dust: 0.3, tone: '#d9cfbd' },
  brick:       { size: [1.76, 1.2], nrm: 1, drift: 0.6, micro: 0.7, dust: 0.4, own: 1, box: 1, tone: '#9a4c38', under: ['#c9c1b4', 0.95, 0] },
  stone:       { size: [1.8, 1.8], nrm: 1, drift: 0.6, micro: 0.7, dust: 0.5, own: 1, tone: '#8b8c90' },
  asphalt:     { size: [1.4, 1.4], nrm: 1, drift: 0.7, micro: 0.4, own: 1, tone: '#43464d', under: ['#cfdbe6', 0.6, 0] },
  metal:       { size: [1.0, 1.0], nrm: 1, metal: 0.85, drift: 0.4, dust: 0.3, box: 1, tone: '#a9afb6' },
  paint:       { size: [1.4, 1.4], nrm: 1, metal: 0.0, drift: 0.3, dust: 0.3, box: 1, tone: '#b8bcc0', under: ['#6d6a68', 0.55, 0.6] },
  rust:        { size: [1.0, 1.0], nrm: 1, metal: 0.1, drift: 0.6, micro: 0.7, dust: 0.4, own: 1, tone: '#8c4b2a', under: ['#4a4a4e', 0.5, 0.7] },
  chrome:      { size: [1.0, 1.0], nrm: 1, metal: 1, drift: 0.1, tone: '#d6dade' },
  rubber:      { size: [0.5, 0.5], nrm: 1, drift: 0.3, dust: 0.4, own: 1, tone: '#2a2b2e' },
  cloth:       { soft: [0.08, 0.08, 0.08], size: [0.4, 0.4], nrm: 1, drift: 0.4, sheen: 0.5, sleeve: 1, box: 1, tone: '#8b8f9a' },
  knit:        { soft: [0.16, 0.16, 0.16], size: [0.42, 0.42], nrm: 1, drift: 0.3, sheen: 0.8, sleeve: 1, box: 1, tone: '#c9c2b4' },
  puffer:      { soft: [0.08, 0.08, 0.1], size: [0.52, 0.52], nrm: 1, drift: 0.2, sheen: 0.3, sleeve: 1, box: 1, tone: '#7a8596' },
  leather:     { size: [0.4, 0.4], nrm: 1, drift: 0.4, sheen: 0.15, own: 1, tone: '#6f4a31' },
  fur:         { soft: [0.3, 0.3, 0.32], size: [0.5, 0.5], nrm: 1, drift: 0.4, sheen: 0.9, sleeve: 1, box: 1, tone: '#d8d6d0' },
  skin:        { soft: [0.55, 0.16, 0.08], size: [0.3, 0.3], nrm: 1, drift: 0.1, sheen: 0.35, own: 1, tone: '#d9a184' },
  hair:        { soft: [0.2, 0.16, 0.12], size: [0.25, 0.25], nrm: 1, drift: 0.2, sheen: 0.5, own: 1, box: 1, tone: '#5b4130' },
  plastic:     { size: [0.8, 0.8], nrm: 1, drift: 0.2, dust: 0.3, tone: '#c4c7cc' },
  glass_frost: { size: [0.8, 0.8], nrm: 1, drift: 0.2, own: 1, tone: '#a9c3d4', under: ['#f2f8ff', 0.75, 0] },
  rope:        { size: [0.12, 0.06], nrm: 1, drift: 0.3, sheen: 0.4, dust: 0.3, run: 'u', box: 1, own: 1, tone: '#b39a72' },
  canvas:      { soft: [0.22, 0.2, 0.15], size: [0.6, 0.6], nrm: 1, drift: 0.6, sheen: 0.3, dust: 0.3, box: 1, tone: '#cdbf9f' },
  paper:       { soft: [0.3, 0.26, 0.2], size: [0.6, 0.6], nrm: 1, drift: 0.3, tone: '#eee7d8' },
};
export const NAMES = Object.keys(SURFACES);
export const LAYERS = [...NAMES, '_drift', '_micro'];
export const layerOf = name => LAYERS.indexOf(name);
