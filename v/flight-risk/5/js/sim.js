// One attempt at one test: flies the craft, counts rings, judges the landing, scores it.
// No rendering here; the game and the Node bot both drive Run.step().
import { makeCraft, stepCraft } from './craft.js';
import { ground, RUNWAY, bounds } from './terrain.js';

export const DT = 1 / 60;
const clamp01 = v => Math.max(0, Math.min(1, v));
const RING_R = { glider: 11, plane: 15, jetpack: 7, skydiver: 20 };
// Touchdown sink rates (m/s): [feather, broken].
const SOFT = { glider: [1, 4.6], plane: [.9, 3.8], jetpack: [1, 6.5], skydiver: [1.6, 7.2] };
const BOAT = { len: 36, beam: 12 };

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
    if (t?.kind === 'deck' && Math.abs(x - t.x) < BOAT.len / 2 && Math.abs(z - t.z) < BOAT.beam / 2) return [t.deck, 'deck'];
    return ground(x, z);
  }

  lift(x, y, z) {
    let w = 0;
    for (const th of this.thermals) {
      const d = Math.hypot(x - th.x, z - th.z);
      if (d < th.r) w += th.w * (1 - (d / th.r) ** 2) * clamp01((th.top - y) / 80);
    }
    return w;
  }

  get next() { return this.rings.find(r => !r.done) || this.pads.find(p => !p.done) || this.target; }

  step(inp) {
    if (this.state !== 'fly' && this.state !== 'rollout') return;
    const c = this.craft;
    this.t += DT;
    const t = this.target;
    if (t?.kind === 'deck') { t.x += t.vx * DT; t.z += t.vz * DT; }
    const p0 = [c.x, c.y, c.z];
    const [gh0] = this.groundAt(c.x, c.z);
    // Standing on a deck carries you with it.
    if (this.contacting && t?.kind === 'deck' && gh0 === t.deck) { c.x += t.vx * DT; c.z += t.vz * DT; }
    stepCraft(c, inp, { wind: this.wind, lift: (x, y, z) => this.lift(x, y, z), groundY: gh0 }, DT);
    this.checkRings(p0);
    const [gh, kind] = this.groundAt(c.x, c.z);
    if (c.y <= gh) this.contact(gh, kind);
    else this.contacting = false;
    if (this.state === 'rollout' && c.v < .8) this.finish();
    if (this.state !== 'fly' && this.state !== 'rollout') return;
    if (!this.free && this.t > this.m.limit) this.fail('Out of time. Marv has gone home.');
    if (!bounds(c.x, c.z) || c.y > 3000) this.fail('You left the training area.');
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
    const sink = Math.max(0, -c.vy), hs = Math.hypot(c.vx, c.vz);
    c.y = h;
    if (kind === 'water') return this.fail(c.kind === 'skydiver' ? 'You landed in the sea. The ferry did not stop.' : 'Splashdown. That is not a landing.');
    if (c.kind === 'plane') return this.planeContact(kind, sink, hs, first);
    if (c.kind === 'jetpack') return this.jetContact(kind, sink, hs, first);
    if (c.kind === 'skydiver') {
      if (c.phase === 'freefall') return this.fail('You forgot the parachute. It was the one thing.');
      if (c.phase === 'deploy') return this.fail('The chute was still opening. Open it higher.');
      if (sink > SOFT.skydiver[1]) return this.fail('Hard landing. Both ankles filed a complaint.');
      return this.land(sink, hs, kind);
    }
    // Glider.
    if (hs > 16) return this.fail('You flew into the ground at speed. Flare before touchdown.');
    if (sink > SOFT.glider[1]) return this.fail('Belly flop. Flare (pull back) just before touchdown.');
    this.land(sink, hs, kind);
  }

  planeContact(kind, sink, hs, first) {
    const c = this.craft;
    if (c.onGround) { c.y = this.groundAt(c.x, c.z)[0]; c.vy = 0; return; }
    if (sink > SOFT.plane[1] || Math.abs(c.bank) > .35 || c.gamma < -.25) return this.fail(sink > SOFT.plane[1] ? 'You arrived. The landing gear did not.' : 'Wingtip strike. Wings level for landing.');
    if (kind !== 'runway' && (hs > 30 || kind === 'roof')) return this.fail('That field was not a runway.');
    c.onGround = true; c.gamma = 0; c.vy = 0;
    if (!this.free) c.throttle = 0;
    if (first && !this.touch) this.touch = { x: c.x, z: c.z, sink, hs, kind, dir: Math.sign(c.vx) };
    this.events.push({ type: 'touch' });
    if (this.state === 'fly') this.state = 'rollout';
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
    this.touch = { x: c.x, z: c.z, sink, hs, kind };
    c.vx = c.vy = c.vz = 0; c.v = 0;
    this.finish();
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
    const sv = clamp01((hard - tp.sink) / (hard - soft));
    parts.push(['Touchdown', `${tp.sink.toFixed(1)} m/s`, w.soft * sv, w.soft]);
    const tv = clamp01((m.par * 1.6 - this.t) / (m.par * .6)) * (onTarget ? 1 : .5);
    parts.push(['Time', fmtTime(this.t), w.time * tv, w.time]);
    const total = Math.round(parts.reduce((s, p) => s + p[2], 0));
    this.result = { total, parts: parts.map(([a, b, c, d]) => [a, b, Math.round(c), d]), onTarget, dist, time: this.t };
  }
}

export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }

function segPoint(a, b, p) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2));
  return Math.hypot(a[0] + d[0] * k - p[0], a[1] + d[1] * k - p[1], a[2] + d[2] * k - p[2]);
}
