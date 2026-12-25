// look3d.js for a partner's boss (see style3d.js beside this)
export * from '/the-endgame-is-3d/js/look3d.js';
export const REAL = new URL(import.meta.url).searchParams.get('p') === 'real';
export const LOOK = REAL ? 'real' : 'toon';
