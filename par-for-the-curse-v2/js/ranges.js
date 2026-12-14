// A pair of low-poly ridgelines on each side of the climb. Each triangle has
// its own light and shade. The irregular snow line follows the actual rock ridges.
import * as THREE from 'three';

export function buildRanges(scene) {
  let seed = 455;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const v = (x,y,z) => new THREE.Vector3(x,y,z);
  const key = v(-0.68,0.32,0.7).normalize();
  const pos = [], colors = [];
  const palettes = [
    [0x456784,0x87adb1,0x97b7d8,0xffefd6],
    [0x8296b9,0xd8b9b9,0xced0e5,0xffe8d2],
  ].map(set => set.map(c => new THREE.Color(c)));
  const side = v(), normal = v();
  function face(a,b,c,layer,snow) {
    normal.crossVectors(side.subVectors(b,a),normal.subVectors(c,a)).normalize();
    if (normal.y < 0) normal.negate();
    const light = THREE.MathUtils.clamp(0.32 + normal.dot(key) * 0.83 + 0.12 * random(), 0, 1);
    const palette = palettes[layer];
    const col = palette[snow ? 2 : 0].clone().lerp(palette[snow ? 3 : 1],light);
    for (const p of [a,b,c]) {
      pos.push(p.x,p.y,p.z);
      const mist = THREE.MathUtils.clamp(0.58 - p.y * 0.003,0,0.5);
      col.clone().lerp(palette[2],mist).toArray(colors,colors.length);
    }
  }
  function ridge(x, z, dx, dz, count, layer, base) {
    let last;
    for (let i = 0; i <= count; i++) {
      const d = i / count, w = i * 0.37 + base;
      const peak = Math.pow(Math.max(0, Math.cos(w)), 1.45);
      const y = base + 72 + (layer ? 56 : 0) + 45 * Math.sin(i * 0.17) + peak * 80 + 24 * random();
      const row = [];
      // The cross section slopes in toward the valley floor.
      const ox = (random() - 0.5) * 24, oz = (random() - 0.5) * 24;
      for (const [j,h] of [y,y-14-random()*12,y-30-random()*34,y-63-random()*29,y-118,-60].entries()) {
        const spread = [0,0.083,0.15,0.26,0.39,0.65][j] * (0.72 + random() * 0.34);
        const px = x + d*dx + ox + random()*7, pz = z + d*dz + oz + random()*7;
        const targetZ = THREE.MathUtils.clamp(pz, -720, 0);
        row.push(v(px*(1-spread),h,THREE.MathUtils.lerp(pz,targetZ,spread)));
        if (!last || j === 0) continue;
        const white = y > base + 105 && j <= 2;
        face(last[j-1],row[j-1],row[j],layer,white);
        face(last[j-1],row[j],last[j],layer,white && (j === 1 || random() > 0.45));
      }
      last = row;
    }
  }
  for (let n=0; n<2; n++) {
    const radius = n ? 395 : 235;
    for (const sign of [-1,1]) {
      ridge(radius*sign,190,0,-1110,89,n,44);
      ridge(-radius-85, sign > 0 ? radius : -720-radius,2*radius+170,0,57,n,sign > 0 ? -28 : 156);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const peaks = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  peaks.name = 'The Sawteeth';
  scene.add(peaks);
}
