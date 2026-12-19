import * as THREE from '../three.module.js';
import { sunPosition, moonPosition, moonIllumination, siderealAngle, toVector, guessPlace } from './astro.js';
import { makeSky, skyLight, transmittance, SUN_I } from './sky.js';

// ── Clock: live local time, or a time-lapse that runs ahead of it ──────────
const clock = { offset: 0, rate: 1, live: true };
const simNow = () => new Date(Date.now() + clock.offset);
let place = guessPlace();

// ── Renderer, scene, camera ──────────────────────────────────────────────
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 120000);
const sky = makeSky();
scene.add(sky);
scene.fog = new THREE.FogExp2(0x9fb8d8, 0.00007);

// The sea reflects the sky: a small scene holding only the dome, baked to an environment map now and then.
const pmrem = new THREE.PMREMGenerator(renderer);
const skyScene = new THREE.Scene();
const skyProbe = new THREE.Mesh(sky.geometry, sky.material);
skyProbe.scale.setScalar(1000);
skyScene.add(skyProbe);
let envRT = null, envT = -1e9;
function bakeEnv() {
  const camAlt = sky.material.uniforms.camAlt.value;
  const next = pmrem.fromScene(skyScene, 0, 1, 5000);
  sky.material.uniforms.camAlt.value = camAlt;
  if (envRT) envRT.dispose();
  envRT = next; sea.material.envMap = envRT.texture; sea.material.needsUpdate = true;
}

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 800 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a3a2a, 0.6);
scene.add(hemi);

// ── Terrain: a ridge-backed island in an open sea ────────────────────────
const SIZE = 9000, SEG = 220;
function hnoise(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s);
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hnoise(ix, iz), b = hnoise(ix + 1, iz), c = hnoise(ix, iz + 1), d = hnoise(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function height(x, z) {
  let n = 0, amp = 1, f = 1 / 900;
  for (let i = 0; i < 6; i++) { n += amp * vnoise(x * f + 31, z * f - 17); amp *= 0.5; f *= 2.05; }
  const r = Math.hypot(x / 3300, (z + 400) / 2600);
  const island = Math.max(0, 1 - r * r);
  const ridge = Math.exp(-((x + 300) ** 2) / (2 * 900 ** 2)) * Math.exp(-((z + 1400) ** 2) / (2 * 700 ** 2));
  return (n - 0.62) * 260 + island * 230 + ridge * 520 - 40;
}
{
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z);
    pos.setY(i, y);
    const slope = Math.abs(height(x + 8, z) - y) + Math.abs(height(x, z + 8) - y);
    if (y < 4) c.setRGB(0.76, 0.69, 0.52);
    else if (y > 470) c.setRGB(0.92, 0.93, 0.95);
    else if (slope > 9) c.setRGB(0.42, 0.39, 0.35);
    else c.setRGB(0.22 + hnoise(x, z) * 0.05, 0.33 + hnoise(z, x) * 0.06, 0.15);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  land.receiveShadow = true;
  scene.add(land);
}
const sea = new THREE.Mesh(new THREE.PlaneGeometry(200000, 200000), new THREE.MeshStandardMaterial({ color: 0x06202e, roughness: 0.12, metalness: 0.0, envMapIntensity: 1 }));
sea.rotation.x = -Math.PI / 2;
sea.receiveShadow = true;
scene.add(sea);

// A few trees near the launch hill so the shadows have something to do.
{
  const trunk = new THREE.CylinderGeometry(0.4, 0.6, 5, 6), crown = new THREE.ConeGeometry(3, 9, 7);
  const tm = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), cm = new THREE.MeshStandardMaterial({ color: 0x1f3d1c, roughness: 1 });
  const N = 400, ti = new THREE.InstancedMesh(trunk, tm, N), ci = new THREE.InstancedMesh(crown, cm, N), m = new THREE.Matrix4();
  let k = 0;
  for (let i = 0; k < N && i < 5000; i++) {
    const x = (hnoise(i, 3) - 0.5) * 3000, z = (hnoise(7, i) - 0.5) * 3000 - 300, y = height(x, z);
    if (y < 8 || y > 380) continue;
    const s = 0.7 + hnoise(i, i) * 0.8;
    m.makeScale(s, s, s).setPosition(x, y + 2.5 * s, z); ti.setMatrixAt(k, m);
    m.makeScale(s, s, s).setPosition(x, y + 9 * s, z); ci.setMatrixAt(k, m);
    k++;
  }
  ti.count = ci.count = k;
  ti.castShadow = ci.castShadow = true; ti.receiveShadow = ci.receiveShadow = true;
  scene.add(ti, ci);
}

