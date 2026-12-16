// Build the Ashen Crown edition from the game's own rigged GLBs. Run with
// node tools/forge.mjs, optionally with --sugar, --storm, --choir, --dust or --brass. The source files and their animation clips stay intact.
import { candy, pony, garden } from './sugar.mjs';
import { realms } from './realms.mjs';
import fs from 'node:fs';
import { Vector3 as V, Color, BufferGeometry, Float32BufferAttribute } from '../vendor/three/build/three.module.js';

const base = new URL('../assets/', import.meta.url);
const sugar = process.argv.includes('--sugar');
const edition = Object.keys(realms).find(id => process.argv.includes('--'+id));
const realmArt = realms[edition];
const editionName = realmArt?.name || (sugar ? 'Sugarbell' : 'Ashen Crown');
const dest = new URL((edition || (sugar ? 'sugar' : 'ashen'))+'/', base);
fs.mkdirSync(dest, { recursive: true });
const pi = Math.PI, tau = 2 * pi, sides = [-1, 1];
let seed, rig, model, piece, surfaces;
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const vec = a => new V(...a);
const metals = {
  slag: '272531', blackiron: '444453', steel: '818497', brass: 'ba8152', gilt: 'ffc276',
  flameheart: 'ff4b0e', firetip: 'ffda64', midnight: '150f1b', ivory: 'e7cea1', fang: 'fff2c4',
  stone: '615c62', stone_light: '998875', stone_dark: '39333a', brick: '73483e', cobble: '554c4d',
  window_lit: 'ff9440', window: 'ffb351', torch_glow: 'ff6011', ember: 'ff5215',
  leaf: '71312c', leaf_pine: '36414b', leaf_bush: '8e3220', bark: '4a3432', grass: '766449',
  reed: '92774c', sedge: '704938', fern: '823b31', lichen: 'b76d41', moss: '675440',
  wood: '704539', wood_light: '90654a', wood_old: '624734', wood_dark: '37242a',
  roof_slate: '414557', roof_tile: '68262a', roof_lead: '48435a', roof_shingle: '51383c',
  thatch: '935935', hay: 'c2844c', wheat: 'c58349', plaster: 'aa9279', cloth_red: 'a61119',
  fur: '55434a', fur_spot: '301f28', fur_belly: '866450', fur_dark: '231f29',
  hoof: '413337', claw: 'ffd993', horn: 'd7b38a', eye: 'ffa224', sclera: 'da3609',
  hair: '362432', leather: '61332d', metal: '777284', metal_dark: '35303d', gold: 'dca15e',
  cap: 'c92515', wing: '822326', skin: 'b38268', bone: 'dfc49b', tooth: 'efcc9c',
};
const pigments = { warrior:'a32e26', paladin:'eaca92', priest:'e5ddc2', king:'ab1726',
  mage:'3689cb', rogue:'655487', warlock:'964bce', hunter:'438377', druid:'94994f', berserker:'ca5724' };
function colour(role, old) {
  if (realmArt) {
    const name = role.replace(/^gear_/, '');
    const paint = realmArt.palette[name] || (name==='cloth_main' && pigments[model.slice(5)]);
    if(paint) return new Color('#'+paint).toArray();
    return new Color().fromArray(old || [1,1,1]).lerp(new Color('#'+realmArt.shade), .09).toArray();
  }
  if (sugar) {
    if (candy[role]) return new Color('#'+candy[role]).toArray();
    return new Color().fromArray(old || [1,1,1]).lerp(new Color('#ffddee'), .105).toArray();
  }
  const beast = {
    plate:'383441', plate_light:'cc8845', shell:'3d3744', shell_seam:'d99336', cap_dot:'ffb85b',
    stem:'bea57d', wing_bone:'d08646', beak:'c27730', beak_yellow:'ffbb54', talon:'f1ba73',
    tentacle:'953c45', frill:'891a24', frill_stripe:'ffab31', club:'484451', sting:'ffab2e',
    tail_tip:'ae4e26', spike:'db9851', muzzle:'e39a88', pupil:'130a0e', glint:'ffeaaf',
  };
  let hex = (model==='boss' && beast[role]) || metals[role];
  if (role === 'cloth_main' || role === 'cape') hex = pigments[model.slice(5)] || '8c2123';
  if (model === 'boss' && role === 'fur') hex = '433949';
  if (model === 'boss' && role === 'fur_spot') hex = 'ab4721';
  if (hex) return new Color('#' + hex).toArray();
  const c = new Color().fromArray(old || [1,1,1]);
  return c.lerp(new Color('#88614e'), .18).multiplyScalar(.76).toArray();
}

