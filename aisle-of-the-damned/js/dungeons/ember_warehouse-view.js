// How The Ember Warehouse looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
//
// The idea: the building fell into the mountain and nobody clocked out. Its walls are real pallet racks (they stand in a
// recess of the rock line, so what you see is what you bump into), broken by basalt columns where the cavern shows and by
// melted metal pouring through. Cold blue-grey steel and cold work lights against lava, never one orange soup.
//
//   plan(floor)     walks every wall once and says what stands there, bay by bay: rack | basalt | panel | dock | fall | furnace
//   E_GLSL          the lava, the ember ramp and the cracks, shared by the ground, the walls, the slag and the furnace
//   build(ctx)      racks, bridges' lava, falls, conveyors, crane, furnace, flames, sparks
// The meshes themselves are made in ember_warehouse-kit.js; the set pieces and what lies on the roof in ember_warehouse-set.js.
import { fill, runs, noise3 } from '../cave-view.js';
import { sample, gradient, ceilingAt } from '../cave.js';
import { rng } from '../rng.js';
import { LEADS } from './ember_warehouse.js';
import * as K from './ember_warehouse-kit.js';
import * as SET from './ember_warehouse-set.js';
import { B, C } from './ember_warehouse-kit.js';

const LEVEL = -1.15, BAY = 2.5, SLOPE = 1.263;          // where the lava lies; a bay of wall; metres on the ground behind which one metre of height hides (the classic camera's pitch)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const DEPTH = { rack: 1.12, basalt: 0.95, panel: 0.2, pipes: 0.45, dock: 1.15, burn: 1.15, office: 1.15, clock: 0.2, fall: 0.3, furnace: 2.4, plain: 0 }, FLAT = { rack: 1, dock: 1, burn: 1, office: 1 };

const E_GLSL = /* glsl */`
  vec2 eH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  vec3 eVor(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = eH2(i + g), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b) - sqrt(a), id); }
  // heat 0..1 -> dull red, red-orange, orange; white only at the very top
  vec3 emberRamp(float h) { h = clamp(h, 0.0, 1.0); return vec3(0.52, 0.020, 0.003) * smoothstep(0.02, 0.34, h) + vec3(1.15, 0.25, 0.012) * smoothstep(0.3, 0.68, h) + vec3(0.75, 0.46, 0.03) * smoothstep(0.64, 0.9, h) + vec3(0.9, 1.1, 0.6) * smoothstep(0.9, 1.0, h); }
  // rafts of crust two metres and more across, drifting; the metal shows between them. x: heat, y: how thick the crust is, z: which raft
  vec3 lavaAt(vec2 p, float t) {
    vec2 w = vec2(caveNoise(p * 0.22 + vec2(t * 0.03, 3.1)), caveNoise(p * 0.22 + vec2(7.3, -t * 0.026))), q = p + (w - 0.5) * 3.2 + (vec2(caveNoise(p * 1.5 + 11.0), caveNoise(p * 1.5 + 23.0)) - 0.5) * 0.55 + vec2(t * 0.075, t * 0.05);
    vec3 v = eVor(q * 0.43), v2 = eVor(q * 1.45 + 4.0); float n = caveNoise(p * 2.3 + t * 0.12), sunk = smoothstep(0.5, 0.92, caveNoise(q * 0.5 - t * 0.04));
    float gap = smoothstep(0.075 + sunk * 0.2 + n * 0.05, 0.0, v.y), core = smoothstep(0.022 + sunk * 0.07, 0.0, v.y) * (0.35 + 0.65 * n), fine = smoothstep(0.075, 0.0, v2.y) * (0.16 + 0.42 * sunk) * (0.4 + 0.8 * n);
    float open = 0.34 + 0.66 * smoothstep(0.36, 0.6, caveNoise(q * 0.62 + 31.0)); return vec3(clamp(max((gap * 0.6 + core * 0.34) * open, fine) + smoothstep(0.42, 0.0, v.y) * 0.1, 0.0, 1.0), smoothstep(0.02, 0.3, v.y) * (0.7 + 0.5 * v2.x), v.z); }
  // small stones and joints catch the light: bend the normal by the height h (metres)
  vec3 eBump(vec3 nor, vec3 vp, float h) { vec3 a = dFdx(vp), b = dFdy(vp), r1 = cross(b, nor), r2 = cross(nor, a); float d = dot(a, r1); return normalize(abs(d) * nor - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2) + 1e-9 * nor); }`;
// Seen from above only: sheets of iron, and every five metres or so perhaps a hole one looks into (torn teeth, the joists, the lava far below
// them) or a skylight with the cold of the night shift behind it. d: metres into the building from the edge of the room
const E_GLSL_CAP = /* glsl */`{ vec2 rp = vCave.xz; float d = -caveField(rp).r, r2 = caveNoise(rp * 1.9), turn = floor(caveNoise(rp * 0.05 + 9.0) * 3.0) * 0.6 + 0.35, co = cos(turn), si = sin(turn); vec2 q = vec2(rp.x * co - rp.y * si, rp.x * si + rp.y * co), sh = q / vec2(1.9, 2.8) + vec2(0.0, 0.5 * mod(floor(q.x / 1.9), 2.0)), id = floor(sh), e = (0.5 - abs(fract(sh) - 0.5)) * vec2(1.9, 2.8), away = -vec2(uCam.x * co - uCam.y * si, uCam.x * si + uCam.y * co) * ${SLOPE.toFixed(3)};
    float px = length(fwidth(rp)), h1 = caveHash(id + 1.0), rib = abs(fract(q.x * 4.2 + h1) - 0.5) * 2.0, seam = smoothstep(0.05 + px, 0.015, min(e.x, e.y)), rust = smoothstep(0.45, 0.7, caveNoise(vec2(q.x * 1.2, q.y * 0.3) + h1 * 5.0));
    vec3 c = mix(vec3(0.056, 0.074, 0.106), vec3(0.078, 0.042, 0.032), rust) * (0.6 + 0.75 * h1) * mix(1.0, 0.55 + 0.8 * rib, smoothstep(0.12, 0.05, px)) * (1.0 - 0.75 * seam) * (0.7 + 0.6 * r2) * (1.0 + 0.7 * smoothstep(0.10, 0.05, abs(e.y - 0.12)) * (1.0 - seam)), glow = vec3(0.0);
    const vec2 G = vec2(5.7, 5.0); vec2 gi = floor(q / G), gh = eH2(gi + 7.0), gp = q - (gi + 0.5) * G - (gh - 0.5) * vec2(1.4, 1.2), half2 = vec2(1.35 + gh.x * 0.6, 0.85 + gh.y * 0.5); float kind = caveHash(gi + 21.0), inner = smoothstep(1.35, 1.6, d);
    if (kind < 0.27) { // torn open. The teeth follow the ribs; what lies deeper slides away from the lens
      #define TEAR(o) (min(half2.x - abs(gp.x + (o).x), half2.y - abs(gp.y + (o).y)) - abs(fract((gp.x + (o).x) * 2.1 + gh.y) - 0.5) * 0.5 * step(half2.x - abs(gp.x + (o).x) - 0.2, 99.0) + (caveNoise((q + (o)) * vec2(2.2, 0.9) + 40.0) - 0.5) * 0.5)
      float t0 = TEAR(vec2(0.0)), hole = smoothstep(0.0, 0.02 + px, t0) * inner, lip = smoothstep(-0.16, -0.02, t0) * (1.0 - hole) * inner; vec2 q1 = q + away * 0.22, q2 = q + away * 0.5, fl = rp - uCam * ${(SLOPE * 3.4).toFixed(2)};
      float shade = smoothstep(0.0, 0.05, TEAR(away * 0.10)), jo = smoothstep(0.085 + px, 0.075, abs(fract(q1.y / 1.05) - 0.5) * 1.05), be = smoothstep(0.13 + px, 0.12, abs(fract(q2.x / 1.9 + 0.3) - 0.5) * 1.9), jl = smoothstep(0.02, 0.075, abs(fract(q1.y / 1.05) - 0.5) * 1.05);
      vec3 L = lavaAt(fl * 1.15, uTimeC); vec3 deep = vec3(0.020, 0.016, 0.022) * (0.4 + L.y), dg = emberRamp(L.x * 0.82) * 0.75 + vec3(0.07, 0.012, 0.002) * (1.0 - L.y); deep = mix(deep, vec3(0.030, 0.036, 0.050), be); dg *= 1.0 - be; deep = mix(deep, vec3(0.055, 0.066, 0.088) * (0.6 + 0.6 * r2), jo); dg = mix(dg, vec3(0.10, 0.020, 0.003) * jl, jo); deep = mix(vec3(0.030, 0.034, 0.044), deep, shade); dg *= shade;
      c = mix(c * (1.0 + 2.0 * lip), deep, hole); glow = dg * hole + vec3(0.10, 0.022, 0.003) * smoothstep(-0.05, 0.0, t0) * (1.0 - hole) * inner; }
    else if (kind < 0.42) { // a skylight: an iron frame, eight panes, some of them out
      vec2 ab = vec2(1.25, 0.8) - abs(gp); float bx = min(ab.x, ab.y), in_ = smoothstep(0.0, 0.02 + px, bx) * inner, fr = 1.0 - smoothstep(0.10, 0.12, bx); vec2 pn = (gp + vec2(1.25, 0.8)) / vec2(0.625, 0.8), pe = (0.5 - abs(fract(pn) - 0.5)) * vec2(0.625, 0.8); float bar = max(fr, smoothstep(0.035 + px, 0.028, min(pe.x, pe.y))), ph = caveHash(floor(pn) + gi * 5.0), out_ = step(ph, 0.24), grime = caveNoise(q * 3.0) * 0.6 + caveNoise(q * 9.0) * 0.4;
      vec3 pane = mix(vec3(0.05, 0.075, 0.11) * (0.6 + 0.6 * grime), vec3(0.008), out_); c = mix(c, mix(pane, vec3(0.10, 0.125, 0.16), bar), in_); glow = vec3(0.070, 0.155, 0.30) * (0.30 + 0.75 * smoothstep(0.65, 0.25, grime)) * (0.55 + 0.6 * ph) * (1.0 - bar) * (1.0 - out_) * in_ + vec3(0.020, 0.040, 0.075) * smoothstep(0.55, 0.0, -bx) * (1.0 - in_) * inner; }
    float kerb = smoothstep(1.02, 0.94, d); c = mix(c, vec3(0.105, 0.122, 0.155) * (0.75 + 0.5 * r2) * (1.0 - 0.5 * smoothstep(0.05, 0.02, abs(d - 0.5))), kerb); glow *= 1.0 - kerb;
    float fade = smoothstep(6.6, 3.4, d); diffuseColor.rgb = c * smoothstep(8.0, 4.0, d); vCapGlow = glow * fade; }`;
// From behind the hero: whatever comes between the lens and him, or right in front of it, melts away
const GROUND = /* glsl */`if (uCut < 0.02) { vec3 gh = vec3(uHero.x, 1.15, uHero.y) - cameraPosition, gq = vCave - cameraPosition; float gl = length(gh); if (gl > 1.7) { float ga = dot(gq, gh) / gl, gw = length(gq - gh / gl * ga), gk = max(smoothstep(0.35 + 0.75 * ga / gl, 0.15 + 0.5 * ga / gl, gw) * smoothstep(gl - 0.3, gl - 0.8, ga) * 0.94, smoothstep(1.7, 0.8, length(gq))); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < gk) discard; } }`;
// the ladle hangs just where the lens behind the hero flies: there it goes as a whole, not in slices
const LOAD = 'if (uCut < 0.02 && distance(cameraPosition.xz, uHero.xy) > 1.7 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(2.8, 4.8, distance(vCave, cameraPosition))) discard;';
const FADE = /* glsl */`
  if (uCut > 0.02 && vCave.y > 1.3) { vec2 fg = vCave.xz - uCam * vCave.y * ${SLOPE.toFixed(3)} - uHero.xy; float fu = dot(fg, -uCam), fs = length(fg + uCam * clamp(fu, 0.0, 2.3)), nearer = smoothstep(-0.2, 0.6, dot(vCave.xz - uHero.xy, uCam));
    float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dn < uCut * nearer * smoothstep(2.6, 1.2, fs) * 0.86) discard; }
  GROUND`.replace('GROUND', GROUND);
const NEAR = 'if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(1.2, 3.4, distance(vCave, cameraPosition))) discard;';

