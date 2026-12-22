// node tools/art/legends.mjs   (Sculta CLI 0.4.6 on PATH)
// Z-up, centimetres, front = -Y. The grip is the origin. Sculta builds the
// bevels and solids, then we batch each rigid piece into one vertex-painted mesh.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEGENDARIES } from '../../js/story.js';
import { Vector3, Quaternion } from '../../../the-endgame-is-3d/vendor/three/build/three.module.js';

const palette = {
  gold: 'f8ac3d', light: 'ffdf82', bronze: '9c4a22', leather: '6f3024', wine: '701437', red: 'da2042', pink: 'ff696d',
  dark: '241931', iron: '3b405c', steel: '8195ba', pearl: 'e8f5ff', blue: '295bc4', sky: '66daff', teal: '087478',
  jade: '15be98', mint: '75ffe8', violet: '652caa', lilac: 'ce85ff', paper: 'ffdea1', black: '101428',
};
let item, part, lines = [];
const batches = new Map();
function start(id) {
  item = 'leg_' + id;
  if (!LEGENDARIES[item]) throw Error(item);
  layer('body');
}
function layer(name) {
  part = item + '__' + name;
  if (!batches.has(part)) batches.set(part, []);
}
function solid(c, shape, x, y, z, rot) {
  if (!palette[c]) throw Error(c);
  const name = 'p' + lines.length;
  batches.get(part).push({ name, c });
  const ops = [shape, rot && 'rot(' + rot + ')', 'move(' + [x,y,z] + ')'].filter(Boolean);
  lines.push(name + ' = ' + ops.join(' | '));
}
function box(c,x,y,z,w,d,h,b=0,rot) {
  solid(c, 'box('+[w,d,h]+')' + (b ? ' | bevel(all,'+b+')' : ''),x,y,z,rot);
}
function rod(c,x,y,z,r,h,rot,n=10) {
  solid(c,'cyl('+[r,h]+',segs='+n+')',x,y,z,rot);
}
function ring(c,x,y,z,r,hole,d,rot=[90,0,0],n=12) {
  solid(c,'pipe('+[r,hole,d]+',segs='+n+')',x,y,z,rot);
}
function prism(c,y,d,points) {
  const poly=points.map(p=>'('+p+')').join(',');
  solid(c,'extrude2d(['+poly+'],'+(-d/2)+','+d/2+')',0,y,0,[90,0,0]);
}
function jewel(c,x,y,z,r) {
  solid(c,'revolve([(0.01,'+ -r+'),('+r+',0),(0.01,'+r+')],segs=5)',x,y,z);
}
const sides = [-1,1];
const front = [90,0,0];
function diamond(c,x,y,z,r,d) {
  prism(c,y,d,[[x,z-r],[x+r*.83,z],[x,z+r],[x-r*.83,z]]);
}
function shaft(lo,hi) {
  rod('leather',0,0,(lo+hi)/2,2.8,hi-lo);
  for (let z=-8;z<=8;z+=4) rod('dark',0,0,z,3.1,2,[0,9,0],8);
  for (const z of [lo,lo+5,-12,12,hi-5,hi]) rod('gold',0,0,z,3.7,2);
  rod('bronze',0,0,lo-2,3,2);
}
function spark(c,x,y,z,r) {
  prism(c,y,.9,[[x,z+r],[x+r*.2,z+r*.22],[x+r*.78,z],[x+r*.2,z-r*.22],[x,z-r],
    [x-r*.2,z-r*.22],[x-r*.78,z],[x-r*.2,z+r*.22]]);
}

