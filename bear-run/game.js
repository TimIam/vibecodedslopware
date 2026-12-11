// Bear Run: an endless downhill ski run with a bear on your tail.
// The models, their textures, the mountain backdrop and the snow surface are made in Blender by the
// scripts in ./blender and loaded from ./assets. The terrain, particles and sound are code.
// World: metres, +Y up, downhill is -Z. Heading 0 points straight downhill.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js'; // three's own loader, pointed at the same build (see the note in the file)
import { clone as cloneRig } from './vendor/SkeletonUtils.js'; // copies a skinned model together with its skeleton

const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const NATIVE = document.body.classList.contains('native'); // inside the Android app (bear-run-app stages the page that way)

// ---------- quality ----------
// Phones and tablets get a lighter frame: less forest drawn ahead, the full tree and rock models only
// close by, a smaller shadow map, less snow in the air. On every device the render resolution then
// follows the frame rate (tuneResolution), so a slow GPU trades sharpness for smoothness by itself.
const MOBILE = matchMedia('(pointer: coarse)').matches && (Math.min(screen.width, screen.height) < 900 || navigator.maxTouchPoints > 1);
const Q = MOBILE
  ? { dpr: Math.min(devicePixelRatio, 1.5), dprMin: 0.75, shadow: 1024, ahead: 4, near: 45, flakes: 600, aniso: 2 }
  : { dpr: Math.min(devicePixelRatio, 2), dprMin: 0.75, shadow: 2048, ahead: 6, near: 95, flakes: 1400, aniso: 8 };

// ---------- tuning ----------
const SLOPE = 0.3;            // terrain drops 0.3 m per metre downhill
const G_ALONG = 9.8 * Math.sin(Math.atan(SLOPE));
const CHUNK = 50;             // chunk length along Z
const WIDTH = 130;            // ground width
const EDGE = 38;              // beyond |x| > EDGE the run banks up into forest
const label = (icon, text) => (MOBILE ? icon : `${icon} ${text}`); // phone tool buttons are icons only
const AHEAD = Q.ahead, BEHIND = 2; // chunks kept ahead of / behind the player (fog hides anything past 165 m)
const BEAR_WAKES = 200;       // metres before the bear joins
// Riding model, shared by every ride. The rider has a facing (heading, where the skis, board,
// sled or paws point) and a travel direction (vdir). Steering turns the facing; the edges drag the
// travel direction after it, more slowly the faster you go. The difference is the slip angle: hold
// more than fallSlip while moving faster than fallSpeed for FALL_GRACE seconds and you fall. Below
// fallSpeed you only skid. Each ride tunes the numbers; unlocks are by the farthest distance ever
// reached in one run, saved in the browser.
const FALL_GRACE = 0.15;
const SCREAM_COOLDOWN = 7;    // seconds between screams the chaser will listen to
const SCREAM_FLINCH = 1.1;    // how long a scream stops the chaser
const RIDES = {
  skis: { name: 'Skis', icon: '\u26f7\ufe0f', unlock: 0, kind: 'skis',
    // Gravity along the slope, no more: ~83 km/h upright, ~100 tucked, ten seconds to get there.
    accel: G_ALONG, friction: 0.35, drag: 0.0046, dragTuck: 0.0031, tuck: 0, canTuck: true, push: 4.5, pushMax: 10, stroke: true, plough: 6,
    fallSlip: 10, fallSpeed: 11, landSlip: 30, steer: 2.8, steerFade: 25, grip: 2.8, gripFade: 14, spin: 6.5, bodyR: 0.35, scrub: 1.5,
    chase: { base: 14.3, cap: 23.1 }, pursuer: 'bear',
    blurb: 'Tap to carve. Hold a turn at speed and the skis slide 10\u00b0 off your line, and down you go.',
    controls: '<kbd>W</kbd> pole push \u00b7 <kbd>S</kbd> snowplough \u00b7 <kbd>Shift</kbd> tuck \u00b7 <kbd>E</kbd> scream', pad: ['push', 'plough'] },
  snowboard: { name: 'Snowboard', icon: '\ud83c\udfc2', unlock: 2000, kind: 'board',
    accel: G_ALONG, friction: 0.35, drag: 0.0046, dragTuck: 0.0031, tuck: 0, canTuck: true, wTuck: true, push: 0, pushMax: 8, stroke: false, plough: 7,
    fallSlip: 14, fallSpeed: 9, landSlip: 40, steer: 3.4, steerFade: 22, grip: 3.0, gripFade: 16, spin: 8.5, bodyR: 0.35, scrub: 0.7,
    chase: { base: 14.3, cap: 23.1 }, pursuer: 'bear',
    blurb: 'Quicker spins, rides either end first (land a 180 and ride away switch), and an edge that holds until it catches: 14\u00b0 off your line above 32 km/h and you eat snow.',
    controls: '<kbd>W</kbd> crouch \u00b7 <kbd>S</kbd> heel-side stop \u00b7 <kbd>E</kbd> scream', pad: ['crouch', 'stop'] },
  snowmobile: { name: 'Snowmobile', icon: '\ud83d\udef7', unlock: 5000, kind: 'sled',
    accel: 1.5, friction: 0.6, drag: 0.0028, dragTuck: 0.0028, tuck: 0, push: 9, pushMax: 42, stroke: false, plough: 10,
    fallSlip: 24, fallSpeed: 13, landSlip: 45, steer: 2.0, steerFade: 30, grip: 1.9, gripFade: 18, spin: 3, bodyR: 0.7, scrub: 1.2,
    chase: { base: 19.8, cap: 30.8 }, pursuer: 'bear',
    blurb: 'Hold W for throttle. Heavy and fast; yank it past 24\u00b0 at speed and it rolls.',
    controls: '<kbd>W</kbd> throttle \u00b7 <kbd>S</kbd> brake \u00b7 <kbd>E</kbd> scream', pad: ['gas', 'brake'] },
  bear: { name: 'Bear', icon: '\ud83d\udc3b', unlock: 10000, kind: 'bear',
    accel: 2.0, friction: 0.5, drag: 0.004, dragTuck: 0.004, tuck: 0, push: 7, pushMax: 24, stroke: false, plough: 9,
    fallSlip: 40, fallSpeed: 14, landSlip: 60, steer: 3.2, steerFade: 40, grip: 3.0, gripFade: 40, spin: 4, bodyR: 0.6, scrub: 1.5,
    chase: { base: 12, cap: 19 }, pursuer: 'yeti',
    blurb: 'Paws grip anything. Something higher up the food chain has noticed.',
    controls: '<kbd>W</kbd> sprint \u00b7 <kbd>S</kbd> dig in \u00b7 <kbd>E</kbd> roar', pad: ['sprint', 'dig in'] },
};
const PURSUERS = { bear: { name: 'Bear', icon: '\ud83d\udc3b', a: 'A bear!' }, yeti: { name: 'Yeti', icon: '\ud83e\udd8d', a: 'A yeti!' } };
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
// Tricks. Each landed trick adds points and a burst of speed. Doing the same trick on landing after
// landing halves its reward each time (chain[kind] counts the landings in a row that included it),
// so mixing tricks pays and spamming one does not.
const TRICKS = {
  spin:  { pts: 150, kick: 1.5 },  // per 360 (a board's 180 scores half)
  front: { pts: 250, kick: 3.0, name: 'Front flip' },
  back:  { pts: 250, kick: 3.0, name: 'Back flip' },
  grab:  { pts: 100, kick: 1.5 },
};
const GRAB_NAMES = { skis: 'Mute grab', board: 'Indy grab', sled: 'No-hander', bear: 'Cannonball' };
const FLIP_RATE = Math.PI * 2 / 0.75; // a flip takes 0.75 s; land before it finishes and you wipe out
const GRAB_MIN = 0.3;                 // a grab counts once held this long
const chain = { spin: 0, front: 0, back: 0, grab: 0 };
// A snowboard has no front or back: either end can lead ("switch"). For the board, slip is measured
// against whichever end is nearer the travel line, so it lies in (-90deg, 90deg]; every other ride
// has a front and slip is the plain angle between facing and travel.
const twinTip = () => V.kind === 'board';
// Nothing turns round to climb: travel stays within MAX_LINE of straight downhill, and a ride's facing
// within MAX_FACE (a board's nearer end, so it can still ride tail-first, which is still downhill).
const MAX_LINE = THREE.MathUtils.degToRad(80), MAX_FACE = THREE.MathUtils.degToRad(84);
function clampFacing(h) {
  h = wrapAngle(h);
  if (!twinTip()) return THREE.MathUtils.clamp(h, -MAX_FACE, MAX_FACE);
  const flip = Math.abs(h) > Math.PI / 2, a = THREE.MathUtils.clamp(flip ? wrapAngle(h + Math.PI) : h, -MAX_FACE, MAX_FACE);
  return flip ? wrapAngle(a + Math.PI) : a;
}
const startLine = heading => (twinTip() && Math.cos(heading) < 0 ? wrapAngle(heading + Math.PI) : heading);
const slipOf = (heading, dir) => { const s = wrapAngle(heading - dir); return twinTip() ? wrapAngle(2 * s) / 2 : s; };
const switched = (heading, dir) => twinTip() && Math.cos(heading - dir) < 0; // riding tail-first

// ---------- renderer / scene ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q.dpr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;

const scene = new THREE.Scene();
const FOG = new THREE.Color(0xc9dbea);
scene.fog = new THREE.Fog(FOG, 45, 165);
const STORM_FOG = new THREE.Color(0xdfe5ec); // the whiteout colour
let storm = 0, stormTarget = 0, stormOn = false; // the snowstorm past STORM_AT metres, eased in
const STORM_AT = 5000;
scene.background = FOG.clone();

const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);

scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x8fa0b8, 0.7)); // the sky panorama lights the scene too (scene.environment)
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 160 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const SUN_OFFSET = new V3(-28, 55, 18);

// ---------- assets ----------
const loadEl = $('loading'), FILES = ['trees', 'props', 'rider', 'sled', 'bear', 'yeti'];
const asset = f => new URL(`./assets/${f}`, import.meta.url).href;
let G, skyTex, snowN, envTex;
{
  const gltf = new GLTFLoader(), tex = new THREE.TextureLoader();
  let got = 0;
  const tick = v => { got++; if (loadEl) loadEl.textContent = `Loading the mountain\u2026 ${Math.round(got / (FILES.length + 3) * 100)}%`; return v; };
  try {
    const [glbs, a, b, c] = await Promise.all([
      Promise.all(FILES.map(f => gltf.loadAsync(asset(f + '.glb')).then(tick))),
      tex.loadAsync(asset('sky.jpg')).then(tick), tex.loadAsync(asset('snow_n.png')).then(tick), tex.loadAsync(asset('env.jpg')).then(tick)]);
    G = Object.fromEntries(FILES.map((f, i) => [f, glbs[i].scene])); skyTex = a; snowN = b; envTex = c;
  } catch (err) {
    if (loadEl) loadEl.textContent = 'The game files did not load. Check your connection and reload the page.';
    throw err;
  }
}
const part = (root, name) => { const o = root.getObjectByName(name); if (!o) throw new Error(`model part missing: ${name}`); return o; };
for (const root of Object.values(G)) root.traverse(o => {
  if (!o.isMesh) return;
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = Q.aniso;
});

// Sky: the Blender panorama on a dome that follows the camera. Below the horizon and for the first few
// degrees above it the dome is the fog's own colour, so the far end of the run melts into valley haze
// and the range stands up out of it. In the storm the whole dome goes to that colour.
skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.RepeatWrapping;
skyTex.generateMipmaps = false; skyTex.minFilter = THREE.LinearFilter;
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(600, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { map: { value: skyTex }, haze: { value: scene.fog.color }, grey: { value: 0 }, turn: { value: 0.08 } }, // turn: which way round the range sits
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 haze; uniform float grey, turn; varying vec3 vP;
      const vec2 LAT = vec2(-0.2443, 0.6632); // -14 and +38 degrees: must match make_env.py
      void main(){ vec3 d = normalize(vP);
        // You stand on a slope looking down into a valley, so the far range starts below your horizon:
        // tip the panorama toward the downhill side.
        d = vec3(d.x, d.y * 0.9801 + d.z * -0.1987, d.y * 0.1987 + d.z * 0.9801);
        // The picture is a band of the sphere (LAT.x to LAT.y above the horizon): above it the sky just carries on.
        vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + 0.5 + turn, clamp((asin(clamp(d.y, -1., 1.)) - LAT.x) / (LAT.y - LAT.x), 0.004, 0.996));
        vec3 c = mix(haze, texture2D(map, uv).rgb, smoothstep(-0.035, 0.05, d.y) * (1. - grey));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }),
);
sky.renderOrder = -1;
scene.add(sky);
{ // A small whole-sky copy of the panorama, blurred into an environment map: soft sky light and reflections for every material.
  const pm = new THREE.PMREMGenerator(renderer);
  envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;
  scene.environment = pm.fromEquirectangular(envTex).texture; scene.environmentIntensity = 0.8;
  envTex.dispose(); pm.dispose();
}

// ---------- helpers ----------
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
function shadowy(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }

