// Plays whole online matches in Node: one host and fifteen guests, every one of them a real session.js, over a network that
// delays, jitters, drops and reorders. Virtual time, so four minutes of play take well under a minute.
//   node tools/session-check.mjs [--seconds 150] [--rtt 150] [--loss 5] [--jitter 25] [--seed 1] [--only online,migrate,join,hiccup,solo,browser] [--verbose]
import { createSession } from '../js/session.js';
import { rng } from '../js/shared/rng.js';
import { solveAim } from '../js/shared/physics.js';
import { lookFor, aimThrow, BTN } from '../js/shared/sim.js';
import { MATCH, TICK } from '../js/shared/tune.js';
import { LEVELS } from '../js/shared/levels/index.js';

const a = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const SECONDS = +(a.seconds || 150), RTT = +(a.rtt || 150), LOSS = +(a.loss ?? 5) / 100, JITTER = +(a.jitter ?? 25), SEED = +(a.seed || 1), only = a.only ? String(a.only).split(',') : null;
let bad = 0, checks = 0;
const ok = (c, what) => { checks++; if (!c) bad++; console.log(`  ${c ? 'ok    ' : 'FAILED'}  ${what}`); return c; };
const WHY = (x, y) => ['act', 'alive', 'lock', 'crouch', 'builds', 'x', 'y', 'z', 'vx', 'vz', 'actT', 'stamina', 'cool', 'rollBuf', 'charge'].filter(k => (typeof x[k] === 'number' ? Math.abs(x[k] - y[k]) > 1e-4 : x[k] !== y[k])).join(' ') + (x.ammo.length !== y.ammo.length ? ' ammo' : '');
const say = t => console.log('  ' + t);
process.on('unhandledRejection', e => { console.error('FAILED  unhandled:', e); process.exit(1); });

// ------------------------------------------------------------------------------------------------- a bad network
// The same face as net.js (on, sendTo, roster, hostId ...), one shared clock, a queue of parcels.
class Hub {
  constructor({ rtt = RTT, jitter = JITTER, loss = LOSS, seed = 1, findHost = 900 } = {}) { Object.assign(this, { rtt, jitter, loss, findHost }); this.dice = rng(seed); this.now = 0; this.heap = []; this.nets = new Map(); this.order = 0; this.hostId = null; this.bytes = new Map(); }
  at(t, fn) { const h = this.heap, e = { t, k: this.order++, fn }; h.push(e); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p].t < e.t || (h[p].t === e.t && h[p].k < e.k)) break; h[i] = h[p]; i = p; } h[i] = e; }
  pop() { const h = this.heap, top = h[0], e = h.pop(); if (h.length) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && (h[c + 1].t < h[c].t || (h[c + 1].t === h[c].t && h[c + 1].k < h[c].k))) c++; if (e.t < h[c].t || (e.t === h[c].t && e.k < h[c].k)) break; h[i] = h[c]; i = c; } h[i] = e; } return top; }
  run(until) { while (this.heap.length && this.heap[0].t <= until) { const e = this.pop(); this.now = Math.max(this.now, e.t); e.fn(); } this.now = until; }
  trip() { const r = this.dice(); return this.rtt / 2 - this.jitter / 2 + this.jitter * r + (this.dice() < 0.02 ? this.jitter * 2 * this.dice() : 0); }   // now and then a real straggler
  join(id, name, look) {
    const hub = this, handlers = {}, last = {};
    const net = {
      id, alive: true, state: 'entering', roster: [], name, look, lag: 0,
      get hostId() { return hub.hostId; }, get isHost() { return hub.hostId === id; }, get room() { return { id: 'room', code: null, private: false }; },
      on(k, f) { (handlers[k] ||= []).push(f); }, emit(k, ...x) { if (net.alive) for (const f of handlers[k] || []) f(...x); },
      linked: to => net.alive && !!net.lines?.has(to), links: () => [...net.lines], lines: new Set(), rtt: () => hub.rtt + hub.jitter * 0.4,
      sendTo(to, ch, data) {
        if (!net.alive || !net.lines.has(to)) return false;
        const size = (data.byteLength ?? data.length) + 65;                     // UDP, DTLS, SCTP
        const key = id + '>' + to; hub.bytes.set(key, (hub.bytes.get(key) || 0) + size);
        let d = hub.trip();
        if (ch === 'u') { if (hub.dice() < hub.loss) return true; }
        else {                                                                  // lost pieces are sent again, and everything behind them waits
          while (hub.dice() < hub.loss) d += hub.rtt + 60;
          d = Math.max(d, (last[to] || 0) - hub.now + 0.01); last[to] = hub.now + d;
        }
        const copy = typeof data === 'string' ? data : data.slice(0), from = net.lines;
        hub.at(hub.now + d, function post() { const o = hub.nets.get(to); if (o && o.stuck > hub.now) return hub.at(o.stuck, post);      // a page that is stuck reads its post later
          if (o && o.alive && o.lines.has(id) && net.lines === from) o.emit('message', id, ch, copy); });
        return true;
      },
      leave() { hub.gone(id, 'left'); },
    };
    this.nets.set(id, net);
    this.at(this.now + 5, () => {
      net.emit('room', net.room);
      if (!hub.hostId) hub.hostId = id;
      hub.rosters();
      net.emit('state', net.isHost ? 'online' : 'linking'); net.emit('host', { id: hub.hostId, isHost: net.isHost, previous: null });
      if (!net.isHost) hub.line(id, 200 + hub.dice() * 300);
    });
    return net;
  }
  rosters() { const l = [...this.nets.values()].filter(n => n.alive).map(n => ({ id: n.id, name: n.name, look: n.look })); for (const n of this.nets.values()) { n.roster = l; n.emit('roster', l); } }
  line(id, after) { const h = this.hostId; this.at(this.now + after, () => { const n = this.nets.get(id), o = this.nets.get(h); if (!n?.alive || !o?.alive || h !== this.hostId) return; n.lines.add(h); o.lines.add(id); n.emit('state', 'online'); n.emit('open', h); o.emit('open', id); }); }
  gone(id, why) {
    const n = this.nets.get(id); if (!n || !n.alive) return; n.alive = false; const wasHost = this.hostId === id;
    this.at(this.now + (why === 'left' ? this.rtt / 2 + 150 : 0), () => {
      for (const o of this.nets.values()) if (o.lines.delete(id)) { o.emit('close', id, why); if (wasHost) o.emit('state', 'lost'); }
      n.lines = new Set(); if (!wasHost) return this.rosters();
      this.hostId = null;
      this.at(this.now + this.findHost, () => {
        const next = [...this.nets.values()].find(o => o.alive); if (!next) return; this.hostId = next.id; this.rosters();
        for (const o of this.nets.values()) if (o.alive) { o.lines = new Set(); o.emit('host', { id: next.id, isHost: o === next, previous: id }); if (o !== next) this.line(o.id, 250 + this.dice() * 500); }
      });
    });
  }
}

