// Things that are not fish. createJunk(id) -> { object, length, ready, update(dt), dispose() }
// Origin at the centre, long axis on Z (toe / neck / beak toward +Z), up +Y, best side facing +X. Full detail, wet.
// Models: assets/junk/*.bin (Sculta + Blender, see tools/blender/junk); surfaces are procedural (junk-mat.js).
import * as THREE from 'three';
import { JUNK, JUNK_BY_ID } from '../data/fish.js';
import { junkMat, junkClock, glassMats } from './junk-mat.js';
import { loadBin, barnacles, coins, gems, pearls, beads, stitches, starfish, strands, drips } from './junk-parts.js';
import { plate, preloadPlate } from './junk-plate.js';
import { seaweed } from './junk-weed.js';

const FILE = { boot: 'boot', tin_can: 'can', tire: 'tire', bottle: 'bottle', rubber_duck: 'duck', sock: 'sock', driftwood_log: 'log', chest: 'chest' };
const DROP = { tin_can: .0016, rubber_duck: .0017, bottle: .0022, sock: .0026, boot: .0028, license_plate: .0024, tire: .0045, driftwood_log: .005, chest: .0045, seaweed: .003 };

function assemble(id, h, group, live) {
  for (const p of h.parts) {
    if (p.mat === 'glass') { glassMats().forEach((m, i) => { const o = new THREE.Mesh(p.geometry, m); o.renderOrder = 4 + i; group.add(o); }); continue; }
    const k = h.marks, u = p.mat === 'duck' ? { uE: k.eye.map(e => new THREE.Vector3(...e)), uEn: k.eye.map(e => new THREE.Vector3(e[3], e[4], e[5])), uK: k.eye[0][6] } : null;
    const o = new THREE.Mesh(p.geometry, junkMat(p.mat, u)); o.castShadow = o.receiveShadow = true; group.add(o);
  }
  const m = h.marks;
  if (m.barn?.length) group.add(barnacles(m.barn)); if (m.coin) { const c = coins(m.coin); c.castShadow = false; group.add(c); } if (m.gem) group.add(gems(m.gem)); if (m.pearl) group.add(pearls(m.pearl));
  if (m.bead) group.add(beads(m.bead)); if (m.stitch) group.add(stitches(m.stitch)); for (const s of m.star || []) group.add(starfish(s));
  const rows = [...(m.weed || []), ...(m.lace || []), ...(m.yarn || [])]; hang(id, rows, h.col, (m.drip || []).map(d => o => o.fromArray(d)), group, live);
}
function hang(id, rows, col, pts, group, live) {
  if (rows.length) { const s = strands(rows, col, id.length); group.add(s.object); live.push(s); s.list.slice(0, 5).forEach(q => pts.push(o => s.tip(q, o))); }
  if (pts.length) { const d = drips(pts, { size: DROP[id] || .003, fall: Math.max(.35, JUNK_BY_ID[id].m) }); group.add(d.object); live.push(d); }
}
export function createJunk(id) {
  const spec = JUNK_BY_ID[id] || JUNK_BY_ID.seaweed, object = new THREE.Group(), live = []; let dead = false; object.name = 'junk-' + spec.id;
  const local = { license_plate: plate, seaweed }[spec.id];
  const fill = h => { if (!dead) assemble(spec.id, h, object, live); };
  let ready;
  if (local) { const h = local(object, live); hang(spec.id, h.rows, h.col, h.drips, object, live); if (h.barn) object.add(barnacles(h.barn)); ready = Promise.resolve(); }
  else ready = loadBin(FILE[spec.id]).then(fill, e => console.error(e.message));
  return { object, length: spec.m, ready, update(dt = 0) { junkClock.value += dt; for (const l of live) l.update(Math.min(dt, .1)); }, dispose() { dead = true; for (const l of live) l.dispose?.(); object.removeFromParent(); } };
}
// Fetch every model and compile every junk shader in the background, so the first boot does not stall a frame.
// Call once after the first location is up: prewarmJunk(ctx). It compiles for the scene's lights and an HDR target.
export async function prewarmJunk({ renderer, scene, camera }) {
  const tmp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), made = [], jobs = [];
  try {
    await Promise.all([preloadJunk(), preloadPlate()]);
    for (const { id } of JUNK) {
      const j = createJunk(id); made.push(j); await j.ready; j.update(0); const old = renderer.getRenderTarget(); renderer.setRenderTarget(tmp);
      try { jobs.push(renderer.compileAsync(j.object, camera, scene)); } finally { renderer.setRenderTarget(old); }
      await new Promise(r => setTimeout(r, 50)); // play goes on between one and the next
    }
    await Promise.all(jobs); // all at once: the driver links them side by side, one after another took seconds
  } finally { for (const j of made) j.dispose(); tmp.dispose(); }
}
// Fetch every model ahead of time (call after the first location is up) so a catch appears at once.
export const preloadJunk = () => Promise.all(Object.values(FILE).map(f => loadBin(f).catch(() => 0)));