// ---------- terrain ----------
function height(x, z) {
  let h = z * SLOPE
    + 1.1 * Math.sin(x * 0.07 + z * 0.021)
    + 0.7 * Math.sin(z * 0.093 - x * 0.041)
    + 0.3 * Math.sin(x * 0.19 + z * 0.17);
  const e = Math.abs(x) - EDGE;
  if (e > 0) h += e * e * 0.035;
  return h;
}
function normalAt(x, z, out) {
  const d = 0.5;
  return out.set(height(x - d, z) - height(x + d, z), 2 * d, height(x, z - d) - height(x, z + d)).normalize();
}
snowN.wrapS = snowN.wrapT = THREE.RepeatWrapping; snowN.anisotropy = Q.aniso;
const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, normalMap: snowN, normalScale: new THREE.Vector2(0.55, 0.55) });
const SNOW_TILE = 7; // metres of piste per repeat of the wind-crust normal map
const SNOW_A = new THREE.Color(0xffffff), SNOW_B = new THREE.Color(0xc9daec), _c = new THREE.Color(), _n = new V3();
function groundGeometry(i) {
  const g = new THREE.PlaneGeometry(WIDTH, CHUNK, 64, 26);
  g.rotateX(-Math.PI / 2);
  const zc = -(i + 0.5) * CHUNK;
  const p = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), z = p.getZ(k) + zc;
    p.setXYZ(k, x, height(x, z), z);
    uv.setXY(k, x / SNOW_TILE, z / SNOW_TILE);
    normalAt(x, z, _n); nrm.setXYZ(k, _n.x, _n.y, _n.z);
    // Bluer in hollows and on the banks, a little grain everywhere.
    const grain = (Math.sin(x * 1.7 + z * 2.3) * Math.sin(x * 0.9 - z * 1.3)) * 0.12;
    const t = THREE.MathUtils.clamp(0.25 + (1 - _n.y) * 3 + grain + Math.max(0, Math.abs(x) - EDGE) * 0.02, 0, 1);
    _c.copy(SNOW_A).lerp(SNOW_B, t);
    col[k * 3] = _c.r; col[k * 3 + 1] = _c.g; col[k * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// ---------- models ----------
// Everything here comes out of the Blender files. Scenery is instanced straight from its geometry;
// riders, rides and beasts are cloned node trees whose joints the game turns by hand.
const geoOf = (root, name) => part(root, name).geometry;
const TREES = [geoOf(G.trees, 'tree_a'), geoOf(G.trees, 'tree_b')], TREE_LOD = geoOf(G.trees, 'tree_lod');
const TREE_TOP = TREES.map(g => { g.computeBoundingBox(); return g.boundingBox.max.y; }); // how tall each model stands, unscaled
const TREETOP = 0.5; // above this share of a tree's height there is only thin top: in the air you brush through it
const ROCKS = [geoOf(G.props, 'rock_a'), geoOf(G.props, 'rock_b')], ROCK_LOD = geoOf(G.props, 'rock_lod'), STUMP = geoOf(G.props, 'stump');
const rockMat = part(G.props, 'rock_a').material, kicker = part(G.props, 'kicker'), gatePost = part(G.props, 'gate_post');
// Foliage is a cut-out texture on bent cards: alpha-tested (no sorting, and it can write depth), lit on
// both faces, and given a matching depth material so the shadows have needles too.
const treeMat = part(G.trees, 'tree_a').material;
Object.assign(treeMat, { transparent: false, depthWrite: true, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true });
const treeDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: treeMat.map, alphaTest: 0.4, side: THREE.DoubleSide });
// Far trees are drawn from the small levels of the texture, where the cut-out thins away to speckle:
// they keep more of each bough, and skip the edge smoothing that would turn the rest to mist.
const treeFarMat = treeMat.clone(); Object.assign(treeFarMat, { alphaTest: 0.16, alphaToCoverage: false });
// Close up, the full trees are drawn but it is the light ones, standing unseen on the same spots, that
// cast the shadows: a soft shadow cannot tell them apart, and the shadow pass gets a quarter of the triangles.
const unseenMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function makeRamp() {
  // The kicker is modelled on the flat with its lip toward +Z; turn the lip downhill and lay it on the slope.
  const g = new THREE.Group(), m = new THREE.Mesh(kicker.geometry, kicker.material);
  m.rotation.y = Math.PI; g.rotation.x = -Math.atan(SLOPE) * 0.85;
  g.add(m);
  return shadowy(g);
}
function makeGate(color) {
  // Two posts, flags flying inward. The post is modelled near-white so one tint colours pole and flag,
  // and the gate goes green by changing that one colour.
  const g = new THREE.Group(), flagMat = gatePost.material.clone();
  flagMat.color.set(color); flagMat.side = THREE.DoubleSide;
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(gatePost.geometry, flagMat);
    m.position.x = sx * 3; m.scale.x = -sx;
    g.add(m);
  }
  g.userData.flagMat = flagMat;
  return shadowy(g);
}

// ---------- rider and rides ----------
// Forward is -Z for every ride. The rider is a jointed figure: hips (which sink to crouch) carry the
// thighs and the upper body; the upper body (which bends at the waist, negative rotation.x is forward)
// carries the head and arms. Every limb hangs straight down at rest and is two segments, placed each
// frame by reach(): legs toward a point on whatever the feet are on, arms toward the hands' target.
const HIP = 0.8;        // hip height in a relaxed stance (the legs are a little longer, so the knees give)
const ANKLE = 0.135;    // ankle height above the top of a ski or board
const _ik = { d: new V3(), e: new V3(), h: new V3(), f: new V3(), qi: new THREE.Quaternion(), down: new V3(0, -1, 0) };
function reach(upperBone, lowerBone, a, b, target, hint) {
  const d = _ik.d.copy(target).sub(upperBone.position);
  const L = THREE.MathUtils.clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.998);
  d.normalize();
  const cosA = (a * a + L * L - b * b) / (2 * a * L), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const h = _ik.h.copy(hint).addScaledVector(d, -hint.dot(d));     // the bend direction, squared up to the reach
  if (h.lengthSq() < 1e-6) h.set(0, 0, -1).addScaledVector(d, d.z);
  h.normalize();
  const e = _ik.e.copy(d).multiplyScalar(cosA * a).addScaledVector(h, sinA * a);   // the knee or elbow
  upperBone.quaternion.setFromUnitVectors(_ik.down, _ik.f.copy(e).normalize());
  const f = _ik.f.copy(d).multiplyScalar(L).sub(e).normalize().applyQuaternion(_ik.qi.copy(upperBone.quaternion).invert());
  lowerBone.quaternion.setFromUnitVectors(_ik.down, f);
}
const POLE_REST = [0.31, 0.12, -0.3];   // where a hand carries its pole, in the upper body's frame (x for the right hand)
function makeRider(withPoles) {
  const body = new THREE.Group(), hips = part(G.rider, 'hips').clone(true);
  body.add(hips);
  const n = name => part(hips, name), upper = n('upper');
  const legs = ['L', 'R'].map(s => {
    const thigh = n('thigh' + s), shin = n('shin' + s), boot = n('boot' + s);
    return { thigh, shin, boot, a: shin.position.length(), b: boot.position.length() };
  });
  const arms = ['L', 'R'].map((s, i) => {
    const arm = n('arm' + s), fore = n('forearm' + s), hand = n('hand' + s), sx = i ? 1 : -1;
    return { arm, fore, hand, sx, a: fore.position.length(), b: hand.position.length(), t: new V3(sx * POLE_REST[0], POLE_REST[1], POLE_REST[2]) };
  });
  const poles = [];
  if (withPoles) {
    // A pole hangs from its hand. A negative rotation.x swings the tip back; posePoles keeps the tip out of the snow.
    const src = part(G.rider, 'pole');
    for (const a of arms) {
      const pivot = new THREE.Group(); pivot.position.copy(a.t);
      const m = new THREE.Mesh(src.geometry, src.material); m.rotation.z = -a.sx * 0.12; pivot.add(m);
      pivot.rotation.x = -1.0; pivot.userData.tip = m;
      upper.add(pivot); poles.push(pivot);
    }
  }
  return { body, hips, upper, legs, arms, poles, feet: [null, null] };
}
const meshFrom = (root, name) => { const s = part(root, name); return new THREE.Mesh(s.geometry, s.material); };
function makeSkier() {
  const root = new THREE.Group(), skis = new THREE.Group();
  // Each ski is centred on its binding so it can pivot into a snowplough.
  const skiL = meshFrom(G.rider, 'ski'), skiR = meshFrom(G.rider, 'ski');
  skiL.position.x = -0.13; skiR.position.x = 0.13;
  skis.add(skiL, skiR);
  const r = makeRider(true);
  r.feet = [{ obj: skiL, p: new V3(0, ANKLE, 0), yaw: 0 }, { obj: skiR, p: new V3(0, ANKLE, 0), yaw: 0 }];
  root.add(skis, r.body);
  root.userData = { kind: 'skis', ...r, skis, skiL, skiR };
  return shadowy(root);
}
function makeBoarder() {
  const root = new THREE.Group(), skis = new THREE.Group(), board = meshFrom(G.rider, 'board');
  skis.add(board);
  // Sideways stance: the rider stands across the board, chest a little toward the nose, feet strapped in
  // half a metre apart and splayed (the right foot leads).
  const stance = new THREE.Group(); stance.rotation.y = 1.05;
  const r = makeRider(false);
  r.feet = [{ obj: board, p: new V3(0.01, ANKLE, 0.26), yaw: Math.PI / 2 + 0.12 }, { obj: board, p: new V3(0.01, ANKLE, -0.26), yaw: Math.PI / 2 - 0.26 }];
  stance.add(r.body); root.add(skis, stance);
  root.userData = { kind: 'board', ...r, skis, board, stance, skiL: null, skiR: null };
  return shadowy(root);
}
function makeSnowmobile() {
  const root = new THREE.Group(), hull = part(G.sled, 'sled').clone(true);
  const skiL = part(hull, 'sled_skiL'), skiR = part(hull, 'sled_skiR');
  // The rider sits astride the seat, feet on the running boards, hands on the bars.
  const r = makeRider(false);
  r.body.scale.setScalar(0.9); r.body.position.set(0, 0.92 - HIP * 0.9, 0.34);
  r.feet = [{ obj: hull, p: new V3(-0.33, 0.47, -0.2), yaw: 0 }, { obj: hull, p: new V3(0.33, 0.47, -0.2), yaw: 0 }];
  hull.add(r.body); root.add(hull);
  root.userData = { kind: 'sled', ...r, hull, skis: null, skiL, skiR, seatY: 0.92 - HIP * 0.9 };
  return shadowy(root);
}
// ---------- beasts ----------
// The bear and the yeti are one hide each, bound to a skeleton made in Blender at real proportions
// (spine, shoulder-elbow-wrist, hip-knee-ankle, skull and jaw). The game moves the bones:
//  - spine, neck, head and jaw are turned about the beast's own axes (bone.e, an Euler: x pitches,
//    positive x swings a hanging limb back or tips a spine bone forward);
//  - each limb is either placed by reach (its wrist or ankle follows a foot path, down on the snow for
//    part of the stride and lifted forward for the rest, so feet do not slide and knees fold the right
//    way) or posed directly from legs[i] / shins[i], or a blend: fk[i] is 0 for the stride, 1 for the pose.
// Limb order: bear front-left, front-right, hind-left, hind-right; the yeti's arms, then its legs.
const BEAST_BONES = ['pelvis', 'lumbar', 'chest', 'neck', 'head', 'jaw', 'armL', 'forearmL', 'pawL', 'armR', 'forearmR', 'pawR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const LIMBS = [['armL', 'forearmL', 'pawL'], ['armR', 'forearmR', 'pawR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']];
const GAITS = {
  // off: where in the stride each foot lands. duty: share of the stride it stays down. fold: which way
  // the middle joint bends (elbows back, knees forward). stride: which limbs walk at all.
  bear: { off: [0.55, 0.68, 0, 0.13], duty: 0.4, lift: 0.4, reach: [0.3, 0.3, 0.12, 0.12], fold: [-1, -1, 1, 1], stride: [1, 1, 1, 1], bounce: 0.1, rock: 0.06 },
  yeti: { off: [0, 0, 0, 0.5], duty: 0.38, lift: 0.5, reach: [0, 0, 0.15, 0.15], fold: [-1, -1, 1, 1], stride: [0, 0, 1, 1], bounce: 0.1, rock: 0 },
};
const STRIDE = 2 / 0.55; // metres travelled per full stride: the run phase advances 0.55 per metre and a stride is 2 of it
function makeBeast(kind) {
  const g = new THREE.Group(), inner = new THREE.Group(), model = cloneRig(G[kind]);
  inner.add(model); g.add(inner);
  model.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; }); // the bones carry the hide well outside its resting bounds
  g.updateMatrixWorld(true);
  const B = {};
  for (const n of BEAST_BONES) {
    const bone = part(model, n), wq = bone.getWorldQuaternion(new THREE.Quaternion());
    B[n] = { bone, rest: bone.quaternion.clone(), wq, wqi: wq.clone().invert(), e: new THREE.Euler() };
  }
  const limbs = LIMBS.map(([u, l, e]) => {
    const up = B[u], lo = B[l], end = B[e];
    return { up, lo, end, a: lo.bone.position.length(), b: end.bone.position.length(),
      v1: lo.bone.position.clone().applyQuaternion(up.rest).normalize(), v2: end.bone.position.clone().applyQuaternion(lo.rest).normalize(),
      home: end.bone.getWorldPosition(new V3()), qu: new THREE.Quaternion(), ql: new THREE.Quaternion(), qe: new THREE.Quaternion() };
  });
  g.scale.setScalar(1.15);
  g.userData = { kind, root: g, inner, B, limbs, gait: GAITS[kind], legs: limbs.map(l => ({ rotation: l.up.e })), shins: limbs.map(l => ({ rotation: l.lo.e })),
    fk: [0, 0, 0, 0], brace: 0, air: false, mouth: 0.2, stride: 0, cyc: 0, body: inner, poles: [], skiL: null, skiR: null, skis: null };
  animateBeast(g.userData, 0); applyBeast(g.userData);
  return shadowy(g);
}
const makeBear = () => makeBeast('bear');
// The yeti: what eats bears. Twice a bear's height, an ape on two legs with arms to its knees.
const makeYeti = () => makeBeast('yeti');
// Set up one frame of running (or standing, at phase 0): the stride, the body's rise and rock, the spine.
// Callers may then change the pose (rearBeast, a brace, a tuck) before applyBeast puts it on the bones.
function animateBeast(ud, phase, amp = 0.85) {
  const gt = ud.gait, B = ud.B, moving = phase !== 0, k = moving ? amp / 0.85 : 0, w = phase * Math.PI, s = Math.sin(w), c = Math.cos(w);
  for (const n in B) B[n].e.set(0, 0, 0);
  for (let i = 0; i < 4; i++) ud.fk[i] = gt.stride[i] ? 0 : 1;
  ud.brace = 0; ud.stride = k; ud.cyc = phase / 2;
  ud.inner.position.set(0, moving ? gt.bounce * (0.5 + 0.5 * Math.sin(w * (ud.kind === 'yeti' ? 2 : 1) + 0.6)) : 0, 0);
  ud.inner.rotation.x = moving ? gt.rock * s : 0;
  if (ud.kind === 'bear') {
    // The back flexes as the hind feet swing under and stretches as they drive; the head stays on its line.
    B.lumbar.e.x = 0.13 * Math.sin(w + 1.3) * k;
    B.neck.e.x = -0.5 * B.lumbar.e.x - ud.inner.rotation.x; B.head.e.x = -0.3 * B.lumbar.e.x;
  } else {
    // An upright runner: leaning into it, shoulders turning against the hips, arms pumping against the legs.
    B.lumbar.e.x = moving ? 0.22 : 0.06; B.chest.e.y = 0.2 * s * k; B.neck.e.x = moving ? -0.16 : 0; B.head.e.y = -0.15 * s * k;
    B.armL.e.x = moving ? 0.7 * c * k : 0.05; B.armR.e.x = moving ? -0.7 * c * k : 0.05;
    B.forearmL.e.x = moving ? -0.75 + 0.25 * c : -0.12; B.forearmR.e.x = moving ? -0.75 - 0.25 * c : -0.12;
  }
  ud.mouth = moving ? 0.3 + 0.12 * Math.sin(w * 2) : 0.12;
}
function rearBeast(ud, r) { // startled, roaring or triumphant
  const B = ud.B, mix = (a, b) => a + (b - a) * r;
  if (ud.kind === 'bear') {
    // Up on the hind legs, which stay planted where they were; forelegs hanging, head brought level.
    ud.inner.rotation.x = mix(ud.inner.rotation.x, -0.8); ud.inner.position.y = mix(ud.inner.position.y, 1.0); ud.inner.position.z = 0.6 * r;
    ud.fk[0] = ud.fk[1] = Math.max(ud.fk[0], r);
    ud.legs[0].rotation.x = ud.legs[1].rotation.x = -0.75 * r; ud.shins[0].rotation.x = ud.shins[1].rotation.x = 0.55 * r;
    B.lumbar.e.x = mix(B.lumbar.e.x, 0.12); B.neck.e.x = mix(B.neck.e.x, 0.45); B.head.e.x = mix(B.head.e.x, 0.3);
  } else {
    // Chest out, arms thrown up and wide, head back.
    ud.inner.rotation.x = mix(ud.inner.rotation.x, -0.08);
    B.lumbar.e.x = mix(B.lumbar.e.x, -0.2); B.neck.e.x = mix(B.neck.e.x, -0.1); B.head.e.x = mix(B.head.e.x, -0.3);
    for (const [arm, fore, sx] of [[B.armL, B.forearmL, -1], [B.armR, B.forearmR, 1]]) {
      arm.e.x = mix(arm.e.x, -2.3); arm.e.z = sx * 0.55 * r; fore.e.x = mix(fore.e.x, -0.6);
    }
  }
  ud.mouth = Math.max(ud.mouth, r);
}
const _bq = new THREE.Quaternion(), _bq2 = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _iq = new THREE.Quaternion();
const _bv = new V3(), _bd = new V3(), _bh = new V3(), _be = new V3(), _bf = new V3(), _b0 = new V3(), _bE = new THREE.Euler();
// A bone's own rotation for a turn about the beast's axes: the turn is made in the frame the bone rests in.
const swing = (b, out, e = b.e) => out.copy(b.rest).multiply(b.wqi).multiply(_bq.setFromEuler(e)).multiply(b.wq);
function applyBeast(ud) {
  const B = ud.B, gt = ud.gait;
  B.jaw.e.x = -0.2 + 0.65 * ud.mouth; // the mouth is modelled a little open: closed is jaw up
  for (const n of ['lumbar', 'chest', 'neck', 'head', 'jaw']) swing(B[n], B[n].bone.quaternion);
  ud.root.updateWorldMatrix(true, true); // parents first: whoever carries the beast has just been moved
  ud.inner.getWorldQuaternion(_iq);
  const sc = _bv.setFromMatrixScale(ud.root.matrixWorld).x, stride = ud.stride * gt.duty * STRIDE / sc;
  for (let i = 0; i < 4; i++) {
    const L = ud.limbs[i], fk = ud.fk[i], par = L.up.bone.parent;
    par.getWorldQuaternion(_pq);
    let toe = 0;
    if (fk < 1) {
      // Where this foot is in its stride: down and travelling back under the body, or lifted and swinging forward.
      const u = (((ud.cyc + gt.off[i]) % 1) + 1) % 1;
      let dz, dy = 0;
      if (u < gt.duty) dz = 0.5 - u / gt.duty;
      else { const t = (u - gt.duty) / (1 - gt.duty); dz = -0.5 + t * t * (3 - 2 * t); dy = gt.lift * Math.sin(Math.PI * t) * ud.stride; toe = 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.6)) * ud.stride; }
      const br = ud.brace; // braced: all four planted out in front, not stepping
      const z = L.home.z + (dz * stride + gt.reach[i] * ud.stride) * (1 - br) + br * (i < 2 ? 0.5 : 0.28), y = L.home.y + 0.06 + dy * (1 - br); // a touch high: claws and pads rest on the snow, not in it
      toe *= 1 - br;
      // Onto the snow: the beast's own floor is flat, the mountain is not.
      ud.root.localToWorld(_b0.set(L.home.x, 0, z)); ud.root.localToWorld(_bv.set(L.home.x, y, z));
      const drop = height(_b0.x, _b0.z) - _b0.y;
      if (!ud.air && Math.abs(drop) < 1.4 * sc) _bv.y += drop;
      par.worldToLocal(_bv); // the target, in the frame the limb hangs from
      const d = _bd.copy(_bv).sub(L.up.bone.position), len = THREE.MathUtils.clamp(d.length(), Math.abs(L.a - L.b) + 0.02, (L.a + L.b) * 0.999);
      d.normalize();
      const cosA = (L.a * L.a + len * len - L.b * L.b) / (2 * L.a * len), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const h = _bh.set(0, 0, gt.fold[i]).applyQuaternion(_iq).applyQuaternion(_bq.copy(_pq).invert());
      h.addScaledVector(d, -h.dot(d)).normalize();
      const e = _be.copy(d).multiplyScalar(cosA * L.a).addScaledVector(h, sinA * L.a); // the elbow or knee
      L.qu.setFromUnitVectors(L.v1, _bf.copy(e).normalize()).multiply(L.up.rest);
      _bf.copy(d).multiplyScalar(len).sub(e).normalize().applyQuaternion(_bq.copy(L.qu).invert());
      L.ql.setFromUnitVectors(L.v2, _bf).multiply(L.lo.rest);
    }
    if (fk > 0) {
      swing(L.up, _bq2); if (fk < 1) L.qu.slerp(_bq2, fk); else L.qu.copy(_bq2);
      swing(L.lo, _bq2); if (fk < 1) L.ql.slerp(_bq2, fk); else L.ql.copy(_bq2);
    }
    L.up.bone.quaternion.copy(L.qu); L.lo.bone.quaternion.copy(L.ql);
    // The paw stays level with the beast's own floor and rolls onto its toes as it leaves the ground;
    // on a posed limb it simply follows the limb.
    L.qe.copy(_iq).invert().multiply(_pq).multiply(L.qu).multiply(L.ql).invert().multiply(_bq.setFromEuler(_bE.set(toe + L.end.e.x, 0, 0))).multiply(L.end.wq);
    if (fk > 0) { swing(L.end, _bq2); L.qe.slerp(_bq2, fk); }
    L.end.bone.quaternion.copy(L.qe);
  }
}

