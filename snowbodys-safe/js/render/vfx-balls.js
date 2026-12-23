// Snowballs in flight: a lumpy lit ball that really turns with its spin, a halo in the thrower's colour so that it can be read
// against snow thirty metres away, a short streak along its path, and the powder it loses on the way.
import * as THREE from 'three';
import { lumpGeometry, snowMaterial, airUniforms, AIR_LIGHT, PALETTE, span, clamp } from './vfx-core.js';

const MAX = 48;
const HALO_V = /* glsl */`
attribute vec4 iP, iV, iC; uniform float uPx; uniform vec3 uWhite, uNight; varying vec2 vQ; varying float vLen, vR; varying vec4 vC;
#include <fog_pars_vertex>
void main(){
  gl_Position = vec4(2., 2., 2., 1.); if (iP.w <= 0.) return;
  vec4 mvPosition = viewMatrix * vec4(iP.xyz, 1.); vec3 tail = (viewMatrix * vec4(iP.xyz - iV.xyz * iV.w, 1.)).xyz; float z = -mvPosition.z; if (z < .15) return;
  // follow the path on the screen, not in the world: a ball coming straight at you is a disc
  vec2 a = mvPosition.xy, b = tail.xy * (z / max(-tail.z, .15)), d = b - a; float len = length(d); vec2 dir = len > 1e-4 ? d / len : vec2(1., 0.);
  float r = max(iP.w, uPx * z * 3.), R = r * 2.1; len = min(len, 3.2);
  vR = iP.w / R; vLen = len / R; vQ = vec2(position.x > 0. ? 1. + vLen : -1., position.y);
  mvPosition.xy += (dir * vQ.x + vec2(-dir.y, dir.x) * vQ.y) * R; mvPosition.z += .02;
  vC = vec4(iC.rgb * (uWhite * .95 + uNight * 1.5 + .12), iC.a * smoothstep(.5, 2.2, z) * mix(.5, 1., smoothstep(3., 12., z))); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const HALO_F = /* glsl */`