// ── The glider ────────────────────────────────────────────────────────────
const glider = new THREE.Group();
{
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 2.2); wingShape.lineTo(5.2, -1.2); wingShape.lineTo(4.6, -1.5); wingShape.lineTo(0, -0.6);
  wingShape.lineTo(-4.6, -1.5); wingShape.lineTo(-5.2, -1.2); wingShape.closePath();
  const wing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), new THREE.MeshStandardMaterial({ color: 0xf26a1b, side: THREE.DoubleSide, roughness: 0.6 }));
  wing.rotation.x = -Math.PI / 2; wing.position.y = 1.6;
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), new THREE.MeshStandardMaterial({ color: 0xffd21f, side: THREE.DoubleSide }));
  stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, 1.62, -0.5);
  const pilot = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.3, 4, 8), new THREE.MeshStandardMaterial({ color: 0x13233a }));
  pilot.rotation.x = Math.PI / 2; pilot.position.set(0, 0.2, 0.3);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6), new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.8, roughness: 0.3 }));
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.35, -0.6);
  for (const m of [wing, stripe, pilot, bar]) { m.castShadow = true; glider.add(m); }
}
scene.add(glider);

const START = { x: -300, z: -1100 };
const g = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, crashed: 0, boost: 0 };
function launch() {
  const y = Math.max(height(START.x, START.z), 0) + 220;
  g.pos.set(START.x, y, START.z); g.yaw = Math.PI * 0.15; g.pitch = -0.05; g.roll = 0; g.crashed = 0;
  g.vel.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)).multiplyScalar(14);
}
launch();

const keys = {};
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,select,button')) return;
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR') launch();
  if (e.code === 'KeyH') ui.panel.hidden = !ui.panel.hidden;
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

// touch: drag on the left half to steer, hold the right half to climb
const touch = { x: 0, y: 0, id: null, ox: 0, oy: 0, climb: false };
canvas.addEventListener('pointerdown', (e) => {
  if (e.clientX > innerWidth * 0.6) { touch.climb = true; return; }
  touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY;
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerId === touch.id) { touch.x = (e.clientX - touch.ox) / 80; touch.y = (e.clientY - touch.oy) / 80; } });
addEventListener('pointerup', (e) => { if (e.pointerId === touch.id) { touch.id = null; touch.x = touch.y = 0; } else touch.climb = false; });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function fly(dt) {
  if (g.crashed > 0) { g.crashed -= dt; if (g.crashed <= 0) launch(); return; }
  const rollIn = clamp((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) + touch.x, -1, 1);
  const pitchIn = clamp((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0) + touch.y, -1, 1);
  g.roll += (rollIn * 0.75 - g.roll) * Math.min(1, dt * 2.2);
  g.pitch += (pitchIn * 0.35 - 0.04 - g.pitch) * Math.min(1, dt * 1.8);
  g.yaw -= g.roll * dt * 0.75;
  const speed = g.vel.length();
  // glide polar: diving trades height for speed, flaring the other way; L/D about 12
  const target = 13 + clamp(-g.pitch * 40, -6, 22);
  const sink = 1.1 + Math.abs(g.roll) * 0.9 + Math.max(0, 11 - speed) * 0.35;
  let climb = -sink + (speed - target) * 0.25;
  // ridge lift where the wind (from the west) meets rising ground, and a little thermal over warm land in sunshine
  const ahead = height(g.pos.x - 40, g.pos.z) , here = height(g.pos.x, g.pos.z);
  const agl = g.pos.y - Math.max(here, 0);
  if (agl < 260) climb += clamp((here - ahead) / 18, 0, 2.6) * (1 - agl / 260);
  climb += state.thermal * (here > 6 ? 1.2 : 0) * Math.max(0, 1 - agl / 900);
  g.boost = keys.Space || keys.ShiftLeft || touch.climb ? 1 : 0;
  if (g.boost) climb += 4; // "the kind updraft button", for people here for the sky
  const newSpeed = speed + ((target - speed) * 0.6 - g.pitch * 4) * dt;
  const fwd = new THREE.Vector3(-Math.sin(g.yaw), 0, -Math.cos(g.yaw));
  g.vel.copy(fwd.multiplyScalar(clamp(newSpeed, 8, 40))).setY(climb);
  g.pos.addScaledVector(g.vel, dt);
  g.pos.y = Math.min(g.pos.y, 3200);
  const ground = Math.max(height(g.pos.x, g.pos.z), 0);
  if (g.pos.y < ground + 0.8) { g.pos.y = ground + 0.8; g.crashed = 2.5; flash(here > 0 ? 'Landed. Kind of. Back up the hill…' : 'Splashdown. Back up the hill…'); }
  if (Math.abs(g.pos.x) > SIZE * 1.5 || Math.abs(g.pos.z) > SIZE * 1.5) { g.yaw += Math.PI; }
}

