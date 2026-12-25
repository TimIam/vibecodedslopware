// Amanita 2: the same mushroom with her face on the cap. The drawing lives in ../amanita/avatar.js.
import { create as amanita } from '../amanita/avatar.js';
export const create = (canvas) => amanita(canvas, { capFace: true });
