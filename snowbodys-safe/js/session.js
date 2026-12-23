// One interface over playing alone, hosting and joining. The rest of the game never has to know which it is, not even when
// the host leaves in the middle of a round and this browser takes the match over.
//
//   const s = await createSession({ mode: 'solo' | 'online', name, look, code, private, level?, seed?, net? })
//     net: 'local' plays "online" between tabs of this browser. level, seed: solo and rooms we open (for tests).
//
//   Every frame, in this order:
//     s.sendInput({ mx, mz, yaw, pitch, btn })    what the controls say right now (btn: BTN in shared/sim.js)
//     s.update(now)                               now = the frame's time in ms. Moves the match on; events fire in here
//     s.view(slot)                                -> the object rig.js wants, reused every frame; null for nobody. Fields: newView()
//                                                 in session-common.js. Your own slot also has ammo[], stamina, builds, cool, q
//     s.balls()                                   -> list of { id, x,y,z, vx,vy,vz, wx,wy,wz, q, radius, owner, team, mine, tick, age, seed },
//                                                 reused every frame. An id stays the same from the throw event to the end
//     s.walls                                     -> [{ id, slot, team, x,y,z, ry, hp }]
//     s.state                                     -> like sim.state: tick, levelId, phase, phaseEnd, round, score, players, storm, matchNo.
//                                                 null until we are in a match (queue, connecting). Read only
//     s.me                                        -> my slot, -1 before we have one
//   s.on(name, fn) -> off()
//     'event'   (e)      everything sim.js emits, in the order to show it. For a guest: own actions and all balls at once,
//                        everything else when the host has said so. A ball's id in splat/burst/hit/friendly is the one from its throw
//     'status'  (s)      'queue' | 'connecting' | 'playing' | 'moving' (host left, somebody is taking over) | 'closed'
//     'queue'   (q)      { place, waiting, rooms, max } while waiting for a seat, null when it is over
//     'room'    (r)      { id, code, private } | null
//     'roster'  (list)   [{ id, name, look }] people in the room
//     'notice'  (text)   something worth a line on the screen, nothing is broken
//     'close'   (why)    it is over and will not come back; text ready to show
//   s.status .queue .room .roster .rtt (ms to the host) .isHost .mode .level        s.leave()       s.debug() -> numbers for a net graph
//
// Alone, time stands still while nobody calls update(). Online it runs on, driven by a worker timer when the tab is hidden.
import { TICK } from './shared/tune.js';
import { createSim, LOOKS } from './shared/sim.js';
import { LEVELS } from './shared/levels/index.js';
import { cleanText } from './shared/protocol.js';
import { Sampler } from './session-common.js';
import { HostSide } from './session-host.js';
import { GuestSide } from './session-guest.js';

const AWAY = 1000;                   // ms without a frame: nobody is looking
const dice = () => (Math.random() * 0xffffffff) >>> 0;

export async function createSession(opts = {}) {
  const online = opts.mode === 'online';
  const [bots, net] = await Promise.all([
    opts.bots !== undefined ? opts.bots : import('./shared/bots.js').catch(e => { console.warn('[session] playing without bots:', e.message); return null; }),
    online && typeof opts.net !== 'object' ? import('./net.js') : null,
  ]);
  return new Session(opts, bots, net);
}

