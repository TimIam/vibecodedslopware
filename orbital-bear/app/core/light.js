// Studio lighting for the 3D avatars: a soft wrap-around environment for reflections, a warm key with
// a real shadow, a cool fill, and two rim lights that lift him off whatever game is behind.
import * as THREE from 'three';
export function studioLight(renderer, scene, { reach = 1.2, key = 2.4, rim = 2.2, env = 0.62, target = [0, 1.2, 0] } = {}) {
  const room = new THREE.Scene(); room.background = new THREE.Color(0x20242c);
  const panel = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  panel(5, 5, -4, 4, 4, 0xfff1dd, 5); panel(4, 6, 5, 1, 3, 0xcfe2ff, 2.2); panel(8, 3, 0, 6, -2, 0xffffff, 3); panel(3, 6, -5, 1, -4, 0xbcd4ff, 4); panel(3, 6, 5, 1, -4, 0xffd9b0, 4); panel(12, 12, 0, -5, 0, 0x6a6258, 0.8);
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(room, 0.03); scene.environment = rt.texture; scene.environmentIntensity = env; pm.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const add = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); l.target.position.set(...target); scene.add(l, l.target); return l; };
  const k = add(0xfff0dc, key, -1.6, 3.4, 3.4); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0006; k.shadow.normalBias = 0.02; k.shadow.radius = 5;
  Object.assign(k.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 9 });
  add(0xc9dcff, 0.55, 3, 1.4, 2.6); add(0xdbe8ff, rim, -2.6, 2.6, -2.8); add(0xffe2c0, rim * 0.8, 2.8, 2.2, -2.6);
  return { key: k, dispose() { rt.dispose(); k.shadow.map?.dispose(); } };
}
