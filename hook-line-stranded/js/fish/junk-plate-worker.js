// Presses the licence plate off the main thread.
import { build } from './junk-plate-geo.js';

const g = build(), attributes = Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize]), index = g.index.array;
self.postMessage({ attributes, index }, [...attributes.map(a => a[1].buffer), index.buffer]);
