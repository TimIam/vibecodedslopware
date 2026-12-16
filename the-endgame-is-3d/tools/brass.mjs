// Brasswick: the steampunk edition. A woolly mammoth with a boiler on its back, clockwork woods, gas lamps and
// raiders in goggles. Same rules as realms.mjs: everything is bind-space sculpture hung on the original bones, and
// "gear_" marks equipment that Cow Skin takes off again.
const palette = {
  fur:'824c34',fur_spot:'5d3427',fur_dark:'40261f',skin:'94736a',moss:'4a7d6e',leaf:'56a08a',
  gold:'dba23c',copper:'c06a3a',iron:'484e58',ink:'17181e',scarlet:'74172a',leather:'54301f',rivet:'f0cf86',
  rune:'ffb13d',plasma:'8ff3e4',firetip:'ffd98a',flameheart:'ff6d1c',verdigris:'4c9a86',cream:'f1e2bd',
  ivory:'f2e4c4',tusk:'f2e4c4',horn:'ddc79c',eye:'ffb13d',sclera:'e6d8b4',glint:'fff3d0',muzzle:'b98a78',
  beak:'b8863a',beak_yellow:'e0ac48',bone:'dccaa2',hoof:'33302f',claw:'cfa35a',talon:'d9a348',tail_tip:'d8a660',
  tentacle:'a65a3c',wing:'8f5335',wing_bone:'d09a3c',plate:'3f6f69',plate_light:'d8a03c',club:'4a4c55',sting:'e0a73c',
  cap:'a8432f',cap_dot:'f3d38c',stem:'cdb68c',frill:'74172a',frill_stripe:'dba23c',shell:'3f7f73',shell_seam:'d39b3a',
  spike:'d9a441',tooth:'efe0c0',
  stone:'727a85',stone_dark:'3d444e',stone_light:'b0ab9c',cobble:'5c6570',brick:'8d4935',grit:'6c6a68',crack:'25262b',
  plaster:'cdb78e',painted:'2d625d',paint_teal:'2f6d67',brass:'dba23c',bronze:'b4662f',
  metal:'b3925c',metal_dark:'3b3c43',steel:'8b929c',chain:'5d6067',
  window:'6b5a3c',window_lit:'ffc25a',window_dark:'27323a',lamp_glow:'ffcb6a',torch_glow:'ffb04a',interior:'1c1714',
  wood:'704a34',wood_dark:'38251e',wood_light:'a9763f',wood_old:'5d4032',wood_rot:'4b3a30',
  roof:'5f3630',roof_slate:'3c4c5c',roof_tile:'7c322c',roof_lead:'4a9080',roof_shingle:'4d4038',thatch:'8d5a35',thatch_dark:'5d3a26',
  grass:'6f7d52',bark:'54403a',leaf_pine:'3f7f70',leaf_bush:'4d8a74',fern:'5f9078',lichen:'b78a4c',litter:'b06a3a',
  wheat:'dba848',hay:'c48c44',cabbage:'5ba48c',reed:'7f8a54',sedge:'7a7048',cotton:'e8dcc0',
  petal_white:'f1e2bd',petal_pink:'c4633c',petal_yellow:'e3b04a',flower_center:'ffb13d',
  cloth_red:'7c1a2a',cloth_blue:'245b66',cloth_green:'3d6b58',cloth_gold:'cf9a3c',cloth_cream:'ecdcb6',cloth_maroon:'5c1726',awning:'7c1a2a',
};
const sides = [-1,1], H = 'head', S = 'spine', B = 'body', TAU = Math.PI*2;
// right-handed frames: u and v span the disc, w is its axle
const AXES = { x:[[0,1,0],[0,0,1],[1,0,0]], y:[[0,0,1],[1,0,0],[0,1,0]], z:[[1,0,0],[0,1,0],[0,0,1]] };

