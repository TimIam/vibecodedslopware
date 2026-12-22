// Colour-coded trestles and striped awnings. One cached draw per counter,
// with an animated character from the normal townsfolk rig behind it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keep, spawn } from './models.js';
import { TRADES } from './market.js';

const cache = new Map(), paint = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
function counter(trade, stall) {
  const key = trade + (stall ? '-tent' : '');
  if (cache.has(key)) return cache.get(key);
  const pieces = [], cloth = TRADES[trade].color;
  const wood = '#774025', edge = '#be7b45', gilt = '#ffca5a', cream = '#ffedbe';
  function plank(color,x,y,z,w,h,d,pitch=0,roll=0) {
    const geo = new THREE.BoxGeometry(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z);
    const rgb = new THREE.Color(color), attr = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',attr);
    pieces.push(geo);
  }
  for (const s of [-1,1]) {
    plank(wood,s*.7,.4,.71,.12,.8,.46);
    plank(gilt,s*.7,.17,.71,.14,.07,.48);
  }
  plank(wood,0,.53,.81,1.55,.51,.18);
  plank(edge,0,.8,.72,1.83,.14,.64);
  plank(cloth,0,.6,1.06,1.22,.52,.05);
  plank(gilt,0,.37,1.09,1.23,.045,.04);
  plank(cream,0,.62,1.1,.22,.22,.04,0,Math.PI/4);
  plank(cloth,0,.62,1.13,.12,.12,.04,0,Math.PI/4);
  if (stall) {
    for (const s of [-1,1]) {
      plank(wood,s*1,1.46,-.78,.12,2.92,.12);
      plank(gilt,s*1,2.89,-.78,.18,.23,.18);
      plank(wood,s*1,2.31,-.28,.09,1.55,.1,.91);
    }
    for (let i=-3;i<=3;i++) {
      const c = i%2 ? cloth : cream;
      plank(c,i*.35,2.72,-.36,.35,.085,1.5,.19);
      plank(c,i*.35,2.49,.36,.35,.2,.08);
      plank(gilt,i*.35,2.38,.36,.35,.045,.09);
    }
  }
  if (trade === 'alchemist' || trade === 'grocer') {
    for (const [i,c] of ['#ed4c54','#4dc590','#f1b538'].entries()) {
      const x = -.66 + i*.25;
      plank(c,x,1,.71,.2,.23,.19);
      plank(trade==='grocer'?'#749538':cream,x,1.16,.71,.09,.1,.09);
    }
  } else {
    for(let i=0;i<3;i++) plank(i===1?cream:cloth,-.51,.91+i*.08,.73,.52,.08,.31,0);
    plank(gilt,-.51,1,.73,.07,.25,.32);
  }
  plank(wood,.54,.94,.7,.34,.15,.31);
  plank(gilt,.54,1.03,.7,.36,.04,.33);
  const geo = keep(mergeGeometries(pieces));
  cache.set(key,geo);
  return geo;
}

export function marketFigure(person, race, ground) {
  const root = new THREE.Group();
  root.position.set(person.x,ground,person.z);
  root.rotation.y = person.rot;
  const worker = spawn(person.figure,{race});
  root.add(worker);
  if (person.trade) {
    const stand = new THREE.Mesh(counter(person.trade,person.stall),paint);
    stand.castShadow = true; stand.receiveShadow = true;
    root.add(stand);
  }
  return root;
}
