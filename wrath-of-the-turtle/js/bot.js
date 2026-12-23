// Plays every chapter from its checklist. Used by tools/sim-check.mjs, and by the home page clip to have something to film.
import { headingOf, dist } from "./sim.js";
const none = () => ({ mx: 0, mz: 0, bash: false, bite: false, shell: false });
export class Bot {
  constructor(w) { this.w = w; this.gen = this.play(); this.side = 0; this.way = 1; this.last = [0, 0]; this.stuck = 0; }
  next() { const r = this.gen.next(); return r.done ? none() : r.value; }
  // walk to a point, round whatever is in the way; hops gaps where gravity is low
  *go(x, z, near = 0.6, max = 25) {
    const w = this.w, u = w.turtle, t0 = w.t;
    while (w.t - t0 < max) {
      const P = typeof x === "function" ? x() : [x, z], dx = P[0] - u.x, dz = P[1] - u.z, d = Math.hypot(dx, dz); if (d < near) return true;
      const i = none(); let mx = dx / d, mz = dz / d;
      const m = Math.hypot(u.x - this.last[0], u.z - this.last[1]); this.last = [u.x, u.z]; this.stuck = m < 0.02 && u.state === "walk" && u.stun <= 0 ? this.stuck + 1 : Math.max(0, this.stuck - 0.5);
      if (this.stuck > 12) { this.side = 40; this.way = -this.way; this.stuck = 0; } if (this.side > 0) { this.side--; [mx, mz] = [mx * 0.15 - mz * this.way, mz * 0.15 + mx * this.way]; }
      i.mx = mx; i.mz = mz; if (u.state === "held") i.bite = Math.floor(w.t * 60) % 12 === 0;
      if (w.low && w.level.id === "clouds" && u.state !== "bash") { const g = w.groundAt(u.x + mx * 0.9, u.z + mz * 0.9); if (g === null && u.wait <= 0 && (u.y <= 0.05 || u.vy < -1.5)) i.bash = true; }
      yield i;
    }
    return false;
  }
  *idle(t, o = {}) { const t0 = this.w.t; while (this.w.t - t0 < t) yield { ...none(), ...o }; }
  *path(...pts) { for (const [x, z] of pts) yield* this.go(x, z, 0.9, 12); }
  // stand off on the far side of a thing, so that the bash sends it towards (tx,tz)
  *bonk(target, to, done, tries = 14, off = 2.3) {
    const w = this.w, u = w.turtle, T = () => (typeof target === "function" ? target() : target);
    for (let k = 0; k < tries && !done(); k++) {
      const spot = () => { const q = T(); if (!to) { const d = dist(q, u) || 1; return [q.x + (u.x - q.x) / d * off, q.z + (u.z - q.z) / d * off]; } const dx = to[0] - q.x, dz = to[1] - q.z, d = Math.hypot(dx, dz) || 1; return [q.x - dx / d * off, q.z - dz / d * off]; };
      if (to) { const q = T(), dx = to[0] - q.x, dz = to[1] - q.z, d = Math.hypot(dx, dz) || 1; if (((u.x - q.x) * dx + (u.z - q.z) * dz) / d > -0.5) { const s = Math.sign((u.x - q.x) * -dz + (u.z - q.z) * dx) || 1; yield* this.go(q.x - dz / d * 2.6 * s, q.z + dx / d * 2.6 * s, 0.9, 5); } }
      yield* this.go(spot, 0, 0.45, 9); if (done()) return true;
      const t0 = w.t; while (T().preen === false && w.t - t0 < 7) yield none(); // the Hare has to be looking in his mirror
      const q = T(), dx = q.x - u.x, dz = q.z - u.z; for (let i = 0; i < 4; i++) yield { ...none(), mx: dx * 0.2 / Math.hypot(dx, dz), mz: dz * 0.2 / Math.hypot(dx, dz) };
      yield { ...none(), mx: dx, mz: dz, bash: true }; yield* this.idle(0.75); this.calm && (yield* this.hide());
    }
    return done();
  }
  *bite(target, done, tries = 12, near = 0.95) { const u = this.w.turtle, T = () => (typeof target === "function" ? target() : target); for (let k = 0; k < tries && !done(); k++) { yield* this.go(() => [T().x, T().z], 0, Math.max(near, T().fixed && T().solid !== false ? T().r + 0.6 : 0), 8); if (done()) return true; const q = T(); for (let i = 0; i < 5; i++) yield { ...none(), mx: (q.x - u.x) * 0.3, mz: (q.z - u.z) * 0.3 }; yield { ...none(), bite: true }; yield* this.idle(0.2); } return done(); }
  *hide() { const w = this.w; const t0 = w.t; while (w.t - t0 < 9 && w.npcs.some((n) => ["chase", "poke", "notice"].includes(n.state) && dist(n, w.turtle) < 9)) yield { ...none(), shell: true }; }
  is(id) { return this.w.tasks.find((k) => k.id === id).done; }
  prop(kind, i = 0) { return this.w.props.filter((p) => p.kind === kind && !p.gone)[i]; }
  npc(kind) { return this.w.npcs.find((n) => n.kind === kind || n.name === kind); }
  *task(id) { const f = this[`${this.w.level.id}_${id}`]; if (f) { const t0 = this.w.t; for (const i of f.call(this)) { yield i; if (this.is(id) || this.w.t - t0 > 120) break; } } }
  *play() { for (const k of this.w.tasks) { yield* this.task(k.id); if (!["god"].includes(this.w.level.id)) yield* this.hide(); } }