// A closed prism from an outline [angle, radius], with hard edges, along one of the three axles.
function prism({surface,point},role,bone,[x,y,z],axis,outline,depth,bright=1) {
  const s = surface(role), [u,v,w] = AXES[axis], n = outline.length;
  const at = (i,t) => {
    const [a,r] = outline[i%n], c = Math.cos(a)*r, q = Math.sin(a)*r;
    return [x+u[0]*c+v[0]*q+w[0]*t, y+u[1]*c+v[1]*q+w[1]*t, z+u[2]*c+v[2]*q+w[2]*t];
  };
  for (const f of sides) {
    const t = f*depth/2, mid = point(s,[x+w[0]*t,y+w[1]*t,z+w[2]*t],bone,bright*.8), rim = outline.map((_,i)=>point(s,at(i,t),bone,bright));
    for (let i=0;i<n;i++) f>0 ? s.idx.push(mid,rim[i],rim[(i+1)%n]) : s.idx.push(mid,rim[(i+1)%n],rim[i]);
  }
  for (let i=0;i<n;i++) {
    const a = point(s,at(i,-depth/2),bone,bright*.62), b = point(s,at(i+1,-depth/2),bone,bright*.62);
    const c = point(s,at(i+1,depth/2),bone,bright*.78), d = point(s,at(i,depth/2),bone,bright*.78);
    s.idx.push(a,b,c,a,c,d);
  }
}
const round = (r,n=16) => Array.from({length:n},(_,i)=>[i/n*TAU,r]);
const toothed = (r,teeth,bite=.16) => Array.from({length:teeth*4},(_,i)=>{
  const tooth = Math.floor(i/4), k = i%4;
  return [(tooth+[.06,.2,.5,.64][k])/teeth*TAU+.0, k===1||k===2 ? r : r*(1-bite)];
});
const disc = (kit,role,bone,c,axis,r,depth,n) => prism(kit,role,bone,c,axis,round(r,n),depth);
// A cogwheel: teeth, a dark well on the faces that show, spokes and a hub.
function cog(kit,role,bone,c,axis,r,{teeth=10,depth=.5,well='ink',hub='copper',spokes=4,pre='',faces=sides}={}) {
  prism(kit,pre+role,bone,c,axis,toothed(r,teeth),depth);
  if (!spokes) return;
  const [u,v,w] = AXES[axis];
  for (const f of faces) {
    const off = t => c.map((q,i)=>q+w[i]*f*t);
    disc(kit,pre+well,bone,off(depth*.5+.02*r),axis,r*.62,.04*r,14);
    for (let k=0;k<spokes;k++) {
      const a = k/spokes*TAU+.4, p = off(depth*.5+.06*r), e = p.map((q,i)=>q+(u[i]*Math.cos(a)+v[i]*Math.sin(a))*r*.64);
      kit.sweep(pre+role,bone,[[...p,r*.1],[...e,r*.1]],4);
    }
    disc(kit,pre+hub,bone,off(depth*.5+.09*r),axis,r*.24,.2*r,10);
  }
}
// A lit dial with a pair of hands: a clock on a tower, a pressure gauge on a pipe.
function dial(kit,bone,c,axis,f,r,{pre='',face='window_lit',rim='gold',hands=[2.1,.7]}={}) {
  const [u,v,w] = AXES[axis], off = t => c.map((q,i)=>q+w[i]*f*t);
  disc(kit,pre+rim,bone,off(0),axis,r,.3*r,18);
  disc(kit,pre+face,bone,off(.17*r),axis,r*.84,.08*r,18);
  hands.forEach((a,j)=>{
    const p = off(.25*r), e = p.map((q,i)=>q+(u[i]*Math.cos(a)+v[i]*Math.sin(a))*r*(j?.48:.7));
    kit.sweep(pre+'ink',bone,[[...p,r*.08],[...e,r*.05]],4);
  });
  for (let k=0;k<(r>1?12:0);k++) {
    const a = k/12*TAU, p = off(.22*r).map((q,i)=>q+(u[i]*Math.cos(a)+v[i]*Math.sin(a))*r*.72);
    disc(kit,pre+'ink',bone,p,axis,r*.055,.05*r,5);
  }
}
// rings every so often along a path, as on a flexible steam hose
function hose({sweep},roles,bone,path,overlap=1.1) {
  for (let i=0;i<path.length-1;i++) {
    const [ax,ay,az,ar] = path[i], [bx,by,bz,br] = path[i+1];
    const at = (t,k) => [ax+(bx-ax)*t,ay+(by-ay)*t,az+(bz-az)*t,(ar+(br-ar)*t)*k];
    sweep(roles[i%roles.length],bone,[at(-.06,overlap*.94),at(.12,overlap*1.1),at(.6,overlap*1.04),at(1.02,overlap*.9)],12);
  }
}
// samples a smooth curve through control points [x,y,z,r]
function curve(points,n) {
  const out = [], last = points.length-1;
  for (let i=0;i<=n;i++) {
    const t = i/n*last, k = Math.min(last-1,Math.floor(t)), f = t-k;
    const p = j => points[Math.max(0,Math.min(last,j))];
    out.push([0,1,2,3].map(c=>{
      const [a,b,d,e] = [p(k-1)[c],p(k)[c],p(k+1)[c],p(k+2)[c]];
      return .5*(2*b+(d-a)*f+(2*a-5*b+4*d-e)*f*f+(3*b-a-3*d+e)*f*f*f);
    }));
  }
  return out;
}

// the battered silk hat every version of the boss insists on
function topHat(kit,bone,x,y,z,r,{pre='',lean=[-.2,.3],band='scarlet'}={}) {
  const at = (t,k) => [x+lean[0]*t*r,y+t*r,z+lean[1]*t*r,k*r], {sweep} = kit;
  sweep(pre+'ink',bone,[at(0,1.62),at(.1,1.7),at(.2,1.62)],18);
  sweep(pre+'ink',bone,[at(.1,1),at(.9,.94),at(1.75,1.1),at(1.88,1.06)],16);
  sweep(pre+band,bone,[at(.2,1.05),at(.62,1.02)],16);
}

