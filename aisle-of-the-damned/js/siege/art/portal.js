// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// The demonic portal: about `size` metres tall, opening faces +z, y = 0 at the ground.
export function buildPortal(THREE, { size = 14 } = {}) {
  const object = new THREE.Group(), made = [];
  const keep = o => (made.push(o), o);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const lists = { stone: [], metal: [], bone: [], rune: [], fire: [] };
  const put = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); geo.dispose();
    g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz))); lists[list].push(g);
  };
  const box = (l, w, h, d, x, y, z, rz = 0) => put(l, new THREE.BoxGeometry(w, h, d), x, y, z, 0, 0, rz);
  const cone = (l, r, h, x, y, z, rz = 0, n = 5) => put(l, new THREE.ConeGeometry(r, h, n), x, y, z, 0, 0, rz);

  // stepped plinth
  box('stone', 14, 0.35, 7, 0, 0.175, 0); box('stone', 12, 0.35, 5.6, 0, 0.525, 0); box('stone', 10.4, 0.3, 4.2, 0, 0.85, 0);
  // jambs and lintel: a loading bay door frame in black stone
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) box('stone', 1.9 - (i % 2) * 0.25, 1.5, 2 - (i % 2) * 0.3, k * 4.4, 1.75 + i * 1.5, 0, k * (i % 3 - 1) * 0.025);
    box('stone', 2.5, 0.8, 2.5, k * 4.4, 1.4, 0);
    // teeth down the inside of the jambs
    for (let i = 0; i < 6; i++) cone('bone', 0.22, 0.9, k * 3.3, 2.2 + i * 1.2, 0.55, k * Math.PI / 2);
    // horns: tapering segments curling up and out
    let x = k * 4.5, y = 11.2, a = k * -1.25;
    for (let i = 0; i < 6; i++) {
      const L = 1.25, r0 = 0.85 - i * 0.135, nx = x - Math.sin(a) * L, ny = y + Math.cos(a) * L;
      put('stone', new THREE.CylinderGeometry(Math.max(0.02, r0 - 0.135), r0, L * 1.12, 6), (x + nx) / 2, (y + ny) / 2, 0, 0, 0, a);
      x = nx; y = ny; a += k * 0.27;
    }
    // chains
    for (let i = 0; i < 16; i++) {
      const u = i / 15, cx = k * (5.2 + u * 1.4), cy = 10 - u * 8.9 - Math.sin(u * Math.PI) * 0.7;
      put('metal', new THREE.TorusGeometry(0.24, 0.07, 4, 8), cx, cy, 1.05, 0, i % 2 ? 1.2 : 0, k * 0.16);
    }
    // braziers
    put('metal', new THREE.CylinderGeometry(0.16, 0.42, 2, 6), k * 6, 1.3, 2.4);
    put('metal', new THREE.CylinderGeometry(0.85, 0.4, 0.6, 8), k * 6, 2.55, 2.4);
    // runes on the jambs
    for (let i = 0; i < 6; i++) {
      const y0 = 1.9 + i * 1.45;
      box('rune', 0.09, 0.8, 0.06, k * 4.4, y0, 1.05); box('rune', 0.55, 0.09, 0.06, k * 4.4 + (i % 2 - 0.5) * 0.2, y0 + (i % 3 - 1) * 0.25, 1.06, (i % 4 - 1.5) * 0.5);
    }
  }
  box('stone', 11, 2.1, 2.3, 0, 11.1, 0); box('stone', 8, 0.9, 2.6, 0, 12.4, 0); box('stone', 2.2, 1.5, 3, 0, 12.3, 0);
  for (let i = -4; i <= 4; i++) if (i) box('rune', 0.12, 0.7 - (i & 1) * 0.25, 0.06, i * 0.95, 11.2, 1.19, (i % 3) * 0.5);
  for (const k of [-1, 1]) box('rune', 0.55, 0.2, 0.1, k * 0.5, 12.4, 1.55, k * 0.4);
  // half-raised shutter with fangs
  for (let i = 0; i < 4; i++) box('metal', 6.9, 0.46, 0.22 + (i % 2) * 0.12, 0, 9.8 - i * 0.48, 0.55);
  for (let i = 0; i < 9; i++) { const long = i === 1 || i === 7 ? 2 : i % 2 ? 0.6 : 1.1; put('bone', new THREE.ConeGeometry(0.28, long, 5), -3 + i * 0.75, 8.15 - long / 2, 0.55, Math.PI, 0, 0); }

  const mats = {
    stone: new THREE.MeshLambertMaterial({ color: 0x1b1720, flatShading: true }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2e2a30, metalness: 0.5, roughness: 0.55, flatShading: true }),
    bone: new THREE.MeshLambertMaterial({ color: 0xb9a98c, flatShading: true }),
    rune: new THREE.MeshBasicMaterial({ color: 0xff2a14 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a1c, transparent: true, opacity: 0.85 }),
  };
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) cone('fire', 0.55 - i * 0.09, 1.5 - (i % 2) * 0.5, k * 6 + Math.cos(i * 2.1) * 0.25 * (i > 0), 3.4 - (i % 2) * 0.2, 2.4 + Math.sin(i * 2.1) * 0.25 * (i > 0));
  for (const [name, list] of Object.entries(lists)) {
    const g = keep(new THREE.BufferGeometry());
    for (const a of ['position', 'normal']) {
      const out = new Float32Array(list.reduce((n, x) => n + x.attributes[a].array.length, 0)); let o = 0;
      for (const x of list) { out.set(x.attributes[a].array, o); o += x.attributes[a].array.length; }
      g.setAttribute(a, new THREE.BufferAttribute(out, 3));
    }
    list.forEach(x => x.dispose()); object.add(new THREE.Mesh(g, keep(mats[name])));
  }

  const swirl = keep(new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec2 v;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.7, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
      void main(){ vec2 p = vec2(v.x / 3.5, v.y / 4.6); float r = length(p), a = atan(p.y, p.x) + 2.4 / (r + 0.35) - time * 0.7;
        vec2 q = vec2(cos(a), sin(a)) * r * 3.0; float w = n(q * 1.6 + time * 0.3) * 0.6 + n(q * 4.0 - time * 0.8) * 0.4;
        float arm = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 + w * 4.0);
        vec3 c = mix(vec3(0.06, 0.0, 0.12), vec3(0.45, 0.04, 0.55), w); c = mix(c, vec3(0.95, 0.08, 0.03), smoothstep(0.45, 0.95, arm * w * 1.6));
        c += vec3(1.0, 0.5, 0.1) * pow(arm * w, 3.0) * 1.5; c *= smoothstep(0.0, 0.3, r); c += vec3(1.0, 0.3, 0.05) * smoothstep(0.8, 1.15, r) * 0.6;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(7, 9.2)), swirl); face.position.set(0, 5.6, -0.1); object.add(face);
  object.scale.setScalar(size / 14);
  const rune = mats.rune, fire = object.children[4];
  return {
    object,
    update(t) {
      swirl.uniforms.time.value = t;
      rune.color.setRGB(0.75 + 0.25 * Math.sin(t * 2.3), 0.06, 0.03);
      fire.scale.y = 1 + 0.06 * Math.sin(t * 11) + 0.04 * Math.sin(t * 17); fire.position.y = -(fire.scale.y - 1) * 2.8;
    },
    dispose() { made.forEach(o => o.dispose()); },
  };
}
