// Licence plate SLOP 4U: pressed tin whose relief comes from the distance to hand-drawn letter strokes.
import * as THREE from 'three';
import { noise2 } from '../core/util.js';
import { junkMat } from './junk-mat.js';
import { sharedGeo } from './junk-parts.js';
import { build } from './junk-plate-geo.js';

// pressing the tin takes half a second: ask for it ahead of time from a worker
let pressing = null;
export function preloadPlate() {
  return pressing ||= new Promise(done => {
    let w; try { w = new Worker(new URL('./junk-plate-worker.js', import.meta.url), { type: 'module' }); } catch { return done(); }
    const end = () => { clearTimeout(late); w.terminate(); done(); }, late = setTimeout(end, 20000);
    w.onmessage = ({ data }) => {
      sharedGeo('plate', () => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of data.attributes) g.setAttribute(k, new THREE.BufferAttribute(a, n)); g.setIndex(new THREE.BufferAttribute(data.index, 1)); return g; });
      end();
    };
    w.onerror = e => { console.warn('[junk] plate worker', e.message); end(); };
  });
}

export function plate(group) {
  const m = new THREE.Mesh(sharedGeo('plate', build), junkMat('plate')); m.castShadow = m.receiveShadow = true; group.add(m);
  const bolt = new THREE.Mesh(sharedGeo('platebolt', () => { const g = new THREE.LatheGeometry([[0, .0036], [.0035, .0034], [.0058, .0022], [.0064, .0008], [.0085, .0006], [.0088, -.0004], [.0024, -.0006], [.0024, -.016], [0, -.0165]].map(p => new THREE.Vector2(...p)).reverse(), 26).rotateZ(-Math.PI / 2); const c = new Float32Array(g.attributes.position.count * 4).fill(1); for (let i = 1; i < c.length; i += 4) { c[i] = .55; c[i + 1] = 0; } g.setAttribute('jc', new THREE.BufferAttribute(c, 4)); return g; }), junkMat('iron')); bolt.position.set(.0075, .0605, .105); bolt.rotation.set(0, .16, .2); bolt.castShadow = true; group.add(bolt);
  const barn = []; for (let i = 0; i < 26; i++) { const x = .075 + noise2(i * 3.1, 1) * .07 - .01, y = -.068 + noise2(i * 2.7, 5) ** 1.5 * .05, s = .0018 + noise2(i * 5.3, 9) ** 2 * .0052; if (!barn.some(b => Math.hypot(b[2] + x, b[1] - y) < (b[6] + s) * .85)) barn.push([.0065 + .012 * Math.sin(x * 14 + .5) * (.6 + y * 3) - .004, y, -x, 1, 0, 0, s]); }
  return { barn, col: [], rows: [[.004, .064, -.105, .085, .007, 0], [.005, .063, -.103, .055, .005, 1], [.0, -.072, -.03, .05, .005, 1]], drips: [-.09, -.02, .06, .11].map(z => o => o.set(.003, -.0755, z)) };
}