function mammoth(piece,kit) {
  const {sweep,lump,pointy} = kit, [part,slot] = piece.split('_'), base = slot==='0';
  if (part==='head') {
    if (base) {
      // a tall domed skull, the brow hanging over small tired eyes
      lump('fur',H,9.4,10.9,0,5.1,5.2,5.1,18);
      lump('fur_spot',H,8.3,14.2,0,3.2,2.7,3.1,14);
      sweep('fur',H,[[10.4,12,0,3.7,3.6],[12.8,11.1,0,3.3,3],[14.7,9.8,0,2.6,2.3]],14);
      lump('fur','jaw',12.6,6,0,3,1.15,2.25,12);
      lump('ink','jaw',13.6,6.75,0,1.75,.45,1.55,10);
      for (let j=-2;j<=2;j++) pointy(j%2?'fur_spot':'fur','jaw',[11.7,5.6,j*.82],[11.2,2.5+Math.abs(j)*.55,j*.95],.95);
      for (let j=-2;j<=2;j++) sweep(j%2?'fur':'fur_spot',H,[[8.4,15.6,j*.9,1.1],[10.6,16-Math.abs(j)*.3,j*1.15,1],[13.2,13.4-Math.abs(j)*.4,j*1.35,.04]],7);
      for (const f of sides) {
        // eyes, half shut
        lump('sclera',H,12.9,11.05,f*3.06,.86,.78,.78,10);
        lump('ink',H,13.48,10.95,f*3.3,.42,.46,.46,8);
        sweep('fur_spot',H,[[13.9,11.5,f*1.5,.42],[13.5,12.05,f*3.1,.9],[11.9,12.1,f*4.5,.5]],8);
        // ears like saddlebags
        sweep('fur',H,[[8.4,13.4,f*4.1,1.2,.8],[7.4,13,f*6.4,2.3,.62],[6.6,10.4,f*7.9,2.6,.5],[6.2,7.6,f*7.9,1.7,.4],[6.2,5.8,f*7.4,.1]],10);
        sweep('skin',H,[[7.9,12.5,f*6.5,1.3,.4],[7.3,10.4,f*7.9,1.7,.42],[6.9,8.2,f*8.1,.9,.3]],8);
        for (let j=0;j<5;j++) {
          const x = 13-j*1.25;
          sweep(j%2?'fur_spot':'fur',H,[[x,9.6,f*3.3,1.35],[x-.5,7.2,f*4.2,1.25],[x-1.3,4.2-(j%2)*.8,f*4.5,.04]],7);
        }
      }
      // The trunk. Bare it is fur; dressed it is a jointed steam pipe with a nozzle, and the breath comes out of it
      // (boss3d.js TRUNK_TIP).
      const trunk = curve([[14.1,9.8,0,2.35],[16.5,8.3,0,1.85],[18.1,5.9,0,1.5],[19.7,4.3,0,1.26],[21.6,4.5,0,1.08],[22.7,6.2,0,.96]],11);
      sweep('fur',H,trunk.map(([x,y,z,r])=>[x,y,z,r*.97]),12);
      lump('skin',H,22.78,6.35,0,.8,.45,.8,10);
      hose(kit,['gear_gold','gear_copper'],H,trunk.slice(2));
      const tip = trunk.at(-1), [tx,ty] = tip;
      sweep('gear_iron',H,[[tx-.1,ty-.15,0,1.2],[tx+.25,ty+.55,0,1.32],[tx+.55,ty+1.05,0,1.62]],14);
      sweep('gear_flameheart',H,[[tx+.52,ty+.98,0,1.2],[tx+.6,ty+1.12,0,1.12]],14);
      // monocle on the right eye, with its chain
      disc(kit,'gear_gold',H,[13.6,11.1,4.25],'z',1.72,.75,20);
      disc(kit,'gear_rune',H,[13.6,11.1,4.65],'z',1.32,.2,18);
      disc(kit,'gear_firetip',H,[13.25,11.55,4.79],'z',.38,.06,10);
      sweep('gear_gold',H,[[12.4,9.9,4.6,.13],[10.8,7.8,5.2,.13],[8.6,7.6,6,.13],[7.2,9.4,6.6,.13]],5);
      // headstall
      for (const f of sides) sweep('gear_leather',H,[[14.6,11.1,f*1.7,.34],[12.4,13.3,f*3.3,.42],[9.4,14.6,f*3.9,.42],[7,13.9,f*4.3,.42]],6);
      topHat(kit,H,8.7,16.2,0,2.05,{pre:'gear_'});
      cog(kit,'gold',H,[8.3,17.5,2.52],'z',.95,{pre:'gear_',teeth:8,depth:.3,spokes:0});
      disc(kit,'gear_rune',H,[8.3,17.5,2.74],'z',.38,.16,10);
    } else if (slot!=='5') {
      topHat(kit,H,8.6,13.2,0,1.75,{pre:'gear_'});
      cog(kit,'gold',H,[8.3,14.3,2.14],'z',.8,{pre:'gear_',teeth:8,depth:.3,spokes:0});
      for (const f of sides) sweep('gear_leather',H,[[8.8,13.3,f*1.6,.3],[9,11.6,f*4.4,.36],[8.8,8.6,f*5.3,.36]],6);
    }
  } else if (part==='horns' && base) {
    for (const f of sides) {
      const tusk = curve([[13.2,8.3,f*2.5,1.25],[15.6,6.2,f*4.3,1.2],[18.6,5,f*5.9,1.08],[21.6,6,f*6.2,.86],[23.6,8.8,f*5.1,.56],[23.9,11.6,f*3.6,.03]],15);
      sweep('ivory',H,tusk,11);
      for (const [a,k] of [[2,1.24],[3,1.2],[8,1.22]]) sweep(a===3?'gear_copper':'gear_gold',H,[tusk[a],tusk[a+1]].map(([x,y,z,r],i)=>[x,y,z,r*(k-i*.05)]),12);
    }
  } else if (part==='back') {
    if (base) {
      // the coat under the boiler, down to the knees
      lump('fur',S,2.6,12.2,0,4.9,3.7,5.4,14);
      for (const f of sides) {
        for (let k=0;k<5;k++) { const x = 3.4-3*k; sweep('fur',x>0?S:B,[[x,12.2,f*2.2,2.5],[x-.3,11.4,f*4.8,2.5],[x-.6,8.6,f*5.7,2]],8); }
        for (let k=0;k<14;k++) {
          // two layers of long locks, the upper ones shorter
          const x = 4.6-1.07*k, b = x>0?S:B, under = k%2, drop = (k*7%5)*.34;
          sweep(under?'fur_spot':'fur',b,[[x,under?10.4:12.4,f*(under?5.2:4.2),1.1,.9],[x-.3,under?8.2:10.2,f*(under?6.5:6.5),1.2,.7],
            [x-.8,under?5.4:7.4,f*(under?6.9:7),.85,.5],[x-1.5,under?2.2+drop:4.6+drop,f*(under?6.7:6.9),.03]],6);
        }
      }
      // a riveted locomotive boiler, strapped on lengthways
      const bx0 = -7.6, bx1 = 2.1, by = 14.7, R = 2.95;
      sweep('gear_copper',B,[[bx0-.9,by,0,.5],[bx0-.6,by,0,R*.62],[bx0,by,0,R*.94],[bx0+.4,by,0,R],[bx1-.4,by,0,R],[bx1,by,0,R*.94],[bx1+.6,by,0,R*.62],[bx1+.9,by,0,.5]],20);
      for (const x of [bx0+.5,-4.6,-.9,bx1-.5]) {
        sweep('gear_gold',B,[[x-.32,by,0,R*1.05],[x+.32,by,0,R*1.05]],20);
        for (let k=0;k<9;k++) { const a = -.5+k*.52; lump('gear_rivet',B,x,by+Math.sin(a)*R*1.07,Math.cos(a)*R*1.07,.17,.17,.17,5); }
      }
      disc(kit,'gear_iron',B,[bx1+.95,by,0],'x',1.35,.5,14);
      disc(kit,'gear_rune',B,[bx1+1.25,by,0],'x',.98,.2,14);
      disc(kit,'gear_iron',B,[bx0-.95,by,0],'x',1.7,.5,14);
      disc(kit,'gear_flameheart',B,[bx0-1.25,by,0],'x',1.3,.2,14);
      for (const k of [-1,0,1]) sweep('gear_iron',B,[[bx0-1.42,by-1.3,k*.62,.12],[bx0-1.42,by+1.3,k*.62,.12]],4);
      for (const f of sides) {
        // fire doors on the flanks
        disc(kit,'gear_iron',B,[-2.75,by+.25,f*(R+.12)],'z',1.65,.5,18);
        disc(kit,'gear_flameheart',B,[-2.75,by+.25,f*(R+.4)],'z',1.22,.14,16);
        for (const k of [-1,0,1]) sweep('gear_iron',B,[[-2.75+k*.6,by-.9,f*(R+.52),.13],[-2.75+k*.6,by+1.4,f*(R+.52),.13]],4);
        // steam lines from the boiler to the shoulder
        sweep('gear_gold',B,[[.9,by+.4,f*2.8,.42],[2.3,by-.4,f*4.2,.42],[2.5,by-3,f*5.6,.42]],8);
        sweep('gear_copper',B,[[-6.4,by-.4,f*2.7,.48],[-7.4,by-1.2,f*4.6,.48],[-7.3,by-4.4,f*6.6,.48],[-9.3,by-5.6,f*6.8,.48],[-10.9,by-5,f*6.9,.62]],8);
        // smokestacks
        const x = -6.1, z = f*1.55;
        sweep('gear_iron',B,[[x,by+2.2,z,1.02],[x-.35,by+6.6,z*1.16,.9]],12);
        sweep('gear_gold',B,[[x-.06,by+3.2,z*1.02,1.18],[x-.1,by+3.7,z*1.04,1.16]],12);
        sweep('gear_gold',B,[[x-.32,by+6.2,z*1.15,.98],[x-.4,by+6.9,z*1.17,1.42],[x-.46,by+7.5,z*1.19,1.5]],14);
        disc(kit,'gear_flameheart',B,[x-.46,by+7.55,z*1.19],'y',1.12,.06,12);
      }
      // whistle and pressure gauge up front
      sweep('gear_gold',B,[[.5,by+2.6,0,.5],[.5,by+3.9,0,.42],[.5,by+4.1,0,.7],[.5,by+5.2,0,.6],[.5,by+5.4,0,.1]],10);
      for (const f of sides) dial(kit,B,[-.2,by+2.6,f*1.55],'z',f,.95,{pre:'gear_',face:'cream',hands:[.7]});
      // saddle blanket
      for (const f of sides) {
        sweep('gear_scarlet',B,[[-2.8,12.6,f*4.6,3.1,.5],[-2.9,10,f*6.9,3.2,.45],[-3,6.2,f*7.7,3.1,.35]],4,0,Math.PI/4);
        sweep('gear_gold',B,[[-3,6.4,f*7.75,3.25,.42],[-3,5.5,f*7.8,3.2,.4]],4,0,Math.PI/4);
      }
    }
    for (const f of sides) {
      // shoulder plate and the drive train on it
      const x = 2.2;
      sweep('gear_copper',S,[[x,7.4,f*6.1,3.6,2.5],[x,8.4,f*6.2,4,3],[x,11.4,f*5.9,3.6,2.7],[x-.2,13.6,f*4.9,1.9,1.6]],12);
      sweep('gear_gold',S,[[x,7,f*6.1,3.8,2.7],[x,7.7,f*6.15,4.05,2.95]],12);
      cog(kit,'gold',S,[x,10.2,f*9.15],'z',3.05,{pre:'gear_',teeth:12,depth:.62,spokes:5,faces:[f]});
      cog(kit,'verdigris',S,[x-3.9,12.2,f*8.35],'z',1.72,{pre:'gear_',teeth:9,depth:.55,spokes:4,faces:[f]});
      disc(kit,'gear_rune',S,[x,10.2,f*10.06],'z',.46,.24,10);
      sweep('gear_iron',S,[[x-3.9,12.2,f*5.4,.55],[x-3.9,12.2,f*8.1,.5]],8);
    }
  } else if (part==='legs' && +slot<3) {
    for (const f of sides) for (const front of [true,false]) {
      const x = front?4.35:-5.6, z = f*4.1, bone = 'leg_'+(front?'F':'B')+(f<0?'L':'R')+'_low';
      sweep('gear_copper',bone,[[x,1.5,z,2.1],[x-.1,3.9,z,2.25]],12);
      for (const y of [1.35,3.6]) sweep('gear_gold',bone,[[x,y,z,2.32],[x,y+.55,z,2.34]],12);
      cog(kit,'gold',bone,[x,2.75,z+f*2.3],'z',1.15,{pre:'gear_',teeth:8,depth:.34,spokes:0});
      disc(kit,'gear_iron',bone,[x,2.75,z+f*2.52],'z',.5,.2,8);
    }
  } else if (part==='tail') {
    sweep('gear_copper','tail2',[[-10.7,10,0,1.36],[-11.3,10,0,1.4]],10);
    sweep('gear_gold','tail2',[[-11.5,10,0,1.5],[-12,10,0,1.5]],10);
    if (base) cog(kit,'gold','tail3',[-14.6,9.5,0],'z',2.15,{pre:'gear_',teeth:10,depth:.7,spokes:4});
  }
}

