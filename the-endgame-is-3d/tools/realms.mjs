import { dust } from './dust.mjs';
import { brass } from './brass.mjs';
// Bind-space sculpture. "gear_" is reserved
// for removable equipment. Every body part still exists without its equipment.
const sides=[-1,1], H='head', B='body', S='spine';
const stormPaint={
  fur:'385eb2',fur_spot:'2c4493',skin:'926c63',moss:'cb6725',leaf:'ef9a24',
  peak:'ffc654',bronze:'a44c15',gold:'efa933',navy:'102349',enamel:'185bc0',rune:'22d4ff',
  mane:'bc3713',russet:'741b20',flare:'ff7218',ivory:'ffefd1',tusk:'fff6da',blue:'3184ee',ink:'0e1027',
  horn:'fae4bb',beak:'e6961d',beak_yellow:'ffdc4b',eye:'21daff',sclera:'162039',glint:'d6ffff',
  bone:'e5c698',hoof:'263763',claw:'ffedc4',tail_tip:'c44417',tentacle:'7759c5',leather:'783117',
  wing:'d74926',wing_bone:'ffb33e',plate:'137ca3',plate_light:'7ae9ff',cap:'c5363b',cap_dot:'ffde97',
  frill:'2361b3',frill_stripe:'ffba25',shell:'076878',shell_seam:'df8e1e',cloth_red:'d32b22',
  metal:'93b4d6',metal_dark:'40517d',stone:'838093',stone_dark:'465471',stone_light:'eed9b1',
  window:'feca47',window_lit:'ffae27',wood:'99512a',wood_dark:'402544',wood_light:'d98e3d',
  brick:'c17252',plaster:'ffde97',roof_slate:'1675a5',roof_shingle:'298993',roof_tile:'d13822',roof_lead:'285b93',
  grass:'99c62b',bark:'713e38',leaf_pine:'105d63',pine_tip:'379d75',leaf_bush:'73ae1b',fern:'81b52e',
  wheat:'f5b62b',hay:'ed8521',thatch:'e7881d',petal_white:'ffedac',petal_pink:'d34072',petal_yellow:'ffb623',
};
function lion(piece,{sweep,lump,pointy}){
  const [part,index] = piece.split('_'), i=+index;
  if(part==='head'){
    if(!i){
      lump('fur',H,9.9,10.3,0,5.16,4.67,5.53,16);
      lump('navy',H,13,8,0,3.23,1.55,3.08);
      lump('fur','jaw',13,6.25,0,3.22,1.12,2.43);
      lump('russet','jaw',13.54,6.84,0,2.77,.72,2.08);
      sweep('fur',H,[[11,12.02,0,2.1,1.93],[14,10.94,0,1.49,1.67],[15.9,9.83,0,1.4,.8]],12);
      for(const f of sides){
        // Ski-slope brow above a bright recessed eye.
        sweep('navy',H,[[14.69,10.63,f*1.03,.26],[14.05,11.1,f*2.89,1.07],[12.04,11.92,f*4.81,.11]],8);
        sweep('rune',H,[[15.02,10.64,f*1.57,.1],[14.61,10.96,f*2.84,.57],[13.25,11.64,f*4.39,.06]],8);
        sweep('fur',H,[[14.93,11.88,f*.17,.56],[13.92,12.37,f*2.56,1.45],
          [12.42,13.04,f*4.03,.96],[9.03,14.04,f*5.81,.14]],9);
        for(let k=0;k<3;k++){
          const x=13.22-k*.7, y=10.12-.75*k;
          sweep(k===1?'navy':'fur',H,[[x,y,f*3.08,.91],[x-.73,y-.29,f*4.35,1.09],[x-3,y-.97,f*6.48,.02]],6);
        }
        lump('ivory',H,14.83,9.04,f*1.33,1.99,1.32,1.75,12);
        for(let k=0;k<3;k++)lump('bronze',H,16.42-k*.52,9.12-.24*k,f*(2.24+.29*k),.092,.09,.091,5);
        // Large curved sabers and shorter lower teeth belong to different joints.
        sweep('tusk',H,[[15.44,9.02,f*2.05,.94],[15.94,7.68,f*2.32,.85],
          [16.26,5.49,f*2.28,.49],[16.07,3.29,f*1.87,.045]],12);
        pointy('ivory','jaw',[15.06,6.49,f*1.21],[15.74,8.29,f*1.2],.49);
        pointy('tusk',H,[15.84,8.47,f*.56],[16.37,7.44,f*.65],.4);
        sweep('fur',H,[[9.8,11.88,f*4,1.37],[9.1,12.14,f*5.49,1.33],[7.22,12.19,f*7.31,.04]]);
      }
      sweep('navy',H,[[16.23,9.21,0,.22,.23],[16.24,10.1,0,.89,1.58],[15.83,10.68,0,.59,1.55]],8);
      lump('blue',H,16.41,10.55,0,.46,.25,1.32);
      for(let k=-2;k<=2;k++)sweep('ivory','jaw',[[14.01,6.37,k*.78,1.03],[14.42,5.33,k*.8,.91],[12.81,2.81+Math.abs(k)*.75,k*1.04,.024]]);
    }
  }
  // The swept mane belongs to the Neck choice (1 = Lion mane), so the Phenotype screen can take it off any head.
  if(part==='neck' && i===1){
    for(let j=0;j<19;j++){
      const a=j*2*Math.PI/19,c=Math.cos(a),s=Math.sin(a);
      const r=7.4+Math.sin(4*a)*.86, top=1.75*Math.max(0,c);
      const y=10+c*r+top,z=s*r;
      sweep(j%3?'mane':'russet',H,[[9,10+3*c,s*3,2],[8.1,y*.66+3.1,z*.68,2.48],[6.59,y,z,1.62],[2.88-j%2,y+c*1.79+1.22,z*1.16,.045]],8,.13);
      sweep(j%3?'flare':'mane',H,[[9.99,10+c*4,s*4,.81],[9.09,y-.52*c,z*.9,1.17],[5.98,y+1.79*c,z*1.28,.04]],7);
    }
    for(const f of sides){
      for(let j=0;j<5;j++)lump(j%2?'mane':'russet',H,10.12-j*.31,9.48-j*.91,f*(5.79+j%2*.51),.93,1.14,.93);
      sweep('gear_gold',H,[[8.9,5.04,f*5.92,1.04],[9.1,6,f*6.06,1.13]],10);
      pointy('flare',H,[8.99,5,f*5.91],[7.12,2.33,f*6.78],1);
    }
  }
  if(part==='horns'){
    for(const f of sides){
      if(!i){
        const p=t=>[9.46-2.41*Math.sin(t*3.14)-1.53*t,13.14-2.04*Math.sin(3.45*t)+6.15*t*t,f*(3.5+9.38*Math.sin(2.2*t))];
        for(let j=0;j<11;j++){
          const t=j/11,r=2.12*(1-t**1.66);
          sweep(j<2?'gold':j===2?'bronze':'ivory',H,[[...p(t),r],[...p(t+.021),r*1.08],[...p(t+.093),r*(j===10?.06:.91)]],10,.11);
        }
      }
      if(i!==3)sweep('gear_gold',H,[[8.81,12.76,f*3.56,1.89],[8.71,13.31,f*5.79,2.19]],9,.08);
    }
  }
  if(part==='back'){
    // Tufts under the pauldrons keep a complete coat when equipment is removed.
    if(!i)for(let j=0;j<6;j++){
      const x=2.71-2.22*j,y=13.77-.047*x*x,b=x>0?S:B;
      for(const f of sides){
        sweep(j%2?'fur':'fur_spot',b,[[x,y-2,f*2.56,2.27],[x-1,y-1.73,f*5.31,1.74],[x-3.93,y-4.84,f*6.63,.04]],7);
        sweep(j<3?'mane':'fur',b,[[x,y-2.19,f*1.13,2.3],[x-1.08,y+.44,f*2.31,1.55],[x-4.59,y+1.43,f*2.41,.03]],8);
      }
    }
    for(const f of sides){
      const x=1.62;
      for(let n=0;n<2;n++){
        const y=8.84+n*2.19, z=f*(5.68+n*.08),r=4.87-n*.28;
        sweep('gear_gold',S,[[x,y,z,r,3.71],[x,y+.68,z,r*1.03,3.86],[x,y+2.64,z,r*.62,2.24],[x,y+4.12,z,.27,.38]],8,0,.39);
        sweep('gear_enamel',S,[[x,y+.67,z,r*1.04,3.89],[x,y+2.41,z,r*.71,2.64],[x,y+3.88,z,.51,.62]],8,0,.39);
      }
      for(const [role,z,r] of [['gear_gold',9.02,3.14],['gear_navy',9.52,2.39],['gear_rune',9.93,1.69]]){
        sweep(role,S,[[x,11.42,f*(z-.68),r*.93,r],[x,11.42,f*z,r,r*1.12],[x,11.42,f*(z+.88),.07,.07]],4);
      }
      for(const d of sides)pointy('gear_gold',S,[x+2*d,13.77,f*6.47],[x+d*3.49,16.34,f*7.16],.77);
      sweep('gear_enamel',B,[[-4,12,f*4.19,2.27,.65],[-5.1,8,f*6.76,2.4,.48],[-7.67,4.27,f*6.9,.08,.16]],6);
      pointy('gear_gold',B,[-4.45,9.91,f*6.54],[-6.7,5.79,f*7.34],.63,4);
    }
  }
  if(part==='legs' && i<3)for(const f of sides) for(const front of [true,false]){
    const x=front?4.27:-5.55,z=f*4.13,bone='leg_'+(front?'F':'B')+(f<0?'L':'R')+'_low';
    for(const [a,b,role] of [[1.25,1.91,'gold'],[1.89,3.47,'leather'],[3.44,4.06,'gold']]){
      const r=role==='gold'?2.19:2.04;
      sweep('gear_'+role,bone,[[x,a,z,r],[x-.3,b,z,r]],10);
    }
    for(const k of [-1,0,1])lump('gear_gold',bone,x+k*1.08,2.68,z+f*(2.03-.4*k*k),.29,.34,.29,6);
  }
  if(part==='tail'){
    if(!i)for(let k=0;k<5;k++){
      const a=k*1.257;
      sweep(k%2?'mane':'flare','tail3',[[-13.1,10.09,0,1],[-15.13,10.57+Math.cos(a),Math.sin(a),1.1],
        [-19.51+Math.sin(a),12.82+2*Math.cos(a),Math.sin(a)*2,.05]],7);
    }
    sweep('gear_gold','tail2',[[-11.09,10.27,0,1.31],[-12.12,10.29,0,1.35]],9);
  }
}