// ------------------------------------------------------------------ what stands along the walls
const PLANS = new WeakMap();
export function plan(floor) {
  let P = PLANS.get(floor); if (P) return P; PLANS.set(floor, P = { bays: [], runs: [], depth: new Map(), falls: [], docks: [], furnace: null, burn: null, offices: [], clocks: [], belts: [], pools: [] });
  const { rock, pit } = floor, o = fill(floor, k => rock[k]), N = noise3((floor.seed * 7 + 3) | 0), r = rng((floor.seed * 29 + 11) | 0), lava = floor.pitKind ? (x, z) => sample(floor, pit, x, z) : () => 9;
  const inRoom = (x, z) => { let best = null, bd = 1; for (const n of floor.rooms) { const d = Math.hypot(x - n.cx, z - n.cz) / (n.r + 1.5); if (d < bd) { bd = d; best = n; } } return best; };
  // the wall's mesh eases the corners out of the outline (js/cave-view.js): the bays follow the same line, or the wall stands in front of its own racks
  const lines = runs(o); for (const { v, closed } of lines) { const c = v.map(i => [o.pos[i * 2], o.pos[i * 2 + 1]]), m = v.length; for (let i = 0; i < m; i++) { if (!closed && (!i || i === m - 1)) continue; const a = c[(i + m - 1) % m], b = c[(i + 1) % m]; o.pos[v[i] * 2] = c[i][0] * 0.5 + (a[0] + b[0]) * 0.25; o.pos[v[i] * 2 + 1] = c[i][1] * 0.5 + (a[1] + b[1]) * 0.25; } }
  const list = lines.map(run => {
    const n = run.v.length, m = n + (run.closed ? 1 : 0), pt = [], nm = [], len = [0];
    for (let i = 0; i < m; i++) { const v = run.v[i % n], x = o.pos[v * 2], z = o.pos[v * 2 + 1]; let g = gradient(floor, rock, x, z, 0.6); if (!g[0] && !g[1]) g = [1, 0]; pt.push([x, z]); nm.push(g); if (i) len.push(len[i - 1] + Math.hypot(x - pt[i - 1][0], z - pt[i - 1][1])); }
    return { pt, nm, len, total: len[m - 1] };
  });
  // the furnace: a straight stretch of the boss room's wall that looks at the camera, away from the door
  const boss = floor.rooms.at(-1), doors = floor.links.filter(l => l.b === boss.i || l.a === boss.i).map(l => l.pts[Math.max(0, l.pts.length - 2)]); let best = -9;
  for (const R of list) for (let i = 0; i < R.pt.length; i++) {
    const [x, z] = R.pt[i], [nx, nz] = R.nm[i]; if (Math.hypot(x - boss.cx, z - boss.cz) > boss.r + 1) continue; const at = d => { let j = i; while (j > 0 && j < R.pt.length - 1 && Math.abs(R.len[j] - R.len[i]) < Math.abs(d)) j += Math.sign(d); return j; };
    const a = R.pt[at(-5)], b = R.pt[at(5)], bow = Math.abs((a[0] - x) * nx + (a[1] - z) * nz) + Math.abs((b[0] - x) * nx + (b[1] - z) * nz), door = Math.min(99, ...doors.map(p => Math.hypot(p[0] - x, p[1] - z)));
    const s = (nx * 0.7071 + nz * 0.7071) * 2.6 - bow * 0.5 - Math.max(0, 11 - door) * 0.35 - Math.max(0, 7 - Math.hypot(floor.exit[0] - x, floor.exit[1] - z)) * 0.2 - Math.max(0, lava(x + nx * 1.2, z + nz * 1.2)) * 0.6; if (s > best) { best = s; P.furnace = { x, z, nx, nz, rot: Math.atan2(nx, nz), room: boss.i }; }
  }
  // it stands in its moat with its lip at the edge, as far out over the lava as the lava goes: closer to the stage, bigger on the screen
  { const F = P.furnace; let out = 0; for (let d = 0.4; d < 3.4; d += 0.1) if (lava(F.x + F.nx * d, F.z + F.nz * d) < -0.1) out = d; F.out = clamp(out - 1.15, 0.35, 2.2); }
  const F = P.furnace, start = floor.rooms[0]; let lastFall = [], docks = 0;
  for (const R of list) {
    const n = Math.max(1, Math.round(R.total / BAY)), L = R.total / n; R.kinds = []; let j = 0;
    const at = s => { while (j < R.len.length - 2 && R.len[j + 1] < s) j++; const t = clamp((s - R.len[j]) / ((R.len[j + 1] - R.len[j]) || 1), 0, 1), p = R.pt[j], q = R.pt[j + 1] || p, a = R.nm[j], b = R.nm[j + 1] || a; let nx = a[0] + (b[0] - a[0]) * t, nz = a[1] + (b[1] - a[1]) * t; const l = Math.hypot(nx, nz) || 1; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, nx / l, nz / l]; };
    let prev = at(0); R.bays = []; for (let i = 0; i < n; i++) {
      const mid = at((i + 0.5) * L), next = at((i + 1) * L), dx = next[0] - prev[0], dz = next[1] - prev[1], ch = Math.hypot(dx, dz), cx = (prev[0] + next[0]) / 2, cz = (prev[1] + next[1]) / 2; let nx = -dz / ch, nz = dx / ch; if (nx * mid[2] + nz * mid[3] < 0) { nx = -nx; nz = -nz; }
      const bow = Math.hypot(mid[0] - cx, mid[1] - cz), turn = prev[2] * next[2] + prev[3] * next[3], straight = ch > 2.1 && bow < 0.34 && turn > 0.72, deep = d => sample(floor, rock, cx - nx * d, cz - nz * d) < -d * 0.82, hot = lava(mid[0] + nx * 0.8, mid[1] + nz * 0.8) < 0, room = inRoom(cx, cz), zone = N(cx / 12, 1.5, cz / 12);
      let kind = 'plain'; const full = straight && deep(1.3);
      if (F && Math.hypot(cx - F.x, cz - F.z) < 7 && nx * F.nx + nz * F.nz > 0.5) kind = 'furnace';
      else if (straight && hot && deep(1.2) && !lastFall.some(f => Math.hypot(f[0] - cx, f[1] - cz) < (room?.type === 'boss' ? 9 : 7)) && !(F && Math.hypot(cx - F.x, cz - F.z) < 10.5)) { kind = 'fall'; lastFall.push([cx, cz]); }
      else if (full && room === start && docks < 3 && nx * 0.7 + nz * 0.7 > -0.1) { kind = 'dock'; docks++; }
      else if (full && zone < 0.16) kind = r() < 0.12 ? 'panel' : 'rack';
      else if (deep(1.15) && ch > 1.7) kind = 'basalt';
      else if (straight && deep(0.6)) kind = zone < 0.05 ? 'panel' : 'pipes';
      const bay = { kind, x: cx, z: cz, nx, nz, rot: Math.atan2(nx, nz), sx: ch / BAY, hot, room, v: r.int(0, 999), run: R, i, full, straight }; P.bays.push(bay); R.bays.push(bay); prev = next;
    }
    // basalt never runs on for long: the building always shows through
    let same = 0; for (const b of R.bays) { if (b.kind !== 'basalt') { same = 0; continue; } if (++same > 2) { if (b.full) { b.kind = b.v % 3 ? 'rack' : 'panel'; same = 0; } else if (b.straight) { b.kind = 'pipes'; same = 0; } } }
    R.L = L; R.n = n;
  }
  // every lair has its foreman's office, on the wall one looks at, and the clocks beside it; the best dock of the first room has the lorry that burns
  const doorAt = (b, m) => floor.links.some(l => l.pts.some((p, i) => i && segD(b.x, b.z, l.pts[i - 1], p) < m)), facing = b => b.nx * 0.7 + b.nz * 0.7, pickBay = (n, ok) => P.bays.filter(b => b.room === n && b.straight && !b.hot && ok(b)).sort((a, b) => facing(b) - facing(a))[0];
  for (const n of floor.rooms) if (n.type === 'lair') { const o = pickBay(n, b => b.full && !doorAt(b, 2.6)); if (!o) continue; o.kind = 'office'; P.offices.push(o); const k = o.run.bays, c = [k[o.i + 1], k[o.i - 1]].find(b => b && b.straight && !b.hot && b.kind !== 'fall'); if (c) { c.kind = 'clock'; P.clocks.push(c); } }
  { const b = pickBay(start, b => b.full && b.kind !== 'fall' && Math.hypot(b.x - floor.portal[0], b.z - floor.portal[1]) > 3); if (b) { b.kind = 'burn'; P.burn = b; } }
  for (const b of P.bays) { if (b.kind === 'fall') P.falls.push(b); if (b.kind === 'dock') P.docks.push(b); b.run.kinds.push(b.kind); }
  for (const R of list) R.pt.forEach(([x, z], i) => { const kind = R.kinds[Math.min(R.n - 1, Math.floor(R.len[i] / R.L))], c = Math.floor(x) + ',' + Math.floor(z); let a = P.depth.get(c); if (!a) P.depth.set(c, a = []); a.push([x, z, kind]); });
  // conveyors: out from the wall over the lava as far as it reaches, clear of the bridges
  for (const b of P.bays) {
    if (!b.hot || b.kind === 'fall' || b.kind === 'furnace' || b.room?.type === 'boss' || P.belts.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 6)) continue; let L = 0;
    for (let d = 0.5; d < 9; d += 0.25) { const x = b.x + b.nx * d, z = b.z + b.nz * d; if (lava(x, z) > -0.75 || sample(floor, rock, x, z) < 0.3 || floor.bridges.some(q => { const ax = q.b[0] - q.a[0], az = q.b[1] - q.a[1], t = clamp(((x - q.a[0]) * ax + (z - q.a[1]) * az) / (ax * ax + az * az), 0, 1); return Math.hypot(x - q.a[0] - ax * t, z - q.a[1] - az * t) < q.w / 2 + 1.1; })) { if (d > 1.2) break; else continue; } L = d; }
    if (L > 2.4) P.belts.push({ x: b.x, z: b.z, nx: b.nx, nz: b.nz, rot: b.rot, L: Math.min(L, 6.5), v: b.v });
  }
  // the ring round the stage is not one thing: a stretch (away from the falls and the furnace, on a side one sees from above) has gone cold and blue, one is burnt black, and one tower is on its way down
  { const x0 = Math.atan2(floor.exit[1] - boss.cz, floor.exit[0] - boss.cx), f = Math.atan2(F.z - boss.cz, F.x - boss.cx), off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); let bs = -9, burnt = x0 + 2, e = x0; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, s = Math.min(1, ...P.falls.filter(q => Math.hypot(q.x - boss.cx, q.z - boss.cz) < boss.r + 4).map(q => off(a, Math.atan2(q.z - boss.cz, q.x - boss.cx)))) * 2 + Math.min(1.15, off(a, f)) * 5 - (Math.cos(a) + Math.sin(a)) * 0.7; if (s > bs) { bs = s; e = a; } } P.cold = e; bs = -1; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, s = Math.min(off(a, f), off(a, e) * 1.1, 1.4) - (Math.cos(a) + Math.sin(a)) * 0.2; if (s > bs) { bs = s; burnt = a; } }
    P.ring = (x, z) => { const a = Math.atan2(z - boss.cz, x - boss.cx); return off(a, f) < 0.42 ? '' : off(a, e) < 0.62 ? 'cold' : off(a, burnt) < 0.5 ? 'burnt' : ''; };
    // it leans a long way along the wall (to b's right): none of that may hang over a way in, the way out or the furnace
    const span = b => [-2.6, -1, 0.6, 2.2, 3.8, 5.4, 7].some(q => { const x = b.x + b.nx * 1.2 + b.nz * q, z = b.z + b.nz * 1.2 - b.nx * q; return Math.hypot(x - floor.exit[0], z - floor.exit[1]) < 4 || Math.hypot(x - F.x, z - F.z) < 8 || floor.links.some(l => l.pts.some((p, i) => i && segD(x, z, l.pts[i - 1], p) < 3.6)); });
    const open = b => { let far = 0; for (let d = 0.6; d < 3; d += 0.2) if (lava(b.x + b.nx * d, b.z + b.nz * d) < -0.3) far = d; return far; }; let ws = -9; for (const b of P.bays) { if (b.room !== boss || b.kind === 'fall' || b.kind === 'furnace' || open(b) < 1.3 || Math.hypot(b.x - F.x, b.z - F.z) < 11 || Math.hypot(b.x - floor.exit[0], b.z - floor.exit[1]) < 6 || doors.some(p => Math.hypot(p[0] - b.x, p[1] - b.z) < 7) || P.falls.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 4.5) || span(b)) continue; const s = facing(b) * 2 + open(b) * 0.4 - Math.abs(Math.hypot(b.x - F.x, b.z - F.z) - 17) * 0.08; if (s > ws) { ws = s; P.wreck = b; } } }
  // a lamp over every bend of a hall and before every gate: a pool to walk to, and the dark between
  P.hang = []; for (const l of floor.links) for (let i = 1, end = false; i < l.pts.length; i++) {
    const p = l.pts[i - 1], q = l.pts[i], t = l.pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, add = (x, z, warm) => { if (sample(floor, rock, x, z) > 1 && lava(x, z) > 0.8 && !P.hang.some(h => Math.hypot(h.x - x, h.z - z) < 6.5)) P.hang.push({ x, z, warm, rot: Math.atan2(q[0] - p[0], q[1] - p[1]) }); };
    for (const k of [l.a, l.b]) { const n = floor.rooms[k]; if (n.type !== 'boss' && n.type !== 'lair') continue; for (let d = 0; d < L; d += 0.4) { const x = p[0] + (q[0] - p[0]) * d / L, z = p[1] + (q[1] - p[1]) * d / L; if (Math.abs(Math.hypot(x - n.cx, z - n.cz) - n.r - 3) < 0.3) { add(x, z, true); break; } } }
    if (t && Math.abs((q[0] - p[0]) * (t[1] - q[1]) - (q[1] - p[1]) * (t[0] - q[0])) / L / (Math.hypot(t[0] - q[0], t[1] - q[1]) || 1) > 0.32 && !floor.rooms.some(n => Math.hypot(n.cx - q[0], n.cz - q[1]) < n.r)) add(q[0], q[1], false);
  }
  // a den or a side room whose walls had no place for a floodlight gets its cold light from a lamp on a chain, across from the fire
  for (const n of floor.rooms) { if (n.type !== 'den' && n.type !== 'side') continue; const has = k => floor.props.find(p => p.name === k && Math.hypot(p.x - n.cx, p.z - n.cz) < n.r + 2); if (has('flood')) continue; const h = floor.props.find(p => LEADS[p.name] && Math.hypot(p.x - n.cx, p.z - n.cz) < n.r + 2), l = h ? Math.hypot(n.cx - h.x, n.cz - h.z) : 0, ux = l > 0.3 ? (n.cx - h.x) / l : -0.7071, uz = l > 0.3 ? (n.cz - h.z) / l : -0.7071; for (const q of [0.6, 0.4, 0.2]) { const x = n.cx + ux * n.r * q, z = n.cz + uz * n.r * q; if (sample(floor, rock, x, z) > 1 && lava(x, z) > 0.8) { P.hang.push({ x, z, warm: false, rot: Math.atan2(ux, uz) }); break; } } }
  P.sky = { x: boss.cx + F.nx * boss.r * 0.22, z: boss.cz + F.nz * boss.r * 0.22 }; P.roof = roofOf(floor, P);
  // the iron above the walls: a few large things to a room, never the same one next to itself (K.HIGH; the light that goes with them: extraLights)
  P.high = []; { const q = rng((floor.seed * 13 + 5) | 0); for (const n of floor.rooms) { const mine = P.bays.filter(b => b.room === n && b.straight && b.kind !== 'furnace' && b.kind !== 'fall' && Math.hypot(b.x - F.x, b.z - F.z) > 11 && !P.falls.some(f => Math.hypot(f.x - b.x, f.z - b.z) < 3.4)).map(b => [q(), b]).sort((a, b) => a[0] - b[0]).map(a => a[1]), kinds = ['tear', 'pane', 'tray', 'duct', ...(n.type === 'lair' || n.type === 'gulf' ? ['cab'] : [])]; let k = q.int(0, 3), left = Math.max(2, Math.min(5, Math.round(n.r * 0.42))); for (const b of mine) { if (!left) break; if (P.high.some(h => Math.hypot(h.x - b.x, h.z - b.z) < 5.6)) continue; const h = P.roof(b.x + b.nx * 0.3, b.z + b.nz * 0.3) - 4.35; if (h < 1.7) continue; P.high.push({ kind: kinds[k++ % kinds.length], x: b.x + b.nx * 0.08, z: b.z + b.nz * 0.08, nx: b.nx, nz: b.nz, rot: b.rot, h, room: n, v: b.v }); left--; } } }
  // where the lava lies, a point every few metres: it lights the cave, and sparks rise from it
  if (floor.pitKind) for (let j = 2; j < floor.h - 2; j += 2) for (let i = 2; i < floor.w - 2; i += 2) { const k = j * floor.w + i; if (pit[k] < -0.35 && rock[k] > -0.2) P.pools.push([floor.ox + i * 0.5, floor.oz + j * 0.5, -pit[k]]); }
  P.list = list; return P;
}
// The roof as it is drawn: flat sheets on straight rafters, a gable over every room, all laid the same way (UX, UZ), so the ribs of the
// iron run straight. Over the furnace and over the stage it is torn open and the mountain shows. Never lower than what stops a camera.
const UX = 0.97014, UZ = 0.24254, EAVE = 0.6, slopeOf = (n, x, z) => EAVE + n.tall * (0.92 - 0.47 * Math.min(1, Math.abs((x - n.cx) * UX + (z - n.cz) * UZ) / (n.r + 1)));
function roofOf(floor, P) {
  const F = P.furnace, S = P.sky, boss = floor.rooms.at(-1);
  return (x, z) => { let k = 0, best = null; for (const n of floor.rooms) { const w = clamp((n.r + 1.4 - Math.hypot(x - n.cx, z - n.cz)) / 1.2, 0, 1); if (w > k) { k = w; best = n; } } let y = floor.wallH + (best ? 1.25 + (Math.max(1.25, slopeOf(best, x, z)) - 1.25) * k : 1.25); if (best !== boss) return y;
    const dx = x - F.x, dz = z - F.z, al = Math.abs(dx * F.nz - dz * F.nx), out = dx * F.nx + dz * F.nz, a = Math.abs((x - S.x) * UX + (z - S.z) * UZ), b = Math.abs((z - S.z) * UX - (x - S.x) * UZ), t = Math.max(out > -4 ? clamp((8.5 - al) / 1.2, 0, 1) * clamp((12 - out) / 2.5, 0, 1) : 0, clamp((4.8 - a) / 0.6, 0, 1) * clamp((3.4 - b) / 0.6, 0, 1)); return y + Math.max(0, 16 - y) * t; };
}
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const GLOW = { crucible: 1.0, ingots: 0.45, mould: 2.7 };        // props that light what is near them
// shared by the floor and the furnace: the ring of the boss room (x, z, r), the mouth (x, z, the way it looks), its breath, and what each stretch of floor is made of
const ROOF = { uHall: { value: { x: 0, y: 0, z: 1, w: 9 } }, uSky: { value: { x: 0, y: 0 } }, uCold: { value: { x: 0, y: 0, z: 0, w: 1 } } };       // the boss's room (x, z, r, how tall), the middle of the hole over it
const STAGE = { uStage: { value: { x: 0, y: 0, z: 1 } }, uMaw: { value: { x: 0, y: 0, z: 0, w: 1 } }, uBreath: { value: 0 }, uZone: { value: null } };
// r: tread plate, g: burnt concrete, b: foundry iron, a: metres to the middle of the way / 4 (the lanes run beside it)
function zones(floor) {
  const { w, h, ox, oz, rock } = floor, Z = new Uint8Array(w * h * 4).fill(0); for (let k = 3; k < Z.length; k += 4) Z[k] = 255; const ink = { lair: 0, gulf: 0, den: 1, side: 1, boss: 2 };
  const box = (x0, z0, x1, z1, fn) => { const i0 = Math.max(0, Math.floor((x0 - ox) * 2)), i1 = Math.min(w - 1, Math.ceil((x1 - ox) * 2)), j0 = Math.max(0, Math.floor((z0 - oz) * 2)), j1 = Math.min(h - 1, Math.ceil((z1 - oz) * 2)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (rock[j * w + i] > -2) fn((j * w + i) * 4, ox + i * 0.5, oz + j * 0.5); };
  for (const n of floor.rooms) if (n.type in ink) box(n.cx - n.r - 3, n.cz - n.r - 3, n.cx + n.r + 3, n.cz + n.r + 3, (k, x, z) => { const v = clamp((n.r + 2.5 - Math.hypot(x - n.cx, z - n.cz)) / 3, 0, 1) * (n.type === 'gulf' ? 0.55 : 1) * 255; Z[k + ink[n.type]] = Math.max(Z[k + ink[n.type]], v); });
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i]; box(Math.min(a[0], b[0]) - 4, Math.min(a[1], b[1]) - 4, Math.max(a[0], b[0]) + 4, Math.max(a[1], b[1]) + 4, (k, x, z) => { Z[k + 3] = Math.min(Z[k + 3], segD(x, z, a, b) / 4 * 255); }); }
  return Z;
}
const kindAt = (x, z) => { let bd = 0.5, best = 'plain'; const i = Math.floor(x), j = Math.floor(z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of NOW?.depth.get((i + a) + ',' + (j + b)) || []) { const d = Math.abs(q[0] - x) + Math.abs(q[1] - z); if (d < bd) { bd = d; best = q[2]; } } return best; };
let NOW = null, NZ = null;                              // the plan of the floor being built (extraLights runs first, the wall's profile after it)

