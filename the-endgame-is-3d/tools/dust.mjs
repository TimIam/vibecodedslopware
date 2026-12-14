const palette = {
  fur:'684030',fur_spot:'4e3229',skin:'957364',moss:'503727',leaf:'88553a',peak:'bd9364',
  iron:'56483a',gold:'f1b427',ink:'1d1c19',rust:'ac4c25',rubber:'201f1e',glass:'66877a',rune:'b4ff28',
  mane:'553123',russet:'3c261d',ivory:'edd097',horn:'dbc698',tusk:'fae5bf',beak:'956049',beak_yellow:'ffc742',
  eye:'a0ee23',sclera:'201918',glint:'deff76',bone:'c8ad7c',hoof:'34261e',claw:'fcdf9d',tail_tip:'432820',
  tentacle:'9a7043',leather:'5d392d',wing:'895043',wing_bone:'392922',plate:'596250',plate_light:'bfc5b6',
  cap:'d7762f',cap_dot:'dbff3d',frill:'b69e58',frill_stripe:'45362a',shell:'394a41',shell_seam:'be8734',
  cloth_red:'aa3f27',metal:'928771',metal_dark:'373934',stone:'93836d',stone_dark:'554d42',stone_light:'cab491',
  window:'40362b',window_lit:'ffdf79',wood:'826046',wood_dark:'352c24',wood_light:'d6aa68',brick:'894933',
  plaster:'c7b697',roof_slate:'46605a',roof_shingle:'785b39',roof_tile:'9f4528',roof_lead:'45504a',
  grass:'b29657',bark:'493628',leaf_pine:'635631',pine_tip:'85763a',leaf_bush:'7b6536',fern:'988956',
  wheat:'b59051',hay:'d9a966',thatch:'af7b48',petal_white:'dad2aa',petal_pink:'8dae4a',petal_yellow:'bb9224',
};
const sides = [-1,1], H = 'head', S = 'spine', B = 'body';