// ---------- chunks ----------

const chunks = new Map(); // index -> {objs, meshes, near, far, own}
let seed = 1;

function buildChunk(i) {
  const rnd = mulberry32(seed * 7919 + i * 104729);
  const ground = new THREE.Mesh(groundGeometry(i), groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const z0 = -i * CHUNK, objs = [], meshes = [ground], near = [], far = [], own = [];
  const free = (x, z, r) => objs.every(o => (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r + r + 1.6) ** 2);
  const spot = (xMin, xMax, r, zPad = 0) => {
    for (let k = 0; k < 12; k++) {
      const x = xMin + rnd() * (xMax - xMin), z = z0 - zPad - rnd() * (CHUNK - zPad);
      if (i === 0 && z > -25 && Math.abs(x) < EDGE) continue; // clear start area
      if (free(x, z, r)) return [x, z];
    }
    return null;
  };
  const trees = [], rocks = [], stumps = [], treeObjs = [];
  const diff = Math.min(1, i / 40);
  // Forest on the banks.
  for (let k = 0; k < 26; k++) {
    const side = k % 2 ? 1 : -1, s = spot(EDGE - 2, WIDTH / 2, 0.7);
    if (s) { s[0] *= side; trees.push(s); objs.push(treeObjs[treeObjs.length] = { type: 'tree', x: s[0], z: s[1], r: 0.55, h: 5.5 }); }
  }
  const nTrees = 7 + Math.round(diff * 20 + rnd() * 4), nRocks = 2 + Math.round(diff * 4 + rnd() * 2), nStumps = Math.round(rnd() * 2 + diff * 2);
  for (let k = 0; k < nTrees; k++) { const s = spot(-EDGE, EDGE, 0.7); if (s) { trees.push(s); objs.push(treeObjs[treeObjs.length] = { type: 'tree', x: s[0], z: s[1], r: 0.55, h: 5.5 }); } }
  for (let k = 0; k < nRocks; k++) { const s = spot(-EDGE + 2, EDGE - 2, 1.1); if (s) { rocks.push(s); objs.push({ type: 'rock', x: s[0], z: s[1], r: 1.05, h: 0.95 }); } }
  for (let k = 0; k < nStumps; k++) { const s = spot(-EDGE + 2, EDGE - 2, 0.5); if (s) { stumps.push(s); objs.push({ type: 'rock', x: s[0], z: s[1], r: 0.5, h: 0.65 }); } }
  // One instanced mesh per model. Trees and rocks each have a full model and a light one on the same
  // spots; updateChunks shows the full one only on chunks near the player.
  const place = (list, scaleFn) => list.map(([x, z]) => {
    const sc = scaleFn(), pos = new V3(x, height(x, z) - 0.05, z), quat = new THREE.Quaternion().setFromEuler(_e.set(0, rnd() * 6.28, 0)), scale = new V3(sc, sc * (0.9 + rnd() * 0.25), sc);
    return { pos, quat, scale, m: new THREE.Matrix4().compose(pos, quat, scale), inst: [] };
  });
  const inst = (geo, mat, list, bucket, depth, shadow = true) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((pl, k) => { m.setMatrixAt(k, pl.m); pl.inst.push([m, k]); });
    m.castShadow = shadow; m.receiveShadow = true;
    if (depth) m.customDepthMaterial = depth;
    m.computeBoundingSphere();
    scene.add(m); meshes.push(m); bucket?.push(m);
  };
  const T = place(trees, () => 0.8 + rnd() * 0.55), R = place(rocks, () => 0.85 + rnd() * 0.3);
  for (const v of [0, 1]) inst(TREES[v], treeMat, T.filter((_, k) => k % 2 === v), near, null, false);
  inst(TREE_LOD, treeFarMat, T, far, treeDepth); // far[0]: every tree's light model, and every tree's shadow
  // Each tree knows where its copies are (so it can be made to sway) and how tall it really stands.
  T.forEach((pl, k) => Object.assign(treeObjs[k], { pl, top: TREE_TOP[k % 2] * pl.scale.y, chunk: i }));
  for (const v of [0, 1]) inst(ROCKS[v], rockMat, R.filter((_, k) => k % 2 === v), near);
  inst(ROCK_LOD, rockMat, R, far);
  inst(STUMP, rockMat, place(stumps, () => 1));
  // Ramps and gates on the open run.
  if (i > 0 && rnd() < 0.42) {
    const s = spot(-EDGE + 6, EDGE - 6, 2.6, 6);
    if (s) {
      const r = makeRamp(); r.position.set(s[0], height(s[0], s[1]), s[1]);
      scene.add(r); meshes.push(r);
      objs.push({ type: 'ramp', x: s[0], z: s[1], r: 2.4, h: 0 });
    }
  }
  if (i > 0 && rnd() < 0.55) {
    const s = spot(-EDGE + 6, EDGE - 6, 3.2, 4);
    if (s) {
      const g = makeGate(rnd() < 0.5 ? 0xd9362b : 0x2a63c9); g.position.set(s[0], height(s[0], s[1]), s[1]);
      scene.add(g); meshes.push(g);
      own.push(g.userData.flagMat);
      objs.push({ type: 'gate', x: s[0], z: s[1], r: 3.2, h: 0, mesh: g, done: false });
      objs.push({ type: 'pole', x: s[0] - 3, z: s[1], r: 0.12, h: 1.9, post: g.children[0], chunk: i }, { type: 'pole', x: s[0] + 3, z: s[1], r: 0.12, h: 1.9, post: g.children[1], chunk: i });
    }
  }
  chunks.set(i, { objs, meshes, near, far, own });
}
function dropChunk(i) {
  const c = chunks.get(i); if (!c) return;
  for (let k = sways.length - 1; k >= 0; k--) if (sways[k].chunk === i) { sways[k].o.sway = null; sways.splice(k, 1); }
  for (const m of c.meshes) { scene.remove(m); if (m.isInstancedMesh) m.dispose(); }
  c.meshes[0].geometry.dispose();          // the ground is the only geometry a chunk owns (models are shared)
  for (const mat of c.own) mat.dispose();  // and each gate its tint
  chunks.delete(i);
}
function updateChunks(z) {
  const cur = Math.floor(-z / CHUNK);
  for (let i = Math.max(0, cur - BEHIND); i <= cur + AHEAD; i++) if (!chunks.has(i)) buildChunk(i);
  for (const [i, c] of chunks) {
    if (i < cur - BEHIND || i > cur + AHEAD) { dropChunk(i); continue; }
    const close = i >= cur - 1 && i * CHUNK + z < Q.near; // full models from just behind you to Q.near metres ahead
    for (const m of c.near) m.visible = close;
    for (const m of c.far) m.visible = !close;
    const lt = c.far[0];
    if (lt?.geometry === TREE_LOD) { lt.visible = true; lt.material = close ? unseenMat : treeFarMat; }
  }
}

// ---------- things that give when hit ----------
// A treetop brushed in the air whips forward and rocks back to rest; a slalom pole is hinged, so it slaps
// flat and springs up. Either way the thing tips about its foot, away from whoever hit it.
const sways = [], _sq = new THREE.Quaternion(), _sq2 = new THREE.Quaternion(), _sAxis = new V3(), _sm = new THREE.Matrix4();
function knock(o, dx, dz, amp) {
  if (o.sway) return;
  const d = Math.hypot(dx, dz) || 1;
  sways.push(o.sway = { o, t: 0, ax: dz / d, az: -dx / d, amp, chunk: o.chunk });
}
function updateSways(dt) {
  for (let k = sways.length - 1; k >= 0; k--) {
    const w = sways[k], o = w.o, pole = !!o.post, done = (w.t += dt) > (pole ? 2.2 : 3);
    const a = done ? 0 : pole ? w.amp * (1 - Math.exp(-30 * w.t)) * Math.exp(-3 * w.t) * Math.cos(9 * w.t) : w.amp * Math.exp(-1.6 * w.t) * Math.sin(6.5 * w.t);
    _sq.setFromAxisAngle(_sAxis.set(w.ax, 0, w.az), a);
    if (pole) o.post.quaternion.copy(_sq);
    else { _sm.compose(o.pl.pos, _sq2.copy(_sq).multiply(o.pl.quat), o.pl.scale); for (const [m, idx] of o.pl.inst) { m.setMatrixAt(idx, _sm); m.instanceMatrix.needsUpdate = true; } }
    if (done) { o.sway = null; sways.splice(k, 1); }
  }
}

