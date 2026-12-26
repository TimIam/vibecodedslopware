// The Santa hat as a real one: velvet that folds over, and white fur grown in shells like the 3D bear's.
import * as THREE from 'three';
import { studioLight } from './light.js';
import { line, girth } from './santa.js';
const TAU = Math.PI * 2, NU = 48, NT = 40, SHELLS = 14;
const NOISE = `float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// one shell of fur: h is how far out it sits, 0 at the skin to 1 at the tips
function furMaterial(h, len) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, alphaToCoverage: h > 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uH = { value: h }; sh.uniforms.uLen = { value: len };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uH, uLen; varying vec3 vRest;\n${NOISE}`)
      .replace('#include <begin_vertex>', 'vRest = position; vec3 lay = vec3(n3(position*9.0), n3(position*9.0+5.0), n3(position*9.0+11.0)) - 0.5; lay.y -= 0.35; vec3 transformed = position + normal*uLen*uH*(0.75 + 0.5*n3(position*13.0)) + lay*uLen*uH*uH*1.3;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uH; varying vec3 vRest;\n${NOISE}`)
      .replace('#include <map_fragment>', `float shade = 0.50 + 0.5*uH; if(uH > 0.0){ vec3 q = vRest*95.0, c0 = floor(q); float best = 9.0, id = 0.0;
          for(int x=0;x<2;x++) for(int y=0;y<2;y++) for(int z=0;z<2;z++){ vec3 o = floor(fract(q)-0.5) + vec3(x,y,z), k = c0+o; vec3 j = vec3(h31(k), h31(k+3.1), h31(k+5.7)); float d = length(fract(q) - o - (0.2+0.6*j)); if(d < best){ best = d; id = j.x; } }
          float lengthHere = (0.45 + 0.55*id)*(0.6 + 0.6*n3(vRest*24.0)), a = smoothstep(0.0, 0.2, (1.0 - uH/lengthHere)*0.75 - best + 0.16); if(a < 0.05) discard; diffuseColor.a = a; shade *= 0.9 + 0.16*id; }
        diffuseColor.rgb = mix(vec3(0.60,0.62,0.70), vec3(0.97,0.96,0.94), shade);`);
  };
  m.customProgramCacheKey = () => 'santa' + (h > 0); return m;
}
export function create(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true }); renderer.setClearColor(0, 0); renderer.setPixelRatio(1);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), VIEW = 2.6; camera.position.z = 6;
  const lights = studioLight(renderer, scene, { reach: 1.5, target: [0, 0, 0] });
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0xb00d16, roughness: 0.82, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xff5a4c), side: THREE.DoubleSide });
  const torus = new THREE.TorusGeometry(0.475, 0.075, 18, 90).rotateX(Math.PI / 2), ball = new THREE.SphereGeometry(0.098, 40, 28);
  const furs = Array.from({ length: SHELLS + 1 }, (_, i) => [furMaterial(i / SHELLS, 0.05), furMaterial(i / SHELLS, 0.058)]);
  const index = []; for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  // the head under the bottom hat: never painted, but it hides whatever is behind it
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false }), under = new THREE.Group(), forms = [new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), unseen), new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), unseen)]; for (const o of forms) { o.renderOrder = -1; under.add(o); } scene.add(under);
  const hats = []; let last = [0, 0];
  function make() {
    const g = new THREE.Group(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NU + 1) * (NT + 1) * 3), 3)); geo.setIndex(index);
    const sleeve = new THREE.Mesh(geo, velvet); sleeve.castShadow = sleeve.receiveShadow = true; sleeve.frustumCulled = false; g.add(sleeve); const bob = new THREE.Group(); g.add(bob);
    furs.forEach(([a, b], i) => { for (const [to, form, m] of [[g, torus, a], [bob, ball, b]]) { const o = new THREE.Mesh(form, m); o.receiveShadow = true; o.castShadow = i === 6; o.renderOrder = i; to.add(o); } });
    scene.add(g); return { g, geo, bob };
  }
  function bend(geo, side, sw) {
    const P = geo.attributes.position.array; let n = 0;
    for (let j = 0; j <= NT; j++) {
      const t = j / NT, [x, y] = line(t, sw), [x2, y2] = line(t + 0.01, sw), l = Math.hypot(x2 - x, y2 - y) || 1, tx = (x2 - x) / l, ty = (y2 - y) / l, r = girth(t), mid = Math.sin(Math.PI * Math.min(1, t * 1.15));
      for (let i = 0; i <= NU; i++) {
        const a = i / NU * TAU, ca = Math.cos(a), sa = Math.sin(a), inner = Math.max(0, -ca);
        const k = r * (1 + 0.045 * mid * Math.sin(a * 3 + t * 5) + 0.10 * mid * inner * Math.sin(t * 34) + 0.03 * mid * Math.sin(a * 5 - t * 17)) * (1 - 0.22 * inner * mid); // soft folds, and creases where it bends
        P[n++] = (x - ty * ca * k) * side; P[n++] = y + tx * ca * k; P[n++] = sa * k * (1 - 0.1 * mid);
      }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    const N = geo.attributes.normal, s = side; for (let j = 0; j <= NT; j++) { const a = j * (NU + 1), b = a + NU, nx = N.getX(a) + N.getX(b), ny = N.getY(a) + N.getY(b), nz = N.getZ(a) + N.getZ(b), l = Math.hypot(nx, ny, nz) || 1; N.setXYZ(a, nx / l, ny / l, nz / l); N.setXYZ(b, nx / l, ny / l, nz / l); } // no seam up the back
    return s;
  }
  return {
    draw(list, w, h) {
      if (last[0] !== w || last[1] !== h) { renderer.setSize(w, h, false); last = [w, h]; }
      const U = VIEW / h; camera.top = VIEW / 2; camera.bottom = -VIEW / 2; camera.right = VIEW / 2 * w / h; camera.left = -camera.right; camera.updateProjectionMatrix();
      while (hats.length < list.length) hats.push(make());
      hats.forEach((o, i) => {
        const s = list[i]; o.g.visible = !!s; if (!s) return; bend(o.geo, s.side, s.sw);
        const [x, y] = line(1, s.sw); o.bob.position.set(x * s.side, y, 0.02); o.bob.rotation.z = -s.sw;
        o.g.position.set((s.x - w / 2) * U, (h / 2 - s.y) * U, i * 0.02); o.g.scale.setScalar(s.size * U); o.g.rotation.set(0.16 + s.pitch, s.yaw, -s.roll, 'ZXY');
      });
      const s = list[0], k = s?.skull; under.visible = !!k;
      if (k) { under.position.copy(hats[0].g.position); under.scale.copy(hats[0].g.scale); under.rotation.set(s.pitch, s.yaw, -s.roll, 'YXZ'); forms.forEach((o, i) => { o.visible = !!k.box === !!i; o.position.set(...k.at); o.scale.set(...k.size); }); }
      renderer.render(scene, camera);
    },
    dispose() { lights.dispose(); hats.forEach((o) => o.geo.dispose()); torus.dispose(); ball.dispose(); for (const o of forms) o.geometry.dispose(); unseen.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); },
  };
}
