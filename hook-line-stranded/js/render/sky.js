// Sky, sun and air. Owner: sky (docs/CONTRACT.md). The atmosphere is solved per location (sky-atmos.js), clouds are
// raymarched into a panorama in the background (clouds.js), and this file composes them on the dome with sun, moon,
// stars, aurora and light shafts, then lights the world from the result (sun shadows, PMREM environment, fog).
import * as THREE from 'three';
import { presetFor } from './presets.js';
import { createAtmosphere, createFSQ, PANO_GLSL } from './sky-atmos.js';
import { createClouds } from './clouds.js';
import { fogData, fogUniforms, setFogLut, horizonColor, FOG_GLSL } from './sky-fog.js';

const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.0);
  gl_Position = vec4(p.xy, p.w*0.999999, p.w);
}`;
const DOME_FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform sampler2D uSkyLut, uCloudA, uCloudB, uFlat;
uniform float uGain, uAgeA, uAgeB, uFade, uCloudH, uTime, uDisc, uSunEl, uStars, uMilky, uAurora, uRaysK, uMoonR, uMoonGlow, uLightning;
uniform vec2 uCloudWind; uniform vec3 uSunDir, uDiscCol, uMoonDir, uMoonCol, uGroundCol, uAuroraDir, uLightDir, uGlowCol;
${PANO_GLSL}
float sat(float x){ return clamp(x, 0.0, 1.0); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec4 cloudAt(sampler2D m, vec3 d, float age){
  float c2 = 1.0 - d.y*d.y, t = 2.0*uCloudH/(d.y + sqrt(d.y*d.y + 2.0*uCloudH*c2/6360000.0));
  vec2 p = d.xz*t - uCloudWind*age; vec3 e = normalize(vec3(p.x, max(1.0, uCloudH - dot(p, p)/12720000.0), p.y));
  return textureLod(m, dirToPano(e), 0.0);
}
vec4 clouds(vec3 d){ vec4 a = cloudAt(uCloudA, d, uAgeA); return uFade > 0.0 ? mix(a, cloudAt(uCloudB, d, uAgeB), uFade) : a; }

vec3 starLayer(vec3 d, float rows, float px, float seed, float keep){
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z), r = floor(el/PI*rows), cols = max(3.0, floor(2.0*rows*cos((r + 0.5)/rows*PI)));
  float c = floor((az/(2.0*PI) + 0.5)*cols); vec2 id = vec2(c, r) + seed;
  float h = hash(id); if (h > keep) return vec3(0.0);
  vec2 o = 0.22 + 0.56*vec2(hash(id + 3.7), hash(id + 9.1));
  float sa = ((c + o.x)/cols - 0.5)*2.0*PI, se = (r + o.y)/rows*PI; vec3 s = vec3(sin(sa)*cos(se), sin(se), cos(sa)*cos(se));
  float mag = pow(hash(id + 5.3), 7.0), w = max(px*0.85, 0.00055)*(1.0 + mag*0.7), a = length(d - s)/w;
  float tw = 1.0 + 0.35*sin(uTime*(2.0 + 5.0*hash(id + 1.1)) + h*400.0)*(1.0 - 0.6*sat(d.y));
  vec3 col = mix(vec3(1.0, 0.78, 0.58), vec3(0.68, 0.80, 1.0), hash(id + 7.7));
  return col*(exp(-a*a*1.6) + mag*0.03/(1.0 + a*a*0.35))*(0.02 + 1.3*mag)*tw;
}
vec3 aurora(vec3 d){
  if (d.y < 0.03) return vec3(0.0); vec3 s = vec3(0.0); float j = hash(gl_FragCoord.xy)*0.9;
  for (int i = 0; i < 26; i++){
    float k = (float(i) + j)/26.0, H = 1.0 + k*1.5; vec2 p = d.xz/(d.y + 0.16)*H*0.085;
    vec2 w = textureLod(uFlat, p*0.9 + vec2(uTime*0.0011, 0.0), 0.0).ra - 0.5;
    float n = textureLod(uFlat, p*1.9 + w*0.30 + vec2(0.0, uTime*0.0006), 0.0).a;
    float line = exp(-pow((n - 0.5)*22.0, 2.0)); // a folded sheet seen edge on
    float rays = 0.55 + 0.75*textureLod(uFlat, p*9.0 + w + uTime*0.002, 0.0).r;
    float v = smoothstep(0.0, 0.10, k)*exp(-k*3.4);
    s += line*rays*v*mix(vec3(0.06, 1.0, 0.36), vec3(0.52, 0.20, 0.95), smoothstep(0.12, 0.75, k));
  }
  float m = smoothstep(-0.25, 0.75, dot(normalize(d.xz), uAuroraDir.xz))*smoothstep(0.04, 0.25, d.y)*(1.0 - 0.6*smoothstep(0.6, 1.0, d.y));
  return s*m*0.24;
}
void main(){
  vec3 d0 = normalize(vDir), d = d0; float px = length(fwidth(d0))*0.7; d.y = max(d.y, 0.0004); d = normalize(d);
  vec3 sky = textureLod(uSkyLut, dirToPano(d), 0.0).rgb*uGain, col = sky, add = vec3(0.0);
  vec4 cl = clouds(d); float T = 1.0 - cl.a, air = smoothstep(0.0, 0.16, d.y);
#ifndef ENV
  if (uStars > 0.0){
    vec3 st = starLayer(d, 62.0, px, 11.0, 0.22)*1.3 + starLayer(d, 110.0, px, 57.0, 0.35)*0.45 + starLayer(d, 210.0, px, 131.0, 0.55)*0.2;
    if (uMilky > 0.0){
      vec3 ax = normalize(vec3(0.55, 0.42, -0.72)), q = d - ax*dot(d, ax); float b = dot(d, ax); vec2 mp = vec2(atan(dot(q, vec3(0.0, 1.0, 0.0)), dot(q, normalize(cross(ax, vec3(0.0, 1.0, 0.0))))), b);
      vec4 n = textureLod(uFlat, mp*vec2(0.35, 0.9), 0.0), n2 = textureLod(uFlat, mp*vec2(0.9, 2.2) + 0.3, 0.0);
      float band = exp(-b*b*17.0)*(0.35 + n.r*0.9), dust = smoothstep(0.35, 0.75, n2.r*0.55 + n.a*0.5)*exp(-b*b*60.0);
      st += (mix(vec3(0.42, 0.50, 0.78), vec3(0.95, 0.74, 0.62), exp(-b*b*40.0)*n.a)*band*(1.0 - dust*0.8))*0.055*uMilky;
    }
    add += st*uStars*smoothstep(0.02, 0.45, d.y)/(1.0 + dot(sky, vec3(0.33))*9.0);
  }
  if (uAurora > 0.0) add += aurora(d)*uAurora;
  if (uMoonR > 0.0){
    float c = dot(d, uMoonDir); vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), up = cross(uMoonDir, rt);
    vec2 p = vec2(dot(d, rt), dot(d, up))/uMoonR; float r = length(p), aa = px/uMoonR;
    if (c > 0.0 && r < 1.1){
      float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r); vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r*r)));
      vec2 mp = p/(1.0 + n.z*0.35); float mare = smoothstep(0.47, 0.66, textureLod(uFlat, mp*0.17 + vec2(0.62, 0.23), 1.0).r), fine = textureLod(uFlat, mp*0.55 + 0.4, 1.0).r;
      float crater = textureLod(uFlat, mp*0.8 + 0.1, 0.0).b;
      float lit = smoothstep(-0.08, 0.5, dot(n, normalize(vec3(-0.62, 0.30, 0.74))));
      add = mix(add, vec3(1.0, 0.95, 0.86)*(0.95 - mare*0.42 + (fine - 0.5)*0.30 + (crater - 0.5)*0.22)*(lit*1.15 + 0.01), disc);
    }
    float g = max(0.0, acos(clamp(c, -1.0, 1.0)));
    add += uMoonCol*uMoonGlow*(0.20*exp(-g*26.0) + 0.055*exp(-g*7.0));
  }
  if (uDisc > 0.0){
    vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir)), up = cross(uSunDir, rt); vec2 p = vec2(dot(d, rt), dot(d, up));
    p.y *= 1.0 + 0.16*(1.0 - smoothstep(0.0, 9.0, uSunEl)); // the low sun looks squashed
    float r = length(p)/0.0078, aa = px/0.0078, f = step(0.0, dot(d, uSunDir));
    float disc = f*(1.0 - smoothstep(1.0 - aa, 1.0 + aa, r)), limb = 0.45 + 0.55*sqrt(max(0.0, 1.0 - min(r, 1.0)*min(r, 1.0)));
    add += uDiscCol*uDisc*disc*limb*mix(26.0, 60.0, smoothstep(2.0, 20.0, uSunEl));
  }
  if (uDisc > 0.0){ float g = acos(clamp(dot(d, uSunDir), -1.0, 1.0)); add += uDiscCol*uDisc*(0.9*exp(-g*42.0) + 0.16*exp(-g*9.0)); }
#endif
  col = (col + add)*T + cl.rgb;
#ifndef ENV
  if (uDisc > 0.0){ // light bleeding round cloud edges near the sun
    float g = acos(clamp(dot(d, uSunDir), -1.0, 1.0)); col += uDiscCol*uDisc*cl.a*0.10*exp(-g*11.0);
  }
  if (uRaysK > 0.0){
    float mu = dot(d, uSunDir), m = smoothstep(0.45, 0.98, mu); 
    if (m > 0.0 && d.y < uSunDir.y + 0.15){
      float s = 0.0, w = 0.0; for (int i = 1; i <= 22; i++){ float k = float(i)/23.0; vec3 e = normalize(mix(d, uSunDir, k)); float ww = 1.0 - k*0.6; s += (1.0 - clouds(e).a)*ww; w += ww; }
      s /= w; col += uDiscCol*uRaysK*m*(s - 0.35)*0.42*smoothstep(uSunDir.y + 0.12, uSunDir.y - 0.12, d.y)*(0.35 + 0.65*exp(-d.y*5.0));
    }
  }
  if (uLightning > 0.0){ float m = pow(sat(dot(normalize(d.xz), uLightDir.xz)), 60.0)*exp(-pow((d.y - 0.10)*11.0, 2.0)); col += vec3(0.75, 0.82, 1.0)*uLightning*m*cl.a*(0.4 + dot(cl.rgb, vec3(0.5))); }
  col *= 1.0 + (hash(gl_FragCoord.xy + fract(uTime)*61.0) - 0.5)*0.012; // hides banding
#else
  col = mix(col, uGroundCol, smoothstep(-0.005, -0.12, d0.y)); // what the lower half of the world bounces back
#endif
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RAD = Math.PI / 180, V = x => ({ value: x });
const dirFrom = (el, az, out = new THREE.Vector3()) => out.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD));

export async function createSky(ctx) {
  const { renderer, scene } = ctx, low = ctx.state?.data?.settings?.quality === 'low';
  const fsq = createFSQ(renderer), atmos = createAtmosphere(renderer, fsq), clouds = createClouds(renderer, fsq, { low });
  const sunDir = dirFrom(50, 50), sunColor = new THREE.Color(1, 0.95, 0.85), diskDir = new THREE.Vector3();
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 2048 : 4096); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.12);
  scene.add(sun, sun.target, hemi);
  scene.background = null; scene.fog = new THREE.FogExp2(0xa9cfe6, 0.0004);

  const u = {
    uSkyLut: V(atmos.texture), uFlat: V(clouds.flat), uGain: V(1), uTime: V(0), uDisc: V(1), uSunEl: V(45), uStars: V(0), uMilky: V(0), uAurora: V(0), uRaysK: V(0), uMoonR: V(0), uMoonGlow: V(0), uLightning: V(0),
    uSunDir: V(diskDir), uDiscCol: V(new THREE.Color()), uMoonDir: V(new THREE.Vector3(0, 1, 0)), uMoonCol: V(new THREE.Color()), uGroundCol: V(new THREE.Color()), uAuroraDir: V(new THREE.Vector3(0, 0, 1)), uLightDir: V(new THREE.Vector3(0, 0, 1)), uGlowCol: V(new THREE.Color()),
    ...clouds.uniforms,
  };
  const geo = new THREE.SphereGeometry(10, 48, 32); geo.userData.shared = true;
  const mk = defines => { const m = new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms: u, defines, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }); m.userData.shared = true; return m; };
  const dome = new THREE.Mesh(geo, mk({})); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = -1000; scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(geo, mk({ ENV: 1 })); envDome.frustumCulled = false; envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  function refreshEnv() { const old = envRT, tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; envRT = pmrem.fromScene(envScene, 0, 0.1, 100); renderer.toneMapping = tm; scene.environment = envRT.texture; old?.dispose(); }
  clouds.onRefined = refreshEnv;
  { // the driver compiles all of the sky's shaders side by side; nothing is drawn until they are there
    const was = renderer.getRenderTarget(), t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    let env; renderer.setRenderTarget(t); try { env = renderer.compileAsync(envScene, ctx.camera); } finally { renderer.setRenderTarget(was); }
    await Promise.all([env, fsq.compile([...atmos.materials, ...clouds.materials])]).finally(() => t.dispose());
    clouds.start();
  }

  let now = 0, strike = 9, flash = 0, extent = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), focus = new THREE.Vector3();
  function placeShadow() {
    // one large map centred ahead of the viewer, moved in whole texels so edges do not crawl
    const title = ctx.mode === 'title' || ctx.mode === 'boot', open = api.preset.id === 'open', want = title ? 85 : open ? 62 : 48, cam = sun.shadow.camera;
    if (want !== extent) { extent = want; Object.assign(cam, { left: -want, right: want, top: want, bottom: -want, near: 1, far: 620 }); cam.updateProjectionMatrix(); }
    if (title) focus.set(0, 0, 0); else { ctx.camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 1e-4) fwd.normalize(); focus.copy(ctx.camera.position).addScaledVector(fwd, want * 0.55); focus.y = 0; }
    right.set(sunDir.z, 0, -sunDir.x).normalize(); up.crossVectors(sunDir, right);
    const tx = 2 * extent / sun.shadow.mapSize.x, a = focus.dot(right), b = focus.dot(up);
    focus.addScaledVector(right, Math.round(a / tx) * tx - a).addScaledVector(up, Math.round(b / tx) * tx - b);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 300);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }

  const api = {
    sunDir, sunColor, sun, dome, uniforms: u, preset: presetFor('castaway'), diskDir, clouds,
    // for other shaders: `${fogGLSL}` + fogUniforms gives vec3 hlsHorizon(vec3 dir) and float hlsMist(camY, toPoint)
    fogGLSL: FOG_GLSL, fogUniforms, horizonColor,
    setLocation(id) {
      const p = api.preset = presetFor(id), m = p.moon, az = p.sun.az * RAD;
      dirFrom(p.sun.el, p.sun.az, diskDir); sunColor.setRGB(...(m ? m.color : p.sun.warm));
      if (m) dirFrom(m.el, m.az, sunDir); else sunDir.copy(diskDir);
      sun.color.copy(sunColor); sun.intensity = m ? m.intensity : p.sun.intensity;
      // solve the air, then expose it: mean sky luminance is set per location, everything else follows
      let probe = atmos.solve(p.air, diskDir, p.sun.el);
      const w = [0.6, 1, 1, 0.8]; let lum = 0, n = 0; const mean = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let r = 0; r < 4; r++) for (let i = 0; i < 32; i++) { const o = (r * 32 + i) * 3; for (let k = 0; k < 3; k++) mean[r][k] += probe[o + k] / 32; lum += (0.2126 * probe[o] + 0.7152 * probe[o + 1] + 0.0722 * probe[o + 2]) * w[r]; n += w[r]; }
      const gain = p.air.lum / (lum / n); probe = atmos.solve(p.air, diskDir, p.sun.el, (p.air.knee || 0.75) / gain, (p.air.max || 1.6) / gain); for (let r = 0; r < 4; r++) mean[r] = [0, 1, 2].map(k => { let s = 0; for (let i = 0; i < 32; i++) s += probe[(r * 32 + i) * 3 + k] / 32; return s; }); u.uGain.value = gain; api.skyGain = gain;
      setFogLut(probe, gain, az); fogData.a[3] = p.mist?.density || 0; fogData.b[0] = 1 / (p.mist?.height || 6);
      p.fogColor.setRGB(mean[0][0] * gain, mean[0][1] * gain, mean[0][2] * gain);
      scene.fog.color.copy(p.fogColor); scene.fog.density = p.fogDensity;
      const skyAmb = [0, 1, 2].map(k => (mean[1][k] + mean[2][k] + mean[3][k]) / 3 * gain), sy = Math.max(0.02, sunDir.y) * sun.intensity / Math.PI, sc = sunColor.toArray();
      u.uGroundCol.value.setRGB(...p.ground.map((g, k) => g * (sc[k] * sy + skyAmb[k])));
      hemi.color.setRGB(...skyAmb); hemi.groundColor.copy(u.uGroundCol.value); 

      u.uSunEl.value = p.sun.el; u.uDisc.value = p.sun.disc; u.uDiscCol.value.setRGB(...(p.sun.discColor || p.sun.warm));
      u.uStars.value = p.stars || 0; u.uMilky.value = p.milky || 0; u.uRaysK.value = low ? 0 : p.clouds.rays || 0; u.uLightning.value = 0;
      u.uAurora.value = p.aurora?.strength || 0; if (p.aurora) dirFrom(0, p.aurora.az, u.uAuroraDir.value);
      u.uMoonR.value = m ? m.size * RAD : 0; u.uMoonGlow.value = m?.glow || 0; if (m) { dirFrom(m.el, m.az, u.uMoonDir.value); u.uMoonCol.value.setRGB(...m.color); }
      const lightK = p.clouds.sun ?? sun.intensity, cs = p.clouds.color || sunColor.toArray();
      clouds.set(p, { sunDir, sunCol: new THREE.Vector3(...cs).multiplyScalar(lightK), skyLut: atmos.texture, gain, time: now });
      refreshEnv(); scene.environmentIntensity = p.env; placeShadow();
    },
    update(dt, t) {
      now = t; u.uTime.value = t % 7200; clouds.update(t); placeShadow();
      if (api.preset.id === 'open') { // heat lightning, far off and rare
        strike -= dt; if (strike < 0) { strike = 9 + Math.random() * 22; flash = 1; dirFrom(0, -70 + Math.random() * 300, u.uLightDir.value); }
        flash = Math.max(0, flash - dt * 1.9); u.uLightning.value = flash * (0.5 + 0.5 * Math.sin(flash * 31)) * 1.6;
      }
    },
    refreshEnv,
  };
  api.setLocation(ctx.state?.data?.island || 'castaway');
  return api;
}