// A surface holds bind-space positions, colour washes and skin weights for one role.
function surface(name) {
  if (!surfaces.has(name)) surfaces.set(name, { name, p: [], c: [], joints: [], weights: [], idx: [] });
  return surfaces.get(name);
}
function point(s, p, bone, brightness = 1) {
  s.p.push(...p);
  if (realmArt) brightness=.37+.63*brightness;
  if (sugar) brightness=.92+.08*brightness;
  s.c.push(brightness, brightness, brightness);
  if (rig.length) {
    const j = rig.indexOf(bone);
    if (j === -1) throw Error([model, piece, bone].join('/'));
    s.joints.push(j, 0, 0, 0);
    s.weights.push(1, 0, 0, 0);
  }
  return s.p.length / 3 - 1;
}

// Sweep elliptical sections along a spine. Section tuples specify a centre,
// half widths and optional twist. Close both ends, winding outside towards the light.
function sweep(role, bone, rings, n = 8, flutes = 0, rotation = 0) {
  const s = surface(role), origin = s.p.length / 3;
  let u;
  for (let i = 0; i < rings.length; i++) {
    const o = vec(rings[i].slice(0,3)), r = rings[i][3], b = rings[i][4] ?? r;
    const tangent = vec(rings[Math.min(i+1,rings.length-1)].slice(0,3))
      .sub(vec(rings[Math.max(0,i-1)].slice(0,3))).normalize();
    if (!u) u = Math.abs(tangent.x) > .86 ? new V(0,0,1) : new V(1,0,0);
    const v = tangent.clone().cross(u).normalize();
    u = v.clone().cross(tangent).normalize();
    for (let k = 0; k < n; k++) {
      const a = rotation + tau * k / n + (rings[i][5] || 0);
      const scallop = k % 2 ? 1 - flutes : 1;
      const pos = o.clone().addScaledVector(u, Math.cos(a) * r * scallop)
        .addScaledVector(v, Math.sin(a) * b * scallop);
      const ix = point(s,pos.toArray(),bone, (.74 + .26 * rand()) * (i ? 1 : .69) * scallop);
      const next = origin + i*n + (k+1)%n;
      if (i) s.idx.push(ix-n,next-n,ix, ix,next-n,next);
    }
  }
  const top = origin + (rings.length-1) * n;
  for (let i = 1; i < n-1; i++) s.idx.push(origin,origin+i+1,origin+i,top,top+i,top+i+1);
}
function lump(role, bone, x, y, z, w, h, d, n = 10) {
  sweep(role,bone,[-.98,-.72,-.25,.3,.76,.99].map(t => {
    const s = Math.sqrt(1 - t*t);
    return [x,y+t*h,z,s*w,s*d];
  }),n);
}
function pointy(role,bone,start,end,r,n=6) {
  sweep(role,bone,[[...start,r],[...end,.008]],n);
}
function pillar(role,x,y,z,w,h,d=w,n=8) {
  sweep(role,null,[[x,y,z,w,d],[x,y+h,z,w*.94,d*.94]],n,0,pi/n);
}
function fire(x,y,z,r) {
  sweep('flameheart',null,[[x,y,z,r*.55],[x,y+r,z,r],[x+r*.3,y+r*2,z,r*.48],[x-r*.36,y+r*3.2,z,.015]],6,.35);
  pointy('firetip',null,[x,y+r*.7,z+r*.58],[x-r*.3,y+r*2.4,z+r*.3],r*.51,5);
}

