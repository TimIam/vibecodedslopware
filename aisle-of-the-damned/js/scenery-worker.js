// The scenery worker (scenery-bake.js starts it): paints the shared tiling textures, and builds ground tiles for the
// streamer (scenery-tiles.js) from a zone layout it was sent once ('zone'), so a tile job is just its coordinates.
import { makeDetailImages } from './scenery-detail.js';
import { makePavingImages, makeHeight, makeRelief, tileGeometry, tileImages } from './scenery-ground.js';

const zones = new Map();
const bitmap = c => createImageBitmap(c, { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
self.onmessage = async ({ data }) => {
  const { type, key } = data;
  if (type === 'zone') {
    zones.delete(data.zone);
    zones.set(data.zone, { spec: data.spec, heightAt: makeHeight(data.spec), rel: makeRelief(data.spec) });
    while (zones.size > 6) zones.delete(zones.keys().next().value);
    return;
  }
  try {
    if (type === 'tile') {
      const z = zones.get(data.zone);
      if (!z) throw Error('unknown zone');
      const t0 = performance.now(), transfer = [];
      const geo = data.geo >= 0 ? tileGeometry(z.spec, z.heightAt, z.rel, data.tx, data.tz, data.geo) : null;
      if (geo) { transfer.push(geo.pos.buffer, geo.nor.buffer, geo.uv.buffer); if (geo.water) transfer.push(geo.water.pos.buffer, geo.water.depth.buffer, geo.water.idx.buffer); }
      const img = data.paint >= 0 ? tileImages(z.spec, data.tx, data.tz, data.paint, data.masks) : null;
      const images = img ? await Promise.all([bitmap(img.paint), bitmap(img.splat)]) : null;
      if (images) transfer.push(...images);
      if (img?.color) transfer.push(img.color.buffer, img.bare.buffer);
      self.postMessage({ key, geo, images, color: img?.color || null, bare: img?.bare || null, ms: performance.now() - t0 }, transfer);
      return;
    }
    const pair = type === 'paving' ? makePavingImages(data.kind) : makeDetailImages(data.kind, data.size);
    const images = await Promise.all(pair.map(bitmap));
    self.postMessage({ key, images }, images);
  } catch {
    self.postMessage({ key, images: null, geo: null });
  }
};