// ---------- ski trails ----------
const TRAIL = 420;
const trailGeo = new THREE.BufferGeometry();
const trailPos = new Float32Array(2 * TRAIL * 6 * 3);
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setDrawRange(0, 0);
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0x9fb8d2, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: true }));
trail.frustumCulled = false;
scene.add(trail);
const samples = []; // {x,z,y,rx,rz,connect}
let lastStamp = null;
function stampTrail(x, z, heading, connect) {
  samples.push({ x, z, rx: Math.cos(heading), rz: Math.sin(heading), connect });
  if (samples.length > TRAIL) samples.shift();
  let o = 0;
  for (let k = 1; k < samples.length; k++) {
    const a = samples[k - 1], b = samples[k];
    if (!b.connect) continue;
    for (const off of [-0.13, 0.13]) {
      const w = 0.06;
      const ax0 = a.x + a.rx * (off - w), az0 = a.z + a.rz * (off - w), ax1 = a.x + a.rx * (off + w), az1 = a.z + a.rz * (off + w);
      const bx0 = b.x + b.rx * (off - w), bz0 = b.z + b.rz * (off - w), bx1 = b.x + b.rx * (off + w), bz1 = b.z + b.rz * (off + w);
      const ay0 = height(ax0, az0) + 0.03, ay1 = height(ax1, az1) + 0.03, by0 = height(bx0, bz0) + 0.03, by1 = height(bx1, bz1) + 0.03;
      trailPos.set([ax0, ay0, az0, bx0, by0, bz0, ax1, ay1, az1, ax1, ay1, az1, bx0, by0, bz0, bx1, by1, bz1], o);
      o += 18;
    }
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.setDrawRange(0, o / 3);
}

// ---------- particles ----------
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const DOT = dotTexture();
const FLAKES = Q.flakes, flakeBox = new V3(80, 40, 80);
const flakeGeo = new THREE.BufferGeometry(), flakePos = new Float32Array(FLAKES * 3), flakeSeed = new Float32Array(FLAKES);
for (let k = 0; k < FLAKES; k++) {
  flakePos[k * 3] = (Math.random() - 0.5) * flakeBox.x; flakePos[k * 3 + 1] = Math.random() * flakeBox.y; flakePos[k * 3 + 2] = (Math.random() - 0.5) * flakeBox.z;
  flakeSeed[k] = Math.random() * 100;
}
flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ size: 0.16, map: DOT, transparent: true, depthWrite: false, opacity: 0.9 }));
flakes.frustumCulled = false;
scene.add(flakes);

const SPRAY = 260;
const sprayGeo = new THREE.BufferGeometry(), sprayPos = new Float32Array(SPRAY * 3).fill(-1e4), sprayVel = new Float32Array(SPRAY * 3), sprayLife = new Float32Array(SPRAY);
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ size: 0.28, map: DOT, transparent: true, depthWrite: false, color: 0xf4f8fc }));
spray.frustumCulled = false;
scene.add(spray);
let sprayNext = 0;
function emitSpray(x, y, z, vx, vy, vz, n, spread) {
  for (let k = 0; k < n; k++) {
    const i = sprayNext; sprayNext = (sprayNext + 1) % SPRAY;
    sprayPos[i * 3] = x; sprayPos[i * 3 + 1] = y; sprayPos[i * 3 + 2] = z;
    sprayVel[i * 3] = vx + (Math.random() - 0.5) * spread; sprayVel[i * 3 + 1] = vy + Math.random() * spread; sprayVel[i * 3 + 2] = vz + (Math.random() - 0.5) * spread;
    sprayLife[i] = 0.5 + Math.random() * 0.5;
  }
}
function updateParticles(dt, t) {
  for (let i = 0; i < SPRAY; i++) {
    if (sprayLife[i] <= 0) continue;
    sprayLife[i] -= dt;
    if (sprayLife[i] <= 0) { sprayPos[i * 3 + 1] = -1e4; continue; }
    sprayVel[i * 3 + 1] -= 9 * dt;
    sprayPos[i * 3] += sprayVel[i * 3] * dt; sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt; sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
  }
  sprayGeo.attributes.position.needsUpdate = true;
  // The storm: more and bigger flakes, falling faster, driven sideways by a gusting wind, inside a closing fog.
  storm += (stormTarget - storm) * Math.min(1, dt * 0.4);
  const wind = 0.6 + storm * (6 + 3 * Math.sin(t * 0.6)), fall = 1 + 1.3 * storm;
  flakeGeo.setDrawRange(0, Math.round(FLAKES * (0.25 + 0.75 * storm)));
  flakes.material.size = 0.16 + 0.16 * storm;
  scene.fog.near = 45 - 30 * storm; scene.fog.far = 165 - 100 * storm;
  scene.fog.color.copy(FOG).lerp(STORM_FOG, storm); scene.background.copy(scene.fog.color);
  sky.material.uniforms.grey.value = storm;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, hx = flakeBox.x / 2, hz = flakeBox.z / 2;
  for (let k = 0; k < FLAKES; k++) {
    const s = flakeSeed[k];
    let x = flakePos[k * 3] + (Math.sin(t * 0.7 + s) * 0.4 + wind) * dt, y = flakePos[k * 3 + 1] - (1.2 + (s % 1)) * fall * dt, z = flakePos[k * 3 + 2];
    x = cx + ((((x - cx + hx) % flakeBox.x) + flakeBox.x) % flakeBox.x) - hx;
    z = cz + ((((z - cz + hz) % flakeBox.z) + flakeBox.z) % flakeBox.z) - hz;
    if (y < cy - 20) y += flakeBox.y; else if (y > cy + 20) y -= flakeBox.y;
    flakePos[k * 3] = x; flakePos[k * 3 + 1] = y; flakePos[k * 3 + 2] = z;
  }
  flakeGeo.attributes.position.needsUpdate = true;
}

// ---------- sound (tiny synth) ----------
let actx = null, muted = localStorage.getItem('bearrun-muted') === '1';
function audio() { if (!actx) { try { actx = new AudioContext(); } catch { actx = null; } } if (actx?.state === 'suspended') actx.resume(); return actx; }
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
  const a = !muted && audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.25, freq = 900) {
  const a = !muted && audio(); if (!a) return;
  const b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
const sfx = {
  gate() { tone(880, 0.12, 'triangle', 0.12); setTimeout(() => tone(1320, 0.18, 'triangle', 0.12), 90); },
  jump() { tone(300, 0.25, 'sine', 0.1, 2.2); },
  land() { noise(0.15, 0.2, 700); },
  crash() { noise(0.45, 0.4, 1200); tone(160, 0.3, 'square', 0.06, 0.5); },
  trick() { [660, 880, 1100].forEach((f, k) => setTimeout(() => tone(f, 0.12, 'square', 0.05), k * 70)); },
  growl() { tone(78, 0.7, 'sawtooth', 0.12, 0.7); noise(0.6, 0.12, 300); },
  scream() {
    // Two detuned saws with a wobble, swooping up then cracking down: a proper cartoon shriek.
    const a = !muted && audio(); if (!a) return;
    const t = a.currentTime, g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.05); g.gain.setValueAtTime(0.16, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    lfo.frequency.value = 9; lg.gain.value = 40; lfo.connect(lg); lfo.start(t); lfo.stop(t + 1.05);
    for (const d of [0, 7]) {
      const o = a.createOscillator(); o.type = 'sawtooth'; o.detune.value = d;
      o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1150, t + 0.25); o.frequency.setValueAtTime(1150, t + 0.6); o.frequency.exponentialRampToValueAtTime(380, t + 1.0);
      lg.connect(o.frequency); o.connect(g); o.start(t); o.stop(t + 1.05);
    }
    g.connect(a.destination);
  },
  hoarse() { noise(0.25, 0.1, 1800); },
};

// ---------- music (generated, looping) ----------
// Three tracks and Off, cycled with Tab. Everything is synthesised; a 16th-note scheduler books
// notes a short way ahead so the loop keeps time even when the main thread is busy.
const TRACKS = ['lofi', 'alpine', 'chase', 'off'];
const TRACK_NAMES = { lofi: 'Lo-fi chill', alpine: 'Alpine run', chase: 'Yeti chase', off: 'Music off' };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
let musicId = TRACKS.includes(localStorage.getItem('bearrun-music')) ? localStorage.getItem('bearrun-music') : 'lofi';
let music = null, musicGain = null, noiseBuf = null;
function getNoise(a) {
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}
// Instruments. Every voice is built fresh, plays, and is garbage collected after it stops.
function env(a, out, t, vol, attack, decay) { const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(out); return g; }
function kick(a, out, t, vol = 0.9) { const o = a.createOscillator(); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); o.connect(env(a, out, t, vol, 0.003, 0.32)); o.start(t); o.stop(t + 0.4); }
function burst(a, out, t, vol, dur, type, freq, q = 0.8) { const s = a.createBufferSource(); s.buffer = getNoise(a); s.loop = true; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f); f.connect(env(a, out, t, vol, 0.002, dur)); s.start(t); s.stop(t + dur + 0.05); }
function snare(a, out, t, vol = 0.5) { burst(a, out, t, vol, 0.17, 'bandpass', 1900); const o = a.createOscillator(); o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.06); o.connect(env(a, out, t, vol * 0.5, 0.002, 0.08)); o.start(t); o.stop(t + 0.12); }
function hat(a, out, t, vol = 0.12, open = false) { burst(a, out, t, vol, open ? 0.28 : 0.045, 'highpass', 7200); }
function note(a, out, t, midi, dur, { type = 'triangle', vol = 0.1, cutoff = 2000, detune = 0, attack = 0.01, q = 0.5 } = {}) {
  const o = a.createOscillator(); o.type = type; o.frequency.value = mtof(midi); o.detune.value = detune;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q;
  o.connect(f); f.connect(env(a, out, t, vol, attack, dur)); o.start(t); o.stop(t + attack + dur + 0.05);
}
// Each track: tempo, swing (how late the off-beat 16ths land), a tone chain, and what happens on each 16th step.
const TRACK_DEFS = {
  lofi: { bpm: 74, swing: 0.2, cutoff: 1700,
    chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], scale: [60, 62, 64, 67, 69, 72, 74, 76],
    step(a, out, t, i, bar, dur) {
      const ch = this.chords[bar % 4], r = Math.random;
      if (i === 0 || i === 10) for (const m of ch) { note(a, out, t, m, 1.8, { type: 'triangle', vol: 0.055, cutoff: 1300, attack: 0.02 }); note(a, out, t, m, 1.8, { type: 'sine', vol: 0.035, cutoff: 1300, detune: 6, attack: 0.02 }); }
      if (i === 0 || i === 7 || i === 10) note(a, out, t, ch[0] - 24, 0.55, { type: 'sine', vol: 0.22, cutoff: 320 });
      if (i === 0 || i === 10 || (i === 7 && bar % 2)) kick(a, out, t, 0.7);
      if (i === 4 || i === 12) snare(a, out, t, 0.28);
      if (i % 2 === 0) hat(a, out, t, i % 4 ? 0.05 : 0.09); if (i === 14 && r() < 0.4) hat(a, out, t, 0.06, true);
      if (r() < 0.16) note(a, out, t, this.scale[(r() * this.scale.length) | 0], 0.4, { type: 'triangle', vol: 0.06, cutoff: 1900 });
      if (r() < 0.35) burst(a, out, t + r() * dur, 0.025, 0.012, 'highpass', 3000); // vinyl crackle
    } },
  alpine: { bpm: 128, swing: 0, cutoff: 6500,
    roots: [45, 41, 48, 43], third: [3, 4, 4, 4],
    step(a, out, t, i, bar, dur) {
      const root = this.roots[bar % 4], arp = [root + 12, root + 12 + this.third[bar % 4], root + 19, root + 24, root + 19, root + 12 + this.third[bar % 4]];
      if (i % 2 === 0) note(a, out, t, root, 0.16, { type: 'sawtooth', vol: 0.14, cutoff: i % 4 ? 420 : 700, q: 2 });
      note(a, out, t, arp[i % arp.length], 0.11, { type: 'square', vol: 0.045, cutoff: 2600 });
      if (i % 4 === 0) kick(a, out, t, 0.85);
      if (i === 4 || i === 12) snare(a, out, t, 0.4);
      hat(a, out, t, i % 2 ? 0.05 : 0.09, i === 14);
      if (bar % 2 === 1 && [0, 3, 6, 8, 11].includes(i)) note(a, out, t, root + 24 + [0, 3, 7, 10, 12][(i * 7 + bar) % 5], 0.3, { type: 'sawtooth', vol: 0.05, cutoff: 3200, attack: 0.02 });
    } },
  chase: { bpm: 162, swing: 0, cutoff: 9000,
    roots: [33, 33, 36, 31],
    step(a, out, t, i, bar, dur) {
      const root = this.roots[(bar >> 1) % 4];
      if ([0, 2, 3, 6, 8, 10, 11, 14].includes(i)) for (const d of [-9, 9]) note(a, out, t, root, 0.2, { type: 'sawtooth', vol: 0.09, cutoff: 650, detune: d, q: 1.5 }); // reese bass
      if (i === 0 || i === 10 || (i === 6 && bar % 2)) kick(a, out, t, 1);
      if (i === 4 || i === 12) snare(a, out, t, 0.55); if (i === 7 || i === 15) snare(a, out, t, 0.12);
      hat(a, out, t, i % 2 ? 0.04 : 0.07, i === 2);
      if (i === 3 || i === 11) for (const m of [root + 24, root + 27, root + 31]) note(a, out, t, m, 0.14, { type: 'sawtooth', vol: 0.04, cutoff: 1900 });
      if (bar % 4 === 3 && i >= 8) burst(a, out, t, 0.05 + (i - 8) * 0.012, 0.1, 'bandpass', 800 + (i - 8) * 350, 3); // riser into the drop
    } },
};
function musicOut() {
  const a = audio(); if (!a) return null;
  if (!musicGain) { musicGain = a.createGain(); musicGain.gain.value = muted ? 0 : 0.6; musicGain.connect(a.destination); }
  return a;
}
function stopMusic() {
  if (!music) return;
  clearInterval(music.timer);
  const g = music.gain, a = actx; g.gain.setValueAtTime(g.gain.value, a.currentTime); g.gain.linearRampToValueAtTime(0, a.currentTime + 0.25);
  setTimeout(() => g.disconnect(), 400);
  music = null;
}
function startMusic() {
  stopMusic();
  const def = TRACK_DEFS[musicId]; if (!def) return;
  const a = musicOut(); if (!a) return;
  const filter = a.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = def.cutoff;
  const gain = a.createGain(); gain.gain.value = 1; filter.connect(gain); gain.connect(musicGain);
  const stepDur = 60 / def.bpm / 4;
  const m = { gain, step: 0, nextT: a.currentTime + 0.1, timer: 0 };
  m.timer = setInterval(() => {
    while (m.nextT < a.currentTime + 0.18) {
      const i = m.step % 16, bar = (m.step / 16) | 0, t = m.nextT + (i % 2 ? def.swing * stepDur : 0);
      try { def.step(a, filter, t, i, bar, stepDur); } catch (err) { console.error(err); }
      m.nextT += stepDur; m.step++;
    }
  }, 30);
  music = m;
}
function setMusic(id, announce) {
  musicId = id; localStorage.setItem('bearrun-music', id);
  $('musicBtn').textContent = label('🎵', TRACK_NAMES[id]);
  if (id === 'off') stopMusic(); else startMusic();
  if (announce || MOBILE) banner(`🎵 ${TRACK_NAMES[id]}${MOBILE ? '' : '<small>Tab for the next track</small>'}`, 1.1); // on a phone the button is only an icon, so say which track
}
function nextMusic(announce) { setMusic(TRACKS[(TRACKS.indexOf(musicId) + 1) % TRACKS.length], announce); }

