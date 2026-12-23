// The rules of the world, with no drawing in them: the turtle, the people he annoys and the things he hits.
// Ground is x/z, up is y. The camera looks from +x+z, so "up the screen" is (-1,-1). LOGO headings are measured
// from there, clockwise, in radians here and in degrees in the Logomo log.
const S = Math.SQRT1_2, TAU = Math.PI * 2;
export const dirOf = (h) => [(Math.sin(h) - Math.cos(h)) * S, (-Math.cos(h) - Math.sin(h)) * S];
export const headingOf = (dx, dz) => Math.atan2((dx - dz) * S, (-dx - dz) * S);
export const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const T = { // the turtle's feel
  walk: 4.7, accel: 26, bash: 13.5, bashTime: 0.34, bashWait: 0.3, r: 0.55, biteReach: 1.15, swim: 5.6,
  shellSlide: 3.2, hopLow: 4.4, chase: 4.25, chaseTime: 7, down: 2.6,
};

const LINES = {
  bonk: ["Oof!", "My shins!", "Was that a ROCK?", "Good heavens!", "Not again!", "Ow! Who put that there?", "I have been bonked!"],
  chase: ["Oi!", "Come here, you!", "That turtle!", "Right. That's it.", "Shoo!"],
  poke: ["Hm. A rock.", "Just a rock, then.", "Funny place for a rock.", "Never mind. Geology."],
  caught: ["Out you go.", "Off with you!", "And STAY out."],
  bite: ["Yeowch!", "It bit me!", "My ankle!", "Ow! Ow! Ow!"],
  swim: ["Glub!", "It's freezing!", "I can't have wet trousers. Not today.", "Bother."],
  lost: ["Where did it go?", "Hmph.", "Must be the heat."],
};
export const pick = (w, list) => list[Math.floor(w.rand() * list.length) % list.length];

export class World {
  constructor(level, opts = {}) {
    let s = opts.seed || 7;
    this.rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    this.level = level; this.t = 0; this.events = []; this.log = []; this.solids = []; this.props = []; this.npcs = []; this.tasks = [];
    this.g = level.g ?? 24; this.low = this.g < 10; this.flags = {}; this.zones = {}; this.fx = [];
    this.stats = { bonks: 0, bites: 0, caught: 0, time: 0 };
    this.groundAt = level.ground || (() => 0); this.waterAt = level.water || (() => false);
    this.bounds = level.bounds;
    const [x, z] = level.start;
    this.turtle = { x, z, y: 0, vx: 0, vz: 0, vy: 0, h: level.startH ?? 0, want: level.startH ?? 0, state: "walk", t: 0, wait: 0, r: T.r, carry: null, spin: 0, safe: [x, z], air: 0, biteT: 9, hurtT: 9, stun: 0, speed: 0, struggle: 0, suit: !!level.suit, halos: 0 };
    this.spawn = [x, z];
    level.build(this);
    for (const n of this.npcs) { n.home = [n.x, n.z]; for (const p of n.items) { p.on = n; p.owner = n; } }
    this.finalOpen = false; this.done = false;
    this.logomo = new Logomo(this.turtle);
  }
  // building -----------------------------------------------------------------------------------------------------
  box(x, z, w, d, h = 3, o = {}) { const s = { x, z, w: w / 2, d: d / 2, h, ...o }; this.solids.push(s); return s; }
  round(x, z, r, h = 3, o = {}) { const s = { x, z, r, h, ...o }; this.solids.push(s); return s; }
  prop(kind, x, z, o = {}) {
    const p = { id: this.props.length, kind, x, z, y: 0, vx: 0, vy: 0, vz: 0, r: 0.35, ht: 0.7, mass: 1, h: 0, roll: 0, rollX: 0, hp: 0, bounce: 0.3, drag: 3, t: 0, name: kind, ...o };
    p.x0 = p.x; p.z0 = p.z; p.y0 = p.y; if (p.asleep === undefined) p.asleep = true; this.props.push(p); return p;
  }
  npc(kind, x, z, o = {}) {
    const n = { id: this.npcs.length, kind, name: kind, x, z, y: 0, vx: 0, vz: 0, vy: 0, h: 0, r: 0.5, ht: 2.3, state: "routine", t: 0, step: 0, items: [], speed: 1.7, sight: 6.5, temper: 1, anger: 0, route: null, say: null, sayT: 0, walk: 0, wet: 0, look: null, stuck: 0, ...o };
    this.npcs.push(n); return n;
  }
  task(id, text, o = {}) { this.tasks.push({ id, text, done: false, n: 0, need: 1, ...o }); }
  // events and the list --------------------------------------------------------------------------------------------
  emit(type, d = {}) { const e = { type, ...d }; this.events.push(e); this.level.on?.(this, e); return e; }
  tick(id, by = 1) {
    const k = this.tasks.find((q) => q.id === id); if (!k || k.done || (k.final && !this.finalOpen)) return false;
    k.n = Math.min(k.need, k.n + by);
    if (k.n >= k.need) { k.done = true; this.emit("task", { task: k }); this.checkFinal(); } else this.emit("progress", { task: k });
    return true;
  }
  checkFinal() {
    const rest = this.tasks.filter((k) => !k.final), left = rest.filter((k) => !k.done);
    if (!this.finalOpen && left.length <= (this.level.spare ?? 1) && !left.some((k) => k.must)) { this.finalOpen = true; this.emit("final", { task: this.tasks.find((k) => k.final) }); this.level.onFinal?.(this); }
    const f = this.tasks.find((k) => k.final); if (f?.done && !this.done) { this.done = true; this.emit("done"); }
  }
  speak(n, text, t = 2.4) { n.say = text; n.sayT = t; this.emit("say", { npc: n, text }); }

