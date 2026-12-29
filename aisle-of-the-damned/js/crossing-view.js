// What a walk over a border looks like (js/crossing.js does the walking). Three things make it read as walking on:
//   - the zone at the end of the road is got ready while you walk toward it, a little in every frame: its layout, the ground
//     round the spot you will come in at, its monsters' models and their shaders;
//   - mist lies on the road just past every border, on both sides, and thickens a little as you walk into it;
//   - the change itself happens in one frame. The last picture of the old zone stays up for a moment and thins out into the
//     new one, with the hero (the same model, in the same step, at the same place on the screen) showing through it. The zone's
//     name comes up as it does on any arrival (ui.js banner).
//
//   createCrossingView({ G, env, RIG, renderer, scene, camera, spawn, release, town })
//     frame(dt)          every frame, after the picture is drawn
//     leaving(objs)      main.js ensureZone, before the old zone is taken down: null if this is no crossing. Keeps the models
//                        of whoever comes along; call what it returns when the new zone stands: (objs) => {}
//     arrive()           a new outdoor place stands (any way you got there): its borders get their mist
//     later(x, z)        just after a crossing: may this far-off thing wait a few frames for its model?
//     stats              what the last crossing took (tools/crossing-check.mjs)
import * as THREE from 'three';
import { CROSS, roadPoint, turned } from './crossing.js';
import { buildZone, zoneAhead } from './zone.js';
import { creature } from './world.js';
import { BLOCKOUT_MODELS, clientModel } from './fight.js';
import { houseModel, landmarkModel } from './scenery-city.js';
import { buildCity } from './city.js';
import { batcher, loadParts } from './scenery-kit.js';
import { SLEEP_R } from './scale.js';
import { uTime } from './scenery-scatter.js';
import * as Warm from './warm.js';

