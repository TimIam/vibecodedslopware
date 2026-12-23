// Frame pipeline: floor mirror, HDR scene, bloom, then tone mapping with a touch of lens.
import * as THREE from 'three';

const quadVertex = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const down = /* glsl */`
  uniform sampler2D map; uniform vec2 texel; uniform float threshold; varying vec2 vUv;
  vec3 tap(float x, float y) { return texture2D(map, vUv + texel * vec2(x, y)).rgb; }
  void main() {
    vec3 c = tap(0.0, 0.0) * 0.5 + (tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.125;
    if (threshold > 0.0) {
      float l = max(c.r, max(c.g, c.b));
      float soft = clamp(l - threshold + 0.4, 0.0, 0.8);
      soft = soft * soft / 1.6;
      c *= max(soft, l - threshold) / max(l, 1e-4);
      c = min(c, vec3(6.0));
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

const up = /* glsl */`
  uniform sampler2D map; uniform vec2 texel; uniform float weight; varying vec2 vUv;
  vec3 tap(float x, float y) { return texture2D(map, vUv + texel * vec2(x, y)).rgb; }
  void main() {
    vec3 c = tap(0.0, 0.0) * 4.0
      + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 2.0
      + tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    gl_FragColor = vec4(c / 16.0 * weight, 1.0);
  }`;

const composite = /* glsl */`
  uniform sampler2D map, bloom; uniform float time, fade, strength; uniform vec2 resolution; varying vec2 vUv;
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main() {
    vec2 c = vUv - 0.5;
    float r2 = dot(c, c);
    vec2 shift = c * r2 * 0.006;
    vec3 col = vec3(texture2D(map, vUv - shift).r, texture2D(map, vUv).g, texture2D(map, vUv + shift).b);
    col += texture2D(bloom, vUv).rgb * strength;
    col = aces(col * 1.02);
    col *= 1.0 - smoothstep(0.18, 0.75, r2) * 0.55;
    col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
    float n = fract(sin(dot(vUv * resolution + fract(time) * 61.7, vec2(12.9898, 78.233))) * 43758.5453);
    col += (n - 0.5) * 0.024;
    gl_FragColor = vec4(col * (1.0 - fade), 1.0);
  }`;

const target = (samples = 0) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, samples });

export function createPipeline(renderer, { lowPower }) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const pass = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: quadVertex, fragmentShader, depthTest: false, depthWrite: false, ...extra });
  const downMat = pass(down, { map: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 } });
  const upMat = pass(up, { map: { value: null }, texel: { value: new THREE.Vector2() }, weight: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const out = pass(composite, { map: { value: null }, bloom: { value: null }, time: { value: 0 }, fade: { value: 0 }, strength: { value: 0.62 }, resolution: { value: new THREE.Vector2() } });

  let high = !lowPower;
  let main = null;
  const mirrorTarget = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mips = Array.from({ length: 6 }, () => target());
  const mirror = new THREE.PerspectiveCamera();
  const look = new THREE.Vector3(), mirrorLook = new THREE.Vector3();
  const size = new THREE.Vector2();

  function setSize(w, h) {
    size.set(w, h);
    main?.dispose();
    main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
    mirrorTarget.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    out.uniforms.resolution.value.set(w, h);
  }

  const draw = (material, to, clear) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    if (clear) renderer.clear();
    renderer.render(quadScene, camera);
  };

  function render(scene, view, hall, time, fade) {
    renderer.autoClear = false;
    const floor = hall.floorMat.uniforms;
    if (high) {
      // The same view from under the floor.
      view.getWorldDirection(look);
      mirror.position.set(view.position.x, -view.position.y, view.position.z);
      mirrorLook.set(view.position.x + look.x, -(view.position.y + look.y), view.position.z + look.z);
      mirror.up.set(0, 1, 0).applyQuaternion(view.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(mirrorLook);
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(view.projectionMatrix);
      floor.texMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      hall.floorGroup.visible = false;
      renderer.setRenderTarget(mirrorTarget);
      renderer.clear();
      renderer.render(scene, mirror);
      hall.floorGroup.visible = true;
      floor.reflectMap.value = mirrorTarget.texture;
      floor.reflecting.value = 1;
    } else {
      floor.reflecting.value = 0;
    }
    renderer.setRenderTarget(main);
    renderer.clear();
    renderer.render(scene, view);

    const levels = high ? mips.length : 4;
    for (let i = 0; i < levels; i++) {
      const src = i ? mips[i - 1] : main;
      downMat.uniforms.map.value = src.texture;
      downMat.uniforms.texel.value.set(1 / src.width, 1 / src.height);
      downMat.uniforms.threshold.value = i ? 0 : 0.9;
      draw(downMat, mips[i], true);
    }
    for (let i = levels - 1; i > 0; i--) {
      upMat.uniforms.map.value = mips[i].texture;
      upMat.uniforms.texel.value.set(1 / mips[i].width, 1 / mips[i].height);
      upMat.uniforms.weight.value = 0.82;
      draw(upMat, mips[i - 1], false);
    }
    out.uniforms.map.value = main.texture;
    out.uniforms.bloom.value = mips[0].texture;
    out.uniforms.time.value = time;
    out.uniforms.fade.value = fade;
    draw(out, null, true);
  }

  return {
    render, setSize,
    get high() { return high; },
    setHigh(v) { if (v === high) return; high = v; setSize(size.x, size.y); },
  };
}
