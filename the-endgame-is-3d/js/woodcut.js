import { firelight } from './ash3d.js';
import { sugarSky } from './sugar3d.js';
import { realm, sugar, ashen, moonrise, onStyleChange } from './style3d.js';
// The night print. Re-ink scenery before the renderer folds its materials into
// vertex colours. Actors keep their own hues (including player-selected coats).
const scenery = {
  leaf: '#d64c35', leaf_pine: '#247483', leaf_bush: '#ac3439', bark: '#351c30',
  fern: '#45a5a1', grass: '#469291', moss: '#338780', lichen: '#ffbe60', litter: '#e6803e',
  petal_white: '#ffecc0', petal_pink: '#ff6638', petal_yellow: '#ffb734',
  wood: '#79505a', wood_light: '#b9755a', wood_dark: '#462839', wood_old: '#754144',
  stone: '#828da3', stone_light: '#b1bdc1', stone_dark: '#445671', cobble: '#57687f',
  roof_slate: '#304771', roof_tile: '#b3332e', roof_shingle: '#543954', roof: '#983537',
  plaster: '#e6b889', brick: '#aa4a44', interior: '#160f23', window: '#ffc164',
  cloth_red: '#ff4227', cloth_blue: '#158896', cloth_cream: '#ffdc94', gold: '#ffbd47',
  thatch: '#bd733e', thatch_dark: '#753c32', wheat: '#eaa341', hay: '#d18a49',
  reed: '#408e8f', lily_pad: '#31877e', sedge: '#407c8c', moss_wet: '#226562',
};
export const sceneryInk = role => scenery[role];

// Shared by the battlefield, Phenotype turntable and Humanstiary portraits.
export const moonlight = {
  hemi: ['#99cafd', '#603958', 0.96], sun: ['#ffebc6', 2.82], fill: ['#8daeff', 0.46],
};

export const daylight = {
  hemi: ['#cfe6f5', '#6f8f45', 1.18], sun: ['#fff0cc', 2.72], fill: ['#b8d4ff', 0.45],
};

export function lightPortrait(hemi, sun, fill) {
  const sync = () => {
    const p = realm?.sky || (sugar ? sugarSky : ashen ? firelight : moonrise ? moonlight : daylight);
    hemi.color.set(p.hemi[0]); hemi.groundColor.set(p.hemi[1]); hemi.intensity = p.hemi[2];
    sun.color.set(p.sun[0]); sun.intensity = p.sun[1];
    fill.color.set(p.fill[0]); fill.intensity = p.fill[1];
  };
  sync();
  onStyleChange(sync);
}

// Linear RGB. Cut diagonal lines out of the half tones, tapering to an even
// wash beyond the pixel grid. The ground's marks travel with the map.
// On the figures the engraving is screen-space so it stays fine at any zoom.
export const paper = /* glsl */`
float eg_cut(float phase, float width) {
  float fw = max(fwidth(phase), 0.003);
  float d = abs(fract(phase) - 0.5);
  return mix(1.0 - smoothstep(width - fw * 0.5, width + fw * 0.5, d),
             2.0 * width, smoothstep(0.32, 0.68, fw));
}
vec3 eg_paper(vec3 light, float cut) {
  float grain = eg_hash(gl_FragCoord.xy);
  vec3 ink = vec3(0.003, 0.006, 0.019);
  return mix(ink, max(light, 0.0), (0.945 + 0.11 * grain) * (1.0 - cut));
}`;

export const groundPrint = /* glsl */`
  {
    vec2 q = vEgWorld.xz;
    float swell = eg_noise(q / vec2(10., 4.));
    float shade = 1.0 - smoothstep(0.04, 0.23, dot(outgoingLight, vec3(.25,.55,.2)));
    float cut = eg_cut(dot(q, vec2(0.24, 0.59)) + swell, 0.115);
    outgoingLight = eg_paper(outgoingLight, cut * shade * smoothstep(.28, .8, swell) * .54);
  }`;

export const figurePrint = /* glsl */`
  {
    vec3 N = normalize(normal);
    float facing = clamp(dot(N, normalize(vViewPosition)), 0., 1.);
    float stroke = eg_cut(dot(gl_FragCoord.xy, vec2(.135, -.21)), 0.135);
    float tone = dot(N, vec3(-.48,.78,.38));
    // Narrow backlit edges give even the smallest figures a readable silhouette.
    float rim = (1. - smoothstep(.12, .37, facing)) * smoothstep(.02, .64, tone);
    float shade = 1. - smoothstep(.08, .56, tone);
    vec3 colour = outgoingLight * mix(vec3(1.04,1.,.96), vec3(.61,.72,.92), shade);
    #ifdef EG_ACTOR
      // Hold the moving figures above the floor even on the dim city maps.
      colour += .08 * diffuseColor.rgb;
    #endif
    colour += rim * (vec3(.23,.16,.075) + .28 * diffuseColor.rgb);
    outgoingLight = eg_paper(colour, stroke * shade * .64);
  }`;
