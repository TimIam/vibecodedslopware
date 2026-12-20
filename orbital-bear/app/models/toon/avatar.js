// Orbital Bear (toon) avatar renderer.
// One WebGL quad. The toon art is warped for head turn / tilt / nod and whole-body lean, the
// blink / talk / shout frames and one full-face expression frame are swapped in through hard-edged
// masks, and the helmet, AFK visor and reaction effects are drawn in the shader.
// Everything that depends on where things sit in the art lives in RIG below.

export const EXPRESSIONS = ['neutral', 'happy', 'angry', 'shocked', 'sad', 'smug'];
const BLINK_OK = [1, 0, 0, 1, 1, 0]; // expressions whose eyes can take the blink frame

export const RIG = {
  aspect: 1280 / 720,        // art width / height
  pad: 0.35,                 // empty space above the art (in art heights) for the helmet dome
  // positions are in art UV (0..1 across, 0..1 down); radii are in art heights
  eyeL: [0.415, 0.3125], eyeR: [0.584, 0.3125], eyeRad: [0.11, 0.10],
  mouth: [0.5, 0.56], mouthRad: [0.19, 0.13],
  face: [0.5, 0.40], faceRad: [0.36, 0.30],
  earL: [0.3125, 0.13], earR: [0.674, 0.13],
  nose: [0.5, 0.417],
  neck: [0.5, 0.66],         // pivot the head tilts around
  ring: [0.5, 0.685], ringRad: [0.44, 0.10],
  dome: [0.5, 0.33], domeR: 0.573,
};

const VERT = `
attribute vec2 aPos; varying vec2 vUv;
void main(){ vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.,1.); }`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uBase, uBlink, uTalk, uShout, uExA, uExB, uAfkTex;
uniform float uA, uPad, uTime;
uniform float uRoll, uYaw, uPitch, uMouth, uBlinkL, uBlinkR, uHelmet, uAfk, uBreath, uDebug;
uniform float uBodyRoll, uBodyX, uBob, uZoom, uSquash, uShake, uHeadPop;
uniform float uExMixA, uExMixB, uFx, uFxAmt;
uniform vec2 uEar;
uniform vec2 uEyeL, uEyeR, uEyeRad, uMouthC, uMouthRad, uFaceC, uFaceRad, uEarL, uEarR, uNose, uNeck, uRing, uRingRad, uDome;
uniform float uDomeR;

float headWeight(vec2 s){
  float wy = 1.0 - smoothstep(0.52, 0.68, s.y);
  float dx = abs(s.x - uNeck.x);
  float wx = 1.0 - smoothstep(0.40, 0.44, dx) * smoothstep(0.50, 0.56, s.y);
  return wy * wx;
}
vec2 disp(vec2 s){
  float w = headWeight(s);
  vec2 r = s - uNeck;
  float c = cos(uRoll), sn = sin(uRoll);
  vec2 rot = vec2(c*r.x - sn*r.y, sn*r.x + c*r.y);
  vec2 dn = s - uNose;
  float depth = 0.35 + 0.65*exp(-dot(dn,dn)/(0.2*0.2));
  float squeeze = -uYaw*0.10*dn.x*abs(dn.x)*2.0;
  vec2 d = w*(rot - r + vec2(uYaw*0.11*depth + squeeze, uPitch*0.085*depth) + r*uHeadPop);
  // ears lag behind the head and wobble
  vec2 el = s - uEarL, er = s - uEarR;
  float ew = exp(-dot(el,el)/(0.11*0.11)) + exp(-dot(er,er)/(0.11*0.11));
  return d + ew*uEar;
}
float ell(vec2 s, vec2 c, vec2 rad){
  return 1.0 - smoothstep(0.82, 1.0, length((s-c)/rad));
}
vec4 over(vec4 top, vec4 bot){ return top + bot*(1.0-top.a); }
float sdBox(vec2 p, vec2 b, float r){ vec2 d = abs(p)-b+r; return length(max(d,0.0)) + min(max(d.x,d.y),0.0) - r; }
// flat sticker with a dark outline, from a signed distance in "sticker units"
vec4 sticker(float d, vec3 col, float px){
  float fill = 1.0 - smoothstep(-px, px, d);
  float line = 1.0 - smoothstep(-px, px, d - 0.16);
  vec3 c = mix(vec3(0.16,0.08,0.05), col, fill);
  return vec4(c*line, line);
}
float star(vec2 l){ return pow(abs(l.x),0.55) + pow(abs(l.y),0.55) - 1.0; }

