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
export const brassSky = {
  hemi:['#cbdcdf','#84604a',1.2], sun:['#ffcf8c',3.02], fill:['#6fc3c6',.84],
  background:'#84725a', fog:'#b0976f', sky:['#213c48','#9a7f5b','#ffd08a'],
  beyond:'#353c42', hills:true, clouds:false, cloudShadows:.78,
  leaves:['#dba23c','#c06a3a','#4c9a86','#8b929c','#f1e2bd'],
  dust:['#7b7671','#aaa297','#d9d0c0'],foot:'#a39a8e',clod:'#3f3a38',crack:['#1d1c20','#b8622c'],
};
export const realms = {
  brass:{
    name:'Brasswick', sky:brassSky, hills:['#3c4852','#57534c','#6b5a48','#47605f'],
    grass:['#3f4a40','#a9954e'], shade:'#1c1512', accent:'#ffb648', bright:'#ffe9b8',
    parts:{
      head:['Woolly mammoth','Porthole','Boiler croc','Iron snapper','Clockwork crow','Calf'],
      horns:['Tusks','Ram coils','Antlers','No tusks','Short horns'],
      back:['Steam boiler','Radiator fins','Riveted shell','Valve caps','Ornithopter wings'],
      tail:['Flywheel','Wrecking ball','Stinger','Cable','Brush','Switch'],
    },
  },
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
  if (uBrass) {
    // Brasswick's metals are the only strongly yellow or orange paints it has (brass, copper, gilt), so the colour
    // itself says what is polished: those get a soft studio reflection, everything else a little soot.
    vec3 base = diffuseColor.rgb;
    float polish = smoothstep(.135,.095,base.b/max(base.r,.001)) * smoothstep(.2,.27,base.g/max(base.r,.001)) * smoothstep(.03,.1,base.r);
    // (lamps, dials and fires shine by themselves, and what flashes white when it is hit has to)
    float lamp = smoothstep(.04,.2,max(totalEmissiveRadiance.r,max(totalEmissiveRadiance.g,totalEmissiveRadiance.b)));
    polish *= 1.-lamp;
    float soot = eg_noise(uv*2.3), brushed = eg_noise(uv*vec2(1.6,17.));
    vec3 V = normalize(vViewPosition), R = reflect(-V,N);
    float sky = smoothstep(-.1,.9,R.y), strip = smoothstep(.3,.42,R.y)*(1.-smoothstep(.56,.72,R.y));
    vec3 metal = base*(.34+.95*sky+.16*brushed) + (base*.75+vec3(.16,.13,.08))*(strip*.85+pow(max(dot(R,normalize(vec3(.42,.8,.43))),0.),22.)*1.5);
    metal += vec3(.05,.13,.14)*rim*rim;
    metal = mix(metal,vec3(.1,.27,.22)*(.5+.6*sky),.38*smoothstep(.68,.86,eg_noise(uv*1.15+4.)));
    vec3 plain = outgoingLight*mix(vec3(.74,.8,.92),vec3(1.16,1.06,.95),soot) + (vec3(.05,.1,.115)+base*.2)*rim*rim*(1.-lamp);
    #ifdef EG_ACTOR
      // hair, wool and tweed: strands that run down the body
      float strand = eg_noise(uv*vec2(5.5,.8)+vec2(0.,soot*2.)), fine = eg_noise(uv*vec2(13.,1.7));
      plain *= mix(1.,(.62+.5*strand+.34*fine),1.-lamp);
    #endif
    outgoingLight = mix(plain,metal*(.42+.58*clamp(dot(outgoingLight,vec3(.6))/max(dot(base,vec3(.6)),.02),0.,1.)),polish);
  } else if (uDust) {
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
  if (uBrass) {
    // wet setts in staggered courses, every stone its own blue or brown, with puddled gaslight in the joints…
    vec2 sett = q/vec2(3.3,2.15); float px = length(fwidth(q))/2.6; sett.x += .5*mod(floor(sett.y),2.) + .16*eg_noise(q*.4);
    vec2 cell = floor(sett), f = abs(fract(sett)-.5);
    float away = smoothstep(.1,.5,px);
    float joint = smoothstep(.36,.49,max(f.x,f.y*1.06)), id = eg_hash(cell+3.1);
    float grime = eg_noise(q*.13)*.6+eg_noise(q*.47)*.4;
    vec3 lit = outgoingLight;
    // (how much of the map is cobbled depends on the map: all of the city, a lane or two of the farms, none of the fen)
    float spread = eg_noise(q*.021+9.)*.62+eg_noise(q*.083)*.28+eg_noise(q*.9)*.1;
    float paved = uSetts <= 0. ? 0. : 1.-smoothstep(-.03,.06,spread-mix(.14,.95,uSetts));
    vec3 stone = mix(lit,dot(lit,vec3(.3,.55,.15))*vec3(.82,1.,1.18),.42);
    stone *= mix((.8+.42*id)*(1.-.6*joint),.92,away)*(.78+.5*grime);
    stone += vec3(.12,.1,.065)*(1.-joint)*smoothstep(.56,.8,grime)*(1.-away)*id;
    vec3 earth = lit*(.8+.34*grime)*(1.+.16*(eg_noise(q*vec2(2.1,3.4))-.5))*vec3(1.1,1.02,.9);
    outgoingLight = mix(earth,stone,paved);
    // …and here and there a big gear let into the street
    vec2 plot = q/58.; vec2 pc = floor(plot); float seed = eg_hash(pc+17.3);
    if (seed > .52 && uSetts > 0.) {
      vec2 c = (fract(plot)-.5-.22*(vec2(eg_hash(pc+2.),eg_hash(pc+9.))-.5))*58.;
      float r = length(c), a = atan(c.y,c.x)+seed*6.+uTime*.05*(seed>.76?1.:-1.), R0 = 6.+6.*eg_hash(pc+5.);
      float teeth = floor(R0*1.5), tooth = smoothstep(-.25,.25,sin(a*teeth))*R0*.14;
      float aa = fwidth(r)+.05;
      float body = 1.-smoothstep(R0+tooth-aa,R0+tooth+aa,r);
      float well = smoothstep(R0*.28-aa,R0*.28+aa,r)*(1.-smoothstep(R0*.74-aa,R0*.74+aa,r))*smoothstep(.16,.24,abs(sin(a*2.5)));
      float edge = smoothstep(R0*.74,R0*.78,r)*(1.-smoothstep(R0*.8,R0*.84,r));
      float lum = dot(lit,vec3(.33));
      vec3 plate = vec3(1.3,.82,.36)*lum*(.8+.45*eg_noise(q*vec2(1.1,6.)))*(1.-.35*edge);
      outgoingLight = mix(outgoingLight,mix(plate,outgoingLight*.42,well),body*(.35+.4*paved));
    }
  } else if (uDust) {
    float sand = eg_noise(q*.092);
    float cracks = abs(eg_noise(q*.35+.4*sand)-.53);
    float grit = eg_noise(q*vec2(3.2,5.));
    float luminance = dot(outgoingLight,vec3(.24,.69,.07));
    outgoingLight = mix(outgoingLight,vec3(1.2,.77,.4)*luminance,.66);
    outgoingLight *= (.6+.55*grit+.33*sand)*mix(.55,1.,smoothstep(.002,.04,cracks));
  } else if (uChoir) {
    // Broken flagstones in the earth. They have no rows on purpose: straight courses line up with the screen and read
    // as tearing when the camera moves. Joints also widen with the pixel and fade out before they get too thin to draw.
    vec2 p = (q + 1.6*vec2(eg_noise(q*.19),eg_noise(q*.19+31.)))/6.4;
    vec2 cell = floor(p), f = fract(p), near = vec2(0.), id = vec2(0.);
    float best = 9., gap = 9.;
    for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
      vec2 o = vec2(float(x),float(y)), c = cell+o;
      vec2 r = o+.14+.72*vec2(eg_hash(c+1.7),eg_hash(c+8.3))-f;
      float d = dot(r,r);
      if (d<best) { best = d; near = r; id = c; }
    }
    for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
      vec2 c = id+vec2(float(x),float(y));
      vec2 r = c-cell+.14+.72*vec2(eg_hash(c+1.7),eg_hash(c+8.3))-f, e = r-near;
      if (dot(e,e)>.0001) gap = min(gap,dot(.5*(near+r),normalize(e)));
    }
    float px = length(fwidth(q))/6.4, away = smoothstep(.1,.4,px);
    float dirt = eg_noise(q*.23), grit = eg_noise(q*vec2(1.3,1.5));
    float laid = smoothstep(.4,.62,eg_noise(q*.034+5.)*.7+eg_noise(q*.13)*.3);
    float joint = (1.-smoothstep(.03,.075+px,gap))*(1.-away);
    float slab = mix(.86+.28*eg_hash(id+3.1),1.,away)*(1.-.42*joint);
    outgoingLight *= (.76+.24*dirt+.12*grit)*mix(1.,slab,.25+.75*laid);
  } else {
    float stroke = eg_noise(vec2(.79*q.x+.35*q.y,.57*q.x-1.8*q.y));
    float tint = eg_noise(q*.041);
    outgoingLight *= (.79+.28*stroke) * mix(vec3(.74,.84,1.08),vec3(1.28,1.12,.88),tint);
  }
`;