// a smokestack with a corbelled crown and a live coal in its throat
function stack(kit,x,y,z,r,h,role='brick') {
  const {sweep,pillar} = kit;
  pillar('stone_dark',x,y,z,r*1.35,h*.07,r*1.35,10);
  sweep(role,null,[[x,y+h*.06,z,r*1.12],[x,y+h*.9,z,r*.82]],10);
  for (const t of [.34,.62]) pillar('iron',x,y+h*t,z,r*(1.2-.32*t),h*.03,undefined,10);
  sweep(role,null,[[x,y+h*.88,z,r*.88],[x,y+h*.94,z,r*1.18],[x,y+h,z,r*1.2]],10);
  disc(kit,'flameheart',null,[x,y+h+.02,z],'y',r*.9,.06,9);
}

const HOUSE = /^(cottage|inn|wl_cottage|wl_house|wl_barn|barn|hut|city_(house|shop|pub)_[nw]|city_(house)|city_inn|city_chapel|wl_watch)(_\w)?(_\d)?$/;
function clockwork(piece,w,h,d,kit,replace) {
  const {sweep,lump,pillar,pointy,rand} = kit;
  if (!replace) {
    if (HOUSE.test(piece)) {
      // Chimneys through the roof, and the gears that drive whatever is inside.
      const r = Math.min(1.5,Math.min(w,d)*.15), n = w>15?3:2;
      for (let i=0;i<n;i++) {
        const x = w*(.5-i*(n>2?.42:.92)), z = -d*.3, y = h*.5;
        stack(kit,x,y,z,r*(1-.12*i),h*(.74-.11*i),i%2?'copper':'brick');
      }
      // (a pair of them on the first chimney, up over the ridge where the streets can see them)
      const k = Math.min(w,h)*.17;
      for (const f of sides) {
        cog(kit,'gold',null,[w*.5,h*1.04,-d*.3+f*(r+.35)],'z',k,{teeth:10,depth:.5,faces:[f]});
        cog(kit,'verdigris',null,[w*.5-k*1.42,h*1.04+k*.62,-d*.3+f*(r+.35)],'z',k*.66,{teeth:8,depth:.5,faces:[f]});
        // a standpipe up the corner
        sweep('copper',null,[[w*.84*f,0,d*.8,.34],[w*.84*f,h*.4,d*.8,.34],[w*.84*f,h*.47,d*.6,.34],[w*.84*f,h*.47,d*.3,.34]],7);
        pillar('gold',w*.84*f,h*.14,d*.8,.5,.5); pillar('gold',w*.84*f,h*.32,d*.8,.5,.5);
      }
    } else if (/^castle_tower_(flat|flat40|cone|banner|donjon)$|^wl_tower(_banner)?$/.test(piece)) {
      // the keep is one big engine: driving wheels on the face that looks down the road
      const z = piece.startsWith('wl')? d*2.02 : d*.92, r = w*.36;
      if (!piece.startsWith('wl')) {
        // (either side of where the banner hangs)
        for (const [x,y,q,role] of [[-.56,.34,r*.86,'gold'],[.56,.46,r*.64,'copper'],[.5,.46-r*1.14/h,r*.42,'verdigris']]) {
          cog(kit,role,null,[x*w,y*h,z*.9],'z',q,{teeth:12,depth:1,spokes:5,faces:[1]});
          sweep('iron',null,[[x*w,y*h,z*.55,q*.16],[x*w,y*h,z*.9,q*.16]],6);
        }
        if (/cone|donjon/.test(piece)) dial(kit,null,[0,h*.55,z*.98],'z',1,w*.25);
      }
    }
    return;
  }
  if (/^rock/.test(piece)) {
    pillar('stone_dark',0,0,0,4.5,.9,4.5,8); pillar('iron',0,.9,0,3.9,.5,3.9,8);
    if (piece==='rockA') {
      // the town clock
      sweep('brick',null,[[0,1.3,0,3.1],[0,4.6,0,2.7]],8,0,Math.PI/8);
      pillar('gold',0,4.5,0,3,.55,3,8);
      for (const f of sides) for (const e of sides) sweep('copper',null,[[f*1.5,5,e*1.5,.36],[f*1.5,9.4,e*1.5,.36]],8);
      sweep('iron',null,[[0,5,0,.8],[0,9.4,0,.8]],8);
      cog(kit,'gold',null,[0,7.2,0],'y',2.5,{teeth:12,depth:.5,spokes:0});
      sweep('wood_dark',null,[[0,9.2,0,3.5],[0,14.8,0,3.5]],4,0,Math.PI/4);
      for (const y of [9.1,14.5]) sweep('gold',null,[[0,y,0,3.85],[0,y+.6,0,3.85]],4,0,Math.PI/4);
      for (const f of sides) { dial(kit,null,[0,12,f*2.6],'z',f,2.15); dial(kit,null,[f*2.6,12,0],'x',f,2.15); }
      sweep('roof_lead',null,[[0,15,0,4.1],[0,16.2,0,2.6],[0,18.6,0,.3]],4,0,Math.PI/4);
      pointy('gold',null,[0,18.2,0],[0,20.4,0],.34); lump('gold',null,0,18.7,0,.55,.55,.55,8);
    } else {
      // the pumping engine: an upright boiler, its flywheel and a chimney
      sweep('copper',null,[[0,1.3,0,2.9],[0,2,0,3.05],[0,8.2,0,3.05],[0,10,0,2.1],[0,10.8,0,.7]],16);
      for (const y of [2.2,5,7.8]) sweep('gold',null,[[0,y,0,3.22],[0,y+.5,0,3.22]],16);
      for (const f of sides) {
        disc(kit,'iron',null,[0,3.9,f*3],'z',1.15,.5,14); disc(kit,'flameheart',null,[0,3.9,f*3.3],'z',.85,.12,12);
        for (const k of [-1,0,1]) sweep('iron',null,[[k*.42,3.1,f*3.42,.1],[k*.42,4.7,f*3.42,.1]],4);
        dial(kit,null,[0,6.7,f*3.05],'z',f,1.05,{face:'cream',hands:[.8]});
      }
      cog(kit,'gold',null,[3.9,6.1,0],'x',3.3,{teeth:14,depth:.7,spokes:6});
      sweep('iron',null,[[2,6.1,0,.45],[4.9,6.1,0,.45]],8);
      stack(kit,-2.5,1.2,-1.9,.95,15);
    }
  } else if (/^stone_tall/.test(piece)) {
    // gas lamp
    pillar('iron',0,0,0,.95,.8,.95,8); pillar('gold',0,.8,0,.62,.3,.62,8);
    sweep('iron',null,[[0,1,0,.36],[0,5.9,0,.26]],8);
    sweep('gold',null,[[-1,5.2,0,.12],[1,5.2,0,.12]],5);
    sweep('window_lit',null,[[0,6,0,.62],[0,7.6,0,.92]],4,0,Math.PI/4);
    for (const f of sides) for (const e of sides) sweep('iron',null,[[f*.45,5.95,e*.45,.09],[f*.68,7.65,e*.68,.09]],4);
    sweep('iron',null,[[0,5.8,0,.8],[0,6.05,0,.8]],4,0,Math.PI/4);
    sweep('roof_lead',null,[[0,7.6,0,1.2],[0,8.2,0,.7],[0,8.9,0,.05]],4,0,Math.PI/4);
  } else if (/^stone_short/.test(piece)) {
    // standpipe with a valve wheel
    pillar('stone_dark',0,0,0,.95,.5,.95,8);
    sweep('copper',null,[[0,.4,0,.56],[0,3.5,0,.5]],10);
    for (const y of [.7,2.9]) pillar('gold',0,y,0,.76,.36,.76,10);
    sweep('copper',null,[[0,2.1,0,.4],[1.1,2.1,0,.4],[1.35,1.5,0,.4],[1.35,.2,0,.4]],8);
    sweep('iron',null,[[0,3.4,0,.15],[0,4.3,0,.15]],6);
    cog(kit,'scarlet',null,[0,4.3,0],'y',1.05,{teeth:8,depth:.24,spokes:0});
    dial(kit,null,[0,1.8,.52],'z',1,.58,{face:'cream',hands:[.9]});
  } else if (piece==='cairn') {
    // a heap of spare gears
    cog(kit,'iron',null,[0,.35,0],'y',2.05,{teeth:12,depth:.7,spokes:0});
    cog(kit,'copper',null,[.25,1,.1],'y',1.6,{teeth:10,depth:.6,spokes:0});
    cog(kit,'gold',null,[-.1,2.35,.2],'z',1.45,{teeth:10,depth:.5});
    cog(kit,'verdigris',null,[1,1.75,-.6],'x',.9,{teeth:8,depth:.4,spokes:0});
  } else if (/^(oak|pine)/.test(piece)) {
    const far = piece.includes('far'), i = +piece.split('_').pop(), pine = piece.startsWith('pine');
    if (pine && i===2) {
      // factory chimney
      stack(kit,0,-.2,0,Math.min(2.4,w*.28),h*1.18);
      if (!far) {
        pillar('iron',0,h*.8,0,Math.min(2.4,w*.28)*1.5,.35,undefined,10);
        cog(kit,'gold',null,[0,h*.3,Math.min(2.4,w*.28)*1.2],'z',2.3,{teeth:10,depth:.5,faces:[1]});
      }
    } else if (pine) {
      // a clockwork fir: gears on one shaft, smaller and smaller
      const n = far?4:5, R = Math.min(w,7.4)*.9;
      sweep('iron',null,[[0,-.3,0,R*.17],[0,h*.96,0,R*.06]],8);
      for (let j=0;j<n;j++) {
        const t = j/n, y = h*(.17+t*.8), r = R*(1-t*.84);
        prism(kit,j%2?'gold':i===3?'copper':'verdigris',null,[0,y,0],'y',toothed(r,Math.max(7,(far?9:12)-j),.2).map(([a,q])=>[a+j*.31,q]),h*.035,.8+.2*rand());
        if (!far) sweep(j%2?'copper':'gold',null,[[0,y,0,r*.34],[0,y+h*.05,0,r*.2]],8);
      }
      pointy('gold',null,[0,h*.93,0],[0,h*1.09,0],R*.1);
      lump('rune',null,0,h*.97,0,R*.12,R*.12,R*.12,7);
    } else {
      // a copper oak: pipes for boughs, hammered leaf gone green
      const trunk = Math.min(1.5,w*.17);
      sweep('copper',null,[[0,-.4,0,trunk*1.5],[0,h*.12,0,trunk],[0,h*.5,0,trunk*.85]],9);
      pillar('gold',0,h*.1,0,trunk*1.35,h*.03,undefined,9); pillar('gold',0,h*.34,0,trunk*1.25,h*.03,undefined,9);
      const boughs = far?4:6;
      for (let j=0;j<boughs;j++) {
        const a = j*2.4+i, q = w*(j?.56:.06), x = Math.cos(a)*q, z = Math.sin(a)*q, y = h*(.6+(j?(j%3)*.1:.28));
        sweep('copper',null,[[0,h*.4,0,trunk*.6],[x*.7,h*.46,z*.7,trunk*.5],[x,y,z,trunk*.36]],6);
        if (j%3===2 && !far) cog(kit,'gold',null,[x,y+h*.04,z],'y',w*.4,{teeth:10,depth:h*.035,spokes:0});
        else lump(['leaf','verdigris','leaf_bush'][j%3],null,x,y+h*.04,z,w*.44,h*.15,w*.44,7);
      }
      if (!far) lump('rune',null,0,h*1.06,0,.5,.5,.5,7);
    }
  } else if (/^bush/.test(piece)) {
    for (let j=0;j<3;j++) {
      const a = j*2.1+w, x = Math.cos(a)*w*.5, z = Math.sin(a)*d*.5, y = h*(.5+rand()*.5);
      sweep(j?'copper':'gold',null,[[x,0,z,.26],[x,y,z,.26],[x+.5,y+.35,z,.26],[x+.9,y,z,.3]],6);
    }
    lump('leaf_bush',null,0,h*.2,0,w*.62,h*.36,d*.62,7);
  } else if (/^flowers/.test(piece)) {
    // clockwork daisies
    for (let j=-1;j<=1;j++) {
      const x = j*w*.6, z = (j?-.3:.5)*d, y = h*(1+.35*rand());
      sweep('verdigris',null,[[x,0,z,.07],[x,y,z,.05]],4);
      prism(kit,['petal_pink','gold','petal_white'][j+1],null,[x,y,z],'y',toothed(.5,6,.4),.1);
      lump('rune',null,x,y+.1,z,.16,.12,.16,5);
    }
  } else for (const f of [-1,0,1]) pointy(f?'grass':'gold',null,[0,0,0],[w*f,h*(1+rand()*.4),d*f],w*.16,4);
}

