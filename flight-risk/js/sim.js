// One attempt at one test: flies the craft, counts rings, judges the landing, scores it.
// No rendering here; the game and the Node bot both drive Run.step().
import { makeCraft, stepCraft } from './craft.js';
import { ground, RUNWAY, bounds } from './terrain.js';

export const DT = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = v => Math.max(0, Math.min(1, v));
const RING_R = { glider: 11, plane: 15, jetpack: 7, skydiver: 20 };
// Touchdown speeds into the surface (m/s): [feather, broken].
const SOFT = { glider: [1, 4.6], plane: [.9, 3.8], jetpack: [1, 6.5], skydiver: [1.6, 7.2] };
// The painted target is 18 m across, so the ferry's deck is too.
export const BOAT = { len: 44, beam: 18, aft: 4 }; // aft: middle of the hull behind the target
// How far short of a ledge you can arrive and still scramble up onto it.
const LIP = { glider: .6, plane: .6, jetpack: 1, skydiver: 1.5 };
// The Gull's wingtips and propeller from the ground line, and what its legs take (m/s).
const GULL = { tipUp: 1.9, tipOut: 5.1, propOut: 2.0, propUp: .3, mainBreak: 4.2, noseBreak: 3.3 };

export class Run {
  constructor(m) {
    this.m = m; this.free = !!m.free;
    this.t = 0; this.state = 'fly'; this.events = []; this.result = null; this.touch = null;
    this.wind = m.wind || [0, 0];
    this.thermals = m.thermals || [];
    this.target = m.target ? { ...m.target } : null;
    if (this.target?.kind === 'pad') this.target.y = ground(this.target.x, this.target.z)[0];
    if (this.target?.kind === 'runway') Object.assign(this.target, { x: RUNWAY.x, z: RUNWAY.z, y: RUNWAY.h });
    if (this.target?.kind === 'deck') this.target.y = this.target.deck;
    const s = m.start, gy = this.groundAt(s.x, s.z)[0];
    this.craft = makeCraft(m.craft, { ...s, y: s.y ?? gy + (s.agl || 0) }, this.wind);
    this.contacting = this.craft.y <= gy + .01;
    let px = s.x, pz = s.z;
    this.rings = (m.rings || []).map(r => {
      const kind = r.kind || 'ring';
      const y = r.y ?? ground(r.x, r.z)[0] + r.agl;
      const yaw = r.yaw ?? Math.atan2(-(r.x - px), -(r.z - pz));
      px = r.x; pz = r.z;
      return { ...r, kind, y, yaw, r: r.r ?? (kind === 'balloon' ? 6 : RING_R[m.craft]), done: false };
    });
    this.pads = (m.pads || []).map(p => ({ ...p, y: ground(p.x, p.z)[0], done: false }));
  }

  // Ground under a point, including the moving ferry deck.
  groundAt(x, z) {
    const t = this.target;
    if (t?.kind === 'deck' && Math.abs(x - t.x + BOAT.aft) < BOAT.len / 2 && Math.abs(z - t.z) < BOAT.beam / 2) return [t.deck, 'deck'];
    return ground(x, z);
  }

  // How steeply the ground climbs along x and z. Roofs, decks and the edges of things are flat.
  slopeAt(x, z) {
    const [h, kind] = this.groundAt(x, z), e = 1.5;
    if (kind !== 'land') return [0, 0];
    const at = (i, j) => { const [g, k] = this.groundAt(x + i, z + j); return k === kind ? g : h; };
    return [(at(e, 0) - at(-e, 0)) / (2*e), (at(0, e) - at(0, -e)) / (2*e)];
  }

  lift(x, y, z) {
    let w = 0;
    for (const th of this.thermals) {
      const d = Math.hypot(x - th.x, z - th.z);
      if (d < th.r) w += th.w * (1 - (d / th.r) ** 2) * clamp01((th.top - y) / 80);
    }
    return w;
  }

  // A hoop you have fallen past is gone; nobody falls back up.
  get ring() { return this.rings.find(r => !r.done && !(r.kind === 'flat' && this.craft.y < r.y - 1)); }
  get next() { return this.ring || this.pads.find(p => !p.done) || this.target; }