class Session {
  constructor(opts, botsModule, netModule) {
    this.opts = opts; this.mode = opts.mode === 'online' ? 'online' : 'solo';
    this.name = cleanText(opts.name) || 'Snowbody'; this.look = LOOKS.includes(opts.look) ? opts.look : LOOKS[dice() % LOOKS.length];
    this.makeBots = botsModule && botsModule.createBots; this.handlers = new Map(); this.sampler = new Sampler();
    this.clock = opts.clock || (() => performance.now());
    this.front = null; this.side = null; this.status = 'connecting'; this.why = null; this.queue = null; this.room = null; this.roster = []; this.net = null; this.stop = null; this.time = 0; this.from = null;
    this.say = e => this.show(e); this.seen = NaN; this.newRound = null; this.late = [];
    if (this.mode === 'solo') {
      this.side = this.front = this.fresh(null); this.status = 'playing';
      return;
    }
    const net = this.net = typeof opts.net === 'object' && opts.net ? opts.net
      : netModule.createNet({ name: this.name, look: this.look, code: opts.code || '', private: !!opts.private, local: opts.net === 'local' });
    net.on('queue', q => { this.queue = q; this.setStatus('queue'); this.fire('queue', q); });
    net.on('room', r => this.onRoom(r));
    net.on('roster', l => { this.roster = l; if (this.side && this.side.isHost) this.side.onRoster(l); this.fire('roster', l); });
    net.on('host', h => this.onHost(h));
    net.on('open', id => { if (this.side && !this.side.isHost && id === net.hostId) this.side.open(this.clock()); });
    net.on('close', (id, why) => { if (!this.side) return; if (this.side.isHost) this.side.onClose(id, why, this.clock()); else this.side.freeze(); });
    net.on('message', (id, ch, data) => { if (this.side) this.side.onMessage(id, ch, data, this.clock()); });
    net.on('state', st => { if (st === 'lost') { if (this.side && !this.side.isHost) this.side.freeze(); this.setStatus('moving'); } else if (st === 'entering' || st === 'linking') this.setStatus('connecting');
      // Closed without an error of its own: the browser put the page away (back button, a phone) and may bring it out again.
      else if (st === 'closed') queueMicrotask(() => this.finish('You were away and your place is gone. Press Play to go back out.')); });
    net.on('error', e => (e.fatal ? this.finish(e.message) : this.fire('notice', e.message)));
    if (!opts.manual) {
      const go = () => { if (!this.why) this.stop = netModule.ticker(1000 / TICK, () => this.advance()); };
      if (netModule) go();
    }
  }