function bison(piece,{sweep,lump,pointy}) {
  const [part,slot] = piece.split('_');
  const base = slot === '0';
  if (part === 'head') {
    if (base) {
      lump('fur',H,9.7,10.4,0,5.5,5.6,5.8,14);
      lump('russet',H,13.1,8.6,0,3.4,2.4,3.3,12);
      lump('fur','jaw',13,6.3,0,3.1,1,2.76);
      lump('ink',H,15.7,8.27,0,1.27,1.23,2.51);
      for (let j=-3;j<=3;j++) {
        const x = 15-Math.abs(j)*.39;
        pointy(j%2?'fur':'mane',H,[x-2.5,14,j*1.21],[x,10.9+(j%2)*.52,j*1.35],1.79);
        pointy('mane','jaw',[11,6.5,j*.72],[10.67,2.32+.39*Math.abs(j),j*.91],1);
      }
      for (const f of sides) {
        lump('sclera',H,14.1,10.67,f*3.21,1.19,1.04,1.24);
        lump('rune',H,14.81,10.58,f*3.56,.56,.46,.71);
        pointy('russet',H,[13.32,12.45,f*4.56],[15.61,10.89,f*2.23],1.17);
        pointy('fur',H,[8,11,f*4.5],[6,12,f*8],1.44);
        for (let j=0;j<5;j++) {
          pointy(j%2?'mane':'fur',H,[7+j*1.38,11,f*4],[4+j*1.67,3+(j%3),f*5.63],2.01);
        }
        // Removable double filter, hoses and vent holes on a complete fur-covered face.
        sweep('gear_rubber',H,[[7.5,11,f*5,.63],[8.4,7,f*6.3,.7],[12,5.5,f*5.6,.72],[15,7.2,f*3.6,.63]],8);
        sweep('gear_rust',H,[[13.8,7,f*3.11,1.29],[15.5,7,f*3.7,1.58],[16.6,7,f*4.1,1.46]],10);
        sweep('gear_metal',H,[[16.51,7,f*4.1,1.51],[17,7,f*4.25,1.35]],10);
        for(let j=-1;j<2;j++)lump('gear_ink',H,17.06,7+j*.55,f*4.26,.22,.17,.78);
      }
      sweep('gear_iron',H,[[14.6,8,0,2.96],[17.16,7.46,0,2.23],[17.74,7.42,0,1.54]],12);
      sweep('gear_rune',H,[[17.7,7.42,0,1.3],[18.04,7.42,0,1.2]],12);
      for(const z of [-.67,0,.67])pointy('gear_ink',H,[18.1,6.28,z],[18.1,8.6,z],.2);
    } else if (slot !== '5') {
      for(const f of sides)lump('gear_metal',H,9.1,10,f*5,.95,1.75,.52);
    }
  } else if (part === 'horns' && base) {
    for(const f of sides) {
      sweep('horn',H,[[10,12,f*4,2],[10.4,12.2,f*7,1.81],[11.2,13.2,f*9,1.46],
        [11.4,15.2,f*10,.99],[11.1,17.2,f*9.9,.58],[10,19.6,f*8.5,.03]],10);
      sweep('gear_gold',H,[[11.2,13.44,f*9.17,1.55],[11.38,14.5,f*9.72,1.29]],10);
    }
  } else if (part === 'back') {
    if (base) {
      lump('mane',S,3,12,0,6,5.35,6.1,14);
      for(let i=-2;i<=2;i++) {
        pointy('fur',S,[4,14,i*1.7],[-2,17.37-Math.abs(i)*.45,i*1.9],2.09);
      }
      for(const f of sides) {
        // A pair of luminous coolant vessels between the shoulder fairings.
        sweep('gear_rune',S,[[-4,14,4.28*f,1.24],[4.6,14,4.28*f,1.24]],12);
        for(const x of [-4,-2.6,2.91,4.5])sweep('gear_iron',S,[[x-.25,14,4.28*f,1.5],[x+.25,14,4.28*f,1.5]],12);
      }
    }
    for (const f of sides) {
      const z=6.45*f;
      sweep('gear_gold',S,[[-6,9,z,1.37,1.03],[-3,9.6,z,2,2.8],[3,10,z,2.15,3.1],[6,9.5,z,1.55,2.37]],10);
      sweep('gear_rust',S,[[-7,8.4,z,1.04],[-4.5,8.6,z,1.63]],9);
      for(let x=-4;x<=2;x+=2) {
        sweep('gear_rubber',S,[[x,8.5,8*f,.42],[x+1.38,10.32,8.56*f,.52]],5);
        lump('gear_metal',S,x,11.55,8*f,.2,.24,.22);
      }
      sweep('gear_iron',S,[[4.7,10.3,z,1.47],[6.58,10.3,z,1.39]],12);
      lump('gear_window_lit',S,6.61,10.3,z,.51,1.17,1.17,10);
    }
    pointy('gear_metal',S,[-4,10,5],[-7,21,6],.33);
    lump('gear_rune',S,-7,21,6,.31,.31,.31);
  } else if (part === 'legs') {
    for(const f of sides)for(const front of [true,false]) {
      const bone = 'leg_'+(front?'F':'B')+(f<0?'L':'R')+'_low';
      const x=front?4.36:-5.9;
      sweep('gear_iron',bone,[[x,2.26,f*4.1,1.81],[x,4.16,f*4.1,2.14]],9);
      sweep('gear_gold',bone,[[x,3,f*4.1,2.16],[x,3.51,f*4.1,2.17]],9);
    }
  } else if (part === 'tail') {
    sweep('gear_rust','tail2',[[-10.9,10,0,1.44],[-12.2,10,0,1.4]],9);
    sweep('gear_gold','tail2',[[-11.4,10,0,1.52],[-11.8,10,0,1.52]],9);
  }
}

