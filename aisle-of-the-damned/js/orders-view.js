// Aisle of the Damned: the spot of a "gather here" on the ground (js/orders.js): a ring that breathes, a short pole with a
// flag, both fading as its time runs out. Hung in the zone's group, so js/land-view.js puts it at the height of the land.
import * as THREE from 'three';

const TEAL = '#4fe0cc';
export function createOrdersView({ G, root }) {
  const live = new Map();      // spot -> group
  function make(s) {
    const g = new THREE.Group(), mat = (o, color = TEAL) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    const flat = (a, b, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40), mat(o)); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; return m; };
    const ring = flat(1.25, 1.45, 0.9), inner = flat(0.3, 0.42, 0.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), mat(1, '#f6e7c4')); pole.position.y = 0.95;
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.75, -0.24); shape.lineTo(0, -0.5);
    const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(1)); flag.position.y = 1.88;
    g.add(ring, inner, pole, flag); g.position.set(s.x, 0, s.z); g.userData = { own: true, ring, flag, full: g.children.map(m => m.material.opacity) };
    return g;
  }
  function drop(s) { const g = live.get(s); live.delete(s); g.removeFromParent(); for (const m of g.children) { m.geometry.dispose(); m.material.dispose(); } }
  return {
    frame(yaw = 0) {
      const spots = G.orders.spots, at = root();
      for (const s of [...live.keys()]) if (!spots.includes(s)) drop(s);
      for (const s of spots) {
        let g = live.get(s); if (!g) live.set(s, g = make(s)); if (g.parent !== at) at?.add(g);
        const left = s.until - G.time, k = Math.min(1, left / 5, (G.time - s.at) / 0.2 + 0.2);
        g.children.forEach((m, i) => { m.material.opacity = g.userData.full[i] * Math.max(0, k); });
        const p = 1 + 0.07 * Math.sin(G.time * 4); g.userData.ring.scale.set(p, p, 1); g.userData.flag.rotation.y = yaw;
      }
    },
    get count() { return live.size; },
  };
}
