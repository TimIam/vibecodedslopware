// Every material in the world. Textures are cooked on the GPU by the recipes in surfaces-gen.js, the first time a
// surface is asked for, in ctx.renderer's context (another WebGL renderer cannot use them).
//
//   get(name, opts)   shared PBR material, 1 UV = 1 metre. opts = any material parameter plus
//     tint       colour of the dyeable part (paint but not the bare wood under it, stone but not its mortar...)
//     repeat     extra UV scale (2 = pattern half as big); number or [u, v]
//     rotate     true turns the pattern 90 degrees (timber grain, thatch and trunks run along V)
//     triplanar  true ignores UVs and projects in the object's own space, in metres: for GLBs without UVs and rocks
//     wet        0..1 wet all over. By default outdoor surfaces are wet and slightly algae-green near sea level;
//                wet:false (or waterline:false) turns that off, waterline:true forces it
//     macro      strength of the large-scale colour drift that hides tiling (default 0.35, 0 = off)
//     jitter     true shifts the pattern per instance of an InstancedMesh (default for wood, old_wood, painted)
//   terrain({layers:[a,b,c,d], ...})   see below
// planks / old_planks / painted_wood have 0.2 m boards with joints and nails in the texture. For boards or posts that
// are modelled one by one use wood / old_wood / painted.
import * as THREE from 'three';
import { rng } from '../core/util.js';
import { RECIPES, NAMES, recipeShader, packShader, NOISE_SHADER } from './surfaces-gen.js';

const DRY = new Set(['leaf', 'palm_frond', 'pine_needles', 'paper', 'glass', 'snow', 'ice', 'brass', 'thatch', 'wet_sand', 'grass']);
const POROUS = { snow: 0.3, ice: 0.1, granite: 0.7, basalt: 0.7, wet_sand: 0.35, mud: 0.6, black_sand: 0.75 };
// no structure to line up: these are sampled as two cross-faded shifted copies so the tile does not show
const LOOSE = new Set(['sand', 'wet_sand', 'black_sand', 'rock', 'granite', 'basalt', 'soil', 'mud', 'grass', 'snow', 'moss', 'pine_needles', 'rust', 'iron', 'brass', 'copper', 'plaster', 'paper']);
// what each island asks for (surfaces.stats.made, after loading it)
const USES = {
  castaway: 'rust iron brass canvas rock sand wet_sand grass',
  mangrove: 'old_wood painted moss rope rust iron brass plaster canvas mud soil grass granite',
  frostfang: 'granite snow rock soil painted old_wood roof_tile iron brass wood rope bark',
  lantern: 'granite stone_block cobble old_wood painted plaster basalt thatch rope iron moss paper sand cliff grass',
  ember: 'black_sand basalt moss rock granite iron brass old_wood rope copper stone_block wood glass painted rust paper palm_bark',
};
const VERT = 'in vec3 position; out vec2 vP; void main(){ vP=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

// shared GLSL: large-scale drift and the tide line
const COMMON = /* glsl */`
uniform sampler2D uNoise; uniform float uMacro,uWet,uShore;
varying vec3 vSW; varying vec3 vSM;
void sfMacro(vec3 p, float amt, inout vec3 col){
  vec4 a=texture2D(uNoise,p.xz*.061+p.y*vec2(.043,.071)), b=texture2D(uNoise,p.zx*.23+p.y*vec2(.19,.13)+.37);
  float v=(a.r-.5)*1.3+(b.g-.5)*.8; col*=max(0.,1.+v*amt); col*=mix(vec3(1.),mix(vec3(1.06,1.,.92),vec3(.97,1.,1.02),smoothstep(.3,.7,a.b)),min(1.,amt*1.6));
}
`;

