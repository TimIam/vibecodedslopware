// Fire on models. A GLB material whose name starts with 'fire' burns: its light is its vertex paint (dark paint stays dark,
// so one mesh can run from cold iron to white heat), the edges of a flame are redder than its heart, and brighter bands
// climb through it. One program, one shared clock, no textures. tools/art/mon_bosses_ember.py paints for it.
const clock = { value: 0 };
const NOISE = /* glsl */`
  varying vec3 vFire; uniform float uFireT;
  float fireH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float fireN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fireH(i), fireH(i + vec3(1, 0, 0)), f.x), mix(fireH(i + vec3(0, 1, 0)), fireH(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(fireH(i + vec3(0, 0, 1)), fireH(i + vec3(1, 0, 1)), f.x), mix(fireH(i + vec3(0, 1, 1)), fireH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const BURN = /* glsl */`
  { vec3 fc = vColor.rgb; float heat = smoothstep(0.12, 0.55, max(fc.r, max(fc.g, fc.b)));
    vec3 fq = vFire * vec3(4.2, 2.3, 4.2) - vec3(0.0, uFireT * 3.1, 0.0);
    float fn = fireN(fq) * 0.62 + fireN(fq * 2.17 + 7.7) * 0.38, core = smoothstep(0.2, 1.0, abs(dot(normal, normalize(vViewPosition))) * 0.62 + fn * 0.78 - 0.1);
    totalEmissiveRadiance += fc * mix(vec3(0.80, 0.26, 0.12), vec3(1.12, 1.12, 1.0), core) * (heat * (0.72 + 0.62 * fn));
    diffuseColor.rgb *= 1.0 - 0.8 * heat; }`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);

function burn(mat) {
  if (!mat?.isMeshStandardMaterial || !/^fire/.test(mat.name) || mat.userData.burns) return mat;
  mat.userData.burns = true; mat.emissive.setRGB(0, 0, 0); mat.emissiveIntensity = 1;      // what is in the file is for viewers that cannot do this
  hook(mat); mat.needsUpdate = true;
  return mat;
}
function hook(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.uFireT = clock;
    s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vFire;'), 'begin_vertex', 'vFire = position;');      // the rest pose: the bands do not swim
    s.fragmentShader = after(after(s.fragmentShader, 'common', NOISE), 'emissivemap_fragment', BURN);
  };
  mat.customProgramCacheKey = () => '|fire';
  mat.onBeforeRender = () => { clock.value = performance.now() / 1000 % 3600; };
  const clone = mat.clone; mat.clone = function () { return hook(clone.call(this)); };      // three's clone drops the hooks
  return mat;
}
export function dressFire(root) { root?.traverse(m => { if (m.isMesh) Array.isArray(m.material) ? m.material.forEach(burn) : burn(m.material); }); return root; }
