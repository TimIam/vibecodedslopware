// The last flight: a probe into Jupiter. Entry, parachute, free fall, silence. Atmosphere from phys.js, checked against the 1995 Galileo probe.
import { ATM, JUP, G0, clamp, rng } from "./phys.js";
const HEAT = 4.5, D2R = Math.PI / 180;
export const LIMITS = { hull: [100, 300, 900], dB: [30, 40, 50], gmax: 350, heatMax: 1 };
// Signal swallowed by ammonia and water on the way out, decibels one way
export const absorb = (bar) => 0.55 * Math.max(0, bar) ** 0.72;
export class Dive {
  constructor({ gamma = -8.5, hull = 0, antenna = 0, seed = 3 } = {}) { Object.assign(this, { gamma0: gamma, phase: "entry", t: 0, z: 450e3, v: 47400, g: gamma * D2R, x: 0, bar: 0, T: 160, gees: 0, peak: 0, heat: 0, glow: 0, stage: 0, crush: LIMITS.hull[hull], tx: LIMITS.dB[antenna], strain: 0, inside: 290, aim: [0, 0], aimV: [0, 0], push: [0, 0], signal: 0, data: 0, log: [], events: [], spin: 0, wind: 0, rnd: rng(seed), gust: [0, 0], next: 0, deepest: 0, over: null, mass: 1150, r: 3.1 / 2, marks: {} }); }
  say(text, level = 0) { this.log.push({ t: this.t, text, level }); this.events.push({ say: text, level }); }
  once(k, f) { if (!this.marks[k]) { this.marks[k] = 1; f(); } }
  get rho() { return ATM.rho(this.z); } get mach() { return this.v / ATM.sound(this.z); }
  // How fast the clock runs: entry near real time, the long fall quicker
  get rate() { return this.phase === "entry" ? (this.z > 260e3 ? 4 : this.v > 1500 ? 1.6 : 1) : this.phase === "chute" ? 24 : this.phase === "sphere" ? 20 : 0; }
  // The one button: chute, then heat shield, then cut loose
  act() {
    if (this.phase === "entry") { const q = 0.5 * this.rho * this.v ** 2; if (this.v > 3000) return this.say("Not yet. A canopy would last a millisecond out there.", 1); if (this.mach > 1.35) { this.say(`Chute out at Mach ${this.mach.toFixed(1)}. Two gores have torn.`, 2); this.torn = true; } else this.say(`Chute out at Mach ${this.mach.toFixed(1)}. Clean.`); this.phase = "chute"; this.stage = 1; this.tc = this.t; this.qOpen = q; this.events.push({ name: "chute" }); return; }
    if (this.phase === "chute" && this.stage === 1) { this.stage = 2; this.say("Heat shield away. Instruments have a clear view down."); this.events.push({ name: "shield" }); return; }
    if (this.phase === "chute") { this.phase = "sphere"; this.stage = 3; this.say("Parachute cut. Free fall."); this.events.push({ name: "cut" }); }
  }
  step(real) {
    if (this.over) return; let left = Math.min(real, 0.1) * this.rate; this.point(Math.min(real, 0.1)); while (left > 0) { const h = Math.min(left, this.phase === "entry" ? 0.02 : 0.25); this.sim(h); left -= h; if (this.over) return; }
  }
  sim(h) {
    this.t += h; const rho = this.rho, g = 23.1 * (JUP.R / (JUP.R + this.z)) ** 2; let CdA, m = this.mass;
    if (this.stage === 0) CdA = 1.05 * Math.PI * this.r ** 2; else if (this.stage <= 2) { CdA = 0.55 * Math.PI * (this.torn ? 5.2 : 7) ** 2 * clamp((this.t - this.tc) / 2.5, 0.05, 1); m = this.stage === 1 ? 900 : 620; } else { CdA = 0.42 * Math.PI * 0.8 ** 2; m = 600; }
    const a = 0.5 * rho * this.v ** 2 * CdA / m; this.gees = a / G0; if (this.gees > this.peak) this.peak = this.gees;
    if (this.phase === "entry") {
      this.v += (-a - g * Math.sin(this.g)) * h; this.g += -(g - this.v ** 2 / (JUP.R + this.z)) * Math.cos(this.g) / this.v * h; this.x += this.v * Math.cos(this.g) * h; this.z += this.v * Math.sin(this.g) * h;
      const q = Math.sqrt(rho) * (this.v / 47400) ** 3.2; this.glow = clamp(q * 24, 0, 1.6); this.heat += q * h * HEAT;
      if (this.z > 200e3 && this.g > 0) return this.end("skip", "She skipped off the top of the air and is gone, back into the dark."); if (this.gees > LIMITS.gmax) return this.end("crushed", `${Math.round(this.gees)} g. The probe came apart before it could say anything.`); if (this.heat > 1) return this.end("burned", "Too shallow and too long in the fire. The heat shield burned through."); if (this.gees > 20) this.once("fire", () => this.say("Blackout. The shock layer is hotter than the Sun's face.")); if (this.marks.fire && this.v < 6000) this.once("out", () => this.say("Through it. Chute below Mach 1.")); if (this.v < 220) this.once("late", () => this.say("Falling fast without a chute. Any time now.", 1));
    } else { const sv = Math.max(this.v, 0.1); this.g += (-Math.PI / 2 - this.g) * Math.min(1, h * 0.15); const acc = g - 0.5 * rho * sv ** 2 * CdA / m, vt = Math.sqrt(2 * m * g / (rho * CdA)); this.v = Math.abs(acc) * h > Math.abs(vt - sv) ? vt : sv + acc * h; this.z -= this.v * h; this.glow *= 0.9; }
    this.bar = ATM.P(this.z); this.T = ATM.T(this.z); this.deepest = Math.max(this.deepest, this.bar);
    // Galileo saw winds rise from 80 to 170 m/s below the clouds and stay there
    this.wind = 80 + 90 * clamp((this.bar - 0.5) / 3.5, 0, 1); this.strain = this.bar / this.crush; this.inside += (this.T - this.inside) * h / (this.crush * 24 + 3200) * (this.T > this.inside ? 1 : 0.1);
    if (this.phase !== "entry") {
      const off = Math.hypot(...this.aim), loss = 14 * (off / 26) ** 2, was = this.signal; this.set = clamp((this.t - 96 * 60) / 900, 0, 1); this.signal = this.tx - absorb(this.bar) - loss - this.set * 60; if (this.set > 0) this.once("set", () => this.say("The relay ship is going below the horizon. Whatever is left to say, say it now.", 2)); if (this.signal > 0) this.data += Math.min(1, this.signal / 22) * h * 0.09 * (1 + Math.log10(1 + this.bar) * 1.1); this.quiet = this.signal > 0 ? 0 : (this.quiet || 0) + h;
      for (const [b, k, text] of [[0.55, "nh3", "Ammonia cirrus. White, then nothing."], [2, "nh4", "Brown cloud: ammonium hydrosulfide. It would smell of matches and drains."], [5, "h2o", "Water cloud. Rain, forty kilometres of it, and lightning ten times Earth's."], [12, "clear", "Below the weather. Dry, clear and getting dark."], [22, "gal", "Twenty-two bar. Galileo's probe stopped talking here in 1995."], [60, "dark", "No sunlight left. The lamps see hydrogen and nothing else."], [100, "hund", "One hundred bar, 400 degrees. Solder is running somewhere."], [250, "glowb", "The gas outside has begun to glow."], [600, "deep", "Hotter than lava. No one has ever listened from here."]]) if (this.bar > b) this.once(k, () => { this.say(text); this.data += 6 + 3 * Math.log10(b + 1); });
      if (this.strain > 0.8) this.once("creak", () => { this.say("The hull is talking. Eighty per cent of rated pressure.", 2); this.events.push({ name: "creak" }); }); if (this.strain > 1) this.once("dent", () => { this.say("Past her rating. First buckle.", 2); this.events.push({ name: "creak" }); });
      if (this.strain > 1.12) return this.end("crushed", "The hull folded in a few thousandths of a second."); if (this.inside > 455) return this.end("cooked", "The transmitter cooked. Nothing hit her. She just got too warm to speak."); if (this.quiet > 45 && absorb(this.bar) + this.set * 60 > this.tx * 0.85) return this.end("faded", this.set > 0.3 ? "The relay set. She is still sending, to nobody." : "Still falling, still sending. There is too much Jupiter in the way.");
    }
  }
  // Keeping the dish on the relay, in the player's seconds. Turbulence pushes; a weak tracker pulls.
  point(dt) { const rough = this.phase === "entry" ? 0 : (0.5 + 1.1 * Math.exp(-((Math.log10(this.bar + 0.05) - 0.6) ** 2) * 2.2) + (this.stage === 3 ? 0.35 : 0)) * (this.torn ? 1.5 : 1); this.next -= dt; if (this.next < 0) { this.next = 0.5 + this.rnd() * 1.6; const a = this.rnd() * 6.283; this.gust = [Math.cos(a) * 60 * rough * this.rnd(), Math.sin(a) * 60 * rough * this.rnd()]; } for (const i of [0, 1]) { this.aimV[i] += (this.gust[i] + this.push[i] * 85 - this.aim[i] * 1.1 - this.aimV[i] * 1.5) * dt; this.aim[i] = clamp(this.aim[i] + this.aimV[i] * dt, -60, 60); if (Math.abs(this.aim[i]) >= 60) this.aimV[i] = 0; } }
  end(how, text) { this.over = { how, text, bar: this.deepest, T: this.T, depth: -this.z / 1000, data: Math.round(this.data), peak: Math.round(this.peak), heat: this.heat, t: this.t }; this.phase = "dead"; this.say(text, 3); this.events.push({ name: "end", data: this.over }); }
}
