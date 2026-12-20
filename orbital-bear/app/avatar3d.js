// Orbital Bear, full body. A rigged 3D bear (model/bear-rigged.glb) posed every frame from
// tracking: limb directions from the webcam pose, torso from the shoulder line, head from the
// face. The painted face from the 2D art (art/base|blink|talk.png) is projected onto the head
// so blinks and talking use the good artwork.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Where the 2D face art lands on the 3D head. Model space is metres, Y up, facing +Z.
const FACE = {
  pxPerM: 1387, eyeY: 1.58, eyePx: [640, 182.5], art: [1280, 720],
  centre: [0, 1.535], rad: [0.13, 0.12], front: [0.05, 0.11],
  // same spots as the 2D rig, in art UV / art heights
  eyeL: [0.4345, 0.2535], eyeR: [0.5635, 0.2535], eyeRad: [0.05, 0.04], mouth: [0.5, 0.475], mouthRad: [0.17, 0.105],
};
const DOME = { up: 0.235, fwd: 0.02, r: 0.29, cut: -0.15 };
// camera framings: [look-at height, visible height in metres]
const FRAMES = [[0.88, 2.15], [1.33, 1.15], [1.56, 0.62]];

export const NEUTRAL = { live: 0, helmet: 0, frame: 1, mouth: 0, blinkL: 0, blinkR: 0, yaw: 0, pitch: 0, roll: 0, x: 0, tRoll: 0, tYaw: 0 };
const LIMBS = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
const CHILD = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
const ORDER = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];

const loadTex = (url) => new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => rej(new Error('missing art: ' + url))));