// A charred, iron-bound bear. The muzzle and teeth follow the separate jaw
// joint, the horns and skull follow the head, and the mantle flexes at the spine.
function forgeBeast() {
  const head = 'head';
  if (piece === 'head_0_snout') {
    lump('fur',head,9,9.7,0,4.8,4.55,4.65,16);
    lump('midnight',head,13.25,8.2,0,3.5,1.93,2.72);
    lump('slag','jaw',13.4,6.72,0,3.6,1.09,2.26);
    sweep('ivory',head,[[16.65,8.7,0,.8,.48],[15,9.6,0,1.82,1.18],
      [12.8,11.1,0,1.52,2.24],[10.5,13.55,0,2.71,2.4],[9,14.3,0,1.8,.6]],8,.18);
    sweep('brass',head,[[16.52,9.17,0,.17],[13.87,11.68,0,.52],[10.8,14.6,0,.45],[8.35,16.6,0,.04]],5);
    lump('midnight',head,16.5,8.9,0,.58,.59,1.16);
    for (const f of sides) {
      const side = z => z*f;
      for (let k=0;k<6;k++) {
        const y = 6.9 + 1.16*k, z = side(3.37+Math.sin(k*.61));
        sweep(k%2 ? 'fur':'blackiron',head,[[10,y,z*.68,2.04,1.4],[8,y+.38,z*1.1,1.31,1.1],
          [4.1 + k*.24,y-.88+k*.5,z*1.53,.035]],6);
      }
      // Pointed brows and a long hollow cheek, split by a burning eye slit.
      sweep('ivory',head,[[13.38,11.1,side(.29),.5],[12.18,12.26,side(2.6),1.11],
        [10.65,13.04,side(4.1),.71],[9.5,14.62,side(5.72),.02]],6);
      sweep('midnight',head,[[13.41,10.7,side(.45),.33],[12.63,11.15,side(2.37),1.1],[10.15,11.8,side(4.53),.12]]);
      sweep('flameheart',head,[[13.82,10.6,side(.76),.08],[13.48,11.05,side(2.25),.61],[11.71,11.92,side(4.21),.04]]);
      lump('firetip',head,13.94,11.13,side(2.13),.32,.41,.29);
      sweep('ivory',head,[[15.7,8.76,side(1.3),.88],[13.8,9.63,side(1.86),1.02],
        [11.95,9.8,side(3.49),.8],[10.3,10.44,side(5.6),.06]],6);
      for(let i=0;i<4;i++){
        const x = 16.22 - i*.78, z = side(1.28 + i*.28);
        pointy('fang',head,[x,8.89,z],[x+.13,i===1?5.63:7.18,z+side(.33)],i===1?.55:.34);
        pointy('ivory','jaw',[x+.2,6.36,z],[x+.44,7.42,z],.29);
      }
      pointy('ivory',head,[11.5,9.18,side(3.23)],[10.4,5.67,side(4.22)],.94);
    }
  }
  if (piece === 'horns_0_bull') for (const f of sides) {
    const p = t => [8-3*Math.sin(pi*t)+3.5*t*t,12.2+8*t*t,f*(3+10*t-4.5*t**4)];
    const r = t => 1.84 * (1-t**1.45) + .022;
    for(let i=0;i<14;i++){
      const t=i/14, b=(i+1)/14;
      sweep(i<3 ? (i===1?'blackiron':'brass') : i<9?'ivory':'slag',head,
        [[...p(t),r(t)],[...p(t+.012),r(t)*1.095],[...p(b),r(b)]],11,.08);
    }
  }
  if (piece === 'back_0_shag') {
    for(let i=0;i<7;i++) {
      const x = 6-i*2.46, y = 12.96-.041*(x-1)**2, bone = x>0?'spine':'body';
      for (const f of sides) {
        sweep('blackiron',bone,[[x,y-3.8,0,3.49,1.77],[x,y-.48,f*2.72,3.15,1.66],
          [x-.6,y-1.55,f*5.81,2.73,1.23],[x-2.8,y-4.86,f*7.3,.075]],7,.18);
        sweep('brass',bone,[[x+1.1,y+.6,f*.72,.2],[x+1.02,y+.14,f*3.2,.28],
          [x+.61,y-.9,f*5.48,.28],[x-.9,y-2.55,f*6.6,.04]],6);
        pointy('slag',bone,[x,y-.29,f*3.14],[x-3.48,y+3.46-i*.31,f*5.1],1.04);
      }
      sweep('flameheart',bone,[[x,y,0,1.7],[x-.4,y+1.26,0,.94],[x-2,y+2.35,0,.015]],6);
      pointy('blackiron',bone,[x,y,0],[x-3.7,y+5.3-i*.39,0],1.39,7);
    }
  }
  if (piece === 'core') {
    for (const f of sides) for(let i=0;i<3;i++) {
      const x=4.5-i*3.54;
      sweep('flameheart','spine',[[x+1.36,5.81,f*6.46,.06],[x,7.22,f*7.08,.39],[x+.55,8.65,f*6.96,.2],[x-1,10.5,f*6.23,.07]],5);
    }
  }
  if (piece === 'legs_0_four') for(const f of sides) for (const front of [true,false]){
    const x=front?4.36:-5.9,z=f*4.1,bone='leg_'+(front?'F':'B')+(f<0?'L':'R')+'_low';
    for(let i=0;i<2;i++){
      const y=1.25+1.94*i;
      sweep('blackiron',bone,[[x,y,z,1.74],[x,y+1.23,z,2.21],[x-.62,y+2.61,z,1.52]],8);
      sweep('brass',bone,[[x,y+.84,z,2.24],[x,y+1.23,z,2.31]],8);
      pointy('steel',bone,[x-.46,y+.75,z+f*1.28],[x-2,y+2.54,z+f*2.85],.73);
    }
  }
}