// ── Lighting from the real sky ─────────────────────────────────────────────
const state = { thermal: 0, exposure: 1, sunAlt: 0, moonAlt: 0, moonFrac: 0, lastLight: -1 };
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function updateSky(now, dt) {
  const sp = sunPosition(now, place.lat, place.lng), mp = moonPosition(now, place.lat, place.lng), mi = moonIllumination(now);
  const sd = toVector(sp), md = toVector(mp);
  state.sunAlt = sp.altitude; state.moonAlt = mp.altitude; state.moonFrac = mi.fraction;
  const u = sky.material.uniforms;
  u.sunDir.value.set(...sd); u.moonDir.value.set(...md);
  u.moonRight.value.crossVectors(new THREE.Vector3(0, 1, 0), u.moonDir.value).normalize();
  if (u.moonRight.value.lengthSq() < 0.5) u.moonRight.value.set(1, 0, 0);
  u.moonLit.value = mi.fraction;
  u.starAngle.value = siderealAngle(now, place.lng);
  u.lat.value = place.lat * Math.PI / 180;
  u.time.value = performance.now() / 1000;
  u.camAlt.value = Math.max(camera.position.y, 1);
  sky.position.copy(camera.position);

  // the heavier JS sky model runs a few times a second, or every frame in a time-lapse
  const t = performance.now();
  if (t - state.lastLight > (clock.rate > 1 ? 0 : 250)) {
    state.lastLight = t;
    const tr = transmittance(sd), sunUp = Math.max(0, Math.min(1, (sp.altitude + 0.015) / 0.03));
    const zen = skyLight([0, 1, 0], sd), hz = skyLight([sd[0] * 0.9, 0.06, sd[2] * 0.9].map((v, i, a) => v / Math.hypot(...a)), sd);
    const hzAway = skyLight([-sd[0], 0.06, -sd[2]].map((v, i, a) => v / Math.hypot(...a)), sd);
    const moonTr = transmittance(md), moonUp = mp.altitude > 0 ? 1 : 0;
    const moonK = 2.5e-6 * 60 * mi.fraction * moonUp;
    // direct light: sun, or the moon at night
    const sunCol = tr.map(c => c * SUN_I * 0.16 * sunUp);
    const moonCol = moonTr.map(c => c * SUN_I * 0.5 * moonK); // moonlit ground reads brighter than the numbers say
    const useMoon = lum(sunCol) < lum(moonCol);
    const dirCol = useMoon ? moonCol : sunCol, dir = useMoon ? md : sd;
    sun.color.setRGB(...dirCol.map(c => c / Math.max(lum(dirCol), 1e-9)));
    sun.intensity = lum(dirCol) * 3.2;
    sun.userData.dir = v3(dir);
    // ambient: the sky dome above, plus a floor of starlight/airglow
    const night = [0.0006, 0.0008, 0.0014], moonSky = skyLight([0, 1, 0], md, SUN_I * moonK);
    const amb = zen.map((c, i) => c * 2.4 + night[i] * 3 + moonSky[i] * 4);
    hemi.color.setRGB(...amb.map(c => c / Math.max(lum(amb), 1e-9)));
    hemi.groundColor.setRGB(0.25, 0.24, 0.2);
    hemi.intensity = lum(amb) * 3.0;
    // fog takes the horizon's color, averaged between toward and away from the sun
    const fog = hz.map((c, i) => (c + hzAway[i]) * 0.5 + night[i] + moonSky[i]);
    state.fogRaw = fog;
    // the eye adapts: expose for the brightness of the sky overhead
    const L = lum(zen) * 2 + lum(fog) + lum(moonSky) * 3 + 0.0012;
    state.targetExposure = clamp(0.55 / L, 0.35, 24); // the eye never fully adapts: night stays night
    state.thermal = clamp(Math.sin(sp.altitude) * 1.6, 0, 1.3) * (1 - sky.material.uniforms.cover.value * 0.6);
  }
  if (t - envT > (clock.rate > 1 ? 150 : 2000)) { envT = t; bakeEnv(); }
  // eyes adapt to brightness fast and to darkness slowly
  const adapt = clock.rate > 1 ? 8 : state.targetExposure < state.exposure ? 5 : 1.2;
  state.exposure += (state.targetExposure - state.exposure) * Math.min(1, dt * adapt);
  renderer.toneMappingExposure = state.exposure;
  // fog mixes in before tone mapping, so it takes the horizon radiance as is
  scene.fog.color.setRGB(...state.fogRaw);
  sun.position.copy(g.pos).addScaledVector(sun.userData.dir, 400);
  sun.target.position.copy(g.pos);
  sun.castShadow = sun.intensity > 0.002;
}

