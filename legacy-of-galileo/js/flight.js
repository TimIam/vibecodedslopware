// The ship in flight: engine, attitude, guidance programs, radiation, touchdown. No drawing here.
import { MOONS, JUP, G0, DAY, moonAngle, moonPos, gravity, rk4, stepSize, autoframe, coast, copy, elements, toPeri, hyp, wrap, wrap2, clamp, radiation, reframe } from "./phys.js";
import * as nav from "./nav.js";
// Where the settlements are: angle east of the point that faces Jupiter. Jupiter stands (90 - |lon|) degrees up in their sky.
export const BASES = [{ name: "Prometheus", lon: 1.16 }, { name: "Conamara", lon: -1.2 }, { name: "Medici", lon: 1.24 }, { name: "Valhalla Port", lon: -1.28 }];
export const baseAngle = (k, t) => moonAngle(k, t) + Math.PI + BASES[k].lon;
export const PAD = 40, WARPS = [1, 2, 5, 10, 50, 200, 1000, 5000, 20000, 60000];
const unit = (a) => [Math.cos(a), Math.sin(a)];
export class Flight {
  // spec: {dry, propMax, thrust, ve, rcs, shield, gentle?}; env: {storm(t), plumes(t, moon), padClosed(t, moon), damageK}
  constructor(spec, { moon, t, prop, cargo = 0, docked = null, env = {}, seed = 1 }) {
    Object.assign(this, { spec, prop, cargo, env, moon, t0: t, dose: 0, stress: 0, hull: 100, thr: 0, cmd: 0, w: 0, warp: 1, auto: true, log: [], hand: { secs: 0, total: 0 }, dvUsed: 0, peak: 0, maxDose: 0, shelter: false, dest: null, plan: null, node: null, want: null, status: "landed", prog: "HOLD", input: { turn: 0, thr: 0, x: 0, y: 0 }, raw: false, glitch: 0, rnd: seed, sink: 0, plume: 0, legs: 1, events: [] });
    this.s = { f: moon, t, x: 0, y: 0, u: 0, v: 0 }; this.tgt = docked; if (docked) { this.status = "docked"; this.stick(); } else this.sit(0);
  }
  get mass() { return this.spec.dry + this.prop + this.cargo; } get amax() { return this.spec.thrust / this.mass; } get dvLeft() { return this.spec.ve * Math.log(this.mass / (this.spec.dry + this.cargo)); }
  get up() { return Math.atan2(this.s.y, this.s.x); } get r() { return hyp(this.s.x, this.s.y); } get alt() { return this.r - (this.s.f < 0 ? JUP.R : MOONS[this.s.f].R); }
  get rj() { if (this.s.f < 0) return this.r; const p = moonPos(this.s.f, this.s.t); return hyp(p[0] + this.s.x, p[1] + this.s.y); }
  random() { this.rnd = (this.rnd * 1664525 + 1013904223) >>> 0; return this.rnd / 4294967296; }
  say(text, level = 0) { this.log.push({ t: this.s.t, text, level }); this.events.push({ say: text, level }); } emit(name, data) { this.events.push({ name, data }); }
  // Velocity over the ground beneath, split into climb and eastward speed; distance east from the pad.
  local() { const s = this.s, r = this.r, m = MOONS[s.f], c = s.x / r, q = s.y / r, vr = s.u * c + s.v * q, ve = -s.u * q + s.v * c, off = s.f < 0 ? 0 : wrap(this.up - baseAngle(s.f, s.t)); return { r, h: r - (m ? m.R : JUP.R), vr, ve, vg: ve - (m ? m.n * r : 0), off, d: off * (m ? m.R : 0), tilt: wrap(this.att - this.up) }; }
  sit(d = 0) { const m = MOONS[this.moon], a = baseAngle(this.moon, this.s.t) + d / m.R; Object.assign(this.s, { f: this.moon, x: m.R * Math.cos(a), y: m.R * Math.sin(a) }); this.s.u = -m.n * this.s.y; this.s.v = m.n * this.s.x; this.att = a; this.w = 0; this.sitD = d; }
  stick() { const g = this.tgt, r = hyp(g.x, g.y), k = 1 - DOCK / r; Object.assign(this.s, { f: 3, t: g.t, x: g.x * k, y: g.y * k, u: g.u * k, v: g.v * k }); this.att = this.up; }