// ------------------------------------------------------------------------------------------------- somebody at the controls
// Runs about, packs, builds, throws at people with some lead, and rolls when a ball comes close. Sees only what the session shows.
class Pilot {
  constructor(seed) { this.r = rng(seed); this.until = 0; this.mx = this.mz = 0; this.act = ''; this.t0 = 0; this.yaw = 0; this.pitch = 0; this.rollAt = -1e9; }
  pick(s, me, foes) {
    const w = s.side.world || s.side.sim?.world, seen = foes.filter(f => !w.ray(me.x, me.y + 1.6, me.z, f.x, f.y + 0.9, f.z)), l = seen.length ? seen : foes;
    return l.length ? l[Math.floor(this.r() * l.length)].slot : -1;
  }
  think(s, now) {
    const st = s.state, me = s.me >= 0 && s.view(s.me); if (!st || !me) return null;
    const r = this.r, live = st.phase === 'fight' || st.phase === 'whiteout', foes = st.players.filter(p => p.alive && p.team !== me.team);
    let btn = 0;
    if (now > this.until) {
      const k = r(); this.t0 = now; this.mx = r() * 2 - 1; this.mz = r() * 2 - 1; this.until = now + 400 + r() * 900; this.foe = this.pick(s, me, foes);
      this.act = !me.ammo.length || (st.phase === 'prep' && me.ammo.length < 4 && k < 0.6) ? 'pack' : live && k < 0.7 ? 'throw' : st.phase === 'prep' && me.builds && k < 0.8 ? 'build' : k < 0.85 ? 'crouch' : '';
      if (live) this.mz = Math.abs(me.z) > 8 ? 0.7 : Math.abs(me.z) < 3 ? -0.8 : this.mz * 0.4;       // close quarters
      if (this.act === 'pack') this.until = now + 500 + r() * 1800; if (this.act === 'build') this.until = now + 2300; if (this.act === 'throw') this.until = now + 1500;
      if (this.act === 'throw' && r() < 0.6) { this.mx = this.wasX || 0; this.mz *= 0.3; } this.wasX = this.mx;                  // most people keep going the same way for a while
    }
    const age = now - this.t0;
    if (this.act === 'pack') { btn |= BTN.pack; if (live && r() < 0.02) this.until = 0; }
    if (this.act === 'build') btn |= BTN.build;
    if (this.act === 'crouch') btn |= BTN.crouch;
    const foe = this.foe >= 0 && st.players[this.foe];
    if (foe && foe.alive) {
      const q = me.ammo[0] ?? 0.5, hand = aimThrow({ x: me.x, y: me.y, z: me.z, yaw: Math.atan2(foe.x - me.x, foe.z - me.z), pitch: 0, view: 0, act: 'windup' }, q, 1), v = s.view(this.foe), lag = (s.debug().ahead || 0) / TICK * 0.9;     // a good player leads by the lag as well
      if (this.act === 'throw' && age > 500 && (!this.aimed || (age > 690 && this.aimed < 2))) { const aim = solveAim(hand, { x: v.x + v.vx * lag, y: v.y + v.height * 0.6, z: v.z + v.vz * lag }, { x: v.vx * 0.8, y: 0, z: v.vz * 0.8 }, q, 1, LEVELS[st.levelId], st.tick); if (aim) { const l = lookFor({ ...me, view: 0 }, aim.yaw, aim.pitch, q, 1); this.yaw = l.yaw + (r() - 0.5) * 0.02; this.pitch = l.pitch + (r() - 0.5) * 0.01; } this.aimed = age > 690 ? 2 : 1; }
      if (this.act !== 'throw' || age <= 500) { this.yaw = Math.atan2(foe.x - me.x, foe.z - me.z); this.pitch = 0.02; }
    }
    if (this.act === 'throw') { if (age < 750) btn |= BTN.fire; } else this.aimed = 0;
    if (age > 900 && this.act === 'throw') { this.until = 0; this.aimed = 0; }
    for (const b of s.balls()) if (b.team !== me.team && live) {
      const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz), close = (dx * b.vx + dz * b.vz) / (Math.hypot(b.vx, b.vz) + 1e-6);
      if (d < 7 && close > 0 && Math.abs(dx * b.vz - dz * b.vx) / (Math.hypot(b.vx, b.vz) + 1e-6) < 1 && now - this.rollAt > 1300 && r() < 0.25) { this.rollAt = now; this.mx = r() < 0.5 ? -1 : 1; this.mz = 0; }
    }
    if (now - this.rollAt < 60) btn |= BTN.roll;
    if (r() < 0.001) btn |= BTN.e1;
    if (this.mz > 0.4 && Math.abs(this.mx) < 0.3) btn |= BTN.sprint;
    return { mx: this.mx, mz: this.mz, yaw: this.yaw, pitch: this.pitch, btn };
  }
}