// ------------------------------------------------------------------ materials
const GLSL_IN = (cut, more = '') => `${E_GLSL}\n#ifdef attribute\n attribute float aE; ${cut ? 'attribute vec2 aW;' : ''} ${more}\n#endif\n varying float vE;`;
// a bay goes down as one (aO: where it stands), so a cut wall steps at its posts
const SINKB = '{ float sc = caveCut(aW, aO); if (sc < 0.985) { float H = uWallH * sc; if (transformed.y > H) transformed.y = H + (transformed.y - H) * 0.01; } }';
const SINK = `{ vec4 sp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n sp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);\n#endif\n float sc = caveCut(aW, sp.xz); if (sc < 0.985) { float H = uWallH * sc; if (transformed.y > H) transformed.y = H + (transformed.y - H) * 0.01; } }`;
// mode: 'hang' melts away right in front of the lens, 'wall' sinks with the wall it stands in (aW), 'tall' melts away where it hides the hero, 'load' also anywhere near a lens that follows him, 'post' only there, '' neither
function mats(ctx) {
  const make = (name, surface, mode, o, m) => ctx.material({ surface: 'srfw_' + surface, key: 'ew_' + name + mode, pars: GLSL_IN(mode === 'wall' || mode === 'roof', mode === 'wall' ? 'attribute vec2 aO;' : mode === 'roof' ? 'attribute vec3 aO;' : ''), vertex: 'vE = aE;' + (mode === 'wall' ? SINKB : mode === 'roof' ? 'transformed.y -= aO.x * (1.0 - caveCut(aW, aO.yz));' : ''), fragment: mode === 'tall' ? FADE : mode === 'load' ? FADE + LOAD : mode === 'post' ? LOAD : mode === 'wall' ? GROUND : mode === 'hang' ? NEAR : '', ...o }, m);
  const bounce = 'float under = 1.0 - smoothstep(-1.0, 1.6, caveField(vCave.xz).g); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.5, 0.36, 0.05) * under * smoothstep(4.0, -1.0, vCave.y) * (0.45 + 0.55 * smoothstep(0.5, -0.8, caveN.y));';
  const steel = { emissive: 'if (vE > 0.001) { float fl = 0.88 + 0.12 * sin(uTimeC * 2.1 + vCave.x * 1.7 + vCave.y * 2.3 + vCave.z); diffuseColor.rgb *= 1.0 - 0.75 * smoothstep(0.1, 0.6, vE); vec2 hp = vec2(vCave.x + vCave.z * 0.7, vCave.y - vCave.z * 0.4); float patchy = 0.42 + 0.95 * caveNoise(hp * 2.3) * (0.6 + 0.8 * caveNoise(hp * 7.0)); totalEmissiveRadiance += emberRamp(vE * fl * mix(patchy, 1.0, smoothstep(0.7, 0.85, vE))) * 1.1; } roughnessFactor = max(roughnessFactor * 0.9, 0.34);', light: bounce };
  const wood = { emissive: /* glsl */`{ vec2 wp = vec2(vCave.x + vCave.z * 0.6, vCave.y * 1.4 - vCave.z * 0.5); float region = caveNoise(vCave.xz * 0.23 + 3.7), n = caveNoise(wp * 1.6) * 0.65 + caveNoise(wp * 5.1) * 0.35, th = mix(0.1, 0.56, smoothstep(0.42, 0.85, region)), fr = n - th;
      diffuseColor.rgb = mix(vec3(0.012, 0.010, 0.011), diffuseColor.rgb, smoothstep(-0.02, 0.16, fr));
      float br = 0.55 + 0.45 * sin(uTimeC * 1.3 + n * 21.0 + vCave.x), line = smoothstep(0.03, 0.0, abs(fr + 0.012)) * smoothstep(0.3, 0.6, caveNoise(wp * 2.7 + 5.0 + uTimeC * 0.07)), coal = smoothstep(0.0, -0.12, fr) * smoothstep(0.62, 0.8, caveNoise(wp * 9.0 + uTimeC * 0.12));
      totalEmissiveRadiance += emberRamp(max(line * (0.45 + 0.5 * br), coal * 0.6 * br)) * 0.95; }`, light: bounce };
  const rock = { emissive: /* glsl */`{ vec3 rv = eVor(vec2(vCave.x + vCave.y * 0.7, vCave.z - vCave.y * 0.6) * 1.7 + (caveNoise(vCave.xz * 2.0 + vCave.y) - 0.5) * 0.7); float rh = smoothstep(0.075, 0.0, rv.y) * smoothstep(2.6, -0.2, vCave.y + caveNoise(vCave.xz * 0.8) * 1.6 - 0.2) * RHEAT; totalEmissiveRadiance += emberRamp(rh * (0.75 + 0.25 * sin(uTimeC * 0.9 + rv.z * 20.0))); }`, light: bounce };
  const heat = (o, k) => ({ ...o, emissive: o.emissive.replace('RHEAT', k) });
  return {
    steel: make('steel', 'iron', '', steel, { metalness: 0.35 }), gate: make('gate', 'iron', 'post', steel, { metalness: 0.35, transparent: true }), steelT: make('steel', 'iron', 'tall', steel, { metalness: 0.35 }), steelP: make('steel', 'iron', 'post', steel, { metalness: 0.35 }), steelL: make('steel', 'iron', 'load', steel, { metalness: 0.35 }), steelW: make('steel', 'iron', 'wall', steel, { metalness: 0.35 }), steelH: make('steel', 'iron', 'hang', steel, { metalness: 0.35 }),
    wood: make('wood', 'timber', '', wood), woodT: make('wood', 'timber', 'tall', wood), woodW: make('wood', 'timber', 'wall', wood),
    slag: make('slag', 'stone_smooth', '', heat(rock, '0.72')), rubble: make('rubble', 'stone_smooth', '', { light: bounce }), rockW: make('basalt', 'stone_smooth', 'wall', heat(rock, '0.5')),
    // a gate whose beam and teeth thin out (uGate) while they hang between the hero and a camera on the ground
    gated: uGate => make('gated', 'iron', 'tall', { ...steel, uniforms: { uGate }, pars: GLSL_IN(false) + '\nuniform float uGate;\n', fragment: FADE + 'if (vCave.y > 2.4 && uGate < 0.98 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uGate) discard;' }, { metalness: 0.35 }),
    roof: make('steel', 'iron', 'roof', { light: ROOFLIGHT }, { metalness: 0.15 }),
  };
}

// The top of the building is lit by nothing in the light map (it lies behind the walls): a cold sheen from above and what comes up through the holes, always well under the floor's
const ROOFLIGHT = '{ float d = -caveField(vCave.xz).r, k = smoothstep(6.6, 3.0, d) * mix(1.0, 0.0, smoothstep(0.02, 0.0, uCut)), up = 0.4 + 0.6 * max(0.0, caveN.y), edge = smoothstep(4.2, 1.2, d); reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * k * 0.35 + diffuseColor.rgb * (vec3(0.30, 0.42, 0.62) * up * (0.8 + 0.9 * edge) + vec3(0.30, 0.09, 0.02) * smoothstep(0.5, 0.85, caveNoise(vCave.xz * 0.21 + 4.0))) * k; reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; }';

// ------------------------------------------------------------------ the pack
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
// the models: [what makes it, its materials, how many kinds of it, does it throw a shadow]
const PROPS = {
  spill: [K.spill, 'steelT', 'woodT', 2, 1], ram: [K.ram, 'steelT', 'woodT', 2, 1], blaze: [K.blaze, 'steelT', 'woodT', 1, 1], flood: [K.flood, 'steelT', null, 1, 1], pyre: [K.pyre, 'steelT', 'woodT', 1, 1], kiln: [K.kiln, 'steelT', null, 1, 1], forklift: [K.forklift, 'steelT', null, 1, 1], rack: [K.rackIsland, 'steelT', 'woodT', 2, 1], crucible: [K.crucible, 'steelT', null, 1, 1], mould: [K.mould, 'steelT', null, 1, 1], crates: [K.crates, 'woodT', null, 3, 1], ingots: [K.ingots, 'steelT', null, 2, 0], slag: [K.slag, 'slag', null, 3, 0], rubble: [K.rubble, 'slag', null, 3, 0], debris: [K.debris, 'woodT', null, 3, 0], girder: [K.girder, 'steelT', null, 1, 1], bollard: [K.bollard, 'steelT', null, 1, 0], cone: [K.cone, 'steelT', null, 1, 0], wetfloor: [K.wetfloor, 'steelT', null, 1, 0],
  drum: [(b, r) => K.drum(b, 0, 0, 0, 1, { c: r.pick([C.blue, C.teal, C.red]), band: true }), 'steelT', null, 3, 0], worklight: [K.worklight, 'steelT', null, 1, 0],
};
// Everything that stands still is joined, material by material and square by square: a hall full of goods is a dozen draws.
// items: { b: a builder, x, y, z, rot, s, sx, nx, nz, k: brightness, o: more numbers for the vertices }
function join(ctx, name, material, items, { chunk = 30, cut = false, cast = false, offset = null } = {}) {
  const T = ctx.THREE, cells = new Map(), out = []; for (const it of items) { if (!it.b.p.length) continue; const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(it); }
  for (const arr of cells.values()) {
    const n = arr.reduce((a, it) => a + it.b.p.length / 3, 0), P = new Float32Array(n * 3), N = new Int8Array(n * 4), Cc = new Float32Array(n * 3), E = new Float32Array(n), W = cut ? new Int8Array(n * 4) : null, oN = offset || 2, O = cut ? new Float32Array(n * oN) : null; let q = 0;
    for (const it of arr) {
      const { p, n: m, c: col, e } = it.b, s = it.s ?? 1, sx = s * (it.sx ?? 1), co = Math.cos(it.rot || 0), si = Math.sin(it.rot || 0), k = it.k ?? 1, y0 = it.y || 0;
      for (let i = 0, l = p.length / 3; i < l; i++, q++) { const a = i * 3, x = p[a] * sx, z = p[a + 2] * s; P[q * 3] = it.x + x * co + z * si; P[q * 3 + 1] = y0 + p[a + 1] * s; P[q * 3 + 2] = it.z - x * si + z * co; N[q * 4] = (m[a] * co + m[a + 2] * si) * 127; N[q * 4 + 1] = m[a + 1] * 127; N[q * 4 + 2] = (m[a + 2] * co - m[a] * si) * 127; Cc[q * 3] = col[a] * k; Cc[q * 3 + 1] = col[a + 1] * k; Cc[q * 3 + 2] = col[a + 2] * k; E[q] = e[i];
        if (cut) { W[q * 4] = it.nx * 127; W[q * 4 + 1] = it.nz * 127; if (oN === 3) { O[q * 3] = it.o[0]; O[q * 3 + 1] = it.o[1]; O[q * 3 + 2] = it.o[2]; } else { O[q * 2] = it.x; O[q * 2 + 1] = it.z; } } }
    }
    const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setAttribute('color', new T.BufferAttribute(Cc, 3)); g.setAttribute('aE', new T.BufferAttribute(E, 1)); if (cut) { g.setAttribute('aW', new T.BufferAttribute(W, 4, true)); g.setAttribute('aO', new T.BufferAttribute(O, oN)); } g.computeBoundingSphere();
    const o = new T.Mesh(g, material); o.name = 'ember:' + name; o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; ctx.add(ctx.own(o)); out.push(o);
  }
  return out;
}
let SH = null; const shared = ctx => (SH?.ctx === ctx ? SH : (SH = { ctx, M: mats(ctx) }));

