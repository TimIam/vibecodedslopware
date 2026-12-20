// The frame pipeline: the scene renders in linear HDR to a multisampled target, bright parts bloom through a
// small mip chain, and one final pass does the ACES tone map, the zone's colour grade, a vignette and sRGB.
// (three's postprocessing addons are not vendored, so this is a compact pipeline of its own.)
import * as THREE from 'three';

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold; uniform float uFirst;
vec3 pre(vec3 c){ if (uFirst < 0.5) return c; float b = max(c.r, max(c.g, c.b)); float k = max(0.0, b - uThreshold); return c * (k / max(b, 1e-4)) ; }
void main(){
  vec2 t = uTexel;
  vec3 a = pre(texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb), b = pre(texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb);
  vec3 c = pre(texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb), d = pre(texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb);
  vec3 e = pre(texture2D(tMap, vUv).rgb);
  gl_FragColor = vec4(min((a + b + c + d) * 0.2 + e * 0.2, vec3(24.0)), 1.0);
}`;
const UP = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
void main(){
  vec2 t = uTexel; vec3 s = vec3(0.0);
  s += texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb;
  s += texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb;
  s += 2.0 * (texture2D(tMap, vUv + t * vec2(-1.0, 0.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, 0.0)).rgb + texture2D(tMap, vUv + t * vec2(0.0, -1.0)).rgb + texture2D(tMap, vUv + t * vec2(0.0, 1.0)).rgb);
  s += 4.0 * texture2D(tMap, vUv).rgb;
  gl_FragColor = vec4(s / 16.0, 1.0);
}`;
const FINAL = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float uBloom, uExposure, uSat, uContrast, uVignette, uAspect, uFlash, uAces; uniform vec3 uTint; uniform vec3 uShadowTint;
vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 color){
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= 1.0 / 0.6; color = I * color; color = RRTAndODTFit(color); color = O * color; return clamp(color, 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExposure * uTint;
  c = mix(clamp(c, 0.0, 1.0), aces(c), uAces);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c = mix(c, c * uShadowTint, (1.0 - smoothstep(0.0, 0.45, l)) * 0.6);
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  float v = smoothstep(0.35, 1.05, length(q) * 1.25);
  c *= 1.0 - v * uVignette;
  c += uFlash;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.w = 0; this.h = 0; this.samples = 4; this.bloomOn = true; this.levels = 5;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 }, uFirst: { value: 0 } });
    this.up = mk(UP, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mk(FINAL, { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0.6 }, uExposure: { value: 1 }, uSat: { value: 1.1 }, uContrast: { value: 1.04 },
      uVignette: { value: 0.25 }, uAces: { value: 1 }, uAspect: { value: 1.6 }, uFlash: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uShadowTint: { value: new THREE.Vector3(0.92, 0.96, 1.08) } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.rt = null; this.mips = [];
  }
  setSize(w, h) {
    if (w === this.w && h === this.h && this.rt && this.rt.samples === this.samples) return;
    this.w = w; this.h = h;
    this.dispose();
    const type = THREE.HalfFloatType;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type, samples: this.samples, depthBuffer: true, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    let mw = Math.max(2, w >> 1), mh = Math.max(2, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
    }
  }
  dispose() { this.rt?.dispose(); for (const m of this.mips) m.dispose(); this.mips = []; this.rt = null; }
  pass(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.cam); }
  // p: { bloom, exposure, sat, contrast, vignette, tint: [r, g, b], threshold }
  render(scene, camera, p) {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    this.setSize(Math.max(2, size.x), Math.max(2, size.y));
    const autoClear = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    const bloom = this.bloomOn && p.bloom > 0.01;
    if (bloom) {
      r.autoClear = true;
      let src = this.rt;
      this.down.uniforms.uThreshold.value = p.threshold ?? 1.0;
      for (let i = 0; i < this.mips.length; i++) {
        this.down.uniforms.tMap.value = src.texture; this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.down, this.mips[i]); src = this.mips[i];
      }
      r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) {
        this.up.uniforms.tMap.value = this.mips[i].texture; this.up.uniforms.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
        this.pass(this.up, this.mips[i - 1]);
      }
      r.autoClear = true;
    }
    const u = this.final.uniforms;
    u.tScene.value = this.rt.texture; u.tBloom.value = bloom ? this.mips[0].texture : this.black;
    u.uBloom.value = bloom ? p.bloom : 0; u.uExposure.value = p.exposure; u.uSat.value = p.sat; u.uContrast.value = p.contrast; u.uVignette.value = p.vignette;
    u.uAces.value = p.aces ?? 1; u.uAspect.value = size.x / size.y; u.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]); u.uFlash.value = p.flash || 0;
    this.pass(this.final, null);
    r.autoClear = autoClear;
  }
}
