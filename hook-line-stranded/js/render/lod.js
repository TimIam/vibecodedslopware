// Fewer triangles where nobody can tell. After a place has loaded, every heavy mesh gets extra index ranges over its own
// vertices (nothing is copied but the index):
//   far    a lightly welded copy, used once the mesh is further off than its weld can be seen
//   mirror a rougher one, for the water's reflection (half size and broken up by waves anyway)
//   shadow welded, and on things that never turn, only the faces the sun's shadow map would keep (it culls the rest
//          anyway, so the shadows are identical and the card does not transform them)
// Long merged meshes (quays, cliffs, ground) are also cut into pieces so that what is off screen is not drawn at all.
// Small and drowned things are left out of the reflection. Flora does its own (world/flora.js).
import * as THREE from 'three';

const CELL = { high: { far: 0.035, mirror: 0.1, shadow: 0.055 }, low: { far: 0.06, mirror: 0.18, shadow: 0.1 } };
const MIN_TRIS = 2500, CHUNK_OVER = 24000, CHUNK_TRIS = 22000, CHUNK_SPAN = 26;

export function createLod(ctx) {
  const built = new WeakMap(); // source geometry -> [pieces] (vendors and boats share theirs)
  const tmp = new THREE.Vector3(), box = new THREE.Box3(), inv = new THREE.Matrix3(), L = new THREE.Vector3();
  const stats = { meshes: 0, pieces: 0, ms: 0, tris: 0, far: 0, mirror: 0, shadow: 0 };
  let pxPerM = 750; // screen pixels per metre at one metre, set every apply
  const quality = () => ctx.state.data.settings.quality === 'low' ? 'low' : 'high';

  // weld every vertex that falls in the same little cube (and faces roughly the same way)
  function weld(geo, index, cell) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, skin = geo.attributes.skinIndex, bb = geo.boundingBox;
    const nx = Math.floor((bb.max.x - bb.min.x) / cell) + 2, ny = Math.floor((bb.max.y - bb.min.y) / cell) + 2, nz = Math.floor((bb.max.z - bb.min.z) / cell) + 2;
    const rep = new Map(), of = new Int32Array(pos.count), out = new Uint32Array(index.length);
    const at = i => {
      let v = of[i] - 1; if (v >= 0) return v;
      let face = 0;
      if (nor) { const a = nor.getX(i), b = nor.getY(i), c = nor.getZ(i), x = Math.abs(a), y = Math.abs(b), z = Math.abs(c); face = x > y && x > z ? (a > 0 ? 1 : 2) : y > z ? (b > 0 ? 3 : 4) : (c > 0 ? 5 : 6); }
      if (skin) face += 7 * skin.getX(i);
      const key = Math.floor((pos.getX(i) - bb.min.x) / cell) + nx * (Math.floor((pos.getY(i) - bb.min.y) / cell) + ny * (Math.floor((pos.getZ(i) - bb.min.z) / cell) + nz * face));
      v = rep.get(key); if (v === undefined) rep.set(key, v = i);
      of[i] = v + 1; return v;
    };
    let n = 0;
    for (let t = 0; t < index.length; t += 3) { const a = at(index[t]), b = at(index[t + 1]), c = at(index[t + 2]); if (a !== b && b !== c && a !== c) { out[n++] = a; out[n++] = b; out[n++] = c; } }
    return out.subarray(0, n);
  }
  // only what the shadow map keeps: it draws the side of a one-sided surface that faces away from the light
  function turnedAway(geo, index, dir) {
    const p = geo.attributes.position, out = new Uint32Array(index.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let n = 0;
    for (let t = 0; t < index.length; t += 3) {
      a.fromBufferAttribute(p, index[t]); b.fromBufferAttribute(p, index[t + 1]).sub(a); c.fromBufferAttribute(p, index[t + 2]).sub(a); b.cross(c);
      if (b.dot(dir) < 0.06 * b.length()) { out[n++] = index[t]; out[n++] = index[t + 1]; out[n++] = index[t + 2]; }
    }
    return out.subarray(0, n);
  }

  // cut a list of triangles in half across its longest side until each piece is small enough
  function split(geo, index, span) {
    const p = geo.attributes.position, n = index.length / 3, mid = new Float32Array(n * 3);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const i = index[t * 3 + k]; mid[t * 3] += p.getX(i) / 3; mid[t * 3 + 1] += p.getY(i) / 3; mid[t * 3 + 2] += p.getZ(i) / 3; }
    const out = [];
    const cut = (list, depth) => {
      const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (const t of list) { const x = mid[t * 3], z = mid[t * 3 + 2]; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (z < lo[1]) lo[1] = z; if (z > hi[1]) hi[1] = z; }
      const axis = hi[0] - lo[0] > hi[1] - lo[1] ? 0 : 1, len = hi[axis] - lo[axis];
      if (depth >= 4 || list.length < 3000 || (list.length <= CHUNK_TRIS && len * span <= CHUNK_SPAN * 2)) { const idx = new Uint32Array(list.length * 3); list.forEach((t, i) => { for (let k = 0; k < 3; k++) idx[i * 3 + k] = index[t * 3 + k]; }); out.push(idx); return; }
      const key = axis ? 2 : 0, values = Float32Array.from(list, t => mid[t * 3 + key]).sort(), median = values[values.length >> 1], a = [], b = [];
      for (const t of list) (mid[t * 3 + key] < median ? a : b).push(t);
      if (!a.length || !b.length) { out.push(Uint32Array.from(list.flatMap(t => [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]]))); return; }
      cut(a, depth + 1); cut(b, depth + 1);
    };
    cut(Array.from({ length: n }, (_, i) => i), 0);
    return out;
  }

  // one piece: the fine triangles followed by the cheaper lists, in one index buffer over the shared vertices
  function piece(src, fine, { cell, mirrorCell, facing, share }) {
    const g = new THREE.BufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.boundingBox = new THREE.Box3();
    for (let i = 0; i < fine.length; i++) g.boundingBox.expandByPoint(tmp.fromBufferAttribute(src.attributes.position, fine[i]));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const lists = [fine], add = idx => { let start = 0; for (const l of lists) start += l.length; lists.push(idx); return [start, idx.length]; };
    const lod = { fine: [0, fine.length], cell: cell.far };
    // each rougher list starts from the last one: much less to walk
    let from = fine;
    const cheaper = size => { const w = weld(g, from, size); return w.length < from.length * 0.9 && w.length < fine.length * 0.75 ? (from = w) : null; };
    const far = cheaper(cell.far); lod.far = far ? add(far) : lod.fine;
    const soft = cheaper(cell.shadow); lod.shadow = soft ? add(soft) : lod.far;
    const softList = from;
    const rough = cheaper(mirrorCell); lod.mirror = rough ? add(rough) : lod.shadow;
    if (facing) { const away = turnedAway(g, softList, facing); lod.away = add(away); }
    const all = new Uint32Array(lists.reduce((s, l) => s + l.length, 0));
    lists.reduce((o, l) => { all.set(l, o); return o + l.length; }, 0);
    g.setIndex(new THREE.BufferAttribute(all, 1));
    g.userData = { ...src.userData, lod }; if (share) g.userData.shared = true;
    g.drawRange.start = 0; g.drawRange.count = fine.length;
    stats.pieces++; stats.tris += fine.length / 3; stats.far += lod.far[1] / 3; stats.mirror += lod.mirror[1] / 3; stats.shadow += (lod.away || lod.shadow)[1] / 3;
    return g;
  }

  const set = (g, r) => { g.drawRange.start = r[0]; g.drawRange.count = r[1]; };
  function hook(mesh, sunAtBuild, turnAtBuild) {
    const before = mesh.onBeforeRender, after = mesh.onAfterRender, beforeS = mesh.onBeforeShadow, afterS = mesh.onAfterShadow;
    mesh.onBeforeRender = function (r, s, camera, geometry, material, group) {
      before.call(this, r, s, camera, geometry, material, group);
      const lod = geometry.userData.lod; if (!lod) return;
      if (ctx.renderPass === 'mirror') return set(geometry, lod.mirror);
      // instances are spread about, often moving: one distance says nothing, so they stay fine for the eye
      if (camera !== ctx.camera || lod.far === lod.fine || this.isInstancedMesh) return;
      box.copy(geometry.boundingBox).applyMatrix4(this.matrixWorld);
      // skinned boxes are the bind pose; near enough for a distance
      if (box.distanceToPoint(camera.position) * 1.5 > lod.cell * pxPerM) set(geometry, lod.far);
    };
    mesh.onAfterRender = function (r, s, camera, geometry, material, group) { after.call(this, r, s, camera, geometry, material, group); const lod = geometry.userData.lod; if (lod) set(geometry, lod.fine); };
    mesh.onBeforeShadow = function (r, o, camera, shadowCamera, geometry, depth, group) {
      beforeS.call(this, r, o, camera, shadowCamera, geometry, depth, group);
      const lod = geometry.userData.lod; if (!lod) return;
      let use = lod.shadow;
      if (lod.away) { // only good while neither the sun nor the thing has turned
        const e = this.matrixWorld.elements, sun = ctx.sky.sunDir;
        if (sun.dot(sunAtBuild) > 0.9995 && Math.abs(e[0] - turnAtBuild[0]) + Math.abs(e[2] - turnAtBuild[2]) + Math.abs(e[5] - turnAtBuild[5]) + Math.abs(e[9] - turnAtBuild[9]) < 0.004) use = lod.away;
      }
      set(geometry, use);
    };
    mesh.onAfterShadow = function (r, o, camera, shadowCamera, geometry, depth, group) { afterS.call(this, r, o, camera, shadowCamera, geometry, depth, group); const lod = geometry.userData.lod; if (lod) set(geometry, lod.fine); };
  }

  const eligible = o => {
    const g = o.geometry, m = o.material, p = g?.attributes?.position;
    return o.isMesh && !o.isBatchedMesh && p && !o.userData.flora && !Array.isArray(m) && !m.isShaderMaterial && o !== ctx.water?.mesh && o !== ctx.sky?.dome
      && !g.isInstancedBufferGeometry && !g.userData.lod && g.drawRange.start === 0 && g.drawRange.count === Infinity && !g.groups.length && !Object.keys(g.morphAttributes).length
      && p.usage === THREE.StaticDrawUsage && !p.isInterleavedBufferAttribute;
  };
  // things that are carried about or turn: they get no facing-only shadow list and are not cut up
  const moves = o => { if (o.isSkinnedMesh) return true; for (let p = o; p && p !== ctx.scene; p = p.parent) if (p === ctx.camera || p.userData.noBatch || p.userData.moves || /^(boat|vendor|fish|junk|life|school)/.test(p.name)) return true; return false; };

  const M = new THREE.Matrix4();
  function instanceScale(o) { // the largest any copy is drawn
    if (!o.isInstancedMesh || !o.count) return 1;
    let s = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); s = Math.max(s, M.getMaxScaleOnAxis()); }
    return s || 1;
  }

  function upgrade(o, only) {
    const src = o.geometry, count = src.index ? src.index.count : src.attributes.position.count, inst = o.isInstancedMesh ? o.count : 1;
    if (count / 3 < MIN_TRIS && !(inst > 1 && count / 3 >= 120 && count / 3 * inst >= 15000)) return;
    const q = quality(), scale = o.matrixWorld.getMaxScaleOnAxis() * instanceScale(o) || 1, terrain = o.material.name === 'terrain', dynamic = moves(o), shared = !!src.userData.shared;
    const cell = { far: CELL[q].far / scale, shadow: CELL[q].shadow / scale }, mirrorCell = (o.userData.lodMirrorCell ?? (terrain ? 0.85 : CELL[q].mirror)) / scale;
    let facing = null, sun = null, turn = null;
    if (only && !dynamic && !shared && !o.isInstancedMesh && o.castShadow && o.material.side === THREE.FrontSide && o.material.shadowSide === null && ctx.sky?.sunDir) {
      sun = ctx.sky.sunDir.clone(); turn = o.matrixWorld.elements.slice();
      facing = sun.clone().applyMatrix3(inv.setFromMatrix4(o.matrixWorld).invert()).normalize();
    }
    let pieces = built.get(src);
    if (!pieces) {
      if (!src.boundingBox) src.computeBoundingBox();
      const index = src.index ? src.index.array : Uint32Array.from({ length: count }, (_, i) => i);
      const wide = Math.max(src.boundingBox.max.x - src.boundingBox.min.x, src.boundingBox.max.z - src.boundingBox.min.z) * scale;
      const lists = !dynamic && !o.isInstancedMesh && count / 3 > CHUNK_OVER && wide > CHUNK_SPAN ? split({ attributes: src.attributes }, index, scale) : [index];
      pieces = lists.map(list => piece(src, list, { cell, mirrorCell, facing, share: shared }));
      built.set(src, pieces);
    }
    stats.meshes++;
    const meshes = [o];
    o.geometry = pieces[0];
    for (let i = 1; i < pieces.length; i++) {
      const m = new THREE.Mesh(pieces[i], o.material);
      m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.layers.mask = o.layers.mask; m.renderOrder = o.renderOrder;
      m.customDepthMaterial = o.customDepthMaterial; m.onBeforeRender = o.onBeforeRender; m.onBeforeShadow = o.onBeforeShadow;
      o.add(m); m.updateMatrixWorld(); meshes.push(m);
    }
    for (const m of meshes) hook(m, sun, turn);
  }

  // reflections: nothing under the water shows (it is clipped), and pebbles are smaller than a ripple
  function trimMirror(o) {
    if (o.userData.lodMirror || o === ctx.water?.mesh || o === ctx.sky?.dome || !o.isMesh || o.isBatchedMesh || !(o.layers.mask & 1) || moves(o)) return;
    const g = o.geometry; if (!g?.attributes?.position || g.isInstancedBufferGeometry) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const scale = o.matrixWorld.getMaxScaleOnAxis();
    let hide = false;
    if (o.isInstancedMesh) hide = o.count > 8 && g.boundingSphere.radius * scale * instanceScale(o) < 0.13;
    else { if (!g.boundingBox) g.computeBoundingBox(); hide = box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).max.y < -0.4; }
    if (hide) { o.userData.lodMirror = true; o.layers.disable(0); o.layers.enable(1); }
  }

  return {
    stats,
    // new meshes only, so it is cheap to call again when something arrives late (a vendor, a boat)
    apply() {
      if (ctx.params.has('nolod')) return; // to compare against
      const t0 = performance.now(), size = ctx.renderer.getDrawingBufferSize(new THREE.Vector2());
      pxPerM = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov) / 2));
      ctx.scene.updateMatrixWorld();
      const found = [];
      ctx.scene.traverse(o => { if (o.isMesh) found.push(o); });
      // a geometry drawn by several things may not be trimmed to the way one of them faces
      const uses = new Map(); for (const o of found) uses.set(o.geometry, (uses.get(o.geometry) || 0) + 1);
      for (const o of found) { try { if (eligible(o)) upgrade(o, uses.get(o.geometry) === 1); trimMirror(o); } catch (e) { console.warn('lod', o.name, e); } }
      stats.ms += performance.now() - t0;
    },
  };
}
