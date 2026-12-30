// The ground, its trees and its props never move, yet three walks over every one of them in every frame, for their matrices, for
// the picture and again for the shadows: two thousand and more in a wood. Here a tile of ground is asked once, as a whole.
//
//   still(root)                                    its matrices are worked out when something is added to it, and not again
//   cull(tiles, camera, sun)                       scenery.js, right before the picture: a tile neither in the picture nor able to throw a
//                                                  shadow into the light's box is not walked at all. sun: { at, dir, reach } or null (no shadows)
//   inLight(sun, x, y, z, r)                       can a ball there throw a shadow into the light's box?
import * as THREE from 'three';
import { CHUNK } from './scale.js';

export function still(root) {
  let kids = -1, parent = null; root.userData.turn = 0;      // (js/shadow-still.js: looks through it again when this changes)
  const full = root.updateMatrixWorld;
  root.updateMatrixWorld = function (force) { let n = 0; for (const c of this.children) n += c.id + c.children.length * 1e6; if (n === kids && parent === this.parent) return; kids = n; parent = this.parent; root.userData.turn++; full.call(this, true); };
  return root;
}
export function inLight(sun, x, y, z, r) {
  if (!sun) return false; const { at, dir, reach } = sun, dx = x - at.x, dy = y - at.y, dz = z - at.z, a = dx * dir.x + dy * dir.y + dz * dir.z, far = reach * 1.415 + r + 1.5;
  return dx * dx + dy * dy + dz * dz - a * a < far * far;
}
const F = new THREE.Frustum(), M = new THREE.Matrix4(), B = new THREE.Box3(), OVER = 14;      // a crown leans over the edge of its tile
export const seen = { tiles: 0, all: 0 };
export function cull(tiles, camera, sun) {
  if (camera) { camera.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem); }
  seen.tiles = seen.all = 0;
  for (const t of tiles) {
    if (!t.root.parent) continue; seen.all++;
    B.min.set(t.x0 - OVER, -16, t.z0 - OVER); B.max.set(t.x0 + CHUNK + OVER, 64, t.z0 + CHUNK + OVER);
    const on = !camera || F.intersectsBox(B) || inLight(sun, t.x0 + CHUNK / 2, 12, t.z0 + CHUNK / 2, CHUNK * 0.71 + OVER + 12); t.root.visible = on; if (on) seen.tiles++;
  }
}