// Every raider got the memo about the dress code.
function inventor(model,min,max,kit,height) {
  const {sweep,lump} = kit;
  const person = /^(hero_|rider|add_(skel|necro))/.test(model);
  const h = person ? Math.min(1.24,height/7.6) : 0;
  const z = person ? 0 : (min.z+max.z)/2, x = person ? 0 : (min.x+max.x)/2;
  const r = person ? 1.5*h : Math.min((max.z-min.z)*.5,(max.x-min.x)*.5);
  // (the band the goggles sit on: the forehead, just over the eyes)
  const y = person ? 6.02*h : min.y+(max.y-min.y)*.68;
  if (!(r>.01)) return;
  const crown = /king/.test(model), hat = /mage|warlock|necro|priest|caster|healer|city_folk/.test(model), tank = /warrior|paladin|tank|guard/.test(model);
  if (tank) {
    // brass diving helmet, the little window open
    sweep('gold',H,[[x-.2*r,y-.35*r,z,r*1.12],[x-.2*r,y+.25*r,z,r*1.15],[x-.2*r,y+.78*r,z,r*.82],[x-.2*r,y+1.02*r,z,r*.3]],12);
    sweep('copper',H,[[x-.2*r,y-.42*r,z,r*1.2],[x-.2*r,y-.18*r,z,r*1.2]],12);
    lump('copper',H,x-.2*r,y+1.1*r,z,r*.26,r*.22,r*.26,8);
  } else if (!crown && !hat) {
    sweep('leather',H,[[x-.14*r,y-.25*r,z,r*1.07],[x-.16*r,y+.3*r,z,r*1.02],[x-.2*r,y+.72*r,z,r*.6],[x-.2*r,y+.82*r,z,r*.1]],11);
    for (const f of sides) sweep('leather',H,[[x-.1*r,y-.1*r,z+f*r*1.02,r*.34,r*.14],[x-.05*r,y-.95*r,z+f*r*.98,r*.2,r*.1]],7);
  } else if (hat) topHat(kit,H,x-.15*r,y+.18*r,z,r*.82,{lean:[-.12,.1],band:/warlock|necro/.test(model)?'verdigris':'scarlet'});
  // goggles, pushed up
  sweep('ink',H,[[x-.05*r,y-.12*r,z,r*1.1],[x-.05*r,y+.1*r,z,r*1.1]],12);
  for (const f of sides) {
    disc(kit,'gold',H,[x+1.02*r,y,z+f*r*.4],'x',.37*r,.3*r,10);
    disc(kit,'rune',H,[x+1.19*r,y,z+f*r*.4],'x',.26*r,.06*r,9);
  }
}

export const brass = { name:'Brasswick',palette,shade:'5d6a70',beast:mammoth,world:clockwork,raider:inventor };