// Bouncer. The rope runs between two finials, clear of the shield face.
start('velvet_rope');
for (const [c,y,s] of [['bronze',-9,1],['gold',-11,.97],['wine',-13,.88],['red',-14,.73]]) {
  prism(c,y,2.6,[[-33,32],[0,42],[33,32],[29,-10],[0,-39],[-29,-10]].map(([x,z])=>[x*s,z*s]));
}
for (const x of [-30,30]) {
  rod('gold',x,-16,4,3,51);
  rod('light',x,-16,-21,5.5,4);
  rod('bronze',x,-16,21,4,5);
  jewel('light',x,-16,30,6);
}
for (const s of sides) {
  box('light',s*13,-16,-17,30,2,3,0,[0,-s*43,0]);
  box('dark',s*13,-16.5,26,29,2,4,0,[0,s*16,0]);
}
diamond('gold',0,-18,13,14,5);
layer('motion');
prism('red',-21,5,[[-30,26],[-17,13],[0,9],[17,13],[30,26],[30,16],[19,5],[0,0],[-19,5],[-30,16]]);
diamond('light',0,-25,11,9,3);
jewel('pink',0,-28,11,6);

// Butcher. Inlaid hanging eye, hammered spine and two cutting bevels.
start('final_cut');
shaft(-42,82);
prism('iron',0,6,[[-11,65],[1,49],[13,49],[20,40],[40,38],[45,48],[44,80],[39,88],[5,84]]);
for (const s of sides) {
  prism('steel',s*3.1,.8,[[3,79],[7,54],[17,52],[23,44],[37,43],[39,78],[35,83]]);
  prism('pearl',s*3.5,1,[[30,38],[38,55],[37,79],[34,87],[41,86],[46,77],[46,47],[41,37]]);
  prism('gold',s*3.8,1,[[0,84],[39,89],[35,83],[0,78]]);
  rod('dark',27,s*4,72,5,1,front);
  ring('light',27,s*4.6,72,5.8,4,1,front);
  diamond('gold',0,s*4,43,9,3);
  jewel('red',0,s*7,43,5);
}
layer('motion');
for (const s of sides) spark('light',41,s*4.6,63,7);

start('override_key');
shaft(-22,37);
prism('gold',0,7,[[-15,-23],[2,-23],[2,-8],[-6,-8],[-6,-13],[-10,-13],[-10,-9],[-15,-9]]);
box('light',0,0,32,18,10,5,1);
ring('bronze',0,0,52,21,13,10,front,8);
ring('gold',0,0,52,20,14,12,front,8);
for (const s of sides) {
  prism('light',0,6,[[s*14,42],[s*25,53],[s*21,64],[s*13,55]]);
  diamond('dark',0,s*6,52,14,3);
}
layer('motion');
jewel('blue',0,0,52,12);
for (const s of sides) jewel('sky',0,s*10,54,5);

start('five_finger_discount');
shaft(-14,14);
prism('violet',0,4,[[-6,12],[-9,28],[-3,39],[14,57],[9,33],[6,24],[4,13]]);
for (const s of sides) {
  prism('pearl',s*2,1,[[-7,15],[-10,28],[-4,41],[14,57],[2,38],[-3,27]]);
  prism('lilac',s*2.3,1,[[0,16],[0,27],[7,39],[14,57],[10,33],[5,22]]);
  prism('gold',0,5,[[0,10],[s*14,13],[s*18,22],[s*11,18],[0,17]]);
  diamond('bronze',0,s*3,15,8,3);
  jewel('lilac',0,s*5,15,5);
}
layer('motion');
ring('light',0,0,-20,6,4,3);
jewel('violet',0,0,-28,5);

start('tagwell_price_gun');
box('wine',-2,0,0,9,7,28,1,[0,12,0]);
for (let i=0;i<3;i++) box('gold',-1.6-i,0,2-i*5,10,8,1.5,.6,[0,12,0]);
box('dark',5,0,16,43,15,22,3);
box('teal',5,0,17,39,16,17,2);
box('gold',9,0,26,34,17,3,1);
box('bronze',25,0,16,7,17,24,1.5);
box('iron',31,0,18,9,13,14,1);
rod('mint',36,0,18,4,2,[0,90,0]);
for (const s of sides) {
  rod('gold',-11,s*8,18,11,4,front);
  rod('dark',-11,s*10,18,7,2,front);
  rod('light',-11,s*11,18,3,2,front);
  for(let i=0;i<2;i++) box('mint',10,s*8.3,14+i*5,14-i*5,1,2);
}
layer('motion');
box('paper',29,0,1,9,1,20);
for(let i=0;i<3;i++) box('dark',29,0,4-4*i,i===2?4:7,1.4,1.5);

