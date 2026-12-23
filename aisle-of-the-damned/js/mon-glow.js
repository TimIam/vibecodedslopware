// The lights of the mushroom people (tools/art/mon_deeps.py), dressed at load like the surface library does for srfw_*.
//   glowv_*   one material for every light of a model: its vertex paint is the light. A hot core, a deep rim, any hue; it
//             also falls off where the surface turns away, so an eye is a lamp and not a sticker.
//   _GLOW     light inside a skin: a number per vertex (0 none, 1 strong) on any material of the model. The skin keeps its
//             paint and its texture and shines from within in its own hue: a ripe puffball, a wing with a lamp behind it,
//             a face under lit gills. No extra triangles, no extra draw call. It breathes a little.
const clock = { get value() { return performance.now() / 1000 % 3600; } };
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const done = new WeakSet();

function lamp(mat) {
  mat.onBeforeCompile = sh => { sh.fragmentShader = after(sh.fragmentShader, 'emissivemap_fragment', `
    { float gk = abs(dot(normalize(normal), normalize(vViewPosition))); totalEmissiveRadiance *= pow(max(vColor.rgb, vec3(0.0005)), vec3(1.35 - 0.35 * gk)) * mix(0.5, 1.0, gk); diffuseColor.rgb *= 0.22; }`); };
  mat.customProgramCacheKey = () => 'glowv';
}
function within(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uGlowT = clock;
    sh.vertexShader = after(after(sh.vertexShader, 'common', 'attribute float _glow; varying vec2 vGlowK;'), 'begin_vertex', 'vGlowK = vec2(_glow, position.y * 2.6 + position.x);');
    sh.fragmentShader = after(after(sh.fragmentShader, 'common', 'varying vec2 vGlowK; uniform float uGlowT;'), 'emissivemap_fragment', `
    { vec3 gl = max(vColor.rgb, vec3(0.0)), gc = gl / max(0.004, max(gl.r, max(gl.g, gl.b)));      // MSAA extrapolates paint below zero at small triangles, and pow of that is NaN
      totalEmissiveRadiance += pow(gc, vec3(1.6)) * vGlowK.x * vGlowK.x * (0.9 + 0.1 * sin(uGlowT * 2.1 - vGlowK.y)); }`);
  };
  mat.customProgramCacheKey = () => 'glow-in';
}
function dress(mat, how) {
  if (!mat?.isMeshStandardMaterial || done.has(mat)) return mat;
  done.add(mat); how(mat); mat.needsUpdate = true;
  const clone = mat.clone; mat.clone = function () { return dress(clone.call(this), how); };      // three's clone drops the hooks
  return mat;
}
export function dressGlow(root) {      // before dressScene: the surface goes on over it
  root?.traverse(m => { if (m.isMesh) { if (/^glowv/.test(m.material?.name)) dress(m.material, lamp); else if (m.geometry.attributes._glow) dress(m.material, within); } });
  return root;
}
