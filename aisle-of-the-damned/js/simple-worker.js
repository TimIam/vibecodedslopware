// The simplifying of js/simple.js and js/lod.js, off the frame's own thread: a character takes 30 to 90 ms.
import { pack } from './simplify.js';
import { shapes, buffers, thin } from './lod-shapes.js';
self.onmessage = ({ data: { id, parts, opts, scenery, shadow } }) => {
  try { if (scenery) { const r = shapes(scenery); return self.postMessage({ id, r }, buffers(r)); }      // js/lod.js
    if (shadow) { const r = thin(shadow); return self.postMessage({ id, r }, [r.buffer]); }
    const r = pack(parts, opts); self.postMessage({ id, r }, ['pos', 'nor', 'col', 'uv', 'si', 'sw', 'mat'].map(k => r[k].buffer)); }
  catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
