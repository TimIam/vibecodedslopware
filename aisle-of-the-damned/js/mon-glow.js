// The lights of the mushroom people (tools/art/mon_deeps.py), dressed at load like the surface library does for srfw_*.
//   glowv_*   one material for every light of a model: its vertex paint is the light. A hot core, a deep rim, any hue; it
//             also falls off where the surface turns away, so an eye is a lamp and not a sticker.
//   _GLOW     light inside a skin: a number per vertex (0 none, 1 strong) on any material of the model. The skin keeps its
//             paint and its texture and shines from within in its own hue: a ripe puffball, a wing with a lamp behind it,
//             a face under lit gills. No extra triangles, no extra draw call. It breathes a little.
//   srfw_skin9  the skin of a puffball (tools/art/mon_deeps_bosses.py): cracked into cells like dry mud, from the rest pose.
//             It holds a little light of its own, so that cream stays cream in a blue cave.
//             What is painted red or orange (lips, cheeks, light on the skin) stays whole.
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
function cracked(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = after(after(sh.vertexShader, 'common', 'varying vec3 vPuffP;'), 'begin_vertex', 'vPuffP = position;');
    sh.fragmentShader = after(after(after(after(sh.fragmentShader, 'common', `varying vec3 vPuffP; float puffH, puffOld;
    vec3 puffR(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    vec3 puffCell(vec3 p) { vec3 c = floor(p), f = p - c; float a = 9.0, b = 9.0, id = 0.0;      // the nearest and the second nearest middle of a cell
      for (int i = 0; i < 27; i++) { vec3 o = vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0, h = puffR(c + o + 50.0), r = o + 0.15 + 0.7 * h - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; }
      return vec3(sqrt(a), sqrt(b), id); }`), 'color_fragment', `
    { vec3 hc = vPuffP.y > 1.98 ? vec3(0.0, 2.47, -0.40) : vPuffP.x > 0.2 ? vec3(0.83, 1.40, 0.16) : vec3(-0.52, 1.40, 0.10), hd = vPuffP - hc, hn = normalize(hd);      // the three heads: big quiet plates on face and cheek, small dark ones over the crown and down the back
      float old = smoothstep(-0.35, 0.85, 0.55 * hn.y - 0.80 * hn.z); puffOld = old; vec3 q = hc * 9.5 + hd * mix(5.8, 12.0, old); q += 0.30 * sin(q.yzx * 1.7 + 1.7); vec3 c = puffCell(q); float w = max(0.0, fwidth(q.x) + fwidth(q.y) + fwidth(q.z)), gap = c.y - c.x, far = 1.0 - smoothstep(0.35, 1.1, w);
      float ok = smoothstep(0.38, 0.62, vColor.g / max(vColor.r, 0.004)), crack = (1.0 - smoothstep(0.02, 0.12 + w, gap)) * ok * far;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94 + 0.12 * c.z) * (0.92 + 0.13 * smoothstep(0.10, 0.55, gap)), ok) * mix(vec3(1.0), vec3(0.44, 0.35, 0.29), crack * mix(0.34, 0.92, old)) * mix(1.0, 0.80, old * ok);
      puffH = smoothstep(0.0, 0.32, gap) * ok * far * mix(0.006, 0.010, old); }`), 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.27, 0.225, 0.165) * (1.0 - 0.55 * puffOld);'), 'normal_fragment_maps', `
    { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (dFdx(puffH) * r1 + dFdy(puffH) * r2)); }`);
  };
  mat.customProgramCacheKey = () => 'puff-skin';
}
// Gillmaster Fenn. His hat is felt: seen edge-on with the rim light behind it, it must not burn out to a white strip. His skin: a little light of its own, for a face under a brim.
const FELT = 'material.specularF90 *= 0.08; material.specularColorBlended *= 0.35;';
function felt(mat) { mat.onBeforeCompile = sh => { sh.fragmentShader = after(sh.fragmentShader, 'lights_physical_fragment', FELT); }; mat.customProgramCacheKey = () => 'cap-felt'; }
function sallow(mat) { mat.onBeforeCompile = sh => { sh.fragmentShader = after(after(sh.fragmentShader, 'lights_physical_fragment', FELT), 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.19, 0.17, 0.13);'); }; mat.customProgramCacheKey = () => 'sallow-skin'; }
// The choir's linen: the library's weave at a third of its strength, and a warm light of its own so that ivory is not grey in a blue cave.
function linen(mat) { mat.onBeforeCompile = sh => { sh.fragmentShader = after(after(after(sh.fragmentShader, 'color_fragment', '#ifdef LINEN\n diffuseColor.rgb /= mix(vec3(1.0), max(srfCol.rgb, vec3(0.2)), 0.65);\n#endif'), 'normal_fragment_maps', 'normal = normalize(mix(nonPerturbedNormal, normal, 0.30));'), 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.17, 0.135, 0.085);'); }; mat.defines = { ...mat.defines, LINEN: '' }; mat.customProgramCacheKey = () => 'linen'; }
function dress(mat, how) {
  if (!mat?.isMeshStandardMaterial || done.has(mat)) return mat;
  done.add(mat); how(mat); mat.needsUpdate = true;
  const clone = mat.clone; mat.clone = function () { return dress(clone.call(this), how); };      // three's clone drops the hooks
  return mat;
}
export function dressGlow(root) {      // before dressScene: the surface goes on over it
  root?.traverse(m => { if (m.isMesh) { if (/^glowv/.test(m.material?.name)) dress(m.material, lamp); else if (/^srfw_skin9$/.test(m.material?.name)) dress(m.material, cracked); else if (/^srfw_cloth9$/.test(m.material?.name)) dress(m.material, linen); else if (/^srfw_mushroom_cap9$/.test(m.material?.name)) dress(m.material, felt); else if (/^srfw_skin8$/.test(m.material?.name)) dress(m.material, sallow); else if (m.geometry.attributes._glow) dress(m.material, within); } });
  return root;
}
