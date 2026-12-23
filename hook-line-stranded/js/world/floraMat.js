// Plant and rock materials: MeshStandardMaterial plus wind, light through leaves, snow boughs and world-space stone.
// Geometry carries `aWind` = (trunk sway in metres, flutter in metres, phase, 1 = plain colour without the picture).
// Works for plain, instanced and batched meshes, and the shadow materials move with the same wind. Owner: flora.
import * as THREE from 'three';
import * as T from './floraTex.js';

export const wind = { uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) } }; // direction x, z, strength, time

const VERT_PARS = /* glsl */`
attribute vec4 aWind; uniform vec4 uWind; varying float vSolid;
`;
const VERT = /* glsl */`
{
  vSolid = aWind.w;
  mat4 wm = modelMatrix;
  #ifdef USE_BATCHING
    wm = wm * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    wm = wm * instanceMatrix;
  #endif
  vec3 wo = wm[3].xyz; float tt = uWind.w, al = dot(wo.xz, uWind.xy);
  float gust = 0.55 + 0.3 * sin(tt * 0.42 - al * 0.07) + 0.2 * sin(tt * 0.91 - al * 0.13 + wo.x * 0.05);
  float ph = aWind.z + wo.x * 1.7 + wo.z * 2.3;
  vec3 off = vec3(uWind.x, 0.0, uWind.y) * aWind.x * (gust * 0.8 + 0.22 * sin(tt * 1.25 + wo.x + wo.z * 1.3));
  off += aWind.y * (0.35 + gust) * vec3(sin(tt * 2.9 + ph), 0.9 * sin(tt * 2.1 + ph * 1.3 + 1.0), cos(tt * 2.5 + ph * 0.9));
  transformed += (transpose(mat3(wm)) * off) * uWind.z / max(dot(wm[0].xyz, wm[0].xyz), 1e-4);
}
`;
const cutMap = (size, snow, solid = 'vec4(1.0)', boost = 0.24) => /* glsl */`
#ifdef USE_MAP
  vec2 fuv = vMapUv;
  ${snow ? 'if (gl_FrontFacing) fuv.x += 0.5; else if (mod(vMapUv.y, 0.5) > 0.36) fuv.x += 0.5;' : ''}
  vec4 tx = texture2D(map, fuv);
  ${size ? `{ vec2 dd = max(fwidth(vMapUv), vec2(1e-6)) * ${size}.0; tx.a *= 1.0 + ${boost} * max(0.0, log2(max(dd.x, dd.y))); }` : ''}
  if (vSolid > 0.5) tx = ${solid};
  diffuseColor *= tx;
#endif
`;
const LEAF_LIGHT = /* glsl */`
#include <lights_physical_pars_fragment>
uniform vec3 uTrans;
void RE_Direct_Leaf(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
  RE_Direct_Physical(l, p, n, v, cn, m, r);
  float back = saturate(-dot(n, l.direction)), toward = pow(saturate(dot(-v, l.direction)), 5.0);
  float solid = step(0.5, vSolid);
  r.directDiffuse += l.color * m.diffuseColor * uTrans * RECIPROCAL_PI * (0.75 * back + 1.1 * toward + 0.12) * (1.0 - solid);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
const share = o => { o.userData.shared = true; return o; };
function hookWind(mat, key, extra) {
  mat.customProgramCacheKey = () => 'flora_' + key;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWind = wind.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSolid;');
    extra?.(sh);
  };
  return share(mat);
}

const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const depth = (key, size, map, snow) => once('depth_' + key, () => hookWind(new THREE.MeshDepthMaterial({ map: size ? map : null, alphaTest: size ? 0.45 : 0, side: THREE.DoubleSide }), 'depth_' + (size ? size + (snow ? 's' : '') : 'plain'),
  sh => { if (size) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', cutMap(size, false)); }));

// tex: {map, normalMap?, size (0 = no cut-out)}; flip: leaves with real sides (fronds) turn their normal, canopies do not
function leafMaterial(key, tex, { trans = [1.1, 1.35, 0.4], roughness = 0.55, flip = false, snow = false, normalScale = 0.7, alphaTest = 0.45 } = {}) {
  return once('leaf_' + key, () => {
    const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normalMap || null, roughness, vertexColors: true, side: THREE.DoubleSide, alphaTest: tex.size ? alphaTest : 0 });
    m.normalScale.setScalar(normalScale);
    m.envMapIntensity = 0.85;
    hookWind(m, `leaf_${tex.size}_${flip}_${snow}_${key.startsWith('pine')}_${key === 'fern'}`, sh => {
      sh.uniforms.uTrans = { value: new THREE.Vector3(...trans) };
      let f = sh.fragmentShader.replace('#include <map_fragment>', cutMap(tex.size, snow, undefined, key.startsWith('pine') ? 0.14 : 0.24) + (snow ? 'if (!gl_FrontFacing && vSolid < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.74), 0.12 + 0.3 * smoothstep(0.25, 0.48, mod(vMapUv.y, 0.5)));' : '')).replace('#include <lights_physical_pars_fragment>', LEAF_LIGHT);
      // leaf cards seen edge-on would show as spears: let them vanish instead
      if (!flip && tex.size && !key.startsWith('pine')) f = f.replace('if (vSolid > 0.5) tx =', 'tx.a *= smoothstep(0.06, 0.34, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));\n  if (vSolid > 0.5) tx =');
      if (!flip) f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      // a face seen edge-on or from behind must not mirror the sky: it bleached canopy undersides grey
      f = f.replace('#include <lights_fragment_begin>', '{ float fr = smoothstep(0.05, 0.6, dot(normal, normalize(vViewPosition))); material.specularColor *= fr; material.specularColorBlended *= fr; material.specularF90 *= fr; }\n#include <lights_fragment_begin>');
      f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        { float occ = ${flip && !snow && key !== 'fern' ? '0.7' : '0.4'} * smoothstep(0.1, 0.9, vColor.g); material.specularColor *= occ; material.specularColorBlended *= occ; material.specularF90 *= occ; }`);
      if (snow) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat snowy = max(step(0.5, vSolid), smoothstep(0.35, 0.6, diffuseColor.b)); roughnessFactor = mix(0.8, 0.62, snowy);');
      sh.fragmentShader = f;
    });
    m.userData.depth = depth(tex.size ? key : 'plain', tex.size, tex.map, snow);
    return m;
  });
}
export const leaves = {
  palm: () => leafMaterial('palm', T.blade(), { flip: true, roughness: 0.42, trans: [1.25, 1.5, 0.35] }),
  blade: () => leafMaterial('blade', T.blade(), { flip: false, roughness: 0.6, trans: [1.2, 1.4, 0.4] }),
  petal: () => leafMaterial('petal', T.blade(), { flip: false, roughness: 0.6, trans: [0.9, 0.9, 0.9] }),
  broadleaf: () => leafMaterial('broadleaf', T.sprays.broadleaf()),
  mangrove: () => leafMaterial('mangrove', T.sprays.mangrove(), { roughness: 0.4 }),
  bush: () => leafMaterial('bush', T.sprays.bush(), { roughness: 0.48 }),
  blossom: () => leafMaterial('blossom', T.sprays.blossom(), { roughness: 0.7, trans: [1.0, 0.72, 0.8], normalScale: 0.5 }),
  fern: () => leafMaterial('fern', T.fern(), { flip: true, roughness: 0.55 }),
  pine: () => leafMaterial('pine', T.conifer(), { roughness: 0.7, trans: [0.5, 0.6, 0.3] }),
  pineSnow: () => leafMaterial('pineSnow', T.conifer(), { snow: true, flip: true, roughness: 0.75, trans: [0.12, 0.13, 0.13] }),
};
export const wood = kind => once('wood_' + kind, () => {
  const t = T.bark(kind), m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: kind === 'blossom' ? 0.62 : 0.88, vertexColors: true });
  m.normalScale.setScalar(1.1);
  hookWind(m, 'wood', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', cutMap(0, false, 'vec4(vec3(0.8), 1.0)')); });
  m.userData.depth = depth('plain', 0);
  return m;
});

