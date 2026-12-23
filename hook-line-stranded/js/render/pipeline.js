// One frame: wave tiles -> mirrored scene -> scene (multisampled HDR; the ocean, drawn after every opaque thing,
// grabs what is behind it on the way) -> bloom -> filmic grade -> anti-aliasing -> screen.
import * as THREE from 'three';
import { FS, DOWN, UP, GRADE, FXAA } from './post-shaders.js';

// Finishing per location; ctx.sky.preset.grade (same keys) overrides.
const LOOKS = {
  castaway: { exposure: 1.5, bloom: 0.045, saturation: 1.16, contrast: 1.28, lift: [0, 0, 0.004], gain: [1.02, 1.0, 0.985], vignette: 0.28 },
  mangrove: { exposure: 1.2, bloom: 0.07, saturation: 1.22, contrast: 1.18, lift: [0.004, 0.003, 0], gain: [1.03, 1.0, 0.95], vignette: 0.36 },
  frostfang: { exposure: 1.6, bloom: 0.05, saturation: 1.12, contrast: 1.18, lift: [0, 0.003, 0.010], gain: [0.985, 1.0, 1.02], vignette: 0.32 },
  lantern: { exposure: 1.4, bloom: 0.09, saturation: 1.28, contrast: 1.14, lift: [0.003, 0.002, 0.012], gain: [1.02, 1.0, 1.0], vignette: 0.40 },
  ember: { exposure: 1.2, bloom: 0.07, saturation: 1.24, contrast: 1.2, lift: [0.008, 0.001, 0.004], gain: [1.03, 0.995, 0.97], vignette: 0.38 },
  open: { exposure: 1.35, bloom: 0.05, saturation: 1.14, contrast: 1.16, lift: [0, 0.001, 0.006], gain: [1.01, 1.0, 1.0], vignette: 0.30 },
};

