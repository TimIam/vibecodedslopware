// The Bone Pantry's ghosts and flames (tools/art/mon_pantry.py) are see-through, and how much depends on how you look at them:
// jelly is thin in the middle and thick along its edge, fire is the other way round. Both read their own normals, so no
// sorting, no second pass and no texture. Called for every loaded model; touches nothing but these two materials and the
// two of the Pantry Ghoul, whose surfaces carry marks finer than his triangles, drawn from the rest position (metres, y up, z front):
//   srfw_skin_813    hide kept too long: pores, blotches, liver spots, veins down the arms, over the shared skin tile
//   srfw_paper_813   butcher's paper: folds pressed into it, a grease stain you can see through
const VIEW = 'normalize( isPerspectiveMatrix( projectionMatrix ) ? - mvPosition.xyz : vec3( 0.0, 0.0, 1.0 ) )';
const NOISE = `
  float pgH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float pgN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(pgH(i), pgH(i + vec3(1, 0, 0)), f.x), mix(pgH(i + vec3(0, 1, 0)), pgH(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(pgH(i + vec3(0, 0, 1)), pgH(i + vec3(1, 0, 1)), f.x), mix(pgH(i + vec3(0, 1, 1)), pgH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float pgBump = 0.0;`;
// lean the normal by a height worked out in the fragment (metres)
const BUMP = `#include <normal_fragment_maps>
  { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), r1 = cross( q1, normal ), r2 = cross( normal, q0 ); float dt = dot( q0, r1 ), px = length( q0 ) + length( q1 );
    vec2 dh = vec2( dFdx( pgBump ), dFdy( pgBump ) ) * smoothstep( 0.012, 0.003, px ); normal = normalize( abs( dt ) * normal - sign( dt ) * ( dh.x * r1 + dh.y * r2 ) ); }`;