// ------------------------------------------------------------------------------------------------- one browser
class Seat {
  constructor(hub, k, opts = {}) {
    this.hub = hub; this.id = 'p' + k; this.k = k; this.skew = 1000 + k * 7919; this.drift = 1 + ((k * 37 % 11) - 5) * 1e-5; this.pilot = new Pilot(hub.seed * 100 + k); this.fps = [60, 144, 60, 30, 75, 60, 120, 45][k % 8]; this.events = []; this.count = {}; this.touch = new Map(); this.hits = []; this.fixes = []; this.jumps = []; this.next = 0; this.opts = opts;
  }
  async start() {
    this.net = this.hub.join(this.id, 'Tester ' + this.k, 'goalie');
    this.s = await createSession({ mode: 'online', name: 'Tester ' + this.k, look: 'goalie', net: this.net, clock: () => this.hub.now * this.drift + this.skew, manual: true, seed: this.hub.seed, level: this.opts.level, bots: this.opts.bots });
    this.s.on('event', e => { this.count[e.type] = (this.count[e.type] || 0) + 1; this.events.push(e); if (this.events.length > 400) this.events.shift(); if (e.type === 'phase' && e.phase === 'prep') this.spawnAt = this.hub.now; this.onEvent?.(e); });
    this.s.on('close', w => { this.closed = w; });
    this.next = this.hub.now + this.hub.dice() * 16; return this;
  }
  frame() {
    const s = this.s, now = this.hub.now;
    const i = this.idle ? { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0 } : this.pilot.think(s, now); if (i) s.sendInput(i);
    s.update(0);
    const side = s.side;
    if (side && !s.isHost && !side.probe) side.probe = (kind, d) => { if (kind === 'touch') { this.touch.set(d.id, d); } else if (kind === 'hit') this.hits.push({ ...d, seen: this.touch.get(d.id) }); else if (kind === 'fix') { if (d.reborn) return; if (d.d < 2 && d.alive) this.fixes.push(d.d); if (a.verbose && d.d > 0.3 && d.d < 2) (this.big ||= []).push([d.tick, d.d.toFixed(2), d.act]); } else if (kind === 'wrong') { if (a.verbose && d.h) { const w = WHY(d.h, d.own); (this.why ||= {})[w] = (this.why[w] || 0) + 1; } } };
    if (!s.state) return;
    // what the picture does: how far does anybody's body move in one frame?
    for (let k = 0; k < 16; k++) {
      const v = s.view(k); if (!v) continue;
      if (!Number.isFinite(v.x + v.y + v.z + v.yaw + v.actT + v.charge)) throw new Error('not a number in view ' + k);
      const p = (this.old ||= [])[k] ||= { x: v.x, z: v.z, t: now }, d = Math.hypot(v.x - p.x, v.z - p.z), dt = (now - p.t) / 1000; if (dt > 0 && dt < 0.2 && d > 0.05 && d < 2.5) { const sp = d / dt; if (sp > 15 && d > 0.25 && !(now - this.spawnAt < 1000)) this.jumps.push({ k, me: k === s.me, d, sp }); } p.x = v.x; p.z = v.z; p.t = now;
    }
    for (const b of s.balls()) if (!Number.isFinite(b.x + b.y + b.z)) throw new Error('not a number in a ball');
  }
}
async function play(hub, seats, ms, each) {
  const end = hub.now + ms; let n = 0;
  while (hub.now < end) {
    const t = Math.min(end, ...seats.filter(s => s.net.alive).map(s => s.next)); hub.run(t);
    for (const s of seats) if (s.net.alive && s.next <= hub.now) { s.frame(); s.next += 1000 / s.fps * (0.85 + hub.dice() * 0.3); if (hub.dice() < 0.002) s.next += 60; }      // dropped frames, too
    if (each) each();
    if (++n % 4 === 0) await new Promise(setImmediate);                         // keyframes are zipped outside our virtual time
  }
}
const people = seats => seats.filter(s => s.net.alive);
const host = seats => people(seats).find(s => s.s.isHost);
const same = seats => { const h = host(seats).s, w = JSON.stringify([h.state.levelId, h.state.matchNo, h.state.score, h.state.round]); return people(seats).every(s => s.s.state && JSON.stringify([s.s.state.levelId, s.s.state.matchNo, s.s.state.score, s.s.state.round]) === w); };
async function room(n, o = {}) { const hub = new Hub(o); hub.seed = o.seed || SEED; const seats = []; for (let k = 0; k < n; k++) seats.push(await new Seat(hub, k, o).start()); return { hub, seats }; }

