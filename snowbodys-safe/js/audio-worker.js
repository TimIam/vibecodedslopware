// Renders clips off the main thread so that a match never hitches on a sound.
import { renderClip } from './audio-book.js';
self.onmessage = e => {
  const { id, name, v } = e.data;
  try { const c = renderClip(name, v); self.postMessage({ id, name, v, ...c }, c.chans.map(x => x.buffer)); }
  catch (err) { self.postMessage({ id, name, v, error: String(err) }); }
};
