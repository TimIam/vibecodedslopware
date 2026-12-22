// The town merchants: an animated character from the normal townsfolk rig, and the trade's counter in front of them.
// The counters are sculpted (tools/art/sculta/city/market.sculta -> assets/blockout/cty_market.glb): a trestle and an
// awning that the trades share, and each trade's own boards and wares. A counter is put together the first time it is
// wanted and is one geometry in one material, so it is one draw, whatever it is made of. While the file is on its way
// a merchant has no counter; if it never comes they get the plain box one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keep, spawn } from './models.js';
import { loadParts } from './scenery-kit.js';
import { glowMats, seeThrough } from './scenery-scatter.js';
import { applySurface, surfaceOf } from './surfaces.js';
import * as Warm from './warm.js';
import { TRADES } from './market.js';

// ---------------------------------------------------------------- the sculpted counters
const PLEATED = new Set(['alchemist', 'tailor', 'arcanist', 'luthier']);      // the rest hang a plain cloth over a boarded front
const names = [], GLOW = 63;              // the surfaces the kit uses; a vertex says which one it is made of (aMade)
let kit, coming, made;                   // the kit's parts: undefined until the file is in, null if it cannot be had
const counters = new Map();
const loadKit = () => coming ||= loadParts('cty_market').then(parts => {
  if (!parts.has('trestle_a')) { kit = null; return; }
  for (const list of parts.values()) for (const p of list) { const s = surfaceOf(p.src.name); if (s && !names.includes(s.name)) names.push(s.name); }
  made = counterMaterial(); kit = parts;
});

// One material that shows any surface of the library: applySurface() writes the shader for one of them, and here its
// three settings become a list that the vertex's own number picks from.
function counterMaterial() {
  const mat = new THREE.MeshStandardMaterial({ name: 'market', vertexColors: true, roughness: 0.85 }), n = names.length;
  mat.onBeforeCompile = sh => {
    const own = names.map(name => { const o = { uniforms: {}, vertexShader: '', fragmentShader: '' }; applySurface(o, 'srf_' + name); return o.uniforms; });
    applySurface(sh, 'srf_' + names[0]);
    sh.uniforms.uMadeA = { value: own.map(u => u.uSrfA.value) }; sh.uniforms.uMadeB = { value: own.map(u => u.uSrfB.value) }; sh.uniforms.uMadeU = { value: own.map(u => u.uSrfU.value) };
    sh.uniforms.uMadeGlow = { get value() { return glowMats.get('glow_violet')?.emissiveIntensity ?? 2; } };      // potions and crystals burn brighter at night, with the lamps
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMade; flat varying int vMade;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMade = int(aMade + 0.5);');
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec4 uSrfA, uSrfB; uniform vec3 uSrfU;', `uniform vec4 uMadeA[${n}], uMadeB[${n}]; uniform vec3 uMadeU[${n}]; uniform float uMadeGlow; flat varying int vMade;
  #define uSrfA uMadeA[min(vMade, ${n - 1})]
  #define uSrfB uMadeB[min(vMade, ${n - 1})]
  #define uSrfU uMadeU[min(vMade, ${n - 1})]
  `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  if (vMade == ${GLOW}) totalEmissiveRadiance += vColor.rgb * uMadeGlow;`);
  };
  mat.customProgramCacheKey = () => 'market' + n;
  return seeThrough(mat);
}

// Every part of the counter in one geometry. What the file paints near white and names srf_<surface>_1 takes the
// trade's colour: the cloth, its badge, every other stripe of the awning.
function sculpted(trade, stall) {
  const key = trade + (stall ? '-stall' : '');
  if (counters.has(key)) return counters.get(key);
  const list = [PLEATED.has(trade) ? 'trestle_a' : 'trestle_b', 'ctr_' + trade, ...(stall ? ['awning'] : [])].flatMap(n => kit.get(n) || []);
  const size = list.reduce((t, p) => t + p.geometry.attributes.position.count, 0), P = new Float32Array(size * 3), N = new Int8Array(size * 4), C = new Uint16Array(size * 3), U = new Float32Array(size * 2), S = new Uint8Array(size), I = [];
  const cloth = new THREE.Color(TRADES[trade].color), grey = 0.2126 * cloth.r + 0.7152 * cloth.g + 0.0722 * cloth.b, rgb = new THREE.Color();
  cloth.lerp(rgb.setRGB(grey, grey, grey), 0.14);                 // dyed canvas, not paint
  let v = 0;
  for (const { geometry: g, src } of list) {
    const { position: p, normal: q, color: c, uv: u } = g.attributes, glow = src.name.startsWith('glow_'), tint = /_1$/.test(src.name), s = glow ? GLOW : names.indexOf(surfaceOf(src.name).name);
    for (let i = 0; i < g.index.count; i++) I.push(v + g.index.getX(i));
    for (let i = 0; i < p.count; i++, v++) {
      P[v * 3] = p.getX(i); P[v * 3 + 1] = p.getY(i); P[v * 3 + 2] = p.getZ(i);
      N[v * 4] = q.getX(i) * 127; N[v * 4 + 1] = q.getY(i) * 127; N[v * 4 + 2] = q.getZ(i) * 127;
      if (glow) rgb.copy(src.emissive); else rgb.setRGB(c.getX(i), c.getY(i), c.getZ(i)); if (tint) rgb.multiply(cloth);
      C[v * 3] = rgb.r * 65535; C[v * 3 + 1] = rgb.g * 65535; C[v * 3 + 2] = rgb.b * 65535;
      U[v * 2] = u.getX(i); U[v * 2 + 1] = u.getY(i); S[v] = s;
    }
  }
  const geo = keep(new THREE.BufferGeometry());                 // release() leaves it: every counter of the trade shares it
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('aMade', new THREE.BufferAttribute(S, 1)); geo.setIndex(I);
  counters.set(key, geo);
  return geo;
}