export default {
  look: {
    theme: { hemi: ['#7f9cc8', '#5c2a18', 0.95], key: ['#a9c0ec', 0.85], exposure: 1.62, sat: 1.06, contrast: 1.06, vignette: 0.36, bloom: 0.62, bg: '#08060a', fog: '#1c1013', fogTop: 0.6, fogNear: 12, fogFar: 56 },
    hero: ['#ffe9d0', 5.0],
    light: { power: 1.5, reach: 12, ambient: '#141c2c', real: 15, realReach: 12 },
  },
  surfaces: {
    // concrete in the halls, burnt black in the dens, tread plate in the lairs and along every drop, foundry iron under the boss
    floor: {
      surface: 'stone_smooth', color: '#5a606d', color2: '#424753', pars: E_GLSL + '\n uniform vec3 uStage; uniform vec4 uMaw; uniform float uBreath; uniform sampler2D uZone;', uniforms: STAGE,
      fragment: /* glsl */`
        vec2 fp = vCave.xz; float px = max(length(dFdx(fp)), length(dFdy(fp))) + 1e-4, fn = caveNoise(fp * 0.21 + 11.0), f2 = caveNoise(fp * 1.7), f3 = caveNoise(fp * 7.0), fh = 0.0, fr = 0.86; vec3 eGlow = vec3(0.0);
        vec2 sl = fp / 3.2, sc = floor(sl), se = (0.5 - abs(fract(sl) - 0.5)) * 3.2; float sh = caveHash(sc + 3.0), sedge = min(se.x, se.y); vec4 zn = texture2D(uZone, caveUv(fp)), zs = texture2D(uZone, caveUv((sc + 0.5) * 3.2));
        float iron = smoothstep(0.45, 0.6, zn.b + (f2 - 0.5) * 0.1), plate = max(step(0.45, zs.r * (0.62 + 0.6 * sh)), step(cf.g, 1.3)) * (1.0 - iron), burnt = smoothstep(0.3, 0.75, zn.g * (0.4 + 0.95 * fn)) * (1.0 - plate);
        // poured slabs with chipped, tarred joints; oil, and stretches the trucks have polished
        float chip = smoothstep(0.62, 0.8, caveNoise(fp * 3.1 + 9.0)), joint = smoothstep(0.028 + chip * 0.05 + px, 0.012, sedge + (f3 - 0.5) * 0.02), oil = smoothstep(0.6, 0.72, caveNoise(fp * 0.5 + 40.0) + (f2 - 0.5) * 0.16), wet = smoothstep(0.56, 0.7, caveNoise(fp * 0.17 + 70.0) + (f2 - 0.5) * 0.12);
        vec3 fc = diffuseColor.rgb * (0.78 + 0.36 * sh) * mix(1.0, 0.28, joint) * (1.0 - 0.5 * oil) * (1.0 - 0.25 * wet); fr = mix(0.86, 0.3, max(oil * 0.85, wet)); fh -= joint * 0.014 * (1.0 + chip);
        fc = mix(fc, vec3(0.017, 0.015, 0.018) * (0.5 + 1.3 * f2) + vec3(0.030, 0.029, 0.031) * smoothstep(0.5, 0.9, f3) * smoothstep(0.4, 0.7, f2), burnt * 0.8); fr = mix(fr, 0.95, burnt);
        // tread plate, bolted down in squares
        if (plate > 0.01) { vec2 dq = fp * 6.0, df = fract(dq) - 0.5; float par = mod(floor(dq.x) + floor(dq.y), 2.0) * 2.0 - 1.0, du = abs(df.x + df.y * par) * 0.7071, dv = abs(df.y - df.x * par) * 0.7071, loz = smoothstep(1.0, 0.55, du / 0.44 + dv / 0.13) * smoothstep(0.075, 0.03, px);
          vec2 pe = (0.5 - abs(fract(fp / 1.6) - 0.5)) * 1.6; float pj = smoothstep(0.014 + px, 0.006, min(pe.x, pe.y)), bolt = smoothstep(0.036 + px, 0.026, length(pe - 0.11)), rust = smoothstep(0.52, 0.72, caveNoise(fp * vec2(0.8, 0.55) + 20.0) + (f3 - 0.5) * 0.14);
          vec3 pc = mix(vec3(0.050, 0.064, 0.088) * (0.7 + 0.6 * caveHash(floor(fp / 1.6))), vec3(0.082, 0.035, 0.020), rust * 0.7) * (0.75 + 0.5 * f2) * (1.0 + loz * 1.1 + bolt * 1.6) * (1.0 - 0.75 * pj); fc = mix(fc, pc, plate); fr = mix(fr, mix(0.4, 0.75, rust), plate); fh = mix(fh, loz * 0.007 + bolt * 0.01 - pj * 0.01, plate); }
        // the arena: cast plates in rings, poured here and never level
        vec2 io = fp - uStage.xy; float ir = length(io), ia = atan(io.y, io.x), SR = uStage.z * 0.5;
        if (iron > 0.01) { float rg = floor(ir / 1.25), cnt = max(5.0, floor(rg * 4.0)), an = ia / 6.28318 * cnt + rg * 0.37, ih = caveHash(vec2(rg, floor(an))); vec2 ie = vec2((0.5 - abs(fract(ir / 1.25) - 0.5)) * 1.25, (0.5 - abs(fract(an) - 0.5)) * 6.28318 / cnt * ir); float ij = smoothstep(0.026 + px, 0.010, min(ie.x, ie.y)), ribs = smoothstep(0.3, 0.42, abs(fract(ir * 4.0) - 0.5)) * step(ih, 0.34) * step(0.14, min(ie.x, ie.y)) * smoothstep(0.09, 0.03, px), rv = smoothstep(0.045 + px, 0.03, length(ie - 0.13));
          vec3 ic = mix(vec3(0.050, 0.058, 0.076), vec3(0.070, 0.050, 0.044), smoothstep(0.5, 0.8, fn)) * (0.62 + 0.75 * ih) * (0.7 + 0.6 * f2) * (1.0 - 0.7 * ij) * (1.0 + rv * 1.2 + ribs * 0.5); fc = mix(fc, ic, iron); fr = mix(fr, 0.36 + 0.36 * f2 + 0.12 * ih, iron); fh = mix(fh, ribs * 0.008 + rv * 0.012 - ij * 0.014 + ih * 0.0, iron); }
        // old paint: lanes beside the way, hazard stripes along every drop
        float worn = smoothstep(0.3, 0.55, f2 * 0.6 + f3 * 0.5), ld = zn.a * 4.0, lane = smoothstep(0.06 + px, 0.045, abs(ld - 1.3)) * worn * step(1.5, cf.g) * smoothstep(0.35, 0.5, cf.r) * (1.0 - iron) * smoothstep(0.99, 0.97, zn.a) * smoothstep(-0.25, -0.7, cf.b); fc = mix(fc, vec3(0.42, 0.27, 0.05), lane * 0.75);
        float band = smoothstep(0.18, 0.24, cf.g) * smoothstep(0.84, 0.78, cf.g), st = smoothstep(0.47, 0.53, abs(fract((fp.x + fp.y * 0.35) * 1.15) - 0.5) * 2.0); fc = mix(fc, mix(vec3(0.030, 0.028, 0.032), vec3(0.50, 0.30, 0.045), st), band * (0.4 + 0.5 * worn));
        // the heat under it: hairlines where the slab gives way, never near the coals (two patterns on top of each other read as neither); far off they are a glow, not dots
        float hd = distance(fp, uHero.xy), wake = smoothstep(3.4, 0.4, hd), beat = 0.72 + 0.28 * sin(uTimeC * 1.1 + fn * 9.0), hot = smoothstep(0.68, 0.86, caveNoise(fp * 0.13 + 2.0)) * 0.8 * smoothstep(-1.1, -2.6, cf.b) * (1.0 - plate) * (1.0 - iron) * smoothstep(0.32, 0.62, caveNoise(fp * 0.9 + 31.0));
        if (hot > 0.02) { vec3 cr = eVor(fp * 0.5 + (vec2(caveNoise(fp * 3.1), caveNoise(fp * 3.1 + 9.0)) - 0.5) * 0.3); float cw = mix(0.004, 0.036, caveNoise(fp * 1.3 + 17.0)) * hot, ck = smoothstep(cw + px * 0.6, cw * 0.2, cr.y) * min(1.0, cw / (px * 0.7)); fc *= 1.0 - 0.8 * smoothstep(cw * 2.6 + 0.01, cw * 0.5, cr.y); fh -= ck * 0.02; eGlow += emberRamp(ck * (0.42 + 0.2 * beat + 0.3 * wake)) + vec3(0.12, 0.018, 0.002) * pow(smoothstep(0.17, 0.0, cr.y), 2.0) * hot * (0.6 + 0.6 * wake); }
        // coals: big plates under grey ash, dull but for a core or two a metre across that is alive (and wherever one steps). Round them a burning line: this far, and no farther
        float be = cf.b + (f2 - 0.5) * 0.9, bed = smoothstep(-0.08, 0.12, be); if (be > -0.7) { vec2 ep = fp + (vec2(caveNoise(fp * 1.6), caveNoise(fp * 1.6 + 9.0)) - 0.5) * 0.5; float bg = step(0.30, caveNoise(fp * 0.6 + 50.0) + (f3 - 0.5) * 0.08); vec3 co = bg > 0.5 ? eVor(ep * 0.92) : eVor(ep * 1.9); float lh = smoothstep(0.0, 0.3, co.y), ash = smoothstep(0.35, 0.95, lh) * smoothstep(0.36, 0.62, caveNoise(fp * 4.2 + 3.0)), live = smoothstep(0.66, 0.86, caveNoise(fp * 0.55 + vec2(uTimeC * 0.03, 7.0))) * smoothstep(0.2, 0.9, be);
          fc = mix(fc, vec3(0.017, 0.016, 0.020) * (0.5 + 1.1 * co.z) * (0.35 + lh) + vec3(0.040, 0.044, 0.054) * ash, bed); fr = mix(fr, 0.95, bed); fh = mix(fh, lh * (0.03 + 0.05 * bg), bed); float gh = smoothstep(0.09 + 0.05 * live, 0.0, co.y) * (0.05 + 0.26 * smoothstep(0.45, 0.7, f2) + 0.62 * live * beat + 0.24 * wake) + live * smoothstep(0.55, 0.1, co.x) * step(0.72, co.z) * 0.34;
          float rim = smoothstep(0.11, 0.02, abs(be - 0.02)) * smoothstep(0.25, 0.6, caveNoise(fp * 2.6 + vec2(0.0, uTimeC * 0.22))), pale = smoothstep(-0.55, -0.1, be) * (1.0 - bed); fc = mix(fc, vec3(0.105, 0.108, 0.120) * (0.5 + 0.8 * f3), pale * 0.75); eGlow = mix(eGlow, emberRamp(min(gh, 0.9)), bed) + emberRamp(rim * (0.36 + 0.16 * beat)) * 0.7; }
        // the ring round the stage and the runner that feeds it from the furnace: metal under a grating, one walks across
        vec2 md = fp - uMaw.xy; float mt = dot(md, uMaw.zw), ms = md.x * uMaw.w - md.y * uMaw.z;
        if (iron > 0.3) { float g1 = abs(ir - SR), g2 = mt > 0.0 && ir > SR - 0.1 ? abs(ms) : 9.0, gd = min(g1, g2), bc = g1 < g2 ? ia * SR : mt, lat = g1 < g2 ? ir - SR : ms, gut = smoothstep(0.34 + px, 0.32, gd) * step(0.85, cf.g + step(g2, 0.4)), rim = smoothstep(0.52 + px, 0.5, gd) * step(0.3, cf.g), bar = mix(smoothstep(0.062 + px * 0.5, 0.05 - px * 0.5, abs(fract(bc / 0.30) - 0.5) * 0.30), 0.0, 0.0), run = caveNoise(vec2(bc * 0.9 - uTimeC * (g1 < g2 ? 0.35 : -0.9), lat * 5.0)) * 0.6 + caveNoise(vec2(bc * 2.7 - uTimeC * (g1 < g2 ? 0.6 : -1.7), lat * 9.0 + 5.0)) * 0.4;
          fc = mix(fc, vec3(0.044, 0.052, 0.068) * (0.8 + 0.5 * f2), rim); fh = mix(fh, 0.012, rim); fc = mix(fc, vec3(0.012, 0.011, 0.013) + vec3(0.03, 0.034, 0.042) * bar, gut); eGlow = mix(eGlow, emberRamp(0.10 + run * 0.68 + 0.12 * uBreath) * (1.0 - bar), gut);
          float hub = smoothstep(0.1 + px, 0.08, abs(ir - uStage.z * 0.17)); fc = mix(fc, vec3(0.30, 0.19, 0.04) * worn, hub * 0.7); }
        // what the mouth throws across the floor: fire, with the shadows of its teeth in it
        float mh = 2.5 + mt * 0.30, mu = ms / max(mh, 0.1), tooth = 1.0 - smoothstep(0.62, 0.2, abs(fract(mu * 3.35 + 0.5) - 0.5) * 2.0) * smoothstep(12.0, 2.5, mt) * 0.82, lick = 0.72 + 0.4 * caveNoise(vec2(mu * 2.6, mt * 0.28 - uTimeC * 1.7)) , maw = smoothstep(-0.4, 1.2, mt) * smoothstep(1.08, 0.72, abs(mu)) * smoothstep(14.5, 1.5, mt) * tooth * lick * (0.62 + 0.55 * uBreath) * uStage.z / max(uStage.z, 1.0) * iron;
        diffuseColor.rgb = fc * mix(1.0, 0.62, smoothstep(0.5, 0.8, caveNoise(fp * 0.33 + 5.0)) * (1.0 - iron)) ;`,
      emissive: 'totalEmissiveRadiance += eGlow; roughnessFactor = clamp(fr, 0.26, 1.0); if (px < 0.12) normal = normalize(mix(eBump(normal, -vViewPosition, fh), normal, smoothstep(0.03, 0.12, px)));',
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (vec3(1.7, 0.42, 0.06) * smoothstep(1.9, 0.0, cf.g) * 0.5 + vec3(1.5, 0.32, 0.04) * smoothstep(-1.6, 0.2, cf.b) * (0.4 + 0.15 * beat) * (1.0 - 0.8 * bed)) + (diffuseColor.rgb * 7.0 + 0.05) * vec3(1.0, 0.27, 0.03) * maw;',
    },
    wall: {
      surface: 'stone_smooth', color: '#3a404c', low: '#201f26',
      profile: (x, y, z) => { const kind = kindAt(x, z), D = DEPTH[kind]; if (FLAT[kind]) return -D; const a = NZ(x / 2.1, y * 1.8, z / 2.1), b = NZ(x / 0.8 + 9, y * 4, z / 0.8); return kind === 'plain' ? -0.12 + (a * 0.24 + b * 0.08) * Math.sin(Math.min(1, y + 0.1) * Math.PI) : -D + a * 0.1; },
      pars: `${E_GLSL}\n#ifdef attribute\n attribute float aKind;\n#endif\n varying float vKind, vAl;`, vertex: 'vKind = aKind; vAl = uv.x;',
      emissive: /* glsl */`{ float wy = vCave.y; if (vKind > 0.5) { float rib = abs(fract(vAl * 5.0) - 0.5) * 2.0; diffuseColor.rgb = vec3(0.034, 0.043, 0.058) * (0.5 + 0.8 * rib) * (0.7 + 0.5 * srfCol.g) * mix(0.5, 1.0, smoothstep(0.0, 1.4, wy)); float gl = caveNoise(vec2(vAl * 0.5, wy * 0.7 - uTimeC * 0.35)); totalEmissiveRadiance += vec3(0.4, 0.06, 0.006) * smoothstep(0.66, 1.0, gl) * smoothstep(3.6, 0.2, wy) * 0.7; }
        else { // sooty block, a faded band of paint, the line the fire has reached
          float cy = floor(wy / 0.4); vec2 bl = vec2(vAl / 0.82 + 0.5 * mod(cy, 2.0), wy / 0.4), be = (0.5 - abs(fract(bl) - 0.5)) * vec2(0.82, 0.4); float bj = smoothstep(0.024, 0.009, min(be.x, be.y)), wn = caveNoise(vec2(vAl * 1.9, wy * 1.3)), plume = smoothstep(0.42, 0.78, caveNoise(vec2(vAl * 0.55, wy * 0.16 + 3.0)) + (wn - 0.5) * 0.2), line = 0.75 + 0.7 * caveNoise(vec2(vAl * 0.7, 8.0));
          diffuseColor.rgb *= (0.7 + 0.45 * caveHash(floor(bl))) * mix(1.0, 0.45, bj); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.068, 0.105), step(wy, 1.35) * smoothstep(0.3, 0.55, wn) * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.21, 0.035), smoothstep(0.07, 0.055, abs(wy - 1.38)) * smoothstep(0.35, 0.6, wn) * 0.8); diffuseColor.rgb *= mix(1.0, 0.32, plume) * mix(0.35, 1.0, smoothstep(line - 0.35, line + 0.25, wy)); normal = normalize(mix(eBump(normal, -vViewPosition, -bj * 0.012), normal, smoothstep(0.02, 0.06, fwidth(wy))));
          float vm = smoothstep(0.6, 0.76, caveNoise(vec2(vAl * 0.12 + 5.0, 2.0))); if (vm > 0.01) { vec3 wv = eVor(vec2(vAl * 0.55, wy * 0.7) + (caveNoise(vec2(vAl, wy) * 2.6) - 0.5) * 0.22); float wh = smoothstep(0.045, 0.0, wv.y) * smoothstep(2.2, 0.0, wy + caveNoise(vec2(vAl * 0.4, 3.0)) * 1.8 - 0.4) * vm; totalEmissiveRadiance += emberRamp(wh * 0.6) + vec3(0.06, 0.008, 0.001) * smoothstep(0.25, 0.0, wv.y) * smoothstep(2.0, 0.0, wy) * vm; } } }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.5, 0.36, 0.05) * (1.0 - smoothstep(-1.0, 1.6, caveField(vCave.xz + caveN.xz).g)) * smoothstep(4.0, -0.5, vCave.y); { float wm = max(reflectedLight.indirectDiffuse.r, max(reflectedLight.indirectDiffuse.g, reflectedLight.indirectDiffuse.b)); reflectedLight.indirectDiffuse *= 1.0 / (1.0 + max(0.0, wm - 0.09) * 5.0); }',
    },
    // the top of the building, for the camera that looks down on it: a roof of bent sheets, some gone, and the fire under them
    cap: { color: '#3c4554', dark: '#07060a', rough: 0.5, material: ctx => ctx.material({ surface: 'srfw_iron', cut: true, cap: true, key: 'ew_cap', pars: E_GLSL + '\n vec3 vCapGlow = vec3(0.0);', fragment: E_GLSL_CAP, emissive: 'totalEmissiveRadiance += vCapGlow;', light: ROOFLIGHT }, { roughness: 0.7 }) },
    // sheets of corrugated iron, a rib every 24 cm, laid straight across the whole building; the gable ends stand on the walls
    ceiling: { surface: 'stone_smooth', color: '#3f4c5e', uniforms: ROOF, pars: E_GLSL + '\n uniform vec4 uHall; uniform vec2 uSky; float rRock, rBare;',
      fragment: /* glsl */`{ vec3 cn = normalize(cross(dFdx(vCave), dFdy(vCave)) + 1e-9); vec2 rq = vCave.xz, ru = vec2(${UX}, ${UZ}); float steep = step(abs(cn.y), 0.6), al = steep > 0.5 ? vCave.y : dot(rq, ru), ac = steep > 0.5 ? (abs(cn.x) > abs(cn.z) ? rq.y : rq.x) : dot(rq, vec2(-ru.y, ru.x)), far = distance(vCave, cameraPosition);
        float col = floor(ac / 1.44), lap = (al + mod(col, 2.0) * 1.55) / 3.1; vec2 id = vec2(col, floor(lap)); float h = caveHash(id + 2.0), ex = (0.5 - abs(fract(ac / 1.44) - 0.5)) * 1.44, ey = fract(lap) * 3.1, px = fwidth(ac), rib = 0.5 - 0.5 * cos(ac * 26.18), crisp = smoothstep(0.10, 0.035, px);
        float hall = length(rq - uHall.xy), plane = 4.2 + ${EAVE.toFixed(2)} + uHall.w * (0.92 - 0.47 * min(1.0, abs(dot(rq - uHall.xy, ru)) / (uHall.z + 1.0))); rRock = step(plane + 0.22, vCave.y) * step(hall, uHall.z + 1.0);
        rBare = step(0.955, h) * (1.0 - steep) * (1.0 - rRock) * smoothstep(0.05, 0.09, ex) * smoothstep(0.05, 0.12, ey);
        vec3 ic = diffuseColor.rgb * (0.62 + 0.62 * h) * mix(0.86, 0.45 + 0.8 * rib, crisp); ic *= 1.0 - 0.55 * smoothstep(0.045 + px, 0.012, ex); ic *= 1.0 - 0.7 * smoothstep(0.10 + px, 0.0, ey); ic *= 1.0 + 0.5 * smoothstep(0.05 + px, 0.0, abs(ey - 0.15)) * crisp;
        float rust = smoothstep(0.52, 0.8, caveNoise(vec2(ac * 1.7, al * 0.2) + h * 9.0) * 0.65 + caveNoise(rq * 0.24 + 7.0) * 0.45); ic = mix(ic, vec3(0.055, 0.023, 0.014), rust * 0.7) * mix(1.0, 0.62, steep); ic *= mix(1.0, 0.55, step(hall, uHall.z + 1.5));
        float raft = smoothstep(0.42, 0.36, abs(fract(al * 1.1) - 0.5) * 2.0); ic = mix(ic, vec3(0.006, 0.006, 0.009) + vec3(0.02, 0.022, 0.028) * raft, rBare);
        vec3 rv = eVor(vec2(rq.x + rq.y, vCave.y * 0.8 + rq.y * 0.3) * 0.75); diffuseColor.rgb = mix(ic, vec3(0.050, 0.048, 0.062) * (0.4 + rv.z) * (0.35 + 0.65 * smoothstep(0.0, 0.14, rv.y)), rRock); }`,
      emissive: /* glsl */`{ float sky = smoothstep(9.0, 4.0, length(vCave.xz - uSky)); totalEmissiveRadiance += rRock * diffuseColor.rgb * mix(vec3(1.5, 0.35, 0.05), vec3(1.1, 2.0, 3.9), sky) * smoothstep(7.0, 15.0, vCave.y); normal = normalize(mix(normal, normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))), 0.85)); }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.6, 0.4, 0.06) * smoothstep(3.0, -2.0, caveField(vCave.xz).g) * smoothstep(12.0, 4.0, vCave.y) * 0.55;' },
    pit: {
      level: LEVEL, top: '#ffffff', deep: '#ffffff',
      material: ctx => ctx.material({ surface: 'srfw_stone_smooth', key: 'ew_pit', solid: true, pars: E_GLSL, emissive: /* glsl */`{ float k = clamp(vCave.y / ${LEVEL.toFixed(2)}, 0.0, 1.1), n = caveNoise(vCave.xz * 1.3 + vCave.y); vec2 q = vCave.xz * 1.15 + vec2(vCave.y * 1.1, -vCave.y * 0.9) + (vec2(n, caveNoise(vCave.xz * 1.9 + 7.0)) - 0.5) * 0.6; vec3 v = eVor(q), v2 = eVor(q * 3.3); float slab = smoothstep(-0.24, -0.17, vCave.y + (caveNoise(vCave.xz * 2.7) - 0.5) * 0.16), block = smoothstep(0.0, 0.2, v.y);
          vec3 rk = vec3(0.036, 0.030, 0.036) * (0.45 + 1.2 * v.z) * (0.35 + 0.65 * block) * (0.75 + 0.5 * v2.x), sb = vec3(0.105, 0.108, 0.118) * (0.55 + 0.6 * caveNoise(vCave.xz * 5.0)); diffuseColor.rgb = mix(rk, sb, slab) * (0.7 + 0.5 * srfCol.g); normal = eBump(normal, -vViewPosition, mix(block * 0.10 + v2.x * 0.03, caveNoise(vCave.xz * 6.0) * 0.015, slab));
          float seam = smoothstep(0.055, 0.0, v.y) * smoothstep(0.35, 0.95, k + (n - 0.5) * 0.7), foot = smoothstep(0.80, 1.0, k + (v2.x - 0.4) * 0.16); totalEmissiveRadiance += emberRamp(max(seam * 0.52, foot * 0.42)) * (1.0 - slab); roughnessFactor = 0.9; }`,
        light: `{ float k = clamp(vCave.y / ${LEVEL.toFixed(2)}, 0.0, 1.0); reflectedLight.directDiffuse *= 1.0 - 0.6 * k; reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(2.6, 0.58, 0.07) * smoothstep(0.1, 1.0, k); }` }, { side: ctx.THREE.DoubleSide }),
      fluid: ctx => ctx.material({ key: 'ew_lava', uniforms: ROOF, pars: E_GLSL + '\n uniform vec4 uCold, uHall;', emissive: /* glsl */`{ vec2 lp = vCave.xz; vec3 lf = caveField(lp), L = lavaAt(lp, uTimeC); float sn = caveNoise(lp * 2.2 + uTimeC * 0.15), shore = smoothstep(0.12 + sn * 0.12, 0.02, -lf.g), lh = max(L.x, shore * (0.2 + 0.26 * sn)), cold = smoothstep(0.74, 0.86, dot(normalize(lp - uCold.xy + 0.001), uCold.zw) + (sn - 0.5) * 0.1) * step(length(lp - uHall.xy), uHall.z + 4.0); lh *= 1.0 - 0.9 * cold; float crust = 1.0 - smoothstep(0.1, 0.42, lh);
        normal = normalize(normal + (viewMatrix * vec4((L.z - 0.5) * 0.55, 0.0, (fract(L.z * 7.3) - 0.5) * 0.55, 0.0)).xyz * crust); normal = eBump(normal, -vViewPosition, L.y * 0.05 + sn * 0.012);
        diffuseColor.rgb = mix(vec3(0.030, 0.024, 0.030), vec3(0.060, 0.050, 0.056), caveNoise(lp * 5.0 + L.z * 30.0)) * (0.35 + 0.75 * L.y) * crust * (1.0 + 1.3 * cold); roughnessFactor = 0.55; totalEmissiveRadiance += emberRamp(lh) + vec3(0.055, 0.007, 0.001) * smoothstep(0.7, 0.0, L.y) * crust; }`, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.7, 0.2, 0.05); reflectedLight.directDiffuse *= 0.5;' }, { vertexColors: false, color: 0x1a1214, roughness: 0.6 }),
    },
  },
  models: Object.fromEntries(Object.keys(PROPS).map(k => [k, () => []])),      // joined in build(): see join()
  door: (ctx, d) => SET.door(ctx, d, shared(ctx).M),
  exit: ctx => SET.exit(ctx, shared(ctx).M),
  extraLights: floor => {
    const P = NOW = plan(floor); NZ = noise3((floor.seed * 11 + 5) | 0); const out = [], hall = floor.rooms.at(-1), F = P.furnace; Object.assign(STAGE.uStage.value, { x: hall.cx, y: hall.cz, z: hall.r });
    Object.assign(ROOF.uHall.value, { x: hall.cx, y: hall.cz, z: hall.r, w: hall.tall }); Object.assign(ROOF.uSky.value, { x: P.sky.x, y: P.sky.z }); Object.assign(ROOF.uCold.value, { x: hall.cx, y: hall.cz, z: Math.cos(P.cold), w: Math.sin(P.cold) });
    if (F) { Object.assign(STAGE.uMaw.value, { x: F.x + F.nx * (F.out + 0.4), y: F.z + F.nz * (F.out + 0.4), z: F.nx, w: F.nz }); floor.landmark = { x: F.x + F.nx * F.out, z: F.z + F.nz * F.out, y: 6.4, room: hall }; }      // (main.js frames it when one walks in)
    STAGE.zones = zones(floor);
    for (const [x, z, d] of P.pools) if (d > 0.7 && !out.some(l => Math.hypot(l.x - x, l.z - z) < 4.6)) out.push({ x, z, y: -0.3, color: '#ff6a1c', power: Math.hypot(x - floor.rooms.at(-1).cx, z - floor.rooms.at(-1).cz) < hall.r + 2 ? (P.ring(x, z) === 'cold' ? 0 : P.ring(x, z) ? 0.35 : 0.85) : 1.4, reach: 9.5, steady: true, seed: x });
    for (const h of P.high) if (h.kind === 'pane') out.push({ x: h.x + h.nx * 3.2, z: h.z + h.nz * 3.2, y: 3.4, color: '#7fb4ff', power: 0.75, reach: 7, steady: true, real: false, seed: h.x }); else if (h.kind === 'tear') out.push({ x: h.x + h.nx * 0.9, z: h.z + h.nz * 0.9, y: 4.6, color: '#ff6a22', power: 0.55, reach: 5.5, real: false, seed: h.x });
    for (const f of P.falls) out.push({ x: f.x + f.nx * 0.9, z: f.z + f.nz * 0.9, y: 2.0, color: '#ff8a30', power: 1.5, reach: 11, steady: true, seed: f.x });
    for (const [i, d] of P.docks.entries()) if (i % 2 === 0) out.push({ x: d.x + d.nx * 0.7, z: d.z + d.nz * 0.7, y: 1.5, color: '#a8d4ff', power: 1.0, reach: 9, steady: true });
    if (P.burn) { const b = P.burn; out.push({ x: b.x + b.nx * 1.0, z: b.z + b.nz * 1.0, y: 1.5, color: '#ff7a24', power: 2.6, reach: 12.5, seed: 3 }); }
    for (const b of P.offices) out.push({ x: b.x + b.nx * 1.1, z: b.z + b.nz * 1.1, y: 2.9, color: '#cfe8c8', power: 0.55, reach: 7.5, steady: true, seed: b.v });
    if (F) { out.push({ x: F.x + F.nx * (F.out + 2), z: F.z + F.nz * (F.out + 2), y: 2.4, color: '#ff7a24', power: 2.7, reach: 17, steady: true, seed: 4, furnace: true }); }
    // cold floodlights in the roof of the boss room: the stage is steel blue, its ring is fire
    { const n = floor.rooms.at(-1); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + (n.dir || 0) + 0.8; out.push({ x: n.cx + Math.cos(a) * n.r * 0.42, z: n.cz + Math.sin(a) * n.r * 0.42, y: 5.2, color: '#86bcff', power: 1.25, reach: 13, steady: true, flood: true }); } }
    // the stretch of the ring that has gone out is lit cold; and the sky, such as it is, comes through the roof
    { const a = P.cold; for (const k of [-0.4, 0.4]) out.push({ x: hall.cx + Math.cos(a + k) * hall.r * 0.78, z: hall.cz + Math.sin(a + k) * hall.r * 0.78, y: 3.6, color: '#6fb0ff', power: 2.6, reach: 10, steady: true, real: false }); out.push({ x: P.sky.x, z: P.sky.z, y: 7, color: '#a8ccff', power: 1.5, reach: 10, steady: true, real: false }); }
    for (const h of P.hang) out.push({ x: h.x, z: h.z, y: 3.7, color: h.warm ? '#ffb05c' : '#9cc8ff', power: 1.9, reach: 8.5, steady: true, seed: h.x });
    // what leads the dens and the side rooms: the fire (its lamp stands clear of it, or it would be in its own shadow), and the cold lamp across from it
    for (const p of floor.props) { const s = Math.sin(p.rot), c = Math.cos(p.rot); if (p.name === 'kiln') out.push({ x: p.x + s * (p.r + 0.55), z: p.z + c * (p.r + 0.55), y: 1.5, color: '#ff8630', power: 2.5, reach: 13, steady: true, seed: p.v }, { x: p.x + c * (p.r + 0.35), z: p.z - s * (p.r + 0.35), y: 1.0, color: '#ff6a20', power: 0.9, reach: 4.5, real: false }, { x: p.x - c * (p.r + 0.35), z: p.z + s * (p.r + 0.35), y: 1.0, color: '#ff6a20', power: 0.9, reach: 4.5, real: false });
      else if (p.name === 'flood') out.push({ x: p.x + s * 0.6, z: p.z + c * 0.6, y: 3.0, color: '#8fc2ff', power: 2.3, reach: 14.5, steady: true, seed: p.v });
      else if (p.name === 'spill' || p.name === 'ram' || p.name === 'blaze') { const D = { spill: [[0.4, 1.75, 1.9, 2.3, 13.5], [2.55, 0.5, 1.3, 1.0, 5], [-2.6, 0.3, 1.8, 0.7, 5]], ram: [[1.75, 0.35, 1.7, 1.7, 12], [-1.75, 0.2, 1.7, 1.5, 11], [0, 1.9, 1.6, 0.9, 9]], blaze: [[0, 1.15, 1.7, 2.0, 11.5]] }[p.name];
        D.forEach(([u, v, y, power, reach], i) => out.push({ x: p.x + (c * u + s * v) * p.s, z: p.z + (c * v - s * u) * p.s, y, color: '#ff8630', power, reach, seed: p.v, ...(i ? { real: false } : {}) })); }
      else if (p.name === 'pyre') { const n = floor.rooms.reduce((a, b) => Math.hypot(b.cx - p.x, b.cz - p.z) < Math.hypot(a.cx - p.x, a.cz - p.z) ? b : a), l = Math.hypot(n.cx - p.x, n.cz - p.z) || 1, ux = (n.cx - p.x) / l, uz = (n.cz - p.z) / l, R = p.r + 0.55; for (const k of [0, 2.1, -2.1]) out.push({ x: p.x + (ux * Math.cos(k) - uz * Math.sin(k)) * R, z: p.z + (uz * Math.cos(k) + ux * Math.sin(k)) * R, y: 2.7, color: '#ff8a34', power: k ? 0.9 : 1.0, reach: k ? 9 : 14.5, seed: p.v, ...(k ? { real: false } : {}) }); } }
    for (const p of floor.props) if (GLOW[p.name]) out.push({ x: p.x + Math.sin(p.rot) * 0.9, z: p.z + Math.cos(p.rot) * 0.9, y: 1.7, color: '#ff8c34', power: GLOW[p.name], reach: 5 + GLOW[p.name] * 3, steady: true, seed: p.v, mould: p.name === 'mould' });
    return out;
  },
  bridge: (ctx, b) => {                                // steel grating between two girders; the light comes up through it
    const T = ctx.THREE, E = shared(ctx), L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) + 0.5, W = b.w, g = new T.Group(), s = new B(T, rng((b.a[0] * 13 + 5) | 0)), H = W / 2;
    for (const k of [-1, 1]) { s.box(0.13, 0.05, L, k * H, 0.03, 0, { c: C.yellow }); s.box(0.06, 0.4, L, k * H, -0.4, 0, { c: C.steel }); s.box(0.15, 0.05, L, k * H, -0.44, 0, { c: C.steelDark }); }
    s.heat = (x, y) => clamp((-y - 0.25) * 1.2, 0, 0.42); const n = Math.round(L / 0.85); for (let i = 0; i <= n; i++) { const z = -L / 2 + i / n * L; s.box(W - 0.1, 0.16, 0.07, 0, -0.17, z, { c: C.steelDark }); if (i < n) s.bar([-H, -0.3, z], [H, -0.3, z + L / n], 0.05, { c: C.steelDark }); } s.heat = null;
    // rails low enough to see over, bent in one place where something heavy came through
    const m = Math.round(L / 1.5); for (const k of [-1, 1]) { let old = null; for (let i = 0; i <= m; i++) { const z = -L / 2 + 0.1 + i / m * (L - 0.2), bend = Math.abs(i - m * (k > 0 ? 0.35 : 0.7)) < 0.8 ? 0.22 : 0, top = [k * (H + 0.06 + bend), 0.92 - bend * 0.7, z]; s.bar([k * (H + 0.04), -0.1, z], top, 0.055, { c: C.yellow }); if (old) { s.bar(old, top, 0.05, { c: C.yellow }); s.bar([old[0] - k * 0.02, old[1] * 0.52, old[2]], [top[0] - k * 0.02, top[1] * 0.52, top[2]], 0.03, { c: C.steelLight }); } old = top; } }
    const f = new T.Mesh(s.geo(ctx.keep), E.M.steelP); f.castShadow = f.receiveShadow = true; g.add(f);
    E.grate ||= ctx.material({ key: 'ew_grate', pars: E_GLSL + ' varying vec2 vG;', vertex: 'vG = uv;', fragment: /* glsl */`vec2 gw = fwidth(vG); float gx = (0.5 - abs(fract(vG.x / 0.115) - 0.5)) * 0.115, gz = (0.5 - abs(fract(vG.y / 0.34) - 0.5)) * 0.34, bars = max(smoothstep(0.0155 + gw.x, 0.0155 - gw.x * 0.5, gx), smoothstep(0.02 + gw.y, 0.02 - gw.y * 0.5, gz)); diffuseColor.a = mix(bars, 0.42, smoothstep(0.035, 0.09, max(gw.x, gw.y * 0.4)));`,
      emissive: 'float gh = smoothstep(2.0, 0.2, distance(vCave.xz, uHero.xy)); totalEmissiveRadiance += vec3(0.5, 0.10, 0.012) * (0.35 + 0.9 * gh) * smoothstep(0.6, -0.6, caveField(vCave.xz).g);' }, { transparent: true, color: 0x4d5b6c, vertexColors: false, metalness: 0.4, roughness: 0.5, side: T.DoubleSide });
    const pg = ctx.keep(new T.PlaneGeometry(W, L)); pg.rotateX(-Math.PI / 2); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * L); const d = new T.Mesh(pg, E.grate); d.position.y = 0.045; d.receiveShadow = true; d.renderOrder = 2; g.add(d);
    g.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); g.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); g.name = 'cave-bridge'; return ctx.own(g);
  },
  build,
};

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const { THREE: T, floor, low } = ctx, P = plan(floor), E = shared(ctx), M = E.M, r = rng((floor.seed * 53 + 9) | 0), U = ctx.U, lavaY = LEVEL;
  { const t = ctx.keep(new T.DataTexture(STAGE.zones, floor.w, floor.h)); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; STAGE.uZone.value = t; STAGE.zones = null; }
  const put = (geometry, material, o = {}) => { const m = new T.Mesh(geometry, material); m.castShadow = o.cast ?? false; m.receiveShadow = o.receive ?? true; m.matrixAutoUpdate = false; m.name = o.name || 'ember'; if (o.order) m.renderOrder = o.order; if (o.cull === false) m.frustumCulled = false; ctx.add(ctx.own(m)); return m; };
  dressWalls(ctx, P, r);

  // ---- the bays and the props: a few shapes of each, joined
  const still = [];
  {
    const S = rng(4711), shapes = new Map(), mk = (k, n, fn) => { const a = []; for (let i = 0; i < n; i++) { const b = new B(T, S), w = new B(T, S); fn(b, w, i); a.push([b, w]); } shapes.set(k, a); }, few = low ? 0.5 : 1;
    mk('rack', 5, (a, w) => K.rackBay(a, w, S)); mk('melt', 3, (a, w) => K.rackBay(a, w, S, { melt: 1 })); mk('char', 2, (a, w) => K.rackBay(a, w, S, { melt: 0.8, cool: true })); mk('basalt', 6, (a, w, i) => K.basaltBay(a, w, S, i)); mk('panel', 2, (a, w, i) => K.panelBay(a, S, i)); mk('pipes', 2, (a, w, i) => K.pipesBay(a, S, i)); mk('dock', 1, (a, w) => K.dockBay(a, w, S)); mk('burn', 1, (a, w) => K.burnBay(a, w, S)); mk('office', 1, (a, w) => K.officeBay(a, w, S)); mk('clock', 1, (a, w) => K.panelBay(a, S, 0));
    const lists = { steelW: [], woodW: [], rockW: [] };
    for (const b of P.bays) { let k = b.kind, dead = b.hot && b.room === floor.rooms.at(-1) ? P.ring(b.x, b.z) : ''; if (k === 'rack' && (b.hot || b.v % 9 === 0)) k = dead === 'burnt' ? 'char' : dead ? 'rack' : 'melt'; const set = shapes.get(k); if (!set) continue; const i = k === 'panel' ? (b.v % 5 === 0 ? 1 : 0) : b.v % set.length, [a, w] = set[i], at = { x: b.x + b.nx * 0.02, z: b.z + b.nz * 0.02, rot: b.rot, sx: b.sx, nx: b.nx, nz: b.nz, k: (0.86 + hash(b.x, b.z) * 0.28) * (dead === 'burnt' ? 0.22 : 1) }; lists[k === 'basalt' ? 'rockW' : 'steelW'].push({ b: a, ...at }); lists[dead ? 'steelW' : 'woodW'].push({ b: w, ...at }); }      // (wood that no longer burns must not glow)
    for (const k in lists) still.push(...join(ctx, 'bays-' + k, M[k], lists[k], { cut: true, chunk: 30 }));
    const groups = new Map(), made = {}; for (const p of [...floor.props, ...floor.lights.map(l => ({ ...l, y: 0, s: 1, v: l.seed }))]) {
      const m = PROPS[p.name]; if (!m || (low && (p.name === 'debris' || p.name === 'rubble') && hash(p.x, p.z) > few)) continue; const [fn, ma, mb, n, cast] = m; if (!made[p.name]) made[p.name] = Array.from({ length: n }, () => { const a = new B(T, S), w = new B(T, S); mb ? fn(a, w, S) : fn(a, S); return [a, w]; });
      const set = made[p.name][(p.v || 0) % n]; [ma, mb].forEach((k, i) => { if (!k) return; const g = k + (cast ? '+' : ''); if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ b: set[i], x: p.x, z: p.z, rot: p.rot, s: p.s, k: 0.85 + hash(p.z, p.x) * 0.3 }); });
    }
    for (const [g, items] of groups) still.push(...join(ctx, 'props-' + g, M[g.replace('+', '')], items, { cast: g.endsWith('+'), chunk: g.endsWith('+') ? 30 : 44 }));
    // the bulbs
    const bulb = ctx.keep(new T.BoxGeometry(0.42, 0.17, 0.03)); bulb.rotateX(0.35); bulb.translate(0, 2.53, 0.19); const lit = floor.lights.filter(l => l.name === 'worklight').map(l => ({ x: l.x, z: l.z, rot: l.rot, s: 1, color: l.color })); P.bulb = bulb;
    for (const p of floor.props) if (p.name === 'flood') for (const k of [-1, 1]) lit.push({ x: p.x + Math.cos(p.rot) * k * K.FLOOD.x, z: p.z - Math.sin(p.rot) * k * K.FLOOD.x, y: K.FLOOD.y - 2.53 * 1.28 + 0.01, rot: p.rot, s: 1.28, color: '#a4ceff' }); if (lit.length) ctx.instances('worklight', [{ geometry: bulb, material: ctx.keep(new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.6, 2.6) })), cast: false, receive: false }], lit, { chunk: 90, cast: false });
  }
  signs(ctx, P, put);

  // ---- molten metal falling out of the wall
  // a thick half round of it (SET.pour): white-yellow down the middle, dull red skin at the sides, plates of that skin riding down with it
  const fallMat = ctx.material({ key: 'ew_fall', pars: `${E_GLSL}\n#ifdef attribute\n attribute vec2 aW;\n#endif\n varying vec2 vF;`, vertex: 'vF = uv;' + SINK,
    // everything on it is drawn out along the fall: a core that is white only in the middle, orange cords round it, and plates of dark skin riding down, thicker to the sides, where its edge frays
    emissive: /* glsl */`{ float ft = uTimeC, lat = abs(vF.x - 0.5) * 2.0, y = vF.y, sway = (caveNoise(vec2(vF.x * 2.6, y * 0.45 - ft * 0.7)) - 0.5) * 0.55, near = smoothstep(1.5, 9.0, distance(vCave, cameraPosition)) * step(uCut, 0.5) + step(0.5, uCut);
      float cord = caveNoise(vec2(vF.x * 15.0 + sway * 4.0, y * 0.30 - ft * 1.5)), fine = caveNoise(vec2(vF.x * 44.0 + sway * 9.0, y * 0.55 - ft * 2.9)), slow = caveNoise(vec2(vF.x * 5.0 + 3.0, y * 0.5 - ft * 1.1)), side = smoothstep(0.10, 0.92, lat + sway * 0.6);
      if (lat > 0.80 + 0.22 * caveNoise(vec2(vF.x * 3.0 + 9.0, y * 2.4 - ft * 3.0)) ) discard;
      vec3 sk = eVor(vec2(vF.x * 8.5 + sway * 2.0, y * 0.62 - ft * 0.85)); float skin = smoothstep(0.03, 0.16, sk.y) * smoothstep(0.36, 0.50, sk.z * 0.5 + side * 0.36 + (cord - 0.5) * 0.45), seam = smoothstep(0.20, 0.42, cord);
      float fh = mix(0.68, 0.34, side) + (slow - 0.5) * 0.26 + (fine - 0.5) * 0.22 + 0.24 * smoothstep(0.34, 0.04, abs(lat + sway * 0.8)) * smoothstep(0.35, 0.6, cord); fh *= mix(0.62, 1.0, seam); fh = mix(fh, 0.07 + 0.16 * fine, skin * 0.94); fh = min(fh, mix(0.84, 0.95, near));
      diffuseColor.rgb = mix(vec3(0.02), vec3(0.060, 0.040, 0.044) * (0.6 + fine), skin); totalEmissiveRadiance += emberRamp(clamp(fh, 0.04, 0.95)) * (0.80 + 0.2 * slow) * mix(0.72, 1.0, near); roughnessFactor = mix(0.35, 0.75, skin); }` }, { vertexColors: false, color: 0x221616, side: T.DoubleSide });
  {
    const soup = SET.soup(), lip = new B(T, r).wall(0, 1), feet = [];
    for (const f of P.falls) {
      const w = 0.5 + r() * 0.3, top = 3.3 + r() * 0.6; SET.pour(soup, f, w, top, lavaY, hash(f.x, f.z) * 9);
      // the pipe or trough it comes from
      lip.wall(f.nx, f.nz, f.x, f.z); lip.heat = null; lip.at(f.x, 0, f.z, f.rot, () => { lip.box(w * 2.5, 0.2, 0.95, 0, top - 0.34, 0.1, { c: '#5a5f6a', bevel: 0.05, e: 0.1 }); lip.box(w * 1.9, 0.05, 0.97, 0, top - 0.15, 0.11, { c: '#3a2c2c', e: 0.62 }); for (const s of [-1, 1]) { lip.box(0.18, 0.55, 1.0, s * w * 1.2, top - 0.3, 0.1, { c: '#4c525e', bevel: 0.05, e: 0.06 }); lip.box(0.34, 4.3, 0.3, s * (w * 1.2 + 0.22), 0, -0.05, { c: C.steelDark }); lip.bar([s * w * 1.2, top - 1.1, 0], [s * w * 1.2, top - 0.3, 0.5], 0.1, { c: C.steel }); } lip.box(w * 2.6, 0.5, 0.4, 0, top + 0.28, -0.1, { c: C.steelDark, bevel: 0.06 }); for (let i = 0; i < 5; i++) lip.box(0.2, 0.3, 0.42, (i - 2) * w * 0.5, top + 0.38, -0.09, { c: C.yellow }); });
      feet.push([f.x + f.nx * 0.7, f.z + f.nz * 0.7, w]);
      // where it lands it freezes and is torn open again: a ragged collar of slag, red inside
      lip.at(f.x + f.nx * 0.75, lavaY, f.z + f.nz * 0.75, f.rot, () => { for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + r() * 0.4, d = 0.42 + r() * 0.28, k = 0.16 + r() * 0.2; lip.cyl(k * 1.2, k * 0.5, k * (0.8 + r() * 0.7), Math.sin(a) * (w + d), -0.08, Math.cos(a) * (0.55 + d) + 0.12, { c: '#2b2429', n: 6, flat: true, a0: r() * 3, e: 0.16 + r() * 0.42, te: 0.05, rx: (r() - 0.5) * 0.6, rz: (r() - 0.5) * 0.6 }); } });
    }
    if (soup.p.length) { put(SET.soupGeo(ctx, soup), fallMat, { name: 'ember-falls', receive: false }); put(lip.geo(ctx.keep), M.steelW, { name: 'ember-spouts' }); }
    P.feet = feet;
  }

  const live = [], under = [], over = [];                  // things to move; drawn only from above / only from the ground
  conveyors(ctx, P, M, put, live, r);
  overhead(ctx, P, M, put, under, live, r);
  if (P.furnace) furnace(ctx, P.furnace, M, put, live, fallMat);
  const roofY = P.roof;
  const S = { ctx, roofY, P, M, E_GLSL, SINK, put, live, under, over, still, join, segD, hash, fallMat, LEVEL, r };
  SET.pictures(S); SET.casting(S); SET.roofTop(S); SET.moat(S); SET.cavern(S); SET.splashes(S); SET.smoke(S); SET.coals(S); SET.firelight(S); SET.skylight(S);
  air(ctx, P, put, live, r);
  // Seen from above, the arena is framed as a stage: the hero, his foe and the furnace's whole face, instead of rock behind his back
  const hall = floor.rooms.at(-1), F = P.furnace, seat = { x: 0, z: 0, half: 12 }; let shot = null; const stage = s => { shot = null; const h = s.hero; if (!s.above || !F || !h || Math.hypot(h.x - hall.cx, h.z - hall.cz) > hall.r + 1) return;
    const e = s.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, bx = e[8] / l, bz = e[10] / l, sinP = e[9], cosP = l; if (F.nx * bx + F.nz * bz < 0.2) return;      // (it is turned away: nothing to show)
    const a = innerWidth / innerHeight, pts = [[h.x, 0, h.z, 2.6], [h.x, 2, h.z, 1.2], [F.x + F.nx * F.out, 7.0, F.z + F.nz * F.out, 0.7]]; if (s.foe) pts.push([s.foe.x, 0, s.foe.z, 2], [s.foe.x, 3, s.foe.z, 1]);
    let r0 = 1e9, r1 = -1e9, u0 = 1e9, u1 = -1e9; for (const [x, y, z, m] of pts) { const R = x * bz - z * bx, V = -(x * bx + z * bz) * sinP + y * cosP; r0 = Math.min(r0, R - m); r1 = Math.max(r1, R + m); u0 = Math.min(u0, V - m); u1 = Math.max(u1, V + m); }
    const half = Math.min(15.6, Math.max((u1 - u0) / 2, (r1 - r0) / 2 / a)), hr = h.x * bz - h.z * bx, hu = -(h.x * bx + h.z * bz) * sinP, R = clamp((r0 + r1) / 2, hr - half * a + 3, hr + half * a - 3), V = clamp((u0 + u1) / 2, hu - half + 3.2, hu + half - 3.2), g = -V / sinP;
    seat.x = bx * g + bz * R; seat.z = bz * g - bx * R; seat.half = half; shot = { kind: 'stage', pts: [{ x: F.x, y: 7, z: F.z }], at: seat, zoom: 0.76 }; };
  const near = (m, s, e, R) => { const b = m.geometry.boundingSphere; return !b || m.isInstancedMesh || Math.hypot(b.center.x - e[12], b.center.z - e[14]) - b.radius < R; };
  return { get shot() { return shot; }, free: (x, y, z) => P.roof(x, z) - y, update(dt, s) { stage(s); const e = s.camera.matrixWorld.elements; for (const m of under) m.visible = !s.above && !m.userData.gone && near(m, s, e, 44); for (const m of over) m.visible = s.above; for (const m of still) m.visible = s.above || near(m, s, e, 50); for (const f of live) f(dt, s); } };
}

