#!/usr/bin/env node
// The real picture in a headless Chrome: at places where the ground is not flat (over and under cliffs, slopes, the coast, ponds, docks,
// bridges, camps) every figure and thing near the hero against the drawn triangles under it.
// About a minute for four zones: run shards side by side for all of them.
// --camera: instead, the camera behind the hero at those places, turned all the way round: never under the ground or in the rock, and
// nothing of the land between it and his head.
//   node tools/height-check.mjs [--zones a,b | --shard 1/4] [--at 4] [--shots <dir>] [--list] [--camera]      exit 1 when something stands more than TOO off
import fs from 'node:fs'; import path from 'node:path'; import { open } from './cam-page.mjs'; import { LAND } from '../js/land-data.js';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] ?? true; }, TOO = 0.3;
const [si, sn] = String(opt('shard', '1/1')).split('/').map(Number), ids = opt('zones') ? opt('zones').split(',') : Object.keys(LAND).filter((_, i) => i % sn === si - 1), shots = opt('shots', null); if (shots) fs.mkdirSync(shots, { recursive: true });
const g = await open({ size: '960x600', level: 25, query: '&frozen' }), all = [], cam = { n: 0, under: 0, hid: 0, tight: 0, rock: 0, worst: [] };
for (const id of ids) {
  await g.go(id);
  const spots = await g.p.evaluate(async ([n, id]) => {
    const G = __ad.G, z = G.zone, L = z.land, free = G.world.canStand, r = (await import(new URL('js/rng.js', location.href).href)).rng(id.length * 77 + 5), out = [], add = (k, x, y) => { if (x != null && free(x, y)) out.push([k, x, y]); }, some = (l, k) => Array.from({ length: k }, () => l[Math.floor(r() * l.length)]).filter(Boolean);
    const E = L.edges.filter(e => e.ha > 0.8 && e.hb > 0.8); for (const e of some(E, n)) for (const [k, d] of [['on a cliff', -1.9], ['under a cliff', 1.9]]) add(k, (e.ax + e.bx) / 2 + e.nx * d, (e.az + e.bz) / 2 + e.nz * d);
    for (let k = 0, i = 0; k < n && i < 4000; i++) { const x = (r() * 2 - 1) * 600, y = (r() * 2 - 1) * 600, [gx, gz] = L.tilt(x, y); if (Math.hypot(gx, gz) > 0.2 && free(x, y)) { add('a slope', x, y); k++; } }
    z.coasts.forEach((c, i) => { if (c) for (let k = 0; k < 2; k++) { const t = (r() * 2 - 1) * 600, q = z.half - 1; add('the coast', ...(i < 2 ? [t, i ? q : -q] : [i === 3 ? q : -q, t])); } });
    for (const p of some(z.ponds, 3)) for (let d = p.r * 0.8; d < p.r * 1.6; d += 0.3) if (free(p.x + d, p.z)) { add('a pond', p.x + d, p.z); break; }
    for (const e of z.exits) if (e.kind === 'ferry') add('a dock', e.x + e.out[0] * 4.2, e.z + e.out[1] * 4.2); for (const b of some(z.water?.bridges || [], 3)) add('a bridge', b.x, b.z);
    for (const c of some(z.camps.filter(c => !c.fill), 5)) add('a camp', c.members[0].x + 3, c.members[0].z); return out;
  }, [+opt('at', 4), id]);
  if (a.includes('--camera')) {
    const q = await g.p.evaluate(async spots => {
      const THREE = await import('three'), A = __ad, G = A.G, h = G.hero, ray = new THREE.Raycaster(), out = { n: 0, under: 0, hid: 0, tight: 0, rock: 0, worst: [] }, v = new THREE.Vector3(), w = new THREE.Vector3(), note = (what, by) => { out[what]++; if (out.worst.length < 12) out.worst.push([what, +h.x.toFixed(1), +h.z.toFixed(1), +by.toFixed(2)]); };
      for (const [, x, z] of spots) {
        h.x = x; h.z = z; h.hp = h.maxHp = 1e6; h.alive = true; G.step(1 / 60); h.x = x; h.z = z; for (let i = 0; i < 6; i++) { A.render(); await new Promise(q => setTimeout(q, 15)); }
        const land = []; A.scene.traverse(o => { if (o.isMesh && o.visible && /^(terrain|brow|cliff)$/.test(o.name)) land.push(o); });
        for (const pitch of [0.05, 0.35, 0.8]) for (let k = 0; k < 8; k++) {
          h.x = x; h.z = z; A.camMode('third', k * Math.PI / 4, pitch); for (let i = 0; i < 3; i++) A.render(); out.n++; const c = A.cam.position, ground = A.landAt(x, z); v.set(c.x, 90, c.z); ray.near = 0; ray.far = 300; ray.set(v, w.set(0, -1, 0));
          const top = Math.max(-9, ...ray.intersectObjects(land.filter(o => o.name !== 'cliff'), false).map(q => q.point.y)); if (c.y < top + 0.05) note('under', top - c.y);
          v.set(x, ground + 1.75, z); w.copy(c).sub(v); const d = w.length(); ray.set(v, w.normalize()); ray.far = Math.max(0.01, d - 0.05); { const q = ray.intersectObjects(land, false); if (q.some(o => o.object.name !== 'cliff')) note('hid', d); else if (q.length) out.rock++; }      // (rock before him thins out: js/scenery-scatter.js seeThrough) if (d < 0.9) note('tight', d);
        }
      }
      return out;
    }, spots); for (const k of ['n', 'under', 'hid', 'tight', 'rock']) cam[k] += q[k]; cam.worst.push(...q.worst.map(w => [id, ...w])); continue;
  }
  const R = await g.p.evaluate(async spots => {
    const THREE = await import('three'), A = __ad, G = A.G, h = G.hero, out = [], ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), box = new THREE.Box3(), from = new THREE.Vector3();
    for (const [where, x, z] of spots) {
      h.x = x; h.z = z; h.hp = h.maxHp = 1e6; h.alive = true; G.step(1 / 60); h.x = x; h.z = z; G.stream?.update([[x, z]]); for (let i = 0; i < 9; i++) { A.render(); if (i % 4 === 0) await new Promise(q => setTimeout(q, 15)); }
      let top = A.env.S.group; while (top.parent) top = top.parent; const was = top.onBeforeRender; let done = false;
      top.onBeforeRender = () => {
        if (done) return; done = true; const ground = []; top.traverse(o => { if (o.isMesh && o.visible && /^(terrain|brow)$/.test(o.name)) ground.push(o); }); const spans = top.getObjectByName('bridges');
        const under = (X, Z) => { from.set(X, 80, Z); ray.set(from, down); let y = null; for (const q of ray.intersectObjects(ground, false)) y = y == null ? q.point.y : Math.max(y, q.point.y); if (spans) for (const b of G.zone.water.bridges) { const dx = X - b.x, dz = Z - b.z; if (Math.abs(dx * b.ux + dz * b.uz) < b.len / 2 + 0.9 && Math.abs(-dx * b.uz + dz * b.ux) < b.w / 2) y = Math.max(y ?? -9, 0); } for (const e of G.zone.exits) if (e.kind === 'ferry') { const dx = X - e.x - e.out[0] * 4.2, dz = Z - e.z - e.out[1] * 4.2, b = dx * e.out[0] + dz * e.out[1], s = dx * e.out[1] - dz * e.out[0]; if (s > -1.35 && s < 1.5 && b > -3 && b < 2.9) y = Math.max(y ?? -9, 0.3); } return y; };
        const wild = top.getObjectByName('wild'), zone = A.env.S.group.parent === top ? A.env.S.group : A.env.S.group.parent;
        const look = (o, kind) => {
          if (!o.visible || o.isLight || o.isCamera || !o.position.x && !o.position.z || Math.hypot(o.position.x - x, o.position.z - z) > 45) return; const e = o.userData.ent, m = o.userData.model || o.name || o.geometry?.type || kind, y = under(o.position.x, o.position.z); if (y == null || m === 'bld_ferry_dock') return;
          const wet = e?.swimming || G.zone.water?.depth(o.position.x, o.position.z) > 0.9, fly = e?.def?.water === 'fly'; if (wet || fly || o.userData.over || o.userData.air) return;
          let foot = o.position.y; if (!e && !o.userData.char) { box.setFromObject(o); if (box.isEmpty()) return; if (Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) > 30) return; }
          out.push({ where, kind: e ? e.kind : kind, m, x: +o.position.x.toFixed(1), z: +o.position.z.toFixed(1), gap: +(foot - y).toFixed(2), low: e || o.userData.char ? null : +(box.min.y - y).toFixed(2), hero: e === h });
        };
        for (const o of top.children) look(o, 'thing'); for (const o of zone?.children || []) look(o, 'fixed'); for (const o of wild?.children || []) look(o, 'wild');
      };
      A.render(); top.onBeforeRender = was;
    }
    return out;
  }, spots);
  for (const q of R) all.push({ zone: id, ...q });
  if (shots) for (const [i, s] of spots.entries()) if (R.some(q => q.where === s[0] && Math.abs(q.gap) > TOO && Math.hypot(q.x - s[1], q.z - s[2]) < 12)) { await g.p.evaluate(([x, z]) => { const h = __ad.G.hero; h.x = x; h.z = z; }, s.slice(1)); await g.settle(2500); await g.shot('third', 0.6, 0.3, 0.5); await g.p.screenshot({ path: path.join(shots, `${id}-${i}.png`) }); }
}
await g.close();
if (a.includes('--camera')) { console.log(`${ids.length} zones, ${cam.n} views: the camera under the ground ${cam.under}, land between it and the hero ${cam.hid} (rock that thins out: ${cam.rock}), pressed against him ${cam.tight}, ${g.bad()} errors on the page`); for (const w of cam.worst.slice(0, 20)) console.log('  ', w.join(' ')); process.exit(cam.under || cam.hid || g.bad() ? 1 : 0); }
const by = {}; for (const q of all) { const t = by[(q.hero ? 'hero' : q.kind) + ' ' + (q.kind === 'thing' || q.kind === 'fixed' ? q.m : '')] ||= { n: 0, bad: 0, w: null }, off = q.low == null ? Math.abs(q.gap) : Math.max(q.low, 0, -q.gap - 0); t.n++; if (off > TOO) { t.bad++; if (!t.w || off > t.w[0]) t.w = [off, q]; } }
let bad = 0; for (const [k, t] of Object.entries(by).sort()) { bad += t.bad; if (t.bad || a.includes('--list')) console.log(t.bad ? 'BAD' : 'ok ', k.padEnd(34), `${t.bad} of ${t.n}`, t.w ? JSON.stringify(t.w[1]) : ''); }
console.log(`${ids.length} zones, ${all.length} figures and things looked at, ${bad} off the ground, ${g.bad()} errors on the page`); process.exitCode = bad || g.bad() ? 1 : 0;
