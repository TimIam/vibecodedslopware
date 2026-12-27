// Level of detail, the rules alone (no three.js and no DOM: tools/lod.test.mjs runs them in Node). Level 0 is the model as
// it was made, 1 and 2 are simpler shapes of it (js/lod-shapes.js). What counts is how big a thing is on the screen: pixels
// to a metre, so the zoom, the lens and the size of the picture all have their say, and a simpler shape is good enough
// once what it leaves out is about a pixel.
//
//   sharpness(view)           { lens, pixels, ratio, fov | tall } -> pixels to a metre (from above), or at one metre's distance (lens)
//   limits(errors, tol)       from the finest to the coarsest: below how many pixels a metre each level will do
//   pick(level, px, limits)   the level now, given the one it had: it changes back later than it changed (no flicker)
//   errorsOf(radius)          how far [m] the shapes of a thing this big may be off
export const KEEP = 1.18;                 // a finer level comes back this much nearer than it went
export const FADE = 0.32;                 // seconds one level takes to give way to the next, dot by dot

// ratio: canvas pixels to a CSS pixel. A fine screen's pixels are finer than the eye asks for, so they count by their root.
export function sharpness({ lens, pixels, ratio = 1, fov = 60, tall = 22 }) {
  const h = pixels * Math.sqrt(Math.max(0.25, ratio));
  return lens ? h / (2 * Math.tan(fov * Math.PI / 360)) : h / tall;
}
export const errorsOf = radius => { const e = Math.min(0.034, Math.max(0.008, radius * 0.009)); return [e, e * 2.8]; };
export const limits = (errors, tol) => errors.map(e => tol / e);
export function pick(level, px, lims) {
  while (level < lims.length && px < lims[level]) level++;
  while (level > 0 && px > lims[level - 1] * KEEP) level--;
  return level;
}