// The wall mesh was made before anybody knew what stands in it: tell it its kinds, lay the racks' floors flat, and draw
// the rock on top back to where the wall now is.
function dressWalls(ctx, P, r) {
  const T = ctx.THREE, g = ctx.parts.wall.geometry, pos = g.attributes.position, rows = pos.count / P.list.reduce((a, R) => a + R.pt.length, 0), kind = new Float32Array(pos.count); let v = 0;
  const cells = new Map(), key = (x, z) => Math.floor(x) + ',' + Math.floor(z);
  for (const R of P.list) R.pt.forEach(([x, z], i) => { const k = kindAt(x, z), n = !!FLAT[k], d = Math.hypot(pos.getX(v + rows - 1) - x, pos.getZ(v + rows - 1) - z); for (let q = 0; q < rows; q++) kind[v + q] = n ? 1 : 0; if (n) { pos.setY(v, 0.0); pos.setY(v + 1, 0.02); } const c = key(x, z); if (!cells.has(c)) cells.set(c, []); cells.get(c).push([x, z, d]); v += rows; });
  g.setAttribute('aKind', new T.Float32BufferAttribute(kind, 1)); pos.needsUpdate = true; g.computeVertexNormals();
  const c = ctx.parts.cap.geometry, cp = c.attributes.position, { floor } = ctx;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), d = -sample(floor, floor.rock, x, z); if (d > 1.3 || d < 0) continue; let bd = 9, want = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(key(x + a, z + b)) || []) { const e = Math.hypot(q[0] - x, q[1] - z); if (e < bd) { bd = e; want = q[2]; } } if (d < want - 0.02) { const gr = gradient(floor, floor.rock, x, z, 0.6); cp.setX(i, x - gr[0] * (want - d)); cp.setZ(i, z - gr[1] * (want - d)); } }
  cp.needsUpdate = true; c.computeVertexNormals();
  // the roof: the builder's soft vault becomes flat sheets (P.roof). Its last points are pulled onto the wall's line, so the gable stands straight up from it
  const ce = ctx.parts.ceiling, q = ce.geometry.attributes.position; for (let i = 0; i < q.count; i++) { let x = q.getX(i), z = q.getZ(i); const d = sample(floor, floor.rock, x, z); if (d <= -0.5) continue; if (d < 0.5) { const g = gradient(floor, floor.rock, x, z, 0.5), k = (d > 0.05 ? 0.07 : 0.04) - d; x += g[0] * k; z += g[1] * k; q.setX(i, x); q.setZ(i, z); } if (d > 0.05) q.setY(i, P.roof(x, z)); } q.needsUpdate = true; ce.geometry.computeVertexNormals();
  for (const m of ce.chunks || []) { const b = m.geometry.boundingBox; b.max.y = 17; b.min.x -= 0.6; b.min.z -= 0.6; b.max.x += 0.6; b.max.z += 0.6; b.getBoundingSphere(m.geometry.boundingSphere); }
}

