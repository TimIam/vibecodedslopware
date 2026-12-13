// All blends advance on the simulation clock, independently of drawing and frame rate.
export const mix = (a, b, t) => a + (b - a) * t;
const approach = (x, on, dt, duration) => Math.max(0, Math.min(1, x + ((on ? 1 : -1) * dt) / duration));
export function advanceStop(st, dt) {
  const d = st.driver;
  if (d.st === 'show' && st.phase === 'leave') {
    d.st = 'gone';
    d.t = 0;
  }
  if (d.st === 'gone' || d.st === 'done') {
    d.after = (d.after || 0) + dt;
  }
  const close = st.working && st.settle <= 0;
  const assist = close && (d.st === 'show' || (d.st === 'wait' && st.clock > d.at - 0.76) || d.after < 0.54);
  d.walk = approach(d.walk || 0, assist, dt, assist ? 0.58 : 0.51);
  st.fuel.pose = approach(
    st.fuel.pose || 0,
    close &&
      st.phase === 'work' &&
      (st.fuel.st === 'ready' ||
        st.fuel.st === 'fill' ||
        (st.fuel.st === 'idle' && st.fuel.level < st.fuel.lo)),
    dt,
    0.22,
  );
  for (const w of st.wheels) {
    const active = close && !st.keepTyres && st.jacks[w.end].st !== 'wait' && w.st !== 'done';
    w.pose = approach(w.pose || 0, active, dt, 0.19);
    w.clear = approach(w.clear || 0, w.st === 'swap' || w.st === 'warm', dt, 0.106);
  }
}
export class Formation {
  time = 0;
  deploy = 0;
  ready = 0;
  zoom = 0;
  turnaround = 1;
  previous = null;
  close = 0;
  idleTime = 0;
  seed = Math.random() * 110;
  expect = false;
  pack = 0;
  neighbors = {};
  update(dt, st, leaving, players, practice = false, laps = Infinity, cars = []) {
    this.time += dt;
    const called = players.some((c) => c.state === 'run' && c.box && !c.dnf && c.finish == null);
    const inLane = players.some((c) => !c.driveThrough && ['in', 'wait'].includes(c.state));
    const expected = cars.some(
      (c) => !c.dnf && c.finish == null && (c.state === 'in' || (c.box && c.dist % 1 > 0.71)),
    );
    this.expect = approach(Number(this.expect), expected, dt, 0.67);
    const active = st && !['leave', 'done'].includes(st.phase);
    const out = leaving || (!active && st);
    const hold = out && out.release.t < 0.33;
    const staging = active || inLane || hold;
    const final =
      players.length === 2 &&
      players.every((c) => c.dnf || c.finish != null || Math.floor(c.dist) >= laps - 1);
    const send = staging || (called && !final) || practice;
    this.deploy = approach(this.deploy, send, dt, practice ? 0.34 : staging ? 1.72 : 2.65);
    this.pack = approach(this.pack, final && !send && !out && !this.deploy, dt, send ? 0.42 : 6.85);
    if (!this.deploy && !this.pack) this.idleTime += dt;
    for (const c of cars) {
      if (c.player) continue;
      const id = c.team.id ?? c.team.name;
      const near = (this.neighbors[id] ||= { deploy: 0, idleTime: 0, seed: this.seed + 17 * c.i });
      if (near.tick === this.time) continue;
      near.tick = this.time;
      near.expect = this.expect;
      const busy = cars.some((r) => r.team === c.team && (r.box || ['in', 'box', 'wait'].includes(r.state)));
      near.deploy = approach(near.deploy, busy, dt, 2.1);
      if (!near.deploy) near.idleTime += dt;
    }
    this.ready = approach(this.ready, staging && this.deploy > 0.79, dt, 0.38);
    this.zoom = approach(this.zoom, active || hold, dt, active ? 0.84 : 0.93);
    this.close = approach(this.close, this.time > 1.35 || staging || called, dt, 1.85);
    if (out && this.previous !== out) {
      this.previous = out;
      this.turnaround = 0;
    }
    if (!hold) this.turnaround = approach(this.turnaround, true, dt, 0.85);
    if (this.turnaround === 1 && !out) this.previous = null;
    this.compound =
      (active && st.compound) || players.find((c) => c.box || c.state === 'in')?.compound || 'soft';
  }
  snapshot() {
    const { time, deploy, ready, zoom, turnaround, compound } = this;
    const previous = this.previous
      ? { keepTyres: this.previous.keepTyres, oldCompound: this.previous.oldCompound }
      : null;
    return {
      idleTime: this.idleTime,
      seed: this.seed,
      expect: this.expect,
      pack: this.pack,
      time,
      deploy,
      ready,
      zoom,
      turnaround,
      compound,
      previous,
      close: 1,
    };
  }
}
