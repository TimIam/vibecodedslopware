// Cold skylight, copper bounce and reflected fire along the silhouettes.
export const firelight = {
  hemi: ['#bcd3ed', '#a24431', .84], sun: ['#fff0ce', 2.58], fill: ['#ff7241', .88],
};
export const ashSky = {
  ...firelight, background: '#301f23', fog: '#543734', sky: ['#151622', '#6a2b25', '#ef6834'],
  beyond: '#231f26', hills: true, clouds: false, cloudShadows: .72,
  dust: ['#67504a','#4c4441','#9c8178'], foot: '#ad7856', clod: '#4c3533',
  leaves: ['#70312a','#c2471a','#ffc257','#682522','#452535'], crack: ['#27191b','#63271f'],
};

export const forged = /* glsl */`
  vec3 plate = texture2D(uIron, (vHammer.xy+vec2(.63,-.37)*vHammer.z)*.067).rgb;
  float wear = dot(plate,vec3(.3,.55,.15));
  vec3 N = normalize(normal + vec3(dFdx(wear),dFdy(wear),0.)*.98);
  vec3 E = normalize(vViewPosition);
  float rim = pow(1. - clamp(dot(N, E), 0., 1.), 2.7);
  float red = smoothstep(-.5,.75,N.x-.35*N.y);
  float rough = eg_noise(vEgWorld.xz*1.4+vEgWorld.y);
  float gleam = pow(max(dot(N,normalize(E+vec3(-.53,.74,.14))),0.),23.);
  vec3 edge = mix(vec3(.25,.35,.47),vec3(1.,.23,.042),red);
  outgoingLight *= clamp(vec3(.16)+2.54*plate*plate+.63*plate,.28,1.59)*(.71+.25*rough);
  outgoingLight += (edge * rim * (.29+.43*rough) + vec3(.54,.46,.37)*gleam*(.1+.46*rough)) * (wear*2.68);
  outgoingLight += vec3(.21,.19,.16) * smoothstep(.56,.81,wear) * max(0.,N.y);
  #ifdef EG_ACTOR
    outgoingLight += .22 * diffuseColor.rgb + .086*vec3(1.,.39,.12)*rim;
  #endif
`;

// Two stone scales keep flat ground readable at both gameplay and portrait
// distances. The mask for each level still controls its trails, fields and water.
export const pave = /* glsl */`
  vec2 q = vEgWorld.xz;
  float bank = eg_noise(q*.019);
  vec3 rock = texture2D(uBasalt, q/103.).rgb;
  vec3 chips = texture2D(uBasalt, q.yx/46.).rgb;
  float veins = smoothstep(.6,.87,bank);
  vec3 body = outgoingLight * (.6 + 5.6 * chips);
  vec3 slate = (rock * vec3(1.2,1.3,1.53)) * (.42 + 6.5*outgoingLight);
  outgoingLight = .83 * mix(body, slate, uPaving*(1.-.63*veins));
  float fault = abs(eg_noise((q + 2.5*eg_noise(q*.43))*.072) - .48);
  float hot = (.35+.65*eg_noise(q*.28+uTime*.18)) * smoothstep(.65,.86,bank);
  outgoingLight += vec3(1.,.123,.012)*hot*(.11 + .95*(1.-smoothstep(.002,.043,fault)));
`;

export const shrineLight = /* glsl */`
  if (uAshen && uPath > .5) {
    vec2 ap = vEgWorld.xz;
    float lengthToLane = segD(ap,uA,uB);
    float perimeter = abs(lengthToLane-60.);
    float r = min(distance(ap,uA),distance(ap,uB));
    float a = atan(ap.y-uA.y,abs(ap.x-(uA.x+uB.x)*.5)-abs(uA.x-uB.x)*.5);
    float rays = pow(abs(cos(8.*a)),12.);
    float rune = 1.-smoothstep(.05,.48,abs(r-9.7+1.6*rays));
    float arc = 1.-smoothstep(.08,.46,abs(r-7.5));
    float flame = .83+.13*sin(uTime*3.+ap.x*.35);
    float border = (1.-smoothstep(0.,1.7,perimeter)) * (.04+.24*pow(abs(sin(ap.x*.28+ap.y*.17)),4.));
    float lane = .62*(1.-smoothstep(0.,.51,abs(lengthToLane-6.4))) + .19*(1.-smoothstep(1.,8.,lengthToLane));
    outgoingLight += vec3(1.,.19,.022)*flame*(.46*lane+border+1.22*rune+arc+1.18*(1.-smoothstep(1.,13.,r)));
    outgoingLight *= 1.-.49*smoothstep(48.,79.,lengthToLane);
  }
`;