// Large, flared pines, gold aspens and sky crystals. Keep the feet of the
// props at their old positions so that terrain and collision still agree.
function vale(piece,w,h,d,{sweep,lump,pointy,pillar,rand},replace) {
  if(!replace)return;
  if(/^rock|^stone|^cairn/.test(piece)){
    const big=piece.startsWith('rock'), r=big?4.4:w, H=big?11:h;
    pillar('stone_dark',0,0,0,r,H*.15,r*.84,6);
    pillar('gold',0,H*.14,0,r*.92,H*.08,r*.72,6);
    pillar('stone',0,H*.22,0,r*.81,H*.25,r*.61,6);
    sweep('enamel',null,[[0,.4*H,0,r*.38],[0,.76*H,0,r*.77],[0,H*1.21,0,.02]],6);
    for(const f of sides){
      pointy('gold',null,[r*.56*f,H*.3,0],[r*.99*f,H*.82,0],.29*r);
      sweep('rune',null,[[0,H*.46,r*.31*f,.08],[0,H*.73,r*.64*f,r*.47,r*.21],[0,H*1.1,r*.21*f,.02]],5);
    }
    if(big)for(const f of sides){
      pillar('gold',f*4.2,0,-.5,.24,11.7);
      sweep('enamel',null,[[f*4.2,11,-.54,.27,1.27],[f*4.3,8,-1,.23,1.38],[f*4.2,5.22,-1.68,.05]],5);
      pointy('gold',null,[f*4.2,11.6,-.5],[f*4.2,13.3,-.5],.62);
    }
  }else if(/^oak|^pine/.test(piece)){
    const pine=piece.startsWith('pine'),far=piece.includes('far');
    sweep('bark',null,[[0,0,0,w*.32],[-w*.09,h*.28,0,w*.17],[w*.05,h*.72,0,w*.08]],7,.21);
    if(pine){
      for(let j=0;j<(far?3:5);j++){
        const a=j*(far?.28:.15),y=h*(.14+a),r=w*(1-a*.94);
        sweep(j%2?'pine_tip':'leaf_pine',null,[[0,y,0,r*.51],[0,y-.04*h,0,r*1.07],[w*.08,y+h*.12,0,r*.73],[0,y+h*.39,0,.04]],12,.33,rand());
      }
    }else for(let j=0;j<(far?4:9);j++){
      const a=j*2.4,x=Math.cos(a)*w*.67,z=Math.sin(a)*w*.67,y=h*(.52+j*(far?.089:.039));
      pointy('bark',null,[0,.28*h,0],[x*1.22,y,z*1.25],w*.102);
      lump(['leaf','peak','flare'][j%3],null,x,y,z,w*.74,h*.21,w*.71,7);
    }
  }else if(/^bush/.test(piece)){
    for(let j=0;j<6;j++)lump(j%2?'leaf_bush':'grass',null,Math.cos(2.4*j)*w*.52,h*.4,Math.sin(2.4*j)*d*.52,w*.5,h*(.46+j*.06),d*.5,6);
  }else for(let j=-1;j<=1;j++){
    pointy('grass',null,[0,0,0],[j*w,h,j*d],.24*w,4);
    if(piece.startsWith('flowers'))lump(j?'petal_yellow':'petal_pink',null,j*w,h,j*d,w*.64,h*.38,w*.53,5);
  }
}
function champion(model,min,max,{sweep,pointy,lump}){
  const {x,y,z}=max.clone().add(min).multiplyScalar(.5);
  const r=(max.z-min.z)*.46;
  sweep('gold',H,[[x,y+.23*r,z,r*1.12],[x,y+.55*r,z,r*1.13],[x,y+1.25*r,z,.66*r]],8);
  for(const f of sides){
    sweep('enamel',H,[[x,y+r*.39,z+f*r*.65,r*.63],[x-r*.16,y+.88*r,z+f*r*1.15,r*.49],[x-r,y+r*1.76,z+f*r*1.77,.01]],6);
    pointy('gold',H,[x,y+r*.39,z+f*r],[x-r*.33,y+r*1.68,z+f*r*1.56],r*.31);
  }
  lump('rune',H,x+r,y+r*.64,z,r*.32,r*.38,r*.31,4);
}
// Iron Choir's woolly pilgrim and processional architecture.
const choirPaint={
  fur:'eee1bf',fur_spot:'bda989',fur_dark:'817c68',moss:'665937',leaf:'8b7e3a',bone:'e2dbbd',
  gold:'bd914c',rust:'6a361e',bronze:'865122',iron:'4e5554',coal:'171b21',scarlet:'b91924',darkred:'5b0d19',
  rune:'8ffd21',plasma:'cafa65',tusk:'ead29f',ink:'0b0c10',horn:'efdcad',tooth:'efdfc2',claw:'736751',
  plate:'8d1824',plate_light:'d19f54',wing:'68091a',wing_bone:'b3915a',frill:'920d23',frill_stripe:'bea66d',
  tentacle:'803547',leather:'503726',metal:'817f76',metal_dark:'262532',skin:'ad8476',spike:'cac5aa',
  shell:'46483e',shell_seam:'af8434',cap:'688632',cap_dot:'a2d342',stem:'d7cdb2',talon:'eeceb2',
  eye:'b8ff1b',sclera:'141212',muzzle:'c2856e',beak:'453e38',beak_yellow:'cb955e',club:'544e47',
  stone:'6a7068',stone_dark:'30383a',stone_light:'b4ac89',wood:'766550',wood_dark:'29262a',wood_light:'988458',
  roof_slate:'353838',roof_tile:'761728',roof_lead:'3b4645',roof_shingle:'262d31',brick:'614835',
  cloth_red:'ae141f',window_lit:'b4fc42',window:'a6ee42',plaster:'826c53',thatch:'615547',hay:'7e643d',wheat:'846142',
  grass:'7e743e',leaf_pine:'454e38',leaf_bush:'555832',bark:'4c413a',fern:'808047',
  petal_pink:'b72325',petal_white:'d3ccb7',petal_yellow:'b8d95a',
};
function rhino(piece,{sweep,lump,pointy}){
  const [part,index]=piece.split('_'), i=+index;
  if(part==='head'){
    if(i===0){
      sweep('fur',H,[[5.5,10.13,0,3.67,3.55],[8.45,10.23,0,5.43,5.16],
        [11.42,9.42,0,5.06,4.24],[14.53,8.61,0,3.84,3.1],[16.78,8.61,0,3.13,1.9]],12,.09);
      lump('fur_spot','jaw',13.51,6.19,0,3.28,1.57,3.42);
      lump('ink','jaw',14.55,7.17,0,2.62,.58,2.81);
      for(const f of sides){
        lump('ink',H,16.6,9.16,f*1.72,.57,.73,.59);
        lump('coal',H,12.04,10.55,f*4.37,1.42,.76,.67);
        lump('rune',H,12.46,10.58,f*4.81,.76,.34,.41,8);
        sweep('fur',H,[[7.16,12.33,f*3.78,1.31],[6.41,14.75,f*4.97,1.33],[5.35,16.82,f*5.57,.03]]);
        for(let j=0;j<4;j++){
          const x=13.46-j*1.72;
          sweep(j%2?'fur':'fur_spot',H,[[x,10.13,f*3.97,1.16],[x-.6,7.87,f*4.48,1.23],
            [x-1.93,5.72-j*.43,f*4.74,.04]],7);
        }
      }
      // Muzzle grille and the jaw are rigged independently.
      for(let k=-2;k<=2;k++)sweep('gear_iron','jaw',[[15.41,5,k, .29],[17.1,6.29,k*1.12,.3],[17.29,7.62,k*1.14,.22]],6);
      sweep('gear_gold','jaw',[[15.82,5.46,-2.88,.39],[16.93,5.33,0,.45],[15.82,5.46,2.88,.39]],6);
      sweep('gear_scarlet',H,[[7.8,13.39,0,4.82,2.77],[11.12,12.92,0,4.25,1.51],[14.6,10.69,0,3.25,1.05]],9);
    }
    for(const f of sides){
      sweep('gear_scarlet',H,[[12.74,11.85,f*2,.76],[10,12.74,f*4.73,1.66],[7.74,12.82,f*5.19,1.41],[5.92,11.22,f*6.4,.18]],7);
      sweep('gear_coal',H,[[14.31,10.29,f*2.19,.26],[12.37,10.67,f*4.81,1.06],[9.2,11.62,f*5.63,.59]],8);
      sweep('gear_rune',H,[[14.48,10.34,f*2.54,.07],[12.82,10.62,f*5.53,.41],[9.8,11.53,f*6.16,.12]],6);
      for(let j=0;j<4;j++)lump('gear_gold',H,11.86-j*1.28,12.32+j*.19,f*6.03,.25,.31,.25,6);
      sweep('gear_iron',H,[[13.6,8.22,f*3.97,.58],[10.16,6.77,f*5.76,.6],[8.55,8.09,f*6.42,.73],[7.36,10.42,f*5.71,.58]],9);
    }
  }
  if(part==='horns' && !i){
    sweep('tusk',H,[[14.89,10,0,2.47,2.21],[15.03,12.51,0,1.94],[15.86,15.1,0,1.21],[17.61,17.39,0,.71],[19.33,19,0,.025]],12,.09);
    sweep('tusk',H,[[10.73,12.78,0,1.59],[11.13,15.22,0,1.01],[12.43,17.81,0,.04]],9);
    for(let j=0;j<2;j++)sweep('gear_gold',H,[[14.89,10.96+j,0,2.55-.29*j],[15,11.53+j,0,2.6-.29*j]],12);
  }
  if(part==='back'){
    if(!i){
      for(let k=0;k<7;k++)for(const f of sides){
        const x=3.75-2.05*k;
        sweep(k%2?'fur':'fur_spot',B,[[x,11.46,f*2.49,2.7],[x-.53,11.17,f*5.33,2.17],[x-1.45,7.96,f*6.32,1.53],[x-3.07,4.12,f*6.71,.03]],7,.14);
      }
      // Travelling belfry, with three stained-glass towers and flying buttresses.
      for(const [x,z,h] of [[-3.2,0,8.26],[-6.9,-3.46,7.96],[-6.9,3.46,7.96]]){
        const base=12.61,r=1.89;
        for(const [y,dy,w,m] of [[0,h,r,'coal'],[0,1.56,2.33,'iron'],[h-.66,.61,r+.26,'gold'],[1.36,.6,r+.23,'gold']])
          sweep('gear_'+m,B,[[x,base+y,z,w],[x,base+y+dy,z,w]],8,0,.393);
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4, X=x+Math.cos(a)*1.76,Z=z+Math.sin(a)*1.76;
          sweep('gear_rune',B,[[X,base+2.37,Z,.28],[X,base+h-2.32,Z,.31],[X,base+h-1.13,Z,.018]],5);
        }
        if (z) {
          pointy('gear_darkred',B,[x,base+h,z],[x,base+h+4.43,z],2.44,8);
          pointy('gear_gold',B,[x,base+h+3.08,z],[x,base+h+5.84,z],.57,6);
        } else {
          // The centre tower doubles as the rider's perch and sigil plinth.
          sweep('gear_gold',B,[[x,base+h-.7,z,1.92],[x,base+h,z,2.87],[x,base+h+.48,z,2.87]],8);
          sweep('gear_scarlet',B,[[x,base+h+.47,z,2.53],[x,base+h+.65,z,2.53]],8);
          for(let k=0;k<8;k++){
            const X=x+Math.cos(k*Math.PI/4)*2.47,Z=z+Math.sin(k*Math.PI/4)*2.47;
            sweep('gear_coal',B,[[X,base+h+.27,Z,.5],[X,base+h+1.27,Z,.43]],4);
          }
        }
      }
      for(const f of sides)for(let k=0;k<2;k++){
        const x=-7.37+k*2.88,z=f*5.63,h=16.61-k*1.52;
        sweep('gear_iron',B,[[x,9.9,z,1.27],[x-.31,h,z,1.07]],9);
        sweep('gear_coal',B,[[x-.31,h-.21,z,1.24],[x-.31,h+.48,z,1.21]],9);
        lump('gear_plasma',B,x-.31,h+.45,z,.84,.15,.84);
      }
    }
    for(const f of sides){
      for(const [x,y,z,r] of [[2,8.1,6.12,4.71],[-6.8,7.75,5.01,3.49]]){
        sweep('gear_gold',S,[[x,y-1,f*z,r,3.45],[x,y+.13,f*z,r*1.02,3.81],[x,y+4,f*z,r*.83,3.19],[x,y+5.53,f*z,r*.26,1.84]],10);
        sweep('gear_scarlet',S,[[x,y-.08,f*z,r*1.06,3.92],[x,y+3.51,f*z,r*.96,3.66],[x,y+5.69,f*z,r*.51,1.57]],10);
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4;
          lump('gear_gold',S,x+Math.sin(a)*r*.96,y+.58,f*(z+Math.cos(a)*3.78),.4,.4,.4,6);
        }
      }
      // Brass cog set into the red flanks.
      const disc=(r,z,m)=>sweep('gear_'+m,S,[[2,10.45,f*z,r],[2,10.45,f*(z+.56),r]],20,m==='gold'?.27:0);
      disc(2.68,9.78,'gold'); disc(1.58,10.24,'coal');disc(.9,10.83,'rune');
      for(let j=0;j<3;j++){
        const x=-2.7+j*1.53,z=f*6.9;
        sweep('gear_bone',S,[[x,11,z,.66,.19],[x-.62,7,z+f,.63,.18],[x-1.7,3.22+j*.76,z+f*1.3,.46,.16]],4);
        lump('gear_scarlet',S,x,10.91,z+f*.32,.81,.87,.33,7);
      }
    }
  }
  if(part==='legs' && i<3)for(const f of sides)for(const front of [true,false]){
    const x=front?4.33:-5.44,z=f*4.1,b='leg_'+(front?'F':'B')+(f<0?'L':'R')+'_low';
    for(let k=0;k<3;k++){
      const y=1+k*1.22,r=2.03+k*.17;
      sweep('gear_iron',b,[[x,y,z,r],[x,y+.86,z,r*1.06],[x-.39,y+1.5,z,r*.89]],9);
      sweep(k?'gear_gold':'gear_scarlet',b,[[x,y+.6,z,r*1.08],[x,y+1,z,r*1.06]],9);
    }
  }
  if(part==='tail'){
    for(let k=0;k<3;k++){
      const x=-10.42-1.2*k;
      sweep(k===1?'gear_gold':'gear_iron',k===2?'tail3':'tail2',[[x,10,0,1.46],[x-.82,10,0,1.49]],9);
    }
    if(!i)lump('gear_plasma','tail3',-15.77,9.28,0,1.21,1.23,1.31,8);
  }
}

