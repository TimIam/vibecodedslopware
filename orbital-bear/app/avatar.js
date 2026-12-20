// Orbital Bear avatar renderer.
// One WebGL quad: the bear art is warped for head turn / tilt / nod, the blink and
// talking frames are blended in through soft masks, and the helmet is drawn in the shader.
// Everything that depends on where things sit in the art lives in RIG below.

export const RIG = {
  aspect: 1280 / 720,        // art width / height
  pad: 0.35,                 // empty space above the art (in art heights) for the helmet dome
  // positions are in art UV (0..1 across, 0..1 down); radii are in art heights
  eyeL: [0.4345, 0.2535], eyeR: [0.5635, 0.2535], eyeRad: [0.05, 0.04],
  mouth: [0.5, 0.475], mouthRad: [0.17, 0.105],
  nose: [0.5, 0.37],
  neck: [0.5, 0.63],         // pivot the head tilts around
  ring: [0.5, 0.665], ringRad: [0.385, 0.07],
  dome: [0.5, 0.33], domeR: 0.53,
};

const VERT = `
attribute vec2 aPos; varying vec2 vUv;
void main(){ vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.,1.); }`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uBase, uBlink, uTalk;
uniform float uA, uPad;
uniform float uRoll, uYaw, uPitch, uMouth, uBlinkL, uBlinkR, uHelmet, uBreath, uDebug;
uniform vec2 uShift;
uniform float uBodyRoll, uBodyX, uBob, uZoom;
uniform vec2 uEyeL, uEyeR, uEyeRad, uMouthC, uMouthRad, uNose, uNeck, uRing, uRingRad, uDome;
uniform float uDomeR;

float headWeight(vec2 s){
  float wy = 1.0 - smoothstep(0.47, 0.63, s.y);
  float dx = abs(s.x - uNeck.x);
  float wx = 1.0 - smoothstep(0.33, 0.38, dx) * smoothstep(0.42, 0.50, s.y);
  return wy * wx;
}
vec2 disp(vec2 s){
  float w = headWeight(s);
  vec2 r = s - uNeck;
  float c = cos(uRoll), sn = sin(uRoll);
  vec2 rot = vec2(c*r.x - sn*r.y, sn*r.x + c*r.y);
  vec2 dn = s - uNose;
  float depth = 0.35 + 0.65*exp(-dot(dn,dn)/(0.17*0.17));
  // turning also squeezes the far side of the face a little
  float squeeze = -uYaw*0.10*dn.x*abs(dn.x)*2.0;
  return w*(rot - r + vec2(uYaw*0.11*depth + squeeze, uPitch*0.085*depth) + uShift);
}
float ell(vec2 s, vec2 c, vec2 rad){
  return 1.0 - smoothstep(0.55, 1.0, length((s-c)/rad));
}
vec4 keyed(vec3 c){
  float spill = max(0.0, min(c.r, c.b) - c.g);
  float a = 1.0 - smoothstep(0.04, 0.28, spill);
  c.r -= spill; c.b -= spill;
  return vec4(c*a, a);
}
vec4 over(vec4 top, vec4 bot){ return top + bot*(1.0-top.a); }