  // collisions -----------------------------------------------------------------------------------------------------
  push(e, r = e.r) {
    let hit = null;
    for (const s of this.solids) {
      if (s.off || e.y > s.h - 0.05 || (s.only && !s.only(e))) continue;
      if (s.r) {
        const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz), m = r + s.r;
        if (d < m) { const k = d || 1; e.x = s.x + dx / k * m; e.z = s.z + dz / k * m; hit = { s, nx: dx / k, nz: dz / k }; }
      } else {
        const px = clamp(e.x, s.x - s.w, s.x + s.w), pz = clamp(e.z, s.z - s.d, s.z + s.d), dx = e.x - px, dz = e.z - pz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-5) { e.x = px + dx / d * r; e.z = pz + dz / d * r; hit = { s, nx: dx / d, nz: dz / d }; }
        else { // inside: leave by the nearest side
          const a = [[s.x - s.w - e.x, -1, 0], [s.x + s.w - e.x, 1, 0], [s.z - s.d - e.z, 0, -1], [s.z + s.d - e.z, 0, 1]].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]))[0];
          if (a[1]) e.x = s.x + a[1] * (s.w + r); else e.z = s.z + a[2] * (s.d + r);
          hit = { s, nx: a[1], nz: a[2] };
        }
      }
    }
    const b = this.bounds;
    if (b.r) { const d = Math.hypot(e.x, e.z), m = b.r - r; if (d > m) { hit = { s: null, nx: -e.x / d, nz: -e.z / d }; e.x *= m / d; e.z *= m / d; } }
    else {
      if (e.x < b.x0 + r) { e.x = b.x0 + r; hit = { s: null, nx: 1, nz: 0 }; } if (e.x > b.x1 - r) { e.x = b.x1 - r; hit = { s: null, nx: -1, nz: 0 }; }
      if (e.z < b.z0 + r) { e.z = b.z0 + r; hit = { s: null, nx: 0, nz: 1 }; } if (e.z > b.z1 - r) { e.z = b.z1 - r; hit = { s: null, nx: 0, nz: -1 }; }
    }
    return hit;
  }

  step(dt, inp) {
    this.t += dt; if (!this.done) this.stats.time += dt;
    this.stepTurtle(dt, inp); for (const n of this.npcs) this.stepNpc(n, dt); this.stepProps(dt);
    this.level.update?.(this, dt);
    for (const k of this.tasks) if (!k.done && k.test && (!k.final || this.finalOpen) && k.test(this, dt)) this.tick(k.id, k.need);
  }

  // the turtle -----------------------------------------------------------------------------------------------------
  stepTurtle(dt, inp) {
    const u = this.turtle, L = this.logomo; u.t += dt; u.wait -= dt; u.biteT += dt; u.hurtT += dt;
    if (u.state === "away") return;
    if (u.state === "held") {
      const n = u.by, [dx, dz] = dirOf(n.h); u.x = n.x + dx * 0.75; u.z = n.z + dz * 0.75; u.y = 1.15; u.h = n.h + Math.PI / 2;
      if (inp.bite || inp.bash) { u.struggle++; u.biteT = 0; this.emit("chomp", {}); if (u.struggle >= 3) { this.release(n); this.speak(n, pick(this, LINES.bite)); this.knock(n, dirOf(n.h + Math.PI), 2, true); } }
      return;
    }
    const mag = Math.min(1, Math.hypot(inp.mx || 0, inp.mz || 0)), moving = mag > 0.12;
    const ground = this.groundAt(u.x, u.z), wet = this.waterAt(u.x, u.z) && ground !== null, floor = ground === null ? -99 : ground - (wet ? 0.28 : 0), grounded = u.y <= floor + 0.02 && u.vy <= 0;
    if (u.stun > 0) { u.stun -= dt; if (u.state === "bash") u.state = "walk"; }
    if (moving && u.state !== "bash" && u.stun <= 0) u.want = headingOf(inp.mx, inp.mz);
    // shell: people take him for a rock, and nothing gets through
    const wantShell = !!inp.shell && u.state !== "bash";
    if (wantShell && u.state !== "shell") { u.state = "shell"; u.t = 0; if (u.carry) this.drop(); this.emit("shell", {}); L.cmd("SHELL"); }
    if (!inp.shell && u.state === "shell") { u.state = "walk"; L.cmd(`WAIT ${Math.max(1, Math.round(u.t * 60))}`); this.emit("unshell", {}); }
    if (inp.bash && u.wait <= 0 && u.state !== "bash" && u.stun <= 0 && (grounded || u.air < 2)) {
      u.state = "bash"; u.t = 0; u.h = u.want; const [dx, dz] = dirOf(u.h); u.vx = dx * T.bash; u.vz = dz * T.bash; u.hit = new Set(); this.emit("bash", {}); L.turn(u.h);
      if (this.low) { u.vy = Math.max(u.vy, 0) + T.hopLow * (grounded ? 1 : 0.7); u.air++; L.pen(false); } L.cmd("BASH");
    }
    const carry = u.carry?.heavy ? 0.55 : 1, top = (wet ? T.swim : T.walk) * mag * carry;
    if (u.state === "bash") { if (u.t > T.bashTime) { u.state = "walk"; u.wait = T.bashWait; u.vx *= 0.35; u.vz *= 0.35; } }
    else if (u.state === "shell") { const k = Math.exp(-T.shellSlide * dt * (grounded ? 1 : 0.1)); u.vx *= k; u.vz *= k; }
    else {
      const ctl = grounded || wet ? 1 : this.low ? 0.32 : 0.5; let tx = 0, tz = 0;
      if (moving && u.stun <= 0) { const d = wrap(u.want - u.h), turn = 15 * dt; u.h = wrap(u.h + clamp(d, -turn, turn)); const [dx, dz] = dirOf(u.want); tx = dx * top; tz = dz * top; }
      const ax = tx - u.vx, az = tz - u.vz, a = Math.hypot(ax, az), m = T.accel * ctl * dt; if (a > m) { u.vx += ax / a * m; u.vz += az / a * m; } else { u.vx = tx; u.vz = tz; }
    }
    const ox = u.x, oz = u.z; u.x += u.vx * dt; u.z += u.vz * dt;
    // falling and floating
    u.vy -= this.g * dt; u.y += u.vy * dt;
    const f2 = this.groundAt(u.x, u.z), fl = f2 === null ? -99 : f2 - (this.waterAt(u.x, u.z) ? 0.28 : 0);
    if (u.y <= fl && u.y > fl - 1.2) {
      if (u.vy < -2 && this.low) this.emit("land", { x: u.x, z: u.z }); u.y = fl; u.vy = 0; if (u.air) { u.air = 0; L.pen(true); }
      if (!this.waterAt(u.x, u.z) && Math.hypot(u.vx, u.vz) < 9 && f2 > -0.3 && !this.level.edge?.(u.x, u.z)) u.safe = [u.x, u.z];
    }
    if (u.y < -9) { [u.x, u.z] = u.safe; u.y = 7; u.vx = u.vz = u.vy = 0; u.stun = 0.5; u.air = 0; u.state = "walk"; if (u.carry) this.respawnProp(u.carry); this.emit("fell", {}); L.jump(this); }
    const wasWet = u.wet; u.wet = this.waterAt(u.x, u.z) && u.y < 0.1; if (u.wet && !wasWet) this.emit("splash", { x: u.x, z: u.z, who: "turtle" });
    const hit = this.push(u, 0.5);
    if (hit && u.state === "bash") { if (hit.s?.onBonk) hit.s.onBonk(this, hit.s); this.thud(hit.nx, hit.nz, hit.s); }
    if (u.state === "bash") this.bashHits();
    u.speed = Math.hypot(u.x - ox, u.z - oz) / dt; u.spin += dt * (u.state === "bash" ? 26 : u.state === "shell" ? u.speed * 1.6 : 0);
    if (u.state === "walk") L.move(Math.hypot(u.x - ox, u.z - oz), u.want, moving);
    if (inp.bite && u.state === "walk" && u.stun <= 0) this.bite();
    if (u.carry) { const p = u.carry, [dx, dz] = dirOf(u.h); p.x = u.x + dx * 0.95; p.z = u.z + dz * 0.95; p.y = u.y + 0.42; p.h = u.h; }
  }
  thud(nx, nz, s) {
    const u = this.turtle; const v = Math.hypot(u.vx, u.vz) * 0.4; u.vx = nx * v; u.vz = nz * v; u.state = "walk"; u.wait = 0.22; u.stun = 0.12;
    this.emit("bonk", { what: "solid", solid: s, x: u.x, z: u.z, name: s?.name }); this.logomo.cmd("BONK");
  }
  bashHits() {
    const u = this.turtle, [dx, dz] = dirOf(u.h);
    for (const n of this.npcs) {
      if (n.gone || u.hit.has(n) || ["down", "swim", "gone"].includes(n.state) || Math.abs(n.y - u.y) > 1.9) continue;
      if (dist(n, u) < n.r + u.r + 0.12) {
        if (n.dodge?.(this, n)) { u.hit.add(n); continue; }
        u.hit.add(n); this.stats.bonks++; this.logomo.cmd(`BONK "${n.name.toUpperCase().replace(/[^A-Z]+/g, ".")}`);
        this.emit("bonk", { what: "npc", npc: n, x: n.x, z: n.z });
        if (n.sturdy) this.thud(-dx, -dz, null); else { this.knock(n, [dx, dz], n.fly || 9.5); u.vx *= 0.5; u.vz *= 0.5; }
        n.onBonk?.(this, n);
        return;
      }
    }
    for (const p of this.props) {
      if (p.gone || p.on || p.ghost || p === u.carry || u.hit.has(p) || Math.abs(p.y - u.y) > p.ht + 0.7) continue;
      const d = Math.hypot(p.x - u.x, p.z - u.z); if (d > p.r + u.r + 0.1) continue;
      u.hit.add(p); this.stats.bonks++; this.logomo.cmd(`BONK "${p.name.toUpperCase().replace(/[^A-Z]+/g, ".")}`);
      this.emit("bonk", { what: "prop", prop: p, x: p.x, z: p.z });
      if (p.hp > 0) { p.hp--; p.shake = 0.4; if (!p.hp) { p.broken = true; this.emit("break", { prop: p }); } }
      this.blame(p);
      const skip = p.onBonk?.(this, p, [dx, dz]);
      if (p.fixed) { this.thud(-dx, -dz, p); return; }
      if (!skip) { const v = 11 / Math.sqrt(p.mass), nx = d > 0.05 ? (p.x - u.x) / d : dx, nz = d > 0.05 ? (p.z - u.z) / d : dz, k = p.aim ?? 0.5, ax = dx * k + nx * (1 - k), az = dz * k + nz * (1 - k); p.vx = ax * v; p.vz = az * v; p.vy = Math.max(p.vy, (p.lift ?? 3) / (this.low ? 1.6 : 1)); p.asleep = false; p.spinV = 9 + this.rand() * 6; }
      if (p.mass >= 2) { this.thud(-dx, -dz, null); return; }
    }
  }
  bite() {
    const u = this.turtle, [dx, dz] = dirOf(u.h); u.biteT = 0;
    if (u.carry) { this.drop(); this.logomo.cmd("DROP"); return; }
    let best = null, bd = 1e9; const cx = u.x + dx * 0.75, cz = u.z + dz * 0.75;
    for (const p of this.props) { if (!p.bite || p.gone || p.ghost || (p.on && !p.lowSlung) || p.y - u.y > 1.1) continue; const d = Math.hypot(p.x - cx, p.z - cz) - p.r; if (d < T.biteReach - 0.3 && d < bd) { bd = d; best = p; } }
    if (best) {
      const p = best; this.stats.bites++; this.emit("bite", { prop: p }); this.logomo.cmd(`BITE "${p.name.toUpperCase().replace(/[^A-Z]+/g, ".")}`);
      if (p.on) { p.on.items = p.on.items.filter((q) => q !== p); p.on = null; }
      if (p.bite === "carry") { u.carry = p; p.asleep = false; p.vx = p.vy = p.vz = 0; this.emit("take", { prop: p }); this.blame(p, true); }
      p.onBite?.(this, p); return;
    }
    for (const n of this.npcs) if (!n.gone && !["down", "swim", "carry"].includes(n.state) && Math.hypot(n.x - cx, n.z - cz) < n.r + 0.75 && Math.abs(n.y - u.y) < 1.5) {
      this.stats.bites++; this.emit("bite", { npc: n }); this.logomo.cmd(`BITE "${n.name.toUpperCase().replace(/[^A-Z]+/g, ".")}`);
      if (n.onBite?.(this, n)) return; this.speak(n, pick(this, LINES.bite)); n.vy = 5; n.y += 0.02; this.shed(n); if (!n.calm) this.enrage(n); return;
    }
    this.emit("chomp", {}); this.logomo.cmd("BITE");
  }
  drop() { const u = this.turtle, p = u.carry; if (!p) return; u.carry = null; p.asleep = false; p.y = u.y + 0.3; p.vx = u.vx * 0.5; p.vz = u.vz * 0.5; p.vy = 1; this.emit("drop", { prop: p }); }
  hurt(dx = 0, dz = 0) { const u = this.turtle; if (u.hurtT < 1.4 || u.state === "shell" || u.state === "away") return false; u.hurtT = 0; u.stun = 0.45; u.state = "walk"; u.vx = dx * 7; u.vz = dz * 7; u.vy = 3.5; u.y += 0.05; if (u.carry) this.drop(); this.emit("hurt", {}); this.logomo.cmd("OW"); return true; }
  // whoever owns a thing, or stands near it, takes it personally
  blame(p, theft) { if (this.level.calm) return; for (const n of this.npcs) if (!n.calm && (n === p.owner || n.guards?.includes(p.kind)) && dist(n, this.turtle) < (theft ? 9 : 8)) this.enrage(n, true); }

  // the people -----------------------------------------------------------------------------------------------------
  enrage(n, shout) { if (["down", "swim", "carry"].includes(n.state) || n.calm) { n.anger = T.chaseTime * n.temper; return; } n.anger = T.chaseTime * n.temper; if (n.state !== "chase") { n.state = "notice"; n.t = 0; this.emit("notice", { npc: n }); if (shout) this.speak(n, pick(this, n.chaseLines || LINES.chase)); } }
  shed(n) { for (const p of n.items) { p.on = null; p.asleep = false; p.x = n.x; p.z = n.z; p.y = p.slot === "head" ? 2.1 : 1.1; const a = this.rand() * TAU; p.vx = Math.cos(a) * 2.2; p.vz = Math.sin(a) * 2.2; p.vy = this.low ? 2 : 4; this.emit("shed", { prop: p, npc: n }); } n.items = []; }
  release(n) { const u = this.turtle; if (u.by !== n) return; u.state = "walk"; u.by = null; u.vy = 2; u.y = 1; u.struggle = 0; n.state = "routine"; n.anger = 0; n.t = 0; this.logomo.jump(this); }
  knock(n, [dx, dz], v, light) {
    if (this.turtle.by === n) this.release(n);
    n.vx = dx * v; n.vz = dz * v; n.vy = this.low ? (n.fly ? 7 : 5) : light ? 2 : 4.5; n.y = Math.max(n.y, 0.02); n.state = "down"; n.t = 0; n.h = headingOf(-dx, -dz); n.wasWet = false; this.shed(n);
    if (!light) { this.speak(n, pick(this, n.bonkLines || LINES.bonk), 2); n.anger = n.calm ? 0 : T.chaseTime * n.temper; }
  }
  stepNpc(n, dt) {
    if (n.gone) return; const u = this.turtle; n.t += dt; if (n.sayT > 0 && (n.sayT -= dt) <= 0) n.say = null; n.wet = Math.max(0, n.wet - dt);
    n.speedNow = 0; n.look = null;
    const g = this.groundAt(n.x, n.z), inWater = this.waterAt(n.x, n.z);
    if (n.y > 0 || n.vy > 0 || g === null) { n.vy -= this.g * dt; n.y += n.vy * dt; const fl = (g ?? -99) - (inWater ? 0.7 : 0); if (n.y <= fl && n.y > fl - 1.5) { n.y = fl; n.vy = 0; } if (n.y < -8) { this.emit("overboard", { npc: n }); if (n.goneAfter) { n.gone = true; return; } [n.x, n.z] = n.home; n.y = 9; n.vy = 0; n.vx = n.vz = 0; } }
    else n.y = (g ?? 0) - (inWater ? 0.7 : 0);
    const chase = (tx, tz, sp) => this.walkNpc(n, tx, tz, sp, dt);
    if (n.state === "down") {
      const k = Math.exp(-(n.y > 0.05 ? 0.3 : 3.2) * dt); n.vx *= k; n.vz *= k; n.x += n.vx * dt; n.z += n.vz * dt; const h = this.push(n); if (h) { const d = n.vx * h.nx + n.vz * h.nz; if (d < 0) { n.vx -= 1.5 * d * h.nx; n.vz -= 1.5 * d * h.nz; } }
      if (inWater && n.y < 0.05 && !n.wasWet) { n.wasWet = true; n.wet = 9; n.state = "swim"; n.t = 0; this.emit("splash", { npc: n, x: n.x, z: n.z, who: n.name }); this.speak(n, pick(this, n.swimLines || LINES.swim)); }
      else if (n.t > (n.downTime || T.down) && n.y <= 0.05) { n.state = n.anger > 0 && !n.calm ? "chase" : "routine"; n.t = 0; n.onUp?.(this, n); }
    } else if (n.state === "swim") {
      const [ex, ez] = this.level.shore ? this.level.shore(n.x, n.z) : n.home; n.vx = n.vz = 0; if (n.t > 1.6) chase(ex, ez, 1.9); if (!inWater) { n.state = "routine"; n.t = 0; n.y = 0; n.anger = 0; }
    } else if (n.state === "notice") { n.h += clamp(wrap(headingOf(u.x - n.x, u.z - n.z) - n.h), -9 * dt, 9 * dt); if (n.t > 0.45) { n.state = "chase"; n.t = 0; } }
    else if (n.state === "chase") {
      n.anger -= dt; const d = dist(n, u); n.look = u;
      if (u.state === "held" || u.state === "away" || d > 13 || u.wet) n.anger -= dt * 2;
      if (n.anger <= 0) { n.state = "routine"; n.t = 0; this.speak(n, pick(this, LINES.lost)); }
      else if (u.state === "shell" && u.speed < 1.5) { if (d > 1.35) chase(u.x, u.z, T.chase * 0.75); else { n.state = "poke"; n.t = 0; } }
      else if (d < 1.05 && u.state === "walk" && u.y < 1 && !u.wet && u.hurtT > 1) this.grab(n);
      else { const tx = u.x + u.vx * 0.15, tz = u.z + u.vz * 0.15; if (!this.waterAt(n.x + (tx - n.x) / (d || 1), n.z + (tz - n.z) / (d || 1))) chase(tx, tz, T.chase * (n.quick || 1)); else n.h = headingOf(u.x - n.x, u.z - n.z); }
    } else if (n.state === "poke") {
      n.h = headingOf(u.x - n.x, u.z - n.z); if (u.state !== "shell") { n.state = "chase"; n.t = 0; }
      else if (n.t > 1.9) { n.state = "routine"; n.t = 0; n.anger = 0; this.speak(n, pick(this, LINES.poke)); this.emit("rock", { npc: n }); }
    } else if (n.state === "carry") {
      const [ex, ez] = this.level.exit || this.spawn; chase(ex, ez, 2.9); if (Math.hypot(n.x - ex, n.z - ez) < 1.3 || n.t > 9) { this.speak(n, pick(this, LINES.caught)); this.release(n); }
    } else if (n.brain) n.brain(this, n, dt, chase);
    else {
      // fetch a dropped belonging before getting back to work
      const lost = n.belongings?.find((p) => !p.on && !p.gone && !p.ghost && u.carry !== p && this.groundAt(p.x, p.z) !== null && !this.waterAt(p.x, p.z) && dist(n, p) < 9);
      const mine = n.belongings?.includes(u.carry);
      if (mine && !n.calm && dist(n, u) < n.sight) this.enrage(n, true);
      else if (lost && n.t > 1.2) { chase(lost.x, lost.z, n.speed * 1.2); if (dist(n, lost) < 0.9 && lost.y < 0.4) { lost.on = n; n.items.push(lost); n.t = 0; this.emit("refit", { npc: n, prop: lost }); } }
      else if (n.route) {
        const r = n.route[n.step % n.route.length];
        if (n.arrived) { n.wait -= dt; if (r.face != null) n.h += clamp(wrap(r.face - n.h), -6 * dt, 6 * dt); n.act = r.act; if (n.wait <= 0) { n.arrived = false; n.step++; n.act = null; } }
        else if (chase(r.x, r.z, n.speed) < 0.4 || n.stuck > 2.5) { n.arrived = true; n.stuck = 0; n.wait = (r.t ?? 2) * (0.8 + this.rand() * 0.4); if (r.say && this.rand() < 0.6) this.speak(n, Array.isArray(r.say) ? pick(this, r.say) : r.say); }
      } else { const [hx, hz] = n.home; if (Math.hypot(n.x - hx, n.z - hz) > 0.5 && n.stuck < 3) chase(hx, hz, n.speed); else if (n.face != null) n.h += clamp(wrap(n.face - n.h), -5 * dt, 5 * dt); }
      if (dist(n, u) < 4.2 && u.state !== "shell") n.look = u;
    }
    for (const m of this.npcs) if (m.id > n.id && !m.gone && m.state !== "down") { const dx = m.x - n.x, dz = m.z - n.z, d = Math.hypot(dx, dz); if (d < 0.95 && d > 0.01 && Math.abs(m.y - n.y) < 1.5) { const k = (0.95 - d) / d / 2; if (!n.fixed) { n.x -= dx * k; n.z -= dz * k; } if (!m.fixed) { m.x += dx * k; m.z += dz * k; } } }
    for (const p of n.items) { const [dx, dz] = dirOf(n.h + (p.slot === "hand" ? 0.5 : 0)), k = p.slot === "hand" ? 0.62 : 0; p.x = n.x + dx * k; p.z = n.z + dz * k; p.y = n.y + (p.slot === "head" ? n.ht - 0.12 : 1.0); p.h = n.h; }
  }
  walkNpc(n, tx, tz, sp, dt) {
    const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz); if (d < 0.05) return d;
    n.h = wrap(n.h + clamp(wrap(headingOf(dx, dz) - n.h), -8 * dt, 8 * dt)); let mx = dx / d, mz = dz / d;
    if (n.side > 0) { n.side -= dt; [mx, mz] = [mx * 0.2 - mz * n.way, mz * 0.2 + mx * n.way]; }
    const ox = n.x, oz = n.z; n.x += mx * sp * dt; n.z += mz * sp * dt;
    for (const p of this.props) if (p.fixed && !p.gone && !p.ghost && !p.broken) { const px = n.x - p.x, pz = n.z - p.z, q = Math.hypot(px, pz), m = p.r + n.r * 0.7; if (q < m && q > 0.01) { n.x = p.x + px / q * m; n.z = p.z + pz / q * m; } }
    this.push(n, 0.42); const went = Math.hypot(n.x - ox, n.z - oz); n.speedNow = went / dt; n.walk += went;
    if (went < sp * dt * 0.45) { n.stuck += dt; if (!(n.side > 0) && n.stuck > 0.25) { n.side = 0.6; n.way = this.rand() < 0.5 ? 1 : -1; } } else if (!(n.side > 0)) n.stuck = Math.max(0, n.stuck - dt);
    return d;
  }
  grab(n) { const u = this.turtle; if (u.carry) this.drop(); u.state = "held"; u.by = n; u.struggle = 0; n.state = "carry"; n.t = 0; this.stats.caught++; this.emit("caught", { npc: n }); this.logomo.cmd("PU"); this.logomo.cmd(`PRINT [HELP]`); }

  // the things -----------------------------------------------------------------------------------------------------
  respawnProp(p) { if (this.turtle.carry === p) this.turtle.carry = null; p.x = p.x0; p.z = p.z0; p.y = p.y0 + 1; p.vx = p.vz = p.vy = 0; p.asleep = false; }
  stepProps(dt) {
    const u = this.turtle;
    for (const p of this.props) {
      p.t += dt; if (p.shake > 0) p.shake -= dt; if (p.gone || p.on || p === u.carry || p.ghost) continue;
      if (p.fixed) { if (!p.broken && p.solid !== false && u.state !== "held" && u.y < p.ht) { const dx = u.x - p.x, dz = u.z - p.z, d = Math.hypot(dx, dz), m = p.r + 0.42; if (d < m && d > 0.01) { u.x = p.x + dx / d * m; u.z = p.z + dz / d * m; } } continue; }
      if (!p.small && u.state !== "held" && Math.abs(u.y - p.y) < p.ht) { const dx = p.x - u.x, dz = p.z - u.z, d = Math.hypot(dx, dz), m = p.r + 0.42; if (d < m && d > 0.01) { if (p.mass > 1.5 || p.stack) { u.x = p.x - dx / d * m; u.z = p.z - dz / d * m; } else { p.x += dx / d * (m - d); p.z += dz / d * (m - d); p.vx += dx / d * 1.2; p.vz += dz / d * 1.2; p.asleep = false; } } }
      if (p.asleep) continue;
      p.vy -= this.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      let g = this.groundAt(p.x, p.z); const wet = g !== null && this.waterAt(p.x, p.z), fl = g === null ? -99 : g - (wet ? 0.15 : 0), sp = Math.hypot(p.vx, p.vz);
      if (p.y <= fl && p.y > fl - 1.4) {
        if (p.vy < -3 && !p.quiet) this.emit("thump", { prop: p, x: p.x, z: p.z }); p.y = fl; p.vy = p.vy < -1.5 && !wet ? -p.vy * p.bounce : 0;
        const k = Math.exp(-(wet ? 2.5 : p.drag) * dt); p.vx *= k; p.vz *= k;
        if (this.level.slope && !wet) { const e = 0.3, sx = (this.groundAt(p.x + e, p.z) ?? 0) - (this.groundAt(p.x - e, p.z) ?? 0), sz = (this.groundAt(p.x, p.z + e) ?? 0) - (this.groundAt(p.x, p.z - e) ?? 0); p.vx -= sx * 9 * dt; p.vz -= sz * 9 * dt; }
        if (wet && !p.wet) { p.wet = true; this.emit("splash", { prop: p, x: p.x, z: p.z, who: p.name }); }
        if (sp < 0.12 && Math.abs(p.vy) < 0.1 && !this.level.slope) { p.asleep = true; p.vx = p.vz = 0; }
      }
      if (!wet) p.wet = false;
      if (p.y < -9) { this.emit("overboard", { prop: p }); if (!p.gone) this.respawnProp(p); }
      p.roll += sp * dt / Math.max(0.2, p.r); if (sp > 0.3) p.rollH = headingOf(p.vx, p.vz);
      const h = this.push(p); if (h) { const d = p.vx * h.nx + p.vz * h.nz; if (d < 0) { p.vx -= (1 + p.bounce) * d * h.nx; p.vz -= (1 + p.bounce) * d * h.nz; } if (sp > 4 && h.s?.onProp) h.s.onProp(this, p); }
      if (sp > 3.5) {
        for (const n of this.npcs) if (!n.gone && !n.sturdy && ["routine", "chase", "notice", "poke"].includes(n.state) && p.mass >= 0.6 && Math.abs(n.y - p.y) < 1.6 && Math.hypot(n.x - p.x, n.z - p.z) < n.r + p.r) { this.emit("bonk", { what: "npc", npc: n, x: n.x, z: n.z, by: p }); this.knock(n, [p.vx / sp, p.vz / sp], 6); p.vx *= 0.4; p.vz *= 0.4; }
      }
      for (const q of this.props) if (q !== p && !q.gone && !q.on && !q.ghost && q !== u.carry && Math.abs(q.y - p.y) < (q.ht + p.ht) / 2) {
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), m = q.r + p.r; if (d >= m || d < 0.001) continue; const nx = dx / d, nz = dz / d;
        if (q.fixed) { if (q.solid === false || q.broken) continue; p.x = q.x - nx * m; p.z = q.z - nz * m; const v = p.vx * nx + p.vz * nz; if (v > 0) { p.vx -= 1.5 * v * nx; p.vz -= 1.5 * v * nz; if (v > 3) q.onHit?.(this, q, p); } continue; }
        const v = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (v > 0) { const j = 1.4 * v / (1 / p.mass + 1 / q.mass); p.vx -= j / p.mass * nx; p.vz -= j / p.mass * nz; q.vx += j / q.mass * nx; q.vz += j / q.mass * nz; q.vy = Math.max(q.vy, v * 0.25); q.asleep = false; q.onHit?.(this, q, p); }
        const k = (m - d) / 2; p.x -= nx * k; p.z -= nz * k; if (!q.asleep) { q.x += nx * k; q.z += nz * k; }
      }
    }
  }
}

