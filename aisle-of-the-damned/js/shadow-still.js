// Most of what throws a shadow never moves: the wood, the rocks, the houses, the market. Drawn into the light's map again in
// every frame that was most of the shadow pass. Here it has a map of its own, somewhat larger than the light's box, which is
// drawn again only when the box has left it, the sun has moved on a step or something in it has changed. Every frame it is
// copied into the usual map, dot for dot, and only what moves is drawn on top.
//
//   const S = stillShadows({ renderer, scene, sun })      scenery.js
//   S.aim(focus, dir, reach, on) -> { at, dir, reach }     every frame: puts the sun; what the shadows of still things need (still.js inLight).
//                                                          on false: one map, everything drawn into it every frame, as three does it
//   S.use(on)                                              tools: without it (false), and back; 'again': draw the still map anew where it lies
//   S.stats                                                of the last frame
//
// Nobody has to say what stands still. Tiles of ground and the shapes made for shadows do; anything else that has not moved for
// a while is taken in, and is out again in the frame it moves, changes or goes. What bends (skins, leaves in the wind) never is.
import * as THREE from 'three';
import { castersOf } from './cull.js';

const MARGIN = 8;                        // metres the box can move before the still map is drawn again
const LEAD = 0.7;                        // of which this much is laid ahead of whoever walks
const TURN = Math.cos(0.12 * Math.PI / 180);      // the sun moves in steps of this: a dot of the map at the top of a tree
const DRIFT = 14;                        // metres along the light: both maps measure depth from the same place
const WAIT = 1200, GATHER = 500;         // ms: until a thing counts as standing; new ones are taken in together
const NONE = [];