// ── Camera ───────────────────────────────────────────────────────────────
let look = 'chase';
const camPos = new THREE.Vector3();
function placeCamera(dt) {
  glider.position.copy(g.pos);
  glider.rotation.set(0, 0, 0);
  glider.rotateY(g.yaw); glider.rotateX(-g.pitch * 0.8 + Math.max(-0.3, Math.min(0.3, g.vel.y * -0.02))); glider.rotateZ(-g.roll);
  const back = new THREE.Vector3(Math.sin(g.yaw), 0, Math.cos(g.yaw));
  if (look === 'chase') {
    const want = g.pos.clone().addScaledVector(back, 16).add(new THREE.Vector3(0, 4.5, 0));
    camPos.lerp(want, camPos.lengthSq() ? Math.min(1, dt * 3) : 1);
    camera.position.copy(camPos);
    camera.lookAt(g.pos.clone().addScaledVector(back, -12).add(new THREE.Vector3(0, 1.5, 0)));
  } else {
    // "look up": lie back and watch the sky
    camera.position.copy(g.pos).addScaledVector(back, 9).add(new THREE.Vector3(0, -1.5, 0));
    camera.lookAt(g.pos.clone().addScaledVector(back, -12).add(new THREE.Vector3(0, 22, 0)));
  }
  const gy = Math.max(height(camera.position.x, camera.position.z), 0) + 1.5;
  if (camera.position.y < gy) camera.position.y = gy;
}