// ---- signs: one small atlas, one draw
const SIGNS = [['DAYS SINCE', 'LAST INCIDENT', '0'], ['VANE CONSOLIDATED', 'LOT 1', 'now hiring'], ['FIRE EXIT', '(THIS WAY IS ALSO FIRE)', '\u2192'], ['SMOKING AREA', 'entire building', ''], ['CAUTION', 'FLOOR MAY BE LAVA', '!'], ['AISLE 20', 'KINDLING & LIGHTERS', ''], ['HARD HATS REQUIRED', 'they will not help', ''], ['MAX LOAD 2 TONS', 'max morale 0', '']];
function signs(ctx, P, put) {
  const T = ctx.THREE, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([a, b, c], i) => { const x = i % 2 * 512, y = (i >> 1) * 256, haz = i === 4 || i === 7, bg = haz ? '#d9a21f' : i === 2 ? '#20593f' : i === 5 ? '#2f4d74' : i === 1 ? '#30343d' : '#ddd8cc', ink = haz ? '#1b181b' : bg === '#ddd8cc' ? '#23222a' : '#efeadd'; g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228); const fit = (t, px, X, Y, w, f = 'Arial Black, Arial, sans-serif') => { g.font = `900 ${px}px ${f}`; const m = g.measureText(t).width; if (m > w) g.font = `900 ${Math.floor(px * w / m)}px ${f}`; g.fillText(t, X, Y); }; g.fillStyle = ink;
    if (i === 0) { fit(a, 40, 178, 82, 290); fit(b, 40, 178, 130, 290); g.font = '700 22px Arial'; g.fillText('safety is a journey', 178, 184); g.fillStyle = '#141216'; g.fillRect(348, 40, 124, 176); g.fillStyle = '#ff3a1c'; fit(c, 170, 410, 134, 110, 'Courier New, monospace'); }
    else if (i === 2 || i === 4) { fit(a, 62, 210, 92, 340); fit(b, 32, 210, 164, 350); fit(c, 120, 432, 124, 100); } else { fit(a, 62, 256, c ? 88 : 100, 440); fit(b, 38, 256, c ? 146 : 168, 440); if (c) fit(c, 30, 256, 196, 400); }
    for (let k = 0; k < 90; k++) { const q = Math.abs(Math.sin((k + 1) * 78.2 + i * 9) * 9301) % 1, w = Math.abs(Math.sin((k + 1) * 31.7 + i * 5) * 4177) % 1; g.fillStyle = k % 3 ? `rgba(20,14,14,${0.05 + q * 0.12})` : `rgba(90,60,46,${0.1 + q * 0.2})`; g.beginPath(); g.ellipse(q * 512, w * 256, 6 + w * 46, 3 + q * 12, q * 3, 0, 7); g.fill(); }
    const sg = g.createLinearGradient(0, 256, 0, 90); sg.addColorStop(0, 'rgba(14,8,8,.75)'); sg.addColorStop(1, 'rgba(14,8,8,0)'); g.fillStyle = sg; g.fillRect(0, 0, 512, 256); g.restore(); });
  const tex = ctx.keep(new T.CanvasTexture(cv)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const mat = ctx.material({ key: 'ew_sign', pars: `${E_GLSL}\n#ifdef attribute\n attribute vec2 aW;\n#endif`, vertex: SINK, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * 0.10;' }, { map: tex, vertexColors: false, roughness: 0.6 });
  const pos = [], nor = [], uv = [], aW = [], idx = [], fr = new B(T, rng(77)).wall(0, 1), done = [];
  const hang = (b, i, w, y, out) => { const h = w / 2, tx = b.nz, tz = -b.nx, u0 = i % 2 / 2, v1 = 1 - (i >> 1) / 4, n = pos.length / 3; for (const [a, c] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(b.x + tx * a * w / 2 + b.nx * (out + 0.03), y + c * h, b.z + tz * a * w / 2 + b.nz * (out + 0.03)); nor.push(b.nx, 0, b.nz); uv.push(u0 + (a + 1) / 4, v1 - 0.25 + c * 0.25); aW.push(b.nx, b.nz); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); fr.wall(b.nx, b.nz, b.x, b.z); fr.at(b.x, 0, b.z, b.rot, () => { fr.box(w + 0.12, h + 0.12, 0.05, 0, y - 0.06, out - 0.03, { c: C.steelDark }); for (const s of [-1, 1]) fr.box(0.06, 0.06, Math.max(0.1, out + 0.2), s * w * 0.35, y + h * 0.75, out / 2 - 0.1, { c: C.steel }); }); done.push(b); };
  if (P.docks.length) { const d = P.docks[Math.min(1, P.docks.length - 1)]; hang(d, 0, 2.5, 3.0, 0.32); if (P.docks[2]) hang(P.docks[2], 1, 2.1, 3.1, 0.3); }
  let i = 2; for (const b of P.bays) { if ((b.kind !== 'rack' && b.kind !== 'panel') || b.hot || b.v % 3 || done.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 11)) continue; hang(b, i, b.kind === 'rack' ? 1.7 : 2.0, b.kind === 'rack' ? 2.85 : 2.2, b.kind === 'rack' ? 0.06 : 0.02); i = i === 7 ? 2 : i + 1; }
  if (!pos.length) return; const q = ctx.keep(new T.BufferGeometry()); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('aW', new T.Float32BufferAttribute(aW, 2)); q.setIndex(idx); put(q, mat, { name: 'ember-signs' }); put(fr.geo(ctx.keep), ctx && shared(ctx).M.steelW, { name: 'ember-signframes' });
}

// ---- belts that still run: a crate a few seconds, off the end and into the lava
function conveyors(ctx, P, M, put, live, r) {
  if (!P.belts.length) return; const T = ctx.THREE, s = new B(T, r), Y = 1.0, W = 0.95, crates = [], pos = [], uv = [], idx = [];
  for (const b of P.belts) {
    const L = b.L + 0.6; s.at(b.x, 0, b.z, b.rot, () => {
      for (const k of [-1, 1]) { s.box(0.09, 0.24, L + 0.8, k * W / 2, Y - 0.16, (L - 0.8) / 2, { c: k > 0 ? C.yellow : C.steel, bevel: 0.02 }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, L * 0.45], 0.12, { c: C.steelDark, e: 0.1 }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, L * 0.86], 0.09, { c: C.steelDark }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, 0.2], 0.09, { c: C.steelDark }); }
      for (let i = 0; i < Math.round(L / 0.45); i++) s.cyl(0.055, 0.055, W - 0.1, 0, Y - 0.06, 0.1 + i * 0.45, { axis: 'x', c: C.steelLight, n: 7 }); s.cyl(0.14, 0.14, W, 0, Y - 0.08, L, { axis: 'x', c: C.steelDark, n: 12, foot: true }); s.box(0.36, 0.3, 0.44, W * 0.7, Y - 0.28, L * 0.6, { c: '#2f6f7c', bevel: 0.05 });
      s.box(W + 0.5, 1.6, 0.12, 0, Y - 0.4, -0.04, { c: C.steelDark }); s.box(W + 0.1, 1.0, 0.14, 0, Y, -0.03, { c: '#7a3416', e: 0.34 }); for (const k of [-1, 1]) s.box(0.12, 1.1, 0.2, k * (W / 2 + 0.1), Y - 0.05, 0.02, { c: C.yellow, bevel: 0.02 }); s.box(W + 0.44, 0.2, 0.3, 0, Y + 0.98, 0.05, { c: C.yellow, bevel: 0.03 }); for (let i = 0; i < 4; i++) s.box(0.12, 0.21, 0.31, (i - 1.5) * 0.3, Y + 0.975, 0.05, { c: C.black }); for (let i = 0; i < 5; i++) s.box(0.16, 0.6 + (i % 2) * 0.12, 0.03, (i - 2) * 0.2, Y + 0.98 - 0.6 - (i % 2) * 0.12, 0.08, { c: '#565c68', rx: -0.14 + (i % 3) * 0.05 }); });      // (a hatch with rubber flaps, and the fire of the next hall behind them)
    const n = pos.length / 3, tx = b.nz, tz = -b.nx; for (const [a, d, y] of [[-1, -0.1, Y], [1, -0.1, Y], [-1, L, Y], [1, L, Y], [-1, L + 0.13, Y - 0.12], [1, L + 0.13, Y - 0.12]]) { pos.push(b.x + tx * a * W * 0.45 + b.nx * d, y + 0.02, b.z + tz * a * W * 0.45 + b.nz * d); uv.push(a, d); } idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n + 2, n + 4, n + 3, n + 3, n + 4, n + 5);
    const every = 2.3, spd = 0.85, count = Math.ceil((L / spd + 1.4) / every); for (let i = 0; i < count; i++) crates.push({ b, L, off: i * every + (b.v % 7) * 0.3, span: count * every, spd, s: 0.4 + hash(b.x + i, b.z) * 0.22, rot: hash(b.z, i) * 0.8 - 0.4 });
  }
  put(s.geo(ctx.keep), M.steel, { name: 'ember-belts', cast: true }); const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  put(g, ctx.material({ key: 'ew_belt', pars: 'varying vec2 vB;', vertex: 'vB = uv;', fragment: 'float bl = smoothstep(0.42, 0.5, abs(fract((vB.y - uTimeC * 0.85) * 2.2) - 0.5)); diffuseColor.rgb = mix(vec3(0.035, 0.034, 0.04), vec3(0.11, 0.1, 0.105), bl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.3, 0.05), step(0.9, abs(vB.x)) * step(0.5, fract((vB.y - uTimeC * 0.85) * 1.1)) * 0.7);' }, { vertexColors: false, side: T.DoubleSide, roughness: 0.8 }), { name: 'ember-belt' });
  const cb = new B(T, rng(5)); K.crate(cb, 0, -0.5, 0, 1, 0); const im = new T.InstancedMesh(cb.geo(ctx.keep), M.wood, crates.length); im.castShadow = true; im.frustumCulled = false; im.name = 'ember-riders'; ctx.add(im);
  const m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3();
  live.push((dt, { time }) => { crates.forEach((c, i) => { const t = (time + c.off) % c.span, d = t * c.spd, over = d - c.L, b = c.b; let y = Y + 0.02 + c.s / 2, rx = 0, k = c.s, D = d; if (over > 0) { const f = over / c.spd; y -= 4.2 * f * f; rx = Math.min(2.6, f * 3.4); D = c.L + f * 0.75; if (y < LEVEL + 0.1) { const sunk = Math.min(1, (LEVEL + 0.1 - y) * 0.5); y = LEVEL + 0.12 - sunk * 0.45; k = sunk >= 1 ? 0.0001 : c.s * (1 - sunk * 0.3); } } if (d < 0.2) k = c.s * clamp(d / 0.2, 0.001, 1);
    im.setMatrixAt(i, m4.compose(p.set(b.x + b.nx * D, y, b.z + b.nz * D), q.setFromEuler(e.set(rx, b.rot, 0, 'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), c.rot * (over > 0 ? 0.4 : 1))), sc.set(k, k, k))); }); im.instanceMatrix.needsUpdate = true; });
}

// ---- roof trusses, sprinkler pipes, chains; and in the lairs a crane with a ladle of metal
function overhead(ctx, P, M, put, under, live, r) {
  const { THREE: T, floor, low } = ctx, rockAt = (x, z) => sample(floor, floor.rock, x, z), s = new B(T, r), heads = []; P.heads = heads;
  // sprinkler mains along every hall, heads here and there. They drip, just not water. Some lengths of it have come down
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.5 || Math.hypot(bx - floor.rooms.at(-1).cx, bz - floor.rooms.at(-1).cz) < floor.rooms.at(-1).r - 1) continue; const nx = -(bz - az) / L * 0.7, nz = (bx - ax) / L * 0.7; s.at((ax + bx) / 2 + nx, 4.42, (az + bz) / 2 + nz, Math.atan2(bx - ax, bz - az), () => { s.cyl(0.065, 0.065, L, 0, 0, 0, { axis: 'z', c: C.red, n: 8 }); s.cyl(0.09, 0.09, 0.16, 0, 0, L / 2, { axis: 'z', c: C.steelDark, n: 8 }); }); for (let d = 0.8 + hash(ax, bz) * 2; d < L; d += 2 + hash(ax + d, az) * 3.6) { const x = ax + (bx - ax) * d / L + nx, z = az + (bz - az) * d / L + nz; s.at(x, 0, z, 0, () => { s.cyl(0.03, 0.03, 0.2, 0, 4.18, 0, { c: C.steelLight, n: 6 }); s.cyl(0.11, 0.05, 0.03, 0, 4.15, 0, { c: '#a88440', n: 8, foot: true }); }); if (hash(x, z) < 0.55) heads.push([x, 4.12, z]); } }
  const lots = [{ b: s, x: 0, z: 0 }], lamp = new B(T, r); K.pendant(lamp); for (const h of P.hang) lots.push({ b: lamp, x: h.x, y: 4.3, z: h.z, rot: h.rot }); under.push(put(s.geo(ctx.keep), M.steelH, { name: 'ember-pipes' })); lots.shift();
  if (P.hang.length) under.push(...ctx.instances('ember-hallbulb', [{ geometry: P.bulb, material: ctx.keep(new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.6, 2.6) })), cast: false, receive: false }], P.hang.map(h => ({ x: h.x, y: 4.32 - 2.53 * 0.9, z: h.z, rot: h.rot, s: 0.9, color: h.warm ? '#ffb05c' : '#a4ceff' })), { cast: false, chunk: 90 }));
  if (!low) {                                              // trusses across each room and hall, wall to wall
    const tr = [], line = (x, z, dx, dz, y) => { for (const k of [1, -1]) for (let d = k > 0 ? 0.75 : -0.75; Math.abs(d) < 20; d += 1.5 * k) { const X = x + dx * d, Z = z + dz * d; if (rockAt(X, Z) < -0.3) break; if (P.furnace && Math.hypot(P.furnace.x - X, P.furnace.z - Z) < 13) continue; tr.push({ x: X, z: Z, y, rot: Math.atan2(-dz, dx) }); } };
    for (const n of floor.rooms) { const c = Math.cos(n.dir || 0), q = Math.sin(n.dir || 0); for (let u = -Math.floor(n.r / 4.2) * 4.2; u <= n.r; u += 4.2) { const x = n.cx + c * u, z = n.cz + q * u; if (rockAt(x, z) > 1 && true) line(x, z, -q, c, n.type === 'boss' ? 6.1 : 4.8); } }
    for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (floor.rooms.some(n => Math.hypot(n.cx - x, n.cz - z) < n.r)) continue; line(x, z, -(b[1] - a[1]) / L, (b[0] - a[0]) / L, 4.5); }
    const b = new B(T, r); K.truss(b, 1.5); for (const q of tr) lots.push({ b, ...q });
    // every other piece hangs from the roof: a truss that ends in the air is held by something
    tr.forEach((q, i) => { if (i % 2) return; const h = Math.min(6, P.roof(q.x, q.z) - q.y - 0.7); if (h < 0.1) return; const o = new B(T, r); o.box(0.05, h, 0.05, 0, 0, 0, { c: C.steelDark, nb: 1 }); lots.push({ b: o, x: q.x, y: q.y + 0.78, z: q.z, rot: q.rot }); });
    // chains and hooks: two or three together, each let down as far as somebody last needed it. Half the rooms have none
    const hooks = [0.35, 0.75, 1.15, 1.6].map(len => { const h = new B(T, r); K.chainHook(h, len); return h; });
    for (const n of floor.rooms) { if (n.type !== 'boss' && r() < 0.5) continue; for (let g = n.r > 9 ? 2 : 1, i = 0; g && i < 20; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * n.r * 0.8, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d, t = r() * 3.14, m = 2 + (r() < 0.5 ? 1 : 0), at = r.int(0, 3); if (rockAt(x, z) < 1.6) continue; g--; for (let k = 0; k < m; k++) lots.push({ b: hooks[(at + k * (r() < 0.5 ? 1 : 3)) % 4], x: x + Math.cos(t) * (k * 0.62 - 0.4), z: z + Math.sin(t) * (k * 0.62 - 0.4), y: n.type === 'boss' ? 6.2 : 4.85, rot: t + r() * 0.8, s: 1.15 }); } }
  }
  under.push(...SET.highWalls(ctx, P, r, lots), ...join(ctx, 'overhead', M.steelH, lots, { chunk: 40 }));
}

// ---- the furnace that runs the place. It watches you.
function furnace(ctx, F, M, put, live, fallMat) {
  const { THREE: T } = ctx, r = rng(99), g = new T.Group(), f = new B(T, r), Q = K.FURN; K.furnace(f, r); const body = new T.Mesh(f.geo(ctx.keep), M.steel); body.castShadow = false; body.receiveShadow = true; g.add(body);
  const uB = { uBreath: STAGE.uBreath }, fire = ctx.material({ key: 'ew_maw', uniforms: uB, pars: `${E_GLSL} varying vec2 vM; uniform float uBreath;`, vertex: 'vM = uv;', emissive: /* glsl */`{ vec2 mp = vM * vec2(6.6, 4.8); float t = uTimeC, wob = (caveNoise(vec2(mp.x * 0.7, mp.y * 0.6 - t * 0.9)) - 0.5) * 1.6, tongue = caveNoise(vec2((mp.x + wob * mp.y * 0.35) * 1.7, mp.y * 0.55 - t * 1.9)), fine = caveNoise(vec2((mp.x + wob * 0.5) * 4.6, mp.y * 1.5 - t * 3.4)), top = 0.9 + tongue * 2.7 + uBreath * 0.9, in_ = smoothstep(top, top - 1.7, mp.y) * smoothstep(3.3, 2.1, abs(mp.x - 3.3));
      float mh = 0.13 + in_ * (0.34 + 0.34 * fine) + in_ * smoothstep(1.7, 0.2, mp.y) * 0.24 - smoothstep(0.6, 0.3, tongue) * 0.14; diffuseColor.rgb = vec3(0.02); totalEmissiveRadiance += emberRamp(clamp(mh, 0.06, 0.96)) * (0.85 + 0.3 * uBreath); }` }, { vertexColors: false, color: 0x100808 });
  const maw = new T.Mesh(ctx.keep(new T.PlaneGeometry(6.6, 4.8)), fire); maw.position.set(0, 2.55, -2.45); g.add(maw);
  const eye = ctx.material({ key: 'ew_eye', uniforms: uB, pars: `${E_GLSL} varying vec2 vM; uniform float uBreath;`, vertex: 'vM = uv;', emissive: 'float er = length(vM - 0.5) * 2.0; diffuseColor.rgb = vec3(0.02); totalEmissiveRadiance += emberRamp(0.98 - er * 0.42 + 0.1 * sin(uTimeC * 7.0 + er * 9.0) * uBreath) * 0.95;' }, { vertexColors: false, color: 0x100808 }), eg = ctx.keep(new T.CircleGeometry(Q.eyeR + 0.06, 24)), pm = ctx.keep(new T.MeshBasicMaterial({ color: 0x120606 })), pg = ctx.keep(new T.CircleGeometry(0.25, 18)); pg.scale(0.62, 1.25, 1); const pupils = [];
  for (const s of [-1, 1]) { const e = new T.Mesh(eg, eye); e.position.set(s * Q.eyeX, Q.eyeY, 0.1); g.add(e); const p = new T.Mesh(pg, pm); p.position.set(s * Q.eyeX, Q.eyeY, 0.13); g.add(p); pupils.push(p); }
  // its tongue: metal over the lip and down into the ring
  { const pos = [], uv = [], aW = [], idx = [], cols = 9, rows = 12; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols - 0.5, v = j / rows, a = Math.min(1, v / 0.35), out = -0.5 + a * 1.45 + v * 0.15 + Math.cos(u * 3.1) * 0.3 * a, y = v < 0.35 ? Q.mouthY - 0.26 + Math.sin(a * Math.PI) * 0.05 - a * a * 0.12 : Q.mouthY - 0.38 - (v - 0.35) / 0.65 * (Q.mouthY - 0.38 - LEVEL); pos.push(u * (3.6 - v * 0.5 + (v > 0.85 ? (v - 0.85) * 5 : 0)), y, out); uv.push(i / cols, v * 4); aW.push(F.nx, F.nz); } for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const q = ctx.keep(new T.BufferGeometry()); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('aW', new T.Float32BufferAttribute(aW, 2)); q.setIndex(idx); q.computeVertexNormals(); g.add(new T.Mesh(q, fallMat)); }
  g.position.set(F.x + F.nx * F.out, 0, F.z + F.nz * F.out); g.rotation.y = F.rot; g.name = 'ember-furnace'; ctx.add(ctx.own(g));
  const lamp = ctx.lamps.find(l => l.furnace); let lx = 0, ly = 0; live.push((dt, { hero, time }) => { const b = uB.uBreath.value = Math.pow(0.5 + 0.5 * Math.sin(time * 0.8), 3); if (hero) { const dx = hero.x - F.x, dz = hero.z - F.z, along = dx * F.nz - dz * F.nx, out = Math.max(2, dx * F.nx + dz * F.nz), k = Math.min(1, dt * 3); lx += (clamp(along / out * 0.5, -0.36, 0.36) - lx) * k; ly += (clamp(-3.4 / out, -0.34, 0) - ly) * k; } pupils.forEach((p, i) => p.position.set((i ? 1 : -1) * Q.eyeX + lx, Q.eyeY + ly, 0.13)); if (lamp) lamp.y = 2.4 + b * 0.4; });
}

