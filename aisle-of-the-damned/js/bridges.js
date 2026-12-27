// Aisle of the Damned: the bridges of a zone (js/water.js lays them out), put together from the bays of
// assets/blockout/cty_bridge.glb (tools/art/sculta/city/bridge.sculta). Roads cross on stone, with a parapet and a
// lamp at each corner; paths and footbridges are planks with a rail and a rope. The deck is level with the ground
// (bodies stand at y = 0). On software GL (simple) it is one plain slab a bridge.
import * as THREE from 'three';
import { loadParts } from './scenery-kit.js';
import { track } from './lod.js';                // simpler shapes for what is far away

export function buildBridges(bridges, T, { simple = false } = {}) {
  if (!bridges?.length) return null;
  const group = new THREE.Group(); group.name = 'bridges';
  const stone = new THREE.Color(T.frozen ? '#c4d4e2' : T.rockColor || (T.cliffColor ? T.cliffColor[1] : '#b8b0a0')), wood = new THREE.Color(T.frozen ? '#d8d0c8' : '#ffffff'), snow = !!(T.frozen || T.snow);
  // the kit is already stone coloured: the zone's rock only leans it that way
  const top = Math.max(stone.r, stone.g, stone.b) || 1; stone.multiplyScalar(1 / top).lerp(new THREE.Color('#ffffff'), 0.55);
  if (simple) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1), new THREE.MeshLambertMaterial(), bridges.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    bridges.forEach((b, i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(b.x, -0.23, b.z), Q.setFromAxisAngle(up, Math.atan2(-b.uz, b.ux)), new THREE.Vector3(b.len + 1.8, 1, b.w + 0.6))); m.setColorAt(i, new THREE.Color(b.kind === 'road' ? '#8c8578' : '#7d5c3a')); });
    m.computeBoundingSphere(); group.add(m); track(m, 'bridge');
    return group;
  }
  const items = new Map(), add = (name, o) => (items.get(name) || items.set(name, []).get(name)).push(o);
  for (const b of bridges) {
    const L = b.len + 1.8, W = b.w, n = Math.max(2, Math.round(L / 4)), bay = L / n, rot = Math.atan2(-b.uz, b.ux), road = b.kind === 'road';
    const at = (s, q, o = {}) => ({ x: b.x + b.ux * s - b.uz * q, z: b.z + b.uz * s + b.ux * q, rot, ...o });        // s along the deck, q across it
    for (let i = 0; i < n; i++) {
      const s = -L / 2 + (i + 0.5) * bay;
      add(road ? 'road' : 'planks', at(s, 0, { sx: bay / 4, sz: W / (road ? 5.4 : 3.2) }));
      for (const e of [-1, 1]) {
        const o = at(s, e * (W / 2 + (road ? 0.26 : 0.14)), { sx: bay / 4, rot: rot + (e < 0 ? Math.PI : 0) });
        add(road ? 'para' : 'rail', o); if (snow) add(road ? 'para_snow' : 'rail_snow', o);
      }
    }
    for (const e of [-1, 1]) for (const f of [-1, 1]) add(road ? 'pier' : 'tpost', at(f * (L / 2 - (road ? 0.1 : 0)), e * (W / 2 + (road ? 0.28 : 0.16)), { rot: rot + (f > 0 ? Math.PI : 0) + (road ? 0 : e * f * 0.5) }));
  }
  loadParts('cty_bridge').then(parts => {
    if (!group.parent) return;                               // the zone has gone
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    // one mesh a part for each stretch of river, so that far bridges are culled
    for (const [name, list] of items) for (const p of parts.get(name) || []) {
      const cells = new Map(); for (const o of list) { const k = Math.round(o.x / 320) + ',' + Math.round(o.z / 320); (cells.get(k) || cells.set(k, []).get(k)).push(o); }
      for (const arr of cells.values()) {
        const m = new THREE.InstancedMesh(p.geometry, p.material, arr.length);
        arr.forEach((o, i) => { m.setMatrixAt(i, M.compose(P.set(o.x, 0, o.z), Q.setFromAxisAngle(up, o.rot), S.set(o.sx || 1, 1, o.sz || 1))); if (!p.glow) m.setColorAt(i, /snow/.test(name) ? P1 : /road|para|pier/.test(name) ? stone : wood); });
        m.castShadow = !p.glow && !/snow|planks|road/.test(name); m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); track(m, 'bridge');
      }
    }
  });
  return group;
}
const P1 = new THREE.Color('#ffffff');