// ---------- game state ----------
const player = { touchT: 0, touchO: null, stuckT: 0, ghost: null, ghostT: 0, x: 0, z: -5, y: 0, vy: 0, v: 0, heading: 0, vdir: 0, slip: 0, slipT: 0, air: false, airT: 0, spin: 0, crashT: 0, steer: 0, pushPhase: 0, plough: 0, runPhase: 0,
  flip: 0, flipDir: 0, flipTarget: 0, flips: { front: 0, back: 0 }, grabT: 0, grabbing: false, qWas: false };
const bear = { on: false, x: 0, z: 0, dir: 0, phase: 0, rear: 0, flinch: 0 }; // the chaser, whatever it is this run; dir is where it is running
let state = 'title', score = 0, bonus = 0, best = Number(localStorage.getItem('bearrun-best')) || 0, growlT = 0, overT = 0;
// The unlock currency is your best score in one run (distance plus gate and trick bonuses, never less
// than the distance), so the number on the Best pill is the one the rides ask for. Runs from before
// rides existed count too: a saved best from back then seeds it.
let far = Math.max(Number(localStorage.getItem('bearrun-far')) || 0, best);
let camMode = 0, camBlend = 0, camYaw = 0, bearPull = 0, bearGap = Infinity;
let screamCd = 0, screamT = 0; // scream cooldown and the time left on the scream pose
let rideId = RIDES[localStorage.getItem('bearrun-ride')]?.unlock <= far ? localStorage.getItem('bearrun-ride') : 'skis';
let V = RIDES[rideId], P = PURSUERS[V.pursuer];
// The player's mesh and the chaser's are built per ride and swapped on selection.
let skier = null, bearMesh = null;
function buildRide() {
  // Models are shared, but each skinned copy owns a skeleton (and its bone texture): free those.
  for (const old of [skier, bearMesh]) if (old) { scene.remove(old); old.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
  if (V.kind === 'bear') {
    // The bear model faces +Z; the rider frame faces -Z. Turn it round inside a holder so the
    // pitch of its body (rear up, sit back) still reads forward and back in its own frame.
    const b = makeBear(); b.scale.setScalar(1.0); b.rotation.y = Math.PI;
    skier = new THREE.Group(); skier.add(b); skier.userData = b.userData;
    // And you on its back, facing the way it runs (+Z in its frame), knees clamped round its ribs.
    // The seat rides on the bear's chest bone, just behind the hump, so the gallop carries you with it.
    const r = makeRider(false), chest = b.userData.B.chest, seat = new THREE.Group();
    chest.bone.add(seat); seat.quaternion.copy(chest.wqi); seat.position.copy(chest.bone.worldToLocal(new V3(0, 1.98 - HIP, 0.1)));
    r.body.rotation.y = Math.PI;
    r.feet = [{ obj: seat, p: new V3(0.66, 0.38, 0.32), yaw: Math.PI }, { obj: seat, p: new V3(-0.66, 0.38, 0.32), yaw: Math.PI }];
    seat.add(shadowy(r.body)); skier.userData.rider = r; skier.userData.seat = seat;
  } else skier = V.kind === 'skis' ? makeSkier() : V.kind === 'board' ? makeBoarder() : makeSnowmobile();
  bearMesh = V.pursuer === 'bear' ? makeBear() : makeYeti();
  bearMesh.visible = false;
  scene.add(skier, bearMesh);
  $('bearName').textContent = `${P.icon} ${P.name}`;
  $('tU').innerHTML = `\u25b2<br>${V.pad[0]}`; $('tD').innerHTML = `\u25bc<br>${V.pad[1]}`;
}
function selectRide(id) {
  if (!RIDES[id] || RIDES[id].unlock > far) return false;
  rideId = id; V = RIDES[id]; P = PURSUERS[V.pursuer];
  localStorage.setItem('bearrun-ride', id);
  buildRide(); renderRides();
  return true;
}
function renderRides() {
  const el = $('rides'); el.innerHTML = '';
  for (const [id, r] of Object.entries(RIDES)) {
    const b = document.createElement('button'); b.type = 'button';
    const locked = r.unlock > far;
    b.className = 'ride' + (id === rideId ? ' on' : '') + (locked ? ' locked' : '');
    b.innerHTML = `<span class="ri">${locked ? '🔒' : r.icon}</span><b>${r.name}</b><small>${locked ? `Score ${r.unlock.toLocaleString()}` : id === rideId ? 'Selected' : 'Unlocked'}</small>`;
    b.title = locked ? `Score ${r.unlock.toLocaleString()} in one run to unlock the ${r.name.toLowerCase()} (your best so far: ${Math.round(far).toLocaleString()})` : r.blurb;
    b.addEventListener('click', () => { if (locked) { b.classList.add('nope'); setTimeout(() => b.classList.remove('nope'), 400); sfx.hoarse(); } else { selectRide(id); audio(); } });
    el.appendChild(b);
  }
  $('rideHelp').innerHTML = `<b>${V.icon} ${V.name}.</b> ${V.blurb}<span class="desk"><br>${V.controls}</span>`;
}
function noteScore(sc) { // the unlock banners fire the moment a line is crossed, mid-run
  if (sc <= far) return;
  for (const r of Object.values(RIDES)) if (r.unlock > 0 && far < r.unlock && sc >= r.unlock) { banner(`${r.icon} ${r.name} unlocked!<small>pick it on the start screen</small>`, 2.2); sfx.trick(); }
  far = sc; localStorage.setItem('bearrun-far', String(Math.round(far)));
}


const keys = new Set();
const touch = { L: false, R: false, U: false, D: false, Q: false };
const input = () => ({
  steer: (keys.has('ArrowRight') || keys.has('KeyD') || touch.R ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') || touch.L ? 1 : 0),
  push: keys.has('ArrowUp') || keys.has('KeyW') || touch.U,      // double-pole push
  plough: keys.has('ArrowDown') || keys.has('KeyS') || touch.D,  // snowplough
  tuck: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  trick: keys.has('KeyQ') || touch.Q, // in the air: grab, or with W/S a front/back flip
});

const bannerEl = $('banner'); let bannerT = 0;
function banner(html, secs = 1.4) { bannerEl.innerHTML = html; bannerEl.classList.add('on'); bannerT = secs; }

function reset() {
  for (const i of [...chunks.keys()]) dropChunk(i);
  seed = (Math.random() * 1e9) | 0;
  Object.assign(player, { touchT: 0, touchO: null, stuckT: 0, ghost: null, ghostT: 0, x: 0, z: -5, vy: 0, v: 0, heading: 0, vdir: 0, slip: 0, slipT: 0, air: false, airT: 0, spin: 0, crashT: 0, steer: 0, pushPhase: 0, plough: 0 });
  resetAirTricks(); for (const k in chain) chain[k] = 0;
  player.y = height(player.x, player.z);
  Object.assign(bear, { on: false, x: 0, z: 0, dir: 0, phase: 0, rear: 0, flinch: 0 });
  screamCd = 0; screamT = 0;
  bearGap = Infinity; bearPull = 0;
  bearMesh.visible = false; skier.visible = true;
  if (skier.userData.hull) skier.userData.hull.rotation.set(0, 0, 0);
  if (skier.userData.inner) { skier.userData.inner.rotation.set(0, 0, 0); skier.userData.inner.position.y = 0; }
  samples.length = 0; lastStamp = null; trailGeo.setDrawRange(0, 0);
  score = 0; bonus = 0; growlT = 0; camYaw = 0;
  stormTarget = 0; stormOn = false;
  $('bear').style.display = 'none';
  updateChunks(player.z);
  placeCamera(1, 1);
}
function start() {
  audio();
  if (!music && musicId !== 'off') startMusic();
  reset();
  state = 'play';
  $('start').hidden = true; $('over').hidden = true;
  canvas.focus();
  banner('Go!', 0.9);
}

// Score what was landed: each trick earns its points and speed, halved for every landing in a row that
// already included it. Shows the combo, the points, the speed gained and a hint when a repeat paid less.
function landTricks() {
  const p = player, done = [], names = [];
  // A board lands either way round, so it scores half-turns: a 180 rides away switch.
  const step = twinTip() ? Math.PI : Math.PI * 2, turns = Math.round(Math.abs(p.spin) / step), deg = Math.round(step * 180 / Math.PI);
  if (turns) { done.push(['spin', turns * (twinTip() ? 0.5 : 1)]); names.push(`${turns * deg}`); }
  for (const f of ['front', 'back']) if (p.flips[f]) { done.push([f, p.flips[f]]); names.push(p.flips[f] > 1 ? `${p.flips[f]}\u00d7 ${TRICKS[f].name.toLowerCase()}` : TRICKS[f].name); }
  if (p.grabT >= GRAB_MIN) { done.push(['grab', 1]); names.push(GRAB_NAMES[V.kind]); }
  let pts = Math.round(p.airT * 25), kick = 0, tired = false;
  const did = new Set(done.map(([k]) => k));
  for (const [kind, n] of done) {
    const factor = Math.pow(0.5, chain[kind]); // 1, 1/2, 1/4... for the same trick landing after landing
    if (chain[kind]) tired = true;
    pts += Math.round(TRICKS[kind].pts * n * factor); kick += TRICKS[kind].kick * n * factor;
  }
  for (const k in chain) chain[k] = did.has(k) ? chain[k] + 1 : 0;
  p.v += kick;
  if (done.length) sfx.trick();
  if (done.length || p.airT > 0.6) {
    bonus += pts;
    const title = done.length ? names.join(' + ') + '!' : 'Big air!';
    banner(`${title}<small>+${pts}${kick > 0.05 ? ` \u00b7 +${Math.round(kick * 3.6)} km/h` : ''}${tired ? ' \u00b7 same again pays less' : ''}</small>`, 1.3);
  }
}
function resetAirTricks() {
  const p = player; p.flip = 0; p.flipDir = 0; p.flipTarget = 0; p.flips.front = p.flips.back = 0; p.grabT = 0; p.grabbing = false;
}
function crash() {
  if (player.crashT > 0) return;
  player.crashT = 1.3; player.v *= 0.1; player.spin = 0; player.slipT = 0;
  resetAirTricks(); for (const k in chain) chain[k] = 0; // a wipeout breaks every chain
  sfx.crash();
  emitSpray(player.x, player.y + 0.5, player.z, 0, 2, 0, 40, 4);
  banner('Wipeout!', 0.9);
}

function scream() {
  if (state !== 'play' || player.crashT > 0) return;
  if (screamCd > 0) { sfx.hoarse(); banner('…<small>(hoarse)</small>', 0.5); return; }
  screamCd = SCREAM_COOLDOWN; screamT = 0.7;
  if (V.kind === 'bear') { sfx.growl(); setTimeout(() => sfx.growl(), 120); } else sfx.scream();
  const cry = V.kind === 'bear' ? 'ROAR!' : 'HEEELP!';
  if (bear.on && bearGap < 70) { bear.flinch = SCREAM_FLINCH; banner(`${cry}<small>the ${P.name.toLowerCase()} hesitates</small>`, 1.2); }
  else banner(`${cry}<small>${V.kind === 'bear' ? 'the forest goes quiet' : 'nobody is coming'}</small>`, 1.4);
}

// Put the player beside the obstacle they are stuck on: the side they are already on if it is clear, else
// the other, else below it. Clear means no other obstacle there and still on the mountain.
function stepRound(o) {
  const p = player, rr = o.r + V.bodyR, side = p.x >= o.x ? 1 : -1, ci = Math.floor(-o.z / CHUNK);
  const clear = (x, z) => {
    if (Math.abs(x) > WIDTH / 2 - 4) return false;
    for (let i = ci - 1; i <= ci + 1; i++) for (const q of chunks.get(i)?.objs || [])
      if (q !== o && q.type !== 'gate' && q.type !== 'ramp' && q.type !== 'pole' && (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + V.bodyR + 0.3) ** 2) return false;
    return true;
  };
  for (const [sx, out, dz] of [[side, 0.6, 0], [-side, 0.6, 0], [side, 1.8, 0], [-side, 1.8, 0], [0, 0, -1], [side, 3.2, 0], [-side, 3.2, 0]]) {
    const x = o.x + sx * (rr + out), z = o.z + (sx ? -0.3 : dz * (rr + 0.8));
    if (!clear(x, z)) continue;
    p.x = x; p.z = z; p.y = height(x, z);
    break;
  }
  p.vdir = 0; p.heading = switched(p.heading, p.vdir) ? Math.PI : 0; p.slip = 0; p.slipT = 0; p.v = Math.max(p.v, 3.5);
  p.ghost = o; p.ghostT = 1.5; lastStamp = null;
  emitSpray(p.x, p.y + 0.2, p.z, 0, 1.2, 0, 10, 2);
}

const _p = new V3(), _up = new V3(0, 1, 0), _yaw = new THREE.Quaternion(), _tilt = new THREE.Quaternion();
const _pitch = new THREE.Quaternion(), _xAxis = new V3(1, 0, 0), _mid = new V3(), _mid2 = new V3();

function step(dt, t) {
  const inp = input();
  const p = player;
  const prevZ = p.z;
  screamCd = Math.max(0, screamCd - dt); screamT = Math.max(0, screamT - dt);
  if (p.crashT > 0) {
    p.crashT -= dt;
    p.v = Math.max(0, p.v - 12 * dt);
    if (p.crashT <= 0) { p.crashT = 0; p.vdir = startLine(p.heading); p.slip = 0; p.slipT = 0; }
  } else if (p.air) {
    p.heading += inp.steer * V.spin * dt; p.spin += inp.steer * V.spin * dt;
    // Trick button: a fresh press starts a flip if W or S is held (one at a time), otherwise a grab,
    // held for as long as the button is.
    if (inp.trick && !p.qWas && !p.flipDir) {
      if (inp.push || inp.plough) { p.flipDir = inp.push ? -1 : 1; p.flipTarget = p.flip + p.flipDir * Math.PI * 2; }
    }
    p.grabbing = inp.trick && !p.flipDir;
    if (p.grabbing) p.grabT += dt;
    if (p.flipDir) {
      p.flip += p.flipDir * FLIP_RATE * dt;
      if ((p.flip - p.flipTarget) * p.flipDir >= 0) { p.flips[p.flipDir < 0 ? 'front' : 'back']++; p.flip = p.flipTarget; p.flipDir = 0; }
    }
  } else {
    p.steer += (inp.steer - p.steer) * Math.min(1, dt * 10);
    // Turning the skis is quick when slow and heavy when fast; the edges follow more slowly still.
    const steerRate = V.steer / (1 + p.v / V.steerFade), grip = V.grip / (1 + p.v / V.gripFade);
    // Settling and lining up pull the facing onto the travel line; a board settles onto whichever
    // end is nearer, so riding switch stays switch.
    if (inp.steer) p.heading += inp.steer * steerRate * dt;
    else p.heading -= slipOf(p.heading, p.vdir) * Math.min(1, 2.0 * dt); // skis settle into the travel line
    if (((inp.tuck || (inp.push && V.wTuck)) && V.canTuck) || inp.plough) p.heading -= slipOf(p.heading, p.vdir) * Math.min(1, 4 * dt); // a tuck or a plough lines you up
    if (p.v < 1) p.vdir = startLine(p.heading);
    else {
      const d = slipOf(p.heading, p.vdir); // the edges pull the line toward the nearer end of the board
      p.vdir += THREE.MathUtils.clamp(d, -grip * dt, grip * dt);
      p.vdir -= Math.sin(p.vdir) * 0.5 * dt; // the slope pulls your line downhill
    }
    p.heading = clampFacing(p.heading); p.vdir = THREE.MathUtils.clamp(wrapAngle(p.vdir), -MAX_LINE, MAX_LINE);
    p.slip = slipOf(p.heading, p.vdir);
    // Skidding scrubs speed; hold it too long at speed and you go down. Once a slide has started
    // fast it keeps counting even as the skid bleeds speed: scrubbing under the line does not save you.
    p.v = Math.max(0, p.v - Math.abs(Math.sin(p.slip)) * p.v * V.scrub * dt);
    if (Math.abs(p.slip) > THREE.MathUtils.degToRad(V.fallSlip) && (p.v > V.fallSpeed || p.slipT > 0)) { p.slipT += dt; if (p.slipT > FALL_GRACE) crash(); }
    else p.slipT = Math.max(0, p.slipT - dt * 2);
  }
  if (p.crashT <= 0) {
    let acc;
    const tuck = (inp.tuck || (inp.push && V.wTuck)) && V.canTuck;
    if (p.air) acc = -V.drag * p.v * p.v * 0.5;
    else {
      acc = V.accel * Math.cos(p.vdir) + (tuck ? V.tuck : 0) - V.friction - (tuck ? V.dragTuck : V.drag) * p.v * p.v;
      if (V.stroke) {
        // Pole push: each stroke shoves in its first half, then the poles swing forward for the next.
        if (inp.push) {
          p.pushPhase = (p.pushPhase + 1.7 * dt) % 1;
          acc += V.push * Math.max(0, 1 - p.v / V.pushMax) * Math.max(0, Math.sin(p.pushPhase * Math.PI * 2)) * 2;
        } else if (p.pushPhase > 0) p.pushPhase = p.pushPhase < 0.5 ? Math.min(1, p.pushPhase + 1.7 * dt) % 1 : (p.pushPhase + 1.7 * dt) % 1;
      } else if (inp.push) acc += V.push * Math.max(0, 1 - p.v / V.pushMax); // throttle, or a sprint
      if (inp.plough) acc -= V.plough;
    }
    p.v = Math.max(0, p.v + acc * dt);
  }
  const dx = Math.sin(p.vdir) * p.v * dt, dz = -Math.cos(p.vdir) * p.v * dt;
  p.x = THREE.MathUtils.clamp(p.x + dx, -WIDTH / 2 + 4, WIDTH / 2 - 4); p.z += dz;
  const g2 = height(p.x, p.z);
  p.qWas = inp.trick;
  if (p.air) {
    p.vy -= 20 * dt; p.y += p.vy * dt; p.airT += dt;
    if (p.y <= g2) {
      p.y = g2; p.air = false;
      p.heading = wrapAngle(p.heading);
      const slip = slipOf(p.heading, p.vdir);
      // Land mid-flip (more than ~35 degrees from upright) and you wipe out, however straight you are.
      const flipOff = Math.abs(wrapAngle(p.flip));
      if ((Math.abs(slip) > THREE.MathUtils.degToRad(V.landSlip) && p.v > 4) || flipOff > 0.6) crash();
      else {
        p.vdir = THREE.MathUtils.clamp(wrapAngle(p.vdir + slip), -MAX_LINE, MAX_LINE); p.heading = clampFacing(p.heading); p.slip = 0; p.slipT = 0; // the edges bite and you carve off along the board, whichever end leads
        sfx.land(); emitSpray(p.x, g2 + 0.1, p.z, 0, 1.5, 0, 24, 3);
        landTricks();
      }
      p.spin = 0; resetAirTricks(); lastStamp = null;
    }
  } else {
    p.y = g2; p.airT = 0;
  }
  p.plough += ((inp.plough && !p.air && p.crashT <= 0 ? 1 : 0) - p.plough) * Math.min(1, dt * 10);
  if (!p.air && p.crashT <= 0 && (keys.has('Space') || touch.J)) { keys.delete('Space'); touch.J = false; p.air = true; p.vy = 5.2; p.spin = 0; sfx.jump(); }

  // Obstacles, ramps and gates near the player.
  const ci = Math.floor(-p.z / CHUNK);
  for (let i = ci - 1; i <= ci + 1; i++) {
    const c = chunks.get(i); if (!c) continue;
    for (const o of c.objs) {
      const ddx = p.x - o.x, ddz = p.z - o.z;
      if (o.type === 'gate') {
        if (!o.done && prevZ > o.z && p.z <= o.z) {
          o.done = true;
          if (Math.abs(ddx) < 2.95) { bonus += 50; sfx.gate(); banner('Gate!<small>+50</small>', 0.8); o.mesh.userData.flagMat.color.set(0x3fbf6a); }
        }
        continue;
      }
      if (o.type === 'ramp') {
        if (!p.air && p.crashT <= 0 && Math.abs(ddx) < 1.5 && ddz < 1.6 && ddz > -2.4 && p.v > 4) {
          p.air = true; p.vy = 4 + p.v * 0.3; p.y = g2 + 0.9; p.spin = 0; sfx.jump();
        }
        continue;
      }
      const rr = o.r + V.bodyR;
      if (o !== p.ghost && ddx * ddx + ddz * ddz < rr * rr) {
        const up = p.air ? p.y - height(o.x, o.z) : 0, top = o.top ?? o.h;
        if (p.air && up > top) continue; // clean over it
        const fx = Math.sin(p.vdir), fz = -Math.cos(p.vdir);
        if (o.type === 'pole') { // a gate pole never stops anyone: it slaps down and springs back
          if (!o.sway) { knock(o, fx, fz, 1.9); noise(0.05, 0.1, 2400); }
          continue;
        }
        if (o.type === 'tree' && p.air && up > top * TREETOP) {
          // Through the thin top of a tree: it whips and sheds its snow, costs a little speed, and lets you by,
          // flip and all. Lower down it is trunk and heavy boughs, and those still stop you.
          if (!o.sway) { knock(o, fx, fz, Math.min(0.2, 0.08 + p.v * 0.005)); p.v *= 0.95; noise(0.22, 0.12, 700); emitSpray(o.x, p.y - 0.2, o.z, fx * 2, 0.4, fz * 2, 26, 3.5); }
          continue;
        }
        p.touchT = 0.3; p.touchO = o;
        // Bounce off: the travel direction reflects off the obstacle and loses speed. Whether you
        // fall is then the same rule as everywhere else: skis pointing the wrong way at speed.
        const d = Math.hypot(ddx, ddz) || 1, nx = ddx / d, nz = ddz / d;
        p.x = o.x + nx * rr; p.z = o.z + nz * rr;
        const vx = Math.sin(p.vdir) * p.v, vz = -Math.cos(p.vdir) * p.v, dot = vx * nx + vz * nz;
        if (dot < 0 && p.crashT <= 0) {
          const rx = vx - 1.6 * dot * nx, rz = vz - 1.6 * dot * nz; // partial restitution
          const speedBefore = p.v;
          p.v = Math.hypot(rx, rz) * 0.6;
          if (p.v > 0.5) {
            // A bounce can knock you sideways but never back up the hill: whatever would point uphill is lost.
            const d = Math.atan2(rx, -rz), dc = THREE.MathUtils.clamp(d, -MAX_LINE, MAX_LINE);
            p.v *= Math.max(0.15, Math.cos(d - dc)); p.vdir = dc;
          }
          emitSpray(p.x, p.y + 0.3, p.z, nx * 2, 1.5, nz * 2, 14, 2.5);
          if (o.type === 'tree' && speedBefore > 4) knock(o, -nx, -nz, Math.min(0.05, speedBefore * 0.003)); // a thump shivers the whole tree
          p.slip = slipOf(p.heading, p.vdir);
          if (speedBefore > V.fallSpeed * 0.6 && Math.abs(p.slip) > THREE.MathUtils.degToRad(V.fallSlip)) crash();
          else if (speedBefore > 3) noise(0.12, 0.15, 500);
        }
      }
    }
  }

  // Failsafe: nobody stays pinned. Pressed against something and going nowhere for most of a second
  // (a tree dead ahead with no speed to steer round it, or a wipeout that ended up against a trunk):
  // step round it, point downhill, and ignore that one obstacle until clear of it.
  p.touchT = Math.max(0, p.touchT - dt);
  if (p.ghost && (p.ghostT -= dt) <= 0) p.ghost = null;
  if (p.touchT > 0 && p.v < 2.5 && p.crashT <= 0 && !p.air) p.stuckT += dt; else p.stuckT = Math.max(0, p.stuckT - dt * 0.5);
  if (p.stuckT > 0.7 && p.touchO) { stepRound(p.touchO); p.stuckT = 0; }

  // Bear.
  const dist = Math.max(0, -p.z - 5);
  stormTarget = THREE.MathUtils.clamp((dist - STORM_AT) / 600, 0, 1);
  if (!stormOn && dist >= STORM_AT) { stormOn = true; banner('❄️ Snow<small>visibility dropping</small>', 2); }
  if (!bear.on && dist > BEAR_WAKES) {
    bear.on = true; bear.x = p.x * 0.5; bear.z = p.z + 60; bear.dir = Math.atan2(p.x - bear.x, p.z - bear.z);
    bearMesh.visible = true; $('bear').style.display = 'block';
    banner(`${P.icon} ${P.a}<small>keep moving</small>`, 2); sfx.growl();
  }
  let gap = Infinity;
  if (bear.on) {
    const bx = p.x - bear.x, bz = p.z - bear.z;
    gap = Math.hypot(bx, bz);
    // The chaser is tuned below the ride's top speed: a clean run pulls away, a crash or a stop lets it in.
    // Left far behind it closes up to about 40 m, but never faster than a little over its cap.
    const base = Math.min(V.chase.cap, V.chase.base + dist / 600);
    let spd = Math.min(V.chase.cap + 3, base + Math.max(0, gap - 40) * 0.3);
    if (bear.flinch > 0) { bear.flinch -= dt; spd = 0; } // a scream stops it in its tracks for a moment
    // It runs at you, but around the trees: anything in a cone ahead nudges its heading to the clear
    // side, and if it still touches a trunk or rock it is pushed out along it, so it slides round.
    const bR = V.pursuer === 'bear' ? 0.9 : 1.3, bci = Math.floor(-bear.z / CHUNK);
    const fx = Math.sin(bear.dir), fz = Math.cos(bear.dir), rx = fz, rz = -fx; // forward and right
    let avoid = 0;
    for (let i = bci - 1; i <= bci + 1; i++) {
      const c = chunks.get(i); if (!c) continue;
      for (const o of c.objs) {
        if (o.type === 'gate' || o.type === 'ramp') continue;
        const ox = o.x - bear.x, oz = o.z - bear.z, along = ox * fx + oz * fz, side = ox * rx + oz * rz, clear = o.r + bR + 0.8;
        if (along > -0.5 && along < 10 && Math.abs(side) < clear) avoid -= (side < 0 ? -1 : 1) * (1 - Math.max(0, along) / 10) * (clear - Math.abs(side)) / clear * 1.3;
      }
    }
    const want = Math.atan2(bx, bz) + THREE.MathUtils.clamp(avoid, -1.2, 1.2);
    bear.dir += THREE.MathUtils.clamp(wrapAngle(want - bear.dir), -5 * dt, 5 * dt);
    const mv = Math.min(gap, spd * dt);
    bear.x += Math.sin(bear.dir) * mv; bear.z += Math.cos(bear.dir) * mv;
    for (let i = bci - 1; i <= bci + 1; i++) {
      const c = chunks.get(i); if (!c) continue;
      for (const o of c.objs) {
        if (o.type === 'gate' || o.type === 'ramp') continue;
        const ox = bear.x - o.x, oz = bear.z - o.z, rr = o.r + bR, d2 = ox * ox + oz * oz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1; bear.x = o.x + ox / d * rr; bear.z = o.z + oz / d * rr; }
      }
    }
    bear.phase += spd * dt * 0.55;
    const gy = height(bear.x, bear.z);
    bearMesh.position.set(bear.x, gy, bear.z);
    bearMesh.rotation.y = bear.dir;
    const ud = bearMesh.userData;
    animateBeast(ud, bear.phase);
    if (ud.kind === 'bear') { // four legs follow the fall of the slope; the yeti stays upright
      const fx = Math.sin(bear.dir) * 1.6, fz = Math.cos(bear.dir) * 1.6;
      ud.inner.rotation.x += Math.atan2(height(bear.x - fx, bear.z - fz) - height(bear.x + fx, bear.z + fz), 3.2);
    }
    if (gap < 22) ud.mouth = Math.max(ud.mouth, 0.75); // close enough to hear: jaws open
    if (bear.flinch > 0) rearBeast(ud, Math.min(1, bear.flinch / SCREAM_FLINCH * 2.5) * Math.min(1, (SCREAM_FLINCH - bear.flinch) * 6)); // startled: rears back
    applyBeast(ud);
    bearGap = gap;
    if (gap < 22) { growlT -= dt; if (growlT <= 0) { sfx.growl(); growlT = 1.6 + Math.random(); } }
    if (gap < 1.7 && p.y - height(p.x, p.z) < 1.4) caught();
    if (Math.random() < 0.3) emitSpray(bear.x, gy + 0.2, bear.z, 0, 1.4, 0, 1, 2);
  }

  // Trails and spray.
  if (!p.air && p.crashT <= 0) {
    if (!lastStamp || Math.hypot(p.x - lastStamp.x, p.z - lastStamp.z) > 0.45) {
      stampTrail(p.x, p.z, p.heading, !!lastStamp);
      lastStamp = { x: p.x, z: p.z };
    }
    const fx = Math.sin(p.vdir), fz = -Math.cos(p.vdir); // travel direction
    if (p.v > 3 && p.plough > 0.5) {
      if (V.kind === 'skis') for (const side of [-1, 1]) emitSpray(p.x + Math.cos(p.heading) * 0.25 * side, p.y + 0.05, p.z + Math.sin(p.heading) * 0.25 * side,
        Math.cos(p.heading) * side * 2 + fx * p.v * 0.2, 1.2, Math.sin(p.heading) * side * 2 + fz * p.v * 0.2, 1, 1.2);
      else emitSpray(p.x + fx * 0.5, p.y + 0.08, p.z + fz * 0.5, fx * p.v * 0.45, 2.2, fz * p.v * 0.45, V.kind === 'board' ? 5 : 3, 2.2); // a fan off the edge, sled skis or paws
    }
    if (V.kind === 'sled' && inp.push && p.v < V.pushMax) // the track throws a rooster tail behind
      emitSpray(p.x - fx * 1.3, p.y + 0.15, p.z - fz * 1.3, -fx * 5, 2.4, -fz * 5, 3, 1.6);
    if (p.v > 5 && Math.abs(p.slip) > 0.06) {
      const side = p.slip >= 0 ? -1 : 1;
      emitSpray(p.x + Math.cos(p.heading) * 0.3 * side, p.y + 0.1, p.z + Math.sin(p.heading) * 0.3 * side,
        Math.cos(p.heading) * side * 3 + Math.sin(p.vdir) * p.v * 0.3, 1.6, Math.sin(p.heading) * side * 3 - Math.cos(p.vdir) * p.v * 0.3, Math.abs(p.slip) > 0.12 ? 4 : 2, 1.5);
    }
  }

  score = Math.round(dist) + bonus;
  noteScore(score);
  // HUD
  $('dist').textContent = `${Math.round(dist)} m`;
  $('speed').textContent = Math.round(p.v * 3.6);
  $('score').textContent = score;
  if (bear.on) {
    $('gap').textContent = `${Math.round(gap)} m behind`;
    $('gapbar').style.width = `${THREE.MathUtils.clamp(100 - gap * 1.6, 3, 100)}%`;
    $('bear').classList.toggle('close', gap < 12);
  }
  updateChunks(p.z);
}

function caught() {
  state = 'caught'; overT = 1.4;
  sfx.growl(); setTimeout(() => sfx.growl(), 300);
  player.v = 0;
  if (score > best) { best = score; localStorage.setItem('bearrun-best', String(best)); }
}

const _tip = new V3(), _tipLocal = new V3(0, -1.12, 0);
// Swing each pole toward its target angle, then lift it back (tip further behind) until the tip clears
// the snow. Poles only ever work on the behind side, so lifting is monotonic and never flips through.
function posePoles(poles, target, dt) {
  for (const pole of poles) {
    pole.rotation.x += (target - pole.rotation.x) * Math.min(1, dt * 14);
    for (let i = 0; i < 24; i++) {
      pole.updateWorldMatrix(true, false);
      pole.userData.tip.localToWorld(_tip.copy(_tipLocal));
      if (_tip.y >= height(_tip.x, _tip.z) + 0.03 || pole.rotation.x < -1.55) break;
      pole.rotation.x -= 0.05;
    }
  }
}
function ease(obj, key, target, rate, dt) { obj[key] += (target - obj[key]) * Math.min(1, dt * rate); }

const _t = new V3(), _hq = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qy = new THREE.Quaternion();
const _knee = new V3(), _elbow = new V3();
// Plant the feet: each ankle goes to its place on the ski, board, running board or bear, the knee folds
// forward (and out by `splay`), and the boot is squared to whatever it stands on. Call after the body,
// hips and skis have been posed for the frame.
function poseLegs(r, splay = 0.08) {
  skier.updateMatrixWorld(true);
  r.hips.getWorldQuaternion(_hq);
  for (let i = 0; i < 2; i++) {
    const leg = r.legs[i], f = r.feet[i];
    f.obj.localToWorld(_t.copy(f.p)); r.hips.worldToLocal(_t);
    reach(leg.thigh, leg.shin, leg.a, leg.b, _t, _knee.set((i ? 1 : -1) * splay, 0, -1));
    _qa.copy(_hq).multiply(leg.thigh.quaternion).multiply(leg.shin.quaternion).invert();
    f.obj.getWorldQuaternion(_qb); if (f.yaw) _qb.multiply(_qy.setFromAxisAngle(_up, f.yaw));
    leg.boot.quaternion.copy(_qa).multiply(_qb);
  }
}
// Where the hands should go: both mirrored in the upper body's frame, or one hand to a point on an object.
function hands(r, x, y, z) { for (const a of r.arms) (a.want ||= new V3()).set(a.sx * x, y, z); }
function handAt(r, i, obj, x, y, z) {
  const a = r.arms[i];
  obj.localToWorld((a.want ||= new V3()).set(x, y, z)); r.upper.worldToLocal(a.want);
}
// Ease each hand to its target and bend the elbow down, out and back. A pole rides in its hand.
function poseArms(r, dt, rate = 12) {
  for (let i = 0; i < 2; i++) {
    const a = r.arms[i];
    if (a.want) a.t.lerp(a.want, Math.min(1, dt * rate));
    reach(a.arm, a.fore, a.a, a.b, a.t, _elbow.set(a.sx * 0.5, -0.7, 0.6));
    if (r.poles[i]) r.poles[i].position.set(a.t.x, a.t.y - 0.07, a.t.z - 0.02);
  }
}

function poseSkier(dt) {
  const p = player, ud = skier.userData, inp = input();
  skier.position.set(p.x, p.y, p.z);
  normalAt(p.x, p.z, _n);
  // On the board, a heel-side stop swings the board across the slope (rider facing downhill, sitting
  // back on the heel edge). That turn is only for show; the physics heading stays on your line.
  _yaw.setFromAxisAngle(_up, -p.heading - (ud.kind === 'board' ? 1.45 * p.plough : 0));
  _tilt.setFromUnitVectors(_up, p.air ? _up : _n);
  skier.quaternion.copy(_tilt).multiply(_yaw);
  if (p.air && p.flip) {
    // Pitch round the middle of the ride (not the feet), so a flip turns in place.
    const mid = ud.kind === 'sled' ? 0.75 : ud.kind === 'bear' ? 1.2 : 0.9;
    _pitch.setFromAxisAngle(_xAxis, p.flip);
    _mid.set(0, mid, 0); _mid2.copy(_mid).applyQuaternion(_pitch);
    skier.quaternion.multiply(_pitch);
    _mid.sub(_mid2).applyQuaternion(_yaw).applyQuaternion(_tilt); skier.position.add(_mid);
  }
  const grabbing = p.air && p.grabbing;
  const body = ud.body, k = p.crashT > 0 ? Math.min(1, (1.3 - p.crashT) * 5) : 0;
  const live = !p.air && p.crashT <= 0;
  const pushing = inp.push && live, braking = p.plough;
  const strokeK = pushing && V.stroke ? Math.max(0, Math.sin(p.pushPhase * Math.PI * 2)) : 0;
  const lean = (-p.steer * 0.22 - p.slip * 0.8) * Math.min(1, p.v / 8);
  if (ud.kind === 'bear') {
    // Four legs, running as fast as you are. Sprint: a longer, flatter stride. Dig in: sit back with the
    // front paws braced ahead. Roar: up on the hind legs. Crash: on its side. (Bear frame: +Z forward,
    // so a positive pitch tips it forward and a negative one sits it back.)
    p.runPhase += p.v * dt * (pushing ? 0.42 : 0.55);
    animateBeast(ud, p.v > 0.5 ? p.runPhase : 0, pushing ? 1.15 : 0.85);
    ud.air = p.air;
    if (pushing) ud.inner.rotation.x += 0.04;
    if (braking > 0.05) { ud.brace = braking; ud.inner.rotation.x = -0.14 * braking; ud.inner.position.y = -0.12 * braking; } // sat back on four braced legs
    if (grabbing) { // cannonball: all four tucked
      for (let i = 0; i < 4; i++) ud.fk[i] = 1;
      ud.legs[0].rotation.x = ud.legs[1].rotation.x = 0.9; ud.shins[0].rotation.x = ud.shins[1].rotation.x = -1.5;
      ud.legs[2].rotation.x = ud.legs[3].rotation.x = -1.1; ud.shins[2].rotation.x = ud.shins[3].rotation.x = 1.4;
    }
    if (screamT > 0) rearBeast(ud, Math.min(1, screamT * 4));
    ud.inner.rotation.z += ((k ? 1.3 * k : -lean * 0.6) - ud.inner.rotation.z) * Math.min(1, dt * 8);
    if (k) { ud.inner.rotation.x = -0.2 * k; for (let i = 0; i < 4; i++) ud.fk[i] = Math.max(ud.fk[i], k); } // on its side, legs slack
    // Rolled onto its side it would sink into the snow: lift by what the roll takes.
    ud.inner.position.y = Math.max(ud.inner.position.y, 0.95 * Math.abs(Math.sin(ud.inner.rotation.z)));
    applyBeast(ud);
    // You, on its back: low over the hump on a sprint, sat up on the brakes, hanging on when it rears.
    const r = ud.rider;
    ease(r.upper.rotation, 'x', screamT > 0 ? -0.95 : grabbing ? -0.9 : pushing ? -0.75 : braking > 0.05 ? -0.2 : -0.45, 8, dt);
    poseLegs(r, 0.9);
    handAt(r, 0, ud.seat, 0.2, 0.86, 0.6); handAt(r, 1, ud.seat, -0.2, 0.86, 0.6); // fists in the fur of the hump
    poseArms(r, dt, 30);
    return;
  }
  if (ud.kind === 'sled') {
    // The hull banks into turns and rolls in a crash; gas squats the tail and lifts the nose, the brake
    // dips the nose. The hull is lifted by however far a pitch or roll would sink its rear or side.
    const h = ud.hull;
    ease(h.rotation, 'z', k ? 1.4 * k : lean * 0.45, 8, dt);
    ease(h.rotation, 'x', k ? -0.3 * k : pushing ? 0.07 : braking > 0.05 ? -0.06 * braking : 0, 6, dt);
    h.position.y = 0.03 + 1.6 * Math.abs(Math.sin(h.rotation.x)) + 0.6 * Math.abs(Math.sin(h.rotation.z));
    ud.skiL.rotation.y = ud.skiR.rotation.y = -p.steer * 0.45;
    // Rider: hunched over the bars, tucks down on the gas, braces back on the brake, counter-leans into turns.
    ease(ud.upper.rotation, 'x', grabbing ? 0.45 : screamT > 0 ? 0.2 : pushing ? -0.6 : braking > 0.05 ? -0.22 : -0.4, 8, dt); // no-hander: sits up and back, hands off the bars
    ease(body.position, 'y', ud.seatY + (grabbing ? 0.2 : 0), 10, dt);
    ease(body.rotation, 'z', -lean * 0.9, 8, dt);
    poseLegs(ud, 0.5);
    if (grabbing || screamT > 0 || k) hands(ud, 0.5, 0.78, -0.05);
    else { handAt(ud, 0, h, -0.28, 0.99, -0.2); handAt(ud, 1, h, 0.28, 0.99, -0.2); }
    poseArms(ud, dt, grabbing || screamT > 0 || k ? 12 : 30);
    return;
  }
  // Skis and board. The upper body bends at the hip (upper.rotation.x, negative is forward); crouching
  // lowers the hips, and since the feet stay where the skis are, the knees fold to take it up.
  const board = ud.kind === 'board';
  const tucking = ((inp.tuck || (pushing && V.wTuck)) && V.canTuck && !p.air) || grabbing;
  if (k) {
    body.rotation.set(-0.3 * k, 0, 1.4 * k);
    body.position.y = 0.38 * k; // lying on its side the arm is the lowest part
    ud.skis.rotation.set(0, k * 0.8, 0);
    ease(ud.upper.rotation, 'x', -0.3, 8, dt);
    ease(ud.hips.position, 'y', HIP * 0.85, 10, dt);
    hands(ud, 0.42, 0.6, -0.15);
  } else {
    // Riding switch, the rider's chest opens toward the other end of the board (the one now leading).
    if (board) ease(ud.stance.rotation, 'y', switched(p.heading, p.vdir) ? Math.PI - 1.05 : 1.05, 6, dt);
    // Hip bend: rest, tuck/crouch, snowplough, heel-side stop (sit back), pole push (drive down over the poles), scream (lean back).
    const bend = screamT > 0 ? 0.3
      : tucking ? (board ? -0.6 : -0.95)
      : braking > 0.05 ? (board ? -0.3 : -0.35)
      : p.air ? -0.3 : -0.22;
    ease(ud.upper.rotation, 'x', bend - 0.55 * strokeK, 10, dt);
    // Ankle lean: a touch forward normally, back onto the heels in a board stop.
    ease(body.rotation, 'x', board ? 0.3 * braking : tucking ? -0.1 : -0.04, 8, dt);
    ease(body.rotation, 'z', lean, 8, dt);
    body.rotation.y = 0; body.position.y = 0;
    const crouch = grabbing ? 0.42 : tucking ? (board ? 0.3 : 0.36) : braking > 0.05 ? (board ? 0.24 : 0.16) : p.air ? 0.14 : 0.05 + 0.1 * strokeK;
    ease(ud.hips.position, 'y', HIP * (1 - crouch), 10, dt);
    ease(ud.hips.position, 'z', 0.03 + crouch * 0.42, 10, dt); // the seat goes back as the knees come forward
    ud.skis.rotation.set(p.air ? (grabbing ? -0.45 : -0.15) : 0, 0, 0);
  }
  if (ud.skiL) { // snowplough: tips together, tails apart
    ud.skiL.rotation.y = -0.3 * p.plough; ud.skiR.rotation.y = 0.3 * p.plough;
    ud.skiL.position.x = -0.13 - 0.2 * p.plough; ud.skiR.position.x = 0.13 + 0.2 * p.plough;
  } else if (!k) { ud.skis.rotation.z = -0.35 * p.plough; ud.skis.position.y = 0.06 * p.plough; } // the board digs its heel edge in
  poseLegs(ud, board ? 0.3 : 0.08);
  if (!k) {
    const ph = p.pushPhase, back = ph < 0.5 ? ph * 2 : 2 - ph * 2;
    if (screamT > 0) hands(ud, 0.36, 0.95, -0.05);                                      // arms flung up
    else if (board) {
      if (grabbing) { handAt(ud, 1, ud.board, -0.2, 0.08, -0.06); (ud.arms[0].want ||= new V3()).set(-0.5, 0.55, 0.05); } // one hand on the toe edge
      else if (braking > 0.05) hands(ud, 0.42, 0.4, -0.28);                              // out in front, for balance
      else if (tucking) hands(ud, 0.4, 0.14, -0.2);
      else if (p.air) hands(ud, 0.5, 0.5, -0.05);
      else hands(ud, 0.46, 0.2, -0.08);                                                 // low and wide
    } else if (grabbing) { handAt(ud, 1, ud.skiR, 0.1, 0.1, -0.3); (ud.arms[0].want ||= new V3()).set(-0.5, 0.5, -0.1); }
    else if (pushing && V.stroke) hands(ud, 0.3, 0.44 - 0.42 * back, -0.44 + 0.32 * back);  // reach, plant, drive the hands down past the hips
    else if (tucking) hands(ud, 0.13, 0.3, -0.34);                                      // fists together under the chin
    else if (braking > 0.05) hands(ud, 0.38, 0.2, -0.36);
    else if (p.air) hands(ud, 0.44, 0.34, -0.16);
    else hands(ud, POLE_REST[0], POLE_REST[1], POLE_REST[2]);
  }
  poseArms(ud, dt);
  if (ud.poles.length) {
    // Double-pole: plant just behind the hands, drive the tips back as the hips fold, swing forward again
    // through the air. Idle, carried angled back. Scream: thrown overhead.
    const ph = p.pushPhase, back = ph < 0.5 ? ph * 2 : 2 - ph * 2;
    posePoles(ud.poles, screamT > 0 ? -2.6 : pushing ? -0.25 - 1.15 * back : tucking ? -0.7 : -1.0, dt); // angles are in the upper body's frame: in a tuck it is already folded forward
  }
}

const camLook = new V3(), _look = new V3(), _top = new V3(), _f = new V3();
// Top-down, what matters is the run ahead, so the player sits low on the screen: near the bottom edge on a
// desktop, just above the touch controls on a phone. The camera looks down and a little forward; topBack is
// how far up-slope of the player it has to stand to put them there (set in resize).
const TOP_H = 30, TOP_REACH = 15, PADS = 165; // camera height, how far ahead of itself it looks, height of the touch controls
let topBack = 9;
function aimTopDown(viewH) {
  const pads = matchMedia('(pointer: coarse)').matches ? PADS : 0, f = THREE.MathUtils.clamp(pads / Math.max(1, viewH) + (pads ? 0.05 : 0.1), 0.08, 0.7);
  const below = Math.atan((1 - 2 * f) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)); // angle under the centre of the view
  topBack = TOP_H * Math.tan(Math.atan2(TOP_REACH, TOP_H) - below);
}
function placeCamera(dt, snap = 0) {
  const p = player;
  camBlend += (camMode - camBlend) * Math.min(1, dt * 3);
  camYaw += (THREE.MathUtils.clamp(wrapAngle(p.vdir), -0.6, 0.6) - camYaw) * Math.min(1, dt * 1.8);
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  // Normal views: chase (behind and above) or top-down (high, a little upslope).
  const chase = _p.set(p.x - s * 8.5, 0, p.z + c * 8.5);
  chase.y = Math.max(p.y, height(chase.x, chase.z)) + 4.2;
  const top = _top.set(p.x, p.y + TOP_H, p.z + topBack);
  const want = chase.lerp(top, camBlend);
  _look.set(p.x + s * 7, 0, p.z - c * 7);
  _look.y = height(_look.x, _look.z) + 1.2;
  _look.lerp(_f.set(p.x, p.y, p.z + topBack - TOP_REACH), camBlend);
  // The bear comes from uphill, behind a chase camera. While it closes in, frame both:
  // stand just behind the bear and look at the midpoint, higher the further apart they are.
  const pullTo = bear.on ? THREE.MathUtils.clamp((52 - bearGap) / 16, 0, 1) : 0;
  bearPull += (pullTo - bearPull) * Math.min(1, dt * 2);
  // Only the chase view reframes for the bear. Top-down keeps the player at the foot of the screen and the
  // run ahead in view; the chaser shows up in the strip below them when it is close, and the meter says how close.
  const pull = bearPull * (1 - camBlend);
  if (pull > 0.001) {
    const g = Math.min(bearGap, 52), by = height(bear.x, bear.z);
    const frameChase = _f.set(bear.x - s * 5, 0, bear.z + c * 5);
    frameChase.y = Math.max(by, height(frameChase.x, frameChase.z)) + 5 + g * 0.3;
    want.lerp(frameChase, pull);
    _look.lerp(_b0.set((bear.x + p.x) / 2, (by + p.y) / 2 + 1, (bear.z + p.z) / 2 - 2), pull);
  }
  if (snap) { camera.position.copy(want); camLook.copy(_look); }
  else { camera.position.lerp(want, 1 - Math.exp(-dt * 6)); camLook.lerp(_look, 1 - Math.exp(-dt * 8)); }
  camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z) + 1.5);
  camera.lookAt(camLook);
  sky.position.copy(camera.position);
  sun.position.copy(skier.position).add(SUN_OFFSET);
  sun.target.position.copy(skier.position);
}

