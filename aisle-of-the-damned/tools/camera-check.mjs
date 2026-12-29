// The three cameras in the real game, with a real mouse and keyboard.
//   node tools/camera-check.mjs [--at town,furrowfield,dungeon,shop,doors,walls] [--perf]
// In the town, a field, a dungeon and a shop, in classic, third and first person: no page errors, the hero in the picture (in
// first person its hands), a live portrait, the pointer finds the ground it is over, Alt turns the camera and the hero
// walks the way it looks; V goes round the modes; a right click attacks what is under it, in every lens; a left click on the
// chest of a townsman, a door or another player is for them; no browser menu over the panels; at the doors of a dungeon the hero stays in view,
// and nothing drawn covers him there (doors: his pixels are counted);
// walls: hard against the walls of two dungeons, of the houses of a field and of the town, with and without "always mouse look": he is seen
// standing with his back to one and turning there, the camera is never in the wall as drawn, and the view tilts slowly or not at all.
// --perf: also the time of a frame.
import { open, sleep } from './cam-page.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const S = await open({ size: '1280x720' }), { p } = S; let bad = 0, n = 0; p.on('console', m => { if (m.text().startsWith('(kept in')) console.log(m.text()); }); const ok = (c, name, more = '') => { n++; if (!c) { bad++; console.log('FAIL', name, more); } };
const turnBy = async px => { const y0 = await p.evaluate(() => __ad.rig.yaw); await p.mouse.move(560, 300); await p.keyboard.down('Alt'); await p.mouse.move(560 + px / 2, 300); await p.mouse.move(560 + px, 300); await p.keyboard.up('Alt'); return p.evaluate(y0 => Math.atan2(Math.sin(__ad.rig.yaw - y0), Math.cos(__ad.rig.yaw - y0)), y0); };
for (const where of opt('at', 'town,furrowfield,dungeon,shop,doors,walls').split(',')) {
  if (where === 'doors') {      // drawn once with the hero and once without: what differs is what one sees of him
    for (const id of ['dun_freezer_aisle', 'dun_root_cellar', 'dun_ember_warehouse', 'dun_lost_and_found']) {
      await S.go('dungeon:' + id); const out = await p.evaluate(() => {
        const A = __ad, G = A.G, h = G.hero, gl = A.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), out = [], o = A.heroObj(), draw = to => { A.env.render(0, h); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, to); }; let n = 0; G.world.ents = G.world.ents.filter(e => e.team === h.team);
        A.env.S.cave.gates.doors.forEach((d, k) => { for (const s of [-5.2, -4.6, -3.9, -1, 1, 3.9, 4.6, 5.2]) for (const turn of [0, Math.PI]) { const x = d.x + Math.sin(d.rot) * s, z = d.z + Math.cos(d.rot) * s; if (!G.world.canStand(x, z)) continue; h.x = x; h.z = z; A.camMode('third', d.rot + turn, 0.3); for (let i = 0; i < 20; i++) A.step(33); if (A.fp.hiding) continue; n++; draw(a); o.visible = false; draw(b); o.visible = true; let px = 0; for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) px++; if (px < 100) out.push([k, s, turn ? 1 : 0, px].join('/')); } }); return { n, out };
      }); ok(out.n > 20 && !out.out.length, id, `the hero is covered at ${out.out.length} of ${out.n}: ${out.out.slice(0, 6).join(' ')}`);
    } continue;
  }
  if (where === 'walls') {
    for (const place of ['dungeon:dun_root_cellar', 'dungeon:dun_fungal_deeps', 'furrowfield', 'town']) {
      await S.go(place); const all = await p.evaluate(async () => {
        const A = __ad, G = A.G, h = G.hero, rig = A.rig, cam = A.cam, o = A.heroObj(), gl = A.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), can = (x, z) => G.world.canStand(x, z), solid = A.env.S.cave?.solid, V = cam.position.clone(), out = {};
        if (!window.__lk) { window.__lk = { v: null }; Object.defineProperty(document, 'pointerLockElement', { get: () => __lk.v, configurable: true }); document.exitPointerLock = () => {}; }      // (a pointer taken, without the browser's say)
        G.world.ents = G.world.ents.filter(e => e.team === h.team); let seed = 12345; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, f = G.floor, spots = [], hx = h.x, hz = h.z, boxes = G.mode === 'field' ? G.zone.boxes.filter(b => !b.low) : [];
        for (let k = 0; k < 60000 && spots.length < 8; k++) {
          let x = hx + (R() - 0.5) * 120, z = hz + (R() - 0.5) * 120; if (f) { x = f.ox + R() * f.w * f.cell; z = f.oz + R() * f.h * f.cell; } else if (boxes.length) { const b = boxes[Math.floor(R() * boxes.length)], q = R() * 7; x = b.x + Math.sin(q) * 12; z = b.z + Math.cos(q) * 12; }
          if (!can(x, z)) continue; const q = R() * Math.PI * 2; let d = 0, nx = 0, nz = 0; while (d < 9 && can(x + Math.sin(q) * (d + 0.05), z + Math.cos(q) * (d + 0.05))) d += 0.05; if (d >= 9) continue; x += Math.sin(q) * d; z += Math.cos(q) * d; if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 6)) continue;
          for (let i = 0; i < 24; i++) { const c = i * Math.PI / 12; if (!can(x + Math.sin(c) * 0.5, z + Math.cos(c) * 0.5)) { nx += Math.sin(c); nz += Math.cos(c); } } const n = Math.atan2(nx, nz); if (Math.hypot(nx, nz) < 2 || rig.clear(x, 1.7, z, x + Math.sin(n) * 2.5, 1.7, z + Math.cos(n) * 2.5) > 0.6) continue; spots.push({ x, z, n });      // n: the way into the wall
        }
        const seen = () => { const draw = to => { A.env.render(0, h); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, to); }; draw(a); o.visible = false; draw(b); o.visible = true; let px = 0; for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) px++; return px; };
        const cross = G.cross, tried = new Set(); G.cross = to => { tried.add(to); return { ok: false }; };      // along the wall of a gate it would walk out of the place (js/crossing.js)
        for (const lock of [false, true]) {
          __lk.v = lock ? document.querySelector('#view') : null; document.dispatchEvent(new Event('pointerlockchange')); const r = out[lock ? 'mouse look' : 'free'] = { spots: spots.length, frames: 0, lost: [], off: [], inWall: 0, tilt: 0, spin: 0 };
          for (const [j, w] of spots.entries()) for (const [run, len] of [['stand', 40], ['turn', 180], ['strafe', 120], ['along', 160]]) {
            h.x = w.x; h.z = w.z; G.moveTo = null; o.position.set(h.x, o.position.y, h.z); const side = run === 'strafe' ? 1 : run === 'along' ? -1 : 0; A.camMode('third', w.n + (run === 'along' ? Math.PI / 2 : 0), 0.3); let was = null;
            for (let i = -60; i < len; i++) {
              if (run === 'turn' && i >= 0) rig.look(-Math.PI / 90, 0); G.input.dx = side && i >= 0 ? side * Math.cos(w.n) + 0.3 * Math.sin(w.n) : 0; G.input.dz = side && i >= 0 ? -side * Math.sin(w.n) + 0.3 * Math.cos(w.n) : 0; h.hp = h.maxHp; G.step(1 / 60); A.step(0); if (i < 0) continue;
              r.frames++; cam.getWorldDirection(V); const t = Math.asin(V.y), y = Math.atan2(V.x, V.z); if (was) { r.tilt = Math.max(r.tilt, Math.abs(t - was[0])); const e = Math.atan2(Math.sin(y - was[1]), Math.cos(y - was[1])) - (run === 'turn' ? Math.PI / 90 : 0); r.spin = Math.max(r.spin, Math.abs(e)); } was = [t, y];
              if (A.fp.hiding) r.lost.push([run, j, i].join('/')); if (solid?.(cam.position.x, cam.position.y, cam.position.z)) r.inWall++;
              if (run === 'stand' && i === len - 1 || run !== 'stand' && i % 60 === 59) { const px = seen(); if (px < 300) r.off.push([run, j, i, px].join('/')); }
            }
          }
        }
        G.input.dx = G.input.dz = 0; __lk.v = null; document.dispatchEvent(new Event('pointerlockchange')); G.cross = cross; if (tried.size) console.info('(kept in: a run along the wall came to the road to ' + [...tried] + ')'); return out;
      });
      for (const [k, r] of Object.entries(all)) {
        const at = `${place} ${k}:`; if (opt('say', false)) console.log(at, JSON.stringify({ ...r, lost: r.lost.length, off: r.off })); ok(r.spots > 5, at, 'walls found: ' + r.spots);
        ok(!r.lost.length, at, `the hero is gone for ${r.lost.length} of ${r.frames} frames: ${r.lost.slice(0, 4).join(' ')}`); ok(!r.off.length, at, 'hardly a pixel of him: ' + r.off.slice(0, 6).join(' '));
        ok(r.inWall < r.frames * 0.005, at, `the camera is in the wall for ${r.inWall} of ${r.frames} frames`); ok(r.tilt < 0.04, at, `the view tilts by ${r.tilt.toFixed(3)} in a frame`); ok(r.spin < 0.06, at, `the view turns by itself by ${r.spin.toFixed(3)} in a frame`);
      }
    } continue;
  }
  await S.go(where === 'dungeon' ? 'dungeon:dun_root_cellar' : where); const perf = {};
  for (const m of ['classic', 'third', 'first']) {
    const at = `${where} ${m}:`, inside = where === 'shop'; perf[m] = (await S.shot(m, m === 'classic' ? null : 0.785, undefined, 0.3)).ms;
    const r = await p.evaluate(async inside => {
      const A = __ad, h = A.G.hero, [sx, sy, on] = A.project(h.x, 1, h.z), ho = A.heroObj(), out = { lens: A.rig.lens, sx, sy, on, hands: A.fp.on && A.fp.count(), hiding: A.fp.hiding };
      // the ground under three points of the picture, and back
      out.trip = 0; for (const [x, y] of [[640, 520], [420, 480], [860, 560]]) { const g = A.groundAt(x, y); if (!g) { out.trip = 99; continue; } const [bx, by] = A.project(g.x, 0, g.z); out.trip = Math.max(out.trip, Math.hypot(bx - x, by - y)); }
      // the portrait: is there a face in it?
      const c = document.querySelector('#me .portrait canvas'); if (c) { const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); let solid = 0; for (let i = 0; i < x.length; i += 64) { if (x[i + 3] > 200) solid++; seen.add((x[i] >> 4) + ',' + (x[i + 1] >> 4) + ',' + (x[i + 2] >> 4)); } out.face = [solid, seen.size]; }
      return out;
    }, inside);
    ok(r.lens === (inside ? 'classic' : m), at, 'lens is ' + r.lens); if (r.lens === 'first') ok(r.hands > 0, at, 'no hands'); else ok(r.on && r.sx > 200 && r.sx < 1080 && r.sy > 100 && r.sy < 700, at, `hero at ${r.sx | 0}, ${r.sy | 0}`);
    ok(r.trip < 1, at, 'ground round trip off by ' + r.trip + ' px'); ok(r.face && r.face[1] > 12, at, 'portrait blank ' + r.face);
    const t = await turnBy(160); if (inside) ok(Math.abs(t) < 1e-6, at, 'a shop turned'); else { ok(t < -0.4, at, 'Alt turned it by ' + t);
      const w = await p.evaluate(async () => { const A = __ad, h = A.G.hero; A.render(); A.freeze(false); const x = h.x, z = h.z; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' })); await new Promise(r => setTimeout(r, 450)); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW' })); A.freeze(true); const [fx, fz] = A.rig.heading, l = Math.hypot(h.x - x, h.z - z); return [l, l ? ((h.x - x) * fx + (h.z - z) * fz) / l : 0]; });
      ok(w[0] < 0.2 || w[1] > 0.6, at, `W went ${w}`); }
  }
  if (opt('perf', false)) console.log(where, JSON.stringify(perf), 'third x' + (perf.third / perf.classic).toFixed(2), 'first x' + (perf.first / perf.classic).toFixed(2));
  if (where === 'town') {
    // V, with the real key: round once
    const seen = []; for (let i = 0; i < 3; i++) { await p.keyboard.press('v'); await sleep(60); seen.push(await p.evaluate(() => { __ad.render(); return __ad.rig.mode; })); } ok(seen.join() === 'third,first,classic', 'V', seen.join());
    // the wheel: from behind into the eyes and out
    await p.evaluate(() => __ad.camMode('third', 0.785)); await p.mouse.move(640, 300); for (let i = 0; i < 12; i++) await p.mouse.wheel(0, -100); ok(await p.evaluate(() => __ad.rig.mode) === 'first', 'wheel in'); await p.mouse.wheel(0, 100); await sleep(50); ok(await p.evaluate(() => __ad.rig.mode) === 'third', 'wheel out');
    // the browser's own menu: never over the panels, wherever a drag ends; a right click on the bag and in the chat keeps its use
    await p.evaluate(() => { __ad.camMode('third', 0.785); __ad.G.selectTarget(null); window.__menu = []; addEventListener('contextmenu', e => setTimeout(() => __menu.push(e.defaultPrevented)), true); }); const menu = async () => { await sleep(60); return p.evaluate(() => __menu.splice(0).join()); };
    for (const q of ['#tracker', '#compass', '#view']) { const b = await p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.4]; }, q); for (const drag of [true, false]) { await p.mouse.move(700, 300); if (drag) { await p.mouse.down({ button: 'right' }); await p.mouse.move(760, 300); } await p.mouse.move(...b, { steps: 3 }); if (!drag) await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' }); const g = await menu(); ok(g === 'true', q, `browser menu after a ${drag ? 'drag' : 'click'}: ${g}`); } }
    await p.evaluate(() => { __ad.G.pending = __ad.G.moveTo = null; }); const chat = await p.$('#chatin'); if (chat) { await sleep(400); await chat.click({ button: 'right', force: true }).catch(() => {}); const g = await menu(); ok(g !== 'true', 'chat', 'its own menu is gone'); await p.evaluate(() => document.activeElement?.blur()); }
    await p.keyboard.press('b'); await sleep(120); await p.evaluate(() => __ad.render()); const slot = await p.evaluate(() => { const i = __ad.G.char.bag.slots.findIndex(Boolean), d = [...document.querySelectorAll('#panel-bag *')].find(d => d.oncontextmenu && d.offsetParent); if (i < 0 || !d) return null; const r = d.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, i, p: JSON.stringify(__ad.G.char.bag.slots.map(s => s?.protected ?? s?.locked ?? null)), all: JSON.stringify(__ad.G.char) }; });
    if (slot) { await p.mouse.click(slot.x, slot.y, { button: 'right' }); await sleep(60); ok(await p.evaluate(a => JSON.stringify(__ad.G.char) !== a, slot.all), 'bag', 'a right click on an item did nothing'); ok(await menu() === 'true', 'bag', 'browser menu');
      const was = await p.evaluate(() => JSON.stringify(__ad.G.char)); await p.mouse.move(640, 330); await p.mouse.down({ button: 'right' }); await p.mouse.move(600, 330); await p.mouse.move(slot.x, slot.y, { steps: 3 }); await p.mouse.up({ button: 'right' }); await sleep(60); ok(await p.evaluate(a => JSON.stringify(__ad.G.char) === a, was), 'bag', 'a camera drag that ended on it was a right click'); await menu(); } else ok(false, 'bag', 'no item to right click'); await p.evaluate(() => { __ad.closeModals(); }); await p.keyboard.press('b'); await sleep(60);
    // the same press, ending over the chat field, on a slot of the bag and on a panel, in every mode, quick and slow: no menu, and the slot never hears of it. A right click that begins in the field keeps its menu, right after it too
    await p.keyboard.press('b'); await sleep(120); for (const m of ['classic', 'third', 'first']) {
      await p.evaluate(m => { __ad.camMode(m, m === 'classic' ? undefined : 0.785); __ad.G.selectTarget(null); for (let i = 0; i < 3; i++) __ad.render(); }, m); await menu();
      const ends = await p.evaluate(() => { const at = d => { const r = d?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }; return { chat: at(document.querySelector('#chatin')), slot: at([...document.querySelectorAll('#panel-bag *')].find(d => d.oncontextmenu && d.offsetParent)), tracker: at(document.querySelector('#tracker')) }; });
      for (const [k, q] of Object.entries(ends)) { if (!q) { ok(false, m, 'no ' + k); continue; } for (const slow of [0, 500]) { const was = await p.evaluate(() => JSON.stringify(__ad.G.char.bag)); await p.mouse.move(560, 300); await p.mouse.down({ button: 'right' }); await sleep(slow); await p.mouse.move(...q, { steps: 4 }); await p.mouse.up({ button: 'right' }); const g = await menu(); ok(g === 'true', m, `browser menu for a press on the world that ended on ${k}: ${g}`); ok(await p.evaluate(a => JSON.stringify(__ad.G.char.bag) === a, was), m, 'it was a right click on ' + k); } }
      if (ends.chat) { await p.mouse.click(...ends.chat, { button: 'right' }); const g = await menu(); ok(g === 'false', m, 'the menu of the chat field is gone: ' + g); await p.evaluate(() => document.activeElement?.blur()); }
    } await p.evaluate(() => __ad.closeModals()); await p.keyboard.press('b'); await sleep(60);
    // a real click at the height of the chest, on each kind of thing there is in a town, and on another player (left: his menu; right, in open PvP: an attack)
    for (const m of ['classic', 'third', 'first']) {
      const goals = await p.evaluate(m => { const A = __ad, G = A.G, h = G.hero, out = [], had = {}; A.closeModals(); for (const o of G.interactables()) { if (o.kind === 'fish' || (had[o.kind] || 0) >= 2) continue; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = o.x + Math.sin(a) * 3, z = o.z + Math.cos(a) * 3; if (!G.world.canStand(x, z)) continue; h.x = x; h.z = z; if (G.interactables().some(q => q.id !== o.id && Math.hypot(q.x - x, q.z - z) < 8 && ((q.x - x) * Math.sin(a) + (q.z - z) * Math.cos(a)) > -3.2 && Math.abs((q.x - x) * Math.cos(a) - (q.z - z) * Math.sin(a)) < 2.4)) continue; A.camMode(m, m === 'classic' ? undefined : a, 0.05); A.render(); if (m !== 'classic' && A.walled(o.x, 1.3, o.z)) continue; had[o.kind] = (had[o.kind] || 0) + 1; out.push({ id: o.id, kind: o.kind, x, z, a }); break; } } return out; }, m); let clicked = 0;
      ok(goals.length > 8, m, 'things to click: ' + goals.length);
      for (const o of goals) {
        const q = await p.evaluate(({ o, m }) => { const A = __ad, G = A.G; G.hero.x = o.x; G.hero.z = o.z; A.camMode(m, m === 'classic' ? undefined : o.a, 0.05); G.pending = G.moveTo = null; G.selectTarget(null); G.others = []; for (let i = 0; i < 12; i++) A.render(); const t = G.interactables().find(t => t.id === o.id); if (!t) return null; const [x, y] = A.project(t.x, m === 'classic' ? 0.6 : 1.3, t.z); return document.elementFromPoint(x, y)?.id === 'view' ? { x, y } : null; }, { o, m }); if (!q) continue;
        await p.mouse.click(q.x, q.y); clicked++; const r = await p.evaluate(() => { const g = __ad.G.pending?.interact; __ad.closeModals(); __ad.G.pending = __ad.G.moveTo = null; return g; }); ok(r === o.id, m, `a click on ${o.kind} ${o.id} got ${r}`);
      }
      ok(clicked > 6, m, 'only ' + clicked + ' clicks'); 
      const by = goals.find(o => o.kind === 'giver' || o.kind === 'story'); if (m !== 'classic' && by) { const r = await p.evaluate(({ o, m }) => { const A = __ad, G = A.G, h = G.hero; h.x = o.x - Math.sin(o.a) * 1.6; h.z = o.z - Math.cos(o.a) * 1.6; A.camMode(m, o.a, 0.05); for (let i = 0; i < 6; i++) A.render(); const t = G.interactables().find(t => t.id === o.id), [x, y] = A.project(t.x, 1.3, t.z), g = A.whatIsAt(x, y)?.use; return g?.id ?? `nothing at ${x | 0}, ${y | 0}, wall ${A.walled(t.x, 1.1, t.z)}`; }, { o: by, m }); ok(r === by.id, m, `${by.id} from close by got ${r}`); }
      for (const real of [true, false]) {
        const q = await p.evaluate(({ m, real }) => { const A = __ad, G = A.G, h = G.hero; A.closeModals(); G.hero.x = 0; G.hero.z = 30; for (let r = 0; !G.world.canStand(h.x, h.z) && r < 40; r++) h.z++; A.camMode(m, m === 'classic' ? undefined : 0, 0.05); const old = G.interactables; window.__old = old; G.interactables = () => []; G.others = [{ id: 'peer1', name: 'Pat', cls: 'butcher', race: 'hearthfolk', real, zone: G.zoneId, x: h.x + 0.6, z: h.z - 3, face: 0, level: 9 }]; for (let i = 0; i < 6; i++) A.render(); const [x, y] = A.project(h.x + 0.6, 1.3, h.z - 3); return { x, y, on: Object.keys(A.whatIsAt(x, y) || {}).join() }; }, { m, real });
        await p.mouse.click(q.x, q.y); await sleep(40); if (real) { ok(await p.evaluate(() => document.querySelector('#pmenu').hidden && __ad.G.picked?.id === 'peer1'), m, 'a left click on a player only selects'); await p.mouse.click(q.x, q.y, { button: 'right' }); await sleep(60); } const r = await p.evaluate(() => ({ menu: !document.querySelector('#pmenu').hidden, party: !document.querySelector('#panel-party')?.classList.contains('hidden') })); ok(q.on === 'peer' && (real ? r.menu : r.party), m, `a click on another player (${real}): ${q.on} ${JSON.stringify(r)}`); await p.keyboard.press('Escape'); await p.evaluate(() => { __ad.closeModals(); __ad.G.interactables = __old; __ad.G.pending = __ad.G.moveTo = null; });
      }
      await p.evaluate(() => { __ad.G.others = []; __ad.render(); });
    }
  }
  if (where === 'dungeon') {
    // both ways through every door, and hard against the wall beside it: the hero is there to be seen
    const out = await p.evaluate(() => { const A = __ad, h = A.G.hero, f = A.G.floor, out = []; let n = 0; A.G.world.ents = A.G.world.ents.filter(e => e.team === h.team); for (const d of A.env.S.cave.gates.doors) for (const [s, w] of [[-7, 0], [-4, 0], [-1, 0], [1, 0], [4, 0], [7, 0], [-3, 1], [3, 1], [-3, -1], [3, -1]]) for (const turn of [0, Math.PI]) { let x = d.x + Math.sin(d.rot) * s, z = d.z + Math.cos(d.rot) * s; if (!A.G.world.canStand(x, z)) continue; for (let i = 0; w && i < 60 && A.G.world.canStand(x + Math.cos(d.rot) * w * 0.1, z - Math.sin(d.rot) * w * 0.1); i++) { x += Math.cos(d.rot) * w * 0.1; z -= Math.sin(d.rot) * w * 0.1; } h.x = x; h.z = z; for (const yaw of w ? [d.rot + turn, d.rot + turn + Math.PI / 2] : [d.rot + turn]) { A.camMode('third', yaw, 0.3); for (let i = 0; i < 6; i++) A.step(33); /* after a jump the camera needs a moment to find room */ A.render(); n++; const [sx, sy, on] = A.project(h.x, 1.7, h.z); if (!on || sx < 200 || sx > 1080 || sy < 100 || sy > 715 || A.fp.hiding) out.push([s, w, turn, sx | 0, sy | 0, +A.rig.reach.toFixed(2), A.fp.hiding].join('/')); } } return { n, out }; }); ok(out.n > 8 && !out.out.length, 'doors', `the hero is gone at ${out.out.length} of ${out.n}: ${out.out.slice(0, 6).join(' ')}`);
  }
  if (where === 'furrowfield') for (const m of ['classic', 'third', 'first']) {
    const e = await p.evaluate(m => { const A = __ad, h = A.G.hero; A.heal(); A.G.selectTarget(null); h.autoTarget = null; let e = null, bd = 1e9; for (const o of A.G.world.ents) { if (!o.alive || o.team === h.team || o.kind !== 'monster') continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; e = o; } } h.x = e.x; h.z = e.z + 6; A.camMode(m, m === 'classic' ? undefined : 0, 0.1); A.render(); const [x, y] = A.project(e.x, 0.6 * (e.scale || 1), e.z); return { id: e.id, x, y }; }, m);
    const got = () => p.evaluate(() => ({ t: __ad.G.target?.id ?? null, a: __ad.G.hero.autoTarget ?? null })); await p.mouse.move(e.x, e.y);
    await p.mouse.click(e.x, e.y); let g = await got(); ok(g.t === e.id && g.a == null, m, `left click selects: ${JSON.stringify(g)} for ${e.id}`); await p.evaluate(() => __ad.G.selectTarget(null));
    await p.mouse.click(e.x, e.y, { button: 'right' }); await sleep(30); g = await got(); ok(g.t === e.id, m, `right click attacks: ${JSON.stringify(g)} for ${e.id}`);
    if (m === 'classic') continue;
    await p.evaluate(() => { __ad.G.selectTarget(null); __ad.render(); }); const y0 = await p.evaluate(() => __ad.rig.yaw); await p.mouse.move(e.x, e.y); await p.mouse.down({ button: 'right' }); await p.mouse.move(e.x + 40, e.y); await p.mouse.move(e.x + 90, e.y); await p.mouse.up({ button: 'right' }); g = await got(); ok(g.t === null, m, 'a right drag attacked'); ok(await p.evaluate(y => Math.abs(__ad.rig.yaw - y) > 0.2, y0), m, 'a right drag did not turn');
    // a player who may be attacked, by the chest (a stand-in for the field session, which wants a server)
    const v = await p.evaluate(m => { const A = __ad, G = A.G, h = G.hero; G.selectTarget(null); const e = G.world.ents; window.__ents = e; G.world.ents = e.filter(o => o === h); A.camMode(m, 0, 0.05); G.others = [{ id: 'rival', name: 'Rival', cls: 'butcher', race: 'hearthfolk', real: true, zone: G.zoneId, x: h.x, z: h.z - 3, face: 0, level: 9 }]; for (let i = 0; i < 6; i++) A.render(); window.__hit = null; window.__pvp = G.pvp; G.pvp = { range: 6, fieldPeers: () => G.others, hasOpponent: () => false, attack: o => (__hit = o.id) }; A.session({ dangerous: true, tick() {}, stop() {} }); const [x, y] = A.project(h.x, 1.3, h.z - 3); return { x, y }; }, m);
    await p.mouse.click(v.x, v.y, { button: 'right' }); await sleep(30); ok(await p.evaluate(() => { const A = __ad, r = __hit; A.session(null); A.G.pvp = __pvp; A.G.others = []; A.G.world.ents = __ents; return r; }) === 'rival', m, 'a right click on a player did not attack');
  }
}
ok(S.bad() === 0, 'page errors', S.log.slice(0, 3).join(' | ').slice(0, 600)); console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks passed`); await S.close(); process.exit(bad ? 1 : 0);
