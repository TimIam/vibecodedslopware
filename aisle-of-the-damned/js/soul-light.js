// The Bone Pantry's ghosts and flames (tools/art/mon_pantry.py) are see-through, and how much depends on how you look at them:
// jelly is thin in the middle and thick along its edge, fire is the other way round. Both read their own normals, so no
// sorting, no second pass and no texture. Called for every loaded model; touches nothing but these two materials.
const VIEW = 'normalize( isPerspectiveMatrix( projectionMatrix ) ? - mvPosition.xyz : vec3( 0.0, 0.0, 1.0 ) )';
const HOOK = {
  aotd_ecto: sh => {
    sh.fragmentShader = sh.fragmentShader
      // wet on the crests, dull in the folds: one long highlight breaks into many
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( 0.62, 0.2, smoothstep( 0.06, 0.55, vColor.b ) );`)
      .replace('#include <opaque_fragment>', `{ float eNv = clamp( dot( normal, isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition ) ), 0.0, 1.0 ), eRim = pow( 1.0 - eNv, 2.2 );
        outgoingLight = mix( outgoingLight, vec3( 0.42, 0.2, 0.95 ), eRim * 0.6 * smoothstep( 0.02, 0.2, vColor.b ) ) + vColor.rgb * vec3( 0.16, 0.1, 0.26 );
        diffuseColor.a = mix( diffuseColor.a, 1.0, eRim * 0.75 ); }
      #include <opaque_fragment>`);
  },
  glow_soulfade: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vEdge = abs( dot( normalize( transformedNormal ), ${VIEW} ) );
        #else
          vEdge = 1.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep( 0.0, 0.45, vEdge );');
  },
};
function dress(mat) {
  const name = Object.keys(HOOK).find(k => mat?.name?.startsWith(k));
  if (!name || mat.userData.soul) return mat;
  mat.userData.soul = true; if (name === 'aotd_ecto') mat.depthWrite = true;      // one skin of him, not every fold behind it
  const prev = mat.onBeforeCompile, clone = mat.clone;
  mat.onBeforeCompile = function (sh, r) { prev?.call(this, sh, r); HOOK[name](sh); };
  mat.customProgramCacheKey = () => 'soul|' + name;
  mat.clone = function () { const c = clone.call(this); delete c.userData.soul; return dress(c); };      // three's clone drops the hook
  return mat;
}
export function dressSoul(root) { root?.traverse(m => { if (m.isMesh && !Array.isArray(m.material)) dress(m.material); }); }
