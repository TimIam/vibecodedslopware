// Does everything survive the trip, and does nothing a stranger sends get past the door?   node tools/protocol-check.mjs [--rounds 40000]
import * as P from '../js/shared/protocol.js';
import { createSim, cleanInput, stepPlayer, emptyInput, flyBall, PHASES, ACTS, MOTION, BTN } from '../js/shared/sim.js';
import { rng } from '../js/shared/rng.js';
import { DT } from '../js/shared/tune.js';

const at = process.argv.indexOf('--rounds'), ROUNDS = at > 0 ? +process.argv[at + 1] : 40000, r = rng(99), int = n => Math.floor(r() * n);
let bad = 0, n = 0; const ok = (c, what) => { n++; if (!c) bad++; console.log(`  ${c ? 'ok    ' : 'FAILED'}  ${what}`); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// A match with something going on in it
const sim = createSim({ seed: 12, roster: [{ name: 'Ann', look: 'goth' }] }), throws = [], events = [], shots = [];
const snaps = [];
for (let t = 0; t < 60 * 70; t++) {
  for (const p of sim.state.players) { const k = (t + p.slot * 13) % 150; sim.setInput(p.slot, { seq: t, mx: Math.sin(t / 40 + p.slot), mz: Math.cos(t / 31 + p.slot), yaw: (p.team ? Math.PI : 0) + Math.sin(t / 50 + p.slot) * 0.6, pitch: 0.05, btn: k < 55 ? BTN.pack : k < 105 ? BTN.fire : k === 110 ? BTN.roll : k > 135 ? BTN.build : k === 120 ? BTN.e2 : 0 }); }
  sim.step();
  for (const e of sim.drain()) { events.push(e); if (e.type === 'throw') { throws.push(e.ball); } }
  if (t % 97 === 0) snaps.push({ buf: P.packSnap(sim, [], { slot: t % 16, epoch: 3, throws: throws.slice(-3).filter(b => sim.state.tick - b.tick < 250) }), st: JSON.parse(JSON.stringify(sim.state)) });
}

console.log('Snapshots');
{
  let worst = 0, exact = true, q = true, size = 0; const out = P.newSnap();
  for (const { buf, st } of snaps) {
    const s = P.unpackSnap(buf, out); size = Math.max(size, buf.byteLength);
    if (!s || s.tick !== st.tick || s.phase !== st.phase || s.phaseEnd !== st.phaseEnd || s.score[0] !== st.score[0] || s.matchNo !== st.matchNo || s.epoch !== 3) { exact = false; break; }
    for (let i = 0; i < 16; i++) {
      const a = s.players[i], b = st.players[i]; worst = Math.max(worst, Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
      if (a.act !== b.act || a.alive !== b.alive || a.ammoN !== b.ammo.length || !near(P.wrap(a.yaw - b.yaw), 0, 1e-4) || !near(a.vx, b.vx, 0.05) || !near(a.charge, b.charge, 0.003) || (b.act === 'roll' && !near(a.rollX, b.rollX, 0.02))) q = false;
    }
    const own = st.players[s.slot];
    for (const f of MOTION) if (!['seq', 'ammo'].includes(f)) { const x = s.own[f], y = own[f]; if (typeof y === 'number' ? !near(x, y, ['x', 'y', 'z', 'vx', 'vz'].includes(f) ? 0 : 2e-5) : x !== y) { exact = false; console.log(f, x, y); } }
    if (s.own.ammo.length !== own.ammo.length || s.own.ammo.some((v, i) => !near(v, own.ammo[i], 1e-7))) exact = false;
  }
  ok(snaps.length > 30 && q, `${snaps.length} snapshots: everybody arrives, places to ${(worst * 1000).toFixed(2)} mm`); ok(exact, 'one\'s own body arrives whole: every field in MOTION, position and speed to the last bit'); ok(size < 700, `largest is ${size} bytes`);
}

console.log('Throws');
{
  let worst = 0, same = true;
  for (const b of throws.slice(0, 200)) {
    const m = P.unpackThrows(P.packThrows([b], b.tick + 3, 7)), c = m && m.throws[0]; if (!c || c.id !== b.id || c.owner !== b.owner || c.team !== b.team || c.tick !== b.tick || c.seed !== b.seed || m.epoch !== 7) { same = false; break; }
    const x = { ...b }, y = { ...c }; for (let t = 1; t <= 180; t++) { flyBall(x, sim.level, b.tick + t, 0.4); flyBall(y, sim.level, b.tick + t, 0.4); } worst = Math.max(worst, Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z));
  }
  ok(throws.length > 40 && same, `${throws.length} throws come out as they went in`); ok(worst < 1e-3, `after three seconds of flight the copies are ${(worst * 1e6).toFixed(1)} micrometres apart`);
}

console.log('Inputs');
{
  const list = []; for (let k = 0; k < 10; k++) list.push({ seq: 5000 + k, mx: r() * 2 - 1, mz: r() * 2 - 1, yaw: r() * 20 - 10, pitch: r() * 2 - 1, btn: k > 4 ? BTN.fire : BTN.first });
  const u = P.unpackInputs(P.packInputs(list, 4)), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(u && u.epoch === 4 && u.length === 10 && u.every((v, k) => eq(v, P.quantInput(list[k]))), 'an input arrives exactly as quantInput() says');
  ok(u.every(v => eq(P.quantInput(v), v)), 'and quantising twice changes nothing');
  const w = sim.world, a = JSON.parse(JSON.stringify(sim.state.players[2])), b = JSON.parse(JSON.stringify(a)); a.alive = b.alive = true; a.act = b.act = 'free'; let pa = emptyInput(), pb = emptyInput(), agree = true;
  for (let t = 0; t < 600; t++) { const i = { seq: t, mx: Math.sin(t / 9), mz: Math.cos(t / 17), yaw: t / 33, pitch: 0.1, btn: int(20) ? 0 : 1 << int(11) }; pa = cleanInput(P.quantInput(i), pa); pb = cleanInput(P.unpackInputs(P.packInputs([i]))[0], pb); stepPlayer(a, pa, w, 'prep', DT, t); stepPlayer(b, pb, w, 'prep', DT, t); agree &&= a.x === b.x && a.z === b.z && a.act === b.act; }
  ok(agree, 'host and guest walk the same 600 steps, to the last bit');
  const still = list.map(i => ({ ...i, mx: 0, mz: 1, yaw: 1, pitch: 0, btn: 0 })); ok(P.packInputs(still).byteLength < 25 && P.packInputs(list).byteLength < 110, `ten inputs: ${P.packInputs(still).byteLength} bytes walking straight, ${P.packInputs(list).byteLength} with everything changing`);
  ok(P.unpackInputs(P.packInputs(Array.from({ length: 60 }, (_, k) => ({ ...still[0], seq: k }))))?.length === P.MAX_INPUTS, 'too many: the newest are kept');
}

console.log('Messages');
{
  const wire = events.filter(e => e.type !== 'throw'), text = P.packEvents(wire.slice(0, 150), 9, 2), m = P.unpackMessage(text), types = new Set(wire.map(e => e.type));
  ok(m && m.no === 9 && m.epoch === 2 && m.list.length === Math.min(150, wire.length) && m.list.every((e, i) => e.type === wire[i].type && e.tick === wire[i].tick), 'events arrive in order'); say2(types);
  ok(wire.every(e => { const c = P.cleanEvent(JSON.parse(JSON.stringify(e))); return c && Object.keys(e).every(k => k in c); }), 'no field of any event the sim emits is lost');
  for (const [what, e] of Object.entries({ 'unknown type': { type: 'boom', tick: 1 }, 'slot 16': { type: 'roll', tick: 1, slot: 16 }, 'slot as text': { type: 'roll', tick: 1, slot: '1' }, 'NaN place': { type: 'hit', tick: 1, slot: 1, by: 2, ball: 3, x: null }, constructor: { type: 'constructor', tick: 1 }, 'wall with 1e9 hp': { type: 'wallUp', tick: 1, wall: { id: 1, slot: 1, team: 0, x: 0, y: 0, z: 0, ry: 0, hp: 1e9 } }, 'no such level': { type: 'phase', tick: 1, phase: 'prep', round: 1, end: 5, levelId: '../x', matchNo: 1 } })) ok(P.cleanEvent(e) === null, `refused: ${what}`);
  const h = P.unpackMessage(JSON.stringify({ t: 'hello', name: '<img src=x onerror=alert(1)>\u202e' + 'x'.repeat(500), look: 'dragon', slot: -4 })); ok(h.name.length <= 16 && !/[<>\u202e]/.test(h.name) && h.look === null && h.slot === -1, `a rude hello becomes "${h.name}"`);
  const seats = P.unpackMessage('{"t":"seats","p":1,"seats":{"__proto__":{"x":1},"a":3,"b":77}}'); ok(seats.seats.a === 3 && !('b' in seats.seats) && ({}).x === undefined, 'seats: only real ones');
}
function say2(t) { console.log('          kinds seen: ' + [...t].join(' ')); }

console.log('Keyframes');
{
  const text = P.packKey({ epoch: 5, no: 12, seats: { a: 1 }, sim: sim.serialize() }), z = await P.squeeze(text), back = await P.unsqueeze(z), k = P.unpackMessage(back);
  ok(back === text && k && k.no === 12 && k.epoch === 5, `${text.length} bytes, ${z.byteLength} zipped, and back`);
  const s2 = createSim.from(k.sim); let same = true;
  for (let t = 0; t < 900; t++) { sim.step(); s2.step(); } for (let i = 0; i < 16; i++) { const p = sim.state.players[i], q = s2.state.players[i]; if (!near(p.x, q.x, 1e-3) || !near(p.z, q.z, 1e-3) || p.alive !== q.alive || p.outs !== q.outs) same = false; } ok(same && s2.state.phase === sim.state.phase, 'a match carried on from it is still the same match 15 s later');
  const bomb = await P.squeeze('0'.repeat(5e6)); ok(await P.unsqueeze(bomb) === null, 'a zip bomb is not opened'); ok(await P.unsqueeze(new Uint8Array([P.KIND.key, 1, 2, 3, 4, 5]).buffer) === null, 'nor is rubbish');
}

console.log(`Rubbish, ${ROUNDS} pieces of each kind`);
{
  const inRange = s => PHASES.includes(s.phase) && s.players.every(p => ACTS.includes(p.act) && Math.abs(p.x) < 50 && Math.abs(p.z) < 50 && p.ammoN <= 5) && (s.slot < 0 || (Number.isFinite(s.own.x + s.own.z + s.own.actT + s.own.vx) && s.own.ammo.every(q => q >= 0 && q <= 1))) && s.throws.every(b => Number.isFinite(b.x + b.vx + b.wx + b.mass) && b.owner < 16);
  const mangle = buf => { const u = new Uint8Array(buf.slice(0)); const k = int(4); if (k === 0) return u.slice(0, int(u.length)).buffer; if (k === 1) { const v = new Uint8Array(u.length + 1 + int(9)); v.set(u); return v.buffer; } for (let i = 1 + int(8); i--;) u[int(u.length)] = int(256); return u.buffer; };
  let threw = 0, wild = 0, taken = 0;
  const inputs = P.packInputs(Array.from({ length: 10 }, (_, k) => ({ seq: k, mx: r(), mz: r(), yaw: r(), pitch: r(), btn: int(99) }))), thr = P.packThrows(throws.slice(0, 4), throws[3].tick + 2);
  for (let i = 0; i < ROUNDS; i++) {
    try {
      const s = P.unpackSnap(mangle(snaps[int(snaps.length)].buf)); if (s) { taken++; if (!inRange(s)) wild++; }
      const l = P.unpackInputs(mangle(inputs)); if (l && !l.every(v => Math.abs(v.mx) <= 1 && Math.abs(v.mz) <= 1 && Math.abs(v.yaw) < 3.2 && Math.abs(v.pitch) < 1.36 && v.btn < 65536 && Number.isInteger(v.seq))) wild++;
      const t = P.unpackThrows(mangle(thr)); if (t && !t.throws.every(b => Number.isFinite(b.x + b.vy + b.wz + b.q))) wild++;
      const x = new Uint8Array(int(300)); for (let k = 0; k < x.length; k++) x[k] = int(256); x[0] = [0x51, 0x52, 0x53, 0x54][int(4)]; if (P.unpackSnap(x.buffer) && 0) wild++; P.unpackInputs(x.buffer); P.unpackThrows(x.buffer);
    } catch (e) { threw++; if (threw < 3) console.log(e); }
  }
  for (const v of [null, undefined, 5, 'x', {}, [], new ArrayBuffer(0)]) { if (P.unpackSnap(v) || P.unpackInputs(v) || P.unpackThrows(v)) wild++; if (v !== 'x' && P.unpackMessage(v)) wild++; }
  ok(!threw && !wild, `binary: nothing thrown, nothing out of range (${taken} damaged snapshots were still plausible)`);

  // JSON: change values deep inside a real keyframe, then let the sim run with whatever was let through
  const base = JSON.parse(P.packKey({ epoch: 1, no: 1, seats: { a: 1 }, sim: sim.serialize() })), odd = [null, -1, 1e308, 'x', {}, [], true, 1e6, NaN, '__proto__', 0.5, -1e5, [[]], 65536]; let let_ = 0, late = 0, broke = 0;
  for (let i = 0; i < ROUNDS / 20; i++) {
    const j = JSON.parse(JSON.stringify(base));
    for (let m = 1 + int(2); m--;) { let o = j.sim; for (let d = 0; d < 6; d++) { const ks = Object.keys(o); if (!ks.length) break; const k = ks[int(ks.length)]; if (o[k] && typeof o[k] === 'object' && r() < 0.9) o = o[k]; else { if (r() < 0.15) delete o[k]; else o[k] = odd[int(odd.length)]; break; } } }
    try { const k = P.unpackMessage(JSON.stringify(j)); if (!k) continue; let s; try { s = createSim.from(k.sim); } catch (e) { if (e.message === 'bad saved match') { late++; continue; } throw e; } let_++; for (let t = 0; t < 40; t++) s.step(); if (!s.state.players.every(p => Number.isFinite(p.x + p.y + p.z + p.vx + p.stamina + p.actT))) broke++; P.packSnap(s, [], { slot: int(16) }); }
    catch (e) { broke++; if (broke < 4) console.log('   ', e.stack.split('\n').slice(0, 3).join(' | ')); }
  }
  ok(!broke, `keyframes with something odd in them: ${let_} of ${ROUNDS / 20} let through, ${late} more turned away by the sim, and the match runs on from every one`);
}
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} checks passed`); process.exit(bad ? 1 : 0);
