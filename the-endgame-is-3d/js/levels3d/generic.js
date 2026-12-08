// The Endgame is 3D: the level module used for any level that has none of its own yet. A plain sunlit meadow the size
// of the map (the engine fades it into forest floor beyond the map's edges, except along an axis that wraps), grass
// everywhere, no scenery, the default camera (the 2D game's 320×180 window on g.cam). It is also the smallest example
// of the module interface: see docs/engine-core.md.

// meadow greens, earth, forest shadow, flowers: the Level 1 palette (index 8 is the forest floor beyond the map)
export const MEADOW_COLS = ['#4f772d', '#66903f', '#7fb069', '#a7c957', '#8a6a44', '#a88456', '#c4a06a', '#d8bb84', '#2d4a3e', '#efe2bc', '#ece3a6', '#eab6be'];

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
    c = mix(c, vec3(1.0, 0.9, 0.67), smoothstep(0.45, 0.75, n) * 0.07);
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

export default {
  id: 'generic',
  assets: [],
  palette: { beyond: MEADOW_COLS[8] },
  ground(m, ctx) {
    return {
      key: 'meadow', programKey: 'ground-meadow',   // (one shader for every level that uses this meadow)
      uniforms: { uSeed: { value: ((m.seed ?? 0) % 1000) / 37 }, uGC: { value: MEADOW_COLS.map(c => new ctx.THREE.Color(c)) } },
      fragmentHead: MEADOW_HEAD,
      color: MEADOW_GLSL,
    };
  },
  decorate(m, ctx) {},
  grass(m, ctx) { ctx.scatterGrass(() => 1); },
};