  step(inp) {
    if (this.state !== 'fly' && this.state !== 'rollout') return;
    const c = this.craft;
    this.t += DT;
    const t = this.target;
    if (t?.kind === 'deck') { t.x += t.vx * DT; t.z += t.vz * DT; }
    if (this.slide) return this.runOut();
    const p0 = [c.x, c.y, c.z];
    const [gh0] = this.groundAt(c.x, c.z);
    // Standing on a deck carries you with it.
    if (this.contacting && t?.kind === 'deck' && gh0 === t.deck) { c.x += t.vx * DT; c.z += t.vz * DT; }
    let grade = 0;
    if (c.onGround) { const [sx, sz] = this.slopeAt(c.x, c.z); grade = -sx * Math.sin(c.yaw) - sz * Math.cos(c.yaw); }
    stepCraft(c, inp, { wind: this.wind, lift: (x, y, z) => this.lift(x, y, z), groundY: gh0, grade, floor: (x, z) => this.groundAt(x, z)[0] }, DT);
    this.checkRings(p0);
    const [gh, kind] = this.groundAt(c.x, c.z);
    if (c.onGround) this.wheels(gh, gh0, kind, grade);
    // Ground that jumps up faster than any hill is the side of something.
    else if (c.y < gh - LIP[c.kind] && gh - gh0 > 1 + 3 * Math.hypot(c.x - p0[0], c.z - p0[2])) this.wall(p0, kind);
    else if (c.kind === 'plane') this.gearContact(gh, kind);
    else if (c.y <= gh) this.contact(gh, kind);
    else this.contacting = false;
    if (this.state === 'rollout' && c.onGround && c.v < .8) this.finish();
    if (this.state !== 'fly' && this.state !== 'rollout') return;
    if (!this.free && this.t > this.m.limit) this.fail('Out of time. Marv has gone home.');
    if (!bounds(c.x, c.z) || c.y > 4500) this.fail('You left the training area.');
  }

  checkRings(p0) {
    const c = this.craft;
    this.rings.forEach((r, i) => {
      if (r.done) return;
      let hit = false;
      if (r.kind === 'balloon') {
        hit = segPoint(p0, [c.x, c.y, c.z], [r.x, r.y, r.z]) < r.r + 3;
      } else {
        const n = r.kind === 'flat' ? [0, 1, 0] : [-Math.sin(r.yaw), 0, -Math.cos(r.yaw)];
        const d0 = (p0[0] - r.x) * n[0] + (p0[1] - r.y) * n[1] + (p0[2] - r.z) * n[2];
        const d1 = (c.x - r.x) * n[0] + (c.y - r.y) * n[1] + (c.z - r.z) * n[2];
        if ((d0 <= 0) !== (d1 <= 0)) {
          const k = d0 / (d0 - d1);
          const q = [p0[0] + (c.x - p0[0]) * k, p0[1] + (c.y - p0[1]) * k, p0[2] + (c.z - p0[2]) * k];
          hit = Math.hypot(q[0] - r.x, q[1] - r.y, q[2] - r.z) < r.r;
        }
      }
      if (hit) { r.done = true; this.events.push({ type: r.kind === 'balloon' ? 'pop' : 'ring', i }); }
    });
  }

  contact(h, kind) {
    const c = this.craft, first = !this.contacting;
    this.contacting = true;
    // What hurts is speed into the surface, so a hillside counts for more than a field.
    const [sx, sz] = this.slopeAt(c.x, c.z), hs = Math.hypot(c.vx, c.vz);
    const sink = Math.max(0, (c.vx * sx - c.vy + c.vz * sz) / Math.hypot(sx, 1, sz));
    c.y = h;
    if (kind === 'water') return this.fail(c.kind === 'skydiver' ? 'You landed in the sea. The ferry did not stop.' : 'Splashdown. That is not a landing.');
    if (c.kind === 'jetpack') return this.jetContact(kind, sink, hs, first);
    if (c.kind === 'skydiver') {
      if (c.phase === 'freefall') return this.fail('You forgot the parachute. It was the one thing.');
      if (c.phase === 'deploy') return this.fail('The chute was still opening. Open it higher.');
      if (sink > SOFT.skydiver[1]) return this.fail(sink > 1.6 * -c.vy ? 'You flew your parachute into a hillside.' : 'Hard landing. Both ankles filed a complaint.');
      return this.land(sink, hs, kind);
    }
    // Glider.
    if (hs > 16) return this.fail('You flew into the ground at speed. Flare before touchdown.');
    if (sink > SOFT.glider[1]) return this.fail(sink > 1.6 * -c.vy ? 'You flew into the hillside. It was there before you.' : 'Belly flop. Flare (pull back) just before touchdown.');
    this.land(sink, hs, kind);
  }

  // The side of a building, a cliff or the ferry's hull.
  wall(p0, kind) {
    const c = this.craft, hs = Math.hypot(c.vx, c.vz);
    if (c.kind !== 'jetpack' || hs > 8) return this.fail(kind === 'roof' ? 'You flew into the side of a building.' : kind === 'deck' ? 'You hit the ferry. The ferry did not notice.' : 'You flew into a cliff.');
    c.x = p0[0]; c.z = p0[2];
    c.vx *= -.25; c.vz *= -.25;
    this.events.push({ type: 'touch' });
  }