function foundry(piece,w,h,d,{sweep,lump,pillar,pointy,rand},replace){
  if(!replace)return;
  if(/^rock|^stone|^cairn/.test(piece)){
    const big=piece.startsWith('rock'),r=big?3.89:w,y=big?11.73:h;
    pillar('coal',0,0,0,r,y*.24,r*.9,8);
    pillar('gold',0,y*.2,0,r*.87,y*.11,r*.8,8);
    pillar('iron',0,y*.26,0,r*.71,y*.46,r*.61,6);
    for(const f of sides){
      sweep('rune',null,[[0,y*.32,f*r*.61,r*.36,r*.11],[0,y*.63,f*r*.61,r*.36,r*.12],[0,y*.82,f*r*.61,.02]],4);
      pointy('coal',null,[f*r*.55,.12*y,0],[f*r*.85,y,0],r*.36);
    }
    pillar('gold',0,y*.71,0,r*.81,y*.07,r*.76);
    pointy('scarlet',null,[0,y*.78,0],[0,y*1.21,0],r*.88);
    if(big)lump('plasma',null,0,y*1.24,0,.74,.94,.74,5);
  }else if(/^oak|^pine/.test(piece)){
    const smoke=piece.startsWith('oak'),n=smoke?3:1;
    for(let i=0;i<n;i++){
      const x=(i-1)*w*.64,z=rand()*w*.39,H=h*(1-i*.16),r=w*(smoke?.41:.63);
      pillar('coal',x,0,z,r,H*.7,r,8);
      for(let j=0;j<3;j++)pillar(j===1?'rust':'iron',x,H*(.02+j*.31),z,r*1.31,H*.09,r*1.31,8);
      if(smoke){
        pillar('scarlet',x,H*.71,z,r,H*.18,r);
        pillar('iron',x,H*.86,z,1.14*r,H*.14,r*1.13);
        lump('rune',null,x,H,z,.77*r,.05*H,.77*r,7);
      }else{
        pointy('darkred',null,[x,H*.71,z],[x,H*1.09,z],r*1.29,8);
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3,X=x+r*.92*Math.cos(a),Z=z+r*.92*Math.sin(a);
          sweep('rune',null,[[X,H*.46,Z,r*.17],[X,H*.56,Z,r*.17],[X,H*.62,Z,.02]],4);
          pointy('iron',null,[2*X-x,0,2*Z-z],[X,.62*H,Z],r*.53);
        }
      }
    }
  }else if(/^bush/.test(piece)){
    for(let k=-1;k<=1;k++)pillar(k?'stone_dark':'stone',k*w*.42,0,k*d*.22,w*.46,h*(.5+rand()*.55),d*.64,5);
  }else for(const f of [-1,0,1])pointy(f?'iron':piece.startsWith('flowers')?'rune':'rust',null,
    [0,0,0],[w*f,h*(1+rand()*.48),d*f],w*.29,4);
}
function pilgrim(model,min,max,{sweep,lump}){
  const {x,y,z}=max.clone().add(min).multiplyScalar(.5),r=(max.z-min.z)*.52;
  sweep('coal',H,[[x,y-r*.39,z,r*1.02],[x,y+r*.61,z,r*1.07],[x,y+r*1.27,z,r*.55]],8);
  sweep('scarlet',H,[[x,y+r*.37,z,r*1.24],[x,y+r*.84,z,r*1.11],[x,y+r*1.36,z,r*.68]],8);
  for(const f of sides){
    lump('rune',H,x+.96*r,y+r*.16,z+f*r*.43,.25*r,.15*r,.36*r,6);
    lump('gold',H,x,y,z+f*r,.46*r,.5*r,.26*r,8);
  }
}

export const realms={
  brass,
  dust,
  choir:{name:'Iron Choir',palette:choirPaint,shade:'6e7751',beast:rhino,world:foundry,raider:pilgrim},
  storm:{name:'Stormvale',palette:stormPaint,shade:'416798',beast:lion,world:vale,raider:champion},
};
