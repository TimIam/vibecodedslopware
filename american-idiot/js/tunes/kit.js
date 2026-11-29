// Shared drum grids for the soundtrack (16 steps a bar). Notation is in music.js.
export const PUNK = { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };          // straight rock
export const SKANK = { k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' };         // fast punk two-step
export const DRIVE = { k: 'x...x.x.x...x.x.', s: '....x.......x...', o: 'x.x.x.x.x.x.x.x.' };         // chorus: open hats
export const HALF = { k: 'x.......x.x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' };          // half-time
export const SOFT = { k: 'x.........x.....', s: '....g.......g...', h: '..x...x...x...x.' };          // ballads
export const TOMS = { k: 'x.....x.x.......', s: '....x.......x...', p: '..x..x....x.x.x.' };          // tribal toms
export const crash = (d, at = 'x...............') => ({ ...d, y: at });