// ---------- loop ----------
// Resolution follows the frame rate. Slow for over a second: render fewer pixels. If that did not help
// (the display is capped, or something else is the bottleneck) put them back and stop trying. Smooth for
// a good while: try a step sharper, unless that same step has just been found too much.
const FIXED_RES = new URLSearchParams(location.search).has('fixres');
let dpr = Q.dpr, dprCeil = Q.dpr, dprFloor = Q.dprMin, frameMs = 16, slowT = 0, fastT = 0, lastRaise = -99, probe = null;
function setDpr(v) { dpr = v; renderer.setPixelRatio(dpr); resize(); }
function tuneResolution(raw, t) {
  if (FIXED_RES || raw > 0.25 || raw <= 0) return; // a pause or a tab switch is not a slow frame
  frameMs += (raw * 1000 - frameMs) * 0.06;
  if (probe && t - probe.t > 2.5) {
    if (frameMs > probe.ms * 0.93) { dprFloor = probe.dpr; setDpr(probe.dpr); }
    probe = null; slowT = fastT = 0;
    return;
  }
  if (frameMs > 23) { slowT += raw; fastT = 0; } else if (frameMs < 17.4) { fastT += raw; slowT = 0; } else slowT = fastT = 0;
  if (slowT > 1.2 && dpr > dprFloor + 0.01 && !probe) {
    if (t - lastRaise < 12) dprCeil = Math.max(dprFloor, dpr * 0.87);
    probe = { ms: frameMs, dpr, t }; slowT = 0;
    setDpr(Math.max(dprFloor, dpr * 0.87));
  } else if (fastT > 8 && dpr < dprCeil - 0.01) { fastT = 0; lastRaise = t; setDpr(Math.min(dprCeil, dpr * 1.12)); }
}
const timer = new THREE.Timer();
timer.connect(document);
function frame(ts) {
  try {
    timer.update(ts);
    const raw = timer.getDelta(), dt = Math.min(raw, 1 / 20), t = timer.getElapsed();
    tuneResolution(raw, t);
    if (state === 'play') step(dt, t);
    else if (state === 'caught') {
      overT -= dt;
      bear.rear = Math.min(1, bear.rear + dt * 3);
      const cu = bearMesh.userData;
      animateBeast(cu, 0); rearBeast(cu, bear.rear);
      if (cu.kind === 'bear') cu.legs[0].rotation.x += Math.sin(t * 14) * 0.25; else cu.B.armL.e.x += Math.sin(t * 14) * 0.2; // a swipe
      applyBeast(cu);
      if (overT < 1.1) skier.visible = false;
      if (overT <= 0 && $('over').hidden) {
        $('final').textContent = score;
        $('overTitle').textContent = `The ${P.name.toLowerCase()} got you`;
        const next = Object.values(RIDES).find(r => r.unlock > far);
        $('overSub').textContent = (score >= best ? 'New best run! ' : `Best: ${best}. `) + (next ? `Score ${next.unlock.toLocaleString()} in one run to unlock the ${next.name.toLowerCase()} (your best: ${Math.round(far).toLocaleString()}).` : 'Everything is unlocked.');
        $('bestv').textContent = best;
        $('over').hidden = false;
        $('againBtn').focus();
      }
    } else if (state === 'title') {
      // Gentle idle cruise behind the title card.
      player.heading = player.vdir = Math.sin(t * 0.4) * 0.5; player.v = 9; player.runPhase += 9 * dt * 0.55;
      player.x += Math.sin(player.heading) * player.v * dt; player.z -= Math.cos(player.heading) * player.v * dt;
      player.y = height(player.x, player.z);
      updateChunks(player.z);
    }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) bannerEl.classList.remove('on'); }
    poseSkier(dt);
    placeCamera(dt);
    updateSways(dt);
    updateParticles(dt, t);
    renderer.render(scene, camera);
  } catch (err) {
    console.error(err);
  }
}