start('first_morning_chime');
rod('leather',0,0,1,3,26);
ring('gold',0,0,16,7,4,4);
solid('gold','revolve([(1,-7),(7,-7),(12,-12),(14,-26),(19,-34),(15,-34),(9,-26),(6,-14),(1,-13)],segs=16)',0,0,0);
ring('blue',0,0,-31,18,15,4,[0,0,0],16);
ring('light',0,0,-35,20,15,3,[0,0,0],16);
diamond('blue',0,-13,-22,7,3);
jewel('sky',0,-16,-22,4);
layer('motion');
rod('bronze',0,0,-23,1.4,25);
jewel('light',0,0,-39,6);

start('lost_and_found');
box('leather',0,-8,-11,39,23,24,2);
box('teal',0,-9,-10,36,25,19,2);
for(const s of sides) box('gold',s*15,-8,-11,3,28,25,1);
box('light',0,-8,0,42,28,4,1);
box('dark',0,-8,2,34,21,1);
diamond('gold',0,-23,-6,9,3);
rod('dark',0,-25,-5,2.8,2,front);
box('leather',0,4,10,38,4,18,1,[ -16,0,0 ]);
layer('motion');
prism('red',-11,6,[[-12,18],[-9,23],[-4,23],[0,19],[4,23],[9,23],[12,18],[11,13],[0,4],[-11,13]]);
spark('paper',-6,-15,18,3);

start('corralbreaker');
shaft(-95,73);
rod('teal',0,0,50,3,25);
for (const s of sides) {
  prism('steel',0,5,[[0,67],[s*16,76],[s*21,99],[s*13,88],[s*8,81],[0,78]]);
  prism('pearl',0,5.4,[[s*13,78],[s*16,76],[s*21,99],[s*14,86]]);
  prism('gold',0,6,[[0,66],[s*17,77],[s*14,81],[0,74]]);
}
diamond('pearl',0,0,92,8,5);
prism('steel',0,6,[[-5,76],[0,118],[5,76]]);
diamond('gold',0,0,72,11,8);
for (const s of sides) jewel('mint',0,s*5,72,6);
layer('motion');
prism('jade',1,1.5,[[0,65],[-13,68],[-27,59],[-43,61],[-35,54],[-38,49],[-24,49],[-10,58],[0,57]]);
prism('mint',0,1,[[0,65],[-13,68],[-27,59],[-43,61],[-32,56],[-26,56],[-12,65]]);

start('best_before');
shaft(-94,62);
for(let z=19;z<60;z+=9) box('lilac',0,0,z,6,6,3,.7,[0,30,0]);
for (const s of sides) {
  prism('gold',0,7,[[0,54],[s*20,68],[s*17,86],[s*24,96],[s*12,92],[s*13,73],[0,66]]);
  box('violet',0,0,81+s*15,27,13,5,1);
  box('light',0,0,81+s*18,32,15,3,1);
  jewel('lilac',0,s*4,61,6);
}
layer('motion');
solid('lilac','revolve([(0.1,-13),(10,-13),(2,0),(10,13),(0.1,13)],segs=8)',0,0,81);
for(const s of sides) spark('pearl',0,s*4,81,7);

