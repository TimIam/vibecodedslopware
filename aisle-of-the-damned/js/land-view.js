// Stands everything on the ground (docs/TERRAIN.md). The game and all its views place things on the flat map, y = 0 where
// the ground is; just before the picture is made each of them is lifted by the height of the land under it, and put back
// after, so no other file has to know about hills. What a shader places does the same for itself (js/land-lift.js), and the
// ground, trees and props are built at their height (js/scenery.js).
import * as THREE from 'three';
import { landOf } from './land.js';
import { windowAt } from './land-lift.js';

const FLAT = /^(Ring|Circle)Geometry$/;
export function createLandView({ scene, G, roots }) {
  let land = null, id = null; const moved = [], up = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  const now = () => { const want = G.mode === 'field' && G.zone ? G.zone.id : null; if (want !== id) { id = want; land = id ? landOf(id) : null; } return land; };
  const at = (x, z) => { const L = now(); return L ? L.at(x, z) : 0; };
  // a mark that lies on the ground lies along the slope. turn: how far round whoever it belongs to has turned
  function lay(m, x, z, turn) { const [gx, gz] = land.tilt(x, z), c = Math.cos(turn), s = Math.sin(turn); m.quaternion.setFromUnitVectors(Z, up.set(-gx * c + gz * s, 1, -gx * s - gz * c).normalize()); }
  function lift(o) {
    if (o.userData.grounded) return;
    const p = o.position; if (!p.x && !p.z) return;
    const mark = o.isMesh && FLAT.test(o.geometry.type), at = land.at(p.x, p.z), h = (at && mark ? at + 0.06 : at) + (o.userData.over || 0), blob = o.userData.char?.blob, over = o.userData.over || 0, sh = over ? o.userData.blob : null;      // over: in the air above an edge (js/leap-view.js); its shadow stays below
    if (h) { p.y += h; moved.push(o, h); if (!o.matrixAutoUpdate) o.updateMatrix(); }
    if (sh) { const d = -over / (o.scale.y || 1); sh.position.y += d; moved.push(sh, d); }
    if (blob) lay(blob, p.x, p.z, o.rotation.y); else if (mark) lay(o, p.x, p.z, 0);
  }
  return {
    at, get land() { return now(); },
    /** Everything up onto the land, for the picture. */
    up(hero) {
      if (!now()) { windowAt(null); return; }
      if (hero) windowAt(land, hero.x, hero.z);
      for (const o of scene.children) if (!o.isLight) lift(o);
      for (const r of roots()) if (r) for (const o of r.children) lift(o);
    },
    down() { for (let i = 0; i < moved.length; i += 2) { const o = moved[i]; o.position.y -= moved[i + 1]; if (!o.matrixAutoUpdate) o.updateMatrix(); } moved.length = 0; },
    /** Where a look from o along d meets the ground, or null: for the pointer. */
    hit(o, d, far = 400) {
      const L = now(); let t = 0;
      if (d.y > -1e-4 && !L) return null;
      if (!L) return null;
      if (o.y > L.top + 1 && d.y < -1e-4) t = (o.y - L.top - 1) / -d.y;
      let last = t; for (; t < far; t += 0.5) { const y = o.y + d.y * t - L.at(o.x + d.x * t, o.z + d.z * t); if (y <= 0) { let a = last, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m - L.at(o.x + d.x * m, o.z + d.z * m) <= 0) b = m; else a = m; } return [o.x + d.x * b, L.at(o.x + d.x * b, o.z + d.z * b), o.z + d.z * b]; } last = t; }
      return null;
    },
    /** How much of the straight way between two points lies above the ground, 0..1. */
    open(x0, y0, z0, x1, y1, z1) {
      const L = now(); if (!L) return 1;
      const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(2, Math.ceil(l / 0.35));
      for (let i = 1; i <= n; i++) { const t = i / n; if (y0 + (y1 - y0) * t < L.at(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) + 0.22) return (i - 1) / n; }
      return 1;
    },
  };
}