function resize() {
  const top = NATIVE ? 0 : document.querySelector('.site-topbar')?.offsetHeight || 52; // the app has no nav bar: the game is the whole screen
  const w = innerWidth, h = Math.max(1, innerHeight - top);
  canvas.style.top = `${top}px`; canvas.style.height = `${h}px`;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  aimTopDown(h);
}
addEventListener('resize', resize);
resize();

// A hidden page (the app switcher, a call, another tab) must not keep playing.
document.addEventListener('visibilitychange', () => { if (actx) { if (document.hidden) actx.suspend(); else actx.resume(); } });

// ---------- input ----------
const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'KeyQ']);
addEventListener('keydown', e => {
  if (e.target.closest?.('.site-topbar, a')) return; // a link keeps its own Enter
  if (e.code === 'KeyC') { toggleCam(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Tab') { e.preventDefault(); nextMusic(true); return; }
  if (e.code === 'KeyE' && !e.repeat) { scream(); return; }
  if ((e.code === 'Enter' || e.code === 'Space') && state !== 'play') {
    if (state === 'title' || !$('over').hidden) { e.preventDefault(); start(); }
    return;
  }
  if (GAME_KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) keys.add(e.code); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); touch.L = touch.R = touch.U = touch.D = touch.Q = false; });

function hold(id, k) {
  const el = $(id);
  const on = e => { e.preventDefault(); touch[k] = true; audio(); };
  const off = () => { if (k !== 'J') touch[k] = false; };
  el.addEventListener('pointerdown', on);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, off);
}
hold('tL', 'L'); hold('tR', 'R'); hold('tU', 'U'); hold('tD', 'D'); hold('tJ', 'J'); hold('tQ', 'Q');
$('tE').addEventListener('pointerdown', e => { e.preventDefault(); audio(); scream(); });

