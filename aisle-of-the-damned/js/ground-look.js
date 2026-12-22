// Aisle of the Damned: a plain look for each kind of special ground, for a dungeon whose pack (js/dungeons/<id>-view.js) has no floor
// shader of its own yet, so you can always see what you are about to step on. js/hazards.js says what each one does.
/** GLSL for a floor with no look of its own: `cf.b` is metres into the special ground (cave-view.js floor fragment). */
export function groundLook(kind) {
  const L = {
    ice: `vec3 q = mix(vec3(0.2, 0.42, 0.58), vec3(0.5, 0.74, 0.86), caveNoise(p * 0.5)); float cr = abs(caveNoise(p * 0.9) - 0.5) + abs(caveNoise(p * 2.3 + 7.0) - 0.5) * 0.4; q += (1.0 - smoothstep(0.0, 0.035, cr)) * 0.3; gr = 0.08;`,
    wax: `float ck = mod(floor(p.x / 1.2) + floor(p.y / 1.2), 2.0); vec3 q = mix(vec3(0.3, 0.2, 0.11), vec3(0.52, 0.4, 0.24), ck); gr = 0.1;`,
    mud: `float n = caveNoise(p * 1.3) * 0.6 + caveNoise(p * 4.1) * 0.4; vec3 q = mix(vec3(0.075, 0.048, 0.028), vec3(0.19, 0.12, 0.07), n); gr = mix(0.18, 0.7, smoothstep(0.35, 0.6, n));`,
    lint: `float n = caveNoise(p * 2.2) * 0.5 + caveNoise(p * 7.0) * 0.5; vec3 q = mix(vec3(0.27, 0.26, 0.33), vec3(0.6, 0.58, 0.66), n); gr = 1.0;`,
    spores: `float n = caveNoise(p * 2.0) * 0.55 + caveNoise(p * 6.0) * 0.45; vec3 q = mix(vec3(0.05, 0.13, 0.12), vec3(0.16, 0.36, 0.3), n); gr = 0.85;`,
    bones: `vec2 w = p * 3.2; float a = abs(caveNoise(w * vec2(0.5, 2.6)) - 0.5), b = abs(caveNoise((w + 5.0) * vec2(2.6, 0.5)) - 0.5); vec3 q = mix(vec3(0.2, 0.16, 0.12), vec3(0.78, 0.71, 0.56), smoothstep(0.12, 0.02, min(a, b))); gr = 0.7;`,
    embers: `float n = caveNoise(p * 1.7) * 0.5 + caveNoise(p * 5.0 + 3.0) * 0.5; vec3 q = mix(vec3(0.03, 0.025, 0.025), vec3(0.12, 0.09, 0.08), n); gr = 0.95; float hot = smoothstep(0.13, 0.0, abs(caveNoise(p * 2.4 + 11.0) - 0.5)) * (0.45 + 0.55 * caveNoise(p * 0.8 + uTimeC * 0.35)); groundGlow = vec3(1.7, 0.36, 0.05) * hot * on;`,
  }[kind];
  // (in the emissive step, which comes after the floor's own texture has coloured and bent everything: this lies on top of it)
  return L ? { emissive: `{ vec3 cf = caveField(vCave.xz), groundGlow = vec3(0.0); vec2 p = vCave.xz; float on = smoothstep(-0.12, 0.22, cf.b + (caveNoise(p * 3.0) - 0.5) * 0.3), gr = 0.9;
    if (on > 0.0) { ${L} q *= mix(0.5, 1.0, smoothstep(-0.1, 1.5, cf.r)); diffuseColor.rgb = mix(diffuseColor.rgb, q, on * 0.94); roughnessFactor = mix(roughnessFactor, gr, on);
      normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), on * ${kind === 'ice' || kind === 'wax' ? '0.92' : '0.4'})); totalEmissiveRadiance += groundGlow; } }` } : null;
}