export function stillShadows({ renderer, scene, sun }) {
  const M = renderer.shadowMap, draw = M.render, twin = castersOf(new THREE.DirectionalLight()), stats = { still: 0, moving: 0, redrawn: 0, ms: 0, on: false };
  const lr = new THREE.Vector3(), lu = new THREE.Vector3(), v = new THREE.Vector3(), info = { at: new THREE.Vector3(), dir: new THREE.Vector3(), reach: 0 };
  const list = { visible: true, layers: new THREE.Layers(), children: NONE };      // what three walks in place of the scene
  const notes = new WeakMap();           // mesh -> what it was like when last seen
  let A = null, serial = 0, drawn = 0, inside = [], last = 0, allowed = true, dirty = true;
  twin.shadow.camera.near = sun.shadow.camera.near; twin.shadow.camera.far = sun.shadow.camera.far;

  const copy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide }));
  copy.castShadow = true; copy.frustumCulled = false; copy.customDepthMaterial = new THREE.ShaderMaterial({
    uniforms: { tStill: { value: null }, uAt: { value: new THREE.Vector2() } }, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform highp sampler2D tStill; uniform vec2 uAt; void main() { gl_FragDepth = texelFetch(tStill, ivec2(gl_FragCoord.xy) + ivec2(uAt), 0).r; gl_FragColor = vec4(1.0); }',
  });
  function drop() { const m = twin.shadow.map; if (m) { m.depthTexture.dispose(); m.dispose(); twin.shadow.map = null; } A = null; inside = []; }
  function mapOf(n) {
    if (twin.shadow.map?.width === n) return; drop(); twin.shadow.mapSize.set(n, n);
    const m = twin.shadow.map = new THREE.WebGLRenderTarget(n, n), d = m.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.NearestFilter; m.texture.generateMipmaps = false;
  }
  const axes = dir => { lr.set(0, 1, 0).cross(dir).normalize(); lu.copy(dir).cross(lr).normalize(); };
  const put = (light, at, dir) => { light.target.position.copy(at); light.position.copy(at).addScaledVector(dir, 110); light.target.updateMatrixWorld(); };

  function aim(focus, dir, reach, on) {
    const n = sun.shadow.mapSize.x, texel = 2 * reach / n, room = Math.min(Math.round(MARGIN / texel), (renderer.capabilities.maxTextureSize - n) >> 1);
    stats.on = on = on && allowed && M.enabled && sun.castShadow && room * texel > 2;
    if (!on) {
      if (A) drop(); axes(dir); const x = focus.dot(lr), y = focus.dot(lu);
      put(sun, v.copy(focus).addScaledVector(lr, Math.round(x / texel) * texel - x).addScaledVector(lu, Math.round(y / texel) * texel - y), dir);
      info.at.copy(v); info.dir.copy(dir); info.reach = reach; return info;
    }
    let i = 0, j = 0, fresh = !A || A.n !== n || A.reach !== reach || A.dir.dot(dir) < TURN;
    if (A && !fresh) {
      v.copy(focus).sub(A.at); i = Math.round(v.dot(A.lr) / texel); j = Math.round(v.dot(A.lu) / texel); fresh = Math.abs(i) > room || Math.abs(j) > room || Math.abs(v.dot(A.dir)) > DRIFT;
    }
    if (fresh) {
      const was = A?.focus; mapOf(n + 2 * room); axes(dir); const at = focus.clone(), step = was ? v.copy(focus).sub(was).setY(0) : v.set(0, 0, 0), l = step.length();
      if (l > 0.5 && l < MARGIN * 3) at.addScaledVector(step, Math.min(l, MARGIN * LEAD) / l * Math.min(1, Math.abs(dir.y) * 1.5));      // (a teleport leads nowhere)
      const x = at.dot(lr), y = at.dot(lu); at.addScaledVector(lr, Math.round(x / texel) * texel - x).addScaledVector(lu, Math.round(y / texel) * texel - y);
      A = { id: ++serial, n, reach, room, at, dir: dir.clone(), lr: lr.clone(), lu: lu.clone(), focus: focus.clone() };
      const c = twin.shadow.camera, R = reach + room * texel; c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); put(twin, at, dir); twin.updateMatrixWorld(); twin.shadow.updateMatrices(twin);
      info.at.copy(at); info.dir.copy(dir); info.reach = R; v.copy(focus).sub(at); i = Math.round(v.dot(lr) / texel); j = Math.round(v.dot(lu) / texel);
    }
    put(sun, v.copy(A.at).addScaledVector(A.lr, i * texel).addScaledVector(A.lu, j * texel), A.dir);
    copy.customDepthMaterial.uniforms.uAt.value.set(A.room + i, A.room + j); return info;
  }

  // ---------------------------------------------------------------- who stands and who moves
  let stand = [], move = [], now = 0, news = 0, mask = 1;
  const bends = m => m.isSkinnedMesh || !m.isMesh || m.morphTargetInfluences?.length || m.isBatchedMesh && m.userData.shades === undefined || m.customDepthMaterial && !m.customDepthMaterial.userData.still;
  const hits = m => !m.frustumCulled || m.intersectsFrustum(twin.shadow.getFrustum());
  function look(m, moving, sure, hidden = false) {
    if (moving || bends(m)) { if (!hidden) move.push(m); return; }
    const im = m.instanceMatrix, count = m.count || 0, g = m.geometry, pos = g.attributes.position, ver = (im ? im.version : 0) + (m.userData.shades || 0) * 1e6 + (pos?.version ?? pos?.data?.version ?? 0) * 1e10, e = m.matrixWorld.elements; let q = notes.get(m);
    if (!q) notes.set(m, q = { ver, count, g, index: g.index, mat: m.material, at: sure ? null : Float32Array.from(e), since: sure ? -1e9 : now, wait: WAIT, map: 0, box: 0, hit: false });
    else if (q.ver !== ver || q.count !== count || q.g !== g || q.index !== g.index || q.mat !== m.material || q.at && !near(q.at, e)) {
      if (q.map === drawn) dirty = true;      // the map shows it as it was
      q.ver = ver; q.count = count; q.g = g; q.index = g.index; q.mat = m.material; q.box = 0; q.map = 0; if (q.at) { q.at.set(e); q.since = now; q.wait = Math.min(60000, q.wait * 2); }
    }
    if (now - q.since < q.wait) { if (!hidden) move.push(m); return; }
    if (q.box !== A.id) { q.box = A.id; q.hit = hits(m); } if (!q.hit) return;      // not even in the larger box
    if (q.map !== drawn) news++; stand.push(m); q.hidden = hidden;
  }
  const near = (a, e) => { for (let i = 0; i < 16; i++) if (Math.abs(a[i] - e[i]) > 1e-4) return false; return true; };
  function tile(t) {      // nothing in it is looked for again while nothing is added (still.js)
    let c = t.userData.casters; if (!c || c.turn !== t.userData.turn) { c = t.userData.casters = { turn: t.userData.turn, list: [] }; t.traverse(o => { if (o.isMesh) c.list.push(o); }); }
    for (const m of c.list) if (m.castShadow && m.visible && m.parent?.visible && (m.layers.mask & mask)) look(m, false, true);
  }
  function house(m, seen) {      // whether it is in the picture, and how plain it is drawn, is nothing to its shadow
    if (!m.visible || m.userData.detail) return; if (m.isMesh && m.castShadow) look(m, false, false, !seen || !(m.layers.mask & mask)); for (const c of m.children) house(c, seen);
  }
  function walk(o, moving, sure) {
    if (!o.visible) return; const w = o.userData.cull;
    if (o.userData.turn !== undefined) return tile(o);
    if (w?.still) {
      if (w.r !== Infinity && w.pr && !inBox(w.p, w.pr)) return; if (w.stale) w.node.updateMatrixWorld(true);
      const seen = w.node.visible; for (const c of w.node.children) house(c, seen); for (const c of o.children) if (c !== w.node) walk(c, moving, sure); return;
    }
    if (w) moving = true; if (o.userData.lodShades) sure = true;
    if (o.castShadow && (o.isMesh || o.isLine || o.isPoints) && (o.layers.mask & mask)) look(o, moving, sure || o.userData.shades !== undefined);
    const k = o.children; for (let i = 0; i < k.length; i++) walk(k[i], moving, sure);
  }
  const ball = new THREE.Sphere(), inBox = (p, r) => { ball.center.copy(p); ball.radius = r; return twin.shadow.getFrustum().intersectsSphere(ball); };

  // ---------------------------------------------------------------- the pass
  function pass(light, children, camera) {
    const kids = []; for (const m of children) if (m.children.length) { kids.push(m, m.children); m.children = NONE; }      // each of them is in the list by itself
    list.children = children; list.layers.mask = mask;
    try { draw.call(M, [light], list, camera); } finally { for (let i = 0; i < kids.length; i += 2) kids[i].children = kids[i + 1]; list.children = NONE; }
  }
  M.render = function (lights, what, camera) {
    if (!A || what !== scene || lights.length !== 1 || lights[0] !== sun || !M.enabled) return draw.call(M, lights, what, camera);
    if (!M.autoUpdate && !M.needsUpdate) return;
    const t0 = performance.now(); now = t0; mask = camera.layers.mask; stand = []; move = [copy]; news = 0; walk(scene, false, false);
    const kept = stand.length - news, ask = M.needsUpdate;
    if (dirty || A.id !== A.done || kept !== inside.length || news && now - last > GATHER) {
      const far = stand.filter(m => !(m.layers.mask & mask)), masks = far.map(m => m.layers.mask); for (const m of far) m.layers.mask = mask;
      drawn++; pass(twin, stand, camera); far.forEach((m, i) => { m.layers.mask = masks[i]; }); for (const m of stand) notes.get(m).map = drawn;
      inside = stand; A.done = A.id; last = now; dirty = false; stats.redrawn++;
    } else if (news) for (const m of stand) { const q = notes.get(m); if (q.map !== drawn && !q.hidden) move.push(m); }
    const u = copy.customDepthMaterial; u.uniforms.tStill.value = twin.shadow.map.depthTexture; u.uniformsNeedUpdate = true;
    if (ask) M.needsUpdate = true; stats.still = inside.length; stats.moving = move.length - 1; pass(sun, move, camera); stats.ms = performance.now() - t0; stand = []; move = [];
  };
  return { aim, stats, use(on) { if (on === 'again') { dirty = true; return; } allowed = on; if (!on) drop(); } };
}