  // Rolling. The wheels follow the ground until it falls away faster than the plane does.
  wheels(gh, gh0, kind, grade) {
    const c = this.craft, drop = c.y - gh;
    this.contacting = true;
    if (kind === 'water') return this.fail('You taxied into the sea.');
    if (gh - gh0 > 1 || (grade > .4 && c.v > 6)) return this.fail('You drove into a hill. The hill is fine.');
    if (drop > .35) { c.onGround = this.contacting = false; return; }
    c.y = gh;
    c.vy = grade * c.v;
  }

  // The Gull in the air with its wheels near the ground. Each tyre is judged as it
  // arrives; the springs decide whether it stays down, bounces or rolls onto the other.
  gearContact(gh, kind) {
    const c = this.craft, legs = c.gear, hs = Math.hypot(c.vx, c.vz);
    const cp = Math.cos(c.pitch), low = c.y + GULL.tipUp * cp * Math.cos(c.bank) - GULL.tipOut * cp * Math.abs(Math.sin(c.bank));
    const prop = c.y + GULL.propOut * Math.sin(c.pitch) + GULL.propUp * cp * Math.cos(c.bank);
    const loaded = legs && legs.wheels.some(h => h < 0);
    // Both mains off the ground for a moment after touching down is a bounce.
    if (this.touch) {
      this.air = !legs || (legs.wheels[0] >= 0 && legs.wheels[1] >= 0) ? (this.air || 0) + DT : 0;
      if (this.air > .15) this.aloft = true;
    }
    if (!loaded && low > gh && prop > gh) { this.contacting = false; return; }
    const [sx, sz] = this.slopeAt(c.x, c.z), hill = Math.hypot(sx, sz) > .25;
    if (kind === 'water') return this.fail('Splashdown. That is not a landing.');
    if (low <= gh) return this.fail(hill ? 'You flew into the hillside. It was there before you.' : 'Wingtip strike. Wings level for landing.');
    if (prop <= gh) return this.fail(hill ? 'You flew into the hillside. It was there before you.' : 'Prop strike. Keep the nose up until the mains are down.');
    if (Math.min(...legs.wheels) < -.35) return this.fail('You arrived. The landing gear did not.');
    this.contacting = true;
    for (const hit of legs.hits) {
      const nose = hit.id === 'N';
      if (hit.speed > (nose ? GULL.noseBreak : GULL.mainBreak)) return this.fail(hill || hit.speed > 1.6 * -c.vy ? 'You flew into the hillside. It was there before you.'
        : nose ? (this.touch ? 'You dropped it on and the nose leg folded. Hold the flare.' : 'Nosewheel first. It folded. Flare before touchdown.') : 'You arrived. The landing gear did not.');
      if (kind !== 'runway' && (hs > 30 || kind === 'roof')) return this.fail('That field was not a runway.');
      if (!this.touch) {
        this.touch = { t: this.t, x: c.x, z: c.z, sink: hit.speed, hs, kind, dir: Math.sign(c.vx), bounces: 0, first: hit.id };
        if (!this.free) c.throttle = 0;
        if (this.state === 'fly') this.state = 'rollout';
      } else if (!nose) {
        if (this.aloft) this.touch.bounces++;
        this.touch.sink = Math.max(this.touch.sink, hit.speed);
      }
      if (!nose) this.aloft = false;
      this.events.push({ type: 'touch', wheel: hit.id });
    }
    // Both mains down, wings level and no more bounce in it: it is rolling.
    const mains = legs.wheels[0] < 0 && legs.wheels[1] < 0;
    this.settle = mains && Math.abs(c.bank) < .08 && Math.abs(c.vy) < .6 ? (this.settle || 0) + DT : 0;
    if (this.settle > .25) {
      this.settle = 0;
      c.onGround = true; c.rotation = clamp(c.pitch, 0, .2); c.gamma = 0; c.vy = 0; c.y = gh;
    }
  }

  jetContact(kind, sink, hs, first) {
    const c = this.craft;
    if (first && (sink > SOFT.jetpack[1] || hs > 9)) return this.fail('You hit the ground like a dropped toaster.');
    // Standing: friction, no sinking in.
    c.vy = Math.max(0, c.vy); c.vx *= .9; c.vz *= .9;
    if (!first) return;
    this.events.push({ type: 'touch' });
    for (const p of this.pads) if (!p.done && Math.hypot(c.x - p.x, c.z - p.z) < p.r) {
      p.done = true; this.events.push({ type: 'pad' });
    }
    const t = this.target;
    if (t && Math.hypot(c.x - t.x, c.z - t.z) < t.r * 1.6 && this.pads.every(p => p.done || Math.hypot(c.x - p.x, c.z - p.z) > p.r)) this.land(sink, hs, kind);
    else if (this.free && sink > .2) this.events.push({ type: 'landed' });
  }