// ------------------------------------------------------------------------------------------------- the checks

async function online() {
  console.log(`\nOne host and 15 guests, ${RTT} ms round trip, ${JITTER} ms jitter, ${LOSS * 100}% loss, ${SECONDS} s`);
  const { hub, seats } = await room(16, { seed: SEED, bots: null }); const t0 = Date.now();
  await play(hub, seats, 4000);
  ok(people(seats).every(s => s.s.state && s.s.status === 'playing'), 'everybody is in within 4 s');
  ok(new Set(seats.map(s => s.s.me)).size === 16, 'sixteen people, sixteen different slots');
  ok(host(seats).s.state.players.filter(p => !p.bot).length === 16, 'no bots left');
  for (const s of seats) if (!s.s.isHost) { Object.assign(s.s.side.stats, { compared: 0, wrong: 0, sum: 0, max: 0, up: 0, down: 0, held: 0, freed: 0 }); s.fixes.length = 0; }
  const b0 = new Map(hub.bytes), h = host(seats), hs = h.s.side, m0 = hs.missed, u0 = hs.used; let phases = 0; h.onEvent = e => { if (e.type === 'phase') phases++; };
  const hurry = () => { const st = h.s.side.sim.state; if (st.phase === 'prep' && st.phaseEnd - st.tick > 420 && st.phaseEnd - st.tick < 1200) st.phaseEnd = st.tick + 420; };   // a short prep: more snow in the air
  let apart = 0, looks = 0, leads = [];
  await play(hub, seats, SECONDS * 1000, () => { hurry(); if (hub.dice() < 0.01) { looks++; const g = seats[1 + Math.floor(hub.dice() * 15)]; if (g.s.side.body) leads.push(g.s.side.body.tick - h.s.state.tick); if (!same(seats)) apart++; } });
  const g = seats.filter(s => !s.s.isHost), sum = f => g.reduce((x, s) => x + f(s), 0), st = s => s.s.side.stats;
  const compared = sum(s => st(s).compared), wrong = sum(s => st(s).wrong), fixes = g.flatMap(s => s.fixes).sort((x, y) => x - y);
  say(`took ${((Date.now() - t0) / 1000).toFixed(1)} s; host at tick ${h.s.state.tick}, round ${h.s.state.round}, score ${h.s.state.score}, match ${h.s.state.matchNo}, ${phases} phase changes`);
  say(`guests' clocks run ${(leads.reduce((x, y) => x + y, 0) / leads.length / TICK * 1000).toFixed(0)} ms ahead of the host; inputs late or missing: ${((hs.missed - m0) / (hs.missed - m0 + hs.used - u0) * 100).toFixed(2)}%`);
  say(`predictions compared ${compared}, corrected ${wrong} (${(wrong / compared * 100).toFixed(2)}%), size of a correction: median ${((fixes[fixes.length >> 1] || 0) * 100).toFixed(1)} cm, 95% under ${((fixes[Math.floor(fixes.length * 0.95)] || 0) * 100).toFixed(1)} cm, worst ${((fixes.at(-1) || 0) * 100).toFixed(1)} cm`);
  const mean = fixes.reduce((x, y) => x + y, 0) / compared;
  ok(mean < 0.005, `average prediction error ${(mean * 1000).toFixed(2)} mm`);
  const large = fixes.filter(d => d > 0.3).length, mins = g.length * SECONDS / 60;
  ok(large < mins * 0.5, `corrections of more than 30 cm: ${large} in ${mins.toFixed(0)} guest-minutes (one every two minutes allowed)`);
  const hits = g.flatMap(s => s.hits), unfair = hits.filter(x => !x.seen), late = hits.filter(x => x.seen && x.seen.late), touches = sum(s => [...s.touch.values()].length);
  say(`${hits.length} hits on guests: ${unfair.length} by a ball that had missed on their own screen (${(unfair.length / Math.max(1, hits.length) * 100).toFixed(1)}%), ${late.length} by a ball that was thrown from so close that it had already arrived when they heard of it`);
  const lucky = g.flatMap(s => [...s.touch.values()].filter(t => t.live && !s.hits.some(x => x.id === t.id))), off = hits.filter(x => x.seen && Math.abs(x.seen.tick - x.tick) > 1);
  say(`the other way round: ${lucky.length} balls touched somebody on his own screen and the host let him off; ${off.length} hits came at another moment than on the screen`);
  ok(hits.length > SECONDS * 0.04, 'enough hits to say anything'); ok(unfair.length <= Math.max(1, hits.length * 0.03), 'dodged on the screen is dodged on the host (3% allowed)');
  const thrown = sum(s => st(s).throwsMatched), un = sum(s => st(s).throwsUnmatched);
  ok(thrown > 50 && un <= thrown * 0.05, `own throws shown at once and matched to the host's: ${thrown} of ${thrown + un}`);
  const exact = sum(s => st(s).throwsExact); ok(exact > thrown * 0.85, `${exact} of them left the hand exactly as on the host`);
  ok(apart / looks < 0.12, `score, round, match and level agree everywhere ${(100 - apart / looks * 100).toFixed(1)}% of the time (news travels ${RTT / 2} ms)`);
  h.s.side.advance = () => { }; await play(hub, seats, 900); ok(same(seats), 'and always once the news has arrived');
  const hv = h.s.state.players, wrongAlive = g.filter(s => s.s.state.players.some((p, i) => p.alive !== hv[i].alive)).length; ok(!wrongAlive, 'everybody agrees who is out');
  ok(g.every(s => JSON.stringify(s.s.walls.map(w => [w.id, w.hp])) === JSON.stringify(h.s.walls.map(w => [w.id, w.hp]))), `and on the ${h.s.walls.length} snow walls`);
  const jm = g.flatMap(s => s.jumps.filter(j => j.me)), jo = g.flatMap(s => s.jumps.filter(j => !j.me));
  say(`sudden moves in the picture (over 25 cm in a frame, faster than 15 m/s): own body ${jm.length}, others ${jo.length}, in ${(SECONDS * 15 / 60).toFixed(0)} guest-minutes`);
  ok(jm.length < SECONDS * 15 / 30, 'own body moves smoothly'); ok(jo.length < SECONDS * 15 * 15 / 60, 'the others too');
  let up = 0, down = 0, top = 0; for (const [k, v] of hub.bytes) { const d = v - (b0.get(k) || 0); if (k.startsWith(h.id + '>')) { up += d; top = Math.max(top, d); } else down += d; }
  say(`bandwidth with packet overhead: ${(up / 15 / SECONDS / 1000).toFixed(1)} kB/s to a guest, ${(down / 15 / SECONDS / 1000).toFixed(1)} kB/s from a guest, host uploads ${(up / SECONDS / 1000).toFixed(0)} kB/s (${(up * 8 / SECONDS / 1e6).toFixed(2)} Mbit/s)`);
  ok(up / SECONDS < 400e3, 'the host needs less than 400 kB/s');
  const c = {}; for (const s of g) for (const k in s.count) c[k] = (c[k] || 0) + s.count[k]; say('events shown per guest: ' + Object.entries(c).map(([k, v]) => `${k} ${(v / 15).toFixed(0)}`).join(', ') + ' | host: ' + Object.entries(h.count).map(([k, v]) => `${k} ${v}`).join(', '));
  if (a.verbose) { const w = {}; for (const s of g) for (const k in s.why || {}) w[k] = (w[k] || 0) + s.why[k]; for (const s of g) if (s.big) console.log('   big', s.id, JSON.stringify(s.big)); console.log(Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 14)); for (const s of g) for (const j of s.jumps.slice(0, 2)) console.log('   jump', s.id, JSON.stringify(j)); for (const x of unfair) console.log('   unfair', x.tick, x.id, 'k' in x && x.k ? `hold ${x.k.hold} stopped ${x.k.stopped}` : 'no track'); }
}

