// The machine the match runs on: solo, or hosting for up to fifteen others. The sim lives here and decides everything.
//
// Guests send one input per tick, addressed to that tick. They wait in a small ring (the jitter buffer: guests keep their
// clocks far enough ahead that inputs arrive just in time) and are used exactly at their tick, which is what makes the
// guests' own predictions come true. A missing input is replaced by the one before it.
import { TICK, DT, MAX_PLAYERS, NET } from './shared/tune.js';
import { BTN, emptyInput } from './shared/sim.js';
import * as P from './shared/protocol.js';
import { TICK_MS, Marks, BallViews, newViews, finishView, whoIs, fillBall } from './session-common.js';

const RING = 128, SNAP_EVERY = Math.round(TICK / NET.snapHz), KEY_EVERY = NET.keyframeSec * TICK;
const REPEAT_THROWS = SNAP_EVERY * 4 + 1;      // a throw goes out at once and again in this many ticks' worth of snapshots
const GONE_MS = 8000;                          // how long a seat waits for somebody whose line broke
const HOLD_MS = 2500;                          // after taking over: at most this long until everybody is back
const LATE = 30;                               // ticks without input before we let go of the player's controls
const PRIVATE = new Set(['throw', 'near', 'empty']);   // throws travel as binary; the other two everybody works out alone

export class HostSide {
  // seats: { netId: slot } of people whose lines are still to come (after a take-over). without: the old host's id. His seat is
  // kept for a while, but nobody waits for him: he is the one who vanished.
  constructor({ sim, me, net = null, epoch = 1, seats = null, bots = null, sampler, emit, now, hold = false, without = null }) {
    Object.assign(this, { sim, me, net, epoch, bots, sampler, emit, without });
    this.seats = new Map(); this.no = 0; this.throws = []; this.keyIn = KEY_EVERY; this.keyJob = null; this.dead = false;
    this.settled = 0; this.last = now; this.acc = 0; this.alpha = 0; this.now = now; this.holdUntil = hold ? now + HOLD_MS : 0;
    this.prev = new Float64Array(MAX_PLAYERS * 3); this.views = newViews(); this.marks = new Marks(); this.ballViews = new BallViews();
    this.mine = emptyInput(); this.scratch = emptyInput();
    this.traffic = { up: 0, down: 0 }; this.missed = 0; this.used = 0;
    if (seats) for (const id of Object.keys(seats)) this.seat(id, seats[id]).gone = now;
    this.remember();
  }
  get isHost() { return true; }
  get state() { return this.sim.state; }
  get walls() { return this.sim.state.walls; }
  get level() { return this.sim.level; }
  get rtt() { return 0; }

  seat(id, slot) {
    const s = { id, slot, ok: false, gone: 0, ring: new Array(RING).fill(null), last: null, missing: 0, newest: 0, gen: -1, ack: { seq: 0, slack: P.NO_ACK, gen: 0 } };
    this.seats.set(id, s);
    return s;
  }
  seatMap() { const m = {}; if (this.net && this.net.id) m[this.net.id] = this.me; for (const s of this.seats.values()) m[s.id] = s.slot; return m; }