start('ledger_abridged');
box('paper',0,-11,10,31,7,40,1);
box('wine',0,-11,10,27,7.3,35,1);
for (const s of sides) {
  box('red',0,-11+4*s,10,35,2,43,.7);
  box('dark',0,-11+5*s,10,31,1,39);
  for(const z of [-8,28]) box('light',0,-11+6*s,z,32,1.5,2);
}
box('gold',-16,-11,10,5,13,45,1.5);
for(const z of [-4,24]) box('bronze',-16,-11,z,7,14,3,.7);
box('gold',0,-18,9,2,2,21);
box('gold',0,-18,18,23,2,2);
box('gold',0,-18,0,11,2,2);
jewel('red',0,-19,19,4);
for(const x of [-9,9]) {
  for(const s of sides) box('paper',x+2*s,-18,13,1,1,10,0,[0,-s*22,0]);
  prism('gold',-18,2,[[x-6,9],[x+6,9],[x+3,5],[x-3,5]]);
}
layer('motion');
prism('red',-12,1,[[5,-8],[12,-8],[12,-25],[8,-21],[5,-25]]);

start('register_first_sale');
box('wine',0,0,10,53,47,20,3);
box('gold',0,4,27,49,31,21,3);
box('dark',0,4,30,51,25,17,3);
box('bronze',0,4,40,36,18,6,1);
box('gold',0,4,49,46,17,17,2);
for (const s of sides) {
  box('black',0,4+s*8,49,41,2,13);
  for(const x of [-11,0,11]) {
    if (x*s < 0) box('mint',x,4+s*9,49,2,1,8);
    else for(const k of sides) {
      box('mint',x+3*k,4+s*9,49,1.6,1,8);
      box('mint',x,4+s*9,49+3.5*k,6,1,1.5);
    }
  }
}
for(let i=0;i<5;i++) for(let j=0;j<2;j++) rod('light',i*8-16,-19+7*j,21+2*j,2.8,6);
layer('motion');
box('gold',0,-22,9,49,7,15,1.5);
box('leather',0,-26,9,42,2,10);
jewel('mint',0,-28,9,5);

start('bag_holding_on');
box('leather',0,0,0,41,23,48,4);
box('wine',0,-2,1,43,24,42,4);
box('red',0,-7,12,43,20,22,4);
ring('bronze',0,0,24,9,5,6);
for (const s of sides) {
  box('bronze',s*23,-1,-6,10,16,22,2);
  box('light',s*23,-1,0,11,17,3,.7);
  box('gold',s*14,-3,0,4,31,47,1);
}
ring('light',0,-19,5,10,7,5);
layer('motion');
box('gold',0,-21,-5,21,7,18,2);
rod('black',0,-25,-3,4,2,front);
box('dark',0,-25,-8,3,2,6);

start('pocket_rocks');
ring('gold',0,0,0,4,2.6,2);
for (const s of sides) {
  const z = -15+s*3;
  box('gold',s*3,0,z/2,1.2,1.2,-z,0,[0,-s*22,0]);
  layer(s===1?'motion':'body');
  box(s===1?'violet':'teal',s*6,0,z,11,10,12,3,[15,30*s,0]);
  diamond('light',s*6,-5,z,4,2);
  jewel(s===1?'lilac':'mint',s*6,-6,z,3);
}

