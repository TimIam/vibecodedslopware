// What a picture is made of: triangles and draw calls by kind (trees, plants, houses, monsters ...), in the picture and in
// the shadow map, for each place, camera and graphics level; and the shader programs, textures and time of a frame.
// Each is measured twice in the same page: with everything whole (as before js/lod.js) and with the simpler shapes.
//   node tools/lod-perf.mjs [--at town,middling_wood,...] [--modes classic,third,first] [--gfx high] [--yaw 0.785] [--xz x,z] [--was | --now] (one of the two only)
//        [--json <file>] [--shots <dir>] [--names]  (--names: the dearest twenty objects by name, too)
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
export const PLACES = 'town,middling_wood,puffcap_thicket,coldstore_peaks';
const S = await open({ gfx: opt('gfx', 'high'), size: opt('size', '1280x720'), query: '&frozen' }), { p } = S, rows = [], shots = opt('shots', null);
if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' }); }
await S.go('town');      // the ground's pictures come in with the first place: start where a player does
for (const at of opt('at', PLACES).split(',')) {
  await S.go(at, opt('xz', null)); await p.waitForFunction(() => { window.__ad.render(); return window.__ad.env.tiles.idle(); }, null, { timeout: 90000 }).catch(() => console.log('still building')); 
  for (const mode of opt('modes', 'classic,third,first').split(',')) {
    for (const tol of opt('was', false) ? [0] : opt('now', false) ? [null] : [0, null]) {
    await p.evaluate(async ({ tol, mode, yaw }) => { const A = window.__ad; A.camMode(mode, yaw ?? undefined, mode === 'third' ? 0.12 : mode === 'first' ? 0 : undefined); if (!A.lod) return; A.lod(tol); for (let i = 0, t0 = performance.now(); performance.now() - t0 < 12000; i++) { A.render(); await new Promise(r => setTimeout(r, 16)); if (i > 25 && (tol === 0 || !A.lod().waiting && !A.lod().fading)) break; } }, { tol, mode, yaw: mode === 'classic' ? null : +opt('yaw', '0.785') });
    const s = await S.shot(mode, mode === 'classic' ? null : +opt('yaw', '0.785'), mode === 'third' ? 0.12 : mode === 'first' ? 0 : undefined, 0.3, null);
    const r = await p.evaluate(async () => {
      const A = window.__ad, R = A.renderer, by = {}, names = {}, was = R.renderBufferDirect;
      for (let i = 0; i < 30; i++) { A.render(); await new Promise(r => setTimeout(r, 20)); }
      const nameOf = o => { if (o.userData.lodOf) return o.userData.lodOf; let n = '', q = o; while (q) { const m = q.userData?.model || (/^(scatter:|near|contact|pools|cliff|char)/.test(q.name) ? q.name : ''); if (m) return m; if (!n && q.name && !/^(simple|shadow)$/.test(q.name)) n = q.name; if (/^tile:/.test(q.name)) return 'tile/' + (o.userData.ground ? 'ground' : o.name || o.material?.name || o.type); q = q.parent; } return n || o.type; };
      const kindOf = (o, n) => /^scatter:(tree_|cactus|stump|log)/.test(n) ? 'trees' : /^scatter:(rock|cliff|ice|snow_drift|scree)|cliff/.test(n) ? 'rocks' : /^scatter:(tuft|grass|fern|bush|flowers|wheat|reeds|hedge|mushrooms|glowshrooms|pebbles|coral|lilypad)|near/.test(n) ? 'grass+plants' : /^scatter:/.test(n) ? 'props' : /^tile\//.test(n) ? 'ground' : /^(town_|bld_|house|city)/.test(n) ? 'buildings' : /^mon_/.test(n) ? 'monsters' : /char|hero/.test(n) || o.isSkinnedMesh ? 'characters' : n;
      let shadow = false; const SM = R.shadowMap.render; R.shadowMap.render = (...a) => { shadow = true; try { SM.apply(R.shadowMap, a); } finally { shadow = false; } };
      R.renderBufferDirect = (cam, scene, geo, mat, o, group) => { const i = R.info.render, t = i.triangles, c = i.calls; was(cam, scene, geo, mat, o, group); const n = nameOf(o), k = kindOf(o, n), e = by[k] ||= [0, 0, 0, 0], f = names[n] ||= [0, 0, 0, 0], s = shadow ? 2 : 0; for (const q of [e, f]) { q[s] += (i.triangles - t) / 2; q[s + 1] += (i.calls - c) / 2; } };
      R.info.autoReset = false; R.info.reset(); A.render(); R.info.autoReset = true; R.renderBufferDirect = was; R.shadowMap.render = SM;
      const m = R.info.memory; return { by, names, programs: R.info.programs.length, geometries: m.geometries, textures: m.textures, lod: A.lod?.() || null };
    });
    const sum = Object.values(r.by).reduce((s, v) => s.map((x, i) => x + v[i]), [0, 0, 0, 0]), row = { at, mode, lod: tol !== 0, tris: sum[0], calls: sum[1], shTris: sum[2], shCalls: sum[3], ms: s.ms, cpu: s.cpu, programs: r.programs, geometries: r.geometries, textures: r.textures, by: r.by, stats: r.lod }; rows.push(row);
    const k = v => (v / 1000).toFixed(0).padStart(6) + 'k';
    console.log(`\n${at} ${mode} ${tol === 0 ? 'WHOLE' : 'SIMPLER'}: picture ${k(sum[0])} in ${sum[1]} draws, shadows ${k(sum[2])} in ${sum[3]}; ${s.ms} ms (cpu ${s.cpu}), ${r.programs} programs, ${r.textures} textures, ${r.geometries} shapes ${r.lod ? JSON.stringify(r.lod) : ''}`);
    const list = o => Object.entries(o).sort((x, y) => y[1][0] + y[1][2] - x[1][0] - x[1][2]);
    for (const [n, v] of list(r.by).slice(0, 10)) console.log('  ', n.padEnd(22), k(v[0]), String(Math.round(v[1])).padStart(5), ' shadow', k(v[2]), String(Math.round(v[3])).padStart(5));
    if (opt('names', false)) for (const [n, v] of list(r.names).slice(0, 24)) console.log('      ', n.padEnd(30), k(v[0]), String(Math.round(v[1])).padStart(5), ' shadow', k(v[2]), String(Math.round(v[3])).padStart(5));
    if (shots) await p.screenshot({ path: path.join(shots, `${at}-${mode}${tol === 0 ? '-whole' : ''}.png`) });
      }
  }
}
if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(rows));
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
