// Shared tiling textures are deterministic. Paint the full resolution tile and its
// normal map off the game thread while the scene can already use a small preview.
let worker, serial = 0, unavailable = false;
const pending = new Map();
function stop() {
  worker?.terminate();
  worker = null; unavailable = true;
  for (const done of pending.values()) done(null);
  pending.clear();
}
export function bakeTile(type, kind, size, done) {
  if (unavailable || !globalThis.Worker || !globalThis.OffscreenCanvas || typeof document === 'undefined') return false;
  try {
    if (!worker) {
      worker = new Worker(new URL('./scenery-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const done = pending.get(data.key);
        pending.delete(data.key);
        done?.(data.images);
      };
      worker.onerror = stop;
    }
    const key = ++serial;
    worker.postMessage({ type, kind, size, key });
    pending.set(key, done);
    return true;
  } catch { stop(); return false; }
}
// Material uniforms keep the same Texture objects. Reallocate their GPU storage
// when changing dimensions. The worker applied the orientation for ImageBitmap.
export function replaceTile(tile, [map, normal]) {
  for (const [texture, image] of [[tile.map, map], [tile.normal, normal]]) {
    texture.dispose();
    texture.image = image;
    texture.needsUpdate = true;
  }
}
