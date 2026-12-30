// The map of what stands still (js/shadow-still.js) against everything drawn anew: the same shadows, dot for dot? On a graphics card.
//   node tools/shadow-check.mjs [--at town,middling_wood] [--gfx high] [--part same,change,wild,walk] [--shots dir]
//   same    the light's map both ways, from both cameras, by day, evening and night, and as the box moves without the still map being drawn again
//   walk    how often the still map is drawn again: standing, walking, turning the camera
//   wild    a wild crop and a climbing snow pea picked, grown again and moved: the same
//   change  something that stood still goes, moves or is felled: its shadow with it, in the same frame
import { open } from './cam-page.mjs'; import fs from 'node:fs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, parts = opt('part', 'same,change,wild,walk').split(','), shots = opt('shots', null);
const S = await open({ gfx: opt('gfx', 'high'), size: '1280x720' }), { p } = S; let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', t); };
await p.evaluate(() => {
  const A = window.__ad, R = A.renderer, gl = R.getContext(), T = window.T = {}; let sun = null; A.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow && !sun) sun = o; }); T.sun = sun;
  // the light's map as numbers, read through a small shader of our own
  const vs = `#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`, fs = `#version 300 es\nprecision highp float; uniform highp sampler2D t; out vec4 o; void main(){ o = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).r, 0.0, 0.0, 1.0); }`;
  const sh = (k, s) => { const q = gl.createShader(k); gl.shaderSource(q, s); gl.compileShader(q); return q; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.getExtension('EXT_color_buffer_float');
  T.read = () => {
    const d = T.sun.shadow.map.depthTexture, tex = R.properties.get(d).__webglTexture, n = T.sun.shadow.mapSize.x, out = gl.createTexture(), fb = gl.createFramebuffer(), va = gl.createVertexArray(), px = new Float32Array(n * n * 4);
    gl.bindTexture(gl.TEXTURE_2D, out); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, n, 0, gl.RGBA, gl.FLOAT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); const was = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE), f = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER), g = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.useProgram(pr); gl.bindVertexArray(va); gl.viewport(0, 0, n, n); for (const k of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(k); gl.colorMask(true, true, true, true); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, was); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, g); gl.deleteTexture(out); gl.deleteFramebuffer(fb); gl.deleteVertexArray(va); R.resetState(); const o = new Float32Array(n * n); for (let i = 0; i < o.length; i++) o[i] = px[i * 4]; return o;
  };
  T.frame = () => { A.env.render(0, A.G.hero); if (!R.shadowMap.autoUpdate) A.env.render(0, A.G.hero); };      // (Low draws the shadows in every other frame)
  T.ready = async () => { const t = performance.now(); while (performance.now() - t < 2600) { T.frame(); await new Promise(r => setTimeout(r, 40)); } };      // long enough for things to count as standing
  // both ways in the same moment: {gone: dots whose shadow is missing, more: dots with one too many (of a house nobody can see just now: three leaves it out, here it stays), dark: dots something stands over}
  // stale: dots that change when the still map is drawn anew where it lies. There must be none: the rest is the last digit of a float at an edge
  T.both = () => { T.frame(); const x = T.read(); A.shadows('again'); T.frame(); const x2 = T.read(); let stale = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - x2[i]) * 259 > 0.08) stale++; const at = T.sun.position.toArray(), st = A.shadows(); const M = R.shadowMap, r = M.render; A.shadows(false); const hold = T.sun; let y; // drawn by three alone, the light left where it is
    M.render = function (l, ...q) { if (l[0] === hold) { hold.position.fromArray(at); hold.target.position.copy(T.target); hold.updateMatrixWorld(); hold.target.updateMatrixWorld(); } return r.call(this, l, ...q); }; T.frame(); y = T.read(); M.render = r; A.shadows(true);
    let gone = 0, more = 0, dark = 0; for (let i = 0; i < x.length; i++) { if (y[i] < 1) dark++; const d = (x[i] - y[i]) * 259; if (d > 0.08) gone++; if (d < -0.08) more++; } return { stale, gone, more, dark, still: st.still, moving: st.moving }; };
});
for (const at of opt('at', 'town,middling_wood').split(',')) {
  await S.go(at); await p.evaluate(() => { const A = window.__ad; A.freeze(true); A.closeModals(); });
  if (parts.includes('same')) for (const [m, phase] of [['third', 0.3], ['third', 0.6], ['classic', 0.3], ['classic', 0.8]]) {
    const r = await p.evaluate(async ([m, phase]) => {
      const A = window.__ad; A.camMode(m, 0.785, m === 'third' ? 0.12 : undefined); A.env.setClock?.(phase); await T.ready(); T.target = T.sun.target.position.clone(); const out = [];
      for (const [dx, dz] of [[0, 0], [2.3, 1.1], [-4.4, 3.7]]) { const h = A.G.hero, x = h.x, z = h.z; h.x += dx; h.z += dz; A.camMode(m, 0.785, m === 'third' ? 0.12 : undefined); A.render(); const n = A.shadows().redrawn; T.frame(); T.target = T.sun.target.position.clone(); out.push({ redrawn: A.shadows().redrawn - n, ...T.both() }); h.x = x; h.z = z; A.shadows(true); A.render(); }
      A.env.setClock?.(null); return out; }, [m, phase]);
    for (const q of r) say(q.stale === 0 && q.gone <= q.dark * 0.001 && q.still > 0, `${at} ${m} ${phase}: ${JSON.stringify(q)}`);
    // and the finished picture: dots that differ by more than 8 of 255
    const png = await p.evaluate(() => { const A = window.__ad, out = []; A.shadows(false); A.shadows(true); /* the sun where it is this moment, not up to a step behind */ T.frame(); for (const on of [true, false, false]) { A.shadows(on); T.frame(); T.frame(); T.frame(); out.push(A.renderer.domElement.toDataURL().split(',')[1]); } A.shadows(true); return out; });      // all in one moment: nothing moves in between
    if (shots) { fs.mkdirSync(shots, { recursive: true }); png.slice(0, 2).forEach((b, i) => fs.writeFileSync(`${shots}/${at}-${m}-${phase}-${i ? 'all' : 'still'}.png`, Buffer.from(b, 'base64'))); }
    const d = await p.evaluate(async png => { const q = await Promise.all(png.map(async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; })); const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) n++; return n; }; return [diff(q[0], q[1]), diff(q[1], q[2])]; }, png);
    say(d[0] < d[1] + 300, `${at} ${m} ${phase}: ${d[0]} dots of the picture differ; twice the same way, ${d[1]}`);
  }
  if (parts.includes('change')) for (const [what, r] of Object.entries(await p.evaluate(async () => {
    const A = window.__ad, out = {}; A.camMode('third', 0.785, 0.12); A.env.setClock?.(0.3); await T.ready(); const near = o => { const e = o.matrixWorld.elements; return Math.hypot(e[12] - A.G.hero.x, e[14] - A.G.hero.z) < 40; };
    const test = (name, go, back) => { const n = A.shadows().redrawn; go(); T.frame(); T.target = T.sun.target.position.clone(); const redrawn = A.shadows().redrawn - n; out[name] = { redrawn, ...T.both() }; back(); T.frame(); T.frame(); };
    let im = null, best = 1e9; A.scene.traverse(o => { if (o.name === 'shadow' && o.isInstancedMesh && o.castShadow) { const a = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const d = Math.hypot(a[i * 16 + 12] - A.G.hero.x, a[i * 16 + 14] - A.G.hero.z); if (d < best) { best = d; im = [o, i]; } } } });
    if (im) { const [o, i] = im, k = o.instanceMatrix.array.slice(i * 16, i * 16 + 16); test('a tree is felled', () => { o.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); o.instanceMatrix.needsUpdate = true; }, () => { o.instanceMatrix.array.set(k, i * 16); o.instanceMatrix.needsUpdate = true; }); }
    await T.ready(); let ob = null; A.scene.traverse(o => { if (!ob && o.isMesh && o.castShadow && o.material.name === 'market' && near(o)) ob = o.parent; }); if (ob) { test('the market is gone', () => { ob.visible = false; }, () => { ob.visible = true; }); await T.ready(); const x = ob.position.x; test('the market has moved', () => { ob.position.x += 3; ob.updateMatrixWorld(true); }, () => { ob.position.x = x; ob.updateMatrixWorld(true); }); }
    A.env.setClock?.(null); return out; }))) say(r.stale === 0 && r.gone <= r.dark * 0.001 && r.redrawn === 1, `${at}, ${what}: ${JSON.stringify(r)}`);
  if (parts.includes('wild')) for (const kind of ['crop', 'vine']) {      // picked as the game has it (its node is not ready), grown again, and moved
    const there = await p.evaluate(kind => { const A = window.__ad, n = T.node = A.G.zone?.nodes.find(n => n.kind === 'crop' && !!n.on === (kind === 'vine')); if (!n) return false; A.G.hero.x = n.x + 2; A.G.hero.z = n.z + 2; A.camMode('third', 0.785, 0.12); A.env.setClock?.(0.3); return true; }, kind); if (!there) { console.log(`--    ${at}: no ${kind} here`); continue; }
    await S.settle(6000); const got = await p.evaluate(async () => {
      const A = window.__ad, G = A.G, n = T.node, key = G.zoneId + n.id, out = {}, sync = () => A.wild.sync(0, 40); A.freeze(true); sync(); await T.ready(); const w = A.wild.live.get(n); if (!w) return { missing: { stale: 1 } }; let casts = 0; w.out.traverse(o => { if (o.isMesh && o.castShadow) casts++; });
      const test = (name, go) => { const s = A.shadows(); go(); sync(); T.frame(); T.target = T.sun.target.position.clone(); const e = A.shadows(); out[name] = { casts, was: s.still, now: e.still, redrawn: e.redrawn - s.redrawn, ...T.both() }; };
      test('picked', () => { G.nodeCd[key] = G.time + 999; }); test('grown again', () => { delete G.nodeCd[key]; }); await T.ready(); test('moved', () => { w.out.position.x += 1; }); w.out.position.x -= 1; A.env.setClock?.(null); return out; });
    for (const [what, r] of Object.entries(got)) say(r.casts > 0 && r.stale === 0 && r.gone <= r.dark * 0.001 && (what === 'grown again' || r.redrawn === 1 && r.now < r.was), `${at}, a ${kind} ${what}: ${JSON.stringify(r)}`);
  }
  if (parts.includes('walk')) for (const [what, r] of Object.entries(await p.evaluate(async () => {
    const A = window.__ad, h = A.G.hero, out = {}, x0 = h.x, z0 = h.z; await T.ready();
    for (const [name, v, turn] of [['standing', 0, 0], ['walking', 6, 0], ['riding', 12, 0], ['turning the camera, half round a second', 0, Math.PI], ['walking and turning', 6, 0.8]]) {
      const n = A.shadows().redrawn; let yaw = 0.785; for (let i = 0; i < 300; i++) { h.x -= Math.sin(0.785) * v / 60 * (i < 150 ? 1 : -1); h.z -= Math.cos(0.785) * v / 60 * (i < 150 ? 1 : -1); yaw += turn / 60 * (i < 150 ? 1 : -1); A.camMode('third', yaw, 0.12); A.env.render(1 / 60, h); if (i % 10 === 9) await new Promise(r => setTimeout(r)); }
      out[name] = { of300: A.shadows().redrawn - n }; h.x = x0; h.z = z0; }
    A.camMode('third', 0.785, 0.12); A.render(); return out; }))) say(r.of300 < 75, `${at}, ${what}: drawn again in ${r.of300} of 300 frames`);
}
console.log(bad || S.bad() ? `${bad} wrong, ${S.bad()} problems` : 'all right'); await S.close(); process.exit(bad || S.bad() ? 1 : 0);
