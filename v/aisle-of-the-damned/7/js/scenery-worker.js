import { makeDetailImages } from './scenery-detail.js';
import { makePavingImages, paintGround } from './scenery-ground.js';

self.onmessage = async ({ data: { type, kind, size, key } }) => {
  try {
    const pair = type === 'ground' ? [paintGround(kind, true)] :
      type === 'paving' ? makePavingImages(kind) : makeDetailImages(kind, size);
    const images = await Promise.all(pair.map(c => createImageBitmap(c, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })));
    self.postMessage({ key, images }, images);
  } catch {
    self.postMessage({ key, images: null });
  }
};
