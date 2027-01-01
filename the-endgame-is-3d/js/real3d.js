// The Endgame is 3D: the real look's own renderer pieces (look3d.js REAL). render3d.js makes one of these and asks it
// to draw the main picture; nothing here is loaded into the picture in the toon look.
//
//   light   the sky as an environment map (PMREM of a little sky scene made from the level's palette: its sky
//           colours, the sun where the sun is, the meadow's bounce below), so every surface has soft sky light and
//           metal and wet things have something to reflect; the level's hemisphere light is turned down to make room.
//   post    the scene is drawn into a half-float target with a depth texture, then: ambient occlusion from the depth
//           (half size, blurred along depth edges), bloom (a threshold and a small blur pyramid), and one last pass
//           that puts them together, tone maps (ACES, the renderer's exposure), grades and writes sRGB.
//
// A picture drawn for another canvas (render3d's renderTo: the Hoard preview) and the lowest quality tiers skip the
// post chain and are drawn straight to the canvas with the renderer's own tone mapping: same light, same materials.

import * as THREE from 'three';

const col = c => new THREE.Color(c);

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ------------------------------------------------------------------------------------------------ the sky as light

function envSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: {
      top: { value: col('#6aa6d8') }, mid: { value: col('#9ec9e2') }, hor: { value: col('#e9f0e2') }, ground: { value: col('#6f8f45') },
      sunDir: { value: new THREE.Vector3(-0.5, 0.77, -0.4) }, sunCol: { value: col('#fff0cc') }, sunK: { value: 1 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 top, mid, hor, ground, sunDir, sunCol; uniform float sunK; varying vec3 vP;
      void main(){
        vec3 d = normalize(vP); float h = d.y;
        vec3 c = mix(hor, mid, smoothstep(-0.02, 0.16, h)); c = mix(c, top, smoothstep(0.16, 0.7, h));
        // below the horizon: what the land throws back up
        c = mix(c, ground * 0.55, smoothstep(0.02, -0.12, h));
        // the sun: a wide warm glow and a hot core (the directional light does the sharp highlight)
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 8.0) * 0.5 + pow(s, 90.0) * 5.0) * sunK;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat));
  return { scene, u: mat.uniforms };
}

// ------------------------------------------------------------------------------------------------ post shaders

const AO_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uTexel; uniform float uRadius, uPower;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).x; vec4 c = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return c.xyz / c.w; }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main(){
    float d0 = textureLod(tDepth, vUv, 0.0).x;
    if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 P = viewPos(vUv);
    vec3 Pr = viewPos(vUv + vec2(uTexel.x, 0.0)), Pl = viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 Pu = viewPos(vUv + vec2(0.0, uTexel.y)), Pd = viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
    vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
    vec3 N = normalize(cross(dx, dy));
    // the sampling disc: uRadius world units, as it is on screen at this depth
    float rUv = uRadius * uProj[1][1] * 0.5 / max(-P.z, 1.0);
    vec2 rr = vec2(rUv * uProj[0][0] / uProj[1][1], rUv);
    float n0 = ign(gl_FragCoord.xy), occ = 0.0;
    const int NS = 12;
    for (int i = 0; i < NS; i++) {
      float fi = float(i) + 0.5;
      float a = (fi + n0 * 12.0) * 2.39996323, r = sqrt(fi / float(NS));
      vec3 S = viewPos(vUv + vec2(cos(a), sin(a)) * r * rr);
      vec3 v = S - P; float l = length(v) + 1e-4;
      float fall = 1.0 - smoothstep(uRadius * 0.6, uRadius * 1.6, l);
      occ += max(dot(v, N) / l - 0.12, 0.0) * fall;
    }
    float ao = pow(clamp(1.0 - occ / float(NS) * 2.2, 0.0, 1.0), uPower);
    gl_FragColor = vec4(ao, ao, ao, 1.0);
  }`;

// a 4×4-ish blur that does not cross depth edges (so a hero's shade does not smear over the ground behind him)
const AO_BLUR_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tAO, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
  varying vec2 vUv;
  float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
  void main(){
    float z0 = lin(textureLod(tDepth, vUv, 0.0).x), sum = 0.0, wsum = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
      float z = lin(textureLod(tDepth, uv, 0.0).x);
      float w = 1.0 / (1.0 + abs(z - z0) * 0.6);
      sum += textureLod(tAO, uv, 0.0).r * w; wsum += w;
    }
    gl_FragColor = vec4(vec3(sum / wsum), 1.0);
  }`;