  // ---- orders ----
  launch(dest, plan) { this.dest = dest; this.plan = plan; if (this.status === "docked") { this.status = "flying"; this.set("BACKOFF"); this.say("Undocked. Backing out below the transport."); } else { this.status = "flying"; this.set("ASCENT"); this.say(`${BASES[this.moon].name} is dropping away.`); } this.legs = 1; }
  set(prog, data = {}) { this.prog = prog; this.pd = data; this.got = 0; this.node = null; if (prog !== "FINAL") this.sink = 0; this.emit("prog", prog); }
  toggleAuto(v = !this.auto) { this.auto = v; if (!v && this.prog === "FINAL") this.sink = clamp(-this.local().vr, 0.5, 20); this.cmd = this.thr; this.say(v ? "Computer has control." : "You have control."); }
  goTo(dest) { this.dest = dest; this.plan = null; }

  get busy() { return this.thr > 0.001 || this.cmd > 0.001 || this.prog === "TRIM" || (this.node && this.s.t >= this.node.t0 - 0.01) || (this.prog === "CAPTURE" && this.pd.lit) || hyp(this.rx || 0, this.ry || 0) > 0; }
  // Next thing worth stopping the clock for, in seconds.
  nextStop() { if (this.node) return this.node.t0 - this.s.t - 20; if (this.pd?.wake) return this.pd.wake - this.s.t; if (this.prog === "DESCENT" && this.pd.eta) return this.pd.eta - 12; return Infinity; }
  maxWarp() {
    if (this.status === "landed" || this.status === "docked") return 60000; if (this.status !== "flying") return 1; if (this.busy) return this.auto && this.prog !== "FINAL" && !["PROX", "BACKOFF"].includes(this.prog) ? 25 : 10; if (["PROX", "BACKOFF"].includes(this.prog)) return 10; if (this.prog === "FINAL" || (this.s.f >= 0 && this.alt < 15e3)) return this.auto ? 10 : 5;
    const n = this.nextStop(); if (n < 6) return 2; let w = n / 0.7; if (this.s.f >= 0) w = Math.min(w, this.prog === "WAIT" ? 30000 : this.r < MOONS[this.s.f].R * 1.6 ? 2000 : 8000); return Math.max(1, w);
  }

  // Advance by real seconds times warp.
  advance(real) { const cap = this.maxWarp(); this.eff = Math.min(this.warp, cap); let left = real * this.eff; while (left > 1e-9 && this.status === "flying") { left -= this.tick(left); const m = this.maxWarp(); if (m < this.eff) { left *= m / this.eff; this.eff = m; } } if (left > 0 && this.status !== "flying" && this.status !== "lost") { this.s.t += left; this.idle(left); } }
  idle(dt) { if (this.status === "docked") { coast(this.tgt, this.s.t); this.stick(); this.irradiate(dt, 0.4); } else { this.sit(this.sitD); } }
  irradiate(dt, k = 1) { const D = radiation(this.rj) * (this.env.storm?.(this.s.t) ?? 1) * this.spec.shield * (this.shelter ? 0.3 : 1) * k; this.doseRate = D; this.dose += D * dt / DAY; }