// Pack Sculta's flat, indexed GLB. Combining the separate inlays, settings and
// gems keeps a complete legendary at two draws, including its moving piece.
function pack(src) {
  const jsonLen=src.readUInt32LE(12), bin=28+jsonLen;
  const scene=JSON.parse(src.toString('utf8',20,20+jsonLen));
  const shapes=new Map(scene.nodes.map(n=>[n.name,n]));
  function read(id) {
    const a=scene.accessors[id], v=scene.bufferViews[a.bufferView];
    const Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
    if (!Type || v.byteStride) throw Error('Unexpected Sculta vertex format');
    return new Type(src.buffer,src.byteOffset+bin+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
  }
  const nodes=[],meshes=[],accessors=[],bufferViews=[],chunks=[];
  let offset=0;
  function add(array,componentType,type,count,extra={}) {
    const data=Buffer.from(array.buffer);
    const pad=Buffer.alloc((4-data.length%4)%4);
    chunks.push(data,pad);
    bufferViews.push({buffer:0,byteLength:data.length,byteOffset:offset});
    offset+=data.length+pad.length;
    return accessors.push({bufferView:bufferViews.length-1,componentType,type,count,...extra})-1;
  }
  for (const [name,group] of batches) {
    const pos=[],norm=[],rgb=[],idx=[],min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
    for(const {name:key,c} of group) {
      // Sculta instances matching solids, including non-uniform scaled copies.
      const node=shapes.get(key), {scale=[1,1,1],translation=[0,0,0]}=node;
      if(node.matrix || scale.some(k=>k<=0)) throw Error('Unexpected transform: '+JSON.stringify(node));
      const rot=new Quaternion(...(node.rotation || [0,0,0,1])).normalize();
      const v=new Vector3(), size=new Vector3(...scale), origin=new Vector3(...translation);
      const p=scene.meshes[node.mesh].primitives[0], xyz=read(p.attributes.POSITION);
      const tint=palette[c].match(/../g).map(h=>Math.round(255*(parseInt(h,16)/255)**2.2));
      for(const i of read(p.indices)) idx.push(i+pos.length/3);
      const normals=read(p.attributes.NORMAL);
      for(let i=0;i<normals.length;i+=3) {
        v.fromArray(normals,i).divide(size).applyQuaternion(rot).normalize();
        norm.push(v.x,v.y,v.z);
        v.fromArray(xyz,i).multiply(size).applyQuaternion(rot).add(origin).multiplyScalar(.01);
        pos.push(v.x,v.y,v.z);
        rgb.push(...tint,255);
        for(let axis=0;axis<3;axis++) {
          const m=v.getComponent(axis);
          min[axis]=Math.min(min[axis],m); max[axis]=Math.max(max[axis],m);
        }
      }
    }
    const n=pos.length/3;
    if(n>65535 || !n || norm.length!==pos.length) throw Error(name);
    const attributes={POSITION:add(new Float32Array(pos),5126,'VEC3',n,{min,max}),
      NORMAL:add(new Float32Array(norm),5126,'VEC3',n),
      COLOR_0:add(new Uint8Array(rgb),5121,'VEC4',n,{normalized:true})};
    nodes.push({name,mesh:meshes.length});
    meshes.push({name,primitives:[{attributes,indices:add(new Uint16Array(idx),5123,'SCALAR',idx.length),material:0}]});
  }
  const gltf={asset:{version:'2.0',generator:'Sculta / First Market'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,
    materials:[{pbrMetallicRoughness:{metallicFactor:.22,roughnessFactor:.44}}],accessors,bufferViews,buffers:[{byteLength:offset}]};
  const json=Buffer.from(JSON.stringify(gltf)), text=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const u32=(...nums)=>Buffer.from(new Uint32Array(nums).buffer);
  return Buffer.concat([u32(0x46546c67,2,28+text.length+offset,text.length,0x4e4f534a),text,u32(offset,0x004e4942),...chunks]);
}
const temp=mkdtempSync(join(tmpdir(),'sculta-'));
try {
  writeFileSync(join(temp,'gear.sculta'),lines.join('\n'));
  const args=['eval','--scene','--out','gear.glb','gear.sculta'];
  if(process.platform==='win32') execFileSync('cmd.exe',['/d','/c','sculta.cmd',...args],{cwd:temp});
  else execFileSync('sculta',args,{cwd:temp});
  const result=pack(readFileSync(join(temp,'gear.glb')));
  writeFileSync(new URL('../../assets/blockout/legends.glb',import.meta.url),result);
  console.log(lines.length,'solids,',batches.size,'meshes,',result.length,'bytes');
} finally { rmSync(temp,{recursive:true,force:true}); }
