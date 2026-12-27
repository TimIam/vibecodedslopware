// The simplifying of js/simple.js, off the frame's own thread: a character takes 30 to 90 ms.
import { pack } from './simplify.js';
self.onmessage = ({ data: { id, parts, opts } }) => {
  try { const r = pack(parts, opts); self.postMessage({ id, r }, ['pos', 'nor', 'col', 'uv', 'si', 'sw', 'mat'].map(k => r[k].buffer)); }
  catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