// "Logomo": the turtle's day, written down as the LOGO program it amounts to. Ten steps to a pace.
export class Logomo {
  constructor(u) { this.lines = []; this.h = u.h; this.run = 0; this.down = true; }
  flush() { const n = Math.round(this.run * 10); this.run = 0; if (n > 0) this.add(`FD ${n}`); }
  add(s) { this.lines.push(s); if (this.lines.length > 4000) this.lines.splice(0, 1000); }
  turn(h) { const d = Math.round(wrap(h - this.h) * 180 / Math.PI); if (Math.abs(d) < 6) return; this.flush(); this.add(d > 0 ? `RT ${d}` : `LT ${-d}`); this.h = h; }
  move(d, h, moving) { if (moving) this.turn(h); if (d > 0.002) this.run += d; if (!moving && d < 0.002 && this.run) this.flush(); }
  cmd(s) { this.flush(); this.add(s); }
  pen(down) { if (down !== this.down) { this.down = down; this.cmd(down ? "PD" : "PU"); } }
  jump(w) { this.run = 0; const u = w.turtle, x = Math.round((u.x - u.z) * S * 10), y = Math.round((-u.x - u.z) * S * 10); this.add(`SETXY ${x} ${y}`); }
  live() { const n = Math.round(this.run * 10); return n ? `FD ${n}` : ""; }
}