  // ------------------------------------------------------------------------------------------------ people
  onMessage(id, channel, data) {
    const s = this.seats.get(id);
    if (typeof data === 'string') {
      const m = P.unpackMessage(data);
      if (m && m.t === 'hello') this.hello(id, m);
      return;
    }
    if (!s || !s.ok || data.byteLength > 400) return;
    this.traffic.down += data.byteLength;
    const list = P.unpackInputs(data);
    if (!list || list.epoch !== (this.epoch & 255)) return;
    if (list.gen !== s.gen) {                                     // the guest has set its clock back: what it said for those ticks before is void
      if (s.gen >= 0 && ((list.gen - s.gen) & 255) > 127) return;
      s.gen = list.gen; s.newest = 0; s.ring.fill(null); s.ack.slack = P.NO_ACK;
    }
    const next = this.sim.state.tick + 1;
    for (const i of list) {
      if (i.seq > s.newest) s.newest = i.seq;
      if (i.seq >= next && i.seq < next + RING - 8) s.ring[i.seq % RING] = i;
    }
  }
  hello(id, m) {
    let s = this.seats.get(id);
    if (!s) {
      const slot = this.sim.join({ name: m.name, look: m.look, slot: m.slot });
      if (slot < 0) return;                                       // sixteen people already; the matchmaker does not let that happen
      s = this.seat(id, slot);
    }
    Object.assign(s, { ok: true, gone: 0, last: null, missing: 0, newest: 0, gen: -1 }); s.ring.fill(null); s.ack.slack = P.NO_ACK;
    this.send(id, 'r', P.packWelcome(s.slot, this.epoch));
    this.send(id, 'r', this.key());                               // whole and at once: this one cannot wait for the zipper
    this.toAll('r', P.packSeats(this.seatMap(), this.epoch));
    this.keyIn = Math.min(this.keyIn, 20);
  }
  onClose(id, why, now) {
    const s = this.seats.get(id);
    if (!s) return;
    if (why === 'left') this.release(id); else { s.ok = false; s.gone = now; }
  }
  onRoster(list) { for (const id of [...this.seats.keys()]) if (!list.some(p => p.id === id)) this.release(id); }
  release(id) {
    const s = this.seats.get(id);
    if (!s) return;
    this.seats.delete(id);
    this.sim.leave(s.slot);
    this.toAll('r', P.packSeats(this.seatMap(), this.epoch));
    this.keyIn = Math.min(this.keyIn, 20);
  }

  // ------------------------------------------------------------------------------------------------ sending
  send(id, channel, data) { if (this.net && this.net.sendTo(id, channel, data)) this.traffic.up += data.byteLength ?? data.length; }
  toAll(channel, data) { for (const s of this.seats.values()) if (s.ok) this.send(s.id, channel, data); }
  key() { return P.packKey({ epoch: this.epoch, no: this.no, seats: this.seatMap(), sim: this.sim.serialize() }); }
  sendKey() {
    this.keyIn = KEY_EVERY;
    if (!this.seats.size || this.keyJob) return;
    this.keyJob = P.squeeze(this.key()).then(z => { this.keyJob = null; if (!this.dead) this.toAll('r', z); });
  }
  // The last word before we go: the freshest possible state for whoever takes over. Too big for nothing, small enough for one go.
  farewell() { if (this.seats.size) this.toAll('r', this.key()); }