// Broken spires, twisted trees, pointed shrines and iron braziers. Distances
// are measured from the original props' feet to preserve pathfinding.
function lancet(x,y,z,h,w,face=1) {
  sweep('flameheart',null,[[x,y,z,w,.17],[x,y+h*.61,z,w,.19],[x,y+h,z,.02,.04]],4);
  for(const f of sides) sweep('stone_light',null,[[x+f*w,y-.14,z,.19],
    [x+f*w,y+h*.64,z,.19],[x,y+h,z,.09]],4);
  pillar('blackiron',x,y,z+face*.2,.08,h,.08,4);
}
function spire(x,z,h,r,lit) {
  pillar('stone',x,-.2,z,r,h*.72,r,8);
  for (const t of [.09,.48,.65]) pillar('stone_dark',x,h*t,z,r*1.19,h*.048,r*1.19);
  sweep('roof_slate',null,[[x,h*.69,z,r*1.38],[x,h*.75,z,r*.94],[x,h*1.18,z,.04]],8,.24);
  if (lit) for (const f of sides) lancet(x,h*.28,z+f*r*.94,h*.33,r*.32,f);
  for(const f of sides) pointy('steel',null,[x+f*r,h*.6,z],[x+f*r,h*.88,z],r*.29,5);
  pillar('gilt',x,h*1.09,z,.13,h*.15,.13,4);
}
function grove(w,h) {
  if (/^pine/.test(piece)) {
    pillar('bark',0,0,0,w*.116,h*.82);
    const n = /far/.test(piece)?4:6;
    for(let i=0;i<n;i++){
      const t=i/n,r=w*(1-.76*t),y=(.12+t*.9)*h,a=i*2.4;
      sweep('leaf_pine',null,[[0,y,0,r,r,a],[0,y+.109*h,0,r*.75,r*.75,a+.16],
        [w*.08,y+.37*h,0,.04]],12,.46);
    }
  } else {
    const a=rand()*tau;
    sweep('bark',null,[[0,-.5,0,w*.33],[0,h*.18,0,w*.16],[w*.22,h*.38,0,w*.12],
      [0,h*.67,w*.1,w*.08],[-w*.18,h,w*.26,.025]],7,.26);
    for(let i=0;i<7;i++){
      const b=a+i*2.4,c=Math.cos(b)*w,s=Math.sin(b)*w,y=h*(.18+i*.062);
      sweep('bark',null,[[0,y,0,w*.135],[c*.65,y+h*.16,s*.65,w*.075],
        [c*.86,y+h*.36,s*.86,w*.04],[c*1.24,y+h*.46,s*1.24,.02]],5);
      pointy('bark',null,[c*.74,y+h*.23,s*.74],[c*.48,y+h*.52,s*.45],w*.063,4);
      if (i%3===1) sweep('cloth_red',null,[[c*.82,y-h*.02,s*.82,.06],
        [c*.8,y+h*.11,s*.8,w*.084],[c*.81,y+h*.29,s*.81,w*.081]],4);
      pointy('bark',null,[0,h*.21,0],[c*.66,0,s*.66],w*.12,5);
    }
  }
}
function realm(w,h,d) {
  if (/^rock[AB]$/.test(piece)) {
    for (const t of [0,1,2]) pillar(t===1?'brass':'stone_dark',0,t*.68,0,w*(1-.125*t),.74,d*(1-.125*t),8);
    for (const f of sides) {
      sweep('stone',null,[[f*2,1.4,0,1.53,1.45],[f*2.45,5.2,0,1.2,1.12],[f*1.68,8,0,.72,.8],[f*.13,10.3,0,.26]],6);
      pointy('brass',null,[f*2.76,5.41,0],[f*2.98,9.7,0],.5);
      pillar('brass',f*3,1.06,2,.68,1.42);
      fire(f*3,2.47,2,.49);
    }
    sweep('firetip',null,[[0,2.2,0,.02],[0,5.2,0,1.55,1.18],[0,8,0,.04]],6);
    for (const f of sides) pointy('flameheart',null,[0,5.2,f*1.18],[0,7.54,f*.26],.65);
  } else if (/^stone_/.test(piece)) {
    pillar('stone_dark',0,0,0,1.59,.66,1.15,4);
    sweep('stone',null,[[0,.55,0,1.18,.85],[0,h*.76,0,1.11,.65],[0,h+.47,0,.02,.02]],5);
    pillar('brass',0,h*.61,0,1.25,.35,.92,5);
    pointy('flameheart',null,[0,h*.72,0],[0,h+1.31,0],.53);
  } else if (piece==='cairn') {
    pillar('stone',0,0,0,1.55,1.38);
    sweep('blackiron',null,[[0,1,0,.74],[0,2.3,0,1.82],[0,2.62,0,1.81]],8);
    fire(0,2.49,0,1.1);
  } else if (/^(oak|pine)_(far_)?\d+$/.test(piece)) {
    if (piece === 'oak_3' || piece === 'pine_2') spire(0,0,h*1.16,w*.43,true);
    else grove(w,h);
  } else if (/^(flowers|bush|grass_tuft)_/.test(piece)) {
    for(let i=0;i<7;i++) {
      const a = i*2.4, x = Math.cos(a)*w,z = Math.sin(a)*d;
      const tall = h*(.71+.72*rand());
      pointy(i%3?'slag':'brass',null,[x*.33,0,z*.33],[x,tall,z],w*.26,4);
      if(i===2 && !piece.startsWith('grass')) fire(x,tall,z,w*.22);
    }
  } else if (!/down|ruin|stage[234]|broken|merlon|corpse/.test(piece)) {
    if (/cottage|house|\binn|shop|pub|barn|^hut|windmill$|tower|keep_\d|_gate$|cathedral|chapel/.test(piece)) {
      const r=Math.min(w,d)*.27;
      const fortress=/tower|gate|keep|cathedral/.test(piece);
      for (const f of sides) {
        spire(f*w*.68,d*.66,h*(fortress?1.19:.98),r,true);
        if (fortress) spire(f*w*.68,-d*.66,h*1.15,r,false);
      }
      if (!fortress) pointy('roof_lead',null,[0,h*.67,0],[0,h*1.51,0],r*1.5,5);
    } else if (/curtain|castle_wall_\d|fence_\d/.test(piece)) {
      for(let i=-2;i<=2;i++) pointy('blackiron',null,[w*i*.39,.68*h,0],[w*i*.39,h*1.14,0],Math.min(w/9,h*.09));
    }
  }
}
function regalia(height, headBounds) {
  const hero=/^(hero_|rider|add_(skel|necro))/.test(model) && rig.includes('chest');
  if (hero) {
    const h=Math.min(1.24,height/7.6), sacred=/priest|king|paladin|healer/.test(model);
    const r=sacred?'gilt':'brass', metal=sacred?'ivory':'steel';
    const t=/mage|warlock|necro|druid|priest|caster/.test(model);
    for (const f of sides) {
      sweep(metal,'chest',[[0,2.96*h,f*1.24*h,.65*h],[0,3.43*h,f*1.58*h,1.01*h],[0,4.21*h,f*1.7*h,.39*h]],6);
      pointy(r,'chest',[0,3.87*h,f*1.8*h],[-.38*h,4.87*h,f*2.3*h],.32*h);
      if (!t) pointy(r,'head',[0,5.92*h,1.14*h*f],[-.44*h,7.68*h,f*1.97*h],.43*h);
    }
    sweep(t?'cloth_main':metal,'head',[[0,h*4.28,0,1.1*h,1.39*h],[0,h*5.77,0,1.54*h,1.56*h],
      [-.28*h,h*6.68,0,1.19*h,1.15*h],[-.58*h,h*(t?8.58:7.19),0,.044]],7);
    sweep('midnight','head',[[1.38*h,h*4.62,0,.36*h,1.11*h],[1.48*h,h*5.43,0,.37*h,1.39*h]],7);
    sweep(r,'head',[[1.44*h,4.01*h,0,.12*h],[1.75*h,5.52*h,0,.21*h],[1.18*h,6.38*h,0,.07*h]],5);
    for(const f of sides) pointy('firetip','head',[1.76*h,h*5.03,h*.33*f],[1.57*h,5.3*h,h*1.15*f],.18*h,5);
  } else if (headBounds) {
    const {min,max}=headBounds, c=max.clone().lerp(min,.5), size=max.clone().sub(min);
    const w=size.z*.47,h=size.y*.46;
    if (w<.01 || h<.01) return;
    const x=c.x, y=c.y,z=c.z;
    sweep('blackiron','head',[[x,y,z,size.x*.51,w*1.1],[x,y+h*.76,z,size.x*.43,w],[x,y+h*1.16,z,.12*w]],7);
    for (const f of sides) {
      pointy('brass','head',[x,y+h*.59,z+f*w*.52],[x-w*.51,y+h*1.7,z+f*w*1.14],w*.33);
      lump('flameheart','head',max.x,y+h*.19,z+f*w*.36,.115*w,.11*h,.19*w,5);
    }
  }
}