function toggleCam() {
  camMode = camMode ? 0 : 1;
  $('camBtn').textContent = label('🎥', camMode ? 'Top-down view' : 'Chase view');
  document.body.classList.toggle('topcam', !!camMode); // the chaser's meter moves off the foot of the screen, where the player now is
}
function toggleMute() {
  muted = !muted; localStorage.setItem('bearrun-muted', muted ? '1' : '0');
  $('muteBtn').textContent = muted ? '🔇' : '🔊';
  if (musicGain) musicGain.gain.setTargetAtTime(muted ? 0 : 0.6, actx.currentTime, 0.05);
}
$('musicBtn').addEventListener('click', e => { nextMusic(false); e.currentTarget.blur(); });
$('musicBtn').textContent = label('🎵', TRACK_NAMES[musicId]);
$('camBtn').textContent = label('🎥', 'Chase view');
$('camBtn').addEventListener('click', e => { toggleCam(); e.currentTarget.blur(); });
$('muteBtn').addEventListener('click', e => { toggleMute(); e.currentTarget.blur(); });
$('muteBtn').textContent = muted ? '🔇' : '🔊';
$('startBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('ridesBtn').addEventListener('click', () => { state = 'title'; $('over').hidden = true; reset(); renderRides(); $('start').hidden = false; });
$('bestv').textContent = best;

buildRide(); renderRides();
reset();
renderer.compile(scene, camera); // build the shaders now, behind the title card, not on the first frame of a run
if (loadEl) loadEl.hidden = true;
$('startBtn').disabled = false;
renderer.setAnimationLoop(frame);
if (import.meta.url.includes('localhost')) window.__bear = { height, renderer, get skierObj() { return skier; }, player, bear, keys, chunks, start, step, frame, scream, selectRide, RIDES, setMusic, nextMusic, get music() { return music; }, get musicId() { return musicId; }, get storm() { return storm; }, set storm(v) { storm = v; }, get actx() { return actx; }, get musicGain() { return musicGain; }, scene, camera, flakes, sky, Q, tuneResolution, sways, get dpr() { return dpr; }, get far() { return far; }, set far(v) { far = v; }, get skier() { return skier; }, get V() { return V; }, get state() { return state; }, toggleCam };
