// Paints the gear textures off the main thread. Posts one message per recipe, then {done: true}.
import { textureRaw, RECIPES } from './gearTextures.js';

for (const [name, arg] of RECIPES) {
  const raw = textureRaw(name, arg);
  self.postMessage({ key: name + (arg ?? ''), raw }, [raw.C.buffer, raw.R.buffer, raw.N.buffer]);
}
self.postMessage({ done: true });
