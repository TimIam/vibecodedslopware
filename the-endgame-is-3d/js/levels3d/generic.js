import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
import { style } from '../style3d.js';
// The Endgame is 3D: the level module used for any level that has none of its own yet. A moonlit meadow the size
// of the map (the engine fades it into forest floor beyond the map's edges, except along an axis that wraps), grass
// everywhere, no scenery, the default camera (the 2D game's 320×180 window on g.cam). It is also the smallest example
// of the module interface: see docs/engine-core.md.

// night grass, ochre, forest shadow, flowers: the Level 1 palette (index 8 is the forest floor beyond the map)
export const MEADOW_COLS = {
  storybook: ['#4f772d', '#66903f', '#7fb069', '#a7c957', '#8a6a44', '#a88456', '#c4a06a', '#d8bb84', '#2d4a3e', '#efe2bc', '#ece3a6', '#eab6be'],
  moonrise: ['#101a37', '#16314b', '#246074', '#448984', '#582634', '#9a4934', '#da833f', '#ffc566', '#111c31', '#ffcb72', '#ffe8ab', '#ff5935'],
  ashen: ['#2b2934', '#423c42', '#645959', '#82756a', '#382327', '#8e5334', '#ab8052', '#f8bb71', '#25212a', '#ffcda2', '#fb9134', '#c74229'],
  sugar: ['#57b582', '#79cf78', '#9bdd7b', '#ccee86', '#e59aac', '#f7bfa2', '#ffd6ae', '#ffe8c9', '#64bb9e', '#ffffff', '#ffe850', '#ff80bc'],
  storm: ['#29534b', '#72a035', '#9eba31', '#e7c73d', '#77361f', '#b15f28', '#dd9143', '#ffc95c', '#18483c', '#ffeeb1', '#ffca16', '#ff5060'],
  choir: ['#22252d', '#373f40', '#58564e', '#726e56', '#1f171a', '#563e35', '#827053', '#b09766', '#273134', '#bfcd76', '#9dbc52', '#922024'],
  brass: ['#2a3138', '#424b51', '#5d6567', '#7d8381', '#33251f', '#6d4a37', '#a5764a', '#d9b077', '#293137', '#f1e2bd', '#dba23c', '#c4633c'],
  dust: ['#342d26', '#575648', '#8a7964', '#a99978', '#322921', '#745040', '#b18f5f', '#e2c395', '#396053', '#f7ac41', '#95c955', '#a54425'],
};

// GLSL for a ground `color` block: paints the meadow into `c` at world position `p` (needs uniform vec3 uGC[12] and
// float uSeed, declared by MEADOW_HEAD). Levels may put this first and paint their roads and fields over it.
export const MEADOW_HEAD = /* glsl */`uniform float uSeed; uniform vec3 uGC[12];`;
export const MEADOW_GLSL = /* glsl */`
  {
    // (big, gentle variation: a bright, even meadow, a few darker hollows, warm where the sun sits on it)
    float n = eg_fbm(p / 60.0 + uSeed) * 0.75 + eg_noise(p / 12.0 + 40.0) * 0.25;
    c = mix(uGC[1], uGC[2], 0.6 + 0.4 * smoothstep(0.22, 0.5, n));
    c = mix(c, uGC[3], smoothstep(0.55, 0.8, n) * 0.55);
    c = mix(c, uGC[0], smoothstep(0.24, 0.1, n) * 0.25);
    c = mix(c, (uMoonrise ? vec3(0.07, 0.34, 0.36) : vec3(1.0, 0.9, 0.67)), smoothstep(0.45, 0.75, n) * 0.07);
    // the big light-and-shade rhythm of a painted meadow
    float big = eg_fbm(p / 105.0 + uSeed * 0.37 + 21.0);
    float sunP = smoothstep(0.5, 0.68, big), shadeP = smoothstep(0.46, 0.3, big);
    c = mix(c, uGC[3] * 1.04, sunP * 0.5);
    c *= 1.0 + sunP * 0.1;
    c = mix(c, mix(uGC[0], uGC[8], 0.4), shadeP * 0.45);
    c *= 1.0 - shadeP * 0.1;
    // soft painterly strokes along the wind
    float st = eg_noise(vec2(p.x * 0.09 + p.y * 0.05, p.y * 0.6 - p.x * 0.1));
    c *= 0.95 + st * 0.08;
  }`;

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#543734' },
  storybook: { beyond: MEADOW_COLS.storybook[8] },
  moonrise: { beyond: MEADOW_COLS.moonrise[8] },
};

export default {
  id: 'generic',
  assets: [],
  get palette() { return lighting[style]; },
  ground(m, ctx) {
    return {
      key: 'meadow', programKey: 'ground-meadow',   // (one shader for every level that uses this meadow)
      uniforms: { uSeed: { value: ((m.seed ?? 0) % 1000) / 37 }, uGC: { value: MEADOW_COLS[style].map(c => new ctx.THREE.Color(c)) } },
      fragmentHead: MEADOW_HEAD,
      color: MEADOW_GLSL,
    };
  },
  decorate(m, ctx) {},
  grass(m, ctx) { ctx.scatterGrass(() => 1); },
};