export async function createAvatar(canvas, { base = './' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 2.1));
  const sun = new THREE.DirectionalLight(0xfff4e6, 1.6); sun.position.set(1.5, 3, 4); scene.add(sun);

  const [gltf, tBase, tBlink, tTalk] = await Promise.all([
    new GLTFLoader().loadAsync(base + 'model/bear-rigged.glb'),
    loadTex(base + 'art/base.png'), loadTex(base + 'art/blink.png'), loadTex(base + 'art/talk.png'),
  ]);
  const root = gltf.scene; scene.add(root);
  root.getObjectByName('Icosphere')?.removeFromParent();
  root.updateMatrixWorld(true);
  let mesh = null; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  mesh.frustumCulled = false;

  // face projection: per-vertex art UV + blend weight, from the rest pose
  const pos = mesh.geometry.attributes.position, face = new Float32Array(pos.count * 3), v = new THREE.Vector3();
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); // skinned geometry is already in model space (metres)
    face[i * 3] = (FACE.eyePx[0] + v.x * FACE.pxPerM) / FACE.art[0];
    face[i * 3 + 1] = (FACE.eyePx[1] + (FACE.eyeY - v.y) * FACE.pxPerM) / FACE.art[1];
    const d = Math.hypot((v.x - FACE.centre[0]) / FACE.rad[0], (v.y - FACE.centre[1]) / FACE.rad[1]);
    face[i * 3 + 2] = (1 - sm(0.7, 1.0, d)) * sm(FACE.front[0], FACE.front[1], v.z);
  }
  mesh.geometry.setAttribute('aFace', new THREE.BufferAttribute(face, 3));
  const A = FACE.art[0] / FACE.art[1];
  const fu = {
    uFBase: { value: tBase }, uFBlink: { value: tBlink }, uFTalk: { value: tTalk },
    uMouth: { value: 0 }, uBlinkL: { value: 0 }, uBlinkR: { value: 0 }, uFaceOn: { value: 1 },
    uEyeL: { value: new THREE.Vector2(FACE.eyeL[0] * A, FACE.eyeL[1]) }, uEyeR: { value: new THREE.Vector2(FACE.eyeR[0] * A, FACE.eyeR[1]) },
    uEyeRad: { value: new THREE.Vector2(...FACE.eyeRad) }, uMouthC: { value: new THREE.Vector2(FACE.mouth[0] * A, FACE.mouth[1]) },
    uMouthRad: { value: new THREE.Vector2(...FACE.mouthRad) }, uArtA: { value: A },
  };
  const mat = mesh.material;
  mat.metalness = 0; mat.roughness = 0.92;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fu);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', 'attribute vec3 aFace;\nvarying vec3 vFace;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = aFace;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `varying vec3 vFace;
uniform sampler2D uFBase, uFBlink, uFTalk;
uniform float uMouth, uBlinkL, uBlinkR, uFaceOn, uArtA;
uniform vec2 uEyeL, uEyeR, uEyeRad, uMouthC, uMouthRad;
float ell(vec2 s, vec2 c, vec2 rad){ return 1.0 - smoothstep(0.55, 1.0, length((s-c)/rad)); }
#include <common>`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 s = vec2(vFace.x*uArtA, vFace.y);
  vec2 tuv = vec2(vFace.x, 1.0 - vFace.y);
  vec3 fc = texture2D(uFBase, tuv).rgb;
  fc = mix(fc, texture2D(uFBlink, tuv).rgb, clamp(ell(s,uEyeL,uEyeRad)*uBlinkL + ell(s,uEyeR,uEyeRad)*uBlinkR, 0.0, 1.0));
  fc = mix(fc, texture2D(uFTalk, tuv).rgb, ell(s,uMouthC,uMouthRad)*uMouth);
  diffuseColor.rgb = mix(diffuseColor.rgb, fc, vFace.z*uFaceOn);
}`);
  };
  mat.needsUpdate = true;

  // skeleton rest pose
  const bones = {}, restW = {}, restL = {}, restDir = {}, wpos = {};
  for (const n of ORDER) {
    const b = root.getObjectByName(n); if (!b) throw new Error('rig is missing bone ' + n);
    bones[n] = b; restL[n] = b.quaternion.clone(); restW[n] = b.getWorldQuaternion(new THREE.Quaternion()); wpos[n] = b.getWorldPosition(new THREE.Vector3());
  }
  for (const n of LIMBS) restDir[n] = wpos[CHILD[n]].clone().sub(wpos[n]).normalize();
  const armW = bones.Hips.parent.getWorldQuaternion(new THREE.Quaternion());
  const hipsRest = bones.Hips.position.clone();
  const armScale = bones.Hips.parent.getWorldScale(new THREE.Vector3()).x || 1;

  // helmet: a glass bowl that rides on the shoulders
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DOME.r, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uOp: { value: 0 }, uCut: { value: DOME.cut } },
    vertexShader: `varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uOp, uCut;
      void main(){ if(vP.y < uCut) discard;
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float glint = pow(max(dot(normalize(vN), normalize(vec3(-0.45,0.55,0.7))), 0.0), 60.0) + 0.5*pow(max(dot(normalize(vN), normalize(vec3(0.5,0.2,0.85))), 0.0), 200.0);
        float a = clamp(0.05 + 0.8*f + 0.7*glint, 0.0, 1.0)*uOp;
        gl_FragColor = vec4(vec3(0.86,0.93,1.0), a); }`,
  }));
  dome.renderOrder = 10; scene.add(dome);

  const target = { ...NEUTRAL, limbs: null };
  const cur = { ...NEUTRAL };
  const D = {}; for (const n of ORDER) D[n] = new THREE.Quaternion();
  const W = {}; for (const n of ORDER) W[n] = new THREE.Quaternion();
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), d3 = new THREE.Vector3();
  const camNow = { y: FRAMES[1][0], h: FRAMES[1][1] };
  let last = performance.now(), t = 0, nextBlink = 2, blinkT = -1, debugFace = 1;

  function frame(now) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; t += dt;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    const idle = 1 - target.live;
    const want = { ...target };
    want.roll += idle * 0.04 * Math.sin(t * 0.7); want.yaw += idle * 0.16 * Math.sin(t * 0.43); want.pitch += idle * 0.06 * Math.sin(t * 0.61 + 1);
    want.tRoll += 0.012 * Math.sin(t * 0.5) * (0.4 + idle);
    if (idle > 0.5) {
      if (t > nextBlink) { blinkT = t; nextBlink = t + 2 + Math.random() * 4; }
      const b = blinkT < 0 ? 0 : Math.max(0, 1 - Math.abs((t - blinkT) / 0.09 - 1));
      want.blinkL = Math.max(want.blinkL, b); want.blinkR = Math.max(want.blinkR, b);
    }
    for (const key of ['yaw', 'pitch', 'roll', 'x', 'tRoll', 'tYaw']) cur[key] += (want[key] - cur[key]) * k(12);
    cur.mouth += (want.mouth - cur.mouth) * k(28); cur.blinkL += (want.blinkL - cur.blinkL) * k(40); cur.blinkR += (want.blinkR - cur.blinkR) * k(40);
    cur.helmet += (want.helmet - cur.helmet) * k(9); cur.frame = target.frame;

    // target world-space turn for each driven bone, relative to its rest pose
    const T = {};
    const qHips = new THREE.Quaternion().setFromEuler(e.set(0, 0, -cur.x * 1.2));
    const torso = (f) => new THREE.Quaternion().setFromEuler(e.set(0, cur.tYaw * f, cur.tRoll * f, 'YZX')).multiply(qHips);
    T.Hips = qHips; T.Spine02 = torso(0.33); T.Spine01 = torso(0.66); T.Spine = torso(1);
    T.Head = new THREE.Quaternion().setFromEuler(e.set(cur.pitch, cur.yaw, -cur.roll, 'YXZ'));
    T.neck = T.Spine.clone().slerp(T.Head, 0.4);
    const L = target.limbs || {};
    const breathe = 0.02 * Math.sin(t * 1.6);
    for (const side of ['Left', 'Right']) {
      const sx = side === 'Left' ? 1 : -1;
      const arm = L[side + 'Arm'], fore = L[side + 'ForeArm'];
      const aDir = arm ? d3.set(arm[0], arm[1], arm[2]).normalize().clone() : new THREE.Vector3(sx * (0.3 + breathe), -1, 0.06).normalize().applyQuaternion(T.Spine);
      T[side + 'Arm'] = new THREE.Quaternion().setFromUnitVectors(restDir[side + 'Arm'], aDir);
      const fDir = fore ? new THREE.Vector3(fore[0], fore[1], fore[2]).normalize() : arm ? aDir : new THREE.Vector3(sx * 0.16, -1, 0.3).normalize().applyQuaternion(T.Spine);
      T[side + 'ForeArm'] = new THREE.Quaternion().setFromUnitVectors(restDir[side + 'ForeArm'], fDir);
      for (const part of ['UpLeg', 'Leg']) {
        const l = L[side + part];
        if (l) T[side + part] = new THREE.Quaternion().setFromUnitVectors(restDir[side + part], d3.set(l[0], l[1], l[2]).normalize());
        else if (part === 'Leg' && L[side + 'UpLeg']) T[side + part] = T[side + 'UpLeg'];
      }
    }
    // ease toward the targets, then turn world rotations into each bone's local one
    for (const n of ORDER) {
      const b = bones[n], pW = b.parent.isBone ? W[b.parent.name] : armW;
      if (T[n]) { D[n].slerp(T[n], k(n === 'Head' || n === 'neck' ? 14 : 11)); W[n].copy(D[n]).multiply(restW[n]); }
      else { W[n].copy(pW).multiply(restL[n]); D[n].copy(W[n]).multiply(q.copy(restW[n]).invert()); }
      b.quaternion.copy(q2.copy(pW).invert().multiply(W[n]));
    }
    bones.Hips.position.copy(hipsRest); bones.Hips.position.x += cur.x * 0.25 / armScale;

    fu.uMouth.value = cur.mouth; fu.uBlinkL.value = cur.blinkL; fu.uBlinkR.value = cur.blinkR; fu.uFaceOn.value = debugFace;
    root.updateMatrixWorld(true);
    dome.visible = cur.helmet > 0.01; dome.material.uniforms.uOp.value = cur.helmet;
    bones.neck.getWorldPosition(dome.position).add(d3.set(0, DOME.up, DOME.fwd).applyQuaternion(D.Spine));
    dome.quaternion.copy(D.Spine);

    const w = canvas.clientWidth || 1280, h = canvas.clientHeight || 720;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    const F = FRAMES[Math.max(0, Math.min(2, Math.round(target.frame)))];
    camNow.y += (F[0] - camNow.y) * k(5); camNow.h += (F[1] - camNow.h) * k(5);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const dist = camNow.h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, camNow.y, dist); camera.lookAt(0, camNow.y, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    set(state) {
      for (const key in NEUTRAL) if (typeof state[key] === 'number' && isFinite(state[key])) target[key] = state[key];
      if ('limbs' in state) target.limbs = state.limbs;
    },
    get current() { return cur; },
    setFace(on) { debugFace = on ? 1 : 0; },
    three: { scene, camera, mesh, bones },
  };
}
