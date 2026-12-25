// The room: floor with reflections and pooled screen light, walls, ceiling, neon, the big screen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF_WIDTH } from './cabinets.js';
import { canvas, texture, carpet, neon, softDot, loadImage, drawCard, FONT, rng } from './art.js';

export const CEILING = 4.7;
export const FOG = new THREE.FogExp2(0x0a0516, 0.033);

const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const glowBox = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// Reflections on glossy black laminate and chrome come from a made-up room of coloured strips.
export function environment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: 0x07040f, side: THREE.BackSide })));
  const strip = (color, k, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: hdr(color, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  strip('#ff2d95', 5, 9, 0.6, -9, 2, 0);
  strip('#00e5ff', 5, 9, 0.6, 9, 1, 2);
  strip('#8a4bff', 3, 6, 1.2, 0, 2, -9);
  strip('#ffd9a0', 4, 3, 3, 0, 4.8, 0);
  strip('#ffffff', 2.5, 0.5, 6, 4, 2, 8);
  strip('#ffffff', 2.5, 0.5, 6, -5, 2, 7);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(s, 0.025).texture;
  pmrem.dispose();
  return map;
}

const floorVertex = /* glsl */`
  uniform mat4 texMatrix;
  varying vec3 vWorld; varying vec4 vRefl;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vRefl = texMatrix * w;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const floorFragment = /* glsl */`
  uniform sampler2D carpetMap, lightMap, shadeMap, reflectMap;
  uniform vec4 area; uniform float reflecting; uniform vec3 fogColor; uniform float fogDensity;
  varying vec3 vWorld; varying vec4 vRefl;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec2 p = vWorld.xz;
    float aisle = 1.0 - smoothstep(2.28, 2.30, abs(p.x));
    vec3 rug = texture2D(carpetMap, p / 2.6).rgb;
    float fleck = max(rug.r, max(rug.g, rug.b));
    // Polished stone down the middle, blacklight carpet where the machines stand.
    vec2 tile = fract(p / vec2(1.15, 1.15) + vec2(0.0, 0.5));
    float grout = 1.0 - step(0.008, tile.x) * step(0.008, tile.y) * step(tile.x, 0.992) * step(tile.y, 0.992);
    float grain = noise(p * 7.0) * noise(p * 23.0);
    vec3 stone = vec3(0.010, 0.008, 0.019) + vec3(0.016, 0.012, 0.028) * grain - grout * 0.006;
    vec3 albedo = mix(rug * 0.38, stone, aisle);
    vec2 lm = vec2((p.x - area.x) * area.z, 1.0 - (p.y - area.y) * area.w);
    vec3 pooled = texture2D(lightMap, lm).rgb;
    float shade = texture2D(shadeMap, lm).r;
    vec3 col = albedo * (0.55 + pooled * 9.0) + pooled * mix(0.10, 0.16, aisle);
    col += rug * smoothstep(0.12, 0.6, fleck) * 0.085 * (1.0 - aisle);
    col *= mix(0.25, 1.0, shade);
    if (reflecting > 0.5) {
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.07 + 0.75 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
      vec2 wob = vec2(noise(p * 3.1), noise(p * 3.7 + 9.0)) - 0.5;
      vec2 uv = vRefl.xy / vRefl.w + wob * mix(0.02, 0.006, aisle);
      float lod = mix(4.6, 0.7 + noise(p * 0.9) * 2.2 + grout * 2.0, aisle);
      vec3 r = textureLod(reflectMap, uv, lod).rgb * 0.5 + textureLod(reflectMap, uv + vec2(0.0, 0.006 * lod), lod + 1.0).rgb * 0.5;
      col += r * fres * mix(0.12, 1.0, aisle) * mix(0.4, 1.0, shade);
    }
    float d = length(vWorld - cameraPosition);
    col = mix(col, fogColor, 1.0 - exp(-fogDensity * fogDensity * d * d));
    gl_FragColor = vec4(col, 1.0);
  }`;

export function buildHall({ scene, plan, envMap, lowPower }) {
  const { zones, machines, endZ, startZ } = plan;
  const front = startZ + 2.6;
  const length = front - endZ, width = HALF_WIDTH * 2, midZ = (front + endZ) / 2;
  const floorGroup = new THREE.Group();
  const room = new THREE.Group();
  scene.add(floorGroup, room);
  const clickables = [];

  // ---- light that pools on the floor, and the dark under each machine
  const ppm = lowPower ? 26 : 42;
  const light = canvas(Math.round(width * ppm), Math.round(length * ppm));
  const shade = canvas(light.width, light.height);
  const lg = light.getContext('2d'), sg = shade.getContext('2d');
  const px = (x) => (x + HALF_WIDTH) * ppm, pz = (z) => (z - endZ) * ppm;
  const blob = (g, x, z, rx, rz, color, alpha) => {
    g.save();
    g.translate(px(x), pz(z));
    g.scale(rx * ppm, rz * ppm);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, color.replace('A', alpha));
    grad.addColorStop(0.55, color.replace('A', alpha * 0.4));
    grad.addColorStop(1, color.replace('A', 0));
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const rgba = (c) => `rgba(${c.clone().convertLinearToSRGB().toArray().map((v) => Math.round(v * 255)).join(',')},A)`;
  const lightTex = texture(light);
  function paintLight() {
    lg.globalCompositeOperation = 'source-over';
    lg.fillStyle = '#000';
    lg.fillRect(0, 0, light.width, light.height);
    lg.globalCompositeOperation = 'lighter';
    for (const m of machines) blob(lg, m.x + m.front.x * 0.85, m.z + m.front.z * 0.85, 1.2, 0.85, rgba(m.glow), 0.2);
    for (const z of zones) blob(lg, z.x, z.z0 + 0.9, 3.4, 1.0, rgba(new THREE.Color(z.color)), 0.16);
    for (let z = 1; z > endZ + 2; z -= 4.6) blob(lg, 0, z, 1.9, 1.9, 'rgba(150,120,255,A)', 0.14);
    blob(lg, 0, endZ + 1.4, 5, 3, 'rgba(255,60,170,A)', 0.2);
    // A projected emblem just inside the door.
    lg.save();
    lg.translate(px(0), pz(0.6));
    lg.strokeStyle = 'rgba(0,229,255,.34)';
    lg.shadowColor = '#00e5ff';
    lg.shadowBlur = 16;
    lg.lineWidth = 0.035 * ppm;
    for (const r of [1.25, 1.12]) { lg.beginPath(); lg.arc(0, 0, r * ppm, 0, Math.PI * 2); lg.stroke(); }
    lg.fillStyle = 'rgba(255,60,170,.42)';
    lg.shadowColor = '#ff2d95';
    lg.textAlign = 'center';
    lg.textBaseline = 'middle';
    lg.font = `800 ${0.46 * ppm}px ${FONT}`;
    lg.fillText('VIBE CODED', 0, -0.25 * ppm);
    lg.fillText('ARCADE', 0, 0.28 * ppm);
    lg.restore();
    lightTex.needsUpdate = true;
  }
  sg.fillStyle = '#fff';
  sg.fillRect(0, 0, shade.width, shade.height);
  for (const m of machines) blob(sg, m.x, m.z, 0.72, 0.66, 'rgba(0,0,0,A)', 0.95);
  for (const x of [-HALF_WIDTH, HALF_WIDTH]) {
    const grad = sg.createLinearGradient(px(x), 0, px(x - Math.sign(x) * 0.7), 0);
    grad.addColorStop(0, 'rgba(0,0,0,.8)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = grad;
    sg.fillRect(Math.min(px(x), px(x - Math.sign(x) * 0.7)), 0, 0.7 * ppm, shade.height);
  }
  paintLight();
  const shadeTex = new THREE.CanvasTexture(shade);

  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      carpetMap: { value: carpet() }, lightMap: { value: lightTex }, shadeMap: { value: shadeTex },
      reflectMap: { value: blank }, texMatrix: { value: new THREE.Matrix4() }, reflecting: { value: 0 },
      area: { value: new THREE.Vector4(-HALF_WIDTH, endZ, 1 / width, 1 / length) },
      fogColor: { value: FOG.color }, fogDensity: { value: FOG.density },
    },
    vertexShader: floorVertex, fragmentShader: floorFragment,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), floorMat);
  floor.position.z = midZ;
  floorGroup.add(floor);

  // ---- walls and ceiling
  const panels = canvas(256, 512);
  {
    const g = panels.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#07040f');
    grad.addColorStop(1, '#180f2e');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = 'rgba(255,255,255,.035)';
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 2, 512);
    g.fillRect(0, 380, 256, 3);
    const r = rng(9);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(160,120,255,${r() * 0.07})`; g.fillRect(r() * 256, r() * 512, 2, 2); }
  }
  const wall = (w, x, z, ry) => {
    const t = texture(panels, { repeat: true });
    t.repeat.set(w / 2.4, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, CEILING), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(x, CEILING / 2, z);
    m.rotation.y = ry;
    room.add(m);
  };
  wall(length, -HALF_WIDTH, midZ, Math.PI / 2);
  wall(length, HALF_WIDTH, midZ, -Math.PI / 2);
  wall(width, 0, endZ, 0);
  wall(width, 0, front, Math.PI);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05030b }));
  ceiling.position.set(0, CEILING, midZ);
  room.add(ceiling);
  const beams = [];
  for (let z = front - 1.5; z > endZ; z -= 3.1) beams.push(glowBox(width, 0.16, 0.18, 0, CEILING - 0.08, z));
  for (const x of [-4.2, 4.2]) beams.push(glowBox(0.22, 0.22, length, x, CEILING - 0.11, midZ));
  room.add(new THREE.Mesh(mergeGeometries(beams), new THREE.MeshStandardMaterial({ color: 0x17121f, metalness: 0.8, roughness: 0.4, envMap })));

  // ---- neon lines: along the walls, the ceiling and the edges of the aisle
  const strips = new Map();
  const strip = (color, k, g) => {
    const key = `${color}|${k}`;
    if (!strips.has(key)) strips.set(key, { color, k, list: [] });
    strips.get(key).list.push(g);
  };
  for (const [x, color] of [[-HALF_WIDTH + 0.02, '#ff2d95'], [HALF_WIDTH - 0.02, '#00e5ff']]) {
    strip(color, 3, glowBox(0.025, 0.03, length, x, 3.55, midZ));
    strip(color, 1.6, glowBox(0.025, 0.02, length, x, 3.43, midZ));
    strip('#8a4bff', 2.2, glowBox(0.025, 0.03, length, x, 0.12, midZ));
    for (let z = front - 2.2; z > endZ + 1; z -= 4.8) strip('#8a4bff', 1.4, glowBox(0.025, 3.3, 0.025, x, 1.75, z));
  }
  for (const x of [-2.3, 2.3]) strip(x < 0 ? '#ff2d95' : '#00e5ff', 2.4, glowBox(0.035, 0.008, length - 3.4, x, 0.004, midZ - 0.6));
  for (let z = front - 3.05; z > endZ + 1; z -= 3.1) {
    for (const x of [-6, 6]) strip('#b9a8ff', 2.6, glowBox(0.06, 0.04, 1.7, x, CEILING - 0.03, z));
  }
  for (const x of [-2.6, 2.6]) strip(x < 0 ? '#ff2d95' : '#00e5ff', 2, glowBox(0.03, 0.03, length, x, CEILING - 0.2, midZ));
  for (const { color, k, list } of strips.values()) {
    room.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshBasicMaterial({ color: hdr(color, k) })));
  }

  // ---- signs
  const sign = (tex, w, h, x, y, z, ry = 0, k = 1.7) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: tex, color: new THREE.Color(k, k, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    room.add(m);
    return m;
  };
  const wires = [], signs = [];
  for (const z of zones) {
    const tex = texture(neon(z.name.toUpperCase(), z.color, { sub: `${z.games.length} machine${z.games.length > 1 ? 's' : ''}` }));
    const at = z.z0 + 0.55;
    signs.push(sign(tex, 3.3, 0.825, z.x, 3.05, at), sign(tex, 3.3, 0.825, z.x, 3.05, at - 0.04, Math.PI));
    for (const dx of [-1.3, 1.3]) wires.push(glowBox(0.008, CEILING - 3.4, 0.008, z.x + dx, (CEILING + 3.4) / 2, at - 0.02));
  }
  room.add(new THREE.Mesh(mergeGeometries(wires), new THREE.MeshBasicMaterial({ color: 0x2a2438 })));
  sign(texture(neon('VIBE CODED SLOPWARE', '#ff2d95', { w: 1600, h: 220, size: 160 })), 8.4, 1.155, 0, 4.02, endZ + 0.05, 0, 1.9);
  sign(texture(neon('FREE PLAY  •  NO QUARTERS', '#00e5ff', { w: 1600, h: 220, size: 120 })), 6.4, 0.88, 0, 3.5, front - 0.05, Math.PI);

  // ---- posters by the door, each a way out
  const poster = (title, lines, color, href, x, z, ry) => {
    const c = canvas(512, 720);
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 720);
    grad.addColorStop(0, '#12082a');
    grad.addColorStop(1, '#05020c');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 720);
    g.strokeStyle = color;
    g.lineWidth = 10;
    g.shadowColor = color;
    g.shadowBlur = 24;
    g.strokeRect(20, 20, 472, 680);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.font = `800 92px ${FONT}`;
    title.forEach((t, i) => g.fillText(t, 256, 170 + i * 100));
    g.shadowBlur = 0;
    g.fillStyle = '#fff';
    g.font = `600 36px ${FONT}`;
    lines.forEach((t, i) => g.fillText(t, 256, 440 + i * 50));
    g.fillStyle = color;
    g.fillRect(96, 610, 320, 58);
    g.fillStyle = '#0a0418';
    g.font = `800 32px ${FONT}`;
    g.fillText('TAP TO VISIT  ▶', 256, 650);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.76), new THREE.MeshBasicMaterial({ map: texture(c), color: new THREE.Color(1.15, 1.15, 1.15) }));
    m.position.set(x, 1.85, z);
    m.rotation.y = ry;
    room.add(m);
    clickables.push({ mesh: m, href, label: title.join(' ') });
  };
  poster(['AI', 'TRAINING'], ['Build your own.', 'Small projects', 'and big ones.'], '#ffe66d', '/ai-training/', -HALF_WIDTH + 0.03, 1.2, Math.PI / 2);
  poster(['CROWD', 'SLOP'], ['Suggest the next', 'machine and vote', 'for your favourite.'], '#2de2e6', '/crowd/', HALF_WIDTH - 0.03, 1.2, -Math.PI / 2);
  poster(['SLOP', 'CHANNEL'], ['Trailers, devlogs', 'and footage of', 'things working.'], '#ff2d95', 'https://www.youtube.com/@vibecodedslopware', -HALF_WIDTH + 0.03, 4.0, Math.PI / 2);
  poster(['SLOP', 'BUCKET'], ['Every line of code', 'behind this site,', 'still warm.'], '#3dff8f', 'https://github.com/TimIam/vibecodedslopware', HALF_WIDTH - 0.03, 4.0, -Math.PI / 2);

  // ---- the big screen on the far wall, cycling through the floor
  const bigCanvas = canvas(1040, 600);
  const bigTex = texture(bigCanvas);
  const bigScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3), new THREE.MeshBasicMaterial({ map: bigTex, color: new THREE.Color(1.15, 1.15, 1.15) }));
  bigScreen.position.set(0, 1.82, endZ + 0.07);
  room.add(bigScreen);
  const frame = [[5.36, 0.06, 0, 3.35], [5.36, 0.06, 0, 0.29], [0.06, 3.12, -2.65, 1.82], [0.06, 3.12, 2.65, 1.82]]
    .map(([w, h, x, y]) => glowBox(w, h, 0.06, x, y, endZ + 0.08));
  room.add(new THREE.Mesh(mergeGeometries(frame), new THREE.MeshBasicMaterial({ color: hdr('#00e5ff', 2.6) })));
  const big = { machine: null, next: 0, order: [...machines].sort((a, b) => b.game.released - a.game.released) };
  async function showNext() {
    const list = big.order.filter((m) => m.game.shot);
    const m = (list.length ? list : big.order)[big.next++ % (list.length || big.order.length)];
    const img = m.game.shot ? await loadImage(m.game.shot) : null;
    const g = bigCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    // Keep the top of the picture, where the titles are; the caption gets its own band underneath.
    if (img) g.drawImage(img, 0, 0, img.width, img.width * (488 / 1040), 0, 0, 1040, 488);
    else drawCard(g, 1040, 488, m.game, m.icon);
    g.fillStyle = '#07031a';
    g.fillRect(0, 488, 1040, 112);
    g.fillStyle = '#ff2d95';
    g.fillRect(0, 488, 1040, 4);
    g.fillStyle = '#ffe66d';
    g.font = `700 30px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(m.game.isNew ? 'JUST PLUGGED IN' : 'NOW SHOWING', 36, 526);
    g.fillStyle = '#fff';
    g.font = `800 58px ${FONT}`;
    g.fillText(m.game.name.toUpperCase(), 36, 583, 968);
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let y = 0; y < 600; y += 4) g.fillRect(0, y, 1040, 1);
    big.machine = m;
    bigTex.needsUpdate = true;
  }
  clickables.push({ mesh: bigScreen, label: 'Now showing', machine: () => big.machine });

  // ---- stools in the aisle
  const stoolAt = machines.filter((m, i) => Math.abs(m.x) < 3.5 && i % 3 === 1);
  if (stoolAt.length) {
    const seat = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.155, 0.08, 24).translate(0, 0.62, 0),
      new THREE.MeshStandardMaterial({ color: 0x8c0f35, roughness: 0.3, metalness: 0.15, envMap }), stoolAt.length);
    const legs = new THREE.InstancedMesh(mergeGeometries([
      new THREE.CylinderGeometry(0.025, 0.03, 0.56, 12).translate(0, 0.3, 0),
      new THREE.CylinderGeometry(0.17, 0.19, 0.025, 24).translate(0, 0.014, 0),
      new THREE.TorusGeometry(0.11, 0.009, 8, 24).rotateX(Math.PI / 2).translate(0, 0.2, 0),
    ]), new THREE.MeshStandardMaterial({ color: 0xb8bccb, roughness: 0.18, metalness: 1, envMap }), stoolAt.length);
    const d = new THREE.Object3D();
    stoolAt.forEach((m, i) => {
      d.position.set(m.x + m.front.x * 0.8, 0, m.z + m.front.z * 0.8 + (i % 2 ? 0.06 : -0.04));
      d.updateMatrix();
      seat.setMatrixAt(i, d.matrix);
      legs.setMatrixAt(i, d.matrix);
    });
    room.add(seat, legs);
  }

  // ---- lamps and their beams over the aisle
  const lamps = [], cones = [], lenses = [];
  for (let z = 1; z > endZ + 2; z -= 4.6) {
    lamps.push(new THREE.CylinderGeometry(0.09, 0.24, 0.26, 20, 1, true).translate(0, CEILING - 0.42, z));
    lamps.push(glowBox(0.02, 0.32, 0.02, 0, CEILING - 0.14, z));
    lenses.push(new THREE.CircleGeometry(0.19, 24).rotateX(Math.PI / 2).translate(0, CEILING - 0.52, z));
    cones.push(new THREE.CylinderGeometry(0.2, 1.35, CEILING - 0.55, 32, 1, true).translate(0, (CEILING - 0.55) / 2, z));
  }
  room.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshStandardMaterial({ color: 0x1a1624, metalness: 0.9, roughness: 0.3, envMap, side: THREE.DoubleSide })));
  room.add(new THREE.Mesh(mergeGeometries(lenses), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.6), side: THREE.DoubleSide })));
  room.add(new THREE.Mesh(mergeGeometries(cones), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = -mv.xyz; vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 3.0);
        float fall = pow(clamp(vY / 4.15, 0.0, 1.0), 1.6);
        float near = smoothstep(0.4, 2.2, length(vV));
        gl_FragColor = vec4(vec3(0.62, 0.52, 1.0) * edge * fall * near * 0.085, 1.0);
      }`,
  })));

  // ---- dust in the light
  const count = lowPower ? 250 : 900;
  const r = rng(31);
  const dust = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) dust.set([(r() - 0.5) * width * 0.95, 0.2 + r() * 3.8, endZ + r() * length], i * 3);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: softDot(), size: 0.022, color: 0xbba8ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  room.add(motes);

  // ---- room light on the hardware
  scene.add(new THREE.HemisphereLight(0x9a88ff, 0x140a22, 0.9));
  const pink = new THREE.DirectionalLight(0xff3d9a, 1.0);
  pink.position.set(-4, 3, 2);
  const cyan = new THREE.DirectionalLight(0x35d8ff, 1.0);
  cyan.position.set(4, 3, -1);
  const key = new THREE.DirectionalLight(0xfff0e0, 0.5);
  key.position.set(0.5, 4, 5);
  scene.add(pink, cyan, key);

  let slide = 0;
  showNext();
  return {
    floorGroup, floorMat, clickables, paintLight, front,
    update(time, dt, eye) {
      for (const s of signs) s.material.opacity = THREE.MathUtils.clamp(1.4 - eye.distanceTo(s.position) / 14, 0.07, 1);
      motes.position.y = Math.sin(time * 0.15) * 0.18;
      motes.position.x = Math.sin(time * 0.07) * 0.3;
      slide += dt;
      if (slide > 6) { slide = 0; showNext(); }
    },
  };
}