  tick(left) {
    const s = this.s, near = s.f >= 0 && this.alt < 400e3, hot = this.busy || this.input.turn || this.input.x || this.input.y || ["PROX", "BACKOFF", "FINAL"].includes(this.prog) || (s.f >= 0 && this.alt < 15e3);
    let h = Math.min(left, hot ? 0.1 : stepSize(s, 0.03)); const stop = this.nextStop(); if (!hot && stop > 0) h = Math.min(h, stop + 0.01); if (this.node && s.t < this.node.t0) h = Math.min(h, Math.max(0.05, this.node.t0 - s.t)); if (this.prog === "DESCENT") h = Math.min(h, clamp((this.pd.eta ?? 0) / 4, 0.1, 30)); h = Math.max(h, 1e-4);
    const was = this.node, prog = this.prog, cue = this.guide(h); this.cue = cue; if (h > 0.2 && (this.node !== was || this.prog !== prog)) return 0; this.fly(cue, h);
    const a = this.thr * this.spec.thrust / this.mass, [c, q] = unit(this.att), fx = a * c + this.rx, fy = a * q + this.ry, used = (this.thr * this.spec.thrust / this.spec.ve + hyp(this.rx, this.ry) * this.mass / (this.spec.ve * 0.42)) * h;
    this.acc = hyp(fx, fy); this.dvUsed += this.acc * h; this.peak = Math.max(this.peak, this.acc); this.prop = Math.max(0, this.prop - used); if (this.prop <= 0 && !this.dry) { this.dry = true; this.thr = this.cmd = 0; this.say("Tanks dry. Main engine and thrusters are gone.", 2); this.emit("dry"); }
    rk4(s, h, fx, fy); if (this.tgt) { if (s.f === 3 && this.r < MOONS[3].R * 4) coast(this.tgt, s.t); else this.tgt = transportAt(s.t); } this.lastT = h; this.irradiate(h); this.hazards(h); autoframe(s); if (this.stress < 100 && this.spec.live) this.stress = clamp(this.stress + (this.acc > 4 ? (this.acc - 4) * 0.16 : -0.02) * h + this.doseRate / DAY * h * 40, 0, 100);
    if (["FINAL", "PROX"].includes(this.prog)) { this.hand.total += h; if (!this.auto) this.hand.secs += h; }
    this.contact(); return h;
  }
  hazards(h) {
    const s = this.s; if (s.f >= 0 && this.alt < 420e3 && this.env.plumes) { let den = 0; for (const p of this.env.plumes(s.t, s.f)) { const off = wrap(this.up - baseAngle(s.f, s.t) - p.off) * MOONS[s.f].R, H = p.height, y = this.alt / H; if (y > 1.05) continue; const wide = p.width * (0.25 + 1.6 * Math.sqrt(clamp(y, 0, 1))); den = Math.max(den, p.power * Math.exp(-((off / wide) ** 2) * 2) * (1.05 - y)); } this.plume = den; if (den > 0.03) { const v = hyp(s.u, s.v); this.hurt(den * (v / 1500) ** 2 * h * 0.55 * (this.spec.armour ?? 1), "plume"); if (!this.inPlume) { this.inPlume = true; this.say(s.f === 0 ? "Sulfur frost and ash on the hull. We are inside a plume." : "Ice grains on the hull. We are inside a plume.", 2); this.emit("plume"); } } else if (den < 0.01) this.inPlume = false; } else this.plume = 0;
    // Single-event upsets: the computer reboots, and the ship is yours until it is back
    if (this.glitch > 0) { this.glitch -= h; if (this.glitch <= 0) { this.glitch = 0; this.say("Computer back up. Guidance has control again."); } } else { const rate = radiation(this.rj) * (this.env.storm?.(s.t) ?? 1) * (this.shelter ? 0.4 : 1) / 36; if (this.auto && s.f >= 0 && this.alt > 3e3 && this.alt < 200e3 && this.acc > 0.2 && this.random() < rate * h * 0.0011 * (this.spec.hardened ? 0.25 : 1)) { this.glitch = 9; this.say("Radiation upset. Guidance is rebooting: hold her nose on the marker.", 2); this.emit("glitch"); } }
  }
  hurt(d, why) { this.hull -= d; if (this.hull <= 0 && this.status === "flying") this.lose(why === "plume" ? "The hull was scoured through inside the plume." : "The ship broke up."); }
  lose(text) { this.status = "lost"; this.thr = this.cmd = 0; this.say(text, 3); this.emit("lost", text); }

  // Attitude, throttle and thrusters. In hand flying the stick wins; the cue is only a marker.
  fly(cue, h) {
    const I = this.input, manual = !this.auto || (this.glitch > 0 && I.turn), rate = 0.16, acc = 0.12, out = this.glitch > 0; let want = null; this.rx = this.ry = 0;
    if (!manual) { want = out ? this.att : cue.dir; this.cmd = out ? this.cmd : cue.thr; } else if (this.prog === "FINAL" && !this.raw) { want = this.up - I.turn * -0.3; if (!I.turn) { const v = this.local().vg; want = this.up + clamp(v * 0.02, -0.12, 0.12) * (Math.abs(v) < 6 ? 1 : 0); } this.sink = clamp(this.sink - I.thr * 5 * h, -4, 30); const L = this.local(), g = gravityAt(this, L), a = (g + (-this.sink - L.vr) * 1.1) / Math.max(0.5, Math.cos(L.tilt)); this.cmd = clamp(a / this.amax, 0, 1); }
    else if (["PROX", "BACKOFF"].includes(this.prog)) { want = this.up; this.cmd = 0; } else if (cue.burn || cue.hold) { want = cue.dir; if (I.turn) want = null; } 
    if (h > 1 && want != null) { this.att = want; this.w = 0; } else if (want == null) { const goal = I.turn * rate; if (!I.turn && Math.abs(this.w) < 0.004) this.w = 0; this.w += clamp(goal - this.w, -acc * h, acc * h); this.att += this.w * h; } else { const e = wrap(want - this.att), goal = clamp(e * 1.2, -rate, rate); this.w = Math.abs(e) < 0.004 && Math.abs(this.w) < 0.02 ? 0 : this.w + clamp(goal - this.w, -acc * 3 * h, acc * 3 * h); this.att = this.w === 0 && Math.abs(e) < 0.004 ? want : this.att + this.w * h; }
    this.att = wrap(this.att); if (manual && !(this.prog === "FINAL" && !this.raw) && !["PROX", "BACKOFF"].includes(this.prog)) this.cmd = clamp(this.cmd + I.thr * h * 0.7, 0, 1);
    if (this.shelter && !manual && (cue.thr > 0 || cue.rcs || (this.node && this.prog === "BURN" && this.s.t > this.node.t0 - 90))) { this.shelter = false; this.say("Out of the cellar for the burn."); }
    let t = this.cmd; if (!manual && Math.abs(wrap(cue.dir - this.att)) > 0.2 && !["FINAL"].includes(this.prog)) t = 0; if (this.dry || this.shelter) t = 0; this.thr += clamp(t - this.thr, -2.2 * h, 1.4 * h); if (t === 0 && this.thr < 0.02) this.thr = 0;
    let tx = 0, ty = 0; if (!this.dry && !this.shelter) { if (manual && (I.x || I.y) && s3(this)) { const [ux, uy] = unit(this.up); tx = I.y * ux - I.x * uy; ty = I.y * uy + I.x * ux; tx *= this.spec.rcs; ty *= this.spec.rcs; } else if (!manual && cue.rcs) { const k = Math.min(1, this.spec.rcs / (hyp(...cue.rcs) || 1)); tx = cue.rcs[0] * k; ty = cue.rcs[1] * k; } } this.rx = tx; this.ry = ty;
  }

