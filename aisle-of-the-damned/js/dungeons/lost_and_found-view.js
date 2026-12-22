// How the Lost & Found looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
// The idea: there is no cave. The rock is cut away behind the walls and what is left are islands, heaps of lost things piled into
// cliffs, that crumble into dust underneath; over, under and between them is one starry nothing. Some of the cliffs are low, so from the ground
// you look out over it. All that stands still is stamped into a few big meshes with one material, so it can be full of things and still be cheap.
import * as THREE from 'three';
import { sample, gradient, sight } from '../cave.js';
import { rng } from '../rng.js';
import * as K from './lost_and_found-kit.js';
const { mat, make, C, DYES, WARM } = K, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const EDGE = 2.3;                                          // metres of heap behind a wall before the island ends
const wav = (x, z) => (Math.sin(x * 0.61 + Math.sin(z * 0.43) * 1.7) + Math.sin(z * 0.57 + Math.sin(x * 0.37 + 2) * 1.9) + Math.sin((x + z) * 0.31 + 1.3)) / 3;

// ------------------------------------------------------------------ where things go (the same for everyone with this seed)
const plans = new WeakMap();
function planOf(floor) {
  let p = plans.get(floor); if (p) return p; plans.set(floor, p = { floor, anchor: [] });
  const nearLink = (x, z) => floor.links.some(l => l.pts.some((q, i) => { if (!i) return false; const a = l.pts[i - 1], dx = q[0] - a[0], dz = q[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < l.w / 2 + 2.2; }));
  // each room's best wall: the one that faces the cameras (they look north-west), solid enough behind, no hall through it
  for (const n of floor.rooms) {
    let best = null;
    for (let i = 0; i < 25; i++) {
      const a = -Math.PI * 0.75 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.14, c = Math.cos(a), s = Math.sin(a); let d = n.r * 0.3; while (d < n.r + 5 && sample(floor, floor.rock, n.cx + c * d, n.cz + s * d) > 0) d += 0.2;
      const x = n.cx + c * d, z = n.cz + s * d, deep = -Math.max(sample(floor, floor.rock, x + c * 1.6, z + s * 1.6), sample(floor, floor.rock, x + c * 3, z + s * 3)), score = Math.min(deep, 1.8) * 2 - Math.abs(a + Math.PI * 0.75) - (nearLink(x, z) ? 5 : 0) - (sample(floor, floor.pit, x, z) < 1 ? 1.5 : 0);
      if (!best || score > best.score) { const g = gradient(floor, floor.rock, x, z, 1.2); best = { x, z, gx: g[0] || -c, gz: g[1] || -s, rot: Math.atan2(g[0] || -c, g[1] || -s), score, room: n }; }
    }
    p.anchor[n.i] = best;
  }
  const boss = p.anchor[floor.rooms.length - 1], gulfs = floor.rooms.filter(n => n.type === 'gulf'), o1 = (floor.seed % 97) * 3.1;
  /** How high the heaps are here, 1 = the usual 4.2 m. */
  p.high = (x, z) => {
    let h = 1 + 0.24 * wav(x * 1.4 + o1, z * 1.4), open = step(0.02, 0.34, wav(x * 0.62 + 40, z * 0.62 + o1) + (gulfs.some(n => Math.hypot(x - n.cx, z - n.cz) < n.r + 4) ? 0.32 : 0)); h = lerp(h, 0.3, open);
    for (const a of p.anchor) { const d = Math.hypot(x - a.x, z - a.z); if (d < 8) h = lerp(a === boss ? 0.95 : 1.05, h, step(3, 8, d)); }
    const bx = x - boss.x, bz = z - boss.z, side = Math.abs(bx * boss.gz - bz * boss.gx), back = -(bx * boss.gx + bz * boss.gz);       // the boss's mountain: two shoulders with the lantern between
    if (back > -9) h = Math.max(h, 1 + 1.25 * step(2.6, 6.5, side) * step(15, 9, side));
    return h;
  };
  return p;
}
// how far the heap leans at a height: a belly at the foot, back toward the top
const lean = (x, y, z) => 0.1 + 0.16 * wav(x * 3.1 + y * 2, z * 3.1) - 0.62 * y * y + 0.1 * Math.sin(y * 9 + x * 1.3 + z * 1.7) * (1 - y);

// ------------------------------------------------------------------ materials
const PARS = `varying vec4 vM;
#ifdef attribute
 attribute vec4 aM;
#endif
`;
const FINISH = `roughnessFactor = clamp(vM.x * (0.75 + 0.25 * roughnessFactor), 0.08, 1.0); metalnessFactor = vM.y; totalEmissiveRadiance += diffuseColor.rgb * vM.z * GLOW;`;
const RIM = `float rm = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.85, 0.6, 1.25) * rm * 0.55;`;
const DUST = `float du = smoothstep(-1.6, -7.2, vCave.y); if (du > 0.0) { vec2 dq = vCave.xz + vCave.y * vec2(0.63, 0.81); if (caveNoise(dq * 5.0) * 0.6 + caveNoise(dq * 13.0) * 0.4 < du * 1.1 - 0.05) discard; diffuseColor.rgb *= 1.0 - du * 0.5; }`;
// the depth of a heap, between the things that stick out of it: more things, too far in to make out
const PILE = `vec3 pile(vec2 p, vec2 w) {      // cases, trunks and books in crooked rows
  p.y += (caveNoise(vec2(p.x * 0.45, 3.0)) - 0.5) * 1.3; float ry = p.y / 0.40, row = floor(ry), fy = ry - row, rx = p.x / 1.15 + caveHash(vec2(row, 7.0)) * 9.0, ci = floor(rx), fx = rx - ci, cut = 0.35 + 0.3 * caveHash(vec2(ci, row)), side = step(cut, fx), ww = side > 0.5 ? 1.0 - cut : cut, u = side > 0.5 ? (fx - cut) / ww : fx / ww, h = caveHash(vec2(ci * 2.0 + side, row + 50.0)), h2 = caveHash(vec2(ci * 2.0 + side, row + 90.0));
  float top = 0.86 + 0.14 * h2, m = min(min(u, 1.0 - u) * ww * 1.15, min(fy, top - fy) * 0.40), e = smoothstep(0.0, 0.055, m); vec3 k = h < 0.3 ? vec3(0.115, 0.075, 0.235) : h < 0.55 ? vec3(0.235, 0.090, 0.160) : h < 0.75 ? vec3(0.065, 0.100, 0.200) : h < 0.9 ? vec3(0.17, 0.13, 0.27) : vec3(0.31, 0.17, 0.085);
  float strap = smoothstep(0.05, 0.035, min(abs(u - 0.24), abs(u - 0.76)) * ww * 1.15), clasp = strap * step(abs(fy - top * 0.62), 0.10), pages = step(0.7, h2) * step(0.12, fy) * step(fy, top - 0.12) * step(0.12, u); k = mix(k * (0.8 + 0.4 * h2), vec3(0.13, 0.060, 0.050), strap * step(h2, 0.7)); k = mix(k, vec3(0.62, 0.38, 0.14), clasp * step(h2, 0.7)); k = mix(k, vec3(0.40, 0.33, 0.30) * (0.7 + 0.3 * fract(fy * 9.0)), pages * 0.8);
  return k * mix(0.22, 1.0, e) * (0.75 + 0.35 * fy); }
`;
// what would stand between the third-person camera and the hero thins out
const NEAR = `if (!isOrthographic && distance(cameraPosition.xz, uHero.xy) > 0.6) { float nd = length(vViewPosition); if (nd < 3.0 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) > (nd - 1.5) / 1.5) discard; }\n`;
const lost = (ctx, key, o = {}, params = {}) => ctx.material({ surface: 'srfw_canvas', key: 'laf-' + key, cut: o.cut, uniforms: o.uniforms, pars: PARS + (o.pars || ''), vertex: 'vM = aM;\n' + (o.vertex || ''), fragment: NEAR + (o.fragment || ''), emissive: FINISH.replace('GLOW', (o.glow ?? 2.2).toFixed(2)) + (o.emissive || ''), light: RIM + (o.light || '') }, params);

// a sky without a ground: from above layers of stars deep under the islands, from the ground a whole sphere of them
const SKY = /* glsl */`
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.3 + 3.0) * 0.15; }
  vec3 tone(float k) { return k < 0.6 ? vec3(0.85, 0.8, 1.0) : k < 0.85 ? vec3(1.0, 0.72, 0.8) : vec3(1.0, 0.83, 0.5); }
  vec3 cellStars(vec2 p, float r, float t) { vec2 i = floor(p), f = fract(p); vec3 o = vec3(0.0); float a = h2(i), b = h2(i + 31.7), k = h2(i + 77.1); if (k > 0.55) return o; vec2 d = f - 0.2 - 0.6 * vec2(a, b); float s = r * (0.35 + b), l = length(d);
    float g = smoothstep(s, 0.0, l); g = g * g; float cr = a > 0.8 ? smoothstep(s * 0.22, 0.0, abs(d.x)) * smoothstep(s * 3.0, 0.0, abs(d.y)) + smoothstep(s * 0.22, 0.0, abs(d.y)) * smoothstep(s * 3.0, 0.0, abs(d.x)) : 0.0; return tone(b) * (g + cr * 0.5) * (0.65 + 0.35 * sin(t * (0.6 + a * 1.6) + b * 40.0)); }
  vec3 domeStars(vec3 d, float s, float r, float t) { vec3 q = d * s, i = floor(q), o = vec3(0.0); vec3 h = h3(i); if (h.z > 0.5) return o; vec3 c = i + 0.25 + 0.5 * h; c = normalize(c) * s; float l = length(q - c); float g = smoothstep(r * (0.4 + h.x), 0.0, l); return tone(h.y) * g * g * (0.65 + 0.35 * sin(t * (0.5 + h.x * 1.8) + h.y * 40.0)); }
  vec3 dome(vec3 d, float t) {
    float ca = cos(t * 0.006), sa = sin(t * 0.006); vec3 r = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);
    float up = d.y, neb = (fb(r.xy * 2.3 + 3.0) + fb(r.yz * 2.3 + 9.0) + fb(r.zx * 2.3)) / 3.0, band = exp(-abs(up - 0.04 - 0.35 * (neb - 0.5)) * 5.2);
    vec3 c = mix(vec3(0.012, 0.009, 0.045), vec3(0.016, 0.012, 0.062), smoothstep(-0.6, 0.9, up)); c += vec3(0.30, 0.10, 0.17) * band * (0.15 + neb * 1.5); c += vec3(0.42, 0.20, 0.16) * pow(band, 5.0) * 0.45; c += vec3(0.10, 0.045, 0.20) * smoothstep(0.44, 0.66, neb) * 1.7;
    c += domeStars(r, 26.0, 0.13, t) * 1.1 + domeStars(r.yzx, 60.0, 0.17, t) * 0.7 + domeStars(r.zxy, 13.0, 0.09, t) * 2.6;
    // the moon is somebody's watch
    vec3 m = normalize(vec3(-0.62, 0.40, -0.80)), mx = normalize(cross(vec3(0, 1, 0), m)), my = cross(m, mx); vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.155; float l = length(q), fr = step(0.0, dot(d, m)); if (fr > 0.5 && l < 5.0) { c += vec3(0.42, 0.20, 0.22) * exp(-max(l - 1.0, 0.0) * 1.5) * 0.55; float disc = smoothstep(1.0, 0.97, l); vec3 f = mix(vec3(0.95, 0.70, 0.50), vec3(0.62, 0.40, 0.50), fb(q * 1.6 + 4.0)) * (1.0 - 0.35 * l * l); float a = atan(q.x, q.y), tk = abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5) * l * 0.52; f *= 1.0 - 0.72 * smoothstep(0.035, 0.015, tk) * step(0.76, l) * step(l, 0.88); f *= 1.0 - 0.7 * smoothstep(0.03, 0.0, abs(l - 0.94));
      vec2 h = vec2(q.x * 0.5 + q.y * 0.866, q.y * 0.5 - q.x * 0.866), w = vec2(q.x * 0.94 - q.y * -0.34, q.y * 0.94 - q.x * 0.34); f *= 1.0 - 0.75 * max(smoothstep(0.045, 0.02, abs(h.y)) * step(0.0, h.x) * step(h.x, 0.5), smoothstep(0.035, 0.015, abs(w.x)) * step(0.0, w.y) * step(w.y, 0.72)); c = mix(c, f, disc); }
    return c; }
  vec3 deep(vec3 o, vec3 d, float t) { vec3 c = vec3(0.012, 0.009, 0.040);
    vec2 a = o.xz + d.xz * ((-34.0 - o.y) / d.y); float neb = fb(a / 17.0 + t * 0.008), n = fb(a / 7.0 - t * 0.012 + 5.0); c += mix(vec3(0.045, 0.022, 0.135), vec3(0.20, 0.062, 0.145), smoothstep(0.35, 0.7, n)) * smoothstep(0.36, 0.78, neb) * 1.9;
    c += cellStars((o.xz + d.xz * ((-40.0 - o.y) / d.y)) / 1.1 + t * 0.010, 0.05, t) * 0.8; c += cellStars((o.xz + d.xz * ((-22.0 - o.y) / d.y)) / 2.3 - t * 0.016 + 9.0, 0.045, t) * 1.5; c += cellStars((o.xz + d.xz * ((-11.0 - o.y) / d.y)) / 5.0 + t * 0.012 + 4.0, 0.035, t) * 2.4; return c; }`;
const skyU = { uT: { value: 0 } };
const nothing = ctx => ctx.keep(new THREE.ShaderMaterial({ uniforms: skyU, depthTest: false, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vO, vD; void main() { mat3 R = transpose(mat3(viewMatrix)); vec2 q = position.xy; if (isOrthographic) { vO = cameraPosition + R * vec3((q.x - projectionMatrix[3][0]) / projectionMatrix[0][0], (q.y - projectionMatrix[3][1]) / projectionMatrix[1][1], 0.0); vD = R * vec3(0, 0, -1); } else { vO = cameraPosition; vD = R * vec3(q.x / projectionMatrix[0][0], q.y / projectionMatrix[1][1], -1.0); } gl_Position = vec4(q, 0.5, 1.0); }`,
  fragmentShader: `uniform float uT; varying vec3 vO, vD; ${SKY} void main() { gl_FragColor = vec4(isOrthographic ? deep(vO, normalize(vD), uT) : dome(normalize(vD), uT), 1.0); }` }));
// what is behind a lost door: more of it, brighter
const behindDoor = ctx => ctx.keep(new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vU; varying vec3 vP, vC; void main() { vU = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = w.xyz; vC = instanceMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uT; varying vec2 vU; varying vec3 vP, vC; ${SKY} void main() { vec3 d = isOrthographic ? normalize(vec3(-0.6, -0.55, -0.6)) : normalize(vP - cameraPosition); vec2 p = vU * vec2(1.06, 2.28), q = p + d.xy * 0.9 + vC.xz; float e = min(min(vU.x, 1.0 - vU.x) * 1.06, min(vU.y, 1.0 - vU.y) * 2.28);
    float n = fb(q * 1.6 + uT * 0.05), m = fb(q * 3.0 - uT * 0.07 + n); vec3 c = mix(vec3(0.05, 0.03, 0.20), vec3(0.62, 0.20, 0.42), smoothstep(0.3, 0.75, n)) + vec3(1.0, 0.62, 0.30) * smoothstep(0.55, 0.85, m) * 0.8; c += cellStars(q * 5.0, 0.12, uT) * 2.4 + cellStars(q * 2.2 + 5.0, 0.07, uT) * 3.0; c += vec3(1.0, 0.72, 0.55) * smoothstep(0.16, 0.0, e) * 0.9; gl_FragColor = vec4(c, 1.0); }` }));

// ---- the ground: floorboards, carpet and tiles, each in its own place; soft edges between them run through the halls
const LINT = `float li = smoothstep(-0.5, 0.7, cf.b + (caveNoise(vCave.xz * 2.6) - 0.5) * 1.6); float lf = caveNoise(vCave.xz * 9.0) * 0.5 + caveNoise(vCave.xz * vec2(23.0, 19.0)) * 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.095, 0.185), vec3(0.40, 0.33, 0.50), lf), li * 0.86);`;
const FLOORS = [
  { surface: 'srfw_planks', params: { roughness: 0.7 }, code: `
    diffuseColor.rgb = mix(vec3(0.135, 0.070, 0.080), vec3(0.235, 0.120, 0.112), caveNoise(vCave.xz / vec2(5.0, 1.1))); float wear = smoothstep(0.45, 0.8, caveNoise(vCave.xz / 2.7 + 3.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.125, 0.20), wear * 0.55);` },
  { surface: 'srfw_cloth', params: { roughness: 1 }, code: `
    vec2 q = vec2(vCave.x + vCave.z, vCave.z - vCave.x) * 0.7071 / 1.7, g = floor(q), f = fract(q) - 0.5; float odd = mod(g.x + g.y, 2.0), rr = length(f), an = atan(f.y, f.x), pet = 0.30 + 0.085 * cos(an * 8.0), di = abs(f.x) + abs(f.y);
    vec3 base = mix(vec3(0.150, 0.042, 0.105), vec3(0.072, 0.052, 0.185), odd); float fw = fwidth(rr) + 0.012;
    vec3 k = base; k = mix(k, base * 1.9 + vec3(0.03, 0.01, 0.03), smoothstep(fw, 0.0, abs(rr - pet) - 0.018)); k = mix(k, vec3(0.42, 0.235, 0.13), smoothstep(fw, 0.0, abs(rr - 0.15) - 0.012)); k = mix(k, vec3(0.36, 0.13, 0.19), smoothstep(fw, 0.0, rr - 0.075));
    k = mix(k, vec3(0.34, 0.20, 0.13), smoothstep(fw, 0.0, abs(di - 0.46) - 0.010)); k = mix(k, vec3(0.30, 0.22, 0.42), smoothstep(fw, 0.0, length(abs(f) - 0.5) - 0.07)); diffuseColor.rgb = k * (0.72 + 0.4 * caveNoise(vCave.xz / 1.9)); diffuseColor.rgb = mix(diffuseColor.rgb, base * 0.75, smoothstep(0.55, 0.85, caveNoise(vCave.xz / 3.1 + 11.0)) * 0.7);` },
  { surface: 'srfw_stone_smooth', params: { roughness: 0.4 }, code: `
    vec2 q = vCave.xz / 0.95, g = floor(q), f = fract(q); float ed = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), hh = caveHash(g), ck = mod(g.x + g.y, 2.0); vec3 k = mix(vec3(0.105, 0.085, 0.215), vec3(0.27, 0.205, 0.33), ck) * (0.78 + 0.35 * hh);
    vec2 bd = vCave.xz - uBoss.xy; float br = length(bd);
    if (br < uBoss.z) { float a = atan(bd.y, bd.x) / 6.2832 + 0.5, R = br / uBoss.z, ring = floor(R * 7.0), fr = fract(R * 7.0), seg = ring < 1.0 ? 1.0 : ring < 2.0 ? 12.0 : ring < 4.0 ? 24.0 : 48.0, sa = fract(a * seg), si = floor(a * seg); hh = caveHash(vec2(ring, si)); ck = mod(si + ring, 2.0);
      float arc = min(sa, 1.0 - sa) / seg * 6.2832 * br; ed = min(arc, min(fr, 1.0 - fr) * uBoss.z / 7.0) ; k = mix(vec3(0.095, 0.070, 0.215), vec3(0.30, 0.20, 0.32), ck) * (0.8 + 0.3 * hh); if (ring == 3.0) k = mix(vec3(0.36, 0.13, 0.20), vec3(0.22, 0.075, 0.16), ck); if (ring == 6.0) k = mix(vec3(0.42, 0.24, 0.12), vec3(0.09, 0.066, 0.2), ck);
      if (ring < 1.0) { vec2 u = vec2(bd.x - bd.y, bd.x + bd.y) * 0.7071 / uBoss.z * 7.0; u.y = -u.y; k = vec3(0.085, 0.060, 0.20); float an = atan(u.y - 0.26, u.x), qd = abs(length(u - vec2(0.0, 0.26)) - 0.3); if (an < -1.2 && an > -3.3 + 0.0) qd = min(length(u - vec2(-0.3, 0.26)), length(u - vec2(0.1, -0.02))); qd = min(qd, max(abs(u.x), abs(u.y + 0.14) - 0.13)); qd = min(qd, length(u - vec2(0.0, -0.5)) - 0.03); k = mix(vec3(0.75, 0.42, 0.16), k, smoothstep(0.07, 0.09, qd)); ed = 1.0; } }
    diffuseColor.rgb = mix(vec3(0.040, 0.030, 0.075), k, smoothstep(0.012, 0.035, ed)) * (0.8 + 0.3 * caveNoise(vCave.xz / 2.4));`,
    light: `vec2 bl = vCave.xz - uBoss.xy; float lr = length(bl); if (lr < uBoss.z * 1.25) { float A = atan(bl.y, bl.x) + uTimeC * 0.07, q1 = A / 6.2832 * 9.0, s1 = fract(q1) - 0.5, wv = lr - uBoss.z * (0.62 + 0.12 * sin(floor(q1) * 2.4)); vec2 sp = vec2(s1 / 9.0 * 6.2832 * lr, wv); float aa = atan(sp.y, sp.x) + uTimeC * 0.2, sh = length(sp) - (0.62 + 0.24 * cos(aa * 5.0)); float hot = smoothstep(0.10, -0.12, sh) * 0.75 + smoothstep(0.8, 0.0, abs(sh)) * 0.12; reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.8 + 0.04) * vec3(1.0, 0.62, 0.28) * hot; }` },
];
const floorMat = (ctx, t) => { const F = FLOORS[t], b = ctx.floor.rooms.at(-1); return ctx.material({ surface: F.surface, key: 'laf-floor' + t, uniforms: { uBoss: { value: new THREE.Vector3(b.cx, b.cz, b.r * 0.66) } },
  pars: 'uniform vec3 uBoss; varying vec3 vW;\n#ifdef attribute\n attribute vec3 aW;\n#endif\n', vertex: 'vW = aW;',
  fragment: `float own = vW[${t}], other = max(vW[${(t + 1) % 3}], vW[${(t + 2) % 3}]); if (own < other - 0.02) discard; vec3 cf = caveField(vCave.xz); ${F.code}
    diffuseColor.rgb *= smoothstep(-0.02, 0.10, own - other) * 0.6 + 0.4; ${LINT} diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.3, cf.r)) * mix(0.45, 1.0, smoothstep(0.0, 0.5, cf.g));`,
  // lint is full of static: small sparks where feet have just been
  emissive: `vec2 sc = floor(vCave.xz * 7.0); float sk = caveHash(sc + floor(uTimeC * 9.0)); totalEmissiveRadiance += vec3(0.55, 0.7, 1.6) * li * step(0.988, sk) * smoothstep(2.6, 0.4, distance(vCave.xz, uHero.xy)) * smoothstep(0.5, 0.2, length(fract(vCave.xz * 7.0) - 0.5));`,
  light: F.light || '' }, F.params); };

// ------------------------------------------------------------------ stamping: many things into a few big meshes
class Stamps {
  constructor(size = 13) { this.size = size; this.cells = new Map(); this.n = 0; }
  /** g: a geometry of the kit. m: Matrix4. tint: Color. sh: how dark. a: [nx, nz] of the wall it lies on. sway 0..1. */
  put(g, m, tint, sh = 1, a = null, sway = 0, big = false) { const e = m.elements, k = Math.floor(e[12] / this.size) + ',' + Math.floor(e[14] / this.size); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push({ g, e: [...e], r: tint ? tint.r : 1, gg: tint ? tint.g : 1, b: tint ? tint.b : 1, sh, a, sway, o: big ? -1 : (Math.imul(this.n * 7919 + 13, 2654435761) >>> 0) / 4294967296 }); this.n++; this.t = (this.t || 0) + g.index.count / 3; }
  build(ctx, material, { cast = false, name = 'lost', cut = true } = {}) {
    const out = [];
    for (const list of this.cells.values()) {
      if (cut) list.sort((a, b) => a.o - b.o);              // far away only the first part of a heap is drawn: a fair pick of it
      let nv = 0, ni = 0; for (const s of list) { nv += s.g.attributes.position.count; ni += s.g.index.count; }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), Q = new Uint16Array(nv * 4), A = cut ? new Int8Array(nv * 4) : null, Z = new Uint8Array(nv * 4), I = new Uint32Array(ni); let v = 0, i = 0;
      for (const s of list) {
        const p = s.g.attributes.position.array, n = s.g.attributes.normal.array, c = s.g.attributes.color.array, m = s.g.attributes.aM.array, idx = s.g.index.array, e = s.e, base = v, k = 127 / Math.hypot(e[0], e[1], e[2]);
        for (let j = 0, q = 0; j < p.length; j += 3, q += 4, v++) {
          const x = p[j], y = p[j + 1], z = p[j + 2], X = n[j], Y = n[j + 1], W = n[j + 2], t = m[q + 3] > 100, v3 = v * 3, v4 = v * 4;
          P[v3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[v3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[v3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          N[v4] = (e[0] * X + e[4] * Y + e[8] * W) * k; N[v4 + 1] = (e[1] * X + e[5] * Y + e[9] * W) * k; N[v4 + 2] = (e[2] * X + e[6] * Y + e[10] * W) * k;
          const S = 65535 * s.sh; Q[v4] = Math.min(65535, c[j] * (t ? s.r : 1) * S); Q[v4 + 1] = Math.min(65535, c[j + 1] * (t ? s.gg : 1) * S); Q[v4 + 2] = Math.min(65535, c[j + 2] * (t ? s.b : 1) * S); Q[v4 + 3] = 65535;
          Z[v4] = m[q]; Z[v4 + 1] = m[q + 1]; Z[v4 + 2] = m[q + 2]; Z[v4 + 3] = s.sway * 255; if (A && s.a) { A[v4] = s.a[0] * 127; A[v4 + 1] = s.a[1] * 127; }
        }
        for (let j = 0; j < idx.length; j++) I[i++] = idx[j] + base;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Q, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(Z, 4, true)); if (A) g.setAttribute('aN', new THREE.BufferAttribute(A, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, material); o.castShadow = cast; o.receiveShadow = true; o.name = 'cave:' + name; o.matrixAutoUpdate = false; ctx.add(ctx.own(o)); out.push(o);
    }
    return out;
  }
}

// ------------------------------------------------------------------ the pack
const props = Object.fromEntries(['claims_counter', 'luggage_tower', 'lone_door', 'tall_clock', 'phone_booth', 'balloon_trunk', 'armchair', 'claim_post', 'rocking_horse', 'lost_teddy', 'suitcases', 'litter', 'dust_bunny', 'lamp'].map(k => [k, () => []]));   // (all of them are stamped in build)
const unseen = ctx => ctx.keep(new THREE.MeshBasicMaterial({ visible: false }));
export default {
  look: {
    theme: { hemi: ['#7480d0', '#4a2c4c', 0.78], key: ['#b4b8f6', 0.9], sunEl: 52, exposure: 1.04, sat: 1.0, contrast: 1.04, vignette: 0.3, bloom: 0.42, bg: '#0b0820', fog: '#43264c', fogTop: 0.0001, fogNear: 14, fogFar: 95 },
    hero: ['#ffe2c4', 5.2],
    light: { power: 2.0, reach: 11, ambient: '#1a1238', real: 9, realReach: 11, steady: true },
  },
  surfaces: {
    floor: { material: ctx => floorMat(ctx, 0) },
    wall: { surface: 'cloth', color: '#ffffff', low: '#8d84a4', profile: lean, light: RIM, pars: PILE, fragment: NEAR + 'diffuseColor.rgb *= pile(vec2(abs(vCaveN.x) > abs(vCaveN.y) ? vCave.z : vCave.x, vCave.y / max(caveCut(vCaveN), 0.1)), vCave.xz) * 0.8;' },
    cap: { surface: 'cloth', color: '#4c3a70', dark: '#4c3a70', rough: 1.3, fragment: NEAR + `if (caveField(vCave.xz).r < ${(-EDGE).toFixed(2)}) discard;` },
    ceiling: { material: unseen },
    pit: { depth: 8, top: '#6a4a78', deep: '#241a48', surface: 'planks', fragment: DUST, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.12;', fluid: unseen },
  },
  models: props,
  bridge: (ctx, b) => b.kind === 'clear' ? tagBridge(ctx, b) : doorBridge(ctx, b),
  extraLights(floor) {
    const p = planOf(floor), out = [];
    for (const a of p.anchor) { const t = a.room.type, boss = t === 'boss', q = boss ? 1.6 : 1.1; out.push({ x: a.x + a.gx * q, z: a.z + a.gz * q, y: boss ? 5 : 3, color: boss ? '#ffb860' : t === 'lair' ? '#ff9a86' : t === 'side' ? '#ffb45e' : t === 'gulf' ? '#c09aff' : '#ffa9a0', power: boss ? 5.2 : 1.7, reach: boss ? 30 : 10, steady: true }); }
    for (const q of floor.props) if (q.name === 'lone_door') out.push({ x: q.x + Math.sin(q.rot) * 0.7, z: q.z + Math.cos(q.rot) * 0.7, y: 1.3, color: '#ff8fb8', power: 1.1, reach: 6.5, steady: true }); else if (q.name === 'phone_booth') out.push({ x: q.x + Math.sin(q.rot) * 0.8, z: q.z + Math.cos(q.rot) * 0.8, y: 2.2, color: '#ffd894', power: 1.4, reach: 8, steady: true });
    for (const n of floor.rooms) if (n.type === 'gulf') for (const s of [-1, 1]) out.push({ x: n.cx - Math.sin(n.dir) * s * 3, z: n.cz + Math.cos(n.dir) * s * 3, y: 1, color: '#7f7cff', power: 0.9, reach: 12, steady: true });
    return out.filter(l => sample(floor, floor.rock, l.x, l.z) > 0.05);
  },
  build,
};

// ---- bridges
function frameOf(b) { const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), g = new THREE.Group(); g.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); g.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); return [g, L]; }
/** Lost doors laid end to end on two ropes, held up by whatever floats. */
function doorBridge(ctx, b) {
  const [g, L] = frameOf(b), r = rng(Math.round((b.a[0] + b.b[1]) * 100) | 1), n = Math.max(3, Math.round(L / 2.35)), len = L / n, S = new K.Shape(), cols = [C.rose, C.mauve, C.teal, C.lilac, C.indigo, C.coral, C.wood2];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const c = cols[Math.floor(r() * cols.length)], w = b.w / 2 - 0.05, z = -L / 2 + (i + 0.5) * len; S.at(mat(s * b.w / 4, -0.05, z, (r() - 0.5) * 0.02, (r() - 0.5) * 0.03, (r() - 0.5) * 0.02), S => { S.box(0, 0, 0, w, 0.1, len - 0.06, c, { b: 0.02 }); for (const [x, q] of [[-0.24, 0.26], [0.24, 0.26], [-0.24, -0.2], [0.24, -0.2]]) S.box(x * w, 0.05, q * len, w * 0.36, 0.035, len * (q > 0 ? 0.34 : 0.46), c, { b: 0.014 }); S.ball(w * 0.42, 0.06, 0.02, 0.05, C.gold, { n: 7, metal: 0.6, rough: 0.35 }); }); }
  for (const s of [-1, 1]) { const x = s * (b.w / 2 + 0.06), pts = []; for (let i = 0; i <= 12; i++) pts.push([x, -0.12 + Math.sin(i / 12 * Math.PI * 3) ** 2 * 0.0, -L / 2 + i / 12 * L]); S.tube(pts, 0.05, C.tag, { k: 5, n: 12 }); for (let i = 1; i < n * 2; i += 1) K.tag(S, x + s * 0.05, -0.16, -L / 2 + i / (n * 2) * L, 1.1 + (i % 3) * 0.25, { ry: Math.PI / 2, glow: 0.2 }); for (const e of [-1, 1]) { S.cyl(x + s * 0.1, -0.2, e * (L / 2 - 0.15), 0.09, 0.07, 1.25, C.wood2, { n: 7 }).ball(x + s * 0.1, 1.1, e * (L / 2 - 0.15), 0.11, C.gold, { n: 8, metal: 0.6, rough: 0.35 }); } const rail = []; for (let i = 0; i <= 10; i++) rail.push([x + s * 0.1, 0.95 - Math.sin(i / 10 * Math.PI) * 0.5, (i / 10 - 0.5) * (L - 0.3)]); S.tube(rail, 0.026, C.rose, { k: 4, n: 14 }); }
  const m = new THREE.Mesh(ctx.keep(S.geometry()), ctx.lostMat ||= lost(ctx, 'still')); m.castShadow = m.receiveShadow = true; g.add(m);
  const B = new K.Shape(); for (const s of [-1, 1]) for (const e of [-1, 1]) for (let k = 0; k < 2; k++) { const q = make(K.balloon); B.at(mat(s * (b.w / 2 + 0.35 + k * 0.45), 2.75 + k * 0.4, e * (L / 2 - 0.2 - k * 0.3), 0, r() * 6, 0, 0.8), B => { const c = new THREE.Color([C.rose, C.gold, C.lilac, C.coral][Math.floor(r() * 4)]), base = B.verts; K.balloon(B); for (let i = base; i < B.verts; i++) if (B.m[i * 4 + 3]) { B.c[i * 3] = c.r; B.c[i * 3 + 1] = c.g; B.c[i * 3 + 2] = c.b; } }); }
  const bm = new THREE.Mesh(ctx.keep(B.geometry()), ctx.lostMat); bm.castShadow = true; g.add(bm); g.name = 'cave-bridge'; return g;
}
/** Claim tags tied edge to edge, and the light between them: next to nothing until you step on it. */
function tagBridge(ctx, b) {
  const [g, L] = frameOf(b); g.name = 'cave-bridge';
  const m = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(b.w, L, 1, 1).rotateX(-Math.PI / 2)), ctx.tagMat ||= ctx.keep(new THREE.ShaderMaterial({ uniforms: { uHero: ctx.U.uHero, uT: skyU.uT }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main() { vU = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec4 uHero; uniform float uT; varying vec2 vU; varying vec3 vP; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() { vec2 q = vU / vec2(0.43, 0.62); q.y += mod(floor(q.x + 0.5), 2.0) * 0.5; vec2 i = floor(q + 0.5), f = q - i; f += (vec2(h(i), h(i + 9.0)) - 0.5) * 0.08; float a = (h(i + 3.0) - 0.5) * 0.35; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f;
        vec2 p = abs(f * vec2(0.43, 0.62)); float box = max(p.x - 0.165, p.y - 0.235), cor = (p.x + p.y - 0.33) * 0.707, d = max(box, f.y > 0.0 ? cor : box), hole = length(f * vec2(0.43, 0.62) - vec2(0.0, 0.19)) - 0.025;
        float body = smoothstep(0.012, -0.004, d) * smoothstep(0.0, 0.012, hole), rim = smoothstep(0.03, 0.0, abs(d)), hd = distance(vP.xz, uHero.xy), near = smoothstep(3.7, 0.7, hd), ink = step(abs(f.x), 0.24) * (step(abs(f.y + 0.02), 0.03) + step(abs(f.y + 0.14), 0.03) + step(abs(f.y + 0.26), 0.03) * step(f.x, 0.05));
        float str = smoothstep(0.022, 0.0, abs(abs(vU.x) - 1.24)) + smoothstep(0.012, 0.0, abs(f.x * 0.43)) * (1.0 - body) * 0.6, wave = pow(0.5 + 0.5 * sin(uT * 0.9 - vU.y * 0.9 + h(i) * 2.5), 14.0), wink = step(0.86, h(i + 21.0)) * (0.5 + 0.5 * sin(uT * 1.3 + h(i) * 30.0));
        vec3 gold = vec3(1.0, 0.70, 0.36), pale = vec3(0.72, 0.62, 1.0); vec3 c = mix(pale * 0.7, vec3(0.92, 0.66, 0.38) * (1.0 - ink * 0.75), near * body) + gold * rim * (0.35 + near * 1.5) + gold * near * 0.25;
        float al = body * (0.045 + 0.12 * wave + 0.16 * wink + 0.86 * near) + rim * (0.06 + 0.22 * wave + 0.2 * wink + 0.7 * near) + str * (0.16 + 0.5 * near) + near * 0.10; gl_FragColor = vec4(c * (0.8 + wave * 0.6), clamp(al, 0.0, 0.97)); }` })));
  m.position.y = 0.012; m.renderOrder = 3; g.add(m); return g;
}

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const t0 = performance.now(), { floor, r, low } = ctx, { rock, pit, wallH } = floor, P = planOf(floor), high = P.high, col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  const at = (f, x, z) => sample(floor, f, x, z), dyes = DYES.map(c => col(c)), warm = WARM.map(c => col(c)), geoOf = new Map(), G = (fn, ...a) => { const k = fn.name + a; let g = geoOf.get(k); if (!g) geoOf.set(k, g = ctx.keep(make(fn, ...a).geometry())); return g; };
  function dye(x, z) { if (r() < 0.13) return warm[Math.floor(r() * warm.length)]; const k = wav(x * 0.5 + 9, z * 0.5) * 0.5 + 0.5; return dyes[clamp(Math.floor((k * 0.62 + r() * 0.38) * dyes.length), 0, dyes.length - 1)]; }      // the hue drifts from place to place

  // the wall steps back where a set piece stands in it
  const alcove = (x, z) => { for (const a of P.anchor) { const d = Math.hypot(a.x - x, a.z - z); if (d > 4.6) continue; const deep = Math.max(0, -(x - a.x) * a.gx - (z - a.z) * a.gz), k = 2.1 * step(4.6, 3.2, d) - deep; return k > 0 ? [a.gx * k, a.gz * k] : null; } return null; };
  // ---- the heaps' heights: walls and what is on top of them go up and down together
  for (const m of [ctx.parts.wall, ctx.parts.cap]) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const x = p.getX(i), z = p.getZ(i); if (y > 0) { p.setY(i, y * high(x, z)); const n = y > 0.3 ? alcove(x, z) : null; if (n) p.setXYZ(i, x - n[0], p.getY(i), z - n[1]); } } p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); }
  // ---- behind them the island ends, and goes to dust below
  {
    const o = ctx.fill(k => rock[k] + EDGE), pos = [], idx = [], cs = [], aN = [], c0 = col('#54406f'), c1 = col('#2b2050'), rows = [[1, 0], [0, 0.1], [-1.6, 0.35], [-3.4, 1.0], [-5.4, 1.9], [-7.4, 3.0]];
    for (const run of ctx.runs(o)) { const n = run.v.length, base = pos.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = o.pos[v * 2], z = o.pos[v * 2 + 1], [gx, gz] = gradient(floor, rock, x, z, 0.8), H = wallH * high(x, z); rows.forEach(([y, d], q) => { const e = d + (q > 1 ? wav(x * 3 + q, z * 3) * 0.7 : 0); pos.push(x + gx * e, q ? y : H, z + gz * e); aN.push(gx, gz); const t = q / 5, m = 1 + wav(x * 4 + y, z * 4) * 0.25; cs.push(lerp(c0.r, c1.r, t) * m, lerp(c0.g, c1.g, t) * m, lerp(c0.b, c1.b, t) * m); }); if (i) { const a = base + (i - 1) * 6, b = base + i * 6; for (let q = 0; q < 5; q++) idx.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1); } } }
    // the same hangs under a wall that stands over a hole
    const w = ctx.fill(k => rock[k]); for (const run of ctx.runs(w)) { let last = -1; const n = run.v.length; for (let i = 0; i < n + 1; i++) { const v = run.v[i % n], x = w.pos[v * 2], z = w.pos[v * 2 + 1]; if ((i === n && !run.closed) || at(pit, x, z) > 0.6) { last = -1; continue; } const [gx, gz] = gradient(floor, rock, x, z), b = pos.length / 3; [[0.05, 0.1], [-1.8, -0.1], [-4, -0.7], [-7.4, -1.6]].forEach(([y, d], q) => { const e = d + (q ? wav(x * 3 + q, z * 3) * 0.6 : 0); pos.push(x + gx * e, y, z + gz * e); aN.push(gx, gz); const t = q / 3; cs.push(lerp(c0.r, c1.r, t), lerp(c0.g, c1.g, t), lerp(c0.b, c1.b, t)); }); if (last >= 0) for (let q = 0; q < 3; q++) idx.push(last + q, b + q, last + q + 1, b + q, b + q + 1, last + q + 1); last = b; } }
    ctx.mesh(pos, idx, cs, { aN: [aN, 2] }, ctx.material({ surface: 'srfw_cloth', cut: true, key: 'laf-skirt', vertex: 'if (position.y < 0.0) transformed.y = position.y;', fragment: NEAR + DUST, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.08, 0.16);' }, { side: THREE.DoubleSide }), { name: 'cave-skirt' });
  }
  // ---- what the heaps are made of
  const heap = new Stamps(), still = new Stamps(24), kinds = K.HEAP.map(([fn, w, h]) => ({ g: ctx.keep(K.rough(fn).geometry()), w, h })), sum = kinds.reduce((a, k) => a + k.w, 0), one = () => { let t = r() * sum; for (const k of kinds) if ((t -= k.w) < 0) return k; return kinds[0]; };
  const things = Object.fromEntries(['suitcase', 'trunk', 'umbrellaShut', 'umbrella', 'book', 'books', 'teddy', 'sock', 'glove', 'key', 'clock', 'phone', 'mobile', 'glasses', 'shoe', 'hat', 'ballToy', 'duck', 'blockToy', 'frame', 'lantern', 'radio'].map((k, i) => [k, ctx.keep(make(K[k]).geometry())]));
  const lay = (list, g, x, y, z, rot, s, tint, o = {}) => list.put(g, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(o.rx || 0, rot, o.rz || 0, 'YXZ')), S.set(s, s * (o.sy || 1), s)), tint, o.sh ?? 1, o.a || null, o.sway || 0);
  const free = (x, z, d) => P.anchor.every(a => Math.hypot(a.x - x, a.z - z) > d), gap = low ? 1.1 : 0.7, tierN = low ? 0.95 : 0.54;
  {
    const o = ctx.fill(k => rock[k]);
    for (const run of ctx.runs(o)) {
      const n = run.v.length; let acc = r() * gap, along = 0;
      for (let i = 1; i < n + (run.closed ? 1 : 0); i++) {
        const u = run.v[i - 1], v = run.v[i % n], ax = o.pos[u * 2], az = o.pos[u * 2 + 1], bx = o.pos[v * 2], bz = o.pos[v * 2 + 1], l = Math.hypot(bx - ax, bz - az); along += l; acc -= l; if (acc > 0) continue; acc += gap;
        const x = bx, z = bz, [gx, gz] = gradient(floor, rock, x, z, 0.6), ry = Math.atan2(gx, gz), H = wallH * high(x, z), a = [gx, gz], shelf = wav(x * 1.1 + 70, z * 1.1) > 0.3 && H > 2.6 && free(x, z, 4.6), near = !free(x, z, 2.3), al = near ? null : alcove(x, z), in_ = al ? Math.hypot(al[0], al[1]) : 0, tx = -gz, tz = gx;
        if (near) continue;
        if (shelf) {                                       // here somebody once began to sort them
          for (let k = 0, y = 0.12; y < H - 0.6; k++, y += 1.02) {
            const f = lean(x, 0.2, z) + 0.1; heap.put(G(board), M.compose(V.set(x + gx * f, y, z + gz * f), Q.setFromEuler(E.set(0, ry, 0)), S.set(1, 1, 1)), col(C.wood2), 0.85, a); if (i % 4 < 2) heap.put(G(upright), M.compose(V.set(x + gx * f, y, z + gz * f), Q.setFromEuler(E.set(0, ry, 0)), S.set(1, 1, 1)), col(C.wood), 0.8, a);
            const t = one(); lay(heap, t.g, x + gx * (f + 0.02) + tx * (r() - 0.5) * 0.2, y + 0.05, z + gz * (f + 0.02) + tz * (r() - 0.5) * 0.2, ry + (r() - 0.5) * 0.9, Math.min(0.95, 0.82 / t.h) * (0.85 + r() * 0.2), dye(x, z), { a, sh: 0.8 + r() * 0.3 });
          }
        } else for (let y = at(pit, x, z) < 0.5 ? -5 + r() : -0.1 + r() * 0.3; y < H - 0.15; y += tierN * (0.8 + r() * 0.5)) {
          const t = one(), y1 = clamp(y / H, 0, 1), f = (y < 0 ? y * 0.12 : 0) - in_ * clamp(y * 2, 0.4, 1) + lean(x, y1, z) - 0.12 + r() * 0.12, big = 1.32 - y1 * 0.15 + r() * 0.4, up = r() < 0.4, j = (r() - 0.5) * 0.5;
          lay(heap, t.g, x + gx * f + tx * j, y, z + gz * f + tz * j, ry + (r() - 0.5) * 1.5, big, dye(x, z), { a, rx: up ? (r() - 0.5) * 0.5 : (r() - 0.5) * 1.6, rz: up ? (r() - 0.5) * 0.6 : (r() - 0.5) * 3, sh: (0.55 + 0.5 * y1) * (0.75 + r() * 0.45) });
        }
        // the top of the heap, against the stars
        for (let q = 0; q < (low ? 1 : 2); q++) { const d = 0.15 + in_ + r() * Math.max(0.2, EDGE - 0.4 - in_), X = x - gx * d + tx * (r() - 0.5) * 0.7, Z = z - gz * d + tz * (r() - 0.5) * 0.7; if (at(rock, X, Z) > -0.1) continue; const t = one(), tall = r(); lay(heap, tall < 0.05 ? G(K.tallClock) : tall < 0.09 ? things.umbrella : t.g, X, wallH * high(X, Z) + 0.1 + r() * 0.15, Z, r() * TAU, tall < 0.05 ? 0.8 : 1.1 + r() * 0.45, dye(x, z), { a, rx: (r() - 0.5) * 0.9, rz: (r() - 0.5) * 0.9, sh: 0.8 + r() * 0.35 }); }
      }
    }
    // and its outside, down into the dust
    const e = ctx.fill(k => rock[k] + EDGE); let acc = 0;
    for (const run of ctx.runs(e)) for (let i = 1; i < run.v.length; i++) {
      const u = run.v[i - 1], v = run.v[i], x = e.pos[v * 2], z = e.pos[v * 2 + 1]; acc -= Math.hypot(x - e.pos[u * 2], z - e.pos[u * 2 + 1]); if (acc > 0) continue; acc += low ? 2.4 : 1.6; const [gx, gz] = gradient(floor, rock, x, z, 0.8), ry = Math.atan2(-gx, -gz), H = wallH * high(x, z);
      for (let y = -5.2 + r(); y < H; y += 1.1 + r() * 0.5) { const t = one(), f = y < 0 ? 0.1 + (y * y) * 0.055 : 0; lay(heap, t.g, x + gx * f, y, z + gz * f, ry + (r() - 0.5) * 1.6, 1.4 + r() * 0.6, dye(x, z), { a: y > 0 ? [gx, gz] : null, rx: (r() - 0.5) * 1.5, rz: (r() - 0.5) * 2.6, sh: 0.6 + r() * 0.35 }); }
    }
  }
  if (floor.pitKind) {                                     // the sides of the holes are heaps too
    const e = ctx.fill(k => Math.min(pit[k], rock[k] + 0.6)); let acc = 0;
    for (const run of ctx.runs(e)) for (let i = 1; i < run.v.length; i++) { const u = run.v[i - 1], v = run.v[i], x = e.pos[v * 2], z = e.pos[v * 2 + 1]; acc -= Math.hypot(x - e.pos[u * 2], z - e.pos[u * 2 + 1]); if (acc > 0) continue; acc += low ? 1.8 : 1.0; if (at(pit, x, z) > 0.4) continue; const [gx, gz] = gradient(floor, pit, x, z, 0.8), ry = Math.atan2(-gx, -gz); for (let y = -1.25 - r() * 0.5; y > -5.6; y -= 1.0 + r() * 0.4) { const t = one(), f = -0.05 - y * 0.02; lay(heap, t.g, x + gx * f, y, z + gz * f, ry + (r() - 0.5) * 1.6, 1.25 + r() * 0.5, dye(x, z), { rx: (r() - 0.5) * 1.5, rz: (r() - 0.5) * 2.6, sh: 0.7 + r() * 0.35 }); } }
  }
  // ---- one big thing in every room, on the wall you see first
  const SETS = { start: [arrivals], den: [giantTeddy, sockLine, clockWall], side: [reading, umbrellaTree], lair: [stairWell, doorStack], gulf: [umbrellaTree], boss: [lanternPeak] }, turn = {};
  for (const a of P.anchor) { const t = a.room.type, list = SETS[t]; turn[t] ??= r.int(0, list.length - 1); const S = make(list[turn[t]++ % list.length], r), g = ctx.keep(S.geometry()); heap.put(g, new THREE.Matrix4().compose(new THREE.Vector3(a.x, 0, a.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.rot, 0)), new THREE.Vector3(1, 1, 1)), null, 1, [a.gx, a.gz], 0, true); }
  // ---- what stands in the rooms
  const doors = [], litter = ['sock', 'key', 'glove', 'book', 'shoe', 'hat', 'glasses', 'ballToy', 'duck', 'blockToy', 'mobile', 'clock'], towers = [0, 1, 2].map(k => ctx.keep(make(S => { K.luggageTower(S, rng(k * 77 + 5), 6 + k); }).geometry())), big = c => dyes[c % dyes.length], bunnies = [];
  for (const p of floor.props) {
    const { x, z, rot, s, v } = p, c = big(v);
    switch (p.name) {
      case 'claims_counter': lay(still, G(K.counter, v % 3), x, 0, z, rot, s, null); break;
      case 'luggage_tower': lay(still, towers[v % 3], x, 0, z, rot + v, s, null); break;
      case 'lone_door': lay(still, G(K.doorFrame), x, 0, z, rot, s, big(v + 3)); doors.push({ ...p, tint: big(v + 5), open: 0.4 }); break;
      case 'tall_clock': lay(still, G(K.tallClock), x, 0, z, rot, s, col(v % 2 ? '#8a5a5c' : '#7d5f92'), { rz: (v % 7 - 3) * 0.02 }); break;
      case 'phone_booth': lay(still, G(K.booth), x, 0, z, rot, s, null); break;
      case 'balloon_trunk': lay(still, things.trunk, x, 0, z, rot, s, c); for (let i = 0; i < 4; i++) lay(still, G(K.balloon), x + (i - 1.5) * 0.36, 2.55 + ((v >> i) % 3) * 0.3, z + ((v >> i) % 5 - 2) * 0.12, i * 1.7, 0.8, [warm[1], dyes[5], warm[0], dyes[0]][(i + v) % 4], { rz: (i - 1.5) * -0.13, sway: 0.6 }); break;
      case 'armchair': lay(still, G(K.armchair), x, 0, z, rot, s, big(v + 1)); if (v % 3 === 0) lay(still, things.teddy, x, 0.55, z, rot, 0.62, warm[2]); break;
      case 'claim_post': lay(still, G(K.claimPost), x, 0, z, rot, s, null, { sway: 0 }); break;
      case 'rocking_horse': lay(still, G(K.horse), x, 0, z, rot, s, dyes[13]); break;
      case 'lost_teddy': lay(still, G(K.teddy, 10), x, 0, z, rot, s, [warm[4], dyes[9], dyes[5]][v % 3]); break;
      case 'suitcases': lay(still, G(K.suitcase), x, 0, z, rot + 0.2, s * 1.1, c); lay(still, G(K.suitcase, 0.7, 0.8, 0.24), x + Math.cos(rot) * 0.42, 0, z - Math.sin(rot) * 0.42, rot - 0.3, s, big(v + 4), { rx: -0.12 }); lay(still, things.hat, x + 0.05, 0.62 * s, z, v, 0.9, big(v + 7)); break;
      case 'litter': { const k = litter[v % litter.length], flat = /sock|key|glove|book|mobile|glasses/.test(k); lay(still, things[k], x, flat ? 0.07 : 0, z, rot, s * 0.8, v % 5 ? c : warm[v % 5], { rx: flat ? -Math.PI / 2 : 0 }); break; }
      case 'dust_bunny': bunnies.push(p); break;
    }
  }
  const shade = ctx.keep(make(K.lampShade).geometry()), body = ctx.keep(make(K.lampBody).geometry());
  for (const l of floor.lights) { const x = l.x, z = l.z; lay(still, body, x, 0, z, l.rot, 1, null); const c = col(l.color); still.put(ctx.shadeT ||= whiteTint(ctx, shade), M.compose(V.set(x, 0, z), Q.setFromEuler(E.set(0, l.rot, 0)), S.set(1, 1, 1)), c, 1); }
  const sway = `if (aM.w > 0.02) { vec4 wp = vec4(transformed, 1.0); float hn = smoothstep(4.0, 0.5, distance(wp.xz, uHero.xy)), ph = uTimeC * (1.1 + hn * 2.2) + wp.x * 1.3 + wp.z * 0.9; transformed.x += sin(ph) * aM.w * (0.07 + hn * 0.10); transformed.z += cos(ph * 0.8) * aM.w * (0.07 + hn * 0.10); }`;
  ctx.lostMat ||= lost(ctx, 'still'); const swayMat = lost(ctx, 'sway', { vertex: sway });
  const chunks = heap.build(ctx, lost(ctx, 'heap', { cut: true, fragment: DUST, vertex: 'if (position.y < 0.0) transformed.y = position.y;' }), { name: 'heap' });
  const solids = still.build(ctx, swayMat, { cast: true, name: 'things', cut: false });
  // ---- doors that open on nothing: they open a little further when you come near
  const leafM = lost(ctx, 'leaf'), leaf = new THREE.InstancedMesh(G(K.doorLeaf), leafM, Math.max(1, doors.length)), hole = new THREE.InstancedMesh(ctx.keep(new THREE.PlaneGeometry(1.08, 2.32).translate(0, 1.22, 0)), behindDoor(ctx), Math.max(1, doors.length)); leaf.count = hole.count = doors.length; leaf.castShadow = true; leaf.frustumCulled = hole.frustumCulled = false; leaf.name = hole.name = 'cave:door';
  doors.forEach((d, i) => { hole.setMatrixAt(i, M.compose(V.set(d.x, 0, d.z), Q.setFromEuler(E.set(0, d.rot, 0)), S.set(d.s, d.s, d.s))); leaf.setColorAt(i, d.tint); }); ctx.add(leaf); ctx.add(hole);
  const swing = d => { const c = Math.cos(d.rot), s = Math.sin(d.rot), hx = -0.53 * d.s, hz = 0.05 * d.s; return M.compose(V.set(d.x + c * hx + s * hz, 0, d.z - s * hx + c * hz), Q.setFromEuler(E.set(0, d.rot - d.open, 0)), S.set(d.s, d.s, d.s)); }; doors.forEach((d, i) => leaf.setMatrixAt(i, swing(d)));
  // ---- dust bunnies: they do not like company
  if (bunnies.length) { const g = ctx.keep(K.rough(bunny).geometry()), m = lost(ctx, 'bunny', { vertex: 'vec2 bo = instanceMatrix[3].xz - uHero.xy; float bl = length(bo) + 1e-3, bf = smoothstep(2.4, 0.3, bl), bp = instanceMatrix[3].x * 5.0; float bh = abs(sin(uTimeC * (1.2 + bf * 7.0) + bp)) * (0.03 + bf * 0.22); vec3 bw = vec3(bo.x / bl * bf * 1.5, bh, bo.y / bl * bf * 1.5); transformed += transpose(mat3(instanceMatrix)) * bw / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); transformed.y *= 1.0 + sin(uTimeC * 2.0 + bp) * 0.05;' }); ctx.instances('bunny', [{ geometry: g, material: m }], bunnies.map(b => ({ x: b.x, z: b.z, rot: b.rot, s: b.s, color: ['#8f86ac', '#a894b4', '#75709c'][b.v % 3] })), { cast: false, chunk: 400 }); }
  // ---- three grounds from one
  {
    const m = ctx.parts.floor, p = m.geometry.attributes.position, W = new Float32Array(p.count * 3), kind = floor.rooms.map(n => n.type === 'boss' ? 2 : n.type === 'start' ? 0 : (n.i + (floor.seed % 3)) % 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = [99, 99, 99], q = wav(x * 1.7, z * 1.7) * 1.6; for (const n of floor.rooms) d[kind[n.i]] = Math.min(d[kind[n.i]], (n.type === 'boss' ? -40 * step(n.r + 3, n.r - 1, Math.hypot(x - n.cx, z - n.cz)) : 0) + Math.hypot(x - n.cx, z - n.cz) - n.r + (kind[n.i] - 1) * q); for (let k = 0; k < 3; k++) W[i * 3 + k] = -Math.min(d[k], 60); }
    m.geometry.setAttribute('aW', new THREE.BufferAttribute(W, 3)); for (const t of [1, 2]) { const o = new THREE.Mesh(m.geometry, floorMat(ctx, t)); o.receiveShadow = true; o.matrixAutoUpdate = false; o.name = 'cave-floor'; ctx.add(o); }
  }
  // ---- rugs, each lying a little wrong
  {
    const list = []; for (const n of floor.rooms) { if (n.type === 'gulf' || n.type === 'boss') continue; for (let t = 0, k = 0; t < 30 && k < (n.r > 9 ? 2 : 1); t++) { const w = 2.2 + r() * 1.2, h = w * (1.35 + r() * 0.3), a = r() * TAU, q = Math.sqrt(r()) * n.r * 0.6, x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q, rot = r() * TAU, c = Math.cos(rot), s = Math.sin(rot); let ok = !list.some(l => Math.hypot(l.x - x, l.z - z) < (l.h + h) * 0.45); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const X = x + c * u * w / 2 + s * v * h / 2, Z = z - s * u * w / 2 + c * v * h / 2; if (at(rock, X, Z) < 0.5 || at(pit, X, Z) < 0.4) ok = false; } if (ok) { list.push({ x, z, w, h, rot }); k++; } } }
    if (list.length) { const im = new THREE.InstancedMesh(ctx.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3))), rugMat(ctx), list.length); list.forEach((l, i) => { im.setMatrixAt(i, M.compose(V.set(l.x, 0.014, l.z), Q.setFromEuler(E.set(0, l.rot, 0)), S.set(l.w, 1, l.h))); im.setColorAt(i, col([C.rose, C.indigo, C.teal, C.plum][i % 4])); }); im.receiveShadow = true; im.name = 'cave:rug'; ctx.add(im); }
  }
  // ---- the nothing, and what is adrift in it
  const back = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(2, 2)), nothing(ctx)); back.frustumCulled = false; back.renderOrder = -1000; back.name = 'cave-void'; ctx.add(back);
  const drift = lost(ctx, 'drift', { glow: 2.4, vertex: `float dp = fract(dot(instanceMatrix[3].xyz, vec3(0.137, 0.371, 0.213))) * 6.283, da = sin(uTimeC * 0.17 + dp) * 1.3, db = sin(uTimeC * 0.13 + dp * 2.0) * 0.6; mat3 dr = mat3(cos(da), 0.0, -sin(da), 0.0, 1.0, 0.0, sin(da), 0.0, cos(da)) * mat3(1.0, 0.0, 0.0, 0.0, cos(db), sin(db), 0.0, -sin(db), cos(db)); transformed = dr * transformed; transformed.y += sin(uTimeC * 0.33 + dp * 3.0) * 0.45; vNormal = normalize(normalMatrix * mat3(instanceMatrix) * dr * objectNormal);`, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.13, 0.26);' });
  const x0 = floor.ox, z0 = floor.oz, x1 = x0 + floor.w * 0.5, z1 = z0 + floor.h * 0.5, area = (x1 - x0) * (z1 - z0), sky = [];
  const lite = Object.fromEntries(['umbrella', 'suitcase', 'teddy', 'key', 'sock', 'clock', 'lantern', 'book', 'glove', 'shoe', 'balloon', 'roomBit'].map(k => [k, ctx.keep(K.rough(K[k]).geometry())]));
  const afloat = (g, list, up) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, drift, list.length); list.forEach((q, i) => { im.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.rx ?? (r() - 0.5) * 2, r() * TAU, q.rz ?? (r() - 0.5) * 2)), S.setScalar(q.s))); im.setColorAt(i, q.c || dye(q.x, q.z)); }); im.frustumCulled = false; im.name = 'cave:adrift'; ctx.add(im); if (up) sky.push(im); };
  const spot = (y0, y1, s0, s1, o = {}) => ({ x: lerp(x0 - 12, x1 + 12, r()), z: lerp(z0 - 12, z1 + 12, r()), y: lerp(y0, y1, r()), s: lerp(s0, s1, r()), ...o }), many = (n, f) => Array.from({ length: Math.round(n * (low ? 0.4 : 1)) }, f), per = Math.min(1.8, area / 6500);
  for (const k of ['umbrella', 'suitcase', 'teddy', 'key', 'sock', 'clock', 'lantern', 'book']) afloat(lite[k], many(20 * per, () => spot(-15, -3.5, 1.0, 1.9)));
  afloat(lite.roomBit, many(9 * per, () => spot(-13, -8, 0.9, 1.3, { rx: (r() - 0.5) * 0.3, rz: (r() - 0.5) * 0.3 })));
  // over the rooms, only for eyes on the ground
  const inRoom = (y0, y1, s0, s1, o = {}) => { const n = r.pick(floor.rooms), a = r() * TAU, d = Math.sqrt(r()) * n.r; return { ...spot(y0, y1, s0, s1, o), x: n.cx + Math.cos(a) * d, z: n.cz + Math.sin(a) * d }; }, flat = { rx: 0, rz: 0 };
  afloat(lite.balloon, many(46, () => inRoom(4.6, 7.5, 0.8, 1.2, flat)), true); afloat(lite.umbrella, many(34, () => inRoom(4.4, 10, 1, 1.9, { rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 })), true); for (const k of ['suitcase', 'key', 'glove', 'shoe']) afloat(lite[k], many(14, () => inRoom(5.5, 11, 0.9, 1.6)), true);
  { // far off: whole rooms, doors, beds and stairs, half lost in the dusk
    const all = new K.Shape(); all.lite = true; const far = [[K.roomBit, 1.5, 3], [K.doorFrame, 2, 4], [K.umbrella, 4, 9], [K.tallClock, 2, 4], [K.bed, 1.5, 3], [K.teddy, 3, 7], [s => K.stairs(s, 11), 1.2, 2.2], [s => K.suitcase(s), 4, 8], [K.roomBit, 1.5, 3]]; let n = 0;
    for (let t = 0; t < 400 && n < (low ? 22 : 52); t++) { const x = lerp(x0 - 34, x1 + 34, r()), z = lerp(z0 - 34, z1 + 34, r()), y = lerp(-6, 24, r()), d = x > x0 && x < x1 && z > z0 && z < z1 ? at(rock, x, z) : -20; const [fn, a, b] = far[n % far.length], k = lerp(a, b, r()); if (y - k < 10 && d > -6 - k) continue; n++; const c = dye(x, z), base = all.verts; all.at(mat(x, y, z, (r() - 0.5) * 0.5, r() * TAU, (r() - 0.5) * 0.5, k), fn); for (let i = base; i < all.verts; i++) if (all.m[i * 4 + 3]) { all.c[i * 3] *= c.r; all.c[i * 3 + 1] *= c.g; all.c[i * 3 + 2] *= c.b; } }
    const o = new THREE.Mesh(ctx.keep(all.geometry()), ctx.lostMat); o.name = 'cave:far'; ctx.add(o); sky.push(o); ctx.far = o;
  }
  { // claim tags on strings from heap to heap
    const all = new K.Shape(); all.lite = true; for (const n of floor.rooms) for (let t = 0, k = 0; t < 14 && k < (low ? 2 : 4); t++) { const ends = [r() * TAU]; ends.push(ends[0] + 1.6 + r() * 2.4); const p = ends.map(a => { let d = 1; while (d < n.r + 4 && at(rock, n.cx + Math.cos(a) * d, n.cz + Math.sin(a) * d) > 0) d += 0.25; const x = n.cx + Math.cos(a) * (d + 0.3), z = n.cz + Math.sin(a) * (d + 0.3); return [x, wallH * high(x, z) + 0.5, z, d]; }); if (p.some(q => q[1] < 4 || q[3] > n.r + 3)) continue; k++; const L = Math.hypot(p[0][0] - p[1][0], p[0][2] - p[1][2]), sag = 0.5 + L * 0.05, f = u => [lerp(p[0][0], p[1][0], u), Math.min(6.4, lerp(p[0][1], p[1][1], u)) - Math.sin(u * Math.PI) * sag + 0.9 * Math.sin(u * Math.PI), lerp(p[0][2], p[1][2], u)], pts = []; for (let i = 0; i <= 8; i++) pts.push(f(i / 8)); all.tube(pts, 0.014, C.cream, { k: 3, n: 12 }); const ry = Math.atan2(p[1][0] - p[0][0], p[1][2] - p[0][2]) + Math.PI / 2, m = Math.floor(L / 1.05); for (let i = 1; i < m; i++) K.tag(all, ...f(i / m), 0.8 + r() * 0.6, { ry: ry + (r() - 0.5) * 0.8, glow: 0.12 }); }
    if (all.verts) { const g = all.geometry(), a = g.attributes.aM, p = g.attributes.position; for (let i = 0; i < a.count; i++) a.setW(i, 0.9); const o = new THREE.Mesh(ctx.keep(g), swayMat); o.name = 'cave:strings'; ctx.add(o); sky.push(o); }
  }
  // ---- the claims desk's carousel: what nobody came back for goes round and round the lantern, and high over the desk
  const boss = floor.rooms.at(-1), peak = P.anchor.at(-1), round = (list, R, s, y, wob) => { const S = new K.Shape(); S.lite = true; list.forEach((fn, i) => { const a = i / list.length * TAU, c = [...dyes, ...warm][(i * 5) % 19], base = S.verts; S.at(mat(Math.cos(a) * R, y + Math.sin(i * 2.4) * wob, Math.sin(a) * R, 0.2, -a, 0.2, s), fn); for (let q = base; q < S.verts; q++) if (S.m[q * 4 + 3]) { S.c[q * 3] *= c.r; S.c[q * 3 + 1] *= c.g; S.c[q * 3 + 2] *= c.b; } }); const o = new THREE.Mesh(ctx.keep(S.geometry()), ctx.lostMat); o.name = 'cave:carousel'; ctx.add(o); return o; };
  const ringA = round([K.umbrella, s => K.suitcase(s), K.teddy, K.clock, K.umbrella, K.sock, K.key, K.radio, K.umbrella, K.hat, K.glove, s => K.lantern(s)], 2.7, 0.85, 0, 0.5), ringB = round([K.horse, K.umbrella, K.armchair, K.teddy, K.tallClock, K.umbrella, s => K.suitcase(s), K.bed, K.doorFrame, K.teddy, K.umbrella, K.trunk], boss.r * 0.62, 1.25, 0, 1.1); ringA.position.set(peak.x - peak.gx * 0.9, 6.0, peak.z - peak.gz * 0.9); ringB.position.set(boss.cx, 7.2, boss.cz); sky.push(ringB);
  const ask = new THREE.Mesh(G(K.askLantern), ctx.lostMat); ask.position.set(peak.x - peak.gx * 0.75, 1.75, peak.z - peak.gz * 0.75); ask.scale.setScalar(1.3); ask.rotation.y = peak.rot; ask.castShadow = true; ask.name = 'cave:lantern'; ctx.add(ask);
  // ---- paper planes, two or three to a room
  const pl = floor.rooms.flatMap((n, i) => Array.from({ length: i === floor.rooms.length - 1 ? 5 : 2 }, (_, k) => ({ n, a: r() * TAU, v: (0.22 + r() * 0.16) * (k % 2 ? 1 : -1), R: n.r * (0.42 + r() * 0.3), y: 2.3 + r() * 1.1, e: 0.6 + r() * 0.4 }))), planes = new THREE.InstancedMesh(G(K.plane), lost(ctx, 'plane', {}, { side: THREE.DoubleSide }), pl.length); planes.frustumCulled = false; planes.name = 'cave:planes'; ctx.add(planes);

  if (typeof window !== 'undefined') window.__lfms = [Math.round(performance.now() - t0), heap.n, Math.round(heap.t / 1000), still.n, Math.round(still.t / 1000)].join(' ');
  return { update(dt, { hero, time, above }) {
    skyU.uT.value = time; if (hero) for (const o of chunks) { const c = o.geometry.boundingSphere.center, d = above ? 0 : Math.hypot(c.x - hero.x, c.z - hero.z) - 10, n = o.geometry.index.count; o.geometry.setDrawRange(0, d > 38 ? n * 0.06 : d > 22 ? n * 0.24 : d > 10 ? n * 0.36 : d > 3 ? n * 0.7 : n); o.visible = d < 75; } for (const o of sky) o.visible = !above;
    if (hero) for (const o of solids) { const c = o.geometry.boundingSphere; o.castShadow = Math.hypot(c.center.x - hero.x, c.center.z - hero.z) - c.radius < 9; }      // a shadow far off is not worth drawing everything twice
    if (ctx.far) ctx.far.position.y = Math.sin(time * 0.12) * 0.8;
    ringA.rotation.y = time * 0.22; ask.visible = !above || peak.gx * ctx.U.uCam.value.x + peak.gz * ctx.U.uCam.value.y > -0.2; ringA.visible = ask.visible;
    if (hero) { const d = Math.atan2(hero.x - ask.position.x, hero.z - ask.position.z) - peak.rot, w = peak.rot + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -1.1, 1.1); ask.rotation.y += (w - ask.rotation.y) * Math.min(1, dt * 1.5); ask.rotation.z = Math.sin(time * 0.6) * 0.05; }      // the question is always for you ringB.rotation.y = -time * 0.07;
    pl.forEach((p, i) => { const a = p.a + time * p.v, d = Math.sign(p.v), x = p.n.cx + Math.cos(a) * p.R, z = p.n.cz + Math.sin(a) * p.R * p.e, vx = -Math.sin(a) * p.R * d, vz = Math.cos(a) * p.R * p.e * d; planes.setMatrixAt(i, M.compose(V.set(x, p.y + Math.sin(a * 3 + i) * 0.45, z), Q.setFromEuler(E.set(-Math.cos(a * 3 + i) * 0.25 * d, Math.atan2(vx, vz), d * -0.45, 'YXZ')), S.setScalar(0.62))); }); planes.instanceMatrix.needsUpdate = true;
    if (hero) { let moved = false; doors.forEach((d, i) => { const want = 0.35 + 1.25 * step(4.5, 1.6, Math.hypot(d.x - hero.x, d.z - hero.z)), n = d.open + (want - d.open) * Math.min(1, dt * 2.4); if (Math.abs(n - d.open) < 1e-4) return; d.open = n; leaf.setMatrixAt(i, swing(d)); moved = true; }); if (moved) leaf.instanceMatrix.needsUpdate = true; }
  } };
}
function whiteTint(ctx, g) { const q = g.clone(), a = q.attributes.aM; for (let i = 0; i < a.count; i++) a.setW(i, 1); return ctx.keep(q); }
function board(s) { s.box(0, 0, -0.1, 0.72, 0.06, 0.62, '#ffffff', { tint: true, b: 0.012 }); }
function upright(s) { s.box(0, 0.5, 0.17, 0.09, 1.02, 0.08, '#ffffff', { tint: true, b: 0.015 }); }
function bunny(s) { s.ball(0, 0.14, 0, 0.13, '#ffffff', { tint: true, n: 8, rough: 1 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.05 + (i % 3) * 0.08; s.ball(Math.cos(a) * 0.1, y, Math.sin(a) * 0.1, 0.075, i % 2 ? '#ffffff' : '#d8cfe6', { tint: true, n: 5, rough: 1 }); } for (const k of [-1, 1]) s.ball(k * 0.05, 0.19, 0.115, 0.022, '#fff4d8', { n: 5, glow: 0.6 }).ball(k * 0.05, 0.19, 0.133, 0.011, C.night, { n: 4 }); }
function rugMat(ctx) { return ctx.material({ surface: 'srfw_cloth', key: 'laf-rug', pars: 'varying vec2 vRug, vRs;', vertex: 'vRs = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vRug = position.xz * vRs;',
  fragment: `vec3 cf = caveField(vCave.xz); vec3 bc = diffuseColor.rgb; vec2 hs = vRs * 0.5, q = abs(vRug), e = hs - q; float fr = e.y < 0.14 ? step(0.45, fract(vRug.x * 13.0)) : 1.0; if (fr < 0.5) discard; float ed = min(e.x, e.y - 0.14); vec3 k = bc * 0.42; float mo = max(q.x / (hs.x - 0.5), q.y / (hs.y - 0.7));
    vec2 z = abs(fract(vRug * 2.6) - 0.5); k = mix(k, bc * 0.62, step(z.x + z.y, 0.26)); float dm = q.x / hs.x + q.y / hs.y; k = mix(k, vec3(0.40, 0.24, 0.13), step(abs(dm - 0.62), 0.025)); k = mix(k, bc * 0.8 + 0.03, step(dm, 0.55)); k = mix(k, vec3(0.10, 0.06, 0.19), step(dm, 0.36)); k = mix(k, vec3(0.46, 0.28, 0.15), step(dm, 0.14));
    if (ed < 0.42) { k = vec3(0.095, 0.060, 0.18); float zz = abs(fract((e.x < e.y - 0.14 ? vRug.y : vRug.x) * 3.2) - 0.5) * 0.36 + 0.12; k = mix(k, bc * 0.7, step(abs(ed - zz), 0.045)); } if (abs(ed - 0.42) < 0.03 || ed < 0.04) k = vec3(0.42, 0.26, 0.14); if (e.y < 0.14) k = vec3(0.50, 0.42, 0.34);
    float li = smoothstep(-0.2, 0.8, cf.b); diffuseColor.rgb = k * (0.75 + 0.4 * caveNoise(vCave.xz * 1.3)) * mix(1.0, 0.7, li);` }, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }

// ------------------------------------------------------------------ the set pieces: +z looks into the room, the wall is at z = 0, the heap behind it
const dyeing = (S, c, fn) => { const q = new THREE.Color(c), base = S.verts; fn(S); for (let i = base; i < S.verts; i++) if (S.m[i * 4 + 3]) { S.c[i * 3] *= q.r; S.c[i * 3 + 1] *= q.g; S.c[i * 3 + 2] *= q.b; S.m[i * 4 + 3] = 0; } return S; };
const put = (S, x, y, z, k, ry, c, fn, rx = 0, rz = 0) => dyeing(S, c, S => S.at(mat(x, y, z, rx, ry, rz, k), fn));
/** A bank of cases to stand things on, w wide and h high. */
function bank(S, r, w, h) { for (let x = -w / 2; x < w / 2; x += 0.95) for (let y = -0.05; y < h; y += 0.62) put(S, x + (r() - 0.5) * 0.4, y, -0.25 - y * 0.35 - r() * 0.2, 1.1 + r() * 0.2, (r() - 0.5) * 0.5, DYES[Math.floor(r() * DYES.length)], r() < 0.3 ? K.trunk : s => K.suitcase(s)); }
function arrivals(S, r) { bank(S, r, 5.6, 1.2); put(S, 0, 1.25, -1.3, 1.25, 0, C.rose, K.doorFrame); put(S, 0, 1.25, -1.45, 1.25, 0, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, '#ffcf90', { b: 0, glow: 1 })); put(S, -0.66, 1.25, -1.25, 1.25, -1.9, C.teal, K.doorLeaf); for (let i = 0; i < 5; i++) S.box(0, 0.12 + i * 0.25, 0.3 - i * 0.32, 1.7 - i * 0.06, 0.25, 0.5, i % 2 ? C.wood : C.wood2, { b: 0.03 }).box(0, 0.25 + i * 0.25, 0.32 - i * 0.32, 0.9, 0.012, 0.46, C.plum, { b: 0 }); put(S, -2.2, 1.1, -0.9, 1.5, 0.4, WARM[4], s => K.teddy(s, 10)); put(S, 2.1, 1.1, -0.9, 1.1, -0.3, C.lilac, K.tallClock); put(S, 3.1, 1.3, -1, 1.7, 0, C.coral, K.umbrella, 0.3, -0.35); }
function giantTeddy(S, r) { bank(S, r, 5.8, 0.7); put(S, 0.1, 0.1, -1.0, 4.0, 0.1, '#c79aa8', s => K.teddy(s, 16, { eye: false }), 0.02, 0.1); put(S, -2.6, 0.7, -0.5, 1.2, 0.5, DYES[0], K.trunk); put(S, 2.5, 0.75, -0.4, 1.3, -0.5, WARM[4], s => K.teddy(s, 9)); put(S, 1.9, 0.2, 0.15, 1.1, -0.2, C.teal, K.ballToy); put(S, 0.1, 3.95, -0.9, 2.2, 0.4, C.indigo, K.hat, 0, -0.12); }
function sockLine(S, r) { bank(S, r, 5.6, 0.7); for (const k of [-1, 1]) put(S, k * 2.7, 0.3, -0.7, 1.45, -k * 0.2, C.mauve, K.tallClock); const pts = []; for (let i = 0; i <= 10; i++) pts.push([-2.7 + i * 0.54, 4.0 - Math.sin(i / 10 * Math.PI) * 0.75, -0.45]); for (const dy of [0, -1.25]) { S.tube(pts.map(p => [p[0], p[1] + dy, p[2] + dy * -0.15]), 0.02, C.cream, { k: 4 }); for (let i = 1; i < 10; i++) { const p = pts[i], c = i === 5 && !dy ? C.coral : DYES[(i * 3 + (dy ? 5 : 0)) % DYES.length]; put(S, p[0], p[1] + dy - 1.02, p[2] - dy * 0.15, 1.35, (r() - 0.5) * 1.2, c, i % 4 === 3 ? K.glove : K.sock); } } }
function clockWall(S, r) { bank(S, r, 5.6, 0.6); [[0, 2.9, 3.3, 0], [-1.9, 1.7, 1.9, 0.2], [1.85, 1.8, 2.1, -0.2], [-1.9, 3.6, 1.5, 0.1], [2.0, 3.8, 1.4, -0.1], [-0.75, 0.75, 1.6, 0.1], [0.85, 0.7, 1.3, -0.2]].forEach(([x, y, k, a], i) => put(S, x, y - 0.36 * k, -0.6 - (y > 2.5 ? 0.25 : 0), k, a, DYES[(i * 4) % DYES.length], s => K.clock(s, { glow: 0.5 }), 0, (r() - 0.5) * 0.3)); put(S, -3, 0.3, -0.6, 1.3, 0.25, C.mauve, K.tallClock); put(S, 3, 0.3, -0.6, 1.4, -0.25, C.rose, K.tallClock); }
function reading(S, r) { for (let x = -2.4; x <= 2.4; x += 0.48) for (let y = 0; y < 3.3; y += 0.62) { if (y > 2.4 && Math.abs(x) > 1.6 + r() * 0.8) continue; S.box(x, y + 0.02, -0.5, 0.5, 0.06, 0.6, C.wood2, { b: 0.01 }); for (let i = 0; i < 3; i++) put(S, x - 0.15 + i * 0.15, y + 0.05, -0.45, 0.95 + r() * 0.15, Math.PI / 2, DYES[Math.floor(r() * DYES.length)], s => K.book(s), 0, i === 2 && r() < 0.4 ? 0.3 : 0); } for (const x of [-2.65, 2.65]) S.box(x, 1.5, -0.45, 0.14, 3.1, 0.62, C.wood, { b: 0.03 }); for (let i = 0; i < 9; i++) S.box(2.0 - i * 0.05, 0.25 + i * 0.36, 0.05 - i * 0.05, 0.5, 0.05, 0.06, C.gold, { b: 0.01 }); for (const k of [-0.27, 0.27]) S.box(1.8 + k, 1.75, -0.15, 0.06, 3.5, 0.07, C.gold, { rx: -0.13, rz: 0.12, b: 0.01 }); put(S, -0.6, 3.0, -0.4, 1.7, 0.2, WARM[4], s => K.teddy(s, 9)); put(S, 0.7, 3.05, -0.4, 1.8, 0, C.gold, s => K.lantern(s)); }
function umbrellaTree(S, r) { bank(S, r, 4.6, 0.8); S.tube([[0, 0.4, -0.7], [0.15, 1.6, -0.75], [-0.1, 2.7, -0.7], [0.1, 3.8, -0.8]], 0.16, C.wood, { k: 8 }); [[0, 3.5, -0.8, 2.3, 0, 0], [-1.35, 2.7, -0.75, 1.7, 0.2, 0.55], [1.4, 2.9, -0.8, 1.75, 0.2, -0.5], [-0.8, 1.7, -0.75, 1.15, 0.4, 0.4], [1.0, 1.6, -0.75, 1.15, 0.4, -0.45], [-2.1, 3.5, -0.9, 1.4, 0, 0.4], [2.1, 3.7, -1, 1.5, 0, -0.3]].forEach(([x, y, z, k, rx, rz], i) => { put(S, x, y - 0.4, z, k, i, [C.rose, C.gold, C.lilac, C.coral, C.teal, C.mauve, C.blush][i], s => K.umbrella(s, 8, { stripe: i % 2 === 0, glow: 0.14 }), rx, rz); if (i) S.tube([[x * 0.1, y - 0.7, -0.7], [x * 0.6, y - 0.5, (z - 0.7) / 2], [x, y - 0.3, z]], 0.05, C.wood, { k: 5, n: 5 }); if (i < 5) K.tag(S, x + 0.4, y + 0.2 * k, z + 0.5, 1.8, { glow: 0.2 }); }); put(S, 0.5, 0.8, 0.0, 1.8, 0, C.gold, s => K.lantern(s)); }
function stairWell(S, r) { bank(S, r, 5.8, 0.9); S.at(mat(0.2, 0.5, -0.9, 0, 0.9, 0, 1.05), s => K.stairs(s, 13, 1.7)); const a = 13 * 0.42 - 0.9; put(S, 0.2 + Math.cos(a) * 1.5, 6.05, -0.9 + Math.sin(a) * 1.5, 0.95, 0.3, C.coral, K.doorFrame); put(S, 0.2 + Math.cos(a) * 1.5, 6.05, -0.95 + Math.sin(a) * 1.5, 0.95, 0.3, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, '#ffc690', { b: 0, glow: 1 })); put(S, -2.5, 0.2, -0.5, 1, 0.3, C.plum, s => K.luggageTower(s, r, 8)); put(S, 2.6, 0.2, -0.5, 1, 0.3, C.plum, s => K.luggageTower(s, r, 7)); }
function doorStack(S, r) { bank(S, r, 6, 0.5); [[-1.5, 0.35, -0.6, 0.15], [0.05, 0.2, -0.35, 0], [1.6, 0.4, -0.6, -0.15], [-0.85, 2.95, -1.1, 0.1], [0.85, 2.9, -1.1, -0.12], [0, 5.5, -1.5, 0.05]].forEach(([x, y, z, a], i) => { put(S, x, y, z, 1, a, DYES[(i * 5 + 3) % DYES.length], K.doorFrame, 0, (r() - 0.5) * 0.12); put(S, x, y, z - 0.08, 1, a, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, i % 2 ? '#ffb676' : '#b77fe0', { b: 0, glow: i % 2 ? 0.95 : 0.5 })); if (i !== 1) put(S, x - 0.53, y, z + 0.06, 1, a - 0.5 - r() * 1.1, DYES[(i * 3) % DYES.length], K.doorLeaf); }); }
function lanternPeak(S, r) { bank(S, r, 7.4, 1.7); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI, x = Math.cos(a) * 3.1; put(S, x, 1.5 + Math.sin(a) * 0.4, -0.5 - Math.sin(a) * 0.8, 1.1 + r() * 0.5, (r() - 0.5), DYES[(i * 5) % DYES.length], [K.umbrella, s => K.teddy(s, 9), K.trunk, K.hat, K.tallClock][i % 5], (r() - 0.5) * 0.4, -x * 0.1); } for (const k of [-1, 1]) { S.tube([[k * 0.5, 7.4, -0.75], [k * 2.2, 6.2, -0.9], [k * 4.2, 6.4, -1.3]], 0.03, C.cream, { k: 4 }); for (let i = 1; i < 8; i++) { const u = i / 8; K.tag(S, k * lerp(0.5, 4.2, u), 7.35 - Math.sin(u * Math.PI) * 0.95 - u * 0.95, lerp(-0.75, -1.3, u), 1.9, { glow: 0.3 }); } } }
