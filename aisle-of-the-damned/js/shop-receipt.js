// One moving strip per till. Feed the printed end first, curl over the lip,
// then pull the slip free. Distances are in the counter's local frame.
import * as THREE from 'three';
import { labelMaterial, labelPlane } from './shop-labels.js';

const FEED = 0.65, TEAR = 1.04, END = 1.32, ROWS = 32;
const path = [
  [0.235, 1.012], [0.28, 1.012], [0.33, 0.998], [0.39, 0.964],
  [0.44, 0.949], [0.473, 0.935], [0.49, 0.91], [0.495, 0.86],
  [0.495, 0.72], [0.507, 0.61], [0.528, 0.56], [0.56, 0.537], [0.59, 0.548],
];
const lengths = [0];
for (let i = 1; i < path.length; i++) {
  const [z, y] = path[i], [pz, py] = path[i - 1];
  lengths.push(lengths[i - 1] + Math.hypot(z - pz, y - py));
}
let paper;
export function receiptPrinter(counter) {
  // The label sheet already contains the game's itemized receipt artwork.
  const sample = labelPlane('receipt', 1, 1), cell = sample.attributes.uv;
  const u0 = cell.getX(0), u1 = cell.getX(1), v0 = cell.getY(0), v1 = cell.getY(2);
  sample.dispose();
  const geo = new THREE.PlaneGeometry(1, 1, 1, ROWS);
  const { position, uv } = geo.attributes;
  position.setUsage(THREE.DynamicDrawUsage);
  uv.setUsage(THREE.DynamicDrawUsage);
  if (!paper) {
    paper = labelMaterial().clone();
    paper.side = THREE.DoubleSide;
    paper.name = 'receipt';
  }
  const slip = new THREE.Mesh(geo, paper);
  slip.name = 'checkout_receipt';
  slip.visible = slip.frustumCulled = false;
  slip.castShadow = true;
  counter.add(slip);
  let age = 0, pending = 0;
  return (dt, charges = 0) => {
    pending += charges;
    if (!pending) return;
    age += dt;
    while (age >= END && pending) { age -= END; pending--; }
    if (!pending) { slip.visible = false; age = 0; return; }
    const feed = Math.min(1, age / FEED);
    const pull = Math.max(0, (age - TEAR) / (END - TEAR));
    slip.visible = true;
    slip.position.set(0.56, 0.09 * pull, 0.32 * pull);
    const scale = 1 - pull ** 3;
    slip.scale.setScalar(scale);
    // Keep the slip centred as it leaves the counter.
    slip.position.y += (1 - scale) * 0.88;
    slip.position.z += (1 - scale) * 0.5;
    let j = 1;
    for (let i = 0; i <= ROWS; i++) {
      const along = feed * i / ROWS, d = along * lengths[path.length - 1];
      while (j < path.length - 1 && lengths[j] < d) j++;
      const f = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1]);
      const z = THREE.MathUtils.lerp(path[j - 1][0], path[j][0], f);
      const y = THREE.MathUtils.lerp(path[j - 1][1], path[j][1], f);
      position.setXYZ(2 * i, -0.072, y, z);
      position.setXYZ(2 * i + 1, 0.072, y, z);
      const v = THREE.MathUtils.lerp(v0, v1, 1 - feed + along);
      uv.setXY(2 * i, u0, v);
      uv.setXY(2 * i + 1, u1, v);
    }
    position.needsUpdate = uv.needsUpdate = true;
    geo.computeVertexNormals();
  };
}
