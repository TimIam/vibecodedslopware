// Sky, light and weather for one level.
//
//   const sky = createSky(engine, level)              level.light picks the mood; level.sky may override any preset value (see sky-presets.js)
//   sky.update(dt, t, storm, camera, tick?)           once a frame before engine.render. storm 0..1. tick = the sim's tick, so that the
//                                                     snow leans in exactly the wind the snowballs fly through (default: t * 60)
//   sky.windNow {x,y,z}   the wind at the camera      sky.sunDir / sky.discDir   towards the light / the disc you see
//   sky.dispose()
// Importing this file also swaps three's fog for one that matches the sky (sky-fog.js), so import it before anything is drawn.
import * as THREE from 'three';
import { windAt } from '../shared/physics.js';
import { rng } from '../shared/rng.js';
import { atmo, setAtmo } from './sky-fog.js';
import { SKIES, dirOf } from './sky-presets.js';
import { createDome } from './sky-dome.js';
import { createFar } from './sky-far.js';
import { createSnowfall } from './sky-snow.js';

const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, mix = (a, b, t) => a + (b - a) * t;
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k]; return o; };

export function createSky(engine, level) {
  const { scene, sun, hemi, renderer } = engine, P = merge(SKIES[level.light] || SKIES.golden, level.sky || {});
  const lightDir = new THREE.Vector3(...dirOf(P.light)), discDir = new THREE.Vector3(...dirOf(P.disc));
  const rand = rng((level.seed | 0) + 977), day = P.sunI > 3;

  engine.setMood?.(level.light, { sunDir: lightDir.toArray(), sunI: P.sunI, ...P.grade });
  const fog = new THREE.FogExp2(0xffffff, P.fog), bg = scene.background; scene.fog = fog; scene.background = null;

  // colour of the haze by direction; written once, the storm slot changes each frame
  setAtmo(0, discDir.x, discDir.y, discDir.z, 1); setAtmo(1, ...P.anti, P.fog); setAtmo(2, ...P.toward, P.falloff);
  setAtmo(3, ...P.mid, P.fogStart); setAtmo(4, ...P.storm, 0); setAtmo(5, 0, 0, 0, 0); setAtmo(6, ...P.glow, P.glowPow);

  const lvl = () => ({ low: 0, medium: 1, high: 2, ultra: 3 }[engine.quality] ?? 2);
  const START = P.aurora ? 72 : 40;              // the aurora opens on a good evening
  const w0 = level.wind || { x: 1, z: 0 };
  const dome = createDome(renderer, P, w0); dome.setLevel(lvl(), START);
  const far = createFar(P, dome.noise, lightDir.toArray(), discDir.toArray(), lvl(), rand);
  const snow = createSnowfall(engine, level, P, dome.noise, rand);
  const root = new THREE.Group(); root.name = 'skyroot'; root.add(dome.mesh, far.group, snow.group); scene.add(root);
  scene.environment = dome.environment();

  const offQ = engine.onQuality?.(() => { dome.setLevel(lvl(), clock); });
  const back = () => { dome.restore(clock); scene.environment = dome.environment(); };
  engine.events?.addEventListener('restored', back);

  const S = new THREE.Color(...P.storm), sunC = new THREE.Color(...P.sun), skyC = new THREE.Color(...P.hemiSky), gndC = new THREE.Color(...P.hemiGround);
  const fogC = new THREE.Color((P.anti[0] + P.toward[0]) / 2, (P.anti[1] + P.toward[1]) / 2, (P.anti[2] + P.toward[2]) / 2), teal = new THREE.Color(0.17, 0.50, 0.46), violet = new THREE.Color(0.30, 0.33, 0.70);
  const wind = { x: w0.x, y: 0, z: w0.z }, camP = new THREE.Vector3(), d = new THREE.Vector3(), airSun = new THREE.Vector3(), airAmb = new THREE.Vector3();
  let clock = START, bx = 0, bz = 0, gone = false;

  function update(dt, t, storm, camera, tick) {
    if (gone) return;
    const s = clamp(storm || 0), flat = Math.pow(s, 0.65); clock += dt; t = Number.isFinite(t) ? t : clock;
    camera.updateWorldMatrix(true, false); camera.getWorldPosition(camP);
    windAt(level, Number.isFinite(tick) ? tick : t * 60, camP.x, Math.max(1.6, Math.min(camP.y, 5)), camP.z, s, wind);

    // the storm eats the sun and lights everything evenly from all around
    sun.color.copy(sunC); sun.intensity = P.sunI * (1 - 0.94 * flat);
    d.copy(sun.position).sub(sun.target.position).normalize(); if (d.dot(lightDir) < 0.999999) sun.position.copy(sun.target.position).addScaledVector(lightDir, 80);
    if (hemi) {
      hemi.color.copy(skyC); hemi.groundColor.copy(gndC); let k = P.hemiI;
      if (P.aurora) { const a = 0.5 + 0.5 * Math.sin(clock * 0.21) * Math.sin(clock * 0.083 + 1); hemi.color.lerpColors(teal, violet, 0.15 + 0.5 * a); k *= 0.88 + 0.24 * Math.sin(clock * 0.37 + 2 * Math.sin(clock * 0.13)); }
      hemi.color.lerp(S, flat); hemi.groundColor.lerp(tmp.setRGB(S.r * 0.72, S.g * 0.74, S.b * 0.78), flat); hemi.intensity = mix(k, 2.7, flat);
    }
    scene.environmentIntensity = mix(P.env, day ? 0.12 : 0.25, flat);

    bx = (bx + wind.x * dt * 0.11) % 628.3185; bz = (bz + wind.z * dt * 0.11) % 628.3185;
    setAtmo(4, S.r, S.g, S.b, s > 0.002 ? 0.084 * Math.pow(s, 1.4) : 0); setAtmo(5, bx, bz, clock, s);
    fog.color.copy(fogC).lerp(S, flat); fog.density = Math.hypot(P.fog, 0.084 * Math.pow(s, 1.4));      // for shaders that read plain fog
    if (scene.fog !== fog) scene.fog = fog; if (scene.background) scene.background = null;

    const seen = Math.exp(-7 * Math.pow(s, 1.25));                                   // how much sky is left
    dome.mesh.position.copy(camP); dome.mesh.scale.setScalar(camera.far * 0.97); dome.update(clock, seen);
    far.group.visible = s < 0.72; far.update(clock, (engine.size?.rh || 900) / (2 * Math.tan(camera.fov * Math.PI / 360)));
    airSun.set(sunC.r, sunC.g, sunC.b).multiplyScalar(P.sunI * 0.17); airAmb.set(skyC.r, skyC.g, skyC.b).multiplyScalar(day ? 0.80 : 0.42);
    snow.update(dt, clock, s, camera, wind, airSun, airAmb, engine.preset?.particles ?? 1);
  }
  const tmp = new THREE.Color();

  return {
    update, preset: P, sunDir: lightDir, discDir, windNow: wind, environment: () => scene.environment, group: root, far, snow, dome,
    dispose() {
      if (gone) return; gone = true; offQ?.(); engine.events?.removeEventListener('restored', back);
      scene.remove(root); if (scene.fog === fog) scene.fog = new THREE.FogExp2(fogC, P.fog); scene.environment = null; scene.environmentIntensity = 1; scene.background = bg;
      atmo[3] = 0; far.dispose(); snow.dispose(); dome.dispose();
    },
  };
}
