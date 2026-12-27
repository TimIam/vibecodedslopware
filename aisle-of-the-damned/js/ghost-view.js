// What a ghost looks like (js/ghost.js), yours and other players'. A PLACEHOLDER: a stick figure, until the real art comes.
// To replace it, give ghostFigure() another body: any THREE.Group standing on y = 0, about 1.8 m tall, facing +z. The group's
// userData.update(dt), if there is one, runs every frame. Everything else (when it is shown, where it walks) is main.js's.
import * as THREE from 'three';
import { keep } from './models.js';

// See-through things are drawn in this order, not by distance: what lies on the ground (paving 1, water and blob shadows 2, light
// pools 3) comes first, then a see-through body, then the effects (4 and up). A body drawn earlier is painted over by the ground.
export const OVER_GROUND = 3.5;
const mat = new THREE.MeshBasicMaterial({ color: '#dff2ff', transparent: true, opacity: 0.6, depthWrite: false });
const stick = keep(new THREE.CylinderGeometry(0.045, 0.045, 1, 6)), ball = keep(new THREE.SphereGeometry(0.2, 14, 10));
export function ghostFigure() {
  const root = new THREE.Group(), body = new THREE.Group(), sway = new THREE.Group(); root.add(sway); sway.add(body);
  const line = (x0, y0, x1, y1) => { const m = new THREE.Mesh(stick, mat); m.scale.y = Math.hypot(x1 - x0, y1 - y0); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.rotation.z = -Math.atan2(x1 - x0, y1 - y0); body.add(m); };
  const head = new THREE.Mesh(ball, mat); head.position.y = 1.62; body.add(head);
  line(0, 0.75, 0, 1.42); line(0, 1.28, -0.38, 0.95); line(0, 1.28, 0.38, 0.95); line(0, 0.75, -0.24, 0.12); line(0, 0.75, 0.24, 0.12);
  root.traverse(m => { if (m.isMesh) m.renderOrder = OVER_GROUND; });
  let t = 0; root.userData.update = dt => { t += dt; body.position.y = 0.12 + 0.07 * Math.sin(t * 2.4); };
  return root;
}