  // ------------------------------------------------------------------------------------------------ time
  advance(now) {
    if (this.dead) return;
    let dt = now - this.last; this.last = now; this.now = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 300) this.settled = now + 200;                       // we were stuck: the post is still being sorted, so do not tell anybody he is late
    for (const s of [...this.seats.values()]) if (s.gone && now - s.gone > GONE_MS) this.release(s.id);
    if (this.holdUntil) {
      if (now < this.holdUntil && [...this.seats.values()].some(s => !s.ok && s.id !== this.without)) return;
      this.holdUntil = 0; dt = 0;
    }
    // Half a second of catching up at most: after a longer hiccup the match is simply later, for everybody.
    this.acc = Math.min(this.acc + dt, this.net ? 500 : 250);
    while (this.acc >= TICK_MS) { this.acc -= TICK_MS; this.tick(now); }
    this.alpha = this.acc / TICK_MS;
  }
  remember() { const a = this.prev; for (const p of this.sim.state.players) { const k = p.slot * 3; a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; } }

  tick(now) {
    const { sim } = this, t = sim.state.tick + 1;
    for (const s of this.seats.values()) sim.setInput(s.slot, this.inputFor(s, t));
    if (this.me >= 0) {
      this.sampler.take(now, sim.state.players[this.me].yaw, this.mine); this.mine.seq = t;
      sim.setInput(this.me, this.mine);
    }
    if (this.bots) this.bots.think();
    this.remember();
    sim.step();

    const list = sim.drain(), out = [], fresh = [];
    for (const e of list) {
      if (e.type === 'throw') { this.throws.push(e.ball); fresh.push(e.ball); }
      else if (e.type === 'phase') {
        this.keyIn = Math.min(this.keyIn, 1);                     // everything may have changed: a successor must not start from before it
        if (e.phase === 'prep' || e.phase === 'warmup') { this.marks.clear(); this.remember(); }
      }
      if (!PRIVATE.has(e.type)) out.push(e);
      this.marks.event(e, now);
      this.emit(e);
    }
    while (this.throws.length && t - this.throws[0].tick >= REPEAT_THROWS) this.throws.shift();
    if (!this.seats.size) return;
    if (out.length) { this.no++; this.toAll('r', P.packEvents(out, this.no, this.epoch)); }
    if (t % SNAP_EVERY === 0) {
      const acks = [];
      for (const s of this.seats.values()) {
        if (!s.ok) continue;
        acks[s.slot] = s.newest && s.ack.slack !== P.NO_ACK && now > this.settled ? s.ack : null;
        this.send(s.id, 'u', P.packSnap(sim, acks, { slot: s.slot, epoch: this.epoch, throws: this.throws }));
        s.ack.slack = P.NO_ACK;
      }
    } else if (fresh.length) this.toAll('u', P.packThrows(fresh, t, this.epoch));
    if (--this.keyIn <= 0) this.sendKey();
  }

  inputFor(s, t) {
    const i = s.ring[t % RING], o = this.scratch;
    if (s.newest) { const slack = Math.max(-30000, Math.min(30000, s.newest - t)); if (slack < s.ack.slack) { s.ack.slack = slack; s.ack.seq = s.newest; s.ack.gen = s.gen; } }
    if (i && i.seq === t) { s.last = i; s.missing = 0; this.used++; return i; }
    if (s.newest) this.missed++;
    s.missing++;
    if (!s.last) { const p = this.sim.state.players[s.slot]; o.mx = o.mz = o.btn = 0; o.yaw = p.yaw; o.pitch = p.pitch; } else {
      const l = s.last, off = s.missing > LATE;
      o.mx = off ? 0 : l.mx; o.mz = off ? 0 : l.mz; o.yaw = l.yaw; o.pitch = l.pitch;
      // Letting go of the fire button would throw the ball, so a vanished player lowers the arm instead.
      o.btn = off ? (l.btn & BTN.fire ? BTN.fire | BTN.cancel : 0) : l.btn;
    }
    o.seq = t;
    return o;
  }

  // ------------------------------------------------------------------------------------------------ for the renderer
  view(slot) {
    const p = this.sim.state.players[slot], v = this.views[slot];
    if (!p || !p.on) return null;
    const k = slot * 3, a = this.prev, back = 1 - this.alpha, dx = p.x - a[k], dy = p.y - a[k + 1], dz = p.z - a[k + 2];
    const near = dx * dx + dz * dz < 1 ? back : 0;                // not across a respawn
    v.x = p.x - dx * near; v.y = p.y - dy * near; v.z = p.z - dz * near;
    v.vx = p.vx; v.vz = p.vz; v.yaw = p.yaw; v.pitch = p.pitch; v.act = p.act; v.actT = Math.max(0, p.actT - back * DT); v.charge = p.charge;
    v.crouch = p.crouch; v.rollX = p.rollX; v.rollZ = p.rollZ; v.alive = p.alive; v.view = p.view; v.q = p.q;
    v.ammo = p.ammo; v.stamina = p.stamina; v.builds = p.builds; v.cool = p.cool;
    whoIs(v, p, this.me); this.marks.put(v, this.now);
    return finishView(v, this.sim.level);
  }
  balls() {
    const back = (1 - this.alpha) * DT, out = this.ballViews; let n = 0;
    for (const b of this.sim.state.balls) { const d = b.age ? back : 0; fillBall(out.take(n++), b, b.id, b.x - b.vx * d, b.y - b.vy * d, b.z - b.vz * d, b.owner === this.me); }
    return out.trim(n);
  }
  close() { this.dead = true; }
}