// ---------------------------------------------------------------- the box counters, if the kit cannot be had
const cache = new Map(), paint = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
function counter(trade, stall) {
  const key = trade + (stall ? '-tent' : '');
  if (cache.has(key)) return cache.get(key);
  const pieces = [], cloth = TRADES[trade].color;
  const wood = '#774025', edge = '#be7b45', gilt = '#ffca5a', cream = '#ffedbe';
  function plank(color,x,y,z,w,h,d,pitch=0,roll=0) {
    const geo = new THREE.BoxGeometry(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z);
    const rgb = new THREE.Color(color), attr = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',attr);
    pieces.push(geo);
  }
  for (const s of [-1,1]) {
    plank(wood,s*.7,.4,.71,.12,.8,.46);
    plank(gilt,s*.7,.17,.71,.14,.07,.48);
  }
  plank(wood,0,.53,.81,1.55,.51,.18);
  plank(edge,0,.8,.72,1.83,.14,.64);
  plank(cloth,0,.6,1.06,1.22,.52,.05);
  plank(gilt,0,.37,1.09,1.23,.045,.04);
  plank(cream,0,.62,1.1,.22,.22,.04,0,Math.PI/4);
  plank(cloth,0,.62,1.13,.12,.12,.04,0,Math.PI/4);
  if (stall) {
    for (const s of [-1,1]) {
      plank(wood,s*1,1.46,-.78,.12,2.92,.12);
      plank(gilt,s*1,2.89,-.78,.18,.23,.18);
      plank(wood,s*1,2.31,-.28,.09,1.55,.1,.91);
    }
    for (let i=-3;i<=3;i++) {
      const c = i%2 ? cloth : cream;
      plank(c,i*.35,2.72,-.36,.35,.085,1.5,.19);
      plank(c,i*.35,2.49,.36,.35,.2,.08);
      plank(gilt,i*.35,2.38,.36,.35,.045,.09);
    }
  }
  if (trade === 'alchemist' || trade === 'grocer') {
    for (const [i,c] of ['#ed4c54','#4dc590','#f1b538'].entries()) {
      const x = -.66 + i*.25;
      plank(c,x,1,.71,.2,.23,.19);
      plank(trade==='grocer'?'#749538':cream,x,1.16,.71,.09,.1,.09);
    }
  } else {
    for(let i=0;i<3;i++) plank(i===1?cream:cloth,-.51,.91+i*.08,.73,.52,.08,.31,0);
    plank(gilt,-.51,1,.73,.07,.25,.32);
  }
  plank(wood,.54,.94,.7,.34,.15,.31);
  plank(gilt,.54,1.03,.7,.36,.04,.33);
  const geo = keep(mergeGeometries(pieces));
  cache.set(key,geo);
  return geo;
}

export function marketFigure(person, race, ground) {
  const root = new THREE.Group();
  root.position.set(person.x,ground,person.z);
  root.rotation.y = person.rot;
  const worker = spawn(person.figure,{race});
  root.add(worker);
  if (!person.trade) return root;
  const set = () => {
    const stand = kit ? new THREE.Mesh(sculpted(person.trade,person.stall),made) : new THREE.Mesh(counter(person.trade,person.stall),paint);
    stand.castShadow = true; stand.receiveShadow = true;
    root.add(stand); Warm.add(stand);
  };
  if (kit !== undefined) set();
  else loadKit().then(() => { if (root.parent) set(); });      // unless they left before their counter came
  return root;
}