const FADE = 0.55, MIST = 1.5;          // seconds
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export function createCrossingView({ G, env, RIG, renderer, scene, camera, spawn, release, town }) {
  const V = { frame, leaving, arrive, later, hurry: false, cast: () => whole(), stats: { swap: 0, prepared: false }, get ready() { return !!P?.done; } };

  // ------------------------------------------------------------ getting the next zone ready
  let P = null;
  function drop(p) { if (p?.stage) { for (const o of p.stage.children) release(o); p.stage.clear(); } if (p?.kit?.isGroup) { for (const m of p.kit.children) m.dispose(); p.kit.clear(); } }
  function ahead() {
    const near = G.crossing.near; if (!near) return;
    const from = G.mode === 'town' ? 'town' : G.zoneId, key = from + '>' + near.to;
    if (P?.key !== key) { drop(P); P = { key, to: near.to, from, t: 0, ground: false, list: null, at: 0, stage: null, done: false }; }
    if (P.done) { if (performance.now() - P.t > 3000) { P.t = performance.now(); env.approach?.(P.to, from, town); } return; }      // (still there? the ground of a zone nobody looks at may be put away again)
    if (P.to !== 'town' && !zoneAhead(P.to, 2.5)) return;
    if (!P.ground) { if (performance.now() - P.t < 200) return; P.t = performance.now(); P.ground = env.approach ? env.approach(P.to, from, town) : true; }
    if (!P.list) P.list = cast(P.to, from);
    if (P.to === 'town' && !P.kit) { P.kit = 'on its way'; const p = P; streets().then(g => { if (P === p) p.kit = g; else drop({ kit: g }); }); }
    P.stage ||= new THREE.Group();
    if (P.at < P.list.length) { const last = P.stage.children[P.at - 1]; if (!last || last.children[0]?.children.length) { const m = P.list[P.at++]; P.stage.add(spawn(m.model, m.tint ? { tint: m.tint } : {})); } return; }      // one model at a time
    const last = P.stage.children.at(-1); if (last && !last.children[0]?.children.length) return;
    if (P.to === 'town' && (!P.kit.isGroup || !Warm.ready(P.kit, scene, camera, env.post.target(), true))) return;
    if (P.ground && Warm.ready(P.stage, scene, camera, env.post.target(), true) && Warm.ready(env.tiles.heldRoots, scene, camera, env.post.target(), true)) P.done = true;
  }
  // Brindlemarket's streets and walls: something of every material in them, as scenery-city.js will draw it
  async function streets() {
    const g = new THREE.Group(), out = batcher(g), had = new Set();
    for (const f of ['cty_street', 'cty_walls_brindle']) for (const list of (await loadParts(f)).values()) for (const p of list) if (!had.has(p.material)) { had.add(p.material); for (const cast of [true, false]) out.add([p], { x: 0, z: 0 }, cast); }
    out.build(); return g;
  }
  // what stands where you come in: buildings, folk, and the kinds of monster that will be awake
  const kindOf = d => { const def = typeof d === 'string' ? creature(d) : d; return { model: BLOCKOUT_MODELS.has(def.id) ? def.id : clientModel(def.model).model, tint: def.tint || null }; };
  function cast(to, from, here = null) {      // no from: the whole place
    const out = new Map(), r = from ? roadPoint(to, from) : { x: 0, z: 0 }, some = (m, x, z, far) => { if (m && !out.has(m) && (!from || Math.hypot(x - r.x, z - r.z) < far)) out.set(m, { model: m }); };
    if (to === 'town') {
      const c = buildCity('brindlemarket');
      for (const p of c.plots) some(houseModel(p, c), p.x, p.z, 150);
      for (const v of c.civic) if (v.w) some(v.model, v.x, v.z, 400);
      for (const s of town.spots) if (!s.w && s.kind !== 'gate' && s.kind !== 'fountain') some(s.model, s.x, s.z, 400);
      return [...out.values()];
    }
    const Zn = here || buildZone(to);
    for (const l of Zn.landmarks) if (l.model !== 'dun_entrance' && l.model !== 'crypt') some(landmarkModel(l, Zn.landmarks), l.x, l.z, 240);
    for (const e of Zn.exits) if (e.kind === 'ferry') some('bld_ferry_dock', e.x, e.z, 240);
    if (Zn.twoRocks) { some('rock_a', ...Zn.twoRocks.rock, 240); some('rock_b', ...Zn.twoRocks.otherRock, 240); }
    for (const n of Zn.npcs) some(n.kind === 'store' ? 'fix_sign_price' : n.kind === 'vendor' ? 'staff_janitor' : n.kind === 'supplies' ? 'staff_stocker' : n.kind === 'story' ? 'customer_adventurer' : 'customer_villager', n.x, n.z, 240);
    for (const c of Zn.camps) if (!from || Math.hypot(c.x - r.x, c.z - r.z) < SLEEP_R) for (const m of c.members) { const k = kindOf(m.def); if ( !out.has(k.model + k.tint)) out.set(k.model + k.tint, k); }
    return [...out.values()];
  }

  // everything in the place on screen, near or far (js/zone-cover.js)
  function whole() {
    if (G.mode !== 'dungeon') return cast(G.mode === 'town' ? 'town' : G.zoneId, null, G.mode === 'field' ? G.zone : null);
    const out = new Map(); for (const e of G.world.ents) if (e.kind === 'monster' && e.def) { const k = kindOf(e.def); out.set(k.model + k.tint, k); } return [...out.values()];
  }

  // ------------------------------------------------------------ the change
  let world = null, since = 99, budget = 0, t0 = 0, timing = false, back = null, idle = 0;
  function leaving(objs) {
    const X = G.crossing.last; if (!X || X.world !== G.world || X.world0 !== world) return null;
    t0 = performance.now();
    if (!Warm.holding()) still(X);
    const bring = [];
    for (const [a, b] of X.ids) { const o = objs.get('e' + a); if (o) { objs.delete('e' + a); bring.push([b, o]); } }
    return objs2 => {
      for (const [id, o] of bring) {
        const [dx, dz] = turned(o.position.x - X.x0, o.position.z - X.z0, X.turn);
        o.position.x = X.x + dx; o.position.z = X.z + dz; o.rotation.y += X.turn; o.userData.ent = G.world.byId(id); objs2.set('e' + id, o);
      }
      // (from above everybody looks at the world from the same side: where the road turns you round, the view goes back to it when you stop)
      back = X.turn ? (back ? null : { yaw: RIG.yaw + X.turn, home: Math.abs(Math.sin((RIG.yaw - Math.PI / 4) / 2)) < 0.02 }) : null; idle = 0;
      RIG.shift(X.x0, X.z0, X.x, X.z, X.turn);
      since = 0; timing = true; V.stats = { from: X.from, to: X.to, prepared: P?.key === X.from + '>' + X.to && P.done, swap: performance.now() - t0 };
    };
  }
  function arrive(came) {
    world = G.world; banks();
    if (!came && el) { since = 99; el.pic.style.opacity = 0; }      // another way in: nothing to fade
  }
  function later(x, z) { if (since > 4 || V.hurry) return false; const d = Math.hypot(x - G.hero.x, z - G.hero.z); return d > 24 && (d > 40 + since * 90 || --budget < 0); }

  // ------------------------------------------------------------ over the picture
  let el = null;
  function page() {
    if (el) return el;
    const view = renderer.domElement, box = document.createElement('div'), pic = document.createElement('canvas'), mist = document.createElement('div');
    box.id = 'crossing'; box.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden';
    pic.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0'; mist.style.cssText = 'position:absolute;inset:-12%;opacity:0';
    box.append(pic, mist); view.after(box);
    return (el = { box, pic, mist, g: pic.getContext('2d') });
  }
  // the old zone once more, from where you stood, kept as a picture with a soft hole where the hero is
  function still(X) {
    const c = renderer.domElement, e = page(), k = Math.min(1, 1600 / c.width), w = Math.round(c.width * k), h = Math.round(c.height * k);
    env.render(0, { x: X.x0, z: X.z0 });
    if (e.pic.width !== w || e.pic.height !== h) { e.pic.width = w; e.pic.height = h; }
    const g = e.g; g.globalCompositeOperation = 'copy'; g.drawImage(c, 0, 0, w, h);
    const v = new THREE.Vector3(X.x0, 0.9, X.z0).project(camera), foot = new THREE.Vector3(X.x0, 0, X.z0).project(camera), head = new THREE.Vector3(X.x0, 1.9, X.z0).project(camera);
    const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, r = Math.min(h * 0.6, Math.max(30, Math.abs(head.y - foot.y) / 2 * h * 1.15));
    if (v.z < 1 && Number.isFinite(x + y)) { const hole = g.createRadialGradient(x, y, r * 0.45, x, y, r); hole.addColorStop(0, '#000'); hole.addColorStop(1, '#0000'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = hole; g.fillRect(0, 0, w, h); }
    e.pic.style.opacity = 1;
  }
  const tone = new THREE.Color(), pale = new THREE.Color();
  // the colour of the haze here and now, a little paler
  const haze = () => { const f = scene.fog?.color || scene.background; if (f?.isColor) tone.copy(f); const l = Math.max(tone.r, tone.g, tone.b); return tone.lerp(pale.setRGB(l, l, l * 1.02), 0.45); };
  let shown = '', at = 0, lastMist = 0;
  function mistAt(a) {
    const e = page(); a = Math.round(a * 100) / 100; if (a === lastMist) return; lastMist = a; e.mist.style.opacity = a;
    if (!a || performance.now() - at < 120) return; at = performance.now();
    const c = '#' + haze().getHexString(); if (c === shown) return; shown = c;
    e.mist.style.background = `radial-gradient(60% 42% at 22% 30%, ${c}, ${c}00), radial-gradient(70% 46% at 82% 26%, ${c}, ${c}00), radial-gradient(64% 50% at 74% 82%, ${c}, ${c}00), radial-gradient(62% 48% at 20% 84%, ${c}, ${c}00), radial-gradient(90% 80% at 50% 50%, ${c}66, ${c}cc)`;
  }
  function frame(dt) {
    budget = 3;
    if (timing && !Warm.holding()) { timing = false; V.stats.shown = performance.now() - t0; }
    if (G.crossing.near && since > 1) ahead();
    const r = G.crossing.near?.road, h = G.hero, open = G.mode === 'field' || G.mode === 'town';
    // into the mist: from nothing twelve metres off to a third of the way at the line
    const d = r && h && open ? CROSS.line - ((h.x - r.x) * r.out[0] + (h.z - r.z) * r.out[1]) : 99, side = r && h ? Math.abs((h.z - r.z) * r.out[0] - (h.x - r.x) * r.out[1]) : 99;
    let m = d < 12 && side < 14 ? 0.34 * smooth(1 - d / 12) * smooth((14 - side) / 6) : 0;
    if (since < 3) {
      if (!Warm.holding()) since += Math.min(dt, 0.05);
      const e = page(); e.pic.style.opacity = 1 - smooth(since / FADE);
      m = Math.max(m, 0.55 * smooth((since + 0.25) / 0.45) * (1 - smooth((since - 0.2) / (MIST - 0.2))));
      if (P && since > 2) { drop(P); P = null; }
    }
    if (el || m) mistAt(open ? m : 0);
    if (back) { if (RIG.lens !== 'classic' || Math.abs(Math.sin((RIG.yaw - back.yaw) / 2)) > 0.02) back = null; else if ((idle = h?.moving || G.moveTo ? 0 : idle + dt) > 0.9) { if (back.home) RIG.north(); back = null; } }
    if (bank) { bank.visible = open && !!G.crossing.near && G.crossing.near.d < 120; if (bank.visible) bank.material.uniforms.uTone.value.copy(haze()); }
  }

  // ------------------------------------------------------------ the mist on the road
  let bank = null; const PUFFS = 30, MOST = 7;
  function make() {
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * MOST * 4), 4)); geo.setAttribute('aSee', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * MOST * 2), 2));
    // each puff is a soft disc that faces the camera. For the depth test it stands half its size nearer, or the ground would cut it off in a line
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime, uTone: { value: new THREE.Color() } },
      vertexShader: `attribute vec4 aAt; attribute vec2 aSee; uniform float uTime; varying vec2 vUv; varying float vA; varying float vS;
        void main(){ vUv = uv; vS = aSee.y; vec3 c = aAt.xyz; c.xz += vec2(sin(uTime * .11 + vS * 6.3), cos(uTime * .09 + vS * 9.1)) * 1.3;
          vec4 m = viewMatrix * vec4(c, 1.); m.xy += position.xy * aAt.w * vec2(1.35, .8); gl_Position = projectionMatrix * m;
          vec4 n = projectionMatrix * (m + vec4(0., 0., min(aAt.w * .5, max(0., -m.z - .3)), 0.)); gl_Position.z = n.z / n.w * gl_Position.w;
          vA = aSee.x * (projectionMatrix[3][3] > .5 ? 1. : smoothstep(1.5, 7., -m.z)); }`,
      fragmentShader: `uniform vec3 uTone; uniform float uTime; varying vec2 vUv; varying float vA; varying float vS;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main(){ vec2 p = vUv * 2. - 1.; float r = length(p), w = n(vUv * 2.6 + vS * 40. + uTime * .05) * .65 + n(vUv * 6. - vS * 17. - uTime * .07) * .35;
          float a = smoothstep(1., .1, r) * smoothstep(.12, .75, w + (1. - r) * .35) * vA; if (a < .004) discard; gl_FragColor = vec4(uTone, a); }` });
    bank = new THREE.Mesh(geo, mat); bank.name = 'border-mist'; bank.frustumCulled = false; bank.renderOrder = 5; bank.castShadow = bank.receiveShadow = false; scene.add(bank);
  }
  function banks() {
    const list = G.mode === 'town' ? [roadPoint('town', 'middling_wood')] : G.mode === 'field' ? G.zone.exits.map(e => roadPoint(G.zone, e.to)) : [];
    if (!list.length) { if (bank) bank.visible = false; return; }
    if (!bank) make();
    const at = bank.geometry.attributes.aAt, see = bank.geometry.attributes.aSee; let n = 0;
    for (const r of list.slice(0, MOST)) for (let i = 0; i < PUFFS; i++, n++) {
      const a = (i * 0.618034) % 1, b = (i * 0.754878 + 0.3) % 1, c = (i * 0.569840 + 0.7) % 1, out = 4.5 + a * 15 + (G.mode === 'town' ? 3 : 0), side = (b * 2 - 1) * (8 + a * 8);
      const x = r.x + r.out[0] * out - r.out[1] * side, z = r.z + r.out[1] * out + r.out[0] * side;
      at.setXYZW(n, x, (env.heightAt?.(x, z) || 0) + 0.7 + c * 1.6, z, 6 + c * 5); see.setXY(n, 0.16 + 0.34 * smooth(a * 1.6), c);
    }
    at.needsUpdate = see.needsUpdate = true; bank.geometry.instanceCount = n;
  }
  return V;
}