async function migrate() {
  console.log('\nThe host closes the laptop in the middle of a fight, the next one leaves politely');
  const { hub, seats } = await room(12, { seed: SEED + 5, bots: null });
  const until = async (f, ms) => { const end = hub.now + ms; while (!f() && hub.now < end) await play(hub, seats, 50); return f(); };
  const outs = new Map(); for (const s of seats) s.onEvent = e => { if (e.type === 'hit' && s.s.isHost) outs.set(e.slot, e.tick); };
  await until(() => host(seats)?.s.state?.phase === 'fight', 60000); await until(() => host(seats).s.state.players.filter(p => !p.alive).length >= 3 || host(seats).s.state.phase !== 'fight', 60000);
  for (const why of ['lost', 'left']) {
    const h = host(seats), st = h.s.state, before = { tick: st.tick, score: [...st.score], round: st.round, phase: st.phase, level: st.levelId, dead: st.players.filter(p => !p.alive && !(st.tick - outs.get(p.slot) < 15)).map(p => p.slot), slots: new Map(people(seats).map(s => [s.id, s.s.me])), pos: st.players.map(p => [p.x, p.z]), walls: st.walls.length, hits: st.players.map(p => p.hits), gone: h.s.me };
    const t0 = hub.now; if (why === 'left') h.s.leave(); else hub.gone(h.id, 'lost');
    const rest = people(seats); await until(() => !hub.hostId, 3000); await until(() => host(seats), 5000); const n = host(seats), took = hub.now - t0;
    ok(!!n && n !== h, `${why}: ${n.id} takes over`); const s2 = n.s.state, tick2 = s2.tick, moved = Math.max(...s2.players.map((p, i) => (p.alive ? Math.hypot(p.x - before.pos[i][0], p.z - before.pos[i][1]) : 0)));
    say(`carried on from tick ${tick2}, ${before.tick - tick2} ticks before the end; nobody is further than ${moved.toFixed(2)} m from where the old host had them`);
    ok(before.tick - tick2 < 40 && moved < 1.5, 'hardly anything is lost');
    ok(rest.every(s => s.s.me === before.slots.get(s.id)), 'everybody kept their slot');
    ok(s2.levelId === before.level && s2.round === before.round && JSON.stringify(s2.score) === JSON.stringify(before.score), 'same level, round and score'); ok(before.dead.every(d => !s2.players[d].alive), `the ${before.dead.length} who were out are still out`);
    ok(s2.walls.length === before.walls && s2.players.every((p, i) => before.hits[i] - p.hits <= (why === 'left' ? 0 : 1) && before.hits[i] >= p.hits || p.slot === before.gone), `${before.walls} walls and all scores came along`); ok(s2.players[before.gone].bot, 'a bot has the old host\'s seat');
    await until(() => rest.every(s => s.s.status === 'playing' && !s.s.side.frozen) && n.s.state.tick > tick2, 6000); say(`playing again ${Math.round(hub.now - t0)} ms after the host went, of which ${Math.round(took)} ms were finding a new host`); ok(hub.now - t0 - took < 1500, 'with no more than a brief pause');
    await play(hub, seats, 3000); ok(rest.every(s => s.s.state.tick > tick2 + 100) && same(seats), 'and the match goes on for all of them'); ok(rest.every(s => s.s.me === before.slots.get(s.id)), 'still in their slots');
  }
  ok(!seats.some(s => s.closed), 'nobody was thrown out');
}

