// A whole clump of seaweed, hung over the hook: every blade is a live strand.
import * as THREE from 'three';
import { rng } from '../core/util.js';
import { junkMat } from './junk-mat.js';
import { sharedGeo, withJc, strands } from './junk-parts.js';

export function seaweed(group, live) {
  const R = rng(42), rows = []; const N = 34;
  for (let i = 0; i < N; i++) { const a = i * 2.4 + R() * .7, r = .008 + .046 * Math.sqrt(R()), kind = i % 4 === 1 ? 1 : 0, L = kind ? .09 + R() * .20 : .14 + R() * .27; rows.push([Math.cos(a) * r * .7, .205 + R() * .03 - r * .7, Math.sin(a) * r * 1.25, L, kind ? .030 + R() * .028 : .011 + R() * .019, kind]); }
  const wrack = strands(rows, [[0, .150, .012, .040], [.006, .115, -.022, .036], [-.004, .07, .016, .030]], 5); group.add(wrack.object); live.push(wrack);
  // knotted holdfast the hook caught
  const knot = new THREE.InstancedMesh(sharedGeo('holdfast', () => { const c = new THREE.CatmullRomCurve3([[-1, -.4, 0], [-.6, .3, .35], [0, .5, -.1], [.6, .25, -.4], [1, -.5, .1], [1.25, -1.3, .3]].map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 30,   .10, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .07 * Math.sin(i * 1.7); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } return withJc(g); }), junkMat('bladder'), 40), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (let i = 0; i < 40; i++) { const s = .012 + R() * .024; knot.setMatrixAt(i, M.compose(new THREE.Vector3((R() - .5) * .03, .196 + (R() - .5) * .036, (R() - .5) * .055), Q.setFromEuler(E.set(R() * .9 - .4, R() * 6.3, R() * 1.2 - .6)), new THREE.Vector3(s, s, s))); } knot.castShadow = knot.receiveShadow = true; group.add(knot);
  // paired air bladders riding on the kelp blades
  const kelp = wrack.list.filter(s => s.K.mat === 'weed0'), per = 4, bl = new THREE.InstancedMesh(sharedGeo('bladder', () => withJc(new THREE.SphereGeometry(1, 16, 12))), junkMat('bladder'), kelp.length * per); bl.frustumCulled = false; bl.castShadow = true; group.add(bl);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), O = new THREE.Vector3();
  live.push({ update() { let k = 0; kelp.forEach((s, si) => { for (let i = 0; i < per; i++) { const n = 3 + Math.floor(i / 2) * 3 + (si % 3), side = i % 2 ? 1 : -1; A.fromArray(s.p, Math.min(n, 12) * 3); B.fromArray(s.p, Math.min(n + 1, 13) * 3).sub(A).normalize(); O.crossVectors(B, s.n0).normalize(); const r = .0034 + ((si * 7 + i * 3) % 5) * .0008; A.addScaledVector(O, side * (r * 1.15)); M.compose(A, Q.setFromUnitVectors(U, B), S.set(r, r * 1.55, r)); bl.setMatrixAt(k++, M); } }); bl.instanceMatrix.needsUpdate = true; } });
  const tips = wrack.list.filter((_, i) => i % 3 === 0).slice(0, 9).map(s => o => wrack.tip(s, o));
  return { rows: [], col: [], drips: tips };
}