  // ---- events of our own
  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name).add(fn);
    if (name === 'close' && this.why) queueMicrotask(() => fn(this.why));
    return () => this.handlers.get(name).delete(fn);
  }
  off(name, fn) { this.handlers.get(name)?.delete(fn); }
  fire(name, x) { const l = this.handlers.get(name); if (l) for (const f of l) { try { f(x); } catch (e) { console.error(`[session] '${name}' handler:`, e); } } }
  setStatus(s) { if (this.status !== s && this.status !== 'closed') { this.status = s; this.fire('status', s); } }

  // The match runs on in a hidden tab, but nobody draws it. A minute's worth of splats all in the first frame back would be a
  // bang and a long stutter, so of what was missed only the last new round and the last turn of the match are told.
  show(e) {
    if (this.mode === 'solo' || !(this.clock() - this.seen > AWAY)) return this.fire('event', e);
    if (e.type !== 'phase' && e.type !== 'roundWon' && e.type !== 'matchWon') return;
    if (e.type === 'phase' && (e.phase === 'prep' || e.phase === 'warmup')) { this.newRound = e; this.late.length = 0; return; }
    if (this.late.length && this.late[0].tick !== e.tick) this.late.length = 0;
    this.late.push(e);
  }
  back() {
    this.seen = this.clock();
    if (!this.newRound && !this.late.length) return;
    const list = this.newRound ? [this.newRound, ...this.late] : this.late;
    this.newRound = null; this.late = [];
    for (const e of list) this.fire('event', e);
  }

  // ---- who runs the match
  fresh(net) {
    const o = this.opts, seed = Number.isFinite(o.seed) ? o.seed >>> 0 : dice();
    const sim = createSim({ seed, levelId: Object.hasOwn(LEVELS, String(o.level)) ? o.level : undefined, roster: [{ name: this.name, look: this.look, bot: false }] });
    return this.host({ sim, me: sim.state.players.findIndex(p => !p.bot), net });
  }
  host({ sim, ...rest }) {
    const bots = this.makeBots ? this.makeBots(sim, sim.state.seed) : null;
    return new HostSide({ sim, bots, sampler: this.sampler, emit: this.say, now: this.mode === 'solo' ? NaN : this.clock(), ...rest });
  }
  onRoom(r) {
    this.room = r;
    if (r) { this.queue = null; this.fire('queue', null); this.setStatus('connecting'); }
    if (this.side && (!r || this.side.roomId !== r.id)) { this.side.close(); this.side = this.front = null; }
    this.fire('room', r);
  }
  onHost({ isHost, previous }) {
    const old = this.side, net = this.net, room = this.room && this.room.id;
    if (isHost) {
      if (old && old.isHost) return;
      let side = null;
      const got = old && old.legacy();
      if (got) {
        try {
          const sim = createSim.from(got.sim), seats = {}, here = new Set(net.roster.map(p => p.id));
          for (const id of Object.keys(got.seats)) if (id !== net.id && got.seats[id] !== got.me) { if (here.has(id)) seats[id] = got.seats[id]; else sim.leave(got.seats[id]); }
          // People the seats list does not know (it was on its way when the host went) come in like anybody new.
          const taken = new Set([got.me, ...Object.values(seats)]);
          for (const p of sim.state.players) if (!p.bot && !taken.has(p.slot)) sim.leave(p.slot);
          side = this.host({ sim, me: got.me, net, seats, epoch: got.epoch, hold: true, without: previous });
        } catch (e) { console.error('[session] could not carry the match on, starting a new one:', e); }
      }
      side ||= this.fresh(net);
      if (old) old.close();
      this.side = this.front = side; side.roomId = room;
      this.setStatus('playing');
      if (got && previous) this.fire('notice', 'The host left. You are running the match now.');
    } else {
      if (old && !old.isHost) { old.freeze(); if (net.linked(net.hostId)) old.open(this.clock()); return; }
      const side = new GuestSide({ net, name: this.name, look: this.look, slot: old ? old.me : -1, sampler: this.sampler, emit: this.say, now: this.clock() });
      if (old) old.close();                                   // its last picture stays up until the new host has spoken
      this.side = side; side.roomId = room;
      side.onReady = () => { this.front = side; this.setStatus('playing'); };
      if (!old) this.setStatus('connecting');
      if (net.linked(net.hostId)) side.open(this.clock());
    }
  }

  // ---- every frame
  sendInput(input) { this.sampler.set(input, this.mode === 'solo' ? this.soloNow() : this.clock()); }
  soloNow() { return this.time || 0; }
  update(now) {
    if (this.why) return;
    if (this.mode !== 'solo') { this.back(); return this.advance(); }
    // Alone the frame's own time is all there is, so stepping by hand and pausing just work.
    const t = Number.isFinite(now) ? now : performance.now(), s = this.side;
    if (!(s.last === s.last)) s.last = t;                      // first frame
    this.sampler.at += Math.max(0, t - (this.time || t) - 250); this.time = t;    // a pause is not a reason to let go of the controls
    s.advance(t);
  }
  advance() { if (this.side && !this.why) this.side.advance(this.clock()); }

  get state() { return this.front ? this.front.state : null; }
  get me() { return this.front ? this.front.me : -1; }
  get walls() { return this.front ? this.front.walls : []; }
  get level() { return this.front ? this.front.level : null; }
  get isHost() { return !!(this.side && this.side.isHost); }
  get rtt() { return this.side ? Math.round(this.side.rtt) : 0; }
  view(slot) { return this.front && this.front.state ? this.front.view(slot) : null; }
  balls() { return this.front && this.front.state ? this.front.balls() : []; }

  // ---- the end
  finish(why) {
    if (this.why) return;
    this.why = why || 'The match is over.';
    if (this.stop) this.stop();
    if (this.side) this.side.close();
    this.setStatus('closed'); this.fire('close', this.why);
  }
  leave() {
    if (this.status === 'closed') return;
    if (this.side && this.side.isHost && this.net) { try { this.side.farewell(); } catch (e) { console.warn('[session]', e); } }
    this.why = 'You left.';
    if (this.stop) this.stop();
    if (this.side) this.side.close();
    this.setStatus('closed');
    if (this.net) this.net.leave();
  }
  debug() {
    const s = this.side; if (!s) return { status: this.status };
    if (s.isHost) return { role: this.net ? 'host' : 'solo', guests: s.seats.size, up: s.traffic.up, down: s.traffic.down, missed: s.missed, used: s.used };
    return { role: 'guest', rtt: s.rtt, ahead: s.state ? +(s.ahead.off - s.behind.off).toFixed(1) : 0, ...s.stats };
  }
}