function waste(piece,w,h,d,{sweep,lump,pillar,pointy,rand},replace) {
  if (!replace) return;
  const rod = (color,a,b,r) => sweep(color,null,[[...a,r],[...b,r]],5);
  const r = Math.min(w,d);
  if (/^(rock|stone|cairn)/.test(piece)) {
    // Broken fuel pumps at both ends of the patrol.
    const marker = piece.startsWith('rock'), y = marker ? 15 : h;
    pillar('stone_dark',0,0,0,r,y*.16,r,6);
    pillar('rust',0,y*.15,0,r*.65,y*.64,r*.54,6);
    pillar('gold',0,y*.4,0,r*.68,y*.08,r*.56,6);
    pillar('iron',0,y*.72,0,r*.77,y*.17,r*.66,6);
    pillar('rune',0,y*.86,0,r*.42,y*.13,r*.41);
    if (marker) {
      for (const s of sides) {
        lump('ink',null,0,9,r*.51*s,2.6,1.36,.66);
        for (let j=-1;j<=1;j++)lump('rune',null,j*1.16,9,r*.58*s,.34,.79,.49);
      }
      rod('metal_dark',[0,4,0],[r,4.8,0],.5);
      rod('metal_dark',[r,4.8,0],[r*.88,11,0],.5);
      rod('metal_dark',[r*.88,11,0],[0,10,0],.5);
    }
  } else if (/^(oak|pine)/.test(piece)) {
    const i = parseInt(piece.split('_').pop());
    const type = (i + (piece.startsWith('oak') ? 0 : 2)) % 5;
    if (type === 0) {
      const R = Math.max(3,r*.58);
      for (const f of sides)for(const e of sides) {
        const x=f*R*.61,z=e*R*.61;
        pillar('iron',x,0,z,.49,h*.55);
        rod('metal',[x,0,z],[-x,h*.53,z],.23);
      }
      pillar('metal_dark',0,h*.5,0,R*1.08,h*.07);
      pillar('rust',0,h*.56,0,R,h*.33, R,12);
      pillar('ivory',0,h*.68,0,R*1.01,h*.068,R*1.01,12);
      sweep('metal',null,[[0,h*.88,0,R*1.09],[0,h*.99,0,.6]],12);
      pillar('iron',0,h*.99,0,.4,1.52);
    } else if (type === 2) {
      const R = Math.max(3,r*.44), y = h*1.24;
      for (const f of sides) {
        rod('rust',[R*f,0,0],[0,y,0],.62);
        for(let j=0;j<5;j++) {
          rod(j%2?'ivory':'rust',[R*f*(1-j/5),j*y/5,0],[-R*f*(.8-j/5),(j+1)*y/5,0],.32);
        }
      }
      rod('metal_dark',[-R,y*.67,0],[R,y*.67,0],.45);
      lump('window_lit',null,0,y,0,.76,1,.76);
    } else if (type === 3) {
      pillar('wood_dark',0,0,0,.88,h);
      for(const j of [0,1]) {
        const y=h*(.77+j*.16);
        rod('wood',[-w*.63,y,0],[w*.63,y,0],.64);
        for (const f of sides) pillar('glass',w*.52*f,y,0,.56,2);
      }
    } else {
      sweep('bark',null,[[0,-1,0,2.43],[-1,h*.47,0,1.34],[1.8,h*.72,.6,.94],[.18,h,.4,.22]],7);
      for(const f of sides) {
        const y=h*(.44+rand()*.27);
        pointy('bark',null,[0,y,0],[w*.67*f,y+h*.19,d*.33*f],1.13);
        pointy('wood',null,[w*.38*f,y+h*.11,d*.19*f],[w*.37*f,y+h*.3,d*.22*f],.52);
      }
    }
  } else if (piece.startsWith('bush')) {
    pillar('iron',0,0,0,r*.66,h*.8);
    pillar('rust',0,h*.75,0,r*.7,h*.22);
    lump('stone',null,w*.54,h*.23,d*.24,w*.5,h*.5,d*.53,5);
  } else {
    for(const f of [-1,0,1])pointy(f?'hay':'wheat',null,[0,0,0],[f*w,h*(.74+rand()*.5),d*rand()],w*.18,4);
  }
}

function scavenger(model,min,max,{sweep,lump}) {
  const {x,y,z}=min.clone().add(max).multiplyScalar(.5),r=(max.z-min.z)*.52;
  const paint = /tank|guard/.test(model) ? 'gold' : 'plate';
  sweep(paint,H,[[x,y,z,r*1.18],[x,y+r*.85,z,r*1.13],[x,y+r*1.23,z,r*.71]],9);
  sweep('metal_dark',H,[[x,y,z,r*1.25],[x,y+r*.23,z,r*1.3]],9);
  for(const f of sides) {
    lump('rune',H,x+r,y-r*.14,z+f*r*.48,.22*r,.23*r,.33*r,7);
    lump('rust',H,x+r*.9,y-r*.76,z+f*r*.51,.44*r,.39*r,.42*r,7);
  }
}

export const dust = { name:'Dustwave',palette,shade:'8d7244',beast:bison,world:waste,raider:scavenger };