// Keep the cut and attachment points of the lesser pieces, hammer the
// profiles into narrower facets, and paint wear into the vertex colours.
function buildMesh(source, materials, read) {
  piece=source.name;
  surfaces=new Map();
  const env=model.startsWith('env'), boss=model==='boss';
  const replace=env ? /^(rock[AB]|stone_tall|stone_short|cairn|(oak|pine)_(far_)?\d+|(flowers|bush|grass_tuft)_\d+)$/.test(piece)
    : boss && (sugar || /^(head_0_snout|horns_0_bull|back_0_shag)$/.test(piece));
  const hi=new V(-Infinity,-Infinity,-Infinity), lo=hi.clone().negate();
  const max=hi.clone(),min=lo.clone();
  for(const p of source.primitives){
    const pos=read(p.attributes.POSITION);
    for(let i=0;i<pos.length;i+=3) {
      const v=new V().fromArray(pos,i);
      hi.max(v); lo.min(v);
    }
  }
  const size=hi.clone().sub(lo), h=hi.y;
  if (!replace) for(const p of source.primitives) {
    const role=materials[p.material].name;
    const s=surface(role), at=s.p.length/3, a=p.attributes;
    const pos=read(a.POSITION), col=read(a.COLOR_0), joints=read(a.JOINTS_0), weights=read(a.WEIGHTS_0);
    const indices=read(p.indices);
    for (const i of indices) s.idx.push(i+at);
    for(let i=0;i<pos.length/3;i++){
      let [x,y,z]=pos.subarray(i*3,i*3+3);
      const t=(y-lo.y)/(size.y||1), head=joints && rig[joints[i*4]]==='head';
      const flute=Math.cos(6*Math.atan2(z,x));
      const bevel=1+flute*.035*(.6+t);
      if(realmArt){
        if(env && /roof|thatch/.test(role)){
          const eave=1+Math.pow(t-.6,2)*.61; x*=eave; z*=eave;
          y+=Math.max(0,t-.45)**2*size.y*(edition==='storm'?1.45:.57);
        } else if (boss) {
          if (/horn|claw|tooth|talon|spike/.test(role)){ z*=1.13; y+=t*t*.42; }
        } else if(head && rig.includes('chest')) {
          const v=new V(x,y,z); max.max(v); min.min(v);
        }
      } else if(sugar){
        if(env && /roof|thatch/.test(role)) y+=Math.max(0,t-.63)**2*size.y*1.33;
        if(!env && head && rig.includes('chest')){ x*=1.1; z*=1.12; }
      } else if(env) {
        if (/roof|thatch/.test(role)) {
          y+=Math.max(0,t-.64)**2*size.y*1.35;
          x*=1.02; z*=1.02;
        } else if (/wheat|hay|leaf|petal|reed|grass|bush|cabbage|fern|cotton|lily|sedge/.test(role)) {
          x+=Math.sin(3*z+y)*.097*t; y*=1.12+.13*flute; z*=bevel;
        } else {
          const r=1+.016*Math.cos(4*y+x)*Math.sin(8*z-x);
          x*=r; z*=r;
        }
      } else if (boss) {
        x*=1+t*.032; z*=bevel;
        if (role==='claw') x+=.75*(1-t);
        if (/^horn|spike|sting|tooth/.test(role)) y+=.91*t*t;
      } else {
        const cranium=head && rig.includes('chest');
        x*=cranium ? .78:bevel; z*=cranium ? .79:bevel;
        if (cranium) y=lo.y+size.y*(.13+.84*t);
        if (head) { const v=new V(x,y,z); max.max(v); min.min(v); }
      }
      s.p.push(x,y,z);
      if (joints) {
        s.joints.push(...joints.subarray(i*4,i*4+4));
        s.weights.push(...weights.subarray(i*4,i*4+4));
      }
      const wash=(.66+.34*t)*(.82+.18*rand());
      for(let c=0;c<3;c++) s.c.push(sugar ? .86+.14*t : wash*(col ? .31+.69*col[i*(col.length/(pos.length/3))+c] : 1));
    }
  }
  if(realmArt){
    const kit={sweep,lump,pointy,surface,pillar,rand,point};
    if(boss) realmArt.beast(piece,kit);
    else if(env) realmArt.world(piece,size.x*.5,h,size.z*.5,kit,replace);
    else if(Number.isFinite(max.x)) realmArt.raider(model,min,max,kit,h);
  } else if(sugar){
    const kit={sweep,lump,pointy,surface,pillar,rand,point};
    if(boss) pony(piece,kit);
    else if(replace) garden(piece,size.x*.5,h,size.z*.5,kit);
  } else if(boss) forgeBeast();
  else if(env) realm(size.x*.5,h,size.z*.5);
  else if (rig.length) regalia(h,Number.isFinite(max.x)?{min,max}:null);
  if (!surfaces.size) throw Error(piece);
  return [...surfaces.values()];
}