// bloom: the first step down keeps only what is brighter than the knee; the rest are plain 4-tap steps down and
// 8-tap steps back up
const DOWN_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uKnee;
  varying vec2 vUv;
  vec3 pick(vec2 uv) {
    vec3 c = texture2D(tSrc, uv).rgb;
    if (uKnee > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee * 0.75, uKnee * 1.6, l); c = min(c, vec3(12.0)); }
    return c;
  }
  void main(){
    vec3 c = pick(vUv + uTexel * vec2(-1.0, -1.0)) + pick(vUv + uTexel * vec2(1.0, -1.0)) + pick(vUv + uTexel * vec2(-1.0, 1.0)) + pick(vUv + uTexel * vec2(1.0, 1.0));
    gl_FragColor = vec4(c * 0.25, 1.0);
  }`;
const UP_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tSrc, tAdd; uniform vec2 uTexel;
  varying vec2 vUv;
  void main(){
    vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-2.0, 0.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(2.0, 0.0)).rgb
           + texture2D(tSrc, vUv + uTexel * vec2(0.0, -2.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0.0, 2.0)).rgb;
    c += (texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb
        + texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb) * 2.0;
    gl_FragColor = vec4(c / 12.0 + texture2D(tAdd, vUv).rgb, 1.0);
  }`;