async function join() {
  console.log('\nComing and going, and a new match on another level');
  const bots = await import('../js/shared/bots.js').catch(() => null); say(bots ? 'with bots.js' : 'bots.js is not there yet: idle seats');
  const { hub, seats } = await room(4, { seed: SEED + 9, bots });
  await play(hub, seats, 40000); const h = host(seats); ok(h.s.state.players.filter(p => p.bot).length === 12, 'twelve bots');
  if (bots) ok((h.count.throw || 0) > 0, `bots play: ${h.count.throw} throws`);
  const late = await new Seat(hub, 20, { bots }).start(); seats.push(late); await play(hub, seats, 3000);
  ok(late.s.status === 'playing' && !h.s.state.players[late.s.me].bot && h.s.state.players[late.s.me].name === 'Tester 20', 'somebody joins in the middle and has a seat'); ok(people(seats).every(s => s.s.state.players[late.s.me].name === 'Tester 20'), 'everybody knows the name');
  const slot = late.s.me; late.s.leave(); await play(hub, seats, 2500); ok(h.s.state.players[slot].bot && people(seats).every(s => s.s.state.players[slot].bot), 'leaves again: a bot sits down');
  const sim = h.s.side.sim, level = sim.state.levelId; sim.state.score = [2, 2]; sim.state.phase = 'whiteout'; sim.state.phaseEnd = sim.state.tick + 5; for (const p of sim.state.players) if (p.team === 1 && p.slot > 9) { p.alive = false; p.act = 'out'; }
  await play(hub, seats, 4000); ok(people(seats).every(s => s.count.matchWon === 1), 'everybody sees the match being won, once'); await play(hub, seats, MATCH.matchEnd * 1000 + 1500);
  ok(h.s.state.matchNo === 2 && h.s.state.levelId !== level, `next match on ${h.s.state.levelId}`); ok(same(seats) && people(seats).every(s => s.s.level.id === h.s.state.levelId), 'everybody is there');
  ok(people(seats).every(s => { const p = h.s.state.players[s.s.me], v = s.s.view(s.s.me); return v.team === p.team && Math.hypot(v.x - p.x, v.z - p.z) < 2.5; }), 'on the right side of it, in the right place');
  await play(hub, seats, 9000); ok(people(seats).every(s => s.s.state.phase === 'prep'), 'and packing');
}