  // ---- guidance ---- each returns {dir, thr, rcs?, burn?, hold?}
  guide(h) { return this["g" + this.prog]?.(h) ?? { dir: this.att, thr: 0 }; }
  limit() { return Math.min(1, (this.spec.live ? 3.9 : 10.5) / this.amax); } // m/s²: livestock bruise, people only complain
  gHOLD() { return { dir: this.att, thr: 0 }; }
  gASCENT() {
    const L = this.local(), m = MOONS[this.s.f], a = this.amax * this.limit(), rt = m.R + nav.parkAlt(this.dest === "ship" ? 0 : this.dest), vc = Math.sqrt(m.mu / rt), g = m.mu / L.r ** 2 - L.ve ** 2 / L.r; if (L.h > 60) this.legs = Math.max(0, this.legs - h01);
    if (L.h < 180) return { dir: this.up, thr: this.limit() }; const tgo = Math.max(4, (vc - L.ve) / (a * 0.93)); if (vc - L.ve < 3) { this.set("TRIM", { then: "ORBIT" }); return { dir: this.att, thr: 0 }; }
    const ar = clamp(6 * (rt - L.r) / tgo ** 2 - 4 * L.vr / tgo + g, -a * 0.6, a * 0.88), ah = Math.sqrt(a * a - ar * ar); return { dir: this.up + Math.atan2(ah, ar), thr: this.limit() * (vc - L.ve < 30 ? clamp((vc - L.ve) / 25, 0.15, 1) : 1) };
  }
  // Make the orbit round where we are.
  gTRIM() { const s = this.s, r = this.r, m = MOONS[s.f], vc = Math.sqrt(m.mu / r), c = s.x / r, q = s.y / r, d = [-vc * q - s.u, vc * c - s.v], n = hyp(...d); if (n < 0.25) { this.set(this.pd.then || "ORBIT"); return { dir: this.att, thr: 0 }; } this.dvGo = n; if (n < 6) return { dir: this.att, thr: 0, rcs: [d[0] * 0.4, d[1] * 0.4], burn: 1 }; return { dir: Math.atan2(d[1], d[0]), thr: clamp(n / this.amax / 1.6, 0.05, this.limit()), burn: 1 }; }
  gORBIT() { this.arrive(); return { dir: this.att, thr: 0, hold: 1 }; }
  // In orbit: decide what comes next.
  arrive() {
    const k = this.s.f; if (this.dest == null) return; const goal = nav.destMoon(this.dest); if (k === goal) return this.dest === "ship" ? this.set("RDV") : this.set("DESCENT");
    if (!this.plan || this.plan.A !== k) { const pc = nav.porkchop(k, goal, this.s.t + 1800, MOONS[Math.max(k, goal)].period * 1.2, 48, 26, undefined, nav.parkAlt(this.dest)); this.plan = pc.best.find((b) => b.dv < this.dvLeft * 0.8) || pc.best[0]; }
    let w = this.plan; if (w.t < this.s.t - 3600 * 6) { const pc = nav.porkchop(k, goal, this.s.t + 600, 86400 * 9, 60, 26, undefined, nav.parkAlt(this.dest)); w = this.plan = pc.best[0]; this.say("That window has passed. Taking the next one.", 1); }
    const wait = w.t - this.s.t - 9000; if (wait > 0) { if (this.prog !== "WAIT") { this.set("WAIT", { wake: w.t - 9000 }); this.say(`Holding in orbit ${fmtDur(wait)} for the window.`); } return; }
    const n = nav.departure(this.s, w, { mass: this.mass, ve: this.spec.ve, thrust: this.spec.thrust * this.limit() }); this.set("BURN", { kind: "depart", next: "TRANSIT" }); this.node = { ...n, kind: "Departure", k: this.limit() }; this.tArr = n.tArr; this.say(`Departure burn in ${fmtDur(n.t0 - this.s.t)}: ${Math.round(n.dv)} m/s.`);
  }
  gWAIT() { if (this.s.t >= this.pd.wake) this.arrive(); return { dir: this.up + Math.PI / 2, thr: 0, hold: 1 }; }
  // Fixed-direction burn of node.dv, centred on node.t.
  gBURN(h) {
    const n = this.node, s = this.s; if (!n) { this.set(this.pd.next || "ORBIT"); return { dir: this.att, thr: 0 }; } if (this.thr > 0 && s.t > n.t0 - 60) this.got += this.thr * this.amax * Math.cos(wrap(this.att - n.dir)) * h; const left = n.dv - this.got; this.dvGo = left;
    const done = left < 0.15 || (!this.auto && this.got > 1 && this.cmd === 0 && this.thr === 0); if (done) { const miss = Math.abs(left); this.say(miss < 1 ? "Cutoff. Residuals under a metre per second." : `Cutoff. ${miss.toFixed(1)} m/s off; we will trim it later.`, miss > 25 ? 1 : 0); this.emit("burn", miss); this.cmd = 0; const nx = this.pd.next; this.set(nx, this.pd.data); return { dir: this.att, thr: 0 }; }
    if (s.t > n.t0 + n.tb + 240 && this.got < 1) { this.say("Burn missed. Working out another.", 1); if (this.pd.kind === "depart") this.set("ORBIT"); else this.set(this.pd.next, this.pd.data); return { dir: this.att, thr: 0 }; }
    if (n.small) { if (s.t < n.t0) return { dir: this.att, thr: 0, hold: 1 }; const a = Math.min(this.spec.rcs, left / h); this.got += a * h; return { dir: this.att, thr: 0, rcs: [Math.cos(n.dir) * a, Math.sin(n.dir) * a], burn: 1 }; }
    return { dir: n.dir, thr: s.t >= n.t0 ? clamp(left / this.amax / 0.8, 0.04, n.k ?? 1) : 0, burn: 1 };
  }
  makeNode(dv, kind, lead, next, data) { const n = hyp(...dv), tb = this.mass * (1 - Math.exp(-n / this.spec.ve)) * this.spec.ve / this.spec.thrust, small = n < 9; this.set("BURN", { kind, next, data }); this.node = { t: this.s.t + lead + tb / 2, t0: this.s.t + lead, tb: small ? n / this.spec.rcs : tb, dir: Math.atan2(dv[1], dv[0]), dv: n, kind, small, k: this.limit() }; }
  // Coasting between moons, with corrections at set points.
  gTRANSIT() {
    const s = this.s, B = nav.destMoon(this.dest), alt = nav.parkAlt(this.dest), D = this.pd; D.n ??= 0; if (s.f === B) { if (D.n >= 3 || D.n < 0) { this.set("CAPTURE"); return { dir: this.att, thr: 0 }; } const v = nav.trimPeri(s, alt), n = hyp(...v); if (n > 0.3) this.makeNode(v, "Approach trim", 60, "TRANSIT", { n: 3 }); else D.n = 3; return { dir: this.att, thr: 0 }; }
    if (!this.tArr) { const r = nav.rescue(s, B, alt); this.tArr = r.tArr; } const left = this.tArr - s.t; if (left < -DAY / 3) { this.say("We have missed the moon. Plotting a way back.", 2); const r = nav.rescue(s, B, alt); this.tArr = r.tArr; D.n = 0; D.wake = 0; return { dir: this.att, thr: 0 }; }
    const tof = D.tof ??= left, due = D.n === 0 ? s.f < 0 : D.n === 1 ? left < tof * 0.45 : D.n === 2 ? left < tof * 0.12 : false; if (!due) { const f = D.n === 1 ? 0.45 : 0.12; D.wake = D.n === 0 || D.n > 2 ? 0 : this.tArr - tof * f; return { dir: this.att, thr: 0, hold: 1 }; }
    const st = D.n ? nav.steer(s, B, alt) : null; if (st) this.tArr = st.t; const a = st || nav.aim(s, B, this.tArr, alt), next = { n: D.n + 1, tof }; if (!a) { this.pd = next; return { dir: this.att, thr: 0 }; } const n = hyp(...a.dv); if (n < 0.05) { this.pd = next; return { dir: this.att, thr: 0 }; } if (n > this.dvLeft * 0.9 && !this.short) { this.short = true; this.say("Not enough propellant to correct this path. The menu has the tug company's number.", 2); } this.makeNode(a.dv, "Course correction", 120, "TRANSIT", next); this.say(`Course correction: ${n < 9 ? n.toFixed(1) : Math.round(n)} m/s.`); return { dir: this.att, thr: 0 };
  }
  // Brake into orbit around the closest point.
  gCAPTURE() {
    const s = this.s, m = MOONS[s.f]; if (s.f < 0) { this.say("We have left the moon behind.", 2); this.tArr = null; this.set("TRANSIT", { n: 0 }); return { dir: this.att, thr: 0 }; } const el = elements(m.mu, s.x, s.y, s.u, s.v), r = this.r, vc = Math.sqrt(m.mu / r), c = s.x / r, q = s.y / r, d = [-vc * q - s.u, vc * c - s.v], n = hyp(...d);
    if (!this.pd.lit) {
      if (!this.pd.pass || (r < m.R * 4 && !this.pd.fine)) { this.pd.fine = r < m.R * 4; const q = nav.pass(copy(s), s.f, s.t + 4 * DAY); if (!q) { if (r > m.R * 6) { this.tArr = null; this.set("TRANSIT", { n: 0 }); return { dir: this.att, thr: 0 }; } this.pd.lit = true; return { dir: Math.atan2(d[1], d[0]), thr: 0, burn: 1 }; }
        const vp = Math.sqrt(2 * (q.E + m.mu / q.r)), dv = vp - Math.sqrt(m.mu / q.r), k = this.limit(), tb = this.mass * (1 - Math.exp(-dv / this.spec.ve)) * this.spec.ve / this.spec.thrust / k; if (!this.pd.pass) this.say(q.r < m.R + 5e3 ? "This path ends in the ground." : `Capture burn in ${fmtDur(q.t - tb * 0.52 - s.t)}: ${Math.round(dv)} m/s. Miss it and we do not stop.`, 1); this.pd.pass = q; this.node = { t: q.t, t0: q.t - tb * 0.52, tb, dv, kind: "Capture" }; }
      const N = this.node; N.dir = Math.atan2(-s.v, -s.u); this.dvGo = N.dv; if (this.auto ? s.t >= N.t0 : this.thr > 0) this.pd.lit = true; else { if (s.t > N.t + 1200) { this.say("We went past without stopping.", 2); this.tArr = null; this.set("TRANSIT", { n: 0 }); } return { dir: N.dir, thr: 0, burn: 1 }; }
    }
    this.dvGo = n; if (el.E < 0 && n < 40) { this.node = null; this.set("TRIM", { then: "ORBIT" }); this.say(`In orbit around ${m.name}.`); this.emit("orbit", s.f); return { dir: this.att, thr: 0 }; } return { dir: Math.atan2(d[1], d[0]), thr: clamp(n / this.amax / 1.5, 0.05, this.limit()), burn: 1 };
  }
  // Orbit to pad: brake at constant deceleration, fall on a cubic, arrive over the pad.
  gDESCENT() {
    const L = this.local(), m = MOONS[this.s.f], D = this.pd, a = this.amax * this.limit(), ab = Math.min(3.6, a * 0.72, Math.sqrt(Math.max(0.2, a * a * 0.9 - m.g * m.g))), v = Math.max(1, L.vg), dist = L.off > 0 && !D.lit ? (2 * Math.PI - L.off) * m.R : -L.d, gate = 60;
    if (!D.lit) { const need = v * v / (2 * ab) * (radiation(this.rj) > 1 ? 1.07 : 1.03) + 2000; D.eta = (dist - need) / v; const shut = this.hold ? "your order" : this.env.padClosed?.(this.s.t, this.s.f); if (shut && D.eta < 60) { if (!D.held) this.say(this.hold ? "Staying in orbit until you say so." : `Pad closed: ${shut}. Going around.`, 1); D.held = true; if (dist < need) return { dir: this.up - Math.PI / 2, thr: 0, hold: 1 }; } else D.held = false; if (dist - need < 0 && dist > need * 0.8 && !shut) { D.lit = true; D.ab = ab; this.say("Braking for landing."); this.emit("pdi"); } return { dir: this.up - Math.PI / 2, thr: 0, hold: 1 }; }
    this.legs = Math.min(1, this.legs + (L.h < 9000 ? h01 : 0)); const left = Math.max(1, dist > m.R ? 1 : dist - gate), ah = Math.min(a * 0.86, v * v / (2 * left)), tgo = clamp(v / ah, 3, 4000), g = m.mu / L.r ** 2 - L.ve ** 2 / L.r, ht = 420, vt = -14, zem = ht - (L.h + L.vr * tgo), zev = vt - L.vr, ar = clamp(6 * zem / tgo ** 2 - 2 * zev / tgo + g, -a * 0.45, a);
    if (L.vg < 6 || (L.vg < 14 && tgo < 9) || (L.vg < 30 && L.h < 200)) { this.set("FINAL"); this.sink = clamp(-L.vr, 3, 25); this.emit("final"); this.say(this.auto ? "Over the pad. Coming down." : "Over the pad. Your landing."); return { dir: this.up, thr: this.cmd }; }
    const top = Math.sqrt(Math.max(0, a * a - ar * ar)), h2 = Math.min(ah, Math.max(top, a * 0.2)); return { dir: this.up - Math.atan2(h2, ar), thr: clamp(hyp(h2, ar) / this.amax, 0, 1) };
  }
  gFINAL() { const L = this.local(), m = MOONS[this.s.f], a = this.amax, far = Math.abs(L.d); this.legs = 1; const vh = clamp(-L.d * 0.09, -18, 18), lim = 0.32 * m.g + 0.25 + (L.h > 60 ? clamp(Math.abs(L.vg) - 5, 0, 10) * 0.09 : 0), ah = clamp((vh - L.vg) * 0.35, -lim, lim), hold = (far > 60 && L.h < 160) || ((far > 9 || Math.abs(L.vg) > 0.9) && L.h < 45), vv = hold ? -clamp((L.h - 22) / 12, 0, 3) : -clamp(0.9 + L.h * 0.075, 0, Math.min(26, Math.sqrt(2 * 0.35 * (a - m.g) * Math.max(1, L.h)))), av = clamp(m.g + (vv - L.vr) * 0.9, 0.1, a); return { dir: this.up + Math.atan2(ah, Math.max(av, m.g * 0.6)), thr: clamp(av / a / Math.max(0.6, Math.cos(L.tilt)), 0, 1) }; }
  // Transport rendezvous and docking.
  gRDV() {
    if (!this.tgt) { this.say("The transport is not here. Going down to Valhalla instead.", 1); this.dest = 3; this.set("ORBIT"); return { dir: this.att, thr: 0 }; } const s = this.s, D = this.pd; if (!D.plan) { if (D.wake > s.t) return { dir: this.up, thr: 0, hold: 1 }; D.plan = nav.rendezvous(s, this.tgt); if (!D.plan || D.plan.dv > 700) { D.plan = null; D.wake = s.t + 20000; this.say("Out of phase with the transport. Waiting for the orbits to line up."); return { dir: this.up, thr: 0, hold: 1 }; } D.n = 0; D.wake = D.plan.t - 60; this.say(`Rendezvous plotted: ${Math.round(D.plan.dv)} m/s, ${fmtDur(D.plan.tArr - s.t)}.`); }
    const P = D.plan, near = hyp(...this.rel().p), burnAt = [P.t - 60, P.t + (P.tArr - P.t) * 0.5, P.t + (P.tArr - P.t) * 0.85][D.n]; if (near < 6000 || s.t > P.tArr - 40) { this.set("PROX"); this.say("Closing on the transport from below."); return { dir: this.up, thr: 0 }; } if (burnAt && s.t >= burnAt) { const v = nav.rdvAim(s, this.tgt, P.tArr, P.below); const d = { plan: P, n: D.n + 1 }; if (v && hyp(...v) > 0.05) this.makeNode(v, "Rendezvous", 60, "RDV", d); else this.pd = d; } else D.wake = burnAt ?? P.tArr - 60; return { dir: this.up, thr: 0, hold: 1 };
  }
  // Position and velocity in the transport's own turning frame: x along its track, y up.
  rel() { const g = this.tgt, s = this.s, r = hyp(g.x, g.y), c = g.x / r, q = g.y / r, dx = s.x - g.x, dy = s.y - g.y, n = (g.x * g.v - g.y * g.u) / (r * r), du = s.u - g.u + n * dy, dv = s.v - g.v - n * dx; return { p: [-dx * q + dy * c, dx * c + dy * q], v: [-du * q + dv * c, du * c + dv * q], c, q }; }
  gPROX() {
    const R = this.rel(), gx = R.p[0], gy = R.p[1] + DOCK, d = hyp(gx, gy), a = this.spec.rcs * 0.45; if (R.p[1] > -DOCK + 5 && Math.abs(gx) < 300 && d > 60) return this.nudge(R, [0, -2], 0); const lined = Math.abs(gx) < 0.6 + Math.max(0, -gy) * 0.04, sp = (D) => Math.sign(D) * Math.min(Math.sqrt(2 * a * Math.abs(D)), Math.abs(D) * 0.12, 25);
    if (d > 900) { const k = Math.min(Math.sqrt(2 * Math.min(0.6, 0.088 * this.amax) * (d - 900) + 30), 60) / d, w = [-gx * k, -(gy + 250) * k], e = [w[0] - R.v[0], w[1] - R.v[1]], n = hyp(...e); if (n > 5) { const ex = -e[0] * R.q + e[1] * R.c, ey = e[0] * R.c + e[1] * R.q; return { dir: Math.atan2(ey, ex), thr: clamp(n / this.amax / 3, 0, 0.6) }; } return this.nudge(R, w); }
    const vy = lined || gy < -120 ? clamp(sp(gy < -80 && !lined ? gy + 70 : gy), -3, 3) : gy < -40 ? 0 : -0.2; return this.nudge(R, [clamp(-sp(gx), -4, 4), -Math.sign(gy) * Math.max(gy < 0 && lined ? 0.18 : 0, Math.abs(vy)) * (vy === -0.2 ? -1 : 1)]);
  }
  nudge(R, w) { const e = [(w[0] - R.v[0]) * 0.8, (w[1] - R.v[1]) * 0.8]; return { dir: this.up, thr: 0, rcs: [-e[0] * R.q + e[1] * R.c, e[0] * R.c + e[1] * R.q] }; }
  gBACKOFF() { const R = this.rel(); if (R.p[1] < -DOCK - 900) { this.set("TRIM", { then: "ORBIT" }); this.dockClear = true; return { dir: this.up, thr: 0 }; } return this.nudge(R, [0, R.p[1] < -DOCK - 60 ? -8 : -0.8]); }