void main(){
  vec2 p = vec2(vUv.x*uA, vUv.y*(1.0+uPad) - uPad);
  // breathing: the whole figure swells a touch from the bottom edge
  // whole figure: lean and sway about a point below the frame, zoom from the bottom edge
  vec2 P = vec2(0.5*uA, 1.35);
  vec2 v = p - P; float bc = cos(uBodyRoll), bs = sin(uBodyRoll);
  p = P + vec2(bc*v.x + bs*v.y, -bs*v.x + bc*v.y);
  vec2 foot = vec2(0.5*uA, 1.0);
  p = foot + (p - foot)/uZoom;
  p.y -= 0.07; // the art runs past the bottom edge so a lean never shows where it ends
  float up = clamp(1.0 - p.y, 0.0, 1.4);
  float chest = exp(-pow((p.x-0.5*uA)/0.38, 2.0))*smoothstep(0.55, 0.85, p.y);
  p.x -= uBodyX*up + uYaw*0.03*chest;
  vec2 q = p; q.y = 1.0 - (1.0-p.y)/(1.0 + 0.008*uBreath + uBob);
  p = q;
  vec2 s = q - disp(q); s = q - disp(s); s = q - disp(s);
  vec2 uv = vec2(s.x/uA, s.y);

  vec4 bear = vec4(0.0);
  float mEyeL = ell(s, uEyeL, uEyeRad), mEyeR = ell(s, uEyeR, uEyeRad), mMouth = ell(s, uMouthC, uMouthRad);
  if(uv.x>0.0 && uv.x<1.0 && uv.y>0.0 && uv.y<1.0){
    vec3 c = texture2D(uBase, uv).rgb;
    vec3 cb = texture2D(uBlink, uv).rgb;
    vec3 ct = texture2D(uTalk, uv).rgb;
    c = mix(c, cb, clamp(mEyeL*uBlinkL + mEyeR*uBlinkR, 0.0, 1.0));
    c = mix(c, ct, mMouth*uMouth);
    bear = keyed(c);
    if(uDebug>0.5){ bear.rgb = mix(bear.rgb, vec3(0.,1.,0.)*bear.a, 0.5*max(max(mEyeL,mEyeR),mMouth)); bear.rgb = mix(bear.rgb, vec3(1.,0.,0.)*bear.a, 0.4*headWeight(s)); }
  }

  vec4 col = bear;
  if(uHelmet > 0.001){
    vec2 hv = p - uDome;
    float d = length(hv)/uDomeR;
    float inside = 1.0 - smoothstep(0.985, 1.0, d);
    float e = length((p-uRing)/uRingRad);
    float clip = max(1.0 - smoothstep(uRing.y-0.01, uRing.y+0.005, p.y), 1.0 - smoothstep(0.9, 1.0, e));
    float g = inside*clip*uHelmet;
    // inside of the bowl, behind the bear
    vec4 back = vec4(vec3(0.04,0.06,0.10), 1.0)*0.30*g;
    back += vec4(0.55,0.70,0.90,1.0)*0.25*g*pow(smoothstep(0.55,1.0,d),3.0);
    // glass in front: rim light, edge line, two streak reflections
    float rim = pow(smoothstep(0.72, 1.0, d), 2.5);
    float ang = atan(hv.y, hv.x);
    float streak1 = exp(-pow((d-0.80)/0.045,2.0)) * smoothstep(0.55,0.0,abs(ang+2.45));
    float streak2 = exp(-pow((d-0.66)/0.02,2.0)) * smoothstep(0.30,0.0,abs(ang+2.55));
    float streak3 = exp(-pow((d-0.86)/0.02,2.0)) * smoothstep(0.35,0.0,abs(ang-0.55));
    float edge = smoothstep(0.955,0.985,d)*(1.0-smoothstep(0.99,1.0,d));
    float fa = clamp(0.05 + 0.40*rim + 0.55*streak1 + 0.35*streak2 + 0.25*streak3 + 0.5*edge, 0.0, 1.0)*g;
    vec4 front = vec4(vec3(0.86,0.93,1.0),1.0)*fa;
    col = over(front, over(bear, back));
  }
  gl_FragColor = col;
}`;

function loadTex(gl, unit, url) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 0, 255, 255]));
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      res();
    };
    img.onerror = () => rej(new Error('missing art: ' + url));
    img.src = url;
  });
}

export const NEUTRAL = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, mouth: 0, blinkL: 0, blinkR: 0, helmet: 0, live: 0 };

export async function createAvatar(canvas, { art = 'art/' } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  canvas.width = 1280; canvas.height = Math.round(720 * (1 + RIG.pad));
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  await Promise.all([loadTex(gl, 0, art + 'base.png'), loadTex(gl, 1, art + 'blink.png'), loadTex(gl, 2, art + 'talk.png')]);
  gl.uniform1i(U('uBase'), 0); gl.uniform1i(U('uBlink'), 1); gl.uniform1i(U('uTalk'), 2);
  const A = RIG.aspect, pt = (v) => [v[0] * A, v[1]];
  gl.uniform1f(U('uA'), A); gl.uniform1f(U('uPad'), RIG.pad);
  for (const [n, v] of [['uEyeL', pt(RIG.eyeL)], ['uEyeR', pt(RIG.eyeR)], ['uEyeRad', RIG.eyeRad], ['uMouthC', pt(RIG.mouth)],
    ['uMouthRad', RIG.mouthRad], ['uNose', pt(RIG.nose)], ['uNeck', pt(RIG.neck)], ['uRing', pt(RIG.ring)], ['uRingRad', RIG.ringRad], ['uDome', pt(RIG.dome)]]) {
    gl.uniform2f(U(n), v[0], v[1]);
  }
  gl.uniform1f(U('uDomeR'), RIG.domeR);

  const target = { ...NEUTRAL };
  const cur = { ...NEUTRAL };
  const body = { roll: 0, x: 0, bob: 0, zoom: 1.06 };
  let debug = 0, last = performance.now(), t = 0, nextBlink = 2, blinkT = -1;

  function frame(now) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; t += dt;
    // idle life when nothing is driving the face: slow sway and automatic blinks
    const idle = 1 - target.live;
    const want = { ...target };
    want.roll += idle * 0.035 * Math.sin(t * 0.7);
    want.yaw += idle * 0.12 * Math.sin(t * 0.43);
    want.pitch += idle * 0.06 * Math.sin(t * 0.61 + 1);
    if (idle > 0.5) {
      if (t > nextBlink) { blinkT = t; nextBlink = t + 2 + Math.random() * 4; }
      const b = blinkT < 0 ? 0 : Math.max(0, 1 - Math.abs((t - blinkT) / 0.09 - 1));
      want.blinkL = Math.max(want.blinkL, b); want.blinkR = Math.max(want.blinkR, b);
    }
    const ease = (k, rate) => { cur[k] += (want[k] - cur[k]) * (1 - Math.exp(-dt * rate)); };
    ease('yaw', 14); ease('pitch', 14); ease('roll', 14); ease('x', 14); ease('y', 14);
    ease('z', 10); ease('mouth', 28); ease('blinkL', 40); ease('blinkR', 40); ease('helmet', 9);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U('uRoll'), cur.roll); gl.uniform1f(U('uYaw'), cur.yaw); gl.uniform1f(U('uPitch'), cur.pitch);
    // the body trails the head, so a turn or a lean carries through the shoulders a beat later
    const follow = (k, to, rate) => { body[k] += (to - body[k]) * (1 - Math.exp(-dt * rate)); };
    follow('roll', Math.max(-0.07, Math.min(0.07, 0.22 * cur.roll + 0.05 * cur.yaw)) + idle * 0.012 * Math.sin(t * 0.5), 6);
    follow('x', 0.05 * cur.yaw + cur.x, 6);
    follow('bob', -0.03 * cur.pitch + cur.y + 0.014 * cur.mouth, 12);
    follow('zoom', 1.06 + Math.max(-0.03, Math.min(0.07, cur.z)), 6);
    gl.uniform2f(U('uShift'), 0, 0);
    gl.uniform1f(U('uBodyRoll'), body.roll); gl.uniform1f(U('uBodyX'), body.x);
    gl.uniform1f(U('uBob'), body.bob); gl.uniform1f(U('uZoom'), body.zoom);
    gl.uniform1f(U('uMouth'), cur.mouth); gl.uniform1f(U('uBlinkL'), cur.blinkL); gl.uniform1f(U('uBlinkR'), cur.blinkR);
    gl.uniform1f(U('uHelmet'), cur.helmet); gl.uniform1f(U('uBreath'), Math.sin(t * 1.6)); gl.uniform1f(U('uDebug'), debug);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    set(state) { for (const k in NEUTRAL) if (typeof state[k] === 'number' && isFinite(state[k])) target[k] = state[k]; },
    get current() { return cur; },
    setDebug(on) { debug = on ? 1 : 0; },
  };
}