  *village_rock() { for (let k = 0; k < 5; k++) { yield* this.bonk(this.npc("mayor"), null, () => this.npc("mayor").state === "down", 4); yield* this.idle(0.8); yield* this.idle(9, { shell: true }); } }
  *village_cans() { yield* this.go(10.6, -8.4); yield* this.bonk(() => this.w.props.find((p) => p.kind === "can"), [18, -9.2], () => this.is("cans")); }
  *village_gnomes() { yield* this.path([5, -5], [-3.4, 2.4], [-5.8, 14], [-9, 14]); while (this.prop("gnome")) yield* this.bonk(() => this.prop("gnome") || this.w.turtle, null, () => this.is("gnomes")); yield* this.path([-9, 14], [-5.6, 14]); }
  *village_pond() { const g = this.npc("gardener"), w = this.w; for (let k = 0; k < 6; k++) { yield* this.go(2.4, 3.2, 0.7); const t0 = w.t; while (!(g.arrived && g.x > 4.5) && w.t - t0 < 45) yield { ...none(), shell: dist(g, w.turtle) < 4 && g.state !== "routine" }; yield* this.bonk(g, [11, 6], () => ["down", "swim"].includes(g.state), 2, 2); yield* this.idle(1.2); } }
  *village_hat() { const v = this.npc("vicar"), h = this.w.props.find((p) => p.kind === "hat"); for (let k = 0; k < 6; k++) { yield* this.bonk(v, null, () => !h.on, 5); yield* this.bite(h, () => this.w.turtle.carry === h, 5, 0.8); if (this.w.turtle.carry !== h) continue; yield* this.path([-5.8, 0], [-13.1, 2.4]); yield* this.go(-13.1, 5.6, 0.5, 5); yield* this.path([-15.2, 11]); if (this.w.turtle.carry !== h) continue; yield* this.go(-16, 11.6, 1.3); yield { ...none(), bite: true }; yield* this.idle(0.3); } }
  *village_bell() { yield* this.path([-13.1, 6]); yield* this.go(-13.1, 2.4, 0.6, 6); yield* this.path([-7, 0]); yield* this.go(-7, -7.6); yield* this.bonk(this.prop("bell"), null, () => this.is("bell")); }
  *village_statue() { yield* this.go(-3, 1.6, 1, 10); yield* this.bonk(this.prop("statue"), null, () => this.is("statue"), 14, 2.9); }

