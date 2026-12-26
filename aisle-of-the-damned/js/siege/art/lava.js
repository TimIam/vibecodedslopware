// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// Glowing moving lava for lakes, rivers and moat rings, one mesh at y = 0.05.
export function buildLava(THREE, { shapes = [] } = {}) {
  const pos = [], tri = (a, b, c) => pos.push(a[0], 0.05, a[1], c[0], 0.05, c[1], b[0], 0.05, b[1]);   // a, b, c counter-clockwise in x/z
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const ring = (x, z, r0, r1) => {
    const n = Math.max(24, Math.min(96, Math.round(r1 / 2)));
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, at = (r, t) => [x + Math.cos(t) * r, z + Math.sin(t) * r];
      if (r0 > 0) quad(at(r0, a), at(r1, a), at(r1, b), at(r0, b)); else tri([x, z], at(r1, a), at(r1, b));
    }
  };
  for (const s of shapes) {
    if (s.kind === 'ring') ring(s.x, s.z, s.r0, s.r1);
    else if (s.kind === 'disc') ring(s.x, s.z, 0, s.r);
    else if (s.kind === 'river') {
      const p = s.pts, side = p.map(([x, z, w], i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return [[x + dz / l * w, z - dx / l * w], [x - dz / l * w, z + dx / l * w]];
      });
      for (let i = 0; i + 1 < p.length; i++) quad(side[i][0], side[i][1], side[i + 1][1], side[i + 1][0]);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: 'varying vec2 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float time; varying vec2 w;
      float h(vec2 p){ return fract(sin(dot(mod(p, 289.0), vec2(12.7, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
      void main(){ vec2 p = w * 0.12; p += vec2(n(p * 0.7 + time * 0.08), n(p * 0.7 - time * 0.06)) * 1.6;
        float a = n(p + time * 0.05) * 0.65 + n(p * 3.1 - time * 0.12) * 0.35;
        vec3 hot = mix(vec3(1.0, 0.22, 0.01), vec3(1.0, 0.72, 0.12), smoothstep(0.35, 0.05, a));
        float crust = smoothstep(0.52, 0.66, a);
        vec3 c = mix(hot, vec3(0.11, 0.03, 0.02), crust) + vec3(0.6, 0.1, 0.0) * smoothstep(0.09, 0.0, abs(a - 0.55));
        c *= 0.92 + 0.08 * sin(time * 1.7 + a * 12.0);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const object = new THREE.Mesh(geo, mat);
  return { object, update(t) { mat.uniforms.time.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}
