// The ground's height on the graphics card (docs/TERRAIN.md). Everything that is placed by a shader (sparks, rings, danger
// zones, the grass round the camera) works on the flat map like the rules do; its last step adds landLift(where it stands).
// The heights are a square of the world round the hero, one sample a metre, made again when he nears its edge. Where a zone
// has no land the texture is one zero and nothing is ever written.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';

const N = 192, EDGE = 56;                  // metres a side; how near its edge the hero gets before it moves on
const flat = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType); flat.needsUpdate = true;
export const LAND_U = { uLandT: { value: flat }, uLandO: { value: new THREE.Vector4(0, 0, 0, 0) } };      // corner x, z, 1 / side, on
export const LAND_GLSL = /* glsl */`
uniform sampler2D uLandT; uniform vec4 uLandO;
float landLift(vec2 p) { return uLandO.w > 0.5 ? texture2D(uLandT, (p - uLandO.xy) * uLandO.z).r : 0.0; }
`;
let tex = null, land = null, cx = 1e9, cz = 1e9;
export const liftStats = { made: 0, ms: 0 };
/** land: js/land.js landOf() or null; x, z: the hero. */
export function windowAt(next, x, z) {
  if (next !== land) { land = next; cx = 1e9; }
  if (!land) { LAND_U.uLandO.value.w = 0; LAND_U.uLandT.value = flat; return; }
  const out = N / 2 - EDGE; if (Math.abs(x - cx) < out && Math.abs(z - cz) < out) return;
  const t0 = performance.now(); cx = Math.round(x); cz = Math.round(z);
  if (!tex) { tex = new THREE.DataTexture(new Uint16Array(N * N), N, N, THREE.RedFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; }
  const d = tex.image.data, x0 = cx - N / 2, z0 = cz - N / 2, half = THREE.DataUtils.toHalfFloat;
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) { const h = land.at(x0 + i + 0.5, z0 + j + 0.5); d[q] = h ? half(h) : 0; }
  tex.needsUpdate = true; LAND_U.uLandT.value = tex; LAND_U.uLandO.value.set(x0, z0, 1 / N, 1);
  liftStats.made++; liftStats.ms = performance.now() - t0;
}
