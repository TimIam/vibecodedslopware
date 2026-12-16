import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky, shrineLight } from '../ash3d.js';
// The Endgame is 3D, Level 1: The Clearing. The henge round the leash, the ring of trees and the forest beyond, the
// gilded path, the fireflies and the camera that keeps the whole henge in frame.

import { style, realm, sugar, ashen, moonrise, onStyleChange } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { W, H, LEASH } from '/the-endgame-is-me/js/world.js';
import { MEADOW_COLS } from './generic.js';
import { REAL } from '../look3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const col = c => new THREE.Color(c);

// walks the leash outline (a stadium round the straight path) and hands back points spaced `step` apart
export function leashRing(m, leash, step) {
  const { A, B } = m, len = B.x - A.x, arc = Math.PI * leash, per = 2 * len + 2 * arc, out = [];
  for (let s = 0; s < per; s += step) {
    let x, y, nx, ny;
    if (s < len) { x = A.x + s; y = A.y - leash; nx = 0; ny = -1; }
    else if (s < len + arc) { const k = (s - len) / leash - Math.PI / 2; x = B.x + Math.cos(k) * leash; y = B.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    else if (s < 2 * len + arc) { x = B.x - (s - len - arc); y = A.y + leash; nx = 0; ny = 1; }
    else { const k = (s - 2 * len - arc) / leash + Math.PI / 2; x = A.x + Math.cos(k) * leash; y = A.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    out.push({ x, y, nx, ny });
  }
  return out;
}

// the henge stones' outline (as the characters' inverted hull, but drawn per instance) and the soft contact shadow
// under each one
let stoneOl = null, footM = null, footG = null;
onStyleChange(() => {
  if (stoneOl) stoneOl.color.set(realm ? realm.shade : sugar ? '#774597' : (moonrise || ashen) ? '#0a0c23' : '#2d3a2e');
  if (footM) footM.color.set(moonrise ? '#0a0b21' : '#24361f');
});
function stoneOutline() {
  if (stoneOl) return stoneOl;
  stoneOl = new THREE.MeshBasicMaterial({ color: col(realm ? realm.shade : sugar ? '#774597' : (moonrise || ashen) ? '#0a0c23' : '#2d3a2e'), side: THREE.BackSide });
  stoneOl.customProgramCacheKey = () => 'eg-stone-outline';
  stoneOl.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
transformed += normalize(normal) * 0.14;`); };
  return stoneOl;
}
function footMat() {
  if (footM) return footM;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  footM = new THREE.MeshBasicMaterial({ color: col(moonrise ? '#0a0b21' : '#24361f'), map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return footM;
}

// ------------------------------------------------------------------------------------------------ camera

const PITCH = 52 * Math.PI / 180;
let fitCam = null;
// finds the distance and aim point at which the whole henge (the leash, 60 px round the path) fits the screen,
// between the HUD's top lines and its ability bar
function fitCamera(m, aspect, fov, out) {
  const camera = fitCam ||= new THREE.PerspectiveCamera(fov, aspect, 5, 6000);
  camera.fov = fov; camera.aspect = aspect;
  const A = m.A || { x: 92, y: 98 }, B = m.B || { x: 228, y: 98 };
  const pts = [];
  for (const p of leashRing({ A, B }, LEASH + 4, 12)) { pts.push(new THREE.Vector3(p.x, 0, p.y), new THREE.Vector3(p.x, 6, p.y)); }
  // ...and the 2D game's whole field across: its east and west edges are where raids stage their pull countdown and
  // where heroes walk in, flee and stand to cast, so x 0..320 must be on screen from y 60 to 160 (feet and heads)
  const side = [];
  for (const y of [60, 80, 98, 120, 140, 160]) for (const x of [2, 318]) side.push(new THREE.Vector3(x, 0, y), new THREE.Vector3(x, 8, y));
  const yTop = 0.70, yBot = -0.76, xMax = 0.95, xSide = 0.99;
  const project = (D, tz) => {
    const cx = (A.x + B.x) / 2;
    camera.position.set(cx, Math.sin(PITCH) * D, tz + Math.cos(PITCH) * D);
    camera.lookAt(cx, 0, tz);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { const q = p.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    let s0 = 9, s1 = -9;
    for (const p of side) { const q = p.clone().project(camera); s0 = Math.min(s0, q.x); s1 = Math.max(s1, q.x); }
    return { x0, x1, y0, y1, s0, s1 };
  };
  const center = D => {
    let tz = (A.y + B.y) / 2;
    for (let i = 0; i < 12; i++) {
      const r = project(D, tz), mid = (r.y0 + r.y1) / 2, want = (yTop + yBot) / 2;
      tz -= (mid - want) * D * 0.35;
    }
    return tz;
  };
  const search = side => {
    let lo = 60, hi = 3000;
    for (let i = 0; i < 24; i++) {
      const D = (lo + hi) / 2, tz = center(D), r = project(D, tz);
      const fits = r.x1 - r.x0 <= xMax * 2 && r.y1 - r.y0 <= yTop - yBot && (!side || r.s1 - r.s0 <= xSide * 2);
      if (fits) hi = D; else lo = D;
    }
    return hi;
  };
  // (the title's low shot is framed on the henge alone, as it was before the play camera took in the field's edges)
  out.hengeDist = search(false);
  const hi = search(true);
  out.dist = hi; out.tz = center(hi); out.tx = (A.x + B.x) / 2;
  out.fitAspect = aspect; out.fitMap = m;
  return out;
}

// ------------------------------------------------------------------------------------------------ the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#543734' },
  storybook: { beyond: MEADOW_COLS.storybook[8] },
  moonrise: { beyond: MEADOW_COLS.moonrise[8], leaves: ['#ff6f32', '#b6292c', '#e99c44', '#592737', '#f64924'] },
};

export default {
  id: 'clearing',
  assets: [],                       // (env.glb is shared: it loads at boot)
  chunk: 4096,
  get palette() { return lighting[style]; },

  ground(m, ctx) {
    return {
      key: 'clearing',
      light: shrineLight,
      uniforms: {
        uA: { value: new THREE.Vector2(m.A?.x ?? 92, m.A?.y ?? 98) }, uB: { value: new THREE.Vector2(m.B?.x ?? 228, m.B?.y ?? 98) },
        uPath: { value: m.mode === 'patrol' && !m.plain ? 1 : 0 }, uSeed: { value: (m.seed % 1000) / 37 },
        uGC: { value: MEADOW_COLS[style].map(c => col(c)) },
      },
      fragmentHead: /* glsl */`
      uniform vec2 uA; uniform vec2 uB; uniform float uPath; uniform float uSeed; uniform vec3 uGC[12];
      float segD(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t); }`,
      color: /* glsl */`
      // (big, gentle variation: a bright, even meadow, a few darker hollows, warm where the sun sits on it)
      float n = eg_fbm(p / 60.0 + uSeed) * 0.75 + eg_noise(p / 12.0 + 40.0) * 0.25;
      c = mix(uGC[1], uGC[2], 0.6 + 0.4 * smoothstep(0.22, 0.5, n));
      c = mix(c, uGC[3], smoothstep(0.55, 0.8, n) * 0.55);
      c = mix(c, uGC[0], smoothstep(0.24, 0.1, n) * 0.25);
      c = mix(c, (uMoonrise ? vec3(0.07, 0.34, 0.36) : vec3(1.0, 0.9, 0.67)), smoothstep(0.45, 0.75, n) * 0.07);
      // the big light-and-shade rhythm of a painted meadow: broad warm, sunlit yellow-green pools against cooler,
      // deeper greens drifting toward forest shadow, about ±12% in value over ~100 px
      float big = eg_fbm(p / 105.0 + uSeed * 0.37 + 21.0);
      float sunP = smoothstep(0.5, 0.68, big), shadeP = smoothstep(0.46, 0.3, big);
      c = mix(c, uGC[3] * 1.04, sunP * 0.5);
      c *= 1.0 + sunP * 0.1;
      c = mix(c, mix(uGC[0], uGC[8], 0.4), shadeP * 0.45);
      c *= 1.0 - shadeP * 0.1;
      // soft painterly strokes along the wind
      float st = eg_noise(vec2(p.x * 0.09 + p.y * 0.05, p.y * 0.6 - p.x * 0.1));
      c *= 0.95 + st * 0.08;
      float d = uPath > 0.5 ? segD(p, uA, uB) : 999.0;
      // the meadow darkens toward the treeline (the ring of trees stands ~74–86 px off the path): a cool, soft band of
      // ambient occlusion from ~62 px out, so the trees sit in their own shade and frame the clearing
      float tl = segD(p, uA, uB);
      // (a plain field, the Hoard's preview, has no path and no treeline: uPath is 0 there)
      float ao = uPath * smoothstep(60.0, 80.0, tl + (eg_noise(p / 9.0 + 4.0) - 0.5) * 6.0);
      c = mix(c, c * vec3(0.62, 0.7, 0.74), ao * 0.6);
      // the path, worn by a thousand years of pacing
      float w = 5.6 + eg_noise(p / 6.0 + uSeed) * 2.8;
      float dn = eg_noise(p / 3.0) + eg_noise(p * 0.9 + 17.0) * 0.35;
      // (soft mottling, half the old contrast, so it reads as packed earth rather than camouflage; a paler, sun-bleached
      // stripe down the middle where the feet go, and a darker grassy fringe at the edges)
      vec3 dirt = mix(mix(uGC[5], uGC[6], 0.25 + 0.5 * smoothstep(0.5, 0.9, dn)), uGC[7], 0.5 * smoothstep(0.95, 1.1, dn));
      dirt = mix(dirt, uGC[7], (1.0 - smoothstep(0.0, w * 0.55, d)) * 0.3);
      dirt = mix(mix(uGC[4], uGC[0], 0.35), dirt, smoothstep(w - 0.2, w - 1.8, d));
      float onPath = 1.0 - smoothstep(w - 0.4, w + 0.6, d);
      float speck = smoothstep(0.55, 0.7, eg_noise(p * 0.8 + 3.0)) * (1.0 - smoothstep(w, w + 2.0, d));
      c = mix(c, uGC[4], speck * 0.6);
      if (uSugar && uPath > .5) {
        float band = (p.y - uA.y) / w;
        vec3 stripe = band < -.61 ? vec3(1.,.26,.52) : band < -.2 ? vec3(1.,.58,.23) :
          band < .2 ? vec3(1.,.92,.32) : band < .6 ? vec3(.12,.9,.73) : vec3(.47,.39,1.);
        dirt = mix(dirt, stripe, .8);
        dirt += .4 * smoothstep(.84,.99,d/w);
      }
      if (uChoir || uStorm || uDust) {
        float radius = min(distance(p, uA), distance(p, uB));
        float halo = abs(radius-10.);
        float stripe = abs(d-w+.7);
        if (uDust) {
          float chips = eg_noise(p*2.5);
          float dash = step(.46,fract(.067*p.x)) * (1.-smoothstep(.39,.68,d));
          float edge = (1.-smoothstep(.13,.42,stripe)) * .52;
          dirt = mix(vec3(.092,.089,.071)*(.52+chips),vec3(.87,.56,.059),max(dash,edge)*smoothstep(.14,.58,chips));
        } else if (uChoir) {
          float dash = step(.5,fract(.19*p.x+.25*d));
          dirt = mix(dirt,mix(vec3(.04),vec3(.78,.51,.038),dash),.82*(1.-smoothstep(.56,.86,stripe)));
        } else {
          dirt *= .85 + .22*eg_noise(vec2(p.x*.3,p.y*2.));
        }
        float ring = (1.-smoothstep(.19,.54,halo)) + .47*(1.-smoothstep(.13,.38,abs(halo-1.44)));
        c += ring * (uDust ? vec3(.35,.93,.055) : uChoir ? vec3(.33,.72,.037) : vec3(.096,.72,1.));
      }
      c = mix(c, dirt, onPath);
      // A double line of gilt follows the worn lane. A second pair of
      // weathered incisions links the boundary stones exactly at the leash.
      if (uMoonrise && uPath > 0.5) {
        float edge = 1.0 - smoothstep(.08, .48, abs(d - w + .72));
        c += vec3(.84,.41,.08) * edge * (.26 + .74 * st);
        float along = abs(p.x - .5 * (uA.x + uB.x));
        float beat = abs(fract(along / 9. + .5) - .5) * 9.;
        float dash = 1. - smoothstep(.14, .38, abs(beat + 1.6 * abs(p.y - uA.y) - 1.35));
        c += vec3(.36,.23,.06) * dash * (1. - smoothstep(54.,61.,along));
        float border = abs(tl - 60.);
        float keyline = 1. - smoothstep(.04, .42, abs(border - 1.4));
        c *= 1. - .39 * (1. - smoothstep(1.3, 2.4, border));
        c += vec3(.083,.22,.20) * keyline * (.33 + st * .52);
        // Gold leaf halos cut into the earth at the two end stones.
        float radius = min(distance(p, uA), distance(p, uB));
        float ring = 1. - smoothstep(.10, .5, abs(abs(radius - 9.) - 1.));
        c += vec3(.85,.42,.085) * (ring * .76 + .22 * (1. - smoothstep(6.,14.,radius)));
      }
      // wildflowers, never on the path: gathered in a few drifts (a slow noise picks where), so most of the meadow is
      // clear grass; each bloom a soft round dab of pale yellow, cream or soft pink, darker at its rim
      float drift = smoothstep(0.7, 0.86, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0));
      vec2 cell = floor(p / 3.4);
      float fh = eg_hash(cell + 11.0);
      if (drift > 0.0 && fh > 1.0 - 0.2 * drift && d > 9.0) {
        vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
        float r = length(q);
        vec3 fc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
        c = mix(c, mix(fc, fc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, r)), ${REAL ? '(1.0 - smoothstep(0.05, 0.09, r)) * 0.85' : '1.0 - smoothstep(0.25, 0.3, r)'});   // (the real look: a speck; the modelled clumps are its flowers)
      }
      // (past the clearing the meadow sinks into forest floor: the engine's fade beyond the map, palette.beyond)`,
    };
  },

  decorate(m, ctx) {
    if (m.mode !== 'patrol' || m.plain) return;
    const { A, B } = m;
    ctx.place('rockA', { x: A.x, y: A.y, rot: 0.4 });
    ctx.place('rockB', { x: B.x, y: B.y, rot: 2.1 });
    // the henge: standing stones and cairns every 9 px round the leash, as clearing.js lays them out (at the top of
    // the size range, so the leash's boundary reads from the game camera: tall ~7, short ~5.5, cairns ~4.5)
    const henS = i => i % 4 === 2 ? 1.15 + hash(i, 6) * 0.15 : i % 4 === 0 ? 1.05 + hash(i, 6) * 0.12 : 1.15 + hash(i, 6) * 0.15;
    const tall = [], short = [], cairns = [];
    leashRing(m, LEASH, 9).forEach((p, i) => {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (x < 3 || x > 316 || y < 40 || y > 160) return;
      const t = { x, y, rot: Math.atan2(p.ny, p.nx) * -1 + Math.PI / 2 + (hash(i, 5) - 0.5) * 0.5, s: henS(i) };
      if (i % 4 === 2) cairns.push(t); else (i % 4 === 0 ? tall : short).push(t);
    });
    // stones on the screen-edge arcs of the leash that 2D cuts off still belong to the ring in 3D
    leashRing(m, LEASH, 9).forEach((p, i) => {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (!(x < 3 || x > 316 || y < 40 || y > 160)) return;
      const t = { x, y, rot: (hash(i, 5) - 0.5) * 3, s: henS(i) * 0.95 };
      if (i % 4 === 2) cairns.push(t); else (i % 4 === 0 ? tall : short).push(t);
    });
    // (their own materials, so only they glow for the evade cue; lit a touch warmer and brighter than the rocks, so
    // the ring reads against the grass; a soft dark outline round each stone, the characters' inverted hull)
    const henge = {
      group: 'henge', outline: stoneOutline(),
      material: src => {
        const mt = ctx.cloneMat(src), stone = /stone|lichen/.test(mt.name || '');
        if (stone && mt.color) mt.color.lerp(col(realm ? realm.shade : sugar ? '#f1bbff' : ashen ? '#772d1c' : moonrise ? '#69b5bd' : '#e6dcc0'), REAL ? 0.08 : 0.35);   // (the real look's stones are weathered grey: its shadows do the reading)
        mt.userData.henge0 = mt.emissive ? mt.emissive.clone().add(col(stone ? (moonrise ? '#123244' : '#2a2418') : '#000000')) : null;
        return mt;
      },
    };
    for (const t of tall) ctx.place('stone_tall', t, henge);
    for (const t of short) ctx.place('stone_short', t, henge);
    for (const t of cairns) ctx.place('cairn', t, henge);
    // ...and a contact shadow at each one's foot
    {
      const all = [...tall, ...short, ...cairns];
      const foot = new THREE.InstancedMesh(footG ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), footMat(), all.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      all.forEach((t, i) => { q.setFromAxisAngle(up, t.rot || 0); const cairn = cairns.includes(t); m4.compose(new THREE.Vector3(t.x, 0.05, t.y), q, new THREE.Vector3((cairn ? 3.2 : 2.6) * t.s, 1, (cairn ? 3 : 1.7) * t.s)); foot.setMatrixAt(i, m4); });
      foot.renderOrder = -1; foot.frustumCulled = false;
      ctx.add(foot);
    }
    // trees just outside the stones, where 2D has room for them (pine and oak, 2:1)
    const tree = (name, t) => {
      if ((ashen || style==='choir' || style==='dust' || style==='brass') && /^(flowers|grass_tuft|bush)/.test(name)) {
        if (hash(t.x,t.y) < .57) return;
        t = { ...t, s: (t.s || 1) * .68 };
      }
      ctx.place(name, t);
    };
    let k = 0;
    for (const p of leashRing(m, 74, 15)) {
      const out = 4 + hash(k, 9) * 8, x = p.x + p.nx * out, y = p.y + p.ny * out;
      k++;
      if (x < 6 || x > 314 || y < 46 || y > 156) continue;
      const pine = k % 3 !== 0;
      tree(`${pine ? 'pine' : 'oak'}_${1 + Math.floor(hash(k, 3) * 3)}`, { x, y, rot: hash(k, 4) * TAU, s: 0.9 + hash(k, 8) * 0.2 });
    }
    // the ring of trees round the clearing (render.js makeForeground: the same seeded spots), then deeper forest
    let seed = 31 + 'clearing'.length * 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ringT = [];
    for (let px = -6; px < W + 10; px += 11 + r() * 7) { ringT.push([px, -4 + r() * 6, 8 + r() * 6]); ringT.push([px + 5, H + 3 - r() * 6, 8 + r() * 6]); }
    for (let py = 10; py < H; py += 12 + r() * 7) { ringT.push([-5 + r() * 5, py, 8 + r() * 5]); ringT.push([W + 5 - r() * 5, py + 6, 8 + r() * 5]); }
    ringT.forEach(([x, y, rr], i) => {
      const south = y > H - 10, n = 1 + Math.floor(hash(i, 21) * 3);
      // (the south edge's bushes, in front of the title shot: mixed models and sizes, some pushed in or out, some
      // skipped, so they don't line up as a row of the same dome)
      if (south) { if (hash(i, 23) < 0.22) return; tree(`bush_${1 + Math.floor(hash(i, 24) * 3)}`, { x: x + (hash(i, 25) - 0.5) * 6, y: y + 8 + hash(i, 26) * 12, rot: hash(i, 2) * TAU, s: 0.8 + hash(i, 27) * 1.1 + rr / 14 }); if (hash(i, 28) < 0.4) tree(`flowers_${n}`, { x: x + 3, y: y + 6 + hash(i, 29) * 6, rot: hash(i, 30) * TAU, s: 1 + hash(i, 31) * 0.5 }); }
      else tree(hash(i, 22) < 0.55 ? `pine_${n}` : `oak_${n}`, { x, y: y - 2, rot: hash(i, 2) * TAU, s: 0.75 + rr / 22 });
    });
    // the forest beyond: rows further out (the outer ones cast no shadows: nothing of theirs falls on the clearing)
    const far = {};
    const farTree = (name, t) => (far[name] ||= []).push(t);
    for (let row = 0; row < 3; row++) {
      const pad = 22 + row * 22, put = row ? farTree : tree;
      for (let x = -pad - 30; x < W + pad + 30; x += 16 + hash(row, x) * 8) {
        const n = 1 + Math.floor(hash(x, row + 30) * 3), oak = hash(x, row + 40) < 0.4;
        put((oak ? 'oak_' : 'pine_') + n, { x: x + hash(x, row) * 8, y: -pad + hash(row, x + 1) * 10, rot: hash(x, row + 2) * TAU, s: 0.9 + hash(x, row + 3) * 0.4 + row * 0.08 });
      }
      for (let y = -pad + 10; y < H + 20; y += 15 + hash(row, y) * 8) {
        const n = 1 + Math.floor(hash(y, row + 50) * 3), oak = hash(y, row + 60) < 0.4;
        put((oak ? 'oak_' : 'pine_') + n, { x: -pad - hash(row, y) * 8, y, rot: hash(y, row) * TAU, s: 0.9 + hash(y, row + 1) * 0.4 });
        put((oak ? 'oak_' : 'pine_') + n, { x: W + pad + hash(row, y + 3) * 8, y: y + 6, rot: hash(y, row + 4) * TAU, s: 0.9 + hash(y, row + 5) * 0.4 });
      }
    }
    // bushes on the meadow, and wildflower clumps gathered in a few drifts (not sprinkled evenly, which read as
    // noise from the game camera), never on the path or in the leash's straight
    let fs = 1000 + m.n * 77;
    const fr = () => (fs = (fs * 16807) % 2147483647) / 2147483647;
    const offPath = (x, y) => Math.abs(y - A.y) + Math.max(0, Math.max(A.x - x, x - B.x));
    for (let i = 0; i < 70; i++) {
      const x = fr() * W, y = 6 + fr() * (H - 12), d = offPath(x, y);
      const n = 1 + Math.floor(fr() * 3), rot = fr() * TAU, s = fr();
      if (i % 5 === 0 && d > 66) tree(`bush_${n}`, { x, y, rot, s: 0.7 + s * 0.5 });
    }
    for (let k = 0; k < 7; k++) {
      const cx = 10 + fr() * (W - 20), cy = 10 + fr() * (H - 20), many = (4 + Math.floor(fr() * 5)) * (REAL ? 3 : 1);
      for (let i = 0; i < many; i++) {
        const a = fr() * TAU, r = Math.sqrt(fr()) * 13, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
        const n = 1 + Math.floor(fr() * 3), rot = fr() * TAU, s = fr();
        if (offPath(x, y) < 14) continue;
        tree(`flowers_${n}`, { x, y, rot, s: 0.8 + s * 0.6 });
      }
    }
    // (the outer rows are mostly hidden behind the inner ones, and are most of the triangles drawn: every other one of
    // their trees is left out, which the title shot and the game camera don't show)
    for (const name in far) far[name].forEach((t, i) => { if (i % (REAL ? (ctx.quality === 'low' ? 5 : 3) : 2) === 0) ctx.place(name, t, { shadows: false }); });   // (the real look's trees are four times the triangles)
  },

  // Fireflies above the standing stones. Use the existing additive batch.
  over(g, ctx) {
    if ((!realm && !moonrise && !ashen && !sugar) || !ctx.glow || g.map.plain || g.map.mode !== 'patrol') return;
    const t = ctx.clock;
    if (realm) {
      for (const {x,y} of [g.map.A,g.map.B]) {
        ctx.glow.add(x,8,y,realm.accent,.56+.14*Math.sin(t*4),20);
        for(let i=0;i<8;i++){
          const a=i*2.4+t, u=(i*.11+t*.29)%1;
          ctx.glow.add(x+Math.cos(a)*5,3+u*17,y+Math.sin(a)*5,realm.accent,1-u,1.6);
        }
      }
    }
    if (style === 'brass') {
      // Brasswick's ring is every fourth stone a gas lamp (decorate() picks the same ones)
      const lamps = ctx.state.lamps ||= leashRing(g.map, LEASH, 9).filter((p, i) => i % 4 === 0);
      lamps.forEach(({ x, y }, i) => {
        const gas = .9 + .1 * Math.sin(t * 11 + i * 2.3) * Math.sin(t * 3.1 + i);
        ctx.glow.add(x, 7.4, y, '#ffab45', .5 * gas, 17);
        ctx.glow.add(x, 7.4, y, '#ffe0a0', .75 * gas, 4.5);
      });
    }
    if (ashen) {
      for (const {x,y} of [g.map.A,g.map.B]) {
        const beat = .68 + .13*Math.sin(t*7+x);
        ctx.glow.add(x,5,y,'#ff410a',beat,28);
        ctx.glow.add(x,5,y,'#ffb332',beat,11);
      }
      const sparks = ctx.state.sparks ||= leashRing(g.map, LEASH, 9);
      sparks.forEach(({x,y},i) => {
        const age = (hash(i,19)+t*.29)%1;
        ctx.glow.add(x,3,y,'#ff4b08',.19+.13*hash(i,4),11);
        ctx.glow.add(x+age*4,4+age*12,y,'#ffa31e',1-age,1.25);
      });
      return;
    }
    const motes = ctx.state.motes ||= leashRing(g.map, LEASH, 8);
    motes.forEach(({ x, y, nx, ny }, i) => {
      const phase = hash(i, 31) * 30;
      const pulse = Math.max(0, Math.sin(phase + t * (.65 + hash(i, 24))));
      if (pulse < .18) return;
      const offset = hash(i, 45) * 38 - 19 + Math.sin(t * .37 + phase) * 4;
      const h = 5 + 3 * Math.sin(t * .71 + phase) + hash(i, 29) * 7;
      ctx.glow.add(x + nx * offset, h, y + ny * offset, realm ? realm.accent : sugar ? '#ff9aca' : '#ff9134', .27 * pulse, 5.5);
      ctx.glow.add(x + nx * offset, h, y + ny * offset, realm ? realm.bright : sugar ? '#ffffff' : '#ffe6a0', pulse, 1.7);
    });
  },

  // swaying tufts over the field and a little past it, kept off the path and the two rocks
  grass(m, ctx) {
    if (m.mode !== 'patrol' || m.plain) { ctx.scatterGrass(() => 1); return; }
    const { A, B } = m;
    const n = style==='dust' ? 380 : style==='brass' ? 150 : style==='choir' ? 110 : ashen ? 260 : ctx.quality === 'low' ? 1400 : 2800;
    let gs = 7 + m.n * 101, made = 0;
    const gr = () => (gs = (gs * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n * 3 && made < n; i++) {
      const x = -30 + gr() * (W + 60), y = -10 + gr() * (H + 20);
      const d = m.df ? m.df[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] : 99;
      if ((ashen || style==='choir' || style==='dust' || style==='brass') && d < 45) continue;
      if (d < 9 && x > 0 && x < W && y > 0 && y < H) continue;
      if (Math.hypot(x - A.x, y - A.y) < 8 || Math.hypot(x - B.x, y - B.y) < 8) continue;
      ctx.tuft({ x, y, rot: gr() * TAU, s: 0.7 + gr() * 0.7 });
      made++;
    }
  },

  // the evade cue: the henge glows warning-red while the boss is out past it
  under(g, ctx, dt, t) {
    const e = g.boss.evade && !g.boss.dead ? 0.35 + 0.25 * Math.sin(ctx.clock * 9) : 0;
    for (const mt of ctx.materials('henge')) {
      if (!mt.emissive) continue;
      const b0 = mt.userData.henge0;
      mt.emissive.setRGB(e * 0.9, e * 0.15, e * 0.08);
      if (b0) mt.emissive.add(b0);
    }
  },

  // The whole henge in frame, a gentle follow toward the boss and a slow drift; the title's low, wide shot. (A plain
  // field, the Hoard's ability preview, has no henge: it keeps the engine's framing of the 2D window or the crop.)
  camera(g, cam, ctx) {
    const m = g.map;
    if (cam.crop || m.plain || m.mode !== 'patrol') return;
    const st = ctx.per(g);
    if (Math.abs(cam.aspect - (st.fitAspect || 0)) > 1e-3 || st.fitMap !== m) { fitCamera(m, cam.aspect, cam.fov, st); st.fx = st.tx; st.fz = st.tz; }
    const b = g.boss;
    // a gentle follow toward the boss, and a slow drift
    const fk = 1 - Math.exp(-2.5 * cam.dt);
    const wantX = st.tx + (b.x - st.tx) * 0.07, wantZ = st.tz + (b.y - 98) * 0.05;
    st.fx += (wantX - st.fx) * fk; st.fz += (wantZ - st.fz) * fk;
    cam.pitch = PITCH; cam.dist = st.dist; cam.x = st.fx + Math.sin(cam.t * 0.13) * 1.2; cam.z = st.fz; cam.lookH = 0;
    // the title shot: lower and further, the sky and the clouds over the trees
    const tk = cam.view.titleK ?? 0;
    if (tk > 0) {
      cam.pitch = lerp(cam.pitch, 0.24, tk); cam.dist = lerp(cam.dist, (st.hengeDist || cam.dist) * 0.92, tk);
      // (swung ~34 px east, so the boss at the first rock stands in the lower-left, clear of the centred title card)
      cam.x += (34 + Math.sin(cam.t * 0.06) * 8) * tk; cam.z = lerp(cam.z, 78, tk);
      cam.lookH = lerp(0, 16, tk);
    }
    // the sun, its shadow box, the hills, the clouds and the fog stay where they were made for this field
    cam.anchorX = 160; cam.anchorZ = 98; cam.fogNear = 380; cam.fogFar = 1500;
  },
};