// where the flames stand on what leads a room: [along it, up, out from it, size]
const FIRES = { spill: [[0.5, 0.35, -0.1, 2.5], [1.15, 0.2, -0.2, 1.8], [-0.2, 0.15, 0.15, 1.5], [0.75, 0.05, 0.45, 1.2], [1.85, 0.1, -0.1, 1.1], [-0.95, 1.5, -0.4, 0.9], [-0.75, 0.05, 0.4, 0.8]], ram: [[0.05, 0.15, -0.95, 2.1], [-0.8, 0.05, -0.55, 1.5], [0.85, 0.05, -0.6, 1.5], [0.1, 1.9, -1.4, 1.7], [-0.75, 0.02, 0.75, 1.0], [0.75, 0.02, 0.6, 0.8], [-0.5, 0.05, 1.15, 0.6], [-1.0, 1.35, -1.5, 1.0]], blaze: [[0, 0.75, 0, 1.6], [0.15, 0.7, 0.1, 1.1], [-0.15, 0.7, 0.05, 1.0]] };
// ---- flames, sparks, drips of fire, the glow that stands over the lava
function air(ctx, P, put, live, r) {
  const { THREE: T, floor, low, U } = ctx, half = low ? 0.5 : 1, share = { uTimeC: U.uTimeC, uCut: U.uCut, uCam: U.uCam, uLow: U.uLow, uHero: U.uHero }, px = { uPx: { value: 1080 } };
  const pts = (list, vertex, color, name, { cap = 9, drop = false } = {}) =>      // cap: pixels at most (of a picture 1080 high); drop: a hanging tear, not a disc
     { if (!list.length) return; const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(p => [p[0], p[1], p[2]]), 3)); g.setAttribute('aS', new T.Float32BufferAttribute(list.map(p => p[3] ?? r()), 1));
    const m = ctx.keep(new T.ShaderMaterial({ uniforms: { ...share, ...px }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `uniform float uTimeC, uPx; uniform vec4 uHero; attribute float aS; varying float vA, vH; void main() { vec3 p = position; float sz = 0.1; vA = 1.0; vH = 0.8; ${vertex} vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(sz * projectionMatrix[1][1] * uPx * 0.5 / gl_Position.w, 1.0, ${cap.toFixed(1)} * uPx / 1080.0); if (gl_Position.w > 1.01) vA *= smoothstep(48.0, 20.0, gl_Position.w) * smoothstep(1.4, 3.2, gl_Position.w); }`, fragmentShader: `varying float vA, vH; void main() { vec2 q = (gl_PointCoord - 0.5) * 2.0; ${drop ? 'if (vH > 0.8) { q.x *= mix(9.0, 3.4, smoothstep(-0.9, 0.5, q.y)); q.y = q.y > 0.45 ? (q.y - 0.45) * 1.9 : (q.y - 0.45) * 0.66; }' : ''} float d = length(q), a = smoothstep(1.0, 0.1, d); gl_FragColor = vec4(${color}, a * vA); }` }));
    const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; o.name = name; ctx.add(o); return o; };
  // sparks: from the lava everywhere, thicker at the foot of every fall
  const sp = []; for (const [x, z] of P.pools) if (r() < 0.62 * half) sp.push([x + r() - 0.5, LEVEL, z + r() - 0.5]); for (const [x, z, w] of P.feet) for (let i = 0; i < 16 * half; i++) sp.push([x + (r() - 0.5) * w * 2.4, LEVEL, z + (r() - 0.5) * w * 1.4]);
  pts(sp, 'float t = fract(uTimeC * (0.1 + aS * 0.13) + aS * 17.0), k = aS * 40.0; p.y += 0.1 + t * (2.4 + aS * 3.2); p.x += sin(t * 7.0 + k) * 0.35 * t + sin(uTimeC * 0.4 + k) * 0.3; p.z += cos(t * 6.0 + k * 1.7) * 0.35 * t; sz = mix(0.05, 0.12, fract(aS * 7.3)) * (1.0 - t * 0.5); vA = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.55, t) * (0.6 + 0.4 * sin(uTimeC * 11.0 + k)); vH = 1.0 - t;', 'mix(vec3(1.0, 0.12, 0.01), vec3(1.9, 0.95, 0.3), vH)', 'ember-sparks');
  // the sprinklers: a drop swells, falls and spatters. More of them when somebody is underneath
  const dr = []; for (const [x, y, z] of P.heads) for (let i = 0; i < (low ? 3 : 7); i++) dr.push([x, y, z, (i + hash(x, z)) / 7]);
  pts(dr, 'float k = fract(aS * 91.7), nr = smoothstep(7.0, 2.0, distance(position.xz, uHero.xy)), t = fract(uTimeC * 0.42 + aS), f = t * 2.4; float on = step(k, 0.35 + 0.65 * nr); float fall = max(0.0, f - 0.5), y = position.y - 4.9 * fall * fall; float hit = step(y, 0.03); float after = max(0.0, fall - 0.915); p.y = mix(y, 0.04 + sin(min(1.0, after * 2.2) * 3.1416) * 0.35 * k, hit); float an = k * 40.0 + aS * 9.0; p.xz += vec2(cos(an), sin(an)) * mix(0.03, after * 0.9, hit); sz = mix(0.30 * min(1.0, f * 2.0 + 0.2), 0.05, hit); vA = on * mix(1.0, smoothstep(0.55, 0.0, after), hit); vH = mix(1.0, 0.5, hit);', 'mix(vec3(1.4, 0.2, 0.02), vec3(2.0, 0.95, 0.28), vH)', 'ember-drips', { cap: 24, drop: true });
  // spatter: what the falls throw up where they land, in arcs
  const spat = []; for (const [x, z, w] of P.feet) for (let i = 0; i < 26 * half; i++) spat.push([x, LEVEL + 0.05, z, (i + r()) / (26 * half) + Math.floor(w * 40)]);
  pts(spat, 'float w = floor(aS) / 40.0, k = fract(aS), a = k * 251.0, c = fract(uTimeC * (0.55 + 0.3 * fract(k * 7.7)) + k * 13.0), t = c * 0.95, v = 1.6 + 2.2 * fract(k * 31.3); p.xz += vec2(cos(a), sin(a)) * (w * 0.8 + t * (0.5 + 1.1 * fract(k * 17.9))); p.y += v * t - 4.4 * t * t; vA = step(-0.02, p.y - position.y) * smoothstep(0.0, 0.05, c); sz = 0.05 + 0.06 * fract(k * 5.3); vH = 1.0 - t;', 'mix(vec3(1.2, 0.2, 0.02), vec3(2.2, 1.2, 0.4), vH)', 'ember-spatter');
  { const list = []; for (const [x, y, z, i] of P.pours || []) for (let k = 0; k < 70 * half; k++) list.push([x, y, z, i + (k + r()) / (70 * half) * 0.999]);
    pts(list, 'float i = floor(aS), k = fract(aS), pt = mod(uTimeC + i * 5.0 + 4.0, 14.0), on = smoothstep(3.0, 3.4, pt) * (1.0 - smoothstep(8.5, 8.9, pt)), a = k * 251.0, c = fract(uTimeC * (0.75 + 0.4 * fract(k * 7.7)) + k * 13.0), t = c * 1.1, v = 1.8 + 3.4 * fract(k * 31.3); p.xz += vec2(cos(a), sin(a)) * t * (0.6 + 2.2 * fract(k * 17.9)); p.y += v * t - 4.4 * t * t; vA = on * step(0.02, p.y) * smoothstep(0.0, 0.05, c); sz = 0.05 + 0.08 * fract(k * 5.3); vH = 1.0 - t * 0.8;', 'mix(vec3(1.3, 0.22, 0.02), vec3(2.4, 1.4, 0.5), vH)', 'ember-poursparks'); }
  // flames: upright cards that lick, on some of the racks, the wrecks and the crates
  // [x, y, z, size, the wall's way (x, z), how much room it has]. On a shelf it curls out in front of the goods and stays under the next beam
  const fl = [], dead = b => b.hot && b.room === floor.rooms.at(-1) && P.ring(b.x, b.z); for (const b of P.bays) if (b.kind === 'rack' && b.v % (low ? 7 : 4) === 0 && !dead(b)) { const q = b.v % 3; for (const [e, s] of [[0, 1], [0.34, 0.62]]) { const a = (hash(b.x, b.z) - 0.5) * 1.3 + e; fl.push([b.x + b.nz * a + b.nx * (0.06 + e * 0.2), [0.3, 1.66, 3.05][q] - e * 0.4, b.z - b.nx * a + b.nz * (0.06 + e * 0.2), (0.78 + hash(b.z, b.x) * 0.3) * s, b.nx, b.nz, q < 2 ? 1.12 * (s < 1 ? 0.8 : 1) : 1.25]); } }
  for (const p of floor.props) { const h = hash(p.x, p.z); if (FIRES[p.name]) for (const [u, y, v, z] of FIRES[p.name]) fl.push([p.x + (Math.cos(p.rot) * u + Math.sin(p.rot) * v) * p.s, y * p.s, p.z + (Math.cos(p.rot) * v - Math.sin(p.rot) * u) * p.s, z * p.s, 0, 0]); else if (p.name === 'pyre') { for (let i = 0; i < 6; i++) fl.push([p.x + Math.cos(i * 2.4) * (i ? 0.42 : 0), 0.55 + (i % 3) * 0.25, p.z + Math.sin(i * 2.4) * (i ? 0.42 : 0), i ? 1.2 + (i % 2) * 0.4 : 2.1, 0, 0]); } else if (p.name === 'forklift') fl.push([p.x - Math.sin(p.rot) * 0.75, 0.75, p.z - Math.cos(p.rot) * 0.75, 1.1, 0, 0]); else if (p.name === 'crates' && h < 0.45) fl.push([p.x, 1.0 * p.s, p.z, 0.75 + h, 0, 0]); else if (p.name === 'rack' && h < 0.5) for (const k of [-1, 1]) fl.push([p.x + Math.sin(p.rot) * 0.52 * k + Math.cos(p.rot) * 0.3, 1.2, p.z + Math.cos(p.rot) * 0.52 * k - Math.sin(p.rot) * 0.3, 0.62, 0, 0, 0.8]); else if (p.name === 'kiln') fl.push([p.x + Math.sin(p.rot) * 1.12 * p.s, 0.42, p.z + Math.cos(p.rot) * 1.12 * p.s, 0.6, 0, 0, 0.62]); else if (p.name === 'debris' && h < 0.35) fl.push([p.x, 0.02, p.z, 0.45 + h * 0.6, 0, 0]); else if (p.name === 'crucible') fl.push([p.x, 1.25 * p.s, p.z, 0.5, 0, 0]); }
  if (P.furnace) { const F = P.furnace, tx = F.nz, tz = -F.nx; for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.6, o = F.out - 0.55 - (i % 3) * 0.5; fl.push([F.x + tx * a + F.nx * o, 0.75, F.z + tz * a + F.nz * o, 1.25 + (i * 7 % 4) * 0.28, 0, 0]); } }
  if (P.burn) { const b = P.burn; for (const [a, y, o, s] of [[-0.5, 0.9, -0.5, 1.5], [0.45, 0.75, -0.55, 1.3], [0, 1.5, -0.7, 1.4], [-0.7, 0.2, 0.05, 0.7], [0.75, 2.6, -0.1, 0.8]]) fl.push([b.x + b.nz * a + b.nx * o, y, b.z - b.nx * a + b.nz * o, s, b.nx, b.nz]); }
  if (fl.length) {
    const g = ctx.keep(new T.InstancedBufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new T.InstancedBufferAttribute(new Float32Array(fl.flatMap(f => f.slice(0, 4))), 4)); g.setAttribute('aW', new T.InstancedBufferAttribute(new Float32Array(fl.flatMap(f => [f[4], f[5], f[6] ?? 99])), 3)); g.instanceCount = fl.length;
    const m = ctx.keep(new T.ShaderMaterial({ uniforms: share, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: 'attribute vec4 aP; attribute vec3 aW; uniform float uCut, uLow; uniform vec2 uCam; varying vec2 vU; varying float vS, vA; void main() { vU = position.xy + vec2(0.5, 0.0); vS = fract(aP.x * 3.17 + aP.z * 1.37) * 20.0; float s = aP.w; vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 p = aP.xyz + rt * position.x * min(s * 0.95, aW.z * 0.8) + vec3(0.0, position.y * min(s * 1.45, aW.z), 0.0); vA = 1.0 - uCut * smoothstep(0.3, -0.25, dot(aW.xy, uCam)) * step(0.01, dot(aW.xy, aW.xy)) * step(0.2, aP.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (gl_Position.w > 1.01) vA *= smoothstep(46.0, 24.0, gl_Position.w); }',
      fragmentShader: `uniform float uTimeC; varying vec2 vU; varying float vS, vA; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { float t = uTimeC * 1.7 + vS, y = vU.y; float x = (vU.x - 0.5) * 2.0 + (n(vec2(y * 2.2 - t, vS)) - 0.5) * 0.9 * y; float f = n(vec2(x * 2.6 + vS, y * 2.6 - t * 1.6)) * 0.6 + n(vec2(x * 6.0 - vS, y * 5.0 - t * 2.6)) * 0.4; float body = (1.0 - abs(x) * (1.15 + y * 1.5)) * (1.0 - y) * 1.5 * smoothstep(0.0, 0.16, y - pow(abs(vU.x - 0.5) * 2.0, 2.0) * 0.22 + 0.02); float a = smoothstep(0.28, 0.62, body * 0.75 + f * 0.62 - y * 0.2); a *= smoothstep(1.0, 0.75, abs(vU.x - 0.5) * 2.0) * smoothstep(1.0, 0.8, y);
        vec3 c = mix(vec3(0.95, 0.10, 0.01), vec3(1.25, 0.5, 0.06), smoothstep(0.35, 0.75, body * 0.7 + f * 0.4)); c = mix(c, vec3(1.5, 1.0, 0.42), smoothstep(0.75, 1.15, body * 0.8 + f * 0.45)); gl_FragColor = vec4(c, a * 0.85 * vA); }` }));
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'ember-flames'; ctx.add(o);
  }
  // the air over the lava glows and shivers: a low curtain along every shore
  if (floor.pitKind) { const m = fill(floor, k => Math.min(floor.pit[k] + 0.1, floor.rock[k] + 0.2) * -1 > 0 && floor.rock[k] > -0.1 ? 1 : -1), pos = [], uv = [], idx = []; for (const run of runs(m)) { const n = run.v.length; let al = 0; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = m.pos[v * 2], z = m.pos[v * 2 + 1], [gx, gz] = gradient(floor, floor.pit, x, z, 0.6); if (i) { const u = run.v[(i - 1) % n]; al += Math.hypot(x - m.pos[u * 2], z - m.pos[u * 2 + 1]); } const b = pos.length / 3; for (const q of [0, 1]) { pos.push(x - gx * 0.45, LEVEL + q * 2.9, z - gz * 0.45); uv.push(al, q); } if (i) idx.push(b - 2, b, b - 1, b, b + 1, b - 1); } }
    const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const mt = ctx.keep(new T.ShaderMaterial({ uniforms: share, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vU; varying float vF; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vF = gl_Position.w > 1.01 ? smoothstep(44.0, 16.0, gl_Position.w) * smoothstep(3.0, 9.0, gl_Position.w) : 0.7; }', fragmentShader: 'uniform float uTimeC; varying vec2 vU; varying float vF; void main() { float w = sin(vU.x * 2.1 + uTimeC * 0.9 + sin(vU.x * 0.7 - uTimeC * 0.4) * 2.0) * 0.5 + 0.5, s = sin(vU.x * 6.3 - uTimeC * 1.6 + vU.y * 3.0) * 0.5 + 0.5; float a = pow(clamp(1.0 - vU.y, 0.0, 1.0), 2.2) * (0.35 + 0.45 * w + 0.2 * s); gl_FragColor = vec4(vec3(1.0, 0.24, 0.03) * 0.15, a * vF); }' }));
    const o = new T.Mesh(g, mt); o.renderOrder = 4; o.name = 'ember-haze'; ctx.add(o); }
  live.push(() => { px.uPx.value = innerHeight * Math.min(2, devicePixelRatio || 1); });
}