const painted = (colour, vert = '') => sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPg, vPgN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPg = position; vPgN = normal;' + vert);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPg, vPgN;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + colour).replace('#include <normal_fragment_maps>', BUMP);
};
const HOOK = {
  srfw_skin_813: painted(`{
    vec3 p = vPg; float up = smoothstep( -0.1, 0.6, vPgN.y ), arm = smoothstep( 0.24, 0.32, abs( p.x ) ), hi = smoothstep( 0.85, 1.05, p.y );
    float b = pgN( p * vec3( 13.0, 9.0, 13.0 ) + 4.0 ), b2 = pgN( p * 34.0 );
    diffuseColor.rgb *= mix( vec3( 0.62, 0.58, 0.74 ), vec3( 1.22, 1.24, 1.08 ), smoothstep( 0.22, 0.75, b * 0.75 + b2 * 0.25 ) );      // blotched, violet where it is dead and sallow where it is not
    float pore = smoothstep( 0.72, 0.9, pgN( p * 150.0 ) );
    float cr = abs( pgN( p * vec3( 20.0, 44.0, 20.0 ) + 9.0 ) - 0.5 ); float wr = smoothstep( 0.1, 0.0, cr ) * ( 0.35 + 0.65 * smoothstep( 0.35, 0.6, pgN( p * 6.0 + 2.0 ) ) );      // creases, finer than the mesh
    diffuseColor.rgb *= 1.12 - 0.19 * wr - 0.12 * pore;
    float v1 = abs( pgN( p * vec3( 15.0, 5.0, 15.0 ) + 31.0 ) - 0.5 ), v2 = smoothstep( 0.42, 0.55, pgN( p * 7.0 + 60.0 ) );                    // veins run the long way of an arm
    float vein = smoothstep( 0.045, 0.012, v1 ) * v2 * max( arm * smoothstep( 0.42, 0.6, p.y ), 0.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.045, 0.16 ), 0.62 * vein );
    vec3 q = p * 21.0, h3; float spot = 0.0, ring = 0.0;                                                                       // liver spots, one to a cell and most cells without
    for ( int i = 0; i < 8; i ++ ) { vec3 o = floor( q - 0.5 ) + vec3( float( i & 1 ), float( ( i >> 1 ) & 1 ), float( ( i >> 2 ) & 1 ) );
      float h = pgH( o + 0.37 ); if ( h > 0.36 ) continue; h3 = vec3( fract( h * 91.7 ), fract( h * 47.3 ), fract( h * 153.1 ) );
      float d = length( q - o - 0.25 - 0.5 * h3 ) / ( 0.2 + 0.3 * fract( h * 23.0 ) ) + 0.5 * ( b2 - 0.5 ); spot = max( spot, smoothstep( 1.0, 0.72, d ) ); ring = max( ring, smoothstep( 1.35, 1.0, d ) ); }
    float where = up * smoothstep( 0.95, 1.12, p.y ) * smoothstep( 0.02, 0.1, dot( diffuseColor.rgb, vec3( 0.33 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.25, 1.2, 1.0 ), 0.5 * ( ring - spot ) * where ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.085, 0.045, 0.05 ), 0.72 * spot * where );
    pgBump = - 0.0011 * wr - 0.0003 * pore + 0.001 * vein + 0.004 * b2;
  }`),
  srfw_paper_813: painted(`{
    vec3 p = vPg; float f = 0.0, l = 0.0;
    vec4 k[2]; k[0] = vec4( 0.80, 0.60, 0.0, 0.50 ); k[1] = vec4( -0.30, 0.95, 0.0, 1.02 );      // where it was folded in the drawer
    for ( int i = 0; i < 2; i ++ ) { float d = dot( p, k[i].xyz ) - k[i].w + 0.006 * ( pgN( p * 11.0 + float( i ) ) - 0.5 ); f = max( f, smoothstep( 0.0065, 0.001, abs( d ) ) ); l = max( l, smoothstep( 0.007, 0.002, abs( d - 0.008 ) ) ); pgBump += 0.0035 * smoothstep( 0.014, 0.0, abs( d ) ); }
    float pale = smoothstep( 0.3, 0.55, vColor.g );                                                                                              // the paper, not the ink on it nor the red twine
    float n = pgN( p * 9.0 + 3.0 ) + 0.3 * pgN( p * 27.0 ), g = smoothstep( 0.92, 0.99, n ) , ge = g * smoothstep( 1.06, 0.99, n );
    diffuseColor.rgb *= 1.0 - pale * ( 0.17 * f + 0.10 * pgN( p * vec3( 60.0, 18.0, 60.0 ) ) ); diffuseColor.rgb *= 1.0 + 0.14 * l * pale;
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.80, 0.66, 0.44 ), pale * ( 0.55 * g + 0.35 * ge ) );
    pgBump += 0.004 * pgN( p * 16.0 );
  }`, '\n  vSrfP.x += 0.4;'),
  aotd_mop: painted(`{
    vec3 p = vPg; vec2 a = p.xz + 0.03 * vec2( pgN( p * 9.0 ), pgN( p * 9.0 + 7.0 ) );      // string hangs, so its fibres run with it
    float f = pgN( vec3( a.x * 210.0, p.y * 9.0, a.y * 210.0 ) ), g = pgN( vec3( a.x * 90.0, p.y * 6.0, a.y * 90.0 ) + 5.0 );
    diffuseColor.rgb *= 0.56 + 0.5 * f + 0.34 * g; pgBump = 0.0022 * g + 0.0016 * f;
  }`),
  aotd_ecto: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPg;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPg = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPg;' + NOISE)
      // what he has picked up off the floor hangs in him: bubbles that rise, dust and crumbs that sink, thinner the higher one looks
      .replace('#include <color_fragment>', `#include <color_fragment>
        float eLow = smoothstep( 0.62, 0.05, vPg.y ), eBody = 1.0 - smoothstep( 0.85, 0.95, vPg.y );
        { vec3 q = vPg * 17.0; float bub = 0.0, dust = 0.0;
          for ( int i = 0; i < 8; i ++ ) { vec3 o = floor( q - 0.5 ) + vec3( float( i & 1 ), float( ( i >> 1 ) & 1 ), float( ( i >> 2 ) & 1 ) ); float h = pgH( o + 0.71 ); if ( h > 0.34 ) continue;
            float d = length( q - o - 0.25 - 0.5 * vec3( fract( h * 91.7 ), fract( h * 47.3 ), fract( h * 153.1 ) ) ), r = 0.1 + 0.26 * fract( h * 23.0 );
            if ( h < 0.2 ) bub = max( bub, smoothstep( 0.075, 0.02, abs( d - r ) ) * 0.75 + 0.16 * step( d, r ) ); else dust = max( dust, smoothstep( r * 0.6, r * 0.42, d ) ); }
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.2, 0.9 ), 0.62 * bub * eBody * ( 0.35 + 0.65 * eLow ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.27, 0.2 ), 0.7 * dust * eLow * eBody );
          diffuseColor.rgb *= 0.78 + 0.44 * pgN( vPg * vec3( 9.0, 4.0, 9.0 ) ); }`)
      // the sharp highlights belong to the head, the hands and the puddle; the trunk is duller, and dullest in its folds
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( mix( 0.72, 0.4, smoothstep( 0.02, 0.2, vColor.r ) ), 0.19, max( smoothstep( 0.16, 0.42, vColor.r ), 0.72 * smoothstep( 0.14, 0.07, vPg.y ) ) );`)
      .replace('#include <opaque_fragment>', `{ float eNv = clamp( dot( normal, isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition ) ), 0.0, 1.0 ), eRim = pow( 1.0 - eNv, 2.2 );
        outgoingLight *= mix( 1.0, mix( 1.25, 0.62, smoothstep( 0.25, 0.95, eNv ) ), eBody );      // looked straight into he is deep, along his edge he is thin
        outgoingLight = mix( outgoingLight, vec3( 0.46, 0.25, 0.98 ), eRim * 0.68 * smoothstep( 0.01, 0.12, vColor.b ) ) + vColor.rgb * vec3( 0.13, 0.08, 0.2 );
        diffuseColor.a = mix( diffuseColor.a, 1.0, eRim * 0.75 ); }
      #include <opaque_fragment>`);
  },
  glow_soulfade: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vEdge = max( 0.0, dot( normalize( transformedNormal ), ${VIEW} ) );      // a corner that has turned away is gone, or the edge of a flame would be a cut line
        #else
          vEdge = 1.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep( 0.0, 0.5, vEdge );');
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