// ── UI ────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const ui = {
  panel: $('panel'), time: $('clockTime'), date: $('clockDate'), where: $('where'), sunInfo: $('sunInfo'), moonInfo: $('moonInfo'),
  mode: $('mode'), scrub: $('scrub'), rates: [...document.querySelectorAll('[data-rate]')], live: $('live'), locate: $('locate'),
  cover: $('cover'), view: $('viewBtn'), msg: $('msg'), alt: $('alt'), spd: $('spd'), vs: $('vs'),
};
const deg = (r) => `${Math.round(r * 180 / Math.PI)}°`;
const compass = (az) => ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'][Math.round(((az / Math.PI * 180) % 360 + 360) % 360 / 45) % 8];
function phaseName(p) {
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return names[Math.round(p * 8) % 8];
}
let msgT = 0;
function flash(text) { ui.msg.textContent = text; ui.msg.classList.add('on'); msgT = 3; }
function setRate(r) {
  clock.rate = r; clock.live = r === 1 && Math.abs(clock.offset) < 2000;
  ui.rates.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === r)));
}
ui.rates.forEach(b => b.addEventListener('click', () => setRate(Number(b.dataset.rate))));
ui.live.addEventListener('click', () => { clock.offset = 0; setRate(1); ui.scrub.value = 0; flash('Back to your local time.'); });
ui.scrub.addEventListener('input', () => { clock.offset = Number(ui.scrub.value) * 60000; clock.live = false; });
ui.cover.addEventListener('input', () => { sky.material.uniforms.cover.value = Number(ui.cover.value) / 100; });
ui.view.addEventListener('click', () => { look = look === 'chase' ? 'up' : 'chase'; ui.view.textContent = look === 'chase' ? 'Look up' : 'Chase view'; });
ui.locate.addEventListener('click', () => {
  if (!navigator.geolocation) return flash('This browser cannot share a location.');
  navigator.geolocation.getCurrentPosition((p) => {
    place = { lat: p.coords.latitude, lng: p.coords.longitude, name: 'your location', source: 'browser' };
    flash('Sky set for where you are.');
  }, () => flash('No location shared. Using your time zone.'), { maximumAge: 3600000, timeout: 10000 });
});
$('hidePanel').addEventListener('click', () => { ui.panel.hidden = true; });
$('showPanel').addEventListener('click', () => { ui.panel.hidden = false; });

function updateUI(now) {
  ui.time.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: clock.rate > 1 ? undefined : '2-digit' });
  ui.date.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  ui.mode.textContent = clock.live && clock.rate === 1 ? 'LIVE · your local time' : clock.rate > 1 ? `TIME-LAPSE ×${clock.rate}` : 'SHIFTED TIME';
  ui.mode.classList.toggle('live', clock.live && clock.rate === 1);
  ui.where.textContent = `${place.name} · ${Math.abs(place.lat).toFixed(1)}°${place.lat >= 0 ? 'N' : 'S'} ${Math.abs(place.lng).toFixed(1)}°${place.lng >= 0 ? 'E' : 'W'}`;
  const sp = sunPosition(now, place.lat, place.lng), mp = moonPosition(now, place.lat, place.lng);
  ui.sunInfo.textContent = sp.altitude > -0.0145 ? `Sun ${deg(sp.altitude)} up, ${compass(sp.azimuth)}` :
    sp.altitude > -0.21 ? `Sun ${deg(-sp.altitude)} below · twilight` : `Sun ${deg(-sp.altitude)} below · night`;
  const mi = moonIllumination(now);
  ui.moonInfo.textContent = `${phaseName(mi.phase)} ${Math.round(mi.fraction * 100)}% · ${mp.altitude > 0 ? `${deg(mp.altitude)} up, ${compass(mp.azimuth)}` : 'below the horizon'}`;
  ui.alt.textContent = Math.round(g.pos.y);
  ui.spd.textContent = Math.round(g.vel.length() * 3.6);
  ui.vs.textContent = (g.vel.y >= 0 ? '+' : '') + g.vel.y.toFixed(1);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now(), uiT = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (clock.rate !== 1) clock.offset += dt * 1000 * (clock.rate - 1);
  const now = simNow();
  if (!paused) fly(dt);
  placeCamera(dt);
  updateSky(now, dt);
  if ((uiT -= dt) <= 0) { updateUI(now); uiT = 0.2; }
  if (msgT > 0 && (msgT -= dt) <= 0) ui.msg.classList.remove('on');
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
let paused = false;
document.addEventListener('visibilitychange', () => { last = performance.now(); });
flash('Arrows to fly · Space for an updraft · R to relaunch');
requestAnimationFrame(frame);

// test hooks
window.__ls = {
  setTime(iso) { clock.offset = new Date(iso).getTime() - Date.now(); clock.rate = 1; clock.live = false; },
  setPlace(lat, lng, name = 'test') { place = { lat, lng, name, source: 'test' }; },
  pause(p = true) { paused = p; },
  look(v) { look = v; },
  state: () => ({ sunAlt: state.sunAlt * 180 / Math.PI, moonAlt: state.moonAlt * 180 / Math.PI, moonFrac: state.moonFrac, exposure: state.exposure, sun: sun.intensity, hemi: hemi.intensity, pos: g.pos.toArray(), place, offset: clock.offset }),
};
