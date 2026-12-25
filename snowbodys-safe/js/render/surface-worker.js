// Paints tiles off the main thread (see surface-store.js).
import { LAYERS } from './surface-list.js';
import { paintLayer } from './surface-paint.js';
self.onmessage = e => { for (const i of e.data.list) { const { c, n } = paintLayer(LAYERS[i], e.data.size); self.postMessage({ i, c, n }, [c.buffer, n.buffer]); } };