  contact() {
    const s = this.s; if (s.f < 0) { if (this.r < JUP.R + 3e5) this.lose("Jupiter took the ship. Entry at 60 kilometres a second leaves nothing."); return; }
    if (this.prog === "PROX") { const R = this.rel(), gx = R.p[0], gy = R.p[1] + DOCK; if (Math.abs(gx) < 6 && gy > -0.05 && gy < 3) { const v = hyp(...R.v), tilt = Math.abs(wrap(this.att - this.up)); if (Math.abs(gx) < 0.9 && v < 0.65 && tilt < 0.12) { this.status = "docked"; this.thr = this.cmd = 0; this.stick(); this.emit("docked", { v, gx }); this.say(`Contact and capture at ${v.toFixed(2)} m/s. Docked with the Sidereus Nuncius.`); } else { const d = v * 9; this.hurt(d, "bump"); s.x -= R.c * (gy + 0.4); s.y -= R.q * (gy + 0.4); const k = -(R.v[1] * 1.4); s.u += k * R.c; s.v += k * R.q; this.say(v >= 0.65 ? `Too fast: ${v.toFixed(1)} m/s. We bounced off the port.` : "Off centre. The latches did not catch.", 2); this.emit("bump", v); } } }
    if (this.alt > 0) return; const L = this.local(), side = Math.abs(L.vg), down = -L.vr, tilt = Math.abs(L.tilt); if (down < -0.02 && this.thr > 0) { return; } if (this.s.t - this.t0 < 3 && down < 1) { const m = MOONS[s.f], k = m.R / this.r; s.x *= k; s.y *= k; return; }
    if (down > 6 || side > 4 || tilt > 0.32) return this.lose(tilt > 0.32 ? "She came down on her side." : `Hit ${MOONS[s.f].name} at ${Math.round(hyp(down, side))} m/s.`);
    if (down > 2.6) this.hurt((down - 2.6) * 14, "gear"); if (side > 1.4) this.hurt((side - 1.4) * 10, "gear"); if (this.status === "lost") return; this.moon = s.f; this.status = "landed"; this.thr = this.cmd = 0; this.sit(L.d); const shut = this.env.padClosed?.(s.t, s.f); if (shut) this.hurt(18, "pad"); this.touch = { down, side, d: Math.abs(L.d), hand: this.hand.total ? this.hand.secs / this.hand.total : 0 }; this.emit("landed", this.touch); this.say(`Touchdown at ${down.toFixed(1)} m/s, ${Math.abs(L.d) < PAD ? `${Math.abs(L.d).toFixed(0)} m from centre` : `${(Math.abs(L.d) / 1000).toFixed(1)} km off the pad`}.`);
  }
}
// Metres from the transport's centre line to our centre of base when docked: set from the models.
export let DOCK = 47; export const setDock = (v) => { DOCK = v; };
const h01 = 0.004, s3 = (f) => ["PROX", "BACKOFF"].includes(f.prog) || f.prog === "TRIM", gravityAt = (f, L) => MOONS[f.s.f].mu / L.r ** 2 - L.ve ** 2 / L.r;
export const fmtDur = (s) => { s = Math.max(0, s); const d = Math.floor(s / DAY), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(Math.floor(s) % 60).padStart(2, "0")}s`; };
export const transportAt = (t) => { const m = MOONS[3], r = m.R + nav.HIGH, n = Math.sqrt(m.mu / r ** 3), a = 0.7 + n * t; return { f: 3, t, x: r * Math.cos(a), y: r * Math.sin(a), u: -r * n * Math.sin(a), v: r * n * Math.cos(a) }; };
