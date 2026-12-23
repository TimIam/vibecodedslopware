// Bits that hosting and joining share: turning frame-by-frame input into one input per tick, what the renderer is
// told about a player, and the short-lived marks (hit, emote) that come from events.
import { TICK, MAX_PLAYERS } from './shared/tune.js';
import { BTN, bodyHeight } from './shared/sim.js';

export const TICK_MS = 1000 / TICK;
const PRESS = BTN.fire | BTN.cancel | BTN.roll | BTN.sprint | BTN.crouch | BTN.pack | BTN.build | BTN.e1 | BTN.e2 | BTN.e3 | BTN.e4;
const HOLD = 4;                      // a press lasts at least this many ticks, so a tap survives a slow frame or a late packet
const STALE = 400;                   // ms without news from the controls: hands off (a hidden tab must not keep running)

export class Sampler {
  constructor() { this.cur = { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0 }; this.held = new Uint8Array(16); this.was = 0; this.at = -1e9; this.any = false; }
  // Called once a frame, or as often as you like.
  set(i, now) {
    if (!i || typeof i !== 'object') return;
    const c = this.cur, btn = i.btn & 0xffff, fresh = btn & ~this.was & PRESS;
    c.mx = +i.mx || 0; c.mz = +i.mz || 0; c.yaw = +i.yaw || 0; c.pitch = +i.pitch || 0; c.btn = btn;
    if (fresh) for (let k = 0; k < 16; k++) if (fresh >> k & 1) this.held[k] = HOLD;
    this.was = btn; this.at = now; this.any = true;
  }
  // One tick's worth, into `out`. `yaw`: where the body looks as long as nobody has touched the controls.
  take(now, yaw, out) {
    const c = this.cur;
    if (!this.any) { out.mx = out.mz = 0; out.yaw = yaw; out.pitch = 0; out.btn = 0; return out; }
    out.yaw = c.yaw; out.pitch = c.pitch;
    if (now - this.at > STALE) {
      out.mx = out.mz = 0; out.btn = (c.btn & (BTN.first | BTN.left | BTN.crouch)) | (c.btn & BTN.fire ? BTN.fire | BTN.cancel : 0);
      return out;
    }
    let btn = c.btn;
    for (let k = 0; k < 16; k++) if (this.held[k]) { this.held[k]--; btn |= 1 << k; }
    out.mx = c.mx; out.mz = c.mz; out.btn = btn;
    return out;
  }
}

// What view(slot, now) returns: one object a slot, reused every frame. Everything rig.js asks for, and for your own player the rest.
export function newView(slot) {
  return {
    slot, team: 0, name: '', look: '', bot: true, me: false,
    x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, act: 'free', actT: 0, charge: 0, crouch: 0, rollX: 0, rollZ: 1, alive: true,
    surface: 'snow', emote: 0, emoteT: 0, hit: null, bench: null, ammoQ: null, height: 1.74, view: 0,
    ammo: [], stamina: 0, builds: 0, cool: 0, q: 0,
  };
}
export const newViews = () => Array.from({ length: MAX_PLAYERS }, (_, k) => newView(k));

// The ball in the hand: the one being thrown, else the next one; nothing just after a throw.
export function finishView(v, level) {
  v.ammoQ = !v.alive || v.act === 'follow' ? null : v.act === 'windup' || v.act === 'release' ? v.q : v.ammo.length ? v.ammo[0] : null;
  v.surface = level.surface ? level.surface(v.x, v.z) : 'snow';
  v.bench = v.alive || !level.bench ? null : level.bench[v.team] || null;       // where to sulk
  v.height = bodyHeight(v);
  return v;
}

export function whoIs(v, p, me) { v.team = p.team; v.name = p.name; v.look = p.look; v.bot = p.bot; v.me = p.slot === me; }

const EMOTE_MS = 2600;
export class Marks {
  constructor() { this.hit = new Array(MAX_PLAYERS).fill(null); this.emote = new Uint8Array(MAX_PLAYERS); this.since = new Float64Array(MAX_PLAYERS); this.hitAt = new Float64Array(MAX_PLAYERS); }
  event(e, now) {
    if (e.type === 'hit') { this.hit[e.slot] = { vx: e.vx, vy: e.vy, vz: e.vz, part: e.part }; this.hitAt[e.slot] = now; this.emote[e.slot] = 0; }
    else if (e.type === 'emote') { this.emote[e.slot] = e.n; this.since[e.slot] = now; }
  }
  clear() { this.hit.fill(null); this.emote.fill(0); }
  put(v, now) {
    const s = v.slot;
    if (v.alive && this.hit[s]) this.hit[s] = null;
    v.hit = this.hit[s];
    const t = now - this.since[s];
    if (this.emote[s] && t > EMOTE_MS) this.emote[s] = 0;
    v.emote = this.emote[s]; v.emoteT = v.emote ? t / 1000 : 0;
  }
}

// Ball views are reused too: take(n) hands out the n-th one, trim(n) cuts the list to what was used this frame.
export class BallViews {
  constructor() { this.pool = []; this.list = []; }
  take(k) {
    const o = this.pool[k] || (this.pool[k] = { id: 0, owner: 0, team: 0, mine: false, tick: 0, age: 0, seed: 0, q: 0, radius: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    this.list[k] = o; return o;
  }
  trim(n) { this.list.length = n; return this.list; }
}
export function fillBall(o, b, id, x, y, z, mine) {
  o.id = id; o.owner = b.owner; o.team = b.team; o.mine = mine; o.tick = b.tick; o.age = b.age; o.seed = b.seed; o.q = b.q; o.radius = b.radius;
  o.x = x; o.y = y; o.z = z; o.vx = b.vx; o.vy = b.vy; o.vz = b.vz; o.wx = b.wx; o.wy = b.wy; o.wz = b.wz;
  return o;
}