export function createPipeline(ctx) {
  const { renderer, scene, camera } = ctx, gl = renderer.getContext();
  // for anyone who draws straight to a canvas with this renderer (portraits, viewers)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const HF = { type: THREE.HalfFloatType }, size = new THREE.Vector2();
  let main, grab, mirror, ldr, mips = [], quality = null, low = false, frame = 0, bw = 0, bh = 0;

  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const qCam = new THREE.Camera(), qMesh = new THREE.Mesh(quad), qScene = new THREE.Scene(); qMesh.frustumCulled = false; qScene.add(qMesh);
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const mDown = pass(DOWN, { tex: null, px: new THREE.Vector2(), first: 0 });
  const mUp = pass(UP, { tex: null, px: new THREE.Vector2(), gain: 1 }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const mGrade = pass(GRADE, { tex: null, bloom: null, exposure: 1, bloomAmt: 0.05, bloomNorm: 0.17, vignette: 0.3, saturation: 1.2, contrast: 1.1, seed: 0, aspect: 1.7, under: 0, lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), underCol: new THREE.Color() });
  const mAA = pass(FXAA, { tex: null, px: new THREE.Vector2(), sharp: 0.18 });
  const draw = (mat, target) => { qMesh.material = mat; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };

  function build() {
    for (const t of [main, grab, mirror, ldr, ...mips]) { t?.depthTexture?.dispose(); t?.dispose(); }
    renderer.getDrawingBufferSize(size); bw = Math.max(2, size.x); bh = Math.max(2, size.y);
    main = new THREE.WebGLRenderTarget(bw, bh, { ...HF, samples: low ? 0 : 4, resolveDepthBuffer: false });
    grab = new THREE.WebGLRenderTarget(bw, bh, { ...HF, depthTexture: new THREE.DepthTexture(bw, bh, THREE.UnsignedIntType) });
    const k = low ? 0.3 : 0.55, rw = Math.max(2, Math.round(bw * k)), rh = Math.max(2, Math.round(bh * k));
    mirror = new THREE.WebGLRenderTarget(rw, rh, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthTexture: new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType) });
    ldr = new THREE.WebGLRenderTarget(bw, bh, { depthBuffer: false });
    mips = []; let w = bw, h = bh;
    for (let i = 0; i < (low ? 5 : 6); i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); mips.push(new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: false })); }
    renderer.initRenderTarget(grab);
  }

  // copy colour + depth of everything drawn so far; runs right before the ocean draws
  function grabScene() {
    const P = renderer.properties, src = P.get(main), dst = P.get(grab).__webglFramebuffer, from = src.__webglMultisampledFramebuffer || src.__webglFramebuffer, S = renderer.state;
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, from); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
    gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    S.bindFramebuffer(gl.FRAMEBUFFER, from);
  }
  let inMain = false;
  if (ctx.water?.mesh) ctx.water.mesh.onBeforeRender = () => { if (inMain) grabScene(); };

  // --- mirror ---
  const mCam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), rot = new THREE.Matrix4();
  mCam.matrixAutoUpdate = false; mCam.layers.set(0);
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), pos = new THREE.Vector3(), OVER = 1.12;
  function renderMirror(U) {
    camera.updateMatrixWorld(); pos.setFromMatrixPosition(camera.matrixWorld);
    fwd.set(0, 0, -1).transformDirection(camera.matrixWorld); up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    fwd.y *= -1; up.y *= -1; pos.y = -Math.max(pos.y, 0.05);
    mCam.position.copy(pos); rot.lookAt(pos, fwd.add(pos), up); mCam.quaternion.setFromRotationMatrix(rot); mCam.matrix.compose(mCam.position, mCam.quaternion, mCam.scale); mCam.matrixWorld.copy(mCam.matrix); mCam.matrixWorldInverse.copy(mCam.matrix).invert(); mCam.matrixWorldAutoUpdate = false;
    // a little wider than the eye, so bent reflections at the border still find something
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.1 * OVER / camera.zoom;
    mCam.near = 0.1; mCam.far = camera.far; mCam.projectionMatrix.makePerspective(-t * camera.aspect, t * camera.aspect, t, -t, 0.1, camera.far);
    U.uReflectVP.value.multiplyMatrices(mCam.projectionMatrix, mCam.matrixWorldInverse);
    // oblique near plane at the water line (Lengyel)
    plane.normal.set(0, 1, 0); plane.constant = 0.06; plane.applyMatrix4(mCam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = mCam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    mCam.projectionMatrixInverse.copy(mCam.projectionMatrix).invert();
    U.uReflectInv.value.multiplyMatrices(mCam.matrixWorld, mCam.projectionMatrixInverse); U.uMirrorCam.value.copy(pos);
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    ctx.water.mesh.visible = false; if (ctx.fx?.hideFromMirror) ctx.fx.hideFromMirror(true);
    ctx.renderPass = 'mirror';
    try { renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, mCam); }
    finally { ctx.renderPass = 'main'; ctx.water.mesh.visible = true; ctx.fx?.hideFromMirror?.(false); renderer.shadowMap.autoUpdate = auto; }
  }

  // the bare sky as a small cube, one face a frame, for reflections that bend past the mirror's frame
  const SKY = 7, cube = new THREE.WebGLCubeRenderTarget(256, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cubeCam = new THREE.CubeCamera(0.1, 100, cube), ORIGIN = new THREE.Vector3(0, 1, 0);
  let face = 0, cubeLoc = null; cubeCam.layers.set(SKY); for (const c of cubeCam.children) c.layers.set(SKY); cubeCam.position.copy(ORIGIN); cubeCam.updateMatrixWorld(true); cubeCam.coordinateSystem = renderer.coordinateSystem; cubeCam.updateCoordinateSystem(); cubeCam.updateMatrixWorld(true);
  function renderCube(U) {
    const dome = ctx.sky?.dome; if (!dome) return; dome.layers.enable(SKY);
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    const loc = ctx.world?.current?.id, n = loc !== cubeLoc || frame < 3 ? 6 : 1; cubeLoc = loc;
    // The cube must count the same lights as the eye does. With none, three re-validates every material's program twice a
    // frame. Lamps also arrive after the location does (vendor, boats), so look again now and then.
    if (n === 6 || frame % 30 === 0) scene.traverse(o => { if (o.isLight) o.layers.enable(SKY); });
    for (let i = 0; i < n; i++) { cube.texture.generateMipmaps = face === 5; renderer.setRenderTarget(cube, face); renderer.clear(); renderer.render(scene, cubeCam.children[face]); face = (face + 1) % 6; }
    renderer.shadowMap.autoUpdate = auto; U.uSkyCube.value = cube.texture;
  }

  const look = () => ({ ...(LOOKS[ctx.world?.current?.id] || LOOKS.open), ...(ctx.sky?.preset?.grade || {}) });
  // 'Fast' draws fewer pixels (the canvas is stretched back up), a shadow map of a quarter the size at half the rate,
  // and, further down, no multisampling and a small mirror every other frame.
  function setQuality(q2) {
    quality = q2; low = q2 === 'low';
    const dpr = globalThis.devicePixelRatio || 1; renderer.setPixelRatio(low ? Math.min(dpr, 1) * 0.8 : Math.min(dpr, 1.5));
    const shadow = ctx.sky?.sun?.shadow, want = low ? 2048 : 4096;
    if (shadow && shadow.mapSize.x !== want) { shadow.mapSize.setScalar(want); shadow.map?.dispose(); shadow.map = null; }
    build();
  }

  function render(dt) {
    const want = ctx.state.data.settings.quality || 'high'; if (want !== quality) setQuality(want);
    renderer.getDrawingBufferSize(size); if (size.x !== bw || size.y !== bh) build();
    frame++;
    const W = ctx.water, U = W?.uniforms, auto = renderer.info.autoReset; renderer.info.autoReset = false; renderer.info.reset();
    if (U) {
      W.renderTiles(); ctx.fx?.renderTrail?.(dt);
      renderCube(U);
      if (!low || frame % 2 || frame < 4) renderMirror(U);
      U.uScene.value = grab.texture; U.uSceneDepth.value = grab.depthTexture; U.uReflect.value = mirror.texture; U.uReflectDepth.value = mirror.depthTexture;
      U.uRes.value.set(bw, bh); U.uNearFar.value.set(camera.near, camera.far, 0, 0);
      U.uProj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
      U.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * bh);
    }
    W?.cull?.(camera);
    inMain = true;
    const sm = renderer.shadowMap, every = sm.autoUpdate;
    if (low && frame % 2 === 0 && frame > 4 && ctx.sky?.sun?.shadow.map) sm.autoUpdate = false; // the last one will do
    try { renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); } finally { inMain = false; sm.autoUpdate = every; }

    // bloom
    const ac = renderer.autoClear; renderer.autoClear = false;
    let src = main.texture, sw = bw, sh = bh;
    mips.forEach((m, i) => { mDown.uniforms.tex.value = src; mDown.uniforms.px.value.set(1 / sw, 1 / sh); mDown.uniforms.first.value = i ? 0 : 1; draw(mDown, m); src = m.texture; sw = m.width; sh = m.height; });
    for (let i = mips.length - 1; i > 0; i--) { const m = mips[i]; mUp.uniforms.tex.value = m.texture; mUp.uniforms.px.value.set(1 / m.width, 1 / m.height); mUp.uniforms.gain.value = 1; draw(mUp, mips[i - 1]); }

    const L = look(), g = mGrade.uniforms; g.tex.value = main.texture; g.bloom.value = mips[0].texture; g.exposure.value = L.exposure * (renderer.toneMappingExposure || 1);
    g.bloomAmt.value = L.bloom; g.bloomNorm.value = 1 / mips.length; g.vignette.value = L.vignette; g.saturation.value = L.saturation; g.contrast.value = L.contrast; g.lift.value.fromArray(L.lift); g.gain.value.fromArray(L.gain); g.aspect.value = bw / bh; g.seed.value = frame % 64;
    const below = U ? W.heightAt(camera.position.x, camera.position.z) - camera.position.y : -1; g.under.value = Math.min(1, Math.max(0, below * 6));
    if (U) g.underCol.value.copy(U.uShallow.value).multiply(U.uAmbient.value).multiplyScalar(1.5);
    draw(mGrade, ldr);
    mAA.uniforms.tex.value = ldr.texture; mAA.uniforms.px.value.set(1 / bw, 1 / bh); draw(mAA, null);
    renderer.autoClear = ac; renderer.info.autoReset = auto;
  }
  return { render, setQuality, resize() { if (quality) build(); }, get targets() { return { main, grab, mirror, mips }; }, looks: LOOKS };
}