export function createSurfaces(ctx = {}) {
  const renderer = ctx?.renderer, mats = new Map(), sets = new Map(), arrays = new Map(), cooks = new Map(), tmps = new Map();
  const stats = { ms: 0, made: [] };
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.userData.shared = true;
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
  const raw = (fragmentShader, uniforms = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const aniso = Math.min(8, renderer?.capabilities.getMaxAnisotropy() || 1);
  const hash = new THREE.DataTexture(new Uint8Array(256 * 256 * 4), 256, 256); { const r = rng(4171), d = hash.image.data; for (let i = 0; i < d.length; i++) d[i] = r() * 256; hash.needsUpdate = true; }
  const packU = () => ({ tA: { value: null }, tile: { value: 1 }, size: { value: 1 }, relief: { value: 1 } });
  const packFlat = raw(packShader(false), packU()), packLayer = raw(packShader(true), packU());
  const cook = name => { if (!cooks.has(name)) cooks.set(name, raw(recipeShader(name), { uHash: { value: hash } })); return cooks.get(name); };

  const draw = (material, target, layer = 0) => { quad.material = material; renderer.setRenderTarget(target, layer); renderer.render(scene, cam); };
  function guarded(fn) {
    const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled, ir = renderer.info.autoReset;
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false; renderer.info.autoReset = false;
    try { return fn(); } finally { renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; renderer.xr.enabled = xr; renderer.info.autoReset = ir; renderer.setRenderTarget(rt, face, mip); }
  }
  const dress = (t, srgb) => { t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.userData.shared = true; };
  function relief(name) {
    const { size } = RECIPES[name];
    if (!tmps.has(size)) tmps.set(size, new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedIntType, format: THREE.RGBAIntegerFormat, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }));
    const tmp = tmps.get(size); draw(cook(name), tmp); return tmp;
  }
  function pack(mat, name, tmp, target, layer) {
    const r = RECIPES[name], u = mat.uniforms; u.tA.value = tmp.texture; u.tile.value = r.tile; u.size.value = r.size; u.relief.value = r.relief;
    draw(mat, target, layer);
  }
  function set(name) {
    if (!sets.has(name)) {
      const t0 = performance.now(), { size, tile } = RECIPES[name];
      const rt = new THREE.WebGLRenderTarget(size, size, { count: 3, depthBuffer: false });
      rt.textures.forEach((t, i) => { dress(t, i === 0); t.repeat.setScalar(1 / tile); t.name = `${name}:${i}`; });
      guarded(() => pack(packFlat, name, relief(name), rt));
      const [map, normalMap, orm] = rt.textures;
      sets.set(name, { map, normalMap, orm, rt });
      const ms = performance.now() - t0; stats.ms += ms; stats.made.push([name, Math.round(ms)]);
    }
    return sets.get(name);
  }
  let noiseTex;
  const noiseMat = raw(NOISE_SHADER, { uHash: { value: hash } });
  function noise() {
    if (noiseTex) return noiseTex;
    const rt = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false }); dress(rt.texture, false);
    guarded(() => draw(noiseMat, rt)); return noiseTex = rt.texture;
  }

  // Asks for the shaders of an island's recipes (USES) without waiting, so the driver links them while the island's
  // geometry is being built instead of each one holding the thread on first use. A missing name only loses that.
  function prepare(island) {
    if (!renderer || !USES[island]) return;
    const s = new THREE.Scene();
    for (const m of [noiseMat, packFlat, packLayer, ...USES[island].split(' ').map(cook)]) s.add(new THREE.Mesh(tri, m));
    renderer.compile(s, cam);
  }

  // ---- plain materials ------------------------------------------------------------------------------------------
  function patch(m, name, o) {
    const r = RECIPES[name], rep = Array.isArray(o.repeat) ? o.repeat : [o.repeat || 1, o.repeat || 1];
    const wetline = o.wet === false ? false : (o.waterline ?? !DRY.has(name)), tri3 = !!o.triplanar, jit = o.jitter ?? !!r.jitter, loose = LOOSE.has(name) && !tri3;
    const u = {
      uNoise: { value: noise() }, uMacro: { value: o.macro ?? 0.35 }, uWet: { value: +o.wet || 0 }, uShore: { value: o.shore ?? 0 },
      uRep: { value: new THREE.Vector2(...rep) }, uTile: { value: r.tile }, uTint: { value: new THREE.Color(o.tint ?? r.paint ?? 0xffffff) },
    };
    m.userData.uniforms = null; Object.defineProperty(m, 'surface', { value: { name, opts: o, uniforms: u }, configurable: true });
    const head = `${wetline ? '#define SF_TIDE\n' : ''}${tri3 ? '#define SF_TRI\n' : ''}${jit ? '#define SF_JIT\n' : ''}${loose ? '#define SF_LOOSE\n' : ''}${o.rotate ? '#define SF_ROT\n' : ''}`;
    m.customProgramCacheKey = () => 'sf2' + head;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = head + s.vertexShader.replace('#include <common>', `#include <common>
uniform vec2 uRep; varying vec3 vSW; varying vec3 vSM; varying vec3 vSP; varying vec3 vSN;`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined(USE_MAP) && !defined(SF_TRI)
  { vec2 q=vMapUv*uRep;
  #ifdef SF_ROT
    q=vec2(q.y,-q.x);
  #endif
  #if defined(SF_JIT) && defined(USE_INSTANCING)
    q+=fract(sin(vec2(dot(instanceMatrix[3].xyz,vec3(12.9,78.2,37.7)),dot(instanceMatrix[3].xyz,vec3(39.3,11.1,83.1))))*437.5);
  #endif
    vMapUv=q; vNormalMapUv=q; vRoughnessMapUv=q; }
#endif`)
        .replace('#include <project_vertex>', `#include <project_vertex>
  { mat4 sM=modelMatrix; vec4 sL=vec4(transformed,1.); vec3 sO=vec3(0.);
  #ifdef USE_BATCHING
    sM=sM*batchingMatrix; sL=batchingMatrix*sL;
  #endif
  #ifdef USE_INSTANCING
    sM=sM*instanceMatrix; sL=instanceMatrix*sL; sO=instanceMatrix[3].xyz*.731;
  #endif
    vec3 sS=vec3(length(sM[0].xyz),length(sM[1].xyz),length(sM[2].xyz));
    vSW=(sM*vec4(transformed,1.)).xyz; vSM=sL.xyz; vSP=position*sS+sO; vSN=normal/sS; }`);
      s.fragmentShader = head + s.fragmentShader.replace('#include <common>', `#include <common>
${COMMON} uniform vec2 uRep; uniform float uTile; uniform vec3 uTint; varying vec3 vSP; varying vec3 vSN;
vec4 sfOrm; float sfWet; vec3 sfTn[3]; vec3 sfW; vec2 sfUv[3];`)
        .replace('#include <map_fragment>', `
#ifdef SF_TRI
  { vec2 k=uRep/uTile; vec3 w=pow(abs(normalize(vSN)),vec3(5.)); w=max(w-.02,0.); sfW=w/(w.x+w.y+w.z);
    sfUv[0]=vec2(vSP.z,vSP.y)*k; sfUv[1]=vSP.xz*k+.37; sfUv[2]=vSP.xy*k+.71; vec4 al=vec4(0.); sfOrm=vec4(0.);
    for(int i=0;i<3;i++){ vec2 q=sfUv[i];
  #ifdef SF_ROT
      q=q.yx; sfUv[i]=q;
  #endif
      vec2 gx=dFdx(q),gy=dFdy(q); sfTn[i]=vec3(0.,0.,1.);
      if(sfW[i]>.004){ al+=textureGrad(map,q,gx,gy)*sfW[i]; sfOrm+=textureGrad(roughnessMap,q,gx,gy)*sfW[i]; sfTn[i]=textureGrad(normalMap,q,gx,gy).xyz*2.-1.; } }
    al.rgb*=mix(vec3(1.),uTint,sfOrm.a); diffuseColor.rgb*=al.rgb; }
#elif defined(SF_LOOSE)
  { vec2 q=vMapUv,gx=dFdx(q),gy=dFdy(q); float k=texture2D(uNoise,vSM.xz*.09+vSM.y*vec2(.083,.061)).r*8.,i=floor(k),f=smoothstep(.3,.7,k-i);
    vec2 a=q+fract(sin(vec2(3.1,7.7)*i)*43.7),b=q+fract(sin(vec2(3.1,7.7)*(i+1.))*43.7);
    sfOrm=mix(textureGrad(roughnessMap,a,gx,gy),textureGrad(roughnessMap,b,gx,gy),f); sfTn[0]=mix(textureGrad(normalMap,a,gx,gy).xyz,textureGrad(normalMap,b,gx,gy).xyz,f)*2.-1.;
    diffuseColor.rgb*=mix(textureGrad(map,a,gx,gy).rgb,textureGrad(map,b,gx,gy).rgb,f)*mix(vec3(1.),uTint,sfOrm.a); }
#else
  sfOrm=texture2D(roughnessMap,vRoughnessMapUv);
  diffuseColor.rgb*=texture2D(map,vMapUv).rgb*mix(vec3(1.),uTint,sfOrm.a);
#endif
  sfMacro(vSM,uMacro,diffuseColor.rgb);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*sfOrm.g;')
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor=metalness*sfOrm.b;
  { float nz=texture2D(uNoise,vSM.xz*.35+vSM.y*.21).g, y=vSW.y-uShore+(nz-.5)*.3; sfWet=uWet;
  #ifdef SF_TIDE
    float tide=1.-smoothstep(.1,.42,y); sfWet=max(sfWet,tide);
    float al=smoothstep(-1.6,-.15,y)*(1.-smoothstep(.0,.24,y))*(1.-metalnessFactor*.6)*smoothstep(.3,.62,texture2D(uNoise,vSM.zx*.9+vSM.y*.5).r+.12);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.06,.018)*(.6+nz)+diffuseColor.rgb*.22,al*.7);
  #endif
    float por=1.-metalnessFactor; diffuseColor.rgb*=mix(vec3(1.),vec3(.5,.47,.44),sfWet*por); roughnessFactor=mix(roughnessFactor,.1+roughnessFactor*.28,sfWet*por); }`)
        .replace('#include <normal_fragment_maps>', `
#ifdef SF_TRI
  { vec3 nn=vec3(0.); float sl=0.; for(int i=0;i<3;i++){ vec3 t=sfTn[i]; sl+=length(t)*sfW[i]; t.xy*=normalScale; mat3 f=getTangentFrame(-vViewPosition,normal,sfUv[i]); if(sfW[i]>.004) nn+=normalize(f*t)*sfW[i]; } normal=normalize(nn);
#else
  {
  #ifdef SF_LOOSE
    vec3 mapN=sfTn[0];
  #else
    vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;
  #endif
    float sl=length(mapN); mapN.xy*=normalScale; normal=normalize(tbn*mapN);
#endif
    float v=clamp((1.-sl)/max(sl,.3),0.,.25); roughnessFactor=sqrt(sqrt(min(1.,pow(roughnessFactor,4.)+v*.9))); normal=normalize(mix(normal,nonPerturbedNormal,sfWet*.35)); }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse*=sfOrm.r; reflectedLight.indirectSpecular*=mix(1.,sfOrm.r,.7); reflectedLight.directDiffuse*=mix(1.,sfOrm.r,.35);`);
    };
    // material.clone() drops onBeforeCompile: keep the surface alive in copies
    m.clone = function () { const c = new this.constructor().copy(this); c.userData.shared = false; return patch(c, name, o); };
    return m;
  }

  const PHYS = {
    ice: { clearcoat: 0.7, clearcoatRoughness: 0.12 }, glass: { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 },
    leaf: { side: THREE.DoubleSide }, palm_frond: { side: THREE.DoubleSide }, canvas: { side: THREE.DoubleSide }, paper: { side: THREE.DoubleSide },
  };
  const key = (_, v) => v?.isColor ? v.getHex() : v?.uuid || v;
  function get(name, opts = {}) {
    if (!RECIPES[name]) { console.warn(`[surfaces] no surface "${name}", using rock`); name = 'rock'; }
    const id = name + JSON.stringify(opts, (k, v) => k === '' ? v : key(k, v));
    if (mats.has(id)) return mats.get(id);
    const { tint, repeat, wet, triplanar, rotate, waterline, macro, jitter, shore, ...rest } = opts, own = { tint, repeat, wet, triplanar, rotate, waterline, macro, jitter, shore };
    // on painted wood a plain colour means the paint
    if (RECIPES[name].paint && own.tint === undefined && rest.color !== undefined) { own.tint = rest.color; delete rest.color; }
    const Kind = name === 'ice' || Object.keys(rest).some(k => /^(clearcoat|sheen|transmission|iridescence|anisotropy|ior|thickness|specular)/.test(k)) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const metal = /^(iron|brass|copper|rust)$/.test(name) ? 1 : 0, base = { color: 0xffffff, roughness: 1, metalness: metal, ...PHYS[name], ...rest };
    let m;
    if (renderer) { const s = set(name); m = patch(new Kind({ ...base, map: s.map, normalMap: s.normalMap, roughnessMap: s.orm }), name, own); }
    else m = new Kind({ ...base, color: tint ?? 0x998877 });
    m.name ||= name; m.userData.shared = true; mats.set(id, m); return m;
  }

  // ---- heightfields ---------------------------------------------------------------------------------------------
  // terrain({ layers:[n0..n3], tints?:[..], scale?:[..] (2 = pattern twice as big), macro?, shore? (height of the wet
  //   line, default 0; false = never wet), steep?: { layer, from=.45, to=.7 } (that layer takes over where the ground is
  //   steeper; numbers are 1 - normal.y), ...material params })
  // geometry attribute `splat` = vec4 weights for the layers (not needed with one layer). UVs are not used. Pass
  // vertexColors:true when the geometry has a color attribute to paint with. Not shared: freed with the island.
  function layerSet(layers) {
    const id = layers.join(); let e = arrays.get(id);
    if (!e) {
      const t0 = performance.now(), rt = new THREE.WebGLArrayRenderTarget(1024, 1024, layers.length, { count: 2, depthBuffer: false });
      rt.textures.forEach((t, i) => { dress(t, i === 0); t.generateMipmaps = false; });
      guarded(() => layers.forEach((n, i) => { if (i === layers.length - 1) rt.textures.forEach(t => { t.generateMipmaps = true; }); pack(packLayer, n, relief(n), rt, i); }));
      e = { rt, refs: 0 }; arrays.set(id, e);
      const ms = performance.now() - t0; stats.ms += ms; stats.made.push(['terrain ' + id, Math.round(ms)]);
    }
    e.refs++; return e;
  }
  function terrain({ layers = ['sand'], tints = [], scale = [], macro = 0.45, shore = 0, steep = null, ...rest } = {}) {
    layers = layers.slice(0, 4).map(n => RECIPES[n] ? n : 'rock');
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, ...rest }); m.name = 'terrain';
    if (!renderer) { m.color.set(0xc8b48a); return m; }
    const e = layerSet(layers), n = layers.length, four = (f, d) => new THREE.Vector4(...[0, 1, 2, 3].map(i => i < n ? f(i) : d));
    const u = {
      uNoise: { value: noise() }, uMacro: { value: macro }, uWet: { value: 0 }, uShore: { value: shore === false ? -1e4 : shore },
      uLA: { value: e.rt.textures[0] }, uLB: { value: e.rt.textures[1] }, uTiles: { value: four(i => RECIPES[layers[i]].tile * (scale[i] || 1), 1) }, uPor: { value: four(i => POROUS[layers[i]] ?? 1, 1) },
      uTints: { value: [0, 1, 2, 3].map(i => new THREE.Color(tints[i] ?? 0xffffff)) }, uSteep: { value: new THREE.Vector3(steep ? steep.layer : -1, steep?.from ?? 0.45, steep?.to ?? 0.7) },
    };
    Object.defineProperty(m, 'surface', { value: { name: 'terrain', layers, uniforms: u } });
    m.addEventListener('dispose', function gone() { m.removeEventListener('dispose', gone); if (--e.refs <= 0) { e.rt.dispose(); arrays.delete(layers.join()); } });
    m.customProgramCacheKey = () => 'sft1' + n;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vSW; varying vec3 vSM; varying vec3 vWN; varying vec4 vSplat; ${n > 1 ? 'attribute vec4 splat;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
  vSW=(modelMatrix*vec4(transformed,1.)).xyz; vSM=vSW; vWN=inverse(transpose(mat3(modelMatrix)))*objectNormal; vSplat=${n > 1 ? 'splat' : 'vec4(1.,0.,0.,0.)'};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
${COMMON} uniform sampler2DArray uLA,uLB; uniform vec4 uTiles,uPor; uniform vec3 uTints[4]; uniform vec3 uSteep; varying vec3 vWN; varying vec4 vSplat;
vec4 sfB; vec3 sfN; float sfWet;
// two shifted copies cross-faded by a slow noise: the tile never lines up with itself
void sfTap(float l,vec2 q,float nz,out vec4 A,out vec4 B){
  vec2 gx=dFdx(q),gy=dFdy(q); float k=nz*9.,i=floor(k),f=k-i; vec2 oa=fract(sin(vec2(3.1,7.7)*i)*43.7),ob=fract(sin(vec2(3.1,7.7)*(i+1.))*43.7);
  vec4 a=textureGrad(uLA,vec3(q+oa,l),gx,gy),b=textureGrad(uLA,vec3(q+ob,l),gx,gy); f=smoothstep(.25,.75,f+(b.a-a.a)*.5);
  A=mix(a,b,f); B=mix(textureGrad(uLB,vec3(q+oa,l),gx,gy),textureGrad(uLB,vec3(q+ob,l),gx,gy),f);
}`)
        .replace('#include <map_fragment>', `
  { vec3 wn=normalize(vWN), aw=pow(abs(wn),vec3(6.)); aw=max(aw-vec3(.03),0.); aw/=aw.x+aw.y+aw.z; vec4 sp=max(vSplat,0.);
    float slope=1.-abs(wn.y); if(uSteep.x>=0.){ float t=smoothstep(uSteep.y,uSteep.z,slope+(texture2D(uNoise,vSW.xz*.17).g-.5)*.25); vec4 only=vec4(equal(ivec4(0,1,2,3),ivec4(int(uSteep.x)))); sp=mix(sp,only*(sp.x+sp.y+sp.z+sp.w),t); }
    sp/=max(sp.x+sp.y+sp.z+sp.w,1e-3);
    float n0=texture2D(uNoise,vSW.xz*.031+vSW.y*.017).r, br=(texture2D(uNoise,vSW.xz*.21+vSW.y*.1).g-.5)*.8+(texture2D(uNoise,vSW.zx*.055).b-.5)*1.1+(texture2D(uNoise,vSW.xz*.83).r-.5)*.8+(texture2D(uNoise,vSW.zx*2.9).g-.5)*.5;
    vec4 lc[4]; vec4 lb[4]; vec3 ln[4]; vec4 hw=vec4(0.); float top=0.;
    for(int i=0;i<${n};i++){ lc[i]=vec4(0.); lb[i]=vec4(0.); ln[i]=wn; if(sp[i]<.008) continue; float l=float(i); vec4 A=vec4(0.),B=vec4(0.),a,b; vec3 N=vec3(0.),t;
      if(aw.y>0.){ sfTap(l,vSW.xz/uTiles[i],n0,a,b); A+=a*aw.y; B+=b*aw.y; t=vec3(b.xy*2.-1.,0.); N+=normalize(vec3(wn.x+t.x,wn.y,wn.z+t.y))*aw.y; }
      if(aw.x>0.){ sfTap(l,vSW.zy/uTiles[i],n0,a,b); A+=a*aw.x; B+=b*aw.x; t=vec3(b.xy*2.-1.,0.); N+=normalize(vec3(wn.x,wn.y+t.y,wn.z+t.x))*aw.x; }
      if(aw.z>0.){ sfTap(l,vSW.xy/uTiles[i],n0,a,b); A+=a*aw.z; B+=b*aw.z; t=vec3(b.xy*2.-1.,0.); N+=normalize(vec3(wn.x+t.x,wn.y+t.y,wn.z))*aw.z; }
      A.rgb*=uTints[i]; lc[i]=A; lb[i]=B; ln[i]=N; hw[i]=sp[i]*1.6+A.a*.55+br*.8*(i==0||i==2?1.:-1.)*4.*sp[i]*(1.-sp[i]); hw[i]*=smoothstep(0.,.06,sp[i]); top=max(top,hw[i]); }
    vec4 w=max(hw-(top-.22),0.); w/=max(w.x+w.y+w.z+w.w,1e-4); vec3 col=vec3(0.); sfB=vec4(0.); sfN=vec3(0.); float por=0.;
    for(int i=0;i<${n};i++){ col+=lc[i].rgb*w[i]; sfB+=lb[i]*w[i]; sfN+=ln[i]*w[i]; por+=uPor[i]*w[i]; }
    sfMacro(vSW,uMacro,col);
    float y=vSW.y-uShore+(texture2D(uNoise,vSW.xz*.11).r-.5)*.5; sfWet=1.-smoothstep(.05,.42,y); float under=1.-smoothstep(-.35,-.02,y);
    col*=mix(vec3(1.),mix(vec3(.56,.52,.47),vec3(.74,.75,.74),under),sfWet*por);
    diffuseColor.rgb*=col; sfWet*=1.-under*.6; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*mix(sfB.z,.12+sfB.z*.3,sfWet);')
        .replace('#include <normal_fragment_maps>', `
  { vec2 t=sfB.xy*2.-1.; vec3 wn=normalize(sfN); normal=normalize((viewMatrix*vec4(normalize(mix(wn,normalize(vWN),sfWet*.35)),0.)).xyz)*(gl_FrontFacing?1.:-1.); }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse*=sfB.w; reflectedLight.indirectSpecular*=mix(1.,sfB.w,.7); reflectedLight.directDiffuse*=mix(1.,sfB.w,.35);`);
    };
    return m;
  }

  // hand all recipe shaders to the driver now; they compile on its threads while the rest of the game boots
  if (renderer) {
    const warm = new THREE.Scene();
    for (const m of [packFlat, packLayer, ...NAMES.map(cook)]) { const q = new THREE.Mesh(tri, m); q.frustumCulled = false; warm.add(q); }
    try { renderer.compile(warm, cam); } catch (e) { console.warn('[surfaces] warm-up', e); }
  }
  return { get, terrain, prepare, names: NAMES, tileOf: n => RECIPES[n]?.tile, stats };
}