  *wedding_cake() { yield* this.go(-4, 2); yield* this.bonk(this.prop("cake"), null, () => this.is("cake"), 9, 2.8); }
  *wedding_music() { for (const n of this.w.npcs.filter((n) => n.kind === "musician")) { yield* this.bonk(n, null, () => !n.play); yield* this.hide(); } }
  *wedding_photo() { yield* this.path([0, 5]); yield* this.go(4.2, 1.7, 0.4); yield* this.idle(8, { shell: true }); }
  *wedding_balloons() { for (let i = 0; i < 9 && this.prop("balloon"); i++) { const b = this.prop("balloon"); yield* this.bite(b, () => b.gone, 5, 1); } }
  *wedding_rings() { const r = this.w.props.find((p) => p.kind === "rings"); for (let k = 0; k < 6; k++) { yield* this.bite(() => (r.on ? r.on : r), () => this.w.turtle.carry === r, 8, 0.9); yield* this.go(6, 5, 1); yield* this.go(12, 5, 0.8); yield { ...none(), bite: true }; yield* this.idle(0.5); } }
  *wedding_boat() { yield* this.path([8, 0.2], [16, 0]); yield* this.bite(this.prop("rope"), () => this.is("boat")); }
  *wedding_groom() { const h = this.w.flags.groom; yield* this.path([8, 0], [5, 6]); for (let k = 0; k < 9; k++) yield* this.bonk(h, [14, h.z], () => this.is("groom"), 1, 2.2); }

  *space_suit() { yield* this.path([10, 3], [-2, 2], [-3.4, -6.6], [-7, -6.6], [-12.6, -7.6], [-12.8, -11.6]); yield* this.bonk(this.w.props.find((p) => p.kind === "mylocker"), null, () => this.w.props.some((p) => p.kind === "suit")); yield* this.bite(() => this.w.props.find((p) => p.kind === "suit"), () => this.is("suit")); }
  *space_coffee() { const p = this.npc("professor"); yield* this.path([-12, -7], [-6.5, -6.6], [-3.4, -6.6], [-3.4, 8.6]); yield* this.go(-8.4, 7.8); const m = this.w.props.find((q) => q.kind === "mug"); for (let k = 0; k < 6; k++) { yield* this.bonk(p, [-15, p.z], () => !m.on, 3); yield* this.idle(1.2); if (!m.on) { yield* this.bite(m, () => this.w.turtle.carry === m, 4); yield* this.go(-13.2, 7.8, 0.8, 6); yield { ...none(), bite: true }; yield* this.idle(0.6); } } }
  *space_dummies() { yield* this.path([-8, 7.8], [-3.4, 8.4], [-2.4, 0.6]); for (const d of this.w.props.filter((p) => p.kind === "dummy")) yield* this.bonk(d, [d.x, -9], () => d.fall); }
  *space_alarm() { yield* this.path([-2, -3]); yield* this.bonk(this.prop("alarm"), null, () => this.is("alarm")); }
  *space_carrot() { const c = this.w.props.find((q) => q.kind === "carrot"); for (let k = 0; k < 4; k++) { yield* this.path([-3.4, -6.6], [-7.4, -6.6], [-9.4, -10]); yield* this.bite(c, () => this.w.turtle.carry === c); yield* this.path([-7.4, -6.8], [-3.4, -6.6], [-3.4, 8.2], [-7, 7.8]); yield* this.go(-8, 4.7, 0.7); yield { ...none(), bite: true }; yield* this.idle(0.4); } }
  *space_loo() { const h = this.w.flags.hare; yield* this.path([-7, 7.8], [-3.4, 8.2], [0, 12.6]); for (let k = 0; k < 9; k++) { yield* this.go(5.5, 13.7, 0.4); yield* this.bonk(h, [5.5, 9.6], () => this.is("loo"), 1, 1.8); } }
  *space_rocket() { yield* this.path([9, 12], [9.6, 1]); yield* this.go(11.5, -4.2, 0.4); yield* this.idle(1); }

  *moon_flag() { yield* this.path([4, 8], [2.6, 0]); yield* this.bite(this.prop("flag"), () => this.is("flag")); yield { ...none(), bite: true }; }
  *moon_orbit() { for (const n of this.w.npcs.filter((n) => n.kind === "astronaut").slice(0, 3)) yield* this.bonk(n, null, () => n.orbited); }
  *moon_golf() { const g = this.w.props.find((p) => p.kind === "golf"); yield* this.bonk(g, [14.5, -1.5], () => this.is("golf"), 25); }
  *moon_rover() { const r = this.prop("rover"); yield* this.go(4, 5); yield* this.bonk(r, [-9, 6], () => this.is("rover"), 25, 3); }
  *moon_cheese() { while (this.prop("cheese")) yield* this.bite(() => this.prop("cheese") || this.w.turtle, () => this.is("cheese")); }
  *moon_alien() { yield* this.bonk(this.prop("hatch"), null, () => this.is("alien"), 14, 2.4); }
  *moon_portal() { yield* this.go(0, 1, 0.4); }