varying vec2 vQ; varying float vLen, vR; varying vec4 vC;
#include <fog_pars_fragment>
void main(){
  float x = max(vQ.x, 0.), along = clamp(x / max(vLen + 1., .01), 0., 1.), d = length(vec2(min(vQ.x, 0.), vQ.y));
  float disc = length(vQ), ring = smoothstep(1., vR * .9, disc); ring *= ring;                           // hugs the ball, gone at the edge
  float w = mix(vR * 1.05, vR * .25, along), streak = smoothstep(w, w * .15, abs(vQ.y)) * pow(1. - along, 1.6) * step(0., vQ.x) * min(vLen * .5, 1.);
  float a = clamp(ring * .95 + streak * .62, 0., 1.) * vC.a; if (a < .004) discard;
  gl_FragColor = vec4(vC.rgb, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a;
}`;

export function createBalls(engine, fx) {
  const geo = lumpGeometry(fx.detail > 1 ? 4 : 3, 2, .10, 1.9), aQ = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); aQ.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iQ', aQ);
  // ice: smoother, bluer, shinier. InstancedMesh moves the vertices, we only hand the grade on
  const mat = snowMaterial('ball', { pars: 'attribute vec2 iQ; varying vec2 vQ;', fragPars: 'varying vec2 vQ;', packed: 'vQ.x', color: 'diffuseColor.rgb *= mix(vec3(1.), vec3(.74, .88, 1.), smoothstep(.55, 1., vQ.x));', normal: '' });
  const uNight = { value: fx.night }, own = mat.onBeforeCompile; mat.onBeforeCompile = sh => {
    own(sh); sh.uniforms.uNight = uNight; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uNight * 1.3;'); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = iQ; vSnP = position * .07 + iQ.y;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, normalize(position), .7 * smoothstep(.5, 1., iQ.x)));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(roughnessFactor, .22, smoothstep(.6, 1., vQ.x));\n#include <lights_physical_fragment>');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'vfx:balls'; mesh.raycast = () => { };
  const m4 = new THREE.Matrix4().makeTranslation(0, -400, 0); mesh.setMatrixAt(0, m4); mesh.count = 1;

  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(n, a); return a; }, iP = at('iP'), iV = at('iV'), iC = at('iC'); quad.instanceCount = 1;
  const uPx = { value: .001 }, uWhite = { value: fx.white };
  const haloMat = new THREE.ShaderMaterial({ name: 'vfx-halo', vertexShader: HALO_V, fragmentShader: HALO_F, uniforms: airUniforms({ uPx, uWhite, uNight }), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const halo = new THREE.Mesh(quad, haloMat); halo.frustumCulled = false; halo.matrixAutoUpdate = false; halo.renderOrder = 7; halo.name = 'vfx:halos'; halo.raycast = () => { };

  // one tracker a ball: how it has turned, and how far since the last pinch of powder
  const pool = Array.from({ length: MAX }, () => ({ id: -1, seen: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: .5, r: .06, team: 0, mine: false, owner: -1, left: 0, turn: new THREE.Quaternion(), wx: 0, wy: 0, wz: 0, seed: 0, fresh: true, age: 0 }));
  const axis = new THREE.Vector3(), dq = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), cam = new THREE.Vector3(); let frames = 0;
  const find = id => { for (const t of pool) if (t.id === id) return t; return null; };
  return {
    meshes: [mesh, halo], find,
    ball(b) {
      let t = find(b.id); if (!t) { t = find(-1); if (!t) return; t.id = b.id; t.fresh = true; t.age = 0; t.left = .5; t.seed = (b.seed % 97) / 97 || 0; t.turn.setFromAxisAngle(axis.set(Math.sin(t.seed * 40), Math.cos(t.seed * 31), .3).normalize(), t.seed * 6); }
      t.seen = true; if (t.fresh) { t.x = b.x; t.y = b.y; t.z = b.z; } t.px = t.x; t.py = t.y; t.pz = t.z;
      t.x = b.x; t.y = b.y; t.z = b.z; t.vx = b.vx; t.vy = b.vy; t.vz = b.vz; t.wx = b.wx; t.wy = b.wy; t.wz = b.wz; t.q = b.q; t.r = b.radius; t.team = b.team; t.mine = !!b.mine; t.owner = b.owner;
    },
    update(dt, app) {
      const e = engine.camera.matrixWorld.elements; cam.set(e[12], e[13], e[14]); frames++;
      uPx.value = 2 * Math.tan(engine.camera.fov * Math.PI / 360) / (engine.size?.rh || 900);
      const myTeam = app?.myView ? app.myView.team : -1; let n = 0;
      for (const t of pool) {
        if (t.id < 0) continue; if (!t.seen) { t.id = -1; continue; } t.seen = false; t.age += dt;
        const w = Math.hypot(t.wx, t.wy, t.wz); if (w > .01) t.turn.premultiply(dq.setFromAxisAngle(axis.set(t.wx / w, t.wy / w, t.wz / w), w * dt));
        // Drawn a little larger when far away, never more than 2.6 times: the picture has only so many pixels.
        const far = Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z), k = clamp(uPx.value * far * 3 / t.r, 1, 2.6), r = t.r * k;
        m4.compose(pos.set(t.x, t.y, t.z), t.turn, scl.set(r, r * (.94 + .06 * t.q), r)); mesh.setMatrixAt(n, m4); aQ.setXY(n, t.q, t.seed * 7);
        const c = PALETTE[1 + t.team], foe = myTeam >= 0 && t.team !== myTeam;
        iP.setXYZW(n, t.x, t.y, t.z, r); iV.setXYZW(n, t.vx, t.vy, t.vz, Math.min(t.age, .062)); iC.setXYZW(n, c.r, c.g, c.b, foe ? .95 : t.mine ? .42 : .62); n++;
        // powder: a weak ball sheds a lot, ice next to nothing, and speed blows it off
        const speed = Math.hypot(t.vx, t.vy, t.vz), dx = t.x - t.px, dy = t.y - t.py, dz = t.z - t.pz, went = Math.hypot(dx, dy, dz), loose = t.q < .48 ? 1 : t.q < .96 ? .55 : .16;
        if (!t.fresh && went > 1e-4 && went < 8) {
          const step = (.17 + .32 * (1 - loose)) / clamp(fx.amount, .4, 1.2) * (far > 24 ? 1.6 : 1), fast = clamp(speed / 26, .25, 1.2); let s = t.left;
          for (; s < went; s += step) {
            const u = s / went, back = (1 - u) * dt, x = t.px + dx * u, y = t.py + dy * u, z = t.pz + dz * u, j = t.r * .5;
            fx.dust(x + span(-j, j), y + span(-j, j), z + span(-j, j), t.vx * .14 + span(-.22, .22), t.vy * .14 + span(-.2, .25), t.vz * .14 + span(-.22, .22), span(.3, .5) + .4 * loose, t.r * .8, t.r * (1.6 + 2.6 * loose * fast), 3, .25, (.15 + .27 * loose) * fast, 1 + t.team, .34, -back, -1, step * .95);
            if (loose > .5 && fx.detail > 0 && Math.random() < .10 * loose) fx.lump(x, y, z, t.vx * .35 + span(-.6, .6), t.vy * .35 + span(-.4, .6), t.vz * .35 + span(-.6, .6), span(.5, .9), span(.006, .013), 1.2);
          }
          t.left = s - went;
        }
        t.fresh = false;
      }
      if (frames < 4) n = Math.max(n, 1);
      mesh.count = n; mesh.visible = halo.visible = n > 0; quad.instanceCount = n;
      if (n) { mesh.instanceMatrix.needsUpdate = aQ.needsUpdate = iP.needsUpdate = iV.needsUpdate = iC.needsUpdate = true; }
    },
    dispose() { mesh.removeFromParent(); halo.removeFromParent(); geo.dispose(); mat.dispose(); mesh.dispose(); quad.dispose(); haloMat.dispose(); },
  };
}