void main(){
  vec2 p = vec2(vUv.x*uA, vUv.y*(1.0+uPad) - uPad);
  // whole figure: lean and sway about a point below the frame, zoom and squash from the bottom edge
  vec2 P = vec2(0.5*uA, 1.35);
  vec2 v = p - P; float bc = cos(uBodyRoll), bs = sin(uBodyRoll);
  p = P + vec2(bc*v.x + bs*v.y, -bs*v.x + bc*v.y);
  vec2 foot = vec2(0.5*uA, 1.0);
  p = foot + (p - foot)/uZoom;
  p.y -= 0.07; // the art runs past the bottom edge so a lean never shows where it ends
  p.x = foot.x + (p.x - foot.x)/(1.0 - 0.45*uSquash) - uShake;
  float up = clamp(1.0 - p.y, 0.0, 1.4);
  float chest = exp(-pow((p.x-0.5*uA)/0.38, 2.0))*smoothstep(0.6, 0.9, p.y);
  p.x -= uBodyX*up + uYaw*0.03*chest;
  vec2 q = p; q.y = 1.0 - (1.0-p.y)/(1.0 + 0.008*uBreath + uBob + uSquash);
  p = q;
  vec2 s = q - disp(q); s = q - disp(s); s = q - disp(s);
  vec2 uv = vec2(s.x/uA, s.y);

  vec4 bear = vec4(0.0);
  float mEyeL = ell(s, uEyeL, uEyeRad), mEyeR = ell(s, uEyeR, uEyeRad);
  float mMouth = ell(s, uMouthC, uMouthRad), mFace = ell(s, uFaceC, uFaceRad);
  if(uv.x>0.0 && uv.x<1.0 && uv.y>0.0 && uv.y<1.0){
    vec3 b0 = texture2D(uBase, uv).rgb;
    vec3 c = b0;
    c = mix(c, texture2D(uExB, uv).rgb, mFace*uExMixB);
    c = mix(c, texture2D(uExA, uv).rgb, mFace*uExMixA);
    c = mix(c, texture2D(uBlink, uv).rgb, clamp(mEyeL*uBlinkL + mEyeR*uBlinkR, 0.0, 1.0));
    float shout = smoothstep(0.66, 0.76, uMouth);
    float talk = smoothstep(0.12, 0.22, uMouth)*(1.0-shout);
    c = mix(c, texture2D(uTalk, uv).rgb, mMouth*talk);
    c = mix(c, texture2D(uShout, uv).rgb, mMouth*shout);
    // the outline never changes between frames, so the cut-out comes from the base frame alone;
    // that keeps pink tongues and blush from being keyed out with the magenta
    float spill0 = max(0.0, min(b0.r, b0.b) - b0.g);
    float a = 1.0 - smoothstep(0.04, 0.28, spill0);
    float spill = max(0.0, min(c.r, c.b) - c.g)*(1.0-a);
    c.r -= spill; c.b -= spill;
    bear = vec4(c*a, a);
    if(uDebug>0.5){ bear.rgb = mix(bear.rgb, vec3(0.,1.,0.)*bear.a, 0.4*max(max(mEyeL,mEyeR),mMouth)); bear.rgb = mix(bear.rgb, vec3(0.,0.,1.)*bear.a, 0.25*mFace); bear.rgb = mix(bear.rgb, vec3(1.,0.,0.)*bear.a, 0.3*headWeight(s)); }
  }

  vec4 col = bear;
  float helm = max(uHelmet, uAfk);
  if(helm > 0.001){
    vec2 hv = p - uDome;
    float d = length(hv)/uDomeR;
    float inside = 1.0 - smoothstep(0.985, 1.0, d);
    float e = length((p-uRing)/uRingRad);
    float clip = max(1.0 - smoothstep(uRing.y-0.01, uRing.y+0.005, p.y), 1.0 - smoothstep(0.9, 1.0, e));
    float g = inside*clip*helm;
    vec4 back = vec4(vec3(0.04,0.06,0.10), 1.0)*0.30*g;
    back += vec4(0.55,0.70,0.90,1.0)*0.25*g*pow(smoothstep(0.55,1.0,d),3.0);
    col = over(bear, back);
    // AFK: the gold sun visor comes down over the face
    if(uAfk > 0.001){
      float drop = smoothstep(0.0, 0.08, (uAfk*2.3 - 1.15) - hv.y/uDomeR);
      vec3 gold = mix(vec3(0.55,0.30,0.05), vec3(1.0,0.80,0.25), smoothstep(0.9, -0.7, hv.y/uDomeR + 0.5*hv.x/uDomeR));
      gold += vec3(1.0,0.95,0.7)*0.35*exp(-pow((hv.x/uDomeR*0.7 + hv.y/uDomeR + 0.55 - 0.25*sin(uTime*0.6))/0.10, 2.0));
      gold *= 1.0 - 0.45*pow(d, 4.0);
      vec2 tuv = vec2(0.5 + hv.x/(uDomeR*1.5), 0.5 + (hv.y + 0.02*sin(uTime*1.3))/(uDomeR*0.75));
      float txt = (tuv.x>0.0 && tuv.x<1.0 && tuv.y>0.0 && tuv.y<1.0) ? texture2D(uAfkTex, tuv).a : 0.0;
      gold = mix(gold, vec3(0.22,0.10,0.02), txt*0.85);
      float va = drop*inside*clip;
      col = over(vec4(gold*va, va), col);
    }
    float rim = pow(smoothstep(0.72, 1.0, d), 2.5);
    float ang = atan(hv.y, hv.x);
    float streak1 = exp(-pow((d-0.80)/0.045,2.0)) * smoothstep(0.55,0.0,abs(ang+2.45));
    float streak2 = exp(-pow((d-0.66)/0.02,2.0)) * smoothstep(0.30,0.0,abs(ang+2.55));
    float streak3 = exp(-pow((d-0.86)/0.02,2.0)) * smoothstep(0.35,0.0,abs(ang-0.55));
    float edge = smoothstep(0.955,0.985,d)*(1.0-smoothstep(0.99,1.0,d));
    float fa = clamp(0.05 + 0.40*rim + 0.55*streak1 + 0.35*streak2 + 0.25*streak3 + 0.5*edge, 0.0, 1.0)*g;
    col = over(vec4(vec3(0.86,0.93,1.0),1.0)*fa, col);
  }

  // reaction stickers, pinned near the head and riding its turn a little
  if(uFxAmt > 0.001){
    vec2 hp = p - vec2(uYaw*0.05, uPitch*0.03);
    float cx = 0.5*uA, pxs = 0.06;
    vec4 fx = vec4(0.0);
    if(uFx < 1.5){ // happy: twinkling sparkles
      for(int i=0;i<4;i++){
        float fi = float(i);
        vec2 c = vec2(cx + (mod(fi,2.0)*2.0-1.0)*(0.50 + 0.07*fi), 0.02 + 0.17*fi);
        float tw = 0.5 + 0.5*sin(uTime*5.0 + fi*1.9);
        float sz = 0.055*(0.5 + 0.7*tw);
        fx = over(sticker(star((hp-c)/sz), vec3(1.0,0.92,0.35), pxs), fx);
      }
    } else if(uFx < 2.5){ // angry: throbbing vein mark
      float sz = 0.062*(1.0 + 0.14*sin(uTime*11.0));
      vec2 l = (hp - vec2(cx + 0.21, 0.085))/sz;
      // four arcs that bow in toward the centre, one per corner
      float d = abs(length(abs(l) - vec2(1.05)) - 0.78) - 0.19;
      d = max(d, sdBox(l, vec2(1.0), 0.1));
      fx = sticker(d, vec3(0.93,0.12,0.10), pxs);
    } else if(uFx < 3.5 || (uFx > 3.5 && uFx < 4.5)){ // shocked / sad: sweat drop sliding down the temple
      float slide = fract(uTime*0.55);
      float sz = 0.05;
      vec2 l = (hp - vec2(cx - 0.47, 0.02 + 0.16*slide))/sz;
      float wdt = max(0.05, 1.0 + min(l.y, 0.0)*0.42);
      float d = length(vec2(l.x/wdt, max(l.y, 0.0))) - 1.0;
      d = max(d, -l.y - 2.3);
      vec4 st = sticker(d, vec3(0.55,0.83,1.0), pxs);
      float hi = 1.0 - smoothstep(0.0, 0.3, length(l - vec2(-0.35, 0.25)) - 0.22);
      st.rgb = mix(st.rgb, vec3(1.0)*st.a, hi*step(d, -0.1));
      fx = st*(1.0 - smoothstep(0.8, 1.0, slide));
    } else { // smug: one glint by the eye
      float tw = pow(max(0.0, sin(uTime*2.2)), 6.0);
      float sz = 0.02 + 0.07*tw;
      fx = sticker(star((hp - vec2(cx + 0.47, 0.26))/sz), vec3(1.0,1.0,0.9), pxs);
    }
    col = over(fx*uFxAmt, col);
  }
  gl_FragColor = col;
}`;

function makeTex(gl) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 0, 255, 255]));
  return tex;
}
function fillTex(gl, tex, source) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
function loadTex(gl, url) {
  const tex = makeTex(gl);
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { fillTex(gl, tex, img); res(tex); };
    img.onerror = () => rej(new Error('missing art: ' + url));
    img.src = url;
  });
}

export const NEUTRAL = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, mouth: 0, blinkL: 0, blinkR: 0, helmet: 0, afk: 0, expr: 0, live: 0 };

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
  const uniforms = {};
  const U = (n) => (uniforms[n] ??= gl.getUniformLocation(prog, n));

  const [base, blink, talk, shout, ...exTex] = await Promise.all(
    ['base', 'blink', 'talk', 'shout', 'happy', 'angry', 'shocked', 'sad', 'smug'].map((n) => loadTex(gl, art + n + '.png')));
  const expr = [base, ...exTex]; // index = expression id
  // the word on the AFK visor
  const tc = document.createElement('canvas'); tc.width = 512; tc.height = 256;
  const tx = tc.getContext('2d');
  tx.font = '900 190px system-ui, "Segoe UI", sans-serif'; tx.textAlign = 'center'; tx.textBaseline = 'middle';
  tx.fillStyle = '#fff'; tx.fillText('AFK', 256, 138);
  const afkTex = makeTex(gl); fillTex(gl, afkTex, tc);

  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  [base, blink, talk, shout, base, base, afkTex].forEach((t, i) => bind(i, t));
  ['uBase', 'uBlink', 'uTalk', 'uShout', 'uExA', 'uExB', 'uAfkTex'].forEach((n, i) => gl.uniform1i(U(n), i));
  const A = RIG.aspect, pt = (v) => [v[0] * A, v[1]];
  gl.uniform1f(U('uA'), A); gl.uniform1f(U('uPad'), RIG.pad);
  for (const [n, v] of [['uEyeL', pt(RIG.eyeL)], ['uEyeR', pt(RIG.eyeR)], ['uEyeRad', RIG.eyeRad], ['uMouthC', pt(RIG.mouth)],
    ['uMouthRad', RIG.mouthRad], ['uFaceC', pt(RIG.face)], ['uFaceRad', RIG.faceRad], ['uEarL', pt(RIG.earL)], ['uEarR', pt(RIG.earR)],
    ['uNose', pt(RIG.nose)], ['uNeck', pt(RIG.neck)], ['uRing', pt(RIG.ring)], ['uRingRad', RIG.ringRad], ['uDome', pt(RIG.dome)]]) {
    gl.uniform2f(U(n), v[0], v[1]);
  }
  gl.uniform1f(U('uDomeR'), RIG.domeR);

  const target = { ...NEUTRAL };
  const cur = { ...NEUTRAL };
  const body = { roll: 0, x: 0, bob: 0, zoom: 1.06 };
  // springs: sq = whole-body squash/stretch, hp = head pop, ex/ey = ear wobble
  const sp = { sq: 0, sqV: 0, hp: 0, hpV: 0, ex: 0, exV: 0, ey: 0, eyV: 0 };
  let exA = 0, exB = 0, mixA = 0, mixB = 0, fxId = 1, fxAmt = 0;
  let debug = 0, last = performance.now(), t = 0, nextBlink = 2, blinkT = -1;

  function spring(k, to, stiff, damp, dt) {
    sp[k + 'V'] += (stiff * (to - sp[k]) - damp * sp[k + 'V']) * dt;
    sp[k] += sp[k + 'V'] * dt;
  }

  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
    // idle life when nothing is driving the face: slow sway and automatic blinks
    const idle = 1 - target.live;
    const want = { ...target };
    want.roll += idle * 0.035 * Math.sin(t * 0.7);
    want.yaw += idle * 0.12 * Math.sin(t * 0.43);
    want.pitch += idle * 0.06 * Math.sin(t * 0.61 + 1);
    if (idle > 0.5) {
      if (t > nextBlink) { blinkT = t; nextBlink = t + 2 + Math.random() * 4; }
      const b = blinkT >= 0 && t - blinkT < 0.13 ? 1 : 0;
      want.blinkL = Math.max(want.blinkL, b); want.blinkR = Math.max(want.blinkR, b);
    }
    const ease = (k, rate) => { cur[k] += (want[k] - cur[k]) * (1 - Math.exp(-dt * rate)); };
    ease('yaw', 14); ease('pitch', 14); ease('roll', 14); ease('x', 14); ease('y', 14); ease('z', 10);
    ease('mouth', 40); ease('helmet', 9); ease('afk', 7);
    // toon eyes snap shut; no half-lidded ghost frame
    cur.blinkL = want.blinkL > 0.5 ? 1 : 0; cur.blinkR = want.blinkR > 0.5 ? 1 : 0;

    // expression change: the old face fades in ~60 ms while the head pops and the body bounces
    const e = Math.max(0, Math.min(5, Math.round(target.expr) || 0));
    if (e !== exA) {
      exB = exA; mixB = mixA; exA = e; mixA = 0;
      bind(4, expr[exA]); bind(5, expr[exB]);
      sp.hpV += 2.6; sp.sqV += 1.1; sp.exV += (Math.random() - 0.5) * 2; sp.eyV -= 0.9;
    }
    const k = 1 - Math.exp(-dt * 34);
    mixA += ((exA ? 1 : 0) - mixA) * k; mixB += (0 - mixB) * k;
    if (exA) fxId = exA;
    fxAmt += ((exA ? 1 : 0) - fxAmt) * (1 - Math.exp(-dt * 12));
    cur.expr = exA;
    const blinkOK = BLINK_OK[exA] || mixA < 0.5 ? 1 : 0;

    // bounce with the voice, stretch tall on a shout
    const loud = cur.mouth, shout = Math.max(0, (loud - 0.6) / 0.4);
    spring('sq', 0.035 * loud + 0.07 * shout, 260, 13, dt);
    spring('hp', 0.04 * shout, 300, 16, dt);
    // ears chase the head's turn and tilt, overshoot, and settle
    spring('ex', cur.yaw * 0.05 + cur.roll * 0.06, 170, 9, dt);
    spring('ey', sp.sq * 0.25, 210, 10, dt);
    const earX = sp.ex - (cur.yaw * 0.05 + cur.roll * 0.06), earY = sp.sq * 0.25 - sp.ey;
    const angry = exA === 2 ? mixA : 0;
    const shake = angry * 0.006 * Math.sin(t * 58) + shout * 0.003 * Math.sin(t * 71);

    const follow = (key, to, rate) => { body[key] += (to - body[key]) * (1 - Math.exp(-dt * rate)); };
    follow('roll', Math.max(-0.07, Math.min(0.07, 0.22 * cur.roll + 0.05 * cur.yaw)) + idle * 0.012 * Math.sin(t * 0.5), 6);
    follow('x', 0.05 * cur.yaw + cur.x, 6);
    follow('bob', -0.03 * cur.pitch + cur.y, 12);
    follow('zoom', 1.06 + Math.max(-0.03, Math.min(0.07, cur.z)), 6);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const f = (n, v) => gl.uniform1f(U(n), v);
    f('uTime', t); f('uRoll', cur.roll); f('uYaw', cur.yaw); f('uPitch', cur.pitch);
    f('uMouth', cur.mouth); f('uBlinkL', cur.blinkL * blinkOK); f('uBlinkR', cur.blinkR * blinkOK);
    f('uHelmet', cur.helmet); f('uAfk', cur.afk); f('uBreath', Math.sin(t * 1.6)); f('uDebug', debug);
    f('uBodyRoll', body.roll); f('uBodyX', body.x); f('uBob', body.bob); f('uZoom', body.zoom);
    f('uSquash', Math.max(-0.08, Math.min(0.14, sp.sq))); f('uShake', shake); f('uHeadPop', Math.max(-0.06, Math.min(0.14, sp.hp)));
    f('uExMixA', mixA); f('uExMixB', mixB); f('uFx', fxId); f('uFxAmt', fxAmt * (1 - cur.afk));
    gl.uniform2f(U('uEar'), Math.max(-0.05, Math.min(0.05, earX)), Math.max(-0.04, Math.min(0.04, earY)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    set(state) { for (const key in NEUTRAL) if (typeof state[key] === 'number' && isFinite(state[key])) target[key] = state[key]; },
    get current() { return cur; },
    setDebug(on) { debug = on ? 1 : 0; },
  };
}
