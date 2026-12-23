// Builds fish off the main thread (fishBuild.js). One message in ({kind: 'low'|'hi'|'warm', id}), one out.

// imported this way so the handler below is in place at once: fishBuild awaits its species files, and a message that
// arrived while a module worker was still doing that would be lost
const load = Promise.all([import('./fishBuild.js'), import('./fishBake.js')]);
self.onmessage = async ({ data: { kind, id } }) => {
  try {
    const [{ buildLow, buildHero }, { readyBake }] = await load;
    await readyBake();
    if (kind === 'warm') { self.postMessage({ result: null }); return; }
    const result = (kind === 'hi' ? buildHero : buildLow)(id), tex = result.tex;
    // the page cannot turn a bitmap over while uploading it, so it is turned here
    await Promise.all(Object.keys(tex).map(async k => { tex[k] = await createImageBitmap(tex[k], { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }));
    const move = new Set(Object.values(tex));
    for (const g of kind === 'hi' ? Object.values(result.geos) : [result.geo]) { for (const [, a] of g.attributes) move.add(a.buffer); move.add(g.index.buffer); }
    self.postMessage({ result }, [...move]);
  } catch (e) { self.postMessage({ error: String(e?.stack || e) }); }
};