async function hiccup() {
  console.log('\nSomebody\'s machine stands still for a few seconds (loading, a sleeping laptop)');
  const { hub, seats } = await room(8, { seed: SEED + 3, bots: null }); await play(hub, seats, 12000);
  const h = host(seats), g = seats.filter(s => s !== h), lead = s => s.s.side.body.tick - h.s.state.tick, apart = s => { const p = h.s.state.players[s.s.me], v = s.s.side.past(h.s.state.tick); return v ? Math.hypot(v.x - p.x, v.z - p.z) : 9; };
  const normal = Math.max(...g.map(lead)), fine = () => g.every(s => lead(s) > 0 && lead(s) < normal + 6) && g.filter(s => apart(s) < 0.02).length >= 6 && g.every(s => { const v = s.s.side.behind.at(s.s.side.time); return h.s.state.tick - v < 25 && h.s.state.tick - v > 5; });
  ok(fine(), `before: guests are ${Math.min(...g.map(lead))} to ${normal} ticks ahead and stand where the host says`);
  for (const [who, list] of [['the host', [h]], ['a guest', [g[2]]]]) {
    for (const s of list) { s.next += 3500; s.net.stuck = s.next; } await play(hub, seats, 3500); let t = 0; while (!fine() && t < 6000) { await play(hub, seats, 100); t += 100; } ok(t <= 2000, `${who}, 3.5 s: everything as before ${t} ms later`); await play(hub, seats, 3000); ok(fine(), 'and it stays so');
  }
}

async function solo() {
  console.log('\nAlone');
  const s = await createSession({ mode: 'solo', name: '<b>Me</b>', look: 'yeti', seed: 4, level: 'black-ice' }), pilot = new Pilot(3), n = {}; s.on('event', e => { n[e.type] = (n[e.type] || 0) + 1; });
  let t = 5000; for (let i = 0; i < 60 * 50; i++) { t += 16.67; const c = pilot.think(s, t); if (c) s.sendInput(c); s.update(t); for (let k = 0; k < 16; k++) s.view(k); s.balls(); }
  ok(s.status === 'playing' && s.me >= 0 && s.isHost && s.state.levelId === 'black-ice', 'starts at once on the level asked for'); ok(s.state.players[s.me].name === 'bMe/b' && s.view(s.me).look === 'yeti', 'name is tidied, look is kept');
  ok(Math.abs(s.state.tick - 3000) < 5, `50 seconds are ${s.state.tick} ticks`); const at = s.state.tick; t += 60000; s.update(t); ok(s.state.tick - at < 20, 'a minute in the background is a pause');
  ok((n.phase || 0) >= 2 && (n.throw || 0) > 0, 'things happen: ' + JSON.stringify(n)); s.leave(); s.update(t + 100); ok(s.status === 'closed', 'and it stops');
}

