// What a ghost looks like (js/ghost.js), yours and other players'. A PLACEHOLDER: a stick figure, until the real art comes.
// How it moves is js/ghost-flight.js, which knows nothing about this body but its joints, so either can be replaced alone.
//
// To replace the body, give ghostFigure() another one: any THREE.Group standing on y = 0, about 1.8 m tall, facing +z, with
//   userData.joints = { sway, spine, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR }
// Every joint is an Object3D whose rotation is 0 when the figure stands upright with its limbs hanging straight down; each turns
// about its own x (forward / back), y and z (out to the side). L is the figure's left, +x. sway carries the whole body and turns
// about the hips, at HIPS. A joint that is not there is left out, so a body made in one piece needs only sway.
import * as THREE from 'three';
import { keep } from './models.js';

// See-through things are drawn in this order, not by distance: what lies on the ground (paving 1, water and blob shadows 2, light
// pools 3) comes first, then a see-through body, then the effects (4 and up). A body drawn earlier is painted over by the ground.
export const OVER_GROUND = 3.5;
export const HIPS = 0.8;            // metres from the ground to the hips
const mat = new THREE.MeshBasicMaterial({ color: '#dff2ff', transparent: true, opacity: 0.6, depthWrite: false });
const stick = keep(new THREE.CylinderGeometry(0.045, 0.045, 1, 6)), ball = keep(new THREE.SphereGeometry(0.2, 14, 10));
export function ghostFigure() {
  const root = new THREE.Group();
  const joint = (parent, x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
  const bone = (at, from, to) => { const m = new THREE.Mesh(stick, mat); m.scale.y = Math.abs(to - from); m.position.y = (from + to) / 2; m.renderOrder = OVER_GROUND; at.add(m); };
  const sway = joint(root, 0, HIPS), spine = joint(sway, 0, 0), head = joint(spine, 0, 0.67);
  const skull = new THREE.Mesh(ball, mat); skull.position.y = 0.2; skull.renderOrder = OVER_GROUND; head.add(skull); bone(spine, 0, 0.67);
  const limb = (parent, x, y, a, b) => { const top = joint(parent, x, y), low = joint(top, 0, -a); bone(top, 0, -a); bone(low, 0, -b); return [top, low]; };
  const [armL, foreL] = limb(spine, 0.05, 0.53, 0.27, 0.26), [armR, foreR] = limb(spine, -0.05, 0.53, 0.27, 0.26);
  const [legL, shinL] = limb(sway, 0.07, 0, 0.38, 0.38), [legR, shinR] = limb(sway, -0.07, 0, 0.38, 0.38);
  root.userData.joints = { sway, spine, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR };
  return root;
}
