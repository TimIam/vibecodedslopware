import * as T from './three.module.js';
import {drift} from './contact.js';
import {wakeAt} from './wake.js';
import {surface} from './waves.js';

// Painted salvage with high-contrast bands, batched by geometry and material.
export function flotsam(scene,track){
  const batch=new Map(),box=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,12);
  const root=new T.Object3D(),piece=new T.Object3D(),matrix=new T.Matrix4();
  const sets=track.debris.map(p=>{
    const parts=[];
    function part(geometry,color,x,y,z,w,h,d,angle=0){
      const key=geometry.id+color;
      if(!batch.has(key))batch.set(key,{color,geometry,count:0});
      const set=batch.get(key);
      piece.position.set(x,y,z);piece.scale.set(w,h,d);piece.rotation.z=angle;piece.updateMatrix();
      parts.push({set,index:set.count++,local:piece.matrix.clone()});
    }
    if(p.kind===0){
      part(box,'#bc6326',0,0,0,1.64,1.54,1.64);
      for(const side of [-1,1]){
        part(box,'#362941',side*.56,0,0,.14,1.61,1.69);
        part(box,'#362941',0,0,side*.56,1.69,1.61,.14);
        part(box,'#ffd55c',0,side*.55,0,1.72,.15,1.72);
      }
    }else if(p.kind===1){
      part(round,'#e23a20',0,0,0,.66,1.65,.66);
      for(const side of [-1,1]){
        part(round,'#ffedce',0,side*.43,0,.675,.24,.675);
        part(round,'#263650',0,side*.79,0,.7,.13,.7);
      }
    }else{
      part(round,'#713f2d',0,0,0,.49,4.05,.49,Math.PI/2);
      for(const side of [-1,1]){
        part(round,'#d7995e',side*2.03,0,0,.42,.045,.42,Math.PI/2);
        part(round,'#ff9821',side*1.35,0,0,.504,.26,.504,Math.PI/2);
      }
    }
    return {p,parts};
  });
  for(const b of batch.values()){
    b.mesh=new T.InstancedMesh(b.geometry,new T.MeshLambertMaterial({color:b.color,flatShading:true}),b.count);
    b.mesh.frustumCulled=false;scene.add(b.mesh);
  }
  const loc={},slope={};
  return (t,riders)=>{
    for(const {p,parts} of sets){
      const {x,z,a}=drift(p,t,loc);
      const y=surface(track.waves,x,z,t,slope)+wakeAt(riders,x,z,slope);
      root.position.set(x,y+(p.kind===2?.09:.26),z);
      root.rotation.set(-Math.atan(slope.dz),-a,Math.atan(slope.dx)+.1*Math.sin(3*t+p.phase),'ZXY');
      root.updateMatrix();
      for(const {set,index,local} of parts)set.mesh.setMatrixAt(index,matrix.multiplyMatrices(root.matrix,local));
    }
    for(const b of batch.values())b.mesh.instanceMatrix.needsUpdate=true;
  };
}