  land(sink, hs, kind) {
    const c = this.craft;
    this.touch = { t: this.t, x: c.x, z: c.z, sink, hs, kind };
    if (c.kind === 'jetpack') { c.vx = c.vy = c.vz = c.v = 0; return this.finish(); }
    // Run it out on foot. The score is already decided.
    if (this.target?.kind === 'deck' && kind === 'deck') { c.vx -= this.target.vx; c.vz -= this.target.vz; }
    c.vy = 0;
    this.slide = true; this.state = 'rollout';
    this.events.push({ type: 'touch' });
  }

  runOut() {
    const c = this.craft, t = this.target, v = Math.hypot(c.vx, c.vz), next = Math.max(0, v - 7.5 * DT);
    c.vx *= next / (v || 1); c.vz *= next / (v || 1); c.v = next;
    const ride = t?.kind === 'deck' && this.touch.kind === 'deck' ? t : null;
    const x = c.x + (c.vx + (ride ? ride.vx : 0)) * DT, z = c.z + (c.vz + (ride ? ride.vz : 0)) * DT;
    const [h, kind] = this.groundAt(x, z);
    // Stop short of an edge, a wall or the water.
    if (Math.abs(h - c.y) > .6 || kind === 'water') c.v = c.vx = c.vz = 0;
    else { c.x = x; c.z = z; c.y = h; }
    const k = Math.exp(-DT / .25);
    c.pitch *= k; c.bank *= k; c.brake *= k;
    if (c.v < .5) this.finish();
  }

  fail(reason) {
    this.state = 'crash';
    this.result = { total: 0, crashed: true, reason };
    this.events.push({ type: 'crash' });
  }

  finish() {
    this.state = 'done';
    this.events.push({ type: 'land' });
    if (this.free) { this.result = { total: 0, free: true }; return; }
    const m = this.m, w = m.weights, t = this.target, tp = this.touch;
    const parts = [];
    if (w.rings) { const n = this.rings.filter(r => r.done).length; parts.push([this.rings.some(r => r.kind === 'balloon') ? 'Balloons' : 'Rings', `${n}/${this.rings.length}`, w.rings * n / this.rings.length, w.rings]); }
    if (w.pads) { const n = this.pads.filter(p => p.done).length; parts.push(['Rooftops', `${n}/${this.pads.length}`, w.pads * n / this.pads.length, w.pads]); }
    let dist, onTarget;
    if (t.kind === 'runway') {
      const aim = RUNWAY.x + (tp.dir < 0 ? 1 : -1) * (RUNWAY.len / 2 - 130);
      dist = Math.hypot(tp.x - aim, (tp.z - RUNWAY.z) * 3);
      onTarget = tp.kind === 'runway';
    } else {
      dist = Math.hypot(tp.x - t.x, tp.z - t.z);
      onTarget = t.kind === 'deck' ? tp.kind === 'deck' : dist <= t.r;
    }
    const acc = onTarget ? clamp01(1 - (dist - t.r * .12) / (t.r * .88)) : 0;
    parts.push(['Landing', onTarget ? `${dist.toFixed(1)} m off` : 'off target', w.land * acc, w.land]);
    const [soft, hard] = SOFT[m.craft];
    // Every bounce is another landing, and costs some of the marks.
    const b = tp.bounces || 0, sv = clamp01((hard - tp.sink) / (hard - soft)) * .7 ** b;
    parts.push(['Touchdown', `${tp.sink.toFixed(1)} m/s${b ? ` · ${b} bounce${b > 1 ? 's' : ''}` : ''}`, w.soft * sv, w.soft]);
    const time = t.kind === 'runway' ? this.t : tp.t ?? this.t;
    const tv = clamp01((m.par * 1.6 - time) / (m.par * .6)) * (onTarget ? 1 : .5);
    parts.push(['Time', fmtTime(time), w.time * tv, w.time]);
    const total = Math.round(parts.reduce((s, p) => s + p[2], 0));
    this.result = { total, parts: parts.map(([a, b, c, d]) => [a, b, Math.round(c), d]), onTarget, dist, time };
  }
}

export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }

function segPoint(a, b, p) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2));
  return Math.hypot(a[0] + d[0] * k - p[0], a[1] + d[1] * k - p[1], a[2] + d[2] * k - p[2]);
}