/* ---------- stone: triplanar in world space, wet and weedy at the waterline, optional moss on top ---------- */
const ROCK_FRAG_PARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN; uniform sampler2D mossMap; uniform sampler2D mossNor; uniform float uMoss;
vec3 rkN; float rkMoss; float rkWet;
vec4 tri(sampler2D s, vec3 p, vec3 w) { return texture2D(s, p.zy) * w.x + texture2D(s, p.xz) * w.y + texture2D(s, p.xy) * w.z; }
vec3 triN(sampler2D s, vec3 p, vec3 w, vec3 n, float k) {
  vec3 a = texture2D(s, p.zy).xyz * 2.0 - 1.0, b = texture2D(s, p.xz).xyz * 2.0 - 1.0, c = texture2D(s, p.xy).xyz * 2.0 - 1.0;
  a.xy *= k; b.xy *= k; c.xy *= k;
  return normalize(vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z + n);
}
`;
export const rock = kind => once('rock_' + kind, () => {
  const base = T.stone(kind === 'mossy' ? 'granite' : kind), moss = T.stone('moss'), dark = kind === 'basalt';
  const m = new THREE.MeshStandardMaterial({ map: base.map, normalMap: base.normalMap, roughness: dark ? 0.78 : 0.9, vertexColors: true });
  m.customProgramCacheKey = () => 'flora_rock';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { mossMap: { value: moss.map }, mossNor: { value: moss.normalMap }, uMoss: { value: kind === 'mossy' ? 1 : 0 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        { mat4 wm = modelMatrix;
          #ifdef USE_BATCHING
            wm = wm * batchingMatrix;
          #endif
          #ifdef USE_INSTANCING
            wm = wm * instanceMatrix;
          #endif
          vWP = (wm * vec4(transformed, 1.0)).xyz; vWN = inverseTransformDirection(transformedNormal, viewMatrix); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ROCK_FRAG_PARS)
      .replace('#include <map_fragment>', /* glsl */`
        vec3 wn = normalize(vWN), tw = pow(abs(wn), vec3(5.0)); tw /= tw.x + tw.y + tw.z;
        vec4 tA = tri(map, vWP * 0.62, tw), tB = tri(map, vWP.zxy * 0.17 + 0.37, tw.zxy);
        diffuseColor.rgb *= tA.rgb * mix(vec3(1.0), tB.rgb / max(vec3(0.02), vec3(dot(tB.rgb, vec3(0.333)))) , 0.35) * (0.55 + 1.6 * dot(tB.rgb, vec3(0.333)) ${dark ? '* 4.0' : ''});
        rkN = triN(normalMap, vWP * 0.62, tw, wn, 1.0);
        rkN = normalize(rkN + 0.55 * (triN(normalMap, vWP.zxy * 0.17 + 0.37, tw.zxy, wn.zxy, 1.0).yzx - wn));
        float mh = texture2D(mossMap, vWP.xz * 0.21).g + texture2D(mossMap, vWP.xz * 0.07 + 0.3).g;
        rkMoss = uMoss * smoothstep(0.28, 0.62, wn.y * 0.75 + (mh - 0.35) * 0.9 + 0.1);
        if (rkMoss > 0.001) {
          diffuseColor.rgb = mix(diffuseColor.rgb, tri(mossMap, vWP * 1.4, tw).rgb * (0.55 + 0.45 * vColor.r), rkMoss);
          rkN = normalize(mix(rkN, triN(mossNor, vWP * 1.4, tw, wn, 1.0), rkMoss));
        }
        float wy = vWP.y + (tA.g - 0.3) * 0.35;
        rkWet = smoothstep(0.42, 0.06, wy);
        float weed = smoothstep(0.24, 0.0, wy) * smoothstep(-1.6, -0.1, vWP.y) * 0.55;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.40, 0.36), rkWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.055, 0.018) * (0.6 + 2.0 * tA.g), weed);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + rkMoss * 0.1, 0.24, rkWet * 0.85);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rkN, 0.0)).xyz);');
  };
  return share(m);
});