// Pack a fresh GLB. Only animation and inverse bind accessors are copied.
// Recalculate the normals and bounding boxes after the new geometry is in place.
const arrays={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const types={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function compile(file) {
  seed=34347;
  model=file.slice(0,-4);
  const src=fs.readFileSync(new URL(file,base)), end=20+src.readUInt32LE(12);
  const doc=JSON.parse(src.toString('utf8',20,end));
  const {accessors,bufferViews,materials}=doc;
  const data=[], cache=new Map();
  let offset=0, triangles=0;
  doc.accessors=[]; doc.bufferViews=[]; doc.materials=[];
  function read(id,raw=false) {
    if (id===undefined) return null;
    const a=accessors[id], v=bufferViews[a.bufferView];
    if(v.byteStride) throw Error('Unexpected interleaved source');
    const T=arrays[a.componentType];
    const values=new T(src.buffer,src.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*types[a.type]);
    return a.normalized && !raw ? Float32Array.from(values,x=>x/(T===Uint8Array?255:65535)) : values;
  }
  function add(typed,type,componentType,target,extra={}) {
    const bytes=Buffer.from(typed.buffer,typed.byteOffset,typed.byteLength), padding=(-bytes.length)&3;
    data.push(bytes,Buffer.alloc(padding));
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target})-1;
    offset+=bytes.length+padding;
    return doc.accessors.push({...extra,bufferView,byteOffset:0,count:typed.length/types[type],type,componentType})-1;
  }
  function keep(i){
    if(!cache.has(i)){
      const a=accessors[i];
      cache.set(i,add(read(i,true),a.type,a.componentType,undefined,a));
    }
    return cache.get(i);
  }
  for(const anim of doc.animations||[]) for(const s of anim.samplers){s.input=keep(s.input);s.output=keep(s.output);}
  for(const skin of doc.skins||[]) skin.inverseBindMatrices=keep(skin.inverseBindMatrices);
  const materialIDs=new Map();
  function material(name){
    if(materialIDs.has(name)) return materialIDs.get(name);
    const orig=materials.find(m=>m.name===name), rgb=colour(name,orig?.pbrMetallicRoughness?.baseColorFactor);
    const ember=/flameheart|window_lit|torch_glow|firetip|rune|plasma/.test(name);
    const id=doc.materials.push({ ...orig, name, doubleSided:orig?.doubleSided||false,
      pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor:0,roughnessFactor:.8},
      emissiveFactor:ember?rgb:orig?.emissiveFactor })-1;
    materialIDs.set(name,id);
    return id;
  }
  for(const [i,m] of doc.meshes.entries()){
    const node=doc.nodes.find(n=>n.mesh===i);
    rig=doc.skins?.[node.skin]?.joints.map(k=>doc.nodes[k].name)||[];
    m.primitives=buildMesh(m,materials,read).map(s=>{
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(s.p,3));
      g.setIndex(s.idx); g.computeVertexNormals(); g.computeBoundingBox();
      // Coincident faces on flat rubble can cancel at a shared vertex.
      const normal = g.attributes.normal;
      for (let v=0; v<normal.count; v++) {
        if (!normal.getX(v) && !normal.getY(v) && !normal.getZ(v)) normal.setY(v,1);
      }
      const rgba = new Uint8Array(s.p.length / 3 * 4).fill(255);
      for (let v=0; v<s.c.length; v++) rgba[v + Math.floor(v/3)] = Math.round(255*Math.min(1,s.c[v]));
      const box=g.boundingBox;
      const attributes={
        POSITION:add(g.attributes.position.array,'VEC3',5126,34962,{min:box.min.toArray(),max:box.max.toArray()}),
        NORMAL:add(g.attributes.normal.array,'VEC3',5126,34962),
        COLOR_0:add(rgba,'VEC4',5121,34962,{normalized:true}),
      };
      if (rig.length) {
        if (s.joints.length!==s.p.length*4/3) throw Error(piece);
        attributes.JOINTS_0=add(new Uint8Array(s.joints),'VEC4',5121,34962);
        attributes.WEIGHTS_0=add(new Float32Array(s.weights),'VEC4',5126,34962);
      }
      triangles+=s.idx.length/3;
      const indices=add(g.index.array,'SCALAR',g.index.array instanceof Uint16Array ? 5123:5125,34963);
      return {attributes,indices,material:material(s.name)};
    });
  }
  doc.asset.generator='The Endgame is 3D / '+editionName;
  doc.buffers=[{byteLength:offset}];
  let json=Buffer.from(JSON.stringify(doc));
  json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  const words=(...a)=>Buffer.from(new Uint32Array(a).buffer);
  const bytes=Buffer.concat([words(0x46546c67,2,28+json.length+offset,json.length,0x4e4f534a),json,words(offset,0x004e4942),...data]);
  fs.writeFileSync(new URL(file,dest),bytes);
  return triangles;
}

const files=JSON.parse(fs.readFileSync(new URL('manifest.json',base)));
const count=files.reduce((total,file)=>total+compile(file),0);
console.log(editionName+':',files.length,'GLBs,',count,'triangles across all parts and variations.');
