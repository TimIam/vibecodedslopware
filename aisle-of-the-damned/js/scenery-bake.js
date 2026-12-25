// Off the game thread: the shared tiling textures (painted full size while the scene uses a small preview) and the
// streamed ground tiles (scenery-tiles.js: a tile's mesh arrays, paint, splat and masks). One module worker,
// scenery-worker.js; when it cannot start or fails, every caller falls back to doing the work here.
let worker, serial = 0, unavailable = false;
const pending = new Map();
function stop() {
  worker?.terminate();
  worker = null; unavailable = true;
  for (const done of pending.values()) done(null);
  pending.clear();
}
function start() {
  if (unavailable || !globalThis.Worker || !globalThis.OffscreenCanvas || typeof document === 'undefined') return null;
  if (!worker) {
    worker = new Worker(new URL('./scenery-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const done = pending.get(data.key);
      pending.delete(data.key);
      done?.(data);
    };
    worker.onerror = stop;
  }
  return worker;
}
export const bakeAvailable = () => { try { return !!start(); } catch { stop(); return false; } };
// msg: { type, ... }; done(reply | null). False when there is no worker (do the work here instead).
export function bakeJob(msg, done, transfer = []) {
  try {
    if (!start()) return false;
    const key = ++serial;
    pending.set(key, done);
    worker.postMessage({ ...msg, key }, transfer);
    return true;
  } catch { stop(); return false; }
}
// a message that wants no reply (a zone's layout, which later tile jobs name)
export function bakePost(msg) { try { if (!start()) return false; worker.postMessage(msg); return true; } catch { stop(); return false; } }
export function bakeTile(type, kind, size, done) { return bakeJob({ type, kind, size }, data => done(data?.images || null)); }
// Material uniforms keep the same Texture objects. Reallocate their GPU storage
// when changing dimensions. The worker applied the orientation for ImageBitmap.
export function replaceTile(tile, [map, normal]) {
  for (const [texture, image] of [[tile.map, map], [tile.normal, normal]]) {
    texture.dispose();
    texture.image = image;
    texture.needsUpdate = true;
  }
}