// Five real Chrome tabs, real WebRTC, net.js in its local mode (needs the dev server on :3344). Only when asked for: --only browser
async function browser() {
  console.log('\nFive tabs of a real browser');
  const { chromium } = await import('playwright-core');
  const site = process.env.SNOW_URL || 'http://localhost:3344', url = site + '/snowbodys-safe/__session-check';
  const b = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio'] });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const ctx = await b.newContext(); await ctx.route('**/__session-check', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>session</title>' })); const tabs = [];
    const until = async (p, f, ms = 20000) => { try { await p.waitForFunction(f, null, { timeout: ms, polling: 50 }); return true; } catch { return false; } };
    const open = async k => {
      const p = await ctx.newPage(); p.on('pageerror', e => ok(false, 'page error: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) ok(false, 'console: ' + m.text().slice(0, 300)); }); await p.goto(url);
      await p.evaluate(async k => {
        const { createSession } = await import('/snowbodys-safe/js/session.js'); const s = window.s = await createSession({ mode: 'online', net: 'local', name: 'Tab ' + k, look: 'kid' }); window.n = {}; window.st = []; window.gap = 0; let i = { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0 }, next = 0, last = performance.now();
        s.on('event', e => { n[e.type] = (n[e.type] || 0) + 1; }); s.on('status', x => st.push([x, Math.round(performance.now())])); s.on('close', w => { window.closed = w; });
        const f = now => { requestAnimationFrame(f); if (window.pause) return; gap = Math.max(gap, now - last); last = now; if (now > next) { const live = s.state && (s.state.phase === 'fight' || s.state.phase === 'whiteout'), r = Math.random(); next = now + 300 + 900 * Math.random(); i = { mx: Math.random() * 2 - 1, mz: Math.random() * 2 - 1, yaw: s.me >= 8 ? Math.PI : 0, pitch: 0.1, btn: live && r < 0.4 ? 1 : r < 0.7 ? 32 : r < 0.8 ? 4 : 0 }; } s.sendInput(i); s.update(now); for (let k = 0; k < 16; k++) s.view(k); s.balls(); }; requestAnimationFrame(f);
      }, k); tabs.push(p); return p;
    };
    await open(0); ok(await until(tabs[0], () => s.state && s.isHost), 'the first tab hosts'); for (let k = 1; k < 5; k++) await open(k);
    const all = async (list, f, ms) => (await Promise.all(list.map(p => until(p, f, ms)))).every(Boolean);
    ok(await all(tabs, () => s.status === 'playing' && s.state), 'all five are in'); ok(new Set(await Promise.all(tabs.map(p => p.evaluate(() => s.me)))).size === 5, 'five slots');
    const tab = tabs[0]; await wait(3000); const t0 = await tab.evaluate(() => [s.state.tick, performance.now()]); await tab.evaluate(() => { window.pause = true; }); await wait(4000); const t1 = await tab.evaluate(() => [s.state.tick, performance.now()]); const rate = (t1[0] - t0[0]) / (t1[1] - t0[1]) * 1000; ok(Math.abs(rate - 60) < 2, `the host's tab draws nothing for 4 s: the match runs on at ${rate.toFixed(1)} ticks a second`); await tab.evaluate(() => { window.pause = false; });
    await wait(32000); const d = await Promise.all(tabs.map(p => p.evaluate(() => ({ ...s.debug(), phase: s.state.phase, score: s.state.score.join(), tick: s.state.tick, n, gap: Math.round(gap) })))); for (const x of d) say(JSON.stringify(x));
    ok(new Set(d.map(x => x.phase + x.score)).size === 1, 'same phase and score everywhere'); ok(d.slice(1).every(x => x.compared > 300 && x.wrong / x.compared < 0.2 && x.sum / x.compared < 0.01), 'guests predict themselves well'); ok(d.slice(1).every(x => x.throwsUnmatched === 0), 'own throws all matched');
    const me = await Promise.all(tabs.map(p => p.evaluate(() => s.me))); await tab.evaluate(() => s.leave()); const rest = tabs.slice(1); const tL = Date.now(); await wait(700); ok(await all(rest, () => s.status === 'playing' && s.state && !s.side.frozen && !s.side.holdUntil), `the host leaves: playing again after ${Date.now() - tL} ms`);
    ok((await Promise.all(rest.map(p => p.evaluate(() => s.me)))).every((m, k) => m === me[k + 1]), 'same slots'); ok((await Promise.all(rest.map(p => p.evaluate(() => s.isHost)))).filter(Boolean).length === 1, 'one new host');
    const h2 = rest[(await Promise.all(rest.map(p => p.evaluate(() => s.isHost)))).indexOf(true)]; await wait(3000); await h2.close(); const left = rest.filter(p => p !== h2); const t2 = Date.now(); await wait(500); ok(await all(left, () => s.status === 'playing' && s.state && !s.side.frozen && !s.side.holdUntil), `that one closes the tab: playing again after ${Date.now() - t2} ms`);
    await wait(2000); ok((await Promise.all(left.map(p => p.evaluate(() => s.state.players.filter(q => !q.bot).length)))).every(x => x === 3), 'three people left, the rest are bots');
  } finally { await b.close(); }
}
if (only && only.includes('browser')) await browser();

for (const [name, f] of Object.entries({ online, migrate, join, hiccup, solo })) if (!only || only.includes(name)) await f();
console.log(bad ? `\n${bad} of ${checks} FAILED` : `\nall ${checks} checks passed`); process.exit(bad ? 1 : 0);
