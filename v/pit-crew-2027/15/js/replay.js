// A rolling 30 seconds of pose data. Replays never advance the simulation,
// touch the saved result, or re-trigger fuel, crew or timing events.
const capacity = 30 * 60;
function capture(st, t, track) {
  const { phase, working, carX, carY, offset, clock, compound, oldCompound, keepTyres } = st;
  return {
    t,
    track,
    phase,
    working,
    carX,
    carY,
    offset,
    clock,
    compound,
    oldCompound,
    keepTyres,
    car: { num: st.car.num },
    lift: [...st.lift],
    release: { ...st.release },
    fuel: { ...st.fuel },
    fire: st.fire && { ...st.fire },
    repair: st.repair && { ...st.repair },
    jacks: { a: { ...st.jacks.a }, d: { ...st.jacks.d } },
    wheels: st.wheels.map((w) => ({ ...w })),
    traffic: st.traffic.map((o) => ({ ...o })),
  };
}
export class Replay {
  constructor() {
    this.tape = [];
    this.recorded = 0;
    this.last = [];
    this.active = false;
    this.camera = 0;
  }
  record(st, t, track, formation) {
    const snap = capture(st, t, track);
    snap.form = formation.snapshot();
    snap.driver = { ...st.driver };
    snap.t = st.t;
    snap.time = t;
    const light = st.phase === 'release' ? st.danger() : 2;
    snap.danger = () => light;
    this.tape[this.recorded++ % capacity] = snap;
    if (st.done) {
      const start = this.recorded % capacity;
      this.last = this.tape.slice(start).concat(this.tape.slice(0, start));
      this.recorded = 0;
      this.tape = [];
    }
  }
  start() {
    this.frame = 0;
    this.active = true;
    this.playing = true;
  }
  cycle(d) {
    this.camera = (this.camera + d + 3) % 3;
  }
  update(dt) {
    if (this.playing) this.frame += dt * 30;
    if (this.frame >= this.last.length) {
      this.frame = 0;
      this.playing = false;
    }
  }
  get current() {
    return this.last[Math.floor(this.frame)];
  }
  get name() {
    return ['DIRECTOR', 'FRONT JACK', 'REAR JACK'][this.camera];
  }
  get angle() {
    if (this.camera) return this.camera;
    const s = this.current;
    if (s.driver.walk > 0.72 && s.phase !== 'leave') return 4;
    if (s.phase === 'arrive') return 3;
    if (s.phase === 'leave' || s.jacks.d.st === 'drop' || s.jacks.d.st === 'down') return 1;
    if (s.jacks.a.st === 'drop' || s.clock < 1.48) return 2;
    return 3;
  }
}
