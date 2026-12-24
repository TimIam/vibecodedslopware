// The full 3D bear. bear.glb is posed every frame from the tracked limbs, shoulders and head.
// What makes him look like a bear and not a toy is done in the shaders below: the painted art is
// projected onto the front of his head, shells of fur grow out of it, and the suit gets cloth and metal.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { studioLight } from '../../core/light.js';
import { FACE, FACE_GLSL, faceConstants, createFrames, url } from '../../core/faces.js';
import { clamp } from '../../core/state.js';

const HERE = new URL('./', import.meta.url).href, SHELLS = 22;
// Rest space is metres: x to his left (screen right), y up, z toward the viewer.
const ART = { perM: 1387, eyeY: 1.58, px: [640, 182.5] };          // where the painted art lands on the head
const PATCHES = [ // centre, out of the cloth, up the arm, half width and height
  { c: [-0.315, 1.330, 0.055], n: [-0.12, 0.42, 0.90], up: [1, 0.02, 0.1], half: [0.058, 0.058] },
  { c: [0.310, 1.330, 0.055], n: [0.12, 0.42, 0.90], up: [-1, 0.02, 0.1], half: [0.068, 0.047] },
];
const GLASS = { ring: [0, 1.402, 0.018], tilt: 0.28, seat: 0.236, r: 0.322 };
const VIEWS = [{ y: 0.86, h: 1.92, w: 1.1 }, { y: 1.3, h: 1.14, w: 0.98 }, { y: 1.545, h: 0.6, w: 0.56 }]; // full, waist up, close
const CHILD = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
const ORDER = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];

const VERT_HEAD = `attribute float _fur; varying vec3 vRest, vRestN; varying float vFurry; uniform float uOpen, uSmile;
#include <common>`;
// a small real drop of the jaw under the painted mouth, so the chin moves in profile too
const VERT_BODY = `#include <begin_vertex>
vRest = position; vRestN = normal; vFurry = _fur;
float chin = smoothstep(1.515, 1.47, position.y)*smoothstep(1.40, 1.45, position.y)*smoothstep(0.08, 0.17, position.z)*smoothstep(0.12, 0.05, abs(position.x));
transformed.y -= 0.016*uOpen*chin; transformed.z -= 0.006*uOpen*chin;
// a smile lifts and widens the corners of his mouth, a frown drops them
float corner = exp(-pow((abs(position.x)-0.058)/0.022, 2.0) - pow((position.y-1.492)/0.020, 2.0))*smoothstep(0.10, 0.17, position.z);
transformed.y += 0.017*uSmile*corner; transformed.x += sign(position.x)*0.006*uSmile*corner;`;
const COLOUR = `varying vec3 vRest, vRestN; varying float vFurry; uniform sampler2D uBust, uPatches;
${FACE_GLSL}
float h31(vec3 p){ p = fract(p*vec3(443.897,441.423,437.195)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+0.055)/1.055, vec3(2.4)), step(0.04045, c)); }
vec3 bearColour(vec3 baked, vec3 rest, vec3 n){
  vec2 px = vec2(${ART.px[0].toFixed(1)} + rest.x*${ART.perM.toFixed(1)}, ${ART.px[1].toFixed(1)} + (${ART.eyeY} - rest.y)*${ART.perM.toFixed(1)}), s = px/720.0;
  vec4 art = texture2D(uBust, vec2(px.x/1280.0, 1.0 - px.y/720.0));
  float w = smoothstep(0.10, 0.42, n.z)*smoothstep(0.98, 1.0, art.a)*smoothstep(-0.02, 0.05, rest.z)*smoothstep(1.375, 1.43, rest.y);
  // the scan left a hard black crease under the jaw: turn it back into shaded fur
  baked = mix(baked, vec3(0.17, 0.075, 0.028), (1.0 - smoothstep(0.02, 0.075, dot(baked, vec3(0.3333))))*smoothstep(1.40, 1.43, rest.y)*(1.0 - smoothstep(1.49, 1.51, rest.y))*smoothstep(0.0, 0.05, rest.z));
  // the drawn features must stay solid even where the snout curves away
  w = max(w, smoothstep(0.02, 0.2, n.z)*(1.0 - smoothstep(0.6, 1.0, length((rest.xy - vec2(0.0, 1.535))/vec2(0.085, 0.06))))*smoothstep(0.1, 0.15, rest.z));
  w *= 1.0 - (1.0 - smoothstep(0.25, 0.55, n.z))*max(smoothstep(1.495, 1.475, rest.y), smoothstep(1.512, 1.495, rest.y)*smoothstep(0.050, 0.066, abs(rest.x))); // never smear the mouth down the underside of the jaw
  return mix(baked, lin(paintFace(art.rgb/max(art.a, 0.001), s)), w);
}`;
const PATCH_GLSL = `uniform vec3 uPc[2], uPn[2], uPu[2], uPv[2]; uniform vec2 uPh[2];
vec4 patchAt(int i, vec3 r, vec3 n){
  vec3 c = i==0?uPc[0]:uPc[1], m = i==0?uPn[0]:uPn[1], U = i==0?uPu[0]:uPu[1], V = i==0?uPv[0]:uPv[1]; vec2 h = i==0?uPh[0]:uPh[1];
  vec3 d = r - c; vec2 q = vec2(dot(d,U), dot(d,V))/h; float on = step(abs(dot(d,m)), 0.09)*smoothstep(0.05, 0.25, dot(n,m));
  vec2 uv = i==0 ? vec2(0.25 + q.x*0.244, 0.5 + q.y*0.488) : vec2(0.75 + q.x*0.234, 0.5 + q.y*0.324);
  float in_ = i==0 ? 1.0 - smoothstep(0.96, 1.0, length(q)) : (1.0 - smoothstep(0.97, 1.0, abs(q.x)))*(1.0 - smoothstep(0.96, 1.0, abs(q.y)));
  return vec4(texture2D(uPatches, uv).rgb, in_*on);
}`;