  *clouds_shelmet() { yield* this.path([7.4, 9.8], [2.4, 4.4]); yield* this.idle(4.5); }
  *clouds_halos() { for (const n of this.w.npcs.filter((n) => n.kind === "angel")) { const h = n.belongings[0]; const p = n.x < -9.6 && n.z < 3 ? [[-1.5, 4], [-8, 0.4]] : n.x < -5 ? [[-1.5, 6], [-6.6, 8.4]] : n.x > 9 ? [[3, 4], [9.4, 2]] : [[3, 3], [4, -4.4]]; yield* this.path(...p); yield* this.bonk(n, null, () => !h.on, 6); yield* this.bite(h, () => h.gone, 8, 0.7); yield* this.hide(); if (this.w.turtle.halos >= 3) break; } }
  *clouds_harps() { yield* this.path([-1.5, 6], [-6.6, 8.4]); const a = this.w.props.filter((p) => p.kind === "harp"); yield* this.bonk(a[0], null, () => a[0].fall); yield* this.path([-9, 6.4], [-9.8, 1.4]); yield* this.bonk(a[1], null, () => a[1].fall); }
  *clouds_list() { yield* this.path([-7.6, 0.4], [-2.4, 3.6], [2, 3.4]); yield* this.bite(this.prop("list"), () => this.is("list")); }
  *clouds_cherub() { yield* this.path([4.4, 4], [9.6, 2.6]); const c = this.npc("cherub"); yield* this.bonk(c, [20, -3], () => this.is("cherub"), 14, 1.8); }
  *clouds_gates() { yield* this.path([9.6, 1.4], [4.4, 3.4], [4, -4.8], [2.6, -8.6]); yield* this.bonk(this.w.flags.gate, null, () => this.is("gates"), 9, 2.8); }
  *clouds_stairs() { yield* this.path([1.4, -8.8], [-3.6, -8.8]); yield* this.go(-6.4, -12.1, 0.6); }

  *god_bolts() { const w = this.w, b = w.flags.b; while (!this.is("bolts")) { const q = b.bolts.find((q) => !q.hit && q.dur - q.t < 0.4); yield { ...none(), shell: !!q }; } }
  *god_tablets() { const w = this.w, u = w.turtle; let n = 0; while (!this.is("tablets")) { const t = w.props.find((p) => p.kind === "tablet" && !p.gone && !p.falling && !p.sent), f = w.props.find((p) => p.falling && !p.gone && dist(p, u) < 2 && p.y < 9); if (f) { const d = dist(f, u) || 1; yield { ...none(), mx: (u.x - f.x) / d || 1, mz: (u.z - f.z) / d }; } else if (t) yield* this.bonk(t, [-9.5, -9.5], () => t.gone || t.sent, 1, 1.9); else yield { ...none(), mx: Math.cos(n++ / 30), mz: Math.sin(n / 30) }; } }
  *god_fingers() { const w = this.w, u = w.turtle; let n = 0; while (!this.is("fingers")) { const h = w.flags.b.hand, f = w.props.find((p) => p.kind === "finger" && !p.gone); if (f) yield* this.bite(f, () => f.gone, 1, 1.9); else if (h && h.t > 0.95 && h.t < 1.5) { const d = Math.hypot(u.x - h.x, u.z - h.z) || 1, k = Math.hypot(u.x, u.z) > 7 ? -1 : 0; yield { ...none(), mx: k ? -u.x : (u.x - h.x) / d || 1, mz: k ? -u.z : (u.z - h.z) / d, bash: h.t < 1.05 }; } else yield { ...none(), mx: Math.cos(n++ / 40), mz: Math.sin(n / 40) }; } }
  *god_beard() { yield* this.idle(1.8); yield* this.bite(() => this.prop("beard") || { x: -4, z: -4, r: 1, solid: false }, () => this.is("beard"), 9, 1.4); }
}
