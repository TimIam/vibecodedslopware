// What the shadows cost: draws and triangles of the sun's shadow pass by who throws them, and how long the pass takes, the card's work included.
//   node tools/shadow-cost.mjs [--at town,middling_wood,puffcap_hollow] [--mode third] [--gfx high] [--size 1920x1080]
import { open } from './cam-page.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, mode = opt('mode', 'third');
const S = await open({ gfx: opt('gfx', 'high'), size: opt('size', '1920x1080') }), { p } = S;
for (const at of opt('at', 'town,middling_wood').split(',')) {
  await S.go(at); await p.evaluate(m => { const A = window.__ad; A.camMode(m, 0.785, m === 'third' ? 0.12 : 0); A.closeModals(); A.freeze(false); }, mode); await p.waitForTimeout(4000);
  console.log(at, mode, JSON.stringify(await p.evaluate(async () => {
    const A = window.__ad, R = A.renderer, gl = R.getContext(), M = R.shadowMap, px = new Uint8Array(4), by = {}; A.freeze(true); let on = false, count = false;
    const kind = o => { for (let q = o; q; q = q.parent) { if (/^tile:/.test(q.name)) return 'tiles'; if (q.name === 'lod') return 'trees and rocks'; if (q.isBatchedMesh) return 'what fills a town'; if (q.userData?.cull) return q.userData.cull.still ? 'houses' : 'who moves'; } return 'other ' + (o.name || o.type); };
    const direct = R.renderBufferDirect, render = M.render; let sync = false; const ts = [], cpu = [];
    R.renderBufferDirect = function (cam, sc, g, m, o, gr) { if (on) { const k = by[kind(o)] ||= { draws: 0, k: 0 }, n = (g.index ? g.index.count : g.attributes.position.count) / 3; k.draws++; k.k += (o.isBatchedMesh ? o._multiDrawCounts.slice(0, o._multiDrawCount).reduce((s, v) => s + v / 3, 0) : gr ? gr.count / 3 : n * (o.isInstancedMesh ? o.count : 1)) / 1000; } return direct.apply(this, arguments); };
    const wait = () => { const was = R.getRenderTarget(); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); R.setRenderTarget(was); };
    M.render = function (lights, ...q) { if (!lights.length) return render.call(this, lights, ...q); if (count) on = true; if (!sync) { render.call(this, lights, ...q); on = false; return; } wait(); const t = performance.now(); render.call(this, lights, ...q); cpu.push(performance.now() - t); wait(); ts.push(performance.now() - t); };
    M.needsUpdate = true; A.render(); count = true; M.needsUpdate = true; A.env.render(0, A.G.hero); count = false; sync = true; for (let i = 0; i < 60; i++) { A.env.render(0.016, A.G.hero); if (i % 6 === 5) await new Promise(requestAnimationFrame); } const usual = [...ts], page = [...cpu]; ts.length = 0; if (A.shadows) for (let i = 0; i < 16; i++) { sync = false; A.shadows(false); A.shadows(true); A.env.render(0.016, A.G.hero); A.shadows(false); A.shadows(true); sync = true; A.env.render(0.016, A.G.hero); if (i % 4 === 3) await new Promise(requestAnimationFrame); } const again = [...ts]; sync = false;
    M.render = render; R.renderBufferDirect = direct; const mid = l => +l.sort((x, y) => x - y)[l.length >> 2].toFixed(2); for (const k of Object.values(by)) k.k = +k.k.toFixed(1); A.freeze(false); return { passMs: mid(usual), pageMs: mid(page), redrawMs: again.length ? mid(again) : null, still: A.shadows?.(), by };
  })));
}
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