// the last pass: scene × occlusion + bloom, a little grade, a soft vignette, then the renderer's tone mapping and sRGB
const OUT_FRAG = /* glsl */`
  uniform sampler2D tColor, tAO, tBloom; uniform float uAO, uBloom, uVignette, uSat, uContrast; uniform vec3 uShade;
  varying vec2 vUv;
  void main(){
    vec3 c = texture2D(tColor, vUv).rgb;
    float ao = texture2D(tAO, vUv).r;
    // (occlusion leans to a cool dark rather than to black, as shade outdoors does)
    c *= mix(vec3(1.0), mix(uShade, vec3(1.0), ao), uAO);
    c += texture2D(tBloom, vUv).rgb * uBloom;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, uSat), 0.0);
    c = max((c - 0.18) * uContrast + 0.18, 0.0);
    vec2 q = vUv - 0.5; c *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.0);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// ------------------------------------------------------------------------------------------------ the kit

export function createReal(renderer, scene, lights, opts = {}) {
  const { hemi, sun, fill } = lights;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 0.95;
  renderer.info.autoReset = false;   // (a frame is several render calls here: render3d resets the counts once a frame)

  // ---- light
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sky = envSky();
  const envs = new Map();   // palette key → PMREM target (a level's light is made once)
  function environment(P, sunOff) {
    const key = [P.sky.join(), P.hemi[0], P.hemi[1], P.sun[0], P.sun[1]].join('|');
    let rt = envs.get(key);
    if (!rt) {
      sky.u.top.value.set(P.sky[0]); sky.u.mid.value.set(P.sky[1]); sky.u.hor.value.set(P.sky[2]);
      sky.u.ground.value.set(P.hemi[1]); sky.u.sunCol.value.set(P.sun[0]); sky.u.sunK.value = Math.min(1.4, P.sun[1] / 2.72);
      if (sunOff) sky.u.sunDir.value.copy(sunOff).normalize();
      const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      rt = pmrem.fromScene(sky.scene, 0, 1, 200);
      renderer.toneMapping = tm;
      envs.set(key, rt);
    }
    return rt.texture;
  }
  // a level's palette, as the real look lights it: the sky map carries most of the ambient, the sun is a touch
  // stronger and the cool fill weaker (ambient occlusion and the sky do its job)
  function applyPalette(P, sunOff) {
    scene.environment = environment(P, sunOff);
    scene.environmentIntensity = P.env ?? 0.66;
    hemi.intensity = P.hemi[2] * (P.hemiReal ?? 0.42);
    sun.intensity = P.sun[1] * (P.sunReal ?? 1.21);
    fill.intensity = P.fill[1] * 0.4;
    renderer.toneMappingExposure = P.exposure ?? opts.exposure ?? 0.95;
  }

  // ---- post
  const fsGeo = new THREE.PlaneGeometry(2, 2), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene();
  const quad = new THREE.Mesh(fsGeo, null); quad.frustumCulled = false; fsScene.add(quad);
  const pass = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: !!o.toneMapped });
  const M = {
    ao: pass(AO_FRAG, { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 7 }, uPower: { value: 1.25 } }),
    blur: pass(AO_BLUR_FRAG, { tAO: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 1 }, uFar: { value: 5000 } }),
    down: pass(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uKnee: { value: 0 } }),
    up: pass(UP_FRAG, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } }),
    out: pass(OUT_FRAG, {
      tColor: { value: null }, tAO: { value: null }, tBloom: { value: null },
      uAO: { value: 0.9 }, uBloom: { value: 0.42 }, uVignette: { value: 0.22 }, uSat: { value: 1.12 }, uContrast: { value: 1.14 },
      uShade: { value: col('#1b2433') },
    }, { toneMapped: true }),
  };
  const T = { w: 0, h: 0, main: null, ao: null, aoB: null, bloom: [] };
  const BLOOM_LEVELS = 5;
  const lin = (w, h, type = THREE.HalfFloatType) => { const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.generateMipmaps = false; return t; };
  function size(w, h) {
    if (T.w === w && T.h === h) return;
    dispose();
    T.w = w; T.h = h;
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType; depth.minFilter = depth.magFilter = THREE.NearestFilter;
    T.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: opts.samples ?? 4, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    T.ao = lin(hw, hh, THREE.UnsignedByteType); T.aoB = lin(hw, hh, THREE.UnsignedByteType);
    T.bloom = [];
    for (let i = 0, bw = hw, bh = hh; i < BLOOM_LEVELS; i++, bw = Math.ceil(bw / 2), bh = Math.ceil(bh / 2)) T.bloom.push({ d: lin(bw, bh), u: lin(bw, bh), w: bw, h: bh });
  }
  function dispose() {
    T.main?.depthTexture?.dispose(); T.main?.dispose(); T.ao?.dispose(); T.aoB?.dispose();
    for (const b of T.bloom) { b.d.dispose(); b.u.dispose(); }
    T.main = T.ao = T.aoB = null; T.bloom = [];
  }
  const run = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };
  const _v = new THREE.Vector2();

  // draws the scene through the post chain onto the canvas
  function render(camera) {
    renderer.getDrawingBufferSize(_v);
    size(_v.x, _v.y);
    const auto = renderer.shadowMap.autoUpdate;
    renderer.setRenderTarget(T.main);
    renderer.render(scene, camera);
    // (the full-screen passes have no shadows to draw: leave the shadow map's schedule as the scene left it)
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    // occlusion from the depth, at half size
    const a = M.ao.uniforms;
    a.tDepth.value = T.main.depthTexture; a.uProj.value.copy(camera.projectionMatrix); a.uProjInv.value.copy(camera.projectionMatrixInverse);
    a.uTexel.value.set(1 / T.w, 1 / T.h);
    run(M.ao, T.ao);
    const b = M.blur.uniforms;
    b.tAO.value = T.ao.texture; b.tDepth.value = T.main.depthTexture; b.uTexel.value.set(1 / T.ao.width, 1 / T.ao.height); b.uNear.value = camera.near; b.uFar.value = camera.far;
    run(M.blur, T.aoB);
    // bloom: down the pyramid, then back up adding each level
    const d = M.down.uniforms, u = M.up.uniforms;
    let src = T.main.texture, sw = T.w, sh = T.h;
    T.bloom.forEach((lv, i) => { d.tSrc.value = src; d.uTexel.value.set(0.5 / sw, 0.5 / sh); d.uKnee.value = i === 0 ? (opts.knee ?? 1.2) : 0; run(M.down, lv.d); src = lv.d.texture; sw = lv.w; sh = lv.h; });
    let up = T.bloom[BLOOM_LEVELS - 1].d.texture, uw = T.bloom[BLOOM_LEVELS - 1].w, uh = T.bloom[BLOOM_LEVELS - 1].h;
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      const lv = T.bloom[i];
      u.tSrc.value = up; u.tAdd.value = lv.d.texture; u.uTexel.value.set(0.5 / uw, 0.5 / uh);
      run(M.up, lv.u); up = lv.u.texture; uw = lv.w; uh = lv.h;
    }
    const o = M.out.uniforms;
    o.tColor.value = T.main.texture; o.tAO.value = T.aoB.texture; o.tBloom.value = up;
    run(M.out, null);
    renderer.shadowMap.autoUpdate = auto;
  }

  // the shaders render() needs, compiled in the background (render3d's warm): the scene's, for the target it is drawn
  // into, and the post chain's. cast: models that are not in the scene yet
  function compile(camera, cast = []) {
    renderer.getDrawingBufferSize(_v);
    size(_v.x, _v.y);
    renderer.setRenderTarget(T.main);
    const all = [scene, ...cast].map(o => renderer.compileAsync(o, camera, scene));
    for (const [mat, target] of [[M.ao, T.ao], [M.blur, T.aoB], [M.down, T.bloom[0].d], [M.up, T.bloom[0].u], [M.out, null]]) {
      quad.material = mat; renderer.setRenderTarget(target); all.push(renderer.compileAsync(fsScene, fsCam));
    }
    return Promise.all(all);
  }

  return { applyPalette, render, compile, dispose, uniforms: M.out.uniforms, ao: M.ao.uniforms, targets: T };
}

// A small stage of its own (the boss's Phenotype portrait, the Humanstiary's portraits: each has its own WebGL
// context and its own copy of the game's three lights): the same sky light and tone mapping as the main picture, so a
// portrait shows the model as the game does. Call once, after the stage's lights are in its scene.
export function realStudio(renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;   // (portraits are small and stand on a dark page: a little more light than the game)
  const sky = envSky();
  const pm = new THREE.PMREMGenerator(renderer);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  scene.environment = pm.fromScene(sky.scene, 0, 1, 200).texture;
  renderer.toneMapping = tm;
  pm.dispose();
  scene.environmentIntensity = 0.8;
  scene.traverse(o => {
    if (o.isHemisphereLight) o.intensity *= 0.45;
    else if (o.isDirectionalLight) o.intensity *= o.intensity > 1 ? 1.21 : 0.5;
  });
}