const tex = async (u, colour = true) => { const t = await new THREE.TextureLoader().loadAsync(u); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; void colour; return t; };

export async function create(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 0.1, 30), lights = studioLight(renderer, scene, { reach: 1.15, target: [0, 1.15, 0] });
  const [gltf, bust, eyes, mouths, moods, patches] = await Promise.all([new GLTFLoader().loadAsync(HERE + 'bear.glb'), ...['bust', 'eyes', 'mouths', 'moods'].map((f) => tex(url(f + '.webp'))), tex(HERE + 'patches.webp')]);
  const root = gltf.scene; scene.add(root); root.updateMatrixWorld(true);
  let mesh = null; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;

  // sheets are read top-down in the shared shader, so they must not be flipped on upload
  for (const t of [eyes, mouths, moods]) { t.flipY = false; t.needsUpdate = true; }
  const V3 = (a) => new THREE.Vector3(...a), uni = { uBust: { value: bust }, uEyes: { value: eyes }, uMouths: { value: mouths }, uMoods: { value: moods }, uPatches: { value: patches }, uOpen: { value: 0 }, uSmile: { value: 0 }, uTime: { value: 0 }, uMouthF: { value: new THREE.Vector3() }, uEyeFL: { value: new THREE.Vector3() }, uEyeFR: { value: new THREE.Vector3() }, uMood: { value: new THREE.Vector2() }, uBrow: { value: 0 } };
  for (const [k, v] of Object.entries(faceConstants)) uni[k] = { value: v.length === 2 ? new THREE.Vector2(...v) : new THREE.Vector4(...v) };
  const axes = PATCHES.map((p) => { const n = V3(p.n).normalize(), v = V3(p.up).addScaledVector(n, -V3(p.up).dot(n)).normalize(); return { n, v, u: v.clone().cross(n) }; });
  Object.assign(uni, { uPc: { value: PATCHES.map((p) => V3(p.c)) }, uPn: { value: axes.map((a) => a.n) }, uPu: { value: axes.map((a) => a.u) }, uPv: { value: axes.map((a) => a.v) }, uPh: { value: PATCHES.map((p) => new THREE.Vector2(...p.half)) } });

  const skin = mesh.material; skin.map.anisotropy = 8; skin.metalness = 0; skin.roughness = 0.9;
  skin.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COLOUR}\n${PATCH_GLSL}\nfloat gMetal, gRough;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 rn = normalize(vRestN), c = diffuseColor.rgb; float isFur = step(0.0005, vFurry);
          float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), grey = 1.0 - smoothstep(0.10, 0.24, (hi-lo)/max(hi, 0.02));
          gMetal = (1.0-isFur)*grey*(1.0 - smoothstep(0.22, 0.42, hi))*smoothstep(0.03, 0.08, hi); gRough = mix(0.86, 0.34, gMetal);
          if(isFur > 0.5){ c = bearColour(c, vRest, rn); float nose = (1.0 - smoothstep(0.7, 1.0, length((vRest.xy - vec2(0.0,1.545))/vec2(0.042,0.036))))*smoothstep(0.17,0.2,vRest.z); gRough = mix(0.95, 0.32, nose); }
          else {
            float white = grey*smoothstep(0.35, 0.6, hi);
            c = mix(c, vec3(dot(c, vec3(0.3333)))*vec3(1.0, 0.985, 0.955)*1.06, white*0.85);            // take the muddy tint out of the suit
            c *= mix(1.0, 0.90 + 0.13*n3(vRest*38.0) , white);
            // the scanned patches are smears: bleach them, then lay sharp ones on top
            float old = step(abs(abs(vRest.x) - 0.356), 0.094)*step(1.24, vRest.y)*max(smoothstep(0.03, 0.09, hi - lo), 1.0 - smoothstep(0.45, 0.62, hi));
            c = mix(c, vec3(0.80, 0.785, 0.76), old); gMetal *= 1.0 - old; gRough = mix(gRough, 0.86, old);
            // gloves: clean rubber palms and fingertips, not scanned blotches
            float hand = smoothstep(0.700, 0.712, abs(vRest.x)), palm = hand*(1.0 - smoothstep(0.30, 0.36, hi));
            c = mix(c, vec3(0.050, 0.054, 0.060), palm); c = mix(c, vec3(0.74, 0.725, 0.70), hand*(1.0 - palm)*(1.0 - smoothstep(0.45, 0.7, hi)));
            gMetal *= 1.0 - hand; gRough = mix(gRough, 0.7, hand);
            for(int i=0;i<2;i++){ vec4 q = patchAt(i, vRest, rn); c = mix(c, lin(q.rgb), q.a); gRough = mix(gRough, 0.72, q.a); gMetal *= 1.0-q.a; }
          }
          diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal*0.92;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(vFurry < 0.0005){ // woven cloth, too fine to see far away
          vec3 q = vRest*820.0; float near = 1.0 - smoothstep(0.4, 1.3, length(fwidth(q)));
          vec3 g = vec3(sin(q.x)*cos(q.y), sin(q.y)*cos(q.z), sin(q.z)*cos(q.x))*0.11*near*(1.0-gMetal);
          vec3 w = vec3(n3(vRest*26.0), n3(vRest*26.0+7.0), n3(vRest*26.0+13.0)) - 0.5;
          normal = normalize(normal + g + w*0.16*(1.0-gMetal)); }`);
  };

  // fur: the furry triangles again, SHELLS times, each a little further out and with thinner strands
  const src = mesh.geometry, furA = src.getAttribute('_fur'), idx = src.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) if (furA.getX(idx[i]) + furA.getX(idx[i + 1]) + furA.getX(idx[i + 2]) > 0.05) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  const furGeo = new THREE.BufferGeometry(); for (const n in src.attributes) furGeo.setAttribute(n, src.attributes[n]); furGeo.setIndex(keep);
  const lag = { value: new THREE.Vector3() };
  for (let s = 1; s <= SHELLS; s++) {
    const m = new THREE.MeshStandardMaterial({ map: skin.map, roughness: 1, metalness: 0, alphaToCoverage: true, side: THREE.DoubleSide }), h = s / SHELLS;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni, { uH: { value: h }, uLag: lag });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', 'uniform float uH; uniform vec3 uLag;\n' + VERT_HEAD)
        .replace('#include <begin_vertex>', VERT_BODY + `
          { vec3 comb = normalize(vec3(position.x*1.6, position.y > 1.6 ? 0.25 : -0.9, -0.55 - position.z*0.6)); comb -= normal*dot(comb, normal);
            float len = 0.030*_fur; transformed += normal*len*uH*0.8 + (comb*0.85 + uLag)*len*uH*uH; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uH;\n${COLOUR}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 rn = normalize(vRestN), g = vRest*430.0, cell = floor(g); float best = 9.0, id = 0.0;
            for(int x=0;x<2;x++) for(int y=0;y<2;y++) for(int z=0;z<2;z++){ vec3 o = floor(fract(g)-0.5) + vec3(x,y,z), k = cell+o; vec3 j = vec3(h31(k), h31(k+3.1), h31(k+5.7)); float d = length(fract(g) - o - (0.2+0.6*j)); if(d < best){ best = d; id = j.x; } }
            float clump = n3(vRest*62.0), tall = (0.42 + 0.58*id)*(0.62 + 0.55*clump);
            float a = smoothstep(0.0, 0.16, (1.0 - uH/tall)*0.62 - best + 0.12);
            if(a < 0.05 || vFurry < 0.02) discard;
            diffuseColor.a = a;
            vec3 c = bearColour(diffuseColor.rgb, vRest, rn);
            diffuseColor.rgb = c*(0.50 + 0.72*uH)*(0.86 + 0.28*id); }`)
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0)*uH*0.5;\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'fur';
    const shell = new THREE.SkinnedMesh(furGeo, m); shell.bind(mesh.skeleton, mesh.bindMatrix); shell.frustumCulled = false; shell.receiveShadow = true; shell.renderOrder = s; mesh.parent.add(shell);
    shell.position.copy(mesh.position); shell.quaternion.copy(mesh.quaternion); shell.scale.copy(mesh.scale);
  }

  // skeleton at rest
  const bones = {}, restW = {}, restL = {}, restDir = {}, at = {};
  for (const n of ORDER) { const b = root.getObjectByName(n); if (!b) throw new Error('rig is missing bone ' + n); bones[n] = b; restL[n] = b.quaternion.clone(); restW[n] = b.getWorldQuaternion(new THREE.Quaternion()); at[n] = b.getWorldPosition(new THREE.Vector3()); }
  for (const n in CHILD) restDir[n] = at[CHILD[n]].clone().sub(at[n]).normalize();
  const armW = bones.Hips.parent.getWorldQuaternion(new THREE.Quaternion()), armScale = bones.Hips.parent.getWorldScale(new THREE.Vector3()).x || 1, hipsRest = bones.Hips.position.clone(), spineRest = bones.Spine.matrixWorld.clone().invert();

  // helmet: a glass bowl seated on the metal collar, and the gold visor that swings down inside it
  const rig = new THREE.Group(); rig.matrixAutoUpdate = false; scene.add(rig);
  const up = new THREE.Vector3(0, Math.cos(GLASS.tilt), Math.sin(GLASS.tilt)), lift = Math.sqrt(GLASS.r ** 2 - GLASS.seat ** 2), bowl = new THREE.Group();
  bowl.position.set(...GLASS.ring).addScaledVector(up, lift); bowl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); rig.add(bowl);
  const glass = (side, order) => { const m = new THREE.Mesh(new THREE.SphereGeometry(GLASS.r, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uOp: { value: 0 }, uCut: { value: -lift }, uFront: { value: side === THREE.FrontSide ? 1 : 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uOp, uCut, uFront;
      float soft(vec2 p, vec2 c, vec2 h, float r){ vec2 d = abs(p-c)-h; return 1.0 - smoothstep(0.0, r, length(max(d,0.0))); }
      void main(){ if(vP.y < uCut) discard; vec3 N = normalize(vN), V = normalize(vV); float f = pow(1.0 - abs(dot(N,V)), 3.2);
        vec4 c;
        if(uFront < 0.5){ c = vec4(vec3(0.03,0.05,0.09), 1.0)*0.16 + vec4(0.55,0.70,0.90,1.0)*0.18*f; }
        else { vec3 R = reflect(-V, N); vec2 q = R.xy/(1.0+max(R.z,0.0));
          float key = soft(vec2(q.x + 0.16*q.y, q.y), vec2(-0.56,0.52), vec2(0.07,0.17), 0.05), key2 = soft(vec2(q.x + 0.16*q.y, q.y), vec2(-0.40,0.60), vec2(0.018,0.13), 0.04), fill = soft(q, vec2(0.62,0.10), vec2(0.035,0.26), 0.07);
          float a = clamp(0.025 + 0.62*f + 0.62*key + 0.42*key2 + 0.22*fill, 0.0, 1.0); c = vec4(vec3(0.88,0.94,1.0)*a, a); }
        gl_FragColor = c*uOp; }` })); m.renderOrder = order; bowl.add(m); return m; };
  const bowlBack = glass(THREE.BackSide, -5), bowlFront = glass(THREE.FrontSide, 60);
  const sign = document.createElement('canvas'); sign.width = 2048; sign.height = 1024; const sg = sign.getContext('2d'); sg.fillStyle = '#fff'; sg.fillRect(0, 0, 2048, 1024); sg.font = '900 250px system-ui, "Segoe UI", sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillStyle = '#3a1a02'; sg.fillText('AFK', 1024, 500);
  const signTex = new THREE.CanvasTexture(sign); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 8;
  const visor = new THREE.Mesh(new THREE.SphereGeometry(GLASS.r * 0.985, 64, 40, -0.15 * Math.PI, 1.3 * Math.PI, 0.1 * Math.PI, 0.72 * Math.PI), new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.16, envMapIntensity: 2.4, map: signTex, side: THREE.DoubleSide }));
  visor.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', 'varying vec3 vRig;\n#include <common>').replace('#include <project_vertex>', 'vRig = mat3(modelMatrix)*position;\n#include <project_vertex>'); };
  bowl.add(visor);

  const frames = createFrames(), D = {}, W = {}, T = {}, q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), hips = new THREE.Quaternion(), cam = { y: 0, h: 0 }, was = { yaw: 0, pitch: 0, roll: 0 };
  for (const n of ORDER) { D[n] = new THREE.Quaternion(); W[n] = new THREE.Quaternion(); }
  const aim = (n, d) => new THREE.Quaternion().setFromUnitVectors(restDir[n], d);

  function render(p, w, h) {
    const k = (r) => 1 - Math.exp(-p.dt * r), glassOn = Math.max(p.helmet, p.afk);
    for (const n in T) delete T[n];
    T.Hips = hips.setFromEuler(e.set(0, 0, -p.body.roll * 0.5)).clone();
    const torso = (f) => new THREE.Quaternion().setFromEuler(e.set(0.10 * p.body.bob * 10 * f, p.tYaw * f, (-p.tRoll * 0.8 - p.body.roll) * f, 'YZX')).multiply(T.Hips);
    T.Spine02 = torso(0.33); T.Spine01 = torso(0.66); T.Spine = torso(1);
    T.Head = new THREE.Quaternion().setFromEuler(e.set(p.pitch * 0.85 + (p.pop + p.squash) * -0.6, p.yaw * (1 - 0.12 * glassOn), -p.roll, 'YXZ')); T.neck = T.Spine.clone().slerp(T.Head, 0.4);
    for (const side of ['Left', 'Right']) {
      const sx = side === 'Left' ? 1 : -1, a = p.limbs?.[side + 'Arm'], f = p.limbs?.[side + 'ForeArm'];
      const ad = a ? new THREE.Vector3(a[0], a[1], Math.max(a[2], -0.35)) : new THREE.Vector3(sx * (0.30 + 0.015 * p.breath + p.squash * 1.5), -1, 0.05).applyQuaternion(T.Spine);
      if (ad.x * sx < 0.16 && ad.y < 0.3) ad.x = sx * 0.16; // an arm cannot pass through his own ribs
      ad.normalize();
      const fd = (f ? new THREE.Vector3(...f) : a ? ad.clone() : new THREE.Vector3(sx * 0.14, -1, 0.3).applyQuaternion(T.Spine)).normalize();
      if (f && fd.x * sx < 0) fd.z = Math.max(fd.z, 0.45 * -fd.x * sx + 0.1); fd.normalize(); // a forearm crossing the body goes in front of it
      T[side + 'Shoulder'] = T.Spine.clone().multiply(q.setFromEuler(e.set(0, 0, sx * 0.38 * clamp(ad.y + 0.15, 0, 1)))); // the shoulder rises with a raised arm
      T[side + 'Arm'] = aim(side + 'Arm', ad); T[side + 'ForeArm'] = aim(side + 'ForeArm', fd);
      for (const part of ['UpLeg', 'Leg']) { const l = p.limbs?.[side + part]; if (l) T[side + part] = aim(side + part, v.set(...l).normalize()); }
    }
    // ease each bone's turn away from rest, then convert to its parent's space
    for (const n of ORDER) {
      const b = bones[n], pw = b.parent.isBone ? W[b.parent.name] : armW;
      if (T[n]) { D[n].slerp(T[n], k(n === 'Head' || n === 'neck' ? 30 : 13)); W[n].copy(D[n]).multiply(restW[n]); }
      else if (n.endsWith('Leg')) { D[n].slerp(q.identity(), k(8)); W[n].copy(D[n]).multiply(restW[n]); }
      else { W[n].copy(pw).multiply(restL[n]); D[n].copy(W[n]).multiply(q.copy(restW[n]).invert()); }
      b.quaternion.copy(q2.copy(pw).invert().multiply(W[n]));
    }
    bones.Hips.position.copy(hipsRest); bones.Hips.position.x += (p.body.x + p.shake) * 0.32 / armScale; bones.Hips.position.y += (p.body.bob * 0.25 + p.squash * 0.12) / armScale;
    root.scale.setScalar(p.body.zoom); root.updateMatrixWorld(true);
    rig.matrix.multiplyMatrices(bones.Spine.matrixWorld, spineRest); rig.matrixWorldNeedsUpdate = true;
    bowlBack.visible = bowlFront.visible = glassOn > 0.01; bowlBack.material.uniforms.uOp.value = bowlFront.material.uniforms.uOp.value = glassOn;
    visor.visible = p.afk > 0.01; visor.rotation.x = -2.1 * (1 - p.afk) + 0.12; visor.rotation.y = 0;

    const f = frames(p); uni.uMouthF.value.set(...f.uMouthF); uni.uEyeFL.value.set(...f.uEyeFL); uni.uEyeFR.value.set(...f.uEyeFR); uni.uMood.value.set(...f.uMood); uni.uBrow.value = f.uBrow; uni.uOpen.value = p.mouth; uni.uSmile.value = p.smile - 0.8 * p.frown; uni.uTime.value = p.t % 1000;
    // the fur trails quick head moves
    const dt = Math.max(p.dt, 1e-3); lag.value.lerp(v.set(clamp(-(p.yaw - was.yaw) / dt * 0.22, -1, 1), clamp((p.pitch - was.pitch) / dt * 0.22, -1, 1) + 0.04 * p.breath, 0), k(12)); was.yaw = p.yaw; was.pitch = p.pitch;

    if (renderer.domElement.width !== w || renderer.domElement.height !== h || !cam.h) renderer.setSize(w, h, false);
    camera.aspect = w / h; const V = VIEWS[p.frame], room = p.frame === 2 ? 0.1 : p.frame === 1 ? 0.17 : 0.08, tall = V.h + room * glassOn, need = Math.max(tall, V.w / camera.aspect), c = cam.h ? k(6) : 1, y = p.frame === 2 ? V.y + 0.02 * glassOn : V.y - V.h / 2 + need / 2;
    cam.h += (need - cam.h) * c; cam.y += (y - cam.y) * c;
    camera.position.set(0, cam.y, cam.h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 0.12); camera.lookAt(0, cam.y, 0); camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    render,
    anchor() { bones.Head.getWorldPosition(v); v.y += 0.15; v.project(camera); return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2, r: 0.2 / cam.h }; },
    dispose() { lights.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); }); for (const t of [bust, eyes, mouths, moods, patches, signTex]) t.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); },
    debug: { scene, camera, bones, uni, mesh },
  };
}
