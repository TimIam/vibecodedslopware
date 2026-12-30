// The one material a whole tree is drawn with from far away (js/lod.js): the leaf cards as ever, and trunk and branches,
// whose corners have a UV below nought (js/lod-shapes.js SOLID), in plain paint. And what its shadow is cut out with.
import * as THREE from 'three';
import { MATS, leafy, windPatch, seeThrough, chain, TREE_BEND, UNDER_TREE } from './scenery-scatter.js';

let far = null, dark = null, plain = new Map();
export function farTree() {
  if (!far) {
    far = chain(windPatch(leafy({}), ...TREE_BEND, 0.05), 'far', s => {
      s.fragmentShader = s.fragmentShader.replace('{ vec4 lf = texture2D(map, vMapUv);', 'if (vMapUv.x >= 0.0) { vec4 lf = texture2D(map, vMapUv);').replace('{ float thru =', 'if (vMapUv.x >= 0.0) { float thru =');
    });
    far.map = MATS.leaf.map; seeThrough(far, UNDER_TREE);
  }
  return far;
}
// Shadows, as three makes them for each kind: leaves cut out by the sheet, of what is solid the side away from the light.
export function treeShadow() {
  if (!dark) {
    dark = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: MATS.leaf.alphaTest, map: MATS.leaf.map });
    dark.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (vMapUv.x < 0.0) { if (gl_FrontFacing) discard; } else diffuseColor *= texture2D(map, vMapUv);'); };
    dark.customProgramCacheKey = () => 'tree-shadow'; dark.userData.still = true;      // no wind in it (js/shadow-still.js)
  }
  return dark;
}
export const solidShadow = side => plain.get(side) || plain.set(side, new THREE.MeshBasicMaterial({ side, shadowSide: side })).get(side);
