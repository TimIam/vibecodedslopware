#!/usr/bin/env node
// Swimming, looked at: the real game with the hero put in a river and moved along it by hand.
//   node tools/swim-shots.mjs [--out=dir] [--cls=] [--race=] [--zone=furrowfield] [--gfx=] [--phase=.5] [--mode=classic,third,first,close,side] [--do=crawl,tread,fight,cast,dead,wade,enter,exit,pet] [--sheet] [--size=1280x720]
//   --sheet: the stroke cycle, twelve pictures on one page, from the side and from above
import fs from 'node:fs'; import path from 'node:path';
import { open } from './cam-page.mjs';
const arg = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const out = path.resolve(arg.out || 'docs/shots/swim'); fs.mkdirSync(out, { recursive: true });
const cls = arg.cls || 'butcher', race = arg.race || 'hearthfolk', zone = arg.zone || 'furrowfield', phase = +(arg.phase ?? 0.5);
const T = await open({ size: arg.size || '1280x720', cls, race, gfx: arg.gfx || null });
const save = async (name, clip) => { const url = await T.p.evaluate(({ clip }) => { const A = window.__ad; A.renderer.getContext().finish(); return window.__shot || null; }, { clip }); void url; await T.p.screenshot({ path: path.join(out, name + '.png'), clip }); console.log('shot', path.join(out, name + '.png')); };
await T.go(zone); if (!arg.hud) await T.p.addStyleTag({ content: 'body > *:not(canvas):not(#labels):not(#sheet) { display: none !important }' });
await T.p.evaluate(() => { window.requestAnimationFrame = () => 0; });      // the page's own loop stands still, or it treads water while the picture is taken
const info = await T.p.evaluate(() => {
  const A = window.__ad, G = A.G, w = G.zone.water; let best = null; const score = (d, m) => -Math.abs(d - 4) - Math.hypot(m[0], m[1]) * 0.01;
  for (const r of w.rivers) for (let i = 1; i + 1 < r.pts.length; i++) { const p = r.pts[i], q = r.pts[i + 1], d = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], far = (w.bridges || []).every(b => Math.hypot(b.x - m[0], b.z - m[1]) > 14), dep = w.depth(m[0], m[1]); if (far && dep > 1.8 && (!best || score(dep, m) > score(best.dep, best.p))) best = { p: m, dir: Math.atan2(q[0] - p[0], q[1] - p[1]), dep, d }; }
  // the driver: where the hero is, frame by frame, with the fields the rules would set
  window.__swim = { x: best.p[0], z: best.p[1], dir: best.dir, v: 0, move: 0 };
  window.__run = async (n, o = {}) => {
    const s = window.__swim, h = G.hero, dt = 1 / 60; Object.assign(s, o);
    for (let i = 0; i < n; i++) {
      s.x += Math.sin(s.dir) * s.v * dt; s.z += Math.cos(s.dir) * s.v * dt; h.x = s.x; h.z = s.z; h.face = s.face ?? s.dir; h.moving = s.v > 0.1; h.move = { x: Math.sin(s.dir), y: Math.cos(s.dir) };
      for (const e of [h, ...G.world.ents.filter(e => e.ownerId === h.id)]) { if (e !== h) { e.x = s.x + Math.cos(s.dir) * 1.6 - Math.sin(s.dir) * 0.6; e.z = s.z - Math.sin(s.dir) * 1.6 - Math.cos(s.dir) * 0.6; e.face = h.face; } const d = w.depth(e.x, e.z); e.wet = Math.max(0, d); e.swimming = d > (e.swimming ? 0.8 : 1); }
      s.each?.(i); A.render(dt); if (i % 6 === 5) await new Promise(r => setTimeout(r, 0));
    }
    return { x: h.x, z: h.z, wet: h.wet, swimming: h.swimming, y: A.heroObj().position.y, sw: (({ items, ...r }) => r)(A.heroObj().userData.char.sw || {}) };
  };
  return best;
});
console.log(JSON.stringify(info));
const run = (n, o) => T.p.evaluate(({ n, o }) => { if (o?.js) (0, eval)(o.js); return window.__run(n, o); }, { n, o });
const cam = (m, yaw, pitch) => T.p.evaluate(({ m, yaw, pitch, phase }) => { const A = window.__ad; A.camMode(m, yaw, pitch); A.env.setClock?.(phase); }, { m, yaw, pitch, phase });
const back = () => T.p.evaluate(b => { const s = window.__swim; s.x = b.p[0] - Math.sin(b.dir) * 5; s.z = b.p[1] - Math.cos(b.dir) * 5; s.dir = b.dir; s.v = 0; s.each = null; window.__ad.G.hero.dead = false; window.__ad.G.hero.casting = null; window.__ad.heroObj().userData.char.force = null; }, info);
const V = { classic: () => cam('classic'), third: () => cam('third', info.dir + Math.PI, 0.3), first: () => cam('first', info.dir + Math.PI, 0.05), side: () => cam('third', info.dir + 1.5, 0.12), front: () => cam('third', info.dir - 0.5, 0.2) };
const DO = {
  crawl: async () => { await run(90, { v: 3.6 }); }, tread: async () => { await run(100, { v: 0 }); },
  fight: async () => { await run(60, { v: 0 }); await T.p.evaluate(() => { const h = window.__ad.heroObj().userData.char; h.startAttack(h.style.attack); }); await run(+(arg.at || 13)); },
  cast: async () => { await run(50, { v: 0 }); await T.p.evaluate(() => { const h = window.__ad.heroObj().userData.char; h.force = { cast: true }; }); await run(40); },
  pet: async () => { await run(60, { v: 3 }); },
  dead: async () => { await run(40, { v: 0 }); await T.p.evaluate(() => { window.__ad.G.hero.dead = true; }); await run(130); },
};
const name = `${cls}-${race}`;
if (arg.pet) console.log('pet', JSON.stringify(await T.p.evaluate(async () => { const { G } = window.__ad, F = await import('/aisle-of-the-damned/js/combat.js'); const h = G.hero; h.resource && (h.resource.value = h.resource.max); const o = F.useAbility(G.world, h, 'call_the_cart'); for (let i = 0; i < 200 && !G.pet(); i++) G.step(1 / 60); return { o, pet: G.pet()?.model || null }; })));
if (arg.sheet) {
  const [W, H] = [440, 330];
  for (const view of (typeof arg.sheet === 'string' ? arg.sheet : 'side,classic').split(',')) {
    await V[view](); await back(); await run(100, { v: 3.6 });
    await T.p.evaluate(({ W, H }) => { const c = document.createElement('canvas'); c.width = W * 4; c.height = H * 3; c.id = 'sheet'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'; document.body.appendChild(c); }, { W, H });
    for (let i = 0; i < 12; i++) await T.p.evaluate(async ({ i, W, H, view }) => {
      const A = window.__ad, c = A.heroObj().userData.char; c.force = { stroke: 4 + i / 12, swimW: 1, crawl: 1, speed: 3.6 }; await window.__run(i ? 5 : 30, { v: 3.6 }); 
      const src = A.renderer.domElement, x = document.getElementById('sheet').getContext('2d'), k = view === 'classic' ? 0.26 : 0.36, w = src.width * k, h = w * H / W; A.render(1e-4);
      x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2 + (view === 'classic' ? 0 : src.height * 0.06), w, h, (i % 4) * W, Math.floor(i / 4) * H, W, H); x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(`${i + 1}`, (i % 4) * W + 8, Math.floor(i / 4) * H + 20);
    }, { i, W, H, view });
    const url = await T.p.evaluate(() => { const c = document.getElementById('sheet'), u = c.toDataURL('image/png'); c.remove(); window.__ad.heroObj().userData.char.force = null; return u; });
    const f = path.join(out, `sheet-${name}-${view}.png`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('shot', f);
  }
}
if (arg.do) for (const view of (arg.mode || 'classic,third,first').split(',')) for (const act of (arg.do || 'crawl,tread').split(',')) {
  await V[view](); await back();
  if (DO[act]) await DO[act]();
  else {      // over the bank: in or out
    const bank = await T.p.evaluate(b => { const w = window.__ad.G.zone.water, side = b.dir + Math.PI / 2; let k = 0; while (w.depth(b.p[0] + Math.sin(side) * k, b.p[1] + Math.cos(side) * k) > 0 && k < 20) k += 0.1; return { x: b.p[0] + Math.sin(side) * k, z: b.p[1] + Math.cos(side) * k, side }; }, info);
    const at = d => ({ x: bank.x - Math.sin(bank.side) * d, z: bank.z - Math.cos(bank.side) * d });
    if (act === 'wade') await run(50, { ...at(-1.2), dir: bank.side + Math.PI, v: 2.1 });
    if (act === 'enter') { await run(20, { ...at(-1), dir: bank.side + Math.PI, v: 3.6 }); await run(+(arg.at || 22)); }
    if (act === 'exit') { await run(40, { ...at(2.6), dir: bank.side, v: 3.4 }); await run(+(arg.at || 20)); }
  }
  console.log(act, JSON.stringify(await run(0)));
  await save(`${name}-${view}-${act}${arg.tag ? '-' + arg.tag : ''}`);
}
console.log('errors', T.bad()); await T.close();
