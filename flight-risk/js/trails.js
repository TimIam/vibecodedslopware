import * as T from '../three.module.js';

// Sample the actual wingtips in world space. The ribbon stays behind when
// banking, gets wider in the wake, and dissolves after about a second.
export function wingTrails(group, run) {
  const craft = run.craft;
  const plane = craft.kind === 'plane';
  if (!plane && craft.kind !== 'glider') return null;
  const count = 36;
  const strips = [-1,1].map(side => {
    const positions = new T.BufferAttribute(new Float32Array(6 * count),3);
    positions.setUsage(T.DynamicDrawUsage);
    const colors = [], indices = [];
    for (let i=0; i<count; i++) {
      const k=i*2, a=(1-i/count)**1.5;
      colors.push(1,1,1,a, 1,1,1,a);
      if (i) indices.push(k-2,k-1,k,k,k-1,k+1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',positions);
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    geo.setIndex(indices);
    const strip = new T.Mesh(geo,new T.MeshBasicMaterial({
      transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide
    }));
    strip.frustumCulled=false;
    group.add(strip);
    const tip = plane ? new T.Vector3(side*5.48,1.82,-.59) : new T.Vector3(side*5.24,2.04,1.65);
    const points = Array.from({length:count},()=>new T.Vector3());
    return {strip, tip, points, positions};
  });
  let sampleTime = -1;
  return model => {
    const reset = sampleTime < 0 || run.t - sampleTime > .3;
    const sample = reset || run.t - sampleTime >= 1/36;
    if (sample) sampleTime=run.t;
    for (const {strip,tip,points,positions} of strips) {
      if (sample) points.unshift(points.pop());
      points[0].copy(tip).applyQuaternion(model.quaternion).add(model.position);
      if (reset) for (const p of points) p.copy(points[0]);
      strip.visible = !craft.onGround && craft.v > 7;
      strip.material.opacity = .36 + .41*Math.abs(craft.bank);
      if (!strip.visible) continue;
      for (let i=0;i<count;i++) {
        const p=points[i], w=(plane ? .041 : .026)*(1+i*.07);
        positions.setXYZ(i*2,p.x,p.y-w,p.z);
        positions.setXYZ(i*2+1,p.x,p.y+w,p.z);
      }
      positions.needsUpdate=true;
    }
  };
}
