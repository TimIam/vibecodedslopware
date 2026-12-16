// CPU-side art direction, shared by the scene, portraits, equipment and menus.
// Slot numbers are always the ones in the shared game save.
export const stormSky = {
  hemi:['#d1edff','#ae7c59',1.16], sun:['#ffdf9f',3.11], fill:['#90c8ff',.74],
  background:'#5182c6', fog:'#a6dcee', sky:['#16498c','#56b2ef','#ffebbb'],
  beyond:'#205a53', hills:true, clouds:true, cloudShadows:.72,
  leaves:['#ffca34','#c24921','#ff8b14','#e56915','#fff178'],
  dust:['#e69b4a','#ae5b39','#dda454'],foot:'#ab6744',clod:'#8a4020',crack:['#7a381f','#d47c33'],
};
export const choirSky = {
  hemi:['#bdc5b8','#646073',.93], sun:['#ffedb3',2.43], fill:['#d1fa62',.89],
  background:'#777753', fog:'#98925a', sky:['#2c3435','#92933c','#ffffc3'],
  beyond:'#242524', hills:true, clouds:true, cloudShadows:.83,
  leaves:['#46342a','#6c5c48','#83714d','#535657','#babe57'],
  dust:['#9a8766','#a7ac8e','#787565'],foot:'#787662',clod:'#504439',crack:['#232222','#758734'],
};
export const dustSky = {
  hemi:['#efe5b8','#958059',1.05], sun:['#ffda8f',3.24], fill:['#94c2bd',.81],
  background:'#998e60', fog:'#c6b583', sky:['#394c45','#a8a16b','#ffe6a6'],
  beyond:'#67593c', hills:true, clouds:false, cloudShadows:.43,
  leaves:['#ab7b3c','#b5985d','#62452a','#826b43','#dbc086'],
  dust:['#aa784f','#d3bd7a','#a1834f'],foot:'#93693f',clod:'#644327',crack:['#423521','#846734'],
};
export const realms = {
  dust:{
    name:'Dustwave', sky:dustSky, hills:['#655134','#7c683e','#846c44','#86754c'],
    grass:['#7f6135','#dbb760'], shade:'#0c2015', accent:'#88f882', bright:'#c2ffa4',
    parts:{
      head:['Dust bison','Geiger eye','Dune lizard','Mud snapper','Buzzard','Calf'],
      horns:['Rad horns','Ram coils','Antlers','No horns','Short horns'],
      back:['Coolant tanks','Scrap ridge','Bunker shell','Glow caps','Glider wings'],
      tail:['Dust tuft','Wrecking ball','Stinger','Cable','Brush','Switch'],
    },
  },
  storm:{
    name:'Stormvale', sky:stormSky, hills:['#384f85','#426996','#5796af','#3d8878'],
    grass:['#547533','#ffc94a'], shade:'#102748', accent:'#57defe', bright:'#ffe69d',
    parts:{
      head:['Saber lion','One-eye','River drake','Tortoise','Gryphon','Calf'],
      horns:['Sky horns','Ram curls','Elk antlers','No horns','Short horns'],
      back:['Sun mane','Crystal ridge','Jade shell','Firecaps','Drake wings'],
      tail:['Ember tuft','Club','Stinger','Whip','Fox brush','Switch'],
    },
  },
  choir:{
    name:'Iron Choir', sky:choirSky, hills:['#343935','#55523e','#716342','#818344'],
    grass:['#363336','#867750'], shade:'#161d19', accent:'#b4ff4d', bright:'#ebe3c5',
    parts:{
      head:['Woolly rhino','Watcher','Gutter beast','Snapper','Vulture','Calf'],
      horns:['Siege horn','Coils','Antlers','No horn','Short horns'],
      back:['Belfry','Ridge plates','Carapace','Spore sacs','Bat wings'],
      tail:['Beacon','Maul','Stinger','Cable','Brush','Switch'],
    },
  },
};

// Quantized brush marks follow the bind pose. Iron Choir uses a broken,
// reflective rim and acid light. Stormvale uses broader blue shadow planes.
export const painted = /* glsl */`
  vec2 uv = (vHammer.xy + vec2(.51,-.31)*vHammer.z);
  vec3 N = normalize(normal);
  float rim = 1. - clamp(dot(N,normalize(vViewPosition)),0.,1.);
  if (uDust) {
    float wear = eg_noise(uv*7.3);
    float rust = smoothstep(.55,.87,eg_noise(uv*vec2(2.1,.52))+.15*wear);
    outgoingLight *= mix(vec3(.74,.78,.65),vec3(1.25,1.14,.98),wear);
    outgoingLight *= mix(vec3(1.),vec3(1.13,.76,.56),rust);
    outgoingLight += vec3(.25,.21,.12) * rim*rim * (.38+wear);
  } else if (uChoir) {
    float grain = eg_noise(uv * 6.2);
    float scratches = smoothstep(.6,.81,eg_noise(uv*vec2(1.2,22.)));
    float glint = pow(max(dot(N,normalize(vec3(.38,.79,.42))),0.),19.);
    outgoingLight *= .65 + .52*grain + .12*scratches;
    outgoingLight += (.035+.18*grain) * rim*rim * vec3(.75,1.,.42);
    outgoingLight += (glint+.17*scratches) * vec3(.42,.33,.18) * grain;
  } else {
    float strokes = eg_noise(vec2(uv.x+.28*uv.y, uv.y*4.3-1.7*uv.x));
    float value = dot(outgoingLight,vec3(.24,.64,.12));
    outgoingLight *= (.86+.21*floor(strokes*4.)/3.) * mix(vec3(.71,.83,1.26),vec3(1.15,1.03,.94),smoothstep(.01,.5,value));
    outgoingLight += vec3(.095,.16,.26) * rim*rim + diffuseColor.rgb*.105;
  }
`;
export const terrain = /* glsl */`
  vec2 q = vEgWorld.xz;
  if (uDust) {
    float sand = eg_noise(q*.092);
    float cracks = abs(eg_noise(q*.35+.4*sand)-.53);
    float grit = eg_noise(q*vec2(3.2,5.));
    float luminance = dot(outgoingLight,vec3(.24,.69,.07));
    outgoingLight = mix(outgoingLight,vec3(1.2,.77,.4)*luminance,.66);
    outgoingLight *= (.6+.55*grit+.33*sand)*mix(.55,1.,smoothstep(.002,.04,cracks));
  } else if (uChoir) {
    vec2 block = q/vec2(6.,4.);
    block.x += .5*mod(floor(block.y),2.);
    vec2 seam = abs(fract(block)-.5);
    float edge = max(seam.x,seam.y);
    float dirt = eg_noise(q*.23);
    outgoingLight *= (.68+.53*eg_hash(floor(block))+.24*dirt) * (1. - .65*smoothstep(.463,.5,edge));
    outgoingLight += vec3(.07,.069,.043)*smoothstep(.425,.465,edge)*(1.-smoothstep(.465,.5,edge));
  } else {
    float stroke = eg_noise(vec2(.79*q.x+.35*q.y,.57*q.x-1.8*q.y));
    float tint = eg_noise(q*.041);
    outgoingLight *= (.79+.28*stroke) * mix(vec3(.74,.84,1.08),vec3(1.28,1.12,.88),tint);
  }
`;
